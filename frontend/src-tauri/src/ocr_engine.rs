use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Deserialize;
use serde_json::json;
use std::time::Duration;

fn local_endpoint(endpoint: Option<String>) -> Result<String, String> {
    let raw = endpoint.unwrap_or_else(|| "http://127.0.0.1:10000".to_string());
    let parsed = url::Url::parse(&raw).map_err(|_| "Invalid local OCR endpoint".to_string())?;
    let is_loopback = matches!(parsed.host_str(), Some("127.0.0.1" | "localhost" | "::1"));
    if !is_loopback || parsed.scheme() != "http" {
        return Err("OCR endpoint must be a local loopback HTTP address".to_string());
    }
    Ok(raw.trim_end_matches('/').to_string())
}

#[derive(Debug, Deserialize)]
struct ChatResponse {
    choices: Vec<Choice>,
}

#[derive(Debug, Deserialize)]
struct Choice {
    message: Message,
}

#[derive(Debug, Deserialize)]
struct Message {
    content: String,
}

#[tauri::command]
pub async fn analyze_capture_with_unlimited_ocr(
    image_path: String,
    endpoint: Option<String>,
) -> Result<String, String> {
    let bytes = tokio::fs::read(&image_path)
        .await
        .map_err(|error| format!("Unable to read captured image: {error}"))?;
    let mime = if image_path.to_ascii_lowercase().ends_with(".jpg")
        || image_path.to_ascii_lowercase().ends_with(".jpeg")
    {
        "image/jpeg"
    } else {
        "image/png"
    };
    let image_url = format!("data:{mime};base64,{}", STANDARD.encode(bytes));
    let base = local_endpoint(endpoint)?;
    let payload = json!({
        "model": "Unlimited-OCR",
        "messages": [{
            "role": "user",
            "content": [
                {"type": "text", "text": "document parsing."},
                {"type": "image_url", "image_url": {"url": image_url}}
            ]
        }],
        "temperature": 0,
        "stream": false,
        "images_config": {"image_mode": "gundam"},
        "custom_params": {"ngram_size": 35, "window_size": 128}
    });

    let response = reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|error| error.to_string())?
        .post(format!("{base}/v1/chat/completions"))
        .json(&payload)
        .send()
        .await;
    let response = match response {
        Ok(response) => response,
        Err(_service_error) => {
            #[cfg(target_os = "windows")]
            {
                let fallback_path = image_path.clone();
                return tokio::task::spawn_blocking(move || recognize_with_windows_ocr(&fallback_path))
                    .await
                    .map_err(|error| format!("Windows 本地 OCR 任务失败：{error}"))?;
            }
            #[cfg(not(target_os = "windows"))]
            return Err(format!("Unlimited-OCR 本地服务不可用：{_service_error}"));
        }
    };
    if !response.status().is_success() {
        let status = response.status();
        let detail = response.text().await.unwrap_or_default();
        return Err(format!("Unlimited-OCR returned {status}: {detail}"));
    }
    let body: ChatResponse = response.json().await.map_err(|error| error.to_string())?;
    let text = body
        .choices
        .into_iter()
        .next()
        .map(|choice| choice.message.content.trim().to_string())
        .filter(|text| !text.is_empty())
        .ok_or_else(|| "Unlimited-OCR returned no text".to_string())?;
    Ok(text)
}

#[tauri::command]
pub async fn check_local_ocr_status(endpoint: Option<String>) -> Result<bool, String> {
    let base = local_endpoint(endpoint)?;
    let response = reqwest::Client::builder()
        .timeout(Duration::from_secs(3))
        .build()
        .map_err(|error| error.to_string())?
        .get(format!("{base}/v1/models"))
        .send()
        .await;
    if response.map(|value| value.status().is_success()).unwrap_or(false) {
        return Ok(true);
    }
    #[cfg(target_os = "windows")]
    return Ok(windows_ocr_available());
    #[cfg(not(target_os = "windows"))]
    Ok(false)
}

#[cfg(target_os = "windows")]
fn windows_ocr_available() -> bool {
    use windows::Media::Ocr::OcrEngine;
    OcrEngine::TryCreateFromUserProfileLanguages().is_ok()
}

#[cfg(target_os = "windows")]
fn recognize_with_windows_ocr(image_path: &str) -> Result<String, String> {
    use windows::core::HSTRING;
    use windows::Graphics::Imaging::BitmapDecoder;
    use windows::Media::Ocr::OcrEngine;
    use windows::Storage::{FileAccessMode, StorageFile};

    let file = StorageFile::GetFileFromPathAsync(&HSTRING::from(image_path))
        .map_err(|error| error.to_string())?
        .get()
        .map_err(|error| error.to_string())?;
    let stream = file.OpenAsync(FileAccessMode::Read)
        .map_err(|error| error.to_string())?
        .get()
        .map_err(|error| error.to_string())?;
    let decoder = BitmapDecoder::CreateAsync(&stream)
        .map_err(|error| error.to_string())?
        .get()
        .map_err(|error| error.to_string())?;
    let bitmap = decoder.GetSoftwareBitmapAsync()
        .map_err(|error| error.to_string())?
        .get()
        .map_err(|error| error.to_string())?;
    let engine = OcrEngine::TryCreateFromUserProfileLanguages()
        .map_err(|error| format!("无法创建 Windows OCR 引擎，请在 Windows 语言设置中安装中文 OCR 语言包：{error}"))?;
    let result = engine.RecognizeAsync(&bitmap)
        .map_err(|error| error.to_string())?
        .get()
        .map_err(|error| error.to_string())?;
    let text = result.Text().map_err(|error| error.to_string())?.to_string();
    if text.trim().is_empty() {
        return Err("Windows 本地 OCR 未识别到文字".to_string());
    }
    Ok(text.trim().to_string())
}
