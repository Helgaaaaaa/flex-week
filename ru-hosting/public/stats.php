<?php
declare(strict_types=1);
require dirname(__DIR__) . '/plany-private/counters.php';
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
if (!metricsEnabled()) { http_response_code(503); exit; }
// No cross-site GET tracking, no cookies, no open-ended payloads.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); exit; }
if (($_SERVER['CONTENT_LENGTH'] ?? 0) > 100) { http_response_code(413); exit; }
$event = file_get_contents('php://input', false, null, 0, 101);
if (!is_string($event) || !in_array($event, array_slice(EVENTS, 2), true)) { http_response_code(400); exit; }
try { countEvent($event); http_response_code(204); }
catch (Throwable) { http_response_code(503); }
