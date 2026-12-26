# P-F15-01, P-F15-02, P-F15-06: installs version 1.0.0, then this version over it, and checks that the data is kept.
# For a test computer: it REPLACES the app's data. Used by CI.
param(
    [Parameter(Mandatory)][string]$OldInstaller,
    [Parameter(Mandatory)][string]$NewInstaller,
    [string]$Exe = "$env:LOCALAPPDATA\Pomodoro\pomodoro.exe"
)
if (-not $env:CI) { throw 'This replaces the data of Pomodoro, so it only runs in CI.' }
. "$PSScriptRoot/windows-app.ps1"

$folder = "$env:APPDATA\app.pomodoro.desktop"
$name = "Revis$([char]0xE3)o"
$old = @{
    version = 1; activeTaskId = 'a'
    history = @(@{ id = 'r1'; startedAt = 1767258000000; endedAt = 1767260400000; plannedMs = 2400000; actualMs = 2400000
        taskId = 'a'; taskName = $name; status = 'completed' })
    tasks = @(@{ id = 'a'; name = $name; estimate = 6; done = $false }, @{ id = 'b'; name = 'Finished'; estimate = $null; done = $true })
    settings = @{ focusMinutes = 40; shortBreakMinutes = 8; longBreakMinutes = 20; longBreakInterval = 3
        autoStart = $false; muted = $true; theme = 'dark' }
    timer = @{ kind = 'focus'; status = 'idle'; plannedMs = 2400000; elapsedMs = 0; resumedAt = $null
        startedAt = $null; lastSeenAt = $null; completedInCycle = 0 }
}
$version = (Get-Content -Raw "$PSScriptRoot/../package.json" | ConvertFrom-Json).version
function Read-Data { Get-Content -Raw -Encoding UTF8 "$folder\data.json" | ConvertFrom-Json }
function Get-InstalledVersion {
    (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object DisplayName -eq 'Pomodoro').DisplayVersion
}

[void](New-Item -ItemType Directory -Force $folder)
[IO.File]::WriteAllText("$folder\data.json", ($old | ConvertTo-Json -Depth 5))
Start-Process $OldInstaller -ArgumentList '/S' -Wait
if ((Get-InstalledVersion) -ne '1.0.0') { throw "Version 1.0.0 was not installed, but '$(Get-InstalledVersion)'" }
Stop-Pomodoro (Start-Pomodoro $Exe)
if ((Read-Data).tasks.Count -ne 2) { throw 'Version 1.0.0 did not accept the test data' }

Start-Process $NewInstaller -ArgumentList '/S' -Wait
if ((Get-InstalledVersion) -ne $version) { throw "Version $version was not installed, but '$(Get-InstalledVersion)'" }
$app = Start-Pomodoro $Exe
Start-Sleep -Seconds 2
Stop-Pomodoro $app

$data = Read-Data
$copies = @(Get-ChildItem "$folder\data.v1-*.json")
$ok = $data.version -eq 2 -and $data.presets.Count -eq 2 -and $data.presets[0].name -eq $name -and
    $data.presets[0].blocks -eq 6 -and $data.presets[1].blocks -eq 4 -and $data.loadedPresetId -eq 'a' -and
    $data.history.Count -eq 1 -and $data.history[0].id -eq 'r1' -and $data.history[0].taskName -eq $name -and
    $data.history[0].kind -eq 'focus' -and $data.history[0].status -eq 'completed' -and
    $data.profiles[0].focusMinutes -eq 40 -and $data.settings.muted -and $data.settings.theme -eq 'dark'
if (-not $ok) { throw "The data was not converted as expected: $($data | ConvertTo-Json -Depth 5)" }
if ($copies.Count -ne 1) { throw "Expected 1 copy of the old data, found $($copies.Count)" }
"Upgrade from 1.0.0 to $(Get-InstalledVersion): history and settings kept, tasks converted, copy kept as $($copies[0].Name)"
Remove-Item -Recurse $folder
