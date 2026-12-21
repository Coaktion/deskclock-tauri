# Notificação com botões nos avisos contra esquecimento

Continuação da T8 de `fechamento-do-periodo.md` (rede contra esquecimento, regra em
`regras-de-negocio.md` §6.1.1). Hoje o aviso é uma notificação do SO só com texto, e clicar nela não
faz nada. A proposta é que cada aviso ofereça a ação certa ali mesmo.

Branch `feat/notificacao-com-botoes`, que sai de `develop` (b23d4de). Sem push.

## Decisões do usuário (2026-12-21)

- **D1:** no aviso de ocioso, "Iniciar tarefa" abre a janela principal com o **omnibox focado**.
- **D2:** "Agora não" **só descarta**. Não há adiamento nem config nova, então não entra rota nova de
  API/MCP.
- **D3:** os três avisos ganham botões:
  - Ocioso ("Nada rodando há …"): **Iniciar tarefa** / **Agora não**.
  - Pausada ("Tarefa pausada há …"): **Retomar** / **Parar**.
  - Timer longo ("Timer rodando há …"): **Parar** / **Continuar**. "Continuar" só descarta.
- **D4:** clicar no **corpo** da notificação (fora dos botões) abre a janela principal. Isso corrige
  o "clicar na notificação não abre o app" que a T8 deixou registrado.

## Achados que definem o desenho

- **`tauri-plugin-notification`:** os botões (actions) só existem no mobile. No desktop o plugin
  também não entrega o clique.
- **`notify-rust` 4.18 no Windows** (dependência transitiva do plugin): o `wait_for_action` lê um
  evento só. Quando o banner expira e a notificação vai para a Central de Ações, chega
  `Dismissed(TimedOut)`: ele devolve `"__closed"` e descarta o canal. Um clique feito depois na
  Central não chega a lugar nenhum. **Não serve no Windows.**
- **`tauri-winrt-notification` direto**, com handler `on_activated` no processo: o evento só chega se
  o processo estiver vivo e o objeto do toast ainda referenciado. Com o app fechado, clicar na
  Central não faz nada.
- **Escolha para o Windows: toast com ativação por protocolo.** Nós mesmos montamos o XML
  (`ToastNotificationManager` + `XmlDocument` do crate `windows`, que já é dependência e só ganha
  features), com `activationType="protocol"`:
  - no `<toast launch=…>`, para o clique no corpo;
  - em cada `<action arguments=…>`, para os botões.

  Os dois apontam para `deskclock://reminder?…`. O Windows abre o deeplink que o app já trata
  (deep-link + single-instance). Funciona no banner, na Central e com o app fechado. O AUMID é o que
  o `notification_aumid.rs` já registra a cada boot.

- **Linux:** `notify-rust` (D-Bus), com `wait_for_action` numa thread por aviso. O callback chama o
  mesmo despachante do deeplink. Depois que o banner some, o comportamento varia de ambiente para
  ambiente: melhor esforço.
- **macOS:** fica como hoje, só com o texto (o app não é distribuído para macOS).

## Regras

- **Nonce:** `deskclock://` é público, e qualquer página pode abrir
  `deskclock://reminder?action=stop`. Por isso cada aviso emitido gera um nonce aleatório, guardado
  em memória no Rust, e cada nonce vale **uma vez**. Se o nonce é desconhecido, já usado ou ausente,
  o link só traz a janela principal para a frente e não muda nada. Reiniciar o app invalida os nonces
  anteriores, o que é aceito: o clique que chega depois de reiniciar só abre o app.
- **Clique tardio:** antes de agir, o app confere o estado atual com uma regra pura no domínio.
  - "Retomar" só age se a tarefa ativa ainda estiver pausada e for a mesma do aviso.
  - "Parar" só age se houver tarefa ativa e ela for a mesma do aviso.
  - Nos outros casos o clique só abre o app.
- **Ações que só descartam** ("Agora não", "Continuar"): o SO já fecha a notificação. Não abrem a
  janela.
- **Paridade UI ↔ API/MCP:** a notificação é saída, não ação. O que os botões disparam (iniciar,
  retomar, parar) já existe em API/MCP, e sem config nova não há rota nova.

## Plano

1. **Rust — envio.**
   - `show_notification` ganha `actions: Option<Vec<{id, label}>>` e um contexto opaco (`ctx`, o id
     da tarefa do aviso).
   - Sem actions, o comportamento é exatamente o de hoje.
   - Com actions:
     - Windows: toast próprio por protocolo, num novo `src-tauri/src/notification_toast.rs`.
     - Linux: `notify-rust` numa thread.
     - macOS: só o texto.
   - Em caso de falha, cai no envio de hoje.
2. **Rust — rota.**
   - Formato: `deskclock://reminder?action=<id>&n=<nonce>&ctx=<id da tarefa>`, em
     `handle_deep_link`.
   - Valida e consome o nonce.
   - Para as ações que abrem o app, traz a janela principal para a frente e emite
     `reminder:action {action, ctx}`, com pendente para o caso de o app ter sido aberto pelo link.
   - O despachante é um só, e o Linux chama ele direto.
3. **Domain.**
   - `INotifier.notify(title, body, actions?)`.
   - Mapa puro aviso → botões, em `forgetfulnessReminderMessages.ts`.
   - Regra pura "a ação ainda vale no estado atual?".
4. **Presentation.**
   - Hook `useReminderActions`, só na janela principal.
   - Ouve o evento e chama os use cases que já existem, via contexto. Iniciar tarefa = página
     Tarefas com o omnibox focado.
   - Deduplica o evento: o listen duplo do StrictMode já disparou evento duas vezes.
