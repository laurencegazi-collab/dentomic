@echo off
powershell.exe -NoProfile -File "%~dp0preview_dentomic_fictional.ps1"
if errorlevel 1 pause
