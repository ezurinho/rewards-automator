using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace RewardsAutomator
{
    // 3.0.7: one dark theme for the whole app window. Same colors as the panel.
    public static class UiTheme
    {
        public static readonly Color Bg = Color.FromArgb(13, 17, 27);
        public static readonly Color Card = Color.FromArgb(21, 27, 42);
        public static readonly Color Card2 = Color.FromArgb(28, 36, 56);
        public static readonly Color Line = Color.FromArgb(44, 55, 78);
        public static readonly Color Ink = Color.FromArgb(244, 236, 220);
        public static readonly Color Dim = Color.FromArgb(150, 162, 182);
        public static readonly Color Brass = Color.FromArgb(233, 176, 74);
        public static readonly Color Brass2 = Color.FromArgb(248, 208, 124);
        public static readonly Color BrassInk = Color.FromArgb(26, 19, 5);
        public static readonly Color Ok = Color.FromArgb(103, 211, 145);
        public static readonly Color Warn = Color.FromArgb(240, 197, 90);
        public static readonly Color Bad = Color.FromArgb(239, 123, 107);
        public static readonly Color LogBg = Color.FromArgb(9, 12, 20);
    }

    public static class UiDraw
    {
        [DllImport("dwmapi.dll")]
        private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

        public static GraphicsPath Round(Rectangle r, int radius)
        {
            GraphicsPath p = new GraphicsPath();
            int d = Math.Max(0, Math.Min(radius * 2, Math.Min(r.Width, r.Height)));
            if (d <= 0) { p.AddRectangle(r); return p; }
            p.AddArc(r.X, r.Y, d, d, 180, 90);
            p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            p.CloseFigure();
            return p;
        }

        public static void FillRound(Graphics g, Rectangle r, int radius, Color c)
        {
            using (GraphicsPath p = Round(r, radius))
            using (SolidBrush b = new SolidBrush(c)) { g.FillPath(b, p); }
        }

        public static void StrokeRound(Graphics g, Rectangle r, int radius, Color c, float w)
        {
            Rectangle rr = new Rectangle(r.X, r.Y, r.Width - 1, r.Height - 1);
            using (GraphicsPath p = Round(rr, radius))
            using (Pen pen = new Pen(c, w)) { g.DrawPath(pen, p); }
        }

        public static void DarkTitleBar(Form f)
        {
            try
            {
                int on = 1;
                DwmSetWindowAttribute(f.Handle, 20, ref on, 4);
                DwmSetWindowAttribute(f.Handle, 19, ref on, 4);
            }
            catch (Exception) { }
        }

        // 3.0.7: the app icon: a brass rounded square with a dark trophy.
        public static Bitmap IconBitmap(int size)
        {
            Bitmap bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.Transparent);
                Rectangle r = new Rectangle(0, 0, size, size);
                using (GraphicsPath p = Round(r, Math.Max(4, size / 4)))
                using (LinearGradientBrush b = new LinearGradientBrush(r, UiTheme.Brass2, UiTheme.Brass, 90f))
                {
                    g.FillPath(b, p);
                }
                float s = size / 32f;
                using (SolidBrush ink = new SolidBrush(UiTheme.BrassInk))
                {
                    // cup
                    g.FillEllipse(ink, 9 * s, 6 * s, 14 * s, 12 * s);
                    g.FillRectangle(ink, 8 * s, 10 * s, 16 * s, 4 * s);
                    // handles
                    using (Pen pen = new Pen(UiTheme.BrassInk, 2.2f * s))
                    {
                        g.DrawArc(pen, 4 * s, 8 * s, 8 * s, 8 * s, 90, 180);
                        g.DrawArc(pen, 20 * s, 8 * s, 8 * s, 8 * s, 270, 180);
                    }
                    // stem and base
                    g.FillRectangle(ink, 14.5f * s, 17 * s, 3 * s, 5 * s);
                    using (GraphicsPath bp = Round(new Rectangle((int)(9 * s), (int)(22 * s), (int)(14 * s), (int)(4 * s)), (int)(2 * s)))
                    {
                        g.FillPath(ink, bp);
                    }
                }
            }
            return bmp;
        }

        public static Icon AppIcon(int size)
        {
            try
            {
                using (Bitmap bmp = IconBitmap(size))
                {
                    IntPtr h = bmp.GetHicon();
                    try { return (Icon)Icon.FromHandle(h).Clone(); }
                    finally { DestroyIcon(h); }
                }
            }
            catch (Exception) { return SystemIcons.Application; }
        }

        [DllImport("user32.dll")]
        private static extern bool DestroyIcon(IntPtr handle);
    }

    // 3.0.7: a flat rounded button with a small drawn icon. Primary buttons
    // are brass, the rest are dark cards with a thin line.
    public class RoundButton : Control
    {
        public bool Primary = false;
        public string Glyph = "";
        public bool Small = false;
        private bool hover = false;
        private bool down = false;

        public RoundButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.Selectable, true);
            TabStop = true;
            Cursor = Cursors.Hand;
            Font = new Font("Segoe UI", 10f, FontStyle.Bold);
            BackColor = UiTheme.Bg;
            ForeColor = UiTheme.Ink;
        }

        protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { hover = false; down = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e) { if (e.Button == MouseButtons.Left) { down = true; Invalidate(); } base.OnMouseDown(e); }
        protected override void OnMouseUp(MouseEventArgs e) { down = false; Invalidate(); base.OnMouseUp(e); }
        protected override void OnEnabledChanged(EventArgs e) { Invalidate(); base.OnEnabledChanged(e); }
        protected override void OnGotFocus(EventArgs e) { Invalidate(); base.OnGotFocus(e); }
        protected override void OnLostFocus(EventArgs e) { Invalidate(); base.OnLostFocus(e); }
        protected override void OnTextChanged(EventArgs e) { Invalidate(); base.OnTextChanged(e); }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            if (e.KeyCode == Keys.Enter || e.KeyCode == Keys.Space)
            {
                e.Handled = true;
                OnClick(EventArgs.Empty);
            }
            base.OnKeyDown(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent != null ? Parent.BackColor : UiTheme.Bg);
            Rectangle r = new Rectangle(0, 0, Width, Height);
            int radius = Small ? 9 : 14;
            Color fill;
            Color ink;
            Color border;
            if (Primary)
            {
                fill = !Enabled ? Color.FromArgb(96, 82, 48) : (down ? UiTheme.Brass : (hover ? UiTheme.Brass2 : UiTheme.Brass));
                ink = Enabled ? UiTheme.BrassInk : Color.FromArgb(60, 52, 34);
                border = Color.FromArgb(0, 0, 0, 0);
            }
            else
            {
                fill = !Enabled ? UiTheme.Card : (down ? UiTheme.Card : (hover ? UiTheme.Card2 : UiTheme.Card));
                ink = Enabled ? UiTheme.Ink : UiTheme.Dim;
                border = hover && Enabled ? Color.FromArgb(90, 108, 142) : UiTheme.Line;
            }
            using (GraphicsPath p = UiDraw.Round(new Rectangle(0, 0, Width - 1, Height - 1), radius))
            {
                if (Primary && Enabled)
                {
                    using (LinearGradientBrush b = new LinearGradientBrush(r, fill, Color.FromArgb(Math.Max(0, fill.R - 18), Math.Max(0, fill.G - 18), Math.Max(0, fill.B - 18)), 90f))
                    {
                        g.FillPath(b, p);
                    }
                }
                else
                {
                    using (SolidBrush b = new SolidBrush(fill)) { g.FillPath(b, p); }
                }
                if (border.A > 0)
                {
                    using (Pen pen = new Pen(border, 1f)) { g.DrawPath(pen, p); }
                }
            }
            if (Focused)
            {
                UiDraw.StrokeRound(g, new Rectangle(2, 2, Width - 5, Height - 5), radius - 2, UiTheme.Brass2, 1.5f);
            }
            float iconW = Glyph.Length > 0 ? (Small ? 14f : 18f) : 0f;
            SizeF ts = g.MeasureString(Text, Font);
            float total = iconW + (iconW > 0 ? 7f : 0f) + ts.Width;
            float x = (Width - total) / 2f;
            float cy = Height / 2f;
            if (Glyph.Length > 0)
            {
                DrawGlyph(g, Glyph, new RectangleF(x, cy - iconW / 2f, iconW, iconW), ink);
                x += iconW + 7f;
            }
            using (SolidBrush tb = new SolidBrush(ink))
            {
                g.DrawString(Text, Font, tb, x, cy - ts.Height / 2f);
            }
        }

        public static void DrawGlyph(Graphics g, string glyph, RectangleF r, Color c)
        {
            float x = r.X, y = r.Y, w = r.Width, h = r.Height;
            using (SolidBrush b = new SolidBrush(c))
            using (Pen pen = new Pen(c, Math.Max(1.6f, w / 9f)))
            {
                pen.StartCap = LineCap.Round;
                pen.EndCap = LineCap.Round;
                pen.LineJoin = LineJoin.Round;
                if (glyph == "play")
                {
                    PointF[] tri = new PointF[] { new PointF(x + w * 0.22f, y + h * 0.12f), new PointF(x + w * 0.88f, y + h * 0.5f), new PointF(x + w * 0.22f, y + h * 0.88f) };
                    g.FillPolygon(b, tri);
                }
                else if (glyph == "stop")
                {
                    UiDraw.FillRound(g, new Rectangle((int)(x + w * 0.18f), (int)(y + h * 0.18f), (int)(w * 0.64f), (int)(h * 0.64f)), (int)(w * 0.12f), c);
                }
                else if (glyph == "signin")
                {
                    g.DrawRectangle(pen, x + w * 0.12f, y + h * 0.14f, w * 0.5f, h * 0.72f);
                    g.DrawLine(pen, x + w * 0.42f, y + h * 0.5f, x + w * 0.92f, y + h * 0.5f);
                    g.DrawLines(pen, new PointF[] { new PointF(x + w * 0.72f, y + h * 0.28f), new PointF(x + w * 0.94f, y + h * 0.5f), new PointF(x + w * 0.72f, y + h * 0.72f) });
                }
                else if (glyph == "panel")
                {
                    g.DrawRectangle(pen, x + w * 0.1f, y + h * 0.14f, w * 0.8f, h * 0.72f);
                    g.DrawLine(pen, x + w * 0.1f, y + h * 0.36f, x + w * 0.9f, y + h * 0.36f);
                    g.DrawLine(pen, x + w * 0.28f, y + h * 0.52f, x + w * 0.72f, y + h * 0.52f);
                    g.DrawLine(pen, x + w * 0.28f, y + h * 0.68f, x + w * 0.58f, y + h * 0.68f);
                }
                else if (glyph == "update")
                {
                    g.DrawArc(pen, x + w * 0.14f, y + h * 0.14f, w * 0.72f, h * 0.72f, 40, 280);
                    g.DrawLines(pen, new PointF[] { new PointF(x + w * 0.62f, y + h * 0.06f), new PointF(x + w * 0.86f, y + h * 0.26f), new PointF(x + w * 0.6f, y + h * 0.38f) });
                }
                else if (glyph == "quit")
                {
                    g.DrawLine(pen, x + w * 0.22f, y + h * 0.22f, x + w * 0.78f, y + h * 0.78f);
                    g.DrawLine(pen, x + w * 0.78f, y + h * 0.22f, x + w * 0.22f, y + h * 0.78f);
                }
                else if (glyph == "log")
                {
                    g.DrawLine(pen, x + w * 0.14f, y + h * 0.24f, x + w * 0.86f, y + h * 0.24f);
                    g.DrawLine(pen, x + w * 0.14f, y + h * 0.5f, x + w * 0.86f, y + h * 0.5f);
                    g.DrawLine(pen, x + w * 0.14f, y + h * 0.76f, x + w * 0.62f, y + h * 0.76f);
                }
            }
        }
    }

    // 3.0.7: a small pill button used in the log header and the footer.
    public class LinkButton : Control
    {
        private bool hover = false;
        public LinkButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.Selectable, true);
            TabStop = true;
            Cursor = Cursors.Hand;
            Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            BackColor = UiTheme.Card;
            ForeColor = UiTheme.Dim;
        }
        protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { hover = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent != null ? Parent.BackColor : UiTheme.Card);
            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath p = UiDraw.Round(r, Height / 2))
            using (SolidBrush b = new SolidBrush(hover ? UiTheme.Card2 : UiTheme.Card))
            using (Pen pen = new Pen(hover ? UiTheme.Brass : UiTheme.Line, 1f))
            {
                g.FillPath(b, p);
                g.DrawPath(pen, p);
            }
            SizeF ts = g.MeasureString(Text, Font);
            using (SolidBrush tb = new SolidBrush(hover ? UiTheme.Brass : UiTheme.Dim))
            {
                g.DrawString(Text, Font, tb, (Width - ts.Width) / 2f, (Height - ts.Height) / 2f);
            }
        }
        protected override void OnClick(EventArgs e) { base.OnClick(e); }
    }

    // 3.0.7: a rounded toggle switch with a label.
    public class ToggleSwitch : Control
    {
        private bool on = false;
        private bool hover = false;
        public event EventHandler Toggled;
        public ToggleSwitch()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.Selectable, true);
            TabStop = true;
            Cursor = Cursors.Hand;
            Font = new Font("Segoe UI", 9.5f);
            BackColor = UiTheme.Bg;
            ForeColor = UiTheme.Ink;
        }
        public bool Checked
        {
            get { return on; }
            set { if (on != value) { on = value; Invalidate(); } }
        }
        protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { hover = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnClick(EventArgs e)
        {
            on = !on;
            Invalidate();
            if (Toggled != null) Toggled(this, EventArgs.Empty);
            base.OnClick(e);
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent != null ? Parent.BackColor : UiTheme.Bg);
            int w = 38, h = 20;
            Rectangle track = new Rectangle(0, (Height - h) / 2, w, h);
            using (GraphicsPath p = UiDraw.Round(track, h / 2))
            using (SolidBrush b = new SolidBrush(on ? UiTheme.Brass : (hover ? UiTheme.Card2 : UiTheme.Card)))
            using (Pen pen = new Pen(on ? UiTheme.Brass : UiTheme.Line, 1f))
            {
                g.FillPath(b, p);
                g.DrawPath(pen, p);
            }
            int kx = on ? w - h + 2 : 2;
            using (SolidBrush kb = new SolidBrush(on ? UiTheme.BrassInk : UiTheme.Dim))
            {
                g.FillEllipse(kb, kx, (Height - h) / 2 + 2, h - 4, h - 4);
            }
            SizeF ts = g.MeasureString(Text, Font);
            using (SolidBrush tb = new SolidBrush(UiTheme.Ink))
            {
                g.DrawString(Text, Font, tb, w + 10, (Height - ts.Height) / 2f);
            }
        }
    }

    // 3.0.7: a rounded progress bar with a brass fill.
    public class ProgressBarEx : Control
    {
        private double value = 0;
        public Color BarColor = UiTheme.Brass;
        public ProgressBarEx()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            BackColor = UiTheme.Card;
        }
        public double Value
        {
            get { return value; }
            set { double v = Math.Max(0, Math.Min(100, value)); if (Math.Abs(v - this.value) > 0.01) { this.value = v; Invalidate(); } }
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent != null ? Parent.BackColor : UiTheme.Card);
            Rectangle r = new Rectangle(0, 0, Width, Height);
            using (GraphicsPath p = UiDraw.Round(r, Height / 2))
            using (SolidBrush b = new SolidBrush(UiTheme.Card2)) { g.FillPath(b, p); }
            int fw = (int)Math.Round(Width * value / 100.0);
            if (fw > 0)
            {
                if (fw < Height) fw = Height;
                Rectangle fr = new Rectangle(0, 0, Math.Min(Width, fw), Height);
                using (GraphicsPath p = UiDraw.Round(fr, Height / 2))
                using (LinearGradientBrush b = new LinearGradientBrush(fr, UiTheme.Brass2, BarColor, 0f)) { g.FillPath(b, p); }
            }
        }
    }

    // 3.0.7: a rounded card panel that paints its own background and border.
    public class CardPanel : Panel
    {
        public int Radius = 16;
        public Color Fill = UiTheme.Card;
        public Color Border = UiTheme.Line;
        public CardPanel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            BackColor = UiTheme.Bg;
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent != null ? Parent.BackColor : UiTheme.Bg);
            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath p = UiDraw.Round(r, Radius))
            using (SolidBrush b = new SolidBrush(Fill))
            using (Pen pen = new Pen(Border, 1f))
            {
                g.FillPath(b, p);
                g.DrawPath(pen, p);
            }
        }
    }
}
