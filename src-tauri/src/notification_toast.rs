//! Toast do Windows com botões, montado à mão
//! (`docs-internal/specs/notificacao-com-botoes.md`).
//!
//! O `tauri-plugin-notification` não tem botões no desktop, e o
//! `wait_for_action` do `notify-rust` perde o clique feito na Central de Ações
//! (o canal morre quando o banner expira). Aqui o corpo e cada botão usam
//! **ativação por protocolo**: o Windows abre `deskclock://reminder?…`, que o
//! app trata pelo deep-link + single-instance. Funciona no banner, na Central e
//! com o app fechado, sem handler vivo no processo.
//!
//! O botão que só descarta usa a ativação `system` com `dismiss`: o próprio
//! Windows fecha o toast, sem abrir link — por protocolo, o single-instance
//! traria a janela para a frente, o que o "Agora não" não deve fazer.
//!
//! Fora do Windows só o montador do XML compila, para o teste.
#![cfg_attr(not(windows), allow(dead_code))]

use crate::reminder_link::{self, ACTION_DISMISS, ACTION_OPEN};

pub struct ToastButton<'a> {
    pub id: &'a str,
    pub label: &'a str,
}

fn xml_escape(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for c in value.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(c),
        }
    }
    out
}

/// O XML do toast. Pura, para o teste rodar fora do Windows.
pub fn toast_xml(
    title: &str,
    body: &str,
    buttons: &[ToastButton],
    nonce: &str,
    ctx: Option<&str>,
) -> String {
    let actions: String = buttons
        .iter()
        .map(|b| {
            let label = xml_escape(b.label);
            if b.id == ACTION_DISMISS {
                format!(
                    r#"<action content="{label}" activationType="system" arguments="dismiss"/>"#
                )
            } else {
                let uri = xml_escape(&reminder_link::link(b.id, nonce, ctx));
                format!(
                    r#"<action content="{label}" activationType="protocol" arguments="{uri}"/>"#
                )
            }
        })
        .collect();
    format!(
        concat!(
            r#"<toast activationType="protocol" launch="{launch}">"#,
            r#"<visual><binding template="ToastGeneric"><text>{title}</text><text>{body}</text></binding></visual>"#,
            r#"<actions>{actions}</actions>"#,
            r#"</toast>"#
        ),
        launch = xml_escape(&reminder_link::link(ACTION_OPEN, nonce, ctx)),
        title = xml_escape(title),
        body = xml_escape(body),
        actions = actions,
    )
}

/// Mostra o toast com o AppUserModelID que o `notification_aumid` registra a
/// cada boot — o mesmo `identifier` do `tauri.conf.json`.
#[cfg(windows)]
pub fn show(app_id: &str, xml: &str) -> windows::core::Result<()> {
    use windows::core::HSTRING;
    use windows::Data::Xml::Dom::XmlDocument;
    use windows::UI::Notifications::{ToastNotification, ToastNotificationManager};

    let doc = XmlDocument::new()?;
    doc.LoadXml(&HSTRING::from(xml))?;
    let toast = ToastNotification::CreateToastNotification(&doc)?;
    ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(app_id))?.Show(&toast)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn corpo_e_botoes_abrem_por_protocolo_e_descartar_e_do_sistema() {
        let xml = toast_xml(
            "Timer rodando há 4h",
            r#""Revisar <PR>" — parar"#,
            &[
                ToastButton {
                    id: "stop",
                    label: "Parar",
                },
                ToastButton {
                    id: "dismiss",
                    label: "Continuar",
                },
            ],
            "n1",
            Some("t1"),
        );
        assert!(xml.contains(
            r#"<toast activationType="protocol" launch="deskclock://reminder?action=open&amp;n=n1&amp;ctx=t1">"#
        ));
        assert!(xml.contains(
            r#"<action content="Parar" activationType="protocol" arguments="deskclock://reminder?action=stop&amp;n=n1&amp;ctx=t1"/>"#
        ));
        assert!(xml.contains(
            r#"<action content="Continuar" activationType="system" arguments="dismiss"/>"#
        ));
        assert!(xml.contains("<text>&quot;Revisar &lt;PR&gt;&quot; — parar</text>"));
    }

    #[test]
    fn sem_contexto_o_link_nao_leva_ctx() {
        let xml = toast_xml(
            "Nada rodando há 30m",
            "Inicie",
            &[ToastButton {
                id: "start",
                label: "Iniciar tarefa",
            }],
            "n1",
            None,
        );
        assert!(xml.contains(r#"arguments="deskclock://reminder?action=start&amp;n=n1"/>"#));
    }
}
