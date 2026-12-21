use tauri::{Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[derive(serde::Deserialize)]
pub struct ShortcutEntry {
    pub action: String,
    pub accelerator: String,
}

#[tauri::command]
pub fn update_shortcuts(
    app: tauri::AppHandle,
    shortcuts: Vec<ShortcutEntry>,
) -> Result<Vec<String>, String> {
    app.global_shortcut()
        .unregister_all()
        .map_err(|e| e.to_string())?;

    let mut failed: Vec<String> = Vec::new();

    for entry in shortcuts {
        if entry.accelerator.is_empty() {
            continue;
        }
        let action = entry.action.clone();
        let app_handle = app.clone();
        if let Err(e) =
            app.global_shortcut()
                .on_shortcut(entry.accelerator.as_str(), move |_, _, event| {
                    if event.state() != ShortcutState::Pressed {
                        return;
                    }
                    match action.as_str() {
                        "toggle-task" => {
                            let _ = app_handle.emit("shortcut:toggle-task", ());
                        }
                        "stop-task" => {
                            let _ = app_handle.emit("shortcut:stop-task", ());
                        }
                        "toggle-overlay" => {
                            toggle_overlay_windows(&app_handle);
                        }
                        "toggle-window" => {
                            if let Some(w) = app_handle.get_webview_window("main") {
                                if w.is_visible().unwrap_or(false) {
                                    let _ = w.hide();
                                } else {
                                    let _ = w.show();
                                    let _ = w.set_focus();
                                }
                            }
                        }
                        _ => {}
                    }
                })
        {
            eprintln!("Failed to register shortcut '{}': {}", entry.accelerator, e);
            failed.push(entry.accelerator);
        }
    }
    Ok(failed)
}

/// Mesma ação do atalho `toggle-overlay`, para o botão de Configurações e a API
/// local. Devolve se o compacto ficou visível — a API não tem outro jeito de
/// saber se mostrou ou escondeu.
#[tauri::command]
pub fn toggle_overlay(app: tauri::AppHandle) -> bool {
    toggle_overlay_windows(&app)
}

/// Liga ou desliga o "Esconder em tela cheia". Sem efeito fora do Windows.
#[tauri::command]
pub fn set_overlay_hide_on_fullscreen(enabled: bool) {
    #[cfg(target_os = "windows")]
    crate::fullscreen::set_enabled(enabled);
    #[cfg(not(target_os = "windows"))]
    let _ = enabled;
}

/// Esconder o compacto leva o popup junto: aberto sem o compacto, ele ficaria
/// flutuando sem o botão que o ancora.
fn toggle_overlay_windows(app: &tauri::AppHandle) -> bool {
    let Some(compact) = app.get_webview_window("overlay-compact") else {
        return false;
    };
    let visible = if compact.is_visible().unwrap_or(false) {
        let _ = compact.hide();
        if let Some(popup) = app.get_webview_window("overlay-popup") {
            let _ = popup.hide();
        }
        false
    } else {
        // Escondido pela tela cheia, o compacto ainda consta visível no tao, que
        // ignoraria o `show`; o `hide` acerta a marca (ver `fullscreen::windows`).
        #[cfg(target_os = "windows")]
        let _ = compact.hide();
        let _ = compact.show();
        true
    };
    // Depois de agir: uma leitura da tela cheia no meio do caminho não volta a
    // tomar para si o overlay que o usuário acabou de mostrar ou esconder.
    #[cfg(target_os = "windows")]
    crate::fullscreen::user_toggled();
    visible
}