5. **Testes.**
   - Vitest: mapa de botões, regra de estado e hook (com notifier e evento mockados).
   - `cargo test`: parser da rota e nonce.
   - Gate: tsc, `pnpm test`, `pnpm lint`, format:check e code-quality-reviewer.
6. **Verificação manual no Windows (usuário):**
   - os botões no banner;
   - clique na Central de Ações com o app aberto;
   - clique na Central de Ações com o app fechado;
   - clique tardio, depois de mudar o estado.

## Achados da implementação

- **Arquivos.** O despachante, o nonce e o montador do link ficam em `src-tauri/src/reminder_link.rs`.
  O toast do Windows está em `notification_toast.rs`, o Linux em `notification_dbus.rs` e o envio em
  `show_notification` (`commands/system.rs`). No TS: a regra em
  `domain/usecases/tasks/reminderActions.ts`, os botões em `forgetfulnessReminderMessages.ts` e o
  hook em `useReminderActions.ts`.
- **Nonce:** `uuid` v4 (já era dependência direta), num `NonceStore` com teto de 64. O botão que só
  descarta não chega ao app no Windows, então o nonce dele nunca seria consumido. O teto impede a
  lista de crescer sem fim.
- **"Agora não" / "Continuar" no Windows** usam `activationType="system" arguments="dismiss"`, com o
  rótulo próprio em `content`. Por protocolo não daria: o callback do `tauri-plugin-single-instance`
  traz a janela para a frente a cada segunda instância, antes de o deeplink ser lido.
- **Corpo da notificação:** `action=open` só traz a janela, sem evento para o TS. No Linux, o clique
  no corpo é a ação `default` do XDG, registrada com o rótulo "Abrir", que os servidores não mostram
  como botão.
- **Pendente (`get_pending_reminder_action`) quase nunca é usado:** num boot frio pelo link, o nonce
  já não vale (vive em memória), e o Rust só abre o app. O pendente cobre o webview da janela
  principal que recarregou com o processo vivo. Nesse caso a tarefa ativa pode ainda não ter
  carregado, e a regra conservadora degrada para "só abre".
- **Mesma tarefa na pausada:** o `ctx` é o id do registro pausado no instante do aviso. Quem retomou
  e pausou de novo tem outro registro, e o botão antigo só abre o app (ver o comentário em
  `reminderActions.ts`).
- **"Parar"** chama `stopTask(false)` direto, como o atalho global. Não passa pela confirmação nem
  pelo preenchimento obrigatório do omnibox: o clique no botão já é a decisão.
- **"Iniciar tarefa":** a `OmniboxFocus` ganhou `"start"`. Quem consome o pedido é o `Omnibox`, que
  foca o campo do rascunho. O `useOmniboxRunningEdit` ignora esse pedido, porque o campo não é dele.
  Com tarefa ativa, o pedido é consumido sem foco.
- **Dedup no TS** pelo nonce: o evento e o pendente da mesma entrega, e o `listen` duplo do
  StrictMode.
- **Comando novo sob a ACL:** `get_pending_reminder_action` entrou em `generate_handler!`,
  `app_commands.rs` e `capabilities/default.json`. O
  `permissions/autogenerated/get_pending_reminder_action.toml` é gerado pelo build e vai junto no
  commit.
- **`notify-rust`** virou dependência direta só no Linux (`4.18`, features padrão, as mesmas do
  plugin). O `Cargo.lock` só ganhou a aresta, sem crate novo. O `windows` 0.61 ganhou as features
  `Foundation`, `Data_Xml_Dom` e `UI_Notifications`.
- **Não compilado para Windows:** a máquina não tem o MinGW (o `ring` não compila no
  `x86_64-pc-windows-gnu`). A função `notification_toast::show` foi verificada com `cargo check` num
  crate isolado contra o `windows` 0.61.3 no alvo Windows. O ramo Windows de `show_with_actions`
  (`commands/system.rs`) não foi compilado.

## Andamento

| Etapa              | Status   | Commit  | Observação                                       |
| ------------------ | -------- | ------- | ------------------------------------------------ |
| Spec e decisões    | feito    | 7404a9f | D1–D4                                            |
| Implementação      | feito    | 43420f5 | reviewer PASS; código Windows não compilado aqui |
| Verificação manual | pendente | —       | **próximo passo**: roteiro abaixo no Windows     |

### Roteiro da verificação manual (Windows)

Gere o build com a skill `windows-build`. Para provocar os avisos rápido, baixe os limites em
Configurações → Geral → Avisos (o ocioso no menor valor aceito; a pausada usa o mesmo limite).

1. **Compila no Windows** — o ramo `cfg(windows)` de `show_with_actions` e o
   `notification_toast::show` nunca foram compilados no WSL.
2. Ocioso: banner com "Iniciar tarefa" / "Agora não". "Iniciar tarefa" traz a janela com o
   omnibox focado; "Agora não" fecha sem trazer a janela.
3. Pausada: "Retomar" retoma; num aviso novo, "Parar" para.
4. Clique no corpo traz a janela principal.
5. Deixe o banner expirar e clique na Central de Ações, com o app aberto: a ação roda.
6. Feche o app e clique no botão na Central: o app abre e **não** age (nonce em memória).
7. Clique tardio: pause, espere o aviso, retome pela UI, clique "Retomar" no aviso antigo — só abre.
8. Confirme que "Agora não" com rótulo próprio (`activationType="system"`) funciona sem
   `scenario="reminder"`.

### Menores do reviewer deixados de lado (registro)

Nonce não consumido quando o envio cai no fallback ou a notificação fecha sem clique no Linux
(limitado pelo teto de 64); tupla vs. struct nos botões do Linux; filtro de `actions` vazio
duplicado em TS e Rust; falha do `resumeTask`/`stopTask` no clique é engolida sem log; sem teste do
`TauriNotifier` e do foco `"start"` no `Omnibox`.
