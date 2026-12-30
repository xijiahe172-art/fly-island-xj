using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using System.Windows.Shapes;
using WF = System.Windows.Forms;

namespace EdgeDock
{
    // With the panel out of sight the arrow is the way back; it goes once the panel comes out.
    public partial class PanelWindow
    {
        ArrowWindow arrow;

        void StartArrow()
        {
            arrow = new ArrowWindow(this);
            IsVisibleChanged += (s, e) => UpdateArrow();
        }

        void UpdateArrow()
        {
            if (arrow == null) return;
            if (IsVisible || Store.C.Light || !warmed) { arrow.SetShown(false); return; }
            var wa = ArrowArea;
            arrow.PlaceArrow(Side, wa, Screens.ScaleAt(wa), Math.Max(0, Math.Min(1, Store.C.ArrowAt)));
            arrow.SetShown(true);
        }

        internal int ArrowSide { get { return Side; } }
        internal System.Drawing.Rectangle ArrowArea
        {
            get { return area.Width > 0 ? area : WF.Screen.PrimaryScreen.WorkingArea; }
        }
        internal double ArrowScale { get { return Screens.ScaleAt(ArrowArea); } }

        internal void CommitArrow(int side, double at)
        {
            Store.C.ArrowAt = Math.Max(0, Math.Min(1, at));
            if (side != Side) SetSide(side);
            else Store.Save();
            UpdateArrow();
        }
    }

    // A faint arrow at the edge of the panel's screen. It can be carried along the edge,
    // and across to the other side, where it is a small ball on the way.
    public class ArrowWindow : Window
    {
        const double Long = 64, Short = 20, Ball = 32, BallWin = 72, Leave = 26;
        readonly PanelWindow owner;
        readonly IntPtr hwnd;
        readonly Path sign = new Path();
        readonly Ellipse ball = new Ellipse();
        readonly Ellipse ring1 = new Ellipse(), ring2 = new Ellipse();
        readonly RotateTransform turn = new RotateTransform(0);
        readonly ScaleTransform ballScale = new ScaleTransform(1, 1), ring1Scale = new ScaleTransform(1, 1), ring2Scale = new ScaleTransform(1, 1);
        bool pressed, dragging, ballMode, wobbling;
        Native.POINT dragFrom;
        System.Drawing.Rectangle dragArea;
        int dragSide;
        double dragScale, dragOffset;

        public ArrowWindow(PanelWindow panel)
        {
            owner = panel;
            WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = null;
            ShowInTaskbar = false; ShowActivated = false; Topmost = true; ResizeMode = ResizeMode.NoResize;
            Title = "Portside"; UseLayoutRounding = true; SnapsToDevicePixels = true;
            sign.Data = Geometry.Parse("M 0,0 L 8,9 L 0,18");
            sign.Stroke = new SolidColorBrush(Color.FromRgb(0xF4, 0xF4, 0xF2));
            sign.StrokeThickness = 2.4;
            sign.StrokeStartLineCap = PenLineCap.Round; sign.StrokeEndLineCap = PenLineCap.Round;
            sign.StrokeLineJoin = PenLineJoin.Round;
            sign.HorizontalAlignment = HorizontalAlignment.Center; sign.VerticalAlignment = VerticalAlignment.Center;
            sign.RenderTransformOrigin = new Point(0.5, 0.5); sign.RenderTransform = turn;
            sign.Effect = new DropShadowEffect { Color = Colors.Black, BlurRadius = 5, ShadowDepth = 0, Opacity = 0.85 };
            sign.Opacity = 0.35;
            ball.Width = ball.Height = Ball;
            ball.Fill = new SolidColorBrush(Color.FromArgb(42, 255, 255, 255));
            ball.Stroke = new SolidColorBrush(Color.FromArgb(150, 255, 255, 255)); ball.StrokeThickness = 1.2;
            ball.HorizontalAlignment = HorizontalAlignment.Center; ball.VerticalAlignment = VerticalAlignment.Center;
            ball.RenderTransformOrigin = new Point(0.5, 0.5); ball.RenderTransform = ballScale;
            ball.Effect = new DropShadowEffect { Color = Colors.Black, BlurRadius = 8, ShadowDepth = 0, Opacity = 0.55 };
            ball.Visibility = Visibility.Collapsed;
            SetupRing(ring1, ring1Scale); SetupRing(ring2, ring2Scale);
            Cursor = Cursors.Hand;
            // An alpha of 1 (not 0) keeps the whole handle clickable in a layered window without being seen.
            var root = new Grid { Background = new SolidColorBrush(Color.FromArgb(1, 0, 0, 0)) };
            root.Children.Add(sign); root.Children.Add(ring2); root.Children.Add(ring1); root.Children.Add(ball);
            Content = root; Width = Short; Height = Long;
            hwnd = new WindowInteropHelper(this).EnsureHandle();
            Native.SetWindowLong(hwnd, -20, Native.GetWindowLong(hwnd, -20) | 0x08000000 | 0x80); // never takes the focus
            MouseLeftButtonDown += OnDown; MouseMove += OnMove; MouseLeftButtonUp += OnUp;
            LostMouseCapture += OnLostCapture;
            MouseEnter += (s, e) => sign.Opacity = 0.95;
            MouseLeave += (s, e) => sign.Opacity = 0.35;
        }

