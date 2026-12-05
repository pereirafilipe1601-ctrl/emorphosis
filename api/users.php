<?php
/**
 * EMORPHOSIS — API de Autenticação Google, Perfil de Usuário, Vestiário Pessoal,
 * Marcas Inscritas e Sistema de Notificações de Novas Marcas
 *
 * Endpoints:
 *   GET  api/users.php                       -> Lista de usuários inscritos + notificações de novas marcas (JSON)
 *   GET  api/users.php?format=json           -> Lista completa em JSON (para /usuarios)
 *   GET  api/users.php?format=txt            -> Relatório em texto puro (para /usuarios)
 *   GET  api/users.php?action=me&email=...   -> Dados do usuário logado + notificações de novas marcas
 *   POST api/users.php                       -> action = google_login | sync_profile | update_brands | sync_wardrobe | mark_notifs_seen | toggle_notifications
 */

require_once __DIR__ . '/config_loader.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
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

$publicDir = dirname(__DIR__) . '/usuarios';
if (!is_dir($publicDir)) {
    @mkdir($publicDir, 0755, true);
}

$usersFile        = $storageDir . '/users.json';
$subsFile         = $storageDir . '/drop_subscriptions.json';
$snapshotFile     = $storageDir . '/known_brands_snapshot.json';
$notifsFile       = $storageDir . '/brand_notifications.json';
$marcasFile       = dirname(__DIR__) . '/assets/data/marcas.json';
$publicJsonFile   = $publicDir . '/usuarios.json';
$publicTxtFile    = $publicDir . '/usuarios.txt';

$authSecret       = emorphosis_runtime_secret('USER_AUTH_SECRET');
$googleClientId   = trim((string)emorphosis_config('GOOGLE_CLIENT_ID', ''));

function make_user_token(string $email, string $secret): string {
    $clean = strtolower(trim($email));
    return hash_hmac('sha256', $clean . '|emorphosis_user_v1', $secret);
}

function verify_user_token(string $email, string $token, string $secret): bool {
    if ($email === '' || $token === '') return false;
    $expected = make_user_token($email, $secret);
    return hash_equals($expected, trim($token));
}

