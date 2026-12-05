<?php
/**
 * EMORPHOSIS — Sistema de Comentários & Feedback dos Jogos de Perfil
 * com Filtro Automático Multi-Camada + Fila de Verificação / Moderação
 *
 * Endpoints:
 *   GET  api/game_comments.php?owner_key=...                 -> Lista comentários aprovados (+ fila de moderação p/ admin/dono)
 *   POST api/game_comments.php { action: "post" | "reply" | "moderate" | "delete" | "verify_admin" }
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

$commentsFile = $storageDir . '/game_comments.json';
$usersFile    = $storageDir . '/users.json';
$authSecret   = emorphosis_runtime_secret('USER_AUTH_SECRET');
$adminSecret  = trim((string)emorphosis_config('ADMIN_DROP_TOKEN', ''));

function gc_make_user_token(string $email, string $secret): string {
    return hash_hmac('sha256', strtolower(trim($email)) . '|emorphosis_user_v1', $secret);
}

function gc_verify_user_token(string $email, string $token, string $secret): bool {
    if ($email === '' || $token === '') return false;
    return hash_equals(gc_make_user_token($email, $secret), trim($token));
}

function gc_is_admin_token_valid(string $provided, string $adminSecret): bool {
    if ($provided === '' || $adminSecret === '') return false;
    $sessionHash = hash_hmac('sha256', 'emorphosis_admin_session_v1', $adminSecret);
    return hash_equals($adminSecret, $provided) || hash_equals($sessionHash, $provided);
}

function gc_is_site_owner(array $u): bool {
    $email = strtolower(trim((string)($u['email'] ?? '')));
    $uname = strtolower(ltrim(trim((string)($u['username'] ?? '')), '@'));
    $uid   = strtolower(trim((string)($u['id'] ?? '')));
    $name  = strtolower(trim((string)($u['name'] ?? '')));
    return (
        $email === 'giovanebsouza@gmail.com' ||
        $email === 'contato@emorphosis.com.br' ||
        $uname === 'shdxwwww' ||
        $uname === 'shadow' ||
        $uname === 'emorphosis' ||
        $uid === 'usr_1c4bbe0948' ||
        $name === 'shadow'
    );
}

function gc_load_users_map(string $usersFile): array {
    if (!is_file($usersFile)) return ['by_email' => [], 'by_key' => []];
    $parsed = json_decode((string)@file_get_contents($usersFile), true);
    $list = isset($parsed['users']) && is_array($parsed['users']) ? $parsed['users'] : [];
    $byEmail = [];
    $byKey   = [];
    foreach ($list as $u) {
        if (!is_array($u)) continue;
        $em = strtolower(trim((string)($u['email'] ?? '')));
        $id = strtolower(trim((string)($u['id'] ?? '')));
        $un = strtolower(ltrim(trim((string)($u['username'] ?? '')), '@'));
        if ($em !== '') {
            $byEmail[$em] = $u;
            $byKey[$em]   = $u;
        }
        if ($id !== '') $byKey[$id] = $u;
        if ($un !== '') $byKey[$un] = $u;
    }
    return ['by_email' => $byEmail, 'by_key' => $byKey];
}

function gc_canonical_owner_key(string $rawKey, array $usersMap): string {
    $clean = strtolower(ltrim(trim($rawKey), '@'));
    if ($clean === '') return 'global_showcase';
    if (isset($usersMap['by_key'][$clean])) {
        $u = $usersMap['by_key'][$clean];
        if (!empty($u['id'])) return strtolower((string)$u['id']);
        if (!empty($u['email'])) return strtolower((string)$u['email']);
    }
    return preg_replace('/[^a-z0-9._@-]/', '_', $clean) ?: 'global_showcase';
}

function gc_load_store(string $file): array {
    if (!is_file($file)) {
        return ['comments' => [], 'rate_limits' => []];
    }
    $parsed = json_decode((string)@file_get_contents($file), true);
    if (!is_array($parsed)) {
        return ['comments' => [], 'rate_limits' => []];
    }
    return [
        'comments'    => isset($parsed['comments']) && is_array($parsed['comments']) ? $parsed['comments'] : [],
        'rate_limits' => isset($parsed['rate_limits']) && is_array($parsed['rate_limits']) ? $parsed['rate_limits'] : [],
    ];
}

function gc_save_store(string $file, array $store): void {
    @file_put_contents(
        $file,
        json_encode($store, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        LOCK_EX
    );
}

/**
 * Filtro Inteligente Multi-Camada de Segurança & Moderação (PT-BR + EN)
 * Detecta xingamentos, linguagem depreciativa/humilhante, discurso de ódio,
 * ameaças/automutilação, assédio, links maliciosos e exposição de dados,
 * inclusive variações com leetspeak (l1x0, 1d10t4), pontos (l.i.x.o) e letras repetidas.
 */
