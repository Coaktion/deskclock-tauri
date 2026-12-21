//! Notificação com botões no Linux, pelo D-Bus do `notify-rust`
//! (`docs-internal/specs/notificacao-com-botoes.md`).
//!
//! Cada aviso espera o clique numa thread própria; o callback chama o mesmo
//! despachante da rota `deskclock://reminder`. O que acontece com o clique
//! depois que o banner some depende do servidor de notificações: melhor esforço.

use crate::reminder_link::{self, ACTION_OPEN};

/// A chave que o padrão XDG reserva para o clique no corpo — não vira botão.
const XDG_DEFAULT_ACTION: &str = "default";
/// O que o `notify-rust` entrega quando a notificação fecha sem clique.
const CLOSED: &str = "__closed";

pub fn show(
    app: &tauri::AppHandle,
    title: &str,
    body: &str,
    buttons: &[(String, String)],
    nonce: String,
    ctx: Option<String>,
) -> Result<(), String> {
    let mut notification = notify_rust::Notification::new();
    notification
        .appname(&app.package_info().name)
        .summary(title)
        .body(body)
        .action(XDG_DEFAULT_ACTION, "Abrir");
    for (id, label) in buttons {
        notification.action(id, label);
    }
    let handle = notification.show().map_err(|e| e.to_string())?;
    let app = app.clone();
    std::thread::spawn(move || {
        handle.wait_for_action(|action| {
            if action == CLOSED {
                return;
            }
            let action = if action == XDG_DEFAULT_ACTION {
                ACTION_OPEN
            } else {
                action
            };
            reminder_link::dispatch(&app, Some(action), Some(&nonce), ctx.as_deref());
        });
    });
    Ok(())
}
