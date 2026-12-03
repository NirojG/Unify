<?php
declare(strict_types=1);
require dirname(__DIR__).'/server/lib.php';
require dirname(__DIR__).'/server/community.php';
require dirname(__DIR__).'/server/jobs.php';
require dirname(__DIR__).'/server/assistant.php';
$directory=sys_get_temp_dir().'/unify-sources-'.bin2hex(random_bytes(6));mkdir($directory);
$jobs=new PDO('sqlite:'.$directory.'/jobs.sqlite');$jobs->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
$tables=[
 'unify_current'=>'singleton_id INTEGER,run_id TEXT',
 'unify_runs'=>'run_id TEXT,generated_at TEXT,published_at TEXT,expected_count INTEGER',
 'unify_jobs'=>'run_id TEXT,job_id TEXT,status TEXT,expires TEXT,payload TEXT',
 'unify_seen'=>'job_id TEXT,first_seen TEXT',
 'unify_quick_jobs'=>'job_id TEXT,generated_at TEXT,expires TEXT,payload TEXT',
 'unify_quick_runs'=>'generated_at TEXT,published_at TEXT,job_count INTEGER'
];foreach($tables as$table=>$columns)$jobs->exec("CREATE TABLE $table($columns)");
$jobs->exec("INSERT INTO unify_current VALUES(1,'run'); INSERT INTO unify_runs VALUES('run','2020-01-01 00:00:00','2020-01-01 01:00:00',3)");
$ids=['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004'];
foreach($ids as$i=>$id){
 $job=['id'=>$id,'title'=>'Test job '.$i,'company'=>'Example','location'=>'Helsinki','description'=>'Public test advert','languages'=>'English','url'=>'https://tyomarkkinatori.fi/en/personal-customers/vacancies/'.$id.'/en','expires'=>gmdate('Y-m-d',time()+86400*7),'checked'=>gmdate('c'),'status'=>'match','private_field'=>'must not appear'];
 if($i===1)$job['url']='javascript:alert(1)';if($i===2)$job['expires']='2001-01-01';
 $s=$jobs->prepare('INSERT INTO unify_seen VALUES(?,?)');$s->execute([$id,gmdate('Y-m-d H:i:s')]);
 if($i===3){$s=$jobs->prepare('INSERT INTO unify_quick_jobs VALUES(?,?,?,?)');$s->execute([$id,gmdate('Y-m-d H:i:s'),$job['expires'],json_encode($job)]);}
 else{$s=$jobs->prepare('INSERT INTO unify_jobs VALUES(?,?,?,?,?)');$s->execute(['run',$id,'match',$job['expires'],json_encode($job)]);}
}
$jobFile=$directory.'/job-config.php';file_put_contents($jobFile,'<?php return '.var_export(['dsn'=>'sqlite:'.$directory.'/jobs.sqlite'],true).';');
$config=$directory.'/config.php';file_put_contents($config,'<?php return '.var_export(['base_url'=>'http://localhost','allow_loopback_http'=>true,'dsn'=>'sqlite:'.$directory.'/community.sqlite','jobs_config'=>$jobFile],true).';');putenv('UNIFY_AUTH_CONFIG='.$config);
foreach(explode(';',file_get_contents(dirname(__DIR__).'/server/schema.sql'))as$query)if(trim($query)!=='')unify_db()->exec($query);
$checks=0;function expect(bool$condition,string$message):void{global$checks;if(!$condition)throw new RuntimeException($message);$checks++;}
$feed=unify_jobs_feed();expect(count($feed['jobs'])===2,'Expired and unsafe jobs must be filtered.');expect(count(array_filter($feed['jobs'],fn($j)=>$j['id']===$ids[3]))===1,'Recent quick additions must appear.');expect(!str_contains(json_encode($feed),'private_field'),'Only reviewed fields can leave the jobs reader.');
$uid=bin2hex(random_bytes(16));unify_sql('INSERT INTO unify_users(id,email,name,verified,created_at) VALUES(?,?,?,1,?)',[$uid,'private@example.test','Test user',time()]);
$posts=[['Helsinki study group','A public study group for students.','active'],['Helsinki desk','Furniture listing, not a study group.','active'],['Hidden study group','This must stay hidden.','hidden']];
foreach($posts as$i=>$post)unify_sql('INSERT INTO unify_posts(id,owner_id,kind,title,body,city,state,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',[bin2hex(random_bytes(16)),$uid,'forum',$post[0],$post[1],'Helsinki',$post[2],time()+$i,time()+$i]);
$context=unify_ai_context('Helsinki study group');expect(($context[0]['title']??'')==='Helsinki study group','Context must rank relevant titles first.');expect(!str_contains(json_encode($context),'Hidden study group'),'Hidden posts cannot become AI context.');expect(!str_contains(json_encode($context),'private@example.test'),'Profiles and emails cannot become AI context.');
expect(unify_ai_context('zzzznonexistent')===[],'No matches must stay empty.');
echo 'Passed '.$checks." jobs-reader and AI-context checks. No external provider calls.\n";
