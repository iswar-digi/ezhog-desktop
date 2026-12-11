mod commands;
mod config;
mod deep_link;
mod menu;
mod state;
mod tray;

use serde_json::json;
use std::sync::atomic::Ordering;
use tauri::webview::{DownloadEvent, NewWindowResponse, WebviewWindowBuilder};
use tauri::{Emitter, Manager, WebviewUrl, WindowEvent};
use tauri_plugin_deep_link::DeepLinkExt;

use crate::commands::{load_preferences_from_store, open_url_in_system_browser};
use crate::config::{
    classify_navigation, is_auth_route_path, is_synthetic_blank_url, NavigationDecision,
};
use crate::deep_link::{
    extract_deep_link_from_args, handle_incoming_deep_link, show_and_focus_main_window,
};
use crate::state::AppState;

const DESKTOP_BRIDGE_SCRIPT: &str = include_str!("../generated/desktop-bridge.js");

fn is_main_window_on_auth_page(app: &tauri::AppHandle) -> bool {
    if let Some(win) = app.get_webview_window("main") {
        if let Ok(current_url) = win.url() {
            return is_auth_route_path(current_url.path());
        }
    }
    false
}

pub fn run() {
    let mut builder = tauri::Builder::default()
        // Single-instance MUST be registered first so secondary launches and Windows/Linux
        // deep-link invocations focus the existing window instead of spawning duplicates.
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            show_and_focus_main_window(app);
            if let Some(url) = extract_deep_link_from_args(&argv) {
                handle_incoming_deep_link(app, &url);
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_process::init());

    #[cfg(all(feature = "updater", not(feature = "microsoft-store")))]
    {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }

    builder
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::desktop_get_runtime_info,
            commands::desktop_get_preferences,
            commands::desktop_set_preferences,
            commands::desktop_take_pending_deep_link,
            commands::desktop_focus_window,
            commands::desktop_open_external_url,
            commands::desktop_copy_to_clipboard,
            commands::desktop_send_notification,
            commands::desktop_sync_latest_form,
            commands::desktop_save_exported_file,
            commands::desktop_reveal_file,
            commands::desktop_open_file,
            commands::desktop_get_response_snapshot,
            commands::desktop_save_response_snapshot,
            commands::desktop_save_session_meta,
            commands::desktop_clear_auth_cookies,
            commands::desktop_check_update,
            commands::desktop_install_update,
        ])
        .setup(|app| {
            let app_handle = app.handle().clone();

            // 1. Hydrate saved desktop preferences from persistent store
            let saved_prefs = load_preferences_from_store(&app_handle);
            if let Ok(mut slot) = app.state::<AppState>().preferences.lock() {
                *slot = saved_prefs;
            }

            // 2. Register ezhog:// custom URL scheme on Windows & Linux at startup
            #[cfg(any(windows, target_os = "linux"))]
            {
                let _ = app.deep_link().register_all();
            }

            // Capture cold-start deep links (macOS Apple Event or Windows/Linux launch URL)
            if let Ok(Some(urls)) = app.deep_link().get_current() {
                if let Some(first) = urls.first() {
                    handle_incoming_deep_link(&app_handle, first.as_str());
                }
            }

            // Listen for warm-start deep links while the app is running
            let dl_handle = app_handle.clone();
            app.deep_link().on_open_url(move |event| {
                for url in event.urls() {
                    handle_incoming_deep_link(&dl_handle, url.as_str());
                }
            });

            // 3. Build main desktop window (1280x820, min 960x640, centered) with injected bridge
            let nav_handle = app_handle.clone();
            let popup_handle = app_handle.clone();
            let dl_event_handle = app_handle.clone();

            let main_window = WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::App("index.html".into()),
            )
            .title("EzHog: AI Form & Quiz Builder")
            .inner_size(1280.0, 820.0)
            .min_inner_size(960.0, 640.0)
            .center()
            .resizable(true)
            .initialization_script(DESKTOP_BRIDGE_SCRIPT)
            .on_navigation(move |url| match classify_navigation(url) {
                NavigationDecision::AllowInApp => true,
                NavigationDecision::OpenExternalStripe => {
                    let target = url.as_str().to_string();
                    let _ = open_url_in_system_browser(&nav_handle, &target);
                    let _ = nav_handle.emit("desktop://external-billing-opened", target);
                    false
                }
                NavigationDecision::OpenExternalOAuth { provider } => {
                    let target = url.as_str().to_string();
                    let mode = if is_main_window_on_auth_page(&nav_handle) {
                        "auth"
                    } else {
                        // Integration / Google Forms / Drive / Slack OAuth inside workspace:
                        // open the exact authorizationUrl in the OS browser without touching /login
                        let _ = open_url_in_system_browser(&nav_handle, &target);
                        "integration"
                    };
                    let _ = nav_handle.emit(
                        "desktop://external-oauth-opened",
                        json!({ "provider": provider, "url": target, "mode": mode }),
                    );
                    false
                }
                NavigationDecision::OpenExternalBrowser => {
                    let _ = open_url_in_system_browser(&nav_handle, url.as_str());
                    false
                }
            })
            .on_new_window(move |url, _features| match classify_navigation(&url) {
                NavigationDecision::AllowInApp => {
                    // Never navigate the main desktop window to synthetic popup placeholders like about:blank
                    if !is_synthetic_blank_url(&url) {
                        if let Some(win) = popup_handle.get_webview_window("main") {
                            let _ = win.navigate(url);
                        }
                    }
                    NewWindowResponse::Deny
                }
                NavigationDecision::OpenExternalStripe => {
                    let target = url.as_str().to_string();
                    let _ = open_url_in_system_browser(&popup_handle, &target);
                    let _ = popup_handle.emit("desktop://external-billing-opened", target);
                    NewWindowResponse::Deny
                }
                NavigationDecision::OpenExternalOAuth { provider } => {
                    let target = url.as_str().to_string();
                    let mode = if is_main_window_on_auth_page(&popup_handle) {
                        "auth"
                    } else {
                        let _ = open_url_in_system_browser(&popup_handle, &target);
                        "integration"
                    };
                    let _ = popup_handle.emit(
                        "desktop://external-oauth-opened",
                        json!({ "provider": provider, "url": target, "mode": mode }),
                    );
                    NewWindowResponse::Deny
                }
                NavigationDecision::OpenExternalBrowser => {
                    let _ = open_url_in_system_browser(&popup_handle, url.as_str());
                    NewWindowResponse::Deny
                }
            })
            .on_download(move |_webview, event| {
                match event {
                    DownloadEvent::Requested { .. } => true,
                    DownloadEvent::Finished {
                        url: _,
                        path,
                        success,
                    } => {
                        if success {
                            if let Some(saved_path) = path {
                                let path_str = saved_path.to_string_lossy().to_string();
                                let file_name = saved_path
                                    .file_name()
                                    .map(|n| n.to_string_lossy().to_string());
                                let _ = dl_event_handle.emit(
                                    "desktop://download-finished",
                                    json!({
                                        "path": path_str,
                                        "fileName": file_name,
                                    }),
                                );
                            }
                        }
                        true
                    }
                    _ => true,
                }
            })
            .build()?;

            // 4. Close-to-tray behavior when enabled in Desktop Preferences
            let close_handle = app_handle.clone();
            let window_ref = main_window.clone();
            main_window.on_window_event(move |event| {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let state = close_handle.state::<AppState>();
                    let is_quitting = state.quitting.load(Ordering::SeqCst);
                    let keep_in_tray = state
                        .preferences
                        .lock()
                        .map(|p| p.keep_in_tray_on_close)
                        .unwrap_or(true);

                    if !is_quitting && keep_in_tray {
                        api.prevent_close();
                        let _ = window_ref.hide();
                    }
                }
            });

            // 5. System Tray / macOS Menu Bar + Native Application Menu
            tray::create_tray(app)?;
            menu::create_app_menu(app)?;

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building EzHog Desktop application")
        .run(|app_handle, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen {
                has_visible_windows: false,
                ..
            } = event
            {
                show_and_focus_main_window(app_handle);
            }
            let _ = (app_handle, event);
        });
}