function gc_analyze_comment_safety(string $rawText): array {
    $reasons = [];
    $lower = mb_strtolower($rawText, 'UTF-8');

    $accentMap = [
        'á'=>'a','à'=>'a','ã'=>'a','â'=>'a','ä'=>'a',
        'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e',
        'í'=>'i','ì'=>'i','î'=>'i','ï'=>'i',
        'ó'=>'o','ò'=>'o','õ'=>'o','ô'=>'o','ö'=>'o',
        'ú'=>'u','ù'=>'u','û'=>'u','ü'=>'u',
        'ç'=>'c','ñ'=>'n'
    ];
    $noAccent = strtr($lower, $accentMap);

    // Versão com decodificação de leetspeak e remoção de separadores evasivos (ex.: "l.1.x.0", "b-u-r-r-o")
    $leetMap = [
        '0'=>'o', '1'=>'i', '3'=>'e', '4'=>'a', '5'=>'s',
        '7'=>'t', '@'=>'a', '$'=>'s', '!'=>'i'
    ];
    $deobf = strtr($noAccent, $leetMap);
    // Une letras isoladas separadas por ponto/traço/underline (ex: i.d.i.o.t.a -> idiota)
    $deobf = preg_replace('/(?<=\b[a-z])[._\-*]+(?=[a-z]\b)/u', '', $deobf) ?? $deobf;
    $cleanWords = preg_replace('/[^a-z0-9\s]+/u', ' ', $deobf) ?? $deobf;
    $collapsed  = preg_replace('/([a-z])\1{2,}/u', '$1', $cleanWords) ?? $cleanWords;
    $haystack   = ' ' . trim((string)preg_replace('/\s+/', ' ', $cleanWords)) . ' ';
    $haystackC  = ' ' . trim((string)preg_replace('/\s+/', ' ', $collapsed)) . ' ';
    $rawNorm    = ' ' . trim((string)preg_replace('/\s+/', ' ', preg_replace('/[^a-z0-9\s]+/u', ' ', $noAccent) ?? $noAccent)) . ' ';

    // 1. Ameaças, violência, automutilação ou incentivo a dano grave
    $harmPatterns = [
        '/\b(se mata|se mate|mata se|mate se|smt|kys|kill yourself|vai morrer|espero que morra|tomara que morra|vou te matar|vou te pegar|se enforca|se joga|suicidio|automutilacao|cortar os pulsos)\b/u',
        '/\b(estupro|estuprar|pedofil[ia|o]|abuso infantil)\b/u',
    ];
    foreach ($harmPatterns as $pat) {
        if (preg_match($pat, $haystack) || preg_match($pat, $haystackC) || preg_match($pat, $rawNorm)) {
            $reasons[] = 'Ameaça, violência ou incentivo a dano';
            break;
        }
    }

    // 2. Discurso de ódio / discriminação (racismo, LGBTfobia, capacitismo, xenofobia)
    $hatePatterns = [
        '/\b(macaco imundo|preto imundo|favelado imundo|nazist[ao]|hitler|heil|supremacia|traveco|viadinho|bichinha|sapatona|aleijado|mongoloide|autista como xingamento|retardad[oa] mental)\b/u',
        '/\b(nigger|nigga|faggot|tranny|chink|kike)\b/u',
    ];
    foreach ($hatePatterns as $pat) {
        if (preg_match($pat, $haystack) || preg_match($pat, $haystackC) || preg_match($pat, $rawNorm)) {
            $reasons[] = 'Possível discurso de ódio ou discriminação';
            break;
        }
    }

    // 3. Xingamentos, palavrões e insultos diretos (PT + EN)
    $insultWords = [
        'arrombado','arrombada','babaca','bosta','buceta','burro','burra','cacete','caralho',
        'corno','corna','cretino','cretina','cuzao','cuzona','desgracado','desgracada',
        'escroto','escrota','estupido','estupida','fdp','filho da puta','filha da puta',
        'fodase','foda se','fracassado','fracassada','idiota','imbecil','inutil',
        'lixo','merda','otario','otaria','palhaco','patetico','patetica','piranha',
        'porra','pqp','prostituta','puta','puto','retardado','retardada','ridiculo','ridicula',
        'vagabundo','vagabunda','vadia','verme','viado','vsf','vtnc','vai tomar no cu','vai se foder','vai se ferrar',
        'fuck','fucking','shit','bitch','asshole','bastard','dickhead','dumbass','loser','moron','stfu','trash','garbage'
    ];
    foreach ($insultWords as $w) {
        $q = preg_quote($w, '/');
        // Evita falso positivo em números/datas (só checa $rawNorm para siglas curtas ou $haystack para palavras >= 4 letras)
        $matched = preg_match('/\b' . $q . '\b/u', $rawNorm)
            || (strlen($w) >= 4 && (preg_match('/\b' . $q . '\b/u', $haystack) || preg_match('/\b' . $q . '\b/u', $haystackC)));
        if ($matched) {
            $reasons[] = 'Linguagem ofensiva ou xingamento';
            break;
        }
    }

    // 4. Frases depreciativas / humilhantes / desmotivadoras contra o criador ou seu jogo
    $derogatoryPhrases = [
        '/\b(jogo horrivel|mapa horrivel|ficou horrivel|coisa horrivel|muito ruim apaga|pior jogo|que jogo ruim da porra|desiste disso|desiste de criar|apaga isso|apaga esse jogo|deleta isso|deleta a conta|apaga a conta)\b/u',
        '/\b(vergonha alheia|sem talento|zero talento|ninguem liga|ninguem quer saber|perda de tempo total|nao sabe fazer nada|voce e horrivel|voce e muito ruim|trabalho porco|mal feito demais|nojento demais)\b/u',
        '/\b(worst game|delete this|you suck|no talent|pathetic game|awful game|nobody cares)\b/u',
    ];
    foreach ($derogatoryPhrases as $pat) {
        if (preg_match($pat, $rawNorm) || preg_match($pat, $haystack) || preg_match($pat, $haystackC)) {
            $reasons[] = 'Comentário depreciativo ou desmotivador';
            break;
        }
    }

    // 5. Links maliciosos / phishing / exposição de dados pessoais (CPF, telefone, executáveis)
    if (preg_match('/https?:\/\/|www\.|\.(exe|scr|bat|apk|zip|rar)\b|(bit\.ly|tinyurl|t\.me|discord\.gg)\//iu', $rawText)) {
        $reasons[] = 'Contém link externo ou arquivo não verificado';
    }
    if (preg_match('/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/', $rawText)) {
        $reasons[] = 'Possível exposição de documento pessoal (CPF)';
    }

    // 6. Flood / Spam agressivo
    if (preg_match('/(.)\1{9,}/u', $rawText)) {
        $reasons[] = 'Repetição excessiva de caracteres (spam/flood)';
    }

    $reasons = array_values(array_unique($reasons));
    return [
        'flagged' => count($reasons) > 0,
        'reasons' => $reasons,
    ];
}

