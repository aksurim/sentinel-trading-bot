param(
  [string]$OutputPath
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

if (-not $OutputPath -or $OutputPath.Trim().Length -eq 0) {
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $OutputPath = Join-Path $projectRoot "tmp\claude-context-$stamp.log"
}

$logDir = Split-Path -Parent $OutputPath
if (-not (Test-Path $logDir)) {
  New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

Set-Location $projectRoot

"" | Set-Content -Path $OutputPath -Encoding UTF8

function Add-Section {
  param([string]$Title)
  Add-Content -Path $OutputPath -Value "`n============================================================"
  Add-Content -Path $OutputPath -Value $Title
  Add-Content -Path $OutputPath -Value "============================================================"
}

function Add-Text {
  param([string]$Text)
  Add-Content -Path $OutputPath -Value $Text
}

function Invoke-CapturedCommand {
  param(
    [string]$Title,
    [scriptblock]$Command
  )

  Add-Section $Title
  try {
    $result = & $Command 2>&1 | Out-String
    if ([string]::IsNullOrWhiteSpace($result)) {
      Add-Text "(sem saida)"
    } else {
      Add-Text $result.TrimEnd()
    }
  } catch {
    Add-Text ("ERRO: " + $_.Exception.Message)
  }
}

Add-Section "CLAUDE CONTEXT LOG - SENTINEL TRADING BOT"
Add-Text ("Gerado em: " + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss K'))
Add-Text ("Projeto: " + $projectRoot)
Add-Text ("Host: " + $env:COMPUTERNAME)
Add-Text ("Usuario: " + $env:USERNAME)

Invoke-CapturedCommand -Title "GIT STATUS" -Command { git --no-pager status --short }
Invoke-CapturedCommand -Title "GIT BRANCH E COMMIT" -Command {
  "Branch: $(git --no-pager rev-parse --abbrev-ref HEAD)"
  "Commit: $(git --no-pager rev-parse HEAD)"
}

Invoke-CapturedCommand -Title "VERSOES DE RUNTIME" -Command {
  "Node: $(& node -v)"
  "pnpm: $(& pnpm -v)"
  "Docker: $(& docker --version)"
}

Invoke-CapturedCommand -Title "DOCKER COMPOSE STATUS" -Command { docker compose ps }
Invoke-CapturedCommand -Title "PORTAS 3000/4000/5432/6379" -Command {
  Get-NetTCPConnection -State Listen -LocalPort 3000,4000,5432,6379 |
    Select-Object LocalAddress,LocalPort,State,OwningProcess |
    Format-Table -AutoSize
}

Invoke-CapturedCommand -Title "POSTGRES - ESTATISTICAS DE TABELAS" -Command {
  docker exec sentinel_postgres psql -U sentinel -d sentinel_db -c "SELECT relname, n_live_tup::bigint AS approx_rows FROM pg_stat_user_tables WHERE schemaname='public' ORDER BY relname;"
}

Invoke-CapturedCommand -Title "REDIS - CHAVES CRITICAS" -Command {
  $keys = @(
    'btc:price:live',
    'btc:bid:live',
    'btc:ask:live',
    'btc:candles:1m',
    'btc:rsi:7',
    'btc:ema:3',
    'btc:ema:8',
    'lag:current',
    'lag:stats',
    'lag:viable',
    'lag:history',
    'oracle:estimated_price',
    'oracle:update_probability'
  )

  foreach ($key in $keys) {
    $value = docker exec sentinel_redis redis-cli GET $key 2>&1 | Out-String
    $ttl = docker exec sentinel_redis redis-cli TTL $key 2>&1 | Out-String
    "[$key]"
    "TTL: $($ttl.Trim())"
    "VALOR: $($value.Trim())"
    ""
  }
}

Add-Section "RESUMO DE LOGS BACKEND (ULTIMAS 120 LINHAS)"
$backendLogFiles = @(
  "tmp\devall-backend.out.log",
  "tmp\devall-backend.err.log",
  "tmp\polystream-check.log",
  "tmp\ws-fix-check.log"
)

foreach ($file in $backendLogFiles) {
  if (Test-Path $file) {
    Add-Text ("`n--- " + $file + " ---")
    try {
      Get-Content -Path $file -Tail 120 | Add-Content -Path $OutputPath
    } catch {
      Add-Text ("ERRO lendo " + $file + ": " + $_.Exception.Message)
    }
  }
}

Add-Section "RESUMO DE LOGS FRONTEND (ULTIMAS 120 LINHAS)"
$frontendLogFiles = @(
  "tmp\devall-frontend.out.log",
  "tmp\devall-frontend.err.log"
)

foreach ($file in $frontendLogFiles) {
  if (Test-Path $file) {
    Add-Text ("`n--- " + $file + " ---")
    try {
      Get-Content -Path $file -Tail 120 | Add-Content -Path $OutputPath
    } catch {
      Add-Text ("ERRO lendo " + $file + ": " + $_.Exception.Message)
    }
  }
}

Add-Section "EVENTOS-CHAVE EXTRAIDOS DO BACKEND"
if (Test-Path "tmp\devall-backend.out.log") {
  $patterns = @(
    'Mercado BTC 5m sincronizado',
    'Subscricao enviada para',
    'Heartbeat enviado',
    'Oracle atualizado',
    'signal:new',
    'signal:executed',
    'DRY_RUN',
    'would execute',
    'orderbook',
    'ROLLING OVER',
    'WARN',
    'ERROR'
  )

  foreach ($pattern in $patterns) {
    Add-Text ("`n[PATTERN] " + $pattern)
    try {
      $matches = Select-String -Path "tmp\devall-backend.out.log" -Pattern $pattern
      if ($null -eq $matches -or $matches.Count -eq 0) {
        Add-Text "(sem ocorrencias)"
      } else {
        $matches | Select-Object -Last 20 | ForEach-Object { Add-Text $_.Line }
      }
    } catch {
      Add-Text ("ERRO ao buscar pattern: " + $_.Exception.Message)
    }
  }
} else {
  Add-Text "Arquivo tmp\\devall-backend.out.log nao encontrado."
}

Add-Section "NOTA DE SEGURANCA"
Add-Text "Este log foi gerado para analise tecnica. Nao incluir segredos manualmente."
Add-Text "Se houver qualquer credencial em logs antigos, rotacionar antes de compartilhar externamente."

Add-Section "FINAL"
Add-Text ("Arquivo gerado: " + $OutputPath)

Write-Host "Log de contexto para Claude gerado em: $OutputPath" -ForegroundColor Green

