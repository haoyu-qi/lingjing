use futures_util::StreamExt;
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter, Manager, Runtime};
use tokio::io::AsyncWriteExt;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelDownloadProgress {
    pub model: String,
    pub file: String,
    pub downloaded: u64,
    pub total: Option<u64>,
    pub status: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalModelStatus {
    pub fun_asr_ready: bool,
    pub unlimited_ocr_ready: bool,
}

struct ModelFile {
    model: &'static str,
    url: &'static str,
    relative_path: &'static str,
}

const MODEL_FILES: &[ModelFile] = &[
    ModelFile { model: "Fun-ASR", url: "https://huggingface.co/FunAudioLLM/Fun-ASR-Nano-GGUF/resolve/main/funasr-encoder-f16.gguf", relative_path: "fun-asr/funasr-encoder-f16.gguf" },
    ModelFile { model: "Fun-ASR", url: "https://huggingface.co/FunAudioLLM/Fun-ASR-Nano-GGUF/resolve/main/qwen3-0.6b-q8_0.gguf", relative_path: "fun-asr/qwen3-0.6b-q8_0.gguf" },
    ModelFile { model: "Fun-ASR", url: "https://huggingface.co/FunAudioLLM/fsmn-vad-GGUF/resolve/main/fsmn-vad.gguf", relative_path: "fun-asr/fsmn-vad.gguf" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/config.json", relative_path: "unlimited-ocr/config.json" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/configuration_deepseek_v2.py", relative_path: "unlimited-ocr/configuration_deepseek_v2.py" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/conversation.py", relative_path: "unlimited-ocr/conversation.py" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/deepencoder.py", relative_path: "unlimited-ocr/deepencoder.py" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/modeling_deepseekv2.py", relative_path: "unlimited-ocr/modeling_deepseekv2.py" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/modeling_unlimitedocr.py", relative_path: "unlimited-ocr/modeling_unlimitedocr.py" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/model-00001-of-000001.safetensors", relative_path: "unlimited-ocr/model-00001-of-000001.safetensors" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/model.safetensors.index.json", relative_path: "unlimited-ocr/model.safetensors.index.json" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/processor_config.json", relative_path: "unlimited-ocr/processor_config.json" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/special_tokens_map.json", relative_path: "unlimited-ocr/special_tokens_map.json" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/tokenizer.json", relative_path: "unlimited-ocr/tokenizer.json" },
    ModelFile { model: "Unlimited-OCR", url: "https://huggingface.co/baidu/Unlimited-OCR/resolve/main/tokenizer_config.json", relative_path: "unlimited-ocr/tokenizer_config.json" },
];

const FUN_ASR_RUNTIME_URL: &str = "https://github.com/FunAudioLLM/Fun-ASR/releases/download/runtime-llamacpp-v0.1.4/funasr-llamacpp-windows-x64.zip";

fn models_dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|error| error.to_string())?.join("models"))
}

fn ready(base: &Path, model: &str) -> bool {
    MODEL_FILES.iter().filter(|file| file.model == model).all(|file| base.join(file.relative_path).is_file())
}

#[tauri::command]
pub fn get_local_model_status<R: Runtime>(app: AppHandle<R>) -> Result<LocalModelStatus, String> {
    let base = models_dir(&app)?;
    let runtime_ready = app.path().app_data_dir().map_err(|error| error.to_string())?.join("bin/llama-funasr-cli.exe").is_file();
    Ok(LocalModelStatus { fun_asr_ready: ready(&base, "Fun-ASR") && runtime_ready, unlimited_ocr_ready: ready(&base, "Unlimited-OCR") })
}

pub fn start_automatic_model_downloads<R: Runtime>(app: AppHandle<R>) {
    tauri::async_runtime::spawn(async move {
        if let Err(error) = download_all(&app).await {
            let _ = app.emit("local-model-download-error", error);
        }
    });
}

