using System;
using System.Collections.Generic;
using System.IO;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace RewardsAutomator
{
    public class CdpClient : IDisposable
    {
        private readonly ClientWebSocket ws = new ClientWebSocket();
        private readonly JavaScriptSerializer json = new JavaScriptSerializer();
        private readonly object pendingLock = new object();
        private readonly Dictionary<int, TaskCompletionSource<Dictionary<string, object>>> pending = new Dictionary<int, TaskCompletionSource<Dictionary<string, object>>>();
        private readonly SemaphoreSlim sendGate = new SemaphoreSlim(1, 1);
        private readonly CancellationTokenSource cts = new CancellationTokenSource();
        private int nextId = 0;

        public event Action<string, string, Dictionary<string, object>> Event;
        public bool Closed { get; private set; }

        public CdpClient()
        {
            json.MaxJsonLength = int.MaxValue;
            json.RecursionLimit = 200;
        }

        public async Task ConnectAsync(string url)
        {
            CancellationTokenSource connectCts = new CancellationTokenSource(10000);
            await ws.ConnectAsync(new Uri(url), connectCts.Token).ConfigureAwait(false);
            Task ignored = Task.Run(new Func<Task>(ReceiveLoop));
        }

        private async Task ReceiveLoop()
        {
            byte[] buf = new byte[65536];
            MemoryStream ms = new MemoryStream();
            try
            {
                while (ws.State == WebSocketState.Open && !cts.IsCancellationRequested)
                {
                    ms.SetLength(0);
                    WebSocketReceiveResult res;
                    do
                    {
                        res = await ws.ReceiveAsync(new ArraySegment<byte>(buf), cts.Token).ConfigureAwait(false);
                        if (res.MessageType == WebSocketMessageType.Close) { Closed = true; return; }
                        ms.Write(buf, 0, res.Count);
                    } while (!res.EndOfMessage);
                    HandleMessage(Encoding.UTF8.GetString(ms.ToArray()));
                }
            }
            catch (Exception)
            {
                Closed = true;
            }
        }

        private void HandleMessage(string text)
        {
            Dictionary<string, object> msg;
            try { msg = json.DeserializeObject(text) as Dictionary<string, object>; }
            catch (Exception) { return; }
            if (msg == null) return;
            object idObj;
            if (msg.TryGetValue("id", out idObj) && idObj != null)
            {
                int id = Convert.ToInt32(idObj);
                TaskCompletionSource<Dictionary<string, object>> tcs = null;
                lock (pendingLock)
                {
                    if (pending.ContainsKey(id)) { tcs = pending[id]; pending.Remove(id); }
                }
                if (tcs != null)
                {
                    object errObj;
                    if (msg.TryGetValue("error", out errObj) && errObj != null)
                    {
                        tcs.TrySetException(new Exception(json.Serialize(errObj)));
                    }
                    else
                    {
                        object resObj;
                        Dictionary<string, object> result = msg.TryGetValue("result", out resObj) ? resObj as Dictionary<string, object> : null;
                        tcs.TrySetResult(result ?? new Dictionary<string, object>());
                    }
                }
                return;
            }
            string method = msg.ContainsKey("method") ? Convert.ToString(msg["method"]) : "";
            string sessionId = msg.ContainsKey("sessionId") ? Convert.ToString(msg["sessionId"]) : null;
            Dictionary<string, object> prms = msg.ContainsKey("params") ? msg["params"] as Dictionary<string, object> : null;
            Action<string, string, Dictionary<string, object>> handler = Event;
            if (handler != null)
            {
                try { handler(method, sessionId, prms ?? new Dictionary<string, object>()); }
                catch (Exception) { }
            }
        }

        public async Task<Dictionary<string, object>> SendAsync(string method, Dictionary<string, object> prms, string sessionId)
        {
            return await SendAsync(method, prms, sessionId, 20000).ConfigureAwait(false);
        }

        public async Task<Dictionary<string, object>> SendAsync(string method, Dictionary<string, object> prms, string sessionId, int timeoutMs)
        {
            int id = Interlocked.Increment(ref nextId);
            TaskCompletionSource<Dictionary<string, object>> tcs = new TaskCompletionSource<Dictionary<string, object>>();
            lock (pendingLock) { pending[id] = tcs; }
            Dictionary<string, object> msg = new Dictionary<string, object>();
            msg["id"] = id;
            msg["method"] = method;
            msg["params"] = prms ?? new Dictionary<string, object>();
            if (!string.IsNullOrEmpty(sessionId)) msg["sessionId"] = sessionId;
            byte[] bytes = Encoding.UTF8.GetBytes(json.Serialize(msg));
            await sendGate.WaitAsync(cts.Token).ConfigureAwait(false);
            try
            {
                await ws.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, cts.Token).ConfigureAwait(false);
            }
            finally
            {
                sendGate.Release();
            }
            Task<Dictionary<string, object>> task = tcs.Task;
            Task done = await Task.WhenAny(task, Task.Delay(timeoutMs)).ConfigureAwait(false);
            if (done != task)
            {
                lock (pendingLock) { pending.Remove(id); }
                throw new TimeoutException("CDP timeout: " + method);
            }
            return await task.ConfigureAwait(false);
        }

        public void Dispose()
        {
            try { cts.Cancel(); } catch (Exception) { }
            try
            {
                if (ws.State == WebSocketState.Open)
                {
                    ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "bye", CancellationToken.None).Wait(1000);
                }
            }
            catch (Exception) { }
            try { ws.Dispose(); } catch (Exception) { }
        }
    }
}
