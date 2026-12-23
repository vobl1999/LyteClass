# LyteClass+ v1.2.0 安装程序（图形界面向导）
param([switch]$Auto, [string]$TargetDir)
$ErrorActionPreference = 'Stop'
$Version = '1.2.0'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PayloadRoot = Split-Path -Parent $ScriptDir
$DefaultDir = Join-Path $env:LOCALAPPDATA 'Programs\LyteClass+'

function Show-Msg([string]$text, [string]$title, [string]$icon) {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.MessageBox]::Show($text, $title, 'OK', $icon) | Out-Null
}

function Invoke-Install([string]$targetDir, [bool]$desktop, [bool]$startMenu, [scriptblock]$onStatus) {
  $targetDir = [System.IO.Path]::GetFullPath($targetDir)
  $appExe = Join-Path $targetDir 'LyteClass+.exe'
  if ($onStatus) { & $onStatus '正在关闭正在运行的 LyteClass+...' 0 }
  try {
    Get-Process -Name 'LyteClass+' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 800
  } catch { }
  if (-not (Test-Path -LiteralPath $targetDir)) { New-Item -ItemType Directory -Force -Path $targetDir | Out-Null }

  # 收集待复制文件（排除 _setup 目录）
  $files = @()
  $total = [int64]0
  foreach ($f in (Get-ChildItem -LiteralPath $PayloadRoot -Recurse -File -Force)) {
    $rel = $f.FullName.Substring($PayloadRoot.Length).TrimStart('\')
    if ($rel -like '_setup\*' -or $rel -like '_setup/*') { continue }
    $files += [pscustomobject]@{ Src = $f.FullName; Rel = $rel; Size = $f.Length }
    $total += $f.Length
  }
  $done = [int64]0
  foreach ($item in $files) {
    $dst = Join-Path $targetDir $item.Rel
    $dstDir = Split-Path -Parent $dst
    if (-not (Test-Path -LiteralPath $dstDir)) { New-Item -ItemType Directory -Force -Path $dstDir | Out-Null }
    Copy-Item -LiteralPath $item.Src -Destination $dst -Force
    $done += $item.Size
    if ($onStatus) {
      $pct = 0
      if ($total -gt 0) { $pct = [int](($done * 100) / $total) }
      if ($pct -gt 85) { $pct = 85 }
      & $onStatus ('正在复制文件：' + $item.Rel) $pct
    }
  }

  if ($onStatus) { & $onStatus '正在创建快捷方式与卸载信息...' 90 }
  $wsh = New-Object -ComObject WScript.Shell
  function New-Lnk([string]$lnkPath, [string]$target, [string]$args, [string]$workDir, [string]$icon, [string]$desc) {
    $l = $wsh.CreateShortcut($lnkPath)
    $l.TargetPath = $target
    $l.Arguments = $args
    $l.WorkingDirectory = $workDir
    if ($icon) { $l.IconLocation = $icon }
    $l.Description = $desc
    $l.Save()
  }
  $usage = Join-Path $targetDir '使用说明.txt'
  $uninstallCmd = Join-Path $targetDir 'uninstall.cmd'
  $desktopDir = [Environment]::GetFolderPath('Desktop')
  $programsDir = [Environment]::GetFolderPath('Programs')
  $smDir = Join-Path $programsDir 'LyteClass+'
  if ($desktop) {
    New-Lnk (Join-Path $desktopDir 'LyteClass+.lnk') $appExe '' $targetDir "$appExe,0" 'LyteClass+ 班级电脑监控终端'
  }
  if ($startMenu) {
    if (-not (Test-Path -LiteralPath $smDir)) { New-Item -ItemType Directory -Force -Path $smDir | Out-Null }
    New-Lnk (Join-Path $smDir 'LyteClass+.lnk') $appExe '' $targetDir "$appExe,0" 'LyteClass+ 班级电脑监控终端'
    if (Test-Path -LiteralPath $usage) {
      New-Lnk (Join-Path $smDir '使用说明.lnk') $usage '' $targetDir "$appExe,0" 'LyteClass+ 使用说明'
    }
    New-Lnk (Join-Path $smDir '卸载 LyteClass+.lnk') $uninstallCmd '' $targetDir "$appExe,0" '卸载 LyteClass+'
  }

  $reg = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\LyteClassPlus'
  if (-not (Test-Path $reg)) { New-Item -Path $reg -Force | Out-Null }
  Set-ItemProperty -Path $reg -Name 'DisplayName' -Value 'LyteClass+ 班级电脑监控终端'
  Set-ItemProperty -Path $reg -Name 'DisplayVersion' -Value $Version
  Set-ItemProperty -Path $reg -Name 'Publisher' -Value 'LyteClass+'
  Set-ItemProperty -Path $reg -Name 'InstallLocation' -Value $targetDir
  Set-ItemProperty -Path $reg -Name 'DisplayIcon' -Value "$appExe,0"
  Set-ItemProperty -Path $reg -Name 'UninstallString' -Value "`"$uninstallCmd`""
  Set-ItemProperty -Path $reg -Name 'NoModify' -Value 1 -Type DWord
  Set-ItemProperty -Path $reg -Name 'NoRepair' -Value 1 -Type DWord
  $sizeBytes = 0
  try { $sizeBytes = (Get-ChildItem -LiteralPath $targetDir -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum } catch { }
  if ($sizeBytes -gt 0) { Set-ItemProperty -Path $reg -Name 'EstimatedSize' -Value ([int]($sizeBytes / 1024)) -Type DWord }
  if ($onStatus) { & $onStatus '安装完成' 100 }
  return $appExe
}

function Schedule-SetupCleanup {
  try {
    $bat = Join-Path $env:TEMP ('lyteclass_setup_clean_' + [Guid]::NewGuid().ToString('N') + '.cmd')
    $lines = @(
      '@echo off',
      'ping 127.0.0.1 -n 3 >nul',
      ('rmdir /s /q "' + $PayloadRoot + '"'),
      'del /f /q "%~f0"'
    )
    Set-Content -LiteralPath $bat -Value $lines -Encoding ASCII
    Start-Process -FilePath $env:ComSpec -ArgumentList '/c', ('"' + $bat + '"') -WindowStyle Hidden | Out-Null
    Start-Sleep -Milliseconds 1500
  } catch { }
}

# ---------- 自动模式（供测试 / 静默部署） ----------
if ($Auto) {
  try {
    $dir = $DefaultDir
    if ($TargetDir) { $dir = $TargetDir }
    Invoke-Install $dir $true $true $null | Out-Null
    Schedule-SetupCleanup
    exit 0
  } catch {
    try {
      $log = Join-Path $env:TEMP 'lyteclass_setup_error.log'
      Set-Content -LiteralPath $log -Value ($_.Exception.Message + "`r`n" + $_.ScriptStackTrace) -Encoding UTF8
    } catch { }
    exit 1
  }
}

# ---------- 图形安装向导 ----------
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$ink = [System.Drawing.Color]::FromArgb(14, 35, 77)
$muted = [System.Drawing.Color]::FromArgb(67, 70, 85)
$primary = [System.Drawing.Color]::FromArgb(29, 78, 216)
$okGreen = [System.Drawing.Color]::FromArgb(0, 108, 73)
$fontBase = New-Object System.Drawing.Font('Microsoft YaHei UI', 9.5)
$fontSmall = New-Object System.Drawing.Font('Microsoft YaHei UI', 8.5)
$fontTitle = New-Object System.Drawing.Font('Microsoft YaHei UI', 17, [System.Drawing.FontStyle]::Bold)
$fontSub = New-Object System.Drawing.Font('Microsoft YaHei UI', 10)

$form = New-Object System.Windows.Forms.Form
$form.Text = 'LyteClass+ 安装程序'
$form.ClientSize = New-Object System.Drawing.Size(560, 392)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.BackColor = [System.Drawing.Color]::White
try { $form.Icon = [System.Drawing.Icon]::ExtractAssociatedIcon((Join-Path $PayloadRoot 'LyteClass+.exe')) } catch { }

$strip = New-Object System.Windows.Forms.Panel
$strip.Dock = 'Top'
$strip.Height = 6
$strip.BackColor = $primary
$form.Controls.Add($strip)

# ------- 面板一：欢迎与选项 -------
$pWelcome = New-Object System.Windows.Forms.Panel
$pWelcome.Dock = 'Fill'
$pWelcome.BackColor = [System.Drawing.Color]::White
$form.Controls.Add($pWelcome)

$lbTitle = New-Object System.Windows.Forms.Label
$lbTitle.Text = '安装 LyteClass+'
$lbTitle.Font = $fontTitle
$lbTitle.ForeColor = $ink
$lbTitle.AutoSize = $true
$lbTitle.Location = New-Object System.Drawing.Point(26, 24)
$pWelcome.Controls.Add($lbTitle)

$lbSub = New-Object System.Windows.Forms.Label
$lbSub.Text = "版本 v$Version  ·  班级电脑监控终端"
$lbSub.Font = $fontSub
$lbSub.ForeColor = $muted
$lbSub.AutoSize = $true
$lbSub.Location = New-Object System.Drawing.Point(28, 62)
$pWelcome.Controls.Add($lbSub)

$lbDesc = New-Object System.Windows.Forms.Label
$lbDesc.Text = '将安装 LyteClass+ 班级电脑监控终端到本机：仅本地保存行为记录与留证，不联网。'
$lbDesc.Font = $fontBase
$lbDesc.ForeColor = $muted
$lbDesc.AutoSize = $false
$lbDesc.Size = New-Object System.Drawing.Size(506, 24)
$lbDesc.Location = New-Object System.Drawing.Point(28, 90)
$pWelcome.Controls.Add($lbDesc)

$lbDir = New-Object System.Windows.Forms.Label
$lbDir.Text = '安装位置'
$lbDir.Font = $fontBase
$lbDir.ForeColor = $ink
$lbDir.AutoSize = $true
$lbDir.Location = New-Object System.Drawing.Point(28, 132)
$pWelcome.Controls.Add($lbDir)

$tbDir = New-Object System.Windows.Forms.TextBox
$tbDir.Text = $DefaultDir
$tbDir.Font = $fontBase
$tbDir.Location = New-Object System.Drawing.Point(28, 154)
$tbDir.Size = New-Object System.Drawing.Size(420, 26)
$pWelcome.Controls.Add($tbDir)

$btnBrowse = New-Object System.Windows.Forms.Button
$btnBrowse.Text = '浏览...'
$btnBrowse.Font = $fontBase
$btnBrowse.FlatStyle = 'Flat'
$btnBrowse.BackColor = [System.Drawing.Color]::FromArgb(242, 244, 248)
$btnBrowse.ForeColor = $ink
$btnBrowse.Location = New-Object System.Drawing.Point(458, 152)
$btnBrowse.Size = New-Object System.Drawing.Size(78, 28)
$pWelcome.Controls.Add($btnBrowse)

$chkDesktop = New-Object System.Windows.Forms.CheckBox
$chkDesktop.Text = '创建桌面快捷方式'
$chkDesktop.Font = $fontBase
$chkDesktop.ForeColor = $muted
$chkDesktop.Checked = $true
$chkDesktop.AutoSize = $true
$chkDesktop.Location = New-Object System.Drawing.Point(28, 196)
$pWelcome.Controls.Add($chkDesktop)

$chkStart = New-Object System.Windows.Forms.CheckBox
$chkStart.Text = '创建开始菜单快捷方式（含“卸载 LyteClass+”）'
$chkStart.Font = $fontBase
$chkStart.ForeColor = $muted
$chkStart.Checked = $true
$chkStart.AutoSize = $true
$chkStart.Location = New-Object System.Drawing.Point(28, 220)
$pWelcome.Controls.Add($chkStart)

$chkLaunch = New-Object System.Windows.Forms.CheckBox
$chkLaunch.Text = '安装完成后立即启动 LyteClass+'
$chkLaunch.Font = $fontBase
$chkLaunch.ForeColor = $muted
$chkLaunch.Checked = $true
$chkLaunch.AutoSize = $true
$chkLaunch.Location = New-Object System.Drawing.Point(28, 244)
$pWelcome.Controls.Add($chkLaunch)

$lbTip = New-Object System.Windows.Forms.Label
$lbTip.Text = '安装包约 88 MB · 安装后约 261 MB · 无需管理员权限 · 配置与留证数据保存在 %APPDATA%\LyteClass+'
$lbTip.Font = $fontSmall
$lbTip.ForeColor = [System.Drawing.Color]::FromArgb(120, 124, 140)
$lbTip.AutoSize = $false
$lbTip.Size = New-Object System.Drawing.Size(510, 20)
$lbTip.Location = New-Object System.Drawing.Point(28, 282)
$pWelcome.Controls.Add($lbTip)

$btnCancel = New-Object System.Windows.Forms.Button
$btnCancel.Text = '取消'
$btnCancel.Font = $fontBase
$btnCancel.FlatStyle = 'Flat'
$btnCancel.BackColor = [System.Drawing.Color]::FromArgb(242, 244, 248)
$btnCancel.ForeColor = $ink
$btnCancel.Location = New-Object System.Drawing.Point(336, 334)
$btnCancel.Size = New-Object System.Drawing.Size(96, 34)
$pWelcome.Controls.Add($btnCancel)

$btnInstall = New-Object System.Windows.Forms.Button
$btnInstall.Text = '立即安装'
$btnInstall.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9.5, [System.Drawing.FontStyle]::Bold)
$btnInstall.FlatStyle = 'Flat'
$btnInstall.BackColor = $primary
$btnInstall.ForeColor = [System.Drawing.Color]::White
$btnInstall.FlatAppearance.BorderSize = 0
$btnInstall.Location = New-Object System.Drawing.Point(440, 334)
$btnInstall.Size = New-Object System.Drawing.Size(96, 34)
$pWelcome.Controls.Add($btnInstall)

# ------- 面板二：安装进度 -------
$pProgress = New-Object System.Windows.Forms.Panel
$pProgress.Dock = 'Fill'
$pProgress.BackColor = [System.Drawing.Color]::White
$pProgress.Visible = $false
$form.Controls.Add($pProgress)
$pProgress.BringToFront()

$lbPTitle = New-Object System.Windows.Forms.Label
$lbPTitle.Text = '正在安装 LyteClass+...'
$lbPTitle.Font = $fontTitle
$lbPTitle.ForeColor = $ink
$lbPTitle.AutoSize = $true
$lbPTitle.Location = New-Object System.Drawing.Point(26, 24)
$pProgress.Controls.Add($lbPTitle)

$lbPSub = New-Object System.Windows.Forms.Label
$lbPSub.Text = '正在准备安装，请稍候...'
$lbPSub.Font = $fontBase
$lbPSub.ForeColor = $muted
$lbPSub.AutoSize = $false
$lbPSub.Size = New-Object System.Drawing.Size(506, 22)
$lbPSub.Location = New-Object System.Drawing.Point(28, 76)
$pProgress.Controls.Add($lbPSub)

$pb = New-Object System.Windows.Forms.ProgressBar
$pb.Minimum = 0
$pb.Maximum = 100
$pb.Value = 0
$pb.Style = 'Continuous'
$pb.Location = New-Object System.Drawing.Point(28, 110)
$pb.Size = New-Object System.Drawing.Size(508, 18)
$pProgress.Controls.Add($pb)

$lbPNote = New-Object System.Windows.Forms.Label
$lbPNote.Text = '正在复制程序文件，请不要关闭此窗口。'
$lbPNote.Font = $fontSmall
$lbPNote.ForeColor = [System.Drawing.Color]::FromArgb(120, 124, 140)
$lbPNote.AutoSize = $true
$lbPNote.Location = New-Object System.Drawing.Point(28, 142)
$pProgress.Controls.Add($lbPNote)

# ------- 面板三：完成 -------
$pDone = New-Object System.Windows.Forms.Panel
$pDone.Dock = 'Fill'
$pDone.BackColor = [System.Drawing.Color]::White
$pDone.Visible = $false
$form.Controls.Add($pDone)
$pDone.BringToFront()

$lbDoneTitle = New-Object System.Windows.Forms.Label
$lbDoneTitle.Text = '✓ 安装完成'
$lbDoneTitle.Font = $fontTitle
$lbDoneTitle.ForeColor = $okGreen
$lbDoneTitle.AutoSize = $true
$lbDoneTitle.Location = New-Object System.Drawing.Point(26, 24)
$pDone.Controls.Add($lbDoneTitle)

$lbDoneSub = New-Object System.Windows.Forms.Label
$lbDoneSub.Text = "LyteClass+ v$Version 已安装到："
$lbDoneSub.Font = $fontBase
$lbDoneSub.ForeColor = $muted
$lbDoneSub.AutoSize = $true
$lbDoneSub.Location = New-Object System.Drawing.Point(30, 76)
$pDone.Controls.Add($lbDoneSub)

$lbDonePath = New-Object System.Windows.Forms.Label
$lbDonePath.Text = $DefaultDir
$lbDonePath.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9.5, [System.Drawing.FontStyle]::Bold)
$lbDonePath.ForeColor = $ink
$lbDonePath.AutoSize = $false
$lbDonePath.Size = New-Object System.Drawing.Size(506, 44)
$lbDonePath.Location = New-Object System.Drawing.Point(30, 100)
$pDone.Controls.Add($lbDonePath)

$lbDoneList = New-Object System.Windows.Forms.Label
$lbDoneList.Text = "· 已创建快捷方式`n· 已注册卸载项（设置 → 应用 中可卸载）`n· 配置与留证数据保存在 %APPDATA%\LyteClass+，与旧版通用"
$lbDoneList.Font = $fontBase
$lbDoneList.ForeColor = $muted
$lbDoneList.AutoSize = $false
$lbDoneList.Size = New-Object System.Drawing.Size(506, 78)
$lbDoneList.Location = New-Object System.Drawing.Point(30, 160)
$pDone.Controls.Add($lbDoneList)

$chkDoneLaunch = New-Object System.Windows.Forms.CheckBox
$chkDoneLaunch.Text = '立即启动 LyteClass+'
$chkDoneLaunch.Font = $fontBase
$chkDoneLaunch.ForeColor = $muted
$chkDoneLaunch.AutoSize = $true
$chkDoneLaunch.Checked = $true
$chkDoneLaunch.Location = New-Object System.Drawing.Point(30, 262)
$pDone.Controls.Add($chkDoneLaunch)

$btnDone = New-Object System.Windows.Forms.Button
$btnDone.Text = '完成'
$btnDone.Font = New-Object System.Drawing.Font('Microsoft YaHei UI', 9.5, [System.Drawing.FontStyle]::Bold)
$btnDone.FlatStyle = 'Flat'
$btnDone.BackColor = $primary
$btnDone.ForeColor = [System.Drawing.Color]::White
$btnDone.FlatAppearance.BorderSize = 0
$btnDone.Location = New-Object System.Drawing.Point(440, 334)
$btnDone.Size = New-Object System.Drawing.Size(96, 34)
$pDone.Controls.Add($btnDone)

$form.AcceptButton = $btnInstall
$form.CancelButton = $btnCancel

$script:installedDir = $DefaultDir
$script:installedExe = ''

$btnBrowse.Add_Click({
  $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
  $dlg.Description = '选择 LyteClass+ 的安装位置'
  $dlg.ShowNewFolderButton = $true
  if (Test-Path -LiteralPath $tbDir.Text) { $dlg.SelectedPath = $tbDir.Text }
  if ($dlg.ShowDialog($form) -eq 'OK') { $tbDir.Text = $dlg.SelectedPath }
})

$btnCancel.Add_Click({
  $form.Tag = 'cancel'
  $form.Close()
})

$btnInstall.Add_Click({
  $dir = $tbDir.Text.Trim()
  if (-not $dir) { Show-Msg '请选择安装位置。' 'LyteClass+ 安装程序' 'Warning'; return }
  $dir = [System.IO.Path]::GetFullPath($dir)
  if (Test-Path -LiteralPath $dir) {
    $existing = @(Get-ChildItem -LiteralPath $dir -Force -ErrorAction SilentlyContinue)
    if ($existing.Count -gt 0 -and -not (Test-Path -LiteralPath (Join-Path $dir 'LyteClass+.exe'))) {
      $ans = [System.Windows.Forms.MessageBox]::Show("目标文件夹已存在且不是空的，继续安装会覆盖其中同名文件：`n$dir`n`n是否继续？", 'LyteClass+ 安装程序', 'YesNo', 'Warning')
      if ($ans -ne 'Yes') { return }
    }
  }
  $pWelcome.Visible = $false
  $pProgress.Visible = $true
  $pProgress.BringToFront()
  $form.AcceptButton = $null
  $lbPSub.Text = '正在准备安装...'
  $pb.Value = 2
  $form.Refresh()
  $cb = [System.Windows.Forms.Application]::DoEvents
  $handler = {
    param([string]$text, [int]$pct)
    $lbPSub.Text = $text
    if ($pct -ge 0 -and $pct -le 100) { $pb.Value = $pct }
    [System.Windows.Forms.Application]::DoEvents()
  }
  try {
    $exePath = Invoke-Install $dir $chkDesktop.Checked $chkStart.Checked $handler
    $script:installedDir = $dir
    $script:installedExe = $exePath
    $lbDonePath.Text = $dir
    $chkDoneLaunch.Checked = $chkLaunch.Checked
    $pProgress.Visible = $false
    $pDone.Visible = $true
    $pDone.BringToFront()
    $form.AcceptButton = $btnDone
  } catch {
    $pProgress.Visible = $false
    $pWelcome.Visible = $true
    Show-Msg ("安装失败：" + $_.Exception.Message) 'LyteClass+ 安装程序' 'Error'
  }
})

$btnDone.Add_Click({
  $form.Tag = 'done'
  $form.Close()
})

[void]$form.ShowDialog()

$shouldLaunch = $false
if ($form.Tag -eq 'done' -and $chkDoneLaunch.Checked -and $script:installedExe -and (Test-Path -LiteralPath $script:installedExe)) {
  $shouldLaunch = $true
}
$form.Dispose()
Schedule-SetupCleanup
if ($shouldLaunch) {
  try { Start-Process -FilePath $script:installedExe -WorkingDirectory $script:installedDir } catch { }
}
