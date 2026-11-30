@echo off
setlocal
set "ROOT=%~dp0"
if exist "%ROOT%CHAY-THU-WINDOWS.cmd" goto RunHere
if exist "%ROOT%pos-au\CHAY-THU-WINDOWS.cmd" goto RunNested
echo [POS AU] ERROR: Cannot find CHAY-THU-WINDOWS.cmd
pause
exit /b 1
:RunHere
call "%ROOT%CHAY-THU-WINDOWS.cmd" %*
exit /b %ERRORLEVEL%
:RunNested
call "%ROOT%pos-au\CHAY-THU-WINDOWS.cmd" %*
exit /b %ERRORLEVEL%
