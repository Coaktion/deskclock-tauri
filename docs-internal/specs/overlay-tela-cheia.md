# Esconder o overlay em tela cheia

> **Status:** implementado e aprovado no Windows pelo usuário (2026-12-21). Commitado na branch
> `feat/overlay-fullscreen`, sem merge nem push.

## Problema

O overlay compacto fica acima de tudo e, no Windows, se reafirma no topo a cada troca de janela
(`keep_overlays_topmost`, em `src-tauri/src/lib.rs`). Em vídeo, apresentação ou jogo em tela cheia
ele cobre o conteúdo, e a saída hoje é escondê-lo e trazê-lo de volta à mão.

## Comportamento

| Situação | O que acontece |
|---|---|
| Uma janela entra em tela cheia no monitor do overlay | Compacto e popup somem |
| A tela cheia termina, é minimizada ou fecha | O compacto volta, na mesma posição; o popup não |
| Tela cheia em outro monitor | Nada muda |
| Vídeo em tela cheia no monitor do overlay, foco em outro monitor | Continua escondido |
| Alt+Tab para uma janela comum no monitor do overlay | O compacto volta |
| O usuário já tinha escondido o overlay | Não reaparece ao sair |
| O usuário mostra o overlay pelo atalho durante a tela cheia | Fica visível até a próxima entrada em tela cheia |
| O usuário mostra e esconde de novo durante a tela cheia | Não reaparece ao sair |
| Janela maximizada | Não conta como tela cheia |
| O app abre com uma tela cheia já em curso | O compacto some logo depois de aparecer |
| Desligar o toggle com o overlay escondido por ele | O compacto volta na hora |

O **toast** e a **pergunta de reunião** (que abre a janela do popup) continuam aparecendo: o
primeiro responde a uma ação do usuário, e a segunda tem hora para ser respondida.

**Configuração:** "Esconder em tela cheia", na aba Overlay. Chave `overlayHideOnFullscreen`, padrão
**ligado**, inclusive para quem atualiza. Só aparece no Windows.

**Fora do escopo:** Linux e macOS; segurar notificações durante a tela cheia; lista de apps ignorados.

## Desenho

### 1. Decisão pura — `src-tauri/src/fullscreen/policy.rs`

Sem API do Windows, para o `cargo test` do CI (Ubuntu) cobrir tudo:

- `is_fullscreen(window)`: o retângulo cobre o monitor inteiro. Exceção: janela maximizada **com**
  barra de título, o que resolve a maximizada com a barra de tarefas em ocultação automática.
- `covering_window(...)`: aplica as regras de monitor e de foco da tabela acima.
- `Policy::tick(reading, covered, visible) -> Hide | Show | Nothing`: age só na **mudança** de
  estado. É isso que deixa o overlay chamado pelo atalho continuar visível. Guarda se foi ela que
  escondeu; só reexibe nesse caso.
- `Policy::user_toggled()`: esquece essa marca. Chamado por `toggle_overlay_windows`, que atende
  atalho, botão e API.

A reexibição exige duas leituras seguidas, para o overlay não piscar no Alt+Tab.

### 2. Leitura do Windows — `src-tauri/src/fullscreen/windows.rs`

- Um timer de 500 ms na thread que o `keep_overlays_topmost` já mantém com fila de mensagens, mais
  uma leitura a cada troca de janela em primeiro plano. Com o toggle desligado, o timer não existe.
- As janelas do próprio app e as do shell que cobrem a tela por instantes (seletor do Alt+Tab, visão
  de tarefas) **mantêm** o estado. A área de trabalho não: ela não conta como tela cheia e
  **descobre** o overlay, e é por isso que o Win+D o traz de volta.
- Guarda a janela em tela cheia encontrada, para reconhecê-la quando o foco vai a outro monitor.
- Features novas da crate `windows`, que já é dependência: `Win32_Graphics_Gdi`,
  `Win32_Graphics_Dwm` e `Win32_System_Threading`.

### 3. Configuração

- Comando `set_overlay_hide_on_fullscreen(enabled)`. A janela principal o chama no boot **depois** de
  mostrar o compacto (`useStartupWindow`); nessa ordem, a tela cheia já em curso conta como entrada.
- `saveOverlayHideOnFullscreen` em `settingsEffects.ts`: grava e chama o comando. Tela, API e MCP
  usam a mesma função.
- Campo `hideOnFullscreen` no grupo Overlay da API e do MCP. Sem rota nem `op` nova. Fora do
  Windows o valor é gravado e não tem efeito, e a descrição do campo diz isso.

## Alternativas descartadas

