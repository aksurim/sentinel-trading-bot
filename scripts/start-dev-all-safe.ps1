param(
  [int]$BackendPort = 4000,
  [int]$FrontendPort = 3000,
  [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'

function Get-ProjectRoot {
  $scriptDir = $PSScriptRoot
  return (Resolve-Path (Join-Path $scriptDir '..')).Path
}

function Get-PortListeners {
  param([int]$TargetPort)

  return Get-NetTCPConnection -LocalPort $TargetPort -State Listen -ErrorAction SilentlyContinue
}

function Show-PortStatus {
  param([int]$TargetPort)

  $listeners = Get-PortListeners -TargetPort $TargetPort
  if ($listeners) {
    $listeners | Select-Object LocalAddress, LocalPort, OwningProcess, State | Format-Table -AutoSize
  } else {
    Write-Host "Porta $TargetPort livre."
  }
}

function Stop-ListenersByPort {
  param([int]$TargetPort)

  $listeners = Get-PortListeners -TargetPort $TargetPort

  if (-not $listeners) {
    Write-Host "Nenhum processo em LISTEN na porta $TargetPort."
    return
  }

  $processIds = $listeners | Select-Object -ExpandProperty OwningProcess -Unique

  foreach ($processId in $processIds) {
    try {
      $proc = Get-Process -Id $processId -ErrorAction Stop
      Write-Host "Encerrando PID $processId ($($proc.ProcessName)) na porta $TargetPort..."
      Stop-Process -Id $processId -Force -ErrorAction Stop
    }
    catch {
      Write-Warning "Falha ao encerrar PID ${processId}: $($_.Exception.Message)"
    }
  }
}

function Assert-PortFree {
  param([int]$TargetPort)

  $listeners = Get-PortListeners -TargetPort $TargetPort
  if ($listeners) {
    Write-Error "Ainda existe processo em LISTEN na porta $TargetPort. Abortando dev:all:safe."
    exit 1
  }
}

$root = Get-ProjectRoot
$tmpDir = Join-Path $root 'tmp'
$backendOutLog = Join-Path $tmpDir 'devall-backend.out.log'
$backendErrLog = Join-Path $tmpDir 'devall-backend.err.log'
$frontendOutLog = Join-Path $tmpDir 'devall-frontend.out.log'
$frontendErrLog = Join-Path $tmpDir 'devall-frontend.err.log'

Set-Location $root

Write-Host "Projeto: $root"
Write-Host 'Status inicial das portas:'
Show-PortStatus -TargetPort $BackendPort
Show-PortStatus -TargetPort $FrontendPort

if ($CheckOnly) {
  Write-Host 'Modo CheckOnly: nenhuma alteracao aplicada.'
  exit 0
}

Stop-ListenersByPort -TargetPort $BackendPort
Stop-ListenersByPort -TargetPort $FrontendPort
Start-Sleep -Seconds 1

Assert-PortFree -TargetPort $BackendPort
Assert-PortFree -TargetPort $FrontendPort

New-Item -Path $tmpDir -ItemType Directory -Force | Out-Null
Remove-Item $backendOutLog, $backendErrLog, $frontendOutLog, $frontendErrLog -ErrorAction SilentlyContinue

$backendProc = Start-Process -FilePath 'pnpm.cmd' -ArgumentList '--filter', 'backend', 'start:dev' -WorkingDirectory $root -RedirectStandardOutput $backendOutLog -RedirectStandardError $backendErrLog -PassThru
$frontendProc = Start-Process -FilePath 'pnpm.cmd' -ArgumentList '--filter', 'frontend', 'dev' -WorkingDirectory $root -RedirectStandardOutput $frontendOutLog -RedirectStandardError $frontendErrLog -PassThru

Write-Host 'Backend e Frontend iniciados em background.'
Write-Host "Backend PID: $($backendProc.Id) | Log: $backendOutLog"
Write-Host "Frontend PID: $($frontendProc.Id) | Log: $frontendOutLog"
Write-Host 'Use estes comandos para acompanhar logs em tempo real:'
Write-Host "Get-Content -Path '$backendOutLog' -Wait"
Write-Host "Get-Content -Path '$frontendOutLog' -Wait"

