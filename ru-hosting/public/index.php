<?php
declare(strict_types=1);
require dirname(__DIR__) . '/plany-private/counters.php';
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] === 'GET' && metricsEnabled()) tryCount('landing_view');
$landing = file_get_contents(__DIR__ . '/index.html');
if (!is_file(dirname(__DIR__) . '/plany-private/Plans-Android-1.4.6.apk')) {
    // While the matching Android signature is being prepared, show web demo as the usable action.
    $landing = preg_replace('/<a class="btn (?:dark )?download" href="download\.php">.*?<\/a>/s', '<span class="small">Android-версия готовится</span>', $landing);
    $landing = preg_replace('/<details class="install-note">.*?<\/details>/s', '', $landing);
}
echo $landing;
