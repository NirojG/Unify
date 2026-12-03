<?php
declare(strict_types=1);

function unify_chat_id(array $body): string {
    $id=unify_text($body,'thread_id',32);
    if(!preg_match('/^[a-f0-9]{32}$/D',$id))unify_fail(422,'Invalid conversation.');
    return $id;
}
function unify_chat_thread(string $id,string $user): array {
    $thread=unify_sql('SELECT id,title,created_at,updated_at,busy_until FROM unify_ai_threads WHERE id=? AND user_id=?',[$id,$user])->fetch();
    if(!$thread)unify_fail(404,'Conversation not found.');
    return $thread;
}
function unify_chat_dispatch(string $action,array $body): void {
    if(!in_array($action,['chat-list','chat-load'],true))return;
    $user=unify_require_user();unify_limit('chat-history',$user['id'],120);
    if($action==='chat-list'){
        $offset=filter_var($body['offset']??0,FILTER_VALIDATE_INT);
        if($offset===false||$offset<0||$offset>1000)unify_fail(422,'Invalid history page.');
        $search=unify_text($body,'search',120,false);$where='user_id=?';$parameters=[$user['id']];
        if($search!==''){$where.=" AND title LIKE ? ESCAPE '!'";$parameters[]='%'.str_replace(['!','%','_'],['!!','!%','!_'],$search).'%';}
        $rows=unify_sql('SELECT id,title,updated_at FROM unify_ai_threads WHERE '.$where.' ORDER BY updated_at DESC,id DESC LIMIT 21 OFFSET '.(int)$offset,$parameters)->fetchAll();
        unify_json(['threads'=>array_slice($rows,0,20),'has_more'=>count($rows)>20]);
    }
    $id=unify_chat_id($body);$thread=unify_chat_thread($id,$user['id']);
    $rows=unify_sql('SELECT sender,body,metadata FROM unify_ai_messages WHERE thread_id=? ORDER BY sequence_no',[$id])->fetchAll();
    $messages=array_map(fn($row)=>['sender'=>$row['sender'],'text'=>$row['body'],...json_decode($row['metadata'],true,16,JSON_THROW_ON_ERROR)],$rows);
    unify_json(['thread'=>$thread,'messages'=>$messages]);
}
function unify_chat(array $body): array {
    $message=unify_text($body,'message',4000);$user=unify_current();
    if(!$user){if(!empty($body['thread_id']))unify_fail(401,'Please sign in to open saved conversations.');return unify_assistant($body);}
    $id=empty($body['thread_id'])?'':unify_chat_id($body);$locked=false;
    if($id){
        unify_chat_thread($id,$user['id']);
        $locked=unify_sql('UPDATE unify_ai_threads SET busy_until=? WHERE id=? AND user_id=? AND busy_until<?',[time()+90,$id,$user['id'],time()])->rowCount()===1;
        if(!$locked)unify_fail(409,'This conversation is busy. Please wait and reopen it.');
    }
    try{
        $rows=$id?unify_sql('SELECT sender,body FROM unify_ai_messages WHERE thread_id=? ORDER BY sequence_no',[$id])->fetchAll():[];
        if(count($rows)>=200)unify_fail(422,'This conversation is full. Start a new chat to continue.');
        if(!$id&&(int)unify_sql('SELECT COUNT(*) FROM unify_ai_threads WHERE user_id=?',[$user['id']])->fetchColumn()>=1000)unify_fail(422,'Your saved conversation limit has been reached.');
        // Signed-in requests use only the owner's stored context, never client-supplied history.
        $body['history']=array_map(fn($row)=>['sender'=>$row['sender'],'text'=>implode('',array_slice(preg_split('//u',$row['body'],-1,PREG_SPLIT_NO_EMPTY)?:[],0,1000))],array_slice($rows,-6));
        $answer=unify_assistant($body);
        $db=unify_db();$db->beginTransaction();
        try{
            if(!$id){$id=bin2hex(random_bytes(16));$title=implode('',array_slice(preg_split('//u',$message,-1,PREG_SPLIT_NO_EMPTY)?:[],0,60));unify_sql('INSERT INTO unify_ai_threads(id,user_id,title,created_at,updated_at) VALUES(?,?,?,?,?)',[$id,$user['id'],$title,time(),time()]);}
            $sequence=count($rows);
            unify_sql('INSERT INTO unify_ai_messages(thread_id,sequence_no,sender,body,metadata,created_at) VALUES(?,?,?,?,?,?)',[$id,$sequence+1,'user',$message,'{}',time()]);
            $metadata=array_intersect_key($answer,array_flip(['sources','suggested_actions','category','data_mode','connected']));
            unify_sql('INSERT INTO unify_ai_messages(thread_id,sequence_no,sender,body,metadata,created_at) VALUES(?,?,?,?,?,?)',[$id,$sequence+2,'assistant',$answer['reply'],json_encode($metadata,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),time()]);
            unify_sql('UPDATE unify_ai_threads SET updated_at=?,busy_until=0 WHERE id=? AND user_id=?',[time(),$id,$user['id']]);
            $db->commit();
        }catch(Throwable $error){if($db->inTransaction())$db->rollBack();throw $error;}
        return [...$answer,'thread_id'=>$id,'saved'=>true];
    }catch(Throwable $error){if(!$error instanceof UnifyError){$trace=array_map(fn($frame)=>basename($frame['file']??'unknown').':'.($frame['line']??0),array_slice($error->getTrace(),0,4));error_log('Unify chat internal failure: '.get_class($error).' code '.$error->getCode().' driver '.($error instanceof PDOException?($error->errorInfo[1]??0):0).' trace '.implode(',',$trace));}throw $error;}
    finally{if($locked)unify_sql('UPDATE unify_ai_threads SET busy_until=0 WHERE id=? AND user_id=?',[$id,$user['id']]);}
}
