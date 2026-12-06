<?php
/**
 * EMORPHOSIS — API Oficial do Jogo "METAMORPHOSIS // RUA VIVA"
 *
 * Funcionalidades:
 *  - GET  ?action=state             -> Retorna ranking global Top 25, mutações coletivas ativas,
 *                                      mural de pichações/chat mutante e fila de moderação (para dono/admin)
 *  - POST { action: "start_run" }   -> Emite run_id + run_token HMAC com carimbo de tempo do servidor (anti-trapaça)
 *  - POST { action: "submit_score"} -> Valida assinatura da partida, plausibilidade de tempo/telemetria e grava recorde
 *  - POST { action: "mutate_chat" } -> Analisa segurança (filtro multi-camada), retém ofensas para verificação e
 *                                      converte comentários aprovados em mutações reais no mundo do jogo + tags nos muros!
 *  - POST { action: "moderate" }    -> Moderador/Dono aprova (ativando a mutação!) ou recusa comentário retido
 *  - POST { action: "delete_chat" } -> Exclusão por Moderador/Dono ou próprio autor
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

$stateFile   = $storageDir . '/official_game_state.json';
$usersFile   = $storageDir . '/users.json';
$authSecret  = emorphosis_runtime_secret('USER_AUTH_SECRET');
$gameSecret  = hash_hmac('sha256', 'emorphosis_official_game_hmac_v1', $authSecret);
$adminSecret = trim((string)emorphosis_config('ADMIN_DROP_TOKEN', ''));
$OG_ENGINE_VER = '20261205i';

function og_approved_world_from_state(array $state): array {
    $approved = [];
    foreach (($state['mutations'] ?? []) as $m) {
        if (!is_array($m)) continue;
        if ((string)($m['status'] ?? 'approved') !== 'approved') continue;
        $approved[] = $m;
    }
    return og_compute_world_state($approved);
}

function og_make_user_token(string $email, string $secret): string {
    return hash_hmac('sha256', strtolower(trim($email)) . '|emorphosis_user_v1', $secret);
}

function og_verify_user_token(string $email, string $token, string $secret): bool {
    if ($email === '' || $token === '') return false;
    return hash_equals(og_make_user_token($email, $secret), trim($token));
}

function og_is_admin_token_valid(string $provided, string $adminSecret): bool {
    if ($provided === '' || $adminSecret === '') return false;
    $sessionHash = hash_hmac('sha256', 'emorphosis_admin_session_v1', $adminSecret);
    return hash_equals($adminSecret, $provided) || hash_equals($sessionHash, $provided);
}

function og_is_site_owner(array $u): bool {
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

function og_client_ip(): string {
    $candidates = [
        $_SERVER['HTTP_CF_CONNECTING_IP'] ?? '',
        $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '',
        $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0',
    ];
    foreach ($candidates as $raw) {
        if ($raw === '') continue;
        $first = trim(explode(',', $raw)[0]);
        if ($first !== '') return $first;
    }
    return '0.0.0.0';
}

function og_load_users_map(string $usersFile): array {
    $byEmail = [];
    if (!is_file($usersFile)) return $byEmail;
    $raw = @file_get_contents($usersFile);
    $dec = $raw ? json_decode($raw, true) : null;
    if (!is_array($dec)) return $byEmail;
    $list = isset($dec['users']) && is_array($dec['users']) ? $dec['users'] : $dec;
    foreach ($list as $u) {
        if (!is_array($u)) continue;
        $em = strtolower(trim((string)($u['email'] ?? '')));
        if ($em !== '') $byEmail[$em] = $u;
    }
    return $byEmail;
}

function og_default_state(): array {
    $seedTs = time();
    $seedBr = date('d/m/Y H:i', $seedTs);
    $seedDay = date('Y-m-d', $seedTs);
    $seedItem = [
        'id'              => 'mut_seed_01',
        'seq_num'         => 1,
        'author_name'     => 'SHADOW',
        'author_username' => 'shdxwwww',
        'author_email'    => 'giovanebsouza@gmail.com',
        'author_picture'  => '',
        'is_owner'        => true,
        'text'            => 'EMORPHOSIS NÃO SE COMPRA PRONTA — SE CONSTRÓI NA RUA. Comente aqui (1x por dia) para mudar o clima, o ritmo, os inimigos ou pintar sua frase nos muros do jogo!',
        'effect_key'      => 'aura_matrix',
        'effect_label'    => '🟢 MODO BASE · NEON MATRIX',
        'wall_tag'        => 'IDENTIDADE NÃO SE COMPRA PRONTA',
        'status'          => 'approved',
        'flag_reasons'    => [],
        'date_day'        => $seedDay,
        'created_ts'      => $seedTs,
        'created_br'      => $seedBr,
    ];
    return [
        'version'      => 2,
        'leaderboard'  => [],
        'mutations'    => [$seedItem],
        'history'      => [$seedItem],
        'history_seq'  => 1,
        'daily_limits' => [],
        'runs_used'    => [],
        'rate_limits'  => [],
    ];
}

function og_load_state(string $file): array {
    if (!is_file($file)) return og_default_state();
    $raw = @file_get_contents($file);
    $dec = $raw ? json_decode($raw, true) : null;
    if (!is_array($dec)) return og_default_state();
    if (!isset($dec['leaderboard']) || !is_array($dec['leaderboard'])) $dec['leaderboard'] = [];
    if (!isset($dec['mutations']) || !is_array($dec['mutations'])) $dec['mutations'] = og_default_state()['mutations'];
    if (!isset($dec['history']) || !is_array($dec['history'])) {
        $dec['history'] = [];
        $seq = 0;
        foreach (array_reverse($dec['mutations']) as $m) {
            if (!is_array($m)) continue;
            $seq++;
            $m['seq_num']  = $seq;
            $m['date_day'] = $m['date_day'] ?? date('Y-m-d', (int)($m['created_ts'] ?? time()));
            array_unshift($dec['history'], $m);
        }
        $dec['history_seq'] = $seq;
    }
    if (!isset($dec['history_seq'])) $dec['history_seq'] = count($dec['history']);
    if (!isset($dec['daily_limits']) || !is_array($dec['daily_limits'])) $dec['daily_limits'] = [];
    if (!isset($dec['runs_used']) || !is_array($dec['runs_used'])) $dec['runs_used'] = [];
    if (!isset($dec['rate_limits']) || !is_array($dec['rate_limits'])) $dec['rate_limits'] = [];
    return $dec;
}

function og_save_state(string $file, array $state): void {
    $fp = @fopen($file, 'c+');
    if (!$fp) return;
    if (@flock($fp, LOCK_EX)) {
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($state, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
        fflush($fp);
        flock($fp, LOCK_UN);
    }
    fclose($fp);
}

// ============================================================================
// FILTRO MULTI-CAMADA DE SEGURANÇA (mesma proteção rigorosa de game_comments)
// ============================================================================
function og_normalize_text(string $text): string {
    $s = mb_strtolower($text, 'UTF-8');
    $accents = [
        'á'=>'a','à'=>'a','ã'=>'a','â'=>'a','ä'=>'a',
        'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e',
        'í'=>'i','ì'=>'i','î'=>'i','ï'=>'i',
        'ó'=>'o','ò'=>'o','õ'=>'o','ô'=>'o','ö'=>'o',
        'ú'=>'u','ù'=>'u','û'=>'u','ü'=>'u',
        'ç'=>'c','ñ'=>'n',
    ];
    $s = strtr($s, $accents);
    $leet = ['0'=>'o','1'=>'i','!'=>'i','3'=>'e','4'=>'a','@'=>'a','5'=>'s','$'=>'s','7'=>'t','8'=>'b'];
    $s = strtr($s, $leet);
    $s = preg_replace('/([a-z])\1{2,}/', '$1$1', $s) ?? $s;
    return $s;
}

function og_analyze_safety(string $rawText): array {
    $norm    = og_normalize_text($rawText);
    $spaced  = preg_replace('/[^a-z0-9\s]/', ' ', $norm) ?? $norm;
    $spaced  = preg_replace('/\s+/', ' ', trim($spaced)) ?? trim($spaced);
    $compact = preg_replace('/[^a-z0-9]/', '', $norm) ?? '';
    $reasons = [];

    $profanity = [
        'arrombado','arrombada','babaca','bicha','boceta','bosta','buceta','burro','burra',
        'cagao','cagona','caralho','corno','corna','cretino','cretina','cuzao','cuzona',
        'desgraca','desgracado','desgracada','escroto','escrota','estupido','estupida',
        'fdp','filho da puta','filha da puta','foda se','fodase','foder','fudido','fudida',
        'idiota','imbecil','inutil','lixo','merda','otario','otaria','palhaco','patetico',
        'patetica','pau no cu','piranha','pnc','porra','prostituta','puta','puto','retardado',
        'retardada','ridiculo','ridicula','tnc','toma no cu','troxa','trouxa','vagabundo',
        'vagabunda','vai se foder','verme','vsf','vtnc','asshole','bitch','bullshit','cunt',
        'dumbass','fuck','fucker','fucking','idiot','loser','moron','motherfucker','retard',
        'shit','slut','stupid','trash','whore',
    ];
    foreach ($profanity as $w) {
        if (preg_match('/(?:^|\s)' . preg_quote($w, '/') . '(?:$|\s)/', $spaced)) {
            $reasons[] = 'Linguagem ofensiva ou xingamento';
            break;
        }
        $cw = str_replace(' ', '', $w);
        if (strlen($cw) >= 5 && strpos($compact, $cw) !== false) {
            $reasons[] = 'Linguagem ofensiva disfarçada';
            break;
        }
    }

    $derogatory = [
        'jogo lixo','jogo merda','jogo horrivel','jogo ridiculo','jogo podre','jogo bosta',
        'jogo pessimo','pior jogo','que bosta','que merda','que lixo','uma merda','um lixo',
        'desiste disso','nao serve pra nada','sem talento',
        'vergonha alheia','horrivel demais','ninguem liga','escoria',
    ];
    foreach ($derogatory as $p) {
        if (strpos($spaced, $p) !== false) {
            $reasons[] = 'Ataque pessoal ou hostilidade explícita (1ª Revisão Ética)';
            break;
        }
    }

    $harm = [
        'se mata','se mate','mata voce','vai morrer','te matar','vou te matar','merece morrer',
        'suicidio','automutilacao','nazista','nazi','hitler','macaco','crioulo','viado',
        'sapatona','traveco','aleijado','mongoloide','kill yourself','kys','smt','nigger','faggot',
    ];
    foreach ($harm as $h) {
        if (preg_match('/(?:^|\s)' . preg_quote($h, '/') . '(?:$|\s)/', $spaced)) {
            $reasons[] = 'Conteúdo potencialmente nocivo, discriminatório ou ameaça';
            break;
        }
    }

    if (preg_match('/https?:\/\/|www\.|\b[a-z0-9\-]+\.(ru|xyz|top|tk|ml|ga|cf|gq|click|exe|apk)\b/i', $rawText)) {
        $reasons[] = 'Link externo suspeito';
    }
    if (preg_match('/\b\d{3}\.?\d{3}\.?\d{3}\-?\d{2}\b/', $rawText)) {
        $reasons[] = 'Possível exposição de dado pessoal (CPF/documento)';
    }

    $reasons = array_values(array_unique($reasons));
    return ['flagged' => count($reasons) > 0, 'reasons' => $reasons];
}

// ============================================================================
// MOTOR DE METAMORFOSE V4 + REVIEW LÓGICO:
//  - Separa rigorosamente comandos de ambiente/clima/tema/física/aliado vs
//    letreiros/pichações explícitos (aspas, ':', ou verbo de escrita semântico).
//  - Nunca imprime "relampagos no ceu" ou "coloca chuva no ceu" em letreiros.
//  - Detecta contradições, comandos ambíguos ou pedidos de mecânicas novas e
//    retém em `pending_logical_review` antes de aplicar ao vivo.
// ============================================================================
function og_extract_clean_text_and_zone(string $rawText, string $explicitPreset): array {
    $clean = trim(preg_replace('/\s+/', ' ', $rawText) ?? $rawText);
    $norm  = og_normalize_text($clean);

    $presetZone = '';
    if ($explicitPreset === 'building_text') $presetZone = 'skyline_building';
    elseif ($explicitPreset === 'sky_text')  $presetZone = 'sky_billboard';
    elseif ($explicitPreset === 'road_text') $presetZone = 'road_text';
    elseif ($explicitPreset === 'wall_art')  $presetZone = 'street_wall';

    $hasStrongWriteCue = (bool)preg_match(
        '/\b(escreva|escreve|escrever|escrevi|picha|piche|pichar|grafita|grafite|grafitar|escrito|dizendo|frase|texto|mensagem|letreiro|placa|outdoor|telao|stencil|pinta|pinte|pintar)\b/',
        $norm
    );

    $extractedText   = '';
    $extractionMode  = 'none'; // quoted | colon | preset | verb_write | none
    $commandPart     = $clean;

    // 1. Aspas explícitas ("..." ou '...')
    if (preg_match('/["“”\'‘’]([^"“”\'‘’]{2,80})["“”\'‘’]/u', $clean, $qm)) {
        $extractedText  = trim($qm[1]);
        $commandPart    = trim(str_replace($qm[0], ' ', $clean));
        $extractionMode = 'quoted';
    } elseif (strpos($clean, ':') !== false) {
        // 2. Dois pontos explícitos (ex: "escreva no predio dos fundos: so para loucos")
        $parts = explode(':', $clean, 2);
        $left  = trim($parts[0]);
        $right = trim($parts[1]);
        if (mb_strlen($right, 'UTF-8') >= 2) {
            $extractedText  = $right;
            $commandPart    = $left;
            $extractionMode = 'colon';
        }
    }

    $cmdNorm = og_normalize_text($commandPart);

    // Zona mencionada na parte de comando (ou preset selecionado)
    $zone = $presetZone;
    if ($zone === '') {
        if (preg_match('/\b(predio|predios|edificio|edificios|arranha|torre|torres|fundos|fundo|atras|tras)\b/', $cmdNorm)) {
            $zone = 'skyline_building';
        } elseif (preg_match('/\b(ceu|outdoor|telao|teloes|letreiro|placa|horizonte|topo|nuvem|nuvens)\b/', $cmdNorm)) {
            $zone = 'sky_billboard';
        } elseif (preg_match('/\b(chao|asfalto|pista|estrada|calcada)\b/', $cmdNorm)) {
            $zone = 'road_text';
        } elseif (preg_match('/\b(muro|muros|parede|paredes|beco|graffiti|grafite|pichacao)\b/', $cmdNorm)) {
            $zone = 'street_wall';
        }
    }

    // Regex para remover prefixos de comando de escrita + indicação de zona
    $stripWritePrefix = static function (string $input): string {
        $res = preg_replace(
            '/^(?:por\s+favor\s+)?(?:me\s+)?(?:escreva|escreve|escrever|pinta|pinte|pintar|picha|piche|pichar|grafita|grafitar|bota|bote|botar|coloca|coloque|colocar|p[oõ]e|ponha|adiciona|adicione|adicionar|muda|mude|troca|troque|deixa|deixe)\s+(?:(?:o|a|um|uma)\s+)?(?:texto|frase|mensagem|palavra|picha[cç][aã]o|grafite|letreiro|placa|outdoor|stencil|escrito)?\s*(?:(?:no|na|nos|nas|em|pro|pra|para)\s+(?:(?:os?|as?)\s+)?(?:pr[eé]dios?|edif[ií]cios?|torres?|arranha[\s\-]?c[eé]us?|muros?|paredes?|becos?|ruas?|c[eé]u|outdoors?|tel[aã]o|tel[oõ]es|letreiros?|placas?|horizonte|topo|ch[aã]o|asfalto|pista|estrada)(?:\s+(?:dos?|das?|de|ao)\s+(?:fundos?|tr[aá]s|atras|rua|cidade|c[eé]u))*\s*)?(?:para|como|dizendo|escrito|que\s+diga)?\s*[:\-–—]?\s*/iu',
            '',
            $input
        );
        return trim((string)$res, " \t\n\r\0\x0B\"'“”‘’:-");
    };

    // 3. Preset explícito de texto ou verbo forte de escrita ("escreva no muro ...")
    if ($extractedText === '' && ($presetZone !== '' || $hasStrongWriteCue)) {
        $stripped = $stripWritePrefix($clean);
        if ($stripped !== '' && mb_strtolower($stripped, 'UTF-8') !== mb_strtolower($clean, 'UTF-8') && mb_strlen($stripped, 'UTF-8') >= 2) {
            $extractedText  = $stripped;
            $extractionMode = $presetZone !== '' ? 'preset' : 'verb_write';
            // Recalcula parte de comando removendo o texto extraído
            $pos = mb_strripos($clean, $stripped, 0, 'UTF-8');
            if ($pos !== false) {
                $commandPart = trim(mb_substr($clean, 0, $pos, 'UTF-8'));
                $cmdNorm     = og_normalize_text($commandPart);
            }
        } elseif ($presetZone !== '') {
            $extractedText  = $clean;
            $extractionMode = 'preset';
            $commandPart    = '';
            $cmdNorm        = '';
        }
    }

    if ($extractedText !== '') {
        $extractedText = trim($extractedText, " \t\n\r\0\x0B\"'“”‘’");
        $extractedText = mb_strtoupper(mb_substr($extractedText, 0, 52, 'UTF-8'), 'UTF-8');
        if ($zone === '') {
            $zone = 'street_wall';
        }
    }

    return [
        'clean_text'     => $extractedText,
        'text_zone'      => $zone,
        'command_norm'   => $cmdNorm,
        'has_write_cue'  => $hasStrongWriteCue,
        'extraction_mode'=> $extractionMode,
    ];
}

