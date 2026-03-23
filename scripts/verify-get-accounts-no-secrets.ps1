$ErrorActionPreference = 'Stop'

$root = 'D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot'
Set-Location $root

docker compose up -d postgres redis | Out-Null

$listener = Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($listener) {
  Stop-Process -Id $listener.OwningProcess -Force -ErrorAction SilentlyContinue
}

$backend = Start-Process -FilePath 'pnpm.cmd' -ArgumentList '--filter', 'backend', 'start' -WorkingDirectory $root -PassThru

try {
  for ($i = 1; $i -le 30; $i += 1) {
    try {
      Invoke-WebRequest -Uri 'http://localhost:4000/' -UseBasicParsing -TimeoutSec 2 | Out-Null
      break
    } catch {
      if ($i -eq 30) {
        throw 'Backend nao respondeu na porta 4000.'
      }

      Start-Sleep -Seconds 1
    }
  }

  $envPath = Join-Path $root '.env'
  $username = ''
  $password = ''

  foreach ($line in [System.IO.File]::ReadAllLines($envPath)) {
    if ($line.StartsWith('DASHBOARD_USERNAME=')) {
      $username = $line.Substring('DASHBOARD_USERNAME='.Length)
    }

    if ($line.StartsWith('DASHBOARD_PASSWORD=')) {
      $password = $line.Substring('DASHBOARD_PASSWORD='.Length)
    }
  }

  if ([string]::IsNullOrWhiteSpace($username) -or [string]::IsNullOrWhiteSpace($password)) {
    throw 'Credenciais de dashboard nao encontradas no .env.'
  }

  $loginBody = @{ username = $username; password = $password } | ConvertTo-Json
  $loginResp = Invoke-RestMethod -Method Post -Uri 'http://localhost:4000/auth/login' -ContentType 'application/json' -Body $loginBody

  if (-not $loginResp.access_token) {
    throw 'Nao foi possivel obter access_token.'
  }

  $headers = @{ Authorization = "Bearer $($loginResp.access_token)" }
  $accountsResponse = Invoke-RestMethod -Method Get -Uri 'http://localhost:4000/accounts' -Headers $headers

  $accounts = @()
  if ($accountsResponse -is [System.Array]) {
    $accounts += $accountsResponse
  } elseif ($null -ne $accountsResponse) {
    $accounts += $accountsResponse
  }

  $sensitiveFields = @('privateKey', 'encryptedKey', 'apiKey', 'secret', 'passphrase', 'mnemonic', 'seed')
  $hasSensitiveFields = $false

  foreach ($account in $accounts) {
    foreach ($field in $sensitiveFields) {
      if ($null -ne $account.$field) {
        $hasSensitiveFields = $true
      }
    }
  }

  $firstItemKeys = ''
  if ($accounts.Count -gt 0) {
    $keys = @()
    foreach ($property in $accounts[0].PSObject.Properties) {
      $keys += $property.Name
    }

    $firstItemKeys = [string]::Join(',', $keys)
  }

  Write-Output "accounts_count=$($accounts.Count)"
  Write-Output "has_sensitive_fields=$hasSensitiveFields"
  Write-Output "first_item_keys=$firstItemKeys"
} finally {
  if ($backend -and -not $backend.HasExited) {
    Stop-Process -Id $backend.Id -Force -ErrorAction SilentlyContinue
  }
}


