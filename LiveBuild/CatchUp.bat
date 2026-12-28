@echo off
setlocal
cd /d "%~dp0"
echo This swaps MyGame for a finished session. Your own version is kept, not deleted.
echo Close the game window first.
echo.
set "N="
set /p "N=Which finished session do you want, 1, 2 or 3? "
if not "%N%"=="1" if not "%N%"=="2" if not "%N%"=="3" echo Please type 1, 2 or 3. & goto end
if not exist MyGame goto copy
set K=1
:name
if exist "MyGame-old%K%" set /a K+=1 & goto name
ren MyGame "MyGame-old%K%"
if errorlevel 1 echo Couldn't move MyGame. Close the game and any open files, then try again. & goto end
echo Your version is now in MyGame-old%K%.
:copy
robocopy "Session%N%-done" MyGame /E /XD bin obj >nul
if errorlevel 8 echo The copy didn't work. & goto end
echo Done. MyGame is now the end of Session %N%.
:end
pause