function og_parse_metamorphosis(string $rawText, string $explicitPreset = 'auto', bool $isSloganFallbackAllowed = true): array {
    $presetLabels = [
        'rain_on'          => '🌧️ + CHUVA ÁCIDA NEON',
        'rain_off'         => '🌙 - LIMPAR CHUVA',
        'fog_on'           => '🌫️ + NEBLINA DE BECO',
        'fog_off'          => '✨ - DISSIPAR NEBLINA',
        'lightning_on'     => '🌩️ + RELÂMPAGOS NO CÉU',
        'lightning_off'    => '🌌 - SEM RELÂMPAGOS',
        'big_moon_on'      => '🌕 + LUA GIGANTE NEON',
        'big_moon_off'     => '🌑 - LUA NORMAL',
        'stars_on'         => '✨ + CÉU ESTRELADO',
        'stars_off'        => '🌑 - SEM ESTRELAS',
        'glitch_on'        => '📺 + PULSO CRT / GLITCH',
        'glitch_off'       => '🧼 - REMOVER GLITCH CRT',
        'buildings_fire_on'=> '🔥 + PRÉDIOS EM CHAMAS',
        'buildings_fire_off'=> '🧯 - APAGAR FOGO DOS PRÉDIOS',
        'road_fire_on'     => '🌋 + FOGO NO ASFALTO',
        'road_fire_off'    => '🧯 - APAGAR FOGO DA ESTRADA',
        'meteors_on'       => '☄️ + CHUVA DE METEOROS',
        'meteors_off'      => '🌌 - SEM METEOROS',
        'snow_on'          => '❄️ + NEVASCA NEON',
        'snow_off'         => '☀️ - SEM NEVE',
        'helicopters_on'   => '🚁 + HELICÓPTEROS & HOLOFOTES',
        'helicopters_off'  => '🌌 - SEM HELICÓPTEROS',
        'aurora_on'        => '🌌 + AURORA CYBER NO CÉU',
        'aurora_off'       => '🌑 - SEM AURORA',
        'quake_on'         => '🌍 + TERREMOTO NA CIDADE',
        'quake_off'        => '🧱 - CIDADE ESTÁVEL',
        'theme_punk'       => '💜 PALETA PUNK MAGENTA',
        'theme_blood'      => '❤️ PALETA ALERTA VERMELHO',
        'theme_noir'       => '🤍 PALETA NOIR UNDERGROUND',
        'theme_cyan'       => '🩵 PALETA CIANO CYBER',
        'theme_amber'      => '🧡 PALETA ÂMBAR NOTURNO',
        'theme_matrix'     => '🟢 PALETA EMORPHOSIS MATRIX',
        'gravity_low'      => '🪐 GRAVIDADE LUNAR',
        'gravity_normal'   => '⚓ GRAVIDADE PADRÃO',
        'speed_turbo'      => '⚡ RITMO TURBO',
        'speed_chill'      => '🎧 RITMO CHILL',
        'speed_normal'     => '🎚️ RITMO PADRÃO',
        'enemies_more'     => '🚨 + SENTINELAS NA RUA',
        'enemies_less'     => '🕊️ - MENOS SENTINELAS',
        'enemies_stronger' => '💀 + INIMIGOS MAIS FORTES',
        'enemies_normal'   => '🔰 - INIMIGOS FORÇA PADRÃO',
        'boss_on'          => '👑 + BOSS: ARQUITETO CINZA (ESCUDO + PARRY)',
        'boss_inferno'     => '🔥👑 + BOSS: COLOSSO INFERNAL (METEOROS + LAVA)',
        'boss_glitch'      => '👾👑 + BOSS: VÍRUS GLITCH (CLONES + TELEPORTE)',
        'boss_titan'       => '🤖👑 + BOSS: MECHA TITAN (LASER ALTO/BAIXO)',
        'boss_off'         => '🏳️ - SEM BOSS ESPECIAL',
        'power_wave'       => '⚡ + PODER: ONDA DE ENERGIA',
        'power_shield'     => '🛡️ + PODER: ESCUDO NEON',
        'power_dash'       => '🪽 + PODER: PULO TRIPLO & DASH',
        'power_magnet'     => '🧲 + PODER: ÍMÃ DE LOOT',
        'power_fire'       => '🔥 + PODER: CHAMAS DO ASFALTO',
        'power_lightning'  => '⚡ + PODER: RAIO EM CADEIA',
        'power_slowmo'     => '⏱️ + PODER: CRONO-REFLEXO',
        'power_clear'      => '🚫 - REMOVER PODERES EXTRAS',
        'road_gaps_on'     => '🕳️ + FENDAS NA ESTRADA',
        'road_gaps_off'    => '🛣️ - ESTRADA INTEIRA',
        'buildings_more'   => '🏙️ + MAIS PRÉDIOS NO FUNDO',
        'buildings_less'   => '🏚️ - MENOS PRÉDIOS NO FUNDO',
        'buildings_normal' => '🏘️ - PRÉDIOS PADRÃO',
        'loot_more'        => '🎨 + SPRAYS & RETALHOS 1OF1',
        'companion_crow'   => '🐦‍⬛ + CORVO ALIADO (ATAQUE AÉREO)',
        'companion_drone'  => '🛸 + DRONE ALIADO (LASER + INTERCEPTA)',
        'companion_hound'  => '🐺 + LOBO DE RUA ALIADO (INVESTIDA)',
        'companion_none'   => '🚫 - SEM COMPANHEIRO',
        'building_text'    => '🏢 PRÉDIO DOS FUNDOS',
        'sky_text'         => '🌆 LETREIRO NO CÉU',
        'road_text'        => '🛣️ STENCIL NO ASFALTO',
        'wall_art'         => '🧱 PICHAÇÃO NO MURO',
        'clear_texts'      => '🧽 - LIMPAR TEXTOS DO CENÁRIO',
        'custom_rule'      => '🧬 + COMANDO CUSTOMIZADO',
    ];

    $mechanicDetails = [
        'companion_crow'     => 'Corvo aliado entra em combate real: mergulha em rasante para destruir sentinelas/barreiras, causa dano no Boss e coleta loot aéreo.',
        'companion_drone'    => 'Drone aliado mira com laser e dispara rajadas de plasma contra inimigos/barreiras, além de interceptar projéteis do Boss.',
        'companion_hound'    => 'Lobo/fera de rua corre ao seu lado, salta fendas automaticamente e dá investidas rasgando inimigos e barreiras no chão.',
        'boss_on'            => 'Boss Arquiteto Cinza com mecânica única: Escudo de Frequência (quebre pulando na cabeça ou refletindo o orbe dourado com ⚡ GOLPE para 2x de dano) + ondas sísmicas.',
        'boss_inferno'       => 'Boss Colosso Infernal com mecânica única: bolas de fogo parabólicas que criam poças de lava na rua + chuva de meteoros telegrafada na Fase 2.',
        'boss_glitch'        => 'Boss Vírus Glitch com mecânica única: teleporte pela arena + clones holográficos (acerte o núcleo real para estilhaçar os clones e atordoá-lo).',
        'boss_titan'         => 'Boss Mecha Titan com mecânica única: canhão laser de tela inteira em faixa ALTA (use ↓ SLIDE) ou BAIXA (use ↑ PULO) + drones de escolta.',
        'buildings_fire_on'  => 'Cenário dinâmico: labaredas animadas nos telhados e janelas dos prédios dos fundos, fumaça ascendente, clarão quente e brasas voando pelo céu.',
        'road_fire_on'       => 'Asfalto incendiado com rachaduras de lava brilhantes e labaredas interativas na pista.',
        'meteors_on'         => 'Chuva de meteoros flamejantes riscando o céu e impactos telegrafados na rua para desviar.',
        'snow_on'            => 'Nevasca neon com flocos caindo e topos gelados nos prédios.',
        'helicopters_on'     => 'Helicópteros de patrulha sobrevoando o skyline com holofotes varrendo os prédios e a rua.',
        'aurora_on'          => 'Aurora cyberpunk ondulante iluminando o céu noturno.',
        'quake_on'           => 'Terremotos periódicos com tremores na cidade e estilhaços subindo do asfalto.',
        'power_fire'         => 'Seus golpes lançam ondas flamejantes que incendeiam inimigos/boss causando dano contínuo (🔥).',
        'power_lightning'    => 'Seus golpes disparam raios em cadeia atingindo múltiplos inimigos e drones próximos.',
        'power_slowmo'       => 'Crono-reflexo automático: desacelera brevemente o tempo quando inimigos ou ataques do Boss se aproximam.',
    ];

    $textInfo       = og_extract_clean_text_and_zone($rawText, $explicitPreset);
    $cleanText      = $textInfo['clean_text'];
    $textZone       = $textInfo['text_zone'];
    $cmdNorm        = $textInfo['command_norm'];
    $extractionMode = $textInfo['extraction_mode'];
    $fullNorm       = og_normalize_text($rawText);

    $effects       = [];
    $labels        = [];
    $mechanics     = [];
    $reviewReasons = [];

    $addEff = static function (string $key) use (&$effects, &$labels, &$mechanics, $presetLabels, $mechanicDetails): void {
        if (!in_array($key, $effects, true) && isset($presetLabels[$key])) {
            $effects[] = $key;
            $labels[]  = $presetLabels[$key];
            if (isset($mechanicDetails[$key])) {
                $mechanics[] = $mechanicDetails[$key];
            }
        }
    };

    // 1. Se preset explícito não-textual foi escolhido no seletor
    $isTextPreset = in_array($explicitPreset, ['building_text', 'sky_text', 'road_text', 'wall_art'], true);
    if ($explicitPreset !== '' && $explicitPreset !== 'auto' && !$isTextPreset && isset($presetLabels[$explicitPreset])) {
        $addEff($explicitPreset);
    }

    // 2. Avalia comandos por cláusula para suportar negações e combinações ricas
    // Ex: "adicionar um corvo aliado para destruir inimigos e colocar fogo nos predios"
    $scan = ($cleanText !== '') ? $cmdNorm : $fullNorm;
    $scanProtected = str_replace('preto e branco', 'preto_e_branco', $scan);
    $clauses = preg_split('/\s*(?:,|;|\+|\.|\be\b|\bmas\b)\s*/', $scanProtected) ?: [$scanProtected];

    foreach ($clauses as $clause) {
        $clause = trim(str_replace('preto_e_branco', 'preto e branco', $clause));
        if ($clause === '') continue;

        $hasRemove = (bool)preg_match('/\b(tirar|tira|remover|remove|apagar|apaga|sem|desativar|desativa|desliga|desligar|parar|limpar|limpa|menos|tirando)\b/', $clause);
        $hasAdd    = (bool)preg_match('/\b(coloca|coloque|colocar|bota|bote|botar|poe|ponha|adiciona|adicione|adicionar|ativa|ativo|ativar|liga|ligar|deixa|deixe|muda|troca|mais|cria|crie|criar|invoca|invocar|incendi\w*)\b/', $clause);
        $isRemove  = $hasRemove && !$hasAdd;
        if ($hasRemove && $hasAdd) {
            $isRemove = (bool)preg_match('/\b(tirar|tira|remover|remove|apagar|apaga|sem|desativar|desativa|desliga|desligar|parar|limpar|limpa|menos)\s+(?:o|a|os|as|um|uma)?\s*[a-z]/', $clause);
        }

        if (preg_match('/\b(apaga|apagar|limpa|limpar|tira|tirar|remove|remover)\b.*\b(textos?|frases?|pichac\w*|letreiros?|placas?|outdoors?)\b/', $clause)) {
            $addEff('clear_texts');
            $cleanText = '';
            continue;
        }

        $matchedBuildingFire = false;
        $matchedRoadFire     = false;
        $matchedBoss         = false;
        $matchedAlly         = false;
        $matchedFirePower    = false;

        // A. Prédios pegando fogo / cidade em chamas
        if (
            (preg_match('/\b(fogo|chama|chamas|incendio|incendi\w*|queimando|queimar|em\s+chamas|pegando\s+fogo|labareda\w*|brasas)\b/', $clause)
                && preg_match('/\b(predio|predios|edificio|edificios|torre|torres|skyline|telhado|telhados|janela|janelas|cidade|cenario|fundo|fundos)\b/', $clause))
            || preg_match('/\b(incendiar\s+(?:os\s+)?predios|predios\s+em\s+chamas|predios\s+pegando\s+fogo)\b/', $clause)
        ) {
            $addEff($isRemove ? 'buildings_fire_off' : 'buildings_fire_on');
            $matchedBuildingFire = true;
        }

        // B. Fogo / lava no asfalto / estrada
        if (
            preg_match('/\b(fogo|chama|chamas|lava|magma|queimando|em\s+chamas|pegando\s+fogo)\b/', $clause)
            && preg_match('/\b(estrada|asfalto|pista|chao|rua)\b/', $clause)
        ) {
            $addEff($isRemove ? 'road_fire_off' : 'road_fire_on');
            $matchedRoadFire = true;
        }

        // C. Novos Cenários & Eventos Climáticos
        if (preg_match('/\b(meteoro|meteoros|cometa|cometas|asteroide|asteroides|chuva\s+de\s+fogo|bolas?\s+de\s+fogo)\b/', $clause) && !preg_match('/\b(boss|chefe|chefao)\b/', $clause)) {
            $addEff($isRemove ? 'meteors_off' : 'meteors_on');
        }
        if (preg_match('/\b(neve|nevar|nevando|nevasca|flocos?|snow)\b/', $clause)) {
            $addEff($isRemove ? 'snow_off' : 'snow_on');
        }
        if (preg_match('/\b(helicoptero|helicopteros|holofote|holofotes|patrulha\s+aerea)\b/', $clause)) {
            $addEff($isRemove ? 'helicopters_off' : 'helicopters_on');
        }
        if (preg_match('/\b(aurora|boreal|portal\s+no\s+ceu|nebulosa|galaxia)\b/', $clause)) {
            $addEff($isRemove ? 'aurora_off' : 'aurora_on');
        }
        if (preg_match('/\b(terremoto|terremotos|tremor|tremores|abalo\s+sismico)\b/', $clause)) {
            $addEff($isRemove ? 'quake_off' : 'quake_on');
        }

        if (preg_match('/\b(chuva|chuvas|chover|chuvoso|chuvosa|tempestade|toro|garoa|rain)\b/', $clause) && !preg_match('/\bchuva\s+de\s+(fogo|meteoro|meteoros)\b/', $clause)) {
            $addEff($isRemove ? 'rain_off' : 'rain_on');
        }
        if (preg_match('/\b(raio|raios|trovao|trovoes|relampago|relampagos|trovoada|lightning)\b/', $clause) && !preg_match('/\b(poder|ataque|golpe|cadeia)\b/', $clause)) {
            $addEff($isRemove ? 'lightning_off' : 'lightning_on');
        }
        if (preg_match('/\b(neblina|fumaca|nevoa|cerração|cerracao|smoke|fog)\b/', $clause)) {
            $addEff($isRemove ? 'fog_off' : 'fog_on');
        }
        if (preg_match('/\b(estrela|estrelas|estrelado|constelacao)\b/', $clause)) {
            $addEff($isRemove ? 'stars_off' : 'stars_on');
        }
        if (preg_match('/\b(lua grande|lua gigante|lua cheia|super lua|superlua)\b/', $clause)) {
            $addEff($isRemove ? 'big_moon_off' : 'big_moon_on');
        }
        if (preg_match('/\b(glitch|crt|estatica|distorcao|psicodel\w*)\b/', $clause) && !preg_match('/\b(boss|chefe|chefao)\b/', $clause)) {
            $addEff($isRemove ? 'glitch_off' : 'glitch_on');
        }

        // D. Paletas (nunca dispara theme_blood por acidente quando o pedido é fogo nos prédios/estrada ou boss/poder de fogo!)
        if (preg_match('/\b(roxo|roxa|magenta|punk|violeta|lilas|rosa)\b/', $clause)) {
            $addEff('theme_punk');
        }
        if (preg_match('/\b(vermelho|vermelha|sangue|revolta|riot)\b/', $clause)) {
            $addEff('theme_blood');
        } elseif (
            preg_match('/\b(fogo|chamas)\b/', $clause)
            && !$matchedBuildingFire && !$matchedRoadFire
            && !preg_match('/\b(boss|chefe|chefao|poder|habilidade|golpe|ataque|meteoro|dragao|estrada|predio)\b/', $clause)
            && preg_match('/\b(paleta|tema|cor|cores|visual|tudo)\b/', $clause)
        ) {
            $addEff('theme_blood');
        }
        if (preg_match('/\b(ciano|azul|cyber blue|ice)\b/', $clause)) {
            $addEff('theme_cyan');
        }
        if (preg_match('/\b(ambar|dourado|dourada|laranja|ouro|gold)\b/', $clause)) {
            $addEff('theme_amber');
        }
        if (preg_match('/\b(preto e branco|noir|monocrom\w*|pb)\b/', $clause)) {
            $addEff('theme_noir');
        }
        if (preg_match('/\b(verde|matrix|original)\b/', $clause)) {
            $addEff('theme_matrix');
        }

        // E. Física & Ritmo
        if (preg_match('/\b(gravidade|lunar|voar|flutuar|pulo alto)\b/', $clause)) {
            $addEff($isRemove ? 'gravity_normal' : 'gravity_low');
        }
        if (preg_match('/\b(rapido|rapida|turbo|adrenalina|acelerar|frenetico|veloz)\b/', $clause) && !preg_match('/\b(inimigo|inimigos|sentinela|sentinelas)\b/', $clause)) {
            $addEff('speed_turbo');
        } elseif (preg_match('/\b(lento|lenta|calmo|calma|chill|devagar|suave)\b/', $clause) && !preg_match('/\b(tempo\s+lento|camera\s+lenta|poder|reflexo)\b/', $clause)) {
            $addEff('speed_chill');
        } elseif (preg_match('/\bvelocidade\s+(?:normal|padrao)\b/', $clause)) {
            $addEff('speed_normal');
        }

        // F. Boss Especial com 4 Arquétipos e Mecânicas Únicas!
        if (preg_match('/\b(boss|chefe|chefao|miniboss|mega\s+sentinela|arquiteto|colosso|dragao\s+boss)\b/', $clause)) {
            $matchedBoss = true;
            if ($isRemove) {
                $addEff('boss_off');
            } elseif (preg_match('/\b(fogo|chama|chamas|inferno|infernal|dragao|lava|vulcao|incendi\w*|meteoro)\b/', $clause)) {
                $addEff('boss_inferno');
            } elseif (preg_match('/\b(glitch|virus|hacker|fantasma|sombra|espectro|cyber|clone|clones|teleporte|holograma)\b/', $clause)) {
                $addEff('boss_glitch');
            } elseif (preg_match('/\b(robo|mecha|laser|gigante|maquina|tanque|titan|tita|blindado|canhao)\b/', $clause)) {
                $addEff('boss_titan');
            } else {
                $addEff('boss_on');
            }
        }

        // G. Companheiros Aliados Ativos (Combate Real!)
        if (preg_match('/\b(corvo|passaro|ave|aguia|falcao|coruja|fenix|crow)\b/', $clause)) {
            $matchedAlly = true;
            $addEff($isRemove ? 'companion_none' : 'companion_crow');
        } elseif (preg_match('/\b(drone\s+aliado|mini\s+drone|drone\s+companheiro|drone\s+que\s+(?:atira|ajuda|ataca)|robozinho|drone\s+amigo)\b/', $clause)) {
            $matchedAlly = true;
            $addEff($isRemove ? 'companion_none' : 'companion_drone');
        } elseif (preg_match('/\b(lobo|cachorro|cao|gato|pantera|tigre|fera|wolf|hound|pet\s+aliado)\b/', $clause)) {
            $matchedAlly = true;
            $addEff($isRemove ? 'companion_none' : 'companion_hound');
        } elseif (preg_match('/\b(companheiro|aliado)\b/', $clause)) {
            $matchedAlly = true;
            if ($isRemove) {
                $addEff('companion_none');
            } elseif (!$matchedBoss) {
                $addEff('companion_crow');
            }
        }

        // H. Novos Poderes do Protagonista (incluindo Chamas, Raio em Cadeia e Crono-Reflexo)
        if (
            preg_match('/\b(poder|poderes|superpoder|superpoderes|habilidade|habilidades|skill|skills)\b/', $clause)
            || preg_match('/\b(escudo|barreira\s+protetora|armadura\s+neon|onda\s+de\s+energia|rajada|projetil|pulo\s+triplo|triplo\s+pulo|dash|ima|magnet\w*|atrair\s+loot|raio\s+em\s+cadeia|choque|tempo\s+lento|camera\s+lenta|bullet\s+time|crono)\b/', $clause)
        ) {
            if ($isRemove && !preg_match('/\b(escudo|onda|rajada|laser|dash|ima|fogo|raio|tempo)\b/', $clause)) {
                $addEff('power_clear');
            } else {
                $matchedSpecificPower = false;
                if (preg_match('/\b(escudo|protecao|barreira\s+protetora|armadura|defesa|shield)\b/', $clause)) {
                    $addEff('power_shield');
                    $matchedSpecificPower = true;
                }
                if (preg_match('/\b(triplo|3\s+pulos|dash|teleporte|asas|voo)\b/', $clause) && !$matchedBoss) {
                    $addEff('power_dash');
                    $matchedSpecificPower = true;
                }
                if (preg_match('/\b(ima|magnet\w*|atrair|puxar)\b/', $clause)) {
                    $addEff('power_magnet');
                    $matchedSpecificPower = true;
                }
                if (preg_match('/\b(fogo|chama|chamas|queimar|incendi\w*|bola\s+de\s+fogo|flamejante)\b/', $clause) && !$matchedBuildingFire && !$matchedRoadFire && !$matchedBoss) {
                    $addEff('power_fire');
                    $matchedSpecificPower = true;
                    $matchedFirePower = true;
                }
                if (preg_match('/\b(raio|raios|relampago|choque|eletric\w*|trovao|cadeia)\b/', $clause)) {
                    $addEff('power_lightning');
                    $matchedSpecificPower = true;
                }
                if (preg_match('/\b(tempo\s+lento|camera\s+lenta|bullet\s+time|crono|slowmo|slow\s+motion|desacelerar\s+o\s+tempo)\b/', $clause)) {
                    $addEff('power_slowmo');
                    $matchedSpecificPower = true;
                }
                if (preg_match('/\b(onda|rajada|laser|tiro|projetil|energia|espada|ataque\s+especial|wave)\b/', $clause) && !$matchedBoss) {
                    $addEff('power_wave');
                    $matchedSpecificPower = true;
                }
                if (!$matchedSpecificPower) {
                    $addEff($isRemove ? 'power_clear' : 'power_wave');
                }
            }
        }

        // I. Inimigos mais fortes vs quantidade de inimigos
        // NÃO dispara se "inimigos" só aparece como alvo de um aliado/poder ("corvo aliado para destruir os inimigos")!
        $isAllyOrPowerTargetContext = ($matchedAlly || $matchedFirePower)
            && preg_match('/\b(ajuda\w*|destru\w*|matar|mata|atacar|ataca|derrot\w*|eliminar|elimina|combater|contra)\b/', $clause);

        if (!$isAllyOrPowerTargetContext && preg_match('/\b(inimigo|inimigos|sentinela|sentinelas|guarda|guardas|monstro|monstros)\b/', $clause)) {
            if (preg_match('/\b(forte|fortes|fortalec\w*|buff\w*|duro|duros|resistente\w*|hp|vida|poderos\w*|turbinad\w*|agressiv\w*|perigos\w*|armadur\w*|mais\s+rapido|mais\s+dificil)\b/', $clause)) {
                $addEff('enemies_stronger');
            } elseif (preg_match('/\b(fraco|fracos|enfraquec\w*|nerf\w*|forca\s+normal|forca\s+padrao)\b/', $clause)) {
                $addEff('enemies_normal');
            } else {
                $addEff($isRemove ? 'enemies_less' : 'enemies_more');
            }
        } elseif (preg_match('/\b(dificil|hardcore)\b/', $clause)) {
            $addEff('enemies_stronger');
        }

        // J. Remover pedaços / abrir fendas na estrada
        if (
            (preg_match('/\b(pedaco|pedacos|parte|partes|trecho|trechos|buraco|buracos|fenda|fendas|cratera|crateras|abismo|abismos|quebrad\w*|faltando)\b/', $clause) && preg_match('/\b(estrada|asfalto|pista|chao|rua)\b/', $clause))
            || (preg_match('/\b(tira|tirar|remove|remover|apaga|apagar|quebra|quebrar|abre|abrir|corta|cortar)\b/', $clause) && preg_match('/\b(estrada|asfalto|pista|chao)\b/', $clause) && !preg_match('/\b(texto|frase|stencil|pichacao|fogo|lava)\b/', $clause))
        ) {
            $isRepairRoad = (bool)preg_match('/\b(conserta|consertar|fecha|fechar|restaura|restaurar|arruma|arrumar|inteira|completa)\b/', $clause);
            $addEff($isRepairRoad ? 'road_gaps_off' : 'road_gaps_on');
        }

        // K. Mais / menos prédios no fundo (ignora se já foi comando de fogo nos prédios!)
        if (!$matchedBuildingFire && $cleanText === '' && preg_match('/\b(predio|predios|edificio|edificios|arranha|skyline|torre|torres)\b/', $clause) && !preg_match('/\b(escrev\w*|pint\w*|pich\w*|grafit\w*|texto|frase|letreiro|placa|fogo|chama|chamas|incend\w*|queim\w*)\b/', $clause)) {
            if ($isRemove) {
                $addEff('buildings_less');
            } elseif (preg_match('/\b(normal|padrao|restaurar)\b/', $clause)) {
                $addEff('buildings_normal');
            } else {
                $addEff('buildings_more');
            }
        }

        if (preg_match('/\b(spray|sprays|retalho|retalhos|loot|vinil|vinis|coletavel|coletaveis)\b/', $clause)) {
            $addEff('loot_more');
        }
    }

    // 3. Se veio por verbo de escrita SEM aspas e SEM ':' e o texto extraído contém palavras de efeito visual
    if ($extractionMode === 'verb_write' && $cleanText !== '') {
        $normExtracted = og_normalize_text($cleanText);
        if (preg_match('/\b(chuva|relampago|relampagos|raio|raios|neblina|corvo|drone|lobo|glitch|lua|paleta|roxo|roxa|vermelho|ciano|ambar|matrix|noir|sentinelas|inimigos|gravidade|turbo|chill|fogo|chamas|meteoro|neve|boss)\b/', $normExtracted)) {
            $reviewReasons[] = 'Verbo de escrita combinado com efeito visual sem aspas ou ":" — aguardando confirmação lógica.';
        }
    }

    // 4. Detecta contradições entre efeitos no mesmo comentário
    $contradictions = [
        ['rain_on', 'rain_off', 'chuva'],
        ['fog_on', 'fog_off', 'neblina'],
        ['lightning_on', 'lightning_off', 'relâmpagos'],
        ['big_moon_on', 'big_moon_off', 'lua gigante'],
        ['stars_on', 'stars_off', 'estrelas'],
        ['glitch_on', 'glitch_off', 'glitch CRT'],
        ['buildings_fire_on', 'buildings_fire_off', 'fogo nos prédios'],
        ['road_fire_on', 'road_fire_off', 'fogo na estrada'],
        ['meteors_on', 'meteors_off', 'chuva de meteoros'],
        ['snow_on', 'snow_off', 'nevasca'],
        ['helicopters_on', 'helicopters_off', 'helicópteros'],
        ['aurora_on', 'aurora_off', 'aurora no céu'],
        ['quake_on', 'quake_off', 'terremoto'],
        ['gravity_low', 'gravity_normal', 'gravidade'],
        ['speed_turbo', 'speed_chill', 'velocidade'],
        ['enemies_more', 'enemies_less', 'quantidade de inimigos'],
        ['enemies_stronger', 'enemies_normal', 'força dos inimigos'],
        ['boss_on', 'boss_off', 'boss especial'],
        ['boss_inferno', 'boss_off', 'boss infernal'],
        ['boss_glitch', 'boss_off', 'boss glitch'],
        ['boss_titan', 'boss_off', 'boss titan'],
        ['road_gaps_on', 'road_gaps_off', 'fendas na estrada'],
        ['buildings_more', 'buildings_less', 'quantidade de prédios'],
        ['companion_crow', 'companion_drone', 'companheiro aliado'],
        ['companion_crow', 'companion_hound', 'companheiro aliado'],
        ['companion_drone', 'companion_hound', 'companheiro aliado'],
    ];
    foreach ($contradictions as [$a, $b, $desc]) {
        if (in_array($a, $effects, true) && in_array($b, $effects, true)) {
            $reviewReasons[] = "Comandos conflitantes no mesmo comentário ({$desc}).";
            break;
        }
    }
    $paletteEffs = array_values(array_filter($effects, static fn(string $e): bool => str_starts_with($e, 'theme_')));
    if (count($paletteEffs) > 1) {
        $reviewReasons[] = 'Múltiplas paletas de cor pedidas ao mesmo tempo — aguardando revisão lógica.';
    }

    // 5. Calcula tokens residuais fora da parte de texto citado/explicitado
    $scanRemainder = preg_replace('/[^a-z0-9\s]/', ' ', $scan) ?? $scan;
    $knownPattern = '/\b(' .
        'chuva|chuvas|chover|chuvoso|chuvosa|tempestade|toro|garoa|rain|' .
        'raio|raios|trovao|trovoes|relampago|relampagos|trovoada|lightning|' .
        'neblina|fumaca|nevoa|cerracao|smoke|fog|' .
        'estrela|estrelas|estrelado|constelacao|lua|grande|gigante|cheia|super|superlua|' .
        'glitch|crt|estatica|distorcao|psicodel\w*|' .
        'fogo|chama|chamas|incendio|incendi\w*|queimando|queimar|labareda\w*|brasa|brasas|pegando|lava|magma|' .
        'meteoro|meteoros|cometa|cometas|asteroide|asteroides|bola|bolas|' .
        'neve|nevar|nevando|nevasca|floco|flocos|snow|inverno|' .
        'helicoptero|helicopteros|holofote|holofotes|patrulha|aerea|' .
        'aurora|boreal|portal|nebulosa|galaxia|terremoto|terremotos|tremor|tremores|abalo|sismico|' .
        'roxo|roxa|magenta|punk|violeta|lilas|rosa|vermelho|vermelha|sangue|revolta|riot|ciano|azul|cyber|blue|ice|gelo|ambar|dourado|dourada|laranja|ouro|gold|preto|branco|noir|monocrom\w*|pb|verde|matrix|original|' .
        'gravidade|lunar|voar|flutuar|pulo|triplo|alto|rapido|rapida|turbo|adrenalina|acelerar|frenetico|veloz|lento|lenta|calmo|calma|chill|devagar|suave|' .
        'inimigo|inimigos|sentinela|sentinelas|dificil|hardcore|policia|guarda|guardas|monstro|monstros|forte|fortes|fortalec\w*|fraco|fracos|buff\w*|nerf\w*|vida|hp|forca|poderos\w*|turbinad\w*|armadur\w*|agressiv\w*|' .
        'boss|chefe|chefao|miniboss|especial|mega|arquiteto|colosso|infernal|inferno|dragao|vulcao|virus|hacker|fantasma|sombra|espectro|clone|clones|holograma|robo|mecha|maquina|tanque|titan|tita|blindado|canhao|mecanica|unica|unico|' .
        'poder|poderes|superpoder|superpoderes|habilidade|habilidades|skill|skills|novo|nova|escudo|protecao|barreira|defesa|onda|rajada|laser|tiro|projetil|energia|espada|ataque|dash|asas|voo|ima|magnet\w*|atrair|puxar|choque|eletric\w*|cadeia|tempo|camera|bullet|time|crono|slowmo|reflexo|flamejante|' .
        'spray|sprays|retalho|retalhos|loot|vinil|vinis|coletavel|coletaveis|' .
        'corvo|passaro|ave|aguia|falcao|coruja|fenix|crow|drone|aliado|amigo|pet|robozinho|mini|companheiro|lobo|cachorro|cao|gato|pantera|tigre|fera|wolf|hound|' .
        'ajudar|ajuda|ajude|destruir|destroi|destrua|matar|mata|atacar|ataca|derrotar|derrota|eliminar|elimina|combater|defender|proteger|lutar|junto|comigo|jogador|player|personagem|contra|divertido|epico|legal|insano|caotico|' .
        'predio|predios|edificio|edificios|arranha|skyline|torre|torres|telhado|telhados|janela|janelas|fundos|fundo|atras|tras|ceu|ceus|outdoor|outdoors|telao|teloes|letreiro|letreiros|placa|placas|horizonte|topo|nuvem|nuvens|chao|asfalto|pista|estrada|calcada|pedaco|pedacos|parte|partes|trecho|trechos|buraco|buracos|fenda|fendas|cratera|crateras|abismo|quebrad\w*|inteira|completa|conserta|consertar|muro|muros|parede|paredes|beco|graffiti|grafite|pichacao|rua|ruas|cidade|cenario|cena|mundo|jogo|fase|setor|' .
        'escreva|escreve|escrever|escrevi|pinta|pinte|pintar|picha|piche|pichar|grafita|grafitar|escrito|dizendo|frase|texto|textos|frases|mensagem|stencil|acida|' .
        'coloca|coloque|colocar|bota|bote|botar|poe|ponha|adiciona|adicione|adicionar|tira|tire|tirar|tirando|remove|remover|apaga|apagar|limpa|limpar|deixa|deixe|deixar|muda|mude|mudar|troca|troque|trocar|faz|faca|fazer|cria|crie|criar|invoca|invocar|ativa|ativo|ativar|desativa|desativar|liga|ligar|desliga|desligar|para|parar|aumenta|aumentar|diminui|diminuir|mais|menos|sem|com|paleta|tema|cor|cores|ritmo|velocidade|efeito|modo|estilo|dobro|normal|padrao|' .
        'quero|queria|pode|podia|poderia|gostaria|manda|mandar|fica|ficar|ter|tenha|agora|hoje|aqui|todo|toda|todos|todas|' .
        'o|a|os|as|um|uma|uns|umas|no|na|nos|nas|do|da|dos|das|de|em|pra|pro|por|pelo|pela|ao|aos|e|ou|mas|que|se|tudo|bem|muito|pouco|favor|pfv|me|ele|ela|eles|elas|emorphosis' .
    ')\b/u';
    $residual = trim(preg_replace('/\s+/', ' ', preg_replace($knownPattern, ' ', $scanRemainder) ?? '') ?? '');
    $residualWords = $residual !== '' ? array_values(array_filter(explode(' ', $residual), static fn(string $w): bool => mb_strlen($w, 'UTF-8') >= 2)) : [];

    $hasImperativeOrRequestVerb = (bool)preg_match(
        '/\b(coloca|coloque|colocar|bota|bote|botar|poe|ponha|adiciona|adicione|adicionar|tira|tire|tirar|remove|remover|muda|mude|troca|troque|deixa|deixe|faz|faca|fazer|cria|crie|criar|invoca|invocar|quero|queria|podia|pode|coloquei|adiciono|aumenta|diminui|ativa|desativa|transforma|quebra|quebrar|abre|abrir|restaura|restaurar|conserta|consertar|fortalece|fortalecer|buffa|buffar|incendia|incendiar)\b/',
        $fullNorm
    );
    $looksLikeQuestionOrFeedback = (strpos($rawText, '?') !== false) || (bool)preg_match('/\b(porque|por\s+que|pq|como\s+(?:tira|coloca|bota|muda|faz)|bug|lag|travando|erro|ajeita|nao\s+funciona)\b/', $fullNorm);

    if ($cleanText === '' && $looksLikeQuestionOrFeedback) {
        $reviewReasons[] = 'Comentário parece uma dúvida ou relato técnico — retido na 2ª Revisão antes de alterar o jogo.';
    }

    if ($cleanText === '' && count($effects) > 0 && count($residualWords) > 0 && $hasImperativeOrRequestVerb) {
        $reviewReasons[] = 'Comando composto com termos adicionais ("' . implode(' ', array_slice($residualWords, 0, 5)) . '") — aguardando 2ª Revisão Técnica.';
    }

    // 6. Texto explícito extraído -> registra na zona certa
    if ($cleanText !== '') {
        $zoneKey = 'wall_art';
        if ($textZone === 'skyline_building') $zoneKey = 'building_text';
        elseif ($textZone === 'sky_billboard') $zoneKey = 'sky_text';
        elseif ($textZone === 'road_text') $zoneKey = 'road_text';
        if (!in_array($zoneKey, $effects, true)) {
            $effects[] = $zoneKey;
            $labels[]  = $presetLabels[$zoneKey] . ': "' . mb_substr($cleanText, 0, 28, 'UTF-8') . '"';
        }
    }

    // 7. Comandos criativos livres ("e coisas do gênero"): nunca rejeita se ético/moral!
    if (count($effects) === 0) {
        if ($hasImperativeOrRequestVerb || $looksLikeQuestionOrFeedback || !$isSloganFallbackAllowed) {
            $summaryRule = mb_substr(trim(preg_replace('/\s+/', ' ', $rawText) ?? $rawText), 0, 80, 'UTF-8');
            $reviewReasons[] = 'Comando criativo livre sem mapeamento automático direto — aprovado na 1ª Revisão (Ética) e encaminhado à 2ª Revisão Técnica.';
            $effects[] = 'custom_rule';
            $labels[]  = '🧬 + COMANDO CUSTOMIZADO: "' . mb_substr($summaryRule, 0, 32, 'UTF-8') . '"';
            $cleanText = mb_strtoupper($summaryRule, 'UTF-8');
        } else {
            $cleanText = mb_strtoupper(mb_substr(trim(preg_replace('/\s+/', ' ', $rawText) ?? $rawText), 0, 52, 'UTF-8'), 'UTF-8');
            $textZone  = $textZone !== '' ? $textZone : 'street_wall';
            $zoneKey   = $textZone === 'skyline_building' ? 'building_text' : ($textZone === 'sky_billboard' ? 'sky_text' : ($textZone === 'road_text' ? 'road_text' : 'wall_art'));
            $effects[] = $zoneKey;
            $labels[]  = $presetLabels[$zoneKey] . ': "' . mb_substr($cleanText, 0, 28, 'UTF-8') . '"';
        }
    }

    $needsReview = count($reviewReasons) > 0;

    return [
        'key'                  => $effects[0],
        'effects'              => $effects,
        'label'                => implode(' + ', array_slice($labels, 0, 5)),
        'mechanics'            => array_values(array_unique($mechanics)),
        'clean_text'           => $cleanText,
        'text_zone'            => $cleanText !== '' ? ($textZone !== '' ? $textZone : 'street_wall') : '',
        'needs_logical_review' => $needsReview,
        'review_reasons'       => array_values(array_unique($reviewReasons)),
        'confidence'           => $needsReview ? 'low' : 'high',
        'residual_tokens'      => $residualWords,
    ];
}

