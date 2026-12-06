# DEVLOG — Emorphosis (`emorphosis.com.br`)

Registro cronológico de alterações, decisões técnicas e contexto de negócio do projeto.
Mantido separado do [GEMINI.md](./GEMINI.md) para respeitar o limite de `24.000` bytes dos arquivos de regra do Antigravity sem perder a memória histórica da equipe.

> **Como registrar novas entradas:** adicione sempre **no topo** (logo abaixo desta seção), mantendo a ordem cronológica inversa. Inclua **Data**, **Responsável**, **O que mudou** e **Contexto / Porquê** (sem nunca registrar senhas, tokens, e-mails pessoais ou dados de `.env`).

---

## [2026-12-05] — Novo Manifesto na Aba S0BR3 (União & Comunidade) + Localizações da Equipe
**Responsável:** Equipe Emorphosis (+ Antigravity)
**Arquivos principais:** `s0br3.html`, `assets/js/i18n.js`, `assets/css/style.css`, `assets/js/pwa.js`, `sw.js`

### O que mudou
- Reescrito o manifesto da aba `S0BR3` (PT e EN em `s0br3.html` e `assets/js/i18n.js`) destacando a filosofia de **ajudar o próximo**, **juntar todas as pessoas em um só lugar**, **união do projeto** e **fortalecimento da comunidade independente**.
- Adicionada a seção **NOSSA FILOSOFIA — Por Que Existimos** com 3 cards em grade responsiva (`.sobre-pillars-grid` / `.sobre-pillar-card` em `assets/css/style.css`): `01 // Ajudar o Próximo`, `02 // Juntar Todos em Um Só Lugar` e `03 // União Que Move a Comunidade`.
- Adicionadas as localizações na equipe: **`lipesanst` (`Curitiba · PR`)** e **`C6ut6` (`Minas Gerais · MG`)**, além de introdução coletiva para a equipe e limpeza dos links de topo para `/`.
- Atualizados cache-busting (`20261205j`) e `sw.js` (`emorphosis-pwa-v22`).

### Contexto / Porquê
- Refletir com autenticidade na página `S0BR3` o propósito humano e comunitário da Emorphosis e completar as cidades de origem de todos os integrantes do núcleo.

---

## [2026-12-05] — Motor de Metamorfose V5 no Chat Mutante (Aliados de Combate, 4 Bosses com Mecânicas Únicas e Cenário Dinâmico)
**Responsável:** Equipe Emorphosis (+ Antigravity)
**Arquivos principais:** `api/official_game.php`, `assets/js/official-game.js`, `assets/js/auth-user.js`, `scripts/build_marcas.py`, `sw.js`, `index.html`, `m4rcas.html`

### O que mudou
- **Companheiros Aliados com Combate Real (`assets/js/official-game.js` + `api/official_game.php`):**
  - `companion_crow` (**🐦‍⬛ Corvo Aliado**): máquina de estados ativa (`orbit → dive → return`) que mergulha em rasante destruindo sentinelas e barreiras, causando dano (inclusive perfurando escudo) no Boss e coletando itens aéreos.
  - `companion_drone` (**🛸 Drone Aliado**): mira com feixe laser, dispara rajadas de plasma em inimigos/barreiras/boss e **intercepta projéteis inimigos** no ar.
  - `companion_hound` (**🐺 Lobo/Fera de Rua Aliado**): corre no asfalto, salta fendas automaticamente e dá investidas rasgando inimigos e barreiras terrestres.
- **4 Arquétipos de Boss com Mecânicas Únicas + Sistema Global de ⚡ PARRY:**
  - `boss_on` (**👑 Arquiteto Cinza**): **Escudo de Frequência** (quebrado com stomp ou refletindo o orbe dourado com `⚡ GOLPE` para 2x dano atordoado) + ondas sísmicas rasteiras + reativação na Fase 2.
  - `boss_inferno` (**🔥👑 Colosso Infernal**): bolas de fogo parabólicas que criam **poças de lava** no asfalto + chuva de meteoros telegrafada na Fase 2.
  - `boss_glitch` (**👾👑 Vírus Glitch**): **teleporte** entre faixas + **clones holográficos** (acertar o núcleo real estilhaça os clones e atordoa o Boss).
  - `boss_titan` (**🤖👑 Mecha Titan**): **canhão laser de tela inteira** alternando faixa ALTA (`↓ SLIDE`) e BAIXA (`↑ PULO`) + drones de escolta.
- **Mutações Reais de Cenário & Novos Poderes:**
  - `buildings_fire_on` (**🔥 Prédios em Chamas**): labaredas animadas em 3 camadas nos telhados e janelas dos prédios dos fundos sincronizadas ao parallax, clarão quente, fumaça ascendente e brasas no céu (sem sequestrar a paleta para vermelho).
  - Novos efeitos de mundo: `road_fire_on` (fogo/lava no asfalto), `meteors_on` (chuva de meteoros com aviso vermelho), `snow_on` (nevasca + telhados nevados), `helicopters_on` (helicópteros com holofotes volumétricos), `aurora_on` (aurora cyber) e `quake_on` (terremotos).
  - Novos poderes: `power_fire` (chamas com dano contínuo 🔥), `power_lightning` (raio em cadeia ⚡) e `power_slowmo` (Crono-Reflexo / bullet time ⏱️).
  - Parser V5 (`parsed_v5`) com descrição automática das mecânicas na **2ª Revisão Técnica** e correção do bug `finishCombatOrSpawnBoss()` → `finishCombatOrBoss()`.
