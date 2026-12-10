use serde::{Deserialize, Serialize};
use std::sync::atomic::AtomicBool;
use std::sync::Mutex;
use std::time::Instant;
use tauri::menu::CheckMenuItem;
use tauri::Wry;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopPreferences {
    pub notifications_enabled: bool,
    pub notifications_paused: bool,
    pub keep_in_tray_on_close: bool,
    pub oauth_mode: String,
}

impl Default for DesktopPreferences {
    fn default() -> Self {
        Self {
            notifications_enabled: true,
            notifications_paused: false,
            keep_in_tray_on_close: true,
            oauth_mode: "auto".to_string(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopPreferencesPatch {
    pub notifications_enabled: Option<bool>,
    pub notifications_paused: Option<bool>,
    pub keep_in_tray_on_close: Option<bool>,
    pub oauth_mode: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct LatestFormState {
    pub share_url: Option<String>,
    pub title: Option<String>,
    pub form_id: Option<String>,
}

pub struct AppState {
    pub preferences: Mutex<DesktopPreferences>,
    pub pending_deep_link: Mutex<Option<String>>,
    pub last_handled_deep_link: Mutex<Option<(String, Instant)>>,
    pub latest_form: Mutex<LatestFormState>,
    pub last_notification_path: Mutex<Option<String>>,
    pub quitting: AtomicBool,
    pub pause_notifications_menu_item: Mutex<Option<CheckMenuItem<Wry>>>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            preferences: Mutex::new(DesktopPreferences::default()),
            pending_deep_link: Mutex::new(None),
            last_handled_deep_link: Mutex::new(None),
            latest_form: Mutex::new(LatestFormState::default()),
            last_notification_path: Mutex::new(None),
            quitting: AtomicBool::new(false),
            pause_notifications_menu_item: Mutex::new(None),
        }
    }
}
