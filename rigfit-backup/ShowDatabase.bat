@echo off
setlocal EnableExtensions
title RigFit database
pushd "%~dp0"

rem  Shows what is stored in the database. Run RigFit.bat first.
if not exist "data\rigfit.db" goto nodata
for /d %%D in (runtime\node-*) do set "PATH=%%~fD;%PATH%"
node src\show-db.js
goto end

:nodata
echo.
echo   There is no database yet. Double-click RigFit.bat first, then run this again.

:end
echo.
popd
pause
