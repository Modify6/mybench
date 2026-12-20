@echo off
chcp 65001 >nul
setlocal EnableExtensions
title MyBench · 万物工作台
cd /d "%~dp0"

rem 可选端口参数：start.bat 23900
set "PORT=%~1"
if "%PORT%"=="" set "PORT=23888"

rem 1. 检查 Node.js
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   [!] 未找到 Node.js。
  echo       下一步：安装 Node.js 24 或更高版本 https://nodejs.org
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]" 2^>nul') do set "NODE_MAJOR=%%v"
if not defined NODE_MAJOR (
  echo.
  echo   [!] 无法读取 Node.js 版本。
  echo       下一步：重新安装 Node.js 24+ 并确认 node 在 PATH 中。
  echo.
  pause
  exit /b 1
)
if %NODE_MAJOR% LSS 24 (
  echo.
  echo   [!] 当前 Node.js 主版本为 %NODE_MAJOR%，需要 24 或更高。
  echo       下一步：升级 Node.js 后重试 https://nodejs.org
  echo.
  pause
  exit /b 1
)

rem 2. 准备日志目录
if not exist "logs" mkdir "logs"
for /f "delims=" %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd" 2^>nul') do set "DAY=%%d"
if not defined DAY set "DAY=unknown"
set "LOG=logs\mybench-%DAY%.log"

echo.
echo   MyBench · 万物工作台
echo   端口 %PORT% · 日志 %LOG%
echo.

rem 3. 启动并透传退出码
powershell -NoProfile -ExecutionPolicy Bypass -Command "& node tools/serve.mjs %PORT% 2>&1 | Tee-Object -FilePath '%LOG%' -Append; exit $LASTEXITCODE"
set "CODE=%ERRORLEVEL%"

if not "%CODE%"=="0" (
  echo.
  echo   [!] 服务异常退出，退出码 %CODE%。
  echo       下一步：检查 %LOG%，或换端口运行 start.bat 23900
  echo.
)

pause
exit /b %CODE%
