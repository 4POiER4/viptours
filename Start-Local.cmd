@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0windows\VIP-Tours.ps1" -Action Local
set "vip_result=%errorlevel%"
pause
exit /b %vip_result%
