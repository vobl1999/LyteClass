param(
  [int]$IntervalMs = 1500
)

$ErrorActionPreference = 'SilentlyContinue'
try {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
} catch {}

function Write-JsonLine($obj) {
  try {
    [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress -Depth 3))
    [Console]::Out.Flush()
  } catch {}
}

$known = @{}
foreach ($p in (Get-Process -ErrorAction SilentlyContinue)) {
  $known[[int]$p.Id] = $true
}

Write-JsonLine @{ type = 'ready'; pid = $PID; count = $known.Count; ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }

$counter = 0
while ($true) {
  Start-Sleep -Milliseconds $IntervalMs
  $curr = Get-Process -ErrorAction SilentlyContinue
  $alive = @{}
  foreach ($p in $curr) {
    $procId = [int]$p.Id
    $alive[$procId] = $true
    if (-not $known.ContainsKey($procId)) {
      $known[$procId] = $true
      $name = [string]$p.ProcessName
      $path = ''
      $cmd = ''
      $ppid = 0
      try {
        $c = Get-CimInstance Win32_Process -Filter "ProcessId=$procId" -ErrorAction SilentlyContinue
        if ($c) {
          $path = [string]$c.ExecutablePath
          $cmd = [string]$c.CommandLine
          $ppid = [int]$c.ParentProcessId
        }
      } catch {}
      Write-JsonLine ([ordered]@{
        type = 'process'
        pid = $procId
        ppid = $ppid
        name = $name
        path = $path
        cmd = $cmd
        ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
      })
    }
  }
  $counter += 1
  if ($counter % 40 -eq 0) {
    $known = $alive
  } else {
    foreach ($k in @($known.Keys)) {
      if (-not $alive.ContainsKey($k)) { $known.Remove($k) }
    }
  }
}
