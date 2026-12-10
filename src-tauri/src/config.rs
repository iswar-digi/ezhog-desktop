use url::Url;

pub const APP_ORIGIN: &str = match option_env!("VITE_EZHOG_APP_ORIGIN") {
    Some(v) => v,
    None => "https://app.ezhog.com",
};
pub const MARKETING_ORIGIN: &str = match option_env!("VITE_EZHOG_MARKETING_ORIGIN") {
    Some(v) => v,
    None => "https://www.ezhog.com",
};
pub const API_ORIGIN: &str = match option_env!("VITE_EZHOG_API_ORIGIN") {
    Some(v) => v,
    None => "https://api.ezhog.com",
};

pub const PRIVACY_URL: &str = "https://www.ezhog.com/privacy-policy/";
pub const TERMS_URL: &str = "https://www.ezhog.com/terms/";
pub const SECURITY_URL: &str = "https://www.ezhog.com/security/";
pub const SUPPORT_MAILTO: &str = "mailto:social@ezhog.com";

pub const STORE_FILE: &str = "desktop-settings.json";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum NavigationDecision {
    AllowInApp,
    OpenExternalOAuth { provider: String },
    OpenExternalStripe,
    OpenExternalBrowser,
}

pub fn build_channel() -> &'static str {
    if cfg!(feature = "microsoft-store") {
        "microsoft-store"
    } else if cfg!(feature = "mac-app-store") {
        "mac-app-store"
    } else {
        "direct"
    }
}

pub fn updater_enabled() -> bool {
    cfg!(all(feature = "updater", not(feature = "microsoft-store")))
}

fn is_supported_locale(segment: &str) -> bool {
    matches!(
        segment.to_ascii_lowercase().as_str(),
        "en" | "ja" | "es" | "fr" | "de" | "pt" | "ar" | "zh-hans"
    )
}

fn strip_locale_prefix(path: &str) -> String {
    let trimmed = path.trim_end_matches('/');
    if trimmed.is_empty() || trimmed == "/" {
        return "/".to_string();
    }
    let mut parts = trimmed.split('/').filter(|s| !s.is_empty());
    if let Some(first) = parts.next() {
        if is_supported_locale(first) {
            let rest: Vec<&str> = parts.collect();
            if rest.is_empty() {
                return "/".to_string();
            }
            return format!("/{}", rest.join("/"));
        }
    }
    trimmed.to_string()
}

pub fn is_synthetic_blank_url(url: &Url) -> bool {
    matches!(
        url.scheme().to_ascii_lowercase().as_str(),
        "about" | "blob" | "data" | "javascript"
    )
}

pub fn is_auth_route_path(path: &str) -> bool {
    let clean = strip_locale_prefix(path);
    matches!(clean.as_str(), "/login" | "/signup")
}

pub fn classify_navigation(url: &Url) -> NavigationDecision {
    let scheme = url.scheme().to_ascii_lowercase();
    if scheme == "tauri" || scheme == "asset" || scheme == "about" || scheme == "blob" || scheme == "data" {
        return NavigationDecision::AllowInApp;
    }

    if scheme != "http" && scheme != "https" {
        return NavigationDecision::OpenExternalBrowser;
    }

    // Explicit external-browser handoff URLs (for example when opened as fallback tab/popup)
    if let Some(query) = url.query() {
        if query.split('&').any(|pair| pair == "mobile_oauth=1" || pair == "desktop_external=1") {
            return NavigationDecision::OpenExternalBrowser;
        }
    }

    let host = url.host_str().unwrap_or_default().to_ascii_lowercase();

    // Stripe Checkout & Customer Portal always open in the user's default system browser
    if host == "checkout.stripe.com"
        || host.ends_with(".checkout.stripe.com")
        || host == "billing.stripe.com"
        || host.ends_with(".billing.stripe.com")
    {
        return NavigationDecision::OpenExternalStripe;
    }

    // OAuth Identity Providers block embedded WebViews — hand off cleanly to system browser
    if host == "accounts.google.com" {
        return NavigationDecision::OpenExternalOAuth {
            provider: "google".into(),
        };
    }
    if host == "appleid.apple.com" {
        return NavigationDecision::OpenExternalOAuth {
            provider: "apple".into(),
        };
    }
    if host == "login.microsoftonline.com" || host == "login.live.com" {
        return NavigationDecision::OpenExternalOAuth {
            provider: "azure-ad".into(),
        };
    }
    if host == "www.linkedin.com" && url.path().contains("/oauth") {
        return NavigationDecision::OpenExternalOAuth {
            provider: "linkedin".into(),
        };
    }
    if host == "www.facebook.com" && url.path().contains("/oauth") {
        return NavigationDecision::OpenExternalOAuth {
            provider: "facebook".into(),
        };
    }
    if host == "api.login.yahoo.com" {
        return NavigationDecision::OpenExternalOAuth {
            provider: "yahoo".into(),
        };
    }

    let mut app_host = "app.ezhog.com";
    if let Ok(parsed_app) = Url::parse(APP_ORIGIN) {
        if let Some(h) = parsed_app.host_str() {
            let _ = h;
            app_host = "";
        }
    }
    let configured_app_matches = Url::parse(APP_ORIGIN)
        .ok()
        .and_then(|u| u.host_str().map(|h| h.eq_ignore_ascii_case(&host)))
        .unwrap_or(false);

    let is_trusted_app_host = configured_app_matches
        || matches!(
            host.as_str(),
            "app.ezhog.com"
                | "test2.app.ezhog.com"
                | "tauri.localhost"
                | "localhost"
                | "127.0.0.1"
        );
    let _ = app_host;

    if !is_trusted_app_host {
        return NavigationDecision::OpenExternalBrowser;
    }

    // Public respondent form previews & legal pages open in external browser
    let path_no_locale = strip_locale_prefix(url.path());
    if path_no_locale.starts_with("/play/")
        || path_no_locale == "/privacy-policy"
        || path_no_locale == "/terms"
        || path_no_locale == "/security"
    {
        return NavigationDecision::OpenExternalBrowser;
    }

    NavigationDecision::AllowInApp
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_app_workspace_routes() {
        let u = Url::parse("https://app.ezhog.com/workspace").unwrap();
        assert_eq!(classify_navigation(&u), NavigationDecision::AllowInApp);
    }

    #[test]
    fn sends_google_oauth_to_external_browser() {
        let u = Url::parse("https://accounts.google.com/o/oauth2/v2/auth").unwrap();
        assert_eq!(
            classify_navigation(&u),
            NavigationDecision::OpenExternalOAuth {
                provider: "google".into()
            }
        );
    }

    #[test]
    fn sends_stripe_checkout_to_external_browser() {
        let u = Url::parse("https://checkout.stripe.com/c/pay/cs_test_123").unwrap();
        assert_eq!(classify_navigation(&u), NavigationDecision::OpenExternalStripe);
    }

    #[test]
    fn sends_public_play_and_legal_links_to_external_browser() {
        let play = Url::parse("https://app.ezhog.com/play/abc123").unwrap();
        assert_eq!(classify_navigation(&play), NavigationDecision::OpenExternalBrowser);

        let terms = Url::parse("https://www.ezhog.com/terms/").unwrap();
        assert_eq!(classify_navigation(&terms), NavigationDecision::OpenExternalBrowser);
    }
}
