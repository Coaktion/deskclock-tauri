mod backup;
mod http;
mod local_api;
mod oauth;
mod shortcuts;
mod system;
mod tray;
mod updater;

pub use backup::backup_db_to_drive;
pub use http::{get_bearer_json, post_bearer_json, post_form_json};
pub use local_api::{
    get_local_api_status, local_api_bridge_ready, local_api_respond, start_local_api,
    stop_local_api,
};
pub use oauth::start_oauth_server;
pub use shortcuts::{set_overlay_hide_on_fullscreen, toggle_overlay, update_shortcuts};
pub use system::{
    get_display_server, get_platform, log_frontend, open_in_browser, open_in_file_manager,
    save_file, show_notification,
};
pub use tray::{update_tray_icon, update_tray_tooltip};
pub use updater::{check_for_update, download_and_install_update, relaunch_app};
