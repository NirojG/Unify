<?php
declare(strict_types=1);

// For hosts without GD: accept only the browser's bounded square JPEG and
// rebuild its marker stream without EXIF, XMP, ICC, comments or trailing data.
function unify_network_clean_jpeg(string $bytes): ?string {
    $size=strlen($bytes);if($size<4||$size>45000||substr($bytes,0,2)!=="\xFF\xD8")return null;
    $out="\xFF\xD8";$pos=2;$frame=false;$scan=false;
    while($pos<$size){
        if(ord($bytes[$pos])!==255)return null;
        while($pos<$size&&ord($bytes[$pos])===255)$pos++;
        if($pos>=$size)return null;$marker=ord($bytes[$pos++]);
        if($marker===0xD9)return $frame&&$scan&&$pos===$size?$out."\xFF\xD9":null;
        if($marker===0||$marker===0xD8||$marker===1||($marker>=0xD0&&$marker<=0xD7)||$pos+2>$size)return null;
        $length=unpack('n',substr($bytes,$pos,2))[1];if($length<2||$pos+$length>$size)return null;
        $segment=substr($bytes,$pos,$length);$pos+=$length;
        if(in_array($marker,[0xC0,0xC2],true)){
            if($frame||$length<11||ord($segment[2])!==8)return null;
            $height=unpack('n',substr($segment,3,2))[1];$width=unpack('n',substr($segment,5,2))[1];$components=ord($segment[7]);
            if($width!==256||$height!==256||!in_array($components,[1,3],true)||$length!==8+3*$components)return null;$frame=true;
        }elseif($marker>=0xC0&&$marker<=0xCF&&!in_array($marker,[0xC4],true))return null;
        if(($marker>=0xE0&&$marker<=0xEF)||$marker===0xFE)continue;
        if(!in_array($marker,[0xC0,0xC2,0xC4,0xDB,0xDD,0xDA],true))return null;
        $out.="\xFF".chr($marker).$segment;
        if($marker===0xDA){
            if(!$frame||$length<8)return null;$components=ord($segment[2]);
            if($components<1||$components>3||$length!==6+2*$components)return null;$scan=true;$start=$pos;
            while($pos<$size){
                if(ord($bytes[$pos])!==255){$pos++;continue;}
                if($pos+1>=$size)return null;$next=ord($bytes[$pos+1]);
                if($next===0||($next>=0xD0&&$next<=0xD7)){$pos+=2;continue;}break;
            }
            if($pos===$start)return null;$out.=substr($bytes,$start,$pos-$start);
        }
    }
    return null;
}

