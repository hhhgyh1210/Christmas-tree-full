@echo off
cd /d "%~dp0"
py -3 -I build-export-assets.py && py -3 -I preview.py
if errorlevel 1 pause
