@echo off
REM Menjalankan bot di Windows. Klik dua kali, atau pakai di Task Scheduler.
cd /d "%~dp0"
:loop
node src\index.js
echo Bot berhenti. Menyalakan ulang dalam 15 detik... (tutup jendela ini untuk berhenti)
timeout /t 15 /nobreak >nul
goto loop
