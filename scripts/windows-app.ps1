# Shared by the Windows scripts: starts Pomodoro and finds its window.
$ErrorActionPreference = 'Stop'

Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class Win {
    delegate bool Callback(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr data);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint message, IntPtr w, IntPtr l);

    public static string Title(IntPtr window) {
        var text = new StringBuilder(256);
        GetWindowText(window, text, text.Capacity);
        return text.ToString();
    }

    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern void mouse_event(uint flags, int x, int y, uint data, IntPtr extra);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string title);
    [DllImport("shell32.dll")] static extern int Shell_NotifyIconGetRect(ref IconId id, out Rect rect);

    [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct IconId { public int Size; public IntPtr Window; public uint Id; public Guid Guid; }

    public static Rect RectOf(IntPtr window) { Rect rect; GetWindowRect(window, out rect); return rect; }
    public static void Click(int x, int y) {
        SetCursorPos(x, y);
        System.Threading.Thread.Sleep(100);
        mouse_event(2, 0, 0, 0, IntPtr.Zero);
        mouse_event(4, 0, 0, 0, IntPtr.Zero);
    }

    // The window behind the tray icon of the process, or zero.
    public static IntPtr TrayWindow(int processId) {
        IntPtr window = IntPtr.Zero;
        while ((window = FindWindowEx(IntPtr.Zero, window, "tray_icon_app", null)) != IntPtr.Zero) {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner == processId) break;
        }
        return window;
    }

    // Null when Windows does not show the icon.
    public static Rect? IconRect(IntPtr trayWindow) {
        for (uint i = 0; i < 5; i++) {
            var id = new IconId { Window = trayWindow, Id = i };
            id.Size = Marshal.SizeOf(id);
            Rect rect;
            if (Shell_NotifyIconGetRect(ref id, out rect) == 0) return rect;
        }
        return null;
    }

    static bool IsApp(string title) { return title == "Pomodoro" || title.Contains("\u00b7"); }

    // The visible app window of the process, or zero. The single-instance plugin has a window too: an empty
    // one named "app.pomodoro.desktop-siw".
    public static IntPtr Find(int processId) { return Find(processId, IsApp); }

    // The small window, if it is on screen.
    public static IntPtr FindSmall(int processId) { return Find(processId, title => title == "Pomodoro small window"); }

    static IntPtr Find(int processId, Func<string, bool> matches) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((window, data) => {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner != processId || !IsWindowVisible(window) || !matches(Title(window))) return true;
            found = window;
            return false;
        }, IntPtr.Zero);
        return found;
    }
}
'@

# Starts the app; returns the process, its window and the seconds until the window was visible.
function Start-Pomodoro([string]$Exe) {
    if (Get-Process pomodoro -ErrorAction SilentlyContinue) { throw 'Close Pomodoro first.' }
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $process = Start-Process $Exe -PassThru
    do {
        if ($process.HasExited) { throw "The app closed by itself, exit code $($process.ExitCode)" }
        if ($watch.Elapsed.TotalSeconds -gt 30) { throw 'No window after 30 seconds' }
        Start-Sleep -Milliseconds 20
        $window = [Win]::Find($process.Id)
    } while ($window -eq [IntPtr]::Zero)
    [pscustomobject]@{ Process = $process; Window = $window; Seconds = [math]::Round($watch.Elapsed.TotalSeconds, 2) }
}

function Stop-Pomodoro($App) {
    [void][Win]::PostMessage($App.Window, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) # WM_CLOSE
    if (-not $App.Process.WaitForExit(10000)) { throw 'The app did not close' }
    Start-Sleep -Seconds 2
}

# The process and everything it started.
function Get-Tree([int]$Id) {
    $all = Get-CimInstance Win32_Process
    $ids = @($Id)
    do {
        $before = $ids.Count
        $children = @($all | Where-Object { $ids -contains $_.ParentProcessId } | ForEach-Object { [int]$_.ProcessId })
        $ids = @($ids + $children | Sort-Object -Unique)
    } while ($ids.Count -gt $before)
    $ids
}

# In bytes, as Task Manager shows it.
function Get-PrivateMemory([int[]]$Ids) {
    (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $Ids -contains [int]$_.IDProcess } |
        Measure-Object WorkingSetPrivate -Sum).Sum
}
