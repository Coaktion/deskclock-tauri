/// Janelas do shell que cobrem o monitor por instantes: alternador do Alt+Tab,
/// visão de tarefas e as superfícies do sistema (Iniciar, pesquisa, recorte de
/// tela). Não são a tela cheia de ninguém e, contadas como janela comum, trariam
/// o overlay de volta no meio do Alt+Tab. App UWP não entra aqui: a janela dele
/// em primeiro plano é a `ApplicationFrameWindow`.
const TRANSIENT_SHELL_CLASSES: &[&str] = &[
    "XamlExplorerHostIslandWindow",
    "MultitaskingViewFrame",
    "ForegroundStaging",
    "TaskSwitcherWnd",
    "Windows.UI.Core.CoreWindow",
];

/// A área de trabalho cobre o monitor inteiro, mas não é tela cheia.
const DESKTOP_CLASSES: &[&str] = &["WorkerW", "Progman"];

/// Leituras seguidas do timer, sem tela cheia, até o overlay voltar.
const UNCOVERED_READINGS_TO_SHOW: u8 = 2;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

impl Rect {
    fn covers(&self, other: &Rect) -> bool {
        self.left <= other.left
            && self.top <= other.top
            && self.right >= other.right
            && self.bottom >= other.bottom
    }
}

/// Retrato de uma janela no instante da leitura. `id` e `monitor` são os
/// handles do Windows como inteiros.
#[derive(Debug, Clone)]
pub struct WindowSnapshot {
    pub id: isize,
    pub monitor: isize,
    pub rect: Rect,
    pub monitor_rect: Rect,
    pub class: String,
    pub own_process: bool,
    pub visible: bool,
    pub minimized: bool,
    pub cloaked: bool,
    pub maximized: bool,
    pub has_caption: bool,
}

impl WindowSnapshot {
    /// Janela que não diz nada sobre a tela cheia: a do próprio app e as
    /// transitórias do shell.
    pub fn is_neutral(&self) -> bool {
        self.own_process || TRANSIENT_SHELL_CLASSES.contains(&self.class.as_str())
    }

    fn covers_monitor(&self, monitor: isize) -> bool {
        self.monitor == monitor
            && !self.is_neutral()
            && !DESKTOP_CLASSES.contains(&self.class.as_str())
            && self.visible
            && !self.minimized
            && !self.cloaked
            && is_fullscreen(self)
    }
}

/// Com a barra de tarefas em ocultação automática, a maximizada também cobre o
/// monitor inteiro; o que a separa da tela cheia é a barra de título.
pub fn is_fullscreen(window: &WindowSnapshot) -> bool {
    window.rect.covers(&window.monitor_rect) && !(window.maximized && window.has_caption)
}

