@echo off
cd /d "%~dp0"
if not exist "node_modules\yaml" (
  echo Installing packages... ^(first time only^)
  call npm install
)
set ADMIN_LAN=1
call npm run admin
pause
