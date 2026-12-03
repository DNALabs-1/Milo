# Gets Milo's engine (Node.js) from nodejs.org, checks it against the official fingerprint, and unpacks it.
# With -Shell, gets Milo's app window instead (Electron, checked against its published fingerprints) and
# turns it into Milo.exe. Run by the installer, and again by the Milo shortcut if either is ever missing.
param([string]$Dir, [string]$Shell, [string]$AppDir)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
# Reads a small text file from the web. (Some servers send text as raw bytes, which Windows
# PowerShell would otherwise hand back as a list of numbers.)
function Get-Text([string]$url) {
  $f = [IO.Path]::GetTempFileName()
  Invoke-WebRequest -UseBasicParsing $url -OutFile $f
  $t = [IO.File]::ReadAllText($f); Remove-Item $f -Force; return $t
}
$arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
if ($Shell) {
  try {
    $ev = '45.6.0'
    $mark = Join-Path $Shell 'milo-shell.txt'
    if ((Test-Path (Join-Path $Shell 'Milo.exe')) -and (Test-Path $mark) -and ((Get-Content $mark -Raw).Trim() -eq $ev)) {
      Copy-Item (Join-Path $AppDir 'desktop\shell\stub\*') (Join-Path $Shell 'resources\app') -Recurse -Force
      Write-Output 'Milo app window is already installed.'; exit 0
    }
    $base = "https://github.com/electron/electron/releases/download/v$ev"
    $want = "electron-v$ev-win32-$arch.zip"
    Write-Output 'Getting the Milo app window...'
    $sums = Get-Text "$base/SHASUMS256.txt"
    $line = ($sums -split "`n") | Where-Object { $_ -match ([regex]::Escape($want) + '\s*$') } | Select-Object -First 1
    if (-not $line) { throw 'Could not find the app window download.' }
    $hash = ($line.Trim() -split '\s+')[0]
    $tmp = Join-Path $env:TEMP $want
    Write-Output 'Downloading the Milo app window (about 110 MB)...'
    Invoke-WebRequest -UseBasicParsing "$base/$want" -OutFile $tmp
    Write-Output 'Checking the download...'
    if ((Get-FileHash $tmp -Algorithm SHA256).Hash.ToLower() -ne $hash.ToLower()) { throw 'The download did not match its official fingerprint.' }
    $x = Join-Path $env:TEMP 'milo-shell'
    if (Test-Path $x) { Remove-Item $x -Recurse -Force }
    Write-Output 'Unpacking...'
    Expand-Archive -Path $tmp -DestinationPath $x -Force
    Rename-Item (Join-Path $x 'electron.exe') 'Milo.exe'
    Remove-Item (Join-Path $x 'resources\default_app.asar') -Force -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force (Join-Path $x 'resources\app') | Out-Null
    Copy-Item (Join-Path $AppDir 'desktop\shell\stub\*') (Join-Path $x 'resources\app') -Recurse -Force
    Set-Content -Path (Join-Path $x 'milo-shell.txt') -Value $ev
    if (Test-Path $Shell) { Remove-Item $Shell -Recurse -Force }
    Move-Item $x $Shell
    Remove-Item $tmp -Force
    Write-Output 'Milo app window ready.'
    exit 0
  } catch {
    Write-Output ("Problem: " + $_.Exception.Message)
    exit 1
  }
}
try {
  $node = Join-Path $Dir 'node.exe'
  if (Test-Path $node) {
    & $node -e "process.exit(+process.versions.node.split('.')[0] < 22 ? 1 : 0)"
    if ($LASTEXITCODE -eq 0) { Write-Output 'Milo engine is already installed.'; exit 0 }
  }
  $base = 'https://nodejs.org/dist/latest-v24.x'
  Write-Output 'Finding the newest Milo engine...'
  $sums = Get-Text "$base/SHASUMS256.txt"
  $line = ($sums -split "`n") | Where-Object { $_ -match "node-v[\d.]+-win-$arch\.zip\s*$" } | Select-Object -First 1
  if (-not $line) { throw 'Could not find the engine download.' }
  $parts = $line.Trim() -split '\s+'
  $hash = $parts[0]; $name = $parts[1]
  $tmp = Join-Path $env:TEMP $name
  Write-Output "Downloading $name (about 30 MB)..."
  Invoke-WebRequest -UseBasicParsing "$base/$name" -OutFile $tmp
  Write-Output 'Checking the download...'
  if ((Get-FileHash $tmp -Algorithm SHA256).Hash.ToLower() -ne $hash.ToLower()) { throw 'The download did not match its official fingerprint.' }
  $x = Join-Path $env:TEMP 'milo-engine'
  if (Test-Path $x) { Remove-Item $x -Recurse -Force }
  Write-Output 'Unpacking...'
  Expand-Archive -Path $tmp -DestinationPath $x -Force
  if (Test-Path $Dir) { Remove-Item $Dir -Recurse -Force }
  Move-Item (Join-Path $x ($name -replace '\.zip$', '')) $Dir
  Remove-Item $tmp -Force
  Remove-Item $x -Recurse -Force -ErrorAction SilentlyContinue
  Write-Output 'Milo engine ready.'
  exit 0
} catch {
  Write-Output ("Problem: " + $_.Exception.Message)
  exit 1
}