async fn download_all<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let base = models_dir(app)?;
    tokio::fs::create_dir_all(&base).await.map_err(|error| error.to_string())?;
    let client = reqwest::Client::builder().connect_timeout(std::time::Duration::from_secs(30)).build().map_err(|error| error.to_string())?;
    ensure_fun_asr_runtime(app, &client).await?;
    for spec in MODEL_FILES {
        let destination = base.join(spec.relative_path);
        if destination.is_file() { continue; }
        download_file(app, &client, spec, &destination).await?;
    }
    let _ = app.emit("local-model-download-complete", get_local_model_status(app.clone())?);
    Ok(())
}

async fn ensure_fun_asr_runtime<R: Runtime>(app: &AppHandle<R>, client: &reqwest::Client) -> Result<(), String> {
    let app_data = app.path().app_data_dir().map_err(|error| error.to_string())?;
    let executable = app_data.join("bin/llama-funasr-cli.exe");
    if executable.is_file() { return Ok(()); }
    let spec = ModelFile { model: "Fun-ASR", url: FUN_ASR_RUNTIME_URL, relative_path: "runtime/funasr-llamacpp-windows-x64.zip" };
    let archive = app_data.join("downloads/funasr-llamacpp-windows-x64.zip");
    download_file(app, client, &spec, &archive).await?;
    let output = executable.clone();
    tokio::task::spawn_blocking(move || -> Result<(), String> {
        let file = std::fs::File::open(&archive).map_err(|error| error.to_string())?;
        let mut zip = zip::ZipArchive::new(file).map_err(|error| error.to_string())?;
        let index = (0..zip.len()).find(|index| zip.by_index(*index).map(|entry| entry.name().replace('\\', "/").ends_with("llama-funasr-cli.exe")).unwrap_or(false))
            .ok_or_else(|| "Fun-ASR runtime archive does not contain llama-funasr-cli.exe".to_string())?;
        let mut source = zip.by_index(index).map_err(|error| error.to_string())?;
        if let Some(parent) = output.parent() { std::fs::create_dir_all(parent).map_err(|error| error.to_string())?; }
        let mut destination = std::fs::File::create(&output).map_err(|error| error.to_string())?;
        std::io::copy(&mut source, &mut destination).map_err(|error| error.to_string())?;
        Ok(())
    }).await.map_err(|error| error.to_string())??;
    Ok(())
}

async fn download_file<R: Runtime>(app: &AppHandle<R>, client: &reqwest::Client, spec: &ModelFile, destination: &Path) -> Result<(), String> {
    if let Some(parent) = destination.parent() { tokio::fs::create_dir_all(parent).await.map_err(|error| error.to_string())?; }
    let partial = destination.with_extension(format!("{}part", destination.extension().and_then(|value| value.to_str()).map(|value| format!("{value}.")).unwrap_or_default()));
    let existing = tokio::fs::metadata(&partial).await.map(|metadata| metadata.len()).unwrap_or(0);
    let mut request = client.get(spec.url);
    if existing > 0 { request = request.header(reqwest::header::RANGE, format!("bytes={existing}-")); }
    let response = request.send().await.map_err(|error| error.to_string())?;
    let append = existing > 0 && response.status() == reqwest::StatusCode::PARTIAL_CONTENT;
    if !response.status().is_success() { return Err(format!("{} download failed: {}", spec.model, response.status())); }
    let total = response.content_length().map(|length| if append { length + existing } else { length });
    let mut file = tokio::fs::OpenOptions::new().create(true).write(true).append(append).truncate(!append).open(&partial).await.map_err(|error| error.to_string())?;
    let mut downloaded = if append { existing } else { 0 };
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|error| error.to_string())?;
        file.write_all(&chunk).await.map_err(|error| error.to_string())?;
        downloaded += chunk.len() as u64;
        let _ = app.emit("local-model-download-progress", ModelDownloadProgress { model: spec.model.to_string(), file: spec.relative_path.to_string(), downloaded, total, status: "downloading".to_string() });
    }
    file.flush().await.map_err(|error| error.to_string())?;
    drop(file);
    tokio::fs::rename(&partial, destination).await.map_err(|error| error.to_string())?;
    Ok(())
}