- **Auto-atualização de cache em tempo real no Chat Mutante (`20261205g`–`20261205i`):**
  - Corrigida condição de corrida em `assets/js/main.js` (que executava antes da tag `<script src="assets/js/auth-user.js">` e injetava o `auth-user.js?v=20261203t` em cache de 7 dias, carregando o `official-game.js` antigo de 03/12); agora aguarda `DOMContentLoaded`.
  - Corrigido cache de CDN/PWA: `/sw.js` registrado com `?v=20261205i` + `updateViaCache: "none"` em `assets/js/pwa.js`, `.htaccess` aplicando `no-cache, no-store, must-revalidate` em **todos os `.js`**, `sw.js` (`emorphosis-pwa-v21`) em **Network-First** para `.js`/`.css` + listener `FLUSH_GAME_CACHE`, e todas as tags `<script src="assets/js/...">` de todos os HTMLs unificadas em `?v=20261205i`.
  - Ao enviar, moderar ou excluir qualquer mutação, `api/official_game.php` devolve `world` + `engine_ver` na própria resposta e `official-game.js` limpa o cache do navegador/SW (`flushClientCachesAndSw()`), aplica `data.world` instantaneamente no canvas, faz hot-reload automático do motor se houver versão mais nova e força `&_t=Date.now()` nos `GET` de estado.

### Contexto / Porquê
- Transformar os pedidos do Chat Mutante de ajustes puramente cosméticos em mudanças profundas de jogabilidade, combate e ambientação viva para tornar as partidas muito mais divertidas e recompensadoras.

---

## [2026-12-05] — Busca por Peças Integrada em M4RCAS + Auditoria Ao Vivo de `garments_catalog.json`
**Responsável:** Equipe Emorphosis (+ Antigravity)
**Arquivos principais:** `database/garments_catalog.json`, `scripts/build_marcas.py`, `assets/js/marcas-app.js`, `assets/js/i18n.js`, `assets/css/style.css`, `m4rcas.html`, `assets/data/marcas.json`, `database/marcas.json`, `sw.js`

### O que mudou
- **Removida a barra separada de botões de filtro por peça (`#garment-filter-wrap` / `.garment-pill`)** de `m4rcas.html`, deixando a página mais limpa e integrando a busca por peça diretamente na barra principal (`#brand-search`).
- **Busca inteligente por marca, `@instagram` ou peça específica (`assets/js/marcas-app.js` + `scripts/build_marcas.py`):**
  - Normalização de acentos e plurais PT/EN (ex.: `calça`, `calca`, `calças`, `saia`, `saias`, `boné`, `bone`, `bota`, `corset`, `calça cargo`, `jaqueta`, `moletom`, `bolsa`, `anel`, `colar`, `cinto`, `jorts`).
  - Substituídos aliases genéricos por expansão 1-para-1 de peças verificadas (`PIECE_SYNONYMS` + campo `garment_pieces` no JSON), evitando vazamentos (ex.: buscar `corset` retorna apenas marcas com corset real; buscar `anel` não retorna marcas que só têm chaveiro).
  - Adicionado feedback discreto `#search-match-hint` abaixo da barra de busca com contagem em tempo real e botão `Limpar` (PT/EN via `assets/js/i18n.js`).
- **Auditoria ao vivo de estoque em `database/garments_catalog.json`:**
  - Re-escaneamento de todas as 149 marcas com verificação de disponibilidade real em loja (`36` Shopify `/products.json` com `available: true`, `5` WooCommerce `/wp-json/wc/store/v1/products` com `is_in_stock`, `50` lojas HTML/Nuvemshop filtrando cards `esgotado`/`sold out`, e `24` marcas com amostras concretas estritamente reclassificadas; zeradas suposições sem amostra).
  - Corrigidos falsos positivos de classificação por nome de estampa/modelo (ex.: `"PUFFER" RING` → acessório; `CAMISETA REGULAR "VEST"` → camiseta; `BONÉ TRUCKER "DOUBLE CHAIN"` → boné; `TRUCKER TYP0 JACKET` / `TOE CAP` na Pace; `boxy tee bone love` na Down; `Camiseta Full metal jacket` na SV Archive; `Tnis Hi Top` na Vilela; `CAMISETA MOCHILA OBAMA` na Madenlatados) e removidos itens esgotados/inexistentes (como `borra`, `cetti`, `hardjeanssanto`, `stacci` de `saia`).
- Incrementado `ASSET_VER` para `20261205d` e Service Worker (`sw.js`) para `emorphosis-pwa-v17`.

### Contexto / Porquê
- Melhorar a usabilidade e precisão da aba `M4RCAS` permitindo pesquisar diretamente qualquer peça específica na barra de busca principal sem poluição visual e com base em estoque auditado.

---

## [2026-11-26] — Merge 3-Way Hostinger + Local (144 Marcas, 12 Estados, C0MUN1DAD3 & Colab New Cult Destroy)
**Responsável:** Filipe (+ Antigravity)
**Arquivos principais:** `c0mun1dad3.html`, `newcultdestroy.html`, `api/mailer.php`, `assets/css/style.css`, `assets/js/main.js`, `assets/js/i18n.js`, `assets/data/brazil_states_shapes.json`, `assets/audio/`, `assets/fonts/`, `assets/img/colab/`, `assets/img/comunidade/`, `assets/img/marcas/`, `database/marcas.txt`, `database/brand_prices.json`, `database/brand_locations.json`, `scripts/build_marcas.py`, `scripts/deploy_ftp.py`, `m4rcas.html`, `index.html`, `c4l3ndar10.html`, `s0br3.html`, `marca.html`

