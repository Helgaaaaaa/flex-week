# Сторонний код

- **ical.js 2.2.1** — локальный парсер iCalendar, версия закреплена. Браузерный UMD-артефакт в `www/ical-vendor.js` совпадает с `dist/ical.es5.min.cjs` из [npm-пакета](https://registry.npmjs.org/ical.js/-/ical.js-2.2.1.tgz). [Исходники этой версии](https://github.com/kewisch/ical.js/tree/v2.2.1), лицензия MPL 2.0 в `www/ical-LICENSE.txt`. При подготовке архив сверили с `dist.integrity` из npm. Приложение не загружает библиотеку с CDN и не требует установки runtime-пакетов при деплое.
