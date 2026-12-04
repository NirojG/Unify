<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(1);
require dirname(__DIR__).'/server/lib.php';
$db=unify_db();$schema=file_get_contents(dirname(__DIR__).'/server/schema.sql');
foreach(explode(';',$schema)as$query){if(trim($query)!==''){$suffix=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'&&preg_match('/CREATE TABLE/i',$query)?' DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci':'';$db->exec($query.$suffix);}}
// Additive upgrade for databases created before threaded replies were introduced.
$commentColumns=['parent_id'=>"VARCHAR(32) NOT NULL DEFAULT ''",'updated_at'=>'BIGINT NOT NULL DEFAULT 0','deleted'=>'INTEGER NOT NULL DEFAULT 0'];
foreach($commentColumns as$column=>$definition){
 if($db->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite')$exists=in_array($column,array_column($db->query('PRAGMA table_info(unify_comments)')->fetchAll(),'name'),true);
 else{$s=$db->prepare('SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name=?');$s->execute(['unify_comments',$column]);$exists=(bool)$s->fetchColumn();}
 if(!$exists)$db->exec("ALTER TABLE unify_comments ADD COLUMN $column $definition");
}
// Additive upgrades for existing network databases.
foreach(['unify_network_settings'=>['email_requests'=>'INTEGER NOT NULL DEFAULT 1'],'unify_social_messages'=>['client_id'=>'VARCHAR(32) NULL'],'unify_notifications'=>['revision'=>'BIGINT NOT NULL DEFAULT 1'],'unify_conversations'=>['request_note'=>"VARCHAR(2000) NOT NULL DEFAULT ''"]]as$table=>$columns){
 foreach($columns as$column=>$definition){
  if($db->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite')$exists=in_array($column,array_column($db->query("PRAGMA table_info($table)")->fetchAll(),'name'),true);
  else{$statement=$db->prepare('SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name=?');$statement->execute([$table,$column]);$exists=(bool)$statement->fetchColumn();}
  if(!$exists)$db->exec("ALTER TABLE $table ADD COLUMN $column $definition");
 }
}
$indexes=[
 'unify_connection_mail_recipient'=>['unify_connection_mail','recipient_id,attempted_at'],
 'unify_social_client'=>['unify_social_messages','user_id,client_id',true],
 'unify_notifications_owner'=>['unify_notifications','user_id,read_at,created_at'],
 'unify_conversations_sender'=>['unify_conversations','requester_id,updated_at'],
 'unify_conversations_recipient'=>['unify_conversations','recipient_id,updated_at'],
 'unify_posts_feed'=>['unify_posts','state,kind,created_at'],
 'unify_posts_owner'=>['unify_posts','owner_id,created_at'],
 'unify_comments_post'=>['unify_comments','post_id,created_at'],
 'unify_requests_post'=>['unify_requests','post_id,state'],
 'unify_requests_user'=>['unify_requests','user_id,created_at'],
 'unify_messages_request'=>['unify_request_messages','request_id,created_at'],
 'unify_tokens_user'=>['unify_auth_tokens','user_id,purpose'],
 'unify_limits_expiry'=>['unify_auth_limits','expires_at']
 ,'unify_ai_owner'=>['unify_ai_threads','user_id,updated_at']
];
foreach($indexes as$name=>$definition){
 [$table,$columns]=$definition;$unique=($definition[2]??false)?'UNIQUE ':'';
 if($db->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite')$db->exec("CREATE {$unique}INDEX IF NOT EXISTS $name ON $table($columns)");
 else{$check=$db->prepare('SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name=? AND index_name=?');$check->execute([$table,$name]);if(!(int)$check->fetchColumn())$db->exec("CREATE {$unique}INDEX $name ON $table($columns)");}
}
echo "Account and community tables initialized.\n";
