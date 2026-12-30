@echo off
setlocal EnableExtensions
title RigFit
pushd "%~dp0"

rem  Double-click this file. The first time, it downloads what RigFit needs
rem  into this folder. After that it starts straight away.

set "NODE_VER=v22.24.0"

if not exist "server.js" goto notunzipped
if not exist "package-lock.json" goto notunzipped

echo.
echo   RigFit
echo   ------

rem ---------- 1. Node.js ----------
rem  RigFit needs Node.js with built-in SQLite (22.13 or newer).
node -e "require('node:sqlite')" >nul 2>nul
if not errorlevel 1 goto packages

set "ARCH=x64"
set "SHA=4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" goto arm
if /i "%PROCESSOR_ARCHITEW6432%"=="ARM64" goto arm
if /i "%PROCESSOR_ARCHITECTURE%"=="x86" if not defined PROCESSOR_ARCHITEW6432 goto x86
goto archdone
:arm
set "ARCH=arm64"
set "SHA=05f458a6f16a9f035b1ee8e007416892b081fc3e3ce89f8f60feba99a8efae61"
goto archdone
:x86
set "ARCH=x86"
set "SHA=84d57b85e8e4feb8331359194863713979278f5d27e1c50a2cd9a83aacfb532d"
:archdone

set "NODE_NAME=node-%NODE_VER%-win-%ARCH%"
set "NODE_URL=https://nodejs.org/dist/%NODE_VER%/%NODE_NAME%.zip"
set "PATH=%~dp0runtime\%NODE_NAME%;%PATH%"

rem  Already downloaded by an earlier run?
if not exist "runtime\ready-%NODE_NAME%.txt" goto getnode
node -e "require('node:sqlite')" >nul 2>nul
if not errorlevel 1 goto packages

:getnode
echo   [1/3] Downloading Node.js (about 35 MB, first time only)...
if exist "runtime" rmdir /s /q "runtime"
mkdir "runtime"
curl.exe -f -L -# --retry 3 -o "runtime\node.zip" "%NODE_URL%"
if not errorlevel 1 goto checknode
echo   Trying another way...
powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol = 'Tls12'; $ProgressPreference = 'SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -Uri '%NODE_URL%' -OutFile 'runtime\node.zip'"
if errorlevel 1 goto nonet

:checknode
if not exist "runtime\node.zip" goto nonet
rem  Compare with the checksum published by nodejs.org
certutil -hashfile "runtime\node.zip" SHA256 > "runtime\checksum.txt"
findstr /i /c:"%SHA%" "runtime\checksum.txt" >nul
if errorlevel 1 goto badfile
echo         Unpacking...
tar.exe -xf "runtime\node.zip" -C "runtime" >nul 2>nul
if not errorlevel 1 goto nodeready
powershell -NoProfile -Command "$ProgressPreference = 'SilentlyContinue'; Expand-Archive -Force -Path 'runtime\node.zip' -DestinationPath 'runtime'"
if errorlevel 1 goto badfile
:nodeready
del /q "runtime\node.zip" >nul 2>nul
node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 goto badnode
echo ok> "runtime\ready-%NODE_NAME%.txt"

rem ---------- 2. Packages ----------
:packages
rem  npm writes this file last, so it exists only after a complete install
if exist "node_modules\.package-lock.json" goto run
echo   [2/3] Downloading packages...
call npm ci --omit=dev --no-audit --no-fund --no-update-notifier --loglevel=error
if exist "node_modules\.package-lock.json" goto run
echo   Trying once more...
call npm install --omit=dev --no-audit --no-fund --no-update-notifier --loglevel=error
if not exist "node_modules\.package-lock.json" goto nopackages

rem ---------- 3. Start ----------
:run
echo   [3/3] Starting. Your browser will open by itself.
echo         Keep this window open while you use RigFit. Close it to stop.
set "RIGFIT_OPEN=1"
node server.js
echo.
echo   RigFit has stopped.
goto end

:notunzipped
echo.
echo   Please unzip the file first: right-click the ZIP, choose "Extract All",
echo   then open the extracted folder and double-click RigFit.bat there.
goto end

:nonet
echo.
echo   Node.js could not be downloaded. Check your internet connection and run this file again.
echo   Or install it yourself from https://nodejs.org and run this file again.
goto end

:badfile
if exist "runtime" rmdir /s /q "runtime"
echo.
echo   The Node.js download was incomplete or damaged, so it was deleted. Please run this file again.
goto end

:badnode
echo.
echo   Node.js was downloaded but does not run on this computer. RigFit needs Windows 10 or newer.
goto end

:nopackages
echo.
echo   The packages could not be downloaded. Check your internet connection and run this file again.

:end
echo.
popd
pause
