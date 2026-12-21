//! Rota `deskclock://reminder` — o clique nos botões dos avisos contra
//! esquecimento (`docs-internal/specs/notificacao-com-botoes.md`).
//!
//! No Windows o toast abre o link por protocolo; no Linux o callback do D-Bus
//! chama [`dispatch`] direto. Os dois passam pelo mesmo despachante.
//!
//! O `deskclock://` é público: qualquer página pode abrir
//! `deskclock://reminder?action=stop`. Por isso cada aviso leva um nonce
//! aleatório, guardado só em memória, que vale **uma vez**. Sem nonce válido, o
//! link só traz a janela principal para a frente.

use std::collections::VecDeque;
use std::sync::Mutex;

use tauri::{Emitter, Manager};

pub const ROUTE: &str = "reminder";
/// Clique no corpo da notificação.
pub const ACTION_OPEN: &str = "open";
/// Botão que só descarta ("Agora não", "Continuar").
pub const ACTION_DISMISS: &str = "dismiss";
/// Ações que o frontend executa. As outras, com nonce válido, só abrem o app.
const DISPATCHED_ACTIONS: &[&str] = &["start", "resume", "stop"];
pub const EVENT: &str = "reminder:action";
/// Avisos ainda clicáveis. São poucos por dia; o teto só impede crescer sem fim
/// quando o clique nunca vem (o botão que só descarta, no Windows, nem chega aqui).
const NONCE_CAPACITY: usize = 64;

#[derive(Default)]
pub struct NonceStore {
    issued: VecDeque<String>,
}

impl NonceStore {
    pub fn issue(&mut self, nonce: String) {
        if self.issued.len() >= NONCE_CAPACITY {
            self.issued.pop_front();
        }
        self.issued.push_back(nonce);
    }

    /// `true` só na primeira vez de um nonce emitido.
    pub fn consume(&mut self, nonce: &str) -> bool {
        match self.issued.iter().position(|n| n == nonce) {
            Some(i) => {
                self.issued.remove(i);
                true
            }
            None => false,
        }
    }
}

pub struct ReminderNonces(pub Mutex<NonceStore>);

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct ReminderActionPayload {
    pub action: String,
    pub ctx: Option<String>,
    pub nonce: String,
}

/// O clique entregue enquanto o webview da janela principal não ouvia.
pub struct PendingReminderAction(pub Mutex<Option<ReminderActionPayload>>);

#[tauri::command]
pub fn get_pending_reminder_action(
    state: tauri::State<PendingReminderAction>,
) -> Option<ReminderActionPayload> {
    state.0.lock().unwrap().take()
}

#[derive(Debug, PartialEq)]
pub enum ReminderOutcome {
    /// O botão só descartava: a notificação já fechou, não há o que abrir.
    Ignore,
    /// Nonce ausente, desconhecido ou já usado — ou clique no corpo.
    BringToFront,
    Dispatch(ReminderActionPayload),
}

/// Decide o que o clique faz e consome o nonce. Pura, exceto pelo `store`.
pub fn decide(
    action: Option<&str>,
    nonce: Option<&str>,
    ctx: Option<&str>,
    store: &mut NonceStore,
) -> ReminderOutcome {
    let valid = nonce.is_some_and(|n| store.consume(n));
    match action {
        Some(ACTION_DISMISS) => ReminderOutcome::Ignore,
        Some(a) if valid && DISPATCHED_ACTIONS.contains(&a) => {
            ReminderOutcome::Dispatch(ReminderActionPayload {
                action: a.to_string(),
                ctx: ctx.map(str::to_string),
                nonce: nonce.unwrap_or_default().to_string(),
            })
        }
        _ => ReminderOutcome::BringToFront,
    }
}

/// Gera e guarda o nonce de um aviso novo.
pub fn issue_nonce(app: &tauri::AppHandle) -> String {
    let nonce = uuid::Uuid::new_v4().simple().to_string();
    if let Some(state) = app.try_state::<ReminderNonces>() {
        state.0.lock().unwrap().issue(nonce.clone());
    }
    nonce
}

