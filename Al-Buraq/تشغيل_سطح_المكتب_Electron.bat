@echo off
chcp 65001 > nul
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [تنبيه] Node.js غير مثبت! سيتم فتح التطبيق مباشرة في المتصفح...
    start "" "%~dp0index.html"
    exit /b
)

if not exist "%~dp0node_modules" (
    echo المتطلبات غير مثبتة بعد. جاري التثبيت لأول مرة...
    call npm install
)

echo جاري تشغيل تطبيق IDM عبر Electron...
call npm start
