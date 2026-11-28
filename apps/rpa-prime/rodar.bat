@echo off
rem Uso: rodar.bat veiculos   (todas as empresas)
rem      rodar.bat precos_rede (só a empresa de PRIME_CLIENTE_PRECOS)
rem Guarda o log em logs\AAAA-MM-DD.log
cd /d "%~dp0"
if not exist logs mkdir logs
set HEADLESS=1
.venv\Scripts\python rodar_todos.py %1 >> logs\execucao_%1_%date:~-4%-%date:~3,2%-%date:~0,2%.log 2>&1
