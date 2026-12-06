/* ==========================================================================
   EMORPHOSIS — JOGO OFICIAL: "METAMORPHOSIS // RUA VIVA" (Engine V3 · 60fps)
   Categoria exclusiva do criador: Exploração & Lore (arcade vivo de contracultura)
   - Otimizado p/ 60–120fps em PC e celular: camadas pré-renderizadas em offscreen canvas,
     zero ctx.shadowBlur no loop, HUD com dirty-check, coyote time + jump buffering
   - Texturas oficiais Emorphosis compostas no céu topográfico, prédios dos fundos,
     muros da rua, grade do asfalto e letreiro luminoso da marca
   - Motor de Metamorfose V3: textos limpos em 4 zonas (Prédios dos Fundos, Céu/Outdoor,
     Muros da Rua e Asfalto), 6 paletas, relâmpagos, lua gigante e corvo/drone aliado!
   ========================================================================== */
(function () {
  "use strict";

  const ENGINE_VER = "20261205i";
  if (window.EmorphosisOfficialGame && window.EmorphosisOfficialGame.version === ENGINE_VER) return;

  const SESSION_KEY       = "emorphosis_user_session_v1";
  const ADMIN_STORAGE_KEY = "emorphosis_admin_token_v1";
  const MUTE_KEY          = "emorphosis_og_muted_v1";
  const GUEST_NAME_KEY    = "emorphosis_og_guest_name_v1";

  const PALETTES = {
    matrix: {
      name: "MATRIX EMORPHOSIS",
      skyTop: "#020804",
      skyBot: "#08220d",
      accent: "#19f028",
      accentSoft: "rgba(25, 240, 40, 0.24)",
      accentTint: "rgba(25, 240, 40, 0.14)",
      secondary: "#78ff84",
      hazard: "#ff3b5c",
      warn: "#ffd23f",
      buildingFar: "#051408",
      buildingNear: "#091e0d",
      road: "#040b06",
      text: "#e6ffe8"
    },
    punk: {
      name: "PUNK MAGENTA",
      skyTop: "#090212",
      skyBot: "#240836",
      accent: "#e24bff",
      accentSoft: "rgba(226, 75, 255, 0.26)",
      accentTint: "rgba(226, 75, 255, 0.16)",
      secondary: "#39ff8f",
      hazard: "#ff3366",
      warn: "#ffe047",
      buildingFar: "#140620",
      buildingNear: "#1e092f",
      road: "#0d0414",
      text: "#fce8ff"
    },
    blood: {
      name: "ALERTA REVOLTA",
      skyTop: "#0e0204",
      skyBot: "#2a070b",
      accent: "#ff3c55",
      accentSoft: "rgba(255, 60, 85, 0.26)",
      accentTint: "rgba(255, 60, 85, 0.16)",
      secondary: "#ffbe42",
      hazard: "#ff9900",
      warn: "#fff066",
      buildingFar: "#1a0608",
      buildingNear: "#280a0e",
      road: "#120406",
      text: "#ffecee"
    },
    noir: {
      name: "NOIR UNDERGROUND",
      skyTop: "#050506",
      skyBot: "#17181b",
      accent: "#f0f4f2",
      accentSoft: "rgba(240, 244, 242, 0.22)",
      accentTint: "rgba(240, 244, 242, 0.12)",
      secondary: "#19f028",
      hazard: "#ff4455",
      warn: "#ffe156",
      buildingFar: "#0d0e10",
      buildingNear: "#15171a",
      road: "#090a0c",
      text: "#ffffff"
    },
    cyan: {
      name: "CIANO CYBER",
      skyTop: "#020b12",
      skyBot: "#072838",
      accent: "#29f2ff",
      accentSoft: "rgba(41, 242, 255, 0.25)",
      accentTint: "rgba(41, 242, 255, 0.15)",
      secondary: "#80ffdb",
      hazard: "#ff3c6e",
      warn: "#ffe066",
      buildingFar: "#061822",
      buildingNear: "#0a2433",
      road: "#030d14",
      text: "#e6fbff"
    },
    amber: {
      name: "ÂMBAR NOTURNO",
      skyTop: "#110902",
      skyBot: "#2d1705",
      accent: "#ffae2b",
      accentSoft: "rgba(255, 174, 43, 0.26)",
      accentTint: "rgba(255, 174, 43, 0.15)",
      secondary: "#ffe680",
      hazard: "#ff3b4d",
      warn: "#fff275",
      buildingFar: "#1d1004",
      buildingNear: "#2b1807",
      road: "#120a03",
      text: "#fff6e5"
    }
  };

  const SECTORS = [
    { name: "SETOR 01 · ASFALTO MOLHADO", lesson: "O sistema quer padronizar tudo em cinza. Aprenda o ritmo da rua sem medo de errar." },
    { name: "SETOR 02 · BECOS DO CENTRO", lesson: "Identidade não se compra pronta — se costura no atrito e no rolê noturno." },
    { name: "SETOR 03 · PISTA SUBTERRÂNEA", lesson: "Cada obstáculo anuncia o seu padrão. Observar antes de reagir vence a pressa." },
    { name: "SETOR 04 · ANTENA PIRATA", lesson: "Quando a cena cria junto, a arte atravessa qualquer bloqueio cinza." },
    { name: "SETOR 05 · COLAPSO DO PADRÃO", lesson: "Metamorfose emergente: sua assinatura mudou a cidade inteira." }
  ];

  const MUTATION_PRESETS = [
    { value: "auto",              label: "✨ Detectar automaticamente pelo meu texto" },
    { value: "companion_crow",    label: "🐦‍⬛ + Corvo Aliado (Ataca Inimigos e Boss!)" },
    { value: "companion_drone",   label: "🛸 + Drone Aliado (Laser + Intercepta Tiros)" },
    { value: "companion_hound",   label: "🐺 + Lobo de Rua Aliado (Investida no Chão)" },
    { value: "companion_none",    label: "🚫 - Remover Companheiro Aliado" },
    { value: "boss_on",           label: "👑 + Boss: Arquiteto Cinza (Escudo + Parry)" },
    { value: "boss_inferno",      label: "🔥👑 + Boss: Colosso Infernal (Meteoros + Lava)" },
    { value: "boss_glitch",       label: "👾👑 + Boss: Vírus Glitch (Clones + Teleporte)" },
    { value: "boss_titan",        label: "🤖👑 + Boss: Mecha Titan (Laser Alto/Baixo)" },
    { value: "boss_off",          label: "🏳️ - Remover Boss Especial" },
    { value: "buildings_fire_on", label: "🔥 + Colocar Fogo nos Prédios (Cenário Vivo)" },
    { value: "buildings_fire_off",label: "🧯 - Apagar Fogo dos Prédios" },
    { value: "road_fire_on",      label: "🌋 + Colocar Fogo / Lava no Asfalto" },
    { value: "meteors_on",        label: "☄️ + Ativar Chuva de Meteoros" },
    { value: "snow_on",           label: "❄️ + Ativar Nevasca Neon" },
    { value: "helicopters_on",    label: "🚁 + Helicópteros com Holofotes no Céu" },
    { value: "aurora_on",         label: "🌌 + Aurora Cyber no Céu" },
    { value: "quake_on",          label: "🌍 + Ativar Terremotos na Cidade" },
    { value: "power_fire",        label: "🔥 + Novo Poder: Chamas do Asfalto (Dano contínuo)" },
    { value: "power_lightning",   label: "⚡ + Novo Poder: Raio em Cadeia" },
    { value: "power_slowmo",      label: "⏱️ + Novo Poder: Crono-Reflexo (Bullet Time)" },
    { value: "power_wave",        label: "⚡ + Novo Poder: Onda de Energia" },
    { value: "power_shield",      label: "🛡️ + Novo Poder: Escudo Neon" },
    { value: "power_dash",        label: "🪽 + Novo Poder: Pulo Triplo & Dash" },
    { value: "power_magnet",      label: "🧲 + Novo Poder: Ímã de Loot" },
    { value: "power_clear",       label: "🚫 - Remover Poderes Extras" },
    { value: "building_text",     label: "🏢 Escrever no Prédio dos Fundos" },
    { value: "sky_text",          label: "🌆 Colocar Letreiro Neon no Céu" },
    { value: "wall_art",          label: "🧱 Pintar Pichação nos Muros da Rua" },
    { value: "road_text",         label: "🛣️ Pintar Stencil no Asfalto" },
    { value: "rain_on",           label: "🌧️ + Adicionar Chuva Ácida Neon" },
    { value: "rain_off",          label: "🌙 - Tirar Chuva (Céu Limpo)" },
    { value: "lightning_on",      label: "🌩️ + Adicionar Relâmpagos no Céu" },
    { value: "fog_on",            label: "🌫️ + Adicionar Neblina de Beco" },
    { value: "fog_off",           label: "✨ - Dissipar Neblina" },
    { value: "big_moon_on",       label: "🌕 + Ativar Lua Gigante Neon" },
    { value: "glitch_on",         label: "📺 + Ativar Pulso CRT / Glitch" },
    { value: "glitch_off",        label: "🧼 - Desativar Glitch CRT" },
    { value: "theme_punk",        label: "💜 Paleta Punk Magenta" },
    { value: "theme_blood",       label: "❤️ Paleta Alerta Revolta" },
    { value: "theme_cyan",        label: "🩵 Paleta Ciano Cyber" },
    { value: "theme_amber",       label: "🧡 Paleta Âmbar Noturno" },
    { value: "theme_noir",        label: "🤍 Paleta Noir Underground" },
    { value: "theme_matrix",      label: "🟢 Paleta Emorphosis Matrix" },
    { value: "gravity_low",       label: "🪐 Gravidade Lunar (Pulos Altos)" },
    { value: "gravity_normal",    label: "⚓ Restaurar Gravidade Padrão" },
    { value: "speed_turbo",       label: "⚡ Ritmo Turbo / Adrenalina" },
    { value: "speed_chill",       label: "🎧 Ritmo Noturno / Chill" },
    { value: "enemies_more",      label: "🚨 + Mais Sentinelas / Desafio" },
    { value: "enemies_less",      label: "🕊️ - Menos Sentinelas / Rua Livre" },
    { value: "enemies_stronger",  label: "💀 + Deixar Inimigos Mais Fortes" },
    { value: "enemies_normal",    label: "🔰 - Restaurar Força dos Inimigos" },
    { value: "road_gaps_on",      label: "🕳️ + Remover Pedaços da Estrada" },
    { value: "road_gaps_off",     label: "🛣️ - Restaurar Estrada Completa" },
    { value: "buildings_more",    label: "🏙️ + Mais Prédios no Fundo" },
    { value: "buildings_normal",  label: "🏘️ - Prédios Padrão no Fundo" },
    { value: "loot_more",         label: "🎨 + Mais Sprays & Retalhos 1of1" }
  ];

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getApiUrl(rel) {
    const p = window.location.pathname || "";
    if (p.includes("/sonhos/") || p.includes("/usuarios/") || p.includes("/jogo/")) return "../" + rel;
    return rel;
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.email ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function getAdminToken() {
    try {
      return localStorage.getItem(ADMIN_STORAGE_KEY) || "";
    } catch (_) {
      return "";
    }
  }

  function vibrate(ms) {
    try {
      if (navigator && typeof navigator.vibrate === "function") {
        navigator.vibrate(ms);
      }
    } catch (_) {}
  }

  // Helper para quebrar frases em até 2 linhas limpas (nunca corta no meio de uma palavra!)
  function wrapLines(ctx, text, maxWidth, maxLines) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = current + " " + words[i];
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length >= (maxLines || 2) - 1) {
          // junta o resto na última linha
          for (let j = i + 1; j < words.length; j++) current += " " + words[j];
          break;
        }
      }
    }
    lines.push(current);
    return lines.slice(0, maxLines || 2);
  }

  // Carregador em cache global das texturas oficiais Emorphosis
  let sharedTextures = null;
  function loadOfficialTextures(onReady) {
    if (sharedTextures && sharedTextures.loadedCount >= 4) {
      if (onReady) onReady(sharedTextures);
      return sharedTextures;
    }
    if (!sharedTextures) {
      sharedTextures = {
        grid: new Image(),
        topoFine: new Image(),
        topoBold: new Image(),
        logo: new Image(),
        loadedCount: 0,
        callbacks: []
      };
      const items = [
        ["grid", "assets/img/game/tex-grid.webp?v=20261203p"],
        ["topoFine", "assets/img/game/tex-topo-fine.webp?v=20261203p"],
        ["topoBold", "assets/img/game/tex-topo-bold.webp?v=20261203p"],
        ["logo", "assets/img/logo.png"]
      ];
      items.forEach(([key, rel]) => {
        const img = sharedTextures[key];
        img.decoding = "async";
        img.onload = () => {
          sharedTextures.loadedCount++;
          sharedTextures.callbacks.forEach((cb) => cb(sharedTextures));
        };
        img.onerror = () => {
          sharedTextures.loadedCount++;
        };
        img.src = getApiUrl(rel);
      });
    }
    if (onReady) {
      sharedTextures.callbacks.push(onReady);
      if (sharedTextures.loadedCount > 0) onReady(sharedTextures);
    }
    return sharedTextures;
  }

  // ==========================================================================
  // SINTETIZADOR RETRO PROCEDURAL (WEBAUDIO)
  // ==========================================================================
  function createRetroAudio() {
    let ctx = null;
    let muted = false;
    try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (_) {}

    function ensure() {
      if (muted) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch (_) { return null; }
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    }

    function tone(freq, dur, type, vol, slideTo) {
      const ac = ensure();
      if (!ac) return;
      try {
        const now = ac.currentTime;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type || "square";
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
        gain.gain.setValueAtTime(vol || 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + dur + 0.01);
      } catch (_) {}
    }

    return {
      isMuted: () => muted,
      toggleMute: () => {
        muted = !muted;
        try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (_) {}
        return muted;
      },
      jump: (isDouble) => tone(isDouble ? 420 : 280, 0.12, "square", 0.06, isDouble ? 780 : 540),
      slide: () => tone(190, 0.1, "sawtooth", 0.048, 85),
      collect: (combo) => {
        const base = 520 + Math.min(combo, 10) * 45;
        tone(base, 0.075, "triangle", 0.07, base * 1.45);
      },
      attack: () => {
        tone(160, 0.13, "sawtooth", 0.08, 58);
        tone(390, 0.065, "square", 0.048, 190);
      },
      enemyDown: () => {
        tone(240, 0.085, "square", 0.075, 620);
        setTimeout(() => tone(640, 0.1, "triangle", 0.065, 920), 42);
      },
      telegraph: () => tone(680, 0.055, "square", 0.042, 760),
      puzzleStep: (idx) => {
        const scale = [330, 440, 554, 659, 880];
        tone(scale[idx % scale.length], 0.085, "triangle", 0.075);
      },
      puzzleFail: () => tone(150, 0.16, "sawtooth", 0.075, 75),
      phaseShift: () => {
        tone(220, 0.11, "triangle", 0.065, 440);
        setTimeout(() => tone(440, 0.14, "square", 0.06, 660), 85);
      },
      hit: () => tone(135, 0.2, "sawtooth", 0.1, 45),
      victorySector: () => {
        [330, 440, 554, 659].forEach((f, i) => setTimeout(() => tone(f, 0.13, "square", 0.06), i * 70));
      },
      bassPulse: (sector) => {
        const notes = [55, 65.4, 73.4, 61.7];
        const f = notes[Math.floor(Date.now() / 420) % notes.length] * (sector % 2 === 0 ? 1.12 : 1);
        tone(f, 0.085, "triangle", 0.03, f * 0.85);
      }
    };
  }

  let activeCleanup = null;

  // ==========================================================================
  // JANELA APP DE PC: C:\EMORPHOSIS\METAMORPHOSIS.EXE
  // ==========================================================================
  function openOfficialEmorphosisGame(initialTab) {
    if (typeof activeCleanup === "function") {
      activeCleanup();
      activeCleanup = null;
    }

    const audio = createRetroAudio();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let serverState = {
      leaderboard: [],
      world: {
        rain: false,
        fog: true,
        lightning: false,
        big_moon: false,
        stars: true,
        glitch: false,
        buildings_fire: false,
        road_fire: false,
        meteors: false,
        snow: false,
        helicopters: false,
        aurora: false,
        quake: false,
        palette: "matrix",
        gravity: "normal",
        speed: "normal",
        enemy_density: "normal",
        enemy_strength: "normal",
        boss_enabled: false,
        boss_type: "architect",
        powers: [],
        road_gaps: false,
        buildings_density: "normal",
        loot_boost: false,
        companion: "none",
        building_tags: [],
        sky_tags: [],
        road_tags: [],
        wall_tags: [{ text: "IDENTIDADE NÃO SE COMPRA PRONTA", author: "@shdxwwww" }],
        custom_rules: [],
        active_badges: ["🟢 MATRIX EMORPHOSIS", "🌫️ NEBLINA"],
        contributors: 1
      },
      chat: [],
      user_posted_today: false,
      is_moderator: false,
      pending_count: 0,
      moderation_queue: []
    };

    const backdrop = document.createElement("div");
    backdrop.id = "emr-official-game-modal";
    backdrop.className = "emr-og-backdrop";
    backdrop.innerHTML = `
      <div class="emr-og-window" id="emr-og-window" role="dialog" aria-modal="true" aria-label="Jogo Oficial Emorphosis — METAMORPHOSIS // RUA VIVA">
        <div class="emr-og-titlebar">
          <div class="emr-og-titleleft">
            <span class="emr-og-led" aria-hidden="true"></span>
            <div class="emr-og-titlecopy">
              <span class="emr-og-path">C:\\EMORPHOSIS\\METAMORPHOSIS.EXE</span>
              <small class="emr-og-subpath">📖 EXPLORAÇÃO &amp; LORE · JOGO OFICIAL POR @shdxwwww · CRIADO PELA COMUNIDADE</small>
            </div>
          </div>
          <div class="emr-og-winbtns">
            <button type="button" class="emr-og-wbtn is-land" id="og-btn-landscape" title="Jogar na Horizontal (Modo Paisagem no Celular)">📱</button>
            <button type="button" class="emr-og-wbtn" id="og-btn-sound" title="Ligar/Desligar Som Retro">
              ${audio.isMuted() ? "🔇" : "🔊"}
            </button>
            <button type="button" class="emr-og-wbtn" id="og-btn-max" title="Tela Cheia / Restaurar">⛶</button>
            <button type="button" class="emr-og-wbtn is-close" id="og-btn-close" title="Fechar janela (ESC)">✕</button>
          </div>
        </div>

        <div class="emr-og-navtabs" role="tablist">
          <button type="button" class="emr-og-tab active" data-og-tab="play" role="tab">🕹️ JOGAR</button>
          <button type="button" class="emr-og-tab" data-og-tab="rank" role="tab">🏆 RANKING (<span id="og-tab-rank-count">0</span>)</button>
          <button type="button" class="emr-og-tab" data-og-tab="mutate" role="tab">🧬 CHAT MUTANTE (<span id="og-tab-mut-count">0</span>)</button>
          <button type="button" class="emr-og-tab" data-og-tab="lore" role="tab">📖 MANIFESTO</button>
        </div>

        <div class="emr-og-body">
          <section class="emr-og-play-pane" data-og-pane="play">
            <div class="emr-og-hud">
              <div class="emr-og-hud-group">
                <span class="emr-og-stat"><strong>PONTOS</strong> <em id="og-hud-score">00000</em></span>
                <span class="emr-og-stat"><strong>DISTÂNCIA</strong> <em id="og-hud-dist">0m</em></span>
                <span class="emr-og-stat"><strong>COMBO</strong> <em id="og-hud-combo">x1</em></span>
              </div>
              <div class="emr-og-hud-group">
                <span class="emr-og-phase-pill" id="og-hud-phase">🏃 CORRIDA NA RUA</span>
                <span class="emr-og-hearts" id="og-hud-hearts">♥♥♥</span>
              </div>
            </div>

            <div class="emr-og-mutations-strip" id="og-active-mutations-strip">
              <span class="emr-og-mut-kicker">🧬 MUNDO MUTADO POR <strong id="og-contrib-count">1</strong>:</span>
              <div class="emr-og-mut-badges" id="og-mut-badges"></div>
            </div>

            <div class="emr-og-stage" id="og-stage">
              <canvas id="og-canvas" width="800" height="420"></canvas>

              <div class="emr-og-overlay" id="og-start-overlay">
                <span class="emr-og-ov-kicker">JOGO OFICIAL EMORPHOSIS · ESTILO ARCADE VIVO</span>
                <h2 class="emr-og-ov-title">METAMORPHOSIS // RUA VIVA</h2>
                <p class="emr-og-ov-desc">
                  Quão longe você consegue ir contra o padrão cinza? Alterne naturalmente entre
                  <strong>Corrida Noturna</strong>, <strong>Confronto Punk</strong> e <strong>Sinal Pirata</strong> —
                  em uma cidade construída com a estética Emorphosis que se transforma de verdade com cada comentário da comunidade.
                </p>
                <div class="emr-og-ov-pills">
                  <span>⬆ PULAR (2x)</span>
                  <span>↓ SLIDE</span>
                  <span>⚡ GOLPE / SINAL</span>
                  <span>🏆 RANKING ANTI-TRAPAÇA</span>
                </div>
                <div class="emr-og-start-actions">
                  <button type="button" class="btn-solid-green emr-og-start-btn" id="og-btn-start">
                    ▶ INICIAR PARTIDA
                  </button>
                  <button type="button" class="sub-action-btn emr-og-mobile-land-btn" id="og-btn-start-landscape">
                    📱 JOGAR NA HORIZONTAL
                  </button>
                </div>
              </div>

              <div class="emr-og-puzzle-hud" id="og-puzzle-hud" hidden>
                <div class="emr-og-puzzle-title">📡 ANTENA PIRATA · REPITA A FREQUÊNCIA PARA LIBERAR A CIDADE</div>
                <div class="emr-og-puzzle-seq" id="og-puzzle-seq"></div>
                <div class="emr-og-puzzle-btns">
                  <button type="button" class="emr-og-pbtn" data-pdir="left">◀ ESQ</button>
                  <button type="button" class="emr-og-pbtn" data-pdir="up">▲ CIMA</button>
                  <button type="button" class="emr-og-pbtn" data-pdir="right">▶ DIR</button>
                  <button type="button" class="emr-og-pbtn is-act" data-pdir="action">⚡ PULSO</button>
                </div>
              </div>

              <div class="emr-og-overlay is-gameover" id="og-gameover-overlay" hidden>
                <span class="emr-og-ov-kicker" id="og-go-sector">SETOR 01 · FIM DA CORRIDA</span>
                <h3 class="emr-og-ov-title">SINAL INTERROMPIDO</h3>
                <div class="emr-og-go-stats">
                  <div><small>PONTUAÇÃO</small><strong id="og-go-score">0</strong></div>
                  <div><small>DISTÂNCIA</small><strong id="og-go-dist">0m</strong></div>
                  <div><small>COMBO MÁX</small><strong id="og-go-combo">x1</strong></div>
                </div>
                <p class="emr-og-go-tip" id="og-go-tip">Dica: cada padrão avisa antes de atacar. Tente de novo!</p>

                <div class="emr-og-guest-row" id="og-guest-score-row" hidden>
                  <input type="text" id="og-guest-score-name" class="radar-input" maxlength="24" placeholder="Seu apelido para o Ranking..." />
                  <button type="button" class="btn-solid-green" id="og-btn-save-guest-score">🏆 SALVAR NO RANKING</button>
                </div>
                <p class="form-feedback" id="og-score-feedback" aria-live="polite"></p>

                <div class="emr-og-go-actions">
                  <button type="button" class="btn-solid-green" id="og-btn-restart">↻ JOGAR NOVAMENTE (R)</button>
                  <button type="button" class="sub-action-btn" id="og-btn-open-mutate">🧬 MUTAR O JOGO NO CHAT</button>
                </div>
              </div>
            </div>

            <div class="emr-og-controls">
              <div class="emr-og-keys-hint">
                <strong>PC:</strong> <code>Espaço / W / ↑</code> Pular (2x) · <code>S / ↓</code> Slide · <code>E / X / Clique</code> Golpe Punk · <code>← ↑ →</code> Sinal Pirata · <code>R</code> Reiniciar
              </div>
              <div class="emr-og-touch-bar" aria-label="Controles na tela para celular">
                <button type="button" class="emr-og-tbtn" id="og-touch-slide">↓ SLIDE</button>
                <button type="button" class="emr-og-tbtn is-jump" id="og-touch-jump">⬆ PULAR</button>
                <button type="button" class="emr-og-tbtn is-atk" id="og-touch-atk">⚡ GOLPE</button>
              </div>
            </div>
          </section>

          <aside class="emr-og-side-pane" id="emr-og-side-pane">
            <div class="emr-og-subpanel" data-og-pane="rank">
              <div class="emr-og-panel-head">
                <div>
                  <span class="section-kicker">QUÃO LONGE VOCÊ CONSEGUE IR?</span>
                  <h3>🏆 Tabela de Melhor Pontuação</h3>
                </div>
                <span class="emr-og-anticheat-pill" title="Sessões assinadas e validadas no servidor">🛡️ ANTI-TRAPAÇA</span>
              </div>
              <div class="emr-og-rank-list" id="og-rank-list">
                <div class="pg-comments-loading">Carregando ranking global...</div>
              </div>
            </div>

            <div class="emr-og-subpanel" data-og-pane="mutate" hidden>
              <div class="emr-og-panel-head">
                <div>
                  <span class="section-kicker">1 COMENTÁRIO POR DIA · TRANSFORMA O JOGO DE TODOS</span>
                  <h3>🧬 Chat Mutante Coletivo</h3>
                </div>
                <a href="${getApiUrl("jogo/")}" target="_blank" rel="noopener" class="emr-og-anticheat-pill" style="text-decoration:none;" title="Abrir histórico completo de adições (/jogo/)">📜 HISTÓRICO</a>
              </div>
              <p class="emr-og-mut-explain">
                Escreva <strong>qualquer comando criativo</strong> (desde que ético e respeitoso) — as adições ganham <strong>mecânicas reais</strong> no jogo! Exemplos:
                <em>"adicionar um corvo aliado para destruir os inimigos"</em>, <em>"colocar fogo nos prédios"</em>,
                <em>"adicionar boss de fogo / glitch / titan"</em>, <em>"chuva de meteoros e helicópteros"</em> ou <em>"poder de raio em cadeia"</em>.
                Todo pedido passa por <strong>revisão dupla (1ª Ética + 2ª Checagem Técnica)</strong> antes de aplicar ao vivo!
              </p>

              <div class="pg-mod-queue-box" id="og-mod-queue-box" hidden>
                <div class="pg-mod-queue-head">
                  <strong>🛡️ REVISÃO DUPLA DO CRIADOR (<span id="og-mod-count">0</span>)</strong>
                  <small>Etapa 1 (Ética/Moral) + Etapa 2 (Checagem Lógica/Técnica) aguardando aprovação final antes de aplicar no site.</small>
                </div>
                <div class="pg-mod-queue-list" id="og-mod-list"></div>
              </div>

              <form class="emr-og-mut-form" id="og-mut-form">
                <div id="og-daily-quota-note" class="pg-filter-shield-note">✨ Cota diária: 1 comentário por dia por usuário.</div>
                <input type="hidden" id="og-mut-preset" value="auto" />
                <div class="emr-og-preset-box" id="og-mut-preset-box">
                  <button type="button" id="og-mut-preset-btn" class="radar-input emr-og-preset-btn" aria-haspopup="listbox" aria-expanded="false">
                    <span id="og-mut-preset-label">${esc(MUTATION_PRESETS[0].label)}</span>
                    <span class="emr-og-preset-arrow">▾</span>
                  </button>
                  <div id="og-mut-preset-list" class="emr-og-preset-list" role="listbox" hidden>
                    ${MUTATION_PRESETS.map((p, idx) => `<button type="button" role="option" class="emr-og-preset-opt ${idx === 0 ? "is-selected" : ""}" data-preset-val="${esc(p.value)}" aria-selected="${idx === 0 ? "true" : "false"}">${esc(p.label)}</button>`).join("")}
                  </div>
                </div>
                <input type="text" id="og-mut-guest" class="radar-input" maxlength="32" placeholder="Seu nome / @apelido" hidden />
                <textarea id="og-mut-text" class="radar-input" rows="2" maxlength="260" required placeholder='Ex: adicionar corvo aliado para destruir inimigos e colocar fogo nos prédios'></textarea>
                <div id="og-double-review-box" class="pg-mod-queue-box" style="margin:6px 0;" hidden>
                  <div class="pg-mod-queue-head" style="margin-bottom:6px;">
                    <strong>🔎 REVISÃO DUPLA &amp; CHECAGEM PRÉ-APLICAÇÃO</strong>
                    <small>Confira as 2 verificações antes de gravar oficialmente no jogo:</small>
                  </div>
                  <div id="og-dr-step1" style="font-size:12px;margin-bottom:4px;"></div>
                  <div id="og-dr-step2" style="font-size:12px;margin-bottom:8px;"></div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn-solid-green" id="og-dr-confirm-btn">✓ CONFIRMAR DUPLA CHECAGEM &amp; APLICAR</button>
                    <button type="button" class="sub-action-btn" id="og-dr-cancel-btn">✕ EDITAR COMANDO</button>
                  </div>
                </div>
                <div class="emr-og-mut-foot">
                  <small class="pg-filter-shield-note">🛡️ Checagem dupla ativa (Ética/Moral + Técnica).</small>
                  <button type="submit" class="btn-solid-green" id="og-mut-submit">🧬 CHECAR &amp; MUTAR</button>
                </div>
                <p class="form-feedback" id="og-mut-feedback" aria-live="polite"></p>
              </form>

              <div class="emr-og-chat-list" id="og-chat-list">
                <div class="pg-comments-loading">Carregando mutações da comunidade...</div>
              </div>
            </div>

            <div class="emr-og-subpanel" data-og-pane="lore" hidden>
              <div class="emr-og-panel-head">
                <div>
                  <span class="section-kicker">EXPLORAÇÃO &amp; LORE · DESENHO AUTORAL POR @shdxwwww</span>
                  <h3>📖 Filosofia do Jogo Oficial Emorphosis</h3>
                </div>
              </div>
              <div class="emr-og-lore-cards">
                <article class="emr-og-lore-card">
                  <h4>1. A Lição Principal</h4>
                  <p><strong>Identidade não se compra pronta — se constrói no atrito e no coletivo.</strong> Nos jogos você pode testar, cair e aprender padrões sem sofrer punições reais. A máquina cinza tenta padronizar todo mundo; sua arte e seu ritmo quebram o molde.</p>
                </article>
                <article class="emr-og-lore-card">
                  <h4>2. Engajante, Nunca Aditivo</h4>
                  <p>Sem lootboxes, sem energia artificial bloqueando você. A diversão nasce da <strong>troca fluida de dinâmicas</strong>: Corrida Noturna (reflexo) → Confronto Punk (timing &amp; combate) → Antena Pirata (memória rítmica) → Metamorfose de Setor.</p>
                </article>
                <article class="emr-og-lore-card">
                  <h4>3. Um Jogo Criado Por Todos</h4>
                  <p>Cada pessoa da comunidade tem <strong>1 comentário por dia</strong> no Chat Mutante para alterar clima, cores, física, companheiros (corvo/drone) ou escrever diretamente nos <strong>Prédios dos Fundos</strong>, no <strong>Céu</strong>, nos <strong>Muros</strong> e no <strong>Asfalto</strong>.</p>
                </article>
              </div>
            </div>
          </aside>
        </div>

        <div class="emr-og-statusbar">
          <span id="og-status-left">EMORPHOSIS OS // METAMORPHOSIS.EXE PRONTO</span>
          <span>[ESC] FECHAR · [⛶] TELA CHEIA · [🔊] ÁUDIO</span>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
    document.body.classList.add("emr-og-open");
    window.dispatchEvent(new Event("emr:og-state"));

    (function setupCustomPresetPicker() {
      const hiddenEl = document.getElementById("og-mut-preset");
      const btnEl    = document.getElementById("og-mut-preset-btn");
      const lblEl    = document.getElementById("og-mut-preset-label");
      const listEl   = document.getElementById("og-mut-preset-list");
      if (!hiddenEl || !btnEl || !listEl) return;

      function closeMenu() {
        listEl.hidden = true;
        btnEl.setAttribute("aria-expanded", "false");
      }

      btnEl.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (btnEl.disabled) return;
        const willOpen = listEl.hidden;
        listEl.hidden = !willOpen;
        btnEl.setAttribute("aria-expanded", willOpen ? "true" : "false");
      });

      listEl.addEventListener("click", (ev) => {
        const opt = ev.target && ev.target.closest ? ev.target.closest("[data-preset-val]") : null;
        if (!opt) return;
        const val = opt.getAttribute("data-preset-val") || "auto";
        hiddenEl.value = val;
        if (lblEl) lblEl.textContent = opt.textContent || MUTATION_PRESETS[0].label;
        listEl.querySelectorAll(".emr-og-preset-opt").forEach((el) => {
          const sel = el === opt;
          el.classList.toggle("is-selected", sel);
          el.setAttribute("aria-selected", sel ? "true" : "false");
        });
        closeMenu();
      });

      backdrop.addEventListener("click", (ev) => {
        if (!listEl.hidden && !btnEl.contains(ev.target) && !listEl.contains(ev.target)) {
          closeMenu();
        }
      });
    })();

    const winEl        = document.getElementById("emr-og-window");
    const canvas       = document.getElementById("og-canvas");
    const ctx          = canvas.getContext("2d", { alpha: false });
    const startOverlay = document.getElementById("og-start-overlay");
    const goOverlay    = document.getElementById("og-gameover-overlay");
    const puzzleHud    = document.getElementById("og-puzzle-hud");
    const puzzleSeqEl  = document.getElementById("og-puzzle-seq");
    const hudScore     = document.getElementById("og-hud-score");
    const hudDist      = document.getElementById("og-hud-dist");
    const hudCombo     = document.getElementById("og-hud-combo");
    const hudPhase     = document.getElementById("og-hud-phase");
    const hudHearts    = document.getElementById("og-hud-hearts");
    const statusLeft   = document.getElementById("og-status-left");
    const mutBadgesEl  = document.getElementById("og-mut-badges");
    const contribEl    = document.getElementById("og-contrib-count");
    const rankListEl   = document.getElementById("og-rank-list");
    const chatListEl   = document.getElementById("og-chat-list");
    const tabRankCount = document.getElementById("og-tab-rank-count");
    const tabMutCount  = document.getElementById("og-tab-mut-count");
    const modBox       = document.getElementById("og-mod-queue-box");
    const modCountEl   = document.getElementById("og-mod-count");
    const modListEl    = document.getElementById("og-mod-list");

    const W = 800;
    const H = 420;
    const GROUND_Y = 342;

    // ========================================================================
    // CAMADAS OFFSCREEN PRÉ-RENDERIZADAS (MÁXIMA FLUIDEZ 60–120FPS!)
    // ========================================================================
    function makeOffscreen(w, h) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    }

    const skyLayer       = makeOffscreen(W, GROUND_Y);
    const farLayer       = makeOffscreen(W, GROUND_Y);
    const nearLayer      = makeOffscreen(W, 130);
    const roadLayer      = makeOffscreen(W, H - GROUND_Y);
    const scanlinesLayer = makeOffscreen(1, 1);
    // Scanlines movidas para CSS (.emr-og-stage::after) em GPU — zero custo por frame no Canvas!

    let texCache = null;
    let activeBuildings = [];

    function getPal() {
      const k = (serverState.world && serverState.world.palette) || "matrix";
      return PALETTES[k] || PALETTES.matrix;
    }

    // Re-renderiza as camadas de cenário SOMENTE quando o mundo muta ou as texturas terminam de carregar!
    function rebuildSceneLayers() {
      const pal = getPal();
      const world = serverState.world || {};
      const hasGrid     = texCache && texCache.grid && texCache.grid.complete && texCache.grid.naturalWidth > 0;
      const hasTopoFine = texCache && texCache.topoFine && texCache.topoFine.complete && texCache.topoFine.naturalWidth > 0;
      const hasTopoBold = texCache && texCache.topoBold && texCache.topoBold.complete && texCache.topoBold.naturalWidth > 0;
      const hasLogo     = texCache && texCache.logo && texCache.logo.complete && texCache.logo.naturalWidth > 0;

      // 1. CÉU NOTURNO + TEXTURA TOPOGRÁFICA OFICIAL + ESTRELAS + LUA
      const sctx = skyLayer.getContext("2d");
      const skyGrad = sctx.createLinearGradient(0, 0, 0, GROUND_Y);
      skyGrad.addColorStop(0, pal.skyTop);
      skyGrad.addColorStop(1, pal.skyBot);
      sctx.fillStyle = skyGrad;
      sctx.fillRect(0, 0, W, GROUND_Y);

      if (hasTopoFine) {
        sctx.save();
        sctx.globalAlpha = 0.22;
        sctx.globalCompositeOperation = "screen";
        sctx.drawImage(texCache.topoFine, 0, 0, W, GROUND_Y);
        sctx.restore();
      }
      // Tinta sutil da paleta atual sobre a textura
      if (world.palette && world.palette !== "matrix") {
        sctx.fillStyle = pal.accentTint;
        sctx.fillRect(0, 0, W, GROUND_Y);
      }

      // Estrelas pixeladas
      if (world.stars !== false) {
        sctx.fillStyle = pal.secondary;
        for (let i = 0; i < 42; i++) {
          const sx = (i * 97 + 23) % W;
          const sy = (i * 53 + 11) % 165;
          sctx.globalAlpha = 0.25 + ((i % 4) * 0.16);
          sctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1.5, i % 5 === 0 ? 2 : 1.5);
        }
        sctx.globalAlpha = 1;
      }

      // Lua Neon (Normal ou Gigante via mutação!)
      const moonR = world.big_moon ? 84 : 44;
      const moonX = 655;
      const moonY = world.big_moon ? 116 : 96;
      sctx.fillStyle = pal.accentSoft;
      sctx.beginPath();
      sctx.arc(moonX, moonY, moonR + 14, 0, Math.PI * 2);
      sctx.fill();
      sctx.fillStyle = pal.accent;
      sctx.globalAlpha = world.big_moon ? 0.34 : 0.24;
      sctx.beginPath();
      sctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      sctx.fill();
      sctx.globalAlpha = 1;

      // 2. PRÉDIOS DOS FUNDOS (Com Texturas Oficiais + Logo EMORPHOSIS + Frases `building_tags`!)
      const fctx = farLayer.getContext("2d");
      fctx.clearRect(0, 0, W, GROUND_Y);
      const bDensity = world.buildings_density || "normal";
      const buildings = bDensity === "dense" ? [
        { x: 0,   w: 62,  h: 190 },
        { x: 52,  w: 88,  h: 262, heroSign: true },
        { x: 130, w: 58,  h: 158 },
        { x: 178, w: 78,  h: 228 },
        { x: 244, w: 102, h: 274, heroSign: true },
        { x: 332, w: 66,  h: 196 },
        { x: 386, w: 94,  h: 244, hasLogo: true },
        { x: 468, w: 68,  h: 175 },
        { x: 522, w: 112, h: 268, heroSign: true },
        { x: 618, w: 64,  h: 210 },
        { x: 672, w: 74,  h: 236 },
        { x: 734, w: 68,  h: 184 }
      ] : bDensity === "sparse" ? [
        { x: 18,  w: 118, h: 175, heroSign: true },
        { x: 260, w: 112, h: 205, hasLogo: true },
        { x: 520, w: 120, h: 190, heroSign: true },
        { x: 690, w: 96,  h: 145 }
      ] : [
        { x: 0,   w: 94,  h: 175 },
        { x: 98,  w: 122, h: 245, heroSign: true },
        { x: 224, w: 72,  h: 145 },
        { x: 300, w: 144, h: 258, heroSign: true },
        { x: 448, w: 92,  h: 192, hasLogo: true },
        { x: 544, w: 138, h: 235, heroSign: true },
        { x: 686, w: 110, h: 185 }
      ];
      activeBuildings = buildings;
      const bTags = Array.isArray(world.building_tags) ? world.building_tags : [];
      let bTagIdx = 0;

      buildings.forEach((b, idx) => {
        const by = GROUND_Y - b.h;
        // Corpo do prédio com textura oficial topográfica/grade recortada dentro da silhueta!
        fctx.save();
        fctx.beginPath();
        fctx.rect(b.x, by, b.w, b.h);
        fctx.clip();

        fctx.fillStyle = pal.buildingFar;
        fctx.fillRect(b.x, by, b.w, b.h);

        if (idx % 2 === 0 && hasTopoFine) {
          fctx.globalAlpha = 0.28;
          fctx.drawImage(texCache.topoFine, b.x - idx * 40, by, 320, 260);
        } else if (hasGrid) {
          fctx.globalAlpha = 0.32;
          fctx.drawImage(texCache.grid, b.x, by, b.w * 1.4, b.h);
        }
        fctx.globalAlpha = 1;

        // Janelas sutis (pré-baked! Com brilho alaranjado se os prédios estiverem pegando fogo!)
        for (let wy = by + 16; wy < GROUND_Y - 75; wy += 20) {
          for (let wx = b.x + 10; wx < b.x + b.w - 16; wx += 18) {
            if ((idx * 11 + wy + wx) % 3 === 0) {
              if (world.buildings_fire && (idx + wy + wx) % 2 === 0) {
                fctx.fillStyle = "rgba(255, 118, 28, 0.85)";
              } else {
                fctx.fillStyle = pal.accentSoft;
              }
              fctx.fillRect(wx, wy, 7, 9);
            }
          }
        }
        fctx.restore();

        // Contorno neon sutil do topo do prédio (ou laranja quente quando em chamas!)
        fctx.strokeStyle = world.buildings_fire ? "rgba(255, 110, 30, 0.55)" : pal.accentSoft;
        fctx.lineWidth = 1.2;
        fctx.strokeRect(b.x + 0.5, by + 0.5, b.w - 1, b.h);

        // Cobertura de neve gelada no telhado se Nevasca estiver ativa
        if (world.snow) {
          fctx.fillStyle = "rgba(220, 248, 255, 0.72)";
          fctx.fillRect(b.x, by, b.w, 4);
        }

        // Antena no telhado
        if (idx % 2 === 1) {
          fctx.fillStyle = pal.accentSoft;
          fctx.fillRect(b.x + b.w * 0.5 - 1, by - 22, 2, 22);
          fctx.fillStyle = pal.hazard;
          fctx.fillRect(b.x + b.w * 0.5 - 2, by - 24, 4, 4);
        }

        // Logo oficial EMORPHOSIS no prédio central
        if (b.hasLogo && hasLogo) {
          fctx.save();
          fctx.fillStyle = "rgba(2, 10, 4, 0.84)";
          fctx.fillRect(b.x + 6, by - 20, b.w - 12, 18);
          fctx.strokeStyle = pal.accent;
          fctx.lineWidth = 1.2;
          fctx.strokeRect(b.x + 6, by - 20, b.w - 12, 18);
          fctx.drawImage(texCache.logo, b.x + 10, by - 17, b.w - 20, 12);
          fctx.restore();
        }

        // LETREIRO / PICHAÇÃO GIGANTE NO PRÉDIO DOS FUNDOS (`building_tags`)!
        if (b.heroSign && bTags.length > 0) {
          const tObj = bTags[(bTags.length - 1 - (bTagIdx % bTags.length))];
          bTagIdx++;
          const signPad = 6;
          const signX = b.x + signPad;
          const signW = b.w - signPad * 2;
          const signY = by + 22;
          const signH = 64;

          fctx.fillStyle = "rgba(2, 9, 4, 0.88)";
          fctx.fillRect(signX, signY, signW, signH);
          fctx.strokeStyle = pal.accent;
          fctx.lineWidth = 1.8;
          fctx.strokeRect(signX, signY, signW, signH);

          // Auto-ajusta tamanho da fonte para caber 100% da frase sem cortar!
          let fSize = 13;
          fctx.font = `bold ${fSize}px 'Share Tech Mono', monospace`;
          let lines = wrapLines(fctx, tObj.text, signW - 10, 2);
          while (fSize > 8 && lines.some((ln) => fctx.measureText(ln).width > signW - 10)) {
            fSize--;
            fctx.font = `bold ${fSize}px 'Share Tech Mono', monospace`;
            lines = wrapLines(fctx, tObj.text, signW - 10, 2);
          }

          fctx.textAlign = "center";
          fctx.fillStyle = pal.accent;
          lines.forEach((ln, li) => {
            const ly = signY + (lines.length === 1 ? 30 : 23 + li * (fSize + 4));
            fctx.fillText(ln, signX + signW / 2, ly);
          });
          fctx.fillStyle = pal.secondary;
          fctx.font = "9px 'Share Tech Mono', monospace";
          fctx.fillText(tObj.author.slice(0, 18), signX + signW / 2, signY + signH - 8);
          fctx.textAlign = "left";
        }
      });

      // 3. MUROS DA RUA (Com Textura Topográfica Bold Oficial + Pichações `wall_tags`!)
      const nctx = nearLayer.getContext("2d");
      nctx.clearRect(0, 0, W, 130);
      const wTags = (Array.isArray(world.wall_tags) && world.wall_tags.length > 0)
        ? world.wall_tags
        : [{ text: "IDENTIDADE NÃO SE COMPRA PRONTA", author: "@shdxwwww" }];

      for (let i = 0; i < 3; i++) {
        const wx = i * 268;
        const ww = 252;
        const wh = 86 + (i % 2) * 16;
        const wy = 130 - wh;

        nctx.save();
        nctx.beginPath();
        nctx.rect(wx, wy, ww, wh);
        nctx.clip();

        nctx.fillStyle = pal.buildingNear;
        nctx.fillRect(wx, wy, ww, wh);

        // Textura oficial Bold Topographic composta discretamente nos muros!
        if (hasTopoBold) {
          nctx.globalAlpha = 0.25;
          nctx.drawImage(texCache.topoBold, wx - i * 80, wy - 40, 360, 210);
        }
        if (world.palette && world.palette !== "matrix") {
          nctx.globalAlpha = 1;
          nctx.fillStyle = pal.accentTint;
          nctx.fillRect(wx, wy, ww, wh);
        }
        nctx.restore();

        nctx.strokeStyle = pal.accentSoft;
        nctx.lineWidth = 1.4;
        nctx.strokeRect(wx + 0.5, wy + 0.5, ww - 1, wh - 1);

        // Pichação / Lambe-lambe completa (2 linhas limpas, nunca corta no meio!)
        const tagObj = wTags[(wTags.length - 1 - (i % wTags.length))];
        if (tagObj) {
          nctx.fillStyle = "rgba(2, 8, 3, 0.68)";
          nctx.fillRect(wx + 8, wy + 12, ww - 16, wh - 24);

          let fSize = 12;
          nctx.font = `bold ${fSize}px 'Share Tech Mono', monospace`;
          let lines = wrapLines(nctx, tagObj.text, ww - 30, 2);
          while (fSize > 9 && lines.some((ln) => nctx.measureText(ln).width > ww - 30)) {
            fSize--;
            nctx.font = `bold ${fSize}px 'Share Tech Mono', monospace`;
            lines = wrapLines(nctx, tagObj.text, ww - 30, 2);
          }

          nctx.fillStyle = pal.accent;
          lines.forEach((ln, li) => {
            nctx.fillText(ln, wx + 15, wy + 31 + li * (fSize + 5));
          });
          nctx.fillStyle = pal.secondary;
          nctx.globalAlpha = 0.78;
          nctx.font = "10px 'Share Tech Mono', monospace";
          nctx.fillText(`// ${tagObj.author}`, wx + 15, wy + wh - 17);
          nctx.globalAlpha = 1;
        }
      }

      // 4. ASFALTO CYBER COM TEXTURA OFICIAL DE GRADE (tex-grid.webp)
      const rctx = roadLayer.getContext("2d");
      const rh = H - GROUND_Y;
      rctx.fillStyle = pal.road;
      rctx.fillRect(0, 0, W, rh);
      if (hasGrid) {
        rctx.save();
        rctx.globalAlpha = 0.34;
        rctx.drawImage(texCache.grid, 0, 0, W, rh * 2.2);
        rctx.restore();
      }
      if (world.palette && world.palette !== "matrix") {
        rctx.fillStyle = pal.accentTint;
        rctx.fillRect(0, 0, W, rh);
      }
      rctx.fillStyle = pal.accent;
      rctx.fillRect(0, 0, W, 2);
    }

    // Inicia carregamento das texturas oficiais
    texCache = loadOfficialTextures(() => {
      rebuildSceneLayers();
    });
    rebuildSceneLayers();

    // ========================================================================
    // ABAS, ORIENTAÇÃO HORIZONTAL MOBILE & SINCRONIZAÇÃO COM SERVIDOR
    // ========================================================================
    let activeSideTab = "rank";
    let activeMobileTab = "play";
    let forcedLandscape = false;

    function syncOrientationLayout() {
      if (!winEl) return;
      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;
      const isNaturalMobileLandscape = vw > vh && vh <= 560 && vw <= 1024;

      if (isNaturalMobileLandscape && forcedLandscape) {
        // O aparelho girou de verdade para horizontal — remove rotação CSS p/ não girar 180°!
        forcedLandscape = false;
      }

      const useLandscapeLayout = forcedLandscape || isNaturalMobileLandscape;
      winEl.classList.toggle("is-forced-landscape", forcedLandscape);
      winEl.classList.toggle("is-landscape-layout", useLandscapeLayout);

      const landBtn = document.getElementById("og-btn-landscape");
      if (landBtn) {
        landBtn.classList.toggle("is-active", useLandscapeLayout);
        landBtn.title = useLandscapeLayout ? "Voltar ao Modo Vertical" : "Jogar na Horizontal (Modo Paisagem no Celular)";
      }
    }

    function syncTabViews() {
      syncOrientationLayout();
      const isLandscape = winEl && winEl.classList.contains("is-landscape-layout");
      const isDesktopWide = !isLandscape && window.innerWidth >= 1040;
      const playPane = backdrop.querySelector('[data-og-pane="play"]');
      const sidePane = document.getElementById("emr-og-side-pane");
      const subPanels = backdrop.querySelectorAll(".emr-og-subpanel");

      backdrop.querySelectorAll(".emr-og-tab").forEach((btn) => {
        const t = btn.getAttribute("data-og-tab");
        btn.classList.toggle("active", isDesktopWide ? (t === "play" || t === activeSideTab) : (t === activeMobileTab));
      });

      if (isDesktopWide) {
        if (playPane) playPane.hidden = false;
        if (sidePane) sidePane.hidden = false;
        subPanels.forEach((p) => { p.hidden = p.getAttribute("data-og-pane") !== activeSideTab; });
      } else {
        if (playPane) playPane.hidden = activeMobileTab !== "play";
        if (sidePane) sidePane.hidden = activeMobileTab === "play";
        subPanels.forEach((p) => { p.hidden = p.getAttribute("data-og-pane") !== activeMobileTab; });
      }
    }

    async function toggleHorizontalMode() {
      if (!winEl) return;
      const isCurrentlyLand = forcedLandscape || winEl.classList.contains("is-landscape-layout");
      if (isCurrentlyLand) {
        forcedLandscape = false;
        try {
          if (window.screen && window.screen.orientation && typeof window.screen.orientation.unlock === "function") {
            window.screen.orientation.unlock();
          }
        } catch (_) {}
        try {
          if (document.fullscreenElement && document.exitFullscreen) {
            await document.exitFullscreen();
          }
        } catch (_) {}
        syncTabViews();
        return;
      }

      activeMobileTab = "play";
      try {
        if (!document.fullscreenElement && winEl.requestFullscreen) {
          await winEl.requestFullscreen();
        } else if (!document.webkitFullscreenElement && winEl.webkitRequestFullscreen) {
          winEl.webkitRequestFullscreen();
        }
      } catch (_) {}

      try {
        if (window.screen && window.screen.orientation && typeof window.screen.orientation.lock === "function") {
          await window.screen.orientation.lock("landscape");
        }
      } catch (_) {}

      setTimeout(() => {
        // Se a tela continuou em pé (iOS, PWA com trava de rotação ou navegador que ignora lock), gira 90° via CSS!
        if (window.innerHeight > window.innerWidth) {
          forcedLandscape = true;
        }
        syncTabViews();
      }, 140);
    }

    backdrop.querySelectorAll(".emr-og-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.getAttribute("data-og-tab");
        if (t !== "play") activeSideTab = t;
        activeMobileTab = t;
        syncTabViews();
      });
    });

    if (initialTab && ["rank", "mutate", "lore"].includes(initialTab)) {
      activeSideTab = initialTab;
      if (window.innerWidth < 1040) activeMobileTab = initialTab;
    }
    syncTabViews();

    function renderServerStateUI() {
      const w = serverState.world || {};
      rebuildSceneLayers();

      if (contribEl) contribEl.textContent = String(w.contributors || 1);
      if (mutBadgesEl) {
        const badges = Array.isArray(w.active_badges) ? w.active_badges : [];
        mutBadgesEl.innerHTML = badges.map((b) => `<span class="emr-og-mut-pill">${esc(b)}</span>`).join("");
      }

      const board = Array.isArray(serverState.leaderboard) ? serverState.leaderboard : [];
      if (tabRankCount) tabRankCount.textContent = String(board.length);
      if (rankListEl) {
        if (board.length === 0) {
          rankListEl.innerHTML = `<div class="pg-comments-empty">Nenhum recorde registrado ainda. Seja o #1 da Emorphosis!</div>`;
        } else {
          rankListEl.innerHTML = board.map((r) => {
            const medal = r.rank === 1 ? "👑" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : `#${r.rank}`;
            return `
              <div class="emr-og-rank-row ${r.rank <= 3 ? "is-top3" : ""}">
                <span class="emr-og-rank-pos">${medal}</span>
                <div class="emr-og-rank-user">
                  <strong>${esc(r.name)} ${r.is_owner ? '<span class="pg-creator-chip">CRIADOR</span>' : ""}</strong>
                  <small>${r.username ? "@" + esc(r.username) + " · " : ""}Setor ${r.sector} · ${r.distance}m · Combo x${r.combo_max}</small>
                </div>
                <strong class="emr-og-rank-score">${Number(r.score || 0).toLocaleString("pt-BR")}</strong>
              </div>
            `;
          }).join("");
        }
      }

      const chat = Array.isArray(serverState.chat) ? serverState.chat : [];
      if (tabMutCount) tabMutCount.textContent = String(serverState.mutations_count || chat.length);

      const quotaNote = document.getElementById("og-daily-quota-note");
      const mutSubmit = document.getElementById("og-mut-submit");
      const mutTxtEl  = document.getElementById("og-mut-text");
      const mutPreEl  = document.getElementById("og-mut-preset");
      const mutPreBtn = document.getElementById("og-mut-preset-btn");
      const postedToday = Boolean(serverState.user_posted_today) && !serverState.is_moderator;
      if (quotaNote) {
        if (serverState.is_moderator) {
          quotaNote.textContent = "👑 Modo Criador · Todas as adições ficam salvas no histórico /jogo/.";
          quotaNote.classList.remove("is-warn");
        } else if (postedToday) {
          quotaNote.textContent = "⏳ Você já enviou sua 1 contribuição de hoje! Volte amanhã às 00h para fazer uma nova adição.";
          quotaNote.classList.add("is-warn");
        } else {
          quotaNote.textContent = "✨ Você tem 1 comentário disponível hoje para transformar o jogo (1/dia por usuário).";
          quotaNote.classList.remove("is-warn");
        }
      }
      if (mutSubmit) {
        mutSubmit.disabled = postedToday;
        mutSubmit.textContent = postedToday ? "✓ COTA DE HOJE USADA" : "🧬 CHECAR & MUTAR";
      }
      if (mutTxtEl) mutTxtEl.disabled = postedToday;
      if (mutPreEl) mutPreEl.disabled = postedToday;
      if (mutPreBtn) mutPreBtn.disabled = postedToday;

      const sess = getSession();
      const guestMutInput = document.getElementById("og-mut-guest");
      if (guestMutInput) {
        guestMutInput.hidden = Boolean(sess);
        if (!sess && !guestMutInput.value) {
          try { guestMutInput.value = localStorage.getItem(GUEST_NAME_KEY) || ""; } catch (_) {}
        }
      }

      if (chatListEl) {
        if (chat.length === 0) {
          chatListEl.innerHTML = `<div class="pg-comments-empty">Comente acima para aplicar a primeira mutação coletiva no mundo!</div>`;
        } else {
          chatListEl.innerHTML = chat.map((m) => `
            <article class="emr-og-chat-card ${m.is_own_pending ? "is-pending" : ""}">
              <div class="emr-og-chat-top">
                <strong>${esc(m.author_name)} ${m.author_username ? `<small>@${esc(m.author_username)}</small>` : ""} ${m.is_owner ? '<span class="pg-creator-chip">CRIADOR</span>' : ""}</strong>
                <span class="emr-og-chat-eff">${esc(m.effect_label || "🧱 MURO")}</span>
              </div>
              <p>${esc(m.text)}</p>
              <div class="emr-og-chat-foot">
                <span>${esc(m.created_br || "")}</span>
                ${m.is_own_pending ? (m.status === "pending_logical_review" ? '<span class="pg-pending-pill">🧠 REVISÃO LÓGICA</span>' : '<span class="pg-pending-pill">🛡️ EM VERIFICAÇÃO</span>') : ""}
                ${
                  (serverState.is_moderator || (sess && m.author_username && sess.username === m.author_username))
                    ? `<button type="button" class="pg-del-btn" data-og-del="${esc(m.id)}">🗑️</button>`
                    : ""
                }
              </div>
            </article>
          `).join("");

          chatListEl.querySelectorAll("[data-og-del]").forEach((b) => {
            b.addEventListener("click", async () => {
              const mid = b.getAttribute("data-og-del");
              const sNow = getSession();
              try {
                const delRes = await fetch(getApiUrl("api/official_game.php"), {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  cache: "no-store",
                  body: JSON.stringify({
                    action: "delete_chat",
                    mutation_id: mid,
                    author_email: sNow ? sNow.email : "",
                    author_token: sNow ? sNow.token : "",
                    admin_token: getAdminToken()
                  })
                });
                const delData = await delRes.json().catch(() => null);
                if (delData && delData.world) {
                  serverState.world = delData.world;
                  renderServerStateUI();
                }
              } catch (_) {}
              await flushClientCachesAndSw();
              await fetchServerState();
            });
          });
        }
      }

      const q = Array.isArray(serverState.moderation_queue) ? serverState.moderation_queue : [];
      if (modBox && modCountEl && modListEl) {
        if (serverState.is_moderator && q.length > 0) {
          modBox.hidden = false;
          modCountEl.textContent = String(q.length);
          modListEl.innerHTML = q.map((item) => {
            const dr = item.double_review || {};
            const st1 = (dr.stage_1_ethics && dr.stage_1_ethics.passed) || item.status === "pending_logical_review";
            const st2 = Boolean(dr.stage_2_logic && dr.stage_2_logic.passed);
            return `
            <div class="pg-mod-item">
              <div class="pg-mod-item-top">
                <strong>${esc(item.author_name)}</strong>
                <span>${esc(item.effect_label || "")}</span>
                <span>· ${esc(item.created_br || "")}</span>
              </div>
              <p class="pg-mod-text">"${esc(item.text)}"</p>
              <small class="pg-mod-reasons" style="display:block;margin-bottom:4px;">
                ${st1 ? "✓ 1ª Revisão (Ética)" : "⏳ 1ª Revisão (Ética)"} · ${st2 ? "✓ 2ª Checagem (Técnica)" : "⏳ 2ª Checagem (Técnica)"}
              </small>
              <small class="pg-mod-reasons">Motivo: ${esc((item.flag_reasons || []).join(" · "))}</small>
              <div class="pg-mod-actions">
                ${!st1 ? `<button type="button" class="sub-action-btn" data-og-mod="stage1_ok" data-og-mid="${esc(item.id)}">✓ 1ª ÉTICA OK (IR P/ 2ª)</button>` : ""}
                <button type="button" class="pg-mod-approve-btn" data-og-mod="approve" data-og-mid="${esc(item.id)}">✓ APROVAR DUPLA REVISÃO &amp; APLICAR</button>
                <button type="button" class="pg-mod-reject-btn" data-og-mod="reject" data-og-mid="${esc(item.id)}">✕ RECUSAR</button>
              </div>
            </div>
          `;
          }).join("");

          modListEl.querySelectorAll("[data-og-mod]").forEach((mb) => {
            mb.addEventListener("click", async () => {
              mb.disabled = true;
              const sNow = getSession();
              try {
                const modRes = await fetch(getApiUrl("api/official_game.php"), {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  cache: "no-store",
                  body: JSON.stringify({
                    action: "moderate",
                    mutation_id: mb.getAttribute("data-og-mid"),
                    decision: mb.getAttribute("data-og-mod"),
                    author_email: sNow ? sNow.email : "",
                    author_token: sNow ? sNow.token : "",
                    admin_token: getAdminToken()
                  })
                });
                const modData = await modRes.json().catch(() => null);
                if (modData && modData.world) {
                  serverState.world = modData.world;
                  renderServerStateUI();
                }
              } catch (_) {}
              await flushClientCachesAndSw();
              await fetchServerState();
            });
          });
        } else {
          modBox.hidden = true;
        }
      }
    }

    async function flushClientCachesAndSw() {
      try {
        if ("caches" in window) {
          const keys = await window.caches.keys();
          await Promise.all(
            keys.map(async (k) => {
              const cache = await window.caches.open(k);
              const reqs = await cache.keys();
              await Promise.all(
                reqs
                  .filter((r) => {
                    try {
                      const p = new URL(r.url).pathname;
                      return /\.(js|css|html|php)(\?|$)/i.test(p) || p === "/";
                    } catch (_) {
                      return false;
                    }
                  })
                  .map((r) => cache.delete(r))
              );
            })
          );
        }
      } catch (_) {}
      try {
        if ("serviceWorker" in navigator) {
          if (navigator.serviceWorker.controller) {
            navigator.serviceWorker.controller.postMessage({ type: "FLUSH_GAME_CACHE" });
          }
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
        }
      } catch (_) {}
    }

    let hotReloadingEngine = false;
    function hotReloadNewerEngine(newVer, reopenTab) {
      if (hotReloadingEngine || !newVer || newVer === ENGINE_VER) return;
      hotReloadingEngine = true;
      const oldScript = document.querySelector('script[src*="official-game.js"]');
      if (oldScript) oldScript.remove();
      const s = document.createElement("script");
      s.src = getApiUrl(`assets/js/official-game.js?v=${encodeURIComponent(newVer)}&_t=${Date.now()}`);
      s.onload = () => {
        if (window.EmorphosisOfficialGame && typeof window.EmorphosisOfficialGame.open === "function") {
          closeApp();
          window.EmorphosisOfficialGame.open(reopenTab || activeSideTab);
        }
      };
      document.body.appendChild(s);
    }

    async function fetchServerState() {
      const s = getSession();
      const params = new URLSearchParams();
      if (s && s.email && s.token) {
        params.set("viewer_email", s.email);
        params.set("viewer_token", s.token);
      }
      const adm = getAdminToken();
      if (adm) params.set("admin_token", adm);
      params.set("_t", String(Date.now()));
      try {
        const res = await fetch(getApiUrl("api/official_game.php?" + params.toString()), { cache: "no-store" });
        const data = await res.json();
        if (data && data.ok) {
          serverState = data;
          renderServerStateUI();
          if (data.engine_ver && data.engine_ver !== ENGINE_VER) {
            await flushClientCachesAndSw();
            hotReloadNewerEngine(data.engine_ver, activeSideTab);
          }
        }
      } catch (_) {
        renderServerStateUI();
      }
    }

    const mutForm = document.getElementById("og-mut-form");
    const drBox        = document.getElementById("og-double-review-box");
    const drStep1El    = document.getElementById("og-dr-step1");
    const drStep2El    = document.getElementById("og-dr-step2");
    const drConfirmBtn = document.getElementById("og-dr-confirm-btn");
    const drCancelBtn  = document.getElementById("og-dr-cancel-btn");
    let pendingCheckedPayload = null;

    function clearDoubleReviewPreview() {
      pendingCheckedPayload = null;
      if (drBox) drBox.hidden = true;
    }

    async function commitMutatePayload(payload) {
      const txtEl = document.getElementById("og-mut-text");
      const preEl = document.getElementById("og-mut-preset");
      const fbEl  = document.getElementById("og-mut-feedback");
      const subEl = document.getElementById("og-mut-submit");
      if (subEl) subEl.disabled = true;
      if (drConfirmBtn) drConfirmBtn.disabled = true;
      if (fbEl) { fbEl.textContent = "Aplicando metamorfose após revisão dupla..."; fbEl.className = "form-feedback"; }
      try {
        const res = await fetch(getApiUrl("api/official_game.php?_t=" + Date.now()), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify(Object.assign({}, payload, { action: "mutate_chat", double_check_confirmed: true }))
        });
        const data = await res.json();
        if (data && data.ok) {
          clearDoubleReviewPreview();
          if (txtEl) txtEl.value = "";
          if (preEl) preEl.value = "auto";
          const preLbl = document.getElementById("og-mut-preset-label");
          if (preLbl) preLbl.textContent = MUTATION_PRESETS[0].label;
          document.querySelectorAll("#og-mut-preset-list .emr-og-preset-opt").forEach((el, idx) => {
            el.classList.toggle("is-selected", idx === 0);
            el.setAttribute("aria-selected", idx === 0 ? "true" : "false");
          });
          // Atualiza o cache do navegador/SW e aplica o novo estado do mundo IMEDIATAMENTE!
          await flushClientCachesAndSw();
          if (data.world) {
            serverState.world = data.world;
            renderServerStateUI();
          }
          const isHeld = Boolean(data.flagged || data.logical_review);
          if (fbEl) {
            fbEl.textContent = data.message || "Mutação enviada!";
            fbEl.className = isHeld ? "form-feedback warn" : "form-feedback ok";
          }
          if (!isHeld) {
            audio.phaseShift();
            triggerBannerToast("🧬 METAMORFOSE APLICADA!", data.effect_label || "Mundo alterado ao vivo!");
          } else if (data.logical_review) {
            triggerBannerToast("🧠 2ª REVISÃO TÉCNICA PENDENTE", "1ª Ética aprovada! Aguardando confirmação técnica antes de ir ao vivo.");
          }
          if (data.engine_ver && data.engine_ver !== ENGINE_VER) {
            hotReloadNewerEngine(data.engine_ver, "mutate");
            return;
          }
          await fetchServerState();
        } else {
          if (fbEl) {
            fbEl.textContent = (data && data.error) || "Erro ao enviar mutação.";
            fbEl.className = (data && data.daily_limited) ? "form-feedback warn" : "form-feedback err";
          }
        }
      } catch (_) {
        if (fbEl) {
          fbEl.textContent = "Falha de conexão com o servidor.";
          fbEl.className = "form-feedback err";
        }
      } finally {
        if (drConfirmBtn) drConfirmBtn.disabled = false;
        if (subEl && !serverState.user_posted_today) subEl.disabled = false;
      }
    }

    if (mutForm) {
      document.getElementById("og-mut-text")?.addEventListener("input", clearDoubleReviewPreview);
      if (drCancelBtn) {
        drCancelBtn.addEventListener("click", () => {
          clearDoubleReviewPreview();
          document.getElementById("og-mut-text")?.focus();
        });
      }
      if (drConfirmBtn) {
        drConfirmBtn.addEventListener("click", () => {
          if (pendingCheckedPayload) commitMutatePayload(pendingCheckedPayload);
        });
      }

      mutForm.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const txtEl = document.getElementById("og-mut-text");
        const preEl = document.getElementById("og-mut-preset");
        const gEl   = document.getElementById("og-mut-guest");
        const fbEl  = document.getElementById("og-mut-feedback");
        const subEl = document.getElementById("og-mut-submit");
        const txt = String((txtEl && txtEl.value) || "").trim();
        if (txt.length < 3) return;
        const s = getSession();
        const guestName = gEl ? String(gEl.value || "").trim() : "";
        if (!s && guestName) {
          try { localStorage.setItem(GUEST_NAME_KEY, guestName); } catch (_) {}
        }
        const payload = {
          text: txt,
          preset: preEl ? preEl.value : "auto",
          guest_name: guestName,
          author_email: s ? s.email : "",
          author_token: s ? s.token : "",
          author_name: s ? s.name : "",
          author_username: s ? s.username : "",
          author_picture: s ? s.picture : "",
          admin_token: getAdminToken()
        };
        if (subEl) subEl.disabled = true;
        if (fbEl) { fbEl.textContent = "Executando revisão dupla (Ética + Técnica)..."; fbEl.className = "form-feedback"; }
        try {
          const res = await fetch(getApiUrl("api/official_game.php"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "preview_parse",
              text: txt,
              preset: payload.preset
            })
          });
          const check = await res.json();
          if (check && check.ok && check.double_review) {
            const dr = check.double_review;
            const st1 = dr.stage_1_ethics || {};
            const st2 = dr.stage_2_logic || {};
            pendingCheckedPayload = payload;
            if (drStep1El) {
              drStep1El.innerHTML = `<span style="color:${st1.passed ? "#39ff48" : "#ff6b7a"};font-weight:700;">${st1.passed ? "✓" : "⚠️"} 1ª REVISÃO (ÉTICA/MORAL):</span> ${esc((st1.notes || []).join(" · "))}`;
            }
            if (drStep2El) {
              drStep2El.innerHTML = `<span style="color:${st2.passed ? "#39ff48" : "#ffd23f"};font-weight:700;">${st2.passed ? "✓" : "🧠"} 2ª REVISÃO (TÉCNICA):</span> <strong>${esc(st2.summary || "")}</strong> — ${esc((st2.notes || []).join(" · "))}`;
            }
            if (drBox) drBox.hidden = false;
            if (fbEl) {
              fbEl.textContent = st1.passed
                ? "Pré-checagem dupla concluída! Clique em 'CONFIRMAR DUPLA CHECAGEM & APLICAR' acima."
                : "Aviso da 1ª Revisão Ética — se enviar mesmo assim, ficará retido para moderação.";
              fbEl.className = st1.passed && st2.passed ? "form-feedback ok" : "form-feedback warn";
            }
          } else {
            await commitMutatePayload(payload);
          }
        } catch (_) {
          await commitMutatePayload(payload);
        } finally {
          if (subEl && !serverState.user_posted_today) subEl.disabled = false;
        }
      });
    }

    // ========================================================================
    // MOTOR ARCADE ULTRA-FLUIDO (COYOTE TIME + JUMP BUFFER + ZERO LAG)
    // ========================================================================
    let rafId = null;
    let lastTime = 0;
    let running = false;
    let gameOver = false;
    let runSession = { run_id: "", start_ts: 0, run_token: "" };
    let scoreSubmitted = false;

    let score = 0;
    let distance = 0;
    let sector = 1;
    let combo = 1;
    let comboMax = 1;
    let comboTimer = 0;
    let hearts = 3;
    let invulnTimer = 0;
    let hitstopTimer = 0;
    let shakeTimer = 0;
    let shakeMag = 0;
    let lastHitCause = "barrier";
    let lightningFlash = 0;
    let lightningBoltX = 0;
    let lightningCd = 4.5;

    let statJumps = 0;
    let statHits = 0;
    let statItems = 0;

    let phase = "run";
    let phaseTimer = 0;
    let combatKillsNeeded = 3;
    let combatKillsDone = 0;
    let cutsceneTimer = 0;

    let puzzleSeq = [];
    let puzzleIdx = 0;
    let puzzleTimeLeft = 10;

    let bannerTitle = "";
    let bannerSub = "";
    let bannerTimer = 0;

    // Cache de dirty-check do HUD (só atualiza DOM quando o texto mudar!)
    const lastHud = { score: "", dist: "", combo: "", hearts: "", phase: "" };

    function triggerBannerToast(title, sub) {
      bannerTitle = title;
      bannerSub = sub;
      bannerTimer = 2.6;
    }

    const player = {
      x: 124,
      y: GROUND_Y,
      vy: 0,
      w: 32,
      h: 54,
      jumpsLeft: 2,
      coyoteTimer: 0,
      jumpBuffer: 0,
      sliding: false,
      slideTimer: 0,
      attackTimer: 0,
      attackCd: 0,
      runAnim: 0
    };

    let obstacles = [];
    let enemies = [];
    let items = [];
    let roadGaps = [];
    let projectiles = [];
    let boss = null;
    let bossBolts = [];
    let bossClones = [];
    let bossLaser = null;
    let firePools = [];
    let skyMeteors = [];
    let roadFirePatches = [];
    let allyShots = [];
    let chainArcs = [];
    let bossDefeatedInSector = false;
    let spawnGapTimer = 2.2;
    let meteorSpawnTimer = 2.6;
    let roadFireSpawnTimer = 3.0;
    let quakeTimer = 5.5;
    let slowmoTimer = 0;
    let slowmoCd = 0;
    let worldClock = 0;
    let shieldActive = false;
    let shieldRechargeTimer = 0;
    let particles = [];
    let popups = [];
    const rainDrops = [];
    const fireEmbers = [];
    const snowFlakes = [];
    const choppers = [
      { x: 180, y: 74, dir: 1, spd: 58, sweep: 0.4 },
      { x: 640, y: 108, dir: -1, spd: 46, sweep: 2.3 }
    ];
    const ally = {
      x: 92,
      y: GROUND_Y - 72,
      vx: 0,
      vy: 0,
      state: "orbit", // orbit | dive | return | lunge
      timer: 0.85,
      targetType: null,
      targetRef: null,
      aimX: 0,
      aimY: 0,
      laserFlash: 0,
      jumping: false
    };
    let spawnObsTimer = 1.1;
    let spawnItemTimer = 0.7;
    let spawnEnemyTimer = 0.7;

    function hasPower(name) {
      const pw = serverState.world && serverState.world.powers;
      return Array.isArray(pw) && pw.includes(name);
    }
    let scrollFar = 0;
    let scrollNear = 0;
    let scrollSkySign = 0;
    let roadOffset = 0;
    let smoothScroll = 340;
    let bassTick = 0;
    let compAnim = 0;

    for (let i = 0; i < 55; i++) {
      rainDrops.push({ x: Math.random() * W, y: Math.random() * H, len: 10 + Math.random() * 14, spd: 460 + Math.random() * 240 });
    }
    for (let i = 0; i < 36; i++) {
      fireEmbers.push({
        x: Math.random() * W,
        y: GROUND_Y - Math.random() * 220,
        vx: -22 - Math.random() * 38,
        vy: -28 - Math.random() * 52,
        size: 2 + Math.random() * 2.5,
        phase: Math.random() * 6.28
      });
    }
    for (let i = 0; i < 52; i++) {
      snowFlakes.push({
        x: Math.random() * W,
        y: Math.random() * GROUND_Y,
        spd: 34 + Math.random() * 44,
        sway: Math.random() * 6.28,
        size: 2 + (i % 3)
      });
    }

    function getSpeedMult() {
      const sp = (serverState.world && serverState.world.speed) || "normal";
      const base = sp === "turbo" ? 1.2 : sp === "chill" ? 0.84 : 1.0;
      return base * (1 + Math.min(sector - 1, 6) * 0.095);
    }

    function getGravityVal() {
      const g = (serverState.world && serverState.world.gravity) || "normal";
      return g === "low" ? 1300 : 1840;
    }

    function spawnBurst(x, y, color, count) {
      const n = Math.min(count || 10, 24);
      for (let i = 0; i < n; i++) {
        if (particles.length > 90) particles.shift();
        const ang = Math.random() * Math.PI * 2;
        const spd = 65 + Math.random() * 210;
        particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 50,
          life: 0.32 + Math.random() * 0.28,
          maxLife: 0.6,
          size: 3 + Math.random() * 3.5,
          color
        });
      }
    }

    function addPopup(x, y, text, color) {
      if (popups.length > 10) popups.shift();
      popups.push({ x, y, text, color: color || "#39ff48", life: 0.85 });
    }

    function addScore(pts, x, y, label) {
      const gain = Math.round(pts * combo);
      score += gain;
      comboTimer = 4.2;
      addPopup(x || player.x + 20, y || player.y - 60, label ? `${label} +${gain}` : `+${gain}`, getPal().accent);
    }

    function bumpCombo() {
      combo = Math.min(12, combo + 1);
      if (combo > comboMax) comboMax = combo;
      comboTimer = 4.2;
    }

    function hurtPlayer(cause) {
      if (invulnTimer > 0 || gameOver) return;
      if (shieldActive) {
        shieldActive = false;
        shieldRechargeTimer = 16;
        invulnTimer = 1.2;
        shakeTimer = 0.14;
        shakeMag = 5;
        audio.phaseShift();
        spawnBurst(player.x + 16, player.y - 26, getPal().secondary, 18);
        addPopup(player.x + 10, player.y - 62, "🛡️ ESCUDO ABSORVEU!", getPal().secondary);
        return;
      }
      hearts--;
      lastHitCause = cause || "barrier";
      invulnTimer = 1.35;
      combo = 1;
      shakeTimer = 0.22;
      shakeMag = 8;
      hitstopTimer = 0.05;
      audio.hit();
      vibrate([32, 26, 32]);
      spawnBurst(player.x + 16, player.y - 26, "#ff3b5c", 16);
      if (hearts <= 0) endRun();
    }

    function updateHud() {
      const sStr = String(Math.floor(score)).padStart(5, "0");
      if (sStr !== lastHud.score && hudScore) { lastHud.score = sStr; hudScore.textContent = sStr; }

      const dStr = `${Math.floor(distance)}m`;
      if (dStr !== lastHud.dist && hudDist) { lastHud.dist = dStr; hudDist.textContent = dStr; }

      const cStr = `x${combo}`;
      if (cStr !== lastHud.combo && hudCombo) { lastHud.combo = cStr; hudCombo.textContent = cStr; }

      const hStr = "♥".repeat(Math.max(0, hearts)) + "♡".repeat(Math.max(0, 3 - hearts));
      if (hStr !== lastHud.hearts && hudHearts) { lastHud.hearts = hStr; hudHearts.textContent = hStr; }

      const pMap = {
        run: `🏃 SETOR 0${sector} · CORRIDA NA RUA${hasPower("shield") ? (shieldActive ? " · 🛡️ON" : " · 🛡️...") : ""}`,
        combat: boss
          ? `👑 ${boss.name} · HP ${Math.max(0, boss.hp)}/${boss.maxHp}${boss.shieldHp > 0 ? " · 🛡️" + boss.shieldHp : ""}`
          : `⚡ SETOR 0${sector} · CONFRONTO (${combatKillsDone}/${combatKillsNeeded})`,
        puzzle: `📡 SETOR 0${sector} · ANTENA PIRATA`,
        cutscene: `✨ METAMORFOSE · SETOR 0${sector}`
      };
      const pStr = pMap[phase] || pMap.run;
      if (pStr !== lastHud.phase && hudPhase) { lastHud.phase = pStr; hudPhase.textContent = pStr; }
    }

    async function requestStartRunToken() {
      runSession = { run_id: "", start_ts: 0, run_token: "" };
      try {
        const res = await fetch(getApiUrl("api/official_game.php"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "start_run" })
        });
        const data = await res.json();
        if (data && data.ok) {
          runSession = { run_id: data.run_id || "", start_ts: Number(data.start_ts || 0), run_token: data.run_token || "" };
        }
      } catch (_) {}
    }

    async function submitScoreToServer(guestNameOverride) {
      if (scoreSubmitted || !runSession.run_id) return;
      const fbEl = document.getElementById("og-score-feedback");
      const s = getSession();
      const guestName = guestNameOverride || (document.getElementById("og-guest-score-name")?.value || "").trim();

      if (!s && !guestName) {
        const gRow = document.getElementById("og-guest-score-row");
        if (gRow) gRow.hidden = false;
        if (fbEl) { fbEl.textContent = "Digite seu apelido acima para entrar no Ranking Oficial!"; fbEl.className = "form-feedback"; }
        return;
      }
      if (!s && guestName) {
        try { localStorage.setItem(GUEST_NAME_KEY, guestName); } catch (_) {}
      }

      scoreSubmitted = true;
      if (fbEl) { fbEl.textContent = "Validando partida no servidor anti-trapaça..."; fbEl.className = "form-feedback"; }
      try {
        const res = await fetch(getApiUrl("api/official_game.php"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "submit_score",
            run_id: runSession.run_id,
            start_ts: runSession.start_ts,
            run_token: runSession.run_token,
            score: Math.floor(score),
            distance: Math.floor(distance),
            sector,
            combo_max: comboMax,
            jumps: statJumps,
            hits: statHits,
            items: statItems,
            guest_name: guestName,
            author_email: s ? s.email : "",
            author_token: s ? s.token : "",
            author_name: s ? s.name : "",
            author_username: s ? s.username : "",
            author_picture: s ? s.picture : ""
          })
        });
        const data = await res.json();
        const gRow = document.getElementById("og-guest-score-row");
        if (gRow) gRow.hidden = true;
        if (data && data.ok) {
          if (fbEl) { fbEl.textContent = data.message || "Pontuação salva no Ranking!"; fbEl.className = "form-feedback ok"; }
          await fetchServerState();
        } else if (fbEl) {
          fbEl.textContent = (data && data.error) || "Não foi possível salvar.";
          fbEl.className = "form-feedback err";
        }
      } catch (_) {
        if (fbEl) { fbEl.textContent = "Sem conexão para enviar pontuação agora."; fbEl.className = "form-feedback err"; }
      }
    }

    function startNewRun() {
      running = true;
      gameOver = false;
      scoreSubmitted = false;
      score = 0;
      distance = 0;
      sector = 1;
      combo = 1;
      comboMax = 1;
      comboTimer = 0;
      hearts = 3;
      invulnTimer = 0;
      hitstopTimer = 0;
      shakeTimer = 0;
      statJumps = 0;
      statHits = 0;
      statItems = 0;
      phase = "run";
      phaseTimer = 0;
      smoothScroll = 340 * getSpeedMult();
      obstacles = [];
      enemies = [];
      items = [];
      roadGaps = [];
      projectiles = [];
      boss = null;
      bossBolts = [];
      bossClones = [];
      bossLaser = null;
      firePools = [];
      skyMeteors = [];
      roadFirePatches = [];
      allyShots = [];
      chainArcs = [];
      bossDefeatedInSector = false;
      spawnGapTimer = 2.2;
      meteorSpawnTimer = 2.6;
      roadFireSpawnTimer = 3.0;
      quakeTimer = 5.5;
      slowmoTimer = 0;
      slowmoCd = 0;
      ally.x = player.x - 32;
      ally.y = GROUND_Y - 72;
      ally.vx = 0;
      ally.vy = 0;
      ally.state = "orbit";
      ally.timer = 0.85;
      ally.targetType = null;
      ally.targetRef = null;
      ally.laserFlash = 0;
      ally.jumping = false;
      shieldActive = hasPower("shield");
      shieldRechargeTimer = 0;
      particles = [];
      popups = [];
      spawnObsTimer = 1.05;
      spawnItemTimer = 0.65;

      player.x = 124;
      player.y = GROUND_Y;
      player.vy = 0;
      player.jumpsLeft = hasPower("dash") ? 3 : 2;
      player.coyoteTimer = 0.1;
      player.jumpBuffer = 0;
      player.sliding = false;
      player.slideTimer = 0;
      player.attackTimer = 0;
      player.attackCd = 0;

      if (startOverlay) startOverlay.hidden = true;
      if (goOverlay) goOverlay.hidden = true;
      if (puzzleHud) puzzleHud.hidden = true;

      const secInfo = SECTORS[0];
      triggerBannerToast(secInfo.name, secInfo.lesson);
      audio.phaseShift();
      if (statusLeft) statusLeft.textContent = "METAMORPHOSIS.EXE // CORRIDA 60FPS · SESSÃO ANTI-TRAPAÇA ATIVA";

      updateHud();
      requestStartRunToken();
    }

    function endRun() {
      running = false;
      gameOver = true;
      if (puzzleHud) puzzleHud.hidden = true;
      if (goOverlay) goOverlay.hidden = false;

      const secInfo = SECTORS[(sector - 1) % SECTORS.length];
      const tips = {
        drone: "💡 Aprendizado: Drones de vigilância voam na altura da cabeça — use ↓ SLIDE (S / Seta Baixo) para passar por baixo!",
        barrier: "💡 Aprendizado: Bloqueios amarelos podem ser pulados (Espaço 2x) ou quebrados na hora com ⚡ GOLPE (E / X)!",
        enemy: "💡 Aprendizado: Sentinelas piscam em AMARELO antes de avançar — contra-ataque com ⚡ GOLPE ou pule na cabeça delas!",
        boss: "💡 Aprendizado: Cada Boss tem uma mecânica única — dê PARRY nos orbes dourados com ⚡ GOLPE, use ↓ SLIDE no laser alto ou pule sobre lava e ondas sísmicas!",
        fire: "💡 Aprendizado: Poças de lava e chamas no asfalto causam dano — pule antes de encostar no fogo!",
        meteor: "💡 Aprendizado: Meteoros acendem um feixe vermelho no chão antes de cair — observe o aviso e saia da zona!",
        gap: "💡 Aprendizado: Fendas na estrada foram abertas pelo Chat Mutante — pule (Espaço / W / ↑) antes dos vãos!",
        puzzle: "💡 Aprendizado: Na Antena Pirata, toque nas setas luminosas na ordem mostrada para liberar o próximo setor!"
      };

      const elSec = document.getElementById("og-go-sector");
      const elSc  = document.getElementById("og-go-score");
      const elDi  = document.getElementById("og-go-dist");
      const elCo  = document.getElementById("og-go-combo");
      const elTip = document.getElementById("og-go-tip");
      const gRow  = document.getElementById("og-guest-score-row");
      const gInp  = document.getElementById("og-guest-score-name");

      if (elSec) elSec.textContent = `${secInfo.name} · QUÃO LONGE VOCÊ FOI`;
      if (elSc) elSc.textContent = Math.floor(score).toLocaleString("pt-BR");
      if (elDi) elDi.textContent = `${Math.floor(distance)}m`;
      if (elCo) elCo.textContent = `x${comboMax}`;
      if (elTip) elTip.textContent = tips[lastHitCause] || tips.barrier;

      const s = getSession();
      if (s) {
        if (gRow) gRow.hidden = true;
        submitScoreToServer();
      } else {
        let savedGuest = "";
        try { savedGuest = localStorage.getItem(GUEST_NAME_KEY) || ""; } catch (_) {}
        if (gInp) gInp.value = savedGuest;
        if (gRow) gRow.hidden = false;
        const fbEl = document.getElementById("og-score-feedback");
        if (fbEl) { fbEl.textContent = "Salve seu recorde no Ranking Global ou jogue novamente agora!"; fbEl.className = "form-feedback"; }
      }
      updateHud();
    }

    function enterCombatPhase() {
      phase = "combat";
      phaseTimer = 0;
      obstacles = [];
      enemies = [];
      roadGaps = [];
      roadFirePatches = [];
      boss = null;
      bossBolts = [];
      bossClones = [];
      bossLaser = null;
      firePools = [];
      bossDefeatedInSector = false;
      const density = (serverState.world && serverState.world.enemy_density) || "normal";
      const extra = density === "high" ? 1 : density === "low" ? -1 : 0;
      combatKillsNeeded = Math.max(2, 2 + Math.min(sector, 4) + extra);
      combatKillsDone = 0;
      spawnEnemyTimer = 0.45;
      audio.phaseShift();
      triggerBannerToast("⚡ ZONA DE CONFRONTO — QUEBRE O PADRÃO!", "Use ⚡ GOLPE (E / X / Botão) ou pule sobre as Sentinelas Cinzas!");
      updateHud();
    }

    function spawnSpecialBoss() {
      const w = serverState.world || {};
      const strong = w.enemy_strength === "strong";
      const bType = w.boss_type || "architect";
      const bossMaxHp = (strong ? 12 : 9) + Math.min(sector, 4);
      const meta = {
        architect: {
          name: "ARQUITETO CINZA",
          bannerTitle: "👑 BOSS: ARQUITETO CINZA!",
          bannerSub: "Mecânica única: quebre o 🛡️ ESCUDO pulando na cabeça ou refletindo o orbe dourado com ⚡ GOLPE!",
          w: 66, h: 98, shieldHp: 2
        },
        inferno: {
          name: "COLOSSO INFERNAL",
          bannerTitle: "🔥👑 BOSS: COLOSSO INFERNAL!",
          bannerSub: "Mecânica única: pule as poças de lava das bolas de fogo e desvie da chuva de meteoros!",
          w: 70, h: 102, shieldHp: 0
        },
        glitch: {
          name: "VÍRUS GLITCH",
          bannerTitle: "👾👑 BOSS: VÍRUS GLITCH!",
          bannerSub: "Mecânica única: ele se teleporta com clones holográficos — acerte o NÚCLEO REAL para atordoá-lo!",
          w: 60, h: 90, shieldHp: 0
        },
        titan: {
          name: "MECHA TITAN",
          bannerTitle: "🤖👑 BOSS: MECHA TITAN!",
          bannerSub: "Mecânica única: use ↓ SLIDE no laser ALTO, ↑ PULO no laser BAIXO e destrua os drones escolta!",
          w: 76, h: 108, shieldHp: 0
        }
      }[bType] || {
        name: "ARQUITETO CINZA",
        bannerTitle: "👑 BOSS: ARQUITETO CINZA!",
        bannerSub: "Mecânica única: quebre o escudo pulando na cabeça ou dando ⚡ PARRY no orbe dourado!",
        w: 66, h: 98, shieldHp: 2
      };

      bossClones = [];
      bossLaser = null;
      firePools = [];
      bossBolts = [];
      boss = {
        type: bType,
        name: meta.name,
        x: W + 64,
        y: GROUND_Y,
        w: meta.w,
        h: meta.h,
        hp: bossMaxHp,
        maxHp: bossMaxHp,
        shieldHp: meta.shieldHp,
        phase2Triggered: false,
        state: "approach",
        timer: 0,
        boltTimer: 1.4,
        specialTimer: 3.0,
        stunTimer: 0,
        burnTimer: 0,
        burnTick: 0,
        bob: 0,
        vx: 118 * getSpeedMult()
      };
      audio.phaseShift();
      triggerBannerToast(meta.bannerTitle, meta.bannerSub);
      updateHud();
    }

    function finishCombatOrBoss() {
      const w = serverState.world || {};
      if (w.boss_enabled && !bossDefeatedInSector) {
        if (!boss) spawnSpecialBoss();
      } else {
        enterPuzzlePhase();
      }
    }

    function damageBoss(dmg, sourceLabel, opts) {
      if (!boss) return;
      const o = opts || {};
      const pal = getPal();

      // Mecânica única do Arquiteto Cinza: Escudo de Frequência!
      if (boss.type === "architect" && boss.shieldHp > 0) {
        if (o.pierceShield) {
          boss.shieldHp = Math.max(0, boss.shieldHp - (o.shieldDmg || 1));
          hitstopTimer = 0.05;
          shakeTimer = 0.16;
          shakeMag = 7;
          spawnBurst(boss.x + boss.w / 2, boss.y - boss.h / 2, "#29f2ff", 18);
          if (boss.shieldHp <= 0) {
            boss.state = "stunned";
            boss.stunTimer = 2.8;
            addPopup(boss.x + boss.w / 2, boss.y - boss.h - 22, "💥 ESCUDO QUEBRADO! 2x DANO!", pal.warn);
            audio.enemyDown();
          } else {
            addPopup(boss.x + boss.w / 2, boss.y - boss.h - 18, `🛡️ ESCUDO -1 (FALTA ${boss.shieldHp})`, "#29f2ff");
            audio.telegraph();
          }
          updateHud();
          return;
        } else {
          spawnBurst(boss.x + 6, boss.y - boss.h / 2, "#29f2ff", 10);
          addPopup(boss.x + boss.w / 2, boss.y - boss.h - 16, "🛡️ ESCUDO! STOMP OU PARRY!", "#29f2ff");
          audio.telegraph();
          return;
        }
      }

      // Se Vírus Glitch tiver clones ativos, acertar o boss REAL estilhaça todos os clones!
      let finalDmg = dmg;
      if (boss.type === "glitch" && bossClones.length > 0 && !o.fromBurn) {
        bossClones.forEach((cl) => spawnBurst(cl.x + cl.w / 2, cl.y - cl.h / 2, "#e24bff", 14));
        bossClones = [];
        boss.state = "stunned";
        boss.stunTimer = 2.2;
        finalDmg += 1;
        addScore(180, boss.x + boss.w / 2, boss.y - boss.h - 26, "👾 NÚCLEO REAL!");
      }

      if (boss.state === "stunned" && !o.fromBurn) {
        finalDmg = Math.max(finalDmg, dmg * 2);
      }

      if (o.ignite) {
        boss.burnTimer = 3.2;
        boss.burnTick = 0.9;
      }

      boss.hp -= finalDmg;
      hitstopTimer = o.fromBurn ? 0 : 0.045;
      shakeTimer = o.fromBurn ? 0.06 : 0.14;
      shakeMag = o.fromBurn ? 3 : 7;
      spawnBurst(boss.x + boss.w / 2, boss.y - boss.h / 2, o.fromBurn ? "#ff7b24" : pal.secondary, o.fromBurn ? 8 : 16);

      // Fase 2 aos 50% de HP!
      if (boss.hp > 0 && !boss.phase2Triggered && boss.hp <= Math.ceil(boss.maxHp * 0.5)) {
        boss.phase2Triggered = true;
        if (boss.type === "architect") {
          boss.shieldHp = 2;
          addPopup(boss.x + boss.w / 2, boss.y - boss.h - 26, "⚡ FASE 2: ESCUDO REATIVADO!", "#29f2ff");
        } else if (boss.type === "inferno") {
          addPopup(boss.x + boss.w / 2, boss.y - boss.h - 26, "🔥 FASE 2: CHUVA DE METEOROS!", "#ff7b24");
          for (let mi = 0; mi < 3; mi++) {
            skyMeteors.push({
              x: 110 + mi * 185 + Math.random() * 55,
              y: -40 - mi * 50,
              warnTimer: 0.9 + mi * 0.25,
              falling: false,
              vy: 560,
              r: 14,
              fromBoss: true
            });
          }
        } else if (boss.type === "glitch") {
          addPopup(boss.x + boss.w / 2, boss.y - boss.h - 26, "👾 FASE 2: SOBRECARGA DE CLONES!", "#e24bff");
        } else if (boss.type === "titan") {
          addPopup(boss.x + boss.w / 2, boss.y - boss.h - 26, "🤖 FASE 2: CANHÃO TURBO!", "#ff3b5c");
        }
        audio.phaseShift();
      }

      if (boss.hp <= 0) {
        const bx = boss.x, by = boss.y;
        const bName = boss.name;
        boss = null;
        bossBolts = [];
        bossClones = [];
        bossLaser = null;
        firePools = [];
        bossDefeatedInSector = true;
        statHits++;
        bumpCombo();
        if (hearts < 3) hearts++;
        addScore(650, bx, by - 60, sourceLabel || `👑 ${bName} DERROTADO!`);
        audio.victorySector();
        vibrate([30, 30, 50]);
        updateHud();
        enterPuzzlePhase();
      } else {
        const prefix = o.fromBurn ? "🔥" : boss.state === "stunned" ? "💥 CRIT" : "👑";
        addPopup(boss.x + boss.w * 0.5, boss.y - boss.h - 14, `${prefix} -${finalDmg} HP`, o.fromBurn ? "#ff8c2b" : pal.warn);
        if (!o.fromBurn) audio.telegraph();
        updateHud();
      }
    }

    function enterPuzzlePhase() {
      phase = "puzzle";
      phaseTimer = 0;
      enemies = [];
      obstacles = [];
      const dirs = ["left", "up", "right", "action"];
      const len = Math.min(5, 3 + Math.floor((sector - 1) / 2));
      puzzleSeq = [];
      for (let i = 0; i < len; i++) puzzleSeq.push(dirs[Math.floor(Math.random() * dirs.length)]);
      puzzleIdx = 0;
      puzzleTimeLeft = 9.5;
      renderPuzzleHud();
      if (puzzleHud) puzzleHud.hidden = false;
      audio.phaseShift();
      triggerBannerToast("📡 ANTENA PIRATA · TRANSMITA SUA ARTE!", "Repita a sequência luminosa com ← ↑ → / ⚡ para avançar!");
      updateHud();
    }

    function renderPuzzleHud() {
      if (!puzzleSeqEl) return;
      const icons = { left: "◀", up: "▲", right: "▶", action: "⚡" };
      puzzleSeqEl.innerHTML = puzzleSeq.map((d, idx) => {
        const cls = idx < puzzleIdx ? "is-done" : idx === puzzleIdx ? "is-current" : "";
        return `<span class="emr-og-pstep ${cls}">${icons[d]}</span>`;
      }).join("");
    }

    function handlePuzzleInput(dir) {
      if (phase !== "puzzle" || !running) return;
      if (puzzleSeq[puzzleIdx] === dir) {
        audio.puzzleStep(puzzleIdx);
        vibrate(12);
        puzzleIdx++;
        renderPuzzleHud();
        spawnBurst(player.x + 16, player.y - 45, getPal().accent, 10);
        if (puzzleIdx >= puzzleSeq.length) {
          if (puzzleHud) puzzleHud.hidden = true;
          bumpCombo();
          addScore(240 + sector * 60, W / 2, 160, "📡 SINAL TRANSMITIDO!");
          if (hearts < 3) {
            hearts++;
            addPopup(player.x + 16, player.y - 80, "+1 ♥ RECUPERADO", "#39ff48");
          }
          enterCutsceneNextSector();
        }
      } else {
        audio.puzzleFail();
        shakeTimer = 0.14;
        shakeMag = 5;
        puzzleIdx = 0;
        puzzleTimeLeft = Math.max(2, puzzleTimeLeft - 1.4);
        renderPuzzleHud();
        addPopup(W / 2, 190, "FREQUÊNCIA ERRADA! TENTE DE NOVO", "#ff5268");
      }
    }

    function enterCutsceneNextSector() {
      phase = "cutscene";
      cutsceneTimer = 2.5;
      sector++;
      audio.victorySector();
      spawnBurst(W * 0.5, H * 0.42, getPal().accent, 24);
      const secInfo = SECTORS[(sector - 1) % SECTORS.length];
      triggerBannerToast(`✨ METAMORFOSE · ${secInfo.name}`, secInfo.lesson);
      updateHud();
    }

    function executeJump(isDouble) {
      const gLow = (serverState.world && serverState.world.gravity) === "low";
      const maxJumps = hasPower("dash") ? 3 : 2;
      player.vy = isDouble ? (gLow ? -540 : -595) : (gLow ? -615 : -675);
      player.jumpsLeft = isDouble ? Math.max(0, player.jumpsLeft - 1) : (maxJumps - 1);
      player.coyoteTimer = 0;
      player.jumpBuffer = 0;
      player.sliding = false;
      player.slideTimer = 0;
      statJumps++;
      audio.jump(isDouble);
      vibrate(9);
      spawnBurst(player.x + 16, player.y, isDouble ? getPal().secondary : getPal().accent, isDouble ? 10 : 6);
    }

    function doJump() {
      if (!running && !gameOver) { startNewRun(); return; }
      if (!running) return;
      if (phase === "puzzle") { handlePuzzleInput("up"); return; }

      if (player.coyoteTimer > 0) {
        executeJump(false);
      } else if (player.jumpsLeft > 0) {
        executeJump(true);
      } else {
        // Jump Buffer: se apertou 0.12s antes de tocar o chão, pula imediatamente ao pousar!
        player.jumpBuffer = 0.12;
      }
    }

    function doSlide(active) {
      if (!running || phase === "puzzle") return;
      if (active) {
        if (player.y < GROUND_Y - 4) player.vy = Math.max(player.vy, 660);
        if (!player.sliding) {
          audio.slide();
          spawnBurst(player.x + 12, GROUND_Y, getPal().accent, 5);
        }
        player.sliding = true;
        player.slideTimer = 0.52;
      } else {
        player.sliding = false;
        player.slideTimer = 0;
      }
    }

    function doAttack() {
      if (!running) return;
      if (phase === "puzzle") { handlePuzzleInput("action"); return; }
      if (player.attackCd > 0) return;
      player.attackTimer = 0.22;
      player.attackCd = 0.32;
      audio.attack();
      vibrate(14);
      spawnBurst(player.x + 42, player.y - 28, getPal().accent, 8);

      const atkLeft = player.x + 8;
      const atkRight = player.x + 118;
      const fireOn = hasPower("fire");
      const lightningOn = hasPower("lightning");

      if ((hasPower("wave") || fireOn) && projectiles.length < 5) {
        projectiles.push({
          x: player.x + 36,
          y: player.y - (player.sliding ? 18 : 34),
          w: fireOn ? 32 : 28,
          h: fireOn ? 18 : 16,
          vx: fireOn ? 590 : 560,
          fire: fireOn,
          dmg: 1
        });
      }

      // ⚡ PARRY: rebater projéteis refletíveis do Boss de volta nele!
      for (let bi = bossBolts.length - 1; bi >= 0; bi--) {
        const bb = bossBolts[bi];
        if (bb.reflectable && bb.x + bb.w >= atkLeft - 14 && bb.x <= atkRight + 18) {
          bossBolts.splice(bi, 1);
          projectiles.push({
            x: bb.x,
            y: bb.y - bb.h * 0.5,
            w: 24,
            h: 18,
            vx: 640,
            reflected: true,
            dmg: 2
          });
          hitstopTimer = 0.05;
          shakeTimer = 0.12;
          shakeMag = 6;
          bumpCombo();
          audio.enemyDown();
          spawnBurst(bb.x, bb.y - 8, "#ffd23f", 16);
          addPopup(bb.x, bb.y - 30, "⚡ PARRY REFLETIDO!", "#ffd23f");
        }
      }

      // Acertar Clones Holográficos do Boss Vírus Glitch
      for (let ci = bossClones.length - 1; ci >= 0; ci--) {
        const cl = bossClones[ci];
        if (cl.x + cl.w >= atkLeft && cl.x <= atkRight + 12) {
          bossClones.splice(ci, 1);
          spawnBurst(cl.x + cl.w / 2, cl.y - cl.h / 2, "#e24bff", 14);
          addPopup(cl.x + cl.w / 2, cl.y - cl.h - 10, "👾 HOLOGRAMA!", "#e24bff");
          audio.telegraph();
        }
      }

      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        if (o.breakable && o.x + o.w >= atkLeft && o.x <= atkRight) {
          obstacles.splice(i, 1);
          statHits++;
          bumpCombo();
          addScore(65, o.x, o.y - 24, "💥 QUEBROU!");
          hitstopTimer = 0.036;
          shakeTimer = 0.11;
          shakeMag = 5;
          audio.enemyDown();
          spawnBurst(o.x + o.w / 2, o.y - o.h / 2, getPal().accent, 14);
        }
      }

      if (boss && boss.x + boss.w >= atkLeft && boss.x <= atkRight + 16) {
        boss.x = Math.min(W - boss.w - 18, boss.x + 18);
        damageBoss(1, undefined, { pierceShield: fireOn || lightningOn, ignite: fireOn });
      }

      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        if (en.x + en.w >= atkLeft && en.x <= atkRight) {
          en.hp--;
          if (fireOn) {
            en.burnTimer = 3.0;
            en.burnTick = 0.85;
          }
          hitstopTimer = 0.04;
          shakeTimer = 0.13;
          shakeMag = 6;
          en.x += 28;
          spawnBurst(en.x + en.w / 2, en.y - en.h / 2, fireOn ? "#ff7b24" : getPal().secondary, 14);
          if (en.hp <= 0) {
            const strongBonus = en.strong ? 190 : 130;
            enemies.splice(i, 1);
            if (!en.isMiniDrone) combatKillsDone++;
            statHits++;
            bumpCombo();
            addScore(strongBonus, en.x, en.y - 45, en.isMiniDrone ? "🤖 DRONE ABATIDO!" : (en.strong ? "💀 SENTINELA FORTE!" : "⚡ PADRÃO QUEBRADO!"));
            audio.enemyDown();
            vibrate(20);
            updateHud();
            if (!en.isMiniDrone && combatKillsDone >= combatKillsNeeded) {
              finishCombatOrBoss();
              break;
            }
          }
        }
      }

      // ⚡ PODER: RAIO EM CADEIA — salta para inimigos/barreiras/boss próximos na tela!
      if (lightningOn) {
        let arcsLeft = 2;
        let fromX = player.x + 36;
        let fromY = player.y - 34;
        for (let ei = enemies.length - 1; ei >= 0 && arcsLeft > 0; ei--) {
          const en = enemies[ei];
          if (en.x > player.x && en.x < W - 20) {
            const tx = en.x + en.w / 2;
            const ty = en.y - en.h / 2;
            chainArcs.push({ x1: fromX, y1: fromY, x2: tx, y2: ty, life: 0.24 });
            fromX = tx; fromY = ty;
            arcsLeft--;
            en.hp--;
            spawnBurst(tx, ty, "#29f2ff", 10);
            if (en.hp <= 0) {
              enemies.splice(ei, 1);
              if (!en.isMiniDrone) combatKillsDone++;
              statHits++;
              bumpCombo();
              addScore(en.strong ? 190 : 140, tx, ty - 24, "⚡ RAIO EM CADEIA!");
              audio.enemyDown();
              if (!en.isMiniDrone && combatKillsDone >= combatKillsNeeded) {
                finishCombatOrBoss();
                break;
              }
            }
          }
        }
        if (arcsLeft > 0 && boss && boss.x < W - 10) {
          const tx = boss.x + boss.w / 2;
          const ty = boss.y - boss.h / 2;
          chainArcs.push({ x1: fromX, y1: fromY, x2: tx, y2: ty, life: 0.26 });
          damageBoss(1, undefined, { pierceShield: true });
        }
      }
    }

    // Helper: dano por aliado (Corvo, Drone, Lobo)
    function hitEnemyFromAlly(idx, dmg, tag) {
      const en = enemies[idx];
      if (!en) return;
      const pal = getPal();
      en.hp -= dmg;
      spawnBurst(en.x + en.w / 2, en.y - en.h / 2, pal.accent, 12);
      if (en.hp <= 0) {
        enemies.splice(idx, 1);
        if (!en.isMiniDrone) combatKillsDone++;
        statHits++;
        bumpCombo();
        addScore(en.strong ? 185 : 135, en.x, en.y - 44, tag);
        audio.enemyDown();
        updateHud();
        if (!en.isMiniDrone && combatKillsDone >= combatKillsNeeded) {
          finishCombatOrBoss();
        }
      } else {
        addPopup(en.x + en.w / 2, en.y - en.h - 10, `${tag} -${dmg}`, pal.secondary);
        audio.telegraph();
      }
    }

    // ========================================================================
    // UPDATE (FÍSICA FLUIDA)
    // ========================================================================
    function update(rawDt) {
      const pal = getPal();
      const world = serverState.world || {};
      worldClock += rawDt;

      // Poder Crono-Reflexo: desacelera levemente o tempo quando perigo está próximo!
      if (slowmoCd > 0) slowmoCd = Math.max(0, slowmoCd - rawDt);
      if (slowmoTimer > 0) slowmoTimer = Math.max(0, slowmoTimer - rawDt);
      const dt = (running && slowmoTimer > 0) ? rawDt * 0.48 : rawDt;

      const spdMult = getSpeedMult();
      const targetScroll = (phase === "combat" ? 115 : phase === "puzzle" ? 72 : 345) * spdMult;
      smoothScroll += (targetScroll - smoothScroll) * Math.min(1, dt * 6);

      compAnim += dt * 7;
      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - rawDt);
      if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
      if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - rawDt);
      if (lightningFlash > 0) lightningFlash = Math.max(0, lightningFlash - rawDt * 3.5);
      if (ally.laserFlash > 0) ally.laserFlash = Math.max(0, ally.laserFlash - rawDt);
      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) combo = 1;
      }

      for (let ci = chainArcs.length - 1; ci >= 0; ci--) {
        chainArcs[ci].life -= rawDt;
        if (chainArcs[ci].life <= 0) chainArcs.splice(ci, 1);
      }

      if (world.lightning) {
        lightningCd -= dt;
        if (lightningCd <= 0) {
          lightningFlash = 1;
          lightningBoltX = 120 + Math.random() * 560;
          lightningCd = 3.8 + Math.random() * 4.5;
        }
      }

      // Efeitos ambientes do cenário (funcionam até na tela inicial para mostrar o mundo vivo!)
      if (world.buildings_fire || world.road_fire) {
        for (let i = 0; i < fireEmbers.length; i++) {
          const e = fireEmbers[i];
          e.x += (e.vx + Math.sin(worldClock * 3 + e.phase) * 16) * dt;
          e.y += e.vy * dt;
          if (e.y < -12 || e.x < -12) {
            e.x = Math.random() * (W + 40);
            e.y = GROUND_Y - (world.buildings_fire ? (40 + Math.random() * 180) : 6);
          }
        }
      }
      if (world.snow) {
        for (let i = 0; i < snowFlakes.length; i++) {
          const s = snowFlakes[i];
          s.y += s.spd * dt;
          s.x += (Math.sin(worldClock * 2.2 + s.sway) * 26 - 18) * dt;
          if (s.y > GROUND_Y + 6) { s.y = -8; s.x = Math.random() * (W + 40); }
          if (s.x < -10) s.x = W + 8;
        }
      }
      if (world.helicopters) {
        for (let i = 0; i < choppers.length; i++) {
          const ch = choppers[i];
          ch.x += ch.dir * ch.spd * dt;
          ch.sweep += dt * 1.4;
          if (ch.x > W + 70) ch.dir = -1;
          else if (ch.x < -70) ch.dir = 1;
        }
      }
      if (world.quake && running) {
        quakeTimer -= dt;
        if (quakeTimer <= 0) {
          quakeTimer = 5.4 + Math.random() * 3.0;
          shakeTimer = Math.max(shakeTimer, 0.36);
          shakeMag = Math.max(shakeMag, 4.5);
          spawnBurst(80 + Math.random() * (W - 160), GROUND_Y - 2, pal.accent, 6);
        }
      }

      if (hitstopTimer > 0) {
        hitstopTimer -= rawDt;
        return;
      }

      if (world.rain) {
        for (let i = 0; i < rainDrops.length; i++) {
          const r = rainDrops[i];
          r.x -= r.spd * 0.25 * dt;
          r.y += r.spd * dt;
          if (r.y > H) { r.y = -15; r.x = Math.random() * (W + 140); }
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 460 * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        const pp = popups[i];
        pp.y -= 42 * dt;
        pp.life -= rawDt;
        if (pp.life <= 0) popups.splice(i, 1);
      }

      if (!running) {
        scrollFar = (scrollFar + 24 * dt) % W;
        scrollNear = (scrollNear + 68 * dt) % W;
        scrollSkySign = (scrollSkySign + 40 * dt) % (W + 320);
        roadOffset = (roadOffset + 140 * dt) % 64;
        return;
      }

      bassTick += dt * spdMult;
      if (bassTick >= 0.48) { bassTick = 0; audio.bassPulse(sector); }

      scrollFar = (scrollFar + smoothScroll * 0.16 * dt) % W;
      scrollNear = (scrollNear + smoothScroll * 0.48 * dt) % W;
      scrollSkySign = (scrollSkySign + smoothScroll * 0.26 * dt) % (W + 340);
      roadOffset = (roadOffset + smoothScroll * dt) % 64;

      if (phase !== "cutscene") {
        distance += (smoothScroll / 26) * dt;
        score += (smoothScroll / 22) * dt;
      }

      player.runAnim += dt * (phase === "run" ? 13 : 8) * spdMult;
      if (player.attackTimer > 0) player.attackTimer = Math.max(0, player.attackTimer - dt);
      if (player.attackCd > 0) player.attackCd = Math.max(0, player.attackCd - dt);
      if (player.jumpBuffer > 0) player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
      if (player.sliding) {
        player.slideTimer -= dt;
        if (player.slideTimer <= 0) player.sliding = false;
      }

      if (hasPower("shield") && !shieldActive) {
        shieldRechargeTimer -= dt;
        if (shieldRechargeTimer <= 0) {
          shieldActive = true;
          addPopup(player.x + 10, player.y - 62, "🛡️ ESCUDO RECARREGADO!", pal.secondary);
        }
      }

      player.vy += getGravityVal() * dt;
      player.y += player.vy * dt;
      const pcx = player.x + player.w * 0.5;
      const overGap = phase === "run" && roadGaps.some((g) => pcx > g.x + 8 && pcx < g.x + g.w - 8);
      if (!overGap && player.y >= GROUND_Y) {
        player.y = GROUND_Y;
        player.vy = 0;
        player.jumpsLeft = hasPower("dash") ? 3 : 2;
        player.coyoteTimer = 0.1;
        if (player.jumpBuffer > 0) executeJump(false);
      } else {
        player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
        if (overGap && player.y >= GROUND_Y + 26) {
          hurtPlayer("gap");
          player.y = GROUND_Y - 14;
          player.vy = -510;
          player.jumpsLeft = 1;
        }
      }

      const pBox = {
        x: player.x + 6,
        y: player.y - (player.sliding ? 26 : player.h) + 4,
        w: player.w - 12,
        h: (player.sliding ? 26 : player.h) - 6
      };

      // ======================================================================
      // COMPANHEIRO ALIADO ATIVO (CORVO MERGULHADOR / DRONE LASER / LOBO!)
      // ======================================================================
      const compType = world.companion || "none";
      if (compType === "crow" || compType === "drone" || compType === "hound") {
        const homeX = compType === "hound" ? player.x - 36 : player.x - 30;
        const homeY = compType === "hound" ? GROUND_Y : (player.y - 74 + Math.sin(compAnim) * 6);

        if (compType === "crow") {
          if (ally.state === "orbit") {
            ally.x += (homeX - ally.x) * Math.min(1, dt * 8);
            ally.y += (homeY - ally.y) * Math.min(1, dt * 8);
            ally.timer -= dt;
            if (ally.timer <= 0 && phase !== "puzzle" && phase !== "cutscene") {
              // Prioridade: inimigo -> barreira quebrável -> boss -> loot aéreo!
              let bestTarget = null;
              let bestType = null;
              let bestDist = 9999;
              for (let i = 0; i < enemies.length; i++) {
                const en = enemies[i];
                if (en.x > player.x - 20 && en.x < W - 24) {
                  const d = Math.abs(en.x - player.x);
                  if (d < bestDist) { bestDist = d; bestTarget = en; bestType = "enemy"; }
                }
              }
              if (!bestTarget && boss && boss.x < W - 20) {
                bestTarget = boss; bestType = "boss";
              }
              if (!bestTarget) {
                for (let i = 0; i < obstacles.length; i++) {
                  const o = obstacles[i];
                  if (o.breakable && o.x > player.x + 10 && o.x < W - 30) {
                    bestTarget = o; bestType = "obstacle"; break;
                  }
                }
              }
              if (!bestTarget) {
                for (let i = 0; i < items.length; i++) {
                  const it = items[i];
                  if (it.x > player.x - 10 && it.x < player.x + 360) {
                    bestTarget = it; bestType = "item"; break;
                  }
                }
              }
              if (bestTarget) {
                ally.state = "dive";
                ally.targetType = bestType;
                ally.targetRef = bestTarget;
                spawnBurst(ally.x + 8, ally.y + 4, pal.accent, 5);
              } else {
                ally.timer = 0.35;
              }
            }
          } else if (ally.state === "dive") {
            const tr = ally.targetRef;
            let valid = false;
            let tx = 0, ty = 0;
            if (ally.targetType === "enemy" && enemies.includes(tr)) {
              valid = true; tx = tr.x + tr.w * 0.5; ty = tr.y - tr.h * 0.55;
            } else if (ally.targetType === "boss" && boss && tr === boss) {
              valid = true; tx = boss.x + boss.w * 0.5; ty = boss.y - boss.h * 0.65;
            } else if (ally.targetType === "obstacle" && obstacles.includes(tr)) {
              valid = true; tx = tr.x + tr.w * 0.5; ty = tr.y - tr.h * 0.5;
            } else if (ally.targetType === "item" && items.includes(tr)) {
              valid = true; tx = tr.x; ty = tr.y;
            }
            if (!valid) {
              ally.state = "return";
            } else {
              const dx = tx - ally.x;
              const dy = ty - ally.y;
              const dist = Math.hypot(dx, dy) || 1;
              const diveSpd = 660;
              ally.x += (dx / dist) * diveSpd * dt;
              ally.y += (dy / dist) * diveSpd * dt;
              if (Math.random() < 0.38) {
                particles.push({ x: ally.x, y: ally.y, vx: -40, vy: -10, life: 0.22, maxLife: 0.22, size: 3, color: pal.accent });
              }
              if (dist < 30) {
                if (ally.targetType === "enemy") {
                  const idx = enemies.indexOf(tr);
                  if (idx >= 0) hitEnemyFromAlly(idx, 1, "🐦‍⬛ CORVO!");
                } else if (ally.targetType === "boss" && boss) {
                  damageBoss(1, undefined, { pierceShield: true });
                  addPopup(tx, ty - 22, "🐦‍⬛ RASANTE!", pal.accent);
                } else if (ally.targetType === "obstacle") {
                  const idx = obstacles.indexOf(tr);
                  if (idx >= 0) {
                    obstacles.splice(idx, 1);
                    statHits++;
                    bumpCombo();
                    addScore(70, tx, ty - 20, "🐦‍⬛ CORVO QUEBROU!");
                    audio.enemyDown();
                    spawnBurst(tx, ty, pal.accent, 14);
                  }
                } else if (ally.targetType === "item") {
                  const idx = items.indexOf(tr);
                  if (idx >= 0) {
                    items.splice(idx, 1);
                    statItems++;
                    bumpCombo();
                    addScore(45, tx, ty - 14, "🐦‍⬛ +LOOT!");
                    audio.collect(combo);
                    spawnBurst(tx, ty, pal.secondary, 9);
                  }
                }
                ally.state = "return";
                ally.targetRef = null;
                ally.timer = (phase === "combat") ? 1.15 : 1.35;
              }
            }
          } else {
            const dx = homeX - ally.x;
            const dy = homeY - ally.y;
            const dist = Math.hypot(dx, dy) || 1;
            ally.x += (dx / dist) * Math.min(dist, 520 * dt);
            ally.y += (dy / dist) * Math.min(dist, 520 * dt);
            if (dist < 18) ally.state = "orbit";
          }
        } else if (compType === "drone") {
          ally.x += (homeX - ally.x) * Math.min(1, dt * 10);
          ally.y += (homeY - ally.y) * Math.min(1, dt * 10);
          ally.timer -= dt;
          if (ally.timer <= 0 && phase !== "puzzle" && phase !== "cutscene") {
            let aim = null;
            let aimKind = null;
            // 1. Intercepta projéteis do Boss!
            for (let bi = bossBolts.length - 1; bi >= 0; bi--) {
              const bb = bossBolts[bi];
              if (bb.x > player.x && bb.x < W - 40) {
                bossBolts.splice(bi, 1);
                ally.aimX = bb.x; ally.aimY = bb.y - bb.h * 0.5;
                ally.laserFlash = 0.22;
                spawnBurst(bb.x, bb.y - 6, "#29f2ff", 10);
                addPopup(bb.x, bb.y - 22, "🛸 INTERCEPTADO!", "#29f2ff");
                audio.telegraph();
                ally.timer = 0.9;
                aimKind = "intercepted";
                break;
              }
            }
            if (!aimKind) {
              for (let i = 0; i < enemies.length; i++) {
                if (enemies[i].x > player.x && enemies[i].x < W - 20) {
                  aim = { x: enemies[i].x + enemies[i].w * 0.5, y: enemies[i].y - enemies[i].h * 0.5 };
                  aimKind = "shot";
                  break;
                }
              }
            }
            if (!aimKind && boss && boss.x < W - 20) {
              aim = { x: boss.x + boss.w * 0.5, y: boss.y - boss.h * 0.55 };
              aimKind = "shot";
            }
            if (!aimKind) {
              for (let i = 0; i < obstacles.length; i++) {
                if (obstacles[i].breakable && obstacles[i].x > player.x + 15 && obstacles[i].x < W - 30) {
                  aim = { x: obstacles[i].x + obstacles[i].w * 0.5, y: obstacles[i].y - obstacles[i].h * 0.5 };
                  aimKind = "shot";
                  break;
                }
              }
            }
            if (aimKind === "shot" && aim && allyShots.length < 4) {
              const dx = aim.x - (ally.x + 16);
              const dy = aim.y - (ally.y + 6);
              const d = Math.hypot(dx, dy) || 1;
              allyShots.push({ x: ally.x + 16, y: ally.y + 6, vx: (dx / d) * 690, vy: (dy / d) * 690, w: 14, h: 6 });
              ally.aimX = aim.x; ally.aimY = aim.y;
              ally.laserFlash = 0.16;
              ally.timer = 0.95;
            }
          }
        } else if (compType === "hound") {
          // Lobo de rua aliado: corre no chão, pula fendas e dá investida em inimigos/barreiras!
          const overAllyGap = phase === "run" && roadGaps.some((g) => ally.x + 16 > g.x - 16 && ally.x < g.x + g.w + 10);
          if (ally.state === "orbit") {
            ally.x += (homeX - ally.x) * Math.min(1, dt * 8);
            const targetY = overAllyGap ? GROUND_Y - 58 : GROUND_Y;
            ally.y += (targetY - ally.y) * Math.min(1, dt * 12);
            ally.timer -= dt;
            if (ally.timer <= 0 && phase !== "puzzle" && phase !== "cutscene") {
              let t = null; let tt = null;
              for (let i = 0; i < enemies.length; i++) {
                if (enemies[i].x > player.x && enemies[i].x < player.x + 360) { t = enemies[i]; tt = "enemy"; break; }
              }
              if (!t && boss && boss.x < player.x + 420) { t = boss; tt = "boss"; }
              if (!t) {
                for (let i = 0; i < obstacles.length; i++) {
                  if (obstacles[i].breakable && obstacles[i].x > player.x + 10 && obstacles[i].x < player.x + 340) {
                    t = obstacles[i]; tt = "obstacle"; break;
                  }
                }
              }
              if (t) {
                ally.state = "lunge";
                ally.targetRef = t;
                ally.targetType = tt;
              } else {
                ally.timer = 0.35;
              }
            }
          } else if (ally.state === "lunge") {
            const tr = ally.targetRef;
            let tx = 0; let valid = false;
            if (ally.targetType === "enemy" && enemies.includes(tr)) { tx = tr.x; valid = true; }
            else if (ally.targetType === "boss" && boss && tr === boss) { tx = boss.x; valid = true; }
            else if (ally.targetType === "obstacle" && obstacles.includes(tr)) { tx = tr.x; valid = true; }
            if (!valid) {
              ally.state = "return";
            } else {
              ally.x += 580 * dt;
              ally.y = GROUND_Y - Math.sin(compAnim * 2) * 5;
              if (Math.abs(ally.x - tx) < 34) {
                if (ally.targetType === "enemy") {
                  const idx = enemies.indexOf(tr);
                  if (idx >= 0) hitEnemyFromAlly(idx, 2, "🐺 INVESTIDA!");
                } else if (ally.targetType === "boss" && boss) {
                  damageBoss(1, undefined, { pierceShield: false });
                  addPopup(tx, GROUND_Y - 52, "🐺 MORDIDA!", pal.accent);
                } else if (ally.targetType === "obstacle") {
                  const idx = obstacles.indexOf(tr);
                  if (idx >= 0) {
                    obstacles.splice(idx, 1);
                    statHits++; bumpCombo();
                    addScore(75, tx, GROUND_Y - 30, "🐺 RASGOU!");
                    audio.enemyDown();
                    spawnBurst(tx + 12, GROUND_Y - 20, pal.accent, 14);
                  }
                }
                ally.state = "return";
                ally.targetRef = null;
                ally.timer = 1.45;
              }
            }
          } else {
            ally.x += (homeX - ally.x) * Math.min(1, dt * 7);
            ally.y += (GROUND_Y - ally.y) * Math.min(1, dt * 10);
            if (Math.abs(ally.x - homeX) < 16) ally.state = "orbit";
          }
        }
      }

      // Disparos do Drone Aliado
      for (let si = allyShots.length - 1; si >= 0; si--) {
        const sh = allyShots[si];
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        let hit = false;
        for (let oi = obstacles.length - 1; oi >= 0; oi--) {
          const o = obstacles[oi];
          if (o.breakable && sh.x + sh.w >= o.x && sh.x <= o.x + o.w && sh.y >= o.y - o.h && sh.y <= o.y) {
            obstacles.splice(oi, 1);
            statHits++; bumpCombo();
            addScore(65, o.x, o.y - 24, "🛸 DRONE!");
            audio.enemyDown();
            spawnBurst(o.x + o.w / 2, o.y - o.h / 2, "#29f2ff", 12);
            hit = true; break;
          }
        }
        if (!hit) {
          for (let ei = enemies.length - 1; ei >= 0; ei--) {
            const en = enemies[ei];
            if (sh.x + sh.w >= en.x && sh.x <= en.x + en.w && sh.y >= en.y - en.h && sh.y <= en.y) {
              hitEnemyFromAlly(ei, 1, "🛸 DRONE LASER!");
              hit = true; break;
            }
          }
        }
        if (!hit && boss && sh.x + sh.w >= boss.x && sh.x <= boss.x + boss.w && sh.y >= boss.y - boss.h && sh.y <= boss.y) {
          damageBoss(1, undefined, { pierceShield: false });
          hit = true;
        }
        if (hit || sh.x > W + 30 || sh.x < -30 || sh.y > H + 30 || sh.y < -30) {
          allyShots.splice(si, 1);
        }
      }

      // Projéteis de Energia / Fogo / Parry Refletido do Jogador
      for (let pi = projectiles.length - 1; pi >= 0; pi--) {
        const pr = projectiles[pi];
        pr.x += pr.vx * dt;
        let hitProj = false;
        for (let oi = obstacles.length - 1; oi >= 0; oi--) {
          const o = obstacles[oi];
          if (o.breakable && pr.x + pr.w >= o.x && pr.x <= o.x + o.w) {
            obstacles.splice(oi, 1);
            statHits++;
            bumpCombo();
            addScore(65, o.x, o.y - 24, pr.fire ? "🔥 CHAMA!" : "💥 ONDA!");
            spawnBurst(o.x + o.w / 2, o.y - o.h / 2, pr.fire ? "#ff7b24" : pal.accent, 12);
            hitProj = true;
            break;
          }
        }
        if (!hitProj) {
          for (let ci = bossClones.length - 1; ci >= 0; ci--) {
            const cl = bossClones[ci];
            if (pr.x + pr.w >= cl.x && pr.x <= cl.x + cl.w) {
              bossClones.splice(ci, 1);
              spawnBurst(cl.x + cl.w / 2, cl.y - cl.h / 2, "#e24bff", 12);
              addPopup(cl.x + cl.w / 2, cl.y - cl.h - 10, "👾 HOLOGRAMA!", "#e24bff");
              hitProj = true; break;
            }
          }
        }
        if (!hitProj) {
          for (let ei = enemies.length - 1; ei >= 0; ei--) {
            const en = enemies[ei];
            if (pr.x + pr.w >= en.x && pr.x <= en.x + en.w) {
              en.hp -= (pr.dmg || 1);
              if (pr.fire) { en.burnTimer = 3.0; en.burnTick = 0.85; }
              spawnBurst(en.x + en.w / 2, en.y - en.h / 2, pr.fire ? "#ff7b24" : pal.secondary, 12);
              hitProj = true;
              if (en.hp <= 0) {
                const strongBonus = en.strong ? 190 : 130;
                enemies.splice(ei, 1);
                if (!en.isMiniDrone) combatKillsDone++;
                statHits++;
                bumpCombo();
                addScore(strongBonus, en.x, en.y - 45, pr.fire ? "🔥 CHAMA!" : "⚡ ONDA NEON!");
                audio.enemyDown();
                if (!en.isMiniDrone && combatKillsDone >= combatKillsNeeded) finishCombatOrBoss();
              }
              break;
            }
          }
        }
        if (!hitProj && boss && pr.x + pr.w >= boss.x && pr.x <= boss.x + boss.w) {
          hitProj = true;
          damageBoss(pr.dmg || 1, pr.reflected ? "⚡ PARRY LETAL!" : undefined, {
            pierceShield: Boolean(pr.reflected || pr.fire),
            shieldDmg: pr.reflected ? 2 : 1,
            ignite: Boolean(pr.fire)
          });
        }
        if (hitProj || pr.x > W + 40) projectiles.splice(pi, 1);
      }

      // Meteoros no céu (quando world.meteors ativo ou invocados pelo Boss Infernal!)
      if (world.meteors && phase === "run") {
        meteorSpawnTimer -= dt;
        if (meteorSpawnTimer <= 0 && skyMeteors.length < 3) {
          skyMeteors.push({
            x: Math.max(90, Math.min(W - 80, player.x + 120 + Math.random() * 420)),
            y: -40,
            warnTimer: 0.9,
            falling: false,
            vy: 540,
            r: 13,
            fromBoss: false
          });
          meteorSpawnTimer = 2.4 + Math.random() * 1.8;
        }
      }
      for (let mi = skyMeteors.length - 1; mi >= 0; mi--) {
        const m = skyMeteors[mi];
        if (!m.falling) {
          m.warnTimer -= dt;
          if (m.warnTimer <= 0) { m.falling = true; m.y = -24; }
        } else {
          m.y += m.vy * dt;
          m.x -= 65 * dt;
          if (Math.random() < 0.5) {
            particles.push({ x: m.x, y: m.y, vx: 30, vy: -40, life: 0.25, maxLife: 0.25, size: 3.5, color: "#ff8c2b" });
          }
          if (Math.abs((pBox.x + pBox.w / 2) - m.x) < m.r + 14 && Math.abs((pBox.y + pBox.h / 2) - m.y) < m.r + 22) {
            skyMeteors.splice(mi, 1);
            hurtPlayer("meteor");
            continue;
          }
          if (m.y >= GROUND_Y - 6) {
            spawnBurst(m.x, GROUND_Y - 6, "#ff6a1a", 16);
            shakeTimer = Math.max(shakeTimer, 0.14);
            shakeMag = Math.max(shakeMag, 5);
            if (m.fromBoss) {
              firePools.push({ x: m.x - 30, w: 60, life: 3.8 });
            }
            skyMeteors.splice(mi, 1);
          }
        }
      }

      // Poças de lava/fogo no chão (Boss Infernal)
      for (let fi = firePools.length - 1; fi >= 0; fi--) {
        const fp = firePools[fi];
        fp.life -= dt;
        if (pBox.x + pBox.w > fp.x + 6 && pBox.x < fp.x + fp.w - 6 && pBox.y + pBox.h >= GROUND_Y - 12) {
          hurtPlayer("fire");
        }
        if (fp.life <= 0) firePools.splice(fi, 1);
      }

      if (phase === "run") {
        phaseTimer += dt;
        spawnObsTimer -= dt;
        if (world.road_gaps) {
          spawnGapTimer -= dt;
          if (spawnGapTimer <= 0 && spawnObsTimer > 0.35 && phaseTimer < 16.2) {
            roadGaps.push({ x: W + 30, w: 78 + Math.random() * 32 });
            spawnGapTimer = Math.max(1.9, (2.7 + Math.random() * 1.5) / Math.sqrt(spdMult));
            spawnObsTimer = Math.max(spawnObsTimer, 0.72);
          }
        }
        for (let gi = roadGaps.length - 1; gi >= 0; gi--) {
          roadGaps[gi].x -= smoothScroll * dt;
          if (roadGaps[gi].x + roadGaps[gi].w < -40) roadGaps.splice(gi, 1);
        }

        // Fogo interativo no asfalto (quando world.road_fire ativo)
        if (world.road_fire) {
          roadFireSpawnTimer -= dt;
          if (roadFireSpawnTimer <= 0 && spawnObsTimer > 0.35 && phaseTimer < 16.0) {
            roadFirePatches.push({ x: W + 30, w: 54 + Math.random() * 22 });
            roadFireSpawnTimer = 2.6 + Math.random() * 1.6;
            spawnObsTimer = Math.max(spawnObsTimer, 0.6);
          }
        }
        for (let rfi = roadFirePatches.length - 1; rfi >= 0; rfi--) {
          const rf = roadFirePatches[rfi];
          rf.x -= smoothScroll * dt;
          if (pBox.x + pBox.w > rf.x + 6 && pBox.x < rf.x + rf.w - 6 && pBox.y + pBox.h >= GROUND_Y - 14) {
            hurtPlayer("fire");
          }
          if (rf.x + rf.w < -40) roadFirePatches.splice(rfi, 1);
        }

        if (spawnObsTimer <= 0 && phaseTimer < 16.5) {
          const r = Math.random();
          if (r < 0.36) {
            obstacles.push({ kind: "drone", x: W + 30, y: GROUND_Y - 36, w: 44, h: 22, breakable: false, bob: Math.random() * 6 });
          } else if (r < 0.68) {
            obstacles.push({ kind: "barrier", x: W + 30, y: GROUND_Y, w: 32, h: 44, breakable: true });
          } else {
            obstacles.push({ kind: "totem", x: W + 30, y: GROUND_Y, w: 34, h: 66, breakable: false });
          }
          const density = world.enemy_density || "normal";
          const gapBase = density === "high" ? 1.05 : density === "low" ? 1.55 : 1.28;
          spawnObsTimer = Math.max(0.78, (gapBase + Math.random() * 0.52) / Math.sqrt(spdMult));
        }

        spawnItemTimer -= dt;
        if (spawnItemTimer <= 0) {
          const heights = [GROUND_Y - 36, GROUND_Y - 88, GROUND_Y - 122];
          items.push({
            x: W + 24,
            y: heights[Math.floor(Math.random() * heights.length)],
            kind: Math.floor(Math.random() * 3), // 0=spray, 1=patch 1of1, 2=vinyl
            bob: Math.random() * 6
          });
          spawnItemTimer = (world.loot_boost ? 0.65 : 1.05) + Math.random() * 0.55;
        }

        for (let i = obstacles.length - 1; i >= 0; i--) {
          const o = obstacles[i];
          o.x -= smoothScroll * dt;
          if (o.kind === "drone") o.bob += dt * 5;
          const oy = o.kind === "drone" ? o.y - o.h + Math.sin(o.bob) * 4 : o.y - o.h;
          if (pBox.x < o.x + o.w - 4 && pBox.x + pBox.w > o.x + 4 && pBox.y < oy + o.h - 4 && pBox.y + pBox.h > oy + 4) {
            obstacles.splice(i, 1);
            hurtPlayer(o.kind === "drone" ? "drone" : "barrier");
            continue;
          }
          if (o.x + o.w < -40) obstacles.splice(i, 1);
        }

        for (let i = items.length - 1; i >= 0; i--) {
          const it = items[i];
          it.x -= smoothScroll * dt;
          it.bob += dt * 4.5;
          let iy = it.y + Math.sin(it.bob) * 5;
          if (hasPower("magnet")) {
            const dxM = (pBox.x + pBox.w / 2) - it.x;
            const dyM = (pBox.y + pBox.h / 2) - iy;
            const distM = Math.hypot(dxM, dyM);
            if (distM > 1 && distM < 220) {
              it.x += (dxM / distM) * 340 * dt;
              it.y += (dyM / distM) * 340 * dt;
              iy = it.y + Math.sin(it.bob) * 5;
            }
          }
          if (Math.abs((pBox.x + pBox.w / 2) - it.x) < 28 && Math.abs((pBox.y + pBox.h / 2) - iy) < 32) {
            items.splice(i, 1);
            statItems++;
            bumpCombo();
            addScore(hasPower("magnet") ? 50 : 35, it.x, iy - 12, ["SPRAY", "1OF1", "VINIL"][it.kind]);
            audio.collect(combo);
            spawnBurst(it.x, iy, pal.secondary, 9);
            continue;
          }
          if (it.x < -30) items.splice(i, 1);
        }

        if (phaseTimer >= 18.5 && obstacles.length === 0 && roadGaps.length === 0) enterCombatPhase();
      } else if (phase === "combat") {
        const strongEn = world.enemy_strength === "strong";
        spawnEnemyTimer -= dt;
        if (!boss && spawnEnemyTimer <= 0 && enemies.length < 2 && combatKillsDone + enemies.length < combatKillsNeeded) {
          const eHp = strongEn ? (sector >= 3 ? 4 : 3) : (sector >= 3 ? 2 : 1);
          enemies.push({
            x: W + 24, y: GROUND_Y, w: strongEn ? 40 : 36, h: strongEn ? 64 : 58,
            hp: eHp, maxHp: eHp, strong: strongEn,
            state: "approach", timer: 0, vx: (strongEn ? 195 : 155) * spdMult,
            burnTimer: 0, burnTick: 0
          });
          spawnEnemyTimer = 1.45;
        }

        for (let i = enemies.length - 1; i >= 0; i--) {
          const en = enemies[i];
          if (en.burnTimer > 0) {
            en.burnTimer -= dt;
            en.burnTick -= dt;
            if (en.burnTick <= 0) {
              en.burnTick = 0.9;
              en.hp--;
              spawnBurst(en.x + en.w / 2, en.y - en.h / 2, "#ff7b24", 8);
              addPopup(en.x + en.w / 2, en.y - en.h - 10, "🔥 -1", "#ff8c2b");
              if (en.hp <= 0) {
                enemies.splice(i, 1);
                if (!en.isMiniDrone) combatKillsDone++;
                statHits++; bumpCombo();
                addScore(en.strong ? 190 : 130, en.x, en.y - 44, "🔥 INCINERADO!");
                audio.enemyDown();
                updateHud();
                if (!en.isMiniDrone && combatKillsDone >= combatKillsNeeded) { finishCombatOrBoss(); break; }
                continue;
              }
            }
          }
          if (en.state === "approach") {
            en.x -= en.vx * dt;
            if (en.x < player.x + 220) {
              en.state = "telegraph";
              en.timer = en.strong ? 0.46 : 0.58;
              audio.telegraph();
              if (hasPower("slowmo") && slowmoCd <= 0) {
                slowmoTimer = 0.65;
                slowmoCd = 4.8;
                addPopup(player.x + 16, player.y - 74, "⏱️ CRONO-REFLEXO!", "#29f2ff");
              }
            }
          } else if (en.state === "telegraph") {
            en.timer -= dt;
            if (en.timer <= 0) { en.state = "lunge"; en.timer = 0.7; }
          } else if (en.state === "lunge") {
            en.x -= (en.strong ? 455 : 390) * spdMult * dt;
            en.timer -= dt;
            if (en.x < -50) { en.x = W + 20; en.state = "approach"; }
          }

          const ex = en.x, ey = en.y - en.h;
          if (pBox.x < ex + en.w - 4 && pBox.x + pBox.w > ex + 4 && pBox.y < ey + en.h - 4 && pBox.y + pBox.h > ey + 4) {
            if (player.vy > 80 && pBox.y + pBox.h < ey + 28) {
              player.vy = -510;
              player.jumpsLeft = hasPower("dash") ? 2 : 1;
              if (en.strong && en.hp > 1) {
                en.hp -= 2;
                addPopup(ex, ey, "👟 CRÍTICO!", pal.warn);
                audio.telegraph();
              } else {
                enemies.splice(i, 1);
                if (!en.isMiniDrone) combatKillsDone++;
                statHits++;
                bumpCombo();
                hitstopTimer = 0.04;
                shakeTimer = 0.12;
                shakeMag = 6;
                addScore(en.strong ? 210 : 150, ex, ey, "👟 STOMP!");
                audio.enemyDown();
                vibrate(18);
                spawnBurst(ex + en.w / 2, ey + 15, pal.accent, 15);
                updateHud();
                if (!en.isMiniDrone && combatKillsDone >= combatKillsNeeded) { finishCombatOrBoss(); break; }
              }
            } else {
              en.x += 90;
              en.state = "approach";
              hurtPlayer("enemy");
            }
          }
        }

        // ====================================================================
        // BOSS ESPECIAL AI — 4 ARQUÉTIPOS COM MECÂNICAS ÚNICAS!
        // ====================================================================
        if (boss) {
          boss.bob += dt * 4;
          if (boss.burnTimer > 0) {
            boss.burnTimer -= dt;
            boss.burnTick -= dt;
            if (boss.burnTick <= 0) {
              boss.burnTick = 1.0;
              damageBoss(1, undefined, { fromBurn: true, pierceShield: true });
            }
          }
        }
        if (boss) {
          const p2 = boss.phase2Triggered ? 1.2 : 1.0;
          if (boss.state === "approach") {
            boss.x -= boss.vx * dt;
            if (boss.x <= W - 184) {
              boss.x = W - 184;
              boss.state = "patrol";
              boss.timer = 2.0;
              boss.specialTimer = 2.6;
            }
          } else if (boss.state === "stunned") {
            boss.stunTimer -= dt;
            if (boss.stunTimer <= 0) {
              boss.state = "patrol";
              boss.timer = 1.8;
              boss.specialTimer = 2.2;
            }
          } else if (boss.type === "architect") {
            // 👑 ARQUITETO CINZA: Orbe Dourado Refletível (PARRY) + Onda Sísmica + Investida!
            if (boss.state === "patrol") {
              boss.boltTimer -= dt * p2;
              if (boss.boltTimer <= 0) {
                boss.boltTimer = 1.65;
                const isGoldOrb = Math.random() < 0.65 || boss.shieldHp > 0;
                if (isGoldOrb) {
                  bossBolts.push({ x: boss.x - 12, y: GROUND_Y - 30, w: 20, h: 20, vx: 300 * spdMult, vy: 0, kind: "orb", reflectable: true });
                } else {
                  bossBolts.push({ x: boss.x - 16, y: GROUND_Y, w: 34, h: 16, vx: 375 * spdMult, vy: 0, kind: "shockwave", reflectable: false });
                }
                audio.telegraph();
              }
              boss.timer -= dt;
              if (boss.timer <= 0) { boss.state = "telegraph"; boss.timer = 0.68; audio.telegraph(); }
            } else if (boss.state === "telegraph") {
              boss.timer -= dt;
              if (boss.timer <= 0) { boss.state = "charge"; boss.timer = 0.95; }
            } else if (boss.state === "charge") {
              boss.x -= 400 * spdMult * dt;
              boss.timer -= dt;
              if (boss.x < 85 || boss.timer <= 0) boss.state = "retreat";
            } else if (boss.state === "retreat") {
              boss.x += 280 * spdMult * dt;
              if (boss.x >= W - 184) { boss.x = W - 184; boss.state = "patrol"; boss.timer = 2.0; }
            }
          } else if (boss.type === "inferno") {
            // 🔥 COLOSSO INFERNAL: Bolas de fogo parabólicas -> Poças de lava + Meteoros!
            boss.y = GROUND_Y - 10 + Math.sin(boss.bob) * 8;
            boss.boltTimer -= dt * p2;
            boss.specialTimer -= dt * p2;
            if (boss.boltTimer <= 0) {
              boss.boltTimer = 1.65;
              const isParryOrb = Math.random() < 0.35;
              if (isParryOrb) {
                bossBolts.push({ x: boss.x - 10, y: GROUND_Y - 32, w: 20, h: 20, vx: 295 * spdMult, vy: 0, kind: "orb", reflectable: true });
              } else {
                bossBolts.push({ x: boss.x - 8, y: boss.y - boss.h * 0.65, w: 18, h: 18, vx: 240 + Math.random() * 140, vy: -320, gravity: 780, kind: "fireball", reflectable: false });
              }
              audio.telegraph();
            }
            if (boss.specialTimer <= 0) {
              boss.specialTimer = boss.phase2Triggered ? 3.4 : 4.6;
              const count = boss.phase2Triggered ? 3 : 2;
              for (let mi = 0; mi < count; mi++) {
                skyMeteors.push({
                  x: 100 + mi * 200 + Math.random() * 80,
                  y: -36 - mi * 35,
                  warnTimer: 0.92 + mi * 0.22,
                  falling: false,
                  vy: 560,
                  r: 14,
                  fromBoss: true
                });
              }
              addPopup(boss.x + 20, boss.y - boss.h - 18, "☄️ METEOROS!", "#ff7b24");
              audio.phaseShift();
            }
          } else if (boss.type === "glitch") {
            // 👾 VÍRUS GLITCH: Teleporte + Clones Holográficos + Rajada Diagonal!
            boss.specialTimer -= dt * p2;
            boss.boltTimer -= dt * p2;
            if (boss.specialTimer <= 0) {
              boss.specialTimer = 4.2;
              const lanes = [W - 165, W - 310, W - 455];
              const realSlot = Math.floor(Math.random() * lanes.length);
              spawnBurst(boss.x + boss.w / 2, boss.y - boss.h / 2, "#e24bff", 14);
              boss.x = lanes[realSlot];
              bossClones = [];
              lanes.forEach((lx, idx) => {
                if (idx !== realSlot) {
                  bossClones.push({ x: lx, y: GROUND_Y, w: boss.w, h: boss.h, flicker: Math.random() * 6 });
                }
              });
              addPopup(boss.x + 12, boss.y - boss.h - 20, "👾 TELEPORTE & CLONES!", "#e24bff");
              audio.phaseShift();
            }
            if (boss.boltTimer <= 0) {
              boss.boltTimer = 1.55;
              const reflectable = Math.random() < 0.45;
              bossBolts.push({
                x: boss.x - 10,
                y: GROUND_Y - 28 - Math.random() * 34,
                w: 18, h: 16,
                vx: 330 * spdMult,
                vy: (Math.random() - 0.5) * 60,
                kind: reflectable ? "orb" : "glitch",
                reflectable
              });
              audio.telegraph();
            }
          } else if (boss.type === "titan") {
            // 🤖 MECHA TITAN: Canhão Laser Alto/Baixo (SLIDE ou PULE!) + Drones de Escolta!
            boss.specialTimer -= dt * p2;
            boss.boltTimer -= dt * p2;
            if (!bossLaser && boss.specialTimer <= 0) {
              const lane = Math.random() < 0.5 ? "high" : "low";
              bossLaser = {
                lane,
                y: lane === "high" ? GROUND_Y - 46 : GROUND_Y - 14,
                phase: "warn",
                timer: 0.95
              };
              boss.specialTimer = boss.phase2Triggered ? 3.2 : 4.2;
              addPopup(W * 0.5, 110, lane === "high" ? "⬇ SLIDE! LASER ALTO!" : "⬆ PULE! LASER BAIXO!", "#ff3b5c");
              audio.telegraph();
              if (hasPower("slowmo") && slowmoCd <= 0) {
                slowmoTimer = 0.7;
                slowmoCd = 4.8;
                addPopup(player.x + 16, player.y - 74, "⏱️ CRONO-REFLEXO!", "#29f2ff");
              }
            }
            if (boss.boltTimer <= 0) {
              boss.boltTimer = 2.0;
              if (enemies.length < 1 && Math.random() < 0.55) {
                enemies.push({
                  x: boss.x - 24, y: GROUND_Y, w: 30, h: 36,
                  hp: 1, maxHp: 1, strong: false, isMiniDrone: true,
                  state: "approach", timer: 0, vx: 185 * spdMult, burnTimer: 0, burnTick: 0
                });
                addPopup(boss.x, boss.y - boss.h - 14, "🤖 DRONE ESCOLTA!", pal.warn);
              } else {
                bossBolts.push({ x: boss.x - 10, y: GROUND_Y - 28, w: 20, h: 18, vx: 315 * spdMult, vy: 0, kind: "orb", reflectable: true });
              }
              audio.telegraph();
            }
          }

          // Laser ativo do Mecha Titan
          if (bossLaser) {
            bossLaser.timer -= dt;
            if (bossLaser.phase === "warn" && bossLaser.timer <= 0) {
              bossLaser.phase = "fire";
              bossLaser.timer = 0.72;
              shakeTimer = Math.max(shakeTimer, 0.25);
              shakeMag = Math.max(shakeMag, 5);
              audio.attack();
            } else if (bossLaser.phase === "fire") {
              const lyTop = bossLaser.y - 10;
              const lyBot = bossLaser.y + 10;
              if (pBox.y < lyBot && pBox.y + pBox.h > lyTop) {
                hurtPlayer("boss");
              }
              if (bossLaser.timer <= 0) bossLaser = null;
            }
          }

          if (boss) {
            const bx = boss.x, by = boss.y - boss.h;
            if (pBox.x < bx + boss.w - 6 && pBox.x + pBox.w > bx + 6 && pBox.y < by + boss.h - 6 && pBox.y + pBox.h > by + 6) {
              if (player.vy > 80 && pBox.y + pBox.h < by + 36) {
                player.vy = -530;
                player.jumpsLeft = hasPower("dash") ? 2 : 1;
                damageBoss(2, undefined, { pierceShield: true, shieldDmg: 1 });
              } else {
                boss.x = Math.min(W - 120, boss.x + 80);
                hurtPlayer("boss");
              }
            }
          }

          for (let bi = bossBolts.length - 1; bi >= 0; bi--) {
            const bb = bossBolts[bi];
            bb.x -= bb.vx * dt;
            if (bb.gravity) bb.vy = (bb.vy || 0) + bb.gravity * dt;
            if (bb.vy) bb.y += bb.vy * dt;

            // Bola de fogo do Boss Infernal explode no asfalto e cria poça de lava!
            if (bb.kind === "fireball" && bb.y >= GROUND_Y - 4) {
              firePools.push({ x: bb.x - 32, w: 66, life: 4.4 });
              spawnBurst(bb.x, GROUND_Y - 6, "#ff6a1a", 14);
              bossBolts.splice(bi, 1);
              continue;
            }

            if (hasPower("slowmo") && slowmoCd <= 0 && bb.x < player.x + 145 && bb.x > player.x + 40) {
              slowmoTimer = 0.62;
              slowmoCd = 4.8;
              addPopup(player.x + 16, player.y - 74, "⏱️ CRONO-REFLEXO!", "#29f2ff");
            }

            if (pBox.x < bb.x + bb.w && pBox.x + pBox.w > bb.x && pBox.y < bb.y && pBox.y + pBox.h > bb.y - bb.h) {
              bossBolts.splice(bi, 1);
              hurtPlayer("boss");
              continue;
            }
            if (bb.x < -40 || bb.y > H + 30) bossBolts.splice(bi, 1);
          }
        }
      } else if (phase === "puzzle") {
        puzzleTimeLeft -= dt;
        if (puzzleTimeLeft <= 0) {
          if (puzzleHud) puzzleHud.hidden = true;
          hurtPlayer("puzzle");
          if (!gameOver) enterCutsceneNextSector();
        }
      } else if (phase === "cutscene") {
        cutsceneTimer -= dt;
        if (cutsceneTimer <= 0) { phase = "run"; phaseTimer = 0; spawnObsTimer = 1.0; updateHud(); }
      }

      updateHud();
    }

    // ========================================================================
    // DRAW ULTRA-LEVE 60FPS (ZERO SHADOWBLUR, CAMADAS PRÉ-BAKEADAS!)
    // ========================================================================
    function drawCollectiblePixel(it, pal) {
      const iy = it.y + Math.sin(it.bob) * 5;
      const ix = it.x;
      // Halo rápido sem shadowBlur
      ctx.fillStyle = pal.accentSoft;
      ctx.fillRect(ix - 13, iy - 13, 26, 26);

      if (it.kind === 0) {
        // Lata de Spray Pixel
        ctx.fillStyle = "#121a14";
        ctx.fillRect(ix - 7, iy - 8, 14, 18);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(ix - 5, iy - 4, 10, 11);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(ix - 3, iy - 11, 6, 3);
      } else if (it.kind === 1) {
        // Patch 1of1 Emorphosis
        ctx.fillStyle = "#0b140d";
        ctx.fillRect(ix - 10, iy - 8, 20, 16);
        ctx.strokeStyle = pal.secondary;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(ix - 10, iy - 8, 20, 16);
        ctx.fillStyle = pal.accent;
        ctx.font = "bold 8px 'Share Tech Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("1of1", ix, iy + 3);
        ctx.textAlign = "left";
      } else {
        // Vinil Underground
        ctx.fillStyle = "#111";
        ctx.beginPath();
        ctx.arc(ix, iy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = pal.secondary;
        ctx.beginPath();
        ctx.arc(ix, iy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function draw() {
      const pal = getPal();
      const world = serverState.world || {};

      ctx.save();
      if (shakeTimer > 0) {
        ctx.translate(((Math.random() - 0.5) * shakeMag * 2) | 0, ((Math.random() - 0.5) * shakeMag * 2) | 0);
      }

      // 1. Céu + Textura Topográfica + Estrelas + Lua (1 drawImage!)
      ctx.drawImage(skyLayer, 0, 0);

      // 1B. Aurora Cyber no Céu (`world.aurora`)
      if (world.aurora) {
        for (let band = 0; band < 3; band++) {
          ctx.beginPath();
          const baseY = 42 + band * 26;
          ctx.moveTo(0, baseY);
          for (let ax = 0; ax <= W; ax += 40) {
            const ay = baseY + Math.sin(ax * 0.012 + worldClock * (1.1 + band * 0.35) + band) * 16;
            ctx.lineTo(ax, ay);
          }
          ctx.lineTo(W, baseY + 34);
          ctx.lineTo(0, baseY + 34);
          ctx.closePath();
          ctx.fillStyle = band === 0 ? "rgba(57, 255, 143, 0.12)" : band === 1 ? "rgba(41, 242, 255, 0.11)" : "rgba(226, 75, 255, 0.10)";
          ctx.fill();
        }
      }

      // 1C. Clarão quente no horizonte se Prédios estiverem em Chamas (`world.buildings_fire`)
      if (world.buildings_fire) {
        const flicker = 0.16 + Math.sin(worldClock * 11) * 0.04;
        ctx.fillStyle = `rgba(255, 72, 12, ${flicker})`;
        ctx.fillRect(0, GROUND_Y - 220, W, 220);
        ctx.fillStyle = `rgba(255, 165, 28, ${flicker * 0.55})`;
        ctx.fillRect(0, GROUND_Y - 120, W, 120);
      }

      // Relâmpago (se ativo via Chat Mutante)
      if (lightningFlash > 0.05) {
        ctx.fillStyle = `rgba(255, 255, 255, ${lightningFlash * 0.22})`;
        ctx.fillRect(0, 0, W, GROUND_Y);
        ctx.strokeStyle = pal.secondary;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(lightningBoltX, 0);
        ctx.lineTo(lightningBoltX - 18, 65);
        ctx.lineTo(lightningBoltX + 14, 128);
        ctx.lineTo(lightningBoltX - 12, 210);
        ctx.stroke();
      }

      // 1D. Helicópteros de Patrulha com Holofotes (`world.helicopters`)
      if (world.helicopters) {
        for (let hi = 0; hi < choppers.length; hi++) {
          const ch = choppers[hi];
          const hx = ch.x, hy = ch.y;
          // Holofote volumétrico varrendo a cidade
          const beamX = hx + Math.sin(ch.sweep) * 110;
          ctx.fillStyle = "rgba(215, 255, 230, 0.09)";
          ctx.beginPath();
          ctx.moveTo(hx, hy + 8);
          ctx.lineTo(beamX - 38, GROUND_Y);
          ctx.lineTo(beamX + 38, GROUND_Y);
          ctx.closePath();
          ctx.fill();
          // Corpo pixel-art do helicóptero
          ctx.fillStyle = "#12181c";
          ctx.fillRect(hx - 14, hy, 28, 10);
          ctx.fillRect(ch.dir > 0 ? hx - 26 : hx + 14, hy + 3, 12, 3);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(ch.dir > 0 ? hx + 6 : hx - 12, hy + 2, 6, 4);
          // Hélice girando
          const rotW = 14 + Math.abs(Math.sin(worldClock * 38 + hi)) * 18;
          ctx.fillStyle = pal.secondary;
          ctx.fillRect(hx - rotW, hy - 4, rotW * 2, 2);
        }
      }

      // Letreiro Holográfico Flutuante no Céu (`sky_tags`!)
      const skyTags = Array.isArray(world.sky_tags) ? world.sky_tags : [];
      if (skyTags.length > 0) {
        const stObj = skyTags[skyTags.length - 1];
        const bx = W + 40 - scrollSkySign;
        const bw = 280;
        ctx.fillStyle = "rgba(2, 10, 4, 0.82)";
        ctx.fillRect(bx, 22, bw, 36);
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, 22, bw, 36);
        ctx.fillStyle = pal.accent;
        ctx.font = "bold 12px 'Share Tech Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(stObj.text.slice(0, 34), bx + bw / 2, 41);
        ctx.fillStyle = pal.secondary;
        ctx.font = "9px 'Share Tech Mono', monospace";
        ctx.fillText(`// ${stObj.author}`, bx + bw / 2, 53);
        ctx.textAlign = "left";
      }

      // 2. Prédios dos Fundos + Texturas Oficiais + `building_tags` (2 drawImages!)
      const fx = -scrollFar;
      ctx.drawImage(farLayer, fx, 0);
      ctx.drawImage(farLayer, fx + W, 0);

      // 2B. FOGO ANIMADO NOS PRÉDIOS (`world.buildings_fire`) — labaredas, janelas em chamas & fumaça!
      if (world.buildings_fire && activeBuildings.length > 0) {
        for (let rep = 0; rep < 2; rep++) {
          const offsetX = fx + rep * W;
          for (let bi = 0; bi < activeBuildings.length; bi++) {
            const b = activeBuildings[bi];
            const bx = b.x + offsetX;
            if (bx + b.w < -20 || bx > W + 20) continue;
            const by = GROUND_Y - b.h;

            // Fumaça subindo do telhado
            ctx.fillStyle = "rgba(24, 14, 10, 0.36)";
            for (let si = 0; si < 3; si++) {
              const sPhase = (worldClock * 0.9 + bi * 0.7 + si * 0.35) % 1;
              const sx = bx + (b.w * (0.22 + si * 0.28)) - sPhase * 22;
              const sy = by - 14 - sPhase * 52;
              const sr = 8 + sPhase * 12;
              ctx.fillRect((sx - sr * 0.5) | 0, (sy - sr * 0.5) | 0, sr | 0, sr | 0);
            }

            // Labaredas pixel-art em 3 camadas + núcleo branco-amarelo de alto contraste (visível até na paleta vermelha!)
            const step = 13;
            for (let lx = bx + 3; lx < bx + b.w - 7; lx += step) {
              const wave = Math.sin(worldClock * 13 + lx * 0.18 + bi * 2.1);
              const fh = 22 + ((lx * 7 + bi * 13) % 18) + wave * 8;
              // Camada externa vermelha/laranja
              ctx.fillStyle = "#ff3b00";
              ctx.fillRect(lx | 0, (by - fh) | 0, 12, (fh + 5) | 0);
              // Camada média laranja dourado
              ctx.fillStyle = "#ff9900";
              ctx.fillRect((lx + 2) | 0, (by - fh * 0.75) | 0, 8, (fh * 0.75 + 3) | 0);
              // Núcleo amarelo-branco brilhante
              ctx.fillStyle = "#fff380";
              ctx.fillRect((lx + 4) | 0, (by - fh * 0.44) | 0, 4, (fh * 0.44 + 1) | 0);
            }

            // Chamas saindo das janelas superiores!
            const winFlameY = by + 42 + (bi % 3) * 22;
            if (winFlameY < GROUND_Y - 88) {
              const wf = 8 + Math.abs(Math.sin(worldClock * 15 + bi)) * 8;
              ctx.fillStyle = "#ff6200";
              ctx.fillRect((bx + 12) | 0, (winFlameY - wf * 0.5) | 0, 10, wf | 0);
              ctx.fillStyle = "#ffea61";
              ctx.fillRect((bx + 14) | 0, (winFlameY - wf * 0.25) | 0, 6, (wf * 0.55) | 0);
              if (b.w > 78) {
                ctx.fillStyle = "#ff6200";
                ctx.fillRect((bx + b.w - 24) | 0, (winFlameY + 14 - wf * 0.4) | 0, 10, wf | 0);
                ctx.fillStyle = "#ffea61";
                ctx.fillRect((bx + b.w - 22) | 0, (winFlameY + 14 - wf * 0.2) | 0, 6, (wf * 0.5) | 0);
              }
            }
          }
        }
      }

      // Brasas subindo pelo cenário quando há fogo nos prédios ou na rua
      if (world.buildings_fire || world.road_fire) {
        for (let i = 0; i < fireEmbers.length; i++) {
          const e = fireEmbers[i];
          ctx.fillStyle = i % 3 === 0 ? "#ffe54d" : i % 2 === 0 ? "#ff7b00" : "#ff3300";
          ctx.fillRect(e.x | 0, e.y | 0, e.size, e.size);
        }
      }

      // 3. Muros da Rua + Textura Bold Topographic + `wall_tags` (2 drawImages!)
      const nx = -scrollNear;
      ctx.drawImage(nearLayer, nx, GROUND_Y - 130);
      ctx.drawImage(nearLayer, nx + W, GROUND_Y - 130);

      // Neblina leve de beco (sem criar gradiente por frame!)
      if (world.fog) {
        ctx.fillStyle = pal.accentTint;
        ctx.fillRect(0, GROUND_Y - 42, W, 42);
      }

      // 4. Asfalto com Grade Oficial (1 drawImage + faixas + `road_tags` + Fendas + Fogo!)
      ctx.drawImage(roadLayer, 0, GROUND_Y);
      ctx.fillStyle = pal.accentSoft;
      for (let x = -roadOffset; x < W + 64; x += 64) {
        ctx.fillRect(x, GROUND_Y + 26, 32, 4);
      }
      if (world.road_fire) {
        ctx.fillStyle = "rgba(255, 82, 16, 0.35)";
        ctx.fillRect(0, GROUND_Y, W, 4);
      }
      if (roadGaps.length > 0) {
        for (let gi = 0; gi < roadGaps.length; gi++) {
          const gap = roadGaps[gi];
          ctx.fillStyle = "#010302";
          ctx.fillRect(gap.x, GROUND_Y, gap.w, H - GROUND_Y);
          ctx.fillStyle = pal.hazard;
          ctx.fillRect(gap.x - 2, GROUND_Y, 4, H - GROUND_Y);
          ctx.fillRect(gap.x + gap.w - 2, GROUND_Y, 4, H - GROUND_Y);
          ctx.fillStyle = "rgba(255, 59, 92, 0.25)";
          ctx.fillRect(gap.x + 2, GROUND_Y + 2, gap.w - 4, 6);
        }
      }
      // Poças de lava do Boss Infernal & Fogo no Asfalto
      const drawGroundFlames = (x0, w0) => {
        ctx.fillStyle = "rgba(255, 62, 0, 0.65)";
        ctx.fillRect(x0, GROUND_Y - 3, w0, 8);
        for (let fx2 = x0 + 2; fx2 < x0 + w0 - 6; fx2 += 10) {
          const fh = 10 + Math.abs(Math.sin(worldClock * 16 + fx2 * 0.25)) * 12;
          ctx.fillStyle = "#ff2e00";
          ctx.fillRect(fx2 | 0, (GROUND_Y - fh) | 0, 8, fh | 0);
          ctx.fillStyle = "#ffae19";
          ctx.fillRect((fx2 + 2) | 0, (GROUND_Y - fh * 0.6) | 0, 4, (fh * 0.6) | 0);
        }
      };
      for (let fi = 0; fi < firePools.length; fi++) drawGroundFlames(firePools[fi].x, firePools[fi].w);
      for (let rfi = 0; rfi < roadFirePatches.length; rfi++) drawGroundFlames(roadFirePatches[rfi].x, roadFirePatches[rfi].w);

      const rTags = Array.isArray(world.road_tags) ? world.road_tags : [];
      if (rTags.length > 0) {
        const rt = rTags[rTags.length - 1];
        const rx = W - ((scrollNear * 1.4) % (W + 260));
        ctx.fillStyle = pal.accent;
        ctx.globalAlpha = 0.72;
        ctx.font = "bold 14px 'Share Tech Mono', monospace";
        ctx.fillText(rt.text.slice(0, 38), rx, GROUND_Y + 58);
        ctx.globalAlpha = 1;
      }

      // 4B. Meteoros no Céu (`skyMeteors`) com aviso vermelho vertical!
      for (let mi = 0; mi < skyMeteors.length; mi++) {
        const m = skyMeteors[mi];
        if (!m.falling) {
          const pulse = 0.22 + Math.abs(Math.sin(worldClock * 18)) * 0.35;
          ctx.fillStyle = `rgba(255, 60, 40, ${pulse})`;
          ctx.fillRect(m.x - 14, 0, 28, GROUND_Y);
          ctx.fillStyle = "#ffe54d";
          ctx.font = "bold 11px 'Share Tech Mono', monospace";
          ctx.textAlign = "center";
          ctx.fillText("☄️!", m.x, GROUND_Y - 12);
          ctx.textAlign = "left";
        } else {
          ctx.fillStyle = "#ff3300";
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffe54d";
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. Coletáveis Pixel Art
      for (let i = 0; i < items.length; i++) drawCollectiblePixel(items[i], pal);

      // 6. Obstáculos
      for (let i = 0; i < obstacles.length; i++) {
        const o = obstacles[i];
        const ox = o.x;
        if (o.kind === "drone") {
          const dy = o.y - o.h + Math.sin(o.bob) * 4;
          ctx.fillStyle = "#1c2226";
          ctx.fillRect(ox, dy, o.w, o.h);
          ctx.strokeStyle = pal.hazard;
          ctx.lineWidth = 2;
          ctx.strokeRect(ox, dy, o.w, o.h);
          ctx.fillStyle = pal.hazard;
          ctx.fillRect(ox + 6, dy + 7, 12, 6);
          ctx.fillStyle = "rgba(255,59,92,0.22)";
          ctx.fillRect(ox - 16, dy + 8, 16, 4);
        } else if (o.kind === "barrier") {
          ctx.fillStyle = "#2b3036";
          ctx.fillRect(ox, o.y - o.h, o.w, o.h);
          ctx.strokeStyle = pal.warn;
          ctx.lineWidth = 2;
          ctx.strokeRect(ox, o.y - o.h, o.w, o.h);
          ctx.fillStyle = pal.warn;
          ctx.fillRect(ox + 12, o.y - 26, 8, 8);
        } else {
          ctx.fillStyle = "#1e2024";
          ctx.fillRect(ox, o.y - o.h, o.w, o.h);
          ctx.strokeStyle = pal.hazard;
          ctx.lineWidth = 2;
          ctx.strokeRect(ox, o.y - o.h, o.w, o.h);
          ctx.fillStyle = pal.hazard;
          ctx.font = "bold 9px monospace";
          ctx.fillText("OBEY", ox + 4, o.y - o.h + 20);
          ctx.fillText("GRAY", ox + 4, o.y - o.h + 38);
        }
      }

      // 7. Sentinelas da Padronização
      for (let i = 0; i < enemies.length; i++) {
        const en = enemies[i];
        const ex = en.x, ey = en.y - en.h;
        ctx.fillStyle = en.state === "telegraph" ? "#5a4b14" : (en.isMiniDrone ? "#1b2832" : en.strong ? "#2a1420" : "#2e3238");
        ctx.fillRect(ex, ey, en.w, en.h);
        ctx.strokeStyle = en.burnTimer > 0 ? "#ff7b24" : (en.state === "telegraph" ? pal.warn : (en.strong ? pal.secondary : pal.hazard));
        ctx.lineWidth = en.strong ? 3 : 2.5;
        ctx.strokeRect(ex, ey, en.w, en.h);
        if (en.strong) {
          ctx.fillStyle = pal.warn;
          ctx.fillRect(ex + 2, ey - 5, 7, 5);
          ctx.fillRect(ex + en.w - 9, ey - 5, 7, 5);
        }
        ctx.fillStyle = en.state === "telegraph" ? pal.warn : pal.hazard;
        ctx.fillRect(ex + 5, ey + 11, 16, 7);
        if (en.burnTimer > 0) {
          ctx.fillStyle = "#ff7b24";
          ctx.fillRect(ex + 4, ey - 6, en.w - 8, 5);
        }
        if (en.state === "telegraph") {
          ctx.fillStyle = pal.warn;
          ctx.font = "bold 16px 'Share Tech Mono', monospace";
          ctx.fillText("⚠!", ex + 8, ey - 10);
        }
        if (en.maxHp > 1) {
          ctx.fillStyle = "#111";
          ctx.fillRect(ex, ey - 11, en.w, 4);
          ctx.fillStyle = pal.hazard;
          ctx.fillRect(ex, ey - 11, en.w * (en.hp / en.maxHp), 4);
        }
      }

      // 7B. Clones Holográficos (Boss Vírus Glitch)
      for (let ci = 0; ci < bossClones.length; ci++) {
        const cl = bossClones[ci];
        const cx = cl.x, cy = cl.y - cl.h;
        ctx.save();
        ctx.globalAlpha = 0.42 + Math.sin(worldClock * 18 + cl.flicker) * 0.14;
        ctx.fillStyle = "rgba(42, 8, 66, 0.7)";
        ctx.fillRect(cx, cy, cl.w, cl.h);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = "#29f2ff";
        ctx.lineWidth = 2;
        ctx.strokeRect(cx, cy, cl.w, cl.h);
        ctx.fillStyle = "#29f2ff";
        ctx.font = "bold 10px 'Share Tech Mono', monospace";
        ctx.fillText("???", cx + 18, cy + 28);
        ctx.restore();
      }

      // 7C. Boss Especial (4 Arquétipos Visuais + Escudo + Laser!)
      if (boss) {
        const bx = boss.x, by = boss.y - boss.h;
        const isStunned = boss.state === "stunned";
        const bodyColor = isStunned ? "#382c10"
          : boss.type === "inferno" ? "#2d0b04"
          : boss.type === "glitch" ? "#1d062e"
          : boss.type === "titan" ? "#182028"
          : (boss.state === "telegraph" ? "#5a3210" : "#1f0c18");
        const strokeColor = isStunned ? "#ffe54d"
          : boss.type === "inferno" ? "#ff6a1a"
          : boss.type === "glitch" ? "#e24bff"
          : boss.type === "titan" ? "#29f2ff"
          : (boss.state === "telegraph" ? pal.warn : pal.hazard);

        ctx.fillStyle = bodyColor;
        ctx.fillRect(bx, by, boss.w, boss.h);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(bx, by, boss.w, boss.h);

        // Detalhes únicos por arquétipo!
        if (boss.type === "inferno") {
          // Chamas nos ombros do Colosso Infernal
          for (let fx3 = bx + 4; fx3 < bx + boss.w - 8; fx3 += 12) {
            const fh = 12 + Math.abs(Math.sin(worldClock * 16 + fx3)) * 12;
            ctx.fillStyle = "#ff4500";
            ctx.fillRect(fx3, by - fh, 9, fh);
            ctx.fillStyle = "#ffe54d";
            ctx.fillRect(fx3 + 2, by - fh * 0.55, 5, fh * 0.55);
          }
          ctx.fillStyle = "#ffe54d";
          ctx.fillRect(bx + 10, by + 20, 20, 9);
          ctx.fillRect(bx + boss.w - 30, by + 20, 20, 9);
        } else if (boss.type === "glitch") {
          ctx.fillStyle = "#e24bff";
          ctx.fillRect(bx + 10, by + 16, boss.w - 20, 12);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(bx + boss.w * 0.5 - 6, by + boss.h * 0.5 - 6, 12, 12);
        } else if (boss.type === "titan") {
          // Canhão frontal do Mecha Titan
          ctx.fillStyle = "#29f2ff";
          ctx.fillRect(bx - 16, by + boss.h * 0.48, 18, 14);
          ctx.fillStyle = "#ff3b5c";
          ctx.fillRect(bx + 10, by + 18, boss.w - 20, 10);
        } else {
          // Arquiteto Cinza
          ctx.fillStyle = pal.warn;
          ctx.fillRect(bx + 8, by + 16, 20, 10);
          ctx.fillRect(bx + boss.w - 28, by + 16, 20, 10);
          ctx.fillStyle = pal.hazard;
          ctx.fillRect(bx + 10, by - 9, 10, 9);
          ctx.fillRect(bx + boss.w - 20, by - 9, 10, 9);
        }

        // Escudo de Frequência do Arquiteto Cinza
        if (boss.shieldHp > 0) {
          ctx.strokeStyle = "#29f2ff";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(bx + boss.w * 0.5, by + boss.h * 0.5, boss.h * 0.62, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.font = "bold 11px 'Share Tech Mono', monospace";
        ctx.fillStyle = isStunned ? "#ffe54d" : strokeColor;
        const tagTop = isStunned ? "⚡ ATORDOADO 2x!" : (boss.shieldHp > 0 ? `🛡️ ESCUDO (${boss.shieldHp})` : `👑 ${boss.name}`);
        ctx.fillText(tagTop, bx - 6, by - 14);

        // Barra de vida do Boss no topo do canvas
        ctx.fillStyle = "rgba(0,0,0,0.8)";
        ctx.fillRect(W * 0.5 - 165, 14, 330, 18);
        ctx.fillStyle = strokeColor;
        ctx.fillRect(W * 0.5 - 163, 16, 326 * Math.max(0, boss.hp / boss.maxHp), 14);
        ctx.strokeStyle = pal.warn;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(W * 0.5 - 165, 14, 330, 18);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 10px 'Share Tech Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(`${boss.name} · HP ${boss.hp}/${boss.maxHp}${boss.shieldHp > 0 ? " · 🛡️ ESCUDO" : ""}`, W * 0.5, 27);
        ctx.textAlign = "left";
      }

      // Laser de Tela Inteira do Boss Mecha Titan
      if (bossLaser && boss) {
        if (bossLaser.phase === "warn") {
          const pulse = 0.25 + Math.abs(Math.sin(worldClock * 24)) * 0.45;
          ctx.fillStyle = `rgba(255, 59, 92, ${pulse})`;
          ctx.fillRect(0, bossLaser.y - 4, boss.x, 8);
          ctx.fillStyle = "#ffe54d";
          ctx.font = "bold 12px 'Share Tech Mono', monospace";
          ctx.fillText(bossLaser.lane === "high" ? "⬇ SLIDE! LASER ALTO!" : "⬆ PULE! LASER BAIXO!", 180, bossLaser.y - 10);
        } else {
          ctx.fillStyle = "rgba(255, 59, 92, 0.35)";
          ctx.fillRect(0, bossLaser.y - 14, boss.x, 28);
          ctx.fillStyle = "#ff3b5c";
          ctx.fillRect(0, bossLaser.y - 8, boss.x, 16);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, bossLaser.y - 3, boss.x, 6);
        }
      }

      // Projéteis do Boss (Orbe Dourado Refletível / Onda Sísmica / Bola de Fogo / Glitch)
      for (let bi = 0; bi < bossBolts.length; bi++) {
        const bb = bossBolts[bi];
        if (bb.kind === "orb" || bb.reflectable) {
          ctx.fillStyle = "rgba(255, 210, 63, 0.35)";
          ctx.beginPath();
          ctx.arc(bb.x + bb.w / 2, bb.y - bb.h / 2, bb.w * 0.72, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffd23f";
          ctx.beginPath();
          ctx.arc(bb.x + bb.w / 2, bb.y - bb.h / 2, bb.w * 0.46, 0, Math.PI * 2);
          ctx.fill();
        } else if (bb.kind === "fireball") {
          ctx.fillStyle = "#ff3300";
          ctx.beginPath();
          ctx.arc(bb.x + bb.w / 2, bb.y - bb.h / 2, bb.w * 0.58, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffe54d";
          ctx.beginPath();
          ctx.arc(bb.x + bb.w / 2, bb.y - bb.h / 2, bb.w * 0.3, 0, Math.PI * 2);
          ctx.fill();
        } else if (bb.kind === "shockwave") {
          ctx.fillStyle = "#29f2ff";
          ctx.fillRect(bb.x, bb.y - bb.h, bb.w, bb.h);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(bb.x + 4, bb.y - bb.h + 2, bb.w - 8, 5);
        } else {
          ctx.fillStyle = bb.kind === "glitch" ? "#e24bff" : pal.hazard;
          ctx.fillRect(bb.x, bb.y - bb.h, bb.w, bb.h);
          ctx.fillStyle = pal.warn;
          ctx.fillRect(bb.x + 3, bb.y - bb.h + 3, bb.w - 6, bb.h - 6);
        }
      }

      // 7D. Projéteis do Jogador (Onda / Chama / Parry Refletido) & Disparos do Drone Aliado
      for (let pi = 0; pi < projectiles.length; pi++) {
        const pr = projectiles[pi];
        const pCol = pr.reflected ? "#ffd23f" : pr.fire ? "#ff7b24" : pal.accent;
        const pGlow = pr.reflected ? "rgba(255,210,63,0.32)" : pr.fire ? "rgba(255,100,20,0.32)" : pal.accentSoft;
        ctx.fillStyle = pGlow;
        ctx.fillRect(pr.x - 4, pr.y - pr.h / 2 - 3, pr.w + 8, pr.h + 6);
        ctx.fillStyle = pCol;
        ctx.fillRect(pr.x, pr.y - pr.h / 2, pr.w, pr.h);
      }
      for (let si = 0; si < allyShots.length; si++) {
        const sh = allyShots[si];
        ctx.fillStyle = "rgba(41, 242, 255, 0.35)";
        ctx.fillRect(sh.x - 2, sh.y - 4, sh.w + 4, sh.h + 2);
        ctx.fillStyle = "#29f2ff";
        ctx.fillRect(sh.x, sh.y - 2, sh.w, sh.h - 2);
      }

      // 7E. Raios em Cadeia (`chainArcs`)
      for (let ci = 0; ci < chainArcs.length; ci++) {
        const arc = chainArcs[ci];
        ctx.strokeStyle = "#29f2ff";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(arc.x1, arc.y1);
        ctx.lineTo((arc.x1 + arc.x2) * 0.5, (arc.y1 + arc.y2) * 0.5 - 16);
        ctx.lineTo(arc.x2, arc.y2);
        ctx.stroke();
      }

      // 8. Companheiro Aliado ATIVO (Corvo Mergulhador / Drone Laser / Lobo de Rua!)
      if (world.companion === "crow" || world.companion === "drone" || world.companion === "hound") {
        const cx = running ? ally.x : (player.x - 36);
        const cy = running
          ? ally.y
          : (world.companion === "hound" ? GROUND_Y : (player.y - 68 + Math.sin(compAnim) * 6));
        if (world.companion === "crow") {
          const diving = ally.state === "dive";
          const wing = Math.sin(compAnim * (diving ? 4.2 : 2.2)) * 8;
          ctx.fillStyle = "#0e1114";
          ctx.fillRect(cx, cy, 18, 10);
          ctx.strokeStyle = diving ? pal.warn : pal.accent;
          ctx.lineWidth = diving ? 2.2 : 1.7;
          ctx.beginPath();
          ctx.moveTo(cx + 2, cy + 4);
          ctx.lineTo(cx - 10, cy - 4 + wing);
          ctx.moveTo(cx + 14, cy + 4);
          ctx.lineTo(cx + 26, cy - 4 - wing);
          ctx.stroke();
          // Bico e olho neon
          ctx.fillStyle = diving ? "#ffe54d" : pal.accent;
          ctx.fillRect(cx + 14, cy + 2, 4, 3);
          ctx.fillRect(cx + 18, cy + 4, 4, 2);
        } else if (world.companion === "drone") {
          if (ally.laserFlash > 0) {
            ctx.strokeStyle = "rgba(41, 242, 255, 0.72)";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx + 16, cy + 6);
            ctx.lineTo(ally.aimX, ally.aimY);
            ctx.stroke();
          }
          ctx.fillStyle = "#16241a";
          ctx.fillRect(cx, cy, 20, 12);
          ctx.strokeStyle = "#29f2ff";
          ctx.lineWidth = 1.6;
          ctx.strokeRect(cx, cy, 20, 12);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(cx + 12, cy + 4, 6, 4);
        } else {
          // Lobo de Rua Cyber
          const hy = cy - 22;
          const lunging = ally.state === "lunge";
          ctx.fillStyle = "#121814";
          ctx.fillRect(cx, hy + 4, 26, 12);
          ctx.strokeStyle = lunging ? pal.warn : pal.accent;
          ctx.lineWidth = 1.8;
          ctx.strokeRect(cx, hy + 4, 26, 12);
          // Cabeça + orelhas pontudas + olho neon
          ctx.fillStyle = "#121814";
          ctx.fillRect(cx + 22, hy, 10, 10);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(cx + 23, hy - 4, 3, 4);
          ctx.fillRect(cx + 28, hy + 2, 3, 3);
          const paw = Math.sin(compAnim * 3) * 3;
          ctx.fillStyle = pal.secondary;
          ctx.fillRect(cx + 3 + paw, cy - 6, 4, 6);
          ctx.fillRect(cx + 18 - paw, cy - 6, 4, 6);
        }
      }

      // 9. Protagonista Underground
      if (!(invulnTimer > 0 && Math.floor(invulnTimer * 16) % 2 === 0)) {
        const ph = player.sliding ? 26 : player.h;
        const px = player.x;
        const py = player.y - ph;

        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(px - 2, GROUND_Y + 1, 36, 5);

        const wave = Math.sin(player.runAnim) * 5;
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.moveTo(px + 6, py + 14);
        ctx.lineTo(px - 16, py + 12 + wave);
        ctx.lineTo(px - 12, py + 24 + wave);
        ctx.lineTo(px + 8, py + 24);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#09100b";
        ctx.fillRect(px + 2, py + (player.sliding ? 2 : 12), player.w - 4, ph - (player.sliding ? 4 : 18));
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 2, py + (player.sliding ? 2 : 12), player.w - 4, ph - (player.sliding ? 4 : 18));

        if (!player.sliding) {
          ctx.fillStyle = "#111813";
          ctx.fillRect(px + 6, py, 20, 15);
          ctx.fillStyle = pal.accentSoft;
          ctx.fillRect(px + 12, py + 3, 15, 9);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(px + 14, py + 5, 11, 5);

          const legSwing = (Math.sin(player.runAnim) * 3) | 0;
          ctx.fillStyle = pal.secondary;
          ctx.fillRect(px + 7 + legSwing, player.y - 8, 7, 8);
          ctx.fillRect(px + 18 - legSwing, player.y - 8, 7, 8);
        } else {
          ctx.fillStyle = pal.accent;
          ctx.fillRect(px + 18, py + 6, 11, 5);
        }

        if (player.attackTimer > 0) {
          const prog = 1 - player.attackTimer / 0.22;
          const ax = px + 34 + prog * 54;
          const ay = player.y - 28;
          ctx.strokeStyle = pal.accentSoft;
          ctx.lineWidth = 10 * (1 - prog) + 2;
          ctx.beginPath();
          ctx.arc(ax, ay, 18 + prog * 28, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.stroke();
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 3 * (1 - prog) + 1;
          ctx.beginPath();
          ctx.arc(ax, ay, 18 + prog * 28, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.stroke();
        }
        if (shieldActive) {
          ctx.strokeStyle = pal.secondary;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px + player.w * 0.5, py + ph * 0.5, 34, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 10. Chuva Neon (1 path batch!) & Nevasca Neon (`world.snow`)
      if (world.rain) {
        ctx.strokeStyle = pal.accent;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < rainDrops.length; i++) {
          const r = rainDrops[i];
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(r.x - r.len * 0.25, r.y + r.len);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (world.snow) {
        ctx.fillStyle = "rgba(225, 248, 255, 0.78)";
        for (let i = 0; i < snowFlakes.length; i++) {
          const s = snowFlakes[i];
          ctx.fillRect(s.x | 0, s.y | 0, s.size, s.size);
        }
      }
      if (slowmoTimer > 0) {
        ctx.strokeStyle = "rgba(41, 242, 255, 0.45)";
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, W - 8, H - 8);
      }

      // 11. Partículas & Popups
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x | 0, p.y | 0, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      if (popups.length > 0) {
        ctx.font = "bold 13px 'Share Tech Mono', monospace";
        ctx.textAlign = "center";
        for (let i = 0; i < popups.length; i++) {
          const pp = popups[i];
          ctx.globalAlpha = Math.min(1, pp.life * 1.4);
          ctx.fillStyle = pp.color;
          ctx.fillText(pp.text, pp.x | 0, pp.y | 0);
        }
        ctx.globalAlpha = 1;
        ctx.textAlign = "left";
      }

      // 12. Barra de Tempo na Fase Puzzle
      if (phase === "puzzle" && running) {
        const pct = Math.max(0, Math.min(1, puzzleTimeLeft / 9.5));
        ctx.fillStyle = "rgba(0,0,0,0.68)";
        ctx.fillRect(190, 24, 420, 12);
        ctx.fillStyle = pct < 0.3 ? pal.hazard : pal.accent;
        ctx.fillRect(190, 24, (420 * pct) | 0, 12);
      }

      // 13. Banner de Transição
      if (bannerTimer > 0 && running) {
        ctx.globalAlpha = Math.min(1, bannerTimer * 1.6);
        ctx.fillStyle = "rgba(2, 10, 4, 0.88)";
        ctx.fillRect(40, 48, W - 80, 62);
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(40, 48, W - 80, 62);
        ctx.fillStyle = pal.accent;
        ctx.font = "bold 15px 'Share Tech Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(bannerTitle, W / 2, 74);
        ctx.fillStyle = pal.text;
        ctx.font = "12px 'Chakra Petch', sans-serif";
        ctx.fillText(bannerSub, W / 2, 96);
        ctx.textAlign = "left";
        ctx.globalAlpha = 1;
      }

      // 14. Scanlines pré-bakeadas (1 drawImage!) + Glitch opcional
      ctx.drawImage(scanlinesLayer, 0, 0);
      if (world.glitch && Math.random() < 0.1) {
        ctx.fillStyle = pal.accentSoft;
        ctx.fillRect(0, (Math.random() * H) | 0, W, 4);
      }

      ctx.restore();
    }

    function loop(ts) {
      if (!lastTime) lastTime = ts;
      const dt = Math.min(0.04, Math.max(0.001, (ts - lastTime) / 1000));
      lastTime = ts;
      update(dt);
      draw();
      rafId = requestAnimationFrame(loop);
    }

    // ========================================================================
    // EVENTOS (PC + CELULAR)
    // ========================================================================
    function onKeyDown(ev) {
      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        if (ev.key === "Escape") ev.target.blur();
        return;
      }
      if (ev.key === "Escape") { closeApp(); return; }

      const k = ev.key.toLowerCase();
      if (k === "r" && (running || gameOver)) { ev.preventDefault(); startNewRun(); return; }

      if (phase === "puzzle" && running) {
        if (ev.key === "ArrowLeft" || k === "a") { ev.preventDefault(); handlePuzzleInput("left"); return; }
        if (ev.key === "ArrowUp" || k === "w") { ev.preventDefault(); handlePuzzleInput("up"); return; }
        if (ev.key === "ArrowRight" || k === "d") { ev.preventDefault(); handlePuzzleInput("right"); return; }
        if (ev.key === " " || k === "e" || k === "x") { ev.preventDefault(); handlePuzzleInput("action"); return; }
      }

      if (ev.key === " " || ev.key === "ArrowUp" || k === "w") {
        ev.preventDefault();
        doJump();
      } else if (ev.key === "ArrowDown" || k === "s") {
        ev.preventDefault();
        doSlide(true);
      } else if (k === "e" || k === "x" || k === "k" || ev.key === "Enter") {
        if (!running && !gameOver) { ev.preventDefault(); startNewRun(); }
        else if (running) { ev.preventDefault(); doAttack(); }
      }
    }

    function onKeyUp(ev) {
      if (ev.key === "ArrowDown" || ev.key.toLowerCase() === "s") doSlide(false);
    }

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("resize", syncTabViews);
    window.addEventListener("orientationchange", syncTabViews);

    canvas.addEventListener("pointerdown", (ev) => {
      if (!running || phase === "puzzle") return;
      const rect = canvas.getBoundingClientRect();
      const relX = forcedLandscape
        ? (ev.clientY - rect.top) / Math.max(1, rect.height)
        : (ev.clientX - rect.left) / Math.max(1, rect.width);
      if (relX > 0.62) doAttack();
      else doJump();
    });

    document.getElementById("og-touch-jump")?.addEventListener("pointerdown", (e) => { e.preventDefault(); doJump(); });
    document.getElementById("og-touch-atk")?.addEventListener("pointerdown", (e) => { e.preventDefault(); doAttack(); });
    const btnSlide = document.getElementById("og-touch-slide");
    if (btnSlide) {
      btnSlide.addEventListener("pointerdown", (e) => { e.preventDefault(); doSlide(true); });
      btnSlide.addEventListener("pointerup", () => doSlide(false));
      btnSlide.addEventListener("pointercancel", () => doSlide(false));
    }

    backdrop.querySelectorAll("[data-pdir]").forEach((pb) => {
      pb.addEventListener("pointerdown", (e) => { e.preventDefault(); handlePuzzleInput(pb.getAttribute("data-pdir")); });
    });

    document.getElementById("og-btn-start")?.addEventListener("click", startNewRun);
    document.getElementById("og-btn-start-landscape")?.addEventListener("click", toggleHorizontalMode);
    document.getElementById("og-btn-restart")?.addEventListener("click", startNewRun);
    document.getElementById("og-btn-landscape")?.addEventListener("click", toggleHorizontalMode);
    document.getElementById("og-btn-save-guest-score")?.addEventListener("click", () => submitScoreToServer());
    document.getElementById("og-btn-open-mutate")?.addEventListener("click", () => {
      activeSideTab = "mutate";
      activeMobileTab = "mutate";
      syncTabViews();
      document.getElementById("og-mut-text")?.focus();
    });

    const soundBtn = document.getElementById("og-btn-sound");
    if (soundBtn) {
      soundBtn.addEventListener("click", () => { soundBtn.textContent = audio.toggleMute() ? "🔇" : "🔊"; });
    }
    const maxBtn = document.getElementById("og-btn-max");
    if (maxBtn && winEl) {
      maxBtn.addEventListener("click", () => { maxBtn.textContent = winEl.classList.toggle("is-maximized") ? "🗗" : "⛶"; });
    }

    function closeApp() {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", syncTabViews);
      window.removeEventListener("orientationchange", syncTabViews);
      try {
        if (window.screen && window.screen.orientation && typeof window.screen.orientation.unlock === "function") {
          window.screen.orientation.unlock();
        }
      } catch (_) {}
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      } catch (_) {}
      document.body.classList.remove("emr-og-open");
      window.dispatchEvent(new Event("emr:og-state"));
      document.body.style.overflow = prevOverflow || "";
      backdrop.remove();
      activeCleanup = null;
    }

    activeCleanup = closeApp;
    document.getElementById("og-btn-close")?.addEventListener("click", closeApp);
    backdrop.addEventListener("click", (ev) => { if (ev.target === backdrop) closeApp(); });

    fetchServerState();
    rafId = requestAnimationFrame(loop);
  }

  window.EmorphosisOfficialGame = {
    version: ENGINE_VER,
    open: openOfficialEmorphosisGame
  };
})();
