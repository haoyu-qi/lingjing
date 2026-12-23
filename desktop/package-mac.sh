#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
version=$(node -p "require('./package.json').version")
runtime=node_modules/electron/dist
mkdir -p out
stage=$(mktemp -d "$PWD/out/build.XXXXXX")
trap 'rm -rf "$stage"' EXIT
name="Lingjing-$version"
app="$stage/$name.app"
contents="$app/Contents"
res="$contents/Resources"
ditto "$runtime/Electron.app" "$app"
rm "$res/default_app.asar"
mkdir -p "$res/app/bin" "$stage/Lingjing.iconset"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" assets/icon.png --out "$stage/Lingjing.iconset/icon_${size}x${size}.png" >/dev/null
  sips -z "$((size * 2))" "$((size * 2))" assets/icon.png --out "$stage/Lingjing.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$stage/Lingjing.iconset" -o "$res/Lingjing.icns"
cp -R dist main package.json licenses "$res/app/"
cp "$runtime/LICENSE" "$res/app/licenses/electron.txt"
cp "$runtime/LICENSES.chromium.html" "$res/app/licenses/"
npm ls --omit=dev --all --parseable | tail -n +2 | while IFS= read -r dep; do
  rel="${dep#"$PWD/node_modules/"}"
  for license in "$dep"/LICENSE* "$dep"/LICENCE*; do
    if [[ -f "$license" ]]; then
      mkdir -p "$res/app/licenses/deps/$rel"
      cp "$license" "$res/app/licenses/deps/$rel/"
    fi
  done
done
swiftc -O -target "$(uname -m)-apple-macosx15.0" main/vision.swift -o "$res/app/bin/vision"
mv "$contents/MacOS/Electron" "$contents/MacOS/Lingjing"
plist="$contents/Info.plist"
plutil -remove ElectronAsarIntegrity "$plist"
plutil -replace CFBundleExecutable -string Lingjing "$plist"
plutil -replace CFBundleIdentifier -string com.lingjing.desktop.beta "$plist"
plutil -replace CFBundleName -string 灵镜 "$plist"
plutil -replace CFBundleDisplayName -string 灵镜 "$plist"
plutil -replace CFBundleIconFile -string Lingjing.icns "$plist"
plutil -replace CFBundleShortVersionString -string "${version%%-*}" "$plist"
plutil -replace CFBundleVersion -string 3001 "$plist"
plutil -replace LSMinimumSystemVersion -string 15.0 "$plist"
plutil -replace LSApplicationCategoryType -string public.app-category.productivity "$plist"
plutil -replace NSMicrophoneUsageDescription -string '点击录音或打开会议麦克风时使用音频输入。' "$plist"
plutil -replace NSCameraUsageDescription -string '仅在会议中主动开启摄像头时使用。' "$plist"
plutil -insert NSLocalNetworkUsageDescription -string '发起或加入同一局域网的灵镜会议。' "$plist"
plutil -insert NSScreenCaptureUsageDescription -string '选择窗口后录制或共享所选画面。' "$plist"
plutil -lint "$plist"
codesign --force --sign - "$res/app/bin/vision"
codesign --force --deep --sign - "$app"
codesign --verify --strict --deep --verbose=2 "$app"
if [[ -e "out/$name.app" ]]; then mv "out/$name.app" "$stage/previous.app"; fi
mv "$app" out/
cd out
ditto -c -k --sequesterRsrc --keepParent "$name.app" "$name.app.zip"
shasum -a 256 "$name.app.zip" > "$name.app.zip.sha256"
shasum -a 256 -c "$name.app.zip.sha256"
