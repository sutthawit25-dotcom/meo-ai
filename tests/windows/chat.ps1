# A chat program that covers nearly the whole screen, with the box to type in at the bottom. Usage: chat.ps1 <ordinary|topmost>
param([string]$kind)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$f = New-Object System.Windows.Forms.Form
$f.Text = "CHAT"; $f.StartPosition = 'Manual'; $f.TopMost = $kind -eq 'topmost'
$a = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$f.Location = New-Object System.Drawing.Point 10, 10
$f.Size = New-Object System.Drawing.Size ($a.Width - 20), ($a.Height - 14)
$t = New-Object System.Windows.Forms.TextBox; $t.Dock = 'Bottom'
$f.Controls.Add($t)
[System.Windows.Forms.Application]::Run($f)
