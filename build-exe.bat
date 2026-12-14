@echo off
cd /d "%~dp0"
set "ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/"
set "ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/"
call pnpm build:dist
if errorlevel 1 (
    echo Build failed. See output above.
    pause
    exit /b 1
)
echo.
echo Build succeeded! Outputs in release\:
echo   - release\win-unpacked\Settled.exe
echo   - release\落定-Settled-1.0.0-绿色便携版.exe
echo   - release\落定-Settled-1.0.0-安装包.exe
pause
