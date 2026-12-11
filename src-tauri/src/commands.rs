use base64::Engine as _;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tauri::{AppHandle, Emitter, Manager, State, Url};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_store::StoreExt;

use crate::config;
use crate::deep_link::show_and_focus_main_window;
use crate::state::{AppState, DesktopPreferences, DesktopPreferencesPatch};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopRuntimeInfo {
    pub version: String,
    pub platform: String,
    pub channel: String,
    pub updater_enabled: bool,
    pub app_origin: String,
    pub marketing_origin: String,
    pub api_origin: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopSavedFileResult {
    pub saved: bool,
    pub path: Option<String>,
    pub file_name: Option<String>,
    pub cancelled: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAvailability {
    pub version: String,
    pub current_version: String,
    pub body: Option<String>,
    pub date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionMeta {
    pub user_id: Option<String>,
    pub email: Option<String>,
    pub updated_at: String,
}

pub fn load_preferences_from_store(app: &AppHandle) -> DesktopPreferences {
    if let Ok(store) = app.store(config::STORE_FILE) {
        if let Some(val) = store.get("preferences") {
            if let Ok(prefs) = serde_json::from_value::<DesktopPreferences>(val) {
                return prefs;
            }
        }
    }
    DesktopPreferences::default()
}

pub fn persist_preferences_to_store(app: &AppHandle, prefs: &DesktopPreferences) {
    if let Ok(store) = app.store(config::STORE_FILE) {
        if let Ok(val) = serde_json::to_value(prefs) {
            store.set("preferences", val);
            let _ = store.save();
        }
    }
}

#[tauri::command]
pub fn desktop_get_runtime_info(app: AppHandle) -> DesktopRuntimeInfo {
    DesktopRuntimeInfo {
        version: app.package_info().version.to_string(),
        platform: std::env::consts::OS.to_string(),
        channel: config::build_channel().to_string(),
        updater_enabled: config::updater_enabled(),
        app_origin: config::APP_ORIGIN.to_string(),
        marketing_origin: config::MARKETING_ORIGIN.to_string(),
        api_origin: config::API_ORIGIN.to_string(),
    }
}

#[tauri::command]
pub fn desktop_get_preferences(state: State<'_, AppState>) -> DesktopPreferences {
    state
        .preferences
        .lock()
        .map(|p| p.clone())
        .unwrap_or_default()
}

#[tauri::command]
pub fn desktop_set_preferences(
    app: AppHandle,
    state: State<'_, AppState>,
    patch: DesktopPreferencesPatch,
) -> DesktopPreferences {
    let next = {
        let mut prefs = state.preferences.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(v) = patch.notifications_enabled {
            prefs.notifications_enabled = v;
        }
        if let Some(v) = patch.notifications_paused {
            prefs.notifications_paused = v;
        }
        if let Some(v) = patch.keep_in_tray_on_close {
            prefs.keep_in_tray_on_close = v;
        }
        if let Some(v) = patch.oauth_mode {
            prefs.oauth_mode = v;
        }
        prefs.clone()
    };

    // Keep system tray "Pause Notifications" checkmark synchronized
    if let Ok(slot) = state.pause_notifications_menu_item.lock() {
        if let Some(item) = slot.as_ref() {
            let _ = item.set_checked(next.notifications_paused);
        }
    }

    persist_preferences_to_store(&app, &next);
    let _ = app.emit("desktop://preferences-changed", next.clone());
    next
}

#[tauri::command]
pub fn desktop_take_pending_deep_link(state: State<'_, AppState>) -> Option<String> {
    state
        .pending_deep_link
        .lock()
        .ok()
        .and_then(|mut pending| pending.take())
}

#[tauri::command]
pub fn desktop_focus_window(app: AppHandle) {
    show_and_focus_main_window(&app);
}

pub fn open_url_in_system_browser(app: &AppHandle, raw_url: &str) -> Result<(), String> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return Err("Empty URL".into());
    }

    let lower = trimmed.to_ascii_lowercase();
    let allowed_scheme = lower.starts_with("https://")
        || lower.starts_with("http://")
        || lower.starts_with("mailto:")
        || lower.starts_with("tel:");
    if !allowed_scheme {
        return Err("Unsupported URL scheme for external launch".into());
    }

    if app.opener().open_url(trimmed, None::<&str>).is_ok() {
        return Ok(());
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", trimmed])
            .spawn()
            .map_err(|e| format!("Failed to open browser URL: {e}"))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Failed to open browser URL: {e}"))?;
        return Ok(());
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Failed to open browser URL: {e}"))?;
        return Ok(());
    }
}

#[tauri::command]
pub fn desktop_open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    open_url_in_system_browser(&app, &url)
}

