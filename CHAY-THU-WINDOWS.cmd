@echo off
setlocal
cd /d "%~dp0"
if not exist "scripts\start-windows.ps1" (
  echo [POS AU] ERROR: Missing scripts\start-windows.ps1. Extract the entire archive.
  pause
  exit /b 1
)
set "POWERSHELL=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if exist "%SystemRoot%\Sysnative\WindowsPowerShell\v1.0\powershell.exe" (
  set "POWERSHELL=%SystemRoot%\Sysnative\WindowsPowerShell\v1.0\powershell.exe"
)
"%POWERSHELL%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-windows.ps1"
set "result=%ERRORLEVEL%"
if not "%result%"=="0" (
  echo [POS AU] Read the error above. If Windows asked for a restart, restart then run again.
  pause
)
exit /b %result%
