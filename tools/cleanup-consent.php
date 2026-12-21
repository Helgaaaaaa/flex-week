<?php
// Install next to the private database and run daily from the Beget scheduler.
if (PHP_SAPI!=='cli') exit(1);
$path=__DIR__.'/consent.sqlite';
if (!is_file($path)) exit(0);
$db=new PDO('sqlite:'.$path,null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec('PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON');
$db->prepare('DELETE FROM receipts WHERE granted<=?')->execute([time()-2592000]);
