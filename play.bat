@echo off
rem Double-click to play. Builds the server on first run (needs MSYS2 g++ 14+ on PATH).
cd /d "%~dp0"
if not exist build\server\uw-constructor-server.exe (
  echo Building the game, one moment...
  bash server/build.sh || (echo Build failed. & pause & exit /b 1)
)
build\server\uw-constructor-server.exe --web web --open
pause
