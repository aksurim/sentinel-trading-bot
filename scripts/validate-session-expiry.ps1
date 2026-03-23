$ErrorActionPreference = 'Stop'

$root = 'D:\Aksurim_Software\projeto_novo_vortex\sentinel_trading_bot'
$logsDir = Join-Path $root 'tmp'
$backendOutLog = Join-Path $logsDir 'session-exp-backend.out.log'
$backendErrLog = Join-Path $logsDir 'session-exp-backend.err.log'
$frontendOutLog = Join-Path $logsDir 'session-exp-frontend.out.log'
$frontendErrLog = Join-Path $logsDir 'session-exp-frontend.err.log'
$originalAuthTrustHost = $env:AUTH_TRUST_HOST
$originalSessionMaxAge = $env:NEXTAUTH_SESSION_MAX_AGE_SECONDS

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

function Invoke-RequestStatus {
  param(
    [string]$Uri,
    [string]$Method = 'GET',
    [Microsoft.PowerShell.Commands.WebRequestSession]$Session = $null,
    [object]$Body = $null,
    [string]$ContentType = 'application/json'
  )

  try {
    $params = @{
      Uri = $Uri
      Method = $Method
      TimeoutSec = 15
      MaximumRedirection = 5
      UseBasicParsing = $true
    }

    if ($null -ne $Session) {
      $params.WebSession = $Session
    }

    if ($null -ne $Body) {
      $params.Body = $Body
      $params.ContentType = $ContentType
    }

    $response = Invoke-WebRequest @params

    return [pscustomobject]@{
      Status = [int]$response.StatusCode
      Location = $response.Headers['Location']
      FinalUri = $response.BaseResponse.ResponseUri.AbsoluteUri
    }
  } catch {
    if ($null -ne $_.Exception.Response) {
      $response = $_.Exception.Response
      return [pscustomobject]@{
        Status = [int]$response.StatusCode
        Location = $response.Headers['Location']
        FinalUri = $response.ResponseUri.AbsoluteUri
      }
    }

    throw
  }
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
    [int]$MaxAttempts = 20,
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

function Wait-PortReady {
  param(
    [int]$Port,
    [int]$MaxAttempts = 30,
    [int]$DelaySeconds = 1
  )

  for ($attempt = 1; $attempt -le $MaxAttempts; $attempt += 1) {
    $listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) {
      return
    }

    if ($attempt -eq $MaxAttempts) {
      throw "Servico nao abriu a porta $Port apos $MaxAttempts tentativas."
    }

    Start-Sleep -Seconds $DelaySeconds
  }
}

function Show-LogTail {
  param(
    [string]$Path,
    [string]$Title,
    [int]$Lines = 40
  )

  Write-Output "===== $Title ====="
  if (Test-Path $Path) {
    Get-Content -Path $Path -Tail $Lines
  } else {
    Write-Output '(arquivo de log nao encontrado)'
  }
}

Stop-PortProcess -Port 3000
Stop-PortProcess -Port 4000

New-Item -Path $logsDir -ItemType Directory -Force | Out-Null
Remove-Item $backendOutLog, $backendErrLog, $frontendOutLog, $frontendErrLog -ErrorAction SilentlyContinue

$env:AUTH_TRUST_HOST = 'true'
$env:NEXTAUTH_SESSION_MAX_AGE_SECONDS = '30'

pnpm --filter frontend build | Out-Null

$backendProcess = Start-Process -FilePath 'pnpm.cmd' -ArgumentList '--filter', 'backend', 'start' -WorkingDirectory $root -RedirectStandardOutput $backendOutLog -RedirectStandardError $backendErrLog -PassThru
$frontendProcess = Start-Process -FilePath 'pnpm.cmd' -ArgumentList '--filter', 'frontend', 'start' -WorkingDirectory $root -RedirectStandardOutput $frontendOutLog -RedirectStandardError $frontendErrLog -PassThru

