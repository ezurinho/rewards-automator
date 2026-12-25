using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace RewardsAutomator
{
    // 3.0.7: the app's own browser window (WebView2, built into Windows). It
    // is used for two things only: the Microsoft sign in and the panel. The
    // tasks always run in the hidden browser, so this window never opens a
    // separate Edge or Chrome window.
    public class WebWindow : Form, IPageHost
    {
        private readonly string mode;
        private readonly string dataDir;
        private readonly string storePath;
        private readonly string userScript;
        private readonly string shimJs;
        private readonly bool testMode;
        private readonly string startUrl;
        private WebView2 webView;
        private Label statusLabel;
        private Label titleLabel;
        private GmHost host;
        private System.Windows.Forms.Timer pollTimer;
        private System.Windows.Forms.Timer closeTimer;
        private bool signedInRaised = false;
        private int lastCookieCount = -1;
        private bool ready = false;
        private readonly Dictionary<string, string> tabs = new Dictionary<string, string>();
        private readonly object tabLock = new object();
        private readonly List<string> logLines = new List<string>();
        public Action<object[]> SignedIn;
        public Action<string, string> PanelSet;
        public Action<string> PanelDel;
        public Action<string> Log;
        public Action ClosedByUser;
        public object[] SeedCookies;
        public object[] PreCookies;
        public bool Failed = false;
        public string TestResult = "";
        private static int openCount = 0;
        private int processFailedCount = 0;
        private int navFails = 0;

        // 3.0.8: a crashed app can leave msedgewebview2.exe running with the
        // WebView2 folder locked. Close only the ones that use this app's
        // folder before the window opens, so the next start works.
        public static int KillStale(string udf, Action<string> note)
        {
            int killed = 0;
            try
            {
                string needle = udf.ToLowerInvariant();
                string query = "SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name = 'msedgewebview2.exe'";
                using (System.Management.ManagementObjectSearcher searcher = new System.Management.ManagementObjectSearcher(query))
                {
                    foreach (System.Management.ManagementObject mo in searcher.Get())
                    {
                        string cmd = Convert.ToString(mo["CommandLine"] ?? "");
                        if (cmd.Length == 0) continue;
                        if (cmd.ToLowerInvariant().IndexOf(needle) < 0) continue;
                        int pid = 0;
                        try { pid = Convert.ToInt32(mo["ProcessId"]); } catch (Exception) { continue; }
                        try
                        {
                            Process p = Process.GetProcessById(pid);
                            if (!p.HasExited)
                            {
                                if (note != null) { try { note("INFO  closing stale WebView2 pid " + pid); } catch (Exception) { } }
                                p.Kill();
                                killed += 1;
                            }
                        }
                        catch (Exception) { }
                    }
                }
            }
            catch (Exception e) { if (note != null) { try { note("WARN  WebView2 stale check failed: " + e.Message); } catch (Exception) { } } }
            return killed;
        }

        public WebWindow(string mode, string dataDir, string storePath, string userScript, string shimJs, bool testMode)
        {
            this.mode = mode;
            this.dataDir = dataDir;
            this.storePath = storePath;
            this.userScript = userScript;
            this.shimJs = shimJs;
            this.testMode = testMode;
            this.startUrl = "https://rewards.bing.com/dashboard";
            Text = mode == "panel" ? "Rewards Automator panel" : "Sign in to Microsoft Rewards";
            ClientSize = new Size(1000, 760);
            MinimumSize = new Size(720, 520);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = UiTheme.Bg;
            ForeColor = UiTheme.Ink;
            Font = new Font("Segoe UI", 9.5f);
            Icon = UiDraw.AppIcon(32);
            if (testMode)
            {
                ShowInTaskbar = false;
                StartPosition = FormStartPosition.Manual;
                Location = new Point(-4000, -4000);
                Opacity = 0;
            }
            Panel top = new Panel();
            top.Dock = DockStyle.Top;
            top.Height = 46;
            top.BackColor = UiTheme.Card;
            top.Paint += delegate(object s, PaintEventArgs e)
            {
                using (Pen p = new Pen(UiTheme.Line, 1f)) { e.Graphics.DrawLine(p, 0, top.Height - 1, top.Width, top.Height - 1); }
            };
            titleLabel = new Label();
            titleLabel.Text = mode == "panel" ? "Rewards Automator panel" : "Sign in to Microsoft Rewards";
            titleLabel.Font = new Font("Segoe UI", 11f, FontStyle.Bold);
            titleLabel.ForeColor = UiTheme.Ink;
            titleLabel.AutoSize = true;
            titleLabel.Location = new Point(16, 11);
            top.Controls.Add(titleLabel);
            statusLabel = new Label();
            statusLabel.Text = mode == "panel" ? "The app runs the tasks in the background. Close this window when you are done." : "Sign in with your Microsoft account. This window closes by itself when you are signed in.";
            statusLabel.Font = new Font("Segoe UI", 9f);
            statusLabel.ForeColor = UiTheme.Dim;
            statusLabel.AutoSize = false;
            statusLabel.AutoEllipsis = true;
            statusLabel.Location = new Point(300, 14);
            statusLabel.Size = new Size(ClientSize.Width - 300 - 84, 20);
            statusLabel.Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right;
            top.Controls.Add(statusLabel);
            // 3.0.8: a reload link in the top strip when a page gets stuck.
            Label reloadLabel = new Label();
            reloadLabel.Text = "reload";
            reloadLabel.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            reloadLabel.ForeColor = UiTheme.Brass;
            reloadLabel.BackColor = UiTheme.Card;
            reloadLabel.AutoSize = true;
            reloadLabel.Cursor = Cursors.Hand;
            reloadLabel.Location = new Point(ClientSize.Width - 70, 14);
            reloadLabel.Click += delegate(object s, EventArgs e) { ReloadPage(); };
            top.Controls.Add(reloadLabel);
            top.Layout += delegate(object s, LayoutEventArgs e) { reloadLabel.Location = new Point(Math.Max(0, top.Width - reloadLabel.Width - 14), 14); };
            Controls.Add(top);
            webView = new WebView2();
            webView.Dock = DockStyle.Fill;
            webView.DefaultBackgroundColor = UiTheme.Bg;
            Controls.Add(webView);
            webView.BringToFront();
        }

        private void Note(string line)
        {
            Action<string> h = Log;
            if (h != null) { try { h(line); } catch (Exception) { } }
        }

        private static string JsonStr(string s)
        {
            JavaScriptSerializer j = new JavaScriptSerializer();
            j.MaxJsonLength = int.MaxValue;
            return j.Serialize(s ?? "");
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            openCount += 1;
            UiDraw.DarkTitleBar(this);
            Task ignored = InitAsync();
        }

        private async Task InitAsync()
        {
            try
            {
                string udf = Path.Combine(dataDir, "webview");
                Directory.CreateDirectory(udf);
                // 3.0.8: close stale WebView2 processes from a crashed app when
                // no other app window is open, so the folder is not locked.
                if (openCount <= 1) KillStale(udf, new Action<string>(Note));
                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, udf, null).ConfigureAwait(true);
                await webView.EnsureCoreWebView2Async(env).ConfigureAwait(true);
                CoreWebView2 core = webView.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled = true;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.WebMessageReceived += OnWebMessage;
                core.NavigationCompleted += OnNavDone;
                core.NewWindowRequested += OnNewWindow;
                core.ProcessFailed += OnProcessFailed;
                if (mode == "panel")
                {
                    host = new GmHost(this, storePath);
                    host.ProxyOnly = true;
                    host.ProxySet = delegate(string k, string v) { Action<string, string> h = PanelSet; if (h != null) { try { h(k, v); } catch (Exception) { } } };
                    host.ProxyDel = delegate(string k) { Action<string> h = PanelDel; if (h != null) { try { h(k); } catch (Exception) { } } };
                    host.Log = new Action<string>(Note);
                    if (SeedCookies != null) host.SeedCookies(SeedCookies);
                    string storeJson = host.StoreJson();
                    string init = "window.__RA_STORE__ = " + storeJson + "; window.__RA_APP__ = true; window.__RA_VIEWER__ = true; window.__RA_STORE__['ra_app_viewer_v1'] = '1'; window.addEventListener('error', function (e) { try { window.chrome.webview.postMessage(JSON.stringify({ t: 'log', m: 'error: ' + (e.message || '') + ' @' + (e.filename || '') + ':' + (e.lineno || 0) })); } catch (x) { } }); window.addEventListener('unhandledrejection', function (e) { try { window.chrome.webview.postMessage(JSON.stringify({ t: 'log', m: 'reject: ' + String(e.reason) })); } catch (x) { } });";
                    await core.AddScriptToExecuteOnDocumentCreatedAsync(init).ConfigureAwait(true);
                    await core.AddScriptToExecuteOnDocumentCreatedAsync(shimJs).ConfigureAwait(true);
                    await core.AddScriptToExecuteOnDocumentCreatedAsync(userScript).ConfigureAwait(true);
                    Note("INFO  panel window ready (WebView2 " + env.BrowserVersionString + ")");
                }
                else
                {
                    Note("INFO  sign in window ready (WebView2 " + env.BrowserVersionString + ")");
                }
                if (PreCookies != null)
                {
                    foreach (object o in PreCookies)
                    {
                        Dictionary<string, object> ck = o as Dictionary<string, object>;
                        if (ck != null) await SetCookieAsync("wv", ck).ConfigureAwait(true);
                    }
                }
                ready = true;
                core.Navigate(startUrl);
                if (mode == "signin")
                {
                    pollTimer = new System.Windows.Forms.Timer();
                    pollTimer.Interval = 1500;
                    pollTimer.Tick += async delegate(object s, EventArgs ev) { await PollSignInAsync(); };
                    pollTimer.Start();
                }
            }
            catch (Exception e)
            {
                Note("ERROR web window failed: " + e.Message);
                Failed = true;
                TestResult = "error: " + e.Message;
                if (!testMode) { try { Close(); } catch (Exception) { } }
            }
        }

        private void OnNavDone(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (e.IsSuccess) { navFails = 0; return; }
            navFails += 1;
            Note("WARN  " + (mode == "panel" ? "panel" : "sign in") + " page did not load (" + e.WebErrorStatus + ")");
            if (navFails > 3) return;
            System.Windows.Forms.Timer t = new System.Windows.Forms.Timer();
            t.Interval = 2000;
            t.Tick += delegate(object s, EventArgs ev)
            {
                try { t.Stop(); t.Dispose(); } catch (Exception) { }
                try { if (webView != null && webView.CoreWebView2 != null) webView.CoreWebView2.Navigate(startUrl); } catch (Exception) { }
            };
            t.Start();
        }

        // 3.0.8: a WebView2 crash reloads the panel; the sign in window closes
        // and the app falls back to the browser sign in.
        private void OnProcessFailed(object sender, CoreWebView2ProcessFailedEventArgs e)
        {
            processFailedCount += 1;
            Note("WARN  WebView2 process failed (" + e.ProcessFailedKind + ")");
            if (mode == "signin")
            {
                Failed = true;
                try { Close(); } catch (Exception) { }
                return;
            }
            if (processFailedCount > 3) return;
            System.Windows.Forms.Timer t = new System.Windows.Forms.Timer();
            t.Interval = 1200;
            t.Tick += delegate(object s, EventArgs ev)
            {
                try { t.Stop(); t.Dispose(); } catch (Exception) { }
                try { if (webView != null && webView.CoreWebView2 != null) webView.CoreWebView2.Reload(); } catch (Exception) { }
            };
            t.Start();
        }

        private void ReloadPage()
        {
            try
            {
                if (webView != null && webView.CoreWebView2 != null)
                {
                    navFails = 0;
                    Note("INFO  reload " + mode + " page");
                    webView.CoreWebView2.Reload();
                }
            }
            catch (Exception e) { Note("WARN  reload failed: " + e.Message); }
        }

        private void OnNewWindow(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            if (mode != "panel") return;
            e.Handled = true;
            try
            {
                Uri u;
                if (Uri.TryCreate(e.Uri, UriKind.Absolute, out u))
                {
                    string h = u.Host.ToLowerInvariant();
                    if (h == "bing.com" || h.EndsWith(".bing.com") || h == "rewards.microsoft.com") webView.CoreWebView2.Navigate(e.Uri);
                }
            }
            catch (Exception) { }
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string payload = "";
            try { payload = e.TryGetWebMessageAsString(); }
            catch (Exception) { payload = e.WebMessageAsJson; }
            if (host != null && !string.IsNullOrEmpty(payload)) host.HandleBinding("wv", payload);
        }

        private async Task PollSignInAsync()
        {
            if (signedInRaised || !ready) return;
            try
            {
                object[] cookies = await GetCookiesAsync().ConfigureAwait(true);
                if (cookies.Length != lastCookieCount) { lastCookieCount = cookies.Length; Note("INFO  sign in poll: " + cookies.Length + " cookies"); }
                if (!Program.IsSignedIn(cookies)) return;
                signedInRaised = true;
                if (pollTimer != null) { pollTimer.Stop(); pollTimer.Dispose(); pollTimer = null; }
                statusLabel.Text = "Signed in. Closing this window...";
                statusLabel.ForeColor = UiTheme.Ok;
                Note("INFO  signed in in the app window");
                Action<object[]> h = SignedIn;
                if (h != null) { try { h(cookies); } catch (Exception) { } }
                closeTimer = new System.Windows.Forms.Timer();
                closeTimer.Interval = 1200;
                closeTimer.Tick += delegate(object s, EventArgs ev)
                {
                    if (closeTimer != null) { closeTimer.Stop(); closeTimer.Dispose(); closeTimer = null; }
                    try { Close(); } catch (Exception) { }
                };
                closeTimer.Start();
            }
            catch (Exception ex) { Note("WARN  sign in poll failed: " + ex.Message); }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            try { if (pollTimer != null) { pollTimer.Stop(); pollTimer.Dispose(); pollTimer = null; } } catch (Exception) { }
            try { if (closeTimer != null) { closeTimer.Stop(); closeTimer.Dispose(); closeTimer = null; } } catch (Exception) { }
            base.OnFormClosing(e);
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            if (openCount > 0) openCount -= 1;
            try { if (host != null) { host.SaveStore(); } } catch (Exception) { }
            try { if (webView != null) webView.Dispose(); } catch (Exception) { }
            Action h = ClosedByUser;
            if (h != null) { try { h(); } catch (Exception) { } }
            base.OnFormClosed(e);
        }

        // ---- IPageHost ------------------------------------------------------

        public Task<string> OpenTabAsync(string url)
        {
            return Task.FromResult("wv-tab");
        }

        public Task CloseTargetAsync(string targetId)
        {
            return Task.FromResult(0);
        }

        public Task<object> EvaluateAsync(string sessionId, string expression)
        {
            return RunScriptAsync(expression);
        }

        public async Task EvaluateIgnoreErrorAsync(string sessionId, string expression)
        {
            try { await RunScriptAsync(expression).ConfigureAwait(false); }
            catch (Exception) { }
        }

        public Task SetCookieAsync(string sessionId, Dictionary<string, object> cookie)
        {
            if (cookie == null) return Task.FromResult(0);
            try
            {
                JavaScriptSerializer j = new JavaScriptSerializer();
                j.MaxJsonLength = int.MaxValue;
                string json = j.Serialize(cookie);
                return CallCdpAsync("Network.setCookie", json);
            }
            catch (Exception) { return Task.FromResult(0); }
        }

        public async Task<object[]> GetCookiesAsync()
        {
            List<object> all = new List<object>();
            try
            {
                string raw = await CallCdpAsync("Network.getAllCookies", "{}").ConfigureAwait(false);
                JavaScriptSerializer j = new JavaScriptSerializer();
                j.MaxJsonLength = int.MaxValue;
                Dictionary<string, object> d = j.DeserializeObject(raw ?? "") as Dictionary<string, object>;
                object[] list = d != null && d.ContainsKey("cookies") ? d["cookies"] as object[] : null;
                if (list != null)
                {
                    foreach (object o in list)
                    {
                        Dictionary<string, object> c = o as Dictionary<string, object>;
                        if (c == null) continue;
                        Dictionary<string, object> outC = new Dictionary<string, object>();
                        outC["name"] = c.ContainsKey("name") ? Convert.ToString(c["name"]) : "";
                        outC["value"] = c.ContainsKey("value") ? Convert.ToString(c["value"]) : "";
                        outC["domain"] = c.ContainsKey("domain") ? Convert.ToString(c["domain"]) : "";
                        outC["path"] = c.ContainsKey("path") ? Convert.ToString(c["path"]) : "/";
                        outC["secure"] = c.ContainsKey("secure") && c["secure"] != null && Convert.ToBoolean(c["secure"]);
                        outC["httpOnly"] = c.ContainsKey("httpOnly") && c["httpOnly"] != null && Convert.ToBoolean(c["httpOnly"]);
                        if (c.ContainsKey("sameSite") && c["sameSite"] != null) outC["sameSite"] = Convert.ToString(c["sameSite"]);
                        if (c.ContainsKey("expires") && c["expires"] != null)
                        {
                            double exp = 0;
                            try { exp = Convert.ToDouble(c["expires"]); } catch (Exception) { exp = 0; }
                            if (exp > 0) outC["expires"] = exp;
                        }
                        all.Add(outC);
                    }
                }
            }
            catch (Exception ex) { Note("WARN  cookie read failed: " + ex.Message); }
            return all.ToArray();
        }

        private Task<string> CallCdpAsync(string method, string paramsJson)
        {
            if (InvokeRequired)
            {
                TaskCompletionSource<string> tcs = new TaskCompletionSource<string>();
                try
                {
                    BeginInvoke(new Action(async delegate
                    {
                        try { string r = await CallCdpCoreAsync(method, paramsJson).ConfigureAwait(true); tcs.TrySetResult(r); }
                        catch (Exception e) { tcs.TrySetException(e); }
                    }));
                }
                catch (Exception e) { tcs.TrySetException(e); }
                return tcs.Task;
            }
            return CallCdpCoreAsync(method, paramsJson);
        }

        private async Task<string> CallCdpCoreAsync(string method, string paramsJson)
        {
            if (webView == null || webView.CoreWebView2 == null) return "";
            return await webView.CoreWebView2.CallDevToolsProtocolMethodAsync(method, paramsJson).ConfigureAwait(true);
        }

        public bool CanSyncCookies { get { return true; } }

        public string SessionUrl(string sessionId)
        {
            try
            {
                if (InvokeRequired) return Convert.ToString(Invoke(new Func<string>(delegate { return webView != null && webView.CoreWebView2 != null ? webView.CoreWebView2.Source : ""; })));
                return webView != null && webView.CoreWebView2 != null ? webView.CoreWebView2.Source : "";
            }
            catch (Exception) { return ""; }
        }

        public List<string> SessionIds()
        {
            return new List<string> { "wv" };
        }

        public void MapTab(string tabId, string targetId)
        {
            lock (tabLock) { tabs[tabId] = targetId; }
        }

        public string TakeTab(string tabId)
        {
            lock (tabLock)
            {
                if (!tabs.ContainsKey(tabId)) return null;
                string t = tabs[tabId];
                tabs.Remove(tabId);
                return t;
            }
        }

        // ---- scripts and cookies -------------------------------------------

        public Task<object> RunScriptAsync(string expression)
        {
            if (InvokeRequired)
            {
                TaskCompletionSource<object> tcs = new TaskCompletionSource<object>();
                try
                {
                    BeginInvoke(new Action(async delegate
                    {
                        try { object r = await RunScriptCoreAsync(expression).ConfigureAwait(true); tcs.TrySetResult(r); }
                        catch (Exception e) { tcs.TrySetException(e); }
                    }));
                }
                catch (Exception e) { tcs.TrySetException(e); }
                return tcs.Task;
            }
            return RunScriptCoreAsync(expression);
        }

        private async Task<object> RunScriptCoreAsync(string expression)
        {
            if (webView == null || webView.CoreWebView2 == null) return null;
            string r = await webView.CoreWebView2.ExecuteScriptAsync(expression).ConfigureAwait(true);
            return r;
        }

        public void PushStore(string key, string value)
        {
            try
            {
                string expr = "window.__raStoreSet(" + JsonStr(key) + "," + JsonStr(value) + ")";
                Task ignored = RunScriptAsync(expr);
            }
            catch (Exception) { }
        }

        public void PushStoreDel(string key)
        {
            try
            {
                string expr = "window.__raStoreDel(" + JsonStr(key) + ")";
                Task ignored = RunScriptAsync(expr);
            }
            catch (Exception) { }
        }

        public bool Ready { get { return ready; } }

        public async Task<string> DebugInfoAsync()
        {
            try
            {
                object r = await RunScriptAsync("(function(){try{var h=document.querySelector('#ra-host');var c=h&&h.shadowRoot?h.shadowRoot.querySelector('.card'):null;return JSON.stringify({href:location.href,ready:document.readyState,shim:!!window.__RA_SHIM__,app:!!window.__RA_APP__,viewer:!!window.__RA_VIEWER__,host:!!h,title:document.title,card:c?{cls:c.className,hidden:c.hidden,text:String(c.innerText||'').slice(0,160),tc:String(c.textContent||'').slice(0,160)}:null});}catch(e){return 'err '+e.message;}})()").ConfigureAwait(false);
                return Convert.ToString(r ?? "");
            }
            catch (Exception e) { return "debug err " + e.Message; }
        }

        public async Task<string> ReadPanelTextAsync()
        {
            try
            {
                object r = await RunScriptAsync("(function(){var h=document.querySelector('#ra-host');if(!h||!h.shadowRoot)return '';var c=h.shadowRoot.querySelector('.card');return String((c&&(c.innerText||c.textContent))||'').replace(/\\s+/g,' ').slice(0,600);})()").ConfigureAwait(false);
                return Convert.ToString(r ?? "");
            }
            catch (Exception) { return ""; }
        }

        public async Task<string> TestPanelAsync(int waitMs)
        {
            DateTime end = DateTime.UtcNow.AddMilliseconds(waitMs);
            string text = "";
            while (DateTime.UtcNow < end)
            {
                await Task.Delay(1000).ConfigureAwait(true);
                try
                {
                    object r = await RunScriptAsync("(function(){var h=document.querySelector('#ra-host');if(!h||!h.shadowRoot)return '';var c=h.shadowRoot.querySelector('.card');return String((c&&(c.innerText||c.textContent))||'').replace(/\\s+/g,' ').slice(0,600);})()").ConfigureAwait(true);
                    text = Convert.ToString(r ?? "");
                    if (text.IndexOf("Rewards Automator", StringComparison.OrdinalIgnoreCase) >= 0) break;
                }
                catch (Exception) { }
            }
            return text;
        }
    }
}
