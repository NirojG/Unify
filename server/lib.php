<?php
declare(strict_types=1);

final class UnifyError extends RuntimeException {
    public function __construct(public int $status, string $message) { parent::__construct($message); }
}
function unify_fail(int $status, string $message): never { throw new UnifyError($status, $message); }
function unify_config(): array {
    static $config;
    if ($config !== null) return $config;
    $file = getenv('UNIFY_AUTH_CONFIG');
    if (!$file || !is_file($file)) unify_fail(503, 'Accounts are not configured on this server yet.');
    $config = require $file;
    if (!is_array($config) || empty($config['base_url']) || empty($config['dsn'])) throw new RuntimeException('Invalid configuration.');
    $url = parse_url($config['base_url']);
    if (!$url || !isset($url['host']) || isset($url['user']) || isset($url['pass']) || isset($url['query']) || isset($url['fragment']) || !in_array($url['path'] ?? '', ['', '/'], true)) throw new RuntimeException('Base URL must be an origin.');
    if (($url['scheme'] ?? '') !== 'https' && !(($config['allow_loopback_http'] ?? false) && in_array($url['host'], ['127.0.0.1', 'localhost'], true) && in_array(PHP_SAPI,['cli-server','cli'],true))) throw new RuntimeException('HTTPS required.');
    $config['base_url'] = rtrim($config['base_url'], '/');
    return $config;
}
function unify_db(): PDO {
    static $db;
    if ($db) return $db;
    $c = unify_config();
    $db = new PDO($c['dsn'], $c['db_user'] ?? '', $c['db_password'] ?? '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    if ($db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite') { $db->exec('PRAGMA busy_timeout=5000'); }
    return $db;
}
function unify_sql(string $query, array $parameters = []): PDOStatement {
    $s = unify_db()->prepare($query); $s->execute($parameters); return $s;
}
function unify_json(array $body, int $status = 200): never {
    http_response_code($status); header('Content-Type: application/json; charset=utf-8');
    echo json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE); exit;
}
function unify_session(): void {
    $c = unify_config();
    $local = ($c['allow_loopback_http'] ?? false) && PHP_SAPI === 'cli-server' && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
    if (!$local && ($_SERVER['HTTPS'] ?? '') !== 'on' && (string)($_SERVER['SERVER_PORT'] ?? '') !== '443') unify_fail(426, 'HTTPS is required.');
    ini_set('session.use_strict_mode', '1'); ini_set('session.use_only_cookies', '1');
    session_name('unify_' . substr(hash('sha256', $c['base_url']), 0, 12));
    session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>!$local,'httponly'=>true,'samesite'=>'Lax']);
    session_start();
    if (isset($_SESSION['last_seen']) && (time() - $_SESSION['last_seen'] > 7200 || time() - ($_SESSION['started'] ?? 0) > 43200)) {
        $_SESSION = []; session_regenerate_id(true);
    }
    $_SESSION['last_seen'] = time(); $_SESSION['started'] ??= time();
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}
function unify_body(): array {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') unify_fail(405, 'POST required.');
    if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) unify_fail(403, 'Your session changed. Refresh the page and try again.');
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && !hash_equals(unify_config()['base_url'], $origin)) unify_fail(403, 'Request origin is not allowed.');
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') unify_fail(415, 'JSON required.');
    $raw = file_get_contents('php://input', false, null, 0, 65537);
    if ($raw === false || strlen($raw) > 65536) unify_fail(413, 'Request is too large.');
    try { $body = json_decode($raw, true, 16, JSON_THROW_ON_ERROR); } catch (JsonException) { unify_fail(400, 'Invalid request.'); }
    if (!is_array($body)) unify_fail(400, 'Invalid request.'); return $body;
}
function unify_text(array $body, string $key, int $max, bool $required = true): string {
    $text = $body[$key] ?? '';
    if (!is_string($text) || strlen($text) > $max || str_contains($text, "\0") || ($required && trim($text) === '')) unify_fail(422, 'Please check the ' . $key . ' field.');
    return trim($text);
}
function unify_email(array $body): string {
    $email = strtolower(unify_text($body, 'email', 254));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) unify_fail(422, 'Enter a valid email address.'); return $email;
}
function unify_password(array $body): string {
    $password = $body['password'] ?? null;
    if (!is_string($password) || strlen($password) > 72 || str_contains($password, "\0")) unify_fail(422, 'That password is too long or contains unsupported characters. Try a shorter passphrase.');
    if (preg_match_all('/./us',$password)<12) unify_fail(422, 'Use a passphrase with at least 12 characters.');
    return $password;
}
function unify_limit(string $action, string $identity = '', int $limit = 12, ?int $ipLimit = null): void {
    $window = (int)floor(time() / 900); // Fixed 15-minute window, independent of sessions.
    $keys = [$action . ':ip:' . ($_SERVER['REMOTE_ADDR'] ?? '')];
    if ($identity !== '') $keys[] = $action . ':account:' . $identity;
    unify_sql('DELETE FROM unify_auth_limits WHERE expires_at < ?', [time()]);
    foreach ($keys as $key) {
        $bucket = hash('sha256', $key . ':' . $window);
        $driver = unify_db()->getAttribute(PDO::ATTR_DRIVER_NAME);
        $query = $driver === 'mysql'
            ? 'INSERT INTO unify_auth_limits(bucket,hits,expires_at) VALUES(?,1,?) ON DUPLICATE KEY UPDATE hits=hits+1'
            : 'INSERT INTO unify_auth_limits(bucket,hits,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1';
        unify_sql($query, [$bucket, ($window + 1) * 900]);
        if ((int)unify_sql('SELECT hits FROM unify_auth_limits WHERE bucket=?', [$bucket])->fetchColumn() > (str_contains($key, ':ip:') ? ($ipLimit ?? $limit) : $limit)) { header('Retry-After: 900'); unify_fail(429, 'Too many attempts. Please try again later.'); }
    }
}
function unify_current(): ?array {
    if (empty($_SESSION['user_id'])) return null;
    $user = unify_sql('SELECT * FROM unify_users WHERE id=?', [$_SESSION['user_id']])->fetch();
    if (!$user || !(int)$user['verified'] || (int)$user['session_version'] !== ($_SESSION['version'] ?? 0)) { unset($_SESSION['user_id'], $_SESSION['version']); return null; }
    return $user;
}
function unify_require_user(): array { return unify_current() ?? unify_fail(401, 'Please sign in to continue.'); }
function unify_public_user(array $user): array {
    return array_intersect_key($user, array_flip(['id','email','name','university','city'])) + ['is_admin'=>function_exists('unify_admin') && unify_admin($user)];
}
function unify_login(array $user): void {
    session_regenerate_id(true); $_SESSION['user_id']=$user['id']; $_SESSION['version']=(int)$user['session_version'];
    $_SESSION['csrf']=bin2hex(random_bytes(32)); $_SESSION['started']=time();
}
function unify_deliver(array $user, string $purpose): void {
    $c = unify_config(); $raw = bin2hex(random_bytes(32));
    // Only token hashes are persisted in the database. Mail is the private delivery channel.
    unify_sql('DELETE FROM unify_auth_tokens WHERE expires_at < ? OR (user_id=? AND purpose=?)', [time(),$user['id'],$purpose]);
    unify_sql('INSERT INTO unify_auth_tokens(token_hash,user_id,purpose,expires_at) VALUES(?,?,?,?)', [hash('sha256',$raw),$user['id'],$purpose,time()+($purpose==='verify'?86400:1800)]);
    $link=$c['base_url'].'/auth.html?flow='.$purpose.'#token='.$raw;
    $subject=$purpose==='verify'?'Verify your Unify email':'Reset your Unify password';
    $message="Hello,\n\n".($purpose==='verify'?'Verify your email to finish creating your Unify account.':'Use this link to choose a new Unify password.')."\n\n".$link."\n\nIf you did not request this, you can ignore this message.\nUnify\n";
    unify_mail_message($user['email'],$subject,$message);
}
function unify_mail_message(string $recipient,string $subject,string $message): void {
    $c=unify_config();
    if(!filter_var($recipient,FILTER_VALIDATE_EMAIL)||preg_match('/[\r\n]/',$recipient.$subject))throw new RuntimeException('Invalid mail headers.');
    if (($c['mail_transport'] ?? 'mail') === 'file') {
        if (!(($c['allow_loopback_http'] ?? false) && PHP_SAPI==='cli-server' && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1','::1'],true))) throw new RuntimeException('Local mail is disabled.');
        $directory=$c['mail_directory'] ?? ''; if (!is_dir($directory)) throw new RuntimeException('Mail directory missing.');
        if (file_put_contents($directory.'/'.bin2hex(random_bytes(12)).'.json',json_encode(['to'=>$recipient,'subject'=>$subject,'body'=>$message],JSON_THROW_ON_ERROR),LOCK_EX)===false) throw new RuntimeException('Local mail failed.');
    } else {
        $from=$c['mail_from'] ?? ''; if (!filter_var($from,FILTER_VALIDATE_EMAIL)||preg_match('/[\r\n]/',$from)) throw new RuntimeException('Sender missing.');
        if (!mail($recipient,$subject,$message,['From'=>$from,'Content-Type'=>'text/plain; charset=UTF-8'])) throw new RuntimeException('Mail delivery failed.');
    }
}
function unify_send_safely(array $user, string $purpose): void {
    try { unify_deliver($user,$purpose); } catch (Throwable) { error_log('Unify account email delivery failed.'); }
}
function unify_consume(string $token, string $purpose, callable $change): void {
    if (!preg_match('/^[a-f0-9]{64}$/D',$token)) unify_fail(422,'This link is invalid or has expired.');
    $db=unify_db();$db->beginTransaction();
    try {
        $hash=hash('sha256',$token);
        $row=unify_sql('SELECT * FROM unify_auth_tokens WHERE token_hash=? AND purpose=? AND used=0 AND expires_at>=?',[$hash,$purpose,time()])->fetch();
        if (!$row) unify_fail(422,'This link is invalid or has expired.');
        if (unify_sql('UPDATE unify_auth_tokens SET used=1 WHERE token_hash=? AND used=0',[$hash])->rowCount()!==1) unify_fail(422,'This link was already used.');
        $change($row['user_id']); $db->commit();
    } catch (Throwable $e) {if($db->inTransaction())$db->rollBack();throw $e;}
}
function unify_google_request(string $url, ?array $form=null, ?string $access=null): array {
    $ch=curl_init($url);$options=[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS];
    if($form!==null){$options[CURLOPT_POST]=true;$options[CURLOPT_POSTFIELDS]=http_build_query($form);}
    if($access!==null)$options[CURLOPT_HTTPHEADER]=['Authorization: Bearer '.$access];
    curl_setopt_array($ch,$options);$raw=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
    if($raw===false||$status!==200||strlen($raw)>100000)throw new RuntimeException('Provider unavailable.');
    $data=json_decode($raw,true,32,JSON_THROW_ON_ERROR);if(!is_array($data))throw new RuntimeException('Invalid provider response.');return $data;
}
function unify_google_user(array $profile): array {
    $sub=$profile['sub']??'';$email=strtolower($profile['email']??'');
    if(!is_string($sub)||$sub===''||strlen($sub)>255||($profile['email_verified']??false)!==true||!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($email)>254)throw new RuntimeException('Unverified Google identity.');
    $user=unify_sql('SELECT * FROM unify_users WHERE google_sub=?',[$sub])->fetch();if($user)return $user;
    // An email match alone never links a new provider to an existing account.
    if(unify_sql('SELECT id FROM unify_users WHERE email=?',[$email])->fetch())unify_fail(409,'Use your existing email sign-in for this account.');
    $name=is_string($profile['name']??null)?substr(trim($profile['name']),0,80):'Student';if($name==='')$name='Student';
    $id=bin2hex(random_bytes(16));unify_sql('INSERT INTO unify_users(id,email,name,google_sub,verified,created_at) VALUES(?,?,?,?,1,?)',[$id,$email,$name,$sub,time()]);
    return unify_sql('SELECT * FROM unify_users WHERE id=?',[$id])->fetch();
}
function unify_google_callback(): never {
    try{
        $saved=$_SESSION['google']??null;unset($_SESSION['google']);
        if(!is_array($saved)||time()-$saved['time']>600||!is_string($_GET['state']??null)||!hash_equals($saved['state'],$_GET['state'])||!is_string($_GET['code']??null)||strlen($_GET['code'])>4096)throw new RuntimeException('Invalid OAuth state.');
        $c=unify_config();$tokens=unify_google_request('https://oauth2.googleapis.com/token',['code'=>$_GET['code'],'client_id'=>$c['google_client_id'],'client_secret'=>$c['google_client_secret'],'redirect_uri'=>$c['base_url'].'/auth/index.php?action=google-callback','grant_type'=>'authorization_code','code_verifier'=>$saved['verifier']]);
        if(!is_string($tokens['access_token']??null)||!preg_match('/^[\x21-\x7E]+$/D',$tokens['access_token']))throw new RuntimeException('Missing provider token.');
        $user=unify_google_user(unify_google_request('https://openidconnect.googleapis.com/v1/userinfo',null,$tokens['access_token']));unify_login($user);
        header('Location: /dashboard.html',true,303);exit;
    }catch(Throwable){header('Location: /auth.html?error=google',true,303);exit;}
}
function unify_dispatch(): never {
    ini_set('display_errors','0');
    header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');header('Referrer-Policy: no-referrer');
    try{
        unify_session();$action=$_GET['action']??'session';if(!is_string($action))unify_fail(400,'Invalid action.');
        if($action==='google-callback')unify_google_callback();
        if($action==='jobs'&&function_exists('unify_jobs_feed')){
            if($_SERVER['REQUEST_METHOD']!=='GET')unify_fail(405,'GET required.');
            unify_json(unify_jobs_feed());
        }
        if($action==='session'){
            if($_SERVER['REQUEST_METHOD']!=='GET')unify_fail(405,'GET required.');
            $user=unify_current();$c=unify_config();unify_json(['user'=>$user?unify_public_user($user):null,'csrf'=>$_SESSION['csrf'],'google_enabled'=>!empty($c['google_client_id'])&&!empty($c['google_client_secret'])]);
        }
        if($action==='avatar'&&function_exists('unify_network_avatar'))unify_network_avatar();
        $body=unify_body();
        if($action==='study-data'&&function_exists('unify_studies')){$user=unify_require_user();unify_json(unify_studies($user['id']));}
        if($action==='register'){
            $email=unify_email($body);$name=unify_text($body,'name',80);$password=unify_password($body);unify_limit('register',$email,5);
            $hash=password_hash($password,PASSWORD_DEFAULT);$user=unify_sql('SELECT * FROM unify_users WHERE email=?',[$email])->fetch();
            if(!$user){$id=bin2hex(random_bytes(16));try{unify_sql('INSERT INTO unify_users(id,email,name,password_hash,created_at) VALUES(?,?,?,?,?)',[$id,$email,$name,$hash,time()]);}catch(PDOException $e){if(!in_array((string)$e->getCode(),['23000','23505'],true))throw $e;}
                $user=unify_sql('SELECT * FROM unify_users WHERE email=?',[$email])->fetch();if($user)unify_send_safely($user,'verify');}
            unify_json(['message'=>'If this address can be registered, a verification link will arrive shortly. Already registered? Sign in or reset your password.']);
        }
        if($action==='login'){
            $email=unify_email($body);$password=$body['password']??'';if(!is_string($password)||strlen($password)>1024||str_contains($password,"\0"))unify_fail(422,'Invalid password.');unify_limit('login',$email);
            $user=unify_sql('SELECT * FROM unify_users WHERE email=?',[$email])->fetch();
            $dummy='$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi';
            $valid=password_verify($password,$user['password_hash']??$dummy);
            if(!$user||!$valid||!$user['password_hash'])unify_fail(401,'Email or password is incorrect.');
            if(!(int)$user['verified'])unify_fail(403,'Check your email to verify your account before signing in.');
            if(password_needs_rehash($user['password_hash'],PASSWORD_DEFAULT))unify_sql('UPDATE unify_users SET password_hash=? WHERE id=?',[password_hash($password,PASSWORD_DEFAULT),$user['id']]);
            unify_login($user);unify_json(['user'=>unify_public_user($user),'csrf'=>$_SESSION['csrf']]);
        }
        if(in_array($action,['forgot','resend'],true)){
            $email=unify_email($body);unify_limit('email',$email,5);$user=unify_sql('SELECT * FROM unify_users WHERE email=?',[$email])->fetch();
            if($user&&$user['password_hash']&&($action==='forgot'||!(int)$user['verified']))unify_send_safely($user,$action==='forgot'?'reset':'verify');
            unify_json(['message'=>'If this account is eligible, an email will arrive shortly. Check your inbox and spam folder.']);
        }
        if($action==='verify'){
            unify_limit('verify','',20);$token=unify_text($body,'token',64);unify_consume($token,'verify',fn($id)=>unify_sql('UPDATE unify_users SET verified=1 WHERE id=?',[$id]));
            unify_json(['message'=>'Email verified. You can now sign in.']);
        }
        if($action==='reset'){
            unify_limit('reset','',12);$token=unify_text($body,'token',64);$hash=password_hash(unify_password($body),PASSWORD_DEFAULT);
            unify_consume($token,'reset',function($id)use($hash){unify_sql('UPDATE unify_users SET password_hash=?,verified=1,session_version=session_version+1 WHERE id=?',[$hash,$id]);unify_sql('DELETE FROM unify_auth_tokens WHERE user_id=?',[$id]);});
            unify_json(['message'=>'Password updated. Sign in with your new password.']);
        }
        if($action==='logout'){
            $_SESSION=[];session_regenerate_id(true);$_SESSION['csrf']=bin2hex(random_bytes(32));unify_json(['ok'=>true,'csrf'=>$_SESSION['csrf']]);
        }
        if($action==='profile'){
            $user=unify_require_user();unify_limit('profile',$user['id'],30);$name=unify_text($body,'name',80);$university=unify_text($body,'university',120,false);$city=unify_text($body,'city',80,false);
            unify_sql('UPDATE unify_users SET name=?,university=?,city=? WHERE id=?',[$name,$university,$city,$user['id']]);
            unify_json(['user'=>unify_public_user(unify_require_user())]);
        }
        if($action==='google-start'){
            $c=unify_config();if(empty($c['google_client_id'])||empty($c['google_client_secret']))unify_fail(503,'Google sign-in is not configured yet.');
            unify_limit('google','',20);$verifier=bin2hex(random_bytes(32));$state=bin2hex(random_bytes(32));$_SESSION['google']=['verifier'=>$verifier,'state'=>$state,'time'=>time()];
            $challenge=rtrim(strtr(base64_encode(hash('sha256',$verifier,true)),'+/','-_'),'=');
            $url='https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query(['client_id'=>$c['google_client_id'],'redirect_uri'=>$c['base_url'].'/auth/index.php?action=google-callback','response_type'=>'code','scope'=>'openid email profile','state'=>$state,'code_challenge'=>$challenge,'code_challenge_method'=>'S256','prompt'=>'select_account']);unify_json(['url'=>$url]);
        }
        if($action==='chat'&&function_exists('unify_assistant'))unify_json(function_exists('unify_chat')?unify_chat($body):unify_assistant($body));
        if(function_exists('unify_chat_dispatch'))unify_chat_dispatch($action,$body);
        if(function_exists('unify_network_dispatch'))unify_network_dispatch($action,$body);
        if(function_exists('unify_social_dispatch'))unify_social_dispatch($action,$body);
        if(function_exists('unify_community_dispatch'))unify_community_dispatch($action,$body);
        unify_fail(404,'Unknown action.');
    }catch(UnifyError $e){unify_json(['error'=>$e->getMessage()],$e->status);}
    catch(Throwable){error_log('Unify accounts internal error.');unify_json(['error'=>'Accounts are temporarily unavailable. Please try again shortly.'],503);}
}
