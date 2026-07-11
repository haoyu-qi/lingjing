use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CapturableWindow {
    pub id: u32,
    pub title: String,
    pub app_name: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowCaptureResult {
    pub window_id: u32,
    pub path: String,
    pub width: u32,
    pub height: u32,
    pub content_hash: String,
}

#[cfg(target_os = "windows")]
#[tauri::command]
pub async fn list_capturable_windows() -> Result<Vec<CapturableWindow>, String> {
    tokio::task::spawn_blocking(|| {
        let mut result = Vec::new();
        for window in xcap::Window::all().map_err(|error| error.to_string())? {
            let title = window.title().unwrap_or_default().trim().to_string();
            let minimized = window.is_minimized().unwrap_or(true);
            let width = window.width().unwrap_or(0);
            let height = window.height().unwrap_or(0);
            if title.is_empty() || minimized || width < 160 || height < 120 {
                continue;
            }
            result.push(CapturableWindow {
                id: window.id().map_err(|error| error.to_string())?,
                title,
                app_name: window.app_name().unwrap_or_default(),
                width,
                height,
            });
        }
        Ok(result)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
pub async fn list_capturable_windows() -> Result<Vec<CapturableWindow>, String> {
    Err("Window capture is currently available on Windows only".to_string())
}

#[cfg(target_os = "windows")]
#[tauri::command]
pub async fn capture_window<R: Runtime>(
    app: AppHandle<R>,
    window_id: u32,
) -> Result<WindowCaptureResult, String> {
    let capture_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("captures");
    tokio::fs::create_dir_all(&capture_dir)
        .await
        .map_err(|error| error.to_string())?;

    tokio::task::spawn_blocking(move || {
        let window = xcap::Window::all()
            .map_err(|error| error.to_string())?
            .into_iter()
            .find(|window| window.id().ok() == Some(window_id))
            .ok_or_else(|| "Selected window is no longer available".to_string())?;
        if window.is_minimized().unwrap_or(true) {
            return Err("Selected window is minimized".to_string());
        }

        let image = window.capture_image().map_err(|error| error.to_string())?;
        let hash = ring::digest::digest(&ring::digest::SHA256, image.as_raw());
        let content_hash = hash
            .as_ref()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        let path = capture_dir.join(format!("{window_id}-{content_hash}.png"));
        if !path.exists() {
            image.save(&path).map_err(|error| error.to_string())?;
        }
        Ok(WindowCaptureResult {
            window_id,
            path: path.to_string_lossy().to_string(),
            width: image.width(),
            height: image.height(),
            content_hash,
        })
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(not(target_os = "windows"))]
#[tauri::command]
pub async fn capture_window<R: Runtime>(
    _app: AppHandle<R>,
    _window_id: u32,
) -> Result<WindowCaptureResult, String> {
    Err("Window capture is currently available on Windows only".to_string())
}
