@echo off
rem Respaldo de las alabanzas publicadas (tablas songs, fixes y categories) a un archivo .sql con la fecha.
rem Cloudflare ademas guarda la base de datos automaticamente (Time Travel) y permite volver atras en el tiempo.
cd /d "%~dp0"
if not exist respaldos mkdir respaldos
for /f %%d in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set FECHA=%%d
call npx wrangler@4 d1 export himnario-ibsi --remote --table songs --table fixes --table categories --output respaldos\alabanzas-%FECHA%.sql
echo Listo: respaldos\alabanzas-%FECHA%.sql
pause
