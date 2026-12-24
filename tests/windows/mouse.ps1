# Moves and presses the real Windows mouse. One command per line on stdin, one answer per line on stdout.
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices; using System.Diagnostics; using System.Threading;
public static class M {
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out P p);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll", SetLastError=true)] static extern uint SendInput(uint n, I[] i, int size);
  [StructLayout(LayoutKind.Sequential)] public struct P { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct MI { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct I { public uint type; public MI mi; }
  // left, right, wheel, side
  static readonly uint[] Down = { 0, 0x0002, 0x0008, 0x0020, 0x0080 }, Up = { 0, 0x0004, 0x0010, 0x0040, 0x0100 };
  static void Press(uint[] f, int b) { Send(0, 0, f[b], b == 4 ? 1u : 0u); }
  static uint Send(int dx, int dy, uint f, uint data = 0) { var i = new I[1]; i[0].mi.dx = dx; i[0].mi.dy = dy; i[0].mi.flags = f; i[0].mi.data = data; return SendInput(1, i, Marshal.SizeOf(typeof(I))); }
  static void To(int x, int y) { int w = GetSystemMetrics(0), h = GetSystemMetrics(1); Send((x * 65536 + w / 2) / w + 1, (y * 65536 + h / 2) / h + 1, 0x8001); }
  static string Pos() { P p; GetCursorPos(out p); return p.X + " " + p.Y; }
  // How long Windows needs to really move the pointer: any program holding up the mouse shows here.
  static string Lag(int n) {
    var ms = new double[n]; var t = new Stopwatch(); P p;
    for (int k = 0; k < n; k++) { int x = 60 + (k % 2) * 40; t.Restart(); To(x, 60); do { GetCursorPos(out p); } while (Math.Abs(p.X - x) > 2 && t.ElapsedMilliseconds < 1000); ms[k] = t.Elapsed.TotalMilliseconds; Thread.Sleep(5); }
    Array.Sort(ms); return string.Format(System.Globalization.CultureInfo.InvariantCulture, "{0:0.00} {1:0.00} {2:0.00}", ms[n / 2], ms[n * 95 / 100], ms[n - 1]);
  }
  public static void Run() {
    string l; Console.WriteLine("ready"); 
    while ((l = Console.ReadLine()) != null) { var a = l.Split(' ');
      switch (a[0]) {
        case "to": To(int.Parse(a[1]), int.Parse(a[2])); Console.WriteLine(Pos()); break;
        case "down": Press(Down, int.Parse(a[1])); Console.WriteLine("ok"); break;
        case "up": Press(Up, int.Parse(a[1])); Console.WriteLine("ok"); break;
        case "lag": Console.WriteLine(Lag(int.Parse(a[1]))); break;
        default: Console.WriteLine("?"); break; } } }
}
"@
[M]::Run()
