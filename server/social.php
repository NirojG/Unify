<?php
declare(strict_types=1);

function unify_social_atomic(callable $work): mixed {
    $db=unify_db();$db->beginTransaction();
    try{$result=$work();$db->commit();return $result;}
    catch(Throwable $error){if($db->inTransaction())$db->rollBack();throw $error;}
}
function unify_social_lock(): string {return unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' FOR UPDATE':'';}
function unify_social_number(array $body,string $key,int $maximum=1000000000): int {
    $value=$body[$key]??0;if(!is_int($value)||$value<0||$value>$maximum)unify_fail(422,'Invalid message page.');return $value;
}
function unify_blocked(string $a,string $b): bool {
    return (bool)unify_sql('SELECT user_id FROM unify_blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?) LIMIT 1',[$a,$b,$b,$a])->fetchColumn();
}
function unify_notify(string $recipient,string $actor,string $kind,string $target,string $title): void {
    if($recipient===$actor||unify_blocked($recipient,$actor))return;
    $values=[bin2hex(random_bytes(16)),$recipient,$actor,$kind.':'.$target,$kind,$target,$title,time()];
    $sql='INSERT INTO unify_notifications(id,user_id,actor_id,event_key,kind,target_id,title,created_at) VALUES(?,?,?,?,?,?,?,?)';
    $sql.=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'
        ?' ON DUPLICATE KEY UPDATE actor_id=VALUES(actor_id),title=VALUES(title),created_at=VALUES(created_at),revision=revision+1,read_at=0'
        :' ON CONFLICT(user_id,event_key) DO UPDATE SET actor_id=excluded.actor_id,title=excluded.title,created_at=excluded.created_at,revision=revision+1,read_at=0';
    unify_sql($sql,$values);
}
function unify_social_thread(string $id,string $uid,bool $lock=false): array {
    $row=unify_sql('SELECT * FROM unify_conversations WHERE id=?'.($lock?unify_social_lock():''),[$id])->fetch();
    if(!$row)unify_fail(404,'Conversation not found.');
    if($row['kind']==='direct'){
        if(!in_array($uid,[$row['requester_id'],$row['recipient_id']],true))unify_fail(404,'Conversation not found.');
        $peer=$row['requester_id']===$uid?$row['recipient_id']:$row['requester_id'];
        $row['peer_id']=$peer;$row['title']=(string)unify_sql('SELECT name FROM unify_users WHERE id=?',[$peer])->fetchColumn();
        $row['blocked']=unify_blocked($uid,$peer);
        $row['blocked_by_me']=(bool)unify_sql('SELECT user_id FROM unify_blocks WHERE user_id=? AND blocked_id=?',[$uid,$peer])->fetchColumn();
        $row['can_send']=$row['state']==='accepted'&&!$row['blocked'];
        $row['can_decide']=$row['recipient_id']===$uid&&$row['state']==='pending'&&!$row['blocked'];
    }else{
        $post=unify_sql("SELECT owner_id,title,state FROM unify_posts WHERE id=? AND kind='activities'",[$row['post_id']])->fetch();
        if(!$post||in_array($post['state'],['hidden','deleted'],true)||($post['owner_id']!==$uid&&!unify_sql('SELECT user_id FROM unify_rsvps WHERE post_id=? AND user_id=?',[$row['post_id'],$uid])->fetchColumn()))unify_fail(404,'Join this activity to access its group chat.');
        if($post['owner_id']!==$uid&&unify_blocked($uid,$post['owner_id']))unify_fail(403,'This activity chat is unavailable.');
        $row['title']=$post['title'];$row['peer_id']='';$row['blocked']=false;$row['blocked_by_me']=false;$row['can_decide']=false;$row['can_send']=$post['state']==='active';
    }
    unset($row['pair_key']);return $row;
}
function unify_social_append(array $thread,string $uid,string $text,?string $clientId=null): void {
    $sequence=(int)unify_sql('SELECT COALESCE(MAX(sequence_no),0) FROM unify_social_messages WHERE thread_id=?',[$thread['id']])->fetchColumn()+1;
    if($sequence>10000)unify_fail(422,'This conversation has reached its message limit.');
    unify_sql('INSERT INTO unify_social_messages(id,thread_id,sequence_no,user_id,body,created_at,client_id) VALUES(?,?,?,?,?,?,?)',[bin2hex(random_bytes(16)),$thread['id'],$sequence,$uid,$text,time(),$clientId]);
    unify_sql('UPDATE unify_conversations SET updated_at=? WHERE id=?',[time(),$thread['id']]);
    if($thread['kind']==='direct'){
        $peer=$thread['requester_id']===$uid?$thread['recipient_id']:$thread['requester_id'];
        unify_notify($peer,$uid,$thread['state']==='pending'?'connection':'message',$thread['id'],$thread['state']==='pending'?'New connection request':'New private message');
    }else{
        $people=unify_sql('SELECT owner_id AS id FROM unify_posts WHERE id=? UNION SELECT user_id AS id FROM unify_rsvps WHERE post_id=?',[$thread['post_id'],$thread['post_id']])->fetchAll();
        foreach($people as$person)unify_notify($person['id'],$uid,'group-message',$thread['id'],'New activity group message');
    }
}
function unify_social_read(array $thread,string $uid,array $body): array {
    $before=unify_social_number($body,'before');$after=unify_social_number($body,'after');
    if($before&&$after)unify_fail(422,'Choose one message page direction.');
    $params=[$thread['id']];$where='m.thread_id=?';
    if($before){$where.=' AND m.sequence_no<?';$params[]=$before;}
    if($after){$where.=' AND m.sequence_no>?';$params[]=$after;}
    $order=$after?'ASC':'DESC';
    $messages=unify_sql("SELECT m.id,m.sequence_no,m.user_id,m.body,m.created_at,u.name AS author,(SELECT ph.updated_at FROM unify_profile_photos ph WHERE ph.user_id=m.user_id) AS photo_version FROM unify_social_messages m JOIN unify_users u ON u.id=m.user_id WHERE $where ORDER BY m.sequence_no $order LIMIT 51",$params)->fetchAll();
    $more=count($messages)>50;if($more)array_pop($messages);if(!$after)$messages=array_reverse($messages);
    foreach($messages as&$message){
        $message['sequence_no']=(int)$message['sequence_no'];$message['hidden']=unify_blocked($uid,$message['user_id']);
        if($message['hidden']){$message['body']='Message hidden from a blocked account.';$message['author']='Blocked account';}
    }unset($message);
    if($messages){
        $last=(int)end($messages)['sequence_no'];
        $sql='INSERT INTO unify_social_reads(thread_id,user_id,last_sequence) VALUES(?,?,?)';
        $sql.=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ON DUPLICATE KEY UPDATE last_sequence=GREATEST(last_sequence,VALUES(last_sequence))':' ON CONFLICT(thread_id,user_id) DO UPDATE SET last_sequence=MAX(last_sequence,excluded.last_sequence)';
        unify_sql($sql,[$thread['id'],$uid,$last]);
    }
    unify_sql("UPDATE unify_notifications SET read_at=? WHERE user_id=? AND target_id=? AND kind IN ('connection','message','group-message')",[time(),$uid,$thread['id']]);
    return ['thread'=>$thread,'messages'=>$messages,'has_more'=>$more];
}
function unify_social_dispatch(string $action,array $body): void {
    $actions=['inbox','connection-decide','activity-chat','social-thread','social-send','block-user','blocked-users','notifications','notification-read','message-report','message-reports','message-report-resolve'];
    if(!in_array($action,$actions,true))return;
    $user=unify_require_user();$uid=$user['id'];unify_limit('social-access',$uid,600,12000);
    if($action==='inbox'){
        $offset=unify_social_number($body,'offset',10000);$kind=unify_text($body,'kind',16,false)?:'all';$search=unify_text($body,'search',120,false);
        if(!in_array($kind,['all','direct','activity','listing'],true))unify_fail(422,'Choose a valid conversation type.');
        $access="((c.kind='direct' AND c.state IN ('accepted','removed') AND (c.requester_id=? OR c.recipient_id=?)) OR (c.kind='activity' AND p.state NOT IN ('hidden','deleted') AND (p.owner_id=? OR EXISTS(SELECT 1 FROM unify_rsvps r WHERE r.post_id=p.id AND r.user_id=?)) AND NOT EXISTS(SELECT 1 FROM unify_blocks b WHERE (b.user_id=? AND b.blocked_id=p.owner_id) OR (b.blocked_id=? AND b.user_id=p.owner_id))))";
        $params=array_fill(0,15,$uid);
        if($kind==='direct'||$kind==='activity'){$access.=' AND c.kind=?';$params[]=$kind;}
        $term='%'.str_replace(['!','%','_'],['!!','!%','!_'],$search).'%';
        if($search!==''){$access.=" AND (CASE WHEN c.kind='activity' THEN p.title WHEN c.requester_id=? THEN receiver.name ELSE sender.name END) LIKE ? ESCAPE '!'";array_push($params,$uid,$term);}
        $rows=$kind==='listing'?[]:unify_sql("SELECT c.id,c.kind,c.state,c.post_id,c.updated_at,CASE WHEN c.kind='activity' THEN p.title WHEN c.requester_id=? THEN receiver.name ELSE sender.name END AS title,CASE WHEN c.requester_id=? THEN c.recipient_id ELSE c.requester_id END AS peer_id,(SELECT ph.updated_at FROM unify_profile_photos ph WHERE ph.user_id=CASE WHEN c.requester_id=? THEN c.recipient_id ELSE c.requester_id END) AS photo_version,(SELECT CASE WHEN EXISTS(SELECT 1 FROM unify_blocks b WHERE (b.user_id=? AND b.blocked_id=m.user_id) OR (b.blocked_id=? AND b.user_id=m.user_id)) THEN 'Message hidden from a blocked account.' ELSE SUBSTR(m.body,1,160) END FROM unify_social_messages m WHERE m.thread_id=c.id ORDER BY m.sequence_no DESC LIMIT 1) AS last_message,(SELECT COUNT(*) FROM unify_social_messages m WHERE m.thread_id=c.id AND m.user_id<>? AND m.sequence_no>COALESCE((SELECT last_sequence FROM unify_social_reads r WHERE r.thread_id=c.id AND r.user_id=?),0) AND NOT EXISTS(SELECT 1 FROM unify_blocks b WHERE (b.user_id=? AND b.blocked_id=m.user_id) OR (b.blocked_id=? AND b.user_id=m.user_id))) AS unread FROM unify_conversations c JOIN unify_users sender ON sender.id=c.requester_id LEFT JOIN unify_users receiver ON receiver.id=c.recipient_id LEFT JOIN unify_posts p ON p.id=c.post_id WHERE $access ORDER BY c.updated_at DESC,c.id DESC LIMIT 31 OFFSET ".$offset,$params)->fetchAll();
        $more=count($rows)>30;if($more)array_pop($rows);
        $where="(p.owner_id=? OR r.user_id=?) AND p.state<>'hidden'";$parameters=[$uid,$uid];
        if($search!==''){$where.=" AND (p.title LIKE ? ESCAPE '!' OR (CASE WHEN p.owner_id=? THEN u.name ELSE o.name END) LIKE ? ESCAPE '!')";array_push($parameters,$term,$uid,$term);}
        $listings=unify_sql("SELECT r.*,p.title,p.kind,p.owner_id,u.name AS requester,o.name AS owner FROM unify_requests r JOIN unify_posts p ON p.id=r.post_id JOIN unify_users u ON u.id=r.user_id JOIN unify_users o ON o.id=p.owner_id WHERE $where ORDER BY r.created_at DESC,r.id DESC LIMIT 31 OFFSET ".($kind==='listing'?$offset:0),$parameters)->fetchAll();$listingMore=count($listings)>30;if($listingMore)array_pop($listings);
        unify_json(['threads'=>$rows,'listings'=>($kind==='listing'||$offset===0)?$listings:[],'has_more'=>$kind==='listing'?$listingMore:$more]);
    }
    if($action==='connection-decide'){
        $id=unify_id($body);$decision=unify_text($body,'decision',16);if(!in_array($decision,['accepted','declined'],true))unify_fail(422,'Choose accept or decline.');
        unify_social_atomic(function()use($id,$uid,$decision){$thread=unify_social_thread($id,$uid,true);if(!$thread['can_decide'])unify_fail(403,'Only the recipient can answer this request.');unify_sql('UPDATE unify_conversations SET state=?,updated_at=? WHERE id=?',[$decision,time(),$id]);unify_notify($thread['requester_id'],$uid,'connection-update',$id,'Your connection request was '.$decision);});unify_json(['ok'=>true]);
    }
    if($action==='activity-chat'){
        $post=unify_post(unify_id($body),false);if($post['kind']!=='activities'||in_array($post['state'],['hidden','deleted'],true)||($uid!==$post['owner_id']&&!unify_sql('SELECT user_id FROM unify_rsvps WHERE post_id=? AND user_id=?',[$post['id'],$uid])->fetchColumn()))unify_fail(403,'Join this activity first.');
        if($uid!==$post['owner_id']&&unify_blocked($uid,$post['owner_id']))unify_fail(403,'This activity chat is unavailable.');
        $id=bin2hex(random_bytes(16));$key='activity:'.$post['id'];$insert=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'INSERT IGNORE':'INSERT OR IGNORE';
        unify_sql("$insert INTO unify_conversations(id,kind,pair_key,post_id,requester_id,recipient_id,state,created_at,updated_at) VALUES(?,'activity',?,?,?,'','accepted',?,?)",[$id,$key,$post['id'],$post['owner_id'],time(),time()]);
        unify_json(['id'=>unify_sql('SELECT id FROM unify_conversations WHERE pair_key=?',[$key])->fetchColumn()]);
    }
    if(in_array($action,['social-thread','social-send'],true)){
        $id=unify_id($body);
        if($action==='social-send'){
            $clientId=isset($body['request_id'])?unify_id($body,'request_id'):null;$text=unify_text($body,'message',2000);unify_limit('social-send',$uid,60,600);
            unify_social_atomic(function()use($id,$uid,$text,$clientId){
                $base=unify_social_thread($id,$uid);
                if($base['kind']==='direct')unify_sql('SELECT id FROM unify_users WHERE id IN (?,?) ORDER BY id'.unify_social_lock(),[$uid,$base['peer_id']])->fetchAll();
                $thread=unify_social_thread($id,$uid,true);if(!$thread['can_send'])unify_fail(403,'Accept the request before chatting, or check whether messaging is blocked.');if($clientId){$existing=unify_sql('SELECT thread_id FROM unify_social_messages WHERE user_id=? AND client_id=?',[$uid,$clientId])->fetchColumn();if($existing){if($existing!==$id)unify_fail(409,'This message identifier belongs to another conversation.');return;}}unify_social_append($thread,$uid,$text,$clientId);
            });
        }
        $thread=unify_social_thread($id,$uid);unify_json(unify_social_read($thread,$uid,$body));
    }
    if($action==='block-user'){
        $peer=unify_id($body,'user_id');$enabled=$body['enabled']??null;if(!is_bool($enabled)||$peer===$uid)unify_fail(422,'Invalid block selection.');unify_limit('block-user',$uid,60);
        unify_social_atomic(function()use($peer,$uid,$enabled){
            $people=unify_sql('SELECT id FROM unify_users WHERE id IN (?,?) ORDER BY id'.unify_social_lock(),[$uid,$peer])->fetchAll();if(count($people)!==2)unify_fail(404,'Person not found.');
            if($enabled){$insert=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'INSERT IGNORE':'INSERT OR IGNORE';unify_sql("$insert INTO unify_blocks(user_id,blocked_id,created_at) VALUES(?,?,?)",[$uid,$peer,time()]);unify_sql('UPDATE unify_notifications SET read_at=? WHERE user_id=? AND actor_id=?',[time(),$uid,$peer]);}
            else unify_sql('DELETE FROM unify_blocks WHERE user_id=? AND blocked_id=?',[$uid,$peer]);
        });unify_json(['ok'=>true]);
    }
    if($action==='blocked-users')unify_json(['people'=>unify_sql('SELECT b.blocked_id AS id,u.name FROM unify_blocks b JOIN unify_users u ON u.id=b.blocked_id WHERE b.user_id=? ORDER BY b.created_at DESC LIMIT 200',[$uid])->fetchAll()]);
    if($action==='notifications'){
        $offset=unify_social_number($body,'offset',10000);$filter=unify_text($body,'filter',20,false)?:'all';
        $types=['connections'=>['connection','connection-update'],'messages'=>['message','group-message','listing-message'],'activity'=>['post-reply','reply-reply','post-like','reply-like','activity-join','listing-request','listing-update']];
        if(!in_array($filter,['all','unread',...array_keys($types)],true))unify_fail(422,'Choose a valid notification filter.');
        $where='n.user_id=? AND NOT EXISTS(SELECT 1 FROM unify_blocks b WHERE (b.user_id=? AND b.blocked_id=n.actor_id) OR (b.blocked_id=? AND b.user_id=n.actor_id))';$params=[$uid,$uid,$uid];
        if($filter==='unread')$where.=' AND n.read_at=0';
        if(isset($types[$filter])){$where.=' AND n.kind IN ('.implode(',',array_fill(0,count($types[$filter]),'?')).')';array_push($params,...$types[$filter]);}
        $rows=unify_sql('SELECT n.id,n.kind,n.target_id,n.title,n.created_at,n.read_at,n.revision,n.actor_id,u.name AS actor,p.updated_at AS photo_version FROM unify_notifications n JOIN unify_users u ON u.id=n.actor_id LEFT JOIN unify_profile_photos p ON p.user_id=n.actor_id WHERE '.$where.' ORDER BY n.created_at DESC,n.id DESC LIMIT 31 OFFSET '.$offset,$params)->fetchAll();$more=count($rows)>30;if($more)array_pop($rows);
        $count=(int)unify_sql('SELECT COUNT(*) FROM unify_notifications n WHERE n.user_id=? AND n.read_at=0 AND NOT EXISTS(SELECT 1 FROM unify_blocks b WHERE (b.user_id=? AND b.blocked_id=n.actor_id) OR (b.blocked_id=? AND b.user_id=n.actor_id))',[$uid,$uid,$uid])->fetchColumn();
        $received=(int)unify_sql("SELECT COUNT(*) FROM unify_conversations c WHERE c.kind='direct' AND c.recipient_id=? AND c.state='pending' AND NOT EXISTS(SELECT 1 FROM unify_blocks b WHERE (b.user_id=? AND b.blocked_id=c.requester_id) OR (b.blocked_id=? AND b.user_id=c.requester_id))",[$uid,$uid,$uid])->fetchColumn();
        unify_json(['notifications'=>$rows,'unread'=>$count,'incoming_connections'=>$received,'has_more'=>$more]);
    }
    if($action==='notification-read'){
        if(($body['all']??false)===true)unify_sql('UPDATE unify_notifications SET read_at=? WHERE user_id=? AND read_at=0',[time(),$uid]);
        else{
            $id=unify_id($body);$sql='UPDATE unify_notifications SET read_at=? WHERE id=? AND user_id=?';$parameters=[time(),$id,$uid];
            if(isset($body['revision'])){$revision=unify_social_number($body,'revision');if(!$revision)unify_fail(422,'Invalid notification revision.');$sql.=' AND revision=?';$parameters[]=$revision;}
            unify_sql($sql,$parameters);
        }unify_json(['ok'=>true]);
    }
    if($action==='message-report'){
        $id=unify_id($body,'message_id');$reason=unify_text($body,'reason',500);$message=unify_sql('SELECT thread_id,user_id FROM unify_social_messages WHERE id=?',[$id])->fetch();if(!$message)unify_fail(404,'Message not found.');unify_social_thread($message['thread_id'],$uid);if($message['user_id']===$uid)unify_fail(422,'Choose a message from another person.');unify_limit('message-report',$uid,15);
        $insert=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'INSERT IGNORE':'INSERT OR IGNORE';unify_sql("$insert INTO unify_message_reports(id,reporter_id,message_id,reason,created_at) VALUES(?,?,?,?,?)",[bin2hex(random_bytes(16)),$uid,$id,$reason,time()]);unify_json(['ok'=>true]);
    }
    if(in_array($action,['message-reports','message-report-resolve'],true)){
        if(!unify_admin($user))unify_fail(403,'Administrator access required.');
        if($action==='message-report-resolve'){unify_sql('UPDATE unify_message_reports SET resolved_at=? WHERE id=?',[time(),unify_id($body)]);unify_json(['ok'=>true]);}
        unify_json(['reports'=>unify_sql('SELECT r.id,r.reason,r.created_at,r.resolved_at,m.body,m.user_id,u.name AS author,v.name AS reporter FROM unify_message_reports r JOIN unify_social_messages m ON m.id=r.message_id JOIN unify_users u ON u.id=m.user_id JOIN unify_users v ON v.id=r.reporter_id ORDER BY r.created_at DESC LIMIT 100')->fetchAll()]);
    }
}
