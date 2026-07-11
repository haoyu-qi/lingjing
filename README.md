# 灵境 Lingjing

本地优先的 AI 会议助手，可外挂在腾讯会议、飞书、钉钉、Zoom、Teams 和浏览器会议等任意视频会议系统外运行。

[![Release](https://img.shields.io/github/v/release/haoyu-qi/lingjing)](https://github.com/haoyu-qi/lingjing/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/haoyu-qi/lingjing/total)](https://github.com/haoyu-qi/lingjing/releases)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE.md)
[![Platform](https://img.shields.io/badge/platform-Windows-0078D4)](https://github.com/haoyu-qi/lingjing/releases/latest)

> 当前版本处于 Windows MVP 测试阶段。ASR 与 OCR 模型均在本地运行，首次启动需要联网下载模型。

## 核心能力

- **本地语音转写**：使用 [Fun-ASR](https://github.com/FunAudioLLM/Fun-ASR) GGUF 模型进行中文优先的本地 ASR。
- **本地屏幕 OCR**：选择指定会议窗口并截取关键画面，通过 Unlimited-OCR 本地模型识别演示文稿、白板、表格和共享屏幕内容。
- **外挂任意会议系统**：不依赖会议平台 API，不以机器人身份加入会议。
- **会议时间线**：将语音转写片段与 OCR 事件按会议相对时间关联。
- **本地数据存储**：会议、转写、OCR 事件和录音保存在用户设备上。
- **自动准备模型**：启动后自动下载 Fun-ASR、Unlimited-OCR 及 Fun-ASR Windows 运行时，支持断点续传。
- **AI 会议总结**：可使用本地 Ollama 或 OpenAI 兼容服务生成纪要与行动项。
- **自动更新**：客户端从本项目的 GitHub Releases 检查经过签名的更新。

## 下载与安装

从 [最新 Release](https://github.com/haoyu-qi/lingjing/releases/latest) 下载：

```text
Lingjing_0.1.0_x64-setup.exe
```

运行安装程序后启动灵境。首次启动会自动下载本地模型，请预留约 9 GB 可用磁盘空间并保持网络连接。下载中断后，下次启动会从已有进度继续。

当前安装包仅面向 Windows x64。

## 使用流程

1. 启动灵境并允许麦克风、系统音频和屏幕录制权限。
2. 等待 Fun-ASR 与 Unlimited-OCR 模型准备完成。
3. 选择需要记录的视频会议窗口。
4. 开始录音，查看实时转写。
5. 在会议详情中截取窗口画面并执行本地 OCR。
6. 停止录音后查看转写、OCR 时间线并生成会议总结。

## 隐私边界

- ASR 和 OCR 不会回退到云端服务。
- OCR 客户端只允许连接 `127.0.0.1`、`localhost` 或 `::1`。
- 灵境只采集用户明确选择的会议窗口，不默认采集整个桌面。
- 使用外部大语言模型生成总结时，相关文本会发送到用户自行配置的服务；需要完全离线时请使用本地 Ollama。

## 模型与运行环境

### Fun-ASR

默认下载以下本地文件：

- `funasr-encoder-f16.gguf`
- `qwen3-0.6b-q8_0.gguf`
- `fsmn-vad.gguf`
- 官方 `llama-funasr-cli.exe` Windows x64 运行时

### Unlimited-OCR

模型文件会下载到灵境应用数据目录。OCR 推理服务需要本机可用的 NVIDIA/CUDA 与 Python 推理环境；客户端会在服务健康检查通过后开放 OCR 识别。

## 技术架构

```text
视频会议窗口 ──> xcap 窗口截图 ──> Unlimited-OCR 本地服务 ──> OCR 时间线
麦克风/系统音频 ──> FFmpeg/音频管线 ──> Fun-ASR GGUF ───────> 转写时间线
                                                         │
                                                         └──> 会议总结与行动项
```

- 桌面框架：Tauri 2
- 原生后端：Rust
- 前端：Next.js、React、TypeScript、Tailwind CSS
- 本地存储：SQLite 与本地会议文件
- 窗口采集：xcap
- ASR：Fun-ASR Nano GGUF
- OCR：Unlimited-OCR 本地服务

详细设计参见：

- [灵境架构说明](docs/lingjing-architecture.md)
- [Fun-ASR 运行时说明](docs/fun-asr-runtime.md)
- [产品规格](Product-Spec.md)

## 本地开发

### 环境要求

- Windows 10/11 x64
- Node.js 18+
- pnpm（项目推荐通过 Corepack 调用）
- Rust stable，MSVC 工具链
- Visual Studio Build Tools（Desktop development with C++）
- CMake、LLVM/Clang

### 启动开发环境

```powershell
git clone https://github.com/haoyu-qi/lingjing.git
cd lingjing/frontend
corepack pnpm install
corepack pnpm tauri dev
```

### 检查代码

```powershell
cd frontend
corepack pnpm exec tsc --noEmit
cd ..
cargo check -p lingjing
```

### 构建 Windows 安装包

```powershell
cd frontend
corepack pnpm tauri build --bundles nsis
```

更新制品需要使用项目维护者持有的 Tauri minisign 私钥签名。私钥不得提交到仓库。

## 自动更新发布

客户端更新地址：

```text
https://github.com/haoyu-qi/lingjing/releases/latest/download/latest.json
```

每个 Release 需要包含：

- `Lingjing_<version>_x64-setup.exe`
- `Lingjing_<version>_x64-setup.exe.sig`
- `latest.json`

版本号必须同时更新 Tauri 配置和更新清单，并使用灵境对应的私钥签名安装包。

## 项目来源与致谢

灵境基于 [Zackriya-Solutions/meetily](https://github.com/Zackriya-Solutions/meetily) 进行二次开发，并增加 Fun-ASR、本地 OCR、会议窗口采集、OCR 时间线、自动模型准备和中文产品体验。

感谢以下开源项目：

- [Meetily](https://github.com/Zackriya-Solutions/meetily)
- [Fun-ASR](https://github.com/FunAudioLLM/Fun-ASR)
- [Unlimited-OCR](https://github.com/baidu/Unlimited-OCR)
- [Tauri](https://tauri.app/)
- [FFmpeg](https://ffmpeg.org/)

## 参与贡献

欢迎通过 [Issues](https://github.com/haoyu-qi/lingjing/issues) 提交问题与建议，或创建 Pull Request。提交代码前请至少运行 TypeScript 与 Rust 编译检查。

## 许可证

本项目沿用 MIT License，详见 [LICENSE](LICENSE.md)。第三方模型与依赖分别遵循其原始许可证。
