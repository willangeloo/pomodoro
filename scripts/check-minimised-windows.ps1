# P-F3-02, P-F1-08: a focus block ends on time while the window is minimised.
# For a test computer: it REPLACES the app's data. Used by CI.
param(
    [string]$Exe = "$env:LOCALAPPDATA\Pomodoro\pomodoro.exe",
    [int]$Minutes = 1
)
if (-not $env:CI) { throw 'This replaces the data of Pomodoro, so it only runs in CI.' }
. "$PSScriptRoot/windows-app.ps1"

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

$app = Start-Pomodoro $Exe
Start-Sleep -Seconds 2
[void][Win]::SetForegroundWindow($app.Window)
Add-Type -AssemblyName System.Windows.Forms
[Windows.Forms.SendKeys]::SendWait(' ')
Start-Sleep -Seconds 1
"Title after Space: $([Win]::Title($app.Window))"
[void][Win]::ShowWindow($app.Window, 6) # minimise
Start-Sleep -Seconds 1
if (-not [Win]::IsIconic($app.Window)) { throw 'The window was not minimised' }

$limit = [DateTime]::UtcNow.AddSeconds($Minutes * 60 + 90)
do {
    if ([DateTime]::UtcNow -gt $limit) { throw 'The block did not end while minimised' }
    Start-Sleep -Milliseconds 200
    $record = (Get-Content -Raw -Encoding UTF8 $file | ConvertFrom-Json).history | Select-Object -First 1
} until ($record)
$late = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() - $record.endedAt
"Minimised block of $Minutes min: $($record.status), noticed $late ms after its end"
if (-not [Win]::IsIconic($app.Window)) { throw 'The window did not stay minimised' }
if ($record.status -ne 'completed' -or $late -gt 2000) { throw 'Too late or not completed' }
Stop-Pomodoro $app