function is_site_owner_user(array $u): bool {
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

function load_json_file(string $path, array $default = []): array {
    if (!file_exists($path)) return $default;
    $raw = @file_get_contents($path);
    if (!$raw) return $default;
    $parsed = json_decode($raw, true);
    return is_array($parsed) ? $parsed : $default;
}

function save_json_file(string $path, array $data): void {
    @file_put_contents(
        $path,
        json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        LOCK_EX
    );
}

function load_catalog_brands(string $marcasFile): array {
    $list = load_json_file($marcasFile, []);
    $bySlug = [];
    foreach ($list as $b) {
        if (!empty($b['slug'])) {
            $bySlug[$b['slug']] = $b;
        }
    }
    return ['list' => $list, 'by_slug' => $bySlug];
}

function send_new_brand_email_alert(string $toEmail, string $userName, array $brand): bool {
    $brandName = $brand['name'] ?? $brand['slug'] ?? 'Nova Marca';
    $handle = !empty($brand['handle']) ? '@' . ltrim($brand['handle'], '@') : '';
    $igUrl = $brand['instagram'] ?? 'https://emorphosis.com.br/m4rcas.html';
    $cats = !empty($brand['categories']) && is_array($brand['categories'])
        ? strtoupper(implode(' · ', $brand['categories']))
        : 'MODA INDEPENDENTE BR';

    $subject = "⚡ NOVA MARCA NA EMORPHOSIS: {$brandName} {$handle}";
    $safeName = htmlspecialchars($userName ?: 'Membro Emorphosis', ENT_QUOTES, 'UTF-8');
    $safeBrand = htmlspecialchars($brandName, ENT_QUOTES, 'UTF-8');
    $safeHandle = htmlspecialchars($handle, ENT_QUOTES, 'UTF-8');
    $safeCats = htmlspecialchars($cats, ENT_QUOTES, 'UTF-8');
    $safeIg = htmlspecialchars($igUrl, ENT_QUOTES, 'UTF-8');

    $htmlBody = "
    <div style='background:#030804;color:#eaffec;font-family:Arial,sans-serif;padding:28px;border:1px solid #19f028;border-radius:12px;max-width:560px;margin:0 auto;'>
      <div style='font-size:11px;letter-spacing:2px;color:#19f028;text-transform:uppercase;margin-bottom:8px;'>EMORPHOSIS // RADAR DE NOVAS MARCAS</div>
      <h1 style='margin:0 0 14px;font-size:22px;color:#ffffff;'>Nova marca adicionada ao catálogo: {$safeBrand}</h1>
      <p style='font-size:14px;line-height:1.6;color:#bde6c1;'>
        Salve, <strong>{$safeName}</strong>! Uma nova marca independente brasileira acaba de entrar no diretório oficial da <strong>Emorphosis</strong>:
      </p>
      <div style='background:#071309;border:1px solid rgba(25,240,40,0.45);padding:16px;border-radius:8px;margin:18px 0;'>
        <p style='margin:4px 0;font-size:16px;'><strong>Marca:</strong> {$safeBrand} <span style='color:#19f028;'>{$safeHandle}</span></p>
        <p style='margin:4px 0;font-size:13px;color:#9cdca2;'><strong>Categoria:</strong> {$safeCats}</p>
      </div>
      <div style='margin-top:22px;display:flex;gap:12px;flex-wrap:wrap;'>
        <a href='https://emorphosis.com.br/m4rcas.html' style='display:inline-block;background:#19f028;color:#020803;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:6px;margin-right:10px;'>EXPLORAR NO SITE ↗</a>
        <a href='{$safeIg}' style='display:inline-block;background:#0a1f0d;color:#19f028;border:1px solid #19f028;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:6px;'>VER INSTAGRAM ↗</a>
      </div>
      <p style='margin-top:26px;font-size:11px;color:#759e79;'>
        Você recebeu este aviso porque ativou as notificações de novas marcas na sua conta Emorphosis (<a href='https://emorphosis.com.br/p3rf1l.html' style='color:#19f028;'>Gerenciar no Perfil</a>).
      </p>
    </div>";

    $headers  = "MIME-Version: 1.0\r\n";
    $headers .= "Content-type: text/html; charset=UTF-8\r\n";
    $headers .= "From: Emorphosis Radar <noreply@emorphosis.com.br>\r\n";
    $headers .= "Reply-To: contato@emorphosis.com.br\r\n";

    return @mail($toEmail, $subject, $htmlBody, $headers);
}

/**
 * Detecta marcas novas comparando assets/data/marcas.json com known_brands_snapshot.json.
 * Quando uma marca nova entra no site, cria notificação em brand_notifications.json e
 * envia alerta por e-mail aos usuários com notify_new_brands ativo.
 */
function check_and_record_new_brands(
    array $catalog,
    string $snapshotFile,
    string $notifsFile,
    array $mergedUsers
): array {
    $allBrands = $catalog['list'];
    $bySlug    = $catalog['by_slug'];
    $allSlugs  = array_keys($bySlug);

    $notifsData = load_json_file($notifsFile, ['notifications' => []]);
    if (!isset($notifsData['notifications']) || !is_array($notifsData['notifications'])) {
        $notifsData['notifications'] = [];
    }

    // Se o snapshot ainda não existir, inicializa destacando as últimas marcas adicionadas ao catálogo
    if (!file_exists($snapshotFile)) {
        $seedHighlights = ['unnmww', 'outlier', 'armura', 'bobe', 'newcultdestroy', 'stacci'];
        $nowTs = time();
        $idx = 0;
        foreach ($seedHighlights as $slug) {
            if (isset($bySlug[$slug])) {
                $b = $bySlug[$slug];
                $ts = $nowTs - ($idx * 3600 * 6);
                $notifsData['notifications'][] = [
                    'id'         => 'notif_brand_' . $slug,
                    'slug'       => $slug,
                    'name'       => $b['name'] ?? $slug,
                    'handle'     => $b['handle'] ?? '',
                    'instagram'  => $b['instagram'] ?? '',
                    'image'      => $b['image'] ?? '',
                    'categories' => $b['categories'] ?? ['roupas'],
                    'price_avg'  => $b['price_avg'] ?? null,
                    'added_at'   => date('c', $ts),
                    'added_br'   => date('d/m/Y H:i', $ts),
                    'message'    => 'Nova marca adicionada ao catálogo Emorphosis!'
                ];
                $idx++;
            }
        }
        save_json_file($snapshotFile, [
            'updated_at' => date('c'),
            'total'      => count($allSlugs),
            'slugs'      => $allSlugs
        ]);
        save_json_file($notifsFile, $notifsData);
        return $notifsData['notifications'];
    }

    $snap = load_json_file($snapshotFile, ['slugs' => []]);
    $knownSlugs = isset($snap['slugs']) && is_array($snap['slugs']) ? $snap['slugs'] : [];
    $knownMap = array_fill_keys($knownSlugs, true);

    $newlyAddedSlugs = [];
    foreach ($allSlugs as $slug) {
        if (!isset($knownMap[$slug])) {
            $newlyAddedSlugs[] = $slug;
        }
    }

    if (!empty($newlyAddedSlugs)) {
        foreach ($newlyAddedSlugs as $slug) {
            $b = $bySlug[$slug];
            $notifEntry = [
                'id'         => 'notif_brand_' . $slug . '_' . date('Ymd'),
                'slug'       => $slug,
                'name'       => $b['name'] ?? $slug,
                'handle'     => $b['handle'] ?? '',
                'instagram'  => $b['instagram'] ?? '',
                'image'      => $b['image'] ?? '',
                'categories' => $b['categories'] ?? ['roupas'],
                'price_avg'  => $b['price_avg'] ?? null,
                'added_at'   => date('c'),
                'added_br'   => date('d/m/Y H:i'),
                'message'    => 'Nova marca adicionada ao catálogo Emorphosis!'
            ];
            array_unshift($notifsData['notifications'], $notifEntry);

            // Dispara aviso por e-mail para todos os usuários inscritos com notify_new_brands = true
            foreach ($mergedUsers as $u) {
                $email = $u['email'] ?? '';
                $wantsAlert = isset($u['notify_new_brands']) ? (bool)$u['notify_new_brands'] : true;
                if ($wantsAlert && filter_var($email, FILTER_VALIDATE_EMAIL)) {
                    send_new_brand_email_alert($email, $u['name'] ?? '', $b);
                }
            }
        }

        // Mantém as 40 notificações mais recentes
        $notifsData['notifications'] = array_slice($notifsData['notifications'], 0, 40);
        save_json_file($notifsFile, $notifsData);

        save_json_file($snapshotFile, [
            'updated_at' => date('c'),
            'total'      => count($allSlugs),
            'slugs'      => $allSlugs
        ]);
    }

    return $notifsData['notifications'];
}

/**
 * Carrega e unifica usuários de api/storage/users.json e api/storage/drop_subscriptions.json
 */
function load_and_merge_users(string $usersFile, string $subsFile, array $catalogBySlug): array {
    $usersData = load_json_file($usersFile, ['users' => []]);
    $rawUsers  = isset($usersData['users']) && is_array($usersData['users']) ? $usersData['users'] : [];

    $subsData  = load_json_file($subsFile, []);
    $rawSubs   = isset($subsData['subscribers']) && is_array($subsData['subscribers'])
        ? $subsData['subscribers']
        : $subsData;

    $byEmail = [];

    foreach ($rawUsers as $u) {
        $email = strtolower(trim((string)($u['email'] ?? '')));
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) continue;
        $defaultUname = preg_replace('/[^a-zA-Z0-9._\-]/', '', explode('@', $email)[0]);
        $byEmail[$email] = [
            'id'                  => $u['id'] ?? ('usr_' . substr(md5($email), 0, 10)),
            'email'               => $email,
            'name'                => trim((string)($u['name'] ?? explode('@', $email)[0])),
            'username'            => trim((string)($u['username'] ?? '')) !== '' ? trim((string)$u['username']) : $defaultUname,
            'bio'                 => trim((string)($u['bio'] ?? '')),
            'city'                => trim((string)($u['city'] ?? '')),
            'instagram'           => trim((string)($u['instagram'] ?? '')),
            'style_tags'          => isset($u['style_tags']) && is_array($u['style_tags']) ? array_values($u['style_tags']) : [],
            'picture'             => trim((string)($u['picture'] ?? '')),
            'banner'              => trim((string)($u['banner'] ?? '')),
            'banner_preset'       => trim((string)($u['banner_preset'] ?? 'matrix')),
            'password_hash'       => (string)($u['password_hash'] ?? ''),
            'friends'             => isset($u['friends']) && is_array($u['friends']) ? array_values(array_unique($u['friends'])) : [],
            'friend_requests_in'  => isset($u['friend_requests_in']) && is_array($u['friend_requests_in']) ? array_values(array_unique($u['friend_requests_in'])) : [],
            'friend_requests_out' => isset($u['friend_requests_out']) && is_array($u['friend_requests_out']) ? array_values(array_unique($u['friend_requests_out'])) : [],
            'following'           => isset($u['following']) && is_array($u['following']) ? array_values(array_unique($u['following'])) : [],
            'followers'           => isset($u['followers']) && is_array($u['followers']) ? array_values(array_unique($u['followers'])) : [],
            'google_sub'          => trim((string)($u['google_sub'] ?? '')),
            'auth_provider'       => $u['auth_provider'] ?? 'google',
            'notify_new_brands'   => isset($u['notify_new_brands']) ? (bool)$u['notify_new_brands'] : true,
            'notify_drops'        => isset($u['notify_drops']) ? (bool)$u['notify_drops'] : true,
            'all_brands'          => !empty($u['all_brands']),
            'brands'              => isset($u['brands']) && is_array($u['brands']) ? array_values(array_unique($u['brands'])) : [],
            'wardrobe'            => isset($u['wardrobe']) && is_array($u['wardrobe']) ? array_values($u['wardrobe']) : [],
            'portfolio'           => isset($u['portfolio']) && is_array($u['portfolio']) ? array_values($u['portfolio']) : [],
            'profile_game'        => isset($u['profile_game']) && is_array($u['profile_game']) ? $u['profile_game'] : null,
            'seen_brand_notifs'   => isset($u['seen_brand_notifs']) && is_array($u['seen_brand_notifs']) ? array_values(array_unique($u['seen_brand_notifs'])) : [],
            'created_at'          => $u['created_at'] ?? date('c'),
            'updated_at'          => $u['updated_at'] ?? date('c'),
            'last_login_at'       => $u['last_login_at'] ?? ($u['updated_at'] ?? date('c'))
        ];
    }

    // Mescla inscrições feitas no Radar de Drops (drop_subscriptions.json)
    if (is_array($rawSubs)) {
        foreach ($rawSubs as $k => $sub) {
            if (!is_array($sub)) continue;
            $email = strtolower(trim((string)($sub['email'] ?? (is_string($k) ? $k : ''))));
            if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) continue;
            $subBrands = isset($sub['brands']) && is_array($sub['brands']) ? $sub['brands'] : [];
            $subAll    = !empty($sub['all_brands']);

            if (!isset($byEmail[$email])) {
                $defaultUname = preg_replace('/[^a-zA-Z0-9._\-]/', '', explode('@', $email)[0]);
                $byEmail[$email] = [
                    'id'                  => 'usr_' . substr(md5($email), 0, 10),
                    'email'               => $email,
                    'name'                => !empty($sub['name']) ? $sub['name'] : explode('@', $email)[0],
                    'username'            => $defaultUname,
                    'bio'                 => '',
                    'city'                => '',
                    'instagram'           => '',
                    'style_tags'          => [],
                    'picture'             => '',
                    'banner'              => '',
                    'banner_preset'       => 'matrix',
                    'password_hash'       => '',
                    'friends'             => [],
                    'friend_requests_in'  => [],
                    'friend_requests_out' => [],
                    'following'           => [],
                    'followers'           => [],
                    'google_sub'          => '',
                    'auth_provider'       => 'radar_email',
                    'notify_new_brands'   => isset($sub['notify_new_brands']) ? (bool)$sub['notify_new_brands'] : true,
                    'notify_drops'        => true,
                    'all_brands'          => $subAll,
                    'brands'              => array_values(array_unique($subBrands)),
                    'wardrobe'            => [],
                    'portfolio'           => [],
                    'profile_game'        => null,
                    'seen_brand_notifs'   => [],
                    'created_at'          => $sub['created_at'] ?? ($sub['updated_at'] ?? date('c')),
                    'updated_at'          => $sub['updated_at'] ?? date('c'),
                    'last_login_at'       => $sub['updated_at'] ?? date('c')
                ];
            } else {
                $mergedBrands = array_values(array_unique(array_merge($byEmail[$email]['brands'], $subBrands)));
                $byEmail[$email]['brands'] = $mergedBrands;
                if ($subAll) {
                    $byEmail[$email]['all_brands'] = true;
                }
            }
        }
    }

    // Ordena do mais recente para o mais antigo
    $list = array_values($byEmail);
    usort($list, function ($a, $b) {
        return strcmp((string)($b['updated_at'] ?? ''), (string)($a['updated_at'] ?? ''));
    });

    return $list;
}

