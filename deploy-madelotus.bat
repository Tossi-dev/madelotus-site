@echo off
setlocal enabledelayedexpansion
title Deploy Madelotus (Vercel)
chcp 65001 >nul

set "LOG=%~dp0deploy-log.txt"
echo ============================================================
echo   DEPLOY DO SITE MADELOTUS (tema proprio) NA VERCEL
echo   Projeto: madelotus   -^>   https://madelotus.vercel.app
echo ============================================================
echo.
echo (Tudo tambem esta sendo gravado em deploy-log.txt)
echo.

echo === Madelotus deploy %date% %time% === > "%LOG%"

REM ---- 1) Garante a Vercel CLI ----
echo [1/4] Verificando a Vercel CLI...
where vercel >nul 2>nul
if errorlevel 1 (
  echo     Instalando a Vercel CLI via npm...
  echo --- npm i -g vercel --- >> "%LOG%"
  call npm i -g vercel >> "%LOG%" 2>&1
) else (
  echo     Vercel CLI encontrada.
)
echo.

REM ---- 2) Confere o login (feito antes no device-flow) ----
echo [2/4] Conferindo login da Vercel...
echo. >> "%LOG%"
echo --- vercel whoami --- >> "%LOG%"
call vercel whoami >> "%LOG%" 2>&1
type "%LOG%" | find /i "Error" >nul && (
  echo     ATENCAO: parece que voce NAO esta logado. Rode "vercel login" e tente de novo.
) || (
  echo     Login OK.
)
echo.

REM ---- 3) Prepara uma copia limpa chamada "madelotus" ----
REM     (o nome da PASTA vira o nome do PROJETO na Vercel -> URL limpa)
set "STAGE=%TEMP%\madelotus"
echo [3/4] Preparando copia limpa em: %STAGE%
echo. >> "%LOG%"
echo --- staging (robocopy) --- >> "%LOG%"
if exist "%STAGE%" rmdir /s /q "%STAGE%"
pushd "%~dp0"
robocopy "." "%STAGE%" /E /NFL /NDL /NJH /NJS /XD ".vercel" "node_modules" ".git" /XF "*.bat" "deploy-log.txt" >> "%LOG%" 2>&1
popd
echo     Copia pronta.
echo.

REM ---- 4) Deploy de producao ----
echo [4/4] Publicando na Vercel (producao)...
echo     Se pedir login, conclua no navegador que abrir.
echo. >> "%LOG%"
echo --- vercel deploy --prod --yes --- >> "%LOG%"
cd /d "%STAGE%"
echo n| call vercel deploy --prod --yes >> "%LOG%" 2>&1

echo. >> "%LOG%"
echo === FIM %date% %time% === >> "%LOG%"

echo.
echo ============================================================
echo  RESULTADO (a linha "Production: https://..." e a URL):
echo ============================================================
type "%LOG%"
echo.
echo ============================================================
echo  Terminou. Se a URL nao for "madelotus.vercel.app", me avise.
echo ============================================================
pause
