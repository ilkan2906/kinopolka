# Деплой «КиноПолки» на Cloudflare Workers (OpenNext).
#
# Нужен файл .env.cloudflare рядом с этим скриптом:
#   CLOUDFLARE_API_TOKEN=...
#   CLOUDFLARE_ACCOUNT_ID=...
#
# Запуск:  powershell -ExecutionPolicy Bypass -File .\deploy-cloudflare.ps1

$ErrorActionPreference = "Stop"

$env:Path = "C:\Program Files\nodejs;$env:Path"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$envFile = Join-Path $root ".env.cloudflare"
if (-not (Test-Path $envFile)) {
  Write-Host "Нет файла .env.cloudflare" -ForegroundColor Yellow
  Write-Host "Создайте его с двумя строками: CLOUDFLARE_API_TOKEN=... и CLOUDFLARE_ACCOUNT_ID=..." -ForegroundColor Yellow
  exit 1
}

foreach ($line in [System.IO.File]::ReadAllLines($envFile)) {
  $trimmed = $line.Trim()
  if (-not $trimmed -or $trimmed.StartsWith("#") -or -not $trimmed.Contains("=")) { continue }
  $idx = $trimmed.IndexOf("=")
  $name = $trimmed.Substring(0, $idx).Trim()
  $value = $trimmed.Substring($idx + 1).Trim().Trim('"')
  if ($name) { Set-Item -Path "Env:$name" -Value $value }
}

if (-not $env:CLOUDFLARE_API_TOKEN) {
  Write-Host "CLOUDFLARE_API_TOKEN пустой — вставьте токен в .env.cloudflare" -ForegroundColor Yellow
  exit 1
}
if (-not $env:CLOUDFLARE_ACCOUNT_ID) {
  Write-Host "CLOUDFLARE_ACCOUNT_ID пустой — вставьте Account ID в .env.cloudflare" -ForegroundColor Yellow
  exit 1
}

# OpenNext пока не умеет Cache Components/PPR: с ними главная страница
# зависает. Для Cloudflare-сборки они выключаются, для Netlify остаются.
$env:CF_BUILD = "1"

Write-Host "[1/3] Сборка под Cloudflare" -ForegroundColor Cyan
npx.cmd opennextjs-cloudflare build
if ($LASTEXITCODE -ne 0) {
  Write-Host "Сборка не удалась" -ForegroundColor Red
  exit $LASTEXITCODE
}

Write-Host "[2/3] Публикация Worker" -ForegroundColor Cyan
npx.cmd opennextjs-cloudflare deploy
if ($LASTEXITCODE -ne 0) {
  Write-Host "Деплой не удался" -ForegroundColor Red
  exit $LASTEXITCODE
}

Write-Host "[3/3] Секреты Worker" -ForegroundColor Cyan
$envLocal = Join-Path $root ".env.local"
if (Test-Path $envLocal) {
  foreach ($line in [System.IO.File]::ReadAllLines($envLocal)) {
    if ($line -match '^(TMDB_API_KEY|TMDB_ACCESS_TOKEN|SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|VAPID_PUBLIC_KEY|VAPID_PRIVATE_KEY|VAPID_SUBJECT)=(.+)$') {
      $name = $Matches[1]
      $value = $Matches[2].Trim()
      Write-Host "      $name"
      $value | npx.cmd wrangler secret put $name
    }
  }
} else {
  Write-Host "      .env.local не найден — поиск TMDb и вход по коду будут выключены" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Готово." -ForegroundColor Green
Write-Host "Адрес сайта: https://kinopolka.kinopolka-family.workers.dev" -ForegroundColor Green
Write-Host "Его нужно добавить в Supabase -> Authentication -> URL Configuration (для нового поддомена)." -ForegroundColor Green
