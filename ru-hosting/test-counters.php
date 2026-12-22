<?php
declare(strict_types=1);
require __DIR__ . '/private/counters.php';
$directory = sys_get_temp_dir() . '/plany-stats-test-' . bin2hex(random_bytes(5));
function check(bool $truth, string $test): void {
    if (!$truth) throw new RuntimeException($test);
    echo "PASS $test\n";
}
try {
    countEvent('landing_view', $directory);
    countEvent('landing_view', $directory);
    countEvent('android_demo_started', $directory);
    try { countEvent('user@example.test', $directory); throw new LogicException('Invalid input accepted'); }
    catch (InvalidArgumentException) { echo "PASS Unknown data rejected\n"; }
    $db = new PDO('sqlite:' . $directory . '/counts.sqlite');
    $rows = $db->query('SELECT event,total FROM counts ORDER BY event')->fetchAll(PDO::FETCH_KEY_PAIR);
    check((int)$rows['landing_view'] === 2 && (int)$rows['android_demo_started'] === 1 && count($rows) === 2, 'Only aggregate totals stored');
    check($db->query('PRAGMA table_info(counts)')->fetchAll(PDO::FETCH_COLUMN, 1) === ['day','event','total'], 'No visitor fields');
    $db = null;
} finally { if (is_dir($directory)) { foreach (glob($directory . '/*') as $file) unlink($file); rmdir($directory); } }
