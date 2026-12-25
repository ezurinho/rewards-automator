using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Win32;

namespace RewardsAutomator
{
    public class BrowserHost : IDisposable, IPageHost
    {
        public CdpClient Cdp;
        public Process Proc;
        public string ProfileDir = "";
        public string BrowserPath = "";
        public string InitialSessionId = "";
        public bool Headless = true;
        public readonly Dictionary<string, string> TabTargets = new Dictionary<string, string>();
        public readonly Dictionary<string, string> SessionTargets = new Dictionary<string, string>();
        public readonly Dictionary<string, string> SessionUrls = new Dictionary<string, string>();
        public readonly Dictionary<string, int> SessionLoadSeq = new Dictionary<string, int>();
        public readonly Dictionary<string, int> SessionInjectedSeq = new Dictionary<string, int>();
        public readonly HashSet<string> Sessions = new HashSet<string>();
        public readonly List<string> ConsoleLog = new List<string>();
        public readonly List<string> Errors = new List<string>();
        public readonly List<string> Targets = new List<string>();
        public Action<string> Log;
        public Action<string, string> BridgeCalled;
        public Func<string> StoreJson;
        public string ShimJs = "";
        public string UserScript = "";
        public bool InjectEnabled = true;
        private readonly object gate = new object();
        private int injectCount = 0;
        private int loadCount = 0;

        public int InjectCount { get { return injectCount; } }
        public int LoadCount { get { return loadCount; } }

        // 3.0.7: IPageHost, so the same GmHost code serves the hidden browser
        // and the app's own WebView2 panel window.
        public Task SetCookieAsync(string sessionId, Dictionary<string, object> cookie)
        {
            if (Cdp == null) return Task.FromResult(0);
            return Cdp.SendAsync("Network.setCookie", cookie, sessionId);
        }
        public bool CanSyncCookies { get { return Cdp != null; } }
        public string SessionUrl(string sessionId)
        {
            lock (gate) { return SessionUrls.ContainsKey(sessionId) ? SessionUrls[sessionId] : ""; }
        }
        public List<string> SessionIds()
        {
            lock (gate) { return new List<string>(Sessions); }
        }
        public void MapTab(string tabId, string targetId)
        {
            lock (gate) { TabTargets[tabId] = targetId; }
        }
        public string TakeTab(string tabId)
        {
            lock (gate)
            {
                if (!TabTargets.ContainsKey(tabId)) return null;
                string t = TabTargets[tabId];
                TabTargets.Remove(tabId);
                return t;
            }
        }

        private static JavaScriptSerializer NewJson()
        {
            JavaScriptSerializer j = new JavaScriptSerializer();
            j.MaxJsonLength = int.MaxValue;
            j.RecursionLimit = 200;
            return j;
        }

        private void Note(string line)
        {
            Action<string> h = Log;
            if (h != null) { try { h(line); } catch (Exception) { } }
        }

        public static string FindBrowser(string prefer)
        {
            string edge = FindEdge();
            string chrome = FindChrome();
            if (string.Equals(prefer, "chrome", StringComparison.OrdinalIgnoreCase)) return chrome ?? edge;
            return edge ?? chrome;
        }

