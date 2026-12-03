<?php
declare(strict_types=1);

const UNIFY_KINDS = ['housing','market','forum','activities','freecycle','rentals','gigs'];
function unify_admin(array $user): bool { return in_array($user['email'],unify_config()['admin_emails']??[],true); }
function unify_id(array $body, string $key='id'): string {
    $id=unify_text($body,$key,32);if(!preg_match('/^[a-f0-9]{32}$/D',$id))unify_fail(422,'Invalid item.');return $id;
}
function unify_post(string $id, bool $active=true): array {
    $post=unify_sql('SELECT * FROM unify_posts WHERE id=?',[$id])->fetch();
    if(!$post||($active&&$post['state']!=='active'))unify_fail(404,'This post is no longer available.');return $post;
}
function unify_post_fields(array $body): array {
    $kind=unify_text($body,'kind',16);if(!in_array($kind,UNIFY_KINDS,true))unify_fail(422,'Choose a valid service.');
    $title=unify_text($body,'title',120);$text=unify_text($body,'body',6000);$city=unify_text($body,'city',80,false);
    $price=$body['price_cents']??0;if(!is_int($price)||$price<0||$price>100000000)unify_fail(422,'Enter a valid price.');
    if(in_array($kind,['freecycle','forum','activities'],true))$price=0;
    $event='';if($kind==='activities'){
        $event=unify_text($body,'event_at',20);$date=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i',$event,new DateTimeZone('Europe/Helsinki'));
        if(!$date||$date->format('Y-m-d\TH:i')!==$event||$date->getTimestamp()<time()||$date->getTimestamp()>time()+366*86400)unify_fail(422,'Choose a future activity date within one year.');
    }
    return [$kind,$title,$text,$city,$price,$event];
}
function unify_date(string $value): bool {
    $date=DateTimeImmutable::createFromFormat('!Y-m-d',$value);return $date&&$date->format('Y-m-d')===$value;
}
function unify_community_dispatch(string $action, array $body): void {
    $user=unify_current();$uid=$user['id']??'';
    if($action==='post'){
        $id=unify_id($body);unify_post($id);
        $post=unify_sql("SELECT p.*,u.name AS author, EXISTS(SELECT 1 FROM unify_saves s WHERE s.post_id=p.id AND s.user_id=?) AS saved, EXISTS(SELECT 1 FROM unify_rsvps r WHERE r.post_id=p.id AND r.user_id=?) AS joined, COALESCE((SELECT SUM(v.value) FROM unify_post_votes v WHERE v.post_id=p.id),0) AS score, COALESCE((SELECT v.value FROM unify_post_votes v WHERE v.post_id=p.id AND v.user_id=?),0) AS my_vote FROM unify_posts p JOIN unify_users u ON u.id=p.owner_id WHERE p.id=?",[$uid,$uid,$uid,$id])->fetch();
        unify_json(['post'=>$post]);
    }
    if($action==='posts'){
        $kind=unify_text($body,'kind',16,false);$search=unify_text($body,'search',120,false);$city=unify_text($body,'city',80,false);$view=unify_text($body,'view',16,false);
        $offset=$body['offset']??0;if(!is_int($offset)||$offset<0||$offset>10000)unify_fail(422,'Invalid page.');
        $where="p.state='active'";$params=[$uid,$uid,$uid];
        if($view==='mine'){unify_require_user();$where="p.owner_id=? AND p.state NOT IN ('hidden','deleted')";$params[]=$uid;}
        if($view==='saved'){unify_require_user();$where.=' AND EXISTS(SELECT 1 FROM unify_saves ss WHERE ss.post_id=p.id AND ss.user_id=?)';$params[]=$uid;}
        if($kind!==''){if(!in_array($kind,UNIFY_KINDS,true))unify_fail(422,'Invalid service.');$where.=' AND p.kind=?';$params[]=$kind;}
        if($search!==''){$where.=' AND (LOWER(p.title) LIKE ? OR LOWER(p.body) LIKE ?)';$query='%'.strtolower(str_replace(['%','_'],['',''],$search)).'%';array_push($params,$query,$query);}
        if($city!==''){$where.=' AND LOWER(p.city)=?';$params[]=strtolower($city);}
        $sort=unify_text($body,'sort',16,false);$order=$sort==='top'?'score DESC,p.created_at DESC,p.id DESC':'p.created_at DESC,p.id DESC';
        $rows=unify_sql("SELECT p.*,u.name AS author, EXISTS(SELECT 1 FROM unify_saves s WHERE s.post_id=p.id AND s.user_id=?) AS saved, EXISTS(SELECT 1 FROM unify_rsvps r WHERE r.post_id=p.id AND r.user_id=?) AS joined, COALESCE((SELECT SUM(v.value) FROM unify_post_votes v WHERE v.post_id=p.id),0) AS score, COALESCE((SELECT v.value FROM unify_post_votes v WHERE v.post_id=p.id AND v.user_id=?),0) AS my_vote, (SELECT COUNT(*) FROM unify_rsvps r WHERE r.post_id=p.id) AS attendees, (SELECT COUNT(*) FROM unify_comments c WHERE c.post_id=p.id AND c.deleted=0) AS replies FROM unify_posts p JOIN unify_users u ON u.id=p.owner_id WHERE $where ORDER BY $order LIMIT 25 OFFSET ".(int)$offset,$params)->fetchAll();
        $more=count($rows)>24;if($more)array_pop($rows);unify_json(['posts'=>$rows,'has_more'=>$more]);
    }
    if($action==='post-details'){
        $post=unify_post(unify_id($body),false);if($post['state']!=='active'&&!($post['state']==='closed'&&$post['owner_id']===$uid))unify_fail(404,'This post is no longer available.');
        $offset=$body['offset']??0;if(!is_int($offset)||$offset<0||$offset>10000)unify_fail(422,'Invalid reply page.');
        $comments=unify_sql('SELECT c.id,c.body,c.created_at,c.updated_at,c.user_id,c.parent_id,c.deleted,u.name AS author, COALESCE((SELECT SUM(v.value) FROM unify_comment_votes v WHERE v.comment_id=c.id),0) AS score, COALESCE((SELECT v.value FROM unify_comment_votes v WHERE v.comment_id=c.id AND v.user_id=?),0) AS my_vote FROM unify_comments c JOIN unify_users u ON u.id=c.user_id WHERE c.post_id=? ORDER BY c.created_at,c.id LIMIT 101 OFFSET '.(int)$offset,[$uid,$post['id']])->fetchAll();
        $more=count($comments)>100;if($more)array_pop($comments);foreach($comments as&$comment)if((int)$comment['deleted']){$comment['body']='[Reply removed]';$comment['author']='';}
        unify_json(['comments'=>$comments,'has_more'=>$more]);
    }
    $user=unify_require_user();$uid=$user['id'];
    if(in_array($action,['post-vote','comment-vote'],true)){
        $id=unify_id($body);$value=$body['value']??null;if(!is_int($value)||!in_array($value,[-1,0,1],true))unify_fail(422,'Invalid vote.');
        if($action==='post-vote'){$post=unify_post($id);if($post['kind']!=='forum'&&$value===-1)unify_fail(422,'This post supports likes only.');$table='unify_post_votes';$column='post_id';}
        else{$comment=unify_sql('SELECT post_id,deleted FROM unify_comments WHERE id=?',[$id])->fetch();if(!$comment||(int)$comment['deleted'])unify_fail(404,'Reply not found.');unify_post($comment['post_id']);$table='unify_comment_votes';$column='comment_id';}
        unify_limit('vote',$uid,180);
        $previous=(int)unify_sql("SELECT value FROM $table WHERE $column=? AND user_id=?",[$id,$uid])->fetchColumn();
        if($value===0)unify_sql("DELETE FROM $table WHERE $column=? AND user_id=?",[$id,$uid]);
        else{$query=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?"INSERT INTO $table($column,user_id,value) VALUES(?,?,?) ON DUPLICATE KEY UPDATE value=VALUES(value)":"INSERT INTO $table($column,user_id,value) VALUES(?,?,?) ON CONFLICT($column,user_id) DO UPDATE SET value=excluded.value";unify_sql($query,[$id,$uid,$value]);}
        if($value===1&&$previous!==1&&function_exists('unify_notify')){
            if($action==='post-vote')unify_notify($post['owner_id'],$uid,'post-like',$id,$post['kind']==='forum'?'Your post received an upvote':'Your post received a like');
            else{$reply=unify_sql('SELECT user_id,post_id FROM unify_comments WHERE id=?',[$id])->fetch();unify_notify($reply['user_id'],$uid,'reply-like',$reply['post_id'],'Your reply received an upvote');}
        }
        unify_json(['score'=>(int)unify_sql("SELECT COALESCE(SUM(value),0) FROM $table WHERE $column=?",[$id])->fetchColumn(),'my_vote'=>$value]);
    }
    if(in_array($action,['post-create','post-edit'],true)){
        unify_limit('publish',$uid,20);$fields=unify_post_fields($body);
        if($action==='post-edit'){
            $id=unify_id($body);$post=unify_post($id);if($post['owner_id']!==$uid)unify_fail(403,'Only the author can edit this post.');
            if($post['kind']!==$fields[0])unify_fail(422,'A post cannot change services.');
            if($post['kind']==='rentals'&&(int)$post['price_cents']!==$fields[4]&&unify_sql("SELECT id FROM unify_requests WHERE post_id=? AND state IN ('pending','accepted') LIMIT 1",[$id])->fetch())unify_fail(409,'Close existing requests before changing the rental price.');
            unify_sql("UPDATE unify_posts SET kind=?,title=?,body=?,city=?,price_cents=?,event_at=?,updated_at=? WHERE id=? AND owner_id=? AND state='active'",[...$fields,time(),$id,$uid]);
        }else{
            $id=bin2hex(random_bytes(16));unify_sql('INSERT INTO unify_posts(id,owner_id,kind,title,body,city,price_cents,event_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)',[$id,$uid,...$fields,time(),time()]);
        }unify_json(['id'=>$id]);
    }
    if($action==='post-delete'){
        $id=unify_id($body);unify_limit('post-delete',$uid,40);$db=unify_db();$db->beginTransaction();
        try{
            // Serialize deletion with incoming contact/rental requests.
            $lock=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' FOR UPDATE':'';
            $post=unify_sql('SELECT owner_id,state FROM unify_posts WHERE id=?'.$lock,[$id])->fetch();
            if(!$post)unify_fail(404,'This post is no longer available.');
            if($post['owner_id']!==$uid)unify_fail(403,'Only the author can delete this post.');
            unify_sql("UPDATE unify_posts SET state='deleted',title='[Deleted post]',body='',city='',price_cents=0,event_at='',updated_at=? WHERE id=? AND owner_id=?",[time(),$id,$uid]);
            foreach(['unify_saves','unify_rsvps','unify_post_votes']as$table)unify_sql("DELETE FROM $table WHERE post_id=?",[$id]);
            unify_sql("UPDATE unify_requests SET state='cancelled' WHERE post_id=? AND state IN ('pending','accepted')",[$id]);
            $db->commit();
        }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
        unify_json(['ok'=>true]);
    }
    if($action==='post-close'){
        $id=unify_id($body);$post=unify_post($id);if($post['owner_id']!==$uid)unify_fail(403,'Only the author can close this post.');
        unify_sql("UPDATE unify_posts SET state='closed',updated_at=? WHERE id=? AND owner_id=? AND state='active'",[time(),$id,$uid]);unify_json(['ok'=>true]);
    }
    if(in_array($action,['save','rsvp'],true)){
        $id=unify_id($body);$post=unify_post($id);$enabled=$body['enabled']??null;if(!is_bool($enabled))unify_fail(422,'Invalid selection.');
        if($action==='rsvp'&&($post['kind']!=='activities'||$post['event_at']<=(new DateTimeImmutable('now',new DateTimeZone('Europe/Helsinki')))->format('Y-m-d\TH:i')))unify_fail(422,'This activity is not open for joining.');
        unify_limit('toggle',$uid,120);$table=$action==='save'?'unify_saves':'unify_rsvps';
        $wasJoined=$action==='rsvp'&&(bool)unify_sql('SELECT user_id FROM unify_rsvps WHERE post_id=? AND user_id=?',[$id,$uid])->fetchColumn();
        if($enabled){$insert=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'INSERT IGNORE':'INSERT OR IGNORE';unify_sql("$insert INTO $table(post_id,user_id) VALUES(?,?)",[$id,$uid]);if($action==='rsvp'&&!$wasJoined&&function_exists('unify_notify'))unify_notify($post['owner_id'],$uid,'activity-join',$id,'Someone joined your activity');}
        else unify_sql("DELETE FROM $table WHERE post_id=? AND user_id=?",[$id,$uid]);unify_json(['ok'=>true]);
    }
    if($action==='comment'){
        $id=unify_id($body);$post=unify_post($id);$text=unify_text($body,'body',2000);unify_limit('comment',$uid,40);$parent=unify_text($body,'parent_id',32,false);
        if($parent!==''){
            if(!preg_match('/^[a-f0-9]{32}$/D',$parent))unify_fail(422,'Invalid reply target.');$next=$parent;$depth=0;
            while($next!==''){$row=unify_sql('SELECT post_id,parent_id,deleted FROM unify_comments WHERE id=?',[$next])->fetch();if(!$row||$row['post_id']!==$id||($depth===0&&(int)$row['deleted']))unify_fail(422,'This reply target is not available.');$next=$row['parent_id'];$depth++;if($depth>=5)unify_fail(422,'This thread is five levels deep. Add a new top-level reply instead.');}
        }
        $new=bin2hex(random_bytes(16));unify_sql('INSERT INTO unify_comments(id,post_id,user_id,body,created_at,parent_id) VALUES(?,?,?,?,?,?)',[$new,$id,$uid,$text,time(),$parent]);
        if(function_exists('unify_notify')){unify_notify($post['owner_id'],$uid,'post-reply',$id,'New reply to your post');if($parent!==''){$author=unify_sql('SELECT user_id FROM unify_comments WHERE id=?',[$parent])->fetchColumn();if($author&&$author!==$post['owner_id'])unify_notify($author,$uid,'reply-reply',$id,'Someone replied to your comment');}}
        unify_json(['id'=>$new]);
    }
    if($action==='comment-edit'){
        $id=unify_id($body);$text=unify_text($body,'body',2000);$comment=unify_sql('SELECT * FROM unify_comments WHERE id=?',[$id])->fetch();if(!$comment||(int)$comment['deleted'])unify_fail(404,'Reply not found.');if($comment['user_id']!==$uid)unify_fail(403,'Only the author can edit this reply.');unify_post($comment['post_id']);unify_limit('comment-edit',$uid,60);
        unify_sql('UPDATE unify_comments SET body=?,updated_at=? WHERE id=? AND user_id=?',[$text,time(),$id,$uid]);unify_json(['ok'=>true]);
    }
    if($action==='comment-delete'){
        $id=unify_id($body);$comment=unify_sql('SELECT * FROM unify_comments WHERE id=?',[$id])->fetch();if(!$comment)unify_fail(404,'Reply not found.');
        if($comment['user_id']!==$uid&&!unify_admin($user))unify_fail(403,'Only the author can remove this reply.');
        unify_sql("UPDATE unify_comments SET body='',deleted=1,updated_at=? WHERE id=?",[time(),$id]);unify_json(['ok'=>true]);
    }
    if($action==='request'){
        $id=unify_id($body);$text=unify_text($body,'message',1500);unify_limit('request',$uid,20);$db=unify_db();$db->beginTransaction();
        try{
            // Serialize requests on this listing so repeat submissions cannot race.
            $lock=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' FOR UPDATE':'';
            $post=unify_sql('SELECT * FROM unify_posts WHERE id=?'.$lock,[$id])->fetch();
            if(!$post||$post['state']!=='active')unify_fail(404,'This post is no longer available.');
            if(function_exists('unify_blocked')&&unify_blocked($uid,$post['owner_id']))unify_fail(403,'This person is unavailable for contact.');
            if($post['owner_id']===$uid||!in_array($post['kind'],['housing','market','freecycle','rentals','gigs'],true))unify_fail(422,'Requests are not available for this post.');
            $start='';$end='';if($post['kind']==='rentals'){
                $start=unify_text($body,'start_date',10);$end=unify_text($body,'end_date',10);$today=(new DateTimeImmutable('now',new DateTimeZone('Europe/Helsinki')))->format('Y-m-d');
                if(!unify_date($start)||!unify_date($end)||$start<$today||$end<$start||strtotime($end)-strtotime($start)>30*86400)unify_fail(422,'Choose valid rental dates, up to 30 days.');
                if(unify_sql("SELECT id FROM unify_requests WHERE post_id=? AND state='accepted' AND start_date<=? AND end_date>=? LIMIT 1",[$id,$end,$start])->fetch())unify_fail(409,'These rental dates are already reserved.');
            }
            if(unify_sql("SELECT id FROM unify_requests WHERE post_id=? AND user_id=? AND state IN ('pending','accepted') LIMIT 1",[$id,$uid])->fetch())unify_fail(409,'You already have an open request for this listing.');
            unify_sql('INSERT INTO unify_requests(id,post_id,user_id,message,start_date,end_date,created_at) VALUES(?,?,?,?,?,?,?)',[bin2hex(random_bytes(16)),$id,$uid,$text,$start,$end,time()]);if(function_exists('unify_notify'))unify_notify($post['owner_id'],$uid,'listing-request',$id,'New request for your listing');$db->commit();
        }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}unify_json(['ok'=>true]);
    }
    if($action==='requests'){
        $rows=unify_sql("SELECT r.*,p.title,p.kind,p.owner_id,u.name AS requester,o.name AS owner FROM unify_requests r JOIN unify_posts p ON p.id=r.post_id JOIN unify_users u ON u.id=r.user_id JOIN unify_users o ON o.id=p.owner_id WHERE (p.owner_id=? OR r.user_id=?) AND p.state<>'hidden' ORDER BY r.created_at DESC,r.id DESC LIMIT 100",[$uid,$uid])->fetchAll();unify_json(['requests'=>$rows]);
    }
    if($action==='request-reply'){
        $id=unify_id($body);$decision=unify_text($body,'state',16);if(!in_array($decision,['accepted','declined','cancelled'],true))unify_fail(422,'Invalid decision.');
        $db=unify_db();$db->beginTransaction();try{
            $row=unify_sql('SELECT * FROM unify_requests WHERE id=?',[$id])->fetch();if(!$row)unify_fail(404,'Request not found.');
            $lock=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' FOR UPDATE':'';$post=unify_sql('SELECT * FROM unify_posts WHERE id=?'.$lock,[$row['post_id']])->fetch();
            $row=unify_sql('SELECT * FROM unify_requests WHERE id=?'.$lock,[$id])->fetch();
            if($decision==='cancelled'){
                if($row['user_id']!==$uid||!in_array($row['state'],['pending','accepted'],true))unify_fail(403,'You cannot cancel this request.');
            }else{
                if($post['owner_id']!==$uid||$row['state']!=='pending'||$post['state']!=='active')unify_fail(403,'This request cannot be changed.');
                if($decision==='accepted'&&$post['kind']==='rentals'&&unify_sql("SELECT id FROM unify_requests WHERE post_id=? AND state='accepted' AND start_date<=? AND end_date>=? LIMIT 1",[$post['id'],$row['end_date'],$row['start_date']])->fetch())unify_fail(409,'Another accepted rental overlaps these dates.');
            }
            unify_sql('UPDATE unify_requests SET state=? WHERE id=?',[$decision,$id]);if(function_exists('unify_notify'))unify_notify($decision==='cancelled'?$post['owner_id']:$row['user_id'],$uid,'listing-update',$row['post_id'],'Listing request '.$decision);$db->commit();
        }catch(Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}unify_json(['ok'=>true]);
    }
    if($action==='report'){
        $id=unify_id($body);unify_post($id);$reason=unify_text($body,'reason',500);unify_limit('report',$uid,15);
        $insert=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?'INSERT IGNORE':'INSERT OR IGNORE';unify_sql("$insert INTO unify_reports(post_id,user_id,reason,created_at) VALUES(?,?,?,?)",[$id,$uid,$reason,time()]);unify_json(['ok'=>true]);
    }
    if(in_array($action,['request-thread','request-message'],true)){
        $id=unify_id($body);$request=unify_sql('SELECT r.*,p.owner_id,p.state AS post_state FROM unify_requests r JOIN unify_posts p ON p.id=r.post_id WHERE r.id=?',[$id])->fetch();
        if(!$request||!in_array($uid,[$request['user_id'],$request['owner_id']],true))unify_fail(404,'Conversation not found.');
        if($action==='request-message'){
            if(function_exists('unify_blocked')&&unify_blocked($request['owner_id'],$request['user_id']))unify_fail(403,'Messaging is unavailable for this request.');
            if(in_array($request['post_state'],['hidden','deleted'],true)||!in_array($request['state'],['pending','accepted'],true))unify_fail(409,'This request is no longer open for messages.');
            unify_limit('private-message',$uid,60);$text=unify_text($body,'body',2000);
            unify_sql('INSERT INTO unify_request_messages(id,request_id,user_id,body,created_at) VALUES(?,?,?,?,?)',[bin2hex(random_bytes(16)),$id,$uid,$text,time()]);
            if(function_exists('unify_notify'))unify_notify($uid===$request['owner_id']?$request['user_id']:$request['owner_id'],$uid,'listing-message',$id,'New message about your listing request');
        }
        if(function_exists('unify_notify'))unify_sql("UPDATE unify_notifications SET read_at=? WHERE user_id=? AND target_id=? AND kind='listing-message'",[time(),$uid,$id]);
        $messages=unify_sql('SELECT m.id,m.body,m.created_at,u.name AS author FROM unify_request_messages m JOIN unify_users u ON u.id=m.user_id WHERE m.request_id=? ORDER BY m.created_at,m.id LIMIT 200',[$id])->fetchAll();
        unify_json(['messages'=>$messages,'open'=>(!function_exists('unify_blocked')||!unify_blocked($request['owner_id'],$request['user_id']))&&!in_array($request['post_state'],['hidden','deleted'],true)&&in_array($request['state'],['pending','accepted'],true)]);
    }
    if($action==='reports'){
        if(!unify_admin($user))unify_fail(403,'Administrator access required.');
        unify_json(['reports'=>unify_sql("SELECT r.post_id,r.reason,r.created_at,p.title,p.state FROM unify_reports r JOIN unify_posts p ON p.id=r.post_id ORDER BY r.created_at DESC LIMIT 100")->fetchAll()]);
    }
    if($action==='moderate'){
        if(!unify_admin($user))unify_fail(403,'Administrator access required.');$id=unify_id($body);unify_post($id,false);
        unify_sql("UPDATE unify_posts SET state='hidden',updated_at=? WHERE id=?",[time(),$id]);unify_json(['ok'=>true]);
    }
}
