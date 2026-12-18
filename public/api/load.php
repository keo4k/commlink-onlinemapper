<?php
// GET ?code=XXXXXXXX -> {code, name, tradition, updated, xml}
declare(strict_types=1);
require __DIR__ . '/lib.php';

$code = strtoupper((string) ($_GET['code'] ?? ''));
if (!valid_code($code)) {
    fail(400, 'Ungültiger Code.');
}
$dir = data_dir();
if (!is_file("$dir/$code.json") || !is_file("$dir/$code.xml.gz")) {
    fail(404, 'Unter diesem Code ist kein Charakter gespeichert.');
}
$meta = json_decode((string) file_get_contents("$dir/$code.json"), true) ?: [];
$xml = gzdecode((string) file_get_contents("$dir/$code.xml.gz"));
if ($xml === false) {
    fail(500, 'Die gespeicherte Datei ist beschädigt.');
}
echo json_encode([
    'code' => $code,
    'name' => $meta['name'] ?? '',
    'tradition' => $meta['tradition'] ?? null,
    'updated' => $meta['updated'] ?? null,
    'xml' => $xml,
], JSON_UNESCAPED_UNICODE);
