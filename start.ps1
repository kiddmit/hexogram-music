$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "Starting Hexogram Music (PC + Same Wi-Fi Mobile) on port 8000 ..." -ForegroundColor Magenta
Start-Process "http://127.0.0.1:8000"
Set-Location (Join-Path $Root "backend")
& ".\.venv\Scripts\uvicorn.exe" main:app --host 0.0.0.0 --port 8000