function unify_network_relationship(?array $row,string $uid): array {
    if(!$row)return ['id'=>'','state'=>'none','direction'=>'','can_connect'=>true,'can_message'=>false];
    $incoming=$row['recipient_id']===$uid;$state=$row['state'];
    $can=$state==='cancelled'||$state==='removed'||($state==='declined'&&($incoming||time()-(int)$row['updated_at']>=7*86400));
    return ['id'=>$row['id'],'state'=>$state,'direction'=>$incoming?'received':'sent','can_connect'=>$can,'can_message'=>$state==='accepted'];
}
function unify_network_settings(string $uid): array {
    $settings=unify_sql('SELECT discoverable,show_university,show_city,email_requests FROM unify_network_settings WHERE user_id=?',[$uid])->fetch();
    return $settings?array_map(fn($value)=>(bool)$value,$settings):['discoverable'=>true,'show_university'=>false,'show_city'=>false,'email_requests'=>true];
}
function unify_connection_email(string $sender,string $recipient,string $thread): void {
    try{
        // Claim delivery under the recipient lock. Repeated, crossed and resent
        // requests cannot trigger duplicate mail or evade recipient limits.
        $address=unify_social_atomic(function()use($sender,$recipient,$thread){
            $user=unify_sql('SELECT email,verified FROM unify_users WHERE id=?'.unify_social_lock(),[$recipient])->fetch();
            if(!$user||(int)$user['verified']!==1||!unify_network_settings($recipient)['email_requests']||unify_blocked($sender,$recipient))return null;
            if(!unify_sql("SELECT id FROM unify_conversations WHERE id=? AND requester_id=? AND recipient_id=? AND state='pending'",[$thread,$sender,$recipient])->fetchColumn())return null;
            $now=time();$last=(int)unify_sql('SELECT attempted_at FROM unify_connection_mail WHERE sender_id=? AND recipient_id=?',[$sender,$recipient])->fetchColumn();
            if($last>$now-86400)return null;
            $day=(int)unify_sql('SELECT COUNT(*) FROM unify_connection_mail WHERE recipient_id=? AND attempted_at>?',[$recipient,$now-86400])->fetchColumn();
            $hour=(int)unify_sql('SELECT COUNT(*) FROM unify_connection_mail WHERE recipient_id=? AND attempted_at>?',[$recipient,$now-3600])->fetchColumn();
            if($day>=20||$hour>=5)return null;
            $sql='INSERT INTO unify_connection_mail(sender_id,recipient_id,attempted_at) VALUES(?,?,?)';
            $sql.=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ON DUPLICATE KEY UPDATE attempted_at=VALUES(attempted_at)':' ON CONFLICT(sender_id,recipient_id) DO UPDATE SET attempted_at=excluded.attempted_at';
            unify_sql($sql,[$sender,$recipient,$now]);return $user['email'];
        });
        if(!$address||!unify_network_settings($recipient)['email_requests'])return;
        $base=rtrim(unify_config()['base_url'],'/');
        $message="Hello,\n\nYou have a new connection request on Unify.\n\nView request:\n".$base."/dashboard.html?connections=received#connections\n\nSign in to your Unify account to review it. You can accept or decline there.\n\nManage connection-request emails in My account > Email notifications:\n".$base."/dashboard.html#profile\n\nIf you no longer want these emails, turn off connection-request emails in your account.\nUnify\n";
        unify_mail_message($address,'You have a new connection request on Unify',$message);
    }catch(Throwable){error_log('Unify connection email delivery failed; in-app request is retained.');}
}
function unify_network_person(array $row,string $uid): array {
    $connection=empty($row['connection_id'])?null:['id'=>$row['connection_id'],'requester_id'=>$row['requester_id'],'recipient_id'=>$row['recipient_id'],'state'=>$row['connection_state'],'updated_at'=>$row['connection_updated']];
    return ['id'=>$row['id'],'name'=>$row['name'],'university'=>(int)($row['show_university']??0)?$row['university']:'','city'=>(int)($row['show_city']??0)?$row['city']:'','photo_version'=>(int)($row['photo_version']??0),'connection'=>[...unify_network_relationship($connection,$uid),'note'=>$row['request_note']??'']];
}
function unify_network_avatar(): never {
    if($_SERVER['REQUEST_METHOD']!=='GET')unify_fail(405,'GET required.');
    $user=unify_require_user();$uid=$user['id'];$target=$_GET['user_id']??'';
    if(!is_string($target)||!preg_match('/^[a-f0-9]{32}$/D',$target))unify_fail(422,'Invalid person.');
    if($uid!==$target){
        if(unify_blocked($uid,$target))unify_fail(404,'Photo unavailable.');
        $known=(bool)unify_sql("SELECT id FROM unify_conversations WHERE kind='direct' AND state IN ('pending','accepted') AND ((requester_id=? AND recipient_id=?) OR (requester_id=? AND recipient_id=?))",[$uid,$target,$target,$uid])->fetchColumn();
        if(!unify_network_settings($target)['discoverable']&&!$known)unify_fail(404,'Photo unavailable.');
    }
    $photo=unify_sql('SELECT content FROM unify_profile_photos WHERE user_id=?',[$target])->fetchColumn();
    if($photo===false)unify_fail(404,'Photo unavailable.');
    header('Content-Type: image/jpeg');header('Cache-Control: private, no-store');header('Content-Length: '.strlen($photo));echo $photo;exit;
}
function unify_network_dispatch(string $action,array $body): void {
    $actions=['people','connections','connection-start','connection-status','connection-cancel','connection-remove','network-settings','profile-photo-upload','profile-photo-delete'];
    if(!in_array($action,$actions,true))return;
    $user=unify_require_user();$uid=$user['id'];unify_limit('network-access',$uid,180,3600);
    if($action==='network-settings'){
        if(isset($body['settings'])){
            $values=$body['settings'];if(!is_array($values))unify_fail(422,'Invalid privacy settings.');
            foreach(['discoverable','show_university','show_city']as$key)if(!is_bool($values[$key]??null))unify_fail(422,'Invalid privacy setting.');
            if(isset($values['email_requests'])&&!is_bool($values['email_requests']))unify_fail(422,'Invalid email setting.');
            $email=$values['email_requests']??unify_network_settings($uid)['email_requests'];
            $sql='INSERT INTO unify_network_settings(user_id,discoverable,show_university,show_city,email_requests,updated_at) VALUES(?,?,?,?,?,?)';
            $sql.=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ON DUPLICATE KEY UPDATE discoverable=VALUES(discoverable),show_university=VALUES(show_university),show_city=VALUES(show_city),email_requests=VALUES(email_requests),updated_at=VALUES(updated_at)':' ON CONFLICT(user_id) DO UPDATE SET discoverable=excluded.discoverable,show_university=excluded.show_university,show_city=excluded.show_city,email_requests=excluded.email_requests,updated_at=excluded.updated_at';
            unify_sql($sql,[$uid,(int)$values['discoverable'],(int)$values['show_university'],(int)$values['show_city'],(int)$email,time()]);
        }
        unify_json(['settings'=>unify_network_settings($uid),'photo_version'=>(int)unify_sql('SELECT updated_at FROM unify_profile_photos WHERE user_id=?',[$uid])->fetchColumn(),'photo_supported'=>function_exists('getimagesizefromstring')]);
    }
    if($action==='profile-photo-upload'){
        unify_limit('profile-photo',$uid,15,150);
        $encoded=unify_text($body,'image',60000);$bytes=base64_decode($encoded,true);
        if($bytes===false||strlen($bytes)>45000)unify_fail(422,'Choose a smaller photo.');
        $info=@getimagesizefromstring($bytes);
        if(!$info||!in_array($info['mime']??'',['image/jpeg','image/png','image/webp'],true)||$info[0]>512||$info[1]>512||$info[0]<16||$info[1]<16)unify_fail(422,'Use a JPEG, PNG or WebP photo, resized to at most 512 pixels.');
        if(!function_exists('imagecreatefromstring')){
            $clean=unify_network_clean_jpeg($bytes);
            if($clean===null)unify_fail(422,'Choose a photo through your profile so it can be cropped to a square JPEG.');
        }else{
        $source=@imagecreatefromstring($bytes);if(!$source)unify_fail(422,'This photo could not be processed.');
        $output=imagecreatetruecolor(256,256);$white=imagecolorallocate($output,255,255,255);imagefill($output,0,0,$white);
        $side=min($info[0],$info[1]);imagecopyresampled($output,$source,0,0,(int)(($info[0]-$side)/2),(int)(($info[1]-$side)/2),256,256,$side,$side);
        ob_start();imagejpeg($output,null,82);$clean=ob_get_clean();imagedestroy($source);imagedestroy($output);
        }
        if(!is_string($clean)||strlen($clean)>60000)unify_fail(422,'This photo is too detailed. Try another one.');
        $version=(int)floor(microtime(true)*1000);$sql='INSERT INTO unify_profile_photos(user_id,content,updated_at) VALUES(?,?,?)';
        $sql.=unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ON DUPLICATE KEY UPDATE content=VALUES(content),updated_at=VALUES(updated_at)':' ON CONFLICT(user_id) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at';
        unify_sql($sql,[$uid,$clean,$version]);unify_json(['photo_version'=>$version]);
    }
    if($action==='profile-photo-delete'){unify_sql('DELETE FROM unify_profile_photos WHERE user_id=?',[$uid]);unify_json(['ok'=>true]);}
    if(in_array($action,['people','connections'],true)){
        $search=unify_text($body,'search',80,false);if($search!==''&&count(preg_split('//u',$search,-1,PREG_SPLIT_NO_EMPTY)?:[])<2)unify_fail(422,'Enter at least two characters, or browse all people.');$offset=unify_social_number($body,'offset',10000);$view=$action==='people'?'discover':($body['view']??'accepted');
        if(!in_array($view,['discover','accepted','received','sent'],true))unify_fail(422,'Choose a valid connections view.');
        $params=[$uid,$uid,$uid,$uid,$uid];
        $where="u.id<>? AND u.verified=1 AND NOT EXISTS(SELECT 1 FROM unify_blocks b WHERE (b.user_id=? AND b.blocked_id=u.id) OR (b.blocked_id=? AND b.user_id=u.id))";
        // Initial parameters belong to the relationship join; all directory fields respect sharing choices.
        if($view==='discover')$where.=' AND COALESCE(s.discoverable,1)=1';
        if($view==='accepted')$where.=" AND c.state='accepted'";
        if($view==='received'){$where.=" AND c.state='pending' AND c.recipient_id=?";$params[]=$uid;}
        if($view==='sent'){$where.=" AND c.state='pending' AND c.requester_id=?";$params[]=$uid;}
        if($search!==''){
            $term='%'.str_replace(['!','%','_'],['!!','!%','!_'],$search).'%';
            $where.=" AND (u.name LIKE ? ESCAPE '!' OR (s.show_university=1 AND u.university LIKE ? ESCAPE '!') OR (s.show_city=1 AND u.city LIKE ? ESCAPE '!'))";array_push($params,$term,$term,$term);
        }
        $rows=unify_sql("SELECT u.id,u.name,u.university,u.city,s.show_university,s.show_city,p.updated_at AS photo_version,c.id AS connection_id,c.state AS connection_state,c.requester_id,c.recipient_id,c.updated_at AS connection_updated,c.request_note FROM unify_users u LEFT JOIN unify_network_settings s ON s.user_id=u.id LEFT JOIN unify_profile_photos p ON p.user_id=u.id LEFT JOIN unify_conversations c ON c.kind='direct' AND ((c.requester_id=? AND c.recipient_id=u.id) OR (c.recipient_id=? AND c.requester_id=u.id)) WHERE $where ORDER BY u.name,u.id LIMIT 25 OFFSET ".$offset,$params)->fetchAll();
        $more=count($rows)>24;if($more)array_pop($rows);
        $received=(int)unify_sql("SELECT COUNT(*) FROM unify_conversations c WHERE c.kind='direct' AND c.recipient_id=? AND c.state='pending' AND NOT EXISTS(SELECT 1 FROM unify_blocks b WHERE (b.user_id=? AND b.blocked_id=c.requester_id) OR (b.blocked_id=? AND b.user_id=c.requester_id))",[$uid,$uid,$uid])->fetchColumn();
        unify_json(['people'=>array_map(fn($row)=>unify_network_person($row,$uid),$rows),'has_more'=>$more,'received'=>$received]);
    }
    if($action==='connection-status'){
        $target=unify_id($body,'user_id');
        if($uid===$target)unify_fail(422,'Choose another person.');
        $person=unify_sql('SELECT id,name FROM unify_users WHERE id=? AND verified=1',[$target])->fetch();
        if(!$person||unify_blocked($uid,$target))unify_fail(404,'This person is unavailable for connections.');
        $row=unify_sql("SELECT * FROM unify_conversations WHERE kind='direct' AND ((requester_id=? AND recipient_id=?) OR (requester_id=? AND recipient_id=?))",[$uid,$target,$target,$uid])->fetch();
        if(!unify_network_settings($target)['discoverable']&&(!$row||!in_array($row['state'],['accepted','pending'],true)))unify_fail(404,'This person is unavailable for new connections.');
        unify_json(['person'=>$person,'connection'=>unify_network_relationship($row?:null,$uid)]);
    }
    if($action==='connection-start'){
        $target=unify_id($body,'user_id');$note=unify_text($body,'message',2000,false);if($uid===$target)unify_fail(422,'Choose another person.');unify_limit('connection-start',$uid,10,100);
        $result=unify_social_atomic(function()use($uid,$target,$note){
            unify_sql('SELECT id FROM unify_users WHERE id IN (?,?) ORDER BY id'.unify_social_lock(),[$uid,$target])->fetchAll();
            if(!unify_sql('SELECT id FROM unify_users WHERE id=? AND verified=1',[$target])->fetchColumn()||unify_blocked($uid,$target))unify_fail(404,'This person is unavailable for connections.');
            $pair=[$uid,$target];sort($pair);$key=implode(':',$pair);$row=unify_sql('SELECT * FROM unify_conversations WHERE pair_key=?'.unify_social_lock(),[$key])->fetch();
            if($row&&in_array($row['state'],['accepted','pending'],true))return ['id'=>$row['id'],'state'=>$row['state'],'created'=>false];
            if(!unify_network_settings($target)['discoverable'])unify_fail(404,'This person is unavailable for new connections.');
            if($row&&!unify_network_relationship($row,$uid)['can_connect'])unify_fail(409,'This request was declined. Please wait seven days before requesting again.');
            $id=$row['id']??bin2hex(random_bytes(16));
            if($row)unify_sql("UPDATE unify_conversations SET requester_id=?,recipient_id=?,state='pending',request_note=?,updated_at=? WHERE id=?",[$uid,$target,$note,time(),$id]);
            else unify_sql("INSERT INTO unify_conversations(id,kind,pair_key,requester_id,recipient_id,state,request_note,created_at,updated_at) VALUES(?,'direct',?,?,?,'pending',?,?,?)",[$id,$key,$uid,$target,$note,time(),time()]);
            // An optional note is the only message allowed before acceptance.
            if($note!=='')unify_social_append(['id'=>$id,'kind'=>'direct','requester_id'=>$uid,'recipient_id'=>$target,'state'=>'pending'],$uid,$note);
            else unify_notify($target,$uid,'connection',$id,'New connection request');
            return ['id'=>$id,'state'=>'pending','created'=>true];
        });
        if($result['created'])unify_connection_email($uid,$target,$result['id']);
        unify_json($result);
    }
    if(in_array($action,['connection-cancel','connection-remove'],true)){
        $id=unify_id($body);
        unify_social_atomic(function()use($id,$uid,$action){
            $thread=unify_social_thread($id,$uid,true);if($thread['kind']!=='direct')unify_fail(422,'Choose a personal connection.');
            if($action==='connection-cancel'&&($thread['state']!=='pending'||$thread['requester_id']!==$uid))unify_fail(403,'Only the sender can withdraw a pending request.');
            if($action==='connection-remove'&&$thread['state']!=='accepted')unify_fail(409,'This connection is no longer active.');
            unify_sql('UPDATE unify_conversations SET state=?,updated_at=? WHERE id=?',[$action==='connection-cancel'?'cancelled':'removed',time(),$id]);
            unify_sql("UPDATE unify_notifications SET read_at=? WHERE target_id=? AND kind='connection'",[time(),$id]);
        });unify_json(['ok'=>true]);
    }
}
