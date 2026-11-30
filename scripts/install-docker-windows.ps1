# POS AU - unattended Docker Desktop bootstrap for Windows PowerShell 5.1+.
# Invoked only when Docker CLI is missing. Preserves POS and PostgreSQL data.
$ErrorActionPreference = 'Stop'
function Say([string]$text) { Write-Host "[POS AU SETUP] $text" -ForegroundColor Cyan }
function Warn([string]$text) { Write-Host "[POS AU SETUP] WARNING: $text" -ForegroundColor Yellow }
function StopSetup([string]$text) { Write-Host "[POS AU SETUP] ERROR: $text" -ForegroundColor Red; exit 1 }

if (-not [Environment]::Is64BitOperatingSystem) {
  StopSetup 'This PC has 32-bit Windows. Docker Desktop requires supported 64-bit Windows.'
}
try {
  $os = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction Stop
  Say ("Detected Windows: {0}, build {1}" -f $os.Caption, $os.BuildNumber)
  if ($os.ProductType -ne 1) { StopSetup 'Docker Desktop does not support Windows Server. Use a supported Windows 10/11 PC.' }
  if ([int]$os.BuildNumber -lt 19045) { StopSetup 'Windows version is too old for current Docker Desktop. Update Windows first.' }
  # Win32_ComputerSystem.TotalPhysicalMemory is the RAM usable by Windows, not necessarily
  # the physically installed RAM. On a PC with an 8 GB DIMM it may report 7.9 GB
  # because firmware/integrated graphics reserve a small amount.
  $cs = Get-CimInstance -ClassName Win32_ComputerSystem -ErrorAction Stop
  $usableBytes = [double]$cs.TotalPhysicalMemory
  $usableGiB = [math]::Round($usableBytes / 1GB, 2)
  $installedBytes = [double]0
  try {
    $modules = @(Get-CimInstance -ClassName Win32_PhysicalMemory -ErrorAction Stop | Where-Object { $_.Capacity -gt 0 })
    foreach ($module in $modules) { $installedBytes += [double]$module.Capacity }
  } catch {
    Warn ("Physical RAM modules could not be read: " + $_.Exception.Message)
  }
  if ($installedBytes -gt 0) {
    $installedGiB = [math]::Round($installedBytes / 1GB, 2)
    Say ("Physical RAM installed: {0} GiB" -f $installedGiB)
    Say ("RAM available to Windows: {0} GiB" -f $usableGiB)
    # 8 GB physical RAM is a hardware requirement, not a requirement for 8 GiB
    # usable after hardware reservation. 8e9 bytes is a conservative minimum.
    if ($installedBytes -lt 8000000000) {
      StopSetup 'Less than 8 GB of physical RAM was detected. Docker Desktop requires 8 GB; increase physical RAM or run POS AU on another computer/server.'
    }
    if ($usableGiB -lt 8) {
      Say 'RAM check PASS: at least 8 GB is physically installed; the lower usable reading is normal hardware reservation.'
    } else {
      Say 'RAM check PASS.'
    }
  } else {
    Say ("RAM available to Windows: {0} GiB" -f $usableGiB)
    if ($usableBytes -lt (7.5 * 1GB)) {
      StopSetup 'Physical RAM size could not be verified and usable RAM is very low. Check installed memory in Task Manager; Docker Desktop requires at least 8 GB physical RAM.'
    }
    Warn 'Cannot read installed RAM modules. Usable RAM is close to 8 GiB, so the preflight check will not block installation; Docker Desktop will validate its own hardware requirements.'
  }
} catch {
  StopSetup "Could not determine Windows system requirements: $($_.Exception.Message)"
}

$winget = Get-Command winget.exe -ErrorAction SilentlyContinue
if (-not $winget) {
  $candidate = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\winget.exe'
  if (Test-Path -LiteralPath $candidate) { $winget = @{ Source = $candidate } }
}
if (-not $winget) {
  StopSetup 'winget is missing. Install App Installer from Microsoft Store or install Docker Desktop from https://docs.docker.com/desktop/setup/install/windows-install/ and rerun the POS launcher.'
}
Say 'Installing Docker Desktop via the Microsoft winget package manager.'
Say 'Windows may request administrator approval and Docker license acceptance.'
& $winget.Source install --id Docker.DockerDesktop --exact --source winget --accept-package-agreements --accept-source-agreements --silent
$installCode = $LASTEXITCODE
if ($installCode -ne 0) {
  Warn "winget returned exit code $installCode. Checking whether Docker Desktop is already installed."
}

$knownRoots = @(
  (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop'),
  (Join-Path $env:ProgramW6432 'Docker\Docker'),
  (Join-Path $env:ProgramFiles 'Docker\Docker')
) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
if (-not $knownRoots) {
  StopSetup 'Docker Desktop was not detected after winget. Check the installer error above or install manually from https://docs.docker.com/desktop/setup/install/windows-install/'
}
Say ('Docker Desktop installation detected at: ' + ($knownRoots -join '; '))

# Docker uses WSL 2 as its default Linux container backend. Install only if missing.
$wsl = Join-Path $env:SystemRoot 'System32\wsl.exe'
if (-not (Test-Path -LiteralPath $wsl)) {
  Warn 'wsl.exe not found. Enable WSL 2 in Windows before Docker can start Linux containers.'
} else {
  $wslVersion = (& $wsl --version 2>&1 | Out-String)
  if ($LASTEXITCODE -eq 0 -and $wslVersion -match '(?i)WSL') {
    Say 'WSL is installed.'
  } else {
    Warn 'WSL 2 appears to be missing or too old.'
    $admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if (-not $admin) {
      Warn 'Run the launcher as Administrator to enable WSL: wsl --install --no-distribution'
    } else {
      Say 'Trying to install WSL without installing a Linux distribution...'
      & $wsl --install --no-distribution
      if ($LASTEXITCODE -ne 0) {
        Warn 'WSL installation did not complete. Please follow the Windows instructions, then restart.'
      } else {
        Say 'WSL setup command completed. If Windows requests a reboot, restart Windows and run the POS launcher again.'
      }
    }
  }
}
exit 0
