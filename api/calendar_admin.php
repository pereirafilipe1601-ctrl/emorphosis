<?php
/**
 * EMORPHOSIS — API Exclusiva do Dono para Gerenciamento do Calendário
 *
 * Acesso restrito ao dono do site via:
 *  1) Sessão autenticada do usuário dono (viewer_email + viewer_token HMAC,
 *     verificada contra USER_AUTH_SECRET + og/ca_is_site_owner), OU
 *  2) ADMIN_DROP_TOKEN / sessão HMAC admin (emorphosis_admin_session_v1).
 *
 * Endpoints:
 *  - GET  ?action=brands                -> Catálogo de marcas (assets/data/marcas.json)
 *  - POST { action: "verify" }          -> Valida permissão de dono + retorna sugestões pendentes
 *  - POST { action: "add", ... }        -> Publica novo evento direto em scheduled_drops.json
 *  - POST { action: "update", ... }     -> Edita evento existente (ou substitui evento gcal)
 *  - POST { action: "delete", ... }     -> Remove de scheduled_drops.json / oculta via deleted_drops.json
 *  - POST { action: "dismiss_suggestion" | "approve_suggestion", id } -> Modera sugestões de visitantes
 */
declare(strict_types=1);

require_once __DIR__ . '/config_loader.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

date_default_timezone_set('America/Sao_Paulo');

$storageDir = __DIR__ . '/storage';
if (!is_dir($storageDir)) {
    @mkdir($storageDir, 0755, true);
}

$scheduledFile   = $storageDir . '/scheduled_drops.json';
$deletedFile     = $storageDir . '/deleted_drops.json';
$suggestionsFile = $storageDir . '/drop_suggestions.jsonl';
$usersFile       = $storageDir . '/users.json';
$marcasFile      = dirname(__DIR__) . '/assets/data/marcas.json';

$authSecret  = emorphosis_runtime_secret('USER_AUTH_SECRET');
$adminSecret = trim((string)emorphosis_config('ADMIN_DROP_TOKEN', ''));

function ca_norm(string $s): string {
    $s = mb_strtolower($s, 'UTF-8');
    $map = [
        'á'=>'a','à'=>'a','ã'=>'a','â'=>'a','ä'=>'a',
        'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e',
        'í'=>'i','ì'=>'i','î'=>'i','ï'=>'i',
        'ó'=>'o','ò'=>'o','õ'=>'o','ô'=>'o','ö'=>'o',
        'ú'=>'u','ù'=>'u','û'=>'u','ü'=>'u',
        'ç'=>'c','ñ'=>'n',
    ];
    $s = strtr($s, $map);
    return trim(preg_replace('/\s+/', ' ', preg_replace('/[^a-z0-9]+/', ' ', $s) ?? $s) ?? $s);
}

