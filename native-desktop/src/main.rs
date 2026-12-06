mod audio;
mod detection;
mod meeting;
mod store;

use std::{
    path::{Path, PathBuf},
    process::{Child, Command},
    sync::Arc,
    time::{Duration, Instant},
};

use eframe::egui::{self, Color32, Frame, Margin, RichText, Stroke, Vec2};
use store::{Library, Record, Result};

const TITLE: &str = "灵镜 0.2.0";
const ICON: &[u8] = include_bytes!("../assets/icon.png");
const INK: Color32 = Color32::from_rgb(21, 41, 68);
const MUTED: Color32 = Color32::from_rgb(76, 96, 125);
const BORDER: Color32 = Color32::from_rgb(217, 227, 241);
const PAPER: Color32 = Color32::from_rgb(242, 246, 252);
const BLUE: Color32 = Color32::from_rgb(36, 89, 223);
const NIGHT: Color32 = Color32::from_rgb(17, 31, 53);
const WHITE: Color32 = Color32::WHITE;
const RED: Color32 = Color32::from_rgb(165, 41, 62);

fn main() -> Result<()> {
    let smoke = std::env::args().any(|arg| arg == "--smoke");
    let small = std::env::args().any(|arg| arg == "--compact");
    let dimensions = if small {
        [900.0, 700.0]
    } else {
        [1100.0, 700.0]
    };
    let root = application_data()?;
    let library = Library::open(root)?;
    let mut viewport = egui::ViewportBuilder::default()
        .with_inner_size(dimensions)
        .with_min_inner_size([760.0, 540.0]);
    if let Ok(icon) = eframe::icon_data::from_png_bytes(ICON) {
        viewport = viewport.with_icon(icon);
    }
    let options = eframe::NativeOptions {
        viewport,
        renderer: eframe::Renderer::Wgpu,
        centered: true,
        ..Default::default()
    };
    eframe::run_native(
        TITLE,
        options,
        Box::new(move |cc| {
            set_theme(&cc.egui_ctx);
            let mut app = App::new(library, &cc.egui_ctx);
            if smoke {
                app.smoke = Some(Smoke {
                    deadline: Instant::now() + Duration::from_secs(3),
                    assistant_opened: false,
                    stage_opened: false,
                });
                app.assistant = true;
                app.stage = true;
            }
            Ok(Box::new(app))
        }),
    )
    .map_err(|error| error.to_string().into())
}

fn application_data() -> Result<PathBuf> {
    if let Some(path) = std::env::var_os("LINGJING_NATIVE_DATA_DIR") {
        return Ok(PathBuf::from(path));
    }
    let home = std::env::var_os("HOME")
        .map(PathBuf::from)
        .ok_or("找不到本机用户目录")?;
    Ok(if cfg!(target_os = "macos") {
        home.join("Library/Application Support/com.lingjing.ai.native-preview")
    } else {
        std::env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .unwrap_or(home)
            .join("LingjingNative")
    })
}

fn legacy_path() -> String {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .map(|path| {
            path.join("Library/Application Support/com.lingjing.ai/meeting_minutes.sqlite")
                .to_string_lossy()
                .into_owned()
        })
        .unwrap_or_default()
}

fn set_theme(ctx: &egui::Context) {
    let mut fonts = egui::FontDefinitions::default();
    for path in [
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/System/Library/Fonts/PingFang.ttc",
        "C:/Windows/Fonts/msyh.ttc",
    ] {
        if let Ok(data) = std::fs::read(path) {
            fonts
                .font_data
                .insert("zh".into(), Arc::new(egui::FontData::from_owned(data)));
            for family in [egui::FontFamily::Proportional, egui::FontFamily::Monospace] {
                fonts.families.entry(family).or_default().push("zh".into());
            }
            break;
        }
    }
    ctx.set_fonts(fonts);
    let mut style = (*ctx.style()).clone();
    style.visuals = egui::Visuals::light();
    style.visuals.window_fill = WHITE;
    style.visuals.panel_fill = PAPER;
    style.visuals.override_text_color = Some(INK);
    style.visuals.selection.bg_fill = Color32::from_rgb(219, 232, 255);
    style.visuals.widgets.hovered.bg_stroke = Stroke::new(1.0_f32, BLUE);
    style.spacing.item_spacing = Vec2::new(8.0, 9.0);
    ctx.set_style(style);
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Page {
    Workspace,
    Meeting,
    Recording,
    Library,
    Settings,
}

impl Page {
    fn title(self) -> &'static str {
        match self {
            Self::Workspace => "工作台",
            Self::Meeting => "视频会议",
            Self::Recording => "本机录音",
            Self::Library => "记录库",
            Self::Settings => "设置",
        }
    }
}

