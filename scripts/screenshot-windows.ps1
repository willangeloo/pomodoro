# Saves a picture of the whole screen and lists the windows on it. Used by CI.
param([Parameter(Mandatory)][string]$Path)
Get-Process | Where-Object MainWindowTitle | Select-Object Id, ProcessName, MainWindowTitle | Format-Table -AutoSize | Out-String
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$area = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$image = New-Object Drawing.Bitmap $area.Width, $area.Height
[Drawing.Graphics]::FromImage($image).CopyFromScreen($area.Location, [Drawing.Point]::Empty, $area.Size)
$image.Save($Path)
