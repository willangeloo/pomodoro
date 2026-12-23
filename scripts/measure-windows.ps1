# Measures start time (N4) and idle memory (N3) of Pomodoro on Windows.
# Close Pomodoro first, then run:  powershell -ExecutionPolicy Bypass -File scripts\measure-windows.ps1
param(
    [string]$Exe = "$env:LOCALAPPDATA\Pomodoro\pomodoro.exe",
    [int]$Starts = 3,
    [int]$IdleSeconds = 20
)
. "$PSScriptRoot/windows-app.ps1"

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

foreach ($n in 1..$Starts) {
    if ($n -gt 1) { Stop-Pomodoro $app }
    $app = Start-Pomodoro $Exe
    # The window appears when the first screen has been drawn, or after 3 seconds at the latest.
    "Start ${n}: window '$([Win]::Title($app.Window))' ready after $($app.Seconds) s (limit 2 s)"
}

$connections = @()
foreach ($second in 1..$IdleSeconds) {
    $ids = Get-Tree $app.Process.Id
    $connections += Get-NetTCPConnection |
        Where-Object { $ids -contains [int]$_.OwningProcess -and $_.RemoteAddress -notin '127.0.0.1', '::1', '0.0.0.0', '::' } |
        ForEach-Object { "$($_.RemoteAddress):$($_.RemotePort)" }
    Start-Sleep -Seconds 1
}
"TCP connections of the app and its WebView2 processes, sampled each second for $IdleSeconds s after start (N5): $(if ($connections) { ($connections | Sort-Object -Unique) -join ', ' } else { 'none' })"
$private = (Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $ids -contains [int]$_.IDProcess } |
    Measure-Object WorkingSetPrivate -Sum).Sum
$total = (Get-Process -Id $ids -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum
if ($ids.Count -lt 2 -or $private -lt 5MB) { throw "Not a believable result: $($ids.Count) processes, $private bytes" }
"Idle memory, $($ids.Count) processes: $([math]::Round($private / 1MB)) MB private, as Task Manager shows it (limit 150 MB)"
"Idle memory counting shared pages in every process: $([math]::Round($total / 1MB)) MB"

Stop-Pomodoro $app
