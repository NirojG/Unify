<?php
// Development only. Never deploy this router. Existing live APIs are not executed.
declare(strict_types=1);
$path=rawurldecode(parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH)??'/');
if($path==='/auth/index.php') {require $_SERVER['DOCUMENT_ROOT'].'/auth/index.php';return true;}
if(str_contains($path,'..')||str_contains($path,'\\')||preg_match('~(?:^|/)\.~',$path)||!in_array(strtolower(pathinfo($path,PATHINFO_EXTENSION)),['','html','js','css','jpeg','svg'],true)){
    http_response_code(503);header('Content-Type: application/json');echo json_encode(['error'=>'The legacy live API is not connected in this local preview.']);return true;
}
return false;
