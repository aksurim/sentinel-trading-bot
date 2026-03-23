$ErrorActionPreference = 'Stop'

$root = 'D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot'
$logsDir = Join-Path $root 'tmp'
$backendOutLog = Join-Path $logsDir 'allowance-backend.out.log'
$backendErrLog = Join-Path $logsDir 'allowance-backend.err.log'
$requiredAmount = '1000000' # 1 USDC em base units (6 decimais)

function Get-EnvValue {
  param(
    [string]$Path,
    [string]$Key
  )

  if (-not [System.IO.File]::Exists($Path)) {
    return $null
  }

  foreach ($line in [System.IO.File]::ReadAllLines($Path)) {
    if ($line.StartsWith($Key + '=')) {
      return $line.Substring($Key.Length + 1)
    }
  }

  return $null
}

function Normalize-Address {
  param([string]$Value)

  if ([string]::IsNullOrWhiteSpace($Value)) {
    return ''
  }

  return $Value.Trim().ToLowerInvariant()
}

function Stop-PortProcess {
  param([int]$Port)

  $connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  foreach ($connection in $connections) {
    Stop-Process -Id $connection.OwningProcess -Force -ErrorAction SilentlyContinue
  }
}

function Wait-HttpReady {
  param(
    [string]$Uri,
    [int]$MaxAttempts = 30,
    [int]$DelaySeconds = 1
  )

  for ($attempt = 1; $attempt -le $MaxAttempts; $attempt += 1) {
    try {
      Invoke-WebRequest -Uri $Uri -Method 'GET' -UseBasicParsing -TimeoutSec 5 | Out-Null
      return
    } catch {
      if ($attempt -eq $MaxAttempts) {
        throw "Servico nao respondeu em $Uri apos $MaxAttempts tentativas."
      }

      Start-Sleep -Seconds $DelaySeconds
    }
  }
}

New-Item -Path $logsDir -ItemType Directory -Force | Out-Null
Remove-Item $backendOutLog, $backendErrLog -ErrorAction SilentlyContinue

Set-Location $root

docker compose up -d postgres redis | Out-Null
Stop-PortProcess -Port 4000

$backendProcess = Start-Process -FilePath 'pnpm.cmd' -ArgumentList '--filter', 'backend', 'start' -WorkingDirectory $root -RedirectStandardOutput $backendOutLog -RedirectStandardError $backendErrLog -PassThru

