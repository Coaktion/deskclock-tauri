/// Retorna o identificador de plataforma compatível com a convenção Node.js/Electron.
/// Valores: "win32" | "darwin" | "linux"
#[tauri::command]
pub fn get_platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "win32"
    } else if cfg!(target_os = "macos") {
        "darwin"
    } else {
        "linux"
    }
}

/// Detecta o display server no Linux.
/// Retorna "wayland" se WAYLAND_DISPLAY estiver definido, "x11" caso contrário.
/// Em outras plataformas retorna "".
#[tauri::command]
pub fn get_display_server() -> &'static str {
    #[cfg(target_os = "linux")]
    {
        if std::env::var("WAYLAND_DISPLAY").is_ok() {
            return "wayland";
        }
        return "x11";
    }
    #[cfg(not(target_os = "linux"))]
    ""
}

/// Abre uma URL no navegador padrão do sistema operacional.
/// Substitui `tauri-plugin-opener` para evitar problemas de escopo de permissão.
#[tauri::command]
pub fn open_in_browser(url: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        // CREATE_NO_WINDOW impede que uma janela de console pisque na tela ao spawnar o processo
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        std::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-WindowStyle",
                "Hidden",
                "-Command",
                &format!("Start-Process \"{}\"", url.replace('"', "\\\"")),
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Abre um arquivo ou pasta no explorador de arquivos padrão do sistema.
#[tauri::command]
pub fn open_in_file_manager(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        std::process::Command::new("explorer")
            .arg(&path)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn save_file(path: String, content: Vec<u8>) -> Result<(), String> {
    std::fs::write(&path, content).map_err(|e| e.to_string())
}

/// Registra no log da aplicação uma mensagem reportada pelo frontend. O frontend
/// não tem acesso ao target de arquivo do tauri-plugin-log; em builds de release
/// este é o único caminho para persistir eventos (ex.: retries/falhas de carga do
/// banco/migrations) que de outra forma seriam invisíveis. `level` desconhecido
/// cai em info.
#[tauri::command]
pub fn log_frontend(level: String, context: String, message: String) {
    match level.as_str() {
        "error" => log::error!("[frontend:{context}] {message}"),
        "warn" => log::warn!("[frontend:{context}] {message}"),
        _ => log::info!("[frontend:{context}] {message}"),
    }
}

/// Notificação do sistema (avisos contra esquecimento, T8). Sai pelo Rust, e não
/// pelo `window.Notification` do plugin no frontend: aquele caminho não devolve
/// erro, e no Windows o aviso sumia sem deixar rastro. Aqui o envio e a falha
/// ficam no log.
#[tauri::command]
pub fn show_notification(app: tauri::AppHandle, title: String, body: String) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    match app
        .notification()
        .builder()
        .title(&title)
        .body(&body)
        .show()
    {
        Ok(()) => {
            log::info!("[notification] enviada: {title}");
            Ok(())
        }
        Err(e) => {
            log::error!("[notification] falhou ({title}): {e}");
            Err(e.to_string())
        }
    }
}
