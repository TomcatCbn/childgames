@echo off
chcp 65001 >nul 2>&1
setlocal
set "PS1=%~dp0fix-lan.ps1"
set "LOG=%~dp0fix-lan.log"

if /i "%~1"=="elevated" goto run

echo.
echo  ============================================================
echo   Tangram Arcade - fix LAN access
echo   A UAC dialog will pop up. Click YES.
echo  ============================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -ArgumentList 'elevated' -Verb RunAs"
exit /b

:run
echo.
echo [*] Applying firewall rules and network profile ...
powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1%"
echo.
echo ================== RESULT ==================
powershell -NoProfile -Command "if (Test-Path '%LOG%') { Get-Content '%LOG%' -Encoding UTF8 } else { 'log not found' }"
echo ============================================
echo.
echo Open http://THE-IP-ABOVE:5180 from your phone.
echo.
pause
