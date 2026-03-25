param(
  [int]$Port = 4000,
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

$root = Get-ProjectRoot
Set-Location $root

Write-Host "Projeto: $root"

$listenersBefore = Get-PortListeners -TargetPort $Port
if ($listenersBefore) {
  $listenersBefore | Select-Object LocalAddress, LocalPort, OwningProcess, State | Format-Table -AutoSize
} else {
  Write-Host "Porta $Port livre."
}

if ($CheckOnly) {
  Write-Host 'Modo CheckOnly: nenhuma alteracao aplicada.'
  exit 0
}

Stop-ListenersByPort -TargetPort $Port
Start-Sleep -Seconds 1

$listenersAfter = Get-PortListeners -TargetPort $Port
if ($listenersAfter) {
  Write-Error "Ainda existe processo em LISTEN na porta $Port. Abortando start:dev."
  exit 1
}

Write-Host "Porta $Port liberada. Iniciando backend em modo dev..."
& pnpm --filter backend start:dev
exit $LASTEXITCODE