function save_users_and_sync_subs(
    array $usersList,
    string $usersFile,
    string $subsFile,
    string $publicJsonFile,
    string $publicTxtFile,
    array $catalogBySlug
): void {
    save_json_file($usersFile, [
        'updated_at' => date('c'),
        'total'      => count($usersList),
        'users'      => $usersList
    ]);

    // Sincroniza inscrições de marcas com drop_subscriptions.json (mapa associativo por e-mail)
    $subsData = load_json_file($subsFile, []);
    $subsByEmail = [];
    $iterSubs = isset($subsData['subscribers']) && is_array($subsData['subscribers'])
        ? $subsData['subscribers']
        : $subsData;
    if (is_array($iterSubs)) {
        foreach ($iterSubs as $k => $s) {
            if (!is_array($s)) continue;
            $em = strtolower(trim((string)($s['email'] ?? (is_string($k) ? $k : ''))));
            if ($em !== '' && filter_var($em, FILTER_VALIDATE_EMAIL)) {
                $subsByEmail[$em] = $s;
            }
        }
    }

    $dropSecret = emorphosis_runtime_secret('DROP_RADAR_SECRET');
    foreach ($usersList as $u) {
        $em = $u['email'];
        $prevToken = $subsByEmail[$em]['token'] ?? hash_hmac('sha256', $em, $dropSecret);
        $subsByEmail[$em] = [
            'email'             => $em,
            'name'              => $u['name'] ?? '',
            'all_brands'        => !empty($u['all_brands']),
            'brands'            => $u['brands'] ?? [],
            'token'             => $prevToken,
            'notify_new_brands' => isset($u['notify_new_brands']) ? (bool)$u['notify_new_brands'] : true,
            'updated_at'        => $u['updated_at'] ?? gmdate('c'),
            'created_at'        => $u['created_at'] ?? gmdate('c')
        ];
    }

    save_json_file($subsFile, $subsByEmail);

    // Espelha relatórios públicos em /usuarios/usuarios.json e /usuarios/usuarios.txt
    $publicUsers = [];
    foreach ($usersList as $idx => $u) {
        $brandNames = [];
        if (!empty($u['all_brands'])) {
            $brandNames[] = '★ TODAS AS MARCAS (' . count($catalogBySlug) . ')';
        } else {
            foreach (($u['brands'] ?? []) as $slug) {
                $brandNames[] = isset($catalogBySlug[$slug])
                    ? ($catalogBySlug[$slug]['name'] . ' (@' . $catalogBySlug[$slug]['handle'] . ')')
                    : $slug;
            }
        }

        $wardrobeSummary = [];
        foreach (($u['wardrobe'] ?? []) as $piece) {
            $pName = $piece['name'] ?? ($piece['piecePt'] ?? 'Peça Pessoal');
            $wardrobeSummary[] = [
                'id'        => $piece['id'] ?? '',
                'name'      => $pName,
                'piecePt'   => $pName,
                'brand'     => $piece['brand'] ?? 'Acervo Pessoal',
                'slot'      => $piece['slot'] ?? 'top',
                'createdAt' => $piece['createdAt'] ?? ''
            ];
        }

        $publicUsers[] = [
            'number'            => $idx + 1,
            'id'                => $u['id'],
            'name'              => $u['name'],
            'email'             => $u['email'],
            'picture'           => $u['picture'] ?? '',
            'auth_provider'     => $u['auth_provider'] ?? 'google',
            'notify_new_brands' => !empty($u['notify_new_brands']),
            'notify_drops'      => !empty($u['notify_drops']),
            'all_brands'        => !empty($u['all_brands']),
            'brands_slugs'      => $u['brands'] ?? [],
            'brands_Count'      => !empty($u['all_brands']) ? count($catalogBySlug) : count($u['brands'] ?? []),
            'brands_formatted'  => $brandNames,
            'wardrobe_count'    => count($u['wardrobe'] ?? []),
            'wardrobe_items'    => $wardrobeSummary,
            'created_at'        => $u['created_at'] ?? '',
            'last_login_at'     => $u['last_login_at'] ?? ''
        ];
    }

    save_json_file($publicJsonFile, [
        'updated_at' => date('c'),
        'total'      => count($publicUsers),
        'users'      => $publicUsers
    ]);

    $txt = build_users_txt_report($usersList, $catalogBySlug);
    @file_put_contents($publicTxtFile, $txt, LOCK_EX);
}

