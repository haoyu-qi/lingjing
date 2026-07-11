# 灵境 MVP 架构

```text
会议窗口（用户选择） ──> 屏幕关键帧 ──> PaddleOCR ──> OCR 事件 ─┐
                                    └─> Unlimited-OCR（可选） ─┤
麦克风 + 系统音频 ──> 16kHz PCM + VAD ──> Fun-ASR ──> 转写片段 ─┤
                                                                  ├─> SQLite 会议时间轴 ─> 纪要 / 待办 / 同步
                                                                  └─> Tauri / Next.js UI
```

## Fun-ASR 接入原则

- CPU 模式调用打包的 `llama-funasr-cli` sidecar 和 GGUF 模型，不在正式运行时依赖 Python。
- GPU 模式通过本机 Fun-ASR WebSocket 服务接入；服务不可用时给出明确提示并可切回 CPU 模式。
- 会议时间锚点由本地 VAD 片段产生，避免依赖 Fun-ASR-Nano 目前不可靠的逐字时间戳。

## OCR 接入原则

- ASR 与 OCR 模型全部本地运行，网络接口只允许连接 `127.0.0.1`、`localhost` 或 `::1`。
- Unlimited-OCR 通过本机 OpenAI-compatible 服务处理关键页面；截图不得发送到远程地址。
- 只处理窗口发生显著变化后的关键帧，原始截图默认仅本地保存。
