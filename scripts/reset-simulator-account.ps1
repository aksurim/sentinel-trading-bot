param(
  [string]$BackendUrl = 'http://localhost:4000',
  [string]$AccountName,
  [switch]$ListOnly
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Get-ErrorBody {
  param([System.Management.Automation.ErrorRecord]$Err)

  $response = $Err.Exception.Response
  if (-not $response) {
    return $Err.Exception.Message
  }

  try {
    $stream = $response.GetResponseStream()
    if (-not $stream) {
      return $Err.Exception.Message
    }
    $reader = New-Object System.IO.StreamReader($stream)
    $body = $reader.ReadToEnd()
    $reader.Close()
    if ([string]::IsNullOrWhiteSpace($body)) {
      return $Err.Exception.Message
    }
    return $body
  } catch {
    return $Err.Exception.Message
  }
}

Write-Host ''
Write-Host '=== Reset de Simulador por Conta ===' -ForegroundColor Cyan
Write-Host "Backend: $BackendUrl" -ForegroundColor DarkCyan
Write-Host ''

$username = Read-Host 'DASHBOARD_USERNAME'
$password = Read-Host 'DASHBOARD_PASSWORD'

if ([string]::IsNullOrWhiteSpace($username) -or [string]::IsNullOrWhiteSpace($password)) {
  Write-Error 'Usuario/senha nao informados.'
}

$loginBody = @{
  username = $username
  password = $password
} | ConvertTo-Json

try {
  $login = Invoke-RestMethod -Method Post -Uri "$BackendUrl/auth/login" -ContentType 'application/json' -Body $loginBody
} catch {
  $message = Get-ErrorBody -Err $_
  Write-Error "Falha no login: $message"
}

if (-not $login.access_token) {
  Write-Error 'Login nao retornou access_token.'
}

$headers = @{ Authorization = "Bearer $($login.access_token)" }

try {
  $accounts = Invoke-RestMethod -Method Get -Uri "$BackendUrl/accounts" -Headers $headers
} catch {
  $message = Get-ErrorBody -Err $_
  Write-Error "Falha ao listar contas: $message"
}

if (-not $accounts -or $accounts.Count -eq 0) {
  Write-Host 'Nenhuma conta cadastrada encontrada.' -ForegroundColor Yellow
  exit 0
}

Write-Host 'Contas encontradas:' -ForegroundColor Cyan
$accounts | Sort-Object name | Format-Table id, name, walletAddress, signatureType, isActive

if ($ListOnly) {
  Write-Host 'ListOnly ativo: nenhuma acao de reset foi executada.' -ForegroundColor Yellow
  exit 0
}

if ([string]::IsNullOrWhiteSpace($AccountName)) {
  $AccountName = Read-Host 'Nome exato da conta para reset'
}

if ([string]::IsNullOrWhiteSpace($AccountName)) {
  Write-Error 'Nome da conta nao informado.'
}

$matches = @($accounts | Where-Object { $_.name -ieq $AccountName })
if ($matches.Count -eq 0) {
  Write-Host "Conta '$AccountName' nao encontrada por nome exato." -ForegroundColor Yellow
  $contains = @($accounts | Where-Object { $_.name -like "*$AccountName*" })
  if ($contains.Count -gt 0) {
    Write-Host 'Sugestoes proximas:' -ForegroundColor Yellow
    $contains | Format-Table id, name, walletAddress, signatureType, isActive
  }
  exit 1
}

$target = $matches[0]
if ($matches.Count -gt 1) {
  Write-Host 'Mais de uma conta com mesmo nome. Selecione pelo numero:' -ForegroundColor Yellow
  for ($i = 0; $i -lt $matches.Count; $i++) {
    Write-Host "[$i] $($matches[$i].id) | $($matches[$i].name) | $($matches[$i].walletAddress)"
  }
  $choice = Read-Host 'Indice'
  $choiceInt = 0
  if (-not [int]::TryParse($choice, [ref]$choiceInt) -or $choiceInt -lt 0 -or $choiceInt -ge $matches.Count) {
    Write-Error 'Indice invalido.'
  }
  $target = $matches[$choiceInt]
}

Write-Host ''
Write-Host 'Conta selecionada para reset:' -ForegroundColor Cyan
Write-Host "id: $($target.id)"
Write-Host "name: $($target.name)"
Write-Host "wallet: $($target.walletAddress)"
Write-Host ''

$confirm = Read-Host "Digite RESET para confirmar reset da simulacao da conta '$($target.name)'"
if ($confirm -cne 'RESET') {
  Write-Host 'Operacao cancelada pelo operador.' -ForegroundColor Yellow
  exit 0
}

try {
  $result = Invoke-RestMethod -Method Post -Uri "$BackendUrl/simulator/$($target.id)/reset?confirm=true" -Headers $headers
} catch {
  $message = Get-ErrorBody -Err $_
  Write-Error "Falha ao resetar simulador: $message"
}

Write-Host ''
Write-Host 'Reset concluido com sucesso.' -ForegroundColor Green
$result | ConvertTo-Json -Depth 5
