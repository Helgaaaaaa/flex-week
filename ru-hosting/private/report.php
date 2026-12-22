<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$file = __DIR__ . '/stats/counts.sqlite';
if (!is_file($file)) { echo "No data yet\n"; exit; }
$db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
echo json_encode($db->query('SELECT day,event,total FROM counts ORDER BY day DESC,event')->fetchAll(PDO::FETCH_ASSOC), JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR), "\n";