struct Smoke {
    deadline: Instant,
    assistant_opened: bool,
    stage_opened: bool,
}

struct App {
    page: Page,
    library: Library,
    records: Vec<Record>,
    record_id: Option<String>,
    transcript: Vec<(String, String)>,
    recording: Option<audio::Recording>,
    player: Option<Child>,
    devices: audio::AudioDevices,
    detection: detection::Detection,
    assistant: bool,
    stage: bool,
    participants: u16,
    source_path: String,
    logo: Option<egui::TextureHandle>,
    notice: Option<String>,
    smoke: Option<Smoke>,
}

impl App {
    fn new(library: Library, ctx: &egui::Context) -> Self {
        let logo = eframe::icon_data::from_png_bytes(ICON).ok().map(|icon| {
            let pixels = egui::ColorImage::from_rgba_unmultiplied(
                [icon.width as usize, icon.height as usize],
                &icon.rgba,
            );
            ctx.load_texture("lingjing-icon", pixels, egui::TextureOptions::LINEAR)
        });
        let mut app = Self {
            page: Page::Workspace,
            library,
            records: Vec::new(),
            record_id: None,
            transcript: Vec::new(),
            recording: None,
            player: None,
            devices: audio::default_devices(),
            detection: detection::Detection::default(),
            assistant: false,
            stage: false,
            participants: 4,
            source_path: legacy_path(),
            logo,
            notice: None,
            smoke: None,
        };
        app.refresh_records();
        app
    }

    fn refresh_records(&mut self) {
        match self.library.records() {
            Ok(records) => self.records = records,
            Err(error) => self.notice = Some(format!("无法读取记录库：{error}")),
        }
    }

    fn start_recording(&mut self) {
        if self.recording.is_some() {
            return;
        }
        self.stop_playback();
        match audio::Recording::start(&self.library.recording_dir()) {
            Ok(recording) => {
                self.recording = Some(recording);
                self.notice = None;
            }
            Err(error) => self.notice = Some(format!("无法开始录音：{error}")),
        }
    }

    fn stop_recording(&mut self) {
        let Some(recording) = self.recording.take() else {
            return;
        };
        match recording.finish() {
            Ok(record) => match self.library.register_recording(&record) {
                Ok(()) => {
                    self.refresh_records();
                    self.notice = Some(if record.incomplete {
                        "已保存录音。采集有中断或丢帧。".into()
                    } else {
                        "已保存到记录库".into()
                    });
                }
                Err(error) => self.notice = Some(format!("原音已保存，记录索引写入失败：{error}")),
            },
            Err(error) => self.notice = Some(format!("录音结束：{error}")),
        }
    }

    fn stop_playback(&mut self) {
        if let Some(mut player) = self.player.take() {
            let _ = player.kill();
            let _ = player.wait();
        }
    }

    fn start_playback(&mut self, path: &Path) {
        self.stop_playback();
        if !path.is_file() {
            self.notice = Some("找不到原音文件".into());
            return;
        }
        #[cfg(target_os = "macos")]
        match Command::new("/usr/bin/afplay").arg(path).spawn() {
            Ok(player) => self.player = Some(player),
            Err(error) => self.notice = Some(format!("无法播放原音：{error}")),
        }
        #[cfg(not(target_os = "macos"))]
        {
            self.notice = Some("本地回放当前在 macOS 封测".into());
        }
    }

    fn workspace(&mut self, ui: &mut egui::Ui) {
        ui.columns(2, |cols| {
            card(NIGHT).show(&mut cols[0], |ui| {
                ui.set_min_size([ui.available_width(), 143.0].into());
                ui.label(
                    RichText::new("发起视频会议")
                        .size(25.0)
                        .strong()
                        .color(WHITE),
                );
                ui.label(
                    RichText::new("局域网直连或服务会议").color(Color32::from_rgb(170, 194, 231)),
                );
                ui.add_space(12.0);
                if action(ui, "检查会议设备", BLUE) {
                    self.page = Page::Meeting;
                }
            });
            card(WHITE).show(&mut cols[1], |ui| {
                ui.set_min_size([ui.available_width(), 143.0].into());
                ui.label(RichText::new("开始本机记录").size(25.0).strong());
                ui.label(RichText::new("麦克风原音保存到本机").color(MUTED));
                ui.add_space(12.0);
                if action(ui, "打开录音", BLUE) {
                    self.page = Page::Recording;
                }
            });
        });
        ui.add_space(16.0);
        ui.horizontal(|ui| {
            ui.heading("最近记录");
            if ui.button("打开记录库").clicked() {
                self.page = Page::Library;
            }
        });
        self.record_rows(ui, 3);
    }

