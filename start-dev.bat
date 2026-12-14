@echo off
cd /d "%~dp0"
if exist "release\win-unpacked\Settled.exe" (
    start "" "release\win-unpacked\Settled.exe"
    exit /b 0
)
call pnpm desktop
if errorlevel 1 pause
