#[cfg(not(target_os = "macos"))]
pub fn create_app_menu(_app: &tauri::App) -> tauri::Result<()> {
    // Keep Windows/Linux window chrome clean without an extra native File/Edit/View/Window/Help bar;
    // clipboard, undo/redo, and app shortcuts (Ctrl+K, Ctrl+N, etc.) work natively in WebView2 and JS.
    Ok(())
}

#[cfg(target_os = "macos")]
pub fn create_app_menu(app: &tauri::App) -> tauri::Result<()> {
    macos::create_app_menu(app)
}

#[cfg(target_os = "macos")]
mod macos {
    use serde_json::json;
    use std::sync::atomic::Ordering;
    use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
    use tauri::{App, AppHandle, Emitter, Manager};
    use tauri_plugin_opener::OpenerExt;

    use crate::config;
    use crate::deep_link::show_and_focus_main_window;
    use crate::state::AppState;

    pub fn create_app_menu(app: &App) -> tauri::Result<()> {
        let new_form = MenuItemBuilder::with_id("menu_new_form", "New Form / Quiz")
            .accelerator("CmdOrCtrl+N")
            .build(app)?;
        let quick_search =
            MenuItemBuilder::with_id("menu_quick_search", "Quick Form & Response Search")
                .accelerator("CmdOrCtrl+K")
                .build(app)?;
        let copy_share_url =
            MenuItemBuilder::with_id("menu_copy_share_url", "Copy Active Form Share URL")
                .accelerator("CmdOrCtrl+Shift+C")
                .build(app)?;
        let export_responses =
            MenuItemBuilder::with_id("menu_export_responses", "Export Form Responses...")
                .accelerator("CmdOrCtrl+Shift+E")
                .build(app)?;
        let settings_item =
            MenuItemBuilder::with_id("menu_settings", "Account & App Settings...")
                .accelerator("CmdOrCtrl+,")
                .build(app)?;
        let quit_item = MenuItemBuilder::with_id("menu_quit", "Quit EzHog")
            .accelerator("CmdOrCtrl+Q")
            .build(app)?;

        let file_menu = SubmenuBuilder::new(app, "File")
            .item(&new_form)
            .item(&quick_search)
            .separator()
            .item(&copy_share_url)
            .item(&export_responses)
            .build()?;

        // macOS WKWebView relies on the standard Edit menu for Cmd+C/V/X/Z/A bindings.
        let edit_menu = SubmenuBuilder::new(app, "Edit")
            .item(&PredefinedMenuItem::undo(app, None)?)
            .item(&PredefinedMenuItem::redo(app, None)?)
            .separator()
            .item(&PredefinedMenuItem::cut(app, None)?)
            .item(&PredefinedMenuItem::copy(app, None)?)
            .item(&PredefinedMenuItem::paste(app, None)?)
            .item(&PredefinedMenuItem::select_all(app, None)?)
            .build()?;

        let open_dashboard =
            MenuItemBuilder::with_id("menu_open_dashboard", "Workspace Dashboard").build(app)?;
        let reload_page = MenuItemBuilder::with_id("menu_reload", "Reload Workspace")
            .accelerator("CmdOrCtrl+R")
            .build(app)?;
        let fullscreen = PredefinedMenuItem::fullscreen(app, None)?;

        let view_menu = SubmenuBuilder::new(app, "View")
            .item(&open_dashboard)
            .item(&reload_page)
            .separator()
            .item(&fullscreen)
            .build()?;

        let window_menu = SubmenuBuilder::new(app, "Window")
            .item(&PredefinedMenuItem::minimize(app, None)?)
            .item(&PredefinedMenuItem::close_window(app, None)?)
            .build()?;

        let privacy_item =
            MenuItemBuilder::with_id("menu_privacy", "Privacy Policy").build(app)?;
        let terms_item = MenuItemBuilder::with_id("menu_terms", "Terms of Service").build(app)?;
        let security_item = MenuItemBuilder::with_id("menu_security", "Security").build(app)?;
        let support_item =
            MenuItemBuilder::with_id("menu_support", "Contact Support (social@ezhog.com)")
                .build(app)?;

        let mut help_builder = SubmenuBuilder::new(app, "Help");
        if config::updater_enabled() {
            let check_updates =
                MenuItemBuilder::with_id("menu_check_updates", "Check for Updates...").build(app)?;
            help_builder = help_builder.item(&check_updates).separator();
        }
        let help_menu = help_builder
            .item(&privacy_item)
            .item(&terms_item)
            .item(&security_item)
            .separator()
            .item(&support_item)
            .build()?;

        let about = PredefinedMenuItem::about(app, Some("About EzHog"), None)?;
        let services = PredefinedMenuItem::services(app, None)?;
        let hide = PredefinedMenuItem::hide(app, None)?;
        let hide_others = PredefinedMenuItem::hide_others(app, None)?;
        let show_all = PredefinedMenuItem::show_all(app, None)?;

        let mut app_submenu_builder = SubmenuBuilder::new(app, "EzHog").item(&about).separator();

        if config::updater_enabled() {
            let check_updates_mac =
                MenuItemBuilder::with_id("menu_check_updates", "Check for Updates...")
                    .build(app)?;
            app_submenu_builder = app_submenu_builder.item(&check_updates_mac);
        }

        let app_submenu = app_submenu_builder
            .item(&settings_item)
            .separator()
            .item(&services)
            .separator()
            .item(&hide)
            .item(&hide_others)
            .item(&show_all)
            .separator()
            .item(&quit_item)
            .build()?;

        let menu = MenuBuilder::new(app)
            .item(&app_submenu)
            .item(&file_menu)
            .item(&edit_menu)
            .item(&view_menu)
            .item(&window_menu)
            .item(&help_menu)
            .build()?;

        app.set_menu(menu)?;
        app.on_menu_event(|app_handle, event| {
            handle_app_menu_event(app_handle, event.id().as_ref());
        });

        Ok(())
    }

