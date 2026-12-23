<#
.SYNOPSIS
  Repeatable Windows 11 bootstrap script for The Decoder(TM) Nexus Desktop (Pro)
  and Web (Lite) workspace. Graceful fallbacks on every optional installer.

.DESCRIPTION
  Checks and optionally installs:
    - Node.js LTS (v20+)
    - Git for Windows
    - Python 3.12 + isolated .venv with forensic/OCR dependencies
    - Tesseract OCR + eng/hin language packs (optional, recommended)
    - Rust (rustup) for Tauri desktop builds (optional)
    - Playwright Chromium (optional, pass -WithPlaywright)

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\scripts\bootstrap-pro.ps1
  powershell -ExecutionPolicy Bypass -File .\scripts\bootstrap-pro.ps1 -WithPlaywright
#>
[CmdletBinding()]
param(
  [switch]$WithPlaywright,
  [switch]$SkipWinget
)

$ErrorActionPreference = "Continue"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

function Refresh-SessionPath {
  $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
  $user    = [Environment]::GetEnvironmentVariable("Path", "User")
  $extra   = @(
    "C:\Program Files\nodejs",
    "C:\Program Files\Git\cmd",
    "C:\Program Files\Tesseract-OCR",
    "$env:USERPROFILE\.cargo\bin",
    "$env:LOCALAPPDATA\Programs\Python\Python312",
    "$env:LOCALAPPDATA\Programs\Python\Python312\Scripts"
  ) | Where-Object { Test-Path $_ }
  $combined = ($extra + ($machine -split ';') + ($user -split ';')) |
    Where-Object { $_ -and $_.Trim() -ne '' } |
    Select-Object -Unique
  $env:Path = $combined -join ';'
}

function Install-WingetPackage {
  param(
    [string]$Id,
    [string]$Label,
    [string]$FallbackHint
  )
  if ($SkipWinget) {
    Write-Warning "[$Label] Missing and -SkipWinget set. $FallbackHint"
    return $false
  }
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Warning "[$Label] winget not available. $FallbackHint"
    return $false
  }
  Write-Host "Installing $Label ($Id)..." -ForegroundColor Cyan
  winget install --id $Id --accept-package-agreements --accept-source-agreements --silent
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "[$Label] winget returned exit code $LASTEXITCODE. Continuing cleanly. $FallbackHint"
    return $false
  }
  Refresh-SessionPath
  return $true
}

Write-Host "=== The Decoder(TM) Nexus - Windows Pro Bootstrap ===" -ForegroundColor White
Write-Host "Project Root: $ProjectRoot"
Refresh-SessionPath

# 1. Node.js LTS
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  [void](Install-WingetPackage -Id "OpenJS.NodeJS.LTS" -Label "Node.js LTS" -FallbackHint "Install manually from https://nodejs.org/")
}
Refresh-SessionPath

# 2. Git
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  [void](Install-WingetPackage -Id "Git.Git" -Label "Git for Windows" -FallbackHint "Install manually from https://git-scm.com/download/win")
}
Refresh-SessionPath

# 3. Python 3.12 (ignore Microsoft Store alias stub)
$RealPython = Get-Command python -ErrorAction SilentlyContinue |
  Where-Object { $_.Source -notmatch "WindowsApps\\python\.exe$" }
if (-not $RealPython) {
  [void](Install-WingetPackage -Id "Python.Python.3.12" -Label "Python 3.12" -FallbackHint "Install manually from https://www.python.org/downloads/windows/")
  Refresh-SessionPath
  $RealPython = Get-Command python -ErrorAction SilentlyContinue |
    Where-Object { $_.Source -notmatch "WindowsApps\\python\.exe$" }
}

# 4. Tesseract OCR (optional, recommended for scanned PDFs)
if (-not (Get-Command tesseract -ErrorAction SilentlyContinue)) {
  [void](Install-WingetPackage -Id "UB-Mannheim.TesseractOCR" -Label "Tesseract OCR" -FallbackHint "Install manually from https://github.com/UB-Mannheim/tesseract/wiki and add eng+hin traineddata.")
}
Refresh-SessionPath

# 5. Rustup (optional, needed only to compile Tauri .msi/.exe binaries)
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
  [void](Install-WingetPackage -Id "Rustlang.Rustup" -Label "Rustup / Cargo" -FallbackHint "Install manually from https://rustup.rs/ when ready to package Tauri installers.")
}
Refresh-SessionPath

# 6. Web (Lite) dependencies
if (Get-Command npm.cmd -ErrorAction SilentlyContinue) {
  Write-Host "`nInstalling Web (Lite) npm dependencies..." -ForegroundColor Cyan
  npm.cmd ci
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "npm ci failed; falling back to npm install."
    npm.cmd install
  }
} else {
  Write-Warning "npm.cmd not found in PATH yet. Re-open terminal after Node.js install and run: npm.cmd install"
}

# 7. Python isolated .venv for Forensic Worker Suite
if ($RealPython) {
  $VenvDir = Join-Path $ProjectRoot ".venv"
  if (-not (Test-Path (Join-Path $VenvDir "Scripts\python.exe"))) {
    Write-Host "`nCreating isolated Python virtual environment at .venv..." -ForegroundColor Cyan
    & $RealPython.Source -m venv $VenvDir
  }
  $VenvPython = Join-Path $VenvDir "Scripts\python.exe"
  if (Test-Path $VenvPython) {
    Write-Host "Installing worker dependencies into .venv..." -ForegroundColor Cyan
    & $VenvPython -m pip install --upgrade pip
    & $VenvPython -m pip install -r (Join-Path $ProjectRoot "worker\requirements.txt")
    & $VenvPython -m pip install -e (Join-Path $ProjectRoot "worker") --no-build-isolation
    if ($LASTEXITCODE -ne 0) {
      Write-Warning "Editable install skipped; run: .\.venv\Scripts\python.exe -m pip install -e .\worker"
    }
    if ($WithPlaywright) {
      Write-Host "Installing optional Playwright Chromium..." -ForegroundColor Cyan
      & $VenvPython -m pip install playwright
      if ($LASTEXITCODE -eq 0) {
        & $VenvPython -m playwright install chromium
      } else {
        Write-Warning "Playwright install failed. Continuing without JS-table renderer."
      }
    }
    Write-Host "`nRunning nexus-worker doctor..." -ForegroundColor Cyan
    $env:PYTHONPATH = Join-Path $ProjectRoot "worker"
    & $VenvPython -m nexus_worker.cli doctor
  }
} else {
  Write-Warning "Real Python 3.12 executable not found. Open a new terminal and re-run scripts\bootstrap-pro.ps1"
}

Write-Host "`nBootstrap complete." -ForegroundColor Green
Write-Host "Next checks:"
Write-Host "  1. Web (Lite) build:  npm.cmd run build"
Write-Host "  2. Worker tests:      .\.venv\Scripts\python.exe -m unittest discover -s worker\tests -v"
Write-Host "  3. Worker health:     .\.venv\Scripts\python.exe -m nexus_worker.cli doctor"
Write-Host "  4. Desktop UI dev:    cd desktop; npm.cmd install; npm.cmd run dev"
