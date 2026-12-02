@echo off
setlocal DisableDelayedExpansion
if not exist "%~dp0packages\cli\dist\main.js" (
  echo DISON is not built. Run installer.cmd first. 1>&2
  exit /b 1
)
if exist "%~dp0.install-lock" (
  echo Installation lock exists. Finish installation before running DISON. 1>&2
  exit /b 1
)
node "%~dp0packages\cli\dist\main.js" --root "%~dp0.runtime" %*
exit /b %errorlevel%
