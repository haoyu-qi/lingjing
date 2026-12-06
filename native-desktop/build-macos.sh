#!/bin/sh
set -eu

native_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
if [ "$(uname -sm)" != "Darwin arm64" ]; then
    printf '%s\n' '灵镜 0.2.0 原生预览在 Apple Silicon macOS 构建。' >&2
    exit 1
fi
if ! command -v cargo >/dev/null 2>&1; then
    build_tools="$HOME/.cache/lingjing-build"
    export CARGO_HOME="$build_tools/cargo" RUSTUP_HOME="$build_tools/rustup"
    export PATH="$CARGO_HOME/bin:$PATH"
fi
case "${1:-}" in
    '') profile=dev; binary_dir=debug ;;
    --release) profile=release; binary_dir=release ;;
    *) printf '%s\n' 'Usage: ./build-macos.sh [--release]' >&2; exit 1 ;;
esac
export MACOSX_DEPLOYMENT_TARGET=15.0
cargo build --locked --profile "$profile" --manifest-path "$native_dir/Cargo.toml" --target-dir "$native_dir/target"

app="$native_dir/target/preview/Lingjing-0.2.0-native.app"
mkdir -p "$app/Contents/MacOS"
install -m 755 "$native_dir/target/$binary_dir/lingjing-native" "$app/Contents/MacOS/lingjing-native"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>zh_CN</string>
  <key>CFBundleDisplayName</key><string>灵镜 0.2.0 原生开发版</string>
  <key>CFBundleExecutable</key><string>lingjing-native</string>
  <key>CFBundleIdentifier</key><string>com.lingjing.ai.native-preview</string>
  <key>CFBundleName</key><string>Lingjing Native</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.2.0</string>
  <key>CFBundleVersion</key><string>0.2.0</string>
  <key>LSMinimumSystemVersion</key><string>15.0</string>
  <key>NSMicrophoneUsageDescription</key><string>灵镜在你主动开始录音后采集麦克风声音，原音保存在本机。</string>
</dict>
</plist>
PLIST
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
printf '%s\n' "$app"