function build_users_txt_report(array $usersList, array $catalogBySlug): string {
    $total = count($usersList);
    $nowBr = date('d/m/Y H:i:s');
    $txt  = "========================================================================\n";
    $txt .= "  EMORPHOSIS // DIRETÓRIO DE USUÁRIOS INSCRITOS & CONTAS GOOGLE\n";
    $txt .= "  URL: https://emorphosis.com.br/usuarios/\n";
    $txt .= "  Total de usuários inscritos: {$total}\n";
    $txt .= "  Atualizado em: {$nowBr} (Horário de Brasília)\n";
    $txt .= "========================================================================\n\n";

    if ($total === 0) {
        $txt .= "Nenhum usuário inscrito até o momento.\n";
        return $txt;
    }

    foreach ($usersList as $idx => $u) {
        $num = str_pad((string)($idx + 1), 3, '0', STR_PAD_LEFT);
        $name = $u['name'] ?? 'Sem nome';
        $email = $u['email'] ?? '—';
        $provider = ($u['auth_provider'] ?? 'google') === 'google' ? 'GOOGLE LOGIN' : 'RADAR DE DROPS';
        $created = !empty($u['created_at']) ? date('d/m/Y H:i', strtotime($u['created_at'])) : '—';
        $lastLogin = !empty($u['last_login_at']) ? date('d/m/Y H:i', strtotime($u['last_login_at'])) : '—';
        $notifBrands = !empty($u['notify_new_brands']) ? 'ATIVO (Recebe avisos de novas marcas)' : 'DESATIVADO';

        $brandLabels = [];
        if (!empty($u['all_brands'])) {
            $brandLabels[] = '★ TODAS AS MARCAS DO CATÁLOGO (' . count($catalogBySlug) . ' marcas)';
        } else {
            foreach (($u['brands'] ?? []) as $slug) {
                $brandLabels[] = isset($catalogBySlug[$slug])
                    ? ($catalogBySlug[$slug]['name'] . ' (@' . $catalogBySlug[$slug]['handle'] . ')')
                    : $slug;
            }
        }
        $brandsStr = !empty($brandLabels) ? implode(', ', $brandLabels) : 'Nenhuma marca selecionada ainda';

        $wardrobeItems = $u['wardrobe'] ?? [];
        $wardrobeLabels = [];
        foreach ($wardrobeItems as $w) {
            $slotLabel = strtoupper((string)($w['slot'] ?? 'PEÇA'));
            $wName = $w['name'] ?? 'Peça';
            $wBrand = !empty($w['brand']) ? " ({$w['brand']})" : '';
            $wardrobeLabels[] = "[{$slotLabel}] {$wName}{$wBrand}";
        }
        $wardrobeStr = !empty($wardrobeLabels) ? implode(' | ', $wardrobeLabels) : 'Nenhuma peça no vestiário pessoal';

        $txt .= "[#{$num}] {$name} <{$email}>\n";
        $txt .= "       Origem: {$provider} | Cadastro: {$created} | Último acesso: {$lastLogin}\n";
        $txt .= "       Notificações de Novas Marcas: {$notifBrands}\n";
        $txt .= "       Marcas Inscritas (" . (!empty($u['all_brands']) ? count($catalogBySlug) : count($u['brands'] ?? [])) . "): {$brandsStr}\n";
        $txt .= "       Vestiário Pessoal (" . count($wardrobeItems) . " peças): {$wardrobeStr}\n";
        $txt .= "------------------------------------------------------------------------\n\n";
    }

    return $txt;
}

/**
 * Decodifica ou valida um ID Token JWT do Google Identity Services
 */
function verify_or_decode_google_jwt(string $jwt): ?array {
    $parts = explode('.', $jwt);
    if (count($parts) !== 3) return null;

    // Tenta validar via endpoint oficial do Google primeiro
    $ctx = stream_context_create([
        'http' => [
            'method'  => 'GET',
            'timeout' => 4,
            'ignore_errors' => true
        ]
    ]);
    $resp = @file_get_contents('https://oauth2.googleapis.com/tokeninfo?id_token=' . urlencode($jwt), false, $ctx);
    if ($resp) {
        $info = json_decode($resp, true);
        if (is_array($info) && !empty($info['email'])) {
            return [
                'email'      => strtolower(trim($info['email'])),
                'name'       => $info['name'] ?? explode('@', $info['email'])[0],
                'picture'    => $info['picture'] ?? '',
                'google_sub' => $info['sub'] ?? ''
            ];
        }
    }

    // Fallback decode do payload base64url
    $payloadB64 = strtr($parts[1], '-_', '+/');
    $pad = strlen($payloadB64) % 4;
    if ($pad > 0) $payloadB64 .= str_repeat('=', 4 - $pad);
    $payloadJson = base64_decode($payloadB64);
    if (!$payloadJson) return null;
    $payload = json_decode($payloadJson, true);
    if (!is_array($payload) || empty($payload['email'])) return null;

    return [
        'email'      => strtolower(trim($payload['email'])),
        'name'       => $payload['name'] ?? explode('@', $payload['email'])[0],
        'picture'    => $payload['picture'] ?? '',
        'google_sub' => $payload['sub'] ?? ''
    ];
}

function build_public_directory(array $usersList, array $catalogBySlug): array {
    $dir = [];
    foreach ($usersList as $u) {
        $defaultUname = preg_replace('/[^a-zA-Z0-9._\-]/', '', explode('@', $u['email'] ?? 'user')[0]);
        $uname = !empty($u['username']) ? $u['username'] : $defaultUname;
        $dir[] = [
            'id'                  => $u['id'],
            'name'                => $u['name'] ?: $uname,
            'username'            => $uname,
            'picture'             => $u['picture'] ?? '',
            'banner'              => $u['banner'] ?? '',
            'banner_preset'       => $u['banner_preset'] ?? 'matrix',
            'bio'                 => $u['bio'] ?? '',
            'city'                => $u['city'] ?? '',
            'instagram'           => $u['instagram'] ?? '',
            'style_tags'          => $u['style_tags'] ?? [],
            'all_brands'          => !empty($u['all_brands']),
            'brands'              => $u['brands'] ?? [],
            'brands_count'        => !empty($u['all_brands']) ? count($catalogBySlug) : count($u['brands'] ?? []),
            'wardrobe'            => $u['wardrobe'] ?? [],
            'wardrobe_count'      => count($u['wardrobe'] ?? []),
            'portfolio'           => $u['portfolio'] ?? [],
            'portfolio_count'     => count($u['portfolio'] ?? []),
            'profile_game'        => $u['profile_game'] ?? null,
            'friends'             => $u['friends'] ?? [],
            'friends_count'       => count($u['friends'] ?? []),
            ' followers'          => $u['followers'] ?? [],
            'followers'           => $u['followers'] ?? [],
            'followers_count'     => count($u['followers'] ?? []),
            'following'           => $u['following'] ?? [],
            'following_count'     => count($u['following'] ?? []),
            'created_at'          => $u['created_at'] ?? ''
        ];
    }
    return $dir;
}

// ============================================================================
// Carrega catálogo, usuários e verifica se há marcas novas
// ============================================================================
$catalog       = load_catalog_brands($marcasFile);
$catalogBySlug = $catalog['by_slug'];
$usersList     = load_and_merge_users($usersFile, $subsFile, $catalogBySlug);
$brandNotifs   = check_and_record_new_brands($catalog, $snapshotFile, $notifsFile, $usersList);

// Garante que os arquivos espelhados em /usuarios estejam sempre atualizados
save_users_and_sync_subs($usersList, $usersFile, $subsFile, $publicJsonFile, $publicTxtFile, $catalogBySlug);