#[tauri::command]
pub fn desktop_copy_to_clipboard(app: AppHandle, text: String) -> Result<(), String> {
    app.clipboard().write_text(text).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn desktop_send_notification(
    app: AppHandle,
    state: State<'_, AppState>,
    title: String,
    body: String,
    target_path: Option<String>,
) -> Result<(), String> {
    if let Some(path) = target_path {
        if let Ok(mut slot) = state.last_notification_path.lock() {
            *slot = Some(path);
        }
    }

    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn desktop_sync_latest_form(
    state: State<'_, AppState>,
    share_url: Option<String>,
    title: Option<String>,
    form_id: Option<String>,
) {
    if let Ok(mut latest) = state.latest_form.lock() {
        latest.share_url = share_url;
        latest.title = title;
        latest.form_id = form_id;
    }
}

#[tauri::command]
pub async fn desktop_save_exported_file(
    app: AppHandle,
    suggested_file_name: String,
    bytes_base64: String,
    extension: Option<String>,
) -> Result<DesktopSavedFileResult, String> {
    let raw_bytes = base64::engine::general_purpose::STANDARD
        .decode(bytes_base64)
        .map_err(|e| format!("Invalid export payload: {}", e))?;

    let app_clone = app.clone();
    let suggested = suggested_file_name.clone();
    let ext_opt = extension.clone();

    let chosen = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = app_clone.dialog().file().set_file_name(&suggested);
        if let Some(ext) = ext_opt.as_deref() {
            let label = match ext {
                "csv" => "CSV Spreadsheet",
                "xlsx" => "Excel Workbook",
                "json" => "JSON Data",
                "pdf" => "PDF Document",
                "png" => "PNG Image",
                "svg" => "SVG Vector",
                "sql" => "SQL Dump",
                _ => "Export File",
            };
            builder = builder.add_filter(label, &[ext]);
        }
        builder.blocking_save_file()
    })
    .await
    .map_err(|e| e.to_string())?;

    let Some(file_path) = chosen else {
        return Ok(DesktopSavedFileResult {
            saved: false,
            path: None,
            file_name: None,
            cancelled: true,
        });
    };

    let path_buf = file_path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path_buf, &raw_bytes).map_err(|e| format!("Failed to write file: {}", e))?;

    let file_name = path_buf
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .or(Some(suggested_file_name));

    Ok(DesktopSavedFileResult {
        saved: true,
        path: Some(path_buf.to_string_lossy().to_string()),
        file_name,
        cancelled: false,
    })
}

