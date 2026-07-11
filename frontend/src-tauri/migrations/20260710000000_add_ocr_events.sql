CREATE TABLE IF NOT EXISTS ocr_events (
    id TEXT PRIMARY KEY NOT NULL,
    meeting_id TEXT NOT NULL,
    timestamp_ms INTEGER NOT NULL,
    window_id TEXT,
    text TEXT NOT NULL,
    regions_json TEXT,
    confidence REAL,
    page_type TEXT NOT NULL DEFAULT 'unknown',
    screenshot_ref TEXT,
    engine TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ocr_events_meeting_time
    ON ocr_events(meeting_id, timestamp_ms);
CREATE INDEX IF NOT EXISTS idx_ocr_events_content_hash
    ON ocr_events(meeting_id, content_hash);
