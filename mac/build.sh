#!/bin/zsh
# Builds "<out>/<name>.app". Never opens it.
# mac/build.sh [--name "한판 오목바둑"] [--out ~/Desktop] [--version 1.0] [--src <project dir>]
set -euo pipefail
here="${0:A:h}"
name="한판 오목바둑" out="$HOME/Desktop" version="1.0" src="${here:h}"
fail() { print -u2 "build.sh: $1"; exit 1 }

while (( $# )); do
  case "$1" in
    --name|--out|--version|--src) (( $# > 1 )) || fail "missing value for $1" ;;
    *) fail "unknown option $1" ;;
  esac
  case "$1" in
    --name) name="$2" ;; --out) out="$2" ;; --version) version="$2" ;; --src) src="$2" ;;
  esac
  shift 2
done
[[ "$name" == */* || "$name" == .* || "$name" == *[\<\>\&]* || -z "$name" ]] && fail "bad --name"
[[ "$version" =~ '^[0-9]+(\.[0-9]+)*$' ]] || fail "bad --version (use digits and dots)"
out="${~out}"; src="${src:A}"
[[ -f "$src/index.html" ]] || fail "index.html is missing in $src"
[[ -f "$here/icon.icns" ]] || fail "mac/icon.icns is missing (run tools/icon.swift)"
mkdir -p "$out"; out="${out:A}"
target="$out/$name.app"

work="$(mktemp -d -t hanpan-build)"
staged="$out/.hanpan-new-$$.app" old="$out/.hanpan-old-$$.app"
cleanup() {
  [[ -e "$old" && ! -e "$target" ]] && mv "$old" "$target"
  rm -rf "$work" "$staged" "$old"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

app="$work/$name.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/game"
xcrun swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos12.0" "$here/main.swift" -o "$app/Contents/MacOS/Hanpan"
for item in index.html style.css manifest.webmanifest sw.js js icons fonts; do
  [[ -e "$src/$item" ]] && cp -R "$src/$item" "$app/Contents/Resources/game/"
done
find "$app" -name .DS_Store -delete
cp "$here/icon.icns" "$app/Contents/Resources/icon.icns"
cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>local.hanpan.omokbaduk</string>
  <key>CFBundleName</key><string>$name</string>
  <key>CFBundleDisplayName</key><string>$name</string>
  <key>CFBundleExecutable</key><string>Hanpan</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>CFBundleVersion</key><string>$version</string>
  <key>CFBundleDevelopmentRegion</key><string>ko</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.board-games</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
</dict></plist>
PLIST
plutil -lint -s "$app/Contents/Info.plist"
xattr -cr "$app"
codesign --force --deep -s - "$app" 2>&1 | grep -v "replacing existing signature" || true
codesign --verify --deep --strict "$app"

# Test before replacing, so a broken build never overwrites a working app.
"$app/Contents/MacOS/Hanpan" --smoke || fail "smoke test failed — $target was left untouched"

ditto "$app" "$staged"
[[ -e "$target" ]] && mv "$target" "$old"
mv "$staged" "$target"
print "APP $target"