    fn handle_app_menu_event(app: &AppHandle, id: &str) {
        match id {
            "menu_new_form" => {
                show_and_focus_main_window(app);
                let _ = app.emit("desktop://command", json!({ "action": "new-form" }));
            }
            "menu_open_dashboard" => {
                show_and_focus_main_window(app);
                let _ = app.emit("desktop://command", json!({ "action": "open-dashboard" }));
            }
            "menu_quick_search" => {
                show_and_focus_main_window(app);
                let _ = app.emit("desktop://command", json!({ "action": "quick-search" }));
            }
            "menu_copy_share_url" => {
                let _ = app.emit("desktop://command", json!({ "action": "copy-share-link" }));
            }
            "menu_export_responses" => {
                show_and_focus_main_window(app);
                let _ = app.emit("desktop://command", json!({ "action": "export-responses" }));
            }
            "menu_settings" => {
                show_and_focus_main_window(app);
                let _ = app.emit("desktop://command", json!({ "action": "open-settings" }));
            }
            "menu_reload" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.eval("window.location.reload()");
                }
            }
            "menu_check_updates" => {
                show_and_focus_main_window(app);
                let _ = app.emit("desktop://command", json!({ "action": "check-updates" }));
            }
            "menu_privacy" => {
                let _ = app.opener().open_url(config::PRIVACY_URL, None::<&str>);
            }
            "menu_terms" => {
                let _ = app.opener().open_url(config::TERMS_URL, None::<&str>);
            }
            "menu_security" => {
                let _ = app.opener().open_url(config::SECURITY_URL, None::<&str>);
            }
            "menu_support" => {
                let _ = app.opener().open_url(config::SUPPORT_MAILTO, None::<&str>);
            }
            "menu_quit" => {
                app.state::<AppState>()
                    .quitting
                    .store(true, Ordering::SeqCst);
                app.exit(0);
            }
            _ => {}
        }
    }
}
