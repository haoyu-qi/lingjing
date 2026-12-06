use std::{
    fs,
    path::{Path, PathBuf},
};

use rusqlite::{Connection, OpenFlags, params};

pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;

#[derive(Clone, Debug)]
pub struct Record {
    pub id: String,
    pub title: String,
    pub created_at: String,
    pub audio: Option<PathBuf>,
    pub duration_ms: Option<i64>,
    pub incomplete: bool,
}

pub struct Library {
    root: PathBuf,
    db: Connection,
}

impl Library {
    pub fn open(root: PathBuf) -> Result<Self> {
        fs::create_dir_all(root.join("recordings"))?;
        let db = Connection::open(root.join("library.sqlite"))?;
        db.execute_batch(
            "PRAGMA foreign_keys = ON;
             CREATE TABLE IF NOT EXISTS records (
               id TEXT PRIMARY KEY,
               title TEXT NOT NULL,
               created_at TEXT NOT NULL,
               audio_file TEXT,
               duration_ms INTEGER,
               incomplete INTEGER NOT NULL DEFAULT 0
             );
             CREATE TABLE IF NOT EXISTS transcript_segments (
               record_id TEXT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
               segment_id TEXT NOT NULL,
               timecode TEXT NOT NULL,
               text TEXT NOT NULL,
               PRIMARY KEY (record_id, segment_id)
             );",
        )?;
        let library = Self { root, db };
        library.recover_recordings()?;
        Ok(library)
    }

    pub fn recording_dir(&self) -> PathBuf {
        self.root.join("recordings")
    }

    pub fn records(&self) -> Result<Vec<Record>> {
        let folder = self.recording_dir();
        let mut statement = self.db.prepare(
            "SELECT id, title, created_at, audio_file, duration_ms, incomplete
             FROM records ORDER BY created_at DESC, id DESC",
        )?;
        Ok(statement
            .query_map([], |row| {
                let file: Option<String> = row.get(3)?;
                Ok(Record {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    created_at: row.get(2)?,
                    audio: file.map(|name| folder.join(name)),
                    duration_ms: row.get(4)?,
                    incomplete: row.get(5)?,
                })
            })?
            .collect::<std::result::Result<_, _>>()?)
    }

    pub fn register_recording(&self, record: &Record) -> Result<()> {
        let audio = record.audio.as_ref().ok_or("录音文件缺失")?;
        let name = audio
            .strip_prefix(self.recording_dir())
            .ok()
            .filter(|name| name.components().count() == 1)
            .and_then(Path::to_str)
            .ok_or("录音文件路径无效")?;

        self.db.execute(
            "INSERT INTO records (id,title,created_at,audio_file,duration_ms,incomplete)
             VALUES (?1,?2,?3,?4,?5,?6)
             ON CONFLICT(id) DO NOTHING",
            params![
                record.id,
                record.title,
                record.created_at,
                name,
                record.duration_ms,
                record.incomplete
            ],
        )?;
        Ok(())
    }

