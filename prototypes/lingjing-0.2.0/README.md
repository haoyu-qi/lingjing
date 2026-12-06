# 灵镜 0.2.0 界面原型

独立的 React + TypeScript 原型，所有会议、转写和设备状态均为模拟。音视频协议与系统虚拟设备由后续 Rust 客户端接入。

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

生产构建使用 `npm run build`。构建后可运行 `npm run preview -- --host 127.0.0.1`。

浏览器自动化使用 Playwright。可用 `npx playwright install chromium` 后运行 `npm run verify`，也可使用已安装的 Chrome 运行 `LINGJING_TEST_BROWSER=chrome npm run verify`。脚本启动本地预览，并把双视口截图与报告写到 [设计审阅目录](../../docs/design/0.2.0/)。

- 发起会议进入设备预检，选择局域网或服务会议。入会后可发聊天消息、切换布局与字幕侧栏，再离开会场。
- 从会中或工作台进入第三方会议接入。勾选节目来源并启停合成输出。停用状态显示转黑和静音。
- 软终端可通过拨号盘或地址进入模拟通话，切换远端视频状态。记录详情可切换纪要、导图和信息卡片。
