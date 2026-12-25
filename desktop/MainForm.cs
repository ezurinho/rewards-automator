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
        private readonly string cookiesPath;
        private readonly string runKeyName = "RewardsAutomator";
        private BrowserHost host;
        private GmHost gm;
        private bool running = false;
        private bool stopRequested = false;
        private bool signedIn = false;
        private bool reallyQuit = false;
        private bool autoRun = true;
        private bool trayHintShown = false;
        private DateTime lastAutoTry = DateTime.MinValue;
        private string scriptVersion = "";
        private string scriptSource = "embedded";
        private string pendingUpdate = null;
        private string updateLatest = "";
        private bool updateChecking = false;
        private bool updateApplying = false;
        private WebWindow signWindow = null;
        private WebWindow panelWindow = null;
        private readonly Dictionary<string, string> pushedStore = new Dictionary<string, string>();
        private Label statusLabel;
        private Label detailLabel;
        private Label pointsLabel;
        private Label versionLabel;
        private Label titlePill;
        private ProgressBarEx progressBar;
        private RoundButton startBtn;
        private RoundButton signInBtn;
        private RoundButton panelBtn;
        private RoundButton updateBtn;
        private RoundButton quitBtn;
        private ToggleSwitch startupToggle;
        private TextBox logBox;
        private NotifyIcon tray;
        private System.Windows.Forms.Timer timer;
        private System.Windows.Forms.Timer syncTimer;
        private readonly List<string> logLines = new List<string>();
        private readonly object logLock = new object();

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
            cookiesPath = Path.Combine(dataDir, "cookies.json");
            Directory.CreateDirectory(dataDir);
            LoadSettings();
            BuildUi();
            BuildTray();
            timer = new System.Windows.Forms.Timer();
            timer.Interval = 60000;
            timer.Tick += delegate(object s, EventArgs e) { TimerTick(); };
            timer.Start();
            syncTimer = new System.Windows.Forms.Timer();
            syncTimer.Interval = 1000;
            syncTimer.Tick += delegate(object s, EventArgs e) { SyncPanelStore(); };
            syncTimer.Start();
        }

        private void BuildUi()
        {
            Text = "Rewards Automator";
            ClientSize = new Size(480, 660);
            BackColor = UiTheme.Bg;
            ForeColor = UiTheme.Ink;
            Font = new Font("Segoe UI", 9.5f);
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            Icon = UiDraw.AppIcon(32);
            DoubleBuffered = true;

            PictureBox logo = new PictureBox();
            logo.Size = new Size(42, 42);
            logo.Location = new Point(18, 16);
            logo.BackColor = UiTheme.Bg;
            logo.SizeMode = PictureBoxSizeMode.Zoom;
            logo.Image = UiDraw.IconBitmap(42);
            Controls.Add(logo);

            Label title = new Label();
            title.Text = "Rewards Automator";
            title.Font = new Font("Segoe UI", 16.5f, FontStyle.Bold);
            title.ForeColor = UiTheme.Ink;
            title.AutoSize = true;
            title.Location = new Point(70, 14);
            Controls.Add(title);

            Label sub = new Label();
            sub.Text = "Microsoft Rewards, on autopilot";
            sub.Font = new Font("Segoe UI", 9f);
            sub.ForeColor = UiTheme.Dim;
            sub.AutoSize = true;
            sub.Location = new Point(72, 42);
            Controls.Add(sub);

            titlePill = new Label();
            titlePill.Text = "v" + Program.AppVersion();
            titlePill.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            titlePill.ForeColor = UiTheme.Brass;
            titlePill.BackColor = UiTheme.Card;
            titlePill.TextAlign = ContentAlignment.MiddleCenter;
            titlePill.Size = new Size(62, 24);
            titlePill.Location = new Point(400, 22);
            Controls.Add(titlePill);

            CardPanel statusCard = new CardPanel();
            statusCard.Location = new Point(18, 76);
            statusCard.Size = new Size(444, 126);
            statusCard.Fill = UiTheme.Card;
            statusCard.Border = UiTheme.Line;
            Controls.Add(statusCard);

            statusLabel = new Label();
            statusLabel.Text = "Starting...";
            statusLabel.Font = new Font("Segoe UI", 13.5f, FontStyle.Bold);
            statusLabel.ForeColor = UiTheme.Ink;
            statusLabel.BackColor = UiTheme.Card;
            statusLabel.AutoSize = true;
            statusLabel.Location = new Point(16, 12);
            statusCard.Controls.Add(statusLabel);

            detailLabel = new Label();
            detailLabel.Text = "";
            detailLabel.Font = new Font("Segoe UI", 9f);
            detailLabel.ForeColor = UiTheme.Dim;
            detailLabel.BackColor = UiTheme.Card;
            detailLabel.AutoSize = true;
            detailLabel.Location = new Point(18, 44);
            statusCard.Controls.Add(detailLabel);

            progressBar = new ProgressBarEx();
            progressBar.Location = new Point(18, 72);
            progressBar.Size = new Size(408, 10);
            progressBar.BackColor = UiTheme.Card;
            statusCard.Controls.Add(progressBar);

            pointsLabel = new Label();
            pointsLabel.Text = "";
            pointsLabel.Font = new Font("Segoe UI", 8.5f);
            pointsLabel.ForeColor = UiTheme.Dim;
            pointsLabel.BackColor = UiTheme.Card;
            pointsLabel.AutoSize = true;
            pointsLabel.Location = new Point(18, 92);
            statusCard.Controls.Add(pointsLabel);

            startBtn = new RoundButton();
            startBtn.Text = "Start";
            startBtn.Glyph = "play";
            startBtn.Primary = true;
            startBtn.Font = new Font("Segoe UI", 12f, FontStyle.Bold);
            startBtn.Location = new Point(18, 214);
            startBtn.Size = new Size(444, 54);
            startBtn.Click += async delegate(object s, EventArgs e) { await StartNowAsync(); };
            Controls.Add(startBtn);

            signInBtn = new RoundButton();
            signInBtn.Text = "Sign in";
            signInBtn.Glyph = "signin";
            signInBtn.Location = new Point(18, 280);
            signInBtn.Size = new Size(105, 40);
            signInBtn.Click += async delegate(object s, EventArgs e) { await SignInAsync(); };
            Controls.Add(signInBtn);

            panelBtn = new RoundButton();
            panelBtn.Text = "Open panel";
            panelBtn.Glyph = "panel";
            panelBtn.Location = new Point(131, 280);
            panelBtn.Size = new Size(105, 40);
            panelBtn.Click += delegate(object s, EventArgs e) { OpenPanel(); };
            Controls.Add(panelBtn);

            updateBtn = new RoundButton();
            updateBtn.Text = "Check update";
            updateBtn.Glyph = "update";
            updateBtn.Location = new Point(244, 280);
            updateBtn.Size = new Size(105, 40);
            updateBtn.Click += async delegate(object s, EventArgs e) { await OnUpdateClickAsync(); };
            Controls.Add(updateBtn);

            quitBtn = new RoundButton();
            quitBtn.Text = "Quit";
            quitBtn.Glyph = "quit";
            quitBtn.Location = new Point(357, 280);
            quitBtn.Size = new Size(105, 40);
            quitBtn.Click += delegate(object s, EventArgs e) { reallyQuit = true; Close(); };
            Controls.Add(quitBtn);

            startupToggle = new ToggleSwitch();
            startupToggle.Text = "Start with Windows";
            startupToggle.Location = new Point(18, 332);
            startupToggle.Size = new Size(444, 26);
            startupToggle.Checked = IsStartupOn();
            startupToggle.Toggled += delegate(object s, EventArgs e) { SetStartup(startupToggle.Checked); };
            Controls.Add(startupToggle);

            CardPanel logCard = new CardPanel();
            logCard.Location = new Point(18, 370);
            logCard.Size = new Size(444, 238);
            logCard.Fill = UiTheme.Card;
            logCard.Border = UiTheme.Line;
            Controls.Add(logCard);

            Label logLabel = new Label();
            logLabel.Text = "LOG";
            logLabel.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            logLabel.ForeColor = UiTheme.Dim;
            logLabel.BackColor = UiTheme.Card;
            logLabel.AutoSize = true;
            logLabel.Location = new Point(16, 12);
            logCard.Controls.Add(logLabel);

            LinkButton copyLog = new LinkButton();
            copyLog.Text = "copy log";
            copyLog.Location = new Point(368, 8);
            copyLog.Size = new Size(62, 22);
            copyLog.Click += delegate(object s, EventArgs e) { CopyLog(); };
            logCard.Controls.Add(copyLog);

            LinkButton openLog = new LinkButton();
            openLog.Text = "open log";
            openLog.Location = new Point(300, 8);
            openLog.Size = new Size(62, 22);
            openLog.Click += delegate(object s, EventArgs e) { OpenLog(); };
            logCard.Controls.Add(openLog);

            logBox = new TextBox();
            logBox.Multiline = true;
            logBox.ReadOnly = true;
            logBox.ScrollBars = ScrollBars.Vertical;
            logBox.BackColor = UiTheme.LogBg;
            logBox.ForeColor = Color.FromArgb(205, 214, 228);
            logBox.BorderStyle = BorderStyle.None;
            logBox.Font = new Font("Consolas", 8.5f);
            logBox.Location = new Point(14, 38);
            logBox.Size = new Size(416, 186);
            logCard.Controls.Add(logBox);

            versionLabel = new Label();
            versionLabel.Text = "app " + Program.AppVersion() + " · script " + scriptVersion;
            versionLabel.Font = new Font("Segoe UI", 8.5f);
            versionLabel.ForeColor = UiTheme.Dim;
            versionLabel.AutoSize = true;
            versionLabel.Location = new Point(20, 622);
            Controls.Add(versionLabel);

            LinkButton repairBtn = new LinkButton();
            repairBtn.Text = "repair";
            repairBtn.Location = new Point(286, 616);
            repairBtn.Size = new Size(52, 24);
            repairBtn.Click += async delegate(object s, EventArgs e) { await RepairAsync(); };
            Controls.Add(repairBtn);

            LinkButton dataBtn = new LinkButton();
            dataBtn.Text = "open data folder";
            dataBtn.Location = new Point(342, 616);
            dataBtn.Size = new Size(120, 24);
            dataBtn.Click += delegate(object s, EventArgs e) { OpenDataFolder(); };
            Controls.Add(dataBtn);
        }

        private void SetVersionLabel()
        {
            if (InvokeRequired) { try { BeginInvoke(new Action(SetVersionLabel)); } catch (Exception) { } return; }
            try { versionLabel.Text = "app " + Program.AppVersion() + " · script " + (scriptVersion.Length > 0 ? scriptVersion : "?") + (scriptSource == "cached" ? " (new)" : ""); } catch (Exception) { }
        }

        private void SetUpdateButton()
        {
            if (InvokeRequired) { try { BeginInvoke(new Action(SetUpdateButton)); } catch (Exception) { } return; }
            try
            {
                if (pendingUpdate != null) updateBtn.Text = "Update " + updateLatest;
                else updateBtn.Text = "Check update";
                updateBtn.Enabled = !updateChecking;
            }
            catch (Exception) { }
        }

        private void BuildTray()
        {
            tray = new NotifyIcon();
            tray.Icon = UiDraw.AppIcon(32);
            tray.Text = "Rewards Automator";
            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Items.Add("Open", null, delegate(object s, EventArgs e) { ShowWindow(); });
            menu.Items.Add("Start now", null, async delegate(object s, EventArgs e) { ShowWindow(); await StartNowAsync(); });
            menu.Items.Add("Open panel", null, delegate(object s, EventArgs e) { OpenPanel(); });
            menu.Items.Add("Sign in", null, async delegate(object s, EventArgs e) { ShowWindow(); await SignInAsync(); });
            menu.Items.Add("Check for updates", null, async delegate(object s, EventArgs e) { await CheckExeUpdateAsync(true); });
            menu.Items.Add("Open log", null, delegate(object s, EventArgs e) { OpenLog(); });
            menu.Items.Add("Quit", null, delegate(object s, EventArgs e) { reallyQuit = true; Close(); });
            tray.ContextMenuStrip = menu;
            tray.DoubleClick += delegate(object s, EventArgs e) { ShowWindow(); };
            tray.Visible = true;
        }

        private void ShowBalloon(string title, string text)
        {
            try { if (tray != null) tray.ShowBalloonTip(4000, title, text, ToolTipIcon.Info); } catch (Exception) { }
        }

        private void ShowWindow()
        {
            if (InvokeRequired) { try { BeginInvoke(new Action(ShowWindow)); } catch (Exception) { } return; }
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

        // 3.0.7: after sign in and after a finished run the app lives in the
        // tray with no window open.
        private void HideToTray(string balloon)
        {
            if (InvokeRequired) { try { BeginInvoke(new Action<string>(HideToTray), balloon); } catch (Exception) { } return; }
            try { Hide(); } catch (Exception) { }
            if (!string.IsNullOrEmpty(balloon))
            {
                trayHintShown = true;
                ShowBalloon("Rewards Automator", balloon);
            }
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            UiDraw.DarkTitleBar(this);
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
                    ShowBalloon("Rewards Automator", "Still running in the tray. Right click the icon to quit.");
                }
                return;
            }
            try { timer.Stop(); } catch (Exception) { }
            try { syncTimer.Stop(); } catch (Exception) { }
            try { if (signWindow != null && !signWindow.IsDisposed) signWindow.Close(); } catch (Exception) { }
            try { if (panelWindow != null && !panelWindow.IsDisposed) panelWindow.Close(); } catch (Exception) { }
            try { if (tray != null) { tray.Visible = false; tray.Dispose(); } } catch (Exception) { }
            try { if (host != null) host.Dispose(); } catch (Exception) { }
            base.OnFormClosing(e);
        }

        protected override async void OnLoad(EventArgs e)
        {
            base.OnLoad(e);
            AppendLog("INFO  Rewards Automator desktop " + Program.AppVersion() + " started");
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
                AppendLog(on ? "INFO  Start with Windows: on" : "INFO  Start with Windows: off");
            }
            catch (Exception e) { AppendLog("ERROR Start with Windows failed: " + e.Message); }
        }

        private void SetStatus(string text, Color tone)
        {
            if (InvokeRequired) { try { BeginInvoke(new Action<string, Color>(SetStatus), text, tone); } catch (Exception) { } return; }
            try
            {
                statusLabel.Text = text;
                statusLabel.ForeColor = tone;
                string tip = "Rewards Automator - " + text;
                if (tip.Length > 63) tip = tip.Substring(0, 63);
                if (tray != null) tray.Text = tip;
            }
            catch (Exception) { }
        }

        private void SetDetail(string text)
        {
            if (InvokeRequired) { try { BeginInvoke(new Action<string>(SetDetail), text); } catch (Exception) { } return; }
            try { detailLabel.Text = text; } catch (Exception) { }
        }

        private void UpdateButtons()
        {
            if (InvokeRequired) { try { BeginInvoke(new Action(UpdateButtons)); } catch (Exception) { } return; }
            try
            {
                startBtn.Text = running ? "Stop" : "Start";
                startBtn.Glyph = running ? "stop" : "play";
                signInBtn.Enabled = !running;
                panelBtn.Enabled = true;
                updateBtn.Enabled = !updateChecking;
                quitBtn.Enabled = true;
            }
            catch (Exception) { }
        }

        private void AppendLog(string line)
        {
            string text = DateTime.Now.ToString("HH:mm:ss") + "  " + line;
            lock (logLock)
            {
                logLines.Add(text);
                if (logLines.Count > 400) logLines.RemoveAt(0);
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

        private void OpenLog()
        {
            try
            {
                string logPath = Path.Combine(dataDir, "app.log");
                if (!File.Exists(logPath)) File.WriteAllText(logPath, "", Encoding.UTF8);
                ProcessStartInfo psi = new ProcessStartInfo("notepad.exe", "\"" + logPath + "\"");
                psi.UseShellExecute = false;
                psi.CreateNoWindow = false;
                Process.Start(psi);
            }
            catch (Exception e) { AppendLog("WARN  could not open the log: " + e.Message); }
        }

        private void CopyLog()
        {
            try
            {
                string text;
                lock (logLock) { text = string.Join("\r\n", logLines.ToArray()); }
                Clipboard.SetText(text);
                AppendLog("INFO  log copied to the clipboard");
            }
            catch (Exception e) { AppendLog("WARN  could not copy the log: " + e.Message); }
        }

        private void OpenDataFolder()
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("explorer.exe", "\"" + dataDir + "\"");
                psi.UseShellExecute = false;
                Process.Start(psi);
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
                object[] saved = Program.LoadCookies(cookiesPath);
                if (saved != null && saved.Length > 0)
                {
                    try { await h.SetCookiesAsync(h.InitialSessionId, saved).ConfigureAwait(false); } catch (Exception) { }
                }
                object[] cookies = await h.GetCookiesAsync(h.InitialSessionId).ConfigureAwait(false);
                bool ok = Program.IsSignedIn(cookies);
                if (ok) Program.SaveCookies(cookiesPath, cookies);
                AppendLog(ok ? "INFO  sign in check: signed in" : "INFO  sign in check: not signed in");
                return ok;
            }
            catch (Exception e)
            {
                AppendLog("WARN  sign in check failed: " + e.Message);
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
            SetStatus("Checking for updates...", UiTheme.Brass);
            try
            {
                Dictionary<string, object> up = await Program.UpdateUserScriptAsync(dataDir).ConfigureAwait(false);
                string before = up.ContainsKey("before") ? Convert.ToString(up["before"]) : "";
                string ver = up.ContainsKey("version") ? Convert.ToString(up["version"]) : "";
                bool saved = up.ContainsKey("saved") && up["saved"] is bool && (bool)up["saved"];
                if (saved) AppendLog("INFO  script updated to " + ver + " (was " + before + ")");
                else if (ver.Length > 0) AppendLog("INFO  script " + ver + " is the latest");
                else AppendLog("WARN  script update check failed; using the built-in script");
            }
            catch (Exception e) { AppendLog("WARN  script update check failed: " + e.Message); }
            SetVersionLabel();
            Task ignored = Task.Run(new Func<Task>(delegate { return CheckExeUpdateAsync(false); }));
            SetStatus("Checking sign in...", UiTheme.Brass);
            signedIn = await CheckSignedInAsync();
            if (signedIn)
            {
                SetStatus("Signed in", UiTheme.Ok);
                AppendLog("INFO  signed in");
                UpdateDetailFromDisk();
                if (trayMode)
                {
                    ShowBalloon("Rewards Automator", "Running in the tray. Double-click the icon to open the window.");
                }
                await MaybeAutoRunAsync();
            }
            else
            {
                SetStatus("Sign in needed", UiTheme.Warn);
                SetDetail("Click Start or Sign in to sign in to Microsoft Rewards.");
                AppendLog("INFO  not signed in yet");
                if (trayMode)
                {
                    // 3.0.6: a tray start with no sign in shows the window, so
                    // the user sees the app and the Sign in button.
                    ShowWindow();
                    ShowBalloon("Rewards Automator", "Sign in needed. Click Start in the window.");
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
                        AppendLog("INFO  Start with Windows path updated");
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
            string ptsLine = "";
            double pct = 0;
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
                int total = dMax + mMax;
                int doneCount = dDone + mDone;
                if (total > 0) pct = Math.Min(100.0, doneCount * 100.0 / total);
                if (done) pct = 100;
                line = "Searches " + doneCount + "/" + total;
                if (today != "") line += "  ·  Today " + today + " pts";
                if (done) line += "  ·  done for today";
                if (today != "") ptsLine = "Today +" + today + " pts";
                if (pts != "") ptsLine += (ptsLine.Length > 0 ? "  ·  " : "") + pts + " pts total";
            }
            else if (done)
            {
                line = "Done for today";
                pct = 100;
            }
            SetDetail(line);
            if (InvokeRequired) { try { BeginInvoke(new Action<string, double>(SetPoints), ptsLine, pct); } catch (Exception) { } return; }
            SetPoints(ptsLine, pct);
        }

        private void SetPoints(string text, double pct)
        {
            try
            {
                pointsLabel.Text = text;
                progressBar.Value = pct;
            }
            catch (Exception) { }
        }

        private async Task MaybeAutoRunAsync()
        {
            if (!autoRun || running || !signedIn) return;
            if (ReadDoneDayFromDisk() == Program.BingDayKey()) { SetStatus("Done for today", UiTheme.Ok); UpdateDetailFromDisk(); return; }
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
            if (running) { StopRun(); return; }
            if (!signedIn)
            {
                signedIn = await CheckSignedInAsync();
                if (!signedIn) { await SignInAsync(); return; }
            }
            await RunHeadlessAsync();
        }

        private void StopRun()
        {
            stopRequested = true;
            AppendLog("INFO  stop requested");
            BrowserHost h = host;
            if (h != null) { Task ignored = Task.Run(new Func<Task>(delegate { try { return h.CloseAsync(); } catch (Exception) { return Task.FromResult(0); } })); }
        }

        private async Task RunHeadlessAsync()
        {
            if (running) return;
            running = true;
            stopRequested = false;
            UpdateButtons();
            SetStatus("Running...", UiTheme.Brass);
            bool done = false;
            bool needSignIn = false;
            int attempts = 0;
            while (attempts < 2 && !stopRequested)
            {
                attempts += 1;
                AppendLog("INFO  run started (headless " + browserPref + ", try " + attempts + "/2)");
                BrowserHost h = NewHost();
                GmHost g = new GmHost(h, storePath);
                g.Log = new Action<string>(AppendLog);
                h.StoreJson = new Func<string>(g.StoreJson);
                h.BridgeCalled = new Action<string, string>(g.HandleBinding);
                host = h;
                gm = g;
                done = false;
                needSignIn = false;
                try
                {
                    await h.LaunchAsync(true, profileDir, "", browserPref).ConfigureAwait(false);
                    object[] saved = Program.LoadCookies(cookiesPath);
                    if (saved != null && saved.Length > 0)
                    {
                        try { await h.SetCookiesAsync(h.InitialSessionId, saved).ConfigureAwait(false); } catch (Exception) { }
                    }
                    try { object[] ck = await h.GetCookiesAsync(h.InitialSessionId).ConfigureAwait(false); g.SeedCookies(ck); } catch (Exception) { }
                    await h.NavigateAsync(h.InitialSessionId, "https://rewards.bing.com/dashboard").ConfigureAwait(false);
                    Stopwatch loadWatch = Stopwatch.StartNew();
                    while (loadWatch.ElapsedMilliseconds < 25000 && h.InjectCount == 0)
                    {
                        await Task.Delay(200).ConfigureAwait(false);
                    }
                    AppendLog("INFO  script injected (" + h.InjectCount + ")");
                    Stopwatch runWatch = Stopwatch.StartNew();
                    while (runWatch.ElapsedMilliseconds < 25 * 60 * 1000)
                    {
                        await Task.Delay(2000).ConfigureAwait(false);
                        if (stopRequested) break;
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
                    AppendLog("ERROR run error: " + e.Message);
                }
                finally
                {
                    try { h.CloseAsync().Wait(4000); } catch (Exception) { }
                    try { h.Dispose(); } catch (Exception) { }
                    host = null;
                    gm = null;
                }
                if (done || needSignIn || stopRequested) break;
                AppendLog("WARN  run ended without finishing; retry in 4s");
                await Task.Delay(4000).ConfigureAwait(false);
            }
            running = false;
            UpdateButtons();
            UpdateDetailFromDisk();
            SaveSettings();
            if (stopRequested)
            {
                SetStatus("Stopped", UiTheme.Warn);
                AppendLog("INFO  run stopped");
                return;
            }
            if (needSignIn)
            {
                signedIn = false;
                SetStatus("Sign in needed", UiTheme.Warn);
                AppendLog("WARN  Bing is signed out");
                return;
            }
            if (done)
            {
                SetStatus("Done for today", UiTheme.Ok);
                AppendLog("INFO  run finished: done for today");
                ClosePanelWindow();
                HideToTray("Done for today. Everything is closed. Running in the tray.");
                await MaybeApplyUpdateAsync();
                return;
            }
            SetStatus("Run ended", UiTheme.Warn);
            AppendLog("WARN  run ended without finishing");
        }

        private async Task SignInAsync()
        {
            if (running) return;
            running = true;
            UpdateButtons();
            SetStatus("Sign in in the app window", UiTheme.Brass);
            AppendLog("INFO  opening the sign in window");
            object[] cookies = null;
            bool failed = false;
            WebWindow w = null;
            try
            {
                w = new WebWindow("signin", dataDir, storePath, "", "", false);
                w.PreCookies = Program.LoadCookies(cookiesPath);
                w.Log = new Action<string>(AppendLog);
                TaskCompletionSource<object[]> tcs = new TaskCompletionSource<object[]>();
                w.SignedIn = delegate(object[] ck) { tcs.TrySetResult(ck); };
                w.ClosedByUser = delegate { tcs.TrySetResult(null); };
                signWindow = w;
                w.Show(this);
                Task first = await Task.WhenAny(tcs.Task, Task.Delay(15 * 60 * 1000)).ConfigureAwait(true);
                if (first == tcs.Task) cookies = tcs.Task.Result;
                failed = w.Failed;
            }
            catch (Exception e)
            {
                AppendLog("ERROR sign in window failed: " + e.Message);
                failed = true;
            }
            finally
            {
                try { if (w != null && !w.IsDisposed) w.Close(); } catch (Exception) { }
                signWindow = null;
            }
            if (cookies != null && cookies.Length > 0)
            {
                Program.SaveCookies(cookiesPath, cookies);
                signedIn = true;
                SetStatus("Signed in", UiTheme.Ok);
                AppendLog("INFO  signed in (" + cookies.Length + " cookies saved)");
                running = false;
                UpdateButtons();
                HideToTray("Signed in. Running in the tray. Double-click the tray icon or the exe to open.");
                await RunHeadlessAsync();
                return;
            }
            if (failed)
            {
                AppendLog("WARN  the app window is not available; using the browser window for sign in");
                await SignInWithBrowserAsync();
                return;
            }
            running = false;
            UpdateButtons();
            SetStatus("Sign in needed", UiTheme.Warn);
            AppendLog("WARN  sign in window closed before sign in");
        }

        // 3.0.6 fallback: a visible browser window when WebView2 is missing.
        private async Task SignInWithBrowserAsync()
        {
            SetStatus("Sign in in the browser window", UiTheme.Brass);
            AppendLog("INFO  opening the browser for sign in");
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
                    if (Program.IsSignedIn(cookies)) { ok = true; Program.SaveCookies(cookiesPath, cookies); await Task.Delay(2000).ConfigureAwait(false); break; }
                }
            }
            catch (Exception e) { AppendLog("ERROR sign in error: " + e.Message); }
            finally
            {
                try { h.CloseAsync().Wait(4000); } catch (Exception) { }
                try { h.Dispose(); } catch (Exception) { }
            }
            if (ok)
            {
                signedIn = true;
                SetStatus("Signed in", UiTheme.Ok);
                AppendLog("INFO  signed in");
                running = false;
                UpdateButtons();
                HideToTray("Signed in. Running in the tray. Double-click the tray icon or the exe to open.");
                await RunHeadlessAsync();
                return;
            }
            running = false;
            UpdateButtons();
            SetStatus("Sign in needed", UiTheme.Warn);
            AppendLog("WARN  sign in did not finish");
        }

        private void OpenPanel()
        {
            if (panelWindow != null && !panelWindow.IsDisposed) { panelWindow.Activate(); return; }
            string src;
            string script = Program.LoadUserScript(dataDir, out src);
            scriptSource = src;
            scriptVersion = Program.ScriptVersion(script);
            WebWindow w = new WebWindow("panel", dataDir, storePath, script, Program.ReadResource("RewardsAutomator.shim.js"), false);
            w.SeedCookies = Program.LoadCookies(cookiesPath);
            w.PreCookies = Program.LoadCookies(cookiesPath);
            w.Log = new Action<string>(AppendLog);
            w.PanelSet = new Action<string, string>(OnPanelSet);
            w.PanelDel = new Action<string>(OnPanelDel);
            w.ClosedByUser = delegate
            {
                if (w.Failed)
                {
                    AppendLog("WARN  the panel window is not available (WebView2 missing). The tasks still run.");
                    ShowBalloon("Rewards Automator", "The panel window needs WebView2. The tasks still run.");
                }
                panelWindow = null;
            };
            panelWindow = w;
            pushedStore.Clear();
            w.Show(this);
            AppendLog("INFO  panel window opened");
        }

        private void ClosePanelWindow()
        {
            if (InvokeRequired) { try { BeginInvoke(new Action(ClosePanelWindow)); } catch (Exception) { } return; }
            try { if (panelWindow != null && !panelWindow.IsDisposed) panelWindow.Close(); } catch (Exception) { }
            panelWindow = null;
        }

        private void OnPanelSet(string key, string value)
        {
            if (key == "ra_app_cmd_v1")
            {
                string cmd = "";
                try
                {
                    Dictionary<string, object> d = new JavaScriptSerializer().DeserializeObject(value) as Dictionary<string, object>;
                    if (d != null && d.ContainsKey("cmd")) cmd = Convert.ToString(d["cmd"]);
                }
                catch (Exception) { }
                AppendLog("INFO  panel command: " + cmd);
                if (cmd == "start" || cmd == "daily") { Task ignored = Task.Run(new Func<Task>(StartNowAsync)); }
                else if (cmd == "stop") { StopRun(); }
                else if (cmd == "claim" || cmd == "checkin" || cmd == "read") { Task ignored = Task.Run(new Func<Task>(delegate { return RunCommandAsync(cmd); })); }
                return;
            }
            if (key == "ra_panel_settings_v1") { ApplyPanelSettings(value); return; }
            if (key == "ra_goal_v1" || key == "ra_theme_v1" || key == "ra_rgb_v1" || key == "ra_ui_mode_v1") { ApplyStoreValue(key, value); return; }
        }

        // 3.0.8: a do-now button in the panel window (claim now, check in, read
        // now). When a run is going the command goes to the hidden page; when
        // not, a normal run does the task.
        private async Task RunCommandAsync(string cmd)
        {
            BrowserHost h = host;
            if (running && h != null && h.Cdp != null && !h.Cdp.Closed)
            {
                long at = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds;
                string json = "{\"cmd\":\"" + cmd + "\",\"at\":" + at + "}";
                try
                {
                    string lit = new JavaScriptSerializer().Serialize(json);
                    await h.EvaluateAsync(h.InitialSessionId, "window.__raStoreSet('ra_run_cmd_v1', " + lit + ")").ConfigureAwait(true);
                    AppendLog("INFO  command sent to the run: " + cmd);
                    return;
                }
                catch (Exception e) { AppendLog("WARN  command failed: " + e.Message); }
            }
            await StartNowAsync();
        }

        // 3.0.8: reset the browser data (the hidden browser profile and the
        // WebView2 folder) when Edge or the app window gets stuck. The saved
        // sign in (cookies.json) is kept.
        private async Task RepairAsync()
        {
            if (running) { AppendLog("WARN  repair waits for the run to finish"); ShowBalloon("Rewards Automator", "Repair waits for the run to finish."); return; }
            AppendLog("INFO  repair started");
            ClosePanelWindow();
            Dictionary<string, object> r = null;
            try { r = await Task.Run(new Func<Dictionary<string, object>>(delegate { return Program.RepairData(dataDir, profileDir, new Action<string>(AppendLog)); })).ConfigureAwait(true); }
            catch (Exception e) { AppendLog("WARN  repair failed: " + e.Message); }
            bool ok = r != null && r.ContainsKey("ok") && r["ok"] is bool && (bool)r["ok"];
            AppendLog(ok ? "INFO  repair done" : "WARN  repair finished with errors");
            SetStatus(signedIn ? "Signed in" : "Sign in needed", signedIn ? UiTheme.Ok : UiTheme.Warn);
            ShowBalloon("Rewards Automator", ok ? "Browser data reset. The saved sign in is kept." : "Repair finished with errors. See the log.");
        }

        private void OnPanelDel(string key)
        {
        }

        private void ApplyStoreValue(string key, string value)
        {
            Dictionary<string, string> store = Program.ReadStoreFile(storePath);
            store[key] = value;
            Program.WriteStoreFile(storePath, store);
            if (gm != null) { try { gm.SetValue(key, value); } catch (Exception) { } }
            if (panelWindow != null && !panelWindow.IsDisposed)
            {
                panelWindow.PushStore(key, value);
                pushedStore[key] = value;
            }
        }

        private void ApplyPanelSettings(string json)
        {
            Dictionary<string, object> settings = null;
            try { settings = new JavaScriptSerializer().DeserializeObject(json) as Dictionary<string, object>; }
            catch (Exception) { settings = null; }
            if (settings == null) return;
            Dictionary<string, string> store = Program.ReadStoreFile(storePath);
            string raw = store.ContainsKey("ra_state_v1") ? store["ra_state_v1"] : "";
            Dictionary<string, object> st = null;
            try { st = new JavaScriptSerializer().DeserializeObject(raw) as Dictionary<string, object>; }
            catch (Exception) { st = null; }
            if (st == null) st = new Dictionary<string, object>();
            foreach (KeyValuePair<string, object> kv in settings) st[kv.Key] = kv.Value;
            string merged = new JavaScriptSerializer().Serialize(st);
            ApplyStoreValue("ra_state_v1", merged);
            if (st.ContainsKey("autoDaily") && st["autoDaily"] != null)
            {
                bool ad = Convert.ToBoolean(st["autoDaily"]);
                if (ad != autoRun) { autoRun = ad; SaveSettings(); }
            }
        }

        private void SyncPanelStore()
        {
            if (panelWindow == null || panelWindow.IsDisposed) return;
            Dictionary<string, string> store = Program.ReadStoreFile(storePath);
            foreach (KeyValuePair<string, string> kv in store)
            {
                string old;
                if (!pushedStore.TryGetValue(kv.Key, out old) || old != kv.Value)
                {
                    pushedStore[kv.Key] = kv.Value;
                    panelWindow.PushStore(kv.Key, kv.Value);
                }
            }
            List<string> gone = null;
            foreach (string k in pushedStore.Keys)
            {
                if (!store.ContainsKey(k)) { if (gone == null) gone = new List<string>(); gone.Add(k); }
            }
            if (gone != null)
            {
                foreach (string k in gone) { pushedStore.Remove(k); panelWindow.PushStoreDel(k); }
            }
        }

        private async Task OnUpdateClickAsync()
        {
            if (pendingUpdate != null)
            {
                if (running) { AppendLog("INFO  update waits for the run to finish"); return; }
                await MaybeApplyUpdateAsync();
                return;
            }
            await CheckExeUpdateAsync(true);
        }

        private async Task CheckExeUpdateAsync(bool manual)
        {
            if (updateChecking) return;
            updateChecking = true;
            SetUpdateButton();
            if (manual) { SetStatus("Checking for updates...", UiTheme.Brass); AppendLog("INFO  checking for a new app version"); }
            try
            {
                Dictionary<string, object> r = await Program.CheckExeUpdateAsync(dataDir).ConfigureAwait(true);
                string latest = r.ContainsKey("latest") ? Convert.ToString(r["latest"]) : "";
                bool newer = r.ContainsKey("newer") && r["newer"] is bool && (bool)r["newer"];
                bool saved = r.ContainsKey("saved") && r["saved"] is bool && (bool)r["saved"];
                string err = r.ContainsKey("error") ? Convert.ToString(r["error"]) : "";
                if (saved)
                {
                    pendingUpdate = Convert.ToString(r["path"]);
                    updateLatest = latest;
                    AppendLog("INFO  app update " + latest + " downloaded (" + Convert.ToString(r["bytes"]) + " bytes)");
                    if (manual) ShowBalloon("Rewards Automator", "Update " + latest + " is ready. The app restarts by itself.");
                    await MaybeApplyUpdateAsync().ConfigureAwait(true);
                }
                else if (newer)
                {
                    AppendLog("WARN  app update " + latest + " found but not saved: " + err);
                }
                else if (err.Length > 0)
                {
                    AppendLog("WARN  app update check failed: " + err);
                }
                else
                {
                    AppendLog("INFO  app " + Program.AppVersion() + " is the latest");
                }
            }
            catch (Exception e) { AppendLog("WARN  app update check failed: " + e.Message); }
            finally
            {
                updateChecking = false;
                SetUpdateButton();
                if (manual && !running) SetStatus(signedIn ? "Signed in" : "Sign in needed", signedIn ? UiTheme.Ok : UiTheme.Warn);
            }
        }

        private async Task MaybeApplyUpdateAsync()
        {
            if (pendingUpdate == null || running || updateApplying) return;
            updateApplying = true;
            AppendLog("INFO  applying app update " + updateLatest);
            string err;
            string self = Application.ExecutablePath;
            bool ok = Program.SwapExe(pendingUpdate, self, out err);
            if (!ok)
            {
                AppendLog("WARN  app update could not replace the exe: " + err);
                updateApplying = false;
                return;
            }
            AppendLog("INFO  restarting the new app version");
            try { if (panelWindow != null && !panelWindow.IsDisposed) panelWindow.Close(); } catch (Exception) { }
            try { if (Program.SingleMutex != null) { Program.SingleMutex.ReleaseMutex(); Program.SingleMutex.Dispose(); Program.SingleMutex = null; } } catch (Exception) { }
            Program.StartExe(self, "--tray");
            reallyQuit = true;
            try { Close(); } catch (Exception) { }
            Application.Exit();
            await Task.FromResult(0);
        }
    }
}