| Alternativa | Por que não |
|---|---|
| Só o evento de troca de janela | F11 e vídeo em tela cheia não trocam a janela em primeiro plano |
| Evento de mudança de tamanho (`EVENT_OBJECT_LOCATIONCHANGE`) | Dispara para tudo, até para o cursor, e ainda exigiria tratar fechar e minimizar à parte |
| `SHQueryUserNotificationState` | Diz que há tela cheia, mas não em qual monitor |

## Passos

1. Testes e implementação de `policy.rs`.
2. `windows.rs`, ligação com a thread existente e com `toggle_overlay_windows`.
3. Comando: `commands/`, `lib.rs`, `app_commands.rs`, permissão gerada e `capabilities/default.json`
   (sem a permissão, a ACL do app recusa a chamada).
4. Config no frontend: `appConfig.ts`, `ConfigContext.tsx`, `settingsEffects.ts`,
   `settingsGroups.ts`, `useStartupWindow.ts` e o toggle em `OverlayTab.tsx`.
5. API e MCP: `localApi/handlers/settings.ts`, `api/models.rs`, `mcp/tools.rs` e testes.
6. Docs: `telas/configuracoes.md`, `telas/overlays.md`, o manual `docs/index.html` e a linha desta
   spec no `CLAUDE.md` §5.
7. `pnpm tsc --noEmit`, `pnpm test`, `pnpm lint`, `pnpm format:check`, `cargo test`,
   `cargo fmt --check`; reviewer; build no Windows e o roteiro abaixo.

**Cobertura:** Tier A em `policy.rs`, Tier B em config e API. `windows.rs` não tem teste unitário:
o CI roda os testes no Ubuntu, e a verificação é o roteiro.

**Rollback:** desligar o toggle desativa tudo; reverter o commit basta, pois não há migration.

## Roteiro no Windows

1. Vídeo do YouTube em tela cheia; sair com Esc.
2. F11 no navegador; apresentação do PowerPoint; um jogo ou player em tela cheia sem borda; um app da Microsoft
   Store, como o Filmes e TV.
3. Janela maximizada, com a barra de tarefas fixa e com ocultação automática.
4. Dois monitores: tela cheia em cada um, com o foco alternando entre eles.
5. Alt+Tab, Win+Tab, Win+D e a captura de tela (Win+Shift+S) durante a tela cheia e fora dela.
6. Atalho do overlay antes e durante a tela cheia.
7. Fechar, com Alt+F4, a janela em tela cheia; trocar de área de trabalho virtual.
8. Abrir o DeskClock com a tela cheia já em curso; ligar e desligar o toggle durante ela.
9. Pergunta de reunião já aberta quando a tela cheia começa: ela fica.

## Andamento

- 2026-12-21: plano escrito e aprovado; passos 1 a 6 implementados, com os comandos automáticos do 7.
  Reviewer: PASS. Commits `4384d0d` (feature) e `4c2f51d` (o timer do Win+D, que ficava rodando a
  cada Win+D, agora para depois de disparar uma vez).
- 2026-12-21: build local no Windows instalado e aprovado pelo usuário no roteiro.
  **Próximo passo:** merge em `develop` e `main` e push, só quando o usuário pedir.

### Desvios e decisões da implementação

- **Tela cheia por trás do próprio app.** Ao ligar (boot ou toggle), o Rust procura uma vez a tela
  cheia atrás das janelas do DeskClock. Sem isso, com a janela principal em foco, a linha "O app abre
  com uma tela cheia já em curso" só valeria depois de o usuário voltar ao vídeo.
- **Só o timer conta as duas leituras da volta.** A troca de janela esconde na hora, mas não conta
  para reexibir: ela e o tique podem cair juntos. O overlay volta entre 0,5 s e 1 s depois da saída.
- **Compacto escondido e mostrado por `ShowWindow`**, e não pelo Tauri: o `show` do tao 0.35 ativa a
  janela. O tao fica achando que o compacto está visível, e por isso `toggle_overlay_windows` chama
  `hide` antes do `show` no Windows.
- **O popup se esconde sozinho**, pelo evento `OVERLAY_POPUP_HIDE_FOR_FULLSCREEN`: só ele sabe se a
  pergunta de reunião está na tela.
- **`Windows.UI.Core.CoreWindow` entrou nas janelas ignoradas** (Iniciar, pesquisa, recorte de tela).
- **A thread dos overlays não termina mais quando o hook falha:** o timer não depende dele.

### A observar no roteiro

- A área de trabalho é uma janela só para todos os monitores, e o Windows a atribui a um deles.
  Clicar na área de trabalho do **outro** monitor durante a tela cheia pode trazer o overlay de volta.
- O recorte de tela do Windows 11 pode usar uma janela de classe não listada; nesse caso o overlay
  some durante o recorte. A correção é acrescentar a classe em `policy.rs`.