$usersMap = gc_load_users_map($usersFile);
$store    = gc_load_store($commentsFile);

// ============================================================================
// GET: Retorna comentários aprovados do jogo + fila de moderação (para admin/dono)
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $rawOwner    = trim((string)($_GET['owner_key'] ?? ''));
    $ownerKey    = gc_canonical_owner_key($rawOwner, $usersMap);
    $viewerEmail = strtolower(trim((string)($_GET['viewer_email'] ?? '')));
    $viewerToken = trim((string)($_GET['viewer_token'] ?? ''));
    $adminToken  = trim((string)($_GET['admin_token'] ?? ''));

    $verifiedViewer = null;
    if ($viewerEmail !== '' && gc_verify_user_token($viewerEmail, $viewerToken, $authSecret)) {
        $verifiedViewer = $usersMap['by_email'][$viewerEmail] ?? ['email' => $viewerEmail];
    }

    $isModerator = ($verifiedViewer && gc_is_site_owner($verifiedViewer))
        || gc_is_admin_token_valid($adminToken, $adminSecret);

    $visibleComments = [];
    $moderationQueue = [];
    $ratingsSum      = 0;
    $ratingsCount    = 0;

    foreach ($store['comments'] as $c) {
        if (!is_array($c)) continue;
        $status = (string)($c['status'] ?? 'approved');
        $cOwner = (string)($c['owner_key'] ?? '');

        if ($status === 'pending_review' && $isModerator) {
            $moderationQueue[] = $c;
        }
        if ($isModerator && !empty($c['replies']) && is_array($c['replies'])) {
            foreach ($c['replies'] as $rep) {
                if (($rep['status'] ?? 'approved') === 'pending_review') {
                    $repQueueItem = $rep;
                    $repQueueItem['game_title'] = 'Resposta em: ' . (string)($c['game_title'] ?? 'Jogo');
                    $moderationQueue[] = $repQueueItem;
                }
            }
        }

        if ($cOwner !== $ownerKey) continue;

        if ($status === 'approved') {
            $pub = $c;
            unset($pub['author_email'], $pub['ip_hash'], $pub['flag_reasons']);
            // Filtra respostas internas apenas aprovadas (ou próprias pendentes do leitor)
            if (!empty($pub['replies']) && is_array($pub['replies'])) {
                $cleanReplies = [];
                foreach ($pub['replies'] as $rep) {
                    $rStatus = (string)($rep['status'] ?? 'approved');
                    $isOwnPendingRep = $verifiedViewer
                        && !empty($rep['author_email'])
                        && strtolower((string)$rep['author_email']) === $viewerEmail
                        && $rStatus === 'pending_review';
                    if ($rStatus === 'approved' || $isOwnPendingRep) {
                        $rCopy = $rep;
                        unset($rCopy['author_email'], $rCopy['ip_hash']);
                        if ($isOwnPendingRep) $rCopy['is_own_pending'] = true;
                        $cleanReplies[] = $rCopy;
                    }
                }
                $pub['replies'] = $cleanReplies;
            } else {
                $pub['replies'] = [];
            }

            $r = (int)($c['rating'] ?? 0);
            if ($r >= 1 && $r <= 5 && empty($c['is_creator_note'])) {
                $ratingsSum += $r;
                $ratingsCount++;
            }
            $visibleComments[] = $pub;
        } elseif (
            $status === 'pending_review' &&
            $verifiedViewer &&
            !empty($c['author_email']) &&
            strtolower((string)$c['author_email']) === $viewerEmail
        ) {
            $ownCopy = $c;
            unset($ownCopy['author_email'], $ownCopy['ip_hash']);
            $ownCopy['is_own_pending'] = true;
            $ownCopy['replies'] = [];
            $visibleComments[] = $ownCopy;
        }
    }

    // Notas oficiais do criador fixadas primeiro, depois mais recentes
    usort($visibleComments, static function (array $a, array $b): int {
        $aPin = !empty($a['is_pinned_note']) ? 1 : 0;
        $bPin = !empty($b['is_pinned_note']) ? 1 : 0;
        if ($aPin !== $bPin) return $bPin <=> $aPin;
        return ((int)($b['created_ts'] ?? 0)) <=> ((int)($a['created_ts'] ?? 0));
    });

    echo json_encode([
        'ok'               => true,
        'owner_key'        => $ownerKey,
        'count'            => count($visibleComments),
        'avg_rating'       => $ratingsCount > 0 ? round($ratingsSum / $ratingsCount, 1) : null,
        'ratings_count'    => $ratingsCount,
        'comments'         => $visibleComments,
        'is_moderator'     => $isModerator,
        'pending_count'    => count($moderationQueue),
        'moderation_queue' => $isModerator ? $moderationQueue : [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// ============================================================================
// POST: Novo comentário, resposta, moderação ou exclusão
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Método não permitido.']);
    exit;
}

$rawBody = file_get_contents('php://input');
$data    = json_decode((string)$rawBody, true);
if (!is_array($data)) {
    $data = $_POST;
}

$action      = strtolower(trim((string)($data['action'] ?? 'post')));
$viewerEmail = strtolower(trim((string)($data['author_email'] ?? ($data['viewer_email'] ?? ''))));
$viewerToken = trim((string)($data['author_token'] ?? ($data['viewer_token'] ?? '')));
$adminToken  = trim((string)($data['admin_token'] ?? ''));

$verifiedUser = null;
if ($viewerEmail !== '' && gc_verify_user_token($viewerEmail, $viewerToken, $authSecret)) {
    $verifiedUser = $usersMap['by_email'][$viewerEmail] ?? [
        'id'       => 'usr_' . substr(md5($viewerEmail), 0, 10),
        'email'    => $viewerEmail,
        'name'     => trim((string)($data['author_name'] ?? explode('@', $viewerEmail)[0])),
        'username' => trim((string)($data['author_username'] ?? explode('@', $viewerEmail)[0])),
        'picture'  => trim((string)($data['author_picture'] ?? '')),
    ];
}

$isModerator = ($verifiedUser && gc_is_site_owner($verifiedUser))
    || gc_is_admin_token_valid($adminToken, $adminSecret);

// 1. Moderação (Aprovar ou Rejeitar comentário retido pelo filtro)
if ($action === 'moderate') {
    if (!$isModerator) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Apenas moderadores podem aprovar ou recusar comentários em verificação.']);
        exit;
    }
    $targetId = trim((string)($data['comment_id'] ?? ''));
    $decision = strtolower(trim((string)($data['decision'] ?? '')));
    if ($targetId === '' || !in_array($decision, ['approve', 'reject'], true)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Parâmetros de moderação inválidos.']);
        exit;
    }

    $updated = false;
    foreach ($store['comments'] as $idx => $c) {
        if (($c['id'] ?? '') === $targetId) {
            if ($decision === 'approve') {
                $store['comments'][$idx]['status']       = 'approved';
                $store['comments'][$idx]['moderated_at'] = date('c');
            } else {
                array_splice($store['comments'], $idx, 1);
            }
            $updated = true;
            break;
        }
        if (!empty($c['replies']) && is_array($c['replies'])) {
            foreach ($c['replies'] as $rIdx => $rep) {
                if (($rep['id'] ?? '') === $targetId) {
                    if ($decision === 'approve') {
                        $store['comments'][$idx]['replies'][$rIdx]['status'] = 'approved';
                    } else {
                        array_splice($store['comments'][$idx]['replies'], $rIdx, 1);
                    }
                    $updated = true;
                    break 2;
                }
            }
        }
    }

    if ($updated) {
        gc_save_store($commentsFile, $store);
    }
    echo json_encode(['ok' => true, 'updated' => $updated, 'decision' => $decision]);
    exit;
}

// 2. Exclusão de comentário (Moderador, Dono do Jogo ou próprio Autor)
if ($action === 'delete') {
    $targetId = trim((string)($data['comment_id'] ?? ''));
    if ($targetId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'ID do comentário ausente.']);
        exit;
    }

    $viewerCanonical = $verifiedUser ? gc_canonical_owner_key((string)($verifiedUser['id'] ?? $verifiedUser['email']), $usersMap) : '';
    $deleted = false;

    foreach ($store['comments'] as $idx => $c) {
        if (($c['id'] ?? '') === $targetId) {
            $canDelete = $isModerator
                || ($verifiedUser && (
                    strtolower((string)($c['author_email'] ?? '')) === $viewerEmail ||
                    (string)($c['owner_key'] ?? '') === $viewerCanonical
                ));
            if (!$canDelete) {
                http_response_code(403);
                echo json_encode(['ok' => false, 'error' => 'Sem permissão para excluir este comentário.']);
                exit;
            }
            array_splice($store['comments'], $idx, 1);
            $deleted = true;
            break;
        }
    }

    if ($deleted) {
        gc_save_store($commentsFile, $store);
    }
    echo json_encode(['ok' => true, 'deleted' => $deleted]);
    exit;
}

