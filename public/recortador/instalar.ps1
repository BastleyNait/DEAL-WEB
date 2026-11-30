# Instalador del recortador de REVOLT (DEAL-STUDIO).
# Lo baja el boton "Instalar / actualizar" del panel de Flyers.
#   - Si el repo no esta en la PC, lo clona; si esta, lo actualiza (git pull).
#   - Instala lo que falte (Git y uv con winget) y crea el .env pidiendo la clave.
#   - Corre iniciar.ps1: arma el entorno de Python, baja el modelo y prende el recortador.
# Solo ASCII a proposito: se ejecuta con "irm | iex" y asi no se rompen las tildes.

$ErrorActionPreference = "Continue"
$repoUrl = "https://github.com/BastleyNait/DEAL-STUDIO.git"

function Write-Step([string]$text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Write-Fail([string]$text) { Write-Host "`nERROR: $text" -ForegroundColor Red }

function Update-SessionPath {
  $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $user = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = "$machine;$user"
}

function Install-WithWinget([string]$id, [string]$name) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Fail "Falta $name y no hay winget para instalarlo. Instalalo a mano y vuelve a correr esto."
    return $false
  }
  Write-Step "Instalando $name..."
  winget install --id $id -e --silent --accept-source-agreements --accept-package-agreements
  Update-SessionPath
  return $true
}

# 1. Git
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  if (-not (Install-WithWinget "Git.Git" "Git")) { return }
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    $gitExe = Join-Path $env:ProgramFiles "Git\cmd"
    if (Test-Path $gitExe) { $env:Path = "$gitExe;$env:Path" }
  }
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Fail "Git quedo instalado pero esta ventana no lo ve. Cierrala y vuelve a abrir el instalador."
    return
  }
}

# 2. uv (arma Python 3.11 y las librerias; no hace falta tener Python instalado)
if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
  Install-WithWinget "astral-sh.uv" "uv" | Out-Null
  if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
    $uvDir = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links"
    if (Test-Path $uvDir) { $env:Path = "$uvDir;$env:Path" }
  }
}

# 3. Donde esta (o va) el repo
$roots = @(
  $env:REVOLT_STUDIO_DIR,
  (Join-Path $HOME "OneDrive\Escritorio\WORK\REVOLT-DEAL-SYSTEM\DEAL-STUDIO"),
  (Join-Path $HOME "OneDrive\Desktop\WORK\REVOLT-DEAL-SYSTEM\DEAL-STUDIO"),
  (Join-Path $HOME "Escritorio\WORK\REVOLT-DEAL-SYSTEM\DEAL-STUDIO"),
  (Join-Path $HOME "Desktop\WORK\REVOLT-DEAL-SYSTEM\DEAL-STUDIO"),
  (Join-Path $HOME "REVOLT-DEAL-SYSTEM\DEAL-STUDIO")
) | Where-Object { $_ }

$dir = $roots | Where-Object { Test-Path (Join-Path $_ "iniciar.ps1") } | Select-Object -First 1

if ($dir) {
  Write-Step "Recortador encontrado en $dir. Actualizando..."
  git -C $dir pull --ff-only
  if ($LASTEXITCODE -ne 0) { Write-Host "No se pudo actualizar (sigue con la version que tienes)." -ForegroundColor Yellow }
} else {
  # Junto a los otros repos si la carpeta REVOLT-DEAL-SYSTEM ya existe.
  $dir = $roots | Where-Object { Test-Path (Split-Path $_ -Parent) } | Select-Object -First 1
  if (-not $dir) { $dir = Join-Path $HOME "REVOLT-DEAL-SYSTEM\DEAL-STUDIO" }
  New-Item -ItemType Directory -Force (Split-Path $dir -Parent) | Out-Null
  Write-Step "Clonando el recortador en $dir..."
  git clone $repoUrl $dir
  if ($LASTEXITCODE -ne 0) { Write-Fail "No se pudo clonar $repoUrl."; return }
}

# 4. .env con la clave de Supabase (no esta en GitHub)
$envFile = Join-Path $dir ".env"
if (-not (Test-Path $envFile)) {
  Write-Step "Falta el .env del recortador."
  Write-Host "Pega la SUPABASE_SERVICE_ROLE_KEY (esta en DEAL-PUBLISHER\.env) y presiona Enter:" -ForegroundColor Yellow
  $key = "$(Read-Host)".Trim()
  if (-not $key) { Write-Fail "Sin clave no puede leer la cola de flyers. Vuelve a correr el instalador."; return }
  $example = Get-Content (Join-Path $dir ".env.example")
  $example -replace "^SUPABASE_SERVICE_ROLE_KEY=.*$", "SUPABASE_SERVICE_ROLE_KEY=$key" | Set-Content -Encoding ascii $envFile
  Write-Host ".env creado." -ForegroundColor Green
}

# 5. Instala dependencias (la primera vez: Python 3.11, librerias y el modelo de ~1 GB) y lo prende
Write-Step "Instalando dependencias y prendiendo el recortador (la primera vez tarda varios minutos)..."
Set-Location $dir
& (Join-Path $dir "iniciar.ps1")
