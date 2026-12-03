<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(1);
require dirname(__DIR__).'/server/lib.php';
$db=unify_db();$schema=file_get_contents(dirname(__DIR__).'/server/schema.sql');
foreach(explode(';',$schema)as$query){if(trim($query)!=='')$db->exec($query);}
echo "Account and community tables initialized.\n";
