# 灵镜桌面端 · 设计与验证

## 参考与实现

本版参考 [Nous Research 的 Hermes Desktop](https://github.com/NousResearch/hermes-agent/tree/e5dda39772b904ce4fb67991d9a59bece7a28009/apps/desktop)，取样版本为 `e5dda39772b904ce4fb67991d9a59bece7a28009`。按灵镜的会议和视频学习工作流重新实现 Electron 主进程、权限桥接、存储和交互。运行时不需要 Hermes 服务或账户。

| 参考代码 | 灵镜实现 |
| --- | --- |
| [DESIGN.md](https://github.com/NousResearch/hermes-agent/blob/e5dda39772b904ce4fb67991d9a59bece7a28009/apps/desktop/DESIGN.md) 和 [Portal 布局](https://github.com/NousResearch/hermes-agent/blob/e5dda39772b904ce4fb67991d9a59bece7a28009/apps/desktop/src/app/redesign/portal-shell.css) | 60 px 标题栏、54 px 工具栏、单一圆角工作区。窄窗口缩小工具栏，打开右侧面板时收起记录列表。 |
| [主题](https://github.com/NousResearch/hermes-agent/blob/e5dda39772b904ce4fb67991d9a59bece7a28009/apps/desktop/src/themes/portal.ts) 和 [视觉变量](https://github.com/NousResearch/hermes-agent/tree/e5dda39772b904ce4fb67991d9a59bece7a28009/apps/desktop/src/app/redesign/tokens) | [theme.css](src/theme.css) 中的深色和浅色语义色、字阶、圆角及焦点状态。 |
| [输入区样式](https://github.com/NousResearch/hermes-agent/blob/e5dda39772b904ce4fb67991d9a59bece7a28009/apps/desktop/src/app/redesign/portal-composer.css) 和 [首页逻辑](https://github.com/NousResearch/hermes-agent/blob/e5dda39772b904ce4fb67991d9a59bece7a28009/apps/desktop/src/app/chat/landing.tsx) | 工作台将标题、记录类型和采集操作合并在中央输入区。复用 2 px 光谱焦点线，背景由 [Artwork.tsx](src/Artwork.tsx) 绘制声波与粒子。 |

视觉变量和输入区边线改编自上述 MIT 源码，保留 [Nous Research 的许可声明](licenses/hermes-agent.txt)。拉丁字体使用 [Mona Sans](licenses/MonaSans-OFL.txt) 和 [Oswald](licenses/Oswald-OFL.txt)，中文优先使用系统苹方。图标使用 Tabler。应用图标沿用灵镜的品牌素材。

## 模块

- [main/index.cjs](main/index.cjs) 管理主窗和独立悬浮窗、选择媒体、导出、系统权限和本地模型请求。[preload.cjs](main/preload.cjs) 暴露固定操作。
- [storage.cjs](main/storage.cjs) 负责索引原子替换、分段追加、录制草稿和恢复。[capture.ts](src/capture.ts) 控制音视频轨道，停止或失败后释放设备。
- [room.cjs](main/room.cjs) 与 [Conference.tsx](src/Conference.tsx) 处理双人局域网邀请、审批、信令、媒体切换和聊天。仅使用局域网直连。会话结束后清除聊天。
- [Detail.tsx](src/Detail.tsx) 处理时间标记、待办、笔记、检索和画面文字提取。图像交给本机 [Vision 辅助程序](main/vision.swift)，不写入截图文件。
- [主界面](src/main.tsx) 和 [侧边悬浮条](src/Dock.tsx) 共用录制状态。主窗处于前台时悬浮条隐藏，开会时仅提供返回入口。不要依赖悬浮条在第三方共享中一定不可见。

## 本机验证

[单元测试](tests/unit.test.cjs) 覆盖导入副本、错误索引保护、中断恢复、邀请解析和入会前消息拦截。[桌面流程](tests/desktop.mjs) 使用临时目录、模拟摄像头和麦克风、合成视频窗口。两份客户端运行在同一 Mac 上，检查实际接收视频帧和双向聊天。打包后另验证 Vision 对合成画面的识别。

在 1280×836、900×700 和 [840×610](screenshots/minimum.png) 查看布局。另有 [时间标记](screenshots/detail.png)、[记录库](screenshots/library.png) 和 [侧边悬浮条](screenshots/dock.png) 截图。截图内容均为测试数据。

发布前仍需在真实设备上复测麦克风、摄像头、macOS 屏幕录制授权、跨机音视频、窗口共享与长时间录制。未对本地 Ollama 服务进行生成质量测试。
