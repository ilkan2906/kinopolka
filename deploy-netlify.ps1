# Deploy Kinopolka to Netlify.
#
# The project path contains Cyrillic characters (C:\SAJT), which breaks
# @netlify/plugin-nextjs ("Failed publishing static content"). So the build
# runs from a copy in a latin-only path.
#
# Usage:  powershell -ExecutionPolicy Bypass -File .\deploy-netlify.ps1

$ErrorActionPreference = "Stop"

$env:Path = "C:\Program Files\nodejs;$env:Path"
if (-not $env:NETLIFY_AUTH_TOKEN) {
  Write-Host "NETLIFY_AUTH_TOKEN is required:" -ForegroundColor Yellow
  Write-Host '  $env:NETLIFY_AUTH_TOKEN="nfp_..."' -ForegroundColor Yellow
  exit 1
}

$site = "639b20ca-796f-45b3-bc67-0f9075526bf1"
$source = Split-Path -Parent $MyInvocation.MyCommand.Path
$work = "C:\Users\Ilnaz\AppData\Local\Temp\opencode\kinopolka-deploy"

Write-Host "[1/3] Copying project to $work" -ForegroundColor Cyan
if (Test-Path $work) {
  try {
    Remove-Item $work -Recurse -Force -ErrorAction Stop
  } catch {
    Write-Host "      folder is busy, syncing over it" -ForegroundColor Yellow
  }
}
robocopy $source $work /MIR /XD node_modules .next .netlify .git .open-next .wrangler /XF *.tsbuildinfo .env.cloudflare .env.supabase .dev.vars /NFL /NDL /NJH /NJS /NP | Out-Null
Copy-Item "$source\.env.local" "$work\.env.local" -ErrorAction SilentlyContinue

Write-Host "[2/3] Installing dependencies" -ForegroundColor Cyan
Push-Location $work
npm.cmd install --no-audit --no-fund | Out-Null

Write-Host "[3/3] Building and deploying" -ForegroundColor Cyan
npx.cmd netlify-cli deploy --prod --build --site $site
Pop-Location
