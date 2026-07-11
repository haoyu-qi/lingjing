# 灵境（Lingjing）MVP 产品规格

## 目标

灵境是一个可外挂在任意 Windows 视频会议系统外的本地优先 AI 会议助手。它采集用户明确选择的会议窗口与音频，融合 Fun-ASR 转写和 OCR 结果，输出可回溯的会议纪要、时间轴和待办。

## MVP 范围

1. 用户选择会议窗口并明确授权后，采集系统音频、麦克风和低频关键帧。
2. 使用 Fun-ASR-Nano-2512 完成中文优先的本地语音转写；默认 CPU/GGUF，NVIDIA GPU 可选实时增强服务。
3. OCR 模型全部在本机运行；Unlimited-OCR 本地服务处理关键帧、复杂页面、表格和白板，不允许上传截图到远程 OCR 服务。
4. 以会议相对时间将音频片段和 OCR 事件关联，展示纪要、转写和屏幕内容。
5. 桌面端本地存储会议数据；后续提供可关闭的账号云同步和 Flutter 移动端会后查看。
6. 首次启动自动下载 Fun-ASR 与 Unlimited-OCR 本地模型，显示进度并支持断点续传；模型未就绪时禁用对应能力。

## 非目标

- 不通过会议平台 API 入会、监听或自动录制。
- 不在未经用户选择的情况下采集全屏或其他应用窗口。
- 不把 Whisper/Parakeet 作为灵境正式产品的可选 ASR 引擎。
- MVP 不提供跨会议问答、团队空间或自动分发至 IM/邮件。

## 核心数据契约

### 转写片段

`meetingId, segmentId, startMs, endMs, audioSource, text, isFinal, speakerId, language, hotwords, engineMode, modelVersion`

### OCR 事件

`meetingId, eventId, timestampMs, windowId, text, regions, confidence, pageType, screenshotRef, engine, contentHash`

## 验收标准

- 在腾讯会议、飞书、钉钉、Zoom 和浏览器会议中均可作为外部客户端使用。
- 在无 GPU 的 Windows 设备上可通过 Fun-ASR GGUF 本地完成转写。
- 本地 Fun-ASR 或 Unlimited-OCR 异常不能中断音频录制；客户端显示可执行的错误信息。
- 时间轴项可关联到对应音频片段或屏幕事件；AI 生成的结论和待办保留来源。
- 用户关闭云同步后，会议正文、音频和截图不得上传。
