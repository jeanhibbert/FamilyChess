@echo off
title Clash Board
cd /d "%~dp0"
dotnet run --project ClashBoard -- --open
pause
