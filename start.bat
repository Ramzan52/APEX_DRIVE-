@echo off
cd /d "%~dp0"
echo Starting APEX DRIVE...
start "" http://localhost:8080
npx --yes serve -l 8080
