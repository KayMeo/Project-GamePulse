# Chạy scheduler của pipeline GamePulse trong một cửa sổ PowerShell riêng.
#   powershell -NoProfile -ExecutionPolicy Bypass -File D:\Project-GamePulse\Project-GamePulse\pipeline\scripts\start-scheduler.ps1
# Dừng: Ctrl+C trong cửa sổ đó (hoặc đóng cửa sổ).
# Lịch (UTC): người chơi :05, dbt hourly :20, job hằng ngày 01:00, retry worker mỗi 30 giây.
# Log: pipeline\logs\scheduler.log (scheduler tự ghi, giờ máy, xoay mỗi ngày, giữ 14 ngày).
# Biến môi trường (DATABASE_URL_PIPELINE, STEAM_API_KEY, PG_DUMP_PATH...) đọc từ .env ở thư mục gốc.

$ErrorActionPreference = "Stop"

$pipelineDir = Split-Path -Parent $PSScriptRoot
$venvActivate = Join-Path $pipelineDir ".venv\Scripts\Activate.ps1"
$logDir = Join-Path $pipelineDir "logs"
$logFile = Join-Path $logDir "scheduler.log"

if (-not (Test-Path $venvActivate)) {
    Write-Error "Không thấy venv: $venvActivate. Tạo bằng: cd $pipelineDir; python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -e "".[dev,dbt]"""
}

New-Item -ItemType Directory -Force -Path $logDir | Out-Null
Set-Location $pipelineDir
. $venvActivate
$env:PYTHONIOENCODING = "utf-8"
$Host.UI.RawUI.WindowTitle = "GamePulse scheduler"

function Write-SchedulerLog([string]$message) {
    $line = "{0} INFO start-scheduler.ps1: {1}" -f (Get-Date).ToString("yyyy-MM-dd HH:mm:ss,fff"), $message
    Add-Content -Path $logFile -Value $line -Encoding UTF8
    Write-Host $line
}

Write-SchedulerLog "Khởi động scheduler (PID PowerShell $PID, thư mục $pipelineDir)"
python -m gamepulse_pipeline.scheduler
$code = $LASTEXITCODE
Write-SchedulerLog "Scheduler đã dừng (exit code $code)"
exit $code
