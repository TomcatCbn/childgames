<#
  Install / remove a logon auto-start entry for the Tangram Arcade local server
  that is completely independent of WorkBuddy.

  What it does (install):
    1. Copies a standalone Node runtime to %LOCALAPPDATA%\tangram-arcade\runtime\node.exe
       (no reference to WorkBuddy directories).
    2. Writes a hidden launcher / watchdog (start-arcade.vbs) plus start-arcade.cmd,
       stop-arcade.cmd and allow-firewall.cmd into %LOCALAPPDATA%\tangram-arcade.
    3. Creates a shortcut "Tangram Arcade.lnk" in the user's Startup folder, so the
       server starts hidden after Windows logon and restarts itself if it crashes.
    4. Restarts the server now through the new launcher and reports whether LAN
       (phone) access still needs one-time admin firewall approval.

  Usage:
    powershell -ExecutionPolicy Bypass -File scripts\install-autostart.ps1
    powershell -ExecutionPolicy Bypass -File scripts\install-autostart.ps1 -Remove
#>
[CmdletBinding()]
param([switch]$Remove)

$ErrorActionPreference = 'Stop'

$Root       = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$App        = Join-Path $env:LOCALAPPDATA 'tangram-arcade'
$RuntimeDir = Join-Path $App 'runtime'
$NodeExe    = Join-Path $RuntimeDir 'node.exe'
$VbsPath    = Join-Path $App 'start-arcade.vbs'
$StartupDir = [Environment]::GetFolderPath('Startup')
$LnkPath    = Join-Path $StartupDir 'Tangram Arcade.lnk'
$WscriptExe = Join-Path $env:SystemRoot 'System32\wscript.exe'

function Stop-ExistingServer {
  # Stop our watchdog first, then whatever listens on 5180.
  Get-CimInstance Win32_Process -Filter "Name='wscript.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like '*tangram-arcade*start-arcade.vbs*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  try {
    Get-NetTCPConnection -LocalPort 5180 -State Listen -ErrorAction Stop |
      ForEach-Object {
        if ($_.OwningProcess -gt 4) { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
      }
  } catch { }
  Start-Sleep -Milliseconds 600
}

if ($Remove) {
  Stop-ExistingServer
  if (Test-Path -LiteralPath $LnkPath) { Remove-Item -LiteralPath $LnkPath -Force }
  if (Test-Path -LiteralPath $App) { Remove-Item -LiteralPath $App -Recurse -Force }
  Write-Output "Removed: startup shortcut and $App"
  return
}

if (-not (Test-Path -LiteralPath (Join-Path $Root 'server\index.mjs'))) {
  throw "server\index.mjs not found under $Root"
}

# 1. Standalone Node runtime (outside .workbuddy)
if (-not (Test-Path -LiteralPath $NodeExe)) {
  $src = (Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1).Source
  if (-not $src) { throw 'node.exe not found on PATH' }
  New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
  Copy-Item -LiteralPath $src -Destination $NodeExe -Force
  Write-Output "Copied Node runtime: $src -> $NodeExe"
} else {
  Write-Output "Standalone Node runtime already present: $NodeExe"
}
Write-Output ("Node version: " + (& $NodeExe -v))

# 2. Hidden launcher / watchdog
$vbs = @'
Option Explicit
' Tangram Arcade hidden launcher / watchdog.
' Starts the local server on port 5180 without a console window, restarts it
' if it exits unexpectedly, and exits when stop.flag exists.
Dim sh, fso, appDir, nodeExe, appRoot, logFile, stopFlag, q, runCmd, traceFile, up
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
nodeExe = fso.BuildPath(appDir, "runtime\node.exe")
appRoot = "__APP_ROOT__"
logFile = fso.BuildPath(appDir, "server.log")
stopFlag = fso.BuildPath(appDir, "stop.flag")
q = Chr(34)

If Not fso.FileExists(nodeExe) Then WScript.Quit 2
If Not fso.FolderExists(appRoot) Then WScript.Quit 3
If fso.FileExists(stopFlag) Then fso.DeleteFile stopFlag, True

Function ServerUp()
  Dim h
  ServerUp = False
  On Error Resume Next
  Set h = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  If Err.Number = 0 Then
    h.setTimeouts 400, 400, 700, 700
    h.open "GET", "http://127.0.0.1:5180/", False
    h.send
    If Err.Number = 0 Then
      If h.status = 200 Then ServerUp = True
    End If
  End If
  Err.Clear
End Function

If ServerUp() Then WScript.Quit 0

traceFile = fso.BuildPath(appDir, "watchdog.log")

Sub Trace(s)
  Dim tf
  On Error Resume Next
  Set tf = fso.OpenTextFile(traceFile, 8, True)
  If Err.Number = 0 Then
    tf.WriteLine Now & " " & s
    tf.Close
  End If
  Err.Clear
End Sub

' The server appends its own log lines when ARCADE_LOG is set.
On Error Resume Next
sh.Environment("Process")("ARCADE_LOG") = logFile
On Error GoTo 0

runCmd = q & nodeExe & q & " server\index.mjs"
Trace "watchdog start"

Do
  If fso.FileExists(stopFlag) Then
    Trace "stop flag found"
    fso.DeleteFile stopFlag, True
    Exit Do
  End If
  up = ServerUp()
  Trace "serverUp=" & up
  If up Then Exit Do
  Trace "spawn: " & runCmd
  sh.CurrentDirectory = appRoot
  sh.Run runCmd, 0, True
  Trace "node exited"
  WScript.Sleep 3000
  Trace "slept"
