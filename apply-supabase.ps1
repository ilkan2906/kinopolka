# Применяет миграции v2/v3/v9 и настраивает подтверждение почты в Supabase.
#
# Нужен файл .env.supabase:
#   SUPABASE_ACCESS_TOKEN=sbp_...
#
# Запуск: powershell -ExecutionPolicy Bypass -File .\apply-supabase.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ref = "hxlcnmmeuxbycqunpvez"

$envFile = Join-Path $root ".env.supabase"
if (-not (Test-Path $envFile)) {
  Write-Host "Нет .env.supabase с SUPABASE_ACCESS_TOKEN" -ForegroundColor Yellow
  exit 1
}

$token = ""
foreach ($line in [System.IO.File]::ReadAllLines($envFile)) {
  $trimmed = $line.Trim()
  if ($trimmed -match '^SUPABASE_ACCESS_TOKEN=(.*)$') {
    $token = $Matches[1].Trim().Trim('"')
  }
}
if (-not $token) {
  Write-Host "SUPABASE_ACCESS_TOKEN пустой — вставьте токен в .env.supabase" -ForegroundColor Yellow
  exit 1
}

$headers = @{ Authorization = "Bearer $token" }

function Invoke-SupabaseApi {
  param(
    [string]$Method,
    [string]$Path,
    $Body
  )
  $params = @{
    Method  = $Method
    Uri     = "https://api.supabase.com/v1/projects/$ref$Path"
    Headers = $headers
  }
  if ($null -ne $Body) {
    $params.ContentType = "application/json"
    $params.Body = ($Body | ConvertTo-Json -Depth 10 -Compress)
  }
  Invoke-RestMethod @params
}

Write-Host "[1/4] Миграция v2" -ForegroundColor Cyan
$sql2 = [System.IO.File]::ReadAllText((Join-Path $root "supabase\migration-v2.sql"))
Invoke-SupabaseApi -Method Post -Path "/database/query" -Body @{ query = $sql2 } | Out-Null
Write-Host "      ok"

Write-Host "[2/4] Миграция v3" -ForegroundColor Cyan
$sql3 = [System.IO.File]::ReadAllText((Join-Path $root "supabase\migration-v3.sql"))
Invoke-SupabaseApi -Method Post -Path "/database/query" -Body @{ query = $sql3 } | Out-Null
Write-Host "      ok"

Write-Host "[3/4] Миграция v9 (теги)" -ForegroundColor Cyan
$sql9 = [System.IO.File]::ReadAllText((Join-Path $root "supabase\migration-v9.sql"))
Invoke-SupabaseApi -Method Post -Path "/database/query" -Body @{ query = $sql9 } | Out-Null
Write-Host "      ok"

Write-Host "[4/4] Подтверждение почты кодом" -ForegroundColor Cyan
$auth = Invoke-SupabaseApi -Method Get -Path "/config/auth"

$allowed = @()
if ($auth.uri_allow_list) {
  $allowed = $auth.uri_allow_list -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ }
}
foreach ($url in @("https://kinopolka.netlify.app/**", "http://localhost:3000/**")) {
  if ($allowed -notcontains $url) { $allowed += $url }
}

$template = @'
<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1a1a1a">
  <h2 style="margin:0 0 12px">Подтвердите почту</h2>
  <p style="margin:0 0 8px">Ваш код для входа в «КиноПолку»:</p>
  <p style="font-size:30px;font-weight:bold;letter-spacing:8px;margin:16px 0">{{ .Token }}</p>
  <p style="margin:0 0 16px">Введите его на сайте. Код действует ограниченное время.</p>
  <p style="margin:0 0 8px">Или подтвердите почту по ссылке:</p>
  <p style="margin:0"><a href="{{ .ConfirmationURL }}">Подтвердить почту</a></p>
</div>
'@

$siteUrl = $auth.site_url
if (-not $siteUrl) { $siteUrl = "https://kinopolka.netlify.app" }

$patch = @{
  mailer_autoconfirm                     = $false
  mailer_subjects_confirmation           = "Подтверждение почты — КиноПолка"
  mailer_templates_confirmation_content  = $template
  site_url                               = $siteUrl
  uri_allow_list                         = ($allowed -join ",")
}
Invoke-SupabaseApi -Method Patch -Path "/config/auth" -Body $patch | Out-Null
Write-Host "      Confirm email включён, шаблон с {{ .Token }} записан"

Write-Host ""
Write-Host "Проверка схемы:" -ForegroundColor Cyan
$check = @{
  read_only = $true
  query = @"
select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'movies' and column_name in ('directors','actors','age_rating','recommended','tmdb_id'))
    or (table_name = 'lists' and column_name = 'kind')
    or (table_name = 'list_members' and column_name = 'can_edit')
    or (table_name = 'profiles' and column_name = 'email')
    or (table_name = 'sheet_grants' and column_name = 'hidden')
  )
order by table_name, column_name;
"@
}
$rows = Invoke-SupabaseApi -Method Post -Path "/database/query" -Body $check
$rows | Format-Table -AutoSize

Write-Host "Готово." -ForegroundColor Green
