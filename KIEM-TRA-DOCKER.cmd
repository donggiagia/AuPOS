@echo off
setlocal
set "POWERSHELL=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if exist "%SystemRoot%\Sysnative\WindowsPowerShell\v1.0\powershell.exe" set "POWERSHELL=%SystemRoot%\Sysnative\WindowsPowerShell\v1.0\powershell.exe"
"%POWERSHELL%" -NoProfile -Command "Write-Host 'Windows:'; Get-CimInstance Win32_OperatingSystem | Select-Object Caption,BuildNumber,OSArchitecture | Format-List; Write-Host 'winget:'; Get-Command winget.exe -ErrorAction SilentlyContinue | Select-Object Source | Format-List; Write-Host 'WSL:'; wsl.exe --version; Write-Host 'Docker CLI:'; docker.exe --version; Write-Host 'Docker Engine:'; docker.exe info --format '{{.ServerVersion}}'"
pause
