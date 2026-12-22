#!/usr/bin/env bash
# Builds a signed, non-debuggable local-test APK with Android SDK Build-Tools.
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
tools="${ANDROID_BUILD_TOOLS:-${sdk:+$sdk/build-tools/35.0.0}}"
jar="${ANDROID_PLATFORM_JAR:-${sdk:+$sdk/platforms/android-35/android.jar}}"
www="${ANDROID_WEB_DIR:-$repo/www}"
package_id="${ANDROID_PACKAGE_ID:-ru.flexweek.planner.visual}"
out="${1:-$repo/build/flex-week.apk}"
sign="${ANDROID_SIGNING_HOME:-${XDG_CACHE_HOME:-$HOME/.cache}/flex-week-android}"
err(){ printf 'Ошибка сборки: %s\n' "$*" >&2; exit 1; }
[[ -f "$www/index.html" ]] || err 'Не найден www/index.html.'
[[ -f "$jar" ]] || err 'Установи Android SDK Platform 35 и задай ANDROID_HOME.'
for i in aapt2 d8 zipalign apksigner; do
  [[ -x "$tools/$i" ]] || err "Не найден $i. Установи Android SDK Build-Tools 35.0.0."
done
for i in java keytool zip; do command -v "$i" >/dev/null || err "Не найден $i."; done
if command -v javac >/dev/null; then
  compiler=(javac)
elif [[ -f "${ANDROID_ECJ_JAR:-}" ]]; then
  compiler=(java -jar "$ANDROID_ECJ_JAR")
else
  err 'Нужен JDK с javac или ANDROID_ECJ_JAR.'
fi
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/assets/www" "$tmp/classes" "$tmp/dex" "$(dirname "$out")"
# Do not package dotfiles, .env, source maps, symlinks or unrelated workspace files.
while IFS= read -r -d '' asset; do
  rel="${asset#"$www"/}"
  [[ "$rel" == ical-LICENSE.txt || "$rel" =~ ^[a-zA-Z0-9_/-]+\.(html|js|mjs|css|json|png|svg|webp|ico|woff2)$ ]] || continue
  mkdir -p "$tmp/assets/www/$(dirname "$rel")"
  cp -- "$asset" "$tmp/assets/www/$rel"
done < <(find "$www" -type f -print0)
"$tools/aapt2" compile --dir "$repo/android/res" -o "$tmp/res.zip"
manifest="$repo/android/AndroidManifest.xml"
if [[ "$package_id" != 'ru.flexweek.planner.visual' ]]; then
  [[ "$package_id" =~ ^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$ ]] || err 'Некорректное имя пакета.'
  sed "s/package=\"ru.flexweek.planner.visual\"/package=\"$package_id\"/" "$manifest" > "$tmp/AndroidManifest.xml"
  manifest="$tmp/AndroidManifest.xml"
fi
"$tools/aapt2" link -I "$jar" --manifest "$manifest" \
  -A "$tmp/assets" -R "$tmp/res.zip" --auto-add-overlay -o "$tmp/unsigned.apk"
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jar:$tools/core-lambda-stubs.jar" \
  -d "$tmp/classes" "$repo/android/src/ru/flexweek/planner/"*.java
classes=()
while IFS= read -r -d '' class; do classes+=("$class"); done < <(find "$tmp/classes" -name '*.class' -print0)
"$tools/d8" --release --min-api 23 --lib "$jar" --output "$tmp/dex" "${classes[@]}"
(cd "$tmp/dex" && zip -q -X "$tmp/unsigned.apk" classes.dex)
"$tools/zipalign" -f -p 4 "$tmp/unsigned.apk" "$tmp/aligned.apk"
if [[ "${ANDROID_UNSIGNED:-0}" == 1 ]]; then
  "$tools/zipalign" -c -p 4 "$tmp/aligned.apk"
  cp -- "$tmp/aligned.apk" "$out"
  printf 'APK compiled without a release signature: %s\n' "$out"
  exit 0
fi
umask 077
mkdir -p "$sign"
sign="$(cd "$sign" && pwd -P)"
case "$sign/" in "$repo/"*) err 'Храни ключ подписи вне репозитория.' ;; esac
if [[ ! -s "$sign/signing.p12" ]]; then
  [[ ! -e "$sign/password" ]] || err 'В папке подписи есть пароль, но нет ключа. Используй другую ANDROID_SIGNING_HOME.'
  command -v openssl >/dev/null || err 'Для первого запуска нужен openssl (проверочная подпись).'
  openssl rand -hex 24 > "$sign/password"
  keytool -genkeypair -storetype PKCS12 -keystore "$sign/signing.p12" \
    -storepass:file "$sign/password" -alias local-test -keyalg RSA -keysize 2048 -validity 3650 \
    -dname 'CN=Flex Week local test,O=Flex Week' >/dev/null
fi
[[ -s "$sign/password" ]] || err 'Не найден файл пароля для подписи.'
"$tools/apksigner" sign --ks "$sign/signing.p12" --ks-pass "file:$sign/password" \
  --ks-key-alias local-test --v4-signing-enabled false --out "$tmp/signed.apk" "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose "$tmp/signed.apk"
"$tools/zipalign" -c -p 4 "$tmp/signed.apk"
permissions="$("$tools/aapt2" dump permissions "$tmp/signed.apk")"
expected_permissions="$(printf '%s\n' "package: $package_id" "uses-permission: name='android.permission.INTERNET'")"
[[ "$permissions" == "$expected_permissions" ]] ||
  err "Неожиданные разрешения Android: $permissions"
cp -- "$tmp/signed.apk" "$out"
printf 'APK готов: %s\n' "$out"
