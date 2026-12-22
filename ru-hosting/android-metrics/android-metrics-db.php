<?php
declare(strict_types=1);
function androidMetricsDB(): PDO {
    umask(0077);
    $db=new PDO('sqlite:'.__DIR__.'/android-metrics.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS consents(token TEXT PRIMARY KEY, revision TEXT NOT NULL, granted INTEGER NOT NULL, revoked INTEGER);
      CREATE TABLE IF NOT EXISTS sdk_consents(token TEXT PRIMARY KEY, granted INTEGER NOT NULL, document TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS revisions(revision TEXT PRIMARY KEY, documents TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events(token TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, day TEXT NOT NULL, seconds INTEGER, received INTEGER NOT NULL, PRIMARY KEY(token,id));
      CREATE INDEX IF NOT EXISTS events_day ON events(day,name); CREATE INDEX IF NOT EXISTS events_token_name ON events(token,name);');
    return $db;
}
function purgeAndroidMetrics(PDO $db,int $now): void {
    $db->prepare('DELETE FROM events WHERE received<?')->execute([$now-90*86400]);
    $db->prepare('DELETE FROM consents WHERE revoked IS NOT NULL AND revoked<?')->execute([$now-30*86400]);
}
