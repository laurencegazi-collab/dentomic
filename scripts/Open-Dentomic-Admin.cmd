@echo off
powershell.exe -NoProfile -File "%~dp0preview_dentomic_admin.ps1"
if errorlevel 1 pause