/// A janela em tela cheia que cobre o overlay, ou `None`. `remembered` é a
/// devolvida na leitura anterior, relida agora: é ela que mantém o overlay
/// escondido quando o foco vai a outro monitor.
pub fn covering_window(
    overlay_monitor: isize,
    foreground: Option<&WindowSnapshot>,
    remembered: Option<&WindowSnapshot>,
) -> Option<isize> {
    let candidate = match foreground {
        Some(window) if !window.is_neutral() && window.monitor == overlay_monitor => Some(window),
        _ => remembered,
    };
    candidate
        .filter(|window| window.covers_monitor(overlay_monitor))
        .map(|window| window.id)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reading {
    /// Troca de janela em primeiro plano.
    ForegroundChange,
    Timer,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    Hide,
    Show,
    Nothing,
}

#[derive(Debug, Default)]
pub struct Policy {
    was_covered: bool,
    hidden_by_us: bool,
    uncovered_readings: u8,
}

impl Policy {
    pub const fn new() -> Self {
        Self {
            was_covered: false,
            hidden_by_us: false,
            uncovered_readings: 0,
        }
    }

    /// Age só na mudança de estado: enquanto coberto não faz nada, e é isso que
    /// deixa visível o overlay chamado pelo atalho durante a tela cheia.
    pub fn tick(&mut self, reading: Reading, covered: bool, visible: bool) -> Action {
        if covered {
            self.uncovered_readings = 0;
            if self.was_covered {
                return Action::Nothing;
            }
            self.was_covered = true;
            self.hidden_by_us = visible;
            return if visible {
                Action::Hide
            } else {
                Action::Nothing
            };
        }
        // Só o timer conta: a troca de foco e o tique podem cair juntos, e duas
        // leituras no mesmo instante não provam que a tela cheia acabou.
        if !self.was_covered || reading != Reading::Timer {
            return Action::Nothing;
        }
        self.uncovered_readings += 1;
        if self.uncovered_readings < UNCOVERED_READINGS_TO_SHOW {
            return Action::Nothing;
        }
        self.release()
    }

    /// Zera o estado e devolve o overlay que ela tenha escondido.
    pub fn release(&mut self) -> Action {
        let hidden_by_us = self.hidden_by_us;
        *self = Self::new();
        if hidden_by_us {
            Action::Show
        } else {
            Action::Nothing
        }
    }

    /// O usuário assumiu a visibilidade: não há mais o que devolver ao sair.
    pub fn user_toggled(&mut self) {
        self.hidden_by_us = false;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const OVERLAY_MONITOR: isize = 1;
    const OTHER_MONITOR: isize = 2;

    const MONITOR_RECT: Rect = Rect {
        left: 0,
        top: 0,
        right: 1920,
        bottom: 1080,
    };

    fn fullscreen(id: isize) -> WindowSnapshot {
        WindowSnapshot {
            id,
            monitor: OVERLAY_MONITOR,
            rect: MONITOR_RECT,
            monitor_rect: MONITOR_RECT,
            class: "Chrome_WidgetWin_1".to_string(),
            own_process: false,
            visible: true,
            minimized: false,
            cloaked: false,
            maximized: false,
            has_caption: false,
        }
    }

    fn common(id: isize) -> WindowSnapshot {
        WindowSnapshot {
            rect: Rect {
                left: 100,
                top: 100,
                right: 900,
                bottom: 700,
            },
            has_caption: true,
            ..fullscreen(id)
        }
    }

    fn with_class(window: WindowSnapshot, class: &str) -> WindowSnapshot {
        WindowSnapshot {
            class: class.to_string(),
            ..window
        }
    }

    fn on_other_monitor(window: WindowSnapshot) -> WindowSnapshot {
        WindowSnapshot {
            monitor: OTHER_MONITOR,
            ..window
        }
    }

    #[test]
    fn tela_cheia_cobre_o_monitor_inteiro() {
        assert!(is_fullscreen(&fullscreen(1)));
        assert!(!is_fullscreen(&common(1)));
        for rect in [
            Rect {
                left: 1,
                ..MONITOR_RECT
            },
            Rect {
                top: 1,
                ..MONITOR_RECT
            },
            Rect {
                right: 1919,
                ..MONITOR_RECT
            },
            // Barra de tarefas fixa.
            Rect {
                bottom: 1032,
                ..MONITOR_RECT
            },
        ] {
            assert!(!is_fullscreen(&WindowSnapshot {
                rect,
                ..fullscreen(1)
            }));
        }
    }

    #[test]
    fn maximizada_com_barra_de_titulo_nao_e_tela_cheia() {
        // Barra de tarefas em ocultação automática: a borda passa do monitor.
        let maximized = WindowSnapshot {
            rect: Rect {
                left: -8,
                top: -8,
                right: 1928,
                bottom: 1088,
            },
            maximized: true,
            has_caption: true,
            ..fullscreen(1)
        };
        assert!(!is_fullscreen(&maximized));
        // F11 sobre a maximizada: o navegador tira a barra de título.
        assert!(is_fullscreen(&WindowSnapshot {
            has_caption: false,
            ..maximized.clone()
        }));
        // Há jogo sem borda que mantém o estilo, mas não o estado maximizado.
        assert!(is_fullscreen(&WindowSnapshot {
            maximized: false,
            ..maximized
        }));
    }

    #[test]
    fn tela_cheia_em_primeiro_plano_so_cobre_no_monitor_do_overlay() {
        let window = fullscreen(7);
        assert_eq!(
            covering_window(OVERLAY_MONITOR, Some(&window), None),
            Some(7)
        );
        let elsewhere = on_other_monitor(window);
        assert_eq!(
            covering_window(OVERLAY_MONITOR, Some(&elsewhere), None),
            None
        );
    }

    #[test]
    fn foco_em_outro_monitor_mantem_a_tela_cheia_lembrada() {
        let video = fullscreen(7);
        let focus = on_other_monitor(common(8));
        assert_eq!(
            covering_window(OVERLAY_MONITOR, Some(&focus), Some(&video)),
            Some(7)
        );
        assert_eq!(covering_window(OVERLAY_MONITOR, Some(&focus), None), None);
    }

    #[test]
    fn tela_cheia_lembrada_deixa_de_valer_quando_muda() {
        let video = fullscreen(7);
        let gone = [
            WindowSnapshot {
                visible: false,
                ..video.clone()
            },
            WindowSnapshot {
                minimized: true,
                ..video.clone()
            },
            // Outra área de trabalho virtual.
            WindowSnapshot {
                cloaked: true,
                ..video.clone()
            },
            common(7),
            on_other_monitor(video),
        ];
        let neutral = with_class(fullscreen(9), "MultitaskingViewFrame");
        let elsewhere = on_other_monitor(common(8));
        for remembered in &gone {
            for foreground in [None, Some(&neutral), Some(&elsewhere)] {
                assert_eq!(
                    covering_window(OVERLAY_MONITOR, foreground, Some(remembered)),
                    None,
                    "{remembered:?}"
                );
            }
        }
    }

    #[test]
    fn janela_do_app_e_do_shell_mantem_o_estado_anterior() {
        let video = fullscreen(7);
        let own = WindowSnapshot {
            own_process: true,
            ..fullscreen(8)
        };
        let mut neutral = vec![own];
        for class in TRANSIENT_SHELL_CLASSES {
            neutral.push(with_class(fullscreen(9), class));
        }
        for window in &neutral {
            assert_eq!(
                covering_window(OVERLAY_MONITOR, Some(window), Some(&video)),
                Some(7),
                "{}",
                window.class
            );
            // Em tela cheia ela mesma, não conta como entrada.
            assert_eq!(covering_window(OVERLAY_MONITOR, Some(window), None), None);
        }
    }

    #[test]
    fn sem_janela_em_primeiro_plano_mantem_o_estado_anterior() {
        let video = fullscreen(7);
        assert_eq!(
            covering_window(OVERLAY_MONITOR, None, Some(&video)),
            Some(7)
        );
        assert_eq!(covering_window(OVERLAY_MONITOR, None, None), None);
    }

    #[test]
    fn janela_comum_ou_area_de_trabalho_no_monitor_do_overlay_descobre() {
        let video = fullscreen(7);
        for foreground in [
            common(8),
            with_class(fullscreen(9), "WorkerW"),
            with_class(fullscreen(9), "Progman"),
        ] {
            assert_eq!(
                covering_window(OVERLAY_MONITOR, Some(&foreground), Some(&video)),
                None
            );
        }
    }

    /// Uma leitura do timer, com o overlay na visibilidade dada.
    fn timer(policy: &mut Policy, covered: bool, visible: bool) -> Action {
        policy.tick(Reading::Timer, covered, visible)
    }

    #[test]
    fn esconde_na_entrada_e_reexibe_na_segunda_leitura_da_saida() {
        let mut policy = Policy::new();
        assert_eq!(timer(&mut policy, false, true), Action::Nothing);
        assert_eq!(timer(&mut policy, true, true), Action::Hide);
        assert_eq!(timer(&mut policy, true, false), Action::Nothing);
        assert_eq!(timer(&mut policy, false, false), Action::Nothing);
        assert_eq!(timer(&mut policy, false, false), Action::Show);
        assert_eq!(timer(&mut policy, false, true), Action::Nothing);
        assert_eq!(timer(&mut policy, true, true), Action::Hide);
    }

    #[test]
    fn a_troca_de_janela_esconde_na_hora_mas_nao_conta_para_a_volta() {
        let mut policy = Policy::new();
        let event = Reading::ForegroundChange;
        assert_eq!(policy.tick(event, true, true), Action::Hide);
        assert_eq!(policy.tick(event, false, false), Action::Nothing);
        assert_eq!(policy.tick(event, false, false), Action::Nothing);
        assert_eq!(timer(&mut policy, false, false), Action::Nothing);
        assert_eq!(policy.tick(event, false, false), Action::Nothing);
        assert_eq!(timer(&mut policy, false, false), Action::Show);
    }

    #[test]
    fn leitura_coberta_no_meio_recomeca_a_contagem() {
        let mut policy = Policy::new();
        timer(&mut policy, true, true);
        timer(&mut policy, false, false);
        assert_eq!(
            policy.tick(Reading::ForegroundChange, true, false),
            Action::Nothing
        );
        assert_eq!(timer(&mut policy, false, false), Action::Nothing);
        assert_eq!(timer(&mut policy, false, false), Action::Show);
    }

    #[test]
    fn overlay_ja_escondido_pelo_usuario_nao_reaparece() {
        let mut policy = Policy::new();
        assert_eq!(timer(&mut policy, true, false), Action::Nothing);
        timer(&mut policy, false, false);
        assert_eq!(timer(&mut policy, false, false), Action::Nothing);
    }

    #[test]
    fn overlay_chamado_na_tela_cheia_fica_ate_a_proxima_entrada() {
        let mut policy = Policy::new();
        timer(&mut policy, true, true);
        policy.user_toggled();
        assert_eq!(timer(&mut policy, true, true), Action::Nothing);
        timer(&mut policy, false, true);
        assert_eq!(timer(&mut policy, false, true), Action::Nothing);
        assert_eq!(timer(&mut policy, true, true), Action::Hide);
    }

    #[test]
    fn mostrar_e_esconder_na_tela_cheia_nao_reaparece_na_saida() {
        let mut policy = Policy::new();
        timer(&mut policy, true, true);
        policy.user_toggled();
        policy.user_toggled();
        timer(&mut policy, false, false);
        assert_eq!(timer(&mut policy, false, false), Action::Nothing);
    }

    #[test]
    fn desligar_devolve_so_o_que_a_politica_escondeu() {
        let mut policy = Policy::new();
        assert_eq!(policy.release(), Action::Nothing);
        timer(&mut policy, true, true);
        assert_eq!(policy.release(), Action::Show);
        assert_eq!(policy.release(), Action::Nothing);
        // Religar com a tela cheia em curso conta como entrada.
        assert_eq!(timer(&mut policy, true, true), Action::Hide);
        policy.user_toggled();
        assert_eq!(policy.release(), Action::Nothing);
    }
}
