# opi-find.ps1 — 香橙派 IP 自动定位工具
# 用途：手机热点重开后板子 IP 变了，跑本脚本自动找到板子并更新 SSH config
# 用法：右键"使用 PowerShell 运行"，或终端执行 .\opi-find.ps1
# 原理：并发扫描当前网段所有主机的 22 端口，找到能免密 SSH 登录且主机名为
#       orangepi4-lts 的设备，写入 %USERPROFILE%\.ssh\config

$ErrorActionPreference = 'SilentlyContinue'

# 1. 拿本机所有网段（电脑可能同时连多个网络，全部扫描）
$myIps = Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.IPAddress -notlike '100.*' } |
    Select-Object -ExpandProperty IPAddress
if (-not $myIps) { Write-Host '本机没有 IPv4 地址，先连上网再跑' -ForegroundColor Red; exit 1 }
$prefixes = $myIps | ForEach-Object { $_.Split('.')[0..2] -join '.' } | Select-Object -Unique
Write-Host "扫描网段：$($prefixes -join ', ')（约 20 秒）..." -ForegroundColor Cyan

# 2. 并发探测所有网段的 22 端口
$tasks = @()
foreach ($prefix in $prefixes) {
    1..254 | ForEach-Object {
        $ip = "$prefix.$_"
        if ($myIps -notcontains $ip) {
            $c = New-Object Net.Sockets.TcpClient
            $tasks += [PSCustomObject]@{
                IP   = $ip
                Task = $c.BeginConnect($ip, 22, $null, $null)
                Cli  = $c
            }
        }
    }
}
$found = @()
foreach ($t in $tasks) {
    if ($t.Task.AsyncWaitHandle.WaitOne(1200) -and $t.Cli.Connected) { $found += $t.IP }
    $t.Cli.Close()
}
Write-Host "开放 22 端口的设备：$($found -join ', ')"

# 3. 逐个验证是否为香橙派（读主机名）
$target = $null
foreach ($ip in $found) {
    $hostname = ssh -o BatchMode=yes -o ConnectTimeout=5 -o StrictHostKeyChecking=accept-new "orangepi@$ip" 'hostname' 2>$null
    if ($hostname -match 'orangepi') { $target = $ip; Write-Host "确认香橙派：$ip (hostname=$hostname)" -ForegroundColor Green; break }
    else { Write-Host "$ip 不是香橙派（hostname=$hostname），跳过" -ForegroundColor DarkGray }
}

if (-not $target) {
    Write-Host '没找到香橙派！检查：板子开机了吗？连上热点了吗？' -ForegroundColor Red
    Write-Host '也可以打开手机 个人热点->已连接设备 找 orangepi4-lts 的 IP 手动改配置' -ForegroundColor Yellow
    exit 1
}

# 4. 更新 SSH config
$config = @"
Host OrangePi4LTS
  HostName $target
  User orangepi
"@
Set-Content -Path "$env:USERPROFILE\.ssh\config" -Value $config -Encoding ASCII
Write-Host "SSH config 已更新：OrangePi4LTS -> $target" -ForegroundColor Green
Write-Host '现在 VS Code 直接连 OrangePi4LTS 即可（免密已配好）'