try {
  Wait-HttpReady -Uri 'http://localhost:4000/'

  $envPath = Join-Path $root '.env'
  $username = Get-EnvValue -Path $envPath -Key 'DASHBOARD_USERNAME'
  $password = Get-EnvValue -Path $envPath -Key 'DASHBOARD_PASSWORD'
  $polyPrivateKey = Get-EnvValue -Path $envPath -Key 'POLY_PRIVATE_KEY_1'
  $polyWalletAddress = Normalize-Address (Get-EnvValue -Path $envPath -Key 'POLY_WALLET_ADDRESS_1')
  $polySignerAddress = Normalize-Address (Get-EnvValue -Path $envPath -Key 'POLY_SIGNER_ADDRESS_1')
  $polySignatureTypeRaw = Get-EnvValue -Path $envPath -Key 'POLY_SIGNATURE_TYPE_1'

  if ([string]::IsNullOrWhiteSpace($username) -or [string]::IsNullOrWhiteSpace($password)) {
    throw 'Credenciais DASHBOARD_USERNAME/DASHBOARD_PASSWORD nao encontradas no .env da raiz.'
  }

  if (
    [string]::IsNullOrWhiteSpace($polyPrivateKey) -or
    [string]::IsNullOrWhiteSpace($polyWalletAddress) -or
    [string]::IsNullOrWhiteSpace($polySignerAddress) -or
    [string]::IsNullOrWhiteSpace($polySignatureTypeRaw)
  ) {
    throw 'Variaveis POLY_PRIVATE_KEY_1/POLY_WALLET_ADDRESS_1/POLY_SIGNER_ADDRESS_1/POLY_SIGNATURE_TYPE_1 ausentes no .env.'
  }

  $polySignatureType = 0
  if (-not [int]::TryParse($polySignatureTypeRaw, [ref]$polySignatureType)) {
    throw 'POLY_SIGNATURE_TYPE_1 invalido no .env.'
  }

  $loginBody = @{ username = $username; password = $password } | ConvertTo-Json
  $login = Invoke-RestMethod -Method Post -Uri 'http://localhost:4000/auth/login' -ContentType 'application/json' -Body $loginBody

  if (-not $login.access_token) {
    throw 'Nao foi possivel obter JWT no login do backend.'
  }

  $headers = @{ Authorization = "Bearer $($login.access_token)" }
  $accountsResponse = Invoke-RestMethod -Method Get -Uri 'http://localhost:4000/accounts' -Headers $headers

  $accounts = @()
  if ($accountsResponse -is [System.Array]) {
    $accounts += $accountsResponse
  } elseif ($null -ne $accountsResponse) {
    $accounts += $accountsResponse
  }

  $targetAccount = $null
  foreach ($account in $accounts) {
    $wallet = Normalize-Address ([string]$account.walletAddress)
    $signer = Normalize-Address ([string]$account.signerAddress)
    if ($wallet -eq $polyWalletAddress -and $signer -eq $polySignerAddress) {
      $targetAccount = $account
      break
    }
  }

  if ($null -eq $targetAccount) {
    $createBody = @{
      name = 'Conta Principal ENV'
      walletAddress = $polyWalletAddress
      signerAddress = $polySignerAddress
      signatureType = $polySignatureType
      privateKey = $polyPrivateKey
    } | ConvertTo-Json

    $targetAccount = Invoke-RestMethod -Method Post -Uri 'http://localhost:4000/accounts' -Headers $headers -ContentType 'application/json' -Body $createBody
  }

  $accountId = [string]$targetAccount.id
  if ([string]::IsNullOrWhiteSpace($accountId)) {
    throw 'Conta alvo sem id valido para validar allowance.'
  }

  $readinessBody = @{ side = 'BUY'; requiredAmount = $requiredAmount } | ConvertTo-Json
  $before = Invoke-RestMethod -Method Post -Uri "http://localhost:4000/accounts/$accountId/trading-readiness" -Headers $headers -ContentType 'application/json' -Body $readinessBody

  if ($before.status -eq 'CREDENCIAL_INVALIDA') {
    $beforeReason = [string]$before.reason
    throw "Credencial invalida antes da verificacao: $beforeReason"
  }

  $releaseBody = @{ side = 'BUY'; scope = 'EXATO'; amount = $requiredAmount } | ConvertTo-Json
  $release = Invoke-RestMethod -Method Post -Uri "http://localhost:4000/accounts/$accountId/allowance/release" -Headers $headers -ContentType 'application/json' -Body $releaseBody

  if (-not $release.success) {
    throw 'releaseAllowance nao retornou success=true.'
  }

  if ($release.txHashes -isnot [System.Array]) {
    throw 'releaseAllowance nao retornou txHashes em formato de array.'
  }

  $after = Invoke-RestMethod -Method Post -Uri "http://localhost:4000/accounts/$accountId/trading-readiness" -Headers $headers -ContentType 'application/json' -Body $readinessBody

  if ($after.status -eq 'CREDENCIAL_INVALIDA') {
    $afterReason = [string]$after.reason
    throw "Credencial invalida apos verificacao: $afterReason"
  }

  Write-Output "account_id=$accountId"
  Write-Output "required_amount=$requiredAmount"
  Write-Output "readiness_before_status=$($before.status)"
  Write-Output "readiness_before_balance=$($before.balance)"
  Write-Output "release_success=$($release.success)"
  Write-Output "release_message=$($release.message)"
  Write-Output "release_tx_hashes_count=$($release.txHashes.Count)"
  Write-Output "readiness_after_status=$($after.status)"
  Write-Output "readiness_after_balance=$($after.balance)"
}
finally {
  if ($backendProcess -and -not $backendProcess.HasExited) {
    Stop-Process -Id $backendProcess.Id -Force -ErrorAction SilentlyContinue
  }
}



