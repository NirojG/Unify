<?php
declare(strict_types=1);

interface UnifyAcademicProvider {
    public function overview(string $userId): array;
}
final class UnifyAcademicPreview implements UnifyAcademicProvider {
    public function overview(string $userId): array {
        $zone=new DateTimeZone('Europe/Helsinki');$today=new DateTimeImmutable('today',$zone);$schedule=[];
        $lessons=[['09:00','10:30','Web development','A201'],['12:00','13:30','Database fundamentals','B104'],['15:00','16:00','Project workshop','Online']];
        for($day=0;$day<4;$day++){
            $date=$today->modify('+'.$day.' days');if((int)$date->format('N')>5)continue;
            foreach($lessons as[$start,$end,$course,$room])$schedule[]=['course'=>$course,'start'=>$date->format('Y-m-d').'T'.$start.':00'.$date->format('P'),'end'=>$date->format('Y-m-d').'T'.$end.':00'.$date->format('P'),'room'=>$room,'location'=>$room==='Online'?'Online':'Example campus'];
        }
        $grades=[['course'=>'Web development','credits'=>5,'grade'=>4],['course'=>'Database fundamentals','credits'=>5,'grade'=>5],['course'=>'Programming fundamentals','credits'=>5,'grade'=>4],['course'=>'Business information technology','credits'=>5,'grade'=>3]];
        return ['mode'=>'preview','connected'=>false,'source_label'=>'Academic preview','notice'=>'Example study data. No university account is connected.','timezone'=>'Europe/Helsinki','schedule'=>$schedule,'grades'=>$grades,'completed_credits'=>20,'average_grade'=>4.0];
    }
}
function unify_studies(string $userId): array {
    $provider=unify_config()['academic_provider']??'preview';
    if($provider!=='preview')unify_fail(503,'The university connection is not configured.');
    // Replace this provider only after the university authorizes its API and scopes.
    return (new UnifyAcademicPreview())->overview($userId);
}
function unify_study_question(string $question): bool {
    // Employment adverts often contain "schedule", "grades", or "credits".
    // Those words alone must not turn a job explanation into personal study data.
    $employment=(bool)preg_match('/\b(jobs?|advert|employer|interview|work|working|shifts?|salary)\b/i',$question);
    $personalStudy=(bool)preg_match('/\b(my grades?|my credits|my studies|my classes|next class|course results|exam results)\b/i',$question);
    if($employment&&!$personalStudy)return false;
    if(preg_match('/\b(grades?|gpa|timetable|classroom|credits|transcript|my studies|my classes|next class|course results|exam results)\b/i',$question))return true;
    return (bool)preg_match('/\b(schedule)\b/i',$question)&&
        (bool)preg_match('/\b(my|study|studies|university|academic|classes|lectures?|courses?)\b/i',$question);
}
function unify_study_reply(string $question, array $user): array {
    $data=unify_studies($user['id']);$reply=$data['notice']."\n\n";
    if(preg_match('/\b(grades?|gpa|credits|transcript|results)\b/i',$question)){
        $reply.="Example course results:\n";foreach($data['grades']as$course)$reply.=$course['course'].': '.$course['grade'].'/5 · '.$course['credits']." ECTS\n";
        $reply.="\nCompleted credits: ".$data['completed_credits']." ECTS. Credit-weighted average: 4.0/5.";
    }else{
        $zone=new DateTimeZone('Europe/Helsinki');$now=new DateTimeImmutable('now',$zone);$events=$data['schedule'];$wanted='';
        if(preg_match('/\btomorrow\b/i',$question))$wanted=$now->modify('+1 day')->format('Y-m-d');elseif(preg_match('/\btoday\b/i',$question))$wanted=$now->format('Y-m-d');
        $events=array_values(array_filter($events,fn($event)=>$wanted!==''?str_starts_with($event['start'],$wanted):new DateTimeImmutable($event['start'])>$now));
        if(preg_match('/\bnext class\b/i',$question))$events=array_slice($events,0,1);else$events=array_slice($events,0,4);
        $reply.=$events?"Example schedule (Helsinki time):\n":"No example classes are scheduled for that day.\n";
        foreach($events as$event){$start=new DateTimeImmutable($event['start']);$end=new DateTimeImmutable($event['end']);$reply.=$start->format('D j M, H:i').'–'.$end->format('H:i').' · '.$event['course'].' · '.$event['room']."\n";}
    }
    return ['reply'=>trim($reply),'category'=>'studies','suggested_actions'=>['What is my next class?','Show my grades','What is my schedule tomorrow?'],'sources'=>[['title'=>'My studies · academic preview','kind'=>'studies','url'=>'/dashboard.html#studies']],'data_mode'=>'preview'];
}