#[tauri::command]
pub fn desktop_reveal_file(app: AppHandle, path: String) -> Result<(), String> {
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn desktop_open_file(app: AppHandle, path: String) -> Result<(), String> {
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn desktop_get_response_snapshot(app: AppHandle) -> HashMap<String, u64> {
    if let Ok(store) = app.store(config::STORE_FILE) {
        if let Some(val) = store.get("responseSnapshot") {
            if let Ok(map) = serde_json::from_value::<HashMap<String, u64>>(val) {
                return map;
            }
        }
    }
    HashMap::new()
}

#[tauri::command]
pub fn desktop_save_response_snapshot(
    app: AppHandle,
    snapshot: HashMap<String, u64>,
) -> Result<(), String> {
    let store = app.store(config::STORE_FILE).map_err(|e| e.to_string())?;
    let val = serde_json::to_value(snapshot).map_err(|e| e.to_string())?;
    store.set("responseSnapshot", val);
    store.save().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn desktop_save_session_meta(app: AppHandle, meta: Option<SessionMeta>) -> Result<(), String> {
    let store = app.store(config::STORE_FILE).map_err(|e| e.to_string())?;
    match meta {
        Some(m) => {
            let val = serde_json::to_value(m).map_err(|e| e.to_string())?;
            store.set("sessionMeta", val);
        }
        None => {
            store.delete("sessionMeta");
        }
    }
    store.save().map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn desktop_clear_auth_cookies(
    app: AppHandle,
    origin: Option<String>,
) -> Result<usize, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window unavailable".to_string())?;

    let target_str = origin
        .as_deref()
        .map(str::trim)
        .filter(|s| s.starts_with("http://") || s.starts_with("https://"))
        .unwrap_or(config::APP_ORIGIN);
    let target_url = Url::parse(target_str).map_err(|e| e.to_string())?;
    let target_host = target_url
        .host_str()
        .unwrap_or("app.ezhog.com")
        .to_ascii_lowercase();

    // Use `window.cookies()` so cookies scoped to `/api/auth`, `/api`, `.ezhog.com`,
    // `app.ezhog.com`, and `api.ezhog.com` are ALL discovered and removed.
    let cookies = window
        .cookies()
        .or_else(|_| window.cookies_for_url(target_url))
        .map_err(|e| e.to_string())?;
    let mut removed = 0usize;

    for cookie in cookies {
        let should_delete = {
            let domain_matches = match cookie.domain() {
                Some(raw_domain) => {
                    let dom = raw_domain.trim_start_matches('.').to_ascii_lowercase();
                    dom == "ezhog.com"
                        || dom.ends_with(".ezhog.com")
                        || dom == target_host
                        || target_host.ends_with(&format!(".{dom}"))
                }
                None => true,
            };
            let name = cookie.name();
            let is_auth_cookie = name == "aihw_token"
                || name == "aihw_auth_token"
                || name.starts_with("aihw_token__m_")
                || name.starts_with("aihw_token__remember_m_")
                || name == "ezhog_csrf"
                || name == "__Host-ezhog_csrf"
                || name.starts_with("ezhog_csrf__m_")
                || name.starts_with("ezhog_auth_")
                || name == "ezhog_quiz_workspace"
                || name.contains("next-auth")
                || name.contains("authjs.");

            domain_matches && is_auth_cookie
        };

        if should_delete && window.delete_cookie(cookie).is_ok() {
            removed += 1;
        }
    }

    Ok(removed)
}

#[tauri::command]
pub async fn desktop_check_update(app: AppHandle) -> Result<Option<UpdateAvailability>, String> {
    #[cfg(all(feature = "updater", not(feature = "microsoft-store")))]
    {
        use tauri_plugin_updater::UpdaterExt;
        let updater = app.updater().map_err(|e| e.to_string())?;
        let update = updater.check().await.map_err(|e| e.to_string())?;
        Ok(update.map(|u| UpdateAvailability {
            version: u.version.clone(),
            current_version: u.current_version.clone(),
            body: u.body.clone(),
            date: u.date.map(|d| d.to_string()),
        }))
    }

    #[cfg(not(all(feature = "updater", not(feature = "microsoft-store"))))]
    {
        let _ = app;
        Ok(None)
    }
}

#[tauri::command]
pub async fn desktop_install_update(app: AppHandle) -> Result<(), String> {
    #[cfg(all(feature = "updater", not(feature = "microsoft-store")))]
    {
        use tauri_plugin_updater::UpdaterExt;
        let updater = app.updater().map_err(|e| e.to_string())?;
        if let Some(update) = updater.check().await.map_err(|e| e.to_string())? {
            update
                .download_and_install(|_chunk_len, _content_len| {}, || {})
                .await
                .map_err(|e| e.to_string())?;
            app.restart();
        }
        Ok(())
    }

    #[cfg(not(all(feature = "updater", not(feature = "microsoft-store"))))]
    {
        let _ = app;
        Err("Self-updater is disabled for store-managed builds".into())
    }
}