### O que mudou
- Sincronizadas e mescladas integralmente as alterações feitas em produção na Hostinger (que ainda não estavam no Git) com a nossa expansão local de marcas:
  - **Novas páginas e assets da Hostinger trazidos ao repositório:** `c0mun1dad3.html` (`C0MUN1DAD3` + áudios `assets/audio/`, fontes `assets/fonts/` e acervo `assets/img/comunidade/`), `newcultdestroy.html` (Colab Emorphosis × New Cult Destroy + `assets/img/colab/` + link de topo em `index.html`), `api/mailer.php`, estilos em `assets/css/style.css` e link `C0MUN1DAD3` no `<nav>` de todas as páginas (incluindo o template em `scripts/build_marcas.py`).
  - **Catálogo unificado para 144 marcas em 12 estados (`CE` e `PE` adicionados ao mapa H0M3):**
    - Incorporadas as 3 marcas exclusivas da Hostinger: `Armura` (Recife - PE), `New Cult Destroy` (São Paulo - SP) e `Atelier Outlier` (Fortaleza - CE).
    - Nas 10 marcas em comum, combinamos o melhor dado verificado de cada lado: localizações exatas da Hostinger (`Cachoeirinha - RS` para Bobe Studios, `Contagem - MG` para ByEller, `Rio de Janeiro - RJ` para Treco Studio, `Brasília - DF` para Unselfish Lover), preços nacionais da Hostinger para `Grama` (`R$ 48–3.958`) e `Studio Lacerda` (`studio-lacerda.com.br`, `R$ 270–755`), mantendo nossa auditoria de preços mais completa para `ByEller` (`loja.menu/byeller`, `R$ 75–330`), `Fantasia Celeste` (`R$ 102,60–1.597,90`) e `Stacci` (`R$ 28–540`), além das nossas 10 logos `300×300`/`192×192` revisadas (incluindo `trecostudio.jpg` invertida em fundo preto e `stlacerda.jpg` cursiva limpa) alinhadas aos slugs ativos (`bobe`, `stlacerda`).
  - Atualizados `assets/js/main.js` (`12 ESTADOS`, posicionamento mobile e fallback seguro sem cidade), `assets/js/i18n.js` (`144` marcas / `114` mapeadas / `30` Drop/Sob Consulta), `ASSET_VER` (`20261126g`) e skip de `.m4a`/`.ttf`/`.otf` em `scripts/deploy_ftp.py`.

### Contexto / Porquê
- Evitar sobrescrever em um deploy FTPS as páginas novas (`C0MUN1DAD3`, `newcultdestroy.html`), estados (`CE`/`PE`) e marcas enviadas diretamente para a Hostinger pelo outro desenvolvedor, consolidando uma única fonte de verdade reproduzível via Git e `build_marcas.py`.

---

## [2026-11-19] — Expansão do Catálogo M4RCAS para 141 Marcas (+10 Novas Marcas via Notion)
**Responsável:** Filipe (+ Antigravity)
**Arquivos principais:** `database/marcas.txt`, `database/brand_prices.json`, `database/brand_locations.json`, `assets/data/brazil_states_shapes.json`, `scripts/build_marcas.py`, `assets/js/main.js`, `assets/js/i18n.js`, `assets/img/marcas/`, `m4rcas.html`, `assets/data/marcas.json`, `database/marcas.json`, `s0br3.html`

### O que mudou
- Estruturada fila inline **`Fila de Cadastro — Novas Marcas`** no Notion dentro da tarefa `Adicionar Marcas` (`Dev Task Tracker`) com fórmulas automáticas de completude/média e 4 views (Planilha, Pendentes, Kanban e Conferência de Logos).
- Adicionadas **10 novas marcas** ao catálogo (131 → **141 marcas**, sendo **111** com média mapeada e **30** em `Drop / Sob Consulta`):
  - **Com preços auditados (8):** `Bobe Studios` (RS), `ByEller` (MG), `Fantasia Celeste` (São Paulo - SP), `Grama` (Curitiba - PR), `Martins` (São Paulo - SP), `Stacci` (Uberaba - MG), `Studio Lacerda` (São Paulo - SP) e `Unselfish Lover` (SP).
  - **Drop / Sob Consulta (2):** `Theybs` (Belo Horizonte - MG) e `Treco Studio` (RJ).
- Convertidas e padronizadas as 10 logos em `.jpg` `1:1` em `assets/img/marcas/` (incluindo versão invertida em alto contraste sobre fundo preto para `trecostudio.jpg`), atualizados os contadores e cidades de `assets/data/brazil_states_shapes.json` (incluindo `Uberaba - MG`), ajustado `assets/js/main.js` para exibir limpo marcas cadastradas apenas com UF (sem cidade), sincronizados contadores PT/EN em `assets/js/i18n.js` / `s0br3.html`, incrementado `ASSET_VER` para `20261119a` e validado em preview local (`M4RCAS`, `H0M3`, `marca.html`) antes do deploy em produção.

### Contexto / Porquê
- Expandir a curadoria nacional do diretório `M4RCAS` e do mapa interativo `H0M3` mantendo a auditoria de preços, localização e compatibilidade visual/cache-busting do site.

---

## [2026-11-19] — Capa Oficial do Site (`home-bg.png`) Aplicada no Notion
**Responsável:** Filipe (+ Antigravity)
**Arquivos principais:** `docs/notion_assets/notion-cover.png`, `DEVLOG.md`

### O que mudou
- Substituída a capa anterior em `docs/notion_assets/notion-cover.png` pela arte oficial de fundo do site (`assets/img/home-bg.png`), enquadrada em canvas `#000000` de `1800×600` (faixa central `753×340`) para evitar corte no cabeçalho horizontal do Notion.

