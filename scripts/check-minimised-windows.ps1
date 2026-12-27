# Tray, balloon and "Time's up" on real Windows, while a focus block ends with the window hidden:
# P-F1-08, P-F3-02, P-F16-01, P-F16-02, P-F16-04, P-F17-01, P-F17-03, P-F18, P-F19 and N3.
# For a test computer: it REPLACES the app's data. Used by CI.
param(
    [string]$Exe = "$env:LOCALAPPDATA\Pomodoro\pomodoro.exe",
    [int]$Minutes = 1,
    [string]$Pictures = $env:TEMP
)
if (-not $env:CI) { throw 'This replaces the data of Pomodoro, so it only runs in CI.' }
. "$PSScriptRoot/windows-app.ps1"
[void][Win]::SetProcessDPIAware()

$file = "$env:APPDATA\app.pomodoro.desktop\data.json"
# In the format of version 1.0.0, which the app converts.
$data = @{
    version = 1; tasks = @(); activeTaskId = $null; history = @()
    settings = @{ focusMinutes = $Minutes; shortBreakMinutes = 5; longBreakMinutes = 15; longBreakInterval = 4
        autoStart = $false; muted = $false; theme = 'system' }
    timer = @{ kind = 'focus'; status = 'idle'; plannedMs = $Minutes * 60000; elapsedMs = 0; resumedAt = $null
        startedAt = $null; lastSeenAt = $null; completedInCycle = 0 }
}
[void](New-Item -ItemType Directory -Force (Split-Path $file))
[IO.File]::WriteAllText($file, ($data | ConvertTo-Json -Depth 5))

function Read-Data { Get-Content -Raw -Encoding UTF8 $file | ConvertFrom-Json }
function Save-Picture([string]$Name) { [void](& "$PSScriptRoot/screenshot-windows.ps1" "$Pictures/$Name.png") }
function Wait-For([string]$What, [double]$Seconds, [scriptblock]$Condition) {
    $watch = [Diagnostics.Stopwatch]::StartNew()
    while (-not (& $Condition)) {
        if ($watch.Elapsed.TotalSeconds -gt $Seconds) { Save-Picture 'failure'; throw "$What did not happen within $Seconds s" }
        Start-Sleep -Milliseconds 50
    }
}
function Test-SmallWindow { [Win]::FindSmall($app.Process.Id) -ne [IntPtr]::Zero }
function Assert-KeyboardUntouched([string]$When) {
    if ([Win]::GetForegroundWindow() -ne $other) {
        throw "$When, '$([Win]::Title([Win]::GetForegroundWindow()))' has the keyboard instead of the other program"
    }
}
function Get-Place {
    $r = [Win]::RectOf([Win]::FindSmall($app.Process.Id))
    $area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    if ($r.Left -lt $area.Left -or $r.Top -lt $area.Top -or $r.Right -gt $area.Right -or $r.Bottom -gt $area.Bottom) {
        throw "The small window is outside the screen: $($r.Left),$($r.Top),$($r.Right),$($r.Bottom) of $area"
    }
    $r
}

Add-Type -AssemblyName System.Windows.Forms
[void][Win]::SetCursorPos(100, 100)
$notepad = Start-Process notepad -PassThru
Start-Sleep -Seconds 3
$app = Start-Pomodoro $Exe
Start-Sleep -Seconds 2
[void][Win]::SetForegroundWindow($app.Window)
[Windows.Forms.SendKeys]::SendWait(' ')
$started = [Diagnostics.Stopwatch]::StartNew()
Start-Sleep -Seconds 1
"Title after Space: $([Win]::Title($app.Window))"

$tray = [Win]::TrayWindow($app.Process.Id)
if ($tray -eq [IntPtr]::Zero) { throw 'There is no tray icon' }
[void][Win]::ShowWindow($app.Window, 6) # minimise
Wait-For 'Hiding to the tray' 5 { -not [Win]::IsWindowVisible($app.Window) }
'Minimised: the window is hidden, the tray icon is there'

