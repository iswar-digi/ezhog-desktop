use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};
use url::Url;

use crate::config::APP_ORIGIN;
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

fn sanitize_next_path(raw: Option<&str>) -> String {
    let candidate = raw.unwrap_or("").trim();
    if !candidate.starts_with('/')
        || candidate.starts_with("//")
        || candidate.contains('\r')
        || candidate.contains('\n')
    {
        return "/workspace".to_string();
    }
    let path_only = candidate.split('?').next().unwrap_or("/");
    let trimmed = path_only.trim_end_matches('/');
    if trimmed == "/login"
        || trimmed == "/signup"
        || trimmed.ends_with("/login")
        || trimmed.ends_with("/signup")
        || candidate.starts_with("/api/auth/mobile-handoff")
    {
        return "/workspace".to_string();
    }
    candidate.to_string()
}

pub fn resolve_auth_redeem_url(raw_url: &str, app_origin: &str) -> Option<Url> {
    let parsed = Url::parse(raw_url.trim()).ok()?;
    if !parsed.scheme().eq_ignore_ascii_case("ezhog") {
        return None;
    }

    let host = parsed.host_str().unwrap_or_default().to_ascii_lowercase();
    let path = parsed.path().trim_end_matches('/');
    let route = if path.is_empty() {
        host
    } else {
        format!("{host}{path}")
    };

    if route != "auth-callback" && route != "auth/callback" {
        return None;
    }

    let base = app_origin.trim_end_matches('/');
    let mut handoff: Option<String> = None;
    let mut code: Option<String> = None;
    let mut next_raw: Option<String> = None;

    for (k, v) in parsed.query_pairs() {
        match k.as_ref() {
            "handoff" if !v.trim().is_empty() => handoff = Some(v.trim().to_string()),
            "code" if !v.trim().is_empty() => code = Some(v.trim().to_string()),
            "next" if !v.trim().is_empty() => next_raw = Some(v.trim().to_string()),
            _ => {}
        }
    }

    let safe_next = sanitize_next_path(next_raw.as_deref());

    if let Some(h) = handoff {
        let mut target = Url::parse(&format!("{base}/api/auth/mobile-handoff")).ok()?;
        target
            .query_pairs_mut()
            .append_pair("handoff", &h)
            .append_pair("next", &safe_next);
        return Some(target);
    }

    if let Some(c) = code {
        let mut target = Url::parse(&format!("{base}/login")).ok()?;
        target
            .query_pairs_mut()
            .append_pair("desktop_code", &c)
            .append_pair("next", &safe_next);
        return Some(target);
    }

    None
}

pub fn handle_incoming_deep_link(app: &AppHandle, raw_url: &str) {
    let trimmed = raw_url.trim();
    if !trimmed.to_ascii_lowercase().starts_with("ezhog://") {
        return;
    }

    // Deduplicate back-to-back single-instance + on_open_url triggers for the same deep link
    if let Some(state) = app.try_state::<AppState>() {
        if let Ok(mut last) = state.last_handled_deep_link.lock() {
            let now = Instant::now();
            if let Some((prev_url, prev_time)) = last.as_ref() {
                if prev_url == trimmed && now.duration_since(*prev_time) < Duration::from_secs(3) {
                    return;
                }
            }
            *last = Some((trimmed.to_string(), now));
        }
    }

    // Dispatch window focus + navigation onto the OS main UI thread so Windows WebView2 (STA COM)
    // and macOS AppKit never drop calls made from tauri_plugin_single_instance's background thread.
    let app_handle = app.clone();
    let raw_owned = trimmed.to_string();
    let dispatch_res = app.run_on_main_thread(move || {
        show_and_focus_main_window(&app_handle);

        // Auth-handoff links must go through the JS bridge (`desktop://deep-link` / `pending_deep_link`)
        // so stale HttpOnly/mutation-intent cookies in WebView2 are cleared and `/api/auth/check-session/`
        // is verified before navigating to `/workspace`.
        let is_handoff_deep_link = raw_owned.contains("handoff=");
        if !is_handoff_deep_link {
            if let Some(window) = app_handle.get_webview_window("main") {
                if let Ok(current_url) = window.url() {
                    let on_remote_web = matches!(current_url.scheme(), "http" | "https")
                        && current_url.host_str() != Some("tauri.localhost");
                    if on_remote_web {
                        let origin = current_url.origin().ascii_serialization();
                        let base_origin = if origin == "null" {
                            APP_ORIGIN.to_string()
                        } else {
                            origin
                        };
                        if let Some(redeem_url) = resolve_auth_redeem_url(&raw_owned, &base_origin) {
                            if window.navigate(redeem_url.clone()).is_ok() {
                                return;
                            }
                            if let Ok(url_json) = serde_json::to_string(redeem_url.as_str()) {
                                if window
                                    .eval(&format!("window.location.replace({url_json});"))
                                    .is_ok()
                                {
                                    return;
                                }
                            }
                        }
                    }
                }
            }
        }

        // Queue for cold-start retrieval in case the bridge hasn't booted yet
        if let Some(state) = app_handle.try_state::<AppState>() {
            if let Ok(mut pending) = state.pending_deep_link.lock() {
                *pending = Some(raw_owned.clone());
            }
        }

        // Emit live event for an already-running bridge instance
        let _ = app_handle.emit("desktop://deep-link", raw_owned);
    });

    if dispatch_res.is_err() {
        if let Some(state) = app.try_state::<AppState>() {
            if let Ok(mut pending) = state.pending_deep_link.lock() {
                *pending = Some(trimmed.to_string());
            }
        }
        let _ = app.emit("desktop://deep-link", trimmed.to_string());
    }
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

    #[test]
    fn resolves_mobile_handoff_redeem_url() {
        let url = resolve_auth_redeem_url(
            "ezhog://auth-callback?handoff=tok123&next=%2Fen%2Flogin%3Ffoo%3D1",
            "https://app.ezhog.com",
        )
        .unwrap();
        assert_eq!(
            url.as_str(),
            "https://app.ezhog.com/api/auth/mobile-handoff?handoff=tok123&next=%2Fworkspace"
        );
    }
}
