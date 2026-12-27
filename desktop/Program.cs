using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace RewardsAutomator
{
    public static class Program
    {
        public static Mutex SingleMutex = null;

        public static string ReadResource(string name)
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream s = asm.GetManifestResourceStream(name))
            {
                if (s == null) return "";
                using (StreamReader r = new StreamReader(s, Encoding.UTF8))
                {
                    return r.ReadToEnd();
                }
            }
        }

        public static byte[] ReadResourceBytes(string name)
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream s = asm.GetManifestResourceStream(name))
            {
                if (s == null) return null;
                byte[] buf = new byte[s.Length];
                int off = 0;
                while (off < buf.Length)
                {
                    int n = s.Read(buf, off, buf.Length - off);
                    if (n <= 0) break;
                    off += n;
                }
                return buf;
            }
        }

        public static string AppVersion()
        {
            try
            {
                Version v = Assembly.GetExecutingAssembly().GetName().Version;
                if (v != null) return v.Major + "." + v.Minor + "." + v.Build;
            }
            catch (Exception) { }
            return "0.0.0";
        }

        public static string ScriptVersion(string text)
        {
            try
            {
                Match m = Regex.Match(text ?? "", @"@version\s+([0-9][0-9.]*)");
                return m.Success ? m.Groups[1].Value : "";
            }
            catch (Exception) { return ""; }
        }

        public static int CompareVersions(string a, string b)
        {
            string[] pa = (a ?? "").TrimStart('v', 'V').Split('.');
            string[] pb = (b ?? "").TrimStart('v', 'V').Split('.');
            int n = Math.Max(pa.Length, pb.Length);
            for (int i = 0; i < n; i++)
            {
                int x = 0, y = 0;
                if (i < pa.Length) int.TryParse(pa[i], out x);
                if (i < pb.Length) int.TryParse(pb[i], out y);
                if (x != y) return x < y ? -1 : 1;
            }
            return 0;
        }

        // 3.0.6: the exe embeds the script, but the app also keeps a newer
        // script it downloaded from GitHub in its data folder. That way a
        // script update reaches the laptop without downloading the exe again.
        public static string LoadUserScript(string dataDir, out string source)
        {
            string embedded = ReadResource("RewardsAutomator.user.js");
            source = "embedded";
            try
            {
                string cachedPath = Path.Combine(dataDir, "userscript.js");
                if (File.Exists(cachedPath))
                {
                    string cached = File.ReadAllText(cachedPath, Encoding.UTF8);
                    string cv = ScriptVersion(cached);
                    if (cv.Length > 0 && CompareVersions(cv, ScriptVersion(embedded)) > 0)
                    {
                        source = "cached";
                        return cached;
                    }
                }
            }
            catch (Exception) { }
            return embedded;
        }

        public static async Task<Dictionary<string, object>> UpdateUserScriptAsync(string dataDir)
        {
            Dictionary<string, object> res = new Dictionary<string, object>();
            string embedded = ReadResource("RewardsAutomator.user.js");
            string best = embedded;
            string bestSource = "embedded";
            string cachedPath = Path.Combine(dataDir, "userscript.js");
            try
            {
                if (File.Exists(cachedPath))
                {
                    string cached = File.ReadAllText(cachedPath, Encoding.UTF8);
                    string cv = ScriptVersion(cached);
                    if (cv.Length > 0 && CompareVersions(cv, ScriptVersion(best)) > 0) { best = cached; bestSource = "cached"; }
                }
            }
            catch (Exception) { }
            res["before"] = ScriptVersion(best);
            res["source"] = bestSource;
            string[] urls = new string[] {
                "https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js",
                "https://raw.githubusercontent.com/ezurinho/rewards-automator/main/rewards-automator.user.js"
            };
            string fetched = "";
            string fetchedFrom = "";
            string fetchedSha = "";
            foreach (string url in urls)
            {
                try
                {
                    using (HttpClient c = new HttpClient())
                    {
                        c.Timeout = TimeSpan.FromSeconds(12);
                        c.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", GmHost.DesktopUserAgent);
                        byte[] raw = await c.GetByteArrayAsync(url).ConfigureAwait(false);
                        string text = Encoding.UTF8.GetString(raw);
                        if (ScriptVersion(text).Length > 0) { fetched = text; fetchedFrom = url; fetchedSha = Sha256Hex(raw); break; }
                    }
                }
                catch (Exception e) { res["error"] = e.Message; }
            }
            if (fetched.Length == 0)
            {
                res["ok"] = false;
                res["version"] = ScriptVersion(best);
                return res;
            }
            string fv = ScriptVersion(fetched);
            res["latest"] = fv;
            res["from"] = fetchedFrom;
            res["sha256"] = fetchedSha;
            if (CompareVersions(fv, ScriptVersion(best)) > 0)
            {
                // 3.43.0: the downloaded script must match SHA256SUMS.txt of its release tag.
                string sums = "";
                string[] sumUrls = new string[] {
                    "https://github.com/ezurinho/rewards-automator/releases/download/v" + fv + "/SHA256SUMS.txt",
                    "https://raw.githubusercontent.com/ezurinho/rewards-automator/v" + fv + "/SHA256SUMS.txt"
                };
                foreach (string su in sumUrls)
                {
                    try
                    {
                        using (HttpClient c = new HttpClient())
                        {
                            c.Timeout = TimeSpan.FromSeconds(12);
                            c.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", GmHost.DesktopUserAgent);
                            sums = await c.GetStringAsync(su).ConfigureAwait(false);
                            if (sums.Length > 0) break;
                        }
                    }
                    catch (Exception) { }
                }
                string want = SumFor(sums, "rewards-automator.user.js");
                if (want.Length == 0) { res["error"] = "no checksum for the userscript"; res["ok"] = false; res["version"] = ScriptVersion(best); return res; }
                if (!string.Equals(want, fetchedSha, StringComparison.OrdinalIgnoreCase)) { res["error"] = "sha256 mismatch"; res["ok"] = false; res["version"] = ScriptVersion(best); return res; }
                try
                {
                    Directory.CreateDirectory(dataDir);
                    File.WriteAllText(cachedPath, fetched, new UTF8Encoding(false));
                    res["saved"] = true;
                    res["version"] = fv;
                    res["ok"] = true;
                    return res;
                }
                catch (Exception e) { res["error"] = e.Message; }
            }
            res["saved"] = false;
            res["version"] = ScriptVersion(best);
            res["ok"] = true;
            return res;
        }

        // ---- 3.0.7: the exe updates itself ---------------------------------
        // At start the app asks GitHub for the latest release. When the exe
        // asset is newer, it downloads it, checks the size, the MZ header and
        // the sha256 GitHub reports, and replaces itself: the running exe is
        // renamed to .old, the new file takes its place and the new exe starts
        // again in the tray. No manual download.
        public static string Sha256Hex(byte[] bytes)
        {
            using (SHA256 sha = SHA256.Create())
            {
                byte[] h = sha.ComputeHash(bytes);
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < h.Length; i += 1) sb.Append(h[i].ToString("x2"));
                return sb.ToString();
            }
        }

        // 3.43.0: read one hash from a SHA256SUMS.txt text ("<hex> *<name>").
        public static string SumFor(string sumsText, string name)
        {
            if (string.IsNullOrEmpty(sumsText)) return "";
            string[] lines = sumsText.Replace("\r", "").Split('\n');
            foreach (string raw in lines)
            {
                string line = raw.Trim();
                if (line.Length == 0) continue;
                if (line.IndexOf(name, StringComparison.Ordinal) < 0) continue;
                string[] parts = line.Split(new char[] { ' ', '\t', '*' }, StringSplitOptions.RemoveEmptyEntries);
                if (parts.Length > 0) return parts[0].ToLowerInvariant();
            }
            return "";
        }

        public static async Task<Dictionary<string, object>> CheckExeUpdateAsync(string dataDir)
        {
            Dictionary<string, object> res = new Dictionary<string, object>();
            res["current"] = AppVersion();
            res["newer"] = false;
            res["saved"] = false;
            res["ok"] = false;
            try
            {
                string json = "";
                using (HttpClient c = new HttpClient())
                {
                    c.Timeout = TimeSpan.FromSeconds(15);
                    c.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", GmHost.DesktopUserAgent);
                    c.DefaultRequestHeaders.TryAddWithoutValidation("Accept", "application/vnd.github+json");
                    json = await c.GetStringAsync("https://api.github.com/repos/ezurinho/rewards-automator/releases/latest").ConfigureAwait(false);
                }
                JavaScriptSerializer j = new JavaScriptSerializer();
                j.MaxJsonLength = int.MaxValue;
                Dictionary<string, object> rel = j.DeserializeObject(json) as Dictionary<string, object>;
                if (rel == null) { res["error"] = "bad release json"; return res; }
                string tag = rel.ContainsKey("tag_name") ? Convert.ToString(rel["tag_name"]) : "";
                string latest = tag.TrimStart('v', 'V');
                res["latest"] = latest;
                if (latest.Length == 0) { res["ok"] = true; return res; }
                if (!Regex.IsMatch(latest, @"^[0-9]+(\.[0-9]+)+$")) { res["error"] = "bad version tag"; return res; }
                if (CompareVersions(latest, AppVersion()) <= 0) { res["ok"] = true; return res; }
                res["newer"] = true;
                string url = "";
                long size = 0;
                string digest = "";
                object[] assets = rel.ContainsKey("assets") ? rel["assets"] as object[] : null;
                if (assets != null)
                {
                    foreach (object o in assets)
                    {
                        Dictionary<string, object> a = o as Dictionary<string, object>;
                        if (a == null) continue;
                        string name = a.ContainsKey("name") ? Convert.ToString(a["name"]) : "";
                        if (name != "RewardsAutomator.exe") continue;
                        url = a.ContainsKey("browser_download_url") ? Convert.ToString(a["browser_download_url"]) : "";
                        if (a.ContainsKey("size") && a["size"] != null) { try { size = Convert.ToInt64(a["size"]); } catch (Exception) { } }
                        if (a.ContainsKey("digest") && a["digest"] != null) digest = Convert.ToString(a["digest"]);
                    }
                }
                res["url"] = url;
                res["size"] = size;
                if (url.Length == 0) { res["error"] = "no exe asset in the release"; return res; }
                string dir = Path.Combine(dataDir, "update");
                Directory.CreateDirectory(dir);
                string tmp = Path.Combine(dir, "RewardsAutomator.exe.dl");
                string dest = Path.Combine(dir, "RewardsAutomator.exe");
                byte[] bytes = null;
                using (HttpClient c = new HttpClient())
                {
                    c.Timeout = TimeSpan.FromMinutes(3);
                    c.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", GmHost.DesktopUserAgent);
                    bytes = await c.GetByteArrayAsync(url).ConfigureAwait(false);
                }
                if (bytes == null || bytes.Length < 500000) { res["error"] = "file too small"; return res; }
                if (bytes[0] != (byte)'M' || bytes[1] != (byte)'Z') { res["error"] = "not a Windows exe"; return res; }
                string sha = Sha256Hex(bytes);
                res["sha256"] = sha;
                res["bytes"] = bytes.Length;
                if (!digest.StartsWith("sha256:", StringComparison.OrdinalIgnoreCase)) { res["error"] = "no sha256 digest in the release"; return res; }
                if (!string.Equals(digest.Substring(7), sha, StringComparison.OrdinalIgnoreCase))
                {
                    res["error"] = "sha256 mismatch";
                    return res;
                }
                File.WriteAllBytes(tmp, bytes);
                if (File.Exists(dest)) File.Delete(dest);
                File.Move(tmp, dest);
                res["path"] = dest;
                res["saved"] = true;
                res["ok"] = true;
                return res;
            }
            catch (Exception e) { res["error"] = e.Message; return res; }
        }

        public static bool SwapExe(string newPath, string targetPath, out string error)
        {
            error = "";
            string old = targetPath + ".old";
            try
            {
                if (!File.Exists(newPath)) { error = "new exe missing"; return false; }
                try { if (File.Exists(old)) File.Delete(old); } catch (Exception) { }
                File.Move(targetPath, old);
                try { File.Move(newPath, targetPath); }
                catch (Exception e)
                {
                    error = e.Message;
                    try { File.Move(old, targetPath); } catch (Exception) { }
                    return false;
                }
                return true;
            }
            catch (Exception e) { error = e.Message; return false; }
        }

        public static void StartExe(string path, string args)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(path, args ?? "");
                psi.UseShellExecute = false;
                psi.WorkingDirectory = Path.GetDirectoryName(path) ?? "";
                Process.Start(psi);
            }
            catch (Exception) { }
        }

        public static void CleanupOldExe()
        {
            try
            {
                string old = Application.ExecutablePath + ".old";
                if (File.Exists(old)) File.Delete(old);
            }
            catch (Exception) { }
        }

        // 3.0.8: reset the browser data: close the hidden browser processes on
        // the app profile, close stale WebView2 processes, delete the browser
        // profile folder and the WebView2 folder. The saved sign in
        // (cookies.json) is kept.
        public static Dictionary<string, object> RepairData(string dataDir, string profileDir, Action<string> log)
        {
            Dictionary<string, object> res = new Dictionary<string, object>();
            List<string> removed = new List<string>();
            List<string> errors = new List<string>();
            try
            {
                BrowserHost h = new BrowserHost();
                h.Log = log;
                h.KillProfileBrowsers(profileDir);
            }
            catch (Exception e) { errors.Add("browser close: " + e.Message); }
            string udf = Path.Combine(dataDir, "webview");
            try { WebWindow.KillStale(udf, log); } catch (Exception e) { errors.Add("webview close: " + e.Message); }
            Thread.Sleep(600);
            string[] dirs = new string[] { profileDir, udf };
            foreach (string d in dirs)
            {
                try
                {
                    if (Directory.Exists(d))
                    {
                        Directory.Delete(d, true);
                        removed.Add(d);
                        if (log != null) { try { log("INFO  repair removed " + d); } catch (Exception) { } }
                    }
                }
                catch (Exception e)
                {
                    errors.Add(d + ": " + e.Message);
                    if (log != null) { try { log("WARN  repair could not remove " + d + ": " + e.Message); } catch (Exception) { } }
                }
            }
            res["ok"] = errors.Count == 0;
            res["removed"] = removed.ToArray();
            res["errors"] = errors.ToArray();
            return res;
        }

        // 3.0.7: a downloaded exe that is newer than this one replaces it at
        // start, before the window opens. The new exe starts in the tray.
        public static bool TryStartupReplace(string dataDir)
        {
            try
            {
                string dest = Path.Combine(dataDir, "update", "RewardsAutomator.exe");
                if (!File.Exists(dest)) return false;
                string self = Application.ExecutablePath;
                if (string.Equals(Path.GetFullPath(dest), Path.GetFullPath(self), StringComparison.OrdinalIgnoreCase)) return false;
                string fv = "";
                try { fv = FileVersionInfo.GetVersionInfo(dest).FileVersion ?? ""; } catch (Exception) { fv = ""; }
                if (fv.Length == 0 || CompareVersions(fv, AppVersion()) <= 0)
                {
                    try { File.Delete(dest); } catch (Exception) { }
                    return false;
                }
                string err;
                if (!SwapExe(dest, self, out err)) return false;
                StartExe(self, "--tray");
                return true;
            }
            catch (Exception) { return false; }
        }

        // ---- 3.0.7: cookies shared between the app window and the hidden run
        public static void SaveCookies(string path, object[] cookies)
        {
            try
            {
                JavaScriptSerializer j = new JavaScriptSerializer();
                j.MaxJsonLength = int.MaxValue;
                File.WriteAllText(path, j.Serialize(cookies ?? new object[0]), Encoding.UTF8);
            }
            catch (Exception) { }
        }

        public static object[] LoadCookies(string path)
        {
            try
            {
                if (!File.Exists(path)) return null;
                JavaScriptSerializer j = new JavaScriptSerializer();
                j.MaxJsonLength = int.MaxValue;
                return j.DeserializeObject(File.ReadAllText(path, Encoding.UTF8)) as object[];
            }
            catch (Exception) { return null; }
        }

        public static Dictionary<string, string> ReadStoreFile(string path)
        {
            Dictionary<string, string> outMap = new Dictionary<string, string>();
            try
            {
                if (!File.Exists(path)) return outMap;
                JavaScriptSerializer j = new JavaScriptSerializer();
                j.MaxJsonLength = int.MaxValue;
                Dictionary<string, object> d = j.DeserializeObject(File.ReadAllText(path, Encoding.UTF8)) as Dictionary<string, object>;
                if (d == null) return outMap;
                foreach (KeyValuePair<string, object> kv in d)
                {
                    if (kv.Value != null) outMap[kv.Key] = Convert.ToString(kv.Value);
                }
            }
            catch (Exception) { }
            return outMap;
        }

        public static void WriteStoreFile(string path, Dictionary<string, string> map)
        {
            try
            {
                string dir = Path.GetDirectoryName(path);
                if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                JavaScriptSerializer j = new JavaScriptSerializer();
                j.MaxJsonLength = int.MaxValue;
                File.WriteAllText(path, j.Serialize(map), Encoding.UTF8);
            }
            catch (Exception) { }
        }

        public static string BingDayKey()
        {
            try
            {
                TimeZoneInfo tz = TimeZoneInfo.FindSystemTimeZoneById("Pacific Standard Time");
                DateTime p = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz);
                return p.ToString("yyyy-MM-dd");
            }
            catch (Exception)
            {
                return DateTime.UtcNow.ToString("yyyy-MM-dd");
            }
        }

        public static bool IsSignedIn(object[] cookies)
        {
            if (cookies == null) return false;
            bool auth = false;
            foreach (object o in cookies)
            {
                Dictionary<string, object> c = o as Dictionary<string, object>;
                if (c == null || !c.ContainsKey("name")) continue;
                string n = Convert.ToString(c["name"]);
                if (n == "SRCHUID" || n == "_U" || n == "MSCC" || n == "MSPAuth" || n == "__Host-MSAAUTHP") auth = true;
            }
            return auth;
        }

        // 3.0.7: the WebView2 SDK ships inside the exe (three files). The two
        // managed DLLs load from the embedded resources; the native loader is
        // written to the data folder once and pointed to before WebView2 starts.
        private static string loaderDir = "";
        private static void RegisterWebView2()
        {
            AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender, ResolveEventArgs args)
            {
                try
                {
                    string name = new AssemblyName(args.Name).Name;
                    if (name == "Microsoft.Web.WebView2.Core") return Assembly.Load(ReadResourceBytes("RewardsAutomator.WebView2.Core.dll"));
                    if (name == "Microsoft.Web.WebView2.WinForms") return Assembly.Load(ReadResourceBytes("RewardsAutomator.WebView2.WinForms.dll"));
                }
                catch (Exception) { }
                return null;
            };
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void PrepareWebView2(string dataDir)
        {
            try
            {
                loaderDir = Path.Combine(dataDir, "wv2");
                Directory.CreateDirectory(loaderDir);
                string loader = Path.Combine(loaderDir, "WebView2Loader.dll");
                byte[] lb = ReadResourceBytes("RewardsAutomator.WebView2Loader.dll");
                if (lb != null)
                {
                    bool same = false;
                    try { if (File.Exists(loader) && new FileInfo(loader).Length == lb.Length) same = true; } catch (Exception) { }
                    if (!same) File.WriteAllBytes(loader, lb);
                }
                Microsoft.Web.WebView2.Core.CoreWebView2Environment.SetLoaderDllFolderPath(loaderDir);
            }
            catch (Exception) { }
        }

        [STAThread]
        public static void Main(string[] args)
        {
            try
            {
                ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072 | (SecurityProtocolType)12288;
            }
            catch (Exception)
            {
                try { ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; } catch (Exception) { }
            }
            try { ServicePointManager.DefaultConnectionLimit = 32; } catch (Exception) { }
            string dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RewardsAutomator");
            RegisterWebView2();
            bool test = false;
            bool checkExe = false;
            bool swapTest = false;
            bool testWeb = false;
            bool testRepair = false;
            foreach (string a in args)
            {
                if (a == "--test") test = true;
                if (a == "--check-exe-update") checkExe = true;
                if (a == "--swap-test") swapTest = true;
                if (a == "--test-web") testWeb = true;
                if (a == "--test-repair") testRepair = true;
            }
            if (checkExe || swapTest || testWeb || testRepair)
            {
                int code = 1;
                try { code = TestRunner.RunToolsAsync(args).GetAwaiter().GetResult(); }
                catch (Exception e)
                {
                    try
                    {
                        string outPath = TestRunner.ArgValue(args, "--out") ?? TestRunner.Positional(args, 1);
                        if (!string.IsNullOrEmpty(outPath))
                        {
                            Dictionary<string, object> err = new Dictionary<string, object>();
                            err["ok"] = false;
                            err["error"] = e.ToString();
                            JavaScriptSerializer j = new JavaScriptSerializer();
                            j.MaxJsonLength = int.MaxValue;
                            File.WriteAllText(outPath, j.Serialize(err), Encoding.UTF8);
                        }
                    }
                    catch (Exception) { }
                    code = 1;
                }
                Environment.Exit(code);
                return;
            }
            if (test)
            {
                int code = 1;
                try { code = TestRunner.RunAsync(args).GetAwaiter().GetResult(); }
                catch (Exception e)
                {
                    try
                    {
                        string outPath = TestRunner.ArgValue(args, "--out") ?? TestRunner.Positional(args, 1);
                        if (!string.IsNullOrEmpty(outPath))
                        {
                            Dictionary<string, object> err = new Dictionary<string, object>();
                            err["ok"] = false;
                            err["error"] = e.ToString();
                            JavaScriptSerializer j = new JavaScriptSerializer();
                            j.MaxJsonLength = int.MaxValue;
                            File.WriteAllText(outPath, j.Serialize(err), Encoding.UTF8);
                        }
                    }
                    catch (Exception) { }
                    code = 1;
                }
                Environment.Exit(code);
                return;
            }
            // 3.0.7: a newer exe downloaded last time takes over before the
            // window opens. The new copy starts in the tray.
            if (TryStartupReplace(dataDir)) return;
            CleanupOldExe();
            PrepareWebView2(dataDir);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            // 3.0.6: one copy at a time. A second copy would fight over the
            // same browser profile and debug port. The second launch asks the
            // first copy to show its window, so double-clicking the exe always
            // brings the app back from the tray.
            bool createdNew = false;
            Mutex single = null;
            EventWaitHandle showEvent = null;
            try
            {
                // 3.0.7: after an update the old copy may need a moment to exit.
                for (int i = 0; i < 12 && !createdNew; i += 1)
                {
                    if (single != null) { try { single.Dispose(); } catch (Exception) { } }
                    single = new Mutex(true, "Local\\RewardsAutomator", out createdNew);
                    if (!createdNew) Thread.Sleep(250);
                }
                showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\RewardsAutomatorShow");
            }
            catch (Exception) { createdNew = true; }
            if (!createdNew)
            {
                try { if (showEvent != null) showEvent.Set(); } catch (Exception) { }
                return;
            }
            SingleMutex = single;
            MainForm form = new MainForm(args);
            if (showEvent != null)
            {
                Thread watcher = new Thread(new ThreadStart(delegate
                {
                    try
                    {
                        while (true)
                        {
                            if (!showEvent.WaitOne()) continue;
                            try { if (form != null && !form.IsDisposed) form.BeginInvoke(new Action(form.ShowFromTray)); } catch (Exception) { }
                        }
                    }
                    catch (Exception) { }
                }));
                watcher.IsBackground = true;
                watcher.Start();
            }
            try { Application.Run(form); }
            finally
            {
                try { if (single != null) single.ReleaseMutex(); } catch (Exception) { }
                try { if (single != null) single.Dispose(); } catch (Exception) { }
                SingleMutex = null;
                try { if (showEvent != null) showEvent.Dispose(); } catch (Exception) { }
            }
        }
    }

    public static class TestRunner
    {
        public static string ArgValue(string[] args, string name)
        {
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == name && i + 1 < args.Length) return args[i + 1];
                if (args[i].StartsWith(name + "=")) return args[i].Substring(name.Length + 1);
            }
            return null;
        }

        public static string Positional(string[] args, int index)
        {
            List<string> pos = new List<string>();
            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i];
                if (a.StartsWith("--"))
                {
                    bool takesValue = a == "--cookies" || a == "--out" || a == "--browser" || a == "--url" || a == "--seconds" || a == "--profile" || a == "--headless" || a == "--ui" || a == "--fresh" || a == "--no-auto" || a == "--probe" || a == "--script-dir" || a == "--update-script" || a == "--web-mode" || a == "--web-seconds" || a == "--new-exe";
                    if (takesValue && i + 1 < args.Length) i++;
                    continue;
                }
                pos.Add(a);
            }
            return index < pos.Count ? pos[index] : null;
        }

        private static JavaScriptSerializer NewJson()
        {
            JavaScriptSerializer j = new JavaScriptSerializer();
            j.MaxJsonLength = int.MaxValue;
            j.RecursionLimit = 200;
            return j;
        }

        private static void WriteReport(string outPath, Dictionary<string, object> report)
        {
            try
            {
                if (string.IsNullOrEmpty(outPath)) return;
                string dir = Path.GetDirectoryName(outPath);
                if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                File.WriteAllText(outPath, NewJson().Serialize(report), Encoding.UTF8);
            }
            catch (Exception) { }
        }

        // 3.0.7: the small tools for the exe update and the app window tests.
        public static async Task<int> RunToolsAsync(string[] args)
        {
            string outPath = ArgValue(args, "--out") ?? Positional(args, 0);
            Dictionary<string, object> report = new Dictionary<string, object>();
            if (ArgValue(args, "--check-exe-update") != null || Array.IndexOf(args, "--check-exe-update") >= 0)
            {
                string dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RewardsAutomator");
                report = await Program.CheckExeUpdateAsync(dataDir).ConfigureAwait(false);
                WriteReport(outPath, report);
                bool ok = report.ContainsKey("ok") && report["ok"] is bool && (bool)report["ok"];
                return ok ? 0 : 1;
            }
            if (Array.IndexOf(args, "--swap-test") >= 0)
            {
                string newExe = ArgValue(args, "--new-exe");
                string dir = Path.Combine(Path.GetTempPath(), "ra-swap-test-" + DateTime.Now.Ticks);
                try
                {
                    Directory.CreateDirectory(dir);
                    string target = Path.Combine(dir, "RewardsAutomator.exe");
                    File.Copy(Application.ExecutablePath, target);
                    string err;
                    string newSha = Program.Sha256Hex(File.ReadAllBytes(newExe));
                    bool ok = Program.SwapExe(newExe, target, out err);
                    bool same = false;
                    try { same = ok && File.Exists(target) && Program.Sha256Hex(File.ReadAllBytes(target)) == newSha; } catch (Exception) { }
                    bool oldThere = File.Exists(target + ".old");
                    report["ok"] = ok && same && oldThere;
                    report["swapped"] = ok;
                    report["same"] = same;
                    report["oldThere"] = oldThere;
                    report["error"] = err;
                }
                catch (Exception e) { report["ok"] = false; report["error"] = e.Message; }
                finally { try { Directory.Delete(dir, true); } catch (Exception) { } }
                WriteReport(outPath, report);
                bool ok2 = report.ContainsKey("ok") && report["ok"] is bool && (bool)report["ok"];
                return ok2 ? 0 : 1;
            }
            if (Array.IndexOf(args, "--test-web") >= 0)
            {
                string mode = ArgValue(args, "--web-mode") ?? "panel";
                int seconds = 40;
                string secArg = ArgValue(args, "--web-seconds");
                if (secArg != null) int.TryParse(secArg, out seconds);
                string dataDir = Path.Combine(Path.GetTempPath(), "ra-web-test-" + DateTime.Now.Ticks);
                Directory.CreateDirectory(dataDir);
                string storePath = Path.Combine(dataDir, "store.json");
                string cookiesPath = ArgValue(args, "--cookies");
                object[] cookies = null;
                if (!string.IsNullOrEmpty(cookiesPath) && File.Exists(cookiesPath)) cookies = Program.LoadCookies(cookiesPath);
                string script = Program.ReadResource("RewardsAutomator.user.js");
                string shim = Program.ReadResource("RewardsAutomator.shim.js");
                List<string> log = new List<string>();
                WebWindow w = new WebWindow(mode, dataDir, storePath, script, shim, true);
                w.Log = delegate(string line) { lock (log) { if (log.Count < 300) log.Add(line); } };
                w.SeedCookies = cookies;
                w.PreCookies = cookies;
                object[] signed = null;
                w.SignedIn = delegate(object[] ck) { signed = ck; };
                bool polling = false;
                bool okWeb = false;
                System.Windows.Forms.Timer t = new System.Windows.Forms.Timer();
                t.Interval = 1000;
                DateTime endAt = DateTime.UtcNow.AddSeconds(seconds);
                t.Tick += async delegate(object s, EventArgs ev)
                {
                    if (DateTime.UtcNow > endAt) { t.Stop(); try { w.Close(); } catch (Exception) { } return; }
                    if (mode == "signin")
                    {
                        if (signed != null) { report["signedIn"] = true; report["cookieCount"] = signed.Length; okWeb = true; t.Stop(); try { w.Close(); } catch (Exception) { } }
                        return;
                    }
                    if (!w.Ready || polling) return;
                    polling = true;
                    try
                    {
                        string text = await w.ReadPanelTextAsync().ConfigureAwait(true);
                        report["debug"] = await w.DebugInfoAsync().ConfigureAwait(true);
                        if (text.IndexOf("Rewards Automator", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            report["panelText"] = text;
                            okWeb = true;
                            t.Stop();
                            try { w.Close(); } catch (Exception) { }
                        }
                    }
                    catch (Exception) { }
                    polling = false;
                };
                t.Start();
                try { Application.Run(w); }
                catch (Exception e) { report["error"] = e.Message; }
                t.Stop();
                report["ok"] = okWeb;
                if (mode == "signin" && !okWeb) report["signedIn"] = false;
                report["log"] = log;
                try { Task.Delay(300).Wait(); Directory.Delete(dataDir, true); } catch (Exception) { }
                WriteReport(outPath, report);
                return okWeb ? 0 : 1;
            }
            if (Array.IndexOf(args, "--test-repair") >= 0)
            {
                string dir = Path.Combine(Path.GetTempPath(), "ra-repair-test-" + DateTime.Now.Ticks);
                List<string> log = new List<string>();
                try
                {
                    string profile = Path.Combine(dir, "browser-profile");
                    string webview = Path.Combine(dir, "webview");
                    Directory.CreateDirectory(profile);
                    Directory.CreateDirectory(webview);
                    File.WriteAllText(Path.Combine(profile, "DevToolsActivePort"), "1234\n/devtools/browser/x");
                    File.WriteAllText(Path.Combine(webview, "lock"), "x");
                    Dictionary<string, object> r = Program.RepairData(dir, profile, delegate(string line) { lock (log) { log.Add(line); } });
                    bool gone = !Directory.Exists(profile) && !Directory.Exists(webview);
                    report["ok"] = gone && r.ContainsKey("ok") && r["ok"] is bool && (bool)r["ok"];
                    report["gone"] = gone;
                    report["removed"] = r["removed"];
                    report["errors"] = r["errors"];
                }
                catch (Exception e) { report["ok"] = false; report["error"] = e.Message; }
                finally { try { Directory.Delete(dir, true); } catch (Exception) { } }
                report["log"] = log;
                WriteReport(outPath, report);
                bool okR = report.ContainsKey("ok") && report["ok"] is bool && (bool)report["ok"];
                return okR ? 0 : 1;
            }
            report["ok"] = false;
            report["error"] = "unknown tool";
            WriteReport(outPath, report);
            return 1;
        }

        public static async Task<int> RunAsync(string[] args)
        {
            string cookiesPath = ArgValue(args, "--cookies") ?? Positional(args, 0);
            string outPath = ArgValue(args, "--out") ?? Positional(args, 1);
            string browserPref = ArgValue(args, "--browser") ?? "edge";
            string url = ArgValue(args, "--url") ?? "https://rewards.bing.com/dashboard";
            int seconds = 90;
            string secArg = ArgValue(args, "--seconds");
            if (secArg != null) int.TryParse(secArg, out seconds);
            bool headless = true;
            string headlessArg = ArgValue(args, "--headless");
            if (headlessArg != null && headlessArg.ToLowerInvariant() == "false") headless = false;
            string profileDir = ArgValue(args, "--profile");
            bool tempProfile = false;
            if (string.IsNullOrEmpty(profileDir))
            {
                profileDir = Path.Combine(Path.GetTempPath(), "ra-desktop-test-" + DateTime.Now.Ticks);
                tempProfile = true;
            }
            Directory.CreateDirectory(profileDir);
            string storePath = Path.Combine(profileDir, "store.json");
            if (ArgValue(args, "--fresh") != "false") { try { if (File.Exists(storePath)) File.Delete(storePath); } catch (Exception) { } }
            List<string> log = new List<string>();
            Stopwatch total = Stopwatch.StartNew();
            Dictionary<string, object> report = new Dictionary<string, object>();
            string logPath = string.IsNullOrEmpty(outPath) ? null : outPath + ".log";
            if (!string.IsNullOrEmpty(logPath)) { try { if (File.Exists(logPath)) File.Delete(logPath); } catch (Exception) { } }
            BrowserHost host = new BrowserHost();
            host.Log = delegate(string line)
            {
                lock (log) { if (log.Count < 600) log.Add(line); }
                if (!string.IsNullOrEmpty(logPath))
                {
                    try { File.AppendAllText(logPath, DateTime.Now.ToString("HH:mm:ss.fff") + " " + line + "\r\n"); } catch (Exception) { }
                }
            };
            host.ShimJs = Program.ReadResource("RewardsAutomator.shim.js");
            string scriptDir = ArgValue(args, "--script-dir") ?? profileDir;
            string scriptSource = "embedded";
            if (ArgValue(args, "--update-script") == "true")
            {
                try { report["update"] = Program.UpdateUserScriptAsync(scriptDir).GetAwaiter().GetResult(); }
                catch (Exception e) { report["update"] = "error: " + e.Message; }
            }
            host.UserScript = Program.LoadUserScript(scriptDir, out scriptSource);
            report["appVersion"] = Program.AppVersion();
            report["scriptVersion"] = Program.ScriptVersion(host.UserScript);
            report["scriptSource"] = scriptSource;
            GmHost gm = new GmHost(host, storePath);
            gm.Log = host.Log;
            host.StoreJson = new Func<string>(gm.StoreJson);
            host.BridgeCalled = new Action<string, string>(gm.HandleBinding);
            if (ArgValue(args, "--ui") == "advanced") { gm.HandleBinding("", "{\"t\":\"set\",\"k\":\"ra_ui_mode_v1\",\"v\":\"advanced\"}"); }
            if (ArgValue(args, "--no-auto") == "true") { gm.HandleBinding("", "{\"t\":\"set\",\"k\":\"ra_state_v1\",\"v\":\"{\\\"autoDaily\\\":false,\\\"paused\\\":true}\"}"); }
            try
            {
                await host.LaunchAsync(headless, profileDir, "", browserPref).ConfigureAwait(false);
                report["browser"] = host.BrowserPath;
                report["headless"] = headless;
                if (!string.IsNullOrEmpty(cookiesPath) && File.Exists(cookiesPath))
                {
                    string raw = File.ReadAllText(cookiesPath, Encoding.UTF8);
                    object parsed = NewJson().DeserializeObject(raw);
                    object[] cookies = parsed as object[];
                    if (cookies != null)
                    {
                        await host.SetCookiesAsync(host.InitialSessionId, cookies).ConfigureAwait(false);
                        gm.SeedCookies(cookies);
                        report["cookiesSet"] = cookies.Length;
                    }
                }
                string probeUrl = ArgValue(args, "--probe");
                if (!string.IsNullOrEmpty(probeUrl)) { report["probe"] = await gm.ProbeAsync(probeUrl).ConfigureAwait(false); }
                await host.NavigateAsync(host.InitialSessionId, url).ConfigureAwait(false);
                Stopwatch loadWatch = Stopwatch.StartNew();
                while (loadWatch.ElapsedMilliseconds < 25000)
                {
                    if (host.InjectCount > 0) break;
                    await Task.Delay(200).ConfigureAwait(false);
                }
                report["injected"] = host.InjectCount;
                Stopwatch runWatch = Stopwatch.StartNew();
                int limitMs = seconds <= 0 ? 1200000 : seconds * 1000;
                bool done = false;
                while (runWatch.ElapsedMilliseconds < limitMs)
                {
                    await Task.Delay(2000).ConfigureAwait(false);
                    if (host.Cdp == null || host.Cdp.Closed) break;
                    if (gm.GetDoneDay() == Program.BingDayKey())
                    {
                        Dictionary<string, object> st = gm.GetState();
                        bool running = st != null && st.ContainsKey("running") && st["running"] != null && Convert.ToBoolean(st["running"]);
                        if (!running) { done = true; await Task.Delay(3000).ConfigureAwait(false); break; }
                    }
                    Dictionary<string, object> st2 = gm.GetState();
                    if (st2 != null && st2.ContainsKey("paused") && Convert.ToString(st2["paused"]) == "signin") { await Task.Delay(1500).ConfigureAwait(false); break; }
                }
                report["done"] = done;
                report["elapsedMs"] = total.ElapsedMilliseconds;
                lock (log) { log.Add("loop done at " + total.ElapsedMilliseconds + "ms"); }
                try
                {
                    report["finalUrl"] = Convert.ToString(await host.EvaluateAsync(host.InitialSessionId, "location.href", 5000).ConfigureAwait(false));
                    report["title"] = Convert.ToString(await host.EvaluateAsync(host.InitialSessionId, "document.title", 5000).ConfigureAwait(false));
                    report["version"] = Convert.ToString(await host.EvaluateAsync(host.InitialSessionId, "(function(){var h=document.querySelector('#ra-host');if(!h||!h.shadowRoot)return '';var m=/v(\\d+\\.\\d+\\.\\d+)/.exec(h.shadowRoot.textContent||'');return m?m[1]:'';})()", 5000).ConfigureAwait(false));
                    report["panelText"] = Convert.ToString(await host.EvaluateAsync(host.InitialSessionId, "(function(){var h=document.querySelector('#ra-host');if(!h||!h.shadowRoot)return '';var c=h.shadowRoot.querySelector('.card');return String((c&&(c.innerText||c.textContent))||'').replace(/\\s+/g,' ').slice(0,5000);})()", 5000).ConfigureAwait(false));
                    report["menu"] = await host.EvaluateAsync(host.InitialSessionId, "(window.__RA_MENU__||[]).map(function(m){return m.name;})", 5000).ConfigureAwait(false);
                    report["hostExists"] = await host.EvaluateAsync(host.InitialSessionId, "!!document.querySelector('#ra-host')", 5000).ConfigureAwait(false);
                    object[] cookiesNow = await host.GetCookiesAsync(host.InitialSessionId).ConfigureAwait(false);
                    report["signedIn"] = Program.IsSignedIn(cookiesNow);
                    report["cookieCount"] = cookiesNow.Length;
                }
                catch (Exception e) { report["evalError"] = e.Message; }
                lock (log) { log.Add("metrics done at " + total.ElapsedMilliseconds + "ms"); }
                report["state"] = gm.GetState();
                report["explore"] = gm.GetValue("ra_explore_v1");
                report["stateRaw"] = gm.GetValue("ra_state_v1");
                report["doneDay"] = gm.GetDoneDay();
                report["today"] = Program.BingDayKey();
                report["httpCount"] = gm.HttpCount;
                report["httpLog"] = gm.HttpLog;
                report["menuNames"] = gm.MenuNames;
                report["notifications"] = gm.Notifications;
                report["consoleLog"] = host.ConsoleLog;
                report["errors"] = host.Errors;
                report["injectCount"] = host.InjectCount;
                report["loadCount"] = host.LoadCount;
                report["targets"] = host.Targets;
                report["log"] = log;
                report["ok"] = true;
                WriteReport(outPath, report);
            }
            catch (Exception e)
            {
                report["ok"] = false;
                report["error"] = e.ToString();
                report["log"] = log;
                WriteReport(outPath, report);
            }
            finally
            {
                try { host.CloseAsync().Wait(4000); } catch (Exception) { }
                try { host.Dispose(); } catch (Exception) { }
            }
            lock (log) { log.Add("closed at " + total.ElapsedMilliseconds + "ms"); }
            report["log"] = log;
            WriteReport(outPath, report);
            if (tempProfile)
            {
                try { await Task.Delay(600).ConfigureAwait(false); Directory.Delete(profileDir, true); } catch (Exception) { }
            }
            bool ok = report.ContainsKey("ok") && report["ok"] is bool && (bool)report["ok"];
            return ok ? 0 : 1;
        }
    }
}
