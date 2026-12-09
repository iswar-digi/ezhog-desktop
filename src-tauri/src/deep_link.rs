use tauri::{AppHandle, Emitter, Manager};

use crate::state::AppState;

pub fn extract_deep_link_from_args(args: &[String]) -> Option<String> {
    args.iter()
        .find(|arg| arg.trim().to_ascii_lowercase().starts_with("ezhog://"))
        .map(|arg| arg.trim().to_string())
}

pub fn show_and_focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn handle_incoming_deep_link(app: &AppHandle, raw_url: &str) {
    let trimmed = raw_url.trim();
    if !trimmed.to_ascii_lowercase().starts_with("ezhog://") {
        return;
    }

    show_and_focus_main_window(app);

    // Queue for cold-start retrieval in case the bridge hasn't booted yet
    if let Some(state) = app.try_state::<AppState>() {
        if let Ok(mut pending) = state.pending_deep_link.lock() {
            *pending = Some(trimmed.to_string());
        }
    }

    // Emit live event for an already-running bridge instance
    let _ = app.emit("desktop://deep-link", trimmed.to_string());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extracts_ezhog_scheme_from_argv() {
        let args = vec![
            "ezhog.exe".to_string(),
            "ezhog://auth/callback?code=abc123".to_string(),
        ];
        assert_eq!(
            extract_deep_link_from_args(&args),
            Some("ezhog://auth/callback?code=abc123".to_string())
        );
    }

    #[test]
    fn returns_none_when_no_deep_link_present() {
        let args = vec!["ezhog.exe".to_string(), "--minimized".to_string()];
        assert_eq!(extract_deep_link_from_args(&args), None);
    }
}
