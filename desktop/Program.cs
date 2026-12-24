using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace RewardsAutomator
{
    public static class Program
    {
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
            bool test = false;
            foreach (string a in args) { if (a == "--test") test = true; }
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
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm(args));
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
                    bool takesValue = a == "--cookies" || a == "--out" || a == "--browser" || a == "--url" || a == "--seconds" || a == "--profile" || a == "--headless" || a == "--ui" || a == "--fresh" || a == "--no-auto";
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
            host.UserScript = Program.ReadResource("RewardsAutomator.user.js");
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
