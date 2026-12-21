//! Esconde o overlay enquanto há uma janela em tela cheia no monitor dele. Só no
//! Windows; a decisão fica em `policy`, sem API do sistema, para o `cargo test`
//! do CI (Ubuntu) cobri-la. Ver `docs-internal/specs/overlay-tela-cheia.md`.

#[cfg(any(windows, test))]
mod policy;
#[cfg(windows)]
mod windows;

// `self::` porque a crate `windows` tem o mesmo nome do módulo.
#[cfg(windows)]
pub use self::windows::{
    on_foreground_change, set_enabled, sync_timer, user_toggled, SYNC_MESSAGE,
};
