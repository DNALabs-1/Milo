# Gets Milo's engine (Node.js) from nodejs.org, checks it against the official fingerprint, and unpacks it.
# Run by the installer, and again by the Milo shortcut if the engine is ever missing.
param([string]$Dir)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $node = Join-Path $Dir 'node.exe'
  if (Test-Path $node) {
    & $node -e "process.exit(+process.versions.node.split('.')[0] < 22 ? 1 : 0)"
    if ($LASTEXITCODE -eq 0) { Write-Output 'Milo engine is already installed.'; exit 0 }
  }
  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
  $base = 'https://nodejs.org/dist/latest-v24.x'
  Write-Output 'Finding the newest Milo engine...'
  $sums = [string](Invoke-WebRequest -UseBasicParsing "$base/SHASUMS256.txt").Content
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
