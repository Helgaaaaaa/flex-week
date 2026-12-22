'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
// Input snapshots are the currently deployed HTML files, kept intact for rollback.
const [landingPath, privacyPath, outputPath] = process.argv.slice(2);
if (!landingPath || !privacyPath || !outputPath) throw Error('Usage: build.cjs landing.html privacy.html output-directory');
const output = path.resolve(outputPath);
if (fs.existsSync(output)) throw Error('Choose a new output directory');
fs.mkdirSync(output, {recursive:true});
const publicDir = path.join(output,'public_html');
fs.mkdirSync(publicDir);
const write = (name, value) => fs.writeFileSync(path.join(publicDir,name),value);
const basePrivacy = fs.readFileSync(privacyPath,'utf8');
const added = `<h2>Статистика лендинга</h2>
<p>По отдельному добровольному разрешению оператор Калюжная Ольга Ивановна использует Яндекс Метрику (ООО «ЯНДЕКС», счётчик № 115252786), чтобы определить спрос на веб-планировщик, APK и учебное демо. Обрабатываются IP-адрес, технические сведения о браузере и устройстве, время, адрес главной страницы, источник перехода, метки учебной кампании, cookies и идентификаторы браузера, просмотр главной страницы и три действия: переход в веб-приложение, клик скачивания и переход в демо. Значения свободного текста, содержание планов, календаря и оценок сил не передаются. Вебвизор, карта кликов и автоматический учёт ссылок отключены.</p>
<p>В течение текущей вкладки, максимум 24 часа, после согласия данные передаются в Яндекс. Сроки хранения данных и cookies сервиса описаны в <a href="https://yandex.ru/legal/confidential/ru/" rel="noreferrer">политике Яндекса</a> и <a href="https://yandex.ru/support/metrica/ru/general/cookie-usage" rel="noreferrer">документации о cookies</a>. На сервере Beget в России хранится запись согласия и отзыва на 30 дней. Запись включает случайный номер, редакцию документов, область «лендинг», номер счётчика и время. В записи нет IP, задач и контактов.</p>
<p>Отдельное <a href="landing-consent.html">согласие на статистику лендинга</a> можно отозвать кнопкой «Изменить выбор» → «Отклонить» на главной странице или обращением на ts.product.sup@yandex.ru с номером согласия. Отказ не ограничивает открытие страниц или скачивание APK. Согласие на лендинг не распространяется на демо и приложение.</p>`;
const policy = basePrivacy.replace('<h2>Обращения</h2>',added+'\n<h2>Обращения</h2>');
if (policy===basePrivacy) throw Error('Review live privacy policy');
const consent = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'"><title>Согласие на статистику лендинга — Планы?</title><link rel="stylesheet" href="privacy.css"></head><body><main><h1>Согласие на обработку персональных данных для статистики лендинга</h1><p>«Планы?» · plany-app.ru</p><p>Нажимая «Разрешить», я добровольно даю Калюжной Ольге Ивановне согласие на автоматизированный сбор, запись, систематизацию, накопление, хранение, использование, передачу ООО «ЯНДЕКС», обезличивание, блокирование и удаление данных для указанной цели. Контакт: ts.product.sup@yandex.ru.</p>${added}<p>Простое открытие этого документа не означает согласия. <a href="landing-privacy.html">Политика обработки данных</a>.</p></main></body></html>`;
write('landing-privacy.html',policy);write('landing-consent.html',consent);
const revision = crypto.createHash('sha256').update(consent+'\n'+policy).digest('hex');
write('landing-consent.php',fs.readFileSync(path.join(__dirname,'consent-template.php'),'utf8').replace('__SITE__','https://plany-app.ru').replace('__COUNTER__','115252786:landing').replace('__REVISION__',revision));
let landing = fs.readFileSync(landingPath,'utf8');
const csp = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'";
if(!landing.includes(csp))throw Error('Review landing CSP');
landing=landing.replace(csp,"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'")
  .replace('</head>',`<meta name="landing-consent-revision" content="${revision}"><link rel="stylesheet" href="landing-meter.css"><script defer src="landing-meter.js"></script></head>`);
const goals = {'download.php':'apk_download','app.html?demo=1':'demo_open','app.html':'web_app_open'};
landing=landing.replace(/<a\b[^>]*href="(download\.php|app\.html(?:\?demo=1)?)"[^>]*>/g,(tag,href)=>tag.replace('href=',`data-landing-goal="${goals[href]}" href=`));
landing=landing.replace('href="privacy.html">Политика обработки данных','href="landing-privacy.html">Политика обработки данных').replace('</footer>','<button id="landing-choice" type="button" hidden>Изменить выбор статистики</button></footer>');
landing=landing.replace('</body>',`<aside id="landing-consent" hidden aria-labelledby="landing-consent-heading"><h2 id="landing-consent-heading">Статистика посещений</h2><p>Разрешить Яндекс Метрике учитывать просмотры и переходы по кнопкам? Это помогает улучшать «Планы?». <a href="landing-consent.html" target="_blank" rel="noopener noreferrer">Согласие</a> · <a href="landing-privacy.html" target="_blank" rel="noopener noreferrer">Политика</a>.</p><div class="choices"><button id="landing-allow" type="button">Разрешить</button><button id="landing-deny" type="button">Отклонить</button></div><p id="landing-consent-status" role="status"></p></aside></body>`);
write('index.html',landing);write('landing.html',landing);
for (const n of ['landing-meter.js','landing-meter.css','landing-meter-frame.html','landing-meter-frame.js']) fs.copyFileSync(path.join(__dirname,n),path.join(publicDir,n));
// Keep the existing demo frame compatible with the same restricted Yandex hosts.
fs.copyFileSync(path.join(__dirname,'demo-meter-frame.html'),path.join(publicDir,'metrics.html'));
const headers = fs.readFileSync(path.join(__dirname,'../public/.htaccess'),'utf8') + fs.readFileSync(path.join(__dirname,'headers-extra.conf'),'utf8');
write('.htaccess',headers);
console.log('Landing patch prepared:',revision);
