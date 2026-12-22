<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function fail(int $status): never { http_response_code($status); exit; }
const REVISION='android-appmetrica-2026-12-22-v1';
const ALLOWED=['personal_first_open','personal_active_day','personal_screen_time','personal_task_created','resource_checkin','analytics_opened','recommendation_shown','recommendation_accepted','recommendation_declined','planned_session_done','planned_session_done_recommended'];
if(($_SERVER['REQUEST_METHOD']??'')!=='POST')fail(405);
if(($_SERVER['CONTENT_TYPE']??'')!=='application/json'||(int)($_SERVER['CONTENT_LENGTH']??0)>600)fail(400);
$d=json_decode(file_get_contents('php://input',false,null,0,601),true);
if(!is_array($d)||($d['revision']??null)!==REVISION||!is_string($d['token']??null)||!preg_match('/^[a-f0-9]{48}$/D',$d['token']))fail(400);
$action=$d['action']??'';if(!in_array($action,['grant','revoke','event','status','appmetrica-grant','appmetrica-status'],true))fail(400);
$private=dirname(__DIR__).'/.plany-private';
if(realpath($_SERVER['DOCUMENT_ROOT'])!==__DIR__||realpath($private)!==$private)fail(503);
if($action!=='revoke'&&!is_file($private.'/android-metrics-enabled'))fail(503);
if(in_array($action,['appmetrica-grant','appmetrica-status'],true)&&!is_file($private.'/android-appmetrica-enabled'))fail(503);
try{
    require $private.'/android-metrics-db.php';
    $db=androidMetricsDB();$now=time();$key=hash('sha256',$d['token']);
    $db->exec('BEGIN IMMEDIATE');purgeAndroidMetrics($db,$now);
    if($action==='grant'){
        if(count($d)!==3)fail(400);
        $cap=$db->prepare('SELECT count(*) FROM consents WHERE granted>=?');$cap->execute([$now-60]);if($cap->fetchColumn()>=120)fail(429);
        $documents=file_get_contents(__DIR__.'/android-consent.html')."\n".file_get_contents(__DIR__.'/android-privacy.html');
        $db->prepare('INSERT OR IGNORE INTO revisions VALUES(?,?)')->execute([REVISION,$documents]);
        $db->prepare('INSERT OR IGNORE INTO consents VALUES(?,?,?,NULL)')->execute([$key,REVISION,$now]);
        $check=$db->prepare('SELECT revoked FROM consents WHERE token=?');$check->execute([$key]);if($check->fetchColumn()!==null)fail(409);
    }elseif($action==='appmetrica-grant'){
        if(count($d)!==3)fail(400);
        $check=$db->prepare('SELECT count(*) FROM consents WHERE token=? AND revision=? AND revoked IS NULL');$check->execute([$key,REVISION]);if((int)$check->fetchColumn()!==1)fail(403);
        $db->prepare('INSERT OR IGNORE INTO sdk_consents VALUES(?,?,?)')->execute([$key,$now,file_get_contents(__DIR__.'/android-appmetrica-consent.html')]);
    }elseif($action==='appmetrica-status'){
        if(count($d)!==3)fail(400);
        $check=$db->prepare('SELECT count(*) FROM sdk_consents JOIN consents USING(token) WHERE token=? AND revoked IS NULL');$check->execute([$key]);if((int)$check->fetchColumn()!==1)fail(403);
    }elseif($action==='status'){
        if(count($d)!==3)fail(400);
        $check=$db->prepare('SELECT count(*) FROM consents WHERE token=? AND revision=? AND revoked IS NULL');$check->execute([$key,REVISION]);if((int)$check->fetchColumn()!==1)fail(403);
    }elseif($action==='revoke'){
        if(count($d)!==3)fail(400);
        $db->prepare('UPDATE consents SET revoked=coalesce(revoked,?) WHERE token=?')->execute([$now,$key]);
        $db->prepare('DELETE FROM events WHERE token=?')->execute([$key]);
        $db->prepare('DELETE FROM sdk_consents WHERE token=?')->execute([$key]);
    }else{
        $name=$d['name']??null;$date=$d['day']??null;$id=$d['id']??null;
        if(!in_array($name,ALLOWED,true)||!is_string($id)||!preg_match('/^[a-f0-9]{48}$/D',$id)||!is_string($date)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date))fail(400);
        $msk=new DateTimeZone('Europe/Moscow');$today=(new DateTimeImmutable('now',$msk))->format('Y-m-d');$yesterday=(new DateTimeImmutable('yesterday',$msk))->format('Y-m-d');
        if($date!==$today&&$date!==$yesterday)fail(400);
        $seconds=$d['seconds']??null;
        if($name==='personal_screen_time'){if(count($d)!==7||!is_int($seconds)||$seconds<1||$seconds>60)fail(400);}elseif(count($d)!==6||$seconds!==null)fail(400);
        $check=$db->prepare('SELECT granted,revoked FROM consents WHERE token=?');$check->execute([$key]);$grant=$check->fetch(PDO::FETCH_ASSOC);if(!$grant||$grant['revoked']!==null)fail(403);
        $rate=$db->prepare('SELECT count(*) FROM events WHERE token=? AND received>=?');$rate->execute([$key,$now-60]);if($rate->fetchColumn()>=120)fail(429);
        if($name==='personal_first_open'||$name==='personal_active_day'){
            $id=hash('sha256',$name.($name==='personal_active_day'?$date:''));
        }
        $db->prepare('INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,?)')->execute([$key,$id,$name,$date,$seconds,$now]);
    }
    $db->exec('COMMIT');http_response_code(204);
}catch(Throwable $e){fail(503);}
