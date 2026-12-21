use std::sync::{Mutex, MutexGuard};

use ::windows::core::BOOL;
use ::windows::Win32::Foundation::{HWND, LPARAM, RECT, WPARAM};
use ::windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
use ::windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use ::windows::Win32::System::Threading::GetCurrentThreadId;
use ::windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetClassNameW, GetForegroundWindow, GetWindowLongW, GetWindowRect,
    GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, IsZoomed, KillTimer,
    PeekMessageW, PostThreadMessageW, SetTimer, SetWindowPos, ShowWindow, GWL_EXSTYLE, GWL_STYLE,
    HWND_TOPMOST, MSG, PM_NOREMOVE, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SW_HIDE,
    SW_SHOWNOACTIVATE, WM_APP, WS_CAPTION, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
};
use tauri::{Emitter, Manager};

use super::policy::{covering_window, Action, Policy, Reading, Rect, WindowSnapshot};

/// Avisa a thread de `keep_overlays_topmost` que o toggle mudou: timer sem
/// janela só pode ser criado e encerrado pela thread dona dele.
pub const SYNC_MESSAGE: u32 = WM_APP + 1;

const READING_INTERVAL_MS: u32 = 500;

/// O popup se esconde sozinho ao receber este evento, para poder recusar quando
/// está com a pergunta de reunião na tela. Espelha `OVERLAY_EVENTS` no TS.
const POPUP_HIDE_EVENT: &str = "overlay-popup:hide-for-fullscreen";

struct Watcher {
    enabled: bool,
    thread_id: Option<u32>,
    timer_id: Option<usize>,
    /// Handle da janela em tela cheia da última leitura.
    covering: Option<isize>,
    policy: Policy,
}

/// Nunca segure a trava durante chamada de janela: ela pode depender da thread
/// principal, que espera por esta mesma trava em `user_toggled`.
static WATCHER: Mutex<Watcher> = Mutex::new(Watcher {
    enabled: false,
    thread_id: None,
    timer_id: None,
    covering: None,
    policy: Policy::new(),
});

fn watcher() -> MutexGuard<'static, Watcher> {
    WATCHER.lock().unwrap_or_else(|e| e.into_inner())
}

/// Liga ou desliga, de qualquer thread. Se a thread dos overlays ainda não
/// existe, o valor fica gravado e ela o lê em `sync_timer` ao nascer.
pub fn set_enabled(enabled: bool) {
    let thread_id = {
        let mut watcher = watcher();
        watcher.enabled = enabled;
        watcher.thread_id
    };
    let Some(thread_id) = thread_id else { return };
    if let Err(e) = unsafe { PostThreadMessageW(thread_id, SYNC_MESSAGE, WPARAM(0), LPARAM(0)) } {
        log::warn!("[fullscreen] aviso à thread dos overlays falhou: {e}");
    }
}

/// O usuário mostrou ou escondeu o overlay (atalho, botão ou API).
pub fn user_toggled() {
    watcher().policy.user_toggled();
}

/// Põe o timer de acordo com o toggle. Só a thread dos overlays chama: uma vez
/// antes do laço de mensagens e a cada `SYNC_MESSAGE`.
pub fn sync_timer(app: &tauri::AppHandle) {
    // Força a criação da fila antes de publicar o id da thread; sem ela, o
    // PostThreadMessageW de `set_enabled` falharia e o valor se perderia.
    let mut msg = MSG::default();
    let _ = unsafe { PeekMessageW(&mut msg, None, WM_APP, WM_APP, PM_NOREMOVE) };

    let (enabled, timer_id) = {
        let mut watcher = watcher();
        watcher.thread_id = Some(unsafe { GetCurrentThreadId() });
        (watcher.enabled, watcher.timer_id)
    };
    match (enabled, timer_id) {
        (true, None) => {
            // A tela cheia pode já estar em curso com o foco no próprio app — o
            // boot e o clique no toggle são assim —, e aí ela nunca seria vista
            // em primeiro plano.
            let covering = compact_window(app).and_then(find_covering_window);
            // Sem janela, o Windows ignora o id pedido e devolve o dele.
            let timer = unsafe { SetTimer(None, 0, READING_INTERVAL_MS, Some(timer_proc)) };
            if timer == 0 {
                log::warn!("[fullscreen] timer de leitura não criado");
                return;
            }
            let mut watcher = watcher();
            watcher.timer_id = Some(timer);
            watcher.covering = covering;
        }
        (false, Some(timer)) => {
            let _ = unsafe { KillTimer(None, timer) };
            let action = {
                let mut watcher = watcher();
                watcher.timer_id = None;
                watcher.covering = None;
                watcher.policy.release()
            };
            apply(app, action);
        }
        _ => {}
    }
}

/// Leitura extra na troca de janela em primeiro plano, para esconder sem
/// esperar o timer.
pub fn on_foreground_change(app: &tauri::AppHandle) {
    evaluate(app, Reading::ForegroundChange);
}

unsafe extern "system" fn timer_proc(_hwnd: HWND, _msg: u32, _id: usize, _time: u32) {
    if let Some(app) = crate::APP_HANDLE.get() {
        evaluate(app, Reading::Timer);
    }
}

