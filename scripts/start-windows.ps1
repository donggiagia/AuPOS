# POS AU Windows startup helper. Windows PowerShell 5.1+, x64.
# Preserves .env and existing PostgreSQL Docker volume on every run.
param([switch]$NoBrowser, [switch]$NoDockerInstall)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location -LiteralPath $projectRoot

function Info([string]$message) { Write-Host "[POS AU] $message" -ForegroundColor Cyan }
function Fail([string]$message) { Write-Host "[POS AU] ERROR: $message" -ForegroundColor Red; exit 1 }
function DockerPaths {
  $roots = @()
  if ($env:LOCALAPPDATA) { $roots += (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop') }
  if ($env:ProgramW6432) { $roots += (Join-Path $env:ProgramW6432 'Docker\Docker') }
  if ($env:ProgramFiles) { $roots += (Join-Path $env:ProgramFiles 'Docker\Docker') }
  if (${env:ProgramFiles(x86)}) { $roots += (Join-Path ${env:ProgramFiles(x86)} 'Docker\Docker') }
  $roots | Select-Object -Unique
}
function FindDockerCli {
  $command = Get-Command 'docker.exe' -ErrorAction SilentlyContinue
  $options = @()
  if ($command) { $options += $command.Source }
  foreach ($root in (DockerPaths)) {
    $options += (Join-Path $root 'resources\bin\docker.exe')
    $options += (Join-Path $root 'resources\docker.exe')
  }
  foreach ($option in ($options | Select-Object -Unique)) {
    if ($option -and (Test-Path -LiteralPath $option -PathType Leaf)) {
      try {
        & $option --version 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { return $option }
      } catch { }
    }
  }
  return $null
}
function FindDockerDesktop {
  foreach ($root in (DockerPaths)) {
    $exe = Join-Path $root 'Docker Desktop.exe'
    if (Test-Path -LiteralPath $exe -PathType Leaf) { return $exe }
  }
  return $null
}
function TestDockerEngine {
  try {
    & $script:DockerExecutable info --format '{{.ServerVersion}}' 2>$null | Out-Null
    return ($LASTEXITCODE -eq 0)
  } catch { return $false }
}
function RunDocker([string[]]$arguments) {
  & $script:DockerExecutable @arguments
  if ($LASTEXITCODE -ne 0) { throw "Docker command failed (exit code $LASTEXITCODE): $($arguments -join ' ')" }
}

if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'compose.yaml'))) {
  Fail 'compose.yaml not found. Extract the complete POS AU ZIP including the pos-au directory.'
}
Info "Project: $projectRoot"
$DockerExecutable = FindDockerCli
if (-not $DockerExecutable) {
  if ($NoDockerInstall) { Fail 'Docker CLI missing. Rerun without -NoDockerInstall for automatic installation.' }
  Info 'Docker CLI missing. Starting automatic Docker Desktop installation...'
  $installer = Join-Path $PSScriptRoot 'install-docker-windows.ps1'
  if (-not (Test-Path -LiteralPath $installer)) { Fail "Installer helper missing: $installer" }
  & $installer
  if ($LASTEXITCODE -ne 0) { Fail 'Docker installation was unsuccessful. Review the [POS AU SETUP] messages above.' }
  $DockerExecutable = FindDockerCli
  if (-not $DockerExecutable) {
    Fail 'Docker was installed but CLI is not yet available. Close PowerShell, restart Windows if requested, then run the POS launcher again.'
  }
}
Info "Docker CLI: $DockerExecutable"
$desktop = FindDockerDesktop
if (-not (TestDockerEngine)) {
  if (-not $desktop) { Fail 'Docker CLI found, but Docker Engine and Docker Desktop are not available. Start/install Docker Desktop.' }
  Info 'Starting Docker Desktop. Docker license/WSL setup may require a one-time confirmation...'
  try { Start-Process -FilePath $desktop -ErrorAction Stop | Out-Null }
  catch { Fail "Cannot launch Docker Desktop: $($_.Exception.Message)" }
  $ready = $false
  for ($i=0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 3
    if (TestDockerEngine) { $ready = $true; break }
  }
  if (-not $ready) {
    Fail 'Docker Engine did not become ready. Open Docker Desktop, finish the WSL 2/license first-run setup, enable Linux containers, then rerun. You may need to restart Windows.'
  }
}
Info 'Docker Engine is ready.'
& $DockerExecutable compose version
if ($LASTEXITCODE -ne 0) { Fail 'Docker Compose is unavailable. Update/reinstall Docker Desktop.' }

# Create .env once. Never reset an existing database or .env.
if (-not (Test-Path -LiteralPath (Join-Path $projectRoot '.env'))) {
  Info 'Creating initial .env configuration...'
  $node = Get-Command 'node.exe' -ErrorAction SilentlyContinue
  if ($node) {
    & $node.Source 'scripts/setup.mjs' '--demo'
    if ($LASTEXITCODE -ne 0) { Fail 'Node.js setup failed.' }
  } else {
    Info 'Node.js not found on the host. Using temporary Node Docker image for setup.'
    $mount = "${projectRoot}:/project"
    try { RunDocker @('run', '--rm', '-v', $mount, '-w', '/project', 'node:22-alpine', 'node', 'scripts/setup.mjs', '--demo') }
    catch { Fail "Cannot generate .env: $($_.Exception.Message)" }
  }
}
Info 'Starting PostgreSQL and POS AU...'
try { RunDocker @('compose', '-f', 'compose.yaml', 'up', '-d', '--build', '--wait') }
catch {
  Write-Host '[POS AU] Docker services status and recent logs:' -ForegroundColor Yellow
  & $DockerExecutable compose -f compose.yaml ps
  & $DockerExecutable compose -f compose.yaml logs --tail 50 app db
  Fail $_.Exception.Message
}
$port = '3100'
$portLine = Get-Content -LiteralPath (Join-Path $projectRoot '.env') | Where-Object { $_ -match '^APP_PORT\s*=\s*\d+\s*$' } | Select-Object -Last 1
if ($portLine -and $portLine -match '^APP_PORT\s*=\s*(\d+)\s*$') { $port = $Matches[1] }
$url = "http://localhost:$port"
Info "POS AU is ready: $url"
if (-not $NoBrowser) { Start-Process $url }
Info 'Stop later with: docker compose down (never add -v unless you intend to delete database data).'
