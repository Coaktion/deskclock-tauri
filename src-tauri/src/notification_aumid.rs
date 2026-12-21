//! Registro do AppUserModelID do app no Windows, sem o qual a notificação do
//! sistema é descartada calada.
//!
//! No app instalado, o `tauri-plugin-notification` envia com o `identifier` do
//! `tauri.conf.json` como AppUserModelID. O Windows só exibe a notificação de um
//! ID conhecido: o de um atalho do Menu Iniciar ou o desta chave. O instalador
//! NSIS grava o ID no atalho só na instalação nova — na atualização ele não refaz
//! o atalho, e quem veio de uma versão antiga ficava sem aviso nenhum. Registrar
//! a chave a cada boot não depende do atalho nem de administrador (HKCU), e é o
//! mesmo caminho de Firefox e outros apps desktop.

#[cfg(target_os = "windows")]
pub fn register(identifier: &str, display_name: &str) {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let path = format!(r"Software\Classes\AppUserModelId\{identifier}");
    let result = RegKey::predef(HKEY_CURRENT_USER)
        .create_subkey(&path)
        .and_then(|(key, _)| key.set_value("DisplayName", &display_name));
    if let Err(e) = result {
        log::warn!("[notification] AppUserModelID não registrado ({path}): {e}");
    }
}
