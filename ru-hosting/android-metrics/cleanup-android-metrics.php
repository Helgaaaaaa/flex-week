<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(1);
require __DIR__.'/android-metrics-db.php';
$db=androidMetricsDB();$db->exec('BEGIN IMMEDIATE');purgeAndroidMetrics($db,time());$db->exec('COMMIT');
