# Noite — navegador leve (Rust + Tauri 2)

## Gerar o instalador no Windows
1. Extraia o zip.
2. Dê dois cliques em `INSTALAR.bat` e aceite os pedidos de permissão do Windows.
   Ele instala o que faltar (ferramentas C++, Rust, Tauri CLI) e compila.
3. A pasta com o `Noite_..._x64-setup.exe` abre sozinha.

Precisa de internet e de vários GB livres. A primeira vez demora bastante.

O instalador instala só para o seu usuário (sem pedir administrador), cria atalho no
menu Iniciar e baixa o WebView2 se o PC não tiver.

## Publicar o setup no GitHub
Envie o conteúdo desta pasta (incluindo `.github`) para um repositório público, na branch
`main`. O GitHub compila e publica o `Noite-setup.exe` na página Releases.

## Atalhos
Ctrl+T nova aba · Ctrl+W fechar · Ctrl+L barra · Ctrl+Shift+N anônima
(funcionam com o foco na barra do navegador, não dentro de um site).

## Limites desta primeira versão
- Sem histórico salvo, favoritos, gerenciador de downloads ou extensões.
- "Conta" é só um nome local, sem sincronização.
- Logins que abrem janela pop-up podem falhar (o pop-up vira aba).