function ca_load_brands(string $marcasFile): array {
    if (!is_file($marcasFile)) return [];
    $dec = json_decode((string)@file_get_contents($marcasFile), true);
    if (!is_array($dec)) return [];
    $out = [];
    foreach ($dec as $b) {
        if (!is_array($b) || empty($b['slug'])) continue;
        $out[] = [
            'slug'   => (string)$b['slug'],
            'name'   => (string)($b['name'] ?? $b['slug']),
            'img'    => (string)($b['img'] ?? ''),
            'url'    => (string)($b['url'] ?? ''),
            'handle' => (string)($b['handle'] ?? ''),
        ];
    }
    usort($out, fn($a, $b) => strcasecmp($a['name'], $b['name']));
    return $out;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $act = strtolower(trim((string)($_GET['action'] ?? 'brands')));
    if ($act === 'brands') {
        echo json_encode(['ok' => true, 'brands' => ca_load_brands($marcasFile)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Ação GET inválida.']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

$raw = file_get_contents('php://input') ?: '';
$payload = json_decode($raw, true);
if (!is_array($payload)) {
    $payload = $_POST;
}

function ca_is_admin_token_valid(string $provided, string $adminSecret): bool {
    if ($provided === '' || $adminSecret === '') return false;
    $sessionHash = hash_hmac('sha256', 'emorphosis_admin_session_v1', $adminSecret);
    return hash_equals($adminSecret, $provided) || hash_equals($sessionHash, $provided);
}

function ca_verify_user_token(string $email, string $token, string $authSecret): bool {
    if ($email === '' || $token === '' || $authSecret === '') return false;
    $expected = hash_hmac('sha256', strtolower(trim($email)) . '|emorphosis_user_v1', $authSecret);
    return hash_equals($expected, trim($token));
}

function ca_is_site_owner(array $u): bool {
    $email = strtolower(trim((string)($u['email'] ?? '')));
    $uname = strtolower(ltrim(trim((string)($u['username'] ?? '')), '@'));
    $uid   = strtolower(trim((string)($u['id'] ?? '')));
    return (
        $email === 'giovanebsouza@gmail.com' ||
        $email === 'contato@emorphosis.com.br' ||
        $uname === 'shdxwwww' ||
        $uname === 'shadow' ||
        $uname === 'emorphosis' ||
        $uid === 'usr_1c4bbe0948'
    );
}

function ca_load_users_map(string $usersFile): array {
    $byEmail = [];
    if (!is_file($usersFile)) return $byEmail;
    $dec = json_decode((string)@file_get_contents($usersFile), true);
    if (!is_array($dec)) return $byEmail;
    $list = isset($dec['users']) && is_array($dec['users']) ? $dec['users'] : $dec;
    foreach ($list as $u) {
        if (!is_array($u)) continue;
        $em = strtolower(trim((string)($u['email'] ?? '')));
        if ($em !== '') $byEmail[$em] = $u;
    }
    return $byEmail;
}

function ca_authenticate_owner(array $payload, string $authSecret, string $adminSecret, string $usersFile): ?array {
    $adminToken = trim((string)($payload['admin_token'] ?? $payload['token_admin'] ?? ''));
    if ($adminToken !== '' && ca_is_admin_token_valid($adminToken, $adminSecret)) {
        return [
            'method' => 'admin_token',
            'label'  => 'SHADOW // ADMIN',
            'session_token' => $adminSecret !== '' ? hash_hmac('sha256', 'emorphosis_admin_session_v1', $adminSecret) : '',
        ];
    }

    $email = strtolower(trim((string)($payload['viewer_email'] ?? $payload['author_email'] ?? $payload['email'] ?? '')));
    $token = trim((string)($payload['viewer_token'] ?? $payload['author_token'] ?? $payload['user_token'] ?? ''));
    if ($email !== '' && $token !== '' && ca_verify_user_token($email, $token, $authSecret)) {
        $usersMap = ca_load_users_map($usersFile);
        $rec = $usersMap[$email] ?? ['email' => $email];
        if (ca_is_site_owner($rec)) {
            $uname = trim((string)($rec['username'] ?? $rec['name'] ?? 'SHADOW'));
            return [
                'method' => 'owner_account',
                'label'  => strtoupper($uname !== '' ? $uname : 'SHADOW'),
                'email'  => $email,
                'session_token' => $adminSecret !== '' ? hash_hmac('sha256', 'emorphosis_admin_session_v1', $adminSecret) : '',
            ];
        }
    }
    return null;
}

$ownerAuth = ca_authenticate_owner($payload, $authSecret, $adminSecret, $usersFile);
if ($ownerAuth === null) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Acesso restrito ao dono do site. Faça login como proprietário ou insira a chave admin.'], JSON_UNESCAPED_UNICODE);
    exit;
}

function ca_load_json_array(string $file): array {
    if (!is_file($file)) return [];
    $dec = json_decode((string)@file_get_contents($file), true);
    return is_array($dec) ? $dec : [];
}

function ca_save_json_array(string $file, array $data): void {
    $fp = @fopen($file, 'c+');
    if (!$fp) return;
    if (@flock($fp, LOCK_EX)) {
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, (string)json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        fflush($fp);
        @flock($fp, LOCK_UN);
    }
    fclose($fp);
}

function ca_match_brand(string $marcaInput, string $slugInput, array $brands): ?array {
    $sIn = strtolower(trim($slugInput));
    $nIn = ca_norm($marcaInput);
    foreach ($brands as $b) {
        if ($sIn !== '' && strtolower($b['slug']) === $sIn) return $b;
        if ($nIn !== '' && (ca_norm($b['name']) === $nIn || ca_norm($b['slug']) === $nIn || ($b['handle'] !== '' && ca_norm($b['handle']) === $nIn))) {
            return $b;
        }
    }
    if ($nIn !== '' && mb_strlen($nIn) >= 4) {
        foreach ($brands as $b) {
            if (strpos(ca_norm($b['name']), $nIn) === 0 || strpos($nIn, ca_norm($b['name'])) !== false) {
                return $b;
            }
        }
    }
    return null;
}

function ca_sanitize_url(string $url): string {
    $url = trim($url);
    if ($url === '') return '';
    if (!preg_match('#^https?://#i', $url)) {
        $url = 'https://' . ltrim($url, '/');
    }
    return filter_var($url, FILTER_VALIDATE_URL) ? $url : '';
}

function ca_load_pending_suggestions(string $suggestionsFile): array {
    if (!is_file($suggestionsFile)) return [];
    $lines = @file($suggestionsFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (!is_array($lines)) return [];
    $pending = [];
    foreach ($lines as $line) {
        $row = json_decode((string)$line, true);
        if (!is_array($row)) continue;
        if (($row['status'] ?? 'pending') !== 'pending') continue;
        $pending[] = $row;
    }
    return array_slice(array_reverse($pending), 0, 25);
}

function ca_update_suggestion_status(string $suggestionsFile, string $id, string $newStatus): bool {
    if ($id === '' || !is_file($suggestionsFile)) return false;
    $fp = @fopen($suggestionsFile, 'c+');
    if (!$fp) return false;
    $changed = false;
    if (@flock($fp, LOCK_EX)) {
        $raw = stream_get_contents($fp);
        $lines = preg_split("/\r?\n/", (string)$raw, -1, PREG_SPLIT_NO_EMPTY);
        $updated = [];
        foreach ($lines as $line) {
            $row = json_decode($line, true);
            if (!is_array($row)) continue;
            if ((string)($row['id'] ?? '') === $id && ($row['status'] ?? 'pending') === 'pending') {
                $row['status'] = $newStatus;
                $row['reviewed_at'] = gmdate('c');
                $changed = true;
            }
            $updated[] = json_encode($row, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, count($updated) ? implode("\n", $updated) . "\n" : '');
        fflush($fp);
        @flock($fp, LOCK_UN);
    }
    fclose($fp);
    return $changed;
}

function ca_remove_from_deleted(string $deletedFile, string $uid, string $dedupKey): void {
    if (!is_file($deletedFile)) return;
    $del = ca_load_json_array($deletedFile);
    $changed = false;
    if (!empty($del['uids']) && is_array($del['uids']) && $uid !== '') {
        $next = array_values(array_filter($del['uids'], fn($u) => (string)$u !== $uid));
        if (count($next) !== count($del['uids'])) {
            $del['uids'] = $next;
            $changed = true;
        }
    }
    if (!empty($del['dedup_keys']) && is_array($del['dedup_keys']) && $dedupKey !== '') {
        $next = array_values(array_filter($del['dedup_keys'], fn($k) => (string)$k !== $dedupKey));
        if (count($next) !== count($del['dedup_keys'])) {
            $del['dedup_keys'] = $next;
            $changed = true;
        }
    }
    if ($changed) {
        ca_save_json_array($deletedFile, $del);
    }
}

function ca_add_to_deleted(string $deletedFile, string $uid, string $dedupKey): void {
    $del = ca_load_json_array($deletedFile);
    if (!isset($del['uids']) || !is_array($del['uids'])) $del['uids'] = [];
    if (!isset($del['dedup_keys']) || !is_array($del['dedup_keys'])) $del['dedup_keys'] = [];
    if ($uid !== '' && !in_array($uid, $del['uids'], true)) {
        $del['uids'][] = $uid;
    }
    if ($dedupKey !== '' && !in_array($dedupKey, $del['dedup_keys'], true)) {
        $del['dedup_keys'][] = $dedupKey;
    }
    ca_save_json_array($deletedFile, $del);
}

$action = strtolower(trim((string)($payload['action'] ?? 'verify')));

if ($action === 'verify') {
    echo json_encode([
        'ok' => true,
        'is_owner' => true,
        'owner_label' => $ownerAuth['label'],
        'auth_method' => $ownerAuth['method'],
        'session_token' => $ownerAuth['session_token'],
        'suggestions' => ca_load_pending_suggestions($suggestionsFile),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'dismiss_suggestion') {
    $sugId = trim((string)($payload['id'] ?? ''));
    ca_update_suggestion_status($suggestionsFile, $sugId, 'dismissed');
    echo json_encode([
        'ok' => true,
        'suggestions' => ca_load_pending_suggestions($suggestionsFile),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'add' || $action === 'update' || $action === 'approve_suggestion') {
    $brands = ca_load_brands($marcasFile);

    $dropDate = trim((string)($payload['drop_date'] ?? $payload['date'] ?? ''));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dropDate)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Data inválida (use AAAA-MM-DD).'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $hasTime = !empty($payload['has_time']);
    $dropTime = trim((string)($payload['drop_time'] ?? $payload['time'] ?? ''));
    if ($dropTime === '' || strtolower($dropTime) === 'dia todo') {
        $hasTime = false;
    }
    if ($hasTime && !preg_match('/^\d{2}:\d{2}$/', $dropTime)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Horário inválido (use HH:MM).'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $category = trim((string)($payload['category'] ?? 'Drop'));
    $allowedCats = ['Drop', 'Pop-Up', 'Coleção', 'Evento', 'Sale'];
    if (!in_array($category, $allowedCats, true)) {
        $category = 'Drop';
    }

    $marcaInput = trim((string)($payload['marca'] ?? $payload['brand'] ?? ''));
    $slugInput  = trim((string)($payload['slug'] ?? ''));
    $matched    = ca_match_brand($marcaInput, $slugInput, $brands);

    $marca = $matched ? $matched['name'] : ($marcaInput !== '' ? $marcaInput : 'Emorphosis');
    $slug  = $matched ? $matched['slug'] : (preg_replace('/[^a-z0-9]+/', '', ca_norm($marca)) ?: 'custom');
    $img   = $matched ? $matched['img'] : trim((string)($payload['img'] ?? ''));
    $igUrl = $matched ? $matched['url'] : '';

    $titleInput = trim((string)($payload['title'] ?? ''));
    if ($titleInput !== '') {
        $title = $titleInput;
    } else {
        $prefix = $category === 'Pop-Up' ? 'Pop-Up Store' : $category;
        $title = $prefix . ' ' . $marca;
    }

    $linkPost = ca_sanitize_url((string)($payload['link_post'] ?? $payload['url'] ?? ''));
    if ($linkPost === '' && $igUrl !== '') {
        $linkPost = $igUrl;
    }
    if ($igUrl === '') {
        $igUrl = $linkPost;
    }

    $timeSuffix = $hasTime ? ($dropTime . ':00') : '23:59:59';
    $dropIso    = $dropDate . 'T' . $timeSuffix;
    $timestamp  = strtotime($dropDate . ' ' . $timeSuffix);
    if ($timestamp === false) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Data/hora fora do intervalo válido.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $dedupTime = $hasTime ? $dropTime : '23:59';
    $dedupKey  = $slug . '_' . $dropDate . '_' . $dedupTime;

    $drops = ca_load_json_array($scheduledFile);
    $nowIso = gmdate('c');

    if ($action === 'update') {
        $targetUid = trim((string)($payload['uid'] ?? $payload['id'] ?? ''));
        $oldDedup  = trim((string)($payload['old_dedup_key'] ?? ''));
        $updatedItem = null;
        foreach ($drops as $idx => $existing) {
            if (!is_array($existing)) continue;
            $exId = (string)($existing['id'] ?? $existing['uid'] ?? '');
            if ($targetUid !== '' && $exId === $targetUid) {
                $updatedItem = array_merge($existing, [
                    'id'         => $exId,
                    'uid'        => $exId,
                    'slug'       => $slug,
                    'marca'      => $marca,
                    'title'      => $title,
                    'category'   => $category,
                    'drop_date'  => $dropDate,
                    'drop_time'  => $hasTime ? $dropTime : '',
                    'has_time'   => $hasTime,
                    'drop_iso'   => $dropIso,
                    'timestamp'  => $timestamp,
                    'link_post'  => $linkPost,
                    'url'        => $linkPost,
                    'ig_url'     => $igUrl,
                    'img'        => $img,
                    'source'     => 'radar',
                    'updated_at' => $nowIso,
                ]);
                $drops[$idx] = $updatedItem;
                break;
            }
        }
        if ($updatedItem === null) {
            // Evento vindo originalmente do Google Calendar ou novo override
            if ($targetUid !== '' || $oldDedup !== '') {
                ca_add_to_deleted($deletedFile, $targetUid, $oldDedup);
            }
            $newId = 'drop_' . time() . '_' . bin2hex(random_bytes(4));
            $updatedItem = [
                'id'         => $newId,
                'uid'        => $newId,
                'slug'       => $slug,
                'marca'      => $marca,
                'title'      => $title,
                'category'   => $category,
                'drop_date'  => $dropDate,
                'drop_time'  => $hasTime ? $dropTime : '',
                'has_time'   => $hasTime,
                'drop_iso'   => $dropIso,
                'timestamp'  => $timestamp,
                'link_post'  => $linkPost,
                'url'        => $linkPost,
                'ig_url'     => $igUrl,
                'img'        => $img,
                'source'     => 'radar',
                'added_by'   => 'owner',
                'created_at' => $nowIso,
                'updated_at' => $nowIso,
            ];
            array_unshift($drops, $updatedItem);
        }
        ca_remove_from_deleted($deletedFile, (string)$updatedItem['uid'], $dedupKey);
        ca_save_json_array($scheduledFile, array_values($drops));

        echo json_encode([
            'ok' => true,
            'action' => 'updated',
            'event' => $updatedItem,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    // action === 'add' ou 'approve_suggestion'
    $newId = 'drop_' . time() . '_' . bin2hex(random_bytes(4));
    $newItem = [
        'id'         => $newId,
        'uid'        => $newId,
        'slug'       => $slug,
        'marca'      => $marca,
        'title'      => $title,
        'category'   => $category,
        'drop_date'  => $dropDate,
        'drop_time'  => $hasTime ? $dropTime : '',
        'has_time'   => $hasTime,
        'drop_iso'   => $dropIso,
        'timestamp'  => $timestamp,
        'link_post'  => $linkPost,
        'url'        => $linkPost,
        'ig_url'     => $igUrl,
        'img'        => $img,
        'source'     => 'radar',
        'added_by'   => 'owner',
        'created_at' => $nowIso,
        'updated_at' => $nowIso,
    ];
    array_unshift($drops, $newItem);
    ca_remove_from_deleted($deletedFile, $newId, $dedupKey);
    ca_save_json_array($scheduledFile, array_values($drops));

    if ($action === 'approve_suggestion') {
        $sugId = trim((string)($payload['suggestion_id'] ?? $payload['id'] ?? ''));
        ca_update_suggestion_status($suggestionsFile, $sugId, 'approved');
    }

    echo json_encode([
        'ok' => true,
        'action' => 'added',
        'event' => $newItem,
        'suggestions' => ca_load_pending_suggestions($suggestionsFile),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'delete') {
    $uid      = trim((string)($payload['uid'] ?? $payload['id'] ?? ''));
    $dedupKey = trim((string)($payload['dedup_key'] ?? ''));
    $source   = trim((string)($payload['source'] ?? ''));

    if ($uid === '' && $dedupKey === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Identificador do evento ausente.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $drops = ca_load_json_array($scheduledFile);
    $kept = [];
    $removedCustom = false;
    foreach ($drops as $item) {
        if (!is_array($item)) continue;
        $iId = (string)($item['id'] ?? $item['uid'] ?? '');
        if ($uid !== '' && $iId === $uid) {
            $removedCustom = true;
            continue;
        }
        $kept[] = $item;
    }
    if ($removedCustom) {
        ca_save_json_array($scheduledFile, array_values($kept));
    }

    // Também garante ocultação caso o evento exista no Google Calendar (.ics)
    if (!$removedCustom || $source === 'gcal' || $dedupKey !== '') {
        ca_add_to_deleted($deletedFile, $uid, $dedupKey);
    }

    echo json_encode([
        'ok' => true,
        'action' => 'deleted',
        'removed_from_custom' => $removedCustom,
        'uid' => $uid,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

http_response_code(400);
echo json_encode(['ok' => false, 'error' => 'Ação desconhecida.'], JSON_UNESCAPED_UNICODE);