### Contexto / Porquê
- Utilizar diretamente a arte real da página inicial (`H0M3`) no Notion em vez de uma variação gerada.

---

## [2026-11-19] — Capa do Calendário (`calendar-bg.png`) na Raiz e Todas as Subáreas do Notion
**Responsável:** Filipe (+ Antigravity)
**Arquivos principais:** `assets/img/calendar-bg.png`, `scripts/notion_hub.py`, `scripts/test_notion_hub.py`, `docs/NOTION_HUB_SETUP.md`, `.agents/skills/emorphosis-notion-hub/SKILL.md`
- **O que mudou:**
  - Substituída a capa gerada (`docs/notion_assets/notion-cover.png`, removida do repositório) pelo plano de fundo oficial do calendário (`assets/img/calendar-bg.png`) em `scripts/notion_hub.py` (`NOTION_THEME_COVER_PATH`, `--cover`).
  - Adicionado `_upload_cover_payload` para enviar `calendar-bg.png` uma única vez por execução (`Upload once, attach many times`) e reutilizar o `file_upload.id` em página raiz, subpágina `Desenvolvimento`, bancos de dados e demais subáreas.
  - Adicionado `_apply_cover_to_subareas` em `cmd_theme` (inclusive com `--skip-layout`), percorrendo recursivamente `child_page`s aninhadas, containers (`column_list`, `column`, `toggle`, `callout`, `synced_block`) e `child_database`s de página inteira (`is_inline: False`).
  - Atualizados os testes em `scripts/test_notion_hub.py` e a documentação em `docs/NOTION_HUB_SETUP.md` e `.agents/skills/emorphosis-notion-hub/SKILL.md`.
- **Contexto / Porquê:** Alinhar visualmente o workspace inteiro no Notion (página principal `EMORPHOSIS` e todas as subáreas do time) com a estética oficial do `C4L3NDAR10` do site, mantendo o ícone `docs/notion_assets/notion-icon.png` na raiz e preservando as capas individuais de cards dos bancos (ex: `Fit Lab`).

## [2026-11-19] — Reestruturação Multi-Página do Notion (`EMORPHOSIS` -> `Desenvolvimento`) & Remoção de AI Slop
**Responsável:** Filipe (+ Antigravity)
**Arquivos principais:** `docs/notion_assets/notion-cover.png`, `scripts/notion_hub.py`, `scripts/test_notion_hub.py`, `.env.example`, `docs/NOTION_HUB_SETUP.md`, `.agents/skills/emorphosis-notion-hub/SKILL.md`

### O que mudou
- Reestruturado o Notion de página única para **hub multi-página de todo o time Emorphosis** (construindo por enquanto a área de **Desenvolvimento**):
  - **Raiz (`EMORPHOSIS`)**: portal enxuto com links da plataforma (`H0M3`, `M4RCAS`, `C4L3NDAR10`, `S0BR3`, `SONHOS`, `GITHUB`) e subpágina `Desenvolvimento` (`NOTION_DEV_PAGE_ID`).
  - **Subpágina `Desenvolvimento`**: moveu `Dev Task Tracker` e `Idea & Media Vault` para páginas dedicadas e independentes (`is_inline: false`), com ícones nativos verdes da Notion API e capa oficial, eliminando o empilhamento inline.
- Removido todo **AI slop** da interface gerada, da capa e dos seeds:
  - Removido `DEV HUB //` da capa `docs/notion_assets/notion-cover.png` mantendo `EMR PHS` + `EMERGENT METAMORPHOSIS`.
  - Removidos todos os emojis, blocos redundantes (`TERMINAL_NAV`, `ATALHOS_CLI`, `TERMINAL CHEATSHEET`), textos entre parênteses e explicações após travessão em cabeçalhos, views (`Kanban`, `Prioridades Ativas`, `Concluídas`, `Moodboard`, `Inbox`, `Pipeline`) e tarefas iniciais.
  - Adicionados métodos `list_views`, `get_view` e `update_view` em `NotionClient` para migrar e renomear views já existentes sem perda de dados ao rodar `notion_hub.py theme`.
- Adicionado `NOTION_DEV_PAGE_ID` em `.env.example` e validada toda a suíte offline em `scripts/test_notion_hub.py` (`15` testes passando).

### Contexto / Porquê
- Preparar o workspace do Notion para crescer com outras áreas do coletivo Emorphosis sem poluição visual e sem concentrar todos os bancos concatenados em uma página só.

---

## [2026-11-19] — Identidade Visual Emorphosis no Notion (`notion_hub.py theme` + Assets Oficiais)
**Responsável:** Filipe (+ Antigravity)
**Arquivos principais:** `docs/notion_assets/notion-cover.png`, `docs/notion_assets/notion-icon.png`, `scripts/notion_hub.py`, `scripts/test_notion_hub.py`, `docs/NOTION_HUB_SETUP.md`, `.agents/skills/emorphosis-notion-hub/SKILL.md`

### O que mudou
- Criados os assets visuais oficiais do hub em `docs/notion_assets/` (excluídos do deploy FTP da Hostinger via `EXCLUDE_NAMES`):
  - `notion-cover.png` (`1500×540`): banner cyber preto/verde neon `#19f028` com silhueta radar do Brasil e tipografia terminal `EMR PHS // DEV HUB`.
  - `notion-icon.png` (`512×512`): ícone pasta+losango em verde neon sobre `#020502`.