    pub fn transcript(&self, record_id: &str) -> Result<Vec<(String, String)>> {
        let mut statement = self.db.prepare(
            "SELECT timecode, text FROM transcript_segments
             WHERE record_id = ?1 ORDER BY timecode, segment_id",
        )?;
        Ok(statement
            .query_map([record_id], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<std::result::Result<_, _>>()?)
    }

    /// Import saved 0.1.x transcripts into the new library. The source may be a
    /// live SQLite database or a snapshot prepared by the old client.
    pub fn import_legacy(&mut self, path: &Path) -> Result<usize> {
        let source = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        source.execute_batch("BEGIN;")?;
        let mut rows = source.prepare("SELECT id,title,created_at FROM meetings")?;
        let mut segments = source
            .prepare("SELECT id,timestamp,transcript FROM transcripts WHERE meeting_id=?1")?;
        let tx = self.db.transaction()?;
        let mut added = 0;
        let records = rows.query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })?;
        for item in records {
            let (old_id, title, created_at) = item?;
            let id = format!("legacy:{old_id}");
            added += tx.execute(
                "INSERT INTO records (id,title,created_at) VALUES (?1,?2,?3)
                 ON CONFLICT(id) DO NOTHING",
                params![id, title, created_at],
            )?;
            let transcript = segments.query_map([&old_id], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                ))
            })?;
            for segment in transcript {
                let (segment_id, timecode, text) = segment?;
                tx.execute(
                    "INSERT INTO transcript_segments (record_id,segment_id,timecode,text)
                     VALUES (?1,?2,?3,?4) ON CONFLICT(record_id,segment_id) DO NOTHING",
                    params![id, segment_id, timecode, text],
                )?;
            }
        }
        tx.commit()?;
        Ok(added)
    }

    fn recover_recordings(&self) -> Result<()> {
        // A finalized WAV can outlive a failed database write. Restore only
        // files produced by our recorder and leave the original WAV untouched.
        for entry in self.recording_dir().read_dir()? {
            let entry = entry?;
            let path = entry.path();
            if !entry.file_type()?.is_file()
                || path.extension().and_then(|v| v.to_str()) != Some("wav")
            {
                continue;
            }
            let Some(id) = path.file_stem().and_then(|name| name.to_str()) else {
                continue;
            };
            let Some(timestamp) = id.strip_prefix("mic-").and_then(|v| v.split('-').next()) else {
                continue;
            };
            let Ok(millis) = timestamp.parse::<i64>() else {
                continue;
            };
            let Some(time) = chrono::DateTime::from_timestamp_millis(millis) else {
                continue;
            };
            let Ok(reader) = hound::WavReader::open(&path) else {
                continue;
            };
            if reader.spec().sample_rate == 0 || reader.duration() == 0 {
                continue;
            }
            let created_at = time.to_rfc3339();
            self.register_recording(&Record {
                id: id.to_owned(),
                title: "麦克风录音（恢复）".into(),
                created_at,
                audio: Some(path),
                duration_ms: Some(
                    i64::from(reader.duration()) * 1000 / i64::from(reader.spec().sample_rate),
                ),
                incomplete: true,
            })?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn imports_existing_database_once_without_writing_to_it() -> Result<()> {
        let test = tempfile::tempdir()?;
        let legacy = test.path().join("meeting_minutes.sqlite");
        Connection::open(&legacy)?.execute_batch(
            "CREATE TABLE meetings(id TEXT, title TEXT, created_at TEXT);
             CREATE TABLE transcripts(id TEXT, meeting_id TEXT, timestamp TEXT, transcript TEXT);
             INSERT INTO meetings VALUES('m1','产品周会','2026-12-06T10:00:00Z');
             INSERT INTO transcripts VALUES('s1','m1','00:01','原始转写');",
        )?;
        let source_bytes = fs::read(&legacy)?;
        let mut current = Library::open(test.path().join("new"))?;
        assert_eq!(current.import_legacy(&legacy)?, 1);
        assert_eq!(current.import_legacy(&legacy)?, 0);
        assert_eq!(current.records()?[0].title, "产品周会");
        assert_eq!(
            current.transcript("legacy:m1")?,
            [("00:01".into(), "原始转写".into())]
        );
        assert_eq!(fs::read(legacy)?, source_bytes);
        Ok(())
    }

    #[test]
    fn rolls_back_batch_if_source_changes_shape() -> Result<()> {
        let test = tempfile::tempdir()?;
        let legacy = test.path().join("legacy.sqlite");
        Connection::open(&legacy)?.execute_batch(
            "CREATE TABLE meetings(id TEXT, title TEXT, created_at TEXT);
             CREATE TABLE transcripts(id TEXT, meeting_id TEXT, timestamp TEXT, transcript TEXT);
             INSERT INTO meetings VALUES('m1','保留','2026-12-06T10:00:00Z');
             INSERT INTO transcripts VALUES('s1','m1','00:01',NULL);",
        )?;
        let mut current = Library::open(test.path().join("new"))?;
        assert!(current.import_legacy(&legacy).is_err());
        assert!(current.records()?.is_empty());
        Ok(())
    }
}