Loop
Trace "watchdog end"
'@
$vbs = $vbs.Replace('__APP_ROOT__', $Root)
Set-Content -LiteralPath $VbsPath -Value $vbs -Encoding Ascii

# 3. Helper scripts (ASCII only, so any console code page works)
$startCmd = @'
@echo off
rem Start the Tangram Arcade server in the background (hidden window).
start "" wscript.exe "%~dp0start-arcade.vbs"
'@
Set-Content -LiteralPath (Join-Path $App 'start-arcade.cmd') -Value $startCmd -Encoding Ascii

$stopCmd = @'
@echo off
rem Stop the Tangram Arcade server and its watchdog.
set "APP=%~dp0"
if "%APP:~-1%"=="\" set "APP=%APP:~0,-1%"
> "%APP%\stop.flag" echo.
for /f "tokens=5" %%a in ('netstat -ano ^| findstr /r /c:":5180 .*LISTENING"') do taskkill /PID %%a /F >nul 2>&1
echo Tangram Arcade server stopped.
ping -n 3 127.0.0.1 >nul
'@
Set-Content -LiteralPath (Join-Path $App 'stop-arcade.cmd') -Value $stopCmd -Encoding Ascii

$fwCmd = @'
@echo off
rem Allow inbound TCP 5180 for the standalone Node runtime (needed for phone / LAN access).
rem Right-click "Run as administrator", or double-click and accept the UAC prompt.
setlocal
set "NODE=%~dp0runtime\node.exe"
net session >nul 2>&1
if not "%errorlevel%"=="0" (
  echo Requesting administrator permission...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
if not exist "%NODE%" (
  echo Node runtime not found: "%NODE%"
  pause
  exit /b 1
)
netsh advfirewall firewall delete rule name="Tangram Arcade 5180 (standalone Node)" >nul 2>&1
netsh advfirewall firewall add rule name="Tangram Arcade 5180 (standalone Node)" dir=in action=allow protocol=TCP localport=5180 program="%NODE%" profile=any enable=yes
if errorlevel 1 (
  echo Failed to add the firewall rule.
) else (
  echo Done: inbound TCP 5180 allowed for "%NODE%".
)
pause
'@
Set-Content -LiteralPath (Join-Path $App 'allow-firewall.cmd') -Value $fwCmd -Encoding Ascii

# 4. Startup shortcut
$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut($LnkPath)
$lnk.TargetPath = $WscriptExe
$lnk.Arguments = '"' + $VbsPath + '"'
$lnk.WorkingDirectory = $App
$lnk.WindowStyle = 7
$lnk.Description = 'Tangram Arcade local server (hidden, port 5180)'
$lnk.IconLocation = "$NodeExe,0"
$lnk.Save()
Write-Output "Startup shortcut: $LnkPath"

# 5. Restart the server now through the new launcher
Stop-ExistingServer
Start-Process -FilePath $WscriptExe -ArgumentList ('"' + $VbsPath + '"')
$ok = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 500
  try {
    $r = Invoke-WebRequest -Uri 'http://127.0.0.1:5180/' -UseBasicParsing -TimeoutSec 2
    if ($r.StatusCode -eq 200) { $ok = $true; break }
  } catch { }
}
if (-not $ok) {
  Write-Output 'WARNING: server did not answer on http://127.0.0.1:5180/ - check server.log in the app folder.'
  exit 1
}
$listener = Get-NetTCPConnection -LocalPort 5180 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($listener) {
  $proc = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $listener.OwningProcess)
  Write-Output ("Server is up (pid " + $listener.OwningProcess + "): " + $proc.CommandLine)
}

# 6. Firewall check: program rule for the standalone Node, or an inbound TCP 5180 port rule (any program)
$found = $false
try {
  $filters = Get-NetFirewallApplicationFilter -ErrorAction Stop | Where-Object {
    $_.Program -and (($_.Program -replace '/', '\') -ieq $NodeExe)
  }
  foreach ($f in $filters) {
    $rule = Get-NetFirewallRule -AssociatedNetFirewallApplicationFilter $f -ErrorAction SilentlyContinue
    if ($rule -and $rule.Direction -eq 'Inbound' -and $rule.Action -eq 'Allow' -and $rule.Enabled -eq 'True') { $found = $true }
  }
} catch { }
if (-not $found) {
  try {
    $portRules = Get-NetFirewallRule -ErrorAction Stop | Where-Object {
      $_.Enabled -eq 'True' -and $_.Direction -eq 'Inbound' -and $_.Action -eq 'Allow' -and
      ($_.DisplayName -match '5180' -or $_.Name -match '5180')
    }
    foreach ($r2 in $portRules) {
      $pf = $r2 | Get-NetFirewallPortFilter -ErrorAction SilentlyContinue
      $af = $r2 | Get-NetFirewallAddressFilter -ErrorAction SilentlyContinue
      if ($pf -and $pf.Protocol -eq 'TCP' -and ($pf.LocalPort -contains '5180')) {
        $remote = @($af.RemoteAddress)
        if (($remote -contains 'LocalSubnet') -or ($remote -contains 'Any')) { $found = $true; break }
      }
    }
  } catch { }
}
if ($found) {
  Write-Output 'Firewall: inbound TCP 5180 is already allowed, LAN / phone access works.'
} else {
  Write-Output ''
  Write-Output 'NEXT STEP (one time, admin): phone / LAN access needs a firewall rule for the new Node path.'
  Write-Output '  Right-click and "Run as administrator":'
  Write-Output ('  ' + (Join-Path $App 'allow-firewall.cmd'))
  Write-Output '  (http://localhost:5180 on this PC already works without it.)'
}
