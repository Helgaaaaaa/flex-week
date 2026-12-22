<?php
declare(strict_types=1);

// Only daily totals; no visitor records, IP addresses, cookies, or task data.
const EVENTS = ['landing_view', 'apk_request', 'demo_started', 'proposal_shown', 'plan_accepted', 'android_demo_started', 'android_proposal_shown', 'android_plan_accepted'];
function countEvent(string $event, ?string $directory = null): void {
    if (!in_array($event, EVENTS, true)) throw new InvalidArgumentException('Unknown event');
    $directory ??= __DIR__ . '/stats';
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) throw new RuntimeException('Stats directory unavailable');
    $day = (new DateTimeImmutable('now', new DateTimeZone('Europe/Moscow')))->format('Y-m-d');
    $db = new PDO('sqlite:' . $directory . '/counts.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA busy_timeout = 1500');
    $db->exec('CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, event TEXT NOT NULL, total INTEGER NOT NULL, PRIMARY KEY (day, event))');
    $statement = $db->prepare('INSERT INTO counts (day,event,total) VALUES (?, ?, 1) ON CONFLICT(day,event) DO UPDATE SET total=total+1');
    $statement->execute([$day, $event]);
}
function metricsEnabled(): bool {
    return is_file(__DIR__ . '/metrics-enabled');
}
function tryCount(string $event): void {
    try { countEvent($event); } catch (Throwable) { error_log('Plany statistics unavailable'); }
}
