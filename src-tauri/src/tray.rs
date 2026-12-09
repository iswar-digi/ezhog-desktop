use serde_json::json;
use std::sync::atomic::Ordering;
use tauri::image::Image;
use tauri::menu::{CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_notification::NotificationExt;

use crate::commands::persist_preferences_to_store;
use crate::config;
use crate::deep_link::show_and_focus_main_window;
use crate::state::AppState;

pub const TRAY_ID: &str = "ezhog-main-tray";

pub fn create_tray(app: &App) -> tauri::Result<()> {
    let initial_paused = app
        .state::<AppState>()
        .preferences
        .lock()
        .map(|p| p.notifications_paused)
        .unwrap_or(false);

    let open_dashboard =
        MenuItemBuilder::with_id("tray_open_dashboard", "Open EzHog Dashboard").build(app)?;
    let new_form =
        MenuItemBuilder::with_id("tray_new_form", "+ Create New Form / Quiz").build(app)?;
    let copy_latest =
        MenuItemBuilder::with_id("tray_copy_latest", "Copy Latest Form Share Link").build(app)?;
    let sep_top = PredefinedMenuItem::separator(app)?;
    let pause_notifications =
        CheckMenuItemBuilder::with_id("tray_pause_notifications", "Pause Notifications")
            .checked(initial_paused)
            .build(app)?;
    let desktop_settings =
        MenuItemBuilder::with_id("tray_settings", "Desktop Settings...").build(app)?;
    let sep_bottom = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItemBuilder::with_id("tray_quit", "Quit EzHog").build(app)?;

    // Keep reference to the checkable menu item so Settings modal updates stay in sync with Tray
    if let Ok(mut slot) = app.state::<AppState>().pause_notifications_menu_item.lock() {
        *slot = Some(pause_notifications.clone());
    }

    let mut menu_builder = MenuBuilder::new(app)
        .item(&open_dashboard)
        .item(&new_form)
        .item(&copy_latest)
        .item(&sep_top)
        .item(&pause_notifications)
        .item(&desktop_settings);

    if config::updater_enabled() {
        let check_updates =
            MenuItemBuilder::with_id("tray_check_updates", "Check for Updates...").build(app)?;
        menu_builder = menu_builder.item(&check_updates);
    }

    let tray_menu = menu_builder.item(&sep_bottom).item(&quit_item).build()?;

    #[cfg(target_os = "macos")]
    let tray_icon = Image::from_bytes(include_bytes!("../icons/tray-icon-template.png"))?;

    #[cfg(not(target_os = "macos"))]
    let tray_icon = Image::from_bytes(include_bytes!("../icons/tray-icon-color.png"))?;

    let builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("EzHog: AI Form & Quiz Builder")
        .icon(tray_icon)
        .icon_as_template(cfg!(target_os = "macos"))
        .menu(&tray_menu)
        .show_menu_on_left_click(cfg!(target_os = "macos"))
        .on_menu_event(|app_handle, event| {
            handle_tray_menu_event(app_handle, event.id().as_ref());
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                if !cfg!(target_os = "macos") {
                    show_and_focus_main_window(tray.app_handle());
                }
            }
        });

    builder.build(app)?;
    Ok(())
}

fn handle_tray_menu_event(app: &AppHandle, id: &str) {
    match id {
        "tray_open_dashboard" => {
            show_and_focus_main_window(app);
            let _ = app.emit("desktop://command", json!({ "action": "open-dashboard" }));
        }
        "tray_new_form" => {
            show_and_focus_main_window(app);
            let _ = app.emit("desktop://command", json!({ "action": "new-form" }));
        }
        "tray_copy_latest" => {
            let cached = app
                .state::<AppState>()
                .latest_form
                .lock()
                .ok()
                .and_then(|s| s.share_url.clone().map(|u| (u, s.title.clone())));

            if let Some((share_url, title)) = cached {
                let _ = app.clipboard().write_text(share_url.clone());
                let form_name = title.unwrap_or_else(|| "Latest Form".to_string());
                let _ = app
                    .notification()
                    .builder()
                    .title("Form Share Link Copied")
                    .body(format!("{} — {}", form_name, share_url))
                    .show();
            } else {
                show_and_focus_main_window(app);
                let _ = app.emit("desktop://command", json!({ "action": "copy-share-link" }));
            }
        }
        "tray_pause_notifications" => {
            let state = app.state::<AppState>();
            let updated_prefs = if let Ok(mut prefs) = state.preferences.lock() {
                prefs.notifications_paused = !prefs.notifications_paused;
                Some(prefs.clone())
            } else {
                None
            };

            if let Some(prefs) = updated_prefs {
                if let Ok(slot) = state.pause_notifications_menu_item.lock() {
                    if let Some(item) = slot.as_ref() {
                        let _ = item.set_checked(prefs.notifications_paused);
                    }
                }
                persist_preferences_to_store(app, &prefs);
                let _ = app.emit("desktop://preferences-changed", prefs);
            }
        }
        "tray_settings" => {
            show_and_focus_main_window(app);
            let _ = app.emit("desktop://command", json!({ "action": "open-settings" }));
        }
        "tray_check_updates" => {
            show_and_focus_main_window(app);
            let _ = app.emit("desktop://command", json!({ "action": "check-updates" }));
        }
        "tray_quit" => {
            app.state::<AppState>()
                .quitting
                .store(true, Ordering::SeqCst);
            app.exit(0);
        }
        _ => {}
    }
}
