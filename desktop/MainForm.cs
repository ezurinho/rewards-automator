using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace RewardsAutomator
{
    public class MainForm : Form
    {
        private readonly bool trayMode;
        private readonly string browserPref;
        private readonly string dataDir;
        private readonly string profileDir;
        private readonly string storePath;
        private readonly string settingsPath;
        private readonly string runKeyName = "RewardsAutomator";
        private BrowserHost host;
        private GmHost gm;
        private bool running = false;
        private bool signedIn = false;
        private bool reallyQuit = false;
        private bool autoRun = true;
        private bool trayHintShown = false;
        private DateTime lastAutoTry = DateTime.MinValue;
        private string scriptVersion = "";
        private string scriptSource = "embedded";
        private Label titleLabel;
        private Label subLabel;
        private Label statusLabel;
        private Label detailLabel;
        private Label versionLabel;
        private Button startBtn;
        private Button signInBtn;
        private Button panelBtn;
        private Button quitBtn;
        private CheckBox startupBox;
        private TextBox logBox;
        private NotifyIcon tray;
        private System.Windows.Forms.Timer timer;
        private readonly List<string> logLines = new List<string>();
        private readonly object logLock = new object();

        private static readonly Color Bg = Color.FromArgb(15, 20, 32);
        private static readonly Color PanelBg = Color.FromArgb(21, 28, 44);
        private static readonly Color Ink = Color.FromArgb(242, 232, 213);
        private static readonly Color Dim = Color.FromArgb(154, 166, 184);
        private static readonly Color Brass = Color.FromArgb(216, 163, 60);
        private static readonly Color BrassInk = Color.FromArgb(26, 20, 8);
        private static readonly Color Line = Color.FromArgb(42, 52, 72);

        public MainForm(string[] args)
        {
            trayMode = false;
            browserPref = "edge";
            foreach (string a in args)
            {
                if (a == "--tray") trayMode = true;
                if (a.StartsWith("--browser=")) browserPref = a.Substring("--browser=".Length);
            }
            dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RewardsAutomator");
            profileDir = Path.Combine(dataDir, "profile");
            storePath = Path.Combine(dataDir, "store.json");
            settingsPath = Path.Combine(dataDir, "settings.json");
            Directory.CreateDirectory(dataDir);
            LoadSettings();
            BuildUi();
            BuildTray();
            timer = new System.Windows.Forms.Timer();
            timer.Interval = 60000;
            timer.Tick += delegate(object s, EventArgs e) { TimerTick(); };
            timer.Start();
        }

        private void BuildUi()
        {
            Text = "Rewards Automator";
            ClientSize = new Size(600, 520);
            BackColor = Bg;
            ForeColor = Ink;
            Font = new Font("Segoe UI", 9.5f);
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            Icon = SystemIcons.Application;

            titleLabel = new Label();
            titleLabel.Text = "Rewards Automator";
            titleLabel.Font = new Font("Segoe UI", 18f, FontStyle.Bold);
            titleLabel.ForeColor = Brass;
            titleLabel.AutoSize = true;
            titleLabel.Location = new Point(18, 12);
            Controls.Add(titleLabel);

            subLabel = new Label();
            subLabel.Text = "Desktop app for Microsoft Rewards. No Tampermonkey needed. The panel opens in the app's own browser window (Open panel).";
            subLabel.Font = new Font("Segoe UI", 9f);
            subLabel.ForeColor = Dim;
            subLabel.AutoSize = true;
            subLabel.Location = new Point(21, 50);
            Controls.Add(subLabel);

            statusLabel = new Label();
            statusLabel.Text = "Starting...";
            statusLabel.Font = new Font("Segoe UI", 13f, FontStyle.Bold);
            statusLabel.ForeColor = Ink;
            statusLabel.AutoSize = true;
            statusLabel.Location = new Point(18, 84);
            Controls.Add(statusLabel);

            detailLabel = new Label();
            detailLabel.Text = "";
            detailLabel.Font = new Font("Segoe UI", 9.5f);
            detailLabel.ForeColor = Dim;
            detailLabel.AutoSize = true;
            detailLabel.Location = new Point(20, 114);
            Controls.Add(detailLabel);

            startBtn = MakeButton("Start now", 18, 148, 130, true);
            startBtn.Click += async delegate(object s, EventArgs e) { await StartNowAsync(); };
            Controls.Add(startBtn);

            signInBtn = MakeButton("Sign in", 158, 148, 110, false);
            signInBtn.Click += async delegate(object s, EventArgs e) { await SignInAsync(); };
            Controls.Add(signInBtn);

            panelBtn = MakeButton("Open panel", 278, 148, 120, false);
            panelBtn.Click += async delegate(object s, EventArgs e) { await OpenPanelAsync(); };
            Controls.Add(panelBtn);

            quitBtn = MakeButton("Quit", 408, 148, 90, false);
            quitBtn.Click += delegate(object s, EventArgs e) { reallyQuit = true; Close(); };
            Controls.Add(quitBtn);

            startupBox = new CheckBox();
            startupBox.Text = "Start with Windows";
            startupBox.ForeColor = Ink;
            startupBox.BackColor = Bg;
            startupBox.AutoSize = true;
            startupBox.Location = new Point(18, 198);
            startupBox.Checked = IsStartupOn();
            startupBox.CheckedChanged += delegate(object s, EventArgs e) { SetStartup(startupBox.Checked); };
            Controls.Add(startupBox);

            Label logLabel = new Label();
            logLabel.Text = "Log";
            logLabel.ForeColor = Dim;
            logLabel.AutoSize = true;
            logLabel.Location = new Point(18, 232);
            Controls.Add(logLabel);

            logBox = new TextBox();
            logBox.Multiline = true;
            logBox.ReadOnly = true;
            logBox.ScrollBars = ScrollBars.Vertical;
            logBox.BackColor = Color.FromArgb(10, 14, 24);
            logBox.ForeColor = Color.FromArgb(205, 214, 228);
            logBox.BorderStyle = BorderStyle.FixedSingle;
            logBox.Font = new Font("Consolas", 8.5f);
            logBox.Location = new Point(18, 254);
            logBox.Size = new Size(564, 248);
            Controls.Add(logBox);

            versionLabel = new Label();
            versionLabel.Text = "app " + Program.AppVersion() + " · script " + scriptVersion;
            versionLabel.Font = new Font("Segoe UI", 8.5f);
            versionLabel.ForeColor = Dim;
            versionLabel.AutoSize = true;
            versionLabel.Location = new Point(420, 202);
            Controls.Add(versionLabel);
        }

        private void SetVersionLabel()
        {
            if (InvokeRequired) { try { BeginInvoke(new Action(SetVersionLabel)); } catch (Exception) { } return; }
            try { versionLabel.Text = "app " + Program.AppVersion() + " · script " + (scriptVersion.Length > 0 ? scriptVersion : "?") + (scriptSource == "cached" ? " (new)" : ""); } catch (Exception) { }
        }

        private Button MakeButton(string text, int x, int y, int w, bool primary)
        {
            Button b = new Button();
            b.Text = text;
            b.Location = new Point(x, y);
            b.Size = new Size(w, 36);
            b.FlatStyle = FlatStyle.Flat;
            b.FlatAppearance.BorderSize = 1;
            b.FlatAppearance.BorderColor = primary ? Brass : Line;
            b.BackColor = primary ? Brass : PanelBg;
            b.ForeColor = primary ? BrassInk : Ink;
            b.Font = new Font("Segoe UI", 9.5f, primary ? FontStyle.Bold : FontStyle.Regular);
            b.Cursor = Cursors.Hand;
            b.TabStop = false;
            return b;
        }

        private void BuildTray()
        {
            tray = new NotifyIcon();
            tray.Icon = SystemIcons.Application;
            tray.Text = "Rewards Automator";
            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Items.Add("Open", null, delegate(object s, EventArgs e) { ShowWindow(); });
            menu.Items.Add("Start now", null, async delegate(object s, EventArgs e) { ShowWindow(); await StartNowAsync(); });
            menu.Items.Add("Quit", null, delegate(object s, EventArgs e) { reallyQuit = true; Close(); });
            tray.ContextMenuStrip = menu;
            tray.DoubleClick += delegate(object s, EventArgs e) { ShowWindow(); };
            tray.Visible = true;
        }

        private void ShowWindow()
        {
            Show();
            WindowState = FormWindowState.Normal;
            Activate();
            try { BringToFront(); } catch (Exception) { }
        }

        // 3.0.6: a second launch of the exe asks this copy to show its window.
        public void ShowFromTray()
        {
            if (InvokeRequired) { try { BeginInvoke(new Action(ShowFromTray)); } catch (Exception) { } return; }
            ShowWindow();
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            if (trayMode) Hide();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!reallyQuit && e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                Hide();
                if (!trayHintShown)
                {
                    trayHintShown = true;
                    try { tray.ShowBalloonTip(2500, "Rewards Automator", "Still running in the tray. Right click the icon to quit.", ToolTipIcon.Info); } catch (Exception) { }
                }
                return;
            }
            try { timer.Stop(); } catch (Exception) { }
            try { if (tray != null) { tray.Visible = false; tray.Dispose(); } } catch (Exception) { }
            try { if (host != null) host.Dispose(); } catch (Exception) { }
            base.OnFormClosing(e);
        }

        protected override async void OnLoad(EventArgs e)
        {
            base.OnLoad(e);
            AppendLog("Rewards Automator desktop " + Program.AppVersion());
            await InitAsync();
        }

        private void LoadSettings()
        {
            try
            {
                if (!File.Exists(settingsPath)) return;
                JavaScriptSerializer j = new JavaScriptSerializer();
                Dictionary<string, object> d = j.DeserializeObject(File.ReadAllText(settingsPath, Encoding.UTF8)) as Dictionary<string, object>;
                if (d == null) return;
                if (d.ContainsKey("autoRun") && d["autoRun"] != null) autoRun = Convert.ToBoolean(d["autoRun"]);
            }
            catch (Exception) { }
        }

        private void SaveSettings()
        {
            try
            {
                Dictionary<string, object> d = new Dictionary<string, object>();
                d["autoRun"] = autoRun;
                d["lastRunAt"] = DateTime.UtcNow.ToString("o");
                JavaScriptSerializer j = new JavaScriptSerializer();
                File.WriteAllText(settingsPath, j.Serialize(d), Encoding.UTF8);
            }
            catch (Exception) { }
        }

        private bool IsStartupOn()
        {
            try
            {
                using (RegistryKey k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", false))
                {
                    if (k == null) return false;
                    return k.GetValue(runKeyName) != null;
                }
            }
            catch (Exception) { return false; }
        }

        private void SetStartup(bool on)
        {
            try
            {
                using (RegistryKey k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", true))
                {
                    if (k == null) return;
                    if (on) k.SetValue(runKeyName, "\"" + Application.ExecutablePath + "\" --tray");
                    else k.DeleteValue(runKeyName, false);
                }
                AppendLog(on ? "Start with Windows: on" : "Start with Windows: off");
            }
            catch (Exception e) { AppendLog("Start with Windows failed: " + e.Message); }
        }

        private void SetStatus(string text)
        {
            if (InvokeRequired) { BeginInvoke(new Action<string>(SetStatus), text); return; }
            statusLabel.Text = text;
        }

        private void SetDetail(string text)
        {
            if (InvokeRequired) { BeginInvoke(new Action<string>(SetDetail), text); return; }
            detailLabel.Text = text;
        }

        private void UpdateButtons()
        {
            if (InvokeRequired) { BeginInvoke(new Action(UpdateButtons)); return; }
            startBtn.Enabled = !running;
            signInBtn.Enabled = !running;
            panelBtn.Enabled = !running;
            startBtn.BackColor = running ? Color.FromArgb(90, 76, 40) : Brass;
        }

        private void AppendLog(string line)
        {
            string text = DateTime.Now.ToString("HH:mm:ss") + "  " + line;
            lock (logLock)
            {
                logLines.Add(text);
                if (logLines.Count > 300) logLines.RemoveAt(0);
            }
            try
            {
                string logPath = Path.Combine(dataDir, "app.log");
                FileInfo fi = new FileInfo(logPath);
                if (fi.Exists && fi.Length > 300000)
                {
                    string old = Path.Combine(dataDir, "app.old.log");
                    if (File.Exists(old)) File.Delete(old);
                    File.Move(logPath, old);
                }
                File.AppendAllText(logPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + line + "\r\n", Encoding.UTF8);
            }
            catch (Exception) { }
            if (InvokeRequired) { try { BeginInvoke(new Action<string>(AppendLog), line); } catch (Exception) { } return; }
            try
            {
                logBox.Text = string.Join("\r\n", logLines.ToArray());
                logBox.SelectionStart = logBox.TextLength;
                logBox.ScrollToCaret();
            }
            catch (Exception) { }
        }

        private BrowserHost NewHost()
        {
            BrowserHost h = new BrowserHost();
            h.Log = new Action<string>(AppendLog);
            h.ShimJs = Program.ReadResource("RewardsAutomator.shim.js");
            string src = "embedded";
            h.UserScript = Program.LoadUserScript(dataDir, out src);
            scriptSource = src;
            scriptVersion = Program.ScriptVersion(h.UserScript);
            return h;
        }

        private async Task<bool> CheckSignedInAsync()
        {
            BrowserHost h = NewHost();
            try
            {
                await h.LaunchAsync(true, profileDir, "", browserPref).ConfigureAwait(false);
                object[] cookies = await h.GetCookiesAsync(h.InitialSessionId).ConfigureAwait(false);
                return Program.IsSignedIn(cookies);
            }
            catch (Exception e)
            {
                AppendLog("Sign in check failed: " + e.Message);
                return false;
            }
            finally
            {
                try { h.CloseAsync().Wait(4000); } catch (Exception) { }
                try { h.Dispose(); } catch (Exception) { }
            }
        }

        private async Task InitAsync()
        {
            RefreshStartupPath();
            SetStatus("Checking for script updates...");
            try
            {
                Dictionary<string, object> up = await Program.UpdateUserScriptAsync(dataDir).ConfigureAwait(false);
                string before = up.ContainsKey("before") ? Convert.ToString(up["before"]) : "";
                string ver = up.ContainsKey("version") ? Convert.ToString(up["version"]) : "";
                bool saved = up.ContainsKey("saved") && up["saved"] is bool && (bool)up["saved"];
                if (saved) AppendLog("Script updated to " + ver + " (was " + before + ")");
                else if (ver.Length > 0) AppendLog("Script " + ver + " is the latest");
                else AppendLog("Script update check failed; using the built-in script");
            }
            catch (Exception e) { AppendLog("Script update check failed: " + e.Message); }
            SetVersionLabel();
            SetStatus("Checking sign in...");
            signedIn = await CheckSignedInAsync();
            if (signedIn)
            {
                SetStatus("Signed in");
                AppendLog("Signed in");
                UpdateDetailFromDisk();
                if (trayMode)
                {
                    try { tray.ShowBalloonTip(4000, "Rewards Automator", "Running in the tray. Double-click the icon to open the window.", ToolTipIcon.Info); } catch (Exception) { }
                }
                await MaybeAutoRunAsync();
            }
            else
            {
                SetStatus("Sign in needed");
                SetDetail("Click Sign in and sign in to Microsoft Rewards in the browser window.");
                AppendLog("Not signed in yet");
                if (trayMode)
                {
                    // 3.0.6: a tray start with no sign in shows the window, so
                    // the user sees the app and the Sign in button.
                    ShowWindow();
                    try { tray.ShowBalloonTip(4000, "Rewards Automator", "Sign in needed. Click Sign in in the window.", ToolTipIcon.Info); } catch (Exception) { }
                }
            }
            UpdateButtons();
        }

        // 3.0.6: if the exe was moved after Start with Windows was turned on,
        // point the Run key at the new path.
        private void RefreshStartupPath()
        {
            try
            {
                if (!IsStartupOn()) return;
                string want = "\"" + Application.ExecutablePath + "\" --tray";
                using (RegistryKey k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", true))
                {
                    if (k == null) return;
                    string cur = Convert.ToString(k.GetValue(runKeyName) ?? "");
                    if (cur != want)
                    {
                        k.SetValue(runKeyName, want);
                        AppendLog("Start with Windows path updated");
                    }
                }
            }
            catch (Exception) { }
        }

        private Dictionary<string, object> ReadStateFromDisk()
        {
            try
            {
                if (!File.Exists(storePath)) return null;
                JavaScriptSerializer j = new JavaScriptSerializer();
                j.MaxJsonLength = int.MaxValue;
                Dictionary<string, object> store = j.DeserializeObject(File.ReadAllText(storePath, Encoding.UTF8)) as Dictionary<string, object>;
                if (store == null || !store.ContainsKey("ra_state_v1") || store["ra_state_v1"] == null) return null;
                return j.DeserializeObject(Convert.ToString(store["ra_state_v1"])) as Dictionary<string, object>;
            }
            catch (Exception) { return null; }
        }

        private string ReadDoneDayFromDisk()
        {
            try
            {
                if (!File.Exists(storePath)) return "";
                JavaScriptSerializer j = new JavaScriptSerializer();
                j.MaxJsonLength = int.MaxValue;
                Dictionary<string, object> store = j.DeserializeObject(File.ReadAllText(storePath, Encoding.UTF8)) as Dictionary<string, object>;
                if (store == null || !store.ContainsKey("ra_done_v1") || store["ra_done_v1"] == null) return "";
                return Convert.ToString(store["ra_done_v1"]);
            }
            catch (Exception) { return ""; }
        }

        private void UpdateDetailFromDisk()
        {
            Dictionary<string, object> st = ReadStateFromDisk();
            bool done = ReadDoneDayFromDisk() == Program.BingDayKey();
            string line = "";
            if (st != null)
            {
                string pts = st.ContainsKey("points") && st["points"] != null ? Convert.ToString(st["points"]) : "";
                string today = st.ContainsKey("today") && st["today"] != null ? Convert.ToString(st["today"]) : "";
                int dDone = 0, dMax = 0, mDone = 0, mMax = 0;
                try
                {
                    Dictionary<string, object> pr = st.ContainsKey("progress") ? st["progress"] as Dictionary<string, object> : null;
                    if (pr != null)
                    {
                        if (pr.ContainsKey("desktop")) dDone = Convert.ToInt32(pr["desktop"]);
                        if (pr.ContainsKey("mobile")) mDone = Convert.ToInt32(pr["mobile"]);
                    }
                    if (st.ContainsKey("desktopCount")) dMax = Convert.ToInt32(st["desktopCount"]);
                    if (st.ContainsKey("mobileCount")) mMax = Convert.ToInt32(st["mobileCount"]);
                }
                catch (Exception) { }
                line = "Searches " + (dDone + mDone) + "/" + (dMax + mMax);
                if (today != "") line += "  ·  Today " + today + " pts";
                if (pts != "") line += "  ·  " + pts + " pts total";
                if (done) line += "  ·  done for today";
            }
            else if (done)
            {
                line = "Done for today";
            }
            SetDetail(line);
        }

        private async Task MaybeAutoRunAsync()
        {
            if (!autoRun || running || !signedIn) return;
            if (ReadDoneDayFromDisk() == Program.BingDayKey()) { SetStatus("Done for today"); UpdateDetailFromDisk(); return; }
            if ((DateTime.UtcNow - lastAutoTry).TotalMinutes < 5) return;
            lastAutoTry = DateTime.UtcNow;
            await RunHeadlessAsync();
        }

        private void TimerTick()
        {
            UpdateDetailFromDisk();
            if (!running && signedIn && autoRun && ReadDoneDayFromDisk() != Program.BingDayKey())
            {
                Task ignored = Task.Run(new Func<Task>(MaybeAutoRunAsync));
            }
        }

        private async Task StartNowAsync()
        {
            if (running) return;
            if (!signedIn)
            {
                signedIn = await CheckSignedInAsync();
                if (!signedIn) { SetStatus("Sign in needed"); return; }
            }
            await RunHeadlessAsync();
        }

        private async Task RunHeadlessAsync()
        {
            if (running) return;
            running = true;
            UpdateButtons();
            SetStatus("Running...");
            AppendLog("Run started (headless " + browserPref + ")");
            BrowserHost h = NewHost();
            GmHost g = new GmHost(h, storePath);
            g.Log = new Action<string>(AppendLog);
            h.StoreJson = new Func<string>(g.StoreJson);
            h.BridgeCalled = new Action<string, string>(g.HandleBinding);
            host = h;
            gm = g;
            bool done = false;
            bool needSignIn = false;
            try
            {
                await h.LaunchAsync(true, profileDir, "", browserPref).ConfigureAwait(false);
                try { object[] ck = await h.GetCookiesAsync(h.InitialSessionId).ConfigureAwait(false); g.SeedCookies(ck); } catch (Exception) { }
                await h.NavigateAsync(h.InitialSessionId, "https://rewards.bing.com/dashboard").ConfigureAwait(false);
                Stopwatch loadWatch = Stopwatch.StartNew();
                while (loadWatch.ElapsedMilliseconds < 25000 && h.InjectCount == 0)
                {
                    await Task.Delay(200).ConfigureAwait(false);
                }
                AppendLog("Script injected (" + h.InjectCount + ")");
                Stopwatch runWatch = Stopwatch.StartNew();
                while (runWatch.ElapsedMilliseconds < 25 * 60 * 1000)
                {
                    await Task.Delay(2000).ConfigureAwait(false);
                    if (h.Cdp == null || h.Cdp.Closed) break;
                    Dictionary<string, object> st = g.GetState();
                    if (st != null && st.ContainsKey("paused") && Convert.ToString(st["paused"]) == "signin") { needSignIn = true; break; }
                    if (g.GetDoneDay() == Program.BingDayKey())
                    {
                        bool isRunning = st != null && st.ContainsKey("running") && st["running"] != null && Convert.ToBoolean(st["running"]);
                        if (!isRunning) { done = true; await Task.Delay(3000).ConfigureAwait(false); break; }
                    }
                    UpdateDetailFromDisk();
                }
            }
            catch (Exception e)
            {
                AppendLog("Run error: " + e.Message);
            }
            finally
            {
                try { h.CloseAsync().Wait(4000); } catch (Exception) { }
                try { h.Dispose(); } catch (Exception) { }
                host = null;
                gm = null;
                running = false;
                UpdateButtons();
                UpdateDetailFromDisk();
                SaveSettings();
            }
            if (needSignIn)
            {
                signedIn = false;
                SetStatus("Sign in needed");
                AppendLog("Bing is signed out");
            }
            else if (done)
            {
                SetStatus("Done for today");
                AppendLog("Run finished: done for today");
            }
            else
            {
                SetStatus("Run ended");
                AppendLog("Run ended");
            }
        }

        private async Task SignInAsync()
        {
            if (running) return;
            running = true;
            UpdateButtons();
            SetStatus("Sign in in the browser window");
            AppendLog("Opening the browser for sign in");
            BrowserHost h = NewHost();
            GmHost g = new GmHost(h, storePath);
            g.Log = new Action<string>(AppendLog);
            h.StoreJson = new Func<string>(g.StoreJson);
            h.BridgeCalled = new Action<string, string>(g.HandleBinding);
            bool ok = false;
            try
            {
                await h.LaunchAsync(false, profileDir, "https://rewards.bing.com/dashboard", browserPref).ConfigureAwait(false);
                Stopwatch watch = Stopwatch.StartNew();
                while (watch.ElapsedMilliseconds < 15 * 60 * 1000)
                {
                    await Task.Delay(2000).ConfigureAwait(false);
                    if (h.Cdp == null || h.Cdp.Closed) break;
                    if (h.Proc != null && h.Proc.HasExited) break;
                    object[] cookies = await h.GetCookiesAsync(h.InitialSessionId).ConfigureAwait(false);
                    if (Program.IsSignedIn(cookies)) { ok = true; await Task.Delay(2000).ConfigureAwait(false); break; }
                }
            }
            catch (Exception e) { AppendLog("Sign in error: " + e.Message); }
            finally
            {
                try { h.CloseAsync().Wait(4000); } catch (Exception) { }
                try { h.Dispose(); } catch (Exception) { }
                running = false;
                UpdateButtons();
            }
            if (ok)
            {
                signedIn = true;
                SetStatus("Signed in");
                AppendLog("Signed in");
                // 3.0.6: show the panel window right after sign in, so the user
                // sees the UI and the run working. The script auto-runs there.
                AppendLog("Opening the panel window");
                await OpenPanelAsync();
            }
            else
            {
                SetStatus("Sign in needed");
                AppendLog("Sign in did not finish");
            }
        }

        private async Task OpenPanelAsync()
        {
            if (running) return;
            running = true;
            UpdateButtons();
            SetStatus("Panel open in the browser window");
            AppendLog("Opening the panel in the browser");
            BrowserHost h = NewHost();
            GmHost g = new GmHost(h, storePath);
            g.Log = new Action<string>(AppendLog);
            h.StoreJson = new Func<string>(g.StoreJson);
            h.BridgeCalled = new Action<string, string>(g.HandleBinding);
            host = h;
            gm = g;
            try
            {
                await h.LaunchAsync(false, profileDir, "", browserPref).ConfigureAwait(false);
                try { object[] ck = await h.GetCookiesAsync(h.InitialSessionId).ConfigureAwait(false); g.SeedCookies(ck); } catch (Exception) { }
                await h.NavigateAsync(h.InitialSessionId, "https://rewards.bing.com/dashboard").ConfigureAwait(false);
                Stopwatch watch = Stopwatch.StartNew();
                while (watch.ElapsedMilliseconds < 60 * 60 * 1000)
                {
                    await Task.Delay(2000).ConfigureAwait(false);
                    if (h.Cdp == null || h.Cdp.Closed) break;
                    if (h.Proc != null && h.Proc.HasExited) break;
                }
            }
            catch (Exception e) { AppendLog("Panel error: " + e.Message); }
            finally
            {
                try { h.CloseAsync().Wait(4000); } catch (Exception) { }
                try { h.Dispose(); } catch (Exception) { }
                host = null;
                gm = null;
                running = false;
                UpdateButtons();
                UpdateDetailFromDisk();
            }
            SetStatus(signedIn ? "Ready" : "Sign in needed");
        }
    }
}
