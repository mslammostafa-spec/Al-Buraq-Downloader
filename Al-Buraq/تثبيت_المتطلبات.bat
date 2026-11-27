@echo off
chcp 65001 > nul
echo ========================================================
echo  تثبيت متطلبات Electron و Realm DB لتطبيق IDM
echo ========================================================
echo.
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [تنبيه] برنامج Node.js غير مثبت على جهازك!
    echo لتحويل التطبيق لبرنامج سطح مكتب، يجب تحميل Node.js أولاً مجاناً من:
    echo https://nodejs.org
    echo.
    echo اضغط أي زر لفتح موقع التحميل في المتصفح...
    pause > nul
    start https://nodejs.org
    exit /b
)

echo جاري تثبيت حزم Electron... يرجى الانتظار
cd /d "%~dp0"
call npm install
echo.
echo اكتمل التثبيت بنجاح! يمكنك الآن تشغيل التطبيق عبر ملف "تشغيل_سطح_المكتب_Electron.bat"
pause