        private static string RegPath(string exe)
        {
            string[] roots = new string[] {
                @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe,
                @"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\" + exe
            };
            foreach (string root in roots)
            {
                try
                {
                    object v = Registry.GetValue(@"HKEY_LOCAL_MACHINE\" + root, "", null);
                    string p = v as string;
                    if (!string.IsNullOrEmpty(p))
                    {
                        p = p.Trim().Trim('"');
                        if (File.Exists(p)) return p;
                    }
                }
                catch (Exception) { }
            }
            return null;
        }

        private static string FindEdge()
        {
            string reg = RegPath("msedge.exe");
            if (reg != null) return reg;
            List<string> dirs = new List<string>();
            try { dirs.Add(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86)); } catch (Exception) { }
            try { dirs.Add(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles)); } catch (Exception) { }
            try { dirs.Add(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)); } catch (Exception) { }
            foreach (string d in dirs)
            {
                if (string.IsNullOrEmpty(d)) continue;
                string p = Path.Combine(d, @"Microsoft\Edge\Application\msedge.exe");
                if (File.Exists(p)) return p;
            }
            foreach (string d in dirs)
            {
                if (string.IsNullOrEmpty(d)) continue;
                string core = Path.Combine(d, @"Microsoft\EdgeCore");
                if (!Directory.Exists(core)) continue;
                string best = null;
                Version bestVer = null;
                foreach (string sub in Directory.GetDirectories(core))
                {
                    string p = Path.Combine(sub, "msedge.exe");
                    if (!File.Exists(p)) continue;
                    Version v = null;
                    try { v = Version.Parse(Path.GetFileName(sub)); } catch (Exception) { v = null; }
                    if (best == null || (v != null && (bestVer == null || v > bestVer)))
                    {
                        best = p;
                        bestVer = v;
                    }
                }
                if (best != null) return best;
            }
            return null;
        }

        private static string FindChrome()
        {
            string reg = RegPath("chrome.exe");
            if (reg != null) return reg;
            List<string> dirs = new List<string>();
            try { dirs.Add(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles)); } catch (Exception) { }
            try { dirs.Add(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86)); } catch (Exception) { }
            try { dirs.Add(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)); } catch (Exception) { }
            foreach (string d in dirs)
            {
                if (string.IsNullOrEmpty(d)) continue;
                string p = Path.Combine(d, @"Google\Chrome\Application\chrome.exe");
                if (File.Exists(p)) return p;
            }
            return null;
        }

        public async Task LaunchAsync(bool headless, string profileDir, string startUrl, string prefer)
        {
            Headless = headless;
            ProfileDir = profileDir;
            Directory.CreateDirectory(profileDir);
            string portFile = Path.Combine(profileDir, "DevToolsActivePort");
            // 3.0.6: a browser left over from a crashed run keeps this profile
            // open. Reuse it when its debug port still answers; otherwise close
            // only the processes that use this profile and start fresh.
            if (await TryReuseAsync(portFile, startUrl).ConfigureAwait(false)) return;
            KillProfileBrowsers(profileDir);
            try { if (File.Exists(portFile)) File.Delete(portFile); } catch (Exception) { }
            string first = FindBrowser(prefer);
            string other = string.Equals(prefer, "chrome", StringComparison.OrdinalIgnoreCase) ? FindEdge() : FindChrome();
            List<string> candidates = new List<string>();
            if (!string.IsNullOrEmpty(first)) candidates.Add(first);
            if (!string.IsNullOrEmpty(other) && other != first) candidates.Add(other);
            if (candidates.Count == 0) throw new Exception("No Edge or Chrome was found on this PC.");
            Exception last = null;
            // 3.0.7: Edge can close once at start (a crash bubble, a slow
            // first run, an update). Every browser gets two tries before the
            // next one is used, and every try is in app.log.
            foreach (string cand in candidates)
            {
                for (int attempt = 1; attempt <= 2; attempt += 1)
                {
                    Exception err = null;
                    try
                    {
                        Note("INFO  browser try " + attempt + "/2: " + cand);
                        await LaunchOneAsync(headless, profileDir, startUrl, cand).ConfigureAwait(false);
                        return;
                    }
                    catch (Exception e) { err = e; last = e; }
                    Note("WARN  browser try " + attempt + "/2 failed: " + cand + " -> " + err.Message);
                    try { CloseAsync().Wait(4000); } catch (Exception) { }
                    try { if (File.Exists(portFile)) File.Delete(portFile); } catch (Exception) { }
                    if (attempt < 2) await Task.Delay(1500).ConfigureAwait(false);
                }
            }
            throw last ?? new Exception("No Edge or Chrome was found on this PC.");
        }

        private async Task<bool> TryReuseAsync(string portFile, string startUrl)
        {
            CdpClient probe = null;
            try
            {
                if (!File.Exists(portFile)) return false;
                string[] lines = File.ReadAllLines(portFile);
                if (lines.Length < 2) return false;
                int port = 0;
                int.TryParse(lines[0].Trim(), out port);
                string wsPath = lines[1].Trim();
                if (port <= 0 || wsPath.Length == 0) return false;
                probe = new CdpClient();
                probe.Event += OnEvent;
                await probe.ConnectAsync("ws://127.0.0.1:" + port + wsPath).ConfigureAwait(false);
                Dictionary<string, object> ver = await probe.SendAsync("Browser.getVersion", null, null, 4000).ConfigureAwait(false);
                if (ver == null || !ver.ContainsKey("product")) { probe.Dispose(); return false; }
                Cdp = probe;
                Note("reusing browser on port " + port + " (" + Convert.ToString(ver["product"]) + ")");
                await AttachFirstPageAsync(startUrl).ConfigureAwait(false);
                return true;
            }
            catch (Exception)
            {
                try { if (probe != null) probe.Dispose(); } catch (Exception) { }
                return false;
            }
        }

        private void KillProfileBrowsers(string profileDir)
        {
            try
            {
                string needle = profileDir.ToLowerInvariant();
                string query = "SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name = 'msedge.exe' OR Name = 'chrome.exe'";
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
                            if (!p.HasExited) { Note("closing stale browser pid " + pid); p.Kill(); }
                        }
                        catch (Exception) { }
                    }
                }
            }
            catch (Exception e) { Note("stale browser check failed: " + e.Message); }
        }

        private async Task LaunchOneAsync(bool headless, string profileDir, string startUrl, string browserPath)
        {
            BrowserPath = browserPath;
            string portFile = Path.Combine(profileDir, "DevToolsActivePort");
            string args = "--remote-debugging-port=0 --user-data-dir=\"" + profileDir + "\" --no-first-run --no-default-browser-check --hide-crash-restore-bubble --disable-session-crashed-bubble --disable-features=msEdgeFirstRunExperience,msEdgeSidebarV2 --window-size=1280,900 --lang=en-US";
            if (headless) args += " --headless=new --disable-gpu";
            args += " about:blank";
            ProcessStartInfo psi = new ProcessStartInfo(BrowserPath, args);
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            Proc = Process.Start(psi);
            Note("browser started pid " + Proc.Id + " " + BrowserPath);
            int port = 0;
            string wsPath = "";
            for (int i = 0; i < 300; i++)
            {
                if (Proc.HasExited) throw new Exception("The browser closed at start (exit " + Proc.ExitCode + ").");
                if (File.Exists(portFile))
                {
                    try
                    {
                        string[] lines = File.ReadAllLines(portFile);
                        if (lines.Length >= 2)
                        {
                            int.TryParse(lines[0].Trim(), out port);
                            wsPath = lines[1].Trim();
                            if (port > 0 && wsPath.Length > 0) break;
                        }
                    }
                    catch (Exception) { }
                }
                await Task.Delay(100).ConfigureAwait(false);
            }
            if (port <= 0) throw new Exception("The browser did not open the debug port.");
            Note("debug port " + port);
            Cdp = new CdpClient();
            Cdp.Event += OnEvent;
            await Cdp.ConnectAsync("ws://127.0.0.1:" + port + wsPath).ConfigureAwait(false);
            try
            {
                Dictionary<string, object> ver = await Cdp.SendAsync("Browser.getVersion", null, null, 4000).ConfigureAwait(false);
                if (ver != null && ver.ContainsKey("product")) Note("INFO  browser ready: " + Convert.ToString(ver["product"]));
            }
            catch (Exception) { }
            await AttachFirstPageAsync(startUrl).ConfigureAwait(false);
        }

        private async Task AttachFirstPageAsync(string startUrl)
        {
            Dictionary<string, object> list = await Cdp.SendAsync("Target.getTargets", null, null).ConfigureAwait(false);
            string targetId = null;
            object[] infos = list.ContainsKey("targetInfos") ? list["targetInfos"] as object[] : null;
            if (infos != null)
            {
                foreach (object o in infos)
                {
                    Dictionary<string, object> ti = o as Dictionary<string, object>;
                    if (ti == null) continue;
                    string type = ti.ContainsKey("type") ? Convert.ToString(ti["type"]) : "";
                    if (type == "page") { targetId = Convert.ToString(ti["targetId"]); break; }
                }
            }
            if (targetId == null)
            {
                Dictionary<string, object> made = await Cdp.SendAsync("Target.createTarget", new Dictionary<string, object> { { "url", "about:blank" } }, null).ConfigureAwait(false);
                targetId = Convert.ToString(made["targetId"]);
            }
            await AttachTargetAsync(targetId, true).ConfigureAwait(false);
            Note("attached " + InitialSessionId);
            if (!string.IsNullOrEmpty(startUrl) && startUrl != "about:blank")
            {
                await NavigateAsync(InitialSessionId, startUrl).ConfigureAwait(false);
            }
        }

        public async Task<string> AttachTargetAsync(string targetId, bool initial)
        {
            Dictionary<string, object> res = await Cdp.SendAsync("Target.attachToTarget", new Dictionary<string, object> { { "targetId", targetId }, { "flatten", true } }, null).ConfigureAwait(false);
            string sid = Convert.ToString(res["sessionId"]);
            lock (gate)
            {
                Sessions.Add(sid);
                SessionTargets[sid] = targetId;
                SessionUrls[sid] = "";
                SessionLoadSeq[sid] = 0;
                SessionInjectedSeq[sid] = -1;
                if (!Targets.Contains(targetId)) Targets.Add(targetId);
            }
            if (initial) InitialSessionId = sid;
            await Cdp.SendAsync("Page.enable", null, sid).ConfigureAwait(false);
            await Cdp.SendAsync("Runtime.enable", null, sid).ConfigureAwait(false);
            await Cdp.SendAsync("Network.enable", null, sid).ConfigureAwait(false);
            await Cdp.SendAsync("Runtime.addBinding", new Dictionary<string, object> { { "name", "__raBridge" } }, sid).ConfigureAwait(false);
            try
            {
                string info = Convert.ToString(await EvaluateAsync(sid, "location.href + '\\n' + document.readyState").ConfigureAwait(false));
                string[] parts = (info ?? "").Split('\n');
                string url = parts.Length > 0 ? parts[0] : "";
                string ready = parts.Length > 1 ? parts[1] : "";
                lock (gate) { SessionUrls[sid] = url; }
                if (InjectEnabled && IsInjectable(url) && (ready == "complete" || ready == "interactive"))
                {
                    int seq;
                    lock (gate) { seq = SessionLoadSeq[sid]; SessionInjectedSeq[sid] = seq; }
                    Task ignored = Task.Run(new Func<Task>(() => InjectAsync(sid, seq)));
                }
            }
            catch (Exception) { }
            return sid;
        }

        public async Task NavigateAsync(string sessionId, string url)
        {
            await Cdp.SendAsync("Page.navigate", new Dictionary<string, object> { { "url", url } }, sessionId).ConfigureAwait(false);
        }

        public async Task<object> EvaluateAsync(string sessionId, string expression)
        {
            return await EvaluateAsync(sessionId, expression, 20000).ConfigureAwait(false);
        }

        public async Task<object> EvaluateAsync(string sessionId, string expression, int timeoutMs)
        {
            Dictionary<string, object> res = await Cdp.SendAsync("Runtime.evaluate", new Dictionary<string, object> {
                { "expression", expression }, { "returnByValue", true }, { "awaitPromise", true }
            }, sessionId, timeoutMs).ConfigureAwait(false);
            object ex;
            if (res.TryGetValue("exceptionDetails", out ex) && ex != null)
            {
                throw new Exception(DescribeException(ex));
            }
            Dictionary<string, object> result = res.ContainsKey("result") ? res["result"] as Dictionary<string, object> : null;
            if (result == null) return null;
            object value;
            return result.TryGetValue("value", out value) ? value : null;
        }

        public async Task EvaluateIgnoreErrorAsync(string sessionId, string expression)
        {
            try { await EvaluateAsync(sessionId, expression).ConfigureAwait(false); }
            catch (Exception) { }
        }

        private static string DescribeException(object ex)
        {
            Dictionary<string, object> d = ex as Dictionary<string, object>;
            if (d == null) return Convert.ToString(ex);
            string text = d.ContainsKey("text") ? Convert.ToString(d["text"]) : "exception";
            Dictionary<string, object> e = d.ContainsKey("exception") ? d["exception"] as Dictionary<string, object> : null;
            if (e != null && e.ContainsKey("description")) text += ": " + Convert.ToString(e["description"]);
            return text;
        }

        public async Task<string> OpenTabAsync(string url)
        {
            Dictionary<string, object> res = await Cdp.SendAsync("Target.createTarget", new Dictionary<string, object> { { "url", url } }, null).ConfigureAwait(false);
            string targetId = Convert.ToString(res["targetId"]);
            await AttachTargetAsync(targetId, false).ConfigureAwait(false);
            return targetId;
        }

        public async Task CloseTargetAsync(string targetId)
        {
            try { await Cdp.SendAsync("Target.closeTarget", new Dictionary<string, object> { { "targetId", targetId } }, null).ConfigureAwait(false); }
            catch (Exception) { }
        }

        public async Task<object[]> GetCookiesAsync(string sessionId)
        {
            Dictionary<string, object> res = await Cdp.SendAsync("Network.getAllCookies", null, sessionId).ConfigureAwait(false);
            return res.ContainsKey("cookies") ? res["cookies"] as object[] : new object[0];
        }

        public async Task SetCookiesAsync(string sessionId, object[] cookies)
        {
            if (cookies == null) return;
            foreach (object o in cookies)
            {
                Dictionary<string, object> c = o as Dictionary<string, object>;
                if (c == null) continue;
                Dictionary<string, object> p = new Dictionary<string, object>();
                p["name"] = c.ContainsKey("name") ? Convert.ToString(c["name"]) : "";
                p["value"] = c.ContainsKey("value") ? Convert.ToString(c["value"]) : "";
                p["domain"] = c.ContainsKey("domain") ? Convert.ToString(c["domain"]) : "";
                p["path"] = c.ContainsKey("path") ? Convert.ToString(c["path"]) : "/";
                p["secure"] = c.ContainsKey("secure") && Convert.ToBoolean(c["secure"]);
                p["httpOnly"] = c.ContainsKey("httpOnly") && Convert.ToBoolean(c["httpOnly"]);
                bool secure = c.ContainsKey("secure") && c["secure"] != null && Convert.ToBoolean(c["secure"]);
                if (c.ContainsKey("sameSite") && c["sameSite"] != null)
                {
                    string ss = Convert.ToString(c["sameSite"]).ToLowerInvariant();
                    if (ss == "none" || ss == "no_restriction") { if (secure) p["sameSite"] = "None"; }
                    else if (ss == "lax") p["sameSite"] = "Lax";
                    else if (ss == "strict") p["sameSite"] = "Strict";
                }
                if (c.ContainsKey("expires") && c["expires"] != null)
                {
                    double exp = 0;
                    try { exp = Convert.ToDouble(c["expires"]); } catch (Exception) { exp = 0; }
                    if (exp > 0) p["expires"] = exp;
                }
                try { await Cdp.SendAsync("Network.setCookie", p, sessionId).ConfigureAwait(false); }
                catch (Exception) { }
            }
        }

        public static bool IsInjectable(string url)
        {
            if (string.IsNullOrEmpty(url)) return false;
            Uri u;
            if (!Uri.TryCreate(url, UriKind.Absolute, out u)) return false;
            if (u.Scheme != "https" && u.Scheme != "http") return false;
            string host = u.Host.ToLowerInvariant();
            if (host == "bing.com" || host.EndsWith(".bing.com")) return true;
            if (host == "rewards.microsoft.com") return true;
            return false;
        }

        public static string ShortUrl(string url)
        {
            if (string.IsNullOrEmpty(url)) return "";
            try
            {
                Uri u = new Uri(url);
                string s = u.Host + u.PathAndQuery;
                if (s.Length > 110) s = s.Substring(0, 110) + "...";
                return s;
            }
            catch (Exception) { return url.Length > 110 ? url.Substring(0, 110) : url; }
        }

        private void OnEvent(string method, string sessionId, Dictionary<string, object> prms)
        {
            if (method == "Page.frameNavigated")
            {
                Dictionary<string, object> frame = prms.ContainsKey("frame") ? prms["frame"] as Dictionary<string, object> : null;
                if (frame == null) return;
                bool main = !frame.ContainsKey("parentId") || frame["parentId"] == null || Convert.ToString(frame["parentId"]) == "";
                if (!main) return;
                string url = frame.ContainsKey("url") ? Convert.ToString(frame["url"]) : "";
                lock (gate) { if (sessionId != null) SessionUrls[sessionId] = url; }
                return;
            }
            if (method == "Page.loadEventFired")
            {
                if (sessionId == null) return;
                int seq;
                string url;
                lock (gate)
                {
                    seq = (SessionLoadSeq.ContainsKey(sessionId) ? SessionLoadSeq[sessionId] : 0) + 1;
                    SessionLoadSeq[sessionId] = seq;
                    url = SessionUrls.ContainsKey(sessionId) ? SessionUrls[sessionId] : "";
                    Interlocked.Increment(ref loadCount);
                    if (!InjectEnabled || !IsInjectable(url)) return;
                    if (SessionInjectedSeq.ContainsKey(sessionId) && SessionInjectedSeq[sessionId] == seq) return;
                    SessionInjectedSeq[sessionId] = seq;
                }
                Task ignored = Task.Run(new Func<Task>(() => InjectAsync(sessionId, seq)));
                return;
            }
            if (method == "Runtime.bindingCalled")
            {
                string name = prms.ContainsKey("name") ? Convert.ToString(prms["name"]) : "";
                if (name != "__raBridge") return;
                string payload = prms.ContainsKey("payload") ? Convert.ToString(prms["payload"]) : "";
                Action<string, string> h = BridgeCalled;
                if (h != null) { try { h(sessionId, payload); } catch (Exception) { } }
                return;
            }
            if (method == "Runtime.consoleAPICalled")
            {
                string type = prms.ContainsKey("type") ? Convert.ToString(prms["type"]) : "log";
                object[] args = prms.ContainsKey("args") ? prms["args"] as object[] : null;
                List<string> bits = new List<string>();
                if (args != null)
                {
                    foreach (object a in args)
                    {
                        Dictionary<string, object> d = a as Dictionary<string, object>;
                        if (d == null) { bits.Add(Convert.ToString(a)); continue; }
                        if (d.ContainsKey("value") && d["value"] != null) bits.Add(Convert.ToString(d["value"]));
                        else if (d.ContainsKey("description") && d["description"] != null) bits.Add(Convert.ToString(d["description"]));
                    }
                }
                string line = type + ": " + string.Join(" ", bits.ToArray());
                lock (gate)
                {
                    if (ConsoleLog.Count < 600) ConsoleLog.Add(line);
                    if (type == "error" && Errors.Count < 200) Errors.Add(line);
                }
                return;
            }
            if (method == "Runtime.exceptionThrown")
            {
                Dictionary<string, object> det = prms.ContainsKey("exceptionDetails") ? prms["exceptionDetails"] as Dictionary<string, object> : null;
                string line = det != null ? DescribeException(det) : "exception";
                lock (gate) { if (Errors.Count < 200) Errors.Add(line); }
                return;
            }
            if (method == "Target.targetDestroyed")
            {
                string targetId = prms.ContainsKey("targetId") ? Convert.ToString(prms["targetId"]) : "";
                lock (gate)
                {
                    List<string> drop = new List<string>();
                    foreach (KeyValuePair<string, string> kv in SessionTargets) { if (kv.Value == targetId) drop.Add(kv.Key); }
                    foreach (string sid in drop) { Sessions.Remove(sid); SessionTargets.Remove(sid); }
                    List<string> tabs = new List<string>();
                    foreach (KeyValuePair<string, string> kv in TabTargets) { if (kv.Value == targetId) tabs.Add(kv.Key); }
                    foreach (string t in tabs) TabTargets.Remove(t);
                }
                return;
            }
            if (method == "Inspector.targetCrashed")
            {
                lock (gate) { if (Errors.Count < 200) Errors.Add("target crashed: " + sessionId); }
                return;
            }
        }

        public async Task InjectAsync(string sessionId, int seq)
        {
            string url = "";
            try { url = Convert.ToString(await EvaluateAsync(sessionId, "location.href").ConfigureAwait(false)); }
            catch (Exception) { return; }
            if (!IsInjectable(url)) return;
            string store = StoreJson != null ? StoreJson() : "{}";
            string appVer = Program.AppVersion();
            string expr = "window.__RA_APP__ = " + NewJson().Serialize(appVer) + ";\nwindow.__RA_STORE__ = " + store + ";\n" + ShimJs + "\n" + UserScript + "\n//# sourceURL=rewards-automator.user.js";
            try
            {
                Dictionary<string, object> res = await Cdp.SendAsync("Runtime.evaluate", new Dictionary<string, object> {
                    { "expression", expr }, { "returnByValue", false }
                }, sessionId, 45000).ConfigureAwait(false);
                object ex;
                if (res.TryGetValue("exceptionDetails", out ex) && ex != null)
                {
                    lock (gate) { if (Errors.Count < 200) Errors.Add("inject: " + DescribeException(ex)); }
                    Note("inject error on " + ShortUrl(url) + ": " + DescribeException(ex));
                    return;
                }
                Interlocked.Increment(ref injectCount);
                Note("inject " + ShortUrl(url));
            }
            catch (Exception e)
            {
                Note("inject failed on " + ShortUrl(url) + ": " + e.Message);
            }
        }

        public async Task CloseAsync()
        {
            Note("closing browser");
            try
            {
                if (Cdp != null && !Cdp.Closed)
                {
                    Task<Dictionary<string, object>> closeTask = Cdp.SendAsync("Browser.close", null, null);
                    await Task.WhenAny(closeTask, Task.Delay(1500)).ConfigureAwait(false);
                }
            }
            catch (Exception) { }
            try { if (Cdp != null) Cdp.Dispose(); } catch (Exception) { }
            Cdp = null;
            try
            {
                if (Proc != null && !Proc.HasExited)
                {
                    Proc.WaitForExit(1500);
                    if (!Proc.HasExited) KillTree(Proc.Id);
                }
            }
            catch (Exception) { }
            Proc = null;
        }

        private static void KillTree(int pid)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("taskkill", "/PID " + pid + " /T /F");
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;
                Process p = Process.Start(psi);
                if (p != null) p.WaitForExit(3000);
            }
            catch (Exception) { }
        }

        public void Dispose()
        {
            try { CloseAsync().Wait(4000); } catch (Exception) { }
        }
    }
}
