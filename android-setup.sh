#!/usr/bin/env bash
# android-setup.sh — يجهّز JDK 17 + Android SDK من الصفر، وقابل للتكرار (لو موجود ميعملش حاجة).
# كل حاجة بتتحط في /tmp/android (قرص محلي سريع) — مش /workspace لأنه قرص شبكة بطيء وبيقع.
set -euo pipefail

ROOT_DIR="${ANDROID_TOOLCHAIN_DIR:-/tmp/android}"
JDK_DIR="$ROOT_DIR/jdk"
SDK_DIR="$ROOT_DIR/sdk"
CMDLINE_ZIP="$ROOT_DIR/cmdline-tools.zip"
JDK_TGZ="$ROOT_DIR/jdk17.tar.gz"
SDK_PACKAGES=("platform-tools" "platforms;android-34" "build-tools;34.0.0")

log() { printf '%s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

mkdir -p "$ROOT_DIR"

# ١) JDK 17
if [ -x "$JDK_DIR/bin/java" ]; then
  log "✓ JDK موجود: $("$JDK_DIR/bin/java" -version 2>&1 | head -1)"
else
  log "• بنزّل JDK 17…"
  curl -fsSL --retry 3 -o "$JDK_TGZ" \
    "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse" \
    || die "تنزيل JDK فشل"
  mkdir -p "$JDK_DIR.tmp" && tar xzf "$JDK_TGZ" -C "$JDK_DIR.tmp" || die "فك ضغط JDK فشل"
  inner="$(find "$JDK_DIR.tmp" -maxdepth 1 -mindepth 1 -type d | head -1)"
  [ -n "$inner" ] || die "مجلد JDK مش موجود بعد الفك"
  rm -rf "$JDK_DIR" && mv "$inner" "$JDK_DIR" && rm -rf "$JDK_DIR.tmp" "$JDK_TGZ"
  [ -x "$JDK_DIR/bin/java" ] || die "JDK مش قابل للتشغيل بعد التثبيت"
  log "✓ JDK اشتغل: $("$JDK_DIR/bin/java" -version 2>&1 | head -1)"
fi
export JAVA_HOME="$JDK_DIR"
export PATH="$JAVA_HOME/bin:$PATH"

# ٢) Android command-line tools
if [ -x "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" ]; then
  log "✓ sdkmanager موجود"
else
  log "• بنزّل Android command-line tools…"
  curl -fsSL --retry 3 -o "$CMDLINE_ZIP" \
    "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip" \
    || die "تنزيل command-line tools فشل"
  rm -rf "$ROOT_DIR/cmdline-tmp" && mkdir -p "$ROOT_DIR/cmdline-tmp"
  unzip -q "$CMDLINE_ZIP" -d "$ROOT_DIR/cmdline-tmp" || die "فك ضغط command-line tools فشل"
  mkdir -p "$SDK_DIR/cmdline-tools"
  rm -rf "$SDK_DIR/cmdline-tools/latest"
  mv "$ROOT_DIR/cmdline-tmp/cmdline-tools" "$SDK_DIR/cmdline-tools/latest"
  rm -rf "$ROOT_DIR/cmdline-tmp" "$CMDLINE_ZIP"
  [ -x "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" ] || die "sdkmanager مش موجود بعد التثبيت"
  log "✓ command-line tools اتركّبت"
fi

export ANDROID_HOME="$SDK_DIR"
export ANDROID_SDK_ROOT="$SDK_DIR"

# ٣) التراخيص (غير تفاعلي)
log "• بقبل تراخيص SDK…"
yes 2>/dev/null | "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK_DIR" --licenses >/dev/null 2>&1 || true

# ٤) الحزم
missing=()
for p in "${SDK_PACKAGES[@]}"; do
  case "$p" in
    platform-tools) [ -d "$SDK_DIR/platform-tools" ] || missing+=("$p") ;;
    platforms\;android-34) [ -d "$SDK_DIR/platforms/android-34" ] || missing+=("$p") ;;
    build-tools\;34.0.0) [ -d "$SDK_DIR/build-tools/34.0.0" ] || missing+=("$p") ;;
  esac
done
if [ ${#missing[@]} -eq 0 ]; then
  log "✓ كل حزم SDK موجودة"
else
  log "• بنثبّت: ${missing[*]}"
  "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK_DIR" "${missing[@]}" >/dev/null \
    || die "تثبيت حزم SDK فشل"
fi

# ٥) تحقق نهائي
[ -x "$SDK_DIR/build-tools/34.0.0/aapt2" ] || die "aapt2 مش موجود — التثبيت ناقص"
[ -x "$SDK_DIR/platform-tools/adb" ] || die "adb مش موجود — التثبيت ناقص"

cat > "$ROOT_DIR/env.sh" <<ENV
export JAVA_HOME="$JDK_DIR"
export ANDROID_HOME="$SDK_DIR"
export ANDROID_SDK_ROOT="$SDK_DIR"
export PATH="\$JAVA_HOME/bin:\$ANDROID_HOME/platform-tools:\$PATH"
ENV
log "✓ جاهز. استخدم: source $ROOT_DIR/env.sh"