/// O despachante único: a rota do deeplink e o callback do D-Bus.
pub fn dispatch(
    app: &tauri::AppHandle,
    action: Option<&str>,
    nonce: Option<&str>,
    ctx: Option<&str>,
) {
    let outcome = match app.try_state::<ReminderNonces>() {
        Some(state) => decide(action, nonce, ctx, &mut state.0.lock().unwrap()),
        None => ReminderOutcome::BringToFront,
    };
    match outcome {
        ReminderOutcome::Ignore => log::info!("[notification] aviso descartado pelo botão"),
        ReminderOutcome::BringToFront => crate::bring_main_to_front(app),
        ReminderOutcome::Dispatch(payload) => {
            log::info!("[notification] botão do aviso: {}", payload.action);
            if let Some(state) = app.try_state::<PendingReminderAction>() {
                *state.0.lock().unwrap() = Some(payload.clone());
            }
            crate::bring_main_to_front(app);
            let _ = app.emit(EVENT, &payload);
        }
    }
}

/// Percent-encoding de tudo fora do conjunto "unreserved" da RFC 3986.
fn encode(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for b in value.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.' | b'_' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// O link de um botão (ou do corpo, com [`ACTION_OPEN`]).
pub fn link(action: &str, nonce: &str, ctx: Option<&str>) -> String {
    let mut url = format!(
        "deskclock://{ROUTE}?action={}&n={}",
        encode(action),
        encode(nonce)
    );
    if let Some(ctx) = ctx {
        url.push_str("&ctx=");
        url.push_str(&encode(ctx));
    }
    url
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store_with(nonce: &str) -> NonceStore {
        let mut store = NonceStore::default();
        store.issue(nonce.to_string());
        store
    }

    #[test]
    fn nonce_vale_uma_vez() {
        let mut store = store_with("abc");
        assert!(!store.consume("xyz"));
        assert!(store.consume("abc"));
        assert!(!store.consume("abc"));
    }

    #[test]
    fn nonce_mais_antigo_sai_quando_enche() {
        let mut store = NonceStore::default();
        for i in 0..=NONCE_CAPACITY {
            store.issue(i.to_string());
        }
        assert!(!store.consume("0"));
        assert!(store.consume("1"));
        assert!(store.consume(&NONCE_CAPACITY.to_string()));
    }

    #[test]
    fn acao_com_nonce_valido_e_despachada_uma_vez() {
        let mut store = store_with("n1");
        let expected = ReminderOutcome::Dispatch(ReminderActionPayload {
            action: "stop".into(),
            ctx: Some("t1".into()),
            nonce: "n1".into(),
        });
        assert_eq!(
            decide(Some("stop"), Some("n1"), Some("t1"), &mut store),
            expected
        );
        assert_eq!(
            decide(Some("stop"), Some("n1"), Some("t1"), &mut store),
            ReminderOutcome::BringToFront
        );
    }

    #[test]
    fn sem_nonce_valido_so_traz_a_janela() {
        let mut store = store_with("n1");
        assert_eq!(
            decide(Some("stop"), None, None, &mut store),
            ReminderOutcome::BringToFront
        );
        assert_eq!(
            decide(Some("resume"), Some("outro"), None, &mut store),
            ReminderOutcome::BringToFront
        );
    }

    #[test]
    fn corpo_e_acao_desconhecida_so_trazem_a_janela() {
        let mut store = store_with("n1");
        assert_eq!(
            decide(Some(ACTION_OPEN), Some("n1"), None, &mut store),
            ReminderOutcome::BringToFront
        );
        let mut store = store_with("n2");
        assert_eq!(
            decide(Some("apagar"), Some("n2"), None, &mut store),
            ReminderOutcome::BringToFront
        );
        assert_eq!(
            decide(None, None, None, &mut store),
            ReminderOutcome::BringToFront
        );
    }

    #[test]
    fn descartar_nao_abre_e_consome_o_nonce() {
        let mut store = store_with("n1");
        assert_eq!(
            decide(Some(ACTION_DISMISS), Some("n1"), None, &mut store),
            ReminderOutcome::Ignore
        );
        assert!(!store.consume("n1"));
        assert_eq!(
            decide(Some(ACTION_DISMISS), None, None, &mut store),
            ReminderOutcome::Ignore
        );
    }

    #[test]
    fn link_codifica_o_contexto() {
        assert_eq!(
            link("stop", "n1", Some("a b&c=d")),
            "deskclock://reminder?action=stop&n=n1&ctx=a%20b%26c%3Dd"
        );
        assert_eq!(
            link("open", "n1", None),
            "deskclock://reminder?action=open&n=n1"
        );
    }
}
