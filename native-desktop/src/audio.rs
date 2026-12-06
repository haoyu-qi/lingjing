use std::{
    fs::{self, File, OpenOptions},
    io::BufWriter,
    path::{Path, PathBuf},
    sync::{
        Arc,
        atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering::Relaxed},
        mpsc::{self, Receiver, SyncSender, TrySendError},
    },
    thread::{self, JoinHandle},
    time::Instant,
};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use hound::{SampleFormat, WavSpec, WavWriter};

use crate::store::{Record, Result};

static SESSION_NUMBER: AtomicU64 = AtomicU64::new(0);

#[derive(Default, Debug)]
pub struct AudioDevices {
    pub microphone: Option<String>,
    pub speaker: Option<String>,
}

pub fn default_devices() -> AudioDevices {
    let host = cpal::default_host();
    AudioDevices {
        microphone: host
            .default_input_device()
            .and_then(|device| device.name().ok()),
        speaker: host
            .default_output_device()
            .and_then(|device| device.name().ok()),
    }
}

#[derive(Default)]
struct StreamStatus {
    peak: AtomicU32,
    lost_frames: AtomicBool,
    interrupted: AtomicBool,
}

pub struct Recording {
    stream: Option<cpal::Stream>,
    writer: JoinHandle<Result<u64>>,
    status: Arc<StreamStatus>,
    temporary: PathBuf,
    id: String,
    timestamp: chrono::DateTime<chrono::Utc>,
    spec: WavSpec,
    active_since: Instant,
}

impl Recording {
    pub fn start(folder: &Path) -> Result<Self> {
        let device = cpal::default_host()
            .default_input_device()
            .ok_or("未找到可用麦克风")?;
        let config = device.default_input_config()?;
        let spec = WavSpec {
            channels: config.channels(),
            sample_rate: config.sample_rate().0,
            bits_per_sample: 16,
            sample_format: SampleFormat::Int,
        };
        if spec.channels == 0 || spec.sample_rate == 0 {
            return Err("麦克风采样格式无效".into());
        }
        let status = Arc::new(StreamStatus::default());
        let (sender, receiver) = mpsc::sync_channel(24);
        let device_config = config.config();
        let stream = match config.sample_format() {
            cpal::SampleFormat::F32 => build_stream(
                &device,
                &device_config,
                sender,
                Arc::clone(&status),
                |v: f32| (v.clamp(-1.0, 1.0) * 32767.0).round() as i16,
            ),
            cpal::SampleFormat::I16 => build_stream(
                &device,
                &device_config,
                sender,
                Arc::clone(&status),
                |v: i16| v,
            ),
            cpal::SampleFormat::U16 => build_stream(
                &device,
                &device_config,
                sender,
                Arc::clone(&status),
                |v: u16| (i32::from(v) - 32768) as i16,
            ),
            format => return Err(format!("当前麦克风采样格式暂不可用（{format}）").into()),
        }?;
        let timestamp = chrono::Utc::now();
        let id = format!(
            "mic-{}-{}",
            timestamp.timestamp_millis(),
            SESSION_NUMBER.fetch_add(1, Relaxed)
        );
        let temporary = folder.join(format!("{id}.wav.part"));
        let file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)?;
        let writer = thread::spawn(move || write_audio(file, spec, receiver));
        if let Err(error) = stream.play() {
            drop(stream);
            let _ = writer.join();
            let _ = fs::remove_file(temporary);
            return Err(error.into());
        }
        Ok(Self {
            stream: Some(stream),
            writer,
            status,
            temporary,
            id,
            timestamp,
            spec,
            active_since: Instant::now(),
        })
    }

    pub fn level(&self) -> f32 {
        f32::from_bits(self.status.peak.load(Relaxed))
    }

    pub fn interrupted(&self) -> bool {
        self.status.interrupted.load(Relaxed)
    }

    pub fn elapsed_seconds(&self) -> u64 {
        self.active_since.elapsed().as_secs()
    }

    pub fn finish(mut self) -> Result<Record> {
        drop(self.stream.take());
        let samples = self.writer.join().map_err(|_| "录音写入线程异常")??;
        if samples < u64::from(self.spec.channels) {
            fs::remove_file(&self.temporary)?;
            return Err("未收到麦克风采样。请检查设备及麦克风权限。".into());
        }

        let incomplete =
            self.status.interrupted.load(Relaxed) || self.status.lost_frames.load(Relaxed);
        let output = self.temporary.with_file_name(format!("{}.wav", self.id));
        fs::rename(&self.temporary, &output)?;
        let duration_ms =
            samples / u64::from(self.spec.channels) * 1000 / u64::from(self.spec.sample_rate);
        Ok(Record {
            id: self.id,
            title: format!(
                "麦克风录音 {}",
                self.timestamp
                    .with_timezone(&chrono::Local)
                    .format("%m-%d %H:%M")
            ),
            created_at: self.timestamp.to_rfc3339(),
            audio: Some(output),
            duration_ms: Some(duration_ms as i64),
            incomplete,
        })
    }
}

