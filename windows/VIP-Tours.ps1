#Requires -Version 5.1
param(
  [ValidateSet('Start','Stop','Access','Check','Local','StopLocal')][string]$Action = 'Start',
  [ValidateRange(1024,65535)][int]$Port = 8091,
  [string]$LanIP
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$ruleName = 'VipTours-Demo-LocalNetwork'
$env:VIPTOURS_LAN_PORT = [string]$Port
$composeArgs = @('compose','-p','viptours-lan','-f','compose.demo.yaml')
function Invoke-VipDocker {
    & docker.exe @args
    if ($LASTEXITCODE -ne 0) { throw 'Ошибка Docker. Проверьте Docker Desktop, режим Linux containers и доступность порта.' }
}
function Start-VipDemo {
    if (Test-Path -LiteralPath 'viptours-image.tar') {
        Invoke-VipDocker load -i viptours-image.tar
    } elseif (Test-Path -LiteralPath 'Dockerfile') {
        Invoke-VipDocker @composeArgs build
    } else { throw 'Распакуйте архив полностью. Не найден образ viptours-image.tar.' }
    Invoke-VipDocker @composeArgs up -d --no-build --pull never --wait --wait-timeout 180
}
function Clear-VipRule {
    $oldRule = Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue
    if ($oldRule) { $oldRule | Remove-NetFirewallRule }
}
function Get-VipNetworks {
    $physical = @(Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' } | Select-Object -ExpandProperty ifIndex)
    foreach ($profile in Get-NetConnectionProfile) {
        if ($profile.InterfaceIndex -notin $physical) { continue }
        foreach ($addr in Get-NetIPAddress -InterfaceIndex $profile.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue) {
            if ($addr.AddressState -ne 'Preferred' -or $addr.SkipAsSource) { continue }
            if ($addr.IPAddress -notmatch '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)') { continue }
            [pscustomobject]@{
                IP = $addr.IPAddress
                Adapter = $profile.InterfaceAlias
                Profile = [string]$profile.NetworkCategory
            }
        }
    }
}
try {
    if ($Action -in 'Start','Stop') {
        $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
        if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
            throw 'Нажмите на файл правой кнопкой мыши и выберите «Запуск от имени администратора».'
        }
    }
    if ($Action -in 'Stop','StopLocal') {
        if ($Action -eq 'Stop') { Clear-VipRule }
        Invoke-VipDocker @composeArgs stop
        Write-Host 'Стенд остановлен. Данные сохранены.'
        exit 0
    }
    if (-not (Get-Command docker.exe -ErrorAction SilentlyContinue)) { throw 'Установите и запустите Docker Desktop.' }
    $platform = Invoke-VipDocker info --format '{{.OSType}}'
    if ($platform -ne 'linux') { throw 'В Docker Desktop выберите Switch to Linux containers.' }
    if ($Action -eq 'Access') {
        Invoke-VipDocker @composeArgs exec -T viptours node docker/access.mjs
        exit 0
    }
    if ($Action -eq 'Local') {
        Start-VipDemo
        Write-Host 'Сайт   http://localhost:8090/' -ForegroundColor Green
        Write-Host 'CRM    http://localhost:8090/admin/crm'
        Write-Host 'Окно можно закрыть. Оставьте Docker Desktop запущенным.'

        exit 0
    }
    $networks = @(Get-VipNetworks)
    if ($Action -eq 'Check') {
        $networks | Format-Table -AutoSize
        Write-Host 'Проверка завершена. Настройки не изменялись.'
        exit 0
    }
    $trusted = @($networks | Where-Object { $_.Profile -in 'Private','DomainAuthenticated' -and (-not $LanIP -or $_.IP -eq $LanIP) })
    if ($trusted.Count -eq 0) {
        $networks | Format-Table -AutoSize
        throw 'Нет подходящей частной или доменной сети. Проверьте профиль офисной сети в параметрах Windows. Подробнее в инструкции.'
    }
    $number = 1
    if ($trusted.Count -gt 1) {
        for ($i=0; $i -lt $trusted.Count; $i++) {
            Write-Host ("{0}. {1}  {2}" -f ($i+1),$trusted[$i].Adapter,$trusted[$i].IP)
        }
        $number = [int](Read-Host 'Введите номер сети заказчика')
        if ($number -lt 1 -or $number -gt $trusted.Count) { throw 'Нет такой сети.' }
    }
    $selected = $trusted[$number-1]
    $env:VIPTOURS_LAN_IP = $selected.IP
    if ($Port -eq 8090) { throw 'Порт 8090 зарезервирован для localhost.' }
    $composeArgs += @('-f','compose.lan.yaml')
    $link = 'http://{0}:{1}/' -f $selected.IP,$Port
    Write-Host 'Демонстрационный режим HTTP. Используйте только вымышленные данные и отдельные тестовые пароли.'
    Start-VipDemo
    try {
        $probe = [Net.HttpWebRequest]::Create($link + 'healthz')
        $probe.Proxy = $null
        $probe.Timeout = 15000
        $answer = $probe.GetResponse()
        try {
            if ([int]$answer.StatusCode -ne 200) { throw 'Сайт не готов.' }
        } finally { $answer.Close() }
        Clear-VipRule
        New-NetFirewallRule -Name $ruleName -DisplayName 'VIP TOURS LAN demo' -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -LocalAddress $selected.IP -InterfaceAlias $selected.Adapter -RemoteAddress LocalSubnet -Profile Private,Domain -EdgeTraversalPolicy Block | Out-Null
    } catch {
        Invoke-VipDocker @composeArgs stop
        throw
    }
    Set-Content -LiteralPath 'LINK.txt' -Value $link -Encoding ASCII
    Write-Host ''
    Write-Host 'На сервере   http://localhost:8090/'
    Write-Host 'Ссылка для компьютеров в офисе' -ForegroundColor Green
    Write-Host $link -ForegroundColor Green
    Write-Host "CRM  ${link}admin/crm"
    Write-Host "Агентства  ${link}agents/login"
    Write-Host 'Ссылка записана в LINK.txt. Окно можно закрыть. Не выключайте Docker Desktop и сервер.'
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
