@echo off
chcp 65001 >nul
title 雅词 Folio 一键安装
echo.
echo  雅词 Folio · 一词一画，点亮雅思
echo  ------------------------------------
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
echo.
pause