// 3. Novo Comentário ou Resposta (passa obrigatoriamente pelo Filtro de Segurança)
if ($action === 'post' || $action === 'reply') {
    $text = trim((string)($data['text'] ?? ''));
    $text = preg_replace("/\r\n|\r/", "\n", $text) ?? $text;
    $text = preg_replace("/\n{3,}/", "\n\n", $text) ?? $text;

    if (mb_strlen($text, 'UTF-8') < 2) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Escreva pelo menos 2 caracteres no seu comentário.']);
        exit;
    }
    if (mb_strlen($text, 'UTF-8') > 800) {
        $text = mb_substr($text, 0, 800, 'UTF-8');
    }

    // Rate-limit anti-flood por IP (máx 6 mensagens a cada 60s)
    $ipRaw  = (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
    $ipHash = substr(hash_hmac('sha256', $ipRaw, $authSecret), 0, 16);
    $nowTs  = time();
    $recentHits = [];
    foreach (($store['rate_limits'][$ipHash] ?? []) as $ts) {
        if ($nowTs - (int)$ts < 60) {
            $recentHits[] = (int)$ts;
        }
    }
    if (count($recentHits) >= 6) {
        http_response_code(429);
        echo json_encode(['ok' => false, 'error' => 'Muitas mensagens seguidas. Aguarde alguns segundos antes de enviar novamente.']);
        exit;
    }
    $recentHits[] = $nowTs;
    $store['rate_limits'][$ipHash] = $recentHits;

    // Identidade do autor (conta verificada ou visitante identificado)
    if ($verifiedUser) {
        $authorName     = trim((string)($verifiedUser['name'] ?? 'Membro'));
        $authorUsername = ltrim(trim((string)($verifiedUser['username'] ?? explode('@', $viewerEmail)[0])), '@');
        $authorPic      = trim((string)($verifiedUser['picture'] ?? ''));
        $authorId       = trim((string)($verifiedUser['id'] ?? ''));
        $isVerifiedAcct = true;
    } else {
        $guestName = trim(strip_tags((string)($data['guest_name'] ?? '')));
        if (mb_strlen($guestName, 'UTF-8') < 2) {
            $guestName = 'Visitante';
        }
        $authorName     = mb_substr($guestName, 0, 36, 'UTF-8');
        $authorUsername = '';
        $authorPic      = '';
        $authorId       = '';
        $isVerifiedAcct = false;

        // O nome de visitante também passa pelo filtro!
        $nameCheck = gc_analyze_comment_safety($authorName);
        if ($nameCheck['flagged']) {
            $authorName = 'Visitante';
        }
    }

    $rawOwner = trim((string)($data['owner_key'] ?? ''));
    $ownerKey = gc_canonical_owner_key($rawOwner, $usersMap);

    $viewerCanonical = $verifiedUser
        ? gc_canonical_owner_key((string)($verifiedUser['id'] ?? $verifiedUser['email']), $usersMap)
        : '';
    $isCreator = ($verifiedUser && $viewerCanonical !== '' && $viewerCanonical === $ownerKey);

    // Executa o Filtro Automático de Segurança e Respeito
    $safety  = gc_analyze_comment_safety($text);
    $status  = $safety['flagged'] ? 'pending_review' : 'approved';
    $reasons = $safety['reasons'];

    if ($action === 'reply') {
        $parentId = trim((string)($data['parent_id'] ?? ''));
        $foundParent = -1;
        foreach ($store['comments'] as $idx => $c) {
            if (($c['id'] ?? '') === $parentId) {
                $foundParent = $idx;
                break;
            }
        }
        if ($foundParent < 0) {
            http_response_code(404);
            echo json_encode(['ok' => false, 'error' => 'Comentário original não encontrado.']);
            exit;
        }

        $replyEntry = [
            'id'              => 'rep_' . $nowTs . '_' . substr(md5($ipHash . $text . microtime()), 0, 8),
            'author_id'       => $authorId,
            'author_email'    => $verifiedUser ? $viewerEmail : '',
            'author_name'     => $authorName,
            'author_username' => $authorUsername,
            'author_picture'  => $authorPic,
            'is_verified'     => $isVerifiedAcct,
            'is_creator'      => $isCreator,
            'text'            => $text,
            'status'          => $status,
            'flag_reasons'    => $reasons,
            'ip_hash'         => $ipHash,
            'created_ts'      => $nowTs,
            'created_br'      => date('d/m/Y H:i', $nowTs),
        ];

        if (!isset($store['comments'][$foundParent]['replies']) || !is_array($store['comments'][$foundParent]['replies'])) {
            $store['comments'][$foundParent]['replies'] = [];
        }
        $store['comments'][$foundParent]['replies'][] = $replyEntry;
        gc_save_store($commentsFile, $store);

        echo json_encode([
            'ok'      => true,
            'status'  => $status,
            'flagged' => $safety['flagged'],
            'reasons' => $reasons,
            'message' => $safety['flagged']
                ? '🛡️ Sua resposta contém termos sinalizados pelo filtro de segurança e foi enviada para verificação da moderação antes de ficar pública.'
                : '✓ Resposta publicada com sucesso!',
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $allowedTags = ['feedback', 'suggestion', 'praise', 'bug', 'dev_note'];
    $tag = strtolower(trim((string)($data['tag'] ?? 'feedback')));
    if (!in_array($tag, $allowedTags, true)) {
        $tag = 'feedback';
    }
    if ($tag === 'dev_note' && !$isCreator) {
        $tag = 'feedback';
    }

    $rating = isset($data['rating']) ? (int)$data['rating'] : 0;
    if ($rating < 0 || $rating > 5 || $isCreator) {
        $rating = 0;
    }

    $gameTitle = mb_substr(trim(strip_tags((string)($data['game_title'] ?? 'Jogo do Perfil'))), 0, 80, 'UTF-8');
    $ownerName = mb_substr(trim(strip_tags((string)($data['owner_name'] ?? ''))), 0, 60, 'UTF-8');

    $commentEntry = [
        'id'              => 'cmt_' . $nowTs . '_' . substr(md5($ownerKey . $ipHash . $text . microtime()), 0, 8),
        'owner_key'       => $ownerKey,
        'owner_name'      => $ownerName,
        'game_title'      => $gameTitle,
        'author_id'       => $authorId,
        'author_email'    => $verifiedUser ? $viewerEmail : '',
        'author_name'     => $authorName,
        'author_username' => $authorUsername,
        'author_picture'  => $authorPic,
        'is_verified'     => $isVerifiedAcct,
        'is_creator_note' => $isCreator && $tag === 'dev_note',
        'is_pinned_note'  => $isCreator && $tag === 'dev_note' && !empty($data['pin_note']),
        'is_creator'      => $isCreator,
        'tag'             => $tag,
        'rating'          => $rating,
        'text'            => $text,
        'status'          => $status,
        'flag_reasons'    => $reasons,
        'ip_hash'         => $ipHash,
        'created_ts'      => $nowTs,
        'created_br'      => date('d/m/Y H:i', $nowTs),
        'replies'         => [],
    ];

    array_unshift($store['comments'], $commentEntry);
    // Mantém até 1500 comentários no arquivo
    if (count($store['comments']) > 1500) {
        $store['comments'] = array_slice($store['comments'], 0, 1500);
    }

    gc_save_store($commentsFile, $store);

    echo json_encode([
        'ok'      => true,
        'status'  => $status,
        'flagged' => $safety['flagged'],
        'reasons' => $reasons,
        'message' => $safety['flagged']
            ? '🛡️ Seu comentário foi enviado para verificação da moderação por conter termos potencialmente ofensivos, depreciativos ou sensíveis, e ficará público caso seja aprovado.'
            : '✓ Comentário publicado no mural do jogo!',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

http_response_code(400);
echo json_encode(['ok' => false, 'error' => 'Ação desconhecida.']);
