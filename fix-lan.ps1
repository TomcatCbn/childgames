$ErrorActionPreference = 'Continue'
$log = Join-Path $PSScriptRoot 'fix-lan.log'

function W($m) { $m | Out-File -FilePath $log -Append -Encoding utf8 }

"=== run at $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ===" | Out-File $log -Encoding utf8
W "admin: $((New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))"

# ---- 1. inbound rule for 5180, same shape as the VoxCPM TTS rule,
#         but profile=any so it survives Public/Private flapping.
#         remoteip=localsubnet keeps it LAN-only (no exposure on foreign networks).
netsh advfirewall firewall delete rule name="Tangram Arcade 5180" 2>&1 | Out-Null
$r1 = netsh advfirewall firewall add rule name="Tangram Arcade 5180" dir=in action=allow protocol=TCP localport=5180 remoteip=localsubnet profile=any 2>&1
W "ADD 5180 (localsubnet/any): $r1"

# ---- 2. program-level rule for node.exe as a fallback
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Users\hzche\.workbuddy\binaries\node\versions\22.23.4-6\node.exe' }
if (Test-Path $node) {
  netsh advfirewall firewall delete rule name="Tangram Arcade Node" 2>&1 | Out-Null
  $r2 = netsh advfirewall firewall add rule name="Tangram Arcade Node" dir=in action=allow program="$node" enable=yes profile=any remoteip=localsubnet 2>&1
  W "ADD node program rule: $r2"
} else {
  W "node.exe not found at $node, skipped program rule"
}

# ---- 3. flip Public profiles to Private so the existing TTS 8808 rule works again
foreach ($p in Get-NetConnectionProfile) {
  if ($p.NetworkCategory -ne 'Private') {
    try {
      Set-NetConnectionProfile -InterfaceIndex $p.InterfaceIndex -NetworkCategory Private -ErrorAction Stop
      W "PROFILE $($p.Name): $($p.NetworkCategory) -> Private  OK"
    } catch {
      W "PROFILE $($p.Name): $($p.NetworkCategory) -> Private  FAILED :: $($_.Exception.Message)"
    }
  } else {
    W "PROFILE $($p.Name): already Private"
  }
}

# ---- 4. verify
W "--- rule 5180 ---"
W (netsh advfirewall firewall show rule name="Tangram Arcade 5180" 2>&1 | Out-String)
W "--- profiles now ---"
W (Get-NetConnectionProfile | Select-Object Name, InterfaceAlias, NetworkCategory | Format-Table -AutoSize | Out-String)
W "--- ipv4 ---"
W (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | Select-Object IPAddress, InterfaceAlias | Format-Table -AutoSize | Out-String)
W "--- listening 5180 ---"
W (Get-NetTCPConnection -State Listen -LocalPort 5180 -ErrorAction SilentlyContinue | Select-Object LocalAddress, LocalPort, OwningProcess | Format-Table -AutoSize | Out-String)
W "=== done ==="