    fn meeting(&mut self, ui: &mut egui::Ui) {
        card(WHITE).show(ui, |ui| {
            ui.set_min_width(ui.available_width());
            ui.heading("会前检查");
            ui.label(format!(
                "麦克风　{}",
                self.devices.microphone.as_deref().unwrap_or("未检测到设备")
            ));
            ui.label(format!(
                "扬声器　{}",
                self.devices.speaker.as_deref().unwrap_or("未检测到设备")
            ));
            if ui.button("刷新设备").clicked() {
                self.devices = audio::default_devices();
            }
            ui.separator();
            ui.horizontal(|ui| {
                ui.label("预计参会方数");
                ui.add(egui::DragValue::new(&mut self.participants).range(1..=200));
            });
            if let Some(route) = meeting::Route::for_quota(self.participants) {
                ui.label(RichText::new(route.title()).strong().color(BLUE));
                if self.participants > 10 {
                    ui.label(RichText::new("十方封测以上的容量分批验收").color(MUTED));
                }
            }
            if action(ui, "打开会场布局预览", BLUE) {
                self.stage = true;
            }
            ui.label(RichText::new("会议媒体连接待接入").color(MUTED));
        });
    }

    fn recording_controls(&mut self, ui: &mut egui::Ui) {
        if let Some(recording) = &self.recording {
            let sec = recording.elapsed_seconds();
            ui.label(
                RichText::new(format!("正在录音　{:02}:{:02}", sec / 60, sec % 60))
                    .strong()
                    .color(RED),
            );
            ui.add(egui::ProgressBar::new(recording.level()).desired_width(220.0));
            if recording.interrupted() {
                ui.label(RichText::new("麦克风已中断，可保存已采集的原音").color(RED));
            }
            if action(ui, "停止并保存", RED) {
                self.stop_recording();
            }
        } else if action(ui, "录制麦克风", BLUE) {
            self.start_recording();
        }
    }

    fn record_rows(&mut self, ui: &mut egui::Ui, limit: usize) {
        if self.records.is_empty() {
            ui.label(RichText::new("还没有记录").color(MUTED));
            return;
        }
        let mut open = None;
        for record in self.records.iter().take(limit) {
            card(WHITE).show(ui, |ui| {
                ui.set_min_width(ui.available_width());
                if ui
                    .selectable_label(self.record_id.as_ref() == Some(&record.id), &record.title)
                    .clicked()
                {
                    open = Some(record.id.clone());
                }
            });
        }
        if let Some(id) = open {
            self.record_id = Some(id.clone());
            self.page = Page::Library;
            match self.library.transcript(&id) {
                Ok(transcript) => self.transcript = transcript,
                Err(error) => {
                    self.transcript.clear();
                    self.notice = Some(format!("无法读取转写：{error}"));
                }
            }
        }
    }

    fn record_view(&mut self, ui: &mut egui::Ui) {
        self.record_rows(ui, usize::MAX);
        let Some(record) = self
            .records
            .iter()
            .find(|r| Some(&r.id) == self.record_id.as_ref())
            .cloned()
        else {
            return;
        };
        card(WHITE).show(ui, |ui| {
            ui.set_min_width(ui.available_width());
            ui.heading(record.title);
            ui.label(RichText::new(record.created_at).small().color(MUTED));
            if record.incomplete {
                ui.label(RichText::new("此录音可能缺少部分音频").color(RED));
            }
            if let Some(audio) = &record.audio {
                if let Some(ms) = record.duration_ms {
                    ui.label(format!("麦克风原音 · {:.1} 秒", ms as f64 / 1000.0));
                }
                if self.player.is_some() {
                    if ui.button("停止回放").clicked() {
                        self.stop_playback();
                    }
                } else if ui
                    .add_enabled(self.recording.is_none(), egui::Button::new("回放原音"))
                    .clicked()
                {
                    self.start_playback(audio);
                }
            }
            if !self.transcript.is_empty() {
                ui.separator();
                ui.heading("转写记录");
                for (timestamp, text) in &self.transcript {
                    ui.label(RichText::new(timestamp.as_str()).small().color(MUTED));
                    ui.label(text);
                }
            }
        });
    }

