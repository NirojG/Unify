<?php
declare(strict_types=1);
require dirname(__DIR__).'/server/network.php';
$checks=0;
function verify(bool $condition,string $description): void {
    global $checks;if(!$condition)throw new RuntimeException($description);$checks++;
}
function fixture(int $width=256,bool $progressive=false): string {
    $im=imagecreatetruecolor($width,256);imageinterlace($im,$progressive);ob_start();imagejpeg($im);$bytes=ob_get_clean();imagedestroy($im);return $bytes;
}
$jpeg=fixture();$clean=unify_network_clean_jpeg($jpeg);
verify(is_string($clean),'Baseline JPEG accepted');
verify(getimagesizefromstring($clean)[0]===256,'Sanitized output remains readable');
$im=imagecreatefromstring($clean);verify($im!==false,'Sanitized output decodes successfully');imagedestroy($im);
$progressive=unify_network_clean_jpeg(fixture(256,true));
verify(is_string($progressive)&&imagecreatefromstring($progressive)!==false,'Progressive scans remain decodable');
$tagged=substr($jpeg,0,2);
foreach([0xE1,0xE2,0xFE]as$marker)$tagged.="\xFF".chr($marker).pack('n',15).'metadata-test';
$tagged.=substr($jpeg,2);$stripped=unify_network_clean_jpeg($tagged);
verify(is_string($stripped)&&!str_contains($stripped,'metadata-test'),'EXIF, ICC and comments removed');
verify(imagecreatefromstring($stripped)!==false,'Metadata removal preserves the image');
verify(unify_network_clean_jpeg($jpeg.'trailing')===null,'Trailing content rejected');
verify(unify_network_clean_jpeg(substr($jpeg,0,-2))===null,'Missing end marker rejected');
verify(unify_network_clean_jpeg(substr($jpeg,0,100))===null,'Truncated segment rejected');
verify(unify_network_clean_jpeg("\xFF\xD8\xFF\xE1\x00\x01\xFF\xD9")===null,'Invalid segment length rejected');
verify(unify_network_clean_jpeg(fixture(128))===null,'Non-square browser output rejected');
verify(unify_network_clean_jpeg('<svg/>')===null,'Other formats rejected');
echo "Passed $checks JPEG fallback checks.\n";
