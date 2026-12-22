<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
$private=dirname(__DIR__).'/.plany-private';
if(realpath($private)!==$private||!is_file($private.'/android-report-password.hash')){http_response_code(404);exit;}
$provided=$_SERVER['PHP_AUTH_PW']??'';$hash=trim(file_get_contents($private.'/android-report-password.hash'));
if(($_SERVER['PHP_AUTH_USER']??'')!=='plany'||!password_verify($provided,$hash)){header('WWW-Authenticate: Basic realm="Plany Android analytics"');http_response_code(401);exit;}
require $private.'/android-metrics-db.php';
$db=androidMetricsDB();$now=time();purgeAndroidMetrics($db,$now);
$day=(new DateTimeImmutable('now',new DateTimeZone('Europe/Moscow')))->format('Y-m-d');
$rows=$db->query("SELECT day,name,count(*) total,count(DISTINCT token) unique_users FROM events GROUP BY day,name ORDER BY day DESC,name")->fetchAll(PDO::FETCH_ASSOC);
$cohort=$db->query("SELECT token,day,received FROM events WHERE name='personal_first_open'")->fetchAll(PDO::FETCH_ASSOC);
$stat=['D1'=>[0,0],'D2'=>[0,0],'D7'=>[0,0],'D14'=>[0,0],'D30'=>[0,0],'Применили рекомендацию за 7 суток'=>[0,0],'Создали задачу и отметили ресурс за 24 часа'=>[0,0]];
$active=$db->prepare("SELECT count(*) FROM events WHERE token=? AND name='personal_active_day' AND day=?");
$acted=$db->prepare("SELECT count(DISTINCT name) FROM events WHERE token=? AND name IN ('personal_task_created','resource_checkin') AND received>=? AND received<?");
$accepted=$db->prepare("SELECT count(*) FROM events WHERE token=? AND name='recommendation_accepted' AND received>=? AND received<?");
foreach($cohort as $item){
  foreach([1,2,7,14,30] as $n){$date=(new DateTimeImmutable($item['day'],new DateTimeZone('Europe/Moscow')))->modify("+$n days")->format('Y-m-d');if($date>=$day)continue;$active->execute([$item['token'],$date]);$stat['D'.$n][1]++;$stat['D'.$n][0]+=(int)($active->fetchColumn()>0);}
  if($item['received']+604800<=$now){$accepted->execute([$item['token'],$item['received'],$item['received']+604800]);$stat['Применили рекомендацию за 7 суток'][1]++;$stat['Применили рекомендацию за 7 суток'][0]+=(int)($accepted->fetchColumn()>0);}
  if($item['received']+86400<=$now){$acted->execute([$item['token'],$item['received'],$item['received']+86400]);$stat['Создали задачу и отметили ресурс за 24 часа'][1]++;$stat['Создали задачу и отметили ресурс за 24 часа'][0]+=(int)($acted->fetchColumn()===2);}
}
// A single cohort member counts once at each sequential step within its first week.
$steps=['personal_first_open','personal_task_created','resource_checkin','recommendation_shown','recommendation_accepted'];
$funnel=array_fill_keys($steps,0);$finished=0;
$next=$db->prepare('SELECT min(received) FROM events WHERE token=? AND name=? AND received>=? AND received<?');
foreach($cohort as $item){
    if($item['received']+604800>$now)continue;
    $finished++;$funnel[$steps[0]]++;$previous=$item['received'];
    foreach(array_slice($steps,1) as $step){
        $next->execute([$item['token'],$step,$previous,$item['received']+604800]);$seen=$next->fetchColumn();
        if($seen===null||$seen===false)break;
        $previous=(int)$seen;$funnel[$step]++;
    }
}
$daily=$db->query("SELECT day,count(*) dau FROM events WHERE name='personal_active_day' GROUP BY day ORDER BY day DESC")->fetchAll(PDO::FETCH_ASSOC);
$week=$db->prepare("SELECT count(DISTINCT token) FROM events WHERE name='personal_active_day' AND day BETWEEN ? AND ?");
$weekly=[];
foreach($daily as $r){$start=(new DateTimeImmutable($r['day'],new DateTimeZone('Europe/Moscow')))->modify('-6 days')->format('Y-m-d');$week->execute([$start,$r['day']]);$weekly[$r['day']]=(int)$week->fetchColumn();}
$useful=$db->query("SELECT count(DISTINCT a.token) FROM events a WHERE a.name='recommendation_accepted' AND EXISTS (SELECT 1 FROM events b WHERE b.token=a.token AND b.name='planned_session_done_recommended' AND b.received>=a.received)")->fetchColumn();
$acceptedUsers=$db->query("SELECT count(DISTINCT token) FROM events WHERE name='recommendation_accepted'")->fetchColumn();
$stat['Выполнили занятие после рекомендаций']=[(int)$useful,(int)$acceptedUsers];
$times=$db->query("SELECT day,token,sum(seconds) seconds FROM events WHERE name='personal_screen_time' GROUP BY day,token ORDER BY day,seconds")->fetchAll(PDO::FETCH_ASSOC);$byDay=[];foreach($times as $t)$byDay[$t['day']][]=(int)$t['seconds'];
function e(mixed $v): string {return htmlspecialchars((string)$v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function ratio(array $r): string {return $r[1]?$r[0].' / '.$r[1].' · '.round(100*$r[0]/$r[1],1).'%':'— (нет завершённых когорт)';}
function median(array $a): float {$n=count($a);return $n%2?$a[intdiv($n,2)]:($a[$n/2-1]+$a[$n/2])/2;}
?><!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Планы? — Android-аналитика</title><style>body{font:16px/1.5 system-ui,sans-serif;background:#f6faf5;color:#183d32;margin:0}main{max-width:980px;margin:auto;padding:28px 18px}h1{font-size:30px}section{margin:24px 0;background:white;border:1px solid #d6e5db;border-radius:16px;padding:20px;overflow:auto}table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:10px;border-bottom:1px solid #e6eee8}small{color:#48685e}b{font-size:18px}</style></head><body><main><h1>Планы? — Android-аналитика</h1><p>Личный планировщик · Москва · <?=e($day)?> · последние 90 дней</p><p><b><?=count($cohort)?></b> измеренных первых запусков. Отозванные согласия и их события исключаются.</p><section><h2>Активация и удержание</h2><table><?php foreach($stat as $label=>$r):?><tr><th><?=e($label)?></th><td><?=e(ratio($r))?></td></tr><?php endforeach?></table></section><section><h2>Воронка 7 суток</h2><p>Завершённых когорт: <?=e($finished)?></p><table><tr><th>Шаг</th><th>Установки</th><th>Доля от предыдущего шага</th></tr><?php $previous=$finished; foreach($funnel as $step=>$total):?><tr><td><?=e($step)?></td><td><?=e($total)?></td><td><?=e(ratio([$total,$previous]))?></td></tr><?php $previous=$total; endforeach?></table></section><section><h2>Активность по дням</h2><table><tr><th>Дата</th><th>DAU</th><th>WAU (7 дней)</th><th>Медиана экранного времени, мин</th></tr><?php foreach($daily as $r):?><tr><td><?=e($r['day'])?></td><td><?=e($r['dau'])?></td><td><?=e($weekly[$r['day']])?></td><td><?=isset($byDay[$r['day']])?e(round(median($byDay[$r['day']])/60,1)):'—'?></td></tr><?php endforeach?></table></section><section><h2>События</h2><table><tr><th>Дата</th><th>Событие</th><th>Событий</th><th>Установок</th></tr><?php foreach($rows as $r):?><tr><td><?=e($r['day'])?></td><td><?=e($r['name'])?></td><td><?=e($r['total'])?></td><td><?=e($r['unique_users'])?></td></tr><?php endforeach?></table><small>Показатели охватывают установки с добровольным согласием. После отзыва новый выбор создаёт новую измеряемую установку. Действия без сети могут отсутствовать в отчёте.</small></section></main></body></html>