try {
  Wait-PortReady -Port 4000
  Wait-HttpReady -Uri 'http://localhost:4000/'
  Wait-PortReady -Port 3000
  Wait-HttpReady -Uri 'http://localhost:3000/login'

  $backendBefore = Invoke-RequestStatus -Uri 'http://localhost:4000/'

  $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $csrf = Invoke-RestMethod -Uri 'http://localhost:3000/api/auth/csrf' -WebSession $session -TimeoutSec 15

  $envPath = Join-Path $root '.env'
  $username = Get-EnvValue -Path $envPath -Key 'DASHBOARD_USERNAME'
  $password = Get-EnvValue -Path $envPath -Key 'DASHBOARD_PASSWORD'

  if ([string]::IsNullOrWhiteSpace($username) -or [string]::IsNullOrWhiteSpace($password)) {
    throw 'Credenciais DASHBOARD_USERNAME/DASHBOARD_PASSWORD nao encontradas no .env da raiz.'
  }

  $loginBody = @{
    csrfToken = $csrf.csrfToken
    username = $username
    password = $password
    callbackUrl = 'http://localhost:3000/dashboard'
    json = 'true'
  }

  $login = Invoke-RequestStatus -Uri 'http://localhost:3000/api/auth/callback/credentials' -Method 'POST' -Session $session -Body $loginBody -ContentType 'application/x-www-form-urlencoded'
  $sessionBefore = Invoke-RestMethod -Uri 'http://localhost:3000/api/auth/session' -WebSession $session -TimeoutSec 15

  Start-Sleep -Seconds 31

  $backendAfter = Invoke-RequestStatus -Uri 'http://localhost:4000/'
  $sessionAfter = Invoke-RestMethod -Uri 'http://localhost:3000/api/auth/session' -WebSession $session -TimeoutSec 15
  $dashboardAfter = Invoke-RequestStatus -Uri 'http://localhost:3000/dashboard' -Session $session

  $sessionBeforeAuthenticated = $false
  if ($null -ne $sessionBefore -and $null -ne $sessionBefore.user) {
    $sessionBeforeAuthenticated = $true
  }

  $sessionAfterAuthenticated = $false
  if ($null -ne $sessionAfter -and $null -ne $sessionAfter.user) {
    $sessionAfterAuthenticated = $true
  }

  $dashboardRedirectedToLogin = $false
  if ($null -ne $dashboardAfter.FinalUri -and $dashboardAfter.FinalUri.Contains('/login')) {
    $dashboardRedirectedToLogin = $true
  }

  Write-Output "backend_before=$($backendBefore.Status)"
  Write-Output "login_status=$($login.Status)"
  Write-Output "session_before_authenticated=$sessionBeforeAuthenticated"
  Write-Output "backend_after=$($backendAfter.Status)"
  Write-Output "session_after_authenticated=$sessionAfterAuthenticated"
  Write-Output "dashboard_after_status=$($dashboardAfter.Status)"
  Write-Output "dashboard_after_final_uri=$($dashboardAfter.FinalUri)"
  Write-Output "dashboard_redirected_to_login=$dashboardRedirectedToLogin"
  Write-Output "dashboard_after_location=$($dashboardAfter.Location)"
}
catch {
  Show-LogTail -Path $backendOutLog -Title 'Backend STDOUT'
  Show-LogTail -Path $backendErrLog -Title 'Backend STDERR'
  Show-LogTail -Path $frontendOutLog -Title 'Frontend STDOUT'
  Show-LogTail -Path $frontendErrLog -Title 'Frontend STDERR'
  throw
}
finally {
  if ($null -eq $originalAuthTrustHost) {
    Remove-Item Env:AUTH_TRUST_HOST -ErrorAction SilentlyContinue
  } else {
    $env:AUTH_TRUST_HOST = $originalAuthTrustHost
  }

  if ($null -eq $originalSessionMaxAge) {
    Remove-Item Env:NEXTAUTH_SESSION_MAX_AGE_SECONDS -ErrorAction SilentlyContinue
  } else {
    $env:NEXTAUTH_SESSION_MAX_AGE_SECONDS = $originalSessionMaxAge
  }

  if ($backendProcess -and -not $backendProcess.HasExited) {
    Stop-Process -Id $backendProcess.Id -Force -ErrorAction SilentlyContinue
  }

  if ($frontendProcess -and -not $frontendProcess.HasExited) {
    Stop-Process -Id $frontendProcess.Id -Force -ErrorAction SilentlyContinue
  }
}



