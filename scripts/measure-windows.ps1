# Measures start time (N4) and idle memory (N3) of Pomodoro on Windows.
# Close Pomodoro first, then run:  powershell -ExecutionPolicy Bypass -File measure-windows.ps1
param(
    [string]$Exe = "$env:LOCALAPPDATA\Pomodoro\pomodoro.exe",
    [int]$Starts = 3,
    [int]$IdleSeconds = 20
)
$ErrorActionPreference = 'Stop'

function Get-Tree([int]$Id) {
    $all = Get-CimInstance Win32_Process
    $ids = @($Id)
    do {
        $before = $ids.Count
        $ids = @($ids + ($all | Where-Object { $ids -contains $_.ParentProcessId }).ProcessId | Sort-Object -Unique)
    } while ($ids.Count -gt $before)
    $ids
}

$process = $null
foreach ($n in 1..$Starts) {
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $process = Start-Process $Exe -PassThru
    # The app shows its window when the first screen has been drawn (or after 3 seconds at the latest).
    while (-not $process.HasExited -and $process.MainWindowHandle -eq 0) {
        if ($watch.Elapsed.TotalSeconds -gt 30) { throw 'No window after 30 seconds' }
        Start-Sleep -Milliseconds 20
        $process.Refresh()
    }
    if ($process.HasExited) { throw "The app closed by itself, exit code $($process.ExitCode)" }
    "Start ${n}: window ready after $([math]::Round($watch.Elapsed.TotalSeconds, 2)) s (limit 2 s)"
    if ($n -lt $Starts) {
        [void]$process.CloseMainWindow()
        [void]$process.WaitForExit(10000)
        Start-Sleep -Seconds 2
    }
}

Start-Sleep -Seconds $IdleSeconds
$ids = Get-Tree $process.Id
$private = (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $ids -contains $_.IDProcess } |
    Measure-Object WorkingSetPrivate -Sum).Sum
$total = (Get-Process -Id $ids -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum
"Idle memory, $($ids.Count) processes: $([math]::Round($private / 1MB)) MB private, as Task Manager shows it (limit 150 MB)"
"Idle memory counting shared pages in every process: $([math]::Round($total / 1MB)) MB"
[void]$process.CloseMainWindow()