fn evaluate(app: &tauri::AppHandle, reading: Reading) {
    let remembered = {
        let watcher = watcher();
        // `timer_id` e não `enabled`: entre o comando e o SYNC_MESSAGE os dois
        // divergem, e quem encerra o estado é `sync_timer`.
        if watcher.timer_id.is_none() {
            return;
        }
        watcher.covering
    };
    let Some(compact) = compact_window(app) else {
        return;
    };
    let foreground = snapshot(unsafe { GetForegroundWindow() });
    let remembered = remembered.and_then(|id| snapshot(HWND(id as _)));
    let covering = covering_window(
        monitor_of(compact),
        foreground.as_ref(),
        remembered.as_ref(),
    );
    let visible = unsafe { IsWindowVisible(compact) }.as_bool();
    let action = {
        let mut watcher = watcher();
        watcher.covering = covering;
        watcher.policy.tick(reading, covering.is_some(), visible)
    };
    apply(app, action);
}

/// Mostra e esconde o compacto pelo Win32, e não pelo `show`/`hide` do Tauri: o
/// `show` de lá usa `SW_SHOW`, que ativa a janela e tiraria o foco de quem o
/// usuário está usando. Os **dois** saem por aqui de propósito: o tao guarda uma
/// marca própria de visível e ignora pedido que não a muda, então esconder por um
/// caminho e mostrar pelo outro deixaria o overlay sem responder ao atalho.
/// Enquanto escondido por aqui a marca fica defasada, e `toggle_overlay_windows`
/// a acerta.
fn apply(app: &tauri::AppHandle, action: Action) {
    if action == Action::Nothing {
        return;
    }
    let Some(compact) = compact_window(app) else {
        return;
    };
    match action {
        Action::Hide => {
            let _ = unsafe { ShowWindow(compact, SW_HIDE) };
            if let Err(e) = app.emit(POPUP_HIDE_EVENT, ()) {
                log::warn!("[fullscreen] popup não avisado: {e}");
            }
        }
        Action::Show => unsafe {
            let _ = ShowWindow(compact, SW_SHOWNOACTIVATE);
            // A barra de tarefas se reafirmou no topo enquanto ele esteve escondido.
            let _ = SetWindowPos(
                compact,
                Some(HWND_TOPMOST),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        },
        Action::Nothing => {}
    }
}

fn compact_window(app: &tauri::AppHandle) -> Option<HWND> {
    app.get_webview_window("overlay-compact")?.hwnd().ok()
}

/// Vale também para a janela escondida.
fn monitor_of(hwnd: HWND) -> isize {
    unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) }.0 as isize
}

fn snapshot(hwnd: HWND) -> Option<WindowSnapshot> {
    unsafe {
        if hwnd.is_invalid() || !IsWindow(Some(hwnd)).as_bool() {
            return None;
        }
        let mut rect = RECT::default();
        GetWindowRect(hwnd, &mut rect).ok()?;

        let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if !GetMonitorInfoW(monitor, &mut info).as_bool() {
            return None;
        }

        let mut class = [0u16; 256];
        let class_len = GetClassNameW(hwnd, &mut class).max(0) as usize;

        let mut process_id = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut process_id));

        let mut cloaked = 0u32;
        let _ = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut u32 as *mut _,
            std::mem::size_of::<u32>() as u32,
        );

        let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
        Some(WindowSnapshot {
            id: hwnd.0 as isize,
            monitor: monitor.0 as isize,
            rect: to_rect(rect),
            monitor_rect: to_rect(info.rcMonitor),
            class: String::from_utf16_lossy(&class[..class_len]),
            own_process: process_id == std::process::id(),
            visible: IsWindowVisible(hwnd).as_bool(),
            minimized: IsIconic(hwnd).as_bool(),
            cloaked: cloaked != 0,
            maximized: IsZoomed(hwnd).as_bool(),
            // `WS_CAPTION` são dois bits; um só é borda, não barra de título.
            has_caption: style & WS_CAPTION.0 == WS_CAPTION.0,
        })
    }
}

fn to_rect(rect: RECT) -> Rect {
    Rect {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
    }
}

struct Search {
    monitor: isize,
    found: Option<WindowSnapshot>,
}

/// A tela cheia por trás das janelas do próprio app, ou `None` se a primeira
/// janela de outro programa no monitor do overlay for comum.
fn find_covering_window(compact: HWND) -> Option<isize> {
    let mut search = Search {
        monitor: monitor_of(compact),
        found: None,
    };
    // Parar no meio da enumeração também volta como erro.
    let _ = unsafe {
        EnumWindows(
            Some(search_proc),
            LPARAM(&mut search as *mut Search as isize),
        )
    };
    covering_window(search.monitor, search.found.as_ref(), None)
}

/// O Windows enumera da janela da frente para a de trás.
unsafe extern "system" fn search_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let search = &mut *(lparam.0 as *mut Search);
    let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
    // Camadas de outros programas (placa de vídeo, gravador) cobrem o monitor
    // sem serem janela de uso.
    let layer = WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0 | WS_EX_TRANSPARENT.0;
    if ex_style & layer != 0 || !IsWindowVisible(hwnd).as_bool() {
        return true.into();
    }
    let Some(window) = snapshot(hwnd) else {
        return true.into();
    };
    if window.is_neutral() || window.minimized || window.cloaked || window.monitor != search.monitor
    {
        return true.into();
    }
    search.found = Some(window);
    false.into()
}
