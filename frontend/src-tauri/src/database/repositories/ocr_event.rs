use crate::database::models::OcrEvent;
use sqlx::SqlitePool;

pub struct OcrEventsRepository;

impl OcrEventsRepository {
    pub async fn save(pool: &SqlitePool, event: &OcrEvent) -> Result<(), sqlx::Error> {
        sqlx::query(
            "INSERT INTO ocr_events (id, meeting_id, timestamp_ms, window_id, text, regions_json, confidence, page_type, screenshot_ref, engine, content_hash, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&event.id)
        .bind(&event.meeting_id)
        .bind(event.timestamp_ms)
        .bind(&event.window_id)
        .bind(&event.text)
        .bind(&event.regions_json)
        .bind(event.confidence)
        .bind(&event.page_type)
        .bind(&event.screenshot_ref)
        .bind(&event.engine)
        .bind(&event.content_hash)
        .bind(&event.created_at)
        .execute(pool)
        .await?;
        Ok(())
    }

    pub async fn list_for_meeting(pool: &SqlitePool, meeting_id: &str) -> Result<Vec<OcrEvent>, sqlx::Error> {
        sqlx::query_as::<_, OcrEvent>(
            "SELECT id, meeting_id, timestamp_ms, window_id, text, regions_json, confidence, page_type, screenshot_ref, engine, content_hash, created_at
             FROM ocr_events WHERE meeting_id = ? ORDER BY timestamp_ms ASC",
        )
        .bind(meeting_id)
        .fetch_all(pool)
        .await
    }
}
