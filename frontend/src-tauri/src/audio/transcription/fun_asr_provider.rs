//! Fun-ASR CPU provider.
//!
//! The production desktop build uses the official Fun-ASR llama.cpp/GGUF runtime
//! as a sidecar. Keeping the integration behind `TranscriptionProvider` means the
//! recording pipeline stays independent of a specific ASR implementation.

use super::provider::{TranscriptResult, TranscriptionError, TranscriptionProvider};
use async_trait::async_trait;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, Runtime};

const SAMPLE_RATE: u32 = 16_000;
const MODEL_DIRECTORY: &str = "models/fun-asr";
const ENCODER_FILE: &str = "funasr-encoder-f16.gguf";
const DECODER_FILE: &str = "qwen3-0.6b-q8_0.gguf";
const VAD_FILE: &str = "fsmn-vad.gguf";

/// Runs the official Fun-ASR Nano GGUF executable for one VAD-prepared segment.
pub struct FunAsrProvider {
    binary_path: PathBuf,
    model_directory: PathBuf,
}

impl FunAsrProvider {
    pub fn from_app<R: Runtime>(app: &AppHandle<R>) -> Result<Self, String> {
        let app_data = app
            .path()
            .app_data_dir()
            .map_err(|error| error.to_string())?;
        let model_directory = app_data.join(MODEL_DIRECTORY);
        let executable = if cfg!(target_os = "windows") {
            "llama-funasr-cli.exe"
        } else {
            "llama-funasr-cli"
        };

        // Development installs the binary in app data. Packaged builds may place
        // it in resources; the app-data location is intentionally checked first
        // so a signed runtime update can replace the sidecar safely.
        let app_binary = app_data.join("bin").join(executable);
        let resource_binary = app
            .path()
            .resource_dir()
            .map_err(|error| error.to_string())?
            .join("binaries")
            .join(executable);
        let binary_path = if app_binary.exists() {
            app_binary
        } else {
            resource_binary
        };

        Ok(Self {
            binary_path,
            model_directory,
        })
    }

    fn encoder_path(&self) -> PathBuf {
        self.model_directory.join(ENCODER_FILE)
    }
    fn decoder_path(&self) -> PathBuf {
        self.model_directory.join(DECODER_FILE)
    }
    fn vad_path(&self) -> PathBuf {
        self.model_directory.join(VAD_FILE)
    }

    fn is_ready(&self) -> bool {
        self.binary_path.is_file()
            && self.encoder_path().is_file()
            && self.decoder_path().is_file()
            && self.vad_path().is_file()
    }
}

#[async_trait]
impl TranscriptionProvider for FunAsrProvider {
    async fn transcribe(
        &self,
        audio: Vec<f32>,
        _language: Option<String>,
    ) -> Result<TranscriptResult, TranscriptionError> {
        if !self.is_ready() {
            return Err(TranscriptionError::ModelNotLoaded);
        }
        if audio.len() < SAMPLE_RATE as usize / 4 {
            return Err(TranscriptionError::AudioTooShort {
                samples: audio.len(),
                minimum: SAMPLE_RATE as usize / 4,
            });
        }

        let input_file = tempfile::Builder::new()
            .prefix("lingjing-fun-asr-")
            .suffix(".wav")
            .tempfile()
            .map_err(|error| TranscriptionError::EngineFailed(error.to_string()))?;
        write_wav(input_file.path(), &audio)
            .map_err(|error| TranscriptionError::EngineFailed(error.to_string()))?;

        let output = tokio::process::Command::new(&self.binary_path)
            .args(["--enc", self.encoder_path().to_string_lossy().as_ref()])
            .args(["-m", self.decoder_path().to_string_lossy().as_ref()])
            .args(["-a", input_file.path().to_string_lossy().as_ref()])
            .args(["--vad", self.vad_path().to_string_lossy().as_ref()])
            .output()
            .await
            .map_err(|error| {
                TranscriptionError::EngineFailed(format!("Fun-ASR sidecar did not start: {error}"))
            })?;

        if !output.status.success() {
            return Err(TranscriptionError::EngineFailed(
                String::from_utf8_lossy(&output.stderr).trim().to_owned(),
            ));
        }

        let text = String::from_utf8_lossy(&output.stdout)
            .lines()
            .filter(|line| !line.trim().is_empty() && !line.trim_start().starts_with('['))
            .collect::<Vec<_>>()
            .join(" ");
        Ok(TranscriptResult {
            text: text.trim().to_owned(),
            confidence: None,
            is_partial: false,
        })
    }

    async fn is_model_loaded(&self) -> bool {
        self.is_ready()
    }

    async fn get_current_model(&self) -> Option<String> {
        self.is_ready().then(|| "Fun-ASR-Nano-2512-GGUF".to_owned())
    }

    fn provider_name(&self) -> &'static str {
        "Fun-ASR Nano (GGUF)"
    }
}

fn write_wav(path: &Path, samples: &[f32]) -> std::io::Result<()> {
    use std::io::Write;
    let mut file = std::fs::File::create(path)?;
    let data_size = (samples.len() * 2) as u32;
    file.write_all(b"RIFF")?;
    file.write_all(&(36 + data_size).to_le_bytes())?;
    file.write_all(b"WAVEfmt ")?;
    file.write_all(&16u32.to_le_bytes())?;
    file.write_all(&1u16.to_le_bytes())?;
    file.write_all(&1u16.to_le_bytes())?;
    file.write_all(&SAMPLE_RATE.to_le_bytes())?;
    file.write_all(&(SAMPLE_RATE * 2).to_le_bytes())?;
    file.write_all(&2u16.to_le_bytes())?;
    file.write_all(&16u16.to_le_bytes())?;
    file.write_all(b"data")?;
    file.write_all(&data_size.to_le_bytes())?;
    for sample in samples {
        let pcm = (sample.clamp(-1.0, 1.0) * i16::MAX as f32) as i16;
        file.write_all(&pcm.to_le_bytes())?;
    }
    Ok(())
}