- Implementado o comando idempotente `python scripts/notion_hub.py theme` (`--page-id`, `--cover`, `--icon`, `--skip-layout`) e integrado o mesmo tema ao `bootstrap`:
  - Sobe capa e ícone para a página raiz via Notion File Upload API e aplica ícones verdes nos dois bancos (`Idea & Media Vault` e `Dev Task Tracker`).
  - Organiza o layout HUD terminal (`EMORPHOSIS // DEV HUB`, colunas `00 // TERMINAL_NAV` com links do site + `00 // ATALHOS_CLI`, headings verdes `01 //`, `02 //` e toggle `03 // TERMINAL CHEATSHEET & VISUAL`) preservando os bancos de dados e quaisquer notas/dividers customizados da página.
  - Vincula automaticamente `assets/img/fitlab/aevus-jaqueta.png` ao card semente do Fit Lab caso esteja sem capa no Moodboard.
- Ampliados os testes offline em `scripts/test_notion_hub.py` (`15` testes cobrindo idempotência do `theme`, fallback sem colunas, `--skip-layout` e preservação de blocos customizados).

### Contexto / Porquê
- Aproximar a experiência visual do Notion Dev Hub da estética `#020502` / `#19f028` do site `emorphosis.com.br` sem depender de CSS customizado (não suportado nativamente pelo Notion) e sem risco de perda de dados em hubs já provisionados.

---

## [2026-11-19] — Emorphosis Notion Dev Hub (Tarefas + Cofre de Ideias Multimídia + Antigravity)
**Responsável:** Filipe (+ Antigravity)
**Arquivos principais:** `scripts/notion_hub.py`, `scripts/test_notion_hub.py`, `docs/NOTION_HUB_SETUP.md`, `.agents/skills/emorphosis-notion-hub/SKILL.md`, `.env.example`, `scripts/deploy_ftp.py`, `README.md`, `GEMINI.md`

### O que mudou
- Criado `scripts/notion_hub.py` em Python stdlib (zero dependências) compatível com **Notion API `2026-03-11`** (`data_sources`, `Views API` e `File Upload API` com `single_part` até 20 MiB e `multi_part` em streaming de 10 MiB para áudios/vídeos pesados de até 5 GiB no Notion Plus/Business).
- Implementados comandos `doctor`, `bootstrap` (provisionamento automático dos bancos `📋 Dev Task Tracker` e `💡 Idea & Media Vault`, relação bidirecional `Ideia Origem` ⇄ `Tarefas Geradas`, 6 views e seed do backlog do `GEMINI.md`), `tasks` (`list`/`add`/`update`), `ideas` (`list`/`add`/`attach`/`promote`) e `devlog sync` (prévia/escrita no `DEVLOG.md`).
- Adicionados testes unitários offline em `scripts/test_notion_hub.py`, guia completo do zero em `docs/NOTION_HUB_SETUP.md` (incluindo conexão do Notion MCP oficial `https://mcp.notion.com/mcp` no Antigravity) e skill compartilhada `.agents/skills/emorphosis-notion-hub/SKILL.md`.
- Adicionadas variáveis `NOTION_*` em `.env.example` e incluída a pasta `docs` em `EXCLUDE_NAMES` de `scripts/deploy_ftp.py` para manter documentação interna fora da Hostinger.

### Contexto / Porquê
- Centralizar o controle de tarefas dos desenvolvedores e o repositório multimídia de ideias (áudios, vídeos, fotos e links) no Notion integrado ao Google Antigravity, eliminando setup manual propenso a erro e mantendo sincronia direta com o `DEVLOG.md`.
## [2026-12-05] — Auditoria de Marcas/Comunidade, Adição Direta no Calendário & Chat Mutante v2 (Revisão Dupla)
**Responsável:** Arquivobrasileiro / Filipe (+ Antigravity)
**Arquivos principais:** `database/marcas.txt`, `database/brand_prices.json`, `database/brand_locations.json`, `scripts/build_marcas.py`, `m4rcas.html`, `assets/data/marcas.json`, `c0mun1dad3.html`, `c4l3ndar10.html`, `assets/js/calendar-owner.js`, `api/drops_submit.php`, `api/official_game.php`, `assets/js/official-game.js`, `jogo/index.html`, `assets/js/main.js`, `assets/js/marcas-app.js`, `assets/js/marca-profile.js`, `assets/js/auth-user.js`

