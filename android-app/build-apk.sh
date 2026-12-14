#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
SDK_DIR="/data/user/0/ai.antigem/files/home/android-sdk"
ANDROID_JAR="${SDK_DIR}/platforms/android-35/android.jar"
BUILD_DIR="${APP_DIR}/build"
GEN_DIR="${BUILD_DIR}/gen"
OBJ_DIR="${BUILD_DIR}/obj"
BIN_DIR="${BUILD_DIR}/bin"
KEYSTORE="${APP_DIR}/ludo-royal-debug.keystore"
OUT_APK="${APP_DIR}/LudoRoyal.apk"

rm -rf "${BUILD_DIR}"
mkdir -p "${GEN_DIR}" "${OBJ_DIR}" "${BIN_DIR}" "${APP_DIR}/res/mipmap-xhdpi" "${APP_DIR}/res/mipmap-xxxhdpi"

# Copy real Ludo Royal app icons
cp "${APP_DIR}/../public/icons/icon-192.png" "${APP_DIR}/res/mipmap-xhdpi/ic_launcher.png"
cp "${APP_DIR}/../public/icons/icon-512.png" "${APP_DIR}/res/mipmap-xxxhdpi/ic_launcher.png"

echo "[1/6] Compiling resources with aapt2..."
aapt2 compile --dir "${APP_DIR}/res" -o "${BUILD_DIR}/res.zip"

echo "[2/6] Linking APK resources & generating R.java..."
aapt2 link \
  -o "${BIN_DIR}/unsigned.apk" \
  -I "${ANDROID_JAR}" \
  --manifest "${APP_DIR}/AndroidManifest.xml" \
  --java "${GEN_DIR}" \
  --auto-add-overlay \
  "${BUILD_DIR}/res.zip"

echo "[3/6] Compiling Java sources (Java 8 bytecode for universal Android compatibility)..."
javac --release 8 \
  -cp "${ANDROID_JAR}" \
  -d "${OBJ_DIR}" \
  "${GEN_DIR}/com/ludoroyal/app/R.java" \
  "${APP_DIR}/src/com/ludoroyal/app/MainActivity.java"

echo "[4/6] Dexing classes with d8..."
find "${OBJ_DIR}" -name '*.class' -print0 | xargs -0 d8 \
  --min-api 24 \
  --lib "${ANDROID_JAR}" \
  --output "${BIN_DIR}"

echo "[5/6] Packaging uncompressed classes.dex & aligning APK..."
(cd "${BIN_DIR}" && zip -0 -q -u unsigned.apk classes.dex)
zipalign -f -p 4 "${BIN_DIR}/unsigned.apk" "${BIN_DIR}/aligned.apk"

if [ ! -f "${KEYSTORE}" ]; then
  echo "Generating local debug signing keystore..."
  keytool -genkeypair -v \
    -keystore "${KEYSTORE}" \
    -storepass android123 \
    -keypass android123 \
    -alias ludoroyal \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Ludo Royal, O=LudoRoyal, C=IN" >/dev/null 2>&1
fi

echo "[6/6] Signing APK with apksigner..."
apksigner sign \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --ks "${KEYSTORE}" \
  --ks-pass pass:android123 \
  --key-pass pass:android123 \
  --ks-key-alias ludoroyal \
  --out "${OUT_APK}" \
  "${BIN_DIR}/aligned.apk"

apksigner verify --verbose "${OUT_APK}" | head -n 6
ls -lh "${OUT_APK}"
echo "BUILD_APK_OK: ${OUT_APK}"