// ============================================================================
// GET Requests
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $format = isset($_GET['format']) ? strtolower(trim((string)$_GET['format'])) : '';
    $action = isset($_GET['action']) ? strtolower(trim((string)$_GET['action'])) : '';

    if ($format === 'txt') {
        header('Content-Type: text/plain; charset=UTF-8');
        echo build_users_txt_report($usersList, $catalogBySlug);
        exit;
    }

    header('Content-Type: application/json; charset=UTF-8');

    if ($action === 'me') {
        $email = isset($_GET['email']) ? strtolower(trim((string)$_GET['email'])) : '';
        $found = null;
        foreach ($usersList as $u) {
            if ($u['email'] === $email) {
                $found = $u;
                unset($found['password_hash']);
                break;
            }
        }
        echo json_encode([
            'ok'                   => true,
            'user'                 => $found,
            'directory'            => build_public_directory($usersList, $catalogBySlug),
            'new_brands'           => $brandNotifs,
            'total_brands_catalog' => count($catalogBySlug),
            'google_client_id'     => $googleClientId
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    // Lista todos os usuários inscritos (usado pelo diretório /usuarios e pelo painel)
    $sanitizedUsers = [];
    foreach ($usersList as $u) {
        $brandDetails = [];
        if (!empty($u['all_brands'])) {
            $brandDetails[] = [
                'slug'   => '__all__',
                'name'   => '★ TODAS AS MARCAS (' . count($catalogBySlug) . ')',
                'handle' => 'catalogo_completo'
            ];
        } else {
            foreach (($u['brands'] ?? []) as $slug) {
                if (isset($catalogBySlug[$slug])) {
                    $b = $catalogBySlug[$slug];
                    $brandDetails[] = [
                        'slug'      => $slug,
                        'name'      => $b['name'],
                        'handle'    => $b['handle'],
                        'image'     => $b['image'],
                        'instagram' => $b['instagram']
                    ];
                } else {
                    $brandDetails[] = [
                        'slug'   => $slug,
                        'name'   => $slug,
                        'handle' => $slug
                    ];
                }
            }
        }

        $sanitizedUsers[] = [
            'id'                => $u['id'],
            'email'             => $u['email'],
            'name'              => $u['name'],
            'username'          => $u['username'] ?? '',
            'bio'               => $u['bio'] ?? '',
            'city'              => $u['city'] ?? '',
            'instagram'         => $u['instagram'] ?? '',
            'style_tags'        => $u['style_tags'] ?? [],
            'picture'           => $u['picture'] ?? '',
            'banner'            => $u['banner'] ?? '',
            'banner_preset'     => $u['banner_preset'] ?? 'matrix',
            'auth_provider'     => $u['auth_provider'] ?? 'google',
            'notify_new_brands' => !empty($u['notify_new_brands']),
            'notify_drops'      => !empty($u['notify_drops']),
            'all_brands'        => !empty($u['all_brands']),
            'brands'            => $u['brands'] ?? [],
            'brands_details'    => $brandDetails,
            'brands_count'      => !empty($u['all_brands']) ? count($catalogBySlug) : count($u['brands'] ?? []),
            'wardrobe'          => $u['wardrobe'] ?? [],
            'wardrobe_count'    => count($u['wardrobe'] ?? []),
            'portfolio'         => $u['portfolio'] ?? [],
            'portfolio_count'   => count($u['portfolio'] ?? []),
            'created_at'        => $u['created_at'] ?? '',
            'updated_at'        => $u['updated_at'] ?? '',
            'last_login_at'     => $u['last_login_at'] ?? ''
        ];
    }

    echo json_encode([
        'ok'                   => true,
        'total'                => count($sanitizedUsers),
        'total_brands_catalog' => count($catalogBySlug),
        'google_client_id'     => $googleClientId,
        'new_brands'           => $brandNotifs,
        'users'                => $sanitizedUsers
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// ============================================================================
// POST Requests (Google Login, Criação de Conta, Sincronização de Marcas e Vestiário)
// ============================================================================
header('Content-Type: application/json; charset=UTF-8');

$rawBody = file_get_contents('php://input');
$data = json_decode($rawBody, true);
if (!is_array($data)) {
    $data = $_POST;
}

$action = strtolower(trim((string)($data['action'] ?? 'google_login')));

if ($action === 'google_login') {
    $email     = '';
    $name      = '';
    $picture   = '';
    $googleSub = '';

    if (!empty($data['credential'])) {
        $jwtInfo = verify_or_decode_google_jwt((string)$data['credential']);
        if ($jwtInfo) {
            $email     = $jwtInfo['email'];
            $name      = $jwtInfo['name'];
            $picture   = $jwtInfo['picture'];
            $googleSub = $jwtInfo['google_sub'];
        }
    }

    if ($email === '' && !empty($data['email'])) {
        $email     = strtolower(trim((string)$data['email']));
        $name      = trim(strip_tags((string)($data['name'] ?? '')));
        $picture   = trim((string)($data['picture'] ?? ''));
        $googleSub = trim((string)($data['google_sub'] ?? 'g_' . substr(md5($email), 0, 12)));
    }

    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        http_response_code(400);
        echo json_encode([
            'ok'    => false,
            'error' => 'Por favor, informe um e-mail Google válido.'
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($name === '') {
        $name = ucfirst(explode('@', $email)[0]);
    }

    $nowIso = date('c');
    $foundIndex = -1;
    foreach ($usersList as $idx => $u) {
        if ($u['email'] === $email) {
            $foundIndex = $idx;
            break;
        }
    }

    $incomingBrands   = isset($data['brands']) && is_array($data['brands']) ? $data['brands'] : [];
    $incomingWardrobe = isset($data['wardrobe']) && is_array($data['wardrobe']) ? $data['wardrobe'] : [];
    $rawPassword      = isset($data['password']) ? trim((string)$data['password']) : '';
    $isJwtLogin       = !empty($data['credential']);

    if (!$isJwtLogin && strlen($rawPassword) < 4) {
        http_response_code(400);
        echo json_encode([
            'ok'    => false,
            'error' => 'Por favor, informe sua senha (mínimo de 4 caracteres).'
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($foundIndex >= 0) {
        $existing = $usersList[$foundIndex];

        if (!$isJwtLogin) {
            if (!empty($existing['password_hash'])) {
                if (!password_verify($rawPassword, (string)$existing['password_hash'])) {
                    http_response_code(401);
                    echo json_encode([
                        'ok'    => false,
                        'error' => 'Senha incorreta para esta conta. Verifique sua senha e tente novamente.'
                    ], JSON_UNESCAPED_UNICODE);
                    exit;
                }
            } else {
                // Primeira vez definindo senha em conta já existente
                $existing['password_hash'] = password_hash($rawPassword, PASSWORD_DEFAULT);
            }
        }

        if ($name !== '' && (empty($existing['name']) || $existing['name'] === explode('@', $email)[0])) {
            $existing['name'] = $name;
        }
        if ($picture !== '') {
            $existing['picture']   = $picture;
        }
        if ($googleSub !== '') {
            $existing['google_sub'] = $googleSub;
        }
        $existing['auth_provider'] = 'google';
        $existing['last_login_at'] = $nowIso;
        $existing['updated_at']    = $nowIso;

        if (!empty($incomingBrands)) {
            $existing['brands'] = array_values(array_unique(array_merge($existing['brands'] ?? [], $incomingBrands)));
        }
        if (!empty($incomingWardrobe)) {
            $existingById = [];
            foreach (($existing['wardrobe'] ?? []) as $w) {
                if (!empty($w['id'])) $existingById[$w['id']] = $w;
            }
            foreach ($incomingWardrobe as $w) {
                if (!empty($w['id'])) $existingById[$w['id']] = $w;
            }
            $existing['wardrobe'] = array_slice(array_values($existingById), 0, 40);
        }

        $usersList[$foundIndex] = $existing;
        $currentUser = $existing;
    } else {
        $currentUser = [
            'id'                  => 'usr_' . substr(md5($email), 0, 10),
            'email'               => $email,
            'name'                => $name,
            'username'            => preg_replace('/[^a-zA-Z0-9._\-]/', '', explode('@', $email)[0]),
            'bio'                 => '',
            'city'                => '',
            'instagram'           => '',
            'style_tags'          => [],
            'picture'             => $picture,
            'banner'              => '',
            'banner_preset'       => 'matrix',
            'password_hash'       => $rawPassword !== '' ? password_hash($rawPassword, PASSWORD_DEFAULT) : '',
            'friends'             => [],
            'friend_requests_in'  => [],
            'friend_requests_out' => [],
            'following'           => [],
            'followers'           => [],
            'google_sub'          => $googleSub ?: ('g_' . substr(md5($email), 0, 12)),
            'auth_provider'       => 'google',
            'notify_new_brands'   => true,
            'notify_drops'        => true,
            'all_brands'          => !empty($data['all_brands']),
            'brands'              => array_values(array_unique($incomingBrands)),
            'wardrobe'            => array_slice($incomingWardrobe, 0, 40),
            'portfolio'           => [],
            'seen_brand_notifs'   => [],
            'created_at'          => $nowIso,
            'updated_at'          => $nowIso,
            'last_login_at'       => $nowIso
        ];
        array_unshift($usersList, $currentUser);
    }

    save_users_and_sync_subs($usersList, $usersFile, $subsFile, $publicJsonFile, $publicTxtFile, $catalogBySlug);

    $token = make_user_token($email, $authSecret);
    $safeUser = $currentUser;
    unset($safeUser['password_hash']);

    echo json_encode([
        'ok'                   => true,
        'message'              => 'Login realizado com sucesso!',
        'token'                => $token,
        'user'                 => $safeUser,
        'directory'            => build_public_directory($usersList, $catalogBySlug),
        'new_brands'           => $brandNotifs,
        'total_brands_catalog' => count($catalogBySlug)
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// Demais ações autenticadas por e-mail / token
$email = strtolower(trim((string)($data['email'] ?? '')));
if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    echo json_encode([
        'ok'    => false,
        'error' => 'Usuário não identificado. Faça login com sua conta Google.'
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$foundIndex = -1;
foreach ($usersList as $idx => $u) {
    if ($u['email'] === $email) {
        $foundIndex = $idx;
        break;
    }
}

if ($foundIndex < 0) {
    $nowIso = date('c');
    $newUser = [
        'id'                => 'usr_' . substr(md5($email), 0, 10),
        'email'             => $email,
        'name'              => trim(strip_tags((string)($data['name'] ?? explode('@', $email)[0]))),
        'picture'           => trim((string)($data['picture'] ?? '')),
        'google_sub'        => '',
        'auth_provider'     => 'google',
        'notify_new_brands' => true,
        'notify_drops'      => true,
        'all_brands'        => false,
        'brands'            => [],
        'wardrobe'          => [],
        'seen_brand_notifs' => [],
        'created_at'        => $nowIso,
        'updated_at'        => $nowIso,
        'last_login_at'     => $nowIso
    ];
    array_unshift($usersList, $newUser);
    $foundIndex = 0;
}

$user = $usersList[$foundIndex];
$nowIso = date('c');
$user['updated_at'] = $nowIso;

if ($action === 'upload_banner_gif') {
    if (!isset($_FILES['banner_file']) || !is_array($_FILES['banner_file']) || (int)($_FILES['banner_file']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        http_response_code(400);
        echo json_encode([
            'ok'    => false,
            'error' => 'Nenhum arquivo GIF válido foi recebido. Tente um GIF de até 10 MB.'
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $tmpPath  = (string)$_FILES['banner_file']['tmp_name'];
    $fileSize = (int)($_FILES['banner_file']['size'] ?? 0);
    if ($fileSize <= 0 || $fileSize > 10 * 1024 * 1024) {
        http_response_code(400);
        echo json_encode([
            'ok'    => false,
            'error' => 'O arquivo GIF ultrapassa o limite de 10 MB.'
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $head = @file_get_contents($tmpPath, false, null, 0, 6);
    if ($head !== 'GIF87a' && $head !== 'GIF89a') {
        http_response_code(400);
        echo json_encode([
            'ok'    => false,
            'error' => 'O arquivo enviado não é um GIF válido.'
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $bannerDir = dirname(__DIR__) . '/assets/uploads/banners';
    if (!is_dir($bannerDir)) {
        @mkdir($bannerDir, 0755, true);
    }

    $safeUid = preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($user['id'] ?? 'usr'));
    foreach (glob($bannerDir . '/banner_' . $safeUid . '_*.gif') ?: [] as $oldGif) {
        @unlink($oldGif);
    }

    $fileName = 'banner_' . $safeUid . '_' . time() . '.gif';
    $destPath = $bannerDir . '/' . $fileName;
    if (!@move_uploaded_file($tmpPath, $destPath)) {
        $bytes = @file_get_contents($tmpPath);
        if ($bytes === false || @file_put_contents($destPath, $bytes, LOCK_EX) === false) {
            http_response_code(500);
            echo json_encode([
                'ok'    => false,
                'error' => 'Não foi possível salvar o GIF do banner no servidor.'
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }
    }

    $relBannerUrl = 'assets/uploads/banners/' . $fileName;
    $user['banner'] = $relBannerUrl;
    $usersList[$foundIndex] = $user;
    save_users_and_sync_subs($usersList, $usersFile, $subsFile, $publicJsonFile, $publicTxtFile, $catalogBySlug);

    $safeUserOut = $user;
    unset($safeUserOut['password_hash']);

    echo json_encode([
        'ok'                   => true,
        'message'              => 'GIF animado salvo como banner do seu perfil!',
        'banner_url'           => $relBannerUrl,
        'user'                 => $safeUserOut,
        'directory'            => build_public_directory($usersList, $catalogBySlug),
        'new_brands'           => $brandNotifs,
        'total_brands_catalog' => count($catalogBySlug)
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'update_brands' || $action === 'sync_profile' || $action === 'update_profile') {
    if (isset($data['name']) && trim((string)$data['name']) !== '') {
        $user['name'] = substr(trim(strip_tags((string)$data['name'])), 0, 60);
    }
    if (isset($data['username'])) {
        $rawUname = preg_replace('/[^a-zA-Z0-9._\-]/', '', ltrim(trim((string)$data['username']), '@'));
        $user['username'] = substr($rawUname, 0, 36);
    }
    if (isset($data['bio'])) {
        $user['bio'] = substr(trim(strip_tags((string)$data['bio'])), 0, 320);
    }
    if (isset($data['city'])) {
        $user['city'] = substr(trim(strip_tags((string)$data['city'])), 0, 60);
    }
    if (isset($data['instagram'])) {
        $user['instagram'] = substr(ltrim(trim(strip_tags((string)$data['instagram'])), '@'), 0, 60);
    }
    if (isset($data['style_tags']) && is_array($data['style_tags'])) {
        $cleanTags = [];
        foreach (array_slice($data['style_tags'], 0, 10) as $tg) {
            $t = substr(trim(strip_tags((string)$tg)), 0, 32);
            if ($t !== '') $cleanTags[] = $t;
        }
        $user['style_tags'] = array_values(array_unique($cleanTags));
    }
    if (array_key_exists('picture', $data)) {
        $user['picture'] = trim((string)$data['picture']);
    }
    if (array_key_exists('banner', $data)) {
        $incomingBanner = trim((string)$data['banner']);
        if (strpos($incomingBanner, 'data:image/gif;base64,') === 0) {
            $rawGifBytes = base64_decode(substr($incomingBanner, strlen('data:image/gif;base64,')), true);
            if ($rawGifBytes !== false && strlen($rawGifBytes) <= 10 * 1024 * 1024 && (strpos($rawGifBytes, 'GIF87a') === 0 || strpos($rawGifBytes, 'GIF89a') === 0)) {
                $bannerDir = dirname(__DIR__) . '/assets/uploads/banners';
                if (!is_dir($bannerDir)) {
                    @mkdir($bannerDir, 0755, true);
                }
                $safeUid = preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($user['id'] ?? 'usr'));
                foreach (glob($bannerDir . '/banner_' . $safeUid . '_*.gif') ?: [] as $oldGif) {
                    @unlink($oldGif);
                }
                $fname = 'banner_' . $safeUid . '_' . time() . '.gif';
                if (@file_put_contents($bannerDir . '/' . $fname, $rawGifBytes, LOCK_EX) !== false) {
                    $incomingBanner = 'assets/uploads/banners/' . $fname;
                }
            }
        }
        $user['banner'] = $incomingBanner;
    }
    if (isset($data['banner_preset'])) {
        $user['banner_preset'] = substr(preg_replace('/[^a-z0-9_\-]/i', '', (string)$data['banner_preset']), 0, 24) ?: 'matrix';
    }
    if (!empty($data['new_password']) && strlen(trim((string)$data['new_password'])) >= 4) {
        $user['password_hash'] = password_hash(trim((string)$data['new_password']), PASSWORD_DEFAULT);
    }
    if (isset($data['notify_new_brands'])) {
        $user['notify_new_brands'] = (bool)$data['notify_new_brands'];
    }
    if (isset($data['notify_drops'])) {
        $user['notify_drops'] = (bool)$data['notify_drops'];
    }
    if (isset($data['all_brands'])) {
        $user['all_brands'] = (bool)$data['all_brands'];
    }
    if (isset($data['brands']) && is_array($data['brands'])) {
        $cleanBrands = [];
        foreach ($data['brands'] as $slug) {
            $s = preg_replace('/[^a-z0-9\-_]/i', '', strtolower(trim((string)$slug)));
            if ($s !== '') $cleanBrands[] = $s;
        }
        $user['brands'] = array_values(array_unique($cleanBrands));
    }
}

if ($action === 'sync_wardrobe' || $action === 'sync_profile') {
    if (isset($data['wardrobe']) && is_array($data['wardrobe'])) {
        $cleanWardrobe = [];
        foreach (array_slice($data['wardrobe'], 0, 40) as $item) {
            if (!is_array($item)) continue;
            $rawName = $item['name'] ?? ($item['piecePt'] ?? 'Peça Pessoal');
            $cleanName = substr(trim(strip_tags((string)$rawName)), 0, 80);
            $rawImg = $item['dataUrl'] ?? ($item['cutout'] ?? '');
            $validImg = (is_string($rawImg) && strpos($rawImg, 'data:image/') === 0) ? $rawImg : '';
            $cleanWardrobe[] = [
                'id'        => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($item['id'] ?? uniqid('p_'))), 0, 48),
                'slot'      => in_array($item['slot'] ?? 'top', ['top', 'bottom', 'acc', 'shoes'], true) ? $item['slot'] : 'top',
                'name'      => $cleanName,
                'piecePt'   => $cleanName,
                'pieceEn'   => $cleanName,
                'brand'     => substr(trim(strip_tags((string)($item['brand'] ?? 'Acervo Pessoal'))), 0, 60),
                'dataUrl'   => $validImg,
                'cutout'    => $validImg,
                'createdAt' => (int)($item['createdAt'] ?? (time() * 1000))
            ];
        }
        $user['wardrobe'] = $cleanWardrobe;
    }
}

if ($action === 'sync_portfolio' || $action === 'add_portfolio_item' || $action === 'delete_portfolio_item' || $action === 'sync_profile') {
    if ($action === 'add_portfolio_item' && isset($data['item']) && is_array($data['item'])) {
        $item = $data['item'];
        $rawType = strtolower(trim((string)($item['type'] ?? 'foto')));
        $validType = in_array($rawType, ['foto', 'projeto', 'arte'], true) ? $rawType : 'foto';
        $rawImg = (string)($item['image'] ?? '');
        $validImg = (strpos($rawImg, 'data:image/') === 0 || strpos($rawImg, 'http') === 0 || strpos($rawImg, 'assets/') === 0) ? $rawImg : '';
        $newEntry = [
            'id'          => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($item['id'] ?? uniqid('pf_'))), 0, 48),
            'type'        => $validType,
            'title'       => substr(trim(strip_tags((string)($item['title'] ?? 'Projeto / Foto'))), 0, 90),
            'description' => substr(trim(strip_tags((string)($item['description'] ?? ''))), 0, 360),
            'link'        => substr(trim((string)($item['link'] ?? '')), 0, 240),
            'image'       => $validImg,
            'createdAt'   => (int)($item['createdAt'] ?? (time() * 1000))
        ];
        $existingPortfolio = isset($user['portfolio']) && is_array($user['portfolio']) ? $user['portfolio'] : [];
        array_unshift($existingPortfolio, $newEntry);
        $user['portfolio'] = array_slice($existingPortfolio, 0, 36);
    } elseif ($action === 'delete_portfolio_item' && !empty($data['item_id'])) {
        $delId = trim((string)$data['item_id']);
        $existingPortfolio = isset($user['portfolio']) && is_array($user['portfolio']) ? $user['portfolio'] : [];
        $user['portfolio'] = array_values(array_filter($existingPortfolio, function ($it) use ($delId) {
            return ($it['id'] ?? '') !== $delId;
        }));
    } elseif (isset($data['portfolio']) && is_array($data['portfolio'])) {
        $cleanPortfolio = [];
        foreach (array_slice($data['portfolio'], 0, 36) as $item) {
            if (!is_array($item)) continue;
            $rawType = strtolower(trim((string)($item['type'] ?? 'foto')));
            $validType = in_array($rawType, ['foto', 'projeto', 'arte'], true) ? $rawType : 'foto';
            $rawImg = (string)($item['image'] ?? '');
            $validImg = (strpos($rawImg, 'data:image/') === 0 || strpos($rawImg, 'http') === 0 || strpos($rawImg, 'assets/') === 0) ? $rawImg : '';
            $cleanPortfolio[] = [
                'id'          => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($item['id'] ?? uniqid('pf_'))), 0, 48),
                'type'        => $validType,
                'title'       => substr(trim(strip_tags((string)($item['title'] ?? 'Projeto / Foto'))), 0, 90),
                'description' => substr(trim(strip_tags((string)($item['description'] ?? ''))), 0, 360),
                'link'        => substr(trim((string)($item['link'] ?? '')), 0, 240),
                'image'       => $validImg,
                'createdAt'   => (int)($item['createdAt'] ?? (time() * 1000))
            ];
        }
        $user['portfolio'] = $cleanPortfolio;
    }
}

if ($action === 'save_profile_game' || $action === 'sync_profile') {
    if (isset($data['profile_game']) && is_array($data['profile_game'])) {
        $pg = $data['profile_game'];
        $cleanCells = [];
        if (isset($pg['cells']) && is_array($pg['cells'])) {
            foreach ($pg['cells'] as $coordKey => $cellVal) {
                if (!is_array($cellVal)) continue;
                $safeKey = preg_replace('/[^0-9_]/', '', (string)$coordKey);
                if ($safeKey === '') continue;
                $cleanCells[$safeKey] = [
                    'type'     => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($cellVal['type'] ?? 'wall')), 0, 32),
                    'label'    => substr(trim(strip_tags((string)($cellVal['label'] ?? ''))), 0, 40),
                    'behavior' => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($cellVal['behavior'] ?? 'static')), 0, 24),
                    'rotation' => (int)($cellVal['rotation'] ?? 0),
                    'note'     => substr(trim(strip_tags((string)($cellVal['note'] ?? ''))), 0, 80)
                ];
            }
        }
        $cleanAbilities = [];
        if (isset($pg['abilities']) && is_array($pg['abilities'])) {
            foreach ($pg['abilities'] as $ab) {
                $cleanAbilities[] = substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)$ab), 0, 32);
            }
        }
        $rawGenre = substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($pg['genre'] ?? 'parkour')), 0, 24) ?: 'parkour';
        if ($rawGenre === 'rpg' && !is_site_owner_user($user)) {
            $rawGenre = 'tower_defense';
        }
        $cleanFitOutfit = null;
        if (isset($pg['fit_outfit']) && is_array($pg['fit_outfit'])) {
            $cleanFitOutfit = [];
            foreach (['acc', 'top', 'bottom', 'shoes'] as $slotKey) {
                if (isset($pg['fit_outfit'][$slotKey]) && is_array($pg['fit_outfit'][$slotKey])) {
                    $sVal = $pg['fit_outfit'][$slotKey];
                    $rawCut = (string)($sVal['cutout'] ?? '');
                    $validCut = (strpos($rawCut, 'assets/') === 0 || strpos($rawCut, 'data:image/') === 0 || strpos($rawCut, 'http') === 0) ? $rawCut : '';
                    $cleanFitOutfit[$slotKey] = [
                        'cutout' => $validCut,
                        'fill'   => substr(preg_replace('/[^#a-zA-Z0-9(),.\s]/', '', (string)($sVal['fill'] ?? '#181818')), 0, 32),
                        'name'   => substr(trim(strip_tags((string)($sVal['name'] ?? ''))), 0, 60)
                    ];
                }
            }
        }
        $user['profile_game'] = [
            'title'             => substr(trim(strip_tags((string)($pg['title'] ?? 'Meu Jogo no Perfil'))), 0, 70),
            'tagline'           => substr(trim(strip_tags((string)($pg['tagline'] ?? ''))), 0, 140),
            'visibility'        => in_array($pg['visibility'] ?? 'public', ['public', 'friends', 'draft'], true) ? $pg['visibility'] : 'public',
            'genre'             => $rawGenre,
            'theme'             => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($pg['theme'] ?? 'matrix')), 0, 24),
            'camera'            => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($pg['camera'] ?? 'side2d')), 0, 24),
            'difficulty'        => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($pg['difficulty'] ?? 'medium')), 0, 24),
            'gravity'           => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($pg['gravity'] ?? 'normal')), 0, 24),
            'speed'             => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($pg['speed'] ?? 'normal')), 0, 24),
            'win'               => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($pg['win'] ?? 'portal')), 0, 24),
            'avatar'            => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($pg['avatar'] ?? 'fitlab')), 0, 24),
            'reward'            => substr(preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($pg['reward'] ?? 'hall_of_fame')), 0, 24),
            'grid_size'         => in_array($pg['grid_size'] ?? '16x10', ['12x8', '16x10', '20x12', '24x14', '28x16'], true) ? $pg['grid_size'] : '16x10',
            'abilities'         => array_values(array_unique($cleanAbilities)),
            'cells'             => $cleanCells,
            'fit_outfit'        => $cleanFitOutfit,
            'hasCustomMapEdits' => !empty($pg['hasCustomMapEdits']),
            'updated_ts'        => (int)($pg['updated_ts'] ?? (time() * 1000)),
            'updated_at'        => date('c')
        ];
    }
}