### O que mudou
- **C0MUN1DAD3 (`c0mun1dad3.html`, `sw.js`, `assets/img/comunidade/milebot_hq_1..6.jpg` + `thumbs/*.webp`)**:
  - Corrigido cache-busting de `assets/css/style.css` (`?v=20261205c`) em todos os HTMLs e `sw.js` (`emorphosis-pwa-v16`) para evitar que browsers/CDN servissem o CSS antigo sem `.community-slot-16` (que fazia o slot #16 flutuar em `x:0, y:0` sobre o slot #1 do System Studios).
  - Atualizada a ficha completa de `#016 // MILE BOTTEGA` (`@mile.bot_` — Milena Bottega, Fashion Designer SP/CWB, criadora da `@marca.01_` zero waste, TCC Nota Máxima USP publicado na Revista E&S) em PT e EN, adicionando 6 trabalhos reais em alta resolução (`milebot_hq_1..6.jpg`) com miniaturas WebP e links diretos para os posts no Instagram.
- **M4RCAS (`scripts/build_marcas.py`, `database/*`, `m4rcas.html`, `assets/data/marcas.json`, `assets/js/marcas-app.js`, `assets/js/i18n.js`)**:
  - Realizada varredura completa das 151 marcas (perfis do Instagram, miniaturas visuais e URLs de loja).
  - Confirmada a presença de `@scorpy__________`, `@sv.archive_____________` e `@halfoz.com.br` com logos, preços e localizações.
  - Removidas as marcas `@b_____________eeer` (Beer) e `@rapha___________` (Rapha), cujos perfis no Instagram estão indisponíveis/removidos e lojas inativas (`beer.jpg` e `rapha.jpg` arquivadas em `database/imagens_sem_link/`), além de removida nota solta em `database/marcas.txt`, consolidando o catálogo em **149 marcas** (contagens sincronizadas em `i18n.js`, `s0br3.html` e `p3rf1l.html`).
  - Corrigidos links de loja desatualizados em `database/brand_prices.json` (`ewcruel` → `https://cruelty.com.br`, `ukio_____` → `https://ukio.com.br/`), preenchidas lojas ativas encontradas nas bios (`ateliebyeller`, `dope__studios`, `dothproject`, `mldyy444`, `sarcophvgus`, `sobersince2009`), limpos domínios expirados/offline (`bootllegal`, `disorder.com.br`, `exodus.index`, `nimbo_creations`, `santapeste`, `trecostudio`, `unnmww`, `kg__studios`) com notas explicativas e corrigido `ReferenceError` (`visible` → `visibleCount`) em `assets/js/marcas-app.js`.
- **C4L3NDAR10 (`c4l3ndar10.html`, `assets/js/calendar-owner.js`, `api/drops_submit.php`)**:
  - Unificados os tokens admin (`emorphosis_cal_admin_token_v1` e `emorphosis_admin_token_v1`) entre calendário e site.
  - Adicionados botões visíveis **`+ ADICIONAR EVENTO`** no cabeçalho e **`+ EVENTO NESTE DIA`** na barra de dia filtrado para abrir diretamente o formulário de criação (`openAddForm`), além de permitir que o envio pelo formulário inferior (`#drops-radar-form`) publique diretamente via `api/calendar_admin.php` quando o dono/admin estiver autenticado.
  - Corrigido o seletor de clique no calendário mensal (`data-cal-iso`) em `installCalendarDayPicker()` e movido o e-mail de notificação em `api/drops_submit.php` para `ADMIN_NOTIFY_EMAIL`.
- **Chat Mutante & Jogo Oficial (`api/official_game.php`, `assets/js/official-game.js`, `jogo/index.html`)**:
  - Implementado sistema de **Revisão Dupla** (`double_review`: 1ª Revisão Ética/Moral/Segurança + 2ª Checagem Técnica/Lógica com pré-visualização obrigatória no cliente via `preview_parse` antes da gravação e suporte a moderação em 2 etapas `stage1_ok` / `approve` / `reject` no jogo e em `/jogo/`).
  - Expandido o parser e o motor Canvas (`update`/`draw`) para aceitar comandos éticos gerais e executar ao vivo: **inimigos mais fortes** (`enemies_stronger`), **Boss Especial** (`boss_on`), **novos poderes** (`power_wave`, `power_shield`, `power_dash`, `power_magnet`), **pedaços removidos / fendas na estrada** (`road_gaps_on`), **mais/menos prédios no fundo** (`buildings_more` / `buildings_less`) e **regras customizadas** (`custom_rule`).
  - Atualizado `ASSET_VER` para `20261205b` para `marcas.json`, `calendar-owner.js` e `official-game.js`.

### Contexto / Porquê
- Resolver o fato de alterações recentes locais estarem à frente da `main` remota sem sincronização de marcas/comunidade, eliminar links quebrados no catálogo de marcas, destravar a criação direta de novos eventos no calendário pelo dono e transformar o Chat Mutante em um sistema criativo amplo com checagem dupla antes da aplicação oficial.

---

## [2026-11-19] — Automação Total de Sync Git & Suporte a Edição Paralela
**Responsável:** Arquivobrasileiro / Filipe (+ Antigravity)
**Arquivos principais:** `.agents/hooks.json`, `.agents/hooks/git_sync_hook.py`, `.gitattributes`, `.agents/rules/emorphosis-conventions.md`, `README.md`, `GEMINI.md`, `scripts/deploy_ftp.py`

### O que mudou
- Configurados lifecycle hooks do Antigravity em `.agents/hooks.json` executando `.agents/hooks/git_sync_hook.py`:
  - `SessionStart` e `PreInvocation` (no início do turno, throttle de 45s): executam `git fetch` + `git pull --rebase --autostash origin main` automaticamente.
  - `Stop`: exige registro atualizado no `DEVLOG.md` quando há código alterado, verifica proteção contra arquivos sensíveis, faz `git commit`, `git pull --rebase --autostash` e `git push origin main`.
- Criado `.gitattributes` com `DEVLOG.md merge=union` para mesclar automaticamente entradas simultâneas no diário sem conflito manual.
- Em conflitos reais nas mesmas linhas de um arquivo de código, o hook aborta/pausa com segurança e instrui o próprio Antigravity (`decision: continue`) a mesclar preservando as alterações dos dois desenvolvedores.

### Contexto / Porquê
- Eliminar a dependência de rodar `git pull`/`git commit`/`git push` manualmente entre os dois computadores da equipe e permitir colaboração paralela fluida sem conflitos no `DEVLOG.md`.

---

## [2026-11-19] — Consolidação do Projeto, Segurança, Git/GitHub & Deploy
**Responsável:** Arquivobrasileiro / Filipe (+ Antigravity)
**Arquivos principais:** `GEMINI.md`, `README.md`, `DEVLOG.md`, `.env.example`, `.gitignore`, `.htaccess`, `.agents/**`, `api/config_loader.php`, `api/config.example.php`, `api/*.php`, `c4l3ndar10.html`, `marca.html`, `scripts/deploy_ftp.py`

### O que mudou
- Estruturado o workspace para desenvolvimento em dupla no Antigravity com `GEMINI.md` (< 20 KB), `README.md` de onboarding, `.env.example`, `.gitignore` ampliado e pasta `.agents/` compartilhável (regras em `emorphosis-conventions.md` + skills `emorphosis-catalog-build` e `emorphosis-ftp-deploy`).
- Criado `api/config_loader.php` e `api/config.example.php`, removendo segredos/tokens/e-mails hardcoded de `api/delete_calendar_drop.php`, `api/subscribe_drops.php`, `api/unsubscribe_drops.php`, `api/cron_dispatch_drops.php`, `api/presence.php`, `api/drops_submit.php` e `c4l3ndar10.html`.
- Atualizado `scripts/deploy_ftp.py` para gerar `api/config.php` a partir do `.env` durante o deploy e excluir documentação interna (`GEMINI.md`, `README.md`, `DEVLOG.md`, `.agents`, `config.example.php`) e todos os arquivos runtime de `api/storage/`.
- Sincronizado cache-busting de `marca.html` (`?v=20261118g`) e corrigidas referências textuais antigas de "133 marcas" para `131 marcas`.
- Repositório Git inicializado na branch `main`, configurado com SSH para `github.com/pereirafilipe1601-ctrl/emorphosis` e publicado em produção na Hostinger via FTPS (`29` arquivos enviados e validados no ar).

### Contexto / Porquê
- Ao migrar o projeto para um segundo desenvolvedor usando repositório Git no GitHub, uma auditoria detectou tokens/salts hardcoded no PHP, exposição do e-mail admin no HTML/JS e arquivos sensíveis (`.env`, `_conversa_emorphosis/transcript_projeto_emorphosis.jsonl`, `api/storage/*.json`) fora do `.gitignore`. A refatoração garante que nenhum segredo vá para o Git mantendo compatibilidade automática com o deploy na Hostinger.

---

## [2026-11-19] — Migração de Contexto para Workspace de Projeto
**Responsável:** Filipe (+ Antigravity — conversa `Migração De Contexto Da Conversa`)
**Arquivos principais:** `CONVERSATION_HANDOFF_ANTIGRAVITY.md`, `_conversa_emorphosis/`

### O que mudou
- Transferido o histórico da conversa original (que havia começado fora de um projeto vinculado no Antigravity) para a pasta `_conversa_emorphosis/` e documentado o handoff em `CONVERSATION_HANDOFF_ANTIGRAVITY.md`.
- Verificada a integridade dos 68 arquivos de mídia, scripts auxiliares de auditoria (`scratch_auxiliar/`), levantamentos de preços/localização e log JSONL completo (`1.839` linhas).

### Contexto / Porquê
- O desenvolvimento inicial nasceu em uma conversa solta; vincular formalmente ao workspace `emorphosis` foi necessário para organizar o trabalho contínuo e preparar o compartilhamento com outro desenvolvedor.

---

## Histórico Consolidado da Origem (`Projeto Emorphosis`, 2026-11-05 a 2026-11-18)

### [2026-11-18] — Auditoria Geográfica (10 UFs), Janelas de Estado & Diretório de Sonhos (`/sonhos/`)
- **O que mudou:**
  - Levantamento de Cidade/UF das **131 marcas** salvo em `database/brand_locations.json` (`110` alta confiança via bio/CNPJ/Registro.br/Shopify, `12` média via origem de frete/DDD, `9` estimada) distribuídas em **10 estados**: `SP` (88), `SC` (14), `PR` (9), `RS` (5), `RJ` (5), `MG` (4), `ES` (3), `GO` (1), `RN` (1), `DF` (1).
  - Evolução do mapa na `H0M3` (`assets/js/main.js`, `assets/data/brazil_states_shapes.json`): substituídos os pinos individuais no mapa por **botões clicáveis por UF** que abrem uma janela estilo aplicativo desktop com descrição em prompt animado sobre cada marca, além de botões `10 ESTADOS` e `GPS` reposicionados à esquerda (e layout horizontal centralizado no mobile `<= 820px`).
  - Criado o modal inicial de pergunta ("qual seu sonho?") com tela de transição preta glitch `#emorphosis` (fontes `Rubik Glitch` e `Silkscreen`), API `api/save_dream.php` e diretório público espelhado em `/sonhos/index.html` (`.json` + `.txt`).
- **Contexto / Porquê:**
  - A primeira versão com 131 ícones direto no mapa e contornos verdes sobre as UFs ficou visualmente carregada e desalinhada com a arte de `home-bg.png`; o modelo de janela por estado preservou a estética limpa do mapa e deu legibilidade às marcas regionais.

### [2026-11-14 a 2026-11-15] — Curadoria de Mídias, Catálogo de 131 Marcas & Auditoria de Preços
- **O que mudou:**
  - Atualização de fotos das marcas, remoção de `bolvor` (movida para `database/imagens_sem_link/`), atualização de `@ewcruel` (mantida na ordem alfabética do `C`) e `@fashiondwsign` (Maison RefTaylor movida para o `M`), consolidando **131 marcas** no diretório.
  - Auditoria meticulosa de catálogo completo (navegando páginas internas de lojas como Shopify/Nuvemshop/WooCommerce) em `database/brand_prices.json`: **103 marcas** com preço mínimo/máximo mapeado e **28 marcas** em drop fechado/sob consulta.
  - Implementada barra lateral minimizável/maximizável em `M4RCAS` (`assets/js/marcas-app.js`, `assets/css/style.css`) com slider de valor máximo, faixas de **média de preço** (`(mín + máx) / 2`), ordenação e responsividade mobile.
- **Contexto / Porquê:**
  - A primeira varredura capturava apenas produtos da vitrine inicial de algumas lojas; a reanálise profunda evitou médias distorcidas e a barra lateral substituindo a lista inline manteve o foco visual no grid de marcas.

### [2026-11-11] — Borda Exata do Mapa, Privacidade Zero-Leak, Contador Único & `S0BR3`
- **O que mudou:**
  - Criado `scripts/extract_brazil_border.ps1` para extrair pixel a pixel os limites verdes da figura do Brasil em `assets/img/home-bg.png` (`2560x1440`), gerando `assets/data/brazil_map_bounds.json` (`rows`/`cols`) usado por `clampInsideBrazilGreenBorder()` em `main.js`.
  - Endurecimento de privacidade em `api/presence.php` e `main.js`: remoção de chaves antigas de geolocalização exata, conversão local para âncoras/células quantizadas de 6px e uso exclusivo de hashes HMAC-SHA256 e Cidade/UF.
  - Criado contador permanente de visitantes únicos por IP (`unique_visitors.json` + `unique_visitors_max.txt` garantindo contagem monotônica que nunca diminui).
  - Filtro de apenas **drops futuros** em `api/get_calendar_drops.php` + botão admin `✕` de exclusão rápida (`api/delete_calendar_drop.php`).
  - Atualizados cards da equipe na `S0BR3` (`shadow`, `kimurauptown`, `vitomaneiro`, `pedroispunk`, `marloon`, `lipesanst`, `C6ut6`) com links do Instagram e criada a página easter-egg `sair.html` a partir do link discreto `"Sair da sala..."`.
- **Contexto / Porquê:**
  - Coordenadas geográficas cruas extrapolavam a silhueta estilizada do Brasil na arte de fundo e podiam expor localização precisa de usuários; o confinamento por píxeis verdes + quantização resolveu precisão visual e privacidade simultaneamente.

### [2026-11-10] — Menu `☰`, Radar de Drops por E-mail (1h Antes), Upload no Fit Lab & Mapa Inicial
- **O que mudou:**
  - Simplificado o topo da página `M4RCAS`: mantida apenas a barra de busca grande + botão `☰` (`#marcas-hamburger-btn`) abrindo o menu com `Catálogo / Quiz Gringa → BR / Coleções & Fit Lab` e filtros de categoria separados por divisor neon.
  - Criado sistema de alertas de drops por e-mail 1h antes (`api/subscribe_drops.php`, `api/unsubscribe_drops.php`, `api/cron_dispatch_drops.php`) cruzando o feed `.ics` público do Google Calendar com `assets/data/marcas.json` e enviando e-mails HTML em preto/verde neon.
  - Automatizado o formulário de sugestão em `C4L3NDAR10` (`api/drops_submit.php` -> `scheduled_drops.json` + e-mail de notificação + suporte opcional a webhook do Google Apps Script).
  - Implementado no **Fit Lab** (`marcas-app.js`) o estúdio client-side de upload e remoção automática de fundo via Canvas HTML5 + persistência privada no navegador (`IndexedDB` `emorphosis_personal_wardrobe_db`).
  - Lançada a primeira versão do radar de usuários ativos no mapa do Brasil (`presence.php` + fallback `ipwho.is`).
- **Contexto / Porquê:**
  - Dar utilidade recorrente ao diretório além da vitrine estática: avisar fãs 1h antes de lançamentos e permitir experimentar peças pessoais sobre recortes das marcas sem necessidade de backend pesado ou upload de fotos privadas para servidor.

### [2026-11-08 a 2026-11-09] — Catálogo Automatizado, Estética Matrix/Glitch & Primeiros Recortes PNG
- **O que mudou:**
  - Estruturado `scripts/build_marcas.py` lendo `database/marcas.txt`, mapeando imagens de `assets/img/marcas/` e gerando `m4rcas.html` e `marcas.json` em grid 3×N com `mix-blend-mode` no fundo em vídeo (`assets/video/home-bg.mp4`).
  - Definida a estética oficial em `H0M3` (`home-bg.png` 2560×1440 + botão misterioso `?` levando a `M4RCAS`), fundos dedicados em `C4L3NDAR10` (`calendar-bg.png`) e `S0BR3` (`sobre-bg.png`), header translúcida e efeito `.glitch-text`.
  - Inseridos os 3 primeiros recortes PNG reais no Manequim Virtual (`aevus-jaqueta.png`, `aevus-calca.png`, `drestudio-bone.png`).
  - Documentadas ideias de longo prazo e divisão inicial de papéis do coletivo (implementação técnica, direção criativa/visual, vídeo/marketing, arte final/vetorização).
- **Contexto / Porquê:**
  - Gerar `m4rcas.html` via script Python a partir de `database/marcas.txt` evitou manter manualmente mais de 130 cards HTML e garantiu ordenação/consistência entre catálogo visual e JSON da API.

### [2026-11-05] — Recuperação, Decisão de Stack & Automação de Deploy Hostinger
- **O que mudou:**
  - Após expiração do plano anterior na Hostinger (`emorfoses.com.br`) e ausência de backup local recuperável, decidiu-se reconstruir a plataforma do zero em arquivos estáticos + PHP puro hospedados na Hostinger (`emorphosis.com.br`).
  - Criados o script incremental de deploy `scripts/deploy_ftp.py` (FTPS com reuso de sessão TLS compatível com Pure-FTPd da Hostinger, lendo `.env`), `database/schema.sql` e `api/db.example.php`.
- **Contexto / Porquê:**
  - Stack enxuta sem `Node.js`/bundler permite rodar direto em hospedagem compartilhada Apache/PHP da Hostinger com custo mínimo e deploy automatizado por um único comando Python.
