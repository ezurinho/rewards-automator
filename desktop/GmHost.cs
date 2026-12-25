using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace RewardsAutomator
{
    // 3.0.7: the page side of the bridge. The hidden browser (CDP) and the
    // app's own WebView2 window both implement it, so the same GmHost code
    // serves the headless run and the panel window.
    public interface IPageHost
    {
        Task<string> OpenTabAsync(string url);
        Task CloseTargetAsync(string targetId);
        Task<object> EvaluateAsync(string sessionId, string expression);
        Task EvaluateIgnoreErrorAsync(string sessionId, string expression);
        Task SetCookieAsync(string sessionId, Dictionary<string, object> cookie);
        bool CanSyncCookies { get; }
        string SessionUrl(string sessionId);
        List<string> SessionIds();
        void MapTab(string tabId, string targetId);
        string TakeTab(string tabId);
    }

    public class GmHost
    {
        // 3.0.6: the script sends its own user agent only on the mobile pass.
        // The desktop pass and the update check need a real browser user agent:
        // GitHub API answers 403 without one and Bing expects a browser.
        public const string DesktopUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";
        private readonly object storeLock = new object();
        private readonly object syncLock = new object();
        private readonly object logLock = new object();
        private readonly Dictionary<string, string> store = new Dictionary<string, string>();
        private readonly Dictionary<string, string> syncedCookies = new Dictionary<string, string>();
        private readonly CookieContainer jar = new CookieContainer();
        private readonly HttpClient http;
        private readonly IPageHost page;
        private readonly string storePath;
        // 3.0.7: the panel in the app window only sends its settings and
        // commands. The app applies them to the shared store, so the panel
        // never overwrites the state of the hidden run.
        public bool ProxyOnly = false;
        public Action<string, string> ProxySet;
        public Action<string> ProxyDel;
        public readonly List<string> HttpLog = new List<string>();
        public readonly List<string> MenuNames = new List<string>();
        public readonly List<string> Notifications = new List<string>();
        public Action Changed;
        public Action<string> Log;
        private int httpCount = 0;

        public int HttpCount { get { return httpCount; } }

        private static JavaScriptSerializer NewJson()
        {
            JavaScriptSerializer j = new JavaScriptSerializer();
            j.MaxJsonLength = int.MaxValue;
            j.RecursionLimit = 200;
            return j;
        }

        public GmHost(IPageHost host, string storePath)
        {
            page = host;
            this.storePath = storePath;
            HttpMessageHandler handler;
            try
            {
                HttpClientHandler ch = new HttpClientHandler();
                ch.CookieContainer = jar;
                ch.UseCookies = true;
                ch.AllowAutoRedirect = true;
                ch.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
                handler = ch;
            }
            catch (Exception)
            {
                handler = new HttpClientHandler();
            }
            http = new HttpClient(handler);
            http.Timeout = Timeout.InfiniteTimeSpan;
            LoadStore();
        }

        private void Note(string line)
        {
            Action<string> h = Log;
            if (h != null) { try { h(line); } catch (Exception) { } }
        }

        private void FireChanged()
        {
            Action h = Changed;
            if (h != null) { try { h(); } catch (Exception) { } }
        }

        public void LoadStore()
        {
            try
            {
                if (!File.Exists(storePath)) return;
                string text = File.ReadAllText(storePath, Encoding.UTF8);
                Dictionary<string, object> d = NewJson().DeserializeObject(text) as Dictionary<string, object>;
                if (d == null) return;
                lock (storeLock)
                {
                    foreach (KeyValuePair<string, object> kv in d)
                    {
                        if (kv.Value != null) store[kv.Key] = Convert.ToString(kv.Value);
                    }
                }
            }
            catch (Exception) { }
        }

        public void SaveStore()
        {
            if (ProxyOnly) return;
            try
            {
                string text;
                lock (storeLock) { text = NewJson().Serialize(store); }
                string dir = Path.GetDirectoryName(storePath);
                if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                File.WriteAllText(storePath, text, Encoding.UTF8);
            }
            catch (Exception) { }
        }

        public string StoreJson()
        {
            lock (storeLock) { return NewJson().Serialize(store); }
        }

        public string GetValue(string key)
        {
            lock (storeLock) { return store.ContainsKey(key) ? store[key] : null; }
        }

        public void SetValue(string key, string value)
        {
            lock (storeLock) { store[key] = value; }
            SaveStore();
        }

        public Dictionary<string, object> GetState()
        {
            string raw = GetValue("ra_state_v1");
            if (string.IsNullOrEmpty(raw)) return null;
            try { return NewJson().DeserializeObject(raw) as Dictionary<string, object>; }
            catch (Exception) { return null; }
        }

        public string GetDoneDay()
        {
            return GetValue("ra_done_v1") ?? "";
        }

        public void SeedCookies(object[] cookies)
        {
            if (cookies == null) return;
            foreach (object o in cookies)
            {
                Dictionary<string, object> c = o as Dictionary<string, object>;
                if (c == null) continue;
                string name = c.ContainsKey("name") ? Convert.ToString(c["name"]) : "";
                string value = c.ContainsKey("value") ? Convert.ToString(c["value"]) : "";
                string domain = c.ContainsKey("domain") ? Convert.ToString(c["domain"]) : "";
                string path = c.ContainsKey("path") ? Convert.ToString(c["path"]) : "/";
                if (string.IsNullOrEmpty(name) || string.IsNullOrEmpty(domain)) continue;
                bool secure = c.ContainsKey("secure") && c["secure"] != null && Convert.ToBoolean(c["secure"]);
                bool httpOnly = c.ContainsKey("httpOnly") && c["httpOnly"] != null && Convert.ToBoolean(c["httpOnly"]);
                try
                {
                    Cookie ck = new Cookie(name, value, string.IsNullOrEmpty(path) ? "/" : path, domain);
                    ck.Secure = secure;
                    ck.HttpOnly = httpOnly;
                    if (c.ContainsKey("expires") && c["expires"] != null)
                    {
                        double exp = 0;
                        try { exp = Convert.ToDouble(c["expires"]); } catch (Exception) { exp = 0; }
                        if (exp > 0) ck.Expires = DateTimeOffset.FromUnixTimeSeconds((long)exp).UtcDateTime;
                    }
                    jar.Add(ck);
                    lock (syncLock) { syncedCookies[ck.Domain + "|" + ck.Name] = ck.Value; }
                }
                catch (Exception) { }
            }
        }

        public async Task<Dictionary<string, object>> ProbeAsync(string url)
        {
            Dictionary<string, object> res = new Dictionary<string, object>();
            try
            {
                HttpRequestMessage req = new HttpRequestMessage(HttpMethod.Get, url);
                req.Headers.TryAddWithoutValidation("Accept", "application/json");
                req.Headers.TryAddWithoutValidation("User-Agent", DesktopUserAgent);
                HttpResponseMessage resp = await http.SendAsync(req).ConfigureAwait(false);
                string body = await resp.Content.ReadAsStringAsync().ConfigureAwait(false);
                res["status"] = (int)resp.StatusCode;
                res["len"] = body.Length;
                res["head"] = body.Length > 300 ? body.Substring(0, 300) : body;
            }
            catch (Exception e) { res["error"] = e.Message; }
            return res;
        }

        public void HandleBinding(string sessionId, string payload)
        {
            Dictionary<string, object> msg;
            try { msg = NewJson().DeserializeObject(payload) as Dictionary<string, object>; }
            catch (Exception) { return; }
            if (msg == null) return;
            string t = msg.ContainsKey("t") ? Convert.ToString(msg["t"]) : "";
            if (t == "set")
            {
                string k = msg.ContainsKey("k") ? Convert.ToString(msg["k"]) : "";
                string v = msg.ContainsKey("v") ? Convert.ToString(msg["v"]) : "";
                if (ProxyOnly) { Action<string, string> ps = ProxySet; if (ps != null) { try { ps(k, v); } catch (Exception) { } } return; }
                lock (storeLock) { store[k] = v; }
                SaveStore();
                Broadcast(sessionId, "window.__raStoreSet(" + NewJson().Serialize(k) + "," + NewJson().Serialize(v) + ")");
                FireChanged();
                return;
            }
            if (t == "del")
            {
                string k = msg.ContainsKey("k") ? Convert.ToString(msg["k"]) : "";
                if (ProxyOnly) { Action<string> pd = ProxyDel; if (pd != null) { try { pd(k); } catch (Exception) { } } return; }
                lock (storeLock) { store.Remove(k); }
                SaveStore();
                Broadcast(sessionId, "window.__raStoreDel(" + NewJson().Serialize(k) + ")");
                FireChanged();
                return;
            }
            if (t == "http")
            {
                Task ignored = Task.Run(new Func<Task>(() => DoHttpAsync(sessionId, msg)));
                return;
            }
            if (t == "open")
            {
                string tabId = msg.ContainsKey("id") ? Convert.ToString(msg["id"]) : "";
                string url = msg.ContainsKey("url") ? Convert.ToString(msg["url"]) : "";
                Task ignored = Task.Run(async () =>
                {
                    try
                    {
                        string targetId = await page.OpenTabAsync(url).ConfigureAwait(false);
                        page.MapTab(tabId, targetId);
                        Note("open tab " + BrowserHost.ShortUrl(url));
                    }
                    catch (Exception e) { Note("open tab failed: " + e.Message); }
                });
                return;
            }
            if (t == "close")
            {
                string tabId = msg.ContainsKey("id") ? Convert.ToString(msg["id"]) : "";
                Task ignored = Task.Run(async () =>
                {
                    string targetId = page.TakeTab(tabId);
                    if (targetId != null) await page.CloseTargetAsync(targetId).ConfigureAwait(false);
                });
                return;
            }
            if (t == "menu")
            {
                string name = msg.ContainsKey("name") ? Convert.ToString(msg["name"]) : "";
                lock (logLock) { if (!MenuNames.Contains(name)) MenuNames.Add(name); }
                FireChanged();
                return;
            }
            if (t == "log")
            {
                string m = msg.ContainsKey("m") ? Convert.ToString(msg["m"]) : "";
                Note("page: " + m);
                return;
            }
            if (t == "notify")
            {
                string title = msg.ContainsKey("title") ? Convert.ToString(msg["title"]) : "";
                string text = msg.ContainsKey("text") ? Convert.ToString(msg["text"]) : "";
                lock (logLock) { if (Notifications.Count < 100) Notifications.Add(title + ": " + text); }
                Note("notify " + title + ": " + text);
                FireChanged();
                return;
            }
        }

        private void Broadcast(string exceptSessionId, string expression)
        {
            List<string> sessions = page.SessionIds();
            foreach (string sid in sessions)
            {
                if (sid == exceptSessionId) continue;
                string target = sid;
                string safe = "(function(){if(!window.__RA_SHIM__)return;try{" + expression + "}catch(e){}})()";
                Task ignored = Task.Run(new Func<Task>(() => page.EvaluateIgnoreErrorAsync(target, safe)));
            }
        }

        private async Task DoHttpAsync(string sessionId, Dictionary<string, object> msg)
        {
            int id = msg.ContainsKey("id") ? Convert.ToInt32(msg["id"]) : 0;
            string method = msg.ContainsKey("method") ? Convert.ToString(msg["method"]) : "GET";
            string url = msg.ContainsKey("url") ? Convert.ToString(msg["url"]) : "";
            Dictionary<string, object> headers = msg.ContainsKey("headers") ? msg["headers"] as Dictionary<string, object> : null;
            string data = msg.ContainsKey("data") && msg["data"] != null ? Convert.ToString(msg["data"]) : null;
            int timeout = msg.ContainsKey("timeout") && msg["timeout"] != null ? Convert.ToInt32(msg["timeout"]) : 20000;
            if (timeout <= 0) timeout = 20000;
            if (!url.StartsWith("http://", StringComparison.OrdinalIgnoreCase) && !url.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                string baseUrl = page.SessionUrl(sessionId) ?? "";
                Uri abs;
                Uri baseUri;
                if (!string.IsNullOrEmpty(baseUrl) && Uri.TryCreate(baseUrl, UriKind.Absolute, out baseUri) && Uri.TryCreate(baseUri, url, out abs)) url = abs.AbsoluteUri;
            }
            Stopwatch sw = Stopwatch.StartNew();
            Dictionary<string, object> result = null;
            try
            {
                HttpRequestMessage req = new HttpRequestMessage(new HttpMethod(method), url);
                string contentType = null;
                if (headers != null)
                {
                    foreach (KeyValuePair<string, object> kv in headers)
                    {
                        if (string.Equals(kv.Key, "content-type", StringComparison.OrdinalIgnoreCase)) contentType = Convert.ToString(kv.Value);
                    }
                }
                if (data != null)
                {
                    ByteArrayContent content = new ByteArrayContent(Encoding.UTF8.GetBytes(data));
                    if (!string.IsNullOrEmpty(contentType)) content.Headers.TryAddWithoutValidation("Content-Type", contentType);
                    else if (method == "POST") content.Headers.TryAddWithoutValidation("Content-Type", "application/x-www-form-urlencoded");
                    req.Content = content;
                }
                bool hasUserAgent = false;
                if (headers != null)
                {
                    foreach (KeyValuePair<string, object> kv in headers)
                    {
                        string k = kv.Key;
                        string v = Convert.ToString(kv.Value);
                        string lk = k.ToLowerInvariant();
                        if (lk == "content-type" || lk == "content-length" || lk == "host" || lk == "cookie" || lk == "connection" || lk == "accept-encoding") continue;
                        if (lk == "user-agent") { req.Headers.TryAddWithoutValidation("User-Agent", v); hasUserAgent = true; continue; }
                        req.Headers.TryAddWithoutValidation(k, v);
                    }
                }
                if (!hasUserAgent) req.Headers.TryAddWithoutValidation("User-Agent", DesktopUserAgent);
                CancellationTokenSource cts = new CancellationTokenSource(timeout);
                HttpResponseMessage resp = await http.SendAsync(req, HttpCompletionOption.ResponseContentRead, cts.Token).ConfigureAwait(false);
                string body = await resp.Content.ReadAsStringAsync().ConfigureAwait(false);
                string finalUrl = resp.RequestMessage != null && resp.RequestMessage.RequestUri != null ? resp.RequestMessage.RequestUri.AbsoluteUri : url;
                StringBuilder sb = new StringBuilder();
                foreach (KeyValuePair<string, IEnumerable<string>> h in resp.Headers)
                {
                    sb.Append(h.Key).Append(": ").Append(string.Join(", ", new List<string>(h.Value).ToArray())).Append("\r\n");
                }
                foreach (KeyValuePair<string, IEnumerable<string>> h in resp.Content.Headers)
                {
                    sb.Append(h.Key).Append(": ").Append(string.Join(", ", new List<string>(h.Value).ToArray())).Append("\r\n");
                }
                result = new Dictionary<string, object>();
                result["status"] = (int)resp.StatusCode;
                result["statusText"] = resp.ReasonPhrase ?? "";
                result["responseText"] = body;
                result["responseHeaders"] = sb.ToString();
                result["finalUrl"] = finalUrl;
                Interlocked.Increment(ref httpCount);
                lock (logLock)
                {
                    if (HttpLog.Count < 400) HttpLog.Add(method + " " + BrowserHost.ShortUrl(url) + " -> " + (int)resp.StatusCode + " " + sw.ElapsedMilliseconds + "ms " + body.Length + "b");
                }
                try { await SyncCookiesAsync(sessionId, url).ConfigureAwait(false); } catch (Exception) { }
                if (finalUrl != url) { try { await SyncCookiesAsync(sessionId, finalUrl).ConfigureAwait(false); } catch (Exception) { } }
            }
            catch (TaskCanceledException)
            {
                result = new Dictionary<string, object>();
                result["error"] = true;
                result["timeout"] = true;
                result["message"] = "timeout";
                lock (logLock) { if (HttpLog.Count < 400) HttpLog.Add(method + " " + BrowserHost.ShortUrl(url) + " -> timeout " + sw.ElapsedMilliseconds + "ms"); }
            }
            catch (OperationCanceledException)
            {
                result = new Dictionary<string, object>();
                result["error"] = true;
                result["timeout"] = true;
                result["message"] = "timeout";
                lock (logLock) { if (HttpLog.Count < 400) HttpLog.Add(method + " " + BrowserHost.ShortUrl(url) + " -> timeout " + sw.ElapsedMilliseconds + "ms"); }
            }
            catch (Exception e)
            {
                result = new Dictionary<string, object>();
                result["error"] = true;
                result["message"] = e.Message;
                lock (logLock) { if (HttpLog.Count < 400) HttpLog.Add(method + " " + BrowserHost.ShortUrl(url) + " -> error " + e.Message); }
            }
            try
            {
                string expr = "window.__raHttpResult(" + id + "," + NewJson().Serialize(result) + ")";
                await page.EvaluateAsync(sessionId, expr).ConfigureAwait(false);
            }
            catch (Exception e) { Note("http result eval failed: " + e.Message + " sid=" + (sessionId ?? "null") + " url=" + BrowserHost.ShortUrl(url)); }
        }

        private async Task SyncCookiesAsync(string sessionId, string url)
        {
            Uri u;
            if (!Uri.TryCreate(url, UriKind.Absolute, out u)) return;
            if (!page.CanSyncCookies) return;
            CookieCollection cookies;
            try { cookies = jar.GetCookies(u); }
            catch (Exception) { return; }
            foreach (Cookie c in cookies)
            {
                string key = c.Domain + "|" + c.Name;
                string val = c.Value;
                bool changed = false;
                lock (syncLock)
                {
                    if (!syncedCookies.ContainsKey(key) || syncedCookies[key] != val) { syncedCookies[key] = val; changed = true; }
                }
                if (!changed) continue;
                Dictionary<string, object> p = new Dictionary<string, object>();
                p["name"] = c.Name;
                p["value"] = c.Value;
                p["domain"] = c.Domain;
                p["path"] = c.Path;
                p["secure"] = c.Secure;
                p["httpOnly"] = c.HttpOnly;
                if (c.Expires != DateTime.MinValue && c.Expires.Year > 1970)
                {
                    p["expires"] = (c.Expires.ToUniversalTime() - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalSeconds;
                }
                try { await page.SetCookieAsync(sessionId, p).ConfigureAwait(false); }
                catch (Exception) { }
            }
        }
    }
}