    fn settings(&mut self, ui: &mut egui::Ui) {
        card(WHITE).show(ui, |ui| {
            ui.set_min_width(ui.available_width());
            ui.heading("旧版记录导入");
            ui.label("选择旧版 SQLite 可导入已保存的记录和转写。");
            ui.text_edit_singleline(&mut self.source_path);
            if ui
                .add_enabled(
                    !self.source_path.trim().is_empty(),
                    egui::Button::new("导入旧版记录"),
                )
                .clicked()
            {
                match self
                    .library
                    .import_legacy(Path::new(self.source_path.trim()))
                {
                    Ok(added) => {
                        self.refresh_records();
                        self.notice = Some(format!("导入完成，新增 {added} 条记录"));
                    }
                    Err(error) => self.notice = Some(format!("导入失败：{error}")),
                }
            }
            ui.separator();
            ui.label(RichText::new(TITLE).strong());
            ui.label(RichText::new("Rust 原生开发版").color(MUTED));
        });
    }

    fn assistant_window(&mut self, ctx: &egui::Context) {
        if !self.assistant {
            return;
        }
        ctx.show_viewport_immediate(
            egui::ViewportId::from_hash_of("meeting-assistant"),
            egui::ViewportBuilder::default()
                .with_title("灵镜 · 会议检测")
                .with_inner_size([350.0, 380.0])
                .with_min_inner_size([310.0, 290.0])
                .with_always_on_top(),
            |ctx, class| {
                if let Some(smoke) = self.smoke.as_mut() {
                    smoke.assistant_opened |= class != egui::ViewportClass::Embedded;
                }
                let mut visible = self.assistant;
                let content = |ui: &mut egui::Ui| {
                    ui.heading("本机会议检测");
                    if let Some(time) = &self.detection.last_check {
                        ui.label(
                            RichText::new(format!("上次检测 {time}"))
                                .small()
                                .color(MUTED),
                        );
                        if self.detection.observed.is_empty() {
                            ui.label("未检测到支持的会议软件");
                        }
                        for app in &self.detection.observed {
                            ui.label(format!("{app} · 正在运行"));
                        }
                    } else {
                        ui.label("正在检测本机会议软件");
                    }
                    ui.separator();
                    self.recording_controls(ui);
                    if let Some(notice) = &self.notice {
                        ui.label(notice);
                    }
                    if ui.button("隐藏").clicked() {
                        self.assistant = false;
                    }
                };
                if class == egui::ViewportClass::Embedded {
                    egui::Window::new("会议检测")
                        .open(&mut visible)
                        .show(ctx, content);
                    self.assistant &= visible;
                } else {
                    egui::CentralPanel::default()
                        .frame(card(PAPER))
                        .show(ctx, content);
                    if ctx.input(|i| i.viewport().close_requested()) {
                        self.assistant = false;
                    }
                }
            },
        );
    }

    fn stage_window(&mut self, ctx: &egui::Context) {
        if !self.stage {
            return;
        }
        ctx.show_viewport_immediate(
            egui::ViewportId::from_hash_of("meeting-stage"),
            egui::ViewportBuilder::default()
                .with_title("灵镜 · 会场布局预览")
                .with_inner_size([880.0, 620.0])
                .with_min_inner_size([640.0, 420.0]),
            |ctx, class| {
                if let Some(smoke) = self.smoke.as_mut() {
                    smoke.stage_opened |= class != egui::ViewportClass::Embedded;
                }
                let mut visible = self.stage;
                let content = |ui: &mut egui::Ui| {
                    ui.label(
                        RichText::new("会场布局预览")
                            .size(21.0)
                            .strong()
                            .color(WHITE),
                    );
                    ui.label(RichText::new("媒体未连接").color(Color32::from_rgb(178, 198, 231)));
                    ui.add_space(12.0);
                    ui.columns(2, |cols| {
                        for (i, col) in cols.iter_mut().enumerate() {
                            Frame::new()
                                .fill(Color32::from_rgb(34, 54, 86))
                                .inner_margin(16)
                                .corner_radius(10)
                                .show(col, |ui| {
                                    ui.set_min_size([ui.available_width(), 170.0].into());
                                    ui.label(
                                        RichText::new(if i == 0 {
                                            "本机画面"
                                        } else {
                                            "远端画面"
                                        })
                                        .color(WHITE),
                                    );
                                });
                        }
                    });
                    if action(ui, "关闭会场预览", RED) {
                        self.stage = false;
                    }
                };
                if class == egui::ViewportClass::Embedded {
                    egui::Window::new("会场布局预览")
                        .open(&mut visible)
                        .show(ctx, content);
                    self.stage &= visible;
                } else {
                    egui::CentralPanel::default()
                        .frame(card(NIGHT))
                        .show(ctx, content);
                    if ctx.input(|i| i.viewport().close_requested()) {
                        self.stage = false;
                    }
                }
            },
        );
    }
}

