<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(1);
require dirname(__DIR__).'/server/lib.php';
$db=unify_db();$schema=file_get_contents(dirname(__DIR__).'/server/schema.sql');
foreach(explode(';',$schema)as$query){if(trim($query)!=='')$db->exec($query);}
$indexes=[
 'unify_posts_feed'=>['unify_posts','state,kind,created_at'],
 'unify_posts_owner'=>['unify_posts','owner_id,created_at'],
 'unify_comments_post'=>['unify_comments','post_id,created_at'],
 'unify_requests_post'=>['unify_requests','post_id,state'],
 'unify_requests_user'=>['unify_requests','user_id,created_at'],
 'unify_messages_request'=>['unify_request_messages','request_id,created_at'],
 'unify_tokens_user'=>['unify_auth_tokens','user_id,purpose'],
 'unify_limits_expiry'=>['unify_auth_limits','expires_at']
];
foreach($indexes as$name=>[$table,$columns]){
 if($db->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite')$db->exec("CREATE INDEX IF NOT EXISTS $name ON $table($columns)");
 else{$check=$db->prepare('SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name=? AND index_name=?');$check->execute([$table,$name]);if(!(int)$check->fetchColumn())$db->exec("CREATE INDEX $name ON $table($columns)");}
}
echo "Account and community tables initialized.\n";
