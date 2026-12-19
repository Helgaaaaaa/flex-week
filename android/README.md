# Android-оболочка

Запуск готовой сборки: скачайте APK на устройство, откройте его и разрешите
установку только источнику, из которого открываете файл. Минимальный API
установки — 23 (Android 6); нужен актуальный Android System WebView для
современного JavaScript. Для повторной установки с сохранением состояния
пакет должен быть подписан тем же ключом. Альтернатива для устройства или
эмулятора, подключённого через Android Debug Bridge: `adb install -r build/flex-week.apk`.

Сборка из корня репозитория в Linux/macOS (в Windows можно использовать WSL
с Linux SDK): Android SDK Platform 35, Build-Tools 35.0.0, JDK, zip и OpenSSL.

```sh
export ANDROID_HOME=/путь/к/Android/sdk
./tools/build-android.sh
```

Результат: `build/flex-week.apk`. Если `javac` нет, скрипт может
использовать Eclipse Compiler for Java (путь к JAR — `ANDROID_ECJ_JAR`).
Ключ локальной тестовой подписи и случайный пароль находятся **вне**
репозитория (`$XDG_CACHE_HOME/flex-week-android` либо
`~/.cache/flex-week-android`; при желании задайте `ANDROID_SIGNING_HOME`).
Готовый APK не предназначен для публикации в Play Store.

Оболочка открывает только ресурсы из APK через локальный HTTPS origin.
Сетевое разрешение, JavaScript bridge, резервное копирование приложения,
доступ к file:// и content:// выключены; JavaScript и DOM storage нужны для
офлайн-планировщика. Запросы к любым другим хостам не обслуживаются. Данные исключены из
системной облачной копии и переноса Android 12+ между устройствами.