impl eframe::App for App {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        if let Some(smoke) = self.smoke.as_ref() {
            if Instant::now() >= smoke.deadline {
                let chinese = ctx.fonts_mut(|fonts| {
                    fonts.has_glyphs(&egui::FontId::proportional(14.0), "灵镜会场记录")
                });
                assert!(chinese, "原生窗口没有可用的中文字体");
                assert!(
                    smoke.stage_opened && smoke.assistant_opened,
                    "未创建独立会场和悬浮窗"
                );
                assert!(
                    self.detection.last_check.is_some(),
                    "本机会议软件检测未返回"
                );
                eprintln!("灵镜 0.2.0 原生窗口、会场预览及悬浮窗已渲染，中文字体和本机检测可用");
                self.smoke = None;
                ctx.send_viewport_cmd(egui::ViewportCommand::Close);
                return;
            }
            ctx.request_repaint_after(Duration::from_millis(100));
        }
        if self
            .player
            .as_mut()
            .is_some_and(|child| child.try_wait().ok().flatten().is_some())
        {
            self.player = None;
        }
        self.detection.tick(self.assistant);
        if self.assistant || self.recording.is_some() || self.player.is_some() {
            ctx.request_repaint_after(Duration::from_millis(100));
        }
        egui::SidePanel::left("nav")
            .exact_width(180.0)
            .frame(card(WHITE))
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    if let Some(logo) = &self.logo {
                        ui.image((logo.id(), egui::vec2(36.0, 36.0)));
                    }
                    ui.label(RichText::new("灵镜").size(21.0).strong());
                });
                ui.add_space(14.0);
                for page in [
                    Page::Workspace,
                    Page::Meeting,
                    Page::Recording,
                    Page::Library,
                    Page::Settings,
                ] {
                    if ui
                        .add_sized(
                            [148.0, 34.0],
                            egui::Button::selectable(self.page == page, page.title()),
                        )
                        .clicked()
                    {
                        self.page = page;
                    }
                }
                ui.add_space(10.0);
                if ui.button("会议检测悬浮窗").clicked() {
                    self.assistant = !self.assistant;
                }
                ui.with_layout(egui::Layout::bottom_up(egui::Align::LEFT), |ui| {
                    ui.label(RichText::new("0.2.0 · 原生开发版").small().color(MUTED));
                });
            });
        egui::CentralPanel::default()
            .frame(card(PAPER).inner_margin(Margin::same(22)))
            .show(ctx, |ui| {
                egui::ScrollArea::vertical().show(ui, |ui| {
                    ui.label(RichText::new(self.page.title()).size(30.0).strong());
                    ui.add_space(8.0);
                    if let Some(notice) = &self.notice {
                        ui.label(RichText::new(notice).color(MUTED));
                    }
                    match self.page {
                        Page::Workspace => self.workspace(ui),
                        Page::Meeting => self.meeting(ui),
                        Page::Recording => {
                            card(WHITE).show(ui, |ui| {
                                ui.set_min_width(ui.available_width());
                                ui.heading("麦克风原音");
                                ui.label(
                                    self.devices
                                        .microphone
                                        .as_deref()
                                        .unwrap_or("未检测到麦克风"),
                                );
                                self.recording_controls(ui);
                            });
                        }
                        Page::Library => self.record_view(ui),
                        Page::Settings => self.settings(ui),
                    }
                });
            });
        self.assistant_window(ctx);
        self.stage_window(ctx);
    }

    fn on_exit(&mut self) {
        self.stop_recording();
        self.stop_playback();
    }
}

fn card(fill: Color32) -> Frame {
    Frame::new()
        .fill(fill)
        .stroke(Stroke::new(1.0_f32, BORDER))
        .inner_margin(15)
        .corner_radius(11)
}

fn action(ui: &mut egui::Ui, title: &str, color: Color32) -> bool {
    ui.add_sized(
        [125.0, 34.0],
        egui::Button::new(RichText::new(title).color(WHITE).strong()).fill(color),
    )
    .clicked()
}
