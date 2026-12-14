@echo off
chcp 65001 >nul 2>&1
cd /d "%~dp0"
title Tangram Arcade

if not exist "dist\index.html" (
  echo [1/2] dist not found, installing deps and building...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto fail
  call npm run build
  if errorlevel 1 goto fail
  echo.
)

echo [2/2] starting server ... keep this window open. Press Ctrl+C to stop.
echo.
node server/index.mjs
goto :eof

:fail
echo.
echo Build failed. Check the errors above.
pause
