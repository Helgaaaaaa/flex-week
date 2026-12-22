<?php
declare(strict_types=1);
// Built only for the PHP host. The server must use a dedicated public_html.
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function refuse(int $status): never {
    http_response_code($status);
    echo '{"ok":false}';
    exit;
}
const SITE = '__SITE__';
const COUNTER = '__COUNTER__';
const REVISION = '__REVISION__';
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') refuse(405);
if (($_SERVER['HTTP_ORIGIN'] ?? '') !== SITE ||
    ('https://' . ($_SERVER['HTTP_HOST'] ?? '')) !== SITE) refuse(403);
if (($_SERVER['CONTENT_TYPE'] ?? '') !== 'application/json' ||
    (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 400) refuse(400);
$data = json_decode(file_get_contents('php://input',false,null,0,401),true);
if (!is_array($data) || count($data)!==3 || ($data['revision']??'')!==REVISION ||
    !is_string($data['id']??null) || !preg_match('/^[0-9a-f]{48}$/D',$data['id']) ||
    !in_array($data['action']??null,['grant','revoke'],true)) refuse(400);
try {
    if (realpath($_SERVER['DOCUMENT_ROOT'])!==__DIR__) refuse(503);
    umask(0077);
    $dir=dirname(__DIR__).DIRECTORY_SEPARATOR.'.plany-private';
    if (!is_dir($dir) && !mkdir($dir,0700) && !is_dir($dir)) refuse(503);
    if (realpath($dir)!==$dir) refuse(503);
    $db=new PDO('sqlite:'.$dir.'/consent.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
        CREATE TABLE IF NOT EXISTS receipts(id TEXT PRIMARY KEY, version TEXT, counter TEXT, granted INTEGER, revoked INTEGER);
        CREATE INDEX IF NOT EXISTS by_time ON receipts(granted);
        CREATE TABLE IF NOT EXISTS versions(version TEXT PRIMARY KEY, consent TEXT, policy TEXT);');
    $now=time();
    $db->exec('BEGIN IMMEDIATE');
    $db->prepare('DELETE FROM receipts WHERE granted<=?')->execute([$now-2592000]);
    if ($data['action']==='grant') {
        $consent=file_get_contents(__DIR__.'/landing-consent.html');
        $policy=file_get_contents(__DIR__.'/landing-privacy.html');
        if (hash('sha256',$consent."\n".$policy)!==REVISION) throw new Exception();
        $rate=$db->prepare('SELECT count(*) FROM receipts WHERE granted>=?');
        $rate->execute([$now-60]);
        if ($rate->fetchColumn()>=120) refuse(429);
        $db->prepare('INSERT OR IGNORE INTO versions VALUES(?,?,?)')->execute([REVISION,$consent,$policy]);
        $db->prepare('INSERT INTO receipts VALUES(?,?,?,?,NULL)')->execute([$data['id'],REVISION,COUNTER,$now]);
    } else {
        $stmt=$db->prepare('UPDATE receipts SET revoked=coalesce(revoked,?) WHERE id=? AND version=?');
        $stmt->execute([$now,$data['id'],REVISION]);
        if ($stmt->rowCount()!==1) refuse(404);
    }
    $db->exec('COMMIT');
    echo json_encode(['ok'=>true,'id'=>$data['id'],'time'=>$now,'revision'=>REVISION]);
} catch(Throwable $error) {refuse(503);}
