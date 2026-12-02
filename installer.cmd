@echo off
setlocal DisableDelayedExpansion
where node.exe >nul 2>&1
if errorlevel 1 (
  echo DISON requires Node.js 22 LTS. Install it from https://nodejs.org/ 1>&2
  exit /b 1
)
node "%~dp0scripts\install.mjs" %*
exit /b %errorlevel%
