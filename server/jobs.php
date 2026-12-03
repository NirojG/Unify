<?php
declare(strict_types=1);

function unify_jobs_feed(): array {
    $file=unify_config()['jobs_config']??'';if(!$file||!is_file($file))unify_fail(503,'The jobs database is not connected yet.');
    $config=require $file;$db=new PDO($config['dsn'],$config['db_user']??'',$config['db_password']??'',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    $query=function(string $sql,array $parameters=[])use($db){$s=$db->prepare($sql);$s->execute($parameters);return $s;};
    $run=$query('SELECT r.* FROM unify_current c JOIN unify_runs r ON r.run_id=c.run_id WHERE c.singleton_id=1')->fetch();
    $today=(new DateTimeImmutable('now',new DateTimeZone('Europe/Helsinki')))->format('Y-m-d');$rows=[];
    if($run)$rows=$query("SELECT j.payload,s.first_seen FROM unify_jobs j JOIN unify_seen s ON s.job_id=j.job_id WHERE j.run_id=? AND j.status IN ('match','review') AND (j.expires IS NULL OR j.expires>=?) ORDER BY s.first_seen DESC,j.job_id LIMIT 25000",[$run['run_id'],$today])->fetchAll();
    $quick=$query("SELECT q.payload,s.first_seen FROM unify_quick_jobs q JOIN unify_seen s ON s.job_id=q.job_id WHERE q.generated_at>? AND q.generated_at>=? AND (q.expires IS NULL OR q.expires>=?) AND NOT EXISTS(SELECT 1 FROM unify_jobs j WHERE j.run_id=? AND j.job_id=q.job_id) ORDER BY q.generated_at DESC,q.job_id LIMIT 5000",[$run['generated_at']??'1970-01-01 00:00:00',gmdate('Y-m-d H:i:s',time()-30*86400),$today,$run['run_id']??''])->fetchAll();
    $jobs=[];$seen=[];
    foreach([...$rows,...$quick]as$row){
        $job=json_decode($row['payload'],true,32,JSON_THROW_ON_ERROR);if(!is_array($job))continue;
        $id=$job['id']??'';$url=$job['url']??'';
        if(!is_string($id)||!preg_match('/^[a-f0-9-]{36}$/D',$id)||isset($seen[$id])||!is_string($url)||!preg_match('~^https://tyomarkkinatori\.fi/en/personal-customers/vacancies/'.preg_quote($id,'~').'(?:/en)?$~D',$url)||!in_array($job['status']??'',['match','review'],true))continue;
        $clean=[];foreach(['id','title','company','location','description','languages','url','expires','checked','status']as$key)$clean[$key]=is_string($job[$key]??null)?$job[$key]:'';
        $clean['first_seen']=str_replace(' ','T',$row['first_seen']).'+00:00';$clean['saved']=false;$clean['active']=true;$jobs[]=$clean;$seen[$id]=true;
    }
    $latest=$query('SELECT generated_at,published_at,job_count FROM unify_quick_runs ORDER BY generated_at DESC LIMIT 1')->fetch();
    $last=$run?['finished'=>str_replace(' ','T',$run['published_at']).'+00:00','count'=>(int)$run['expected_count'],'complete'=>1,'error'=>'']:($latest?['finished'=>str_replace(' ','T',$latest['published_at']).'+00:00','count'=>(int)$latest['job_count'],'complete'=>0,'error'=>'']:null);
    return ['jobs'=>$jobs,'state'=>['running'=>false,'message'=>$last?'Showing the latest published collection. Check the original advert before applying.':'No job collection has been published yet.'],'last_run'=>$last];
}
