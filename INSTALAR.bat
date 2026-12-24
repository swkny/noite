@echo off
setlocal
title Noite - instalar tudo e gerar o setup
cd /d "%~dp0"
set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"

echo [1/4] Ferramentas C++ da Microsoft
call :temcpp
if not errorlevel 1 goto rust
call :temwinget || goto erro
winget install -e --id Microsoft.VisualStudio.2022.BuildTools --accept-package-agreements --accept-source-agreements --override "--wait --passive --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
call :temcpp
if not errorlevel 1 goto rust
echo Nao encontrei as ferramentas C++. Reinicie o PC e rode este arquivo de novo.
echo Se continuar, abra o "Visual Studio Installer" e marque "Desenvolvimento para desktop com C++".
goto erro

:rust
echo [2/4] Rust
where rustup >nul 2>nul
if not errorlevel 1 goto toolchain
call :temwinget || goto erro
winget install -e --id Rustlang.Rustup --accept-package-agreements --accept-source-agreements
where rustup >nul 2>nul || goto erro

:toolchain
rustup toolchain install stable-msvc --profile minimal || goto erro

echo [3/4] Tauri CLI (demora na primeira vez)
cargo +stable-msvc tauri --version >nul 2>nul
if errorlevel 1 cargo +stable-msvc install tauri-cli --version "^2" --locked
if errorlevel 1 goto erro

echo [4/4] Compilando o Noite e gerando o setup
cargo +stable-msvc tauri build || goto erro
echo.
echo Pronto. O setup esta na pasta que vai abrir.
start "" "%~dp0src-tauri\target\release\bundle\nsis"
pause
exit /b 0

:temcpp
if not exist "%VSWHERE%" exit /b 1
"%VSWHERE%" -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath | findstr /r "." >nul
exit /b %errorlevel%

:temwinget
where winget >nul 2>nul && exit /b 0
echo O winget nao foi encontrado. Atualize o "Instalador de Aplicativo" na Microsoft Store.
exit /b 1

:erro
echo.
echo Algo falhou. Tire uma foto ou copie as mensagens acima.
pause
exit /b 1
