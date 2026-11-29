#!/usr/bin/env bash
set -euo pipefail

# A builder-only, deterministic native shell for Shorebird Android checks.
# Reuse this exact script for a separately approved release and its patches.
if [ "${FAMEVERSE_OTA_STAGE:-}" != "android-dry-run" ]; then
  echo "BLOCKED: Android Shorebird bootstrap is restricted to dry-run preflight."
  exit 1
fi

if git ls-files -- android | grep -q .; then
  echo "BLOCKED: tracked Android platform files exist; do not replace them."
  exit 1
fi

TMP_PLATFORM="/tmp/fameverse_shorebird_android_shell"
rm -rf "$TMP_PLATFORM"
flutter create \
  --platforms=android \
  --org com.fameverse \
  --project-name live \
  --no-pub \
  "$TMP_PLATFORM"

test -f "$TMP_PLATFORM/android/app/src/main/AndroidManifest.xml"
rm -rf android
cp -R "$TMP_PLATFORM/android" ./android

# Mirror the native-foundation minimum SDK rule without changing tracked files.
if [ -f android/app/build.gradle.kts ]; then
  sed -i.bak 's/minSdk = flutter.minSdkVersion/minSdk = 24/' android/app/build.gradle.kts
  grep -Fq 'applicationId = "com.fameverse.live"' android/app/build.gradle.kts
  grep -Fq 'minSdk = 24' android/app/build.gradle.kts
elif [ -f android/app/build.gradle ]; then
  sed -i.bak 's/minSdkVersion flutter.minSdkVersion/minSdkVersion 24/' android/app/build.gradle
  grep -Fq 'applicationId "com.fameverse.live"' android/app/build.gradle
  grep -Fq 'minSdkVersion 24' android/app/build.gradle
else
  echo "BLOCKED: expected Flutter Android Gradle build file is missing."
  exit 1
fi

bash tool/apply_android_branding.sh
bash tool/verify_android_branding.sh
# Shorebird and live streaming require network access in release builds.
python3 - <<'PY'
from pathlib import Path
import xml.etree.ElementTree as ET
p = Path("android/app/src/main/AndroidManifest.xml")
ns = "http://schemas.android.com/apk/res/android"
name = "{" + ns + "}name"
root = ET.fromstring(p.read_text())
if not any(e.get(name) == "android.permission.INTERNET" for e in root.findall("uses-permission")):
    source = p.read_text()
    assert source.count("<application") == 1
    p.write_text(source.replace("<application", '<uses-permission android:name="android.permission.INTERNET" />\n    <application', 1))
root = ET.parse(p).getroot()
assert any(e.get(name) == "android.permission.INTERNET" for e in root.findall("uses-permission")), "Release INTERNET permission missing"
PY

echo "Android dry-run native shell verified: com.fameverse.live / minSdk 24."