        void SetupRing(Ellipse ring, ScaleTransform scale)
        {
            ring.Width = ring.Height = Ball; ring.Fill = Brushes.Transparent;
            ring.Stroke = new SolidColorBrush(Color.FromArgb(110, 255, 255, 255)); ring.StrokeThickness = 1.2;
            ring.HorizontalAlignment = HorizontalAlignment.Center; ring.VerticalAlignment = VerticalAlignment.Center;
            ring.RenderTransformOrigin = new Point(0.5, 0.5); ring.RenderTransform = scale;
            ring.Opacity = 0; ring.Visibility = Visibility.Collapsed;
        }

        void ShowBallVisuals()
        {
            sign.Visibility = Visibility.Collapsed; ball.Visibility = Visibility.Visible;
            ring1.Visibility = Visibility.Visible; ring2.Visibility = Visibility.Visible; Cursor = Cursors.SizeAll;
            if (wobbling) return;
            wobbling = true;
            ballScale.BeginAnimation(ScaleTransform.ScaleXProperty, new DoubleAnimation(1.0, 1.06, TimeSpan.FromMilliseconds(900)) { AutoReverse = true, RepeatBehavior = RepeatBehavior.Forever, EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut } });
            ballScale.BeginAnimation(ScaleTransform.ScaleYProperty, new DoubleAnimation(1.0, 0.95, TimeSpan.FromMilliseconds(900)) { AutoReverse = true, RepeatBehavior = RepeatBehavior.Forever, EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut } });
            StartRing(ring1Scale, ring1, TimeSpan.Zero); StartRing(ring2Scale, ring2, TimeSpan.FromMilliseconds(750));
        }

        void StartRing(ScaleTransform scale, Ellipse ring, TimeSpan begin)
        {
            var grow = new CubicEase { EasingMode = EasingMode.EaseOut }; var dur = TimeSpan.FromMilliseconds(1500);
            scale.BeginAnimation(ScaleTransform.ScaleXProperty, new DoubleAnimation(0.85, 1.75, dur) { BeginTime = begin, RepeatBehavior = RepeatBehavior.Forever, EasingFunction = grow });
            scale.BeginAnimation(ScaleTransform.ScaleYProperty, new DoubleAnimation(0.85, 1.75, dur) { BeginTime = begin, RepeatBehavior = RepeatBehavior.Forever, EasingFunction = grow });
            ring.BeginAnimation(OpacityProperty, new DoubleAnimation { From = 0.55, To = 0.0, Duration = new Duration(dur), BeginTime = begin, RepeatBehavior = RepeatBehavior.Forever, EasingFunction = grow });
        }

        void StopBallVisuals()
        {
            if (wobbling)
            {
                wobbling = false;
                ballScale.BeginAnimation(ScaleTransform.ScaleXProperty, null); ballScale.BeginAnimation(ScaleTransform.ScaleYProperty, null);
                ring1Scale.BeginAnimation(ScaleTransform.ScaleXProperty, null); ring1Scale.BeginAnimation(ScaleTransform.ScaleYProperty, null);
                ring2Scale.BeginAnimation(ScaleTransform.ScaleXProperty, null); ring2Scale.BeginAnimation(ScaleTransform.ScaleYProperty, null);
                ring1.BeginAnimation(OpacityProperty, null); ring2.BeginAnimation(OpacityProperty, null);
                ballScale.ScaleX = ballScale.ScaleY = 1;
                ring1Scale.ScaleX = ring1Scale.ScaleY = 1; ring2Scale.ScaleX = ring2Scale.ScaleY = 1;
                ring1.Opacity = 0; ring2.Opacity = 0;
            }
            ball.Visibility = Visibility.Collapsed; ring1.Visibility = Visibility.Collapsed; ring2.Visibility = Visibility.Collapsed;
        }

        static double MarginOf(double scale) { return Long / 2 * scale; }
        static double CenterOf(System.Drawing.Rectangle a, int side, double scale, double at)
        {
            bool lying = side >= 2; double start = lying ? a.Left : a.Top, len = lying ? a.Width : a.Height;
            double margin = MarginOf(scale), span = Math.Max(0, len - 2 * margin);
            return start + margin + Math.Max(0, Math.Min(1, at)) * span;
        }
        static double AtOfCenter(System.Drawing.Rectangle a, int side, double scale, double center)
        {
            bool lying = side >= 2; double start = lying ? a.Left : a.Top, len = lying ? a.Width : a.Height;
            double margin = MarginOf(scale), span = Math.Max(1, len - 2 * margin);
            return Math.Max(0, Math.Min(1, (center - start - margin) / span));
        }
        static double Along(Native.POINT c, int side) { return side < 2 ? c.Y : c.X; }
        static double Away(System.Drawing.Rectangle a, int side, Native.POINT c)
        {
            return side == 0 ? c.X - a.Left : side == 1 ? a.Right - c.X : side == 2 ? c.Y - a.Top : a.Bottom - c.Y;
        }
        bool MovedEnough(Native.POINT c)
        {
            return Math.Abs(c.X - dragFrom.X) + Math.Abs(c.Y - dragFrom.Y) >= 4 * dragScale;
        }
        int DropSide(Native.POINT c)
        {
            return dragSide < 2 ? (c.X < dragArea.Left + dragArea.Width / 2 ? 0 : 1)
                : (c.Y < dragArea.Top + dragArea.Height / 2 ? 2 : 3);
        }

        void OnDown(object s, MouseButtonEventArgs e)
        {
            if (pressed || e.LeftButton != MouseButtonState.Pressed) return;
            pressed = true; dragging = false; ballMode = false;
            dragSide = owner.ArrowSide; dragArea = owner.ArrowArea; dragScale = owner.ArrowScale;
            Native.GetCursorPos(out dragFrom);
            dragOffset = CenterOf(dragArea, dragSide, dragScale, Store.C.ArrowAt) - Along(dragFrom, dragSide);
            CaptureMouse(); e.Handled = true;
        }

        void OnMove(object s, MouseEventArgs e)
        {
            if (!pressed) return;
            Native.POINT c; if (!Native.GetCursorPos(out c)) return;
            if (!dragging)
            {
                if (!MovedEnough(c)) return;
                dragging = true;
            }
            MoveTo(c); e.Handled = true;
        }

        void OnUp(object s, MouseButtonEventArgs e)
        {
            if (!pressed) return;
            Native.POINT c; if (!Native.GetCursorPos(out c)) return;
            if (!dragging && MovedEnough(c)) dragging = true;
            if (dragging) MoveTo(c);
            bool wasDragging = dragging, wasBall = ballMode;
            pressed = false; dragging = false; ballMode = false;
            if (IsMouseCaptured) ReleaseMouseCapture();
            e.Handled = true;
            if (!wasDragging) { owner.Summon(); return; }
            int side = dragSide; double at = Store.C.ArrowAt;
            if (wasBall) { side = DropSide(c); at = AtOfCenter(dragArea, side, dragScale, Along(c, side)); }
            owner.CommitArrow(side, at);
        }

        void OnLostCapture(object s, MouseEventArgs e)
        {
            if (!pressed) return;
            Native.POINT c; if (!Native.GetCursorPos(out c)) return;
            bool wasDragging = dragging, wasBall = ballMode;
            pressed = false; dragging = false; ballMode = false;
            if (!wasDragging) return;
            int side = dragSide; double at = Store.C.ArrowAt;
            if (wasBall) { side = DropSide(c); at = AtOfCenter(dragArea, side, dragScale, Along(c, side)); }
            owner.CommitArrow(side, at);
        }

        void MoveTo(Native.POINT c)
        {
            if (!ballMode)
            {
                if (Away(dragArea, dragSide, c) > Leave * dragScale)
                {
                    ballMode = true; ShowBallVisuals();
                }
                else
                {
                    double at = AtOfCenter(dragArea, dragSide, dragScale, Along(c, dragSide) + dragOffset);
                    Store.C.ArrowAt = at;
                    PlaceArrow(dragSide, dragArea, dragScale, at);
                    return;
                }
            }
            PositionBall(c);
        }

        void PositionBall(Native.POINT c)
        {
            double half = BallWin / 2 * dragScale;
            double cx = Math.Max(dragArea.Left + half, Math.Min(dragArea.Right - half, c.X));
            double cy = Math.Max(dragArea.Top + half, Math.Min(dragArea.Bottom - half, c.Y));
            if (Width != BallWin) Width = BallWin;
            if (Height != BallWin) Height = BallWin;
            Screens.Fit(this, hwnd, dragScale);
            int w = (int)Math.Round(BallWin * dragScale);
            Native.SetWindowPos(hwnd, new IntPtr(-1), (int)Math.Round(cx - w / 2.0), (int)Math.Round(cy - w / 2.0), w, w, 0x10);
        }

        public void SetShown(bool on)
        {
            if (on) { sign.Opacity = 0.35; if (!IsVisible) Show(); }
            else { StopBallVisuals(); if (IsVisible) Hide(); }
        }

        // side: 0 left, 1 right, 2 top, 3 bottom. at is the place along that edge, 0 to 1.
        public void PlaceArrow(int side, System.Drawing.Rectangle area, double scale, double at)
        {
            StopBallVisuals(); sign.Visibility = Visibility.Visible; Cursor = Cursors.Hand;
            double wDip = side < 2 ? Short : Long, hDip = side < 2 ? Long : Short;
            if (Width != wDip) Width = wDip;
            if (Height != hDip) Height = hDip;
            Screens.Fit(this, hwnd, scale);
            double center = CenterOf(area, side, scale, at);
            int w = (int)Math.Round(Width * scale), h = (int)Math.Round(Height * scale), x, y;
            if (side == 0) { x = area.Left; y = (int)Math.Round(center - h / 2.0); }
            else if (side == 1) { x = area.Right - w; y = (int)Math.Round(center - h / 2.0); }
            else if (side == 2) { x = (int)Math.Round(center - w / 2.0); y = area.Top; }
            else { x = (int)Math.Round(center - w / 2.0); y = area.Bottom - h; }
            x = Math.Max(area.Left, Math.Min(area.Right - w, x));
            y = Math.Max(area.Top, Math.Min(area.Bottom - h, y));
            Native.SetWindowPos(hwnd, new IntPtr(-1), x, y, w, h, 0x10);
            turn.Angle = side == 0 ? 0 : side == 1 ? 180 : side == 2 ? 90 : 270;
        }
    }
}
