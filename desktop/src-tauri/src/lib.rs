use serde::Serialize;
use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

struct WorkerChild(Mutex<Option<Child>>);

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
        signing_status: "UNSIGNED_BUILD_PENDING_CERTIFICATE",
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

fn find_worker_exe(app: &AppHandle) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("nexus-worker.exe"));
            candidates.push(dir.join("resources").join("nexus-worker.exe"));
        }
    }
    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("nexus-worker.exe"));
        candidates.push(res_dir.join("resources").join("nexus-worker.exe"));
    }
    candidates.into_iter().find(|p| p.is_file())
}

fn resolve_vault_path() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    let dir = base.join("The Decoder Nexus Pro");
    let _ = std::fs::create_dir_all(&dir);
    dir.join("nexus_vault.sqlite")
}

fn worker_already_listening() -> bool {
    let addr: SocketAddr = "127.0.0.1:8765".parse().expect("valid loopback addr");
    TcpStream::connect_timeout(&addr, Duration::from_millis(150)).is_ok()
}

fn spawn_local_worker(app: &AppHandle) -> Option<Child> {
    if worker_already_listening() {
        return None;
    }
    let worker_exe = find_worker_exe(app)?;
    let vault_path = resolve_vault_path();

    let mut cmd = Command::new(&worker_exe);
    cmd.arg("--db")
        .arg(&vault_path)
        .arg("--port")
        .arg("8765")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    // Point Tesseract at bundled eng + hin tessdata folder
    if let Some(parent) = worker_exe.parent() {
        let tess_a = parent.join("resources").join("tessdata");
        let tess_b = parent.join("tessdata");
        if tess_a.is_dir() {
            cmd.env("TESSDATA_PREFIX", tess_a);
        } else if tess_b.is_dir() {
            cmd.env("TESSDATA_PREFIX", tess_b);
        }
    }

    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    cmd.spawn().ok()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(WorkerChild(Mutex::new(None)))
        .setup(|app| {
            if let Some(child) = spawn_local_worker(app.handle()) {
                let state = app.state::<WorkerChild>();
                if let Ok(mut guard) = state.0.lock() {
                    *guard = Some(child);
                };
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_system_summary,
            open_auth_browser_modal
        ])
        .build(tauri::generate_context!())
        .expect("error while building The Decoder Nexus Pro")
        .run(|app_handle, event| {
            if let RunEvent::Exit = event {
                let state = app_handle.state::<WorkerChild>();
                if let Ok(mut guard) = state.0.lock() {
                    if let Some(mut child) = guard.take() {
                        let _ = child.kill();
                        let _ = child.wait();
                    }
                };
            }
        });
}
