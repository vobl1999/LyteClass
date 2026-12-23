# LyteClass+ 卸载脚本
$ErrorActionPreference = 'SilentlyContinue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$installDir = $here
$dataDir = Join-Path $env:APPDATA 'LyteClass+'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$form = New-Object System.Windows.Forms.Form
$form.Text = '卸载 LyteClass+'
$form.Size = New-Object System.Drawing.Size(450, 250)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.TopMost = $true
$form.BackColor = [System.Drawing.Color]::White

$title = New-Object System.Windows.Forms.Label
$title.Text = '确定要卸载 LyteClass+ 吗？'
$title.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 13, [System.Drawing.FontStyle]::Bold)
$title.ForeColor = [System.Drawing.Color]::FromArgb(14, 35, 77)
$title.AutoSize = $true
$title.Location = New-Object System.Drawing.Point(22, 20)
$form.Controls.Add($title)

$desc = New-Object System.Windows.Forms.Label
$desc.Text = "将退出正在运行的程序，删除安装目录（$installDir）以及桌面、开始菜单快捷方式。"
$desc.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9)
$desc.ForeColor = [System.Drawing.Color]::FromArgb(67, 70, 85)
$desc.Location = New-Object System.Drawing.Point(24, 58)
$desc.Size = New-Object System.Drawing.Size(396, 48)
$form.Controls.Add($desc)

$chk = New-Object System.Windows.Forms.CheckBox
$chk.Text = '同时删除本机配置与全部留证数据（照片、截屏、审计日志）'
$chk.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9)
$chk.ForeColor = [System.Drawing.Color]::FromArgb(146, 64, 14)
$chk.AutoSize = $true
$chk.Checked = $false
$chk.Location = New-Object System.Drawing.Point(24, 112)
$form.Controls.Add($chk)

$note = New-Object System.Windows.Forms.Label
$note.Text = '数据目录：%APPDATA%\LyteClass+（不勾选则保留，重新安装后可继续使用）'
$note.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 8)
$note.ForeColor = [System.Drawing.Color]::FromArgb(120, 124, 140)
$note.AutoSize = $true
$note.Location = New-Object System.Drawing.Point(24, 142)
$form.Controls.Add($note)

$ok = New-Object System.Windows.Forms.Button
$ok.Text = '卸载'
$ok.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9)
$ok.Size = New-Object System.Drawing.Size(90, 32)
$ok.Location = New-Object System.Drawing.Point(238, 172)
$ok.BackColor = [System.Drawing.Color]::FromArgb(186, 26, 26)
$ok.ForeColor = [System.Drawing.Color]::White
$ok.FlatStyle = 'Flat'
$ok.FlatAppearance.BorderSize = 0
$form.AcceptButton = $ok
$form.Controls.Add($ok)

$cancel = New-Object System.Windows.Forms.Button
$cancel.Text = '取消'
$cancel.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9)
$cancel.Size = New-Object System.Drawing.Size(90, 32)
$cancel.Location = New-Object System.Drawing.Point(336, 172)
$cancel.FlatStyle = 'Flat'
$form.CancelButton = $cancel
$form.Controls.Add($cancel)

$ok.Add_Click({ $form.Tag = 'ok'; $form.Close() })
$cancel.Add_Click({ $form.Tag = 'cancel'; $form.Close() })
[void]$form.ShowDialog()
if ($form.Tag -ne 'ok') { exit 0 }

# 1) 退出程序
Get-Process -Name 'LyteClass+' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 900

# 2) 删除快捷方式与注册表卸载项
$desktop = [Environment]::GetFolderPath('Desktop')
$programs = [Environment]::GetFolderPath('Programs')
$startMenu = Join-Path $programs 'LyteClass+'
Remove-Item -LiteralPath (Join-Path $desktop 'LyteClass+.lnk') -Force -ErrorAction SilentlyContinue
if (Test-Path -LiteralPath $startMenu) { Remove-Item -LiteralPath $startMenu -Recurse -Force -ErrorAction SilentlyContinue }
Remove-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\LyteClassPlus' -Recurse -Force -ErrorAction SilentlyContinue
# 移除开机自启动项（若之前开启过）
Remove-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'LyteClass+' -ErrorAction SilentlyContinue

# 3) 可选删除用户数据
if ($chk.Checked -and (Test-Path -LiteralPath $dataDir)) {
  Remove-Item -LiteralPath $dataDir -Recurse -Force -ErrorAction SilentlyContinue
}

# 4) 延迟删除安装目录（本脚本退出后执行）
$bat = Join-Path $env:TEMP ('lyteclass_uninstall_' + [Guid]::NewGuid().ToString('N') + '.cmd')
$lines = @(
  '@echo off',
  'ping 127.0.0.1 -n 3 >nul',
  ('rmdir /s /q "' + $installDir + '"'),
  'del /f /q "%~f0"'
)
Set-Content -LiteralPath $bat -Value $lines -Encoding ASCII
Start-Process -FilePath $env:ComSpec -ArgumentList '/c', ('"' + $bat + '"') -WindowStyle Hidden

[System.Windows.Forms.MessageBox]::Show('LyteClass+ 已卸载。', '卸载完成', 'OK', 'Information') | Out-Null
