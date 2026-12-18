<?php
// Gemeinsame Funktionen für die Charakter-Ablage.
// Charaktere liegen gzip-komprimiert in ../data/<CODE>.xml.gz, Metadaten in <CODE>.json.
declare(strict_types=1);

const MAX_BYTES = 8 * 1024 * 1024;           // max. Größe einer Charakterdatei
const SAVES_PER_HOUR = 30;                   // pro IP
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne 0/O, 1/I
const CODE_LENGTH = 8;
const VERSIONS_KEPT = 10;                    // ältere Stände je Code

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function data_dir(): string {
    $dir = dirname(__DIR__) . '/data';
    if (!is_dir($dir)) {
        mkdir($dir, 0750, true);
    }
    // Ordner von außen sperren (Apache 2.4 und 2.2)
    $ht = $dir . '/.htaccess';
    if (!is_file($ht)) {
        file_put_contents($ht, "Require all denied\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
    }
    return $dir;
}

function fail(int $status, string $message): never {
    http_response_code($status);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function valid_code(string $code): bool {
    return (bool) preg_match('/^[' . CODE_ALPHABET . ']{' . CODE_LENGTH . '}$/', $code);
}

function new_code(): string {
    $code = '';
    for ($i = 0; $i < CODE_LENGTH; $i++) {
        $code .= CODE_ALPHABET[random_int(0, strlen(CODE_ALPHABET) - 1)];
    }
    return $code;
}

function client_ip_hash(): string {
    return hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|commlink-online');
}

/** Einfache Begrenzung: max. SAVES_PER_HOUR Speichervorgänge je IP und Stunde */
function rate_limit(): void {
    $dir = data_dir() . '/_rl';
    if (!is_dir($dir)) {
        mkdir($dir, 0750, true);
    }
    $file = $dir . '/' . client_ip_hash() . '.json';
    $now = time();
    $hits = is_file($file) ? (json_decode((string) file_get_contents($file), true) ?: []) : [];
    $hits = array_values(array_filter($hits, fn($t) => is_int($t) && $t > $now - 3600));
    if (count($hits) >= SAVES_PER_HOUR) {
        fail(429, 'Zu viele Speichervorgänge – bitte später noch einmal versuchen.');
    }
    $hits[] = $now;
    file_put_contents($file, json_encode($hits), LOCK_EX);
}

/** Aktuellen Stand nach data/versions/<CODE>/ sichern, nur die letzten VERSIONS_KEPT behalten */
function keep_version(string $dir, string $code): void {
    $current = "$dir/$code.xml.gz";
    if (!is_file($current)) {
        return;
    }
    $vdir = "$dir/versions/$code";
    if (!is_dir($vdir)) {
        mkdir($vdir, 0750, true);
    }
    copy($current, $vdir . '/' . date('Ymd-His') . '-' . bin2hex(random_bytes(2)) . '.xml.gz');
    $files = glob("$vdir/*.xml.gz") ?: [];
    sort($files);
    foreach (array_slice($files, 0, max(0, count($files) - VERSIONS_KEPT)) as $old) {
        unlink($old);
    }
}
