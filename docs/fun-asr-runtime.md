# Fun-ASR 本地运行时约定

灵境桌面端默认使用 Fun-ASR Nano 的官方 llama.cpp/GGUF 运行时，而非 Python 推理环境。

## 文件位置

Windows 用户数据目录下应有以下文件：

```text
%APPDATA%/com.lingjing.ai/
  bin/
    llama-funasr-cli.exe
  models/fun-asr/
    funasr-encoder-f16.gguf
    qwen3-0.6b-q8_0.gguf
    fsmn-vad.gguf
```

应用启动录音前会检查这四个文件。缺失时拒绝开始转写，并提示用户在设置中完成模型安装；不会回退到 Whisper 或 Parakeet。

## 运行参数

灵境为每个已完成的本地 VAD 语音段生成临时 16kHz 单声道 PCM WAV，并调用：

```text
llama-funasr-cli --enc funasr-encoder-f16.gguf -m qwen3-0.6b-q8_0.gguf -a segment.wav --vad fsmn-vad.gguf
```

会议时间轴使用客户端采集和 VAD 产生的片段边界，而非 Fun-ASR Nano 当前不稳定的逐字时间戳。

## GPU 增强模式

后续 GPU 模式以 Fun-ASR 官方 WebSocket 服务为单独实现，支持实时临时结果和说话人聚类。它不得替代 CPU/GGUF 的可用性，也不得在未征得用户同意时上传音频。
