<?php
/**
 * EMORPHOSIS — Submissão Pública de Sugestões de Lançamentos / Radar
 *
 * Visitantes podem sugerir datas/drops pelo formulário do site, que ficam
 * registrados em drop_suggestions.jsonl para revisão + aviso por e-mail ao dono.
 * Somente o dono (via sessão autenticada de dono ou ADMIN_DROP_TOKEN) grava
 * diretamente no calendário oficial (scheduled_drops.json).
 */
declare(strict_types=1);

require_once __DIR__ . '/config_loader.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

date_default_timezone_set('America/Sao_Paulo');

$raw = file_get_contents('php://input') ?: '';
$payload = json_decode($raw, true);
if (!is_array($payload)) {
    $payload = $_POST;
}

$marca    = trim((string)($payload['marca'] ?? $payload['brand'] ?? $payload['brand_name'] ?? ''));
$category = trim((string)($payload['category'] ?? $payload['tipo'] ?? 'Drop'));
$dropDate = trim((string)($payload['drop_date'] ?? $payload['date'] ?? $payload['data'] ?? ''));
$dropTime = trim((string)($payload['drop_time'] ?? $payload['time'] ?? $payload['horario'] ?? ''));
$linkPost = trim((string)($payload['link_post'] ?? $payload['link'] ?? $payload['url'] ?? $payload['ig_link'] ?? ''));
$email    = strtolower(trim((string)($payload['email'] ?? $payload['submitter_email'] ?? '')));
$title    = trim((string)($payload['title'] ?? ''));
$notes    = trim((string)($payload['notes'] ?? $payload['detalhes'] ?? ''));

if ($marca === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dropDate)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Informe o nome da marca/evento e uma data válida.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($linkPost !== '' && !preg_match('#^https?://#i', $linkPost)) {
    $linkPost = 'https://' . ltrim($linkPost, '/');
}

$storageDir = __DIR__ . '/storage';
if (!is_dir($storageDir)) {
    @mkdir($storageDir, 0755, true);
}

$suggestion = [
    'id'         => 'sug_' . time() . '_' . bin2hex(random_bytes(4)),
    'marca'      => mb_substr($marca, 0, 120),
    'category'   => mb_substr($category !== '' ? $category : 'Drop', 0, 40),
    'title'      => mb_substr($title, 0, 160),
    'drop_date'  => $dropDate,
    'drop_time'  => preg_match('/^\d{2}:\d{2}$/', $dropTime) ? $dropTime : '',
    'has_time'   => (bool)preg_match('/^\d{2}:\d{2}$/', $dropTime),
    'link_post'  => mb_substr($linkPost, 0, 400),
    'email'      => filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : '',
    'notes'      => mb_substr($notes, 0, 500),
    'status'     => 'pending',
    'created_at' => gmdate('c'),
    'ip'         => (string)($_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? ''),
];

$suggestionsFile = $storageDir . '/drop_suggestions.jsonl';
$fp = @fopen($suggestionsFile, 'a');
if ($fp && @flock($fp, LOCK_EX)) {
    fwrite($fp, json_encode($suggestion, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
    fflush($fp);
    @flock($fp, LOCK_UN);
    fclose($fp);
} elseif ($fp) {
    fclose($fp);
}

$ownerNotify = trim((string)emorphosis_config('ADMIN_NOTIFY_EMAIL', 'contato@emorphosis.com.br')) ?: 'contato@emorphosis.com.br';
$subject = '=?UTF-8?B?' . base64_encode('EMORPHOSIS // Nova Sugestão no Radar: ' . $suggestion['marca'] . ' (' . $dropDate . ')') . '?=';
$body = '<div style="background:#050806;color:#d6ffda;padding:20px;font-family:monospace;border:1px solid #19f028;">'
    . '<h2 style="color:#39ff48;margin-top:0;">Sugestão de Evento no Calendário</h2>'
    . '<p><strong>Marca / Evento:</strong> ' . htmlspecialchars($suggestion['marca'], ENT_QUOTES, 'UTF-8') . '</p>'
    . '<p><strong>Categoria:</strong> ' . htmlspecialchars($suggestion['category'], ENT_QUOTES, 'UTF-8') . '</p>'
    . '<p><strong>Data:</strong> ' . htmlspecialchars($dropDate . ($suggestion['drop_time'] ? ' · ' . $suggestion['drop_time'] : ' (Dia todo)'), ENT_QUOTES, 'UTF-8') . '</p>'
    . ($suggestion['link_post'] !== '' ? '<p><strong>Link:</strong> ' . htmlspecialchars($suggestion['link_post'], ENT_QUOTES, 'UTF-8') . '</p>' : '')
    . ($suggestion['email'] !== '' ? '<p><strong>Enviado por:</strong> ' . htmlspecialchars($suggestion['email'], ENT_QUOTES, 'UTF-8') . '</p>' : '')
    . '<p style="margin-top:16px;"><a href="https://emorphosis.com.br/c4l3ndar10.html" style="color:#39ff48;">Abrir Gerenciador do Dono em c4l3ndar10.html ↗</a></p>'
    . '</div>';

$headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'From: Emorphosis Radar <noreply@emorphosis.com.br>',
    'X-Mailer: EmorphosisDropRadar/2.0',
];
@mail($ownerNotify, $subject, $body, implode("\r\n", $headers));

echo json_encode([
    'ok' => true,
    'pending_owner_approval' => true,
    'status' => 'pending_review',
    'suggestion_id' => $suggestion['id'],
    'message' => 'Sugestão enviada! Somente o dono da Emorphosis aprova e publica no calendário oficial.',
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
