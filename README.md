# 灵镜 · Lingjing 0.3.0 Beta 1

灵镜是一个本地优先的会议记录与视频学习工作台。当前分支的桌面应用位于 [desktop](desktop)，使用 Electron、React 和 TypeScript 构建，针对 Apple Silicon、macOS 15 及以上系统验证。

![灵镜深色工作台](desktop/screenshots/home.png)

[浅色工作台](desktop/screenshots/light.png) · [命令面板](desktop/screenshots/commands.png) · [录制与画面识别](desktop/screenshots/window.png) · [会前检查](desktop/screenshots/conference.png) · [外观设置](desktop/screenshots/settings.png)

## 开始使用

- 在工作台选择会议纪要、学习笔记或自由笔记。输入标题后按回车新建笔记，或直接开始录音。
- 「添加窗口」选择要录制的窗口。默认只录画面，可以勾选麦克风。首次使用按 macOS 提示授权。
- 主窗最小化或失焦后，在屏幕边缘可开始录音、添加窗口、暂停、保存和返回主窗。设置中可改为左侧吸附或关闭悬浮条。
- 将音视频拖入工作台，回放时标记重点。点击时间码可返回片段，画面文字可通过 Apple Vision 手动提取。右栏可管理待办、查找原文，笔记可复制或导出为 Markdown。
- 两台设备使用相同版本，在同一可信局域网内发起和加入双人会议。主持人复制邀请，对方粘贴到加入框，主持人批准后可以开摄像头、麦克风、共享窗口和聊天。邀请、信令及聊天走局域网明文连接，音视频使用 WebRTC。

## 开发与打包

需要 Node.js 24、npm 和 Xcode Command Line Tools。在仓库根目录执行。

```sh
cd desktop
npm ci
npm start
```

```sh
npm run verify
npm run package:mac
LINGJING_EXEC="$PWD/out/Lingjing-0.3.0-beta.1.app/Contents/MacOS/Lingjing" node tests/desktop.mjs
```

`verify` 编译前端、运行 Node 单测，并通过 Playwright 启动两份隔离的 Electron 应用。界面截图在 `desktop/test-output/`。打包后可直接运行 `desktop/out/` 下的应用，压缩包附带 SHA-256 校验文件。开发包采用本机临时签名，未做 Apple 公证。画面识别辅助程序在打包时编译。

## 版本边界

应用使用独立目录 `~/Library/Application Support/com.lingjing.desktop.beta/`，测试可用 `LINGJING_DATA_DIR` 覆盖。导入时复制文件，删除记录时仅将副本移到废纸篓。异常退出后会尝试恢复已写入的媒体和笔记，并标为待核对。未完整写入的音视频可能无法播放。

本版不自动迁移旧版数据库。尚未提供系统声音录制、自动语音转写、多方会议、H.323/SIP 软终端或虚拟设备。关键词查找可离线使用。可选的模型问答需要自行运行 Ollama 并配置本地模型。提问时发送本条记录的文字和时间标记到本机服务，最多 20,000 字符。请自行确认所选模型和服务的数据处理方式。

[桌面设计与验证说明](desktop/README.md) · [许可证](LICENSE.md)

旧版桌面代码和对应构建流程可在 Git 历史中查看。仓库已有的 `backend/`、`prototypes/`、历史文档和 Windows 更新清单均不参与新版客户端构建。
