# 灵镜 0.2.0 Rust 原生开发版

首轮开发覆盖桌面工作台、原生会场布局预览、本机录音、悬浮检测和旧版已保存记录导入。[0.2.0 产品需求](../docs/lingjing-0.2.0-prd.md) · [界面设计审阅](../docs/design/0.2.0/README.md)

## 本机运行

在 Apple Silicon macOS 15 或以上构建。需要 Xcode Command Line Tools 和 Rust 1.90 或以上。

```sh
./build-macos.sh
open target/preview/Lingjing-0.2.0-native.app
```

分发测试包前可运行 `./build-macos.sh --release` 生成优化构建。在 macOS 27 上使用 Rust 1.99.1 或以上构建。[Rust 动态库兼容问题](https://github.com/rust-lang/rust/issues/157750)

开发包采用临时签名。运行数据默认写入 `~/Library/Application Support/com.lingjing.ai.native-preview`，可用 `LINGJING_NATIVE_DATA_DIR` 指定隔离目录。

- **视频会议**读取系统默认麦克风和扬声器信息。预计人数用来预览 1–9 方局域网直连和 10 方起服务会议的路由，可打开原生会场预览。
- **会议检测悬浮窗**每两秒按本机可识别的进程检查会议软件。关闭后停止检查。开启麦克风录音由用户操作。
- **本机录音**使用系统默认麦克风，打开时需要 macOS 麦克风授权。录音以 WAV 保存，可在记录库回听。数据库写入失败时，重启可索引已经完成写入的原音。
- **旧版导入**在「设置」选择原有 `meeting_minutes.sqlite`，只读导入已保存的标题、时间和转写。重复导入同一批记录保持幂等。

后续开发接入 RTC、H.323/SIP、服务端混音、系统声音、实时转写与虚拟设备。旧版原音、纪要和 WebView 待恢复资料的完整迁移将在迁移阶段继续完成。

## 开发验证

```sh
cargo test --locked
./build-macos.sh
lingjing_test_data=$(mktemp -d)
lingjing_bin=target/preview/Lingjing-0.2.0-native.app/Contents/MacOS/lingjing-native
LINGJING_NATIVE_DATA_DIR="$lingjing_test_data/wide" "$lingjing_bin" --smoke
LINGJING_NATIVE_DATA_DIR="$lingjing_test_data/compact" "$lingjing_bin" --smoke --compact
```

冒烟模式验证 1100×700 与 900×700 的工作台启动、两个原生子窗口、中文字体和本机软件检测。WAV 单测使用合成采样验证写入与索引恢复。