$other = (Get-Process notepad | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1).MainWindowHandle
[void][Win]::SetForegroundWindow($other)
Start-Sleep -Seconds 1
Assert-KeyboardUntouched 'Before the balloon'

# Mini-player. The icon is behind the ^ arrow here, so the pointer cannot reach it: Windows' message is imitated.
$icon = [Win]::IconRect($tray)
if ($icon) {
    "Tray icon at $($icon.Left),$($icon.Top) - $($icon.Right),$($icon.Bottom)"
    [void][Win]::SetCursorPos(($icon.Left + $icon.Right) / 2, ($icon.Top + $icon.Bottom) / 2)
    Start-Sleep -Milliseconds 100
    [void][Win]::PostMessage($tray, 6002, [IntPtr]::Zero, [IntPtr]0x0200) # WM_MOUSEMOVE of the icon
    Wait-For 'The mini-player' 10 { Test-SmallWindow }
    Start-Sleep -Milliseconds 700
    $r = Get-Place
    Save-Picture 'mini-player'
    Assert-KeyboardUntouched 'With the mini-player'
    [void][Win]::SetCursorPos(100, 100)
    Wait-For 'Closing the mini-player' 5 { -not (Test-SmallWindow) }
    "Mini-player at $($r.Left),$($r.Top), closed after the pointer left"
} else {
    'Windows gives no place for the tray icon, so the mini-player was not checked'
}

$balloonAt = $Minutes * 60 - [math]::Ceiling($Minutes * 60 / 20 / 30) * 30
Wait-For 'The balloon' ($balloonAt - $started.Elapsed.TotalSeconds + 15) { Test-SmallWindow }
$seconds = [math]::Round($started.Elapsed.TotalSeconds, 1)
Start-Sleep -Milliseconds 700
[void](Get-Place)
Save-Picture 'balloon'
Assert-KeyboardUntouched 'With the balloon'
Wait-For 'Closing the balloon' 15 { -not (Test-SmallWindow) }
"Balloon after $seconds s (expected: $balloonAt s), closed by itself"
if ([math]::Abs($seconds - $balloonAt) -gt 4) { throw 'The balloon came at the wrong moment' }

Wait-For 'The end of the block' ($Minutes * 60 - $started.Elapsed.TotalSeconds + 60) { (Read-Data).history.Count -gt 0 }
$record = (Read-Data).history[0]
$late = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() - $record.endedAt
"Hidden block of $Minutes min: $($record.status), noticed $late ms after its end"
if ($record.status -ne 'completed' -or $late -gt 2000) { throw 'Too late or not completed' }
Wait-For "Time's up" 5 { Test-SmallWindow }
Start-Sleep -Milliseconds 700
$r = Get-Place
Save-Picture 'times-up'
Assert-KeyboardUntouched "With Time's up"
if ([Win]::IsWindowVisible($app.Window)) { throw 'The main window opened by itself' }

$private = Get-PrivateMemory (Get-Tree $app.Process.Id)
"Memory with the small window open: $([math]::Round($private / 1MB)) MB private (limit 150 MB)"
if ($private -gt 150MB) { throw 'Too much memory' }

# Start next is at the bottom left.
$scale = ($r.Right - $r.Left) / 340
[Win]::Click($r.Left + 60 * $scale, $r.Bottom - 38 * $scale)
Wait-For 'Start next' 5 { $t = (Read-Data).timer; $t.kind -eq 'shortBreak' -and $t.status -eq 'running' }
Wait-For "Closing Time's up" 5 { -not (Test-SmallWindow) }
Assert-KeyboardUntouched 'After a click in the small window'
'Start next: the break runs, the small window closed, the other program kept the keyboard'

[void](Start-Process $Exe -PassThru)
Wait-For 'Showing the window again' 10 { [Win]::IsWindowVisible($app.Window) -and -not [Win]::IsIconic($app.Window) }
'Starting the app again showed the hidden window'
Stop-Pomodoro $app
if (-not $notepad.HasExited) { $notepad.Kill() }
