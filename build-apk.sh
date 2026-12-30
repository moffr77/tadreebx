#!/usr/bin/env bash
# build-apk.sh — يبني APK من نفس محتوى الويب.
#
# قاعدة مهمة: الجرادي بيتشغّل من /tmp مش من /workspace.
# /workspace قرص شبكة بطيء وبيقع (Transport endpoint is not connected)،
# و:app:mergeDebugAssets عليه بيعلّق أكتر من ٦ دقايق ومبيكملش،
# ونفس البناء على /tmp بيخلص في ~٣ دقايق. المشروع بيتنسخ لـ/tmp والـAPK بيرجع.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK_DIR="${APK_WORK_DIR:-/tmp/apk}"
TOOLCHAIN="${ANDROID_TOOLCHAIN_DIR:-/tmp/android}"
VARIANT="${APK_VARIANT:-debug}"          # debug | release
CONTENT="${TX_CONTENT:-/downloads/tx/export/pkg_full}"
QUESTIONS_DIR="${TX_QUESTIONS_DIR:-/tmp/qbank}"
OUT_APK="${APK_OUT:-$REPO_DIR/out/TadreebX.apk}"

log() { printf '%s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

# ١) عدّة الأندرويد
if [ ! -x "$TOOLCHAIN/jdk/bin/java" ] || [ ! -x "$TOOLCHAIN/sdk/build-tools/34.0.0/aapt2" ]; then
  log "• عدّة الأندرويد ناقصة — بشغّل android-setup.sh"
  bash "$REPO_DIR/android-setup.sh" || die "android-setup.sh فشل"
fi
# shellcheck disable=SC1091
source "$TOOLCHAIN/env.sh"

# ٢) حزمة الويب
log "• بناء الويب…"
( cd "$REPO_DIR" && TX_NOSWAP=1 TX_CONTENT="$CONTENT" TX_QUESTIONS_DIR="$QUESTIONS_DIR" node build.mjs ) \
  || die "بناء الويب فشل"
WEB_DIR="$(ls -dt "$REPO_DIR"/dist.new.* 2>/dev/null | head -1)"
[ -n "$WEB_DIR" ] || die "مفيش مخرج بناء ويب (dist.new.*)"
log "✓ الويب: $WEB_DIR"

# ٢ب) مزامنة Capacitor: بتولّد ملفات الكوردوفا (cordova.variables.gradle) وبتحدّث webDir
log "• cap sync…"
python3 - "$REPO_DIR/capacitor.config.json" "$(basename "$WEB_DIR")" <<'PYEOF'
import json,sys
p,name=sys.argv[1],sys.argv[2]
c=json.load(open(p,encoding='utf-8'))
c['webDir']=name
json.dump(c,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
PYEOF
( cd "$REPO_DIR" && npx --no-install cap sync android > "$WORK_DIR/cap-sync.log" 2>&1 ) || { tail -5 "$WORK_DIR/cap-sync.log" >&2; die "cap sync فشل"; }
log "✓ cap sync"

# ٣) نسخ المشروع لـ/tmp (القرص المحلي) — مش على /workspace
log "• بنقل مشروع الأندرويد لـ$WORK_DIR"
rm -rf "$WORK_DIR/android"
mkdir -p "$WORK_DIR"
cp -r "$REPO_DIR/android" "$WORK_DIR/android" || die "نسخ مشروع الأندرويد فشل"
mkdir -p "$WORK_DIR/android/app/src/main/assets"
rm -rf "$WORK_DIR/android/app/src/main/assets/public"
cp -r "$WEB_DIR" "$WORK_DIR/android/app/src/main/assets/public" || die "نسخ أصول الويب فشل"
ln -sfn "$REPO_DIR/node_modules" "$WORK_DIR/node_modules"

# ٤) الجرادي (detached: أول تشغيل بينزّل Gradle نفسه)
cd "$WORK_DIR/android"
log "• Gradle $VARIANT…"
if [ "$VARIANT" = "release" ]; then TASK="assembleRelease"; else TASK="assembleDebug"; fi
setsid nohup ./gradlew "$TASK" --console=plain > "$WORK_DIR/gradle.log" 2>&1 < /dev/null &
GRADLE_PID=$!
for _ in $(seq 1 240); do
  if ! kill -0 "$GRADLE_PID" 2>/dev/null; then break; fi
  sleep 2
done
if ! grep -q "BUILD SUCCESSFUL" "$WORK_DIR/gradle.log"; then
  tail -20 "$WORK_DIR/gradle.log" >&2
  die "الجرادي فشل — اللوج: $WORK_DIR/gradle.log"
fi

# ٥) الـAPK
SRC_APK="$(find "$WORK_DIR/android/app/build/outputs/apk" -name '*.apk' | head -1)"
[ -n "$SRC_APK" ] || die "مفيش APK بعد النجاح"
mkdir -p "$(dirname "$OUT_APK")"
cp "$SRC_APK" "$OUT_APK"
log "✓ APK: $OUT_APK ($(stat -c%s "$OUT_APK") بايت)"
log "  sha256: $(sha256sum "$OUT_APK" | cut -d' ' -f1)"
