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

## Andamento

| Etapa              | Status   | Commit | Observação |
| ------------------ | -------- | ------ | ---------- |
| Spec e decisões    | feito    | —      | D1–D4      |
| Implementação      | pendente | —      |            |
| Verificação manual | pendente | —      | Windows    |
