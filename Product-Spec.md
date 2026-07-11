# 灵境（Lingjing）产品规格

## 产品目标

灵境是一个可外挂在任意 Windows 视频会议系统外的本地优先 AI 会议助手。它在用户明确授权后采集麦克风、系统音频与指定会议窗口，融合 Fun-ASR 本地转写和本地 OCR，输出可回溯的转写、纪要、行动项、思维导图和信息卡片。

## 高优先级功能

1. 录音启动前必须选择“本地会议录音”或“视频会议录音”。
2. 本地会议录音只采集音频；视频会议录音必须先展示可采集窗口列表，由用户选择并授权目标窗口。
3. 视频会议模式保存所选窗口，会议期间可用于 OCR 截图识别，不采集其他窗口或全屏。
4. 使用 Fun-ASR Nano GGUF 在本地完成中文优先的语音转写。
5. OCR 全程本地运行：优先使用 Unlimited-OCR 服务，Windows 无 GPU 时使用系统本地 OCR 兜底。
6. 会议详情将音频转写与 OCR 事件按相对时间关联。
7. 会议总结支持三种可视化视图：正文纪要、思维导图、信息卡片。
8. 信息卡片遵循 qhy-card 的内容驱动原则：主次明确、非平均切块、克制强调色、编号水印、胶囊标签和中文可读性。
9. 首次启动自动下载 Fun-ASR 和 Unlimited-OCR 模型，显示进度并支持断点续传。

## 业务规则

- 未完成录音模式选择时不能开始录音。
- 视频会议模式未选择有效窗口时不能继续。
- 窗口失效或最小化时给出明确提示，不得静默改为全屏采集。
- ASR 与 OCR 不允许回退到云端服务。
- 思维导图和信息卡片从当前会议总结派生，不修改原始纪要内容。
- 总结为空时禁用可视化视图，并引导用户先生成纪要。
- 本地模型异常不能中断原始音频保存。

## 核心数据契约

### 转写片段

`meetingId, segmentId, startMs, endMs, audioSource, text, isFinal, speakerId, language, hotwords, engineMode, modelVersion`

### OCR 事件

`meetingId, eventId, timestampMs, windowId, text, regions, confidence, pageType, screenshotRef, engine, contentHash`

### 录音会话

`mode(local|video), windowId?, windowTitle?, captureAuthorized, startedAt`

## 技术栈

- Tauri 2 + Rust
- Next.js + React + TypeScript + Tailwind CSS
- SQLite
- Fun-ASR Nano GGUF
- Unlimited-OCR / Windows OCR
- xcap 窗口采集

## 验收标准

- 用户点击开始录音后能清楚选择本地或视频会议模式。
- 视频会议模式完成“选择窗口 → 授权说明 → 开始录音”的闭环。
- 会议详情可在纪要、思维导图和信息卡片间切换。
- 信息卡片在 1100×700 桌面窗口内层级清楚，避免三列等宽默认布局。
- 主按钮、次按钮、危险按钮和禁用状态颜色一致且符合科技视觉风格。
- Windows CPU 设备可使用本地 OCR，具备 GPU 服务时自动优先 Unlimited-OCR。
- TypeScript 与 Rust 编译检查通过。
