// audio/transcription/mod.rs
//
// Transcription module: Provider abstraction, engine management, and worker pool.

pub mod provider;
#[cfg(feature = "legacy-whisper")]
pub mod whisper_provider;
pub mod parakeet_provider;
pub mod fun_asr_provider;
pub mod engine;
pub mod worker;

// Re-export commonly used types
pub use provider::{TranscriptionError, TranscriptionProvider, TranscriptResult};
#[cfg(feature = "legacy-whisper")]
pub use whisper_provider::WhisperProvider;
pub use parakeet_provider::ParakeetProvider;
pub use fun_asr_provider::FunAsrProvider;
pub use engine::{
    TranscriptionEngine,
    validate_transcription_model_ready,
    get_or_init_transcription_engine,
};
#[cfg(feature = "legacy-whisper")]
pub use engine::get_or_init_whisper;
pub use worker::{
    start_transcription_task,
    reset_speech_detected_flag,
    TranscriptUpdate
};
