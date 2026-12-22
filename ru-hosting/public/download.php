<?php
declare(strict_types=1);
require dirname(__DIR__) . '/plany-private/counters.php';
// Configure only after signing and verifying the Russian Android release.
$apk = dirname(__DIR__) . '/plany-private/Plans-Android-1.4.6.apk';
if (!is_file($apk)) { http_response_code(503); header('Content-Type: text/plain; charset=utf-8'); exit('Новая Android-версия готовится. Веб-планировщик доступен.'); }
if (!in_array($_SERVER['REQUEST_METHOD'], ['GET','HEAD'], true)) { http_response_code(405); exit; }
header('Content-Type: application/vnd.android.package-archive');
header('Content-Disposition: attachment; filename="Plans-Android-1.4.6.apk"');
header('Content-Length: ' . filesize($apk));
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'GET') { if (metricsEnabled()) tryCount('apk_request'); readfile($apk); }
