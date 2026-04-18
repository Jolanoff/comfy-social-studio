@echo off
setlocal EnableExtensions

cd /d "%~dp0"

set "BACKEND_DIR=%CD%\backend"
set "FRONTEND_DIR=%CD%\frontend"
set "VENV_DIR=%BACKEND_DIR%\.venv"
set "ENV_FILE=%BACKEND_DIR%\.env"
set "API_HOST=0.0.0.0"
set "API_PORT=8000"
set "WEB_HOST=0.0.0.0"
set "WEB_PORT=4173"
set "DISPLAY_API_HOST=127.0.0.1"
set "DISPLAY_WEB_HOST=127.0.0.1"

echo Starting Comfy Social Studio...

where py >nul 2>nul
if %errorlevel%==0 (
  set "PYTHON_CMD=py -3"
) else (
  where python >nul 2>nul
  if %errorlevel%==0 (
    set "PYTHON_CMD=python"
  ) else (
    echo Python 3 is not installed or not on PATH.
    echo Install Python from https://www.python.org/downloads/windows/
    exit /b 1
  )
)

where npm >nul 2>nul
if not %errorlevel%==0 (
  echo Node.js and npm are required.
  echo Install Node.js from https://nodejs.org/
  exit /b 1
)

if exist "%ENV_FILE%" (
  for /f "usebackq tokens=1,* delims==" %%A in ("%ENV_FILE%") do (
    if /I not "%%~A"=="" if /I not "%%~A:~0,1%%"=="#" set "%%~A=%%~B"
  )
)

if defined COMFY_SOCIAL_API_KEY set "VITE_API_KEY=%COMFY_SOCIAL_API_KEY%"
if not defined VITE_API_BASE_URL set "VITE_API_BASE_URL=http://127.0.0.1:%API_PORT%"

if not exist "%VENV_DIR%\Scripts\python.exe" (
  echo Creating backend virtual environment...
  call %PYTHON_CMD% -m venv "%VENV_DIR%"
  if errorlevel 1 exit /b 1
)

echo Installing backend requirements...
call "%VENV_DIR%\Scripts\python.exe" -m pip install -r "%BACKEND_DIR%\requirements.txt"
if errorlevel 1 exit /b 1

if not exist "%FRONTEND_DIR%\node_modules" (
  echo Installing frontend dependencies...
  call npm --prefix "%FRONTEND_DIR%" install
  if errorlevel 1 exit /b 1
)

echo.
echo Backend local:    http://%DISPLAY_API_HOST%:%API_PORT%
echo Frontend local:   http://%DISPLAY_WEB_HOST%:%WEB_PORT%
echo Backend tailnet:  http://YOUR-TAILSCALE-IP:%API_PORT%
echo Frontend tailnet: http://YOUR-TAILSCALE-IP:%WEB_PORT%
if defined COMFY_SOCIAL_API_KEY (
  echo API key loaded from backend\.env
) else (
  echo Warning: COMFY_SOCIAL_API_KEY not found in backend\.env
)
echo.
echo Opening backend and frontend in separate windows...
echo.

start "Comfy Social Studio Backend" cmd /k "cd /d "%BACKEND_DIR%" && "%VENV_DIR%\Scripts\python.exe" -m uvicorn app.main:app --reload --host %API_HOST% --port %API_PORT%"
start "Comfy Social Studio Frontend" cmd /k "cd /d "%FRONTEND_DIR%" && npm run dev -- --host %WEB_HOST% --port %WEB_PORT%"

echo Done.
exit /b 0