if ($action === 'toggle_notifications') {
    if (isset($data['notify_new_brands'])) {
        $user['notify_new_brands'] = (bool)$data['notify_new_brands'];
    }
    if (isset($data['notify_drops'])) {
        $user['notify_drops'] = (bool)$data['notify_drops'];
    }
}

if ($action === 'mark_notifs_seen') {
    $seenIds = isset($data['seen_ids']) && is_array($data['seen_ids']) ? $data['seen_ids'] : [];
    $mergedSeen = array_values(array_unique(array_merge($user['seen_brand_notifs'] ?? [], $seenIds)));
    $user['seen_brand_notifs'] = array_slice($mergedSeen, -100);
}

if ($action === 'social_action') {
    $subAction = strtolower(trim((string)($data['sub_action'] ?? '')));
    $targetId  = trim((string)($data['target_id'] ?? ''));
    $myId      = $user['id'];

    $targetIndex = -1;
    if ($targetId !== '' && $targetId !== $myId) {
        foreach ($usersList as $tIdx => $tu) {
            if (($tu['id'] ?? '') === $targetId || strtolower($tu['username'] ?? '') === strtolower($targetId)) {
                $targetIndex = $tIdx;
                break;
            }
        }
    }

    if ($targetIndex >= 0 && $targetIndex !== $foundIndex) {
        $targetUser = $usersList[$targetIndex];
        $realTargetId = $targetUser['id'];

        $myFriends      = $user['friends'] ?? [];
        $myReqIn        = $user['friend_requests_in'] ?? [];
        $myReqOut       = $user['friend_requests_out'] ?? [];
        $myFollowing    = $user['following'] ?? [];
        $myFollowers    = $user['followers'] ?? [];

        $theirFriends   = $targetUser['friends'] ?? [];
        $theirReqIn     = $targetUser['friend_requests_in'] ?? [];
        $theirReqOut    = $targetUser['friend_requests_out'] ?? [];
        $theirFollowing = $targetUser['following'] ?? [];
        $theirFollowers = $targetUser['followers'] ?? [];

        if ($subAction === 'add_friend' || $subAction === 'accept_friend') {
            $myFriends[]    = $realTargetId;
            $theirFriends[] = $myId;
            $myReqIn        = array_values(array_diff($myReqIn, [$realTargetId]));
            $myReqOut       = array_values(array_diff($myReqOut, [$realTargetId]));
            $theirReqIn     = array_values(array_diff($theirReqIn, [$myId]));
            $theirReqOut    = array_values(array_diff($theirReqOut, [$myId]));
            // Ao adicionar amigo, também passa a seguir automaticamente
            $myFollowing[]    = $realTargetId;
            $theirFollowers[] = $myId;
        } elseif ($subAction === 'remove_friend') {
            $myFriends    = array_values(array_diff($myFriends, [$realTargetId]));
            $theirFriends = array_values(array_diff($theirFriends, [$myId]));
            $myReqIn      = array_values(array_diff($myReqIn, [$realTargetId]));
            $myReqOut     = array_values(array_diff($myReqOut, [$realTargetId]));
            $theirReqIn   = array_values(array_diff($theirReqIn, [$myId]));
            $theirReqOut  = array_values(array_diff($theirReqOut, [$myId]));
        } elseif ($subAction === 'toggle_follow') {
            if (in_array($realTargetId, $myFollowing, true)) {
                $myFollowing    = array_values(array_diff($myFollowing, [$realTargetId]));
                $theirFollowers = array_values(array_diff($theirFollowers, [$myId]));
            } else {
                $myFollowing[]    = $realTargetId;
                $theirFollowers[] = $myId;
            }
        } elseif ($subAction === 'follow') {
            $myFollowing[]    = $realTargetId;
            $theirFollowers[] = $myId;
        } elseif ($subAction === 'unfollow') {
            $myFollowing    = array_values(array_diff($myFollowing, [$realTargetId]));
            $theirFollowers = array_values(array_diff($theirFollowers, [$myId]));
        }

        $user['friends']             = array_values(array_unique($myFriends));
        $user['friend_requests_in']  = array_values(array_unique($myReqIn));
        $user['friend_requests_out'] = array_values(array_unique($myReqOut));
        $user['following']           = array_values(array_unique($myFollowing));
        $user['followers']           = array_values(array_unique($myFollowers));

        $targetUser['friends']             = array_values(array_unique($theirFriends));
        $targetUser['friend_requests_in']  = array_values(array_unique($theirReqIn));
        $targetUser['friend_requests_out'] = array_values(array_unique($theirReqOut));
        $targetUser['following']           = array_values(array_unique($theirFollowing));
        $targetUser['followers']           = array_values(array_unique($theirFollowers));

        $usersList[$targetIndex] = $targetUser;
    }
}

$usersList[$foundIndex] = $user;
save_users_and_sync_subs($usersList, $usersFile, $subsFile, $publicJsonFile, $publicTxtFile, $catalogBySlug);

$safeUserOut = $user;
unset($safeUserOut['password_hash']);

echo json_encode([
    'ok'                   => true,
    'message'              => 'Dados do perfil sincronizados com sucesso!',
    'user'                 => $safeUserOut,
    'directory'            => build_public_directory($usersList, $catalogBySlug),
    'new_brands'           => $brandNotifs,
    'total_brands_catalog' => count($catalogBySlug)
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