function og_compute_world_state(array $approvedMutations): array {
    $world = [
        'rain'              => false,
        'fog'               => true,
        'lightning'         => false,
        'big_moon'          => false,
        'stars'             => true,
        'glitch'            => false,
        'buildings_fire'    => false,
        'road_fire'         => false,
        'meteors'           => false,
        'snow'              => false,
        'helicopters'       => false,
        'aurora'            => false,
        'quake'             => false,
        'palette'           => 'matrix', // matrix | punk | blood | noir | cyan | amber
        'gravity'           => 'normal', // normal | low
        'speed'             => 'normal', // normal | turbo | chill
        'enemy_density'     => 'normal', // normal | high | low
        'enemy_strength'    => 'normal', // normal | strong
        'boss_enabled'      => false,
        'boss_type'         => 'architect', // architect | inferno | glitch | titan
        'powers'            => [],       // wave | shield | dash | magnet | fire | lightning | slowmo
        'road_gaps'         => false,
        'buildings_density' => 'normal', // sparse | normal | dense
        'loot_boost'        => false,
        'companion'         => 'none',   // none | crow | drone | hound
        'building_tags'     => [],
        'sky_tags'          => [],
        'road_tags'         => [],
        'wall_tags'         => [],
        'custom_rules'      => [],
        'active_badges'     => [],
        'contributors'      => 0,
    ];

    $ordered = array_reverse($approvedMutations);
    $uniqueAuthors = [];

    foreach ($ordered as $m) {
        $authorName = (string)(($m['author_username'] ?? '') ? '@' . $m['author_username'] : ($m['author_name'] ?? 'RUA'));
        $authorKey  = strtolower(trim($authorName));
        $uniqueAuthors[$authorKey] = true;

        // Reinterpreta automaticamente mutações antigas com o Motor de Metamorfose V5!
        if (($m['id'] ?? '') === 'mut_seed_01') {
            $effList   = ['theme_matrix'];
            $cleanText = 'IDENTIDADE NÃO SE COMPRA PRONTA';
            $textZone  = 'street_wall';
        } elseif (empty($m['parsed_v5'])) {
            $re = og_parse_metamorphosis((string)($m['text'] ?? ''), 'auto');
            $effList   = $re['effects'];
            $cleanText = $re['clean_text'];
            $textZone  = $re['text_zone'];
        } else {
            $effList   = is_array($m['effects'] ?? null) ? $m['effects'] : [(string)($m['effect_key'] ?? 'wall_art')];
            $cleanText = trim((string)($m['wall_tag'] ?? ''));
            $textZone  = (string)($m['text_zone'] ?? ($cleanText !== '' ? 'street_wall' : ''));
        }

        foreach ($effList as $eff) {
            switch ($eff) {
                case 'rain_on':            $world['rain'] = true; break;
                case 'rain_off':           $world['rain'] = false; break;
                case 'fog_on':             $world['fog'] = true; break;
                case 'fog_off':            $world['fog'] = false; break;
                case 'lightning_on':       $world['lightning'] = true; break;
                case 'lightning_off':      $world['lightning'] = false; break;
                case 'big_moon_on':        $world['big_moon'] = true; break;
                case 'big_moon_off':       $world['big_moon'] = false; break;
                case 'stars_on':           $world['stars'] = true; break;
                case 'stars_off':          $world['stars'] = false; break;
                case 'glitch_on':          $world['glitch'] = true; break;
                case 'glitch_off':         $world['glitch'] = false; break;
                case 'buildings_fire_on':  $world['buildings_fire'] = true; break;
                case 'buildings_fire_off': $world['buildings_fire'] = false; break;
                case 'road_fire_on':       $world['road_fire'] = true; break;
                case 'road_fire_off':      $world['road_fire'] = false; break;
                case 'meteors_on':         $world['meteors'] = true; break;
                case 'meteors_off':        $world['meteors'] = false; break;
                case 'snow_on':            $world['snow'] = true; break;
                case 'snow_off':           $world['snow'] = false; break;
                case 'helicopters_on':     $world['helicopters'] = true; break;
                case 'helicopters_off':    $world['helicopters'] = false; break;
                case 'aurora_on':          $world['aurora'] = true; break;
                case 'aurora_off':         $world['aurora'] = false; break;
                case 'quake_on':           $world['quake'] = true; break;
                case 'quake_off':          $world['quake'] = false; break;
                case 'theme_punk':         $world['palette'] = 'punk'; break;
                case 'theme_blood':        $world['palette'] = 'blood'; break;
                case 'theme_noir':         $world['palette'] = 'noir'; break;
                case 'theme_cyan':         $world['palette'] = 'cyan'; break;
                case 'theme_amber':        $world['palette'] = 'amber'; break;
                case 'theme_matrix':       $world['palette'] = 'matrix'; break;
                case 'gravity_low':        $world['gravity'] = 'low'; break;
                case 'gravity_normal':     $world['gravity'] = 'normal'; break;
                case 'speed_turbo':        $world['speed'] = 'turbo'; break;
                case 'speed_chill':        $world['speed'] = 'chill'; break;
                case 'speed_normal':       $world['speed'] = 'normal'; break;
                case 'enemies_more':       $world['enemy_density'] = 'high'; break;
                case 'enemies_less':       $world['enemy_density'] = 'low'; break;
                case 'enemies_stronger':   $world['enemy_strength'] = 'strong'; break;
                case 'enemies_normal':     $world['enemy_strength'] = 'normal'; break;
                case 'boss_on':
                    $world['boss_enabled'] = true;
                    $world['boss_type'] = 'architect';
                    break;
                case 'boss_inferno':
                    $world['boss_enabled'] = true;
                    $world['boss_type'] = 'inferno';
                    break;
                case 'boss_glitch':
                    $world['boss_enabled'] = true;
                    $world['boss_type'] = 'glitch';
                    break;
                case 'boss_titan':
                    $world['boss_enabled'] = true;
                    $world['boss_type'] = 'titan';
                    break;
                case 'boss_off':
                    $world['boss_enabled'] = false;
                    break;
                case 'power_wave':
                case 'power_shield':
                case 'power_dash':
                case 'power_magnet':
                case 'power_fire':
                case 'power_lightning':
                case 'power_slowmo':
                    $pName = substr($eff, 6);
                    if (!in_array($pName, $world['powers'], true)) {
                        $world['powers'][] = $pName;
                    }
                    break;
                case 'power_clear':
                    $world['powers'] = [];
                    break;
                case 'road_gaps_on':       $world['road_gaps'] = true; break;
                case 'road_gaps_off':      $world['road_gaps'] = false; break;
                case 'buildings_more':     $world['buildings_density'] = 'dense'; break;
                case 'buildings_less':     $world['buildings_density'] = 'sparse'; break;
                case 'buildings_normal':   $world['buildings_density'] = 'normal'; break;
                case 'loot_more':          $world['loot_boost'] = true; break;
                case 'companion_crow':     $world['companion'] = 'crow'; break;
                case 'companion_drone':    $world['companion'] = 'drone'; break;
                case 'companion_hound':    $world['companion'] = 'hound'; break;
                case 'companion_none':     $world['companion'] = 'none'; break;
                case 'clear_texts':
                    $world['building_tags'] = [];
                    $world['sky_tags']      = [];
                    $world['road_tags']     = [];
                    $world['wall_tags']     = [];
                    $world['custom_rules']  = [];
                    break;
                case 'custom_rule':
                    $ruleTxt = trim((string)($m['wall_tag'] ?? $m['text'] ?? ''));
                    if ($ruleTxt !== '') {
                        $world['custom_rules'][] = ['text' => mb_substr($ruleTxt, 0, 80, 'UTF-8'), 'author' => $authorName];
                    }
                    break;
            }
        }

        if ($cleanText !== '' && !in_array('custom_rule', $effList, true)) {
            $tagPayload = ['text' => $cleanText, 'author' => $authorName];
            if ($textZone === 'skyline_building') {
                $world['building_tags'][] = $tagPayload;
            } elseif ($textZone === 'sky_billboard') {
                $world['sky_tags'][] = $tagPayload;
            } elseif ($textZone === 'road_text') {
                $world['road_tags'][] = $tagPayload;
            } else {
                $world['wall_tags'][] = $tagPayload;
            }
        }
    }

    $world['building_tags'] = array_slice($world['building_tags'], -12);
    $world['sky_tags']      = array_slice($world['sky_tags'], -10);
    $world['road_tags']     = array_slice($world['road_tags'], -8);
    $world['wall_tags']     = array_slice($world['wall_tags'], -20);
    $world['custom_rules']  = array_slice($world['custom_rules'], -6);

    $badges = [];
    $palNames = [
        'matrix' => '🟢 MATRIX EMORPHOSIS',
        'punk'   => '💜 PALETA PUNK',
        'blood'  => '❤️ PALETA REVOLTA',
        'noir'   => '🤍 PALETA NOIR',
        'cyan'   => '🩵 CIANO CYBER',
        'amber'  => '🧡 ÂMBAR NOTURNO',
    ];
    $badges[] = $palNames[$world['palette']] ?? '🟢 MATRIX EMORPHOSIS';

    if ($world['buildings_fire']) $badges[] = '🔥 PRÉDIOS EM CHAMAS';
    if ($world['road_fire']) $badges[] = '🌋 FOGO NO ASFALTO';
    if ($world['meteors']) $badges[] = '☄️ CHUVA DE METEOROS';
    if ($world['snow']) $badges[] = '❄️ NEVASCA NEON';
    if ($world['helicopters']) $badges[] = '🚁 HELICÓPTEROS';
    if ($world['aurora']) $badges[] = '🌌 AURORA CYBER';
    if ($world['quake']) $badges[] = '🌍 TERREMOTO';
    if ($world['rain']) $badges[] = '🌧️ CHUVA NEON';
    if ($world['lightning']) $badges[] = '🌩️ RELÂMPAGOS';
    if ($world['fog']) $badges[] = '🌫️ NEBLINA';
    if ($world['big_moon']) $badges[] = '🌕 LUA GIGANTE';
    if ($world['glitch']) $badges[] = '📺 GLITCH CRT';
    if ($world['gravity'] === 'low') $badges[] = '🪐 GRAVIDADE LUNAR';
    if ($world['speed'] === 'turbo') $badges[] = '⚡ TURBO';
    elseif ($world['speed'] === 'chill') $badges[] = '🎧 CHILL';
    if ($world['enemy_density'] === 'high') $badges[] = '🚨 ALTA VIGILÂNCIA';
    elseif ($world['enemy_density'] === 'low') $badges[] = '🕊️ RUA LIVRE';
    if ($world['enemy_strength'] === 'strong') $badges[] = '💀 INIMIGOS +FORTES';
    if ($world['boss_enabled']) {
        $bossBadges = [
            'architect' => '👑 BOSS: ARQUITETO (ESCUDO)',
            'inferno'   => '🔥👑 BOSS: COLOSSO INFERNAL',
            'glitch'    => '👾👑 BOSS: VÍRUS GLITCH',
            'titan'     => '🤖👑 BOSS: MECHA TITAN',
        ];
        $badges[] = $bossBadges[$world['boss_type']] ?? '👑 BOSS ESPECIAL';
    }
    $powerBadges = [
        'wave'      => '⚡ PODER: ONDA NEON',
        'shield'    => '🛡️ PODER: ESCUDO',
        'dash'      => '🪽 PULO TRIPLO/DASH',
        'magnet'    => '🧲 ÍMÃ DE LOOT',
        'fire'      => '🔥 PODER: CHAMAS',
        'lightning' => '⚡ RAIO EM CADEIA',
        'slowmo'    => '⏱️ CRONO-REFLEXO',
    ];
    foreach ($world['powers'] as $pw) {
        if (isset($powerBadges[$pw])) $badges[] = $powerBadges[$pw];
    }
    if ($world['road_gaps']) $badges[] = '🕳️ FENDAS NA ESTRADA';
    if ($world['buildings_density'] === 'dense') $badges[] = '🏙️ SKYLINE DENSO';
    elseif ($world['buildings_density'] === 'sparse') $badges[] = '🏚️ MENOS PRÉDIOS';
    if ($world['loot_boost']) $badges[] = '🎨 +SPRAYS 1OF1';
    if ($world['companion'] === 'crow') $badges[] = '🐦‍⬛ CORVO ALIADO (COMBATE)';
    elseif ($world['companion'] === 'drone') $badges[] = '🛸 DRONE ALIADO (LASER)';
    elseif ($world['companion'] === 'hound') $badges[] = '🐺 LOBO ALIADO (ATAQUE)';
    if (count($world['building_tags']) > 0) $badges[] = '🏢 ' . count($world['building_tags']) . ' NO PRÉDIO';
    if (count($world['sky_tags']) > 0) $badges[] = '🌆 ' . count($world['sky_tags']) . ' NO CÉU';
    if (count($world['road_tags']) > 0) $badges[] = '🛣️ ' . count($world['road_tags']) . ' NO ASFALTO';
    if (count($world['custom_rules']) > 0) $badges[] = '🧬 ' . count($world['custom_rules']) . ' REGRA(S) LIVRES';

    $world['active_badges'] = $badges;
    $world['contributors']  = count($uniqueAuthors);

    return $world;
}

