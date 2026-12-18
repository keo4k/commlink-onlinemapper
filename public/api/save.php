<?php
// POST {xml, tradition?, code?, key?} -> {code, key}
// Ohne code: neuer Eintrag. Mit code + key: bestehenden Eintrag aktualisieren.
declare(strict_types=1);
require __DIR__ . '/lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail(405, 'Nur POST erlaubt.');
}
$raw = file_get_contents('php://input', false, null, 0, MAX_BYTES + 1);
if ($raw === false || strlen($raw) > MAX_BYTES) {
    fail(413, 'Die Datei ist zu groß (max. 8 MB).');
}
$body = json_decode($raw, true);
if (!is_array($body) || !is_string($body['xml'] ?? null)) {
    fail(400, 'Ungültige Anfrage.');
}
$xml = $body['xml'];

// Nur echte Commlink-SR6-Charaktere annehmen (keine externen Entities)
libxml_use_internal_errors(true);
$doc = simplexml_load_string($xml, 'SimpleXMLElement', LIBXML_NONET);
if ($doc === false || $doc->getName() !== 'sr6char') {
    fail(422, 'Das ist keine Shadowrun-6-Charakterdatei aus Commlink.');
}
$name = trim((string) ($doc->name ?? '')) ?: 'Unbenannt';

$tradition = $body['tradition'] ?? null;
if ($tradition !== null && !(is_string($tradition) && preg_match('/^[a-z0-9_\-]{1,64}$/', $tradition))) {
    $tradition = null;
}

$dir = data_dir();
$code = is_string($body['code'] ?? null) ? strtoupper($body['code']) : null;
$key = is_string($body['key'] ?? null) ? $body['key'] : null;

if ($code !== null) {
    // Aktualisieren: nur mit passendem Schlüssel
    if (!valid_code($code) || !is_file("$dir/$code.json")) {
        fail(404, 'Code nicht gefunden.');
    }
    $meta = json_decode((string) file_get_contents("$dir/$code.json"), true) ?: [];
    if (!$key || !hash_equals((string) ($meta['keyHash'] ?? ''), hash('sha256', $key))) {
        fail(403, 'Dieser Charakter wurde in einem anderen Browser gespeichert und kann hier nicht überschrieben werden.');
    }
} else {
    rate_limit();
    do {
        $code = new_code();
    } while (is_file("$dir/$code.json"));
    $key = bin2hex(random_bytes(16));
    $meta = ['keyHash' => hash('sha256', $key), 'created' => date('c')];
}

$meta['name'] = mb_substr($name, 0, 100);
$meta['tradition'] = $tradition;
$meta['updated'] = date('c');

if (file_put_contents("$dir/$code.xml.gz", gzencode($xml, 9), LOCK_EX) === false
    || file_put_contents("$dir/$code.json", json_encode($meta, JSON_UNESCAPED_UNICODE), LOCK_EX) === false) {
    fail(500, 'Speichern auf dem Server fehlgeschlagen.');
}

echo json_encode(['code' => $code, 'key' => $key, 'name' => $meta['name']], JSON_UNESCAPED_UNICODE);
