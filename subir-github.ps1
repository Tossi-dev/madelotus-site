# Sobe as alteracoes do site madelotus-site para o GitHub.
# Da duplo-clique em subir-github.bat sempre que quiser subir uma alteracao.
# Roda tudo na SUA maquina, usando a credencial que o Windows/Git Credential
# Manager ja guarda (nenhum token e digitado ou colado aqui).
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "=== Subir madelotus-site para o GitHub ===" -ForegroundColor Cyan

$repoUrl = "https://github.com/Tossi-dev/madelotus-site.git"

# 1) Inicializa o repositorio git se ainda nao existir (primeiro envio)
if(-not (Test-Path .git)){
  Write-Host "Primeira vez: inicializando o repositorio git..." -ForegroundColor Yellow
  git init | Out-Null
}

# 2) Configura o remote origin
$remotes = git remote
if($remotes -notcontains "origin"){
  git remote add origin $repoUrl
} else {
  git remote set-url origin $repoUrl
}

# 3) Garante a branch main
$branch = git branch --show-current
if($branch -ne "main"){
  git branch -M main
}

# 4) Adiciona e commita as mudancas
git add -A
$staged = git diff --cached --name-only
if($staged){
  $msg = "sync: " + (Get-Date -Format "yyyy-MM-dd HH:mm")
  git commit -m $msg
  Write-Host ("Commit criado: " + $msg) -ForegroundColor Green
} else {
  Write-Host "Nada novo para commitar." -ForegroundColor Yellow
}

# 5) Envia para o GitHub
Write-Host "Enviando para o GitHub..." -ForegroundColor Cyan
git push -u origin main

Write-Host ""
Write-Host "=== Concluido ===" -ForegroundColor Green
Write-Host "Repositorio: https://github.com/Tossi-dev/madelotus-site"
Read-Host "Enter para fechar"
