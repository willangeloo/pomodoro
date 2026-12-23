# Shared by the Windows scripts: starts Pomodoro and finds its window.
$ErrorActionPreference = 'Stop'

Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class Win {
    delegate bool Callback(IntPtr window, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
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

    static bool IsApp(string title) { return title == "Pomodoro" || title.Contains("\u00b7"); }

    // The visible app window of the process, or zero. The single-instance plugin has a window too: an empty
    // one named "app.pomodoro.desktop-siw".
    public static IntPtr Find(int processId) {
        IntPtr found = IntPtr.Zero;
        EnumWindows((window, data) => {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner != processId || !IsWindowVisible(window) || !IsApp(Title(window))) return true;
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