fn build_stream<T: cpal::SizedSample>(
    device: &cpal::Device,
    config: &cpal::StreamConfig,
    sender: SyncSender<Vec<i16>>,
    status: Arc<StreamStatus>,
    convert: impl Fn(T) -> i16 + Send + 'static,
) -> std::result::Result<cpal::Stream, cpal::BuildStreamError> {
    let on_error = Arc::clone(&status);
    device.build_input_stream(
        config,
        move |samples: &[T], _| {
            let mut amplitude = 0_u16;
            let values = samples
                .iter()
                .map(|sample| {
                    let value = convert(*sample);
                    amplitude = amplitude.max(value.unsigned_abs());
                    value
                })
                .collect::<Vec<_>>();
            status
                .peak
                .store((f32::from(amplitude) / 32768.0).to_bits(), Relaxed);
            match sender.try_send(values) {
                Ok(()) => {}
                Err(TrySendError::Full(_)) => status.lost_frames.store(true, Relaxed),
                Err(TrySendError::Disconnected(_)) => status.interrupted.store(true, Relaxed),
            }
        },
        move |_| on_error.interrupted.store(true, Relaxed),
        None,
    )
}

fn write_audio(file: File, spec: WavSpec, receiver: Receiver<Vec<i16>>) -> Result<u64> {
    let data_file = file.try_clone()?;
    let mut wave = WavWriter::new(BufWriter::new(file), spec)?;
    let mut samples = 0;
    for chunk in receiver {
        for value in chunk {
            wave.write_sample(value)?;
            samples += 1;
        }
    }
    wave.finalize()?;
    data_file.sync_all()?;
    Ok(samples)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::Library;

    #[test]
    fn finalizes_pcm_and_restores_unindexed_wave() -> Result<()> {
        let test = tempfile::tempdir()?;
        let folder = test.path().join("recordings");
        fs::create_dir_all(&folder)?;
        let file_path = folder.join("mic-1796500000000-0.wav");
        let (sender, receiver) = mpsc::sync_channel(2);
        sender.send(vec![0, 700, -700, 200])?;
        drop(sender);
        let spec = WavSpec {
            channels: 1,
            sample_rate: 16_000,
            bits_per_sample: 16,
            sample_format: SampleFormat::Int,
        };
        assert_eq!(write_audio(File::create(&file_path)?, spec, receiver)?, 4);
        assert_eq!(
            hound::WavReader::open(&file_path)?
                .samples::<i16>()
                .collect::<std::result::Result<Vec<_>, _>>()?,
            [0, 700, -700, 200],
        );
        let library = Library::open(test.path().to_owned())?;
        let records = library.records()?;
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].audio.as_ref(), Some(&file_path));
        assert!(records[0].incomplete);
        assert_eq!(Library::open(test.path().to_owned())?.records()?.len(), 1);
        Ok(())
    }
}
