/* ==========================================================================
   EMORPHOSIS — Academia / Tutorial Detalhado do Criador de Jogos +
   Mural de Comentários, Devlog & Feedback com Filtro de Verificação Embutido
   ========================================================================== */
(function () {
  "use strict";

  const SESSION_KEY       = "emorphosis_user_session_v1";
  const ADMIN_STORAGE_KEY = "emorphosis_admin_token_v1";

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getApiUrl(rel) {
    const p = window.location.pathname || "";
    if (p.includes("/sonhos/") || p.includes("/usuarios/")) return "../" + rel;
    return rel;
  }

  function getLoggedSession() {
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

  // Pré-aviso rápido no cliente (a validação real e obrigatória roda no servidor PHP)
  function quickClientSafetyHint(rawText) {
    const norm = String(rawText || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[0]/g, "o")
      .replace(/[1!]/g, "i")
      .replace(/[3]/g, "e")
      .replace(/[4@]/g, "a")
      .replace(/[5$]/g, "s");

    if (/https?:\/\/|www\.|\.(exe|apk|bat|scr)\b/i.test(rawText)) {
      return "Links externos ou arquivos são enviados automaticamente para verificação antes de aparecerem.";
    }
    const sensitive = /\b(lixo|merda|bosta|idiota|imbecil|burro|otario|babaca|inutil|patetico|ridiculo|arrombado|fdp|vsf|vtnc|caralho|porra|puta|vagabundo|verme|fracassado|se mata|smt|kys|jogo horrivel|pior jogo|apaga isso|desiste disso|sem talento|vergonha alheia)\b/;
    if (sensitive.test(norm)) {
      return "Atenção: termos possivelmente ofensivos ou depreciativos serão retidos para verificação da moderação.";
    }
    return "";
  }

  // ==========================================================================
  // 1. CONTEÚDO COMPLETO DO TUTORIAL DETALHADO DE CRIAÇÃO DE JOGOS
  // ==========================================================================
  const TUTORIAL_GENRES = [
    {
      key: "parkour",
      icon: "🏃",
      name: "Parkour & Obstáculos",
      setup: "Câmera 2D Lateral · Gravidade Padrão · Velocidade Rápida · Pulo Duplo + Wall-Jump + Dash",
      summary: "Focado em fluxo de movimento vertical/horizontal, saltos milimétricos no ar e encadeamento de impulsos sem tocar no chão.",
      coreBlocks: "🏁 Spawn · 🧱 Paredes Verticais · ⏫ Trampolim · 💨 Bloco Fantasma · 🪝 Gancho Aéreo · 🔺 Espinhos",
      howToBuild: [
        "Crie um fosso de 🔺 Espinhos na base do mapa para exigir que o visitante atravesse pelo ar.",
        "Intercale 💨 Blocos Fantasmas (que somem após pisar) com ⏫ Trampolins e 🪝 Ganchos Aéreos para manter o jogador sempre em movimento.",
        "Suba colunas altas de 🧱 Bloco Sólido ou 🪜 Parede Escalável para o jogador usar Wall-Jump de uma parede para outra até o 🌀 Portal."
      ]
    },
    {
      key: "puzzle",
      icon: "🧩",
      name: "Puzzle & Enigma Lógico",
      setup: "Câmera Tela Fixa ou Topo · Velocidade Tática · Vitória por 💻 Terminal ou 🔑 Chaves",
      summary: "Transforma seu perfil em uma sala de escape cibernética com portas trancadas, caixas lógicas, canais de ativação e senhas escondidas.",
      coreBlocks: "📦 Caixa Empurrável · 🎛️ Botão/Alavanca · 🚪 Porta Codificada · 🔑 Chave · 💻 Terminal · 💬 Placa",
      howToBuild: [
        "Divida o mapa em salas fechadas por 🧱 Paredes e bloqueie a passagem com uma 🚪 Porta/Barreira.",
        "Clique em 🔧 Configurar Bloco na 🚪 Porta e escreva 'Canal #1' no campo de Canal; faça o mesmo em um 🎛️ Botão ou 🔑 Chave para conectá-los!",
        "Esconda dicas em 💬 Placas do Perfil (ex.: o ano da sua marca favorita) e cobre essa senha em um 💻 Terminal ('Senha: 2026')."
      ]
    },
    {
      key: "platformer",
      icon: "🕹️",
      name: "Plataforma 2D / Arcade",
      setup: "Câmera 2D Lateral · Gravidade Padrão · Velocidade Normal · Vitória por 🌀 Portal ou 💎 Coletar Tudo",
      summary: "Aventura clássica equilibrada em andares, com exploração, plataformas em movimento, checkpoints justos e segredos do seu perfil.",
      coreBlocks: "🧱 Pisos · ↔️ Plataforma Móvel · 🪜 Escada · 🚩 Checkpoint · 👕 Expositor Fit Lab · ⚙️ Drone",
      howToBuild: [
        "Construa 2 ou 3 andares conectados por 🪜 Escadas e ↔️ Plataformas Móveis (configure Movimento Horizontal ↔️ ou Vertical ↕️ no Inspetor).",
        "Posicione um 🚩 Checkpoint antes do trecho mais difícil para não frustrar visitantes casuais.",
        "Crie um caminho opcional no topo levando a um 👕 Expositor do Meu Fit Lab para exibir seu look autoral dentro da fase!"
      ]
    },
    {
      key: "stealth",
      icon: "🌀",
      name: "Labirinto & Stealth Cyber",
      setup: "Câmera Visão Superior (Top-Down) · Sem Gravidade (4 Direções) · Velocidade Tática · Vitória por 🔑 Chaves",
      summary: "Infiltração vista de cima: o visitante caminha em 4 direções por corredores escuros desviando de radares, lasers temporizados e sentinelas.",
      coreBlocks: "🧱 Corredores · ⚙️ Drone Sentinela · 👾 Inimigo Caçador · ⚡ Laser Pulsante · 🔑 Cartão · 🔀 Teleporte",
      howToBuild: [
        "Mude a Câmera para 'Visão Superior (Top-Down)' e Gravidade para 'Sem Gravidade' — o avatar passa a andar livremente em 360°/4 direções.",
        "Desenhe corredores estreitos com recuos laterais ('zonas seguras') para o jogador se esconder enquanto o ⚙️ Drone patrulha.",
        "Use ⚡ Barreiras Laser Pulsantes e exija coletar todas as 🔑 Chaves antes de liberar a extração no 🌀 Portal."
      ]
    },
    {
      key: "runner",
      icon: "⚡",
      name: "Speedrun / Runner Neon",
      setup: "Câmera 2D Lateral · Gravidade Baixa · Velocidade Frenética · ⏱️ Cronômetro Speedrun Ativo",
      summary: "Pista de altíssima velocidade focada em reflexo puro, esteiras de aceleração contínuas e disputa de menor tempo entre visitantes.",
      coreBlocks: "⚡ Esteira de Impulso · ⏫ Jump Pad · 🪝 Gancho · 💨 Bloco Fantasma · 🔫 Torreta · 🌀 Linha de Chegada",
      howToBuild: [
        "Ative o chip '⏱️ Cronômetro Speedrun' na Etapa 02 e escolha Grade 24×14 ou 28×16 para criar uma pista longa.",
        "Forre as retas com ⚡ Esteiras de Impulso seguidas de rampas com ⏫ Jump Pads para saltos gigantescos.",
        "Desenhe duas rotas: uma inferior segura (mais lenta) e uma rota aérea arriscada por 🪝 Ganchos que economiza segundos preciosos!"
      ]
    },
    {
      key: "arena",
      icon: "🗡️",
      name: "Arena & Sobrevivência",
      setup: "Câmera Tela Fixa · Velocidade Rápida · Vitória '💎 Coletar Todos os Itens do Perfil'",
      summary: "Combate de esquiva em sala fechada: o visitante nasce no centro cercado por caçadores, torretas e prensas enquanto coleta relíquias.",
      coreBlocks: "👾 Inimigo Caçador · 🔫 Torreta Laser · 🗜️ Prensa Esmagadora · ⚙️ Serras · ⏫ Trampolins · 👕 Itens",
      howToBuild: [
        "Feche as bordas da grade com 🧱 Paredes e coloque o 🏁 Spawn bem no centro da arena.",
        "Posicione 🔫 Torretas nos cantos (girando a Orientação em 90°/180°/270° no Inspetor) e 1 ou 2 👾 Inimigos Caçadores.",
        "Espalhe 🔑 Chaves ou 👕 Expositores nos quatro cantos com Condição de Vitória 'Coletar Todos os Itens'!"
      ]
    },
    {
      key: "tower_defense",
      icon: "🎯",
      name: "Defesa de Núcleo / Estratégia",
      setup: "Câmera Visão Superior ou Isométrica 2.5D · Velocidade Tática · Corredores de Contenção",
      summary: "Mapa tático em zigue-zague cheio de linhas de fogo cruzado, escudos codificados e zonas de bloqueio protegendo o núcleo.",
      coreBlocks: "🔫 Torretas em Série · ⚡ Portões Laser · 🚪 Escudos · 🎛️ Terminais Táticos · 🗜️ Prensas · 🌀 Núcleo",
      howToBuild: [
        "Crie um caminho sinuoso (estilo serpentina) com 🧱 Paredes obrigando quem invade a passar por corredores estreitos.",
        "Alinhe 🔫 Torretas Laser e ⚡ Barreiras Pulsantes cruzando os corredores e proteja o núcleo final com 🚪 Portas de Canal.",
        "Teste na perspectiva '📐 Isométrico 2.5D' para dar profundidade tática tridimensional ao mapa!"
      ]
    },
    {
      key: "rhythm",
      icon: "🎵",
      name: "Ritmo & Reflexo Glitch",
      setup: "Câmera Tela Fixa ou 2D · Gravidade Baixa · Blocos Temporizados / Piscantes",
      summary: "Fase coreografada onde pisos, lasers e portais ligam e desligam em compasso — exigindo leitura de tempo perfeita.",
      coreBlocks: "⚡ Lasers Pulsantes · 💨 Blocos Fantasmas · 🔀 Portais Sync · 🗜️ Prensas Rítmicas · ⚡ Beat Pads",
      howToBuild: [
        "Selecione plataformas e perigos com 🔧 Configurar Bloco e mude o Comportamento para 'Temporizado / Piscante'.",
        "Intercale ⚡ Esteiras ('Beat Pads') com 🔀 Portais de Teletransporte que jogam o visitante para o próximo compasso da fase.",
        "Evite poluir demais a tela: o segredo de um bom jogo de ritmo é o jogador enxergar claramente o padrão antes de pular!"
      ]
    }
  ];

  const COMPLEXITY_LAYERS = [
    {
      step: "NÍVEL 01",
      title: "A Tríade Obrigatória (Mapa Válido)",
      desc: "Todo jogo precisa de pelo menos 1 🏁 Ponto de Início (Spawn), pisos/paredes 🧱 para sustentar o jogador (se houver gravidade) e 1 🌀 Portal de Vitória. Olhe sempre a barra inferior do canvas: quando INÍCIO e PORTAL ficam verdes, o mapa está pronto para rodar."
    },
    {
      step: "NÍVEL 02",
      title: "Domínio de Escala, Câmera & Física",
      desc: "Antes de encher de blocos, combine Câmera + Gravidade: '2D Lateral + Gravidade Baixa' cria saltos lunares; 'Visão Superior + Sem Gravidade' transforma o jogo em labirinto 360°; 'Isométrico 2.5D' cria visual de maquete cyber. Aumente a grade para 24×14 ou 28×16 quando quiser fases longas com múltiplas salas."
    },
    {
      step: "NÍVEL 03",
      title: "Circuitos de Canais (Chaves, Alavancas & Portas)",
      desc: "Para criar jogos inteligentes de verdade: clique na ferramenta '🔧 Configurar Bloco', selecione uma 🔑 Chave ou 🎛️ Alavanca e digite 'Canal #1' no campo de Canal. Depois clique numa 🚪 Porta ou Barreira distante e digite o mesmo 'Canal #1'. Você pode criar Canal #1, Canal #2, Canal #3 na mesma fase!"
    },
    {
      step: "NÍVEL 04",
      title: "Enigmas Narrativos, Senhas & Teletransportes",
      desc: "Espalhe 💬 Placas pelo cenário contando algo sobre você ou escondendo números (ex.: 'Drop favorito: 04' e 'Ano: 26'). Coloque um 💻 Terminal de Senha configurado com 'Senha: 0426' bloqueando a sala secreta! Use também pares de 🔀 Portais de Teletransporte no mesmo canal para ligar salas isoladas."
    },
    {
      step: "NÍVEL 05",
      title: "Perigos Compostos, Rotação & Ritmo",
      desc: "Não coloque apenas espinhos parados: combine uma ↔️ Plataforma Móvel passando sob um ⚡ Laser Pulsante, ou gire 🔫 Torretas Laser em 90°/180°/270° no Inspetor para dispararem na horizontal ou do teto. Em fases grandes, adicione um 🚩 Checkpoint a cada 2 ou 3 desafios superados."
    },
    {
      step: "NÍVEL 06",
      title: "Restrição Criativa de Habilidades (Design Avançado)",
      desc: "Quer deixar um Puzzle ou Labirinto mais tenso? Desmarque '⏫ Pulo Duplo' e '💨 Dash Aéreo' na Etapa 02! Quando o jogador não pode voar por cima dos muros, cada 📦 Caixa Empurrável, 🪜 Escada e ⏫ Trampolim que você posiciona ganha importância máxima."
    },
    {
      step: "NÍVEL 07",
      title: "Assinatura Autoral & Recompensa de Fim de Jogo",
      desc: "Transforme o jogo na sua identidade: escolha '🧥 Usar o Manequim do Meu Fit Lab' como avatar, coloque 👕 Expositores do Fit Lab em salas secretas e defina uma Recompensa ao Zerar ('🔓 Revelar Mensagem / Link Secreto' do seu portfólio/Instagram ou '🏆 Mural de Vencedores')."
    }
  ];

  // ==========================================================================
  // 2. MONTAGEM DO TUTORIAL INTERATIVO NO ESTÚDIO (p3rf1l.html)
  // ==========================================================================
  function initGameStudioTutorial() {
    const mount = document.getElementById("pg-tutorial-academy-mount");
    if (!mount) return;

    let isExpanded = false;
    try {
      isExpanded = localStorage.getItem("emorph_pg_tutorial_open") === "1";
    } catch (_) {}

    mount.innerHTML = `
      <div class="game-studio-block pg-tutorial-academy" id="pg-tutorial-academy">
        <div class="pg-tutorial-banner">
          <div class="pg-tutorial-banner-info">
            <span class="game-step-pill">🎓 ACADEMIA DE GAME DESIGN · GUIA COMPLETO</span>
            <h3 class="game-block-title">Tutorial Detalhado: Como Criar, Escolher o Gênero &amp; Complexificar Seu Jogo</h3>
            <p class="game-block-sub">
              Aprenda passo a passo desde os 3 blocos básicos até circuitos de portas por canal, enigmas com senha, rotação de torretas, física 2D/Top-Down/2.5D e receitas prontas para todos os <strong>8 gêneros de jogo</strong>.
            </p>
          </div>
          <button type="button" class="btn-solid-green pg-tutorial-toggle-btn" id="btn-toggle-pg-tutorial" aria-expanded="${isExpanded ? "true" : "false"}">
            ${isExpanded ? "▴ RECOLHER TUTORIAL" : "📖 ABRIR TUTORIAL COMPLETO"}
          </button>
        </div>

        <div class="pg-tutorial-body" id="pg-tutorial-body" ${isExpanded ? "" : "hidden"}>
          <div class="pg-tutorial-tabs" role="tablist" aria-label="Módulos do Tutorial">
            <button type="button" class="pg-tut-tab active" data-tut-tab="quickstart" role="tab">01 · Primeiros Passos &amp; Ferramentas</button>
            <button type="button" class="pg-tut-tab" data-tut-tab="genres" role="tab">02 · Guia dos 8 Gêneros de Jogo</button>
            <button type="button" class="pg-tut-tab" data-tut-tab="complexity" role="tab">03 · 7 Níveis para Complexificar o Jogo</button>
            <button type="button" class="pg-tut-tab" data-tut-tab="blocks" role="tab">04 · Dicionário de Blocos &amp; Atalhos</button>
          </div>

          <!-- ABA 01: PRIMEIROS PASSOS & FERRAMENTAS -->
          <div class="pg-tut-panel" data-tut-panel="quickstart">
            <div class="pg-tut-grid-3">
              <div class="pg-tut-card">
                <span class="pg-tut-badge">PASSO 1 · BASE</span>
                <h4>Escolha Estilo, Câmera &amp; Molde</h4>
                <p>Selecione um dos 8 estilos na <strong>Etapa 01</strong> e clique em <strong>⚡ Carregar Molde do Estilo</strong> na Etapa 03 para começar com uma estrutura funcional pronta — ou limpe tudo para desenhar do zero.</p>
              </div>
              <div class="pg-tut-card">
                <span class="pg-tut-badge">PASSO 2 · DESENHO</span>
                <h4>Domine as 4 Ferramentas do Mapa</h4>
                <ul class="pg-tut-list">
                  <li><strong>✋ Posicionar / Arrastar:</strong> coloca 1 bloco por clique ou move blocos já colocados de lugar.</li>
                  <li><strong>✏️ Pintar em Série:</strong> segure e arraste pelo mapa para construir pisos, muros e corredores rápido.</li>
                  <li><strong>🔧 Configurar Bloco:</strong> abre o Inspetor à direita para definir canais, senhas, rotação e movimento.</li>
                  <li><strong>🗑️ Borracha:</strong> apaga células clicando ou arrastando.</li>
                </ul>
              </div>
              <div class="pg-tut-card">
                <span class="pg-tut-badge">PASSO 3 · VALIDAÇÃO</span>
                <h4>Teste em Tempo Real &amp; Publique</h4>
                <p>Confira na barra inferior do mapa se <strong>INÍCIO (SPAWN)</strong> e <strong>PORTAL FINAL</strong> estão marcados como <strong style="color:#39ff48;">OK</strong>. Clique em <strong>▶ TESTAR / JOGAR</strong> para jogar sua fase na hora e finalize em <strong>💾 SALVAR DESIGN</strong>.</p>
              </div>
            </div>
          </div>

          <!-- ABA 02: GUIA DOS 8 GÊNEROS -->
          <div class="pg-tut-panel" data-tut-panel="genres" hidden>
            <p class="pg-tut-intro">
              Cada gênero muda a sensação do seu perfil. Clique em <strong>Usar este Gênero no Estúdio</strong> em qualquer cartão abaixo para já selecionar o estilo e rolar até a configuração:
            </p>
            <div class="pg-tut-genres-grid">
              ${TUTORIAL_GENRES.map((g) => `
                <article class="pg-tut-genre-card">
                  <div class="pg-tut-genre-head">
                    <span class="pg-tut-genre-icon">${g.icon}</span>
                    <div>
                      <h4>${esc(g.name)}</h4>
                      <small>${esc(g.setup)}</small>
                    </div>
                  </div>
                  <p class="pg-tut-genre-desc">${esc(g.summary)}</p>
                  <div class="pg-tut-genre-blocks"><strong>Blocos-chave:</strong> ${esc(g.coreBlocks)}</div>
                  <ol class="pg-tut-steps-ol">
                    ${g.howToBuild.map((s) => `<li>${esc(s)}</li>`).join("")}
                  </ol>
                  <button type="button" class="sub-action-btn pg-tut-apply-genre-btn" data-apply-genre="${g.key}">
                    ⚡ Usar ${esc(g.name)} no Estúdio
                  </button>
                </article>
              `).join("")}
            </div>
          </div>

          <!-- ABA 03: 7 NÍVEIS PARA COMPLEXIFICAR -->
          <div class="pg-tut-panel" data-tut-panel="complexity" hidden>
            <p class="pg-tut-intro">
              Quer sair de uma fase simples em linha reta e criar um jogo memorável que desafia quem visita seu perfil? Siga esta escada de complexidade:
            </p>
            <div class="pg-tut-layers-list">
              ${COMPLEXITY_LAYERS.map((l) => `
                <div class="pg-tut-layer-item">
                  <span class="pg-tut-layer-num">${esc(l.step)}</span>
                  <div class="pg-tut-layer-content">
                    <h4>${esc(l.title)}</h4>
                    <p>${esc(l.desc)}</p>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>

          <!-- ABA 04: DICIONÁRIO DE BLOCOS & CONTROLES -->
          <div class="pg-tut-panel" data-tut-panel="blocks" hidden>
            <div class="pg-tut-grid-2">
              <div class="pg-tut-card">
                <span class="pg-tut-badge">COMO CONECTAR ELEMENTOS NO INSPETOR (🔧)</span>
                <ul class="pg-tut-list">
                  <li><strong>🔑 Chave / 🎛️ Alavanca + 🚪 Porta:</strong> escreva o mesmo identificador (ex.: <code>Canal #1</code>) no campo <em>Texto / Senha / Link de Canal</em> dos dois blocos.</li>
                  <li><strong>💻 Terminal de Senha:</strong> escreva <code>Senha: 1999</code> (ou qualquer código) no campo de nota do Terminal e dê pistas usando blocos <strong>💬 Placa / Arte do Perfil</strong>.</li>
                  <li><strong>🔀 Portais de Teletransporte:</strong> coloque dois portais com o mesmo canal (ex.: <code>Portal A</code>) para teletransportar o jogador de um canto a outro.</li>
                  <li><strong>↔️ Movimento &amp; Rotação:</strong> qualquer plataforma, serra ou torreta pode receber <em>Movimento Horizontal</em>, <em>Vertical</em>, <em>Temporizado</em> e rotação de <code>0° / 90° / 180° / 270°</code>.</li>
                </ul>
              </div>
              <div class="pg-tut-card">
                <span class="pg-tut-badge">CONTROLES DO JOGADOR NA PARTIDA</span>
                <ul class="pg-tut-list">
                  <li><strong>WASD ou Setas:</strong> movimentação lateral (em 2D) ou em 4 direções (em Visão Superior / Isométrico 2.5D).</li>
                  <li><strong>Espaço / W / ↑:</strong> pulo, pulo duplo e Wall-Jump ao encostar em paredes.</li>
                  <li><strong>Shift:</strong> Dash Aéreo rápido para cruzar grandes vãos ou escapar de perigos.</li>
                  <li><strong>E / Espaço (perto de terminais ou placas):</strong> interage com 💻 Terminais de Senha e lê 💬 Placas do Perfil.</li>
                  <li><strong>Tecla F / Botão 📱 Horizontal:</strong> tela cheia no PC ou modo paisagem dedicado no celular!</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const toggleBtn = document.getElementById("btn-toggle-pg-tutorial");
    const headerQuickBtn = document.getElementById("btn-open-pg-tutorial-top");
    const bodyEl = document.getElementById("pg-tutorial-body");

    function setTutorialOpen(open, scrollToIt) {
      isExpanded = Boolean(open);
      if (bodyEl) bodyEl.hidden = !isExpanded;
      if (toggleBtn) {
        toggleBtn.setAttribute("aria-expanded", isExpanded ? "true" : "false");
        toggleBtn.textContent = isExpanded ? "▴ RECOLHER TUTORIAL" : "📖 ABRIR TUTORIAL COMPLETO";
      }
      try {
        localStorage.setItem("emorph_pg_tutorial_open", isExpanded ? "1" : "0");
      } catch (_) {}
      if (scrollToIt && mount) {
        mount.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => setTutorialOpen(!isExpanded, false));
    }
    if (headerQuickBtn) {
      headerQuickBtn.addEventListener("click", () => setTutorialOpen(true, true));
    }

    mount.querySelectorAll(".pg-tut-tab").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        const target = tabBtn.getAttribute("data-tut-tab");
        mount.querySelectorAll(".pg-tut-tab").forEach((b) => b.classList.toggle("active", b === tabBtn));
        mount.querySelectorAll(".pg-tut-panel").forEach((p) => {
          p.hidden = p.getAttribute("data-tut-panel") !== target;
        });
      });
    });

    mount.querySelectorAll(".pg-tut-apply-genre-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const g = btn.getAttribute("data-apply-genre");
        if (g && typeof window.emorphosisSelectGameGenre === "function") {
          window.emorphosisSelectGameGenre(g);
        }
        const genreGrid = document.getElementById("pg-genre-grid");
        if (genreGrid) {
          genreGrid.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    });
  }

  // ==========================================================================
  // 3. WIDGET REUTILIZÁVEL DE COMENTÁRIOS, DEVLOG & MODERAÇÃO DE JOGO
  // ==========================================================================
  const TAG_META = {
    dev_note:   { label: "👑 NOTA DO CRIADOR", cls: "is-dev-note" },
    feedback:   { label: "💬 FEEDBACK",        cls: "is-feedback" },
    suggestion: { label: "💡 IDEIA / SUGESTÃO", cls: "is-suggestion" },
    praise:     { label: "🔥 ELOGIO",          cls: "is-praise" },
    bug:        { label: "🐛 AJUSTE / BUG",    cls: "is-bug" }
  };

  async function mountGameCommentsWidget(container, opts) {
    if (!container) return;
    const ownerKey  = String((opts && opts.ownerKey) || "").trim() || "global_showcase";
    const ownerName = String((opts && opts.ownerName) || "Criador").trim();
    const gameTitle = String((opts && opts.gameTitle) || "Jogo do Perfil").trim();
    const isOwnProfilePage = Boolean(opts && opts.isOwnProfilePage);

    const session = getLoggedSession();
    const adminToken = getAdminToken();
    const isCreator = Boolean(
      session &&
      (isOwnProfilePage ||
        (session.id && session.id.toLowerCase() === ownerKey.toLowerCase()) ||
        (session.email && session.email.toLowerCase() === ownerKey.toLowerCase()) ||
        (session.username && session.username.toLowerCase() === ownerKey.toLowerCase()))
    );

    let selectedRating = 0;

    container.innerHTML = `
      <div class="pg-comments-hub">
        <div class="pg-comments-head">
          <div>
            <span class="section-kicker">🛡️ CHAT COM FILTRO DE RESPEITO EMBUTIDO · FEEDBACK &amp; NOTAS DO AUTOR</span>
            <h3 class="pg-comments-title">💬 Mural do Jogo &amp; Feedback da Comunidade</h3>
            <p class="pg-comments-sub">
              ${
                isCreator
                  ? "Conte para os visitantes sobre a ideia, lore ou desafios do seu jogo e responda aos feedbacks recebidos."
                  : `Jogou o mapa de <strong>${esc(ownerName)}</strong>? Deixe sua avaliação construtiva, ideia de melhoria ou mensagem!`
              }
            </p>
          </div>
          <div class="pg-comments-stats" id="pgc-stats-${esc(ownerKey)}">
            <span class="sub-selected-counter" data-role="count-pill">Carregando...</span>
            <span class="pg-rating-summary-pill" data-role="rating-pill" hidden></span>
            <button type="button" class="admin-mode-toggle-btn" data-role="mod-unlock-btn" title="Desbloquear fila de verificação (Moderador)">🛡️</button>
          </div>
        </div>

        <!-- Painel de Verificação / Moderação (visível apenas para Admin / Dono quando há itens retidos ou modo admin ativo) -->
        <div class="pg-mod-queue-box" data-role="mod-queue-box" hidden></div>

        <!-- Formulário de Novo Comentário / Nota do Criador -->
        <form class="pg-comment-form" data-role="comment-form" autocomplete="off">
          <div class="pg-comment-form-top">
            ${
              session
                ? `<div class="pg-commenting-as">
                     <span>Comentando como</span>
                     <strong>${esc(session.name || session.username || session.email)}</strong>
                     ${isCreator ? '<span class="pg-creator-chip">👑 CRIADOR DO JOGO</span>' : '<span class="pg-verified-chip">✓ MEMBRO</span>'}
                   </div>`
                : `<div class="pg-guest-name-wrap">
                     <label class="custom-field-label">Seu nome ou @apelido:</label>
                     <input type="text" name="guest_name" class="radar-input pg-guest-input" placeholder="Ex: @seuhandle ou nome" maxlength="36" required />
                   </div>`
            }

            <div class="pg-comment-type-wrap">
              <label class="custom-field-label">Tipo de mensagem:</label>
              <select name="tag" class="radar-input custom-select pg-tag-select">
                ${isCreator ? '<option value="dev_note">👑 Nota Oficial sobre Meu Jogo (Devlog)</option>' : ""}
                <option value="feedback" ${!isCreator ? "selected" : ""}>💬 Feedback Geral</option>
                <option value="praise">🔥 Elogio / Curti a Fase</option>
                <option value="suggestion">💡 Sugestão de Design / Ideia</option>
                <option value="bug">🐛 Relatar Trecho Difícil / Bug</option>
              </select>
            </div>

            ${
              !isCreator
                ? `<div class="pg-star-picker-wrap">
                     <label class="custom-field-label">Nota (opcional):</label>
                     <div class="pg-star-picker" data-role="star-picker" role="radiogroup" aria-label="Avaliar jogo de 1 a 5 estrelas">
                       ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="pg-star-btn" data-star="${n}" aria-label="${n} estrelas">★</button>`).join("")}
                     </div>
                   </div>`
                : `<label class="game-ability-chip pg-pin-note-chip">
                     <input type="checkbox" name="pin_note" checked />
                     <span>📌 Fixar nota no topo do meu jogo</span>
                   </label>`
            }
          </div>

          <textarea
            name="text"
            rows="3"
            maxlength="800"
            required
            class="radar-input pg-comment-textarea"
            placeholder="${
              isCreator
                ? "Fale sobre seu jogo: qual foi sua inspiração, dicas secretas para passar de fase ou qual feedback você quer receber..."
                : "Escreva seu feedback construtivo sobre o mapa, mecânicas, dificuldade ou ideias para o criador..."
            }"
          ></textarea>

          <div class="pg-comment-form-foot">
            <span class="pg-filter-shield-note" data-role="safety-hint">
              🛡️ Filtro automático ativo: comentários ofensivos, depreciativos ou nocivos são retidos para verificação.
            </span>
            <button type="submit" class="btn-solid-green pg-submit-comment-btn" data-role="submit-btn">
              ${isCreator ? "📢 PUBLICAR NO MURAL DO JOGO" : "💬 ENVIAR FEEDBACK"}
            </button>
          </div>
          <p class="form-feedback" data-role="form-feedback" aria-live="polite"></p>
        </form>

        <!-- Lista de Comentários -->
        <div class="pg-comments-list" data-role="comments-list"></div>
      </div>
    `;

    const countPill    = container.querySelector('[data-role="count-pill"]');
    const ratingPill   = container.querySelector('[data-role="rating-pill"]');
    const modUnlockBtn = container.querySelector('[data-role="mod-unlock-btn"]');
    const modQueueBox  = container.querySelector('[data-role="mod-queue-box"]');
    const formEl       = container.querySelector('[data-role="comment-form"]');
    const textareaEl   = formEl.querySelector('textarea[name="text"]');
    const safetyHintEl = formEl.querySelector('[data-role="safety-hint"]');
    const feedbackEl   = formEl.querySelector('[data-role="form-feedback"]');
    const submitBtn    = formEl.querySelector('[data-role="submit-btn"]');
    const listEl       = container.querySelector('[data-role="comments-list"]');
    const starPicker   = container.querySelector('[data-role="star-picker"]');

    if (starPicker) {
      starPicker.querySelectorAll(".pg-star-btn").forEach((sBtn) => {
        sBtn.addEventListener("click", () => {
          const val = Number(sBtn.getAttribute("data-star")) || 0;
          selectedRating = selectedRating === val ? 0 : val;
          starPicker.querySelectorAll(".pg-star-btn").forEach((b) => {
            b.classList.toggle("active", Number(b.getAttribute("data-star")) <= selectedRating);
          });
        });
      });
    }

    if (textareaEl && safetyHintEl) {
      textareaEl.addEventListener("input", () => {
        const warn = quickClientSafetyHint(textareaEl.value);
        if (warn) {
          safetyHintEl.textContent = "⚠️ " + warn;
          safetyHintEl.classList.add("is-warn");
        } else {
          safetyHintEl.textContent = "🛡️ Filtro automático ativo: comentários ofensivos, depreciativos ou nocivos são retidos para verificação.";
          safetyHintEl.classList.remove("is-warn");
        }
      });
    }

    if (modUnlockBtn) {
      modUnlockBtn.addEventListener("click", async () => {
        const curTok = getAdminToken();
        if (curTok) {
          if (confirm("Deseja sair do Modo Moderador neste navegador?")) {
            localStorage.removeItem(ADMIN_STORAGE_KEY);
            await refreshComments();
          }
          return;
        }
        const entered = prompt("Chave de Moderador / Admin (para revisar comentários retidos pelo filtro):");
        if (!entered) return;
        try {
          const res = await fetch(getApiUrl("api/delete_calendar_drop.php"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "verify", admin_token: entered.trim() })
          });
          const j = await res.json();
          if (res.ok && j && j.ok && j.token_hash) {
            localStorage.setItem(ADMIN_STORAGE_KEY, j.token_hash);
            await refreshComments();
          } else {
            alert("Chave de moderador inválida.");
          }
        } catch (_) {}
      });
    }

    async function refreshComments() {
      const curSession = getLoggedSession();
      const curAdmin   = getAdminToken();
      const qs = new URLSearchParams({
        owner_key: ownerKey,
        t: String(Date.now())
      });
      if (curSession && curSession.email && curSession.token) {
        qs.set("viewer_email", curSession.email);
        qs.set("viewer_token", curSession.token);
      }
      if (curAdmin) {
        qs.set("admin_token", curAdmin);
      }

      try {
        const res = await fetch(getApiUrl("api/game_comments.php?") + qs.toString());
        const data = await res.json();
        if (!res.ok || !data || !data.ok) return;

        if (countPill) {
          countPill.textContent = `${data.count || 0} comentário(s)`;
        }
        if (ratingPill) {
          if (data.avg_rating && data.ratings_count > 0) {
            ratingPill.hidden = false;
            ratingPill.textContent = `★ ${data.avg_rating} (${data.ratings_count})`;
          } else {
            ratingPill.hidden = true;
          }
        }
        if (modUnlockBtn) {
          modUnlockBtn.classList.toggle("active", Boolean(data.is_moderator));
          modUnlockBtn.textContent = data.is_moderator
            ? `🛡️ MOD (${data.pending_count || 0})`
            : "🛡️";
        }

        // Renderiza Fila de Verificação para Moderadores
        if (modQueueBox) {
          if (data.is_moderator && Array.isArray(data.moderation_queue) && data.moderation_queue.length > 0) {
            modQueueBox.hidden = false;
            modQueueBox.innerHTML = `
              <div class="pg-mod-queue-head">
                <strong>🛡️ FILA DE VERIFICAÇÃO (${data.moderation_queue.length} COMENTÁRIO(S) RETIDO(S) PELO FILTRO)</strong>
                <small>Estes comentários estão ocultos do público até sua decisão.</small>
              </div>
              <div class="pg-mod-queue-items">
                ${data.moderation_queue.map((mc) => `
                  <div class="pg-mod-item" data-mod-id="${esc(mc.id)}">
                    <div class="pg-mod-item-meta">
                      <strong>${esc(mc.author_name)}</strong>
                      ${mc.author_username ? `<span>@${esc(mc.author_username)}</span>` : ""}
                      <span>em <em>${esc(mc.game_title || mc.owner_key)}</em> · ${esc(mc.created_br || "")}</span>
                      <span class="pg-mod-reason-pill">Motivo: ${esc((mc.flag_reasons || []).join(", ") || "Revisão preventiva")}</span>
                    </div>
                    <p class="pg-mod-item-text">${esc(mc.text)}</p>
                    <div class="pg-mod-item-actions">
                      <button type="button" class="btn-solid-sm pg-mod-act-btn" data-decision="approve" data-cid="${esc(mc.id)}">✓ APROVAR &amp; PUBLICAR</button>
                      <button type="button" class="reset-quiz-btn pg-mod-act-btn" data-decision="reject" data-cid="${esc(mc.id)}">✕ RECUSAR / EXCLUIR</button>
                    </div>
                  </div>
                `).join("")}
              </div>
            `;

            modQueueBox.querySelectorAll(".pg-mod-act-btn").forEach((btn) => {
              btn.addEventListener("click", async () => {
                const cid = btn.getAttribute("data-cid");
                const decision = btn.getAttribute("data-decision");
                btn.disabled = true;
                try {
                  await fetch(getApiUrl("api/game_comments.php"), {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "moderate",
                      comment_id: cid,
                      decision: decision,
                      viewer_email: curSession ? curSession.email : "",
                      viewer_token: curSession ? curSession.token : "",
                      admin_token: curAdmin
                    })
                  });
                  await refreshComments();
                } catch (_) {
                  btn.disabled = false;
                }
              });
            });
          } else if (data.is_moderator) {
            modQueueBox.hidden = false;
            modQueueBox.innerHTML = `<div class="pg-mod-queue-empty">🛡️ Modo Verificação Ativo — Nenhum comentário pendente na fila de moderação no momento.</div>`;
          } else {
            modQueueBox.hidden = true;
            modQueueBox.innerHTML = "";
          }
        }

        // Renderiza Lista de Comentários Visíveis
        const items = Array.isArray(data.comments) ? data.comments : [];
        if (items.length === 0) {
          listEl.innerHTML = `
            <div class="pg-comments-empty">
              Ainda não há comentários neste jogo. ${
                isCreator
                  ? "Publique a primeira Nota do Criador contando sobre o seu mapa!"
                  : "Jogue a fase acima e seja o primeiro a deixar um feedback construtivo!"
              }
            </div>
          `;
          return;
        }

        listEl.innerHTML = items.map((c) => {
          const tMeta = TAG_META[c.tag] || TAG_META.feedback;
          const starsHtml = c.rating > 0
            ? `<span class="pg-comment-stars" aria-label="${c.rating} de 5 estrelas">${"★".repeat(c.rating)}${"☆".repeat(5 - c.rating)}</span>`
            : "";
          const canDelete = Boolean(
            data.is_moderator ||
            isCreator ||
            (curSession && c.author_id && curSession.id === c.author_id)
          );
          const replies = Array.isArray(c.replies) ? c.replies : [];

          return `
            <article class="pg-comment-card ${tMeta.cls} ${c.is_pinned_note ? "is-pinned" : ""} ${c.is_own_pending ? "is-pending" : ""}">
              <div class="pg-comment-card-head">
                <div class="pg-comment-author">
                  ${
                    c.author_picture
                      ? `<img src="${esc(c.author_picture)}" alt="" class="pg-comment-avatar" loading="lazy" />`
                      : `<span class="pg-comment-avatar-fallback">${esc((c.author_name || "U").charAt(0).toUpperCase())}</span>`
                  }
                  <div>
                    <div class="pg-comment-author-line">
                      <strong>${esc(c.author_name)}</strong>
                      ${c.author_username ? `<span class="pg-comment-handle">@${esc(c.author_username)}</span>` : ""}
                      ${c.is_creator ? '<span class="pg-creator-chip">👑 AUTOR</span>' : ""}
                      <span class="pg-comment-tag-pill">${tMeta.label}</span>
                      ${c.is_pinned_note ? '<span class="pg-pinned-pill">📌 FIXADO</span>' : ""}
                      ${c.is_own_pending ? '<span class="pg-pending-pill">🛡️ EM VERIFICAÇÃO PELA MODERAÇÃO</span>' : ""}
                    </div>
                    <span class="pg-comment-date">${esc(c.created_br || "")} ${starsHtml}</span>
                  </div>
                </div>
                <div class="pg-comment-card-btns">
                  ${!c.is_own_pending ? `<button type="button" class="pg-mini-link-btn" data-reply-toggle="${esc(c.id)}">↩ Responder</button>` : ""}
                  ${canDelete ? `<button type="button" class="pg-mini-del-btn" data-del-cid="${esc(c.id)}" title="Excluir comentário">✕</button>` : ""}
                </div>
              </div>

              <p class="pg-comment-body">${esc(c.text).replace(/\n/g, "<br/>")}</p>

              ${
                replies.length > 0
                  ? `<div class="pg-replies-list">
                       ${replies.map((r) => `
                         <div class="pg-reply-item ${r.is_own_pending ? "is-pending" : ""}">
                           <div class="pg-reply-meta">
                             <strong>${esc(r.author_name)}</strong>
                             ${r.author_username ? `<span>@${esc(r.author_username)}</span>` : ""}
                             ${r.is_creator ? '<span class="pg-creator-chip">👑 AUTOR</span>' : ""}
                             <span>· ${esc(r.created_br || "")}</span>
                             ${r.is_own_pending ? '<span class="pg-pending-pill">🛡️ EM VERIFICAÇÃO</span>' : ""}
                           </div>
                           <p>${esc(r.text).replace(/\n/g, "<br/>")}</p>
                         </div>
                       `).join("")}
                     </div>`
                  : ""
              }

              <form class="pg-reply-form" data-reply-form="${esc(c.id)}" hidden>
                ${
                  !curSession
                    ? `<input type="text" name="guest_name" class="radar-input pg-guest-input" placeholder="Seu nome" maxlength="36" required />`
                    : ""
                }
                <input type="text" name="text" class="radar-input" placeholder="Escreva uma resposta respeitosa..." maxlength="500" required />
                <button type="submit" class="btn-solid-sm">ENVIAR ↵</button>
              </form>
            </article>
          `;
        }).join("");

        listEl.querySelectorAll("[data-reply-toggle]").forEach((rBtn) => {
          rBtn.addEventListener("click", () => {
            const cid = rBtn.getAttribute("data-reply-toggle");
            const rForm = listEl.querySelector(`[data-reply-form="${cid}"]`);
            if (rForm) {
              rForm.hidden = !rForm.hidden;
              if (!rForm.hidden) {
                const inp = rForm.querySelector('input[name="text"]');
                if (inp) inp.focus();
              }
            }
          });
        });

        listEl.querySelectorAll(".pg-reply-form").forEach((rForm) => {
          rForm.addEventListener("submit", async (ev) => {
            ev.preventDefault();
            const cid = rForm.getAttribute("data-reply-form");
            const fd = new FormData(rForm);
            const txt = String(fd.get("text") || "").trim();
            if (!txt) return;
            const sBtn = rForm.querySelector('button[type="submit"]');
            if (sBtn) sBtn.disabled = true;
            try {
              const sNow = getLoggedSession();
              const res = await fetch(getApiUrl("api/game_comments.php"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "reply",
                  parent_id: cid,
                  owner_key: ownerKey,
                  text: txt,
                  guest_name: String(fd.get("guest_name") || ""),
                  author_email: sNow ? sNow.email : "",
                  author_token: sNow ? sNow.token : "",
                  author_name: sNow ? sNow.name : "",
                  author_username: sNow ? sNow.username : "",
                  author_picture: sNow ? sNow.picture : ""
                })
              });
              const rJson = await res.json();
              if (rJson && rJson.flagged && feedbackEl) {
                feedbackEl.textContent = rJson.message;
                feedbackEl.className = "form-feedback warn";
              }
              await refreshComments();
            } catch (_) {}
            if (sBtn) sBtn.disabled = false;
          });
        });

        listEl.querySelectorAll("[data-del-cid]").forEach((dBtn) => {
          dBtn.addEventListener("click", async () => {
            const cid = dBtn.getAttribute("data-del-cid");
            if (!cid || !confirm("Deseja excluir este comentário?")) return;
            dBtn.disabled = true;
            try {
              const sNow = getLoggedSession();
              await fetch(getApiUrl("api/game_comments.php"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "delete",
                  comment_id: cid,
                  viewer_email: sNow ? sNow.email : "",
                  viewer_token: sNow ? sNow.token : "",
                  admin_token: getAdminToken()
                })
              });
              await refreshComments();
            } catch (_) {
              dBtn.disabled = false;
            }
          });
        });
      } catch (_) {}
    }

    formEl.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(formEl);
      const txt = String(fd.get("text") || "").trim();
      if (txt.length < 2) return;

      if (submitBtn) submitBtn.disabled = true;
      if (feedbackEl) {
        feedbackEl.textContent = "Verificando e enviando comentário...";
        feedbackEl.className = "form-feedback";
      }

      try {
        const sNow = getLoggedSession();
        const liveTitleEl = document.getElementById("pg-published-title");
        const resolvedTitle = (isOwnProfilePage && liveTitleEl && liveTitleEl.textContent.trim())
          ? liveTitleEl.textContent.trim()
          : gameTitle;

        const res = await fetch(getApiUrl("api/game_comments.php"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "post",
            owner_key: ownerKey,
            owner_name: ownerName,
            game_title: resolvedTitle,
            tag: String(fd.get("tag") || (isCreator ? "dev_note" : "feedback")),
            pin_note: Boolean(fd.get("pin_note")),
            rating: selectedRating,
            text: txt,
            guest_name: String(fd.get("guest_name") || ""),
            author_email: sNow ? sNow.email : "",
            author_token: sNow ? sNow.token : "",
            author_name: sNow ? sNow.name : "",
            author_username: sNow ? sNow.username : "",
            author_picture: sNow ? sNow.picture : ""
          })
        });
        const json = await res.json();
        if (res.ok && json && json.ok) {
          textareaEl.value = "";
          selectedRating = 0;
          if (starPicker) {
            starPicker.querySelectorAll(".pg-star-btn").forEach((b) => b.classList.remove("active"));
          }
          if (safetyHintEl) {
            safetyHintEl.textContent = "🛡️ Filtro automático ativo: comentários ofensivos, depreciativos ou nocivos são retidos para verificação.";
            safetyHintEl.classList.remove("is-warn");
          }
          if (feedbackEl) {
            feedbackEl.textContent = json.message || "Comentário enviado!";
            feedbackEl.className = json.flagged ? "form-feedback warn" : "form-feedback ok";
          }
          await refreshComments();
        } else {
          if (feedbackEl) {
            feedbackEl.textContent = (json && json.error) || "Não foi possível enviar o comentário agora.";
            feedbackEl.className = "form-feedback err";
          }
        }
      } catch (_) {
        if (feedbackEl) {
          feedbackEl.textContent = "Erro de conexão ao enviar comentário.";
          feedbackEl.className = "form-feedback err";
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    await refreshComments();
  }

  // Modal rápido de comentários aberto direto de dentro do Player de Jogo
  function openGameCommentsModal(ownerKey, ownerName, gameTitle) {
    let modal = document.getElementById("emr-game-comments-modal");
    if (modal) modal.remove();
    modal = document.createElement("div");
    modal.id = "emr-game-comments-modal";
    modal.className = "emr-public-profile-backdrop";
    modal.style.zIndex = "10050";
    modal.innerHTML = `
      <div class="emr-public-profile-dialog glass-box pg-comments-modal-dialog" role="dialog" aria-modal="true" aria-label="Comentários e Feedback do Jogo">
        <div class="pg-comments-modal-topbar">
          <strong>🕹️ ${esc(gameTitle || "Jogo do Perfil")} · por ${esc(ownerName || "Membro")}</strong>
          <button type="button" class="perfil-banner-edit-btn" id="pg-comments-modal-close">✕ FECHAR</button>
        </div>
        <div id="pg-comments-modal-mount"></div>
      </div>
    `;
    modal.addEventListener("click", (e) => {
      if (e.target === modal || e.target.id === "pg-comments-modal-close") {
        modal.remove();
      }
    });
    document.body.appendChild(modal);
    const mount = modal.querySelector("#pg-comments-modal-mount");
    mountGameCommentsWidget(mount, {
      ownerKey: ownerKey || "global_showcase",
      ownerName: ownerName || "Membro",
      gameTitle: gameTitle || "Jogo do Perfil",
      isOwnProfilePage: false
    });
  }

  function initOwnProfileCommentsSection() {
    const mount = document.getElementById("pg-own-game-comments-mount");
    if (!mount) return;

    const session = getLoggedSession();
    const ownerKey = (session && (session.id || session.email || session.username))
      ? (session.id || session.email || session.username)
      : "showcase_profile_demo";
    const ownerName = (session && (session.name || session.username)) || "Meu Perfil";
    const titleEl = document.getElementById("pg-published-title");
    const gameTitle = (titleEl && titleEl.textContent.trim()) || "Meu Jogo Autoral";

    mountGameCommentsWidget(mount, {
      ownerKey,
      ownerName,
      gameTitle,
      isOwnProfilePage: Boolean(session)
    });
  }

  function boot() {
    initGameStudioTutorial();
    initOwnProfileCommentsSection();
    const scrollBtn = document.getElementById("btn-scroll-game-comments");
    if (scrollBtn && !scrollBtn.dataset.boundScroll) {
      scrollBtn.dataset.boundScroll = "1";
      scrollBtn.addEventListener("click", () => {
        const sec = document.getElementById("secao-comentarios-jogo");
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  // Recarrega mural quando o usuário faz login/logout na página de perfil
  window.addEventListener("storage", (e) => {
    if (e.key === SESSION_KEY) {
      initOwnProfileCommentsSection();
    }
  });

  window.EmorphosisGameHub = {
    mountGameCommentsWidget,
    openGameCommentsModal,
    refreshOwnProfileComments: initOwnProfileCommentsSection
  };
})();
