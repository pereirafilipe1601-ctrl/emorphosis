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

  if (window.EmorphosisOfficialGame) return;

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
    { value: "auto",            label: "✨ Detectar automaticamente pelo meu texto" },
    { value: "building_text",   label: "🏢 Escrever no Prédio dos Fundos" },
    { value: "sky_text",        label: "🌆 Colocar Letreiro Neon no Céu" },
    { value: "wall_art",        label: "🧱 Pintar Pichação nos Muros da Rua" },
    { value: "road_text",       label: "🛣️ Pintar Stencil no Asfalto" },
    { value: "rain_on",         label: "🌧️ + Adicionar Chuva Ácida Neon" },
    { value: "rain_off",        label: "🌙 - Tirar Chuva (Céu Limpo)" },
    { value: "lightning_on",    label: "🌩️ + Adicionar Relâmpagos no Céu" },
    { value: "fog_on",          label: "🌫️ + Adicionar Neblina de Beco" },
    { value: "fog_off",         label: "✨ - Dissipar Neblina" },
    { value: "big_moon_on",     label: "🌕 + Ativar Lua Gigante Neon" },
    { value: "glitch_on",       label: "📺 + Ativar Pulso CRT / Glitch" },
    { value: "glitch_off",      label: "🧼 - Desativar Glitch CRT" },
    { value: "theme_punk",      label: "💜 Paleta Punk Magenta" },
    { value: "theme_blood",     label: "❤️ Paleta Alerta Revolta" },
    { value: "theme_cyan",      label: "🩵 Paleta Ciano Cyber" },
    { value: "theme_amber",     label: "🧡 Paleta Âmbar Noturno" },
    { value: "theme_noir",      label: "🤍 Paleta Noir Underground" },
    { value: "theme_matrix",    label: "🟢 Paleta Emorphosis Matrix" },
    { value: "gravity_low",     label: "🪐 Gravidade Lunar (Pulos Altos)" },
    { value: "gravity_normal",  label: "⚓ Restaurar Gravidade Padrão" },
    { value: "speed_turbo",     label: "⚡ Ritmo Turbo / Adrenalina" },
    { value: "speed_chill",     label: "🎧 Ritmo Noturno / Chill" },
    { value: "enemies_more",     label: "🚨 + Mais Sentinelas / Desafio" },
    { value: "enemies_less",     label: "🕊️ - Menos Sentinelas / Rua Livre" },
    { value: "enemies_stronger", label: "💀 + Deixar Inimigos Mais Fortes" },
    { value: "enemies_normal",   label: "🔰 - Restaurar Força dos Inimigos" },
    { value: "boss_on",          label: "👑 + Adicionar Boss Especial" },
    { value: "boss_off",         label: "🏳️ - Remover Boss Especial" },
    { value: "power_wave",       label: "⚡ + Novo Poder: Onda de Energia" },
    { value: "power_shield",     label: "🛡️ + Novo Poder: Escudo Neon" },
    { value: "power_dash",       label: "🪽 + Novo Poder: Pulo Triplo & Dash" },
    { value: "power_magnet",     label: "🧲 + Novo Poder: Ímã de Loot" },
    { value: "power_clear",      label: "🚫 - Remover Poderes Extras" },
    { value: "road_gaps_on",     label: "🕳️ + Remover Pedaços da Estrada" },
    { value: "road_gaps_off",    label: "🛣️ - Restaurar Estrada Completa" },
    { value: "buildings_more",   label: "🏙️ + Mais Prédios no Fundo" },
    { value: "buildings_normal", label: "🏘️ - Prédios Padrão no Fundo" },
    { value: "loot_more",        label: "🎨 + Mais Sprays & Retalhos 1of1" },
    { value: "companion_crow",   label: "🐦‍⬛ + Corvo Neon Aliado" },
    { value: "companion_drone",  label: "🛸 + Mini Drone Aliado" }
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
        palette: "matrix",
        gravity: "normal",
        speed: "normal",
        enemy_density: "normal",
        enemy_strength: "normal",
        boss_enabled: false,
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
                Escreva <strong>qualquer comando criativo</strong> (desde que ético e respeitoso)! Exemplos:
                <em>"deixar inimigos mais fortes"</em>, <em>"adicionar boss especial"</em>, <em>"adicionar novo poder de escudo"</em>,
                <em>"remover pedaços da estrada"</em>, <em>"adicionar mais prédios no fundo"</em> ou <em>"escrever no céu: A CENA VIVE"</em>.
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
                <textarea id="og-mut-text" class="radar-input" rows="2" maxlength="260" required placeholder='Ex: adicionar boss especial e mais prédios no fundo'></textarea>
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

        // Janelas sutis (pré-baked!)
        fctx.fillStyle = pal.accentSoft;
        for (let wy = by + 16; wy < GROUND_Y - 75; wy += 20) {
          for (let wx = b.x + 10; wx < b.x + b.w - 16; wx += 18) {
            if ((idx * 11 + wy + wx) % 3 === 0) {
              fctx.fillRect(wx, wy, 7, 9);
            }
          }
        }
        fctx.restore();

        // Contorno neon sutil do topo do prédio
        fctx.strokeStyle = pal.accentSoft;
        fctx.lineWidth = 1.2;
        fctx.strokeRect(b.x + 0.5, by + 0.5, b.w - 1, b.h);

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
              await fetch(getApiUrl("api/official_game.php"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "delete_chat",
                  mutation_id: mid,
                  author_email: sNow ? sNow.email : "",
                  author_token: sNow ? sNow.token : "",
                  admin_token: getAdminToken()
                })
              }).catch(() => {});
              fetchServerState();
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
              await fetch(getApiUrl("api/official_game.php"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "moderate",
                  mutation_id: mb.getAttribute("data-og-mid"),
                  decision: mb.getAttribute("data-og-mod"),
                  author_email: sNow ? sNow.email : "",
                  author_token: sNow ? sNow.token : "",
                  admin_token: getAdminToken()
                })
              }).catch(() => {});
              fetchServerState();
            });
          });
        } else {
          modBox.hidden = true;
        }
      }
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
      try {
        const res = await fetch(getApiUrl("api/official_game.php?" + params.toString()), { cache: "no-store" });
        const data = await res.json();
        if (data && data.ok) {
          serverState = data;
          renderServerStateUI();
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
        const res = await fetch(getApiUrl("api/official_game.php"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
    let bossDefeatedInSector = false;
    let spawnGapTimer = 2.2;
    let shieldActive = false;
    let shieldRechargeTimer = 0;
    let particles = [];
    let popups = [];
    const rainDrops = [];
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
          ? `👑 BOSS SETOR 0${sector} · HP ${Math.max(0, boss.hp)}/${boss.maxHp}`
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
      bossDefeatedInSector = false;
      spawnGapTimer = 2.2;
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
        boss: "💡 Aprendizado: Contra o Boss Especial, pule os pulsos de energia e ataque com ⚡ GOLPE ou pisoteie na cabeça!",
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
      boss = null;
      bossBolts = [];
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
      const bossMaxHp = (strong ? 10 : 7) + Math.min(sector, 4);
      boss = {
        x: W + 64,
        y: GROUND_Y,
        w: 64,
        h: 96,
        hp: bossMaxHp,
        maxHp: bossMaxHp,
        state: "approach",
        timer: 0,
        boltTimer: 1.5,
        vx: 110 * getSpeedMult()
      };
      audio.phaseShift();
      triggerBannerToast("👑 BOSS ESPECIAL DETECTADO!", "ARQUITETO CINZA apareceu — use ⚡ GOLPE, Poderes ou pule sobre ele!");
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

    function damageBoss(dmg, sourceLabel) {
      if (!boss) return;
      boss.hp -= dmg;
      hitstopTimer = 0.045;
      shakeTimer = 0.14;
      shakeMag = 7;
      spawnBurst(boss.x + boss.w / 2, boss.y - boss.h / 2, getPal().secondary, 16);
      if (boss.hp <= 0) {
        const bx = boss.x, by = boss.y;
        boss = null;
        bossBolts = [];
        bossDefeatedInSector = true;
        statHits++;
        bumpCombo();
        if (hearts < 3) hearts++;
        addScore(500, bx, by - 60, sourceLabel || "👑 BOSS DERROTADO!");
        audio.victorySector();
        vibrate([30, 30, 50]);
        updateHud();
        enterPuzzlePhase();
      } else {
        addPopup(boss.x + 12, boss.y - boss.h - 14, `👑 -${dmg} HP`, getPal().warn);
        audio.telegraph();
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

      if (hasPower("wave") && projectiles.length < 4) {
        projectiles.push({
          x: player.x + 36,
          y: player.y - (player.sliding ? 18 : 34),
          w: 28,
          h: 16,
          vx: 560
        });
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
        damageBoss(1, "👑 BOSS DERROTADO!");
      }

      for (let i = enemies.length - 1; i >= 0; i--) {
        const en = enemies[i];
        if (en.x + en.w >= atkLeft && en.x <= atkRight) {
          en.hp--;
          hitstopTimer = 0.04;
          shakeTimer = 0.13;
          shakeMag = 6;
          en.x += 28;
          spawnBurst(en.x + en.w / 2, en.y - en.h / 2, getPal().secondary, 14);
          if (en.hp <= 0) {
            const strongBonus = en.strong ? 190 : 130;
            enemies.splice(i, 1);
            combatKillsDone++;
            statHits++;
            bumpCombo();
            addScore(strongBonus, en.x, en.y - 45, en.strong ? "💀 SENTINELA FORTE!" : "⚡ PADRÃO QUEBRADO!");
            audio.enemyDown();
            vibrate(20);
            updateHud();
            if (combatKillsDone >= combatKillsNeeded) {
              finishCombatOrBoss();
              break;
            }
          }
        }
      }
    }

    // ========================================================================
    // UPDATE (FÍSICA FLUIDA)
    // ========================================================================
    function update(dt) {
      const pal = getPal();
      const world = serverState.world || {};
      const spdMult = getSpeedMult();
      const targetScroll = (phase === "combat" ? 115 : phase === "puzzle" ? 72 : 345) * spdMult;
      smoothScroll += (targetScroll - smoothScroll) * Math.min(1, dt * 6);

      compAnim += dt * 7;
      if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
      if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
      if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
      if (lightningFlash > 0) lightningFlash = Math.max(0, lightningFlash - dt * 3.5);
      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) combo = 1;
      }

      if (world.lightning) {
        lightningCd -= dt;
        if (lightningCd <= 0) {
          lightningFlash = 1;
          lightningBoltX = 120 + Math.random() * 560;
          lightningCd = 3.8 + Math.random() * 4.5;
        }
      }

      if (hitstopTimer > 0) {
        hitstopTimer -= dt;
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
        pp.life -= dt;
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

      // Projéteis de Energia (Poder: Onda de Energia)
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
            addScore(65, o.x, o.y - 24, "💥 ONDA!");
            spawnBurst(o.x + o.w / 2, o.y - o.h / 2, pal.accent, 12);
            hitProj = true;
            break;
          }
        }
        if (!hitProj) {
          for (let ei = enemies.length - 1; ei >= 0; ei--) {
            const en = enemies[ei];
            if (pr.x + pr.w >= en.x && pr.x <= en.x + en.w) {
              en.hp--;
              spawnBurst(en.x + en.w / 2, en.y - en.h / 2, pal.secondary, 12);
              hitProj = true;
              if (en.hp <= 0) {
                const strongBonus = en.strong ? 190 : 130;
                enemies.splice(ei, 1);
                combatKillsDone++;
                statHits++;
                bumpCombo();
                addScore(strongBonus, en.x, en.y - 45, "⚡ ONDA NEON!");
                audio.enemyDown();
                if (combatKillsDone >= combatKillsNeeded) finishCombatOrSpawnBoss();
              }
              break;
            }
          }
        }
        if (!hitProj && boss && pr.x + pr.w >= boss.x && pr.x <= boss.x + boss.w) {
          hitProj = true;
          damageBoss(1, "👑 BOSS DERROTADO!");
        }
        if (hitProj || pr.x > W + 40) projectiles.splice(pi, 1);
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
            state: "approach", timer: 0, vx: (strongEn ? 195 : 155) * spdMult
          });
          spawnEnemyTimer = 1.45;
        }

        for (let i = enemies.length - 1; i >= 0; i--) {
          const en = enemies[i];
          if (en.state === "approach") {
            en.x -= en.vx * dt;
            if (en.x < player.x + 220) { en.state = "telegraph"; en.timer = en.strong ? 0.46 : 0.58; audio.telegraph(); }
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
                combatKillsDone++;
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
                if (combatKillsDone >= combatKillsNeeded) { finishCombatOrBoss(); break; }
              }
            } else {
              en.x += 90;
              en.state = "approach";
              hurtPlayer("enemy");
            }
          }
        }

        // Boss Especial AI
        if (boss) {
          if (boss.state === "approach") {
            boss.x -= boss.vx * dt;
            if (boss.x <= W - 180) { boss.x = W - 180; boss.state = "patrol"; boss.timer = 2.1; }
          } else if (boss.state === "patrol") {
            boss.boltTimer -= dt;
            if (boss.boltTimer <= 0) {
              boss.boltTimer = 1.65;
              bossBolts.push({ x: boss.x - 10, y: GROUND_Y - 26, w: 18, h: 14, vx: 340 * spdMult });
              audio.telegraph();
            }
            boss.timer -= dt;
            if (boss.timer <= 0) { boss.state = "telegraph"; boss.timer = 0.72; audio.telegraph(); }
          } else if (boss.state === "telegraph") {
            boss.timer -= dt;
            if (boss.timer <= 0) { boss.state = "charge"; boss.timer = 1.05; }
          } else if (boss.state === "charge") {
            boss.x -= 410 * spdMult * dt;
            boss.timer -= dt;
            if (boss.x < 70 || boss.timer <= 0) { boss.state = "retreat"; }
          } else if (boss.state === "retreat") {
            boss.x += 280 * spdMult * dt;
            if (boss.x >= W - 180) { boss.x = W - 180; boss.state = "patrol"; boss.timer = 2.0; }
          }

          if (boss) {
            const bx = boss.x, by = boss.y - boss.h;
            if (pBox.x < bx + boss.w - 6 && pBox.x + pBox.w > bx + 6 && pBox.y < by + boss.h - 6 && pBox.y + pBox.h > by + 6) {
              if (player.vy > 80 && pBox.y + pBox.h < by + 32) {
                player.vy = -530;
                player.jumpsLeft = hasPower("dash") ? 2 : 1;
                damageBoss(2, "👑 BOSS DERROTADO!");
              } else {
                boss.x = Math.min(W - 120, boss.x + 80);
                hurtPlayer("boss");
              }
            }
          }

          for (let bi = bossBolts.length - 1; bi >= 0; bi--) {
            const bb = bossBolts[bi];
            bb.x -= bb.vx * dt;
            if (pBox.x < bb.x + bb.w && pBox.x + pBox.w > bb.x && pBox.y < bb.y && pBox.y + pBox.h > bb.y - bb.h) {
              bossBolts.splice(bi, 1);
              hurtPlayer("boss");
              continue;
            }
            if (bb.x < -30) bossBolts.splice(bi, 1);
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

      // 3. Muros da Rua + Textura Bold Topographic + `wall_tags` (2 drawImages!)
      const nx = -scrollNear;
      ctx.drawImage(nearLayer, nx, GROUND_Y - 130);
      ctx.drawImage(nearLayer, nx + W, GROUND_Y - 130);

      // Neblina leve de beco (sem criar gradiente por frame!)
      if (world.fog) {
        ctx.fillStyle = pal.accentTint;
        ctx.fillRect(0, GROUND_Y - 42, W, 42);
      }

      // 4. Asfalto com Grade Oficial (1 drawImage + faixas + `road_tags` + Fendas!)
      ctx.drawImage(roadLayer, 0, GROUND_Y);
      ctx.fillStyle = pal.accentSoft;
      for (let x = -roadOffset; x < W + 64; x += 64) {
        ctx.fillRect(x, GROUND_Y + 26, 32, 4);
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
        ctx.fillStyle = en.state === "telegraph" ? "#5a4b14" : (en.strong ? "#2a1420" : "#2e3238");
        ctx.fillRect(ex, ey, en.w, en.h);
        ctx.strokeStyle = en.state === "telegraph" ? pal.warn : (en.strong ? pal.secondary : pal.hazard);
        ctx.lineWidth = en.strong ? 3 : 2.5;
        ctx.strokeRect(ex, ey, en.w, en.h);
        if (en.strong) {
          ctx.fillStyle = pal.warn;
          ctx.fillRect(ex + 2, ey - 5, 7, 5);
          ctx.fillRect(ex + en.w - 9, ey - 5, 7, 5);
        }
        ctx.fillStyle = en.state === "telegraph" ? pal.warn : pal.hazard;
        ctx.fillRect(ex + 5, ey + 11, 16, 7);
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

      // 7B. Boss Especial & Pulsos do Boss
      if (boss) {
        const bx = boss.x, by = boss.y - boss.h;
        ctx.fillStyle = boss.state === "telegraph" ? "#5a3210" : "#1f0c18";
        ctx.fillRect(bx, by, boss.w, boss.h);
        ctx.strokeStyle = boss.state === "telegraph" ? pal.warn : pal.hazard;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(bx, by, boss.w, boss.h);
        ctx.fillStyle = pal.warn;
        ctx.fillRect(bx + 8, by + 16, 20, 10);
        ctx.fillRect(bx + 36, by + 16, 20, 10);
        ctx.fillStyle = pal.hazard;
        ctx.fillRect(bx + 10, by - 9, 10, 9);
        ctx.fillRect(bx + boss.w - 20, by - 9, 10, 9);
        ctx.font = "bold 11px 'Share Tech Mono', monospace";
        ctx.fillStyle = pal.warn;
        ctx.fillText("👑 BOSS", bx + 6, by - 14);
        // Barra de vida do Boss no topo do canvas
        ctx.fillStyle = "rgba(0,0,0,0.78)";
        ctx.fillRect(W * 0.5 - 150, 14, 300, 18);
        ctx.fillStyle = pal.hazard;
        ctx.fillRect(W * 0.5 - 148, 16, 296 * Math.max(0, boss.hp / boss.maxHp), 14);
        ctx.strokeStyle = pal.warn;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(W * 0.5 - 150, 14, 300, 18);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 10px 'Share Tech Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(`ARQUITETO CINZA · HP ${boss.hp}/${boss.maxHp}`, W * 0.5, 27);
        ctx.textAlign = "left";
      }
      for (let bi = 0; bi < bossBolts.length; bi++) {
        const bb = bossBolts[bi];
        ctx.fillStyle = pal.hazard;
        ctx.fillRect(bb.x, bb.y - bb.h, bb.w, bb.h);
        ctx.fillStyle = pal.warn;
        ctx.fillRect(bb.x + 3, bb.y - bb.h + 3, bb.w - 6, bb.h - 6);
      }

      // 7C. Projéteis de Onda de Energia (Poder)
      for (let pi = 0; pi < projectiles.length; pi++) {
        const pr = projectiles[pi];
        ctx.fillStyle = pal.accentSoft;
        ctx.fillRect(pr.x - 4, pr.y - pr.h / 2 - 3, pr.w + 8, pr.h + 6);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(pr.x, pr.y - pr.h / 2, pr.w, pr.h);
      }

      // 8. Companheiro Aliado (Corvo Neon ou Mini Drone via Chat Mutante!)
      if (world.companion === "crow" || world.companion === "drone") {
        const cx = player.x - 36;
        const cy = player.y - 68 + Math.sin(compAnim) * 6;
        if (world.companion === "crow") {
          const wing = Math.sin(compAnim * 2.2) * 7;
          ctx.fillStyle = "#0e1114";
          ctx.fillRect(cx, cy, 16, 9);
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx + 2, cy + 4);
          ctx.lineTo(cx - 8, cy - 3 + wing);
          ctx.moveTo(cx + 12, cy + 4);
          ctx.lineTo(cx + 22, cy - 3 - wing);
          ctx.stroke();
          ctx.fillStyle = pal.accent;
          ctx.fillRect(cx + 12, cy + 2, 3, 3);
        } else {
          ctx.fillStyle = "#16241a";
          ctx.fillRect(cx, cy, 18, 12);
          ctx.strokeStyle = pal.secondary;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx, cy, 18, 12);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(cx + 10, cy + 4, 6, 4);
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

      // 10. Chuva Neon (1 path batch!)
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
    open: openOfficialEmorphosisGame
  };
})();