$usersByEmail = og_load_users_map($usersFile);
$state        = og_load_state($stateFile);

// ============================================================================
// GET: Estado global (Ranking Top 25 + Mundo Mutado + Chat + Fila Moderação)
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $getAction   = strtolower(trim((string)($_GET['action'] ?? 'state')));
    $viewerEmail = strtolower(trim((string)($_GET['viewer_email'] ?? '')));
    $viewerToken = trim((string)($_GET['viewer_token'] ?? ''));
    $adminToken  = trim((string)($_GET['admin_token'] ?? ''));
    $ipHashGet   = substr(hash('sha256', og_client_ip() . '|og_v1'), 0, 16);
    $todayKeyGet = date('Y-m-d');

    $verifiedViewer = null;
    if ($viewerEmail !== '' && og_verify_user_token($viewerEmail, $viewerToken, $authSecret)) {
        $verifiedViewer = $usersByEmail[$viewerEmail] ?? ['email' => $viewerEmail];
    }
    $isModerator = ($verifiedViewer && og_is_site_owner($verifiedViewer))
        || og_is_admin_token_valid($adminToken, $adminSecret);

    $approvedMutations = [];
    $visibleChat       = [];
    $moderationQueue   = [];

    foreach ($state['mutations'] as $m) {
        if (!is_array($m)) continue;
        $st = (string)($m['status'] ?? 'approved');
        if ($st === 'pending_review' || $st === 'pending_logical_review') {
            if ($isModerator) {
                $moderationQueue[] = $m;
            }
            if ($verifiedViewer && strtolower((string)($m['author_email'] ?? '')) === $viewerEmail) {
                $copy = $m;
                unset($copy['author_email'], $copy['ip_hash']);
                $copy['is_own_pending'] = true;
                $visibleChat[] = $copy;
            }
            continue;
        }
        if ($st === 'approved') {
            $pub = $m;
            unset($pub['author_email'], $pub['ip_hash'], $pub['flag_reasons']);
            if (($pub['id'] ?? '') !== 'mut_seed_01' && empty($pub['parsed_v5'])) {
                $re = og_parse_metamorphosis((string)($pub['text'] ?? ''), 'auto');
                $pub['effect_key']   = $re['key'];
                $pub['effects']      = $re['effects'];
                $pub['effect_label'] = $re['label'];
                $pub['wall_tag']     = $re['clean_text'];
                $pub['text_zone']    = $re['text_zone'];
            }
            $approvedMutations[] = $pub;
            $visibleChat[]       = $pub;
        }
    }

    $world = og_compute_world_state($approvedMutations);

    // Endpoint dedicado para o Diretório de Histórico /jogo/ (como /sonhos/ e /usuarios/)
    if ($getAction === 'history') {
        $histOut      = [];
        $cntApproved  = 0;
        $cntPending   = 0;
        $cntRemoved   = 0;
        $cntToday     = 0;
        $uniqueAuthors = [];

        foreach ($state['history'] as $h) {
            if (!is_array($h)) continue;
            $st = (string)($h['status'] ?? 'approved');
            if ($st === 'approved') $cntApproved++;
            elseif ($st === 'pending_review' || $st === 'pending_logical_review') $cntPending++;
            else $cntRemoved++;

            $day = (string)($h['date_day'] ?? date('Y-m-d', (int)($h['created_ts'] ?? time())));
            if ($day === $todayKeyGet) $cntToday++;

            $ak = strtolower(trim((string)(($h['author_username'] ?? '') ?: ($h['author_name'] ?? 'anon'))));
            $uniqueAuthors[$ak] = true;

            $row = $h;
            unset($row['author_email'], $row['ip_hash']);
            if (($row['id'] ?? '') !== 'mut_seed_01' && empty($row['parsed_v5'])) {
                $re = og_parse_metamorphosis((string)($row['text'] ?? ''), 'auto');
                $row['effect_key']   = $re['key'];
                $row['effect_label'] = $re['label'];
                $row['wall_tag']     = $re['clean_text'];
                $row['text_zone']    = $re['text_zone'];
            }
            // Oculta o texto de itens ainda em verificação para não-moderadores, mas exibe completo para o dono/admin
            if ($st === 'pending_review' && !$isModerator) {
                $row['text'] = '[Aguardando verificação da moderação]';
                $row['flag_reasons'] = [];
            } elseif ($st === 'pending_logical_review' && !$isModerator) {
                $row['text'] = '[Aguardando revisão lógica da interpretação]';
                $row['flag_reasons'] = [];
            }
            $histOut[] = $row;
        }

        echo json_encode([
            'ok'           => true,
            'today_br'     => date('d/m/Y'),
            'is_moderator' => $isModerator,
            'stats'        => [
                'total'        => count($histOut),
                'approved'     => $cntApproved,
                'pending'      => $cntPending,
                'removed'      => $cntRemoved,
                'today'        => $cntToday,
                'contributors' => count($uniqueAuthors),
            ],
            'world'        => $world,
            'history'      => $histOut,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $dailyKeyGet     = $verifiedViewer ? ('acct:' . $viewerEmail) : ('ip:' . $ipHashGet);
    $userPostedToday = !$isModerator && (($state['daily_limits'][$dailyKeyGet] ?? '') === $todayKeyGet);

    // Ordena leaderboard por maior pontuação
    $board = $state['leaderboard'];
    usort($board, static function (array $a, array $b): int {
        $sd = ((int)($b['score'] ?? 0)) <=> ((int)($a['score'] ?? 0));
        if ($sd !== 0) return $sd;
        return ((int)($b['distance'] ?? 0)) <=> ((int)($a['distance'] ?? 0));
    });
    $publicBoard = [];
    foreach (array_slice($board, 0, 25) as $idx => $row) {
        $publicBoard[] = [
            'rank'       => $idx + 1,
            'player_key' => (string)($row['player_key'] ?? ''),
            'name'       => (string)($row['name'] ?? 'Jogador'),
            'username'   => (string)($row['username'] ?? ''),
            'picture'    => (string)($row['picture'] ?? ''),
            'score'      => (int)($row['score'] ?? 0),
            'distance'   => (int)($row['distance'] ?? 0),
            'sector'     => (int)($row['sector'] ?? 1),
            'combo_max'  => (int)($row['combo_max'] ?? 1),
            'is_owner'   => !empty($row['is_owner']),
            'updated_br' => (string)($row['updated_br'] ?? ''),
        ];
    }

    echo json_encode([
        'ok'                => true,
        'engine_ver'        => $OG_ENGINE_VER,
        'leaderboard'       => $publicBoard,
        'world'             => $world,
        'mutations_count'   => count($approvedMutations),
        'history_count'     => count($state['history']),
        'user_posted_today' => $userPostedToday,
        'today_br'          => date('d/m/Y'),
        'chat'              => array_slice($visibleChat, 0, 60),
        'is_moderator'      => $isModerator,
        'pending_count'     => count($moderationQueue),
        'moderation_queue'  => $isModerator ? $moderationQueue : [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// ============================================================================
// POST: start_run | submit_score | mutate_chat | moderate | delete_chat
// ============================================================================
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Método não permitido.']);
    exit;
}

$rawBody = file_get_contents('php://input');
$data    = json_decode($rawBody ?: '{}', true);
if (!is_array($data)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'JSON inválido.']);
    exit;
}

$action      = strtolower(trim((string)($data['action'] ?? '')));
$viewerEmail = strtolower(trim((string)($data['author_email'] ?? $data['viewer_email'] ?? '')));
$viewerToken = trim((string)($data['author_token'] ?? $data['viewer_token'] ?? ''));
$adminToken  = trim((string)($data['admin_token'] ?? ''));

$verifiedUser = null;
if ($viewerEmail !== '' && og_verify_user_token($viewerEmail, $viewerToken, $authSecret)) {
    $verifiedUser = $usersByEmail[$viewerEmail] ?? [
        'email'    => $viewerEmail,
        'name'     => trim((string)($data['author_name'] ?? 'Membro')),
        'username' => trim((string)($data['author_username'] ?? '')),
        'picture'  => trim((string)($data['author_picture'] ?? '')),
    ];
}
$isModerator = ($verifiedUser && og_is_site_owner($verifiedUser))
    || og_is_admin_token_valid($adminToken, $adminSecret);

$ipHash = substr(hash('sha256', og_client_ip() . '|og_v1'), 0, 16);
$nowTs  = time();

// 1. Iniciar partida com token anti-trapaça assinado pelo servidor
if ($action === 'start_run') {
    $runId    = 'run_' . $nowTs . '_' . bin2hex(random_bytes(5));
    $payload  = $runId . '|' . $nowTs . '|' . $ipHash;
    $runToken = hash_hmac('sha256', $payload, $gameSecret);
    echo json_encode([
        'ok'        => true,
        'run_id'    => $runId,
        'start_ts'  => $nowTs,
        'run_token' => $runToken,
    ]);
    exit;
}

// 2. Enviar pontuação (com validação anti-trapaça real!)
if ($action === 'submit_score') {
    $runId    = trim((string)($data['run_id'] ?? ''));
    $startTs  = (int)($data['start_ts'] ?? 0);
    $runToken = trim((string)($data['run_token'] ?? ''));

    $score    = max(0, (int)($data['score'] ?? 0));
    $distance = max(0, (int)($data['distance'] ?? 0));
    $sector   = max(1, min(99, (int)($data['sector'] ?? 1)));
    $comboMax = max(1, min(50, (int)($data['combo_max'] ?? 1)));
    $jumps    = max(0, (int)($data['jumps'] ?? 0));
    $hits     = max(0, (int)($data['hits'] ?? 0));
    $items    = max(0, (int)($data['items'] ?? 0));

    // Checa assinatura criptográfica da partida
    $expected = hash_hmac('sha256', $runId . '|' . $startTs . '|' . $ipHash, $gameSecret);
    if ($runId === '' || $startTs <= 0 || !hash_equals($expected, $runToken)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Sessão de partida inválida (proteção anti-trapaça).']);
        exit;
    }

    // Impede replay da mesma run_id
    if (in_array($runId, $state['runs_used'], true)) {
        http_response_code(409);
        echo json_encode(['ok' => false, 'error' => 'Esta pontuação já foi registrada.']);
        exit;
    }

    // Valida plausibilidade física (tempo decorrido real no servidor vs distância e pontuação)
    $elapsed = max(1, $nowTs - $startTs);
    if ($elapsed > 3600) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Partida expirada. Inicie uma nova rodada.']);
        exit;
    }

    // Limites realistas baseados na física do jogo (~25m/s max + pontos por combo/inimigos/coletáveis/puzzle)
    $maxPlausibleDist  = (int)ceil($elapsed * 42 + 80);
    $maxPlausibleScore = (int)ceil($elapsed * 260 + $hits * 180 + $items * 90 + $sector * 550 + 400);

    if ($distance > $maxPlausibleDist || $score > $maxPlausibleScore || $score > 250000) {
        http_response_code(422);
        echo json_encode([
            'ok'    => false,
            'error' => 'Pontuação rejeitada pela validação anti-trapaça (ritmo incompatível com o tempo real da partida).',
        ]);
        exit;
    }

    if ($score < 10) {
        echo json_encode(['ok' => true, 'saved' => false, 'message' => 'Faça pelo menos 10 pontos para entrar no ranking!']);
        exit;
    }

    if ($verifiedUser) {
        $playerKey = strtolower(trim((string)($verifiedUser['id'] ?? $viewerEmail)));
        $pName     = mb_substr(trim((string)($verifiedUser['name'] ?? 'Membro')), 0, 40, 'UTF-8');
        $pUsername = ltrim(trim((string)($verifiedUser['username'] ?? '')), '@');
        $pPic      = trim((string)($verifiedUser['picture'] ?? ''));
        $isOwner   = og_is_site_owner($verifiedUser);
    } else {
        $guest = trim(strip_tags((string)($data['guest_name'] ?? '')));
        if (mb_strlen($guest, 'UTF-8') < 2) $guest = 'Runner_' . substr($ipHash, 0, 4);
        $nameSafe = og_analyze_safety($guest);
        if ($nameSafe['flagged']) $guest = 'Runner_' . substr($ipHash, 0, 4);
        $pName     = mb_substr($guest, 0, 28, 'UTF-8');
        $pUsername = '';
        $pPic      = '';
        $isOwner   = false;
        $playerKey = 'guest_' . substr(hash('sha256', mb_strtolower($pName, 'UTF-8') . '|' . $ipHash), 0, 12);
    }

    // Marca run_id como usada (guarda últimas 400)
    $state['runs_used'][] = $runId;
    if (count($state['runs_used']) > 400) {
        $state['runs_used'] = array_slice($state['runs_used'], -400);
    }

    // Atualiza ou insere recorde pessoal no ranking
    $foundIdx = -1;
    $isNewRecord = true;
    foreach ($state['leaderboard'] as $idx => $row) {
        if (($row['player_key'] ?? '') === $playerKey) {
            $foundIdx = $idx;
            if ((int)($row['score'] ?? 0) >= $score) {
                $isNewRecord = false;
            }
            break;
        }
    }

    $entry = [
        'player_key' => $playerKey,
        'name'       => $pName,
        'username'   => $pUsername,
        'picture'    => $pPic,
        'score'      => $score,
        'distance'   => $distance,
        'sector'     => $sector,
        'combo_max'  => $comboMax,
        'jumps'      => $jumps,
        'hits'       => $hits,
        'is_owner'   => $isOwner,
        'updated_ts' => $nowTs,
        'updated_br' => date('d/m/Y H:i', $nowTs),
    ];

    if ($foundIdx >= 0) {
        if ($isNewRecord) {
            $state['leaderboard'][$foundIdx] = $entry;
        }
    } else {
        $state['leaderboard'][] = $entry;
    }

    usort($state['leaderboard'], static function (array $a, array $b): int {
        return ((int)($b['score'] ?? 0)) <=> ((int)($a['score'] ?? 0));
    });
    if (count($state['leaderboard']) > 120) {
        $state['leaderboard'] = array_slice($state['leaderboard'], 0, 120);
    }

    og_save_state($stateFile, $state);

    $rankPos = 0;
    foreach ($state['leaderboard'] as $i => $row) {
        if (($row['player_key'] ?? '') === $playerKey) {
            $rankPos = $i + 1;
            break;
        }
    }

    echo json_encode([
        'ok'            => true,
        'saved'         => true,
        'is_new_record' => $isNewRecord,
        'rank'          => $rankPos,
        'score'         => $score,
        'message'       => $isNewRecord
            ? "🏆 NOVO RECORDE! Você está em #{$rankPos} no Ranking Oficial da Emorphosis!"
            : "✓ Partida registrada! Seu melhor recorde continua em #{$rankPos}.",
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// 3. Moderação de comentário mutante retido (Aprovar ativa a mutação; Recusar exclui)
if ($action === 'moderate') {
    if (!$isModerator) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Apenas moderadores podem verificar comentários.']);
        exit;
    }
    $targetId = trim((string)($data['mutation_id'] ?? ''));
    $decision = strtolower(trim((string)($data['decision'] ?? '')));
    if ($targetId === '' || !in_array($decision, ['approve', 'stage1_ok', 'reject'], true)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Parâmetros inválidos.']);
        exit;
    }

    $updated = false;
    $purgeHist = !empty($data['purge_history']);
    $newStatus = $decision === 'approve' ? 'approved' : ($decision === 'stage1_ok' ? 'pending_logical_review' : 'rejected');
    foreach ($state['mutations'] as $idx => $m) {
        if (($m['id'] ?? '') === $targetId) {
            if ($decision === 'approve' || $decision === 'stage1_ok') {
                $state['mutations'][$idx]['status'] = $newStatus;
                $state['mutations'][$idx]['parsed_v4'] = true;
                $state['mutations'][$idx]['parsed_v5'] = true;
                $dr = is_array($state['mutations'][$idx]['double_review'] ?? null) ? $state['mutations'][$idx]['double_review'] : [];
                $dr['stage_1_ethics']['passed'] = true;
                $dr['stage_2_logic']['passed'] = ($decision === 'approve');
                $dr['final_status'] = $newStatus;
                $state['mutations'][$idx]['double_review'] = $dr;
            } else {
                array_splice($state['mutations'], $idx, 1);
            }
            $updated = true;
            break;
        }
    }
    foreach ($state['history'] as $hIdx => $h) {
        if (($h['id'] ?? '') === $targetId) {
            if ($purgeHist) {
                array_splice($state['history'], $hIdx, 1);
            } else {
                $state['history'][$hIdx]['status'] = $newStatus;
                $state['history'][$hIdx]['moderated_br'] = date('d/m/Y H:i', $nowTs);
                $dr = is_array($state['history'][$hIdx]['double_review'] ?? null) ? $state['history'][$hIdx]['double_review'] : [];
                if ($decision !== 'reject') {
                    $dr['stage_1_ethics']['passed'] = true;
                    $dr['stage_2_logic']['passed'] = ($decision === 'approve');
                }
                $dr['final_status'] = $newStatus;
                $state['history'][$hIdx]['double_review'] = $dr;
            }
            $updated = true;
            break;
        }
    }
    if ($updated) og_save_state($stateFile, $state);
    echo json_encode([
        'ok'         => true,
        'engine_ver' => $OG_ENGINE_VER,
        'updated'    => $updated,
        'decision'   => $decision,
        'world'      => og_approved_world_from_state($state),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// 4. Exclusão de comentário mutante ou entrada de teste no ranking (Admin/Dono)
if ($action === 'delete_chat') {
    $targetId  = trim((string)($data['mutation_id'] ?? ''));
    $purgeHist = $isModerator && !empty($data['purge_history']);
    $deleted   = false;
    foreach ($state['mutations'] as $idx => $m) {
        if (($m['id'] ?? '') === $targetId) {
            $canDel = $isModerator || ($verifiedUser && strtolower((string)($m['author_email'] ?? '')) === $viewerEmail);
            if (!$canDel) {
                http_response_code(403);
                echo json_encode(['ok' => false, 'error' => 'Sem permissão para remover este comentário.']);
                exit;
            }
            array_splice($state['mutations'], $idx, 1);
            $deleted = true;
            break;
        }
    }
    foreach ($state['history'] as $hIdx => $h) {
        if (($h['id'] ?? '') === $targetId) {
            if ($purgeHist) {
                array_splice($state['history'], $hIdx, 1);
                if (!empty($data['reset_daily_ip'])) {
                    unset($state['daily_limits']['ip:' . $ipHash]);
                }
            } else {
                $state['history'][$hIdx]['status'] = 'deleted';
                $state['history'][$hIdx]['moderated_br'] = date('d/m/Y H:i', $nowTs);
            }
            $deleted = true;
            break;
        }
    }
    if ($deleted) og_save_state($stateFile, $state);
    echo json_encode([
        'ok'         => true,
        'engine_ver' => $OG_ENGINE_VER,
        'deleted'    => $deleted,
        'world'      => og_approved_world_from_state($state),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'delete_score') {
    if (!$isModerator) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Apenas moderadores podem remover entradas do ranking.']);
        exit;
    }
    $targetKey = trim((string)($data['player_key'] ?? ''));
    $before = count($state['leaderboard']);
    $state['leaderboard'] = array_values(array_filter($state['leaderboard'], static function (array $r) use ($targetKey): bool {
        return (string)($r['player_key'] ?? '') !== $targetKey;
    }));
    $removed = count($state['leaderboard']) < $before;
    if ($removed) og_save_state($stateFile, $state);
    echo json_encode(['ok' => true, 'removed' => $removed]);
    exit;
}

// Preview de parsing + Dupla Revisão (read-only, zero escrita e sem gastar cota diária!)
if ($action === 'preview_parse') {
    $text   = trim(strip_tags((string)($data['text'] ?? '')));
    $preset = trim((string)($data['preset'] ?? 'auto'));
    if (mb_strlen($text, 'UTF-8') < 3) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Digite pelo menos 3 caracteres para checagem.']);
        exit;
    }
    $safety = og_analyze_safety($text);
    $parsed = og_parse_metamorphosis($text, $preset);
    $logicalReview = !$safety['flagged'] && !empty($parsed['needs_logical_review']);
    $status = $safety['flagged'] ? 'pending_review' : ($logicalReview ? 'pending_logical_review' : 'approved');
    $stage2Notes = $logicalReview
        ? $parsed['review_reasons']
        : (!empty($parsed['mechanics'])
            ? $parsed['mechanics']
            : ['Aprovado: comando mapeado sem conflitos e pronto para aplicar no mundo.']);
    $doubleReview = [
        'stage_1_ethics' => [
            'passed' => !$safety['flagged'],
            'label'  => '1ª Revisão — Ética, Moral & Segurança',
            'notes'  => $safety['flagged'] ? $safety['reasons'] : ['Aprovado: comando ético, sem ofensas, ameaças ou links maliciosos.'],
        ],
        'stage_2_logic' => [
            'passed'    => !$logicalReview,
            'label'     => '2ª Revisão — Checagem Técnica & Mecânica no Jogo',
            'summary'   => $parsed['label'],
            'effects'   => $parsed['effects'],
            'mechanics' => $parsed['mechanics'] ?? [],
            'notes'     => $stage2Notes,
        ],
        'final_status' => $status,
    ];
    echo json_encode([
        'ok'            => true,
        'status'        => $status,
        'safety'        => $safety,
        'parsed'        => $parsed,
        'double_review' => $doubleReview,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// 5. Chat Mutante: cada usuário pode fazer APENAS 1 comentário por dia (com histórico completo!)
if ($action === 'mutate_chat') {
    $todayKey = date('Y-m-d', $nowTs);
    $dailyKey = $verifiedUser ? ('acct:' . $viewerEmail) : ('ip:' . $ipHash);

    // Limpa registros de dias anteriores para manter o arquivo leve
    foreach ($state['daily_limits'] as $dk => $dayVal) {
        if ($dayVal !== $todayKey) {
            unset($state['daily_limits'][$dk]);
        }
    }

    // Regra obrigatória: 1 comentário por dia por usuário (moderador/dono fica isento para gestão)
    if (!$isModerator && (($state['daily_limits'][$dailyKey] ?? '') === $todayKey)) {
        http_response_code(429);
        echo json_encode([
            'ok'              => false,
            'daily_limited'   => true,
            'next_allowed_br' => date('d/m/Y 00:00', strtotime('tomorrow')),
            'error'           => '⏳ Limite diário atingido: cada usuário pode fazer 1 comentário por dia no jogo. Volte amanhã (00h) para propor uma nova adição!',
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $text = trim(strip_tags((string)($data['text'] ?? '')));
    $text = preg_replace('/\r\n?/', "\n", $text) ?? $text;
    $len  = mb_strlen($text, 'UTF-8');
    if ($len < 3) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Escreva pelo menos 3 caracteres para transformar o jogo.']);
        exit;
    }
    if ($len > 260) {
        $text = mb_substr($text, 0, 260, 'UTF-8');
    }

    if ($verifiedUser) {
        $authorName     = mb_substr(trim((string)($verifiedUser['name'] ?? 'Membro')), 0, 40, 'UTF-8');
        $authorUsername = ltrim(trim((string)($verifiedUser['username'] ?? '')), '@');
        $authorPic      = trim((string)($verifiedUser['picture'] ?? ''));
        $isOwner        = og_is_site_owner($verifiedUser);
    } else {
        $guest = trim(strip_tags((string)($data['guest_name'] ?? '')));
        if (mb_strlen($guest, 'UTF-8') < 2) $guest = 'Visitante';
        if (og_analyze_safety($guest)['flagged']) $guest = 'Visitante';
        $authorName     = mb_substr($guest, 0, 32, 'UTF-8');
        $authorUsername = '';
        $authorPic      = '';
        $isOwner        = false;
    }

    // Executa Revisão Dupla: Etapa 1 (Ética/Moral) + Etapa 2 (Checagem Lógica/Técnica)
    $safety        = og_analyze_safety($text);
    $preset        = trim((string)($data['preset'] ?? 'auto'));
    $mutation      = og_parse_metamorphosis($text, $preset);
    $logicalReview = !$safety['flagged'] && !empty($mutation['needs_logical_review']);
    $userConfirmed = !empty($data['double_check_confirmed']);

    if ($safety['flagged']) {
        $status      = 'pending_review';
        $allReasons  = $safety['reasons'];
    } elseif ($logicalReview) {
        $status      = 'pending_logical_review';
        $allReasons  = $mutation['review_reasons'];
    } else {
        $status      = 'approved';
        $allReasons  = [];
    }

    $stage2CommitNotes = $logicalReview
        ? $mutation['review_reasons']
        : (!empty($mutation['mechanics'])
            ? $mutation['mechanics']
            : ['Aprovado: checagem técnica concluída sem conflitos.']);
    $doubleReview = [
        'stage_1_ethics' => [
            'passed' => !$safety['flagged'],
            'label'  => '1ª Revisão — Ética, Moral & Segurança',
            'notes'  => $safety['flagged'] ? $safety['reasons'] : ['Aprovado: comando ético, sem violações morais ou riscos.'],
        ],
        'stage_2_logic' => [
            'passed'    => !$logicalReview,
            'label'     => '2ª Revisão — Checagem Técnica & Mecânica no Jogo',
            'summary'   => $mutation['label'],
            'mechanics' => $mutation['mechanics'] ?? [],
            'notes'     => $stage2CommitNotes,
        ],
        'user_confirmed' => $userConfirmed,
        'final_status'   => $status,
    ];

    $wallTag  = $mutation['clean_text'];
    $textZone = $mutation['text_zone'];

    $nextSeq = (int)($state['history_seq'] ?? count($state['history'])) + 1;
    $state['history_seq'] = $nextSeq;

    $entry = [
        'id'              => 'mut_' . $nowTs . '_' . substr(md5($ipHash . $text . microtime()), 0, 8),
        'seq_num'         => $nextSeq,
        'author_name'     => $authorName,
        'author_username' => $authorUsername,
        'author_email'    => $verifiedUser ? $viewerEmail : '',
        'author_picture'  => $authorPic,
        'is_owner'        => $isOwner,
        'text'            => $text,
        'effect_key'      => $mutation['key'],
        'effects'         => $mutation['effects'],
        'effect_label'    => $mutation['label'],
        'wall_tag'        => $wallTag,
        'text_zone'       => $textZone,
        'parsed_v3'       => true,
        'parsed_v4'       => true,
        'parsed_v5'       => true,
        'status'          => $status,
        'double_review'   => $doubleReview,
        'flag_reasons'    => $allReasons,
        'ip_hash'         => $ipHash,
        'date_day'        => $todayKey,
        'created_ts'      => $nowTs,
        'created_br'      => date('d/m/Y H:i', $nowTs),
    ];

    // Registra uso da cota diária do usuário (1 comentário/dia)
    if (!$isModerator) {
        $state['daily_limits'][$dailyKey] = $todayKey;
    }

    array_unshift($state['mutations'], $entry);
    if (count($state['mutations']) > 300) {
        $state['mutations'] = array_slice($state['mutations'], 0, 300);
    }

    // Grava também no Histórico Permanente (/jogo/) para o criador acompanhar todas as adições!
    array_unshift($state['history'], $entry);
    if (count($state['history']) > 5000) {
        $state['history'] = array_slice($state['history'], 0, 5000);
    }

    og_save_state($stateFile, $state);

    $msg = '🧬 MUTAÇÃO DIÁRIA APLICADA! (' . $mutation['label'] . ') — Registrada no histórico (#'. str_pad((string)$nextSeq, 3, '0', STR_PAD_LEFT) .')!';
    if ($safety['flagged']) {
        $msg = '🛡️ Seu comentário de hoje foi retido pelo filtro de proteção e enviado para verificação antes de alterar o jogo.';
    } elseif ($logicalReview) {
        $msg = '🧠 Sua sugestão foi enviada para REVISÃO LÓGICA antes de aplicar no jogo, evitando erro de interpretação visual.';
    }

    echo json_encode([
        'ok'                => true,
        'engine_ver'        => $OG_ENGINE_VER,
        'id'                => $entry['id'],
        'seq_num'           => $nextSeq,
        'status'            => $status,
        'flagged'           => $safety['flagged'],
        'logical_review'    => $logicalReview,
        'double_review'     => $doubleReview,
        'reasons'           => $allReasons,
        'effect_key'        => $mutation['key'],
        'effect_label'      => $mutation['label'],
        'wall_tag'          => $wallTag,
        'text_zone'         => $textZone,
        'world'             => og_approved_world_from_state($state),
        'user_posted_today' => !$isModerator,
        'message'           => $msg,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

http_response_code(400);
echo json_encode(['ok' => false, 'error' => 'Ação desconhecida.']);
