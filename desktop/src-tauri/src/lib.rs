use serde::Serialize;
use tauri::{AppHandle, WebviewUrl, WebviewWindowBuilder};

#[derive(Serialize)]
struct SystemSummary {
    os: &'static str,
    arch: &'static str,
    worker_url: &'static str,
    signing_status: &'static str,
}

#[tauri::command]
fn get_system_summary() -> SystemSummary {
    SystemSummary {
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        worker_url: "http://127.0.0.1:8765",
        signing_status: "UNSIGNED_DEV_BUILD",
    }
}

/// Opens a dedicated isolated mini-browser modal so the investigator can
/// resolve a one-time government portal CAPTCHA or WAF challenge safely.
#[tauri::command]
async fn open_auth_browser_modal(app: AppHandle, url: String, domain: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Only http/https URLs are permitted in the auth modal.".into());
    }
    let label = format!("auth-modal-{}", domain.replace(['.', '-', ':'], "_"));
    let parsed = url.parse::<tauri::Url>().map_err(|e| format!("Invalid URL: {e}"))?;
    WebviewWindowBuilder::new(&app, label, WebviewUrl::External(parsed))
        .title(format!("Resolve Portal Verification — {domain}"))
        .inner_size(900.0, 700.0)
        .center()
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_system_summary,
            open_auth_browser_modal
        ])
        .run(tauri::generate_context!())
        .expect("error while running The Decoder Nexus Pro");
}
