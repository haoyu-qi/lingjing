use crate::database::{models::OcrEvent, repositories::ocr_event::OcrEventsRepository};
use crate::state::AppState;
use chrono::Utc;
use tauri::State;
use uuid::Uuid;

#[derive(serde::Deserialize)]
pub struct SaveOcrEventInput {
    pub meeting_id: String,
    pub timestamp_ms: i64,
    pub window_id: Option<String>,
    pub text: String,
    pub regions_json: Option<String>,
    pub confidence: Option<f64>,
    pub page_type: Option<String>,
    pub screenshot_ref: Option<String>,
    pub engine: String,
    pub content_hash: String,
}

#[tauri::command]
pub async fn save_ocr_event(state: State<'_, AppState>, input: SaveOcrEventInput) -> Result<OcrEvent, String> {
    if input.text.trim().is_empty() { return Err("OCR text must not be empty".to_string()); }
    let event = OcrEvent {
        id: format!("ocr-{}", Uuid::new_v4()), meeting_id: input.meeting_id,
        timestamp_ms: input.timestamp_ms.max(0), window_id: input.window_id,
        text: input.text.trim().to_string(), regions_json: input.regions_json,
        confidence: input.confidence, page_type: input.page_type.unwrap_or_else(|| "unknown".to_string()),
        screenshot_ref: input.screenshot_ref, engine: input.engine, content_hash: input.content_hash,
        created_at: Utc::now().to_rfc3339(),
    };
    OcrEventsRepository::save(state.db_manager.pool(), &event).await.map_err(|error| error.to_string())?;
    Ok(event)
}

#[tauri::command]
pub async fn get_ocr_events(state: State<'_, AppState>, meeting_id: String) -> Result<Vec<OcrEvent>, String> {
    OcrEventsRepository::list_for_meeting(state.db_manager.pool(), &meeting_id).await.map_err(|error| error.to_string())
}
