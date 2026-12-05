/* ==========================================================================
   EMORPHOSIS — Sistema Global de Login com Google, Notificações de Novas
   Marcas, Sistema de Amizades & Seguidores, Visualizador de Perfil Público
   e Página de Perfil Configurável (Foto, Banner, Bio, Tags, Marcas e Fit Lab)
   ========================================================================== */

(function () {
  if (window.__EMORPHOSIS_AUTH_LOADED__) return;
  window.__EMORPHOSIS_AUTH_LOADED__ = true;

  const SESSION_KEY        = "emorphosis_user_session_v1";
  const SEEN_NOTIFS_KEY    = "emorphosis_seen_brand_notifs_v1";
  const WARDROBE_LS_KEY    = "emorphosis_personal_wardrobe_v1";
  const WARDROBE_DB_NAME   = "emorphosis_personal_wardrobe_db";
  const WARDROBE_STORE     = "pieces";

  let currentUser          = null;
  let publicDirectory      = [];
  let catalogBrands        = [];
  let catalogBySlug        = {};
  let newBrandsNotifs      = [];
  let googleClientId       = "";

  // Estado do Painel de Amigos (friends | discover | follows)
  let activeFriendsTab     = "discover";
  let friendsSearchQuery   = "";

  // Estado da Vitrine de Fotos, Projetos & Trabalhos
  let activePortfolioFilter = "all";
  let draftPortfolioImgUrl  = "";

  // Estado temporário do editor de perfil
  let draftAvatarDataUrl   = null;
  let draftBannerDataUrl   = null;
  let draftBannerPreset    = "matrix";
  let draftStyleTags       = new Set();

  function getApiPath(rel) {
    const path = window.location.pathname || "";
    if (path.includes("/sonhos/") || path.includes("/usuarios/")) {
      return "../" + rel;
    }
    return rel;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadLocalSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.email ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function withGameHub(cb) {
    if (window.EmorphosisGameHub) {
      cb(window.EmorphosisGameHub);
      return;
    }
    let existing = document.querySelector('script[src*="game-studio-hub.js"]');
    if (!existing) {
      existing = document.createElement("script");
      const isSub = (window.location.pathname || "").includes("/sonhos/") || (window.location.pathname || "").includes("/usuarios/");
      existing.src = (isSub ? "../" : "") + "assets/js/game-studio-hub.js?v=20261203n";
      existing.defer = true;
      document.head.appendChild(existing);
    }
    existing.addEventListener("load", () => {
      if (window.EmorphosisGameHub) cb(window.EmorphosisGameHub);
    }, { once: true });
  }

  function withOfficialGame(cb) {
    if (window.EmorphosisOfficialGame) {
      cb(window.EmorphosisOfficialGame);
      return;
    }
    let existing = document.querySelector('script[src*="official-game.js"]');
    if (!existing) {
      existing = document.createElement("script");
      const isSub = (window.location.pathname || "").includes("/sonhos/") || (window.location.pathname || "").includes("/usuarios/");
      existing.src = (isSub ? "../" : "") + "assets/js/official-game.js?v=20261205b";
      existing.defer = true;
      document.head.appendChild(existing);
    }
    existing.addEventListener("load", () => {
      if (window.EmorphosisOfficialGame) cb(window.EmorphosisOfficialGame);
    }, { once: true });
  }

  function saveLocalSession(userObj, token) {
    try {
      const payload = {
        ...userObj,
        token: token || (currentUser && currentUser.token) || ""
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(payload));
      currentUser = payload;
      if (document.getElementById("pg-own-game-comments-mount")) {
        setTimeout(() => withGameHub((h) => h.refreshOwnProfileComments()), 40);
      }
    } catch (e) {}
  }

  function clearLocalSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
    currentUser = null;
    if (document.getElementById("pg-own-game-comments-mount")) {
      setTimeout(() => withGameHub((h) => h.refreshOwnProfileComments()), 40);
    }
  }

  function getLocalSeenNotifs() {
    try {
      const raw = localStorage.getItem(SEEN_NOTIFS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      const userSeen = (currentUser && Array.isArray(currentUser.seen_brand_notifs))
        ? currentUser.seen_brand_notifs
        : [];
      return Array.from(new Set([...(Array.isArray(arr) ? arr : []), ...userSeen]));
    } catch (e) {
      return [];
    }
  }

  function markNotifsSeenLocally(ids) {
    try {
      const merged = Array.from(new Set([...getLocalSeenNotifs(), ...ids]));
      localStorage.setItem(SEEN_NOTIFS_KEY, JSON.stringify(merged));
      if (currentUser) {
        currentUser.seen_brand_notifs = merged;
        saveLocalSession(currentUser, currentUser.token);
      }
    } catch (e) {}
  }

  // ==========================================================================
  // 1. ESTÚDIO INTERATIVO DE RECORTE, ENQUADRAMENTO E ZOOM (FOTO DE PERFIL & BANNER)
  // ==========================================================================
  function openInteractiveImageCropper(file, mode = "avatar") {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error("Arquivo inválido"));
        return;
      }

      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const isBanner = mode === "banner";
          const outW = isBanner ? 1200 : 280;
          const outH = isBanner ? 340 : 280;

          // Dimensões do palco visual do cropper
          const stageW = isBanner ? 520 : 320;
          const stageH = isBanner ? 240 : 320;
          const cropW  = isBanner ? 480 : 250;
          const cropH  = isBanner ? Math.round(480 * (340 / 1200)) : 250;
          const cropX  = Math.round((stageW - cropW) / 2);
          const cropY  = Math.round((stageH - cropH) / 2);

          let modal = document.getElementById("emr-image-cropper-modal");
          if (!modal) {
            modal = document.createElement("div");
            modal.id = "emr-image-cropper-modal";
            modal.className = "emr-public-profile-backdrop emr-cropper-backdrop";
            document.body.appendChild(modal);
          }

          modal.innerHTML = `
            <div class="emr-cropper-dialog glass-box" role="dialog" aria-modal="true" aria-label="Recortar e ajustar imagem">
              <div class="emr-cropper-head">
                <div>
                  <span class="section-kicker">${isBanner ? "AJUSTE DE BANNER DO PERFIL" : "AJUSTE DE FOTO DE USUÁRIO"}</span>
                  <h3 class="emr-cropper-title">${isBanner ? "Recortar & Enquadrar Banner" : "Recortar & Enquadrar Foto de Perfil"}</h3>
                </div>
                <button type="button" class="reset-quiz-btn" id="btn-cropper-close">✕</button>
              </div>

              <p class="emr-cropper-hint">
                Arraste a imagem com o mouse ou com o dedo para posicionar e use o controle abaixo (ou pinça/scroll) para dar zoom.
              </p>

              <div class="emr-cropper-stage-wrap">
                <canvas
                  id="emr-cropper-canvas"
                  width="${stageW}"
                  height="${stageH}"
                  class="emr-cropper-canvas ${isBanner ? "is-banner" : "is-avatar"}"
                ></canvas>
              </div>

              <div class="emr-cropper-controls">
                <div class="emr-cropper-zoom-row">
                  <button type="button" class="emr-crop-mini-btn" id="btn-cropper-zoom-out" title="Diminuir zoom">−</button>
                  <div class="emr-cropper-slider-wrap">
                    <div class="emr-cropper-slider-head">
                      <span>🔍 ZOOM</span>
                      <strong id="emr-cropper-zoom-label">100%</strong>
                    </div>
                    <input
                      type="range"
                      id="emr-cropper-zoom-slider"
                      class="custom-range-slider"
                      min="40"
                      max="350"
                      step="2"
                      value="100"
                    />
                  </div>
                  <button type="button" class="emr-crop-mini-btn" id="btn-cropper-zoom-in" title="Aumentar zoom">+</button>
                </div>

                <div class="emr-cropper-tools-row">
                  <button type="button" class="reset-quiz-btn" id="btn-cropper-rotate">↻ GIRAR 90°</button>
                  <button type="button" class="reset-quiz-btn" id="btn-cropper-flip">⇄ ESPELHAR</button>
                  <button type="button" class="reset-quiz-btn" id="btn-cropper-reset">⟲ CENTRALIZAR</button>
                </div>
              </div>

              <div class="emr-cropper-footer">
                <button type="button" class="reset-quiz-btn" id="btn-cropper-cancel">Cancelar</button>
                <button type="button" class="btn-solid-green" id="btn-cropper-apply">
                  ✓ APLICAR RECORTE E SALVAR
                </button>
              </div>
            </div>
          `;

          modal.removeAttribute("hidden");

          const canvas     = document.getElementById("emr-cropper-canvas");
          const ctx        = canvas.getContext("2d");
          const zoomSlider = document.getElementById("emr-cropper-zoom-slider");
          const zoomLabel  = document.getElementById("emr-cropper-zoom-label");

          // Calcula escala inicial para cobrir a janela de recorte (cover)
          let rotation = 0;
          let flipX    = 1;
          let zoomPct  = 100;
          let panX     = 0;
          let panY     = 0;

          function getBaseScale() {
            const effW = (rotation % 180 === 0) ? img.width : img.height;
            const effH = (rotation % 180 === 0) ? img.height : img.width;
            return Math.max(cropW / Math.max(1, effW), cropH / Math.max(1, effH));
          }

          function drawCropperStage() {
            ctx.clearRect(0, 0, stageW, stageH);
            ctx.fillStyle = "#020703";
            ctx.fillRect(0, 0, stageW, stageH);

            const scale = getBaseScale() * (zoomPct / 100);

            ctx.save();
            ctx.translate(stageW / 2 + panX, stageH / 2 + panY);
            ctx.rotate((rotation * Math.PI) / 180);
            ctx.scale(flipX * scale, scale);
            ctx.drawImage(img, -img.width / 2, -img.height / 2);
            ctx.restore();

            // Máscara escura ao redor da área de recorte
            ctx.save();
            ctx.fillStyle = "rgba(1, 5, 2, 0.72)";
            ctx.beginPath();
            ctx.rect(0, 0, stageW, stageH);
            if (isBanner) {
              ctx.rect(cropX, cropY, cropW, cropH);
            } else {
              ctx.arc(stageW / 2, stageH / 2, cropW / 2, 0, Math.PI * 2, true);
            }
            ctx.fill("evenodd");

            // Grade de terços sutil e moldura verde neon
            ctx.strokeStyle = "rgba(25, 240, 40, 0.24)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cropX + cropW / 3, cropY);
            ctx.lineTo(cropX + cropW / 3, cropY + cropH);
            ctx.moveTo(cropX + (cropW * 2) / 3, cropY);
            ctx.lineTo(cropX + (cropW * 2) / 3, cropY + cropH);
            ctx.moveTo(cropX, cropY + cropH / 3);
            ctx.lineTo(cropX + cropW, cropY + cropH / 3);
            ctx.moveTo(cropX, cropY + (cropH * 2) / 3);
            ctx.lineTo(cropX + cropW, cropY + (cropH * 2) / 3);
            ctx.stroke();

            ctx.strokeStyle = "#19f028";
            ctx.lineWidth = 2;
            ctx.beginPath();
            if (isBanner) {
              ctx.strokeRect(cropX, cropY, cropW, cropH);
            } else {
              ctx.arc(stageW / 2, stageH / 2, cropW / 2, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }

          function setZoom(nextPct) {
            zoomPct = Math.max(40, Math.min(350, Math.round(nextPct)));
            if (zoomSlider) zoomSlider.value = String(zoomPct);
            if (zoomLabel) zoomLabel.textContent = `${zoomPct}%`;
            drawCropperStage();
          }

          // Arrastar com mouse ou toque (e pinça com 2 dedos no celular)
          let isDragging = false;
          let lastX = 0;
          let lastY = 0;
          let lastPinchDist = 0;

          function getCanvasRatio() {
            const rect = canvas.getBoundingClientRect();
            return rect.width > 0 ? stageW / rect.width : 1;
          }

          canvas.addEventListener("mousedown", (e) => {
            isDragging = true;
            lastX = e.clientX;
            lastY = e.clientY;
          });

          window.addEventListener("mousemove", (e) => {
            if (!isDragging) return;
            const ratio = getCanvasRatio();
            panX += (e.clientX - lastX) * ratio;
            panY += (e.clientY - lastY) * ratio;
            lastX = e.clientX;
            lastY = e.clientY;
            drawCropperStage();
          });

          window.addEventListener("mouseup", () => {
            isDragging = false;
          });

          canvas.addEventListener("wheel", (e) => {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 10 : -10;
            setZoom(zoomPct + delta);
          }, { passive: false });

          canvas.addEventListener("touchstart", (e) => {
            if (e.touches.length === 1) {
              isDragging = true;
              lastX = e.touches[0].clientX;
              lastY = e.touches[0].clientY;
            } else if (e.touches.length === 2) {
              isDragging = false;
              lastPinchDist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
              );
            }
          }, { passive: true });

          canvas.addEventListener("touchmove", (e) => {
            e.preventDefault();
            if (e.touches.length === 1 && isDragging) {
              const ratio = getCanvasRatio();
              panX += (e.touches[0].clientX - lastX) * ratio;
              panY += (e.touches[0].clientY - lastY) * ratio;
              lastX = e.touches[0].clientX;
              lastY = e.touches[0].clientY;
              drawCropperStage();
            } else if (e.touches.length === 2) {
              const dist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
              );
              if (lastPinchDist > 0) {
                const factor = dist / lastPinchDist;
                setZoom(zoomPct * factor);
              }
              lastPinchDist = dist;
            }
          }, { passive: false });

          canvas.addEventListener("touchend", () => {
            isDragging = false;
            lastPinchDist = 0;
          });

          zoomSlider.addEventListener("input", () => {
            setZoom(Number(zoomSlider.value) || 100);
          });

          document.getElementById("btn-cropper-zoom-in").addEventListener("click", () => setZoom(zoomPct + 15));
          document.getElementById("btn-cropper-zoom-out").addEventListener("click", () => setZoom(zoomPct - 15));

          document.getElementById("btn-cropper-rotate").addEventListener("click", () => {
            rotation = (rotation + 90) % 360;
            drawCropperStage();
          });

          document.getElementById("btn-cropper-flip").addEventListener("click", () => {
            flipX *= -1;
            drawCropperStage();
          });

          document.getElementById("btn-cropper-reset").addEventListener("click", () => {
            rotation = 0;
            flipX = 1;
            panX = 0;
            panY = 0;
            setZoom(100);
          });

          function closeCropper(cancelled = true) {
            modal.setAttribute("hidden", "");
            if (cancelled) reject(new Error("Recorte cancelado"));
          }

          document.getElementById("btn-cropper-close").addEventListener("click", () => closeCropper(true));
          document.getElementById("btn-cropper-cancel").addEventListener("click", () => closeCropper(true));

          document.getElementById("btn-cropper-apply").addEventListener("click", () => {
            const outCanvas = document.createElement("canvas");
            outCanvas.width = outW;
            outCanvas.height = outH;
            const outCtx = outCanvas.getContext("2d");

            outCtx.fillStyle = "#040d05";
            outCtx.fillRect(0, 0, outW, outH);

            const exportRatio = outW / cropW;
            const scale = getBaseScale() * (zoomPct / 100) * exportRatio;

            outCtx.save();
            outCtx.translate(outW / 2 + panX * exportRatio, outH / 2 + panY * exportRatio);
            outCtx.rotate((rotation * Math.PI) / 180);
            outCtx.scale(flipX * scale, scale);
            outCtx.drawImage(img, -img.width / 2, -img.height / 2);
            outCtx.restore();

            const resultDataUrl = outCanvas.toDataURL("image/jpeg", isBanner ? 0.85 : 0.88);
            modal.setAttribute("hidden", "");
            resolve(resultDataUrl);
          });

          drawCropperStage();
        };
        img.onerror = () => reject(new Error("Falha ao carregar imagem"));
        img.src = ev.target.result;
      };
      reader.onerror = () => reject(new Error("Falha ao ler arquivo"));
      reader.readAsDataURL(file);
    });
  }

  function resizeAndCropImageFile(file, targetW, targetH, quality = 0.86) {
    const mode = targetW > targetH * 1.5 ? "banner" : "avatar";
    return openInteractiveImageCropper(file, mode);
  }

  function resizeImagePreserveAspect(file, maxDim = 860, quality = 0.85) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error("Arquivo inválido"));
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#040d05";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.onerror = () => reject(new Error("Falha ao carregar imagem"));
        img.src = ev.target.result;
      };
      reader.onerror = () => reject(new Error("Falha ao ler arquivo"));
      reader.readAsDataURL(file);
    });
  }

  function getPortfolioTypeMeta(type) {
    const map = {
      foto: { icon: "📸", label: "FOTO & LOOK" },
      projeto: { icon: "🛠️", label: "PROJETO & TRABALHO" },
      arte: { icon: "🎨", label: "ARTE, DESIGN & MÚSICA" }
    };
    return map[type] || map.foto;
  }

  function openPortfolioLightbox(item, ownerName) {
    if (!item) return;
    let lb = document.getElementById("emr-portfolio-lightbox");
    if (!lb) {
      lb = document.createElement("div");
      lb.id = "emr-portfolio-lightbox";
      lb.className = "emr-public-profile-backdrop";
      document.body.appendChild(lb);
      lb.addEventListener("click", (e) => {
        if (e.target === lb) lb.setAttribute("hidden", "");
      });
    }

    const tMeta = getPortfolioTypeMeta(item.type);
    const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleDateString("pt-BR") : "";

    lb.innerHTML = `
      <div class="emr-lightbox-card glass-box" role="dialog" aria-modal="true">
        <div class="emr-lightbox-top">
          <div>
            <span class="pf-card-type-badge">${tMeta.icon} ${escapeHtml(tMeta.label)}</span>
            ${ownerName ? `<span class="emr-lightbox-author">por ${escapeHtml(ownerName)}</span>` : ""}
          </div>
          <button type="button" class="reset-quiz-btn" id="btn-close-pf-lightbox">✕ FECHAR</button>
        </div>

        ${item.image ? `
          <div class="emr-lightbox-media">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" />
          </div>
        ` : ""}

        <div class="emr-lightbox-body">
          <div class="emr-lightbox-title-row">
            <h3>${escapeHtml(item.title || "Publicação")}</h3>
            ${dateStr ? `<span class="newbrand-date">${escapeHtml(dateStr)}</span>` : ""}
          </div>
          ${item.description ? `<p class="emr-lightbox-desc">${escapeHtml(item.description)}</p>` : ""}
          ${item.link ? `
            <div class="emr-lightbox-actions">
              <a href="${escapeHtml(item.link)}" target="_blank" rel="noopener" class="btn-solid-green">
                ACESSAR PROJETO / LINK EXTERNO ↗
              </a>
            </div>
          ` : ""}
        </div>
      </div>
    `;

    lb.removeAttribute("hidden");
    const closeBtn = document.getElementById("btn-close-pf-lightbox");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => lb.setAttribute("hidden", ""));
    }
  }

  // ==========================================================================
  // 2. LEITURA E SINCRONIZAÇÃO DAS PEÇAS DO FIT LAB (IndexedDB + Server)
  // ==========================================================================
  function openWardrobeIdb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("IndexedDB indisponível"));
        return;
      }
      const req = indexedDB.open(WARDROBE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(WARDROBE_STORE)) {
          db.createObjectStore(WARDROBE_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function normalizeWardrobePiece(p) {
    if (!p || typeof p !== "object") return null;
    const pName = p.name || p.piecePt || p.pieceEn || "Peça Pessoal";
    const pImg = p.dataUrl || p.cutout || "";
    return {
      id: p.id || ("pw_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)),
      slot: ["top", "bottom", "acc", "shoes"].includes(p.slot) ? p.slot : "top",
      name: pName,
      piecePt: pName,
      pieceEn: p.pieceEn || pName,
      brand: p.brand || "Acervo Pessoal",
      dataUrl: pImg,
      cutout: pImg,
      createdAt: p.createdAt || Date.now()
    };
  }

  async function readLocalWardrobePieces() {
    let pieces = [];
    try {
      const db = await openWardrobeIdb();
      pieces = await new Promise((resolve, reject) => {
        const tx = db.transaction(WARDROBE_STORE, "readonly");
        const req = tx.objectStore(WARDROBE_STORE).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {}

    try {
      const lsRaw = localStorage.getItem(WARDROBE_LS_KEY);
      if (lsRaw) {
        const lsArr = JSON.parse(lsRaw);
        if (Array.isArray(lsArr)) {
          const byId = {};
          pieces.forEach((p) => { if (p && p.id) byId[p.id] = p; });
          lsArr.forEach((p) => { if (p && p.id && !byId[p.id]) byId[p.id] = p; });
          pieces = Object.values(byId);
        }
      }
    } catch (e) {}

    if (currentUser && Array.isArray(currentUser.wardrobe)) {
      const byId = {};
      pieces.forEach((p) => { if (p && p.id) byId[p.id] = p; });
      currentUser.wardrobe.forEach((p) => {
        if (p && p.id && !byId[p.id]) {
          byId[p.id] = p;
        }
      });
      pieces = Object.values(byId);
    }

    pieces = pieces.map(normalizeWardrobePiece).filter(Boolean);
    pieces.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return pieces;
  }

  async function saveLocalWardrobePiece(rawPiece) {
    const piece = normalizeWardrobePiece(rawPiece);
    if (!piece) return;
    try {
      const db = await openWardrobeIdb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(WARDROBE_STORE, "readwrite");
        tx.objectStore(WARDROBE_STORE).put(piece);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) {}
  }

  function compressPieceForServer(rawPiece) {
    const piece = normalizeWardrobePiece(rawPiece);
    return new Promise((resolve) => {
      if (!piece || !piece.dataUrl || !piece.dataUrl.startsWith("data:image/")) {
        resolve({
          id: piece ? piece.id : ("pw_" + Date.now()),
          slot: piece ? piece.slot : "top",
          name: piece ? piece.name : "Peça Pessoal",
          piecePt: piece ? piece.piecePt : "Peça Pessoal",
          pieceEn: piece ? piece.pieceEn : "Peça Pessoal",
          brand: piece ? piece.brand : "Acervo Pessoal",
          dataUrl: "",
          cutout: "",
          createdAt: piece ? piece.createdAt : Date.now()
        });
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 220;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const compressedUrl = c.toDataURL("image/png");
        resolve({
          id: piece.id,
          slot: piece.slot,
          name: piece.name,
          piecePt: piece.piecePt,
          pieceEn: piece.pieceEn,
          brand: piece.brand,
          dataUrl: compressedUrl,
          cutout: compressedUrl,
          createdAt: piece.createdAt
        });
      };
      img.onerror = () => {
        const fallbackUrl = piece.dataUrl.length < 120000 ? piece.dataUrl : "";
        resolve({
          id: piece.id,
          slot: piece.slot,
          name: piece.name,
          piecePt: piece.piecePt,
          pieceEn: piece.pieceEn,
          brand: piece.brand,
          dataUrl: fallbackUrl,
          cutout: fallbackUrl,
          createdAt: piece.createdAt
        });
      };
      img.src = piece.dataUrl;
    });
  }

  async function syncWardrobeToServer(piecesArray) {
    if (!currentUser || !currentUser.email) return;
    try {
      const source = Array.isArray(piecesArray) ? piecesArray : await readLocalWardrobePieces();
      const compressed = await Promise.all(source.slice(0, 30).map(compressPieceForServer));
      const res = await fetch(getApiPath("api/users.php"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_wardrobe",
          email: currentUser.email,
          token: currentUser.token || "",
          wardrobe: compressed
        })
      });
      const json = await res.json();
      if (json && json.ok && json.user) {
        saveLocalSession(json.user, currentUser.token);
        if (Array.isArray(json.directory)) publicDirectory = json.directory;
      }
    } catch (e) {}
  }

  window.emorphosisSyncUserWardrobe = async function () {
    const pieces = await readLocalWardrobePieces();
    await syncWardrobeToServer(pieces);
  };

  window.emorphosisSyncUserBrands = async function (brandsSlugs, allBrandsFlag) {
    if (!currentUser || !currentUser.email) return;
    try {
      const res = await fetch(getApiPath("api/users.php"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_brands",
          email: currentUser.email,
          token: currentUser.token || "",
          brands: brandsSlugs,
          all_brands: !!allBrandsFlag
        })
      });
      const json = await res.json();
      if (json && json.ok && json.user) {
        saveLocalSession(json.user, currentUser.token);
        if (Array.isArray(json.directory)) publicDirectory = json.directory;
        updateHeaderAuthWidget();
      }
    } catch (e) {}
  };

  // ==========================================================================
  // 3. WIDGET NO TOPO: BOTÃO DE AMIGOS + SINO DE NOTIFICAÇÕES + BOTÃO DE PERFIL
  // ==========================================================================
  function injectHeaderAuthWidget() {
    const header = document.querySelector(".site-header");
    if (!header || document.getElementById("emr-auth-widget")) return;

    const widget = document.createElement("div");
    widget.id = "emr-auth-widget";
    widget.className = "emr-auth-widget";
    widget.innerHTML = `
      <!-- Botão do Jogo Oficial Emorphosis (controle ao lado de amigos, sino e perfil) -->
      <div class="emr-official-game-wrap">
        <button
          type="button"
          class="emr-official-game-btn"
          id="emr-official-game-btn"
          aria-label="Abrir Jogo Oficial da Emorphosis"
          title="Jogo Oficial Emorphosis — METAMORPHOSIS // RUA VIVA"
        >
          <span class="game-ctrl-icon" aria-hidden="true">🎮</span>
        </button>
      </div>

      <!-- Botão de Amigos (apenas emote, igual ao sino) -->
      <div class="emr-friends-wrap">
        <button
          type="button"
          class="emr-friends-btn"
          id="emr-friends-btn"
          aria-label="Lista de amigos, procurar amigos e seguidores"
          title="Meus Amigos, Procurar Usuários & Seguidores"
        >
          <span class="friends-icon" aria-hidden="true">👥</span>
          <span class="emr-friends-badge" id="emr-friends-badge" hidden>0</span>
        </button>

        <!-- Dropdown de Amizades & Seguidores -->
        <div class="emr-friends-dropdown" id="emr-friends-dropdown" hidden>
          <div class="emr-notif-head">
            <div>
              <span class="emr-notif-kicker">REDE SOCIAL EMORPHOSIS</span>
              <h4 class="emr-notif-title">Amizades &amp; Seguidores</h4>
            </div>
            <div class="emr-friends-mini-stats" id="emr-friends-mini-stats"></div>
          </div>

          <!-- Busca de Amigos -->
          <div class="emr-friends-search-box">
            <input
              type="search"
              id="emr-friends-search-input"
              class="radar-input emr-friends-search-input"
              placeholder="Procurar amigos por nome, @username, cidade ou estilo..."
              autocomplete="off"
            />
          </div>

          <!-- Abas do Painel de Amigos -->
          <div class="emr-friends-tabs" role="tablist">
            <button type="button" class="emr-ftab-btn" data-ftab="friends" id="ftab-btn-friends">
              MEUS AMIGOS (<span id="ftab-count-friends">0</span>)
            </button>
            <button type="button" class="emr-ftab-btn active" data-ftab="discover" id="ftab-btn-discover">
              PROCURAR (<span id="ftab-count-discover">0</span>)
            </button>
            <button type="button" class="emr-ftab-btn" data-ftab="follows" id="ftab-btn-follows">
              SEGUINDO (<span id="ftab-count-follows">0</span>)
            </button>
          </div>

          <!-- Lista de Usuários / Amigos -->
          <div class="emr-friends-list" id="emr-friends-list">
            <div class="emr-notif-empty">Carregando usuários...</div>
          </div>
        </div>
      </div>

      <!-- Botão do Sino de Notificações de Novas Marcas -->
      <div class="emr-notif-wrap">
        <button
          type="button"
          class="emr-notif-bell-btn"
          id="emr-notif-bell-btn"
          aria-label="Notificações de novas marcas adicionadas ao site"
          title="Notificações de novas marcas no site"
        >
          <span class="bell-icon" aria-hidden="true">🔔</span>
          <span class="emr-notif-badge" id="emr-notif-badge" hidden>0</span>
        </button>

        <!-- Dropdown de Notificações -->
        <div class="emr-notif-dropdown" id="emr-notif-dropdown" hidden>
          <div class="emr-notif-head">
            <div>
              <span class="emr-notif-kicker">RADAR EMORPHOSIS</span>
              <h4 class="emr-notif-title">Novas Marcas no Site</h4>
            </div>
            <button type="button" class="emr-notif-read-btn" id="emr-notif-mark-read">
              ✓ Marcar lidas
            </button>
          </div>
          <div class="emr-notif-list" id="emr-notif-list">
            <div class="emr-notif-empty">Carregando notificações...</div>
          </div>
          <div class="emr-notif-foot">
            <a href="${getApiPath("p3rf1l.html")}#secao-novas-marcas" class="emr-notif-foot-link">
              ABRIR MEU PERFIL &amp; FIT LAB ▸
            </a>
          </div>
        </div>
      </div>

      <!-- Botão Único de Perfil (ao lado do sino e do botão de amigos) -->
      <div id="emr-user-account-slot" class="emr-user-account-slot"></div>
    `;

    header.appendChild(widget);

    const officialGameBtn = document.getElementById("emr-official-game-btn");
    const friendsBtn = document.getElementById("emr-friends-btn");
    const friendsDropdown = document.getElementById("emr-friends-dropdown");
    const friendsSearch = document.getElementById("emr-friends-search-input");

    const bellBtn = document.getElementById("emr-notif-bell-btn");
    const notifDropdown = document.getElementById("emr-notif-dropdown");
    const markReadBtn = document.getElementById("emr-notif-mark-read");

    if (officialGameBtn) {
      officialGameBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        friendsDropdown.setAttribute("hidden", "");
        notifDropdown.setAttribute("hidden", "");
        withOfficialGame((og) => og.open());
      });
    }

    friendsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      notifDropdown.setAttribute("hidden", "");
      const isHidden = friendsDropdown.hasAttribute("hidden");
      if (isHidden) {
        const myFriends = (currentUser && Array.isArray(currentUser.friends)) ? currentUser.friends : [];
        if (myFriends.length > 0 && !friendsSearchQuery) {
          activeFriendsTab = "friends";
        }
        friendsDropdown.removeAttribute("hidden");
        renderFriendsDropdown();
      } else {
        friendsDropdown.setAttribute("hidden", "");
      }
    });

    if (friendsSearch) {
      friendsSearch.addEventListener("input", (e) => {
        friendsSearchQuery = e.target.value || "";
        if (friendsSearchQuery.trim() !== "") {
          activeFriendsTab = "discover";
        }
        renderFriendsDropdown();
      });
    }

    widget.querySelectorAll(".emr-ftab-btn").forEach((tabBtn) => {
      tabBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        activeFriendsTab = tabBtn.getAttribute("data-ftab") || "discover";
        renderFriendsDropdown();
      });
    });

    bellBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      friendsDropdown.setAttribute("hidden", "");
      const isHidden = notifDropdown.hasAttribute("hidden");
      if (isHidden) {
        notifDropdown.removeAttribute("hidden");
        renderNotifDropdown();
      } else {
        notifDropdown.setAttribute("hidden", "");
      }
    });

    markReadBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const allIds = newBrandsNotifs.map((n) => n.id || n.slug);
      markNotifsSeenLocally(allIds);
      renderNotifDropdown();
      renderPerfilNewBrandsSection();
      if (currentUser && currentUser.email) {
        try {
          await fetch(getApiPath("api/users.php"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "mark_notifs_seen",
              email: currentUser.email,
              seen_ids: allIds
            })
          });
        } catch (err) {}
      }
    });

    document.addEventListener("click", (e) => {
      if (!widget.contains(e.target)) {
        notifDropdown.setAttribute("hidden", "");
        friendsDropdown.setAttribute("hidden", "");
      }
    });

    updateHeaderAuthWidget();
  }

  function updateHeaderAuthWidget() {
    const slot = document.getElementById("emr-user-account-slot");
    if (!slot) return;

    const isOnPerfil = document.body.classList.contains("page-perfil");
    const presets = ["matrix", "darkwear", "chrome", "acid", "abyss"];

    if (currentUser && currentUser.email) {
      const displayName = String(currentUser.name || currentUser.email.split("@")[0]).split(" ")[0];
      const initial = displayName.charAt(0).toUpperCase();
      const avatarHtml = currentUser.picture
        ? `<img src="${escapeHtml(currentUser.picture)}" alt="" class="emr-header-avatar" referrerpolicy="no-referrer" />`
        : `<span class="emr-header-avatar-initial">${escapeHtml(initial)}</span>`;

      const presetName = presets.includes(currentUser.banner_preset) ? currentUser.banner_preset : "matrix";
      const hasCustomBanner = Boolean(
        currentUser.banner &&
        (currentUser.banner.startsWith("data:image/") || currentUser.banner.startsWith("http") || currentUser.banner.startsWith("assets/"))
      );
      const bannerBgStyle = hasCustomBanner
        ? `style="background-image: linear-gradient(180deg, rgba(2, 10, 3, 0.42) 0%, rgba(2, 10, 3, 0.78) 100%), url('${escapeHtml(currentUser.banner.startsWith("assets/") ? getApiPath(currentUser.banner) : currentUser.banner)}'); background-size: cover; background-position: center;"`
        : "";

      slot.innerHTML = `
        <a
          href="${getApiPath("p3rf1l.html")}"
          class="emr-account-pill logged-in has-user-banner preset-${presetName} ${isOnPerfil ? "active-profile" : ""}"
          ${bannerBgStyle}
          title="Acessar Meu Perfil & Fit Lab (${escapeHtml(currentUser.email)})"
        >
          ${avatarHtml}
          <span class="emr-account-name">${escapeHtml(displayName)}</span>
        </a>
      `;
    } else {
      slot.innerHTML = `
        <a
          href="${getApiPath("p3rf1l.html")}"
          class="emr-account-pill logged-out preset-matrix ${isOnPerfil ? "active-profile" : ""}"
          id="btn-header-google-login"
          title="Acessar seu Perfil & Fit Lab"
        >
          <span class="emr-header-avatar-initial">👤</span>
          <span>PERFIL</span>
        </a>
      `;
    }

    renderNotifDropdown();
    renderFriendsDropdown();
  }

  // ==========================================================================
  // 4. SISTEMA DE AMIZADES, BUSCA DE AMIGOS, SEGUIR E VER PERFIL PÚBLICO
  // ==========================================================================
  function getMyFriendsSet() {
    return new Set((currentUser && Array.isArray(currentUser.friends)) ? currentUser.friends : []);
  }

  function getMyFollowingSet() {
    return new Set((currentUser && Array.isArray(currentUser.following)) ? currentUser.following : []);
  }

  function getMyFollowersSet() {
    return new Set((currentUser && Array.isArray(currentUser.followers)) ? currentUser.followers : []);
  }

  async function executeSocialAction(subAction, targetId) {
    if (!currentUser || !currentUser.email) {
      window.location.href = getApiPath("p3rf1l.html");
      return;
    }

    try {
      const res = await fetch(getApiPath("api/users.php"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "social_action",
          sub_action: subAction,
          target_id: targetId,
          email: currentUser.email,
          token: currentUser.token || ""
        })
      });
      const data = await res.json();
      if (data && data.ok && data.user) {
        saveLocalSession(data.user, currentUser.token);
        if (Array.isArray(data.directory)) {
          publicDirectory = data.directory;
        }
        renderFriendsDropdown();
        updateProfileSocialPills();
        const openModal = document.getElementById("emr-public-profile-modal");
        if (openModal && !openModal.hasAttribute("hidden")) {
          const openUid = openModal.getAttribute("data-viewing-uid");
          if (openUid) openPublicUserProfileModal(openUid);
        }
      }
    } catch (e) {}
  }

  function updateProfileSocialPills() {
    const friendsCntEl   = document.getElementById("perfil-friends-count");
    const followersCntEl = document.getElementById("perfil-followers-count");
    const followingCntEl = document.getElementById("perfil-following-count");

    const fCount  = getMyFriendsSet().size;
    const flwrs   = getMyFollowersSet().size;
    const flwing  = getMyFollowingSet().size;

    if (friendsCntEl) friendsCntEl.textContent = String(fCount);
    if (followersCntEl) followersCntEl.textContent = String(flwrs);
    if (followingCntEl) followingCntEl.textContent = String(flwing);
  }

  function renderFriendsDropdown() {
    const badgeEl       = document.getElementById("emr-friends-badge");
    const listEl        = document.getElementById("emr-friends-list");
    const miniStatsEl   = document.getElementById("emr-friends-mini-stats");
    const cntFriends    = document.getElementById("ftab-count-friends");
    const cntDiscover   = document.getElementById("ftab-count-discover");
    const cntFollows    = document.getElementById("ftab-count-follows");

    const myId          = currentUser ? currentUser.id : "";
    const friendsSet    = getMyFriendsSet();
    const followingSet  = getMyFollowingSet();
    const followersSet  = getMyFollowersSet();

    if (badgeEl) {
      if (friendsSet.size > 0) {
        badgeEl.textContent = String(friendsSet.size);
        badgeEl.removeAttribute("hidden");
      } else {
        badgeEl.setAttribute("hidden", "");
      }
    }

    const otherUsers = publicDirectory.filter((u) => u && u.id && u.id !== myId);

    if (cntFriends) cntFriends.textContent = String(friendsSet.size);
    if (cntDiscover) cntDiscover.textContent = String(otherUsers.length);
    if (cntFollows) cntFollows.textContent = String(followingSet.size);

    if (miniStatsEl) {
      miniStatsEl.innerHTML = `
        <span><strong>${friendsSet.size}</strong> amigos</span> ·
        <span><strong>${followersSet.size}</strong> seguidores</span>
      `;
    }

    document.querySelectorAll(".emr-ftab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-ftab") === activeFriendsTab);
    });

    if (!listEl) return;

    const q = (friendsSearchQuery || "").trim().toLowerCase();

    let filtered = otherUsers.filter((u) => {
      if (activeFriendsTab === "friends" && !friendsSet.has(u.id)) return false;
      if (activeFriendsTab === "follows" && !followingSet.has(u.id) && !followersSet.has(u.id)) return false;
      if (!q) return true;
      const hay = [
        u.name || "",
        u.username || "",
        u.city || "",
        u.bio || "",
        ...(u.style_tags || [])
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      if (activeFriendsTab === "friends") {
        listEl.innerHTML = `
          <div class="emr-notif-empty">
            <p style="margin-bottom:10px;">Você ainda não adicionou amigos na sua lista.</p>
            <button type="button" class="btn-solid-green" id="btn-switch-to-discover" style="padding:7px 12px;font-size:0.75rem;">
              + PROCURAR AMIGOS PARA ADICIONAR
            </button>
          </div>
        `;
        const switchBtn = document.getElementById("btn-switch-to-discover");
        if (switchBtn) {
          switchBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            activeFriendsTab = "discover";
            renderFriendsDropdown();
          });
        }
        return;
      }
      listEl.innerHTML = `<div class="emr-notif-empty">Nenhum usuário encontrado para essa busca.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((u) => {
      const isFriend    = friendsSet.has(u.id);
      const isFollowing = followingSet.has(u.id);
      const followsMe   = followersSet.has(u.id);
      const initial     = String(u.name || u.username || "U").trim().charAt(0).toUpperCase();
      const avatarHtml  = u.picture
        ? `<img src="${escapeHtml(u.picture)}" alt="" class="emr-friend-avatar" referrerpolicy="no-referrer" />`
        : `<span class="emr-friend-avatar-initial">${escapeHtml(initial)}</span>`;

      const cityTag = u.city ? ` · 📍 ${escapeHtml(u.city)}` : "";
      const followsMeTag = followsMe ? `<span class="emr-follows-you-pill">SEGUE VOCÊ</span>` : "";

      return `
        <div class="emr-friend-item">
          <div class="emr-friend-main" data-view-profile="${escapeHtml(u.id)}" title="Clique para ver o perfil de ${escapeHtml(u.name)}">
            ${avatarHtml}
            <div class="emr-friend-info">
              <div class="emr-friend-name-row">
                <strong>${escapeHtml(u.name)}</strong>
                ${followsMeTag}
              </div>
              <span class="emr-friend-handle">@${escapeHtml(u.username)}${cityTag}</span>
              <span class="emr-friend-sub">${u.portfolio_count || (u.portfolio ? u.portfolio.length : 0)} projetos/fotos · ${u.brands_count || 0} marcas</span>
            </div>
          </div>

          <div class="emr-friend-actions">
            <button
              type="button"
              class="emr-f-btn view"
              data-view-profile="${escapeHtml(u.id)}"
              title="Ver perfil completo de ${escapeHtml(u.name)}"
            >
              👁️ PERFIL
            </button>
            <button
              type="button"
              class="emr-f-btn ${isFriend ? "active-friend" : "add-friend"}"
              data-friend-toggle="${escapeHtml(u.id)}"
              data-is-friend="${isFriend ? "1" : "0"}"
              title="${isFriend ? "Vocês são amigos (clique para remover)" : "Adicionar aos meus amigos"}"
            >
              ${isFriend ? "✓ AMIGO" : "+ AMIGO"}
            </button>
            <button
              type="button"
              class="emr-f-btn ${isFollowing ? "active-follow" : "follow"}"
              data-follow-toggle="${escapeHtml(u.id)}"
              title="${isFollowing ? "Deixar de seguir" : "Seguir este usuário"}"
            >
              ${isFollowing ? "✓ SEGUINDO" : "+ SEGUIR"}
            </button>
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll("[data-view-profile]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const uid = el.getAttribute("data-view-profile");
        const friendsDropdown = document.getElementById("emr-friends-dropdown");
        if (friendsDropdown) friendsDropdown.setAttribute("hidden", "");
        openPublicUserProfileModal(uid);
      });
    });

    listEl.querySelectorAll("[data-friend-toggle]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const uid = btn.getAttribute("data-friend-toggle");
        const isFr = btn.getAttribute("data-is-friend") === "1";
        await executeSocialAction(isFr ? "remove_friend" : "add_friend", uid);
      });
    });

    listEl.querySelectorAll("[data-follow-toggle]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const uid = btn.getAttribute("data-follow-toggle");
        await executeSocialAction("toggle_follow", uid);
      });
    });
  }

  // ==========================================================================
  // 5. MODAL DE VISUALIZAÇÃO DO PERFIL PÚBLICO DE UM AMIGO / USUÁRIO
  // ==========================================================================
  async function openPublicUserProfileModal(targetIdOrUsername) {
    await loadCatalogBrandsIfNeeded();

    const userObj = publicDirectory.find(
      (u) => u && (u.id === targetIdOrUsername || (u.username || "").toLowerCase() === String(targetIdOrUsername || "").toLowerCase())
    );
    if (!userObj) return;

    let modal = document.getElementById("emr-public-profile-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "emr-public-profile-modal";
      modal.className = "emr-public-profile-backdrop";
      document.body.appendChild(modal);

      modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.setAttribute("hidden", "");
      });
    }

    modal.setAttribute("data-viewing-uid", userObj.id);

    const friendsSet   = getMyFriendsSet();
    const followingSet = getMyFollowingSet();
    const isFriend     = friendsSet.has(userObj.id);
    const isFollowing  = followingSet.has(userObj.id);
    const isMe         = currentUser && currentUser.id === userObj.id;

    const presets = ["matrix", "darkwear", "chrome", "acid", "abyss"];
    const presetName = presets.includes(userObj.banner_preset) ? userObj.banner_preset : "matrix";
    const hasCustomBanner = Boolean(
      userObj.banner &&
      (userObj.banner.startsWith("data:image/") || userObj.banner.startsWith("http") || userObj.banner.startsWith("assets/"))
    );

    const initial = String(userObj.name || userObj.username || "U").trim().charAt(0).toUpperCase();
    const avatarHtml = userObj.picture
      ? `<img src="${escapeHtml(userObj.picture)}" alt="" class="perfil-avatar-img" referrerpolicy="no-referrer" />`
      : `<span class="perfil-avatar-fallback">${escapeHtml(initial)}</span>`;

    const tags = Array.isArray(userObj.style_tags) ? userObj.style_tags : [];
    const tagsHtml = tags.length > 0
      ? tags.map((t) => `<span class="perfil-style-badge">${escapeHtml(t)}</span>`).join("")
      : `<span class="perfil-style-badge">Membro Emorphosis</span>`;

    let sinceStr = "MEMBRO EMORPHOSIS";
    if (userObj.created_at) {
      const d = new Date(userObj.created_at);
      if (!isNaN(d.getTime())) sinceStr = "DESDE " + d.toLocaleDateString("pt-BR");
    }

    const cityHtml = userObj.city
      ? `<span class="perfil-meta-pill">📍 ${escapeHtml(userObj.city)}</span>`
      : "";

    let igHtml = "";
    if (userObj.instagram) {
      const cleanIg = userObj.instagram.trim().replace(/^@+/, "");
      igHtml = `<a href="https://www.instagram.com/${encodeURIComponent(cleanIg)}/" target="_blank" rel="noopener" class="perfil-meta-pill link">📸 @${escapeHtml(cleanIg)} ↗</a>`;
    }

    // Marcas em que o amigo está inscrito
    const friendSlugs = userObj.all_brands
      ? catalogBrands.slice(0, 18).map((b) => b.slug)
      : (Array.isArray(userObj.brands) ? userObj.brands : []);
    const friendBrandsObjs = friendSlugs.map((s) => catalogBySlug[s]).filter(Boolean);

    const brandsHtml = friendBrandsObjs.length > 0
      ? `<div class="pub-profile-brands-grid">
          ${friendBrandsObjs.map((b) => {
            const imgUrl = b.image || b.img || `assets/img/marcas/${b.slug}.jpg`;
            const igUrl = b.instagram || b.url || "m4rcas.html";
            return `
              <a href="${escapeHtml(igUrl)}" target="_blank" rel="noopener" class="pub-brand-chip">
                <img src="${escapeHtml(imgUrl)}" alt="" loading="lazy" />
                <div>
                  <strong>${escapeHtml(b.name)}</strong>
                  <span>@${escapeHtml(b.handle)}</span>
                </div>
              </a>
            `;
          }).join("")}
        </div>`
      : `<p class="pub-empty-note">Este usuário ainda não destacou marcas públicas no perfil.</p>`;

    // Vitrine de Fotos, Projetos & Trabalhos do amigo
    const friendPortfolio = Array.isArray(userObj.portfolio) ? userObj.portfolio : [];
    const portfolioHtml = friendPortfolio.length > 0
      ? `<div class="perfil-portfolio-grid pub-portfolio-grid">
          ${friendPortfolio.map((item, idx) => {
            const tMeta = getPortfolioTypeMeta(item.type);
            const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleDateString("pt-BR") : "";
            return `
              <article class="pf-showcase-card" data-pub-pf-idx="${idx}">
                ${item.image ? `
                  <div class="pf-card-thumb" data-pub-pf-zoom="${idx}" title="Clique para ampliar">
                    <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" loading="lazy" />
                    <span class="pf-zoom-hint">🔍 AMPLIAR</span>
                  </div>
                ` : ""}
                <div class="pf-card-body">
                  <div class="pf-card-meta-top">
                    <span class="pf-card-type-badge">${tMeta.icon} ${escapeHtml(tMeta.label)}</span>
                    ${dateStr ? `<span class="pf-card-date">${escapeHtml(dateStr)}</span>` : ""}
                  </div>
                  <h4 class="pf-card-title">${escapeHtml(item.title || "Projeto / Foto")}</h4>
                  ${item.description ? `<p class="pf-card-desc">${escapeHtml(item.description)}</p>` : ""}
                  <div class="pf-card-actions">
                    ${item.image ? `
                      <button type="button" class="mini-action-link" data-pub-pf-zoom="${idx}">
                        🔍 VER AMPLIADO
                      </button>
                    ` : ""}
                    ${item.link ? `
                      <a href="${escapeHtml(item.link)}" target="_blank" rel="noopener" class="mini-action-link">
                        ACESSAR PROJETO ↗
                      </a>
                    ` : ""}
                  </div>
                </div>
              </article>
            `;
          }).join("")}
        </div>`
      : `<p class="pub-empty-note">Este usuário ainda não adicionou fotos, projetos ou trabalhos na vitrine.</p>`;

    // Peças do Fit Lab do amigo
    const friendWardrobe = Array.isArray(userObj.wardrobe) ? userObj.wardrobe : [];
    const wardrobeHtml = friendWardrobe.length > 0
      ? `<div class="pub-profile-wardrobe-grid">
          ${friendWardrobe.map((w) => {
            const wImg = w.dataUrl || w.cutout || "";
            const wName = w.name || w.piecePt || "Peça Fit Lab";
            return `
              <div class="pub-wardrobe-card">
                <div class="pub-wardrobe-thumb">
                  ${wImg ? `<img src="${escapeHtml(wImg)}" alt="${escapeHtml(wName)}" />` : `<span>🧥</span>`}
                </div>
                <strong>${escapeHtml(wName)}</strong>
                <span>${escapeHtml(w.brand || "Acervo Pessoal")}</span>
              </div>
            `;
          }).join("")}
        </div>`
      : `<p class="pub-empty-note">Este usuário ainda não publicou recortes de roupas no Fit Lab.</p>`;

    const ownerIsCreator = isSiteOwnerUser(userObj);
    const effectiveProfileGame = (
      ownerIsCreator &&
      (!userObj.profile_game || userObj.profile_game.genre === "rpg" || userObj.profile_game.is_official_emorphosis)
    )
      ? Object.assign({
          genre: "rpg",
          is_official_emorphosis: true,
          visibility: "public",
          title: "METAMORPHOSIS // RUA VIVA",
          tagline: "Jogo Oficial da Emorphosis — arcade dinâmico sobre identidade, rolês noturnos, contracultura, ranking global anti-trapaça e chat mutante criado por todos.",
          theme: "matrix",
          grid_size: "ARCADE VIVO"
        }, userObj.profile_game || {}, { genre: "rpg", is_official_emorphosis: true, visibility: "public" })
      : userObj.profile_game;

    modal.innerHTML = `
      <div class="emr-public-profile-dialog glass-box" role="dialog" aria-modal="true">
        <!-- Banner do Perfil do Amigo -->
        <div class="perfil-banner-stage preset-${presetName}">
          ${hasCustomBanner ? `<img src="${escapeHtml(userObj.banner.startsWith("assets/") ? getApiPath(userObj.banner) : userObj.banner)}" alt="" class="perfil-banner-img" />` : ""}
          <div class="perfil-banner-overlay"></div>
          <div class="perfil-banner-actions">
            ${!isMe ? `
              <button
                type="button"
                class="perfil-banner-edit-btn ${isFriend ? "" : "primary"}"
                id="pub-modal-friend-btn"
              >
                ${isFriend ? "✓ AMIGOS (REMOVER)" : "👥 + ADICIONAR AMIGO"}
              </button>
              <button
                type="button"
                class="perfil-banner-edit-btn ${isFollowing ? "" : "primary"}"
                id="pub-modal-follow-btn"
              >
                ${isFollowing ? "✓ SEGUINDO" : "➕ SEGUIR"}
              </button>
            ` : ""}
            <button type="button" class="perfil-banner-edit-btn" id="pub-modal-close-btn">
              ✕ FECHAR
            </button>
          </div>
        </div>

        <!-- Corpo do Perfil do Amigo (Mesmo layout: Nome e @ ao lado da foto, Bio, Tags e Localização/Data abaixo das tags) -->
        <div class="perfil-showcase-body">
          <div class="perfil-identity-col">
            <div class="perfil-avatar-outer">
              <div class="perfil-avatar-wrap">
                ${avatarHtml}
              </div>
            </div>

            <div class="perfil-user-details">
              <div class="perfil-name-handle-row">
                <h2 class="perfil-user-name">${escapeHtml(userObj.name)}</h2>
                <span class="perfil-user-handle">@${escapeHtml(userObj.username)}</span>
              </div>

              <p class="perfil-user-bio ${userObj.bio ? "" : "is-placeholder"}">
                ${escapeHtml(userObj.bio || "Membro da comunidade Emorphosis.")}
              </p>

              <div class="perfil-style-tags-row">
                ${tagsHtml}
              </div>

              <!-- Localização, Data de Inscrição e Contadores abaixo das tags -->
              <div class="perfil-under-tags-meta">
                <span class="perfil-meta-pill">👥 <strong>${userObj.friends_count || 0}</strong> AMIGOS</span>
                <span class="perfil-meta-pill">📡 <strong>${userObj.followers_count || 0}</strong> SEGUIDORES · <strong>${userObj.following_count || 0}</strong> SEGUINDO</span>
                ${cityHtml}
                <span class="perfil-member-since">${escapeHtml(sinceStr)}</span>
                ${igHtml}
              </div>
            </div>
          </div>
        </div>

        <!-- Seções do Perfil do Amigo: Jogo Autoral do Perfil, Vitrine de Fotos/Projetos/Trabalhos, Fit Lab & Marcas Inscritas -->
        <div class="pub-profile-sections">
          ${
            effectiveProfileGame && effectiveProfileGame.visibility !== "draft" && (effectiveProfileGame.visibility !== "friends" || isFriend || isMe)
              ? `<div class="pub-profile-block">
                  <span class="section-kicker">${effectiveProfileGame.is_official_emorphosis ? "🎮 JOGO OFICIAL EMORPHOSIS · EXPLORAÇÃO &amp; LORE" : "🕹️ MATERIAL PRINCIPAL DO PERFIL · JOGO AUTORAL"}</span>
                  <h3 class="pub-block-title">Jogo do Perfil de ${escapeHtml(userObj.name)}</h3>
                  <div class="pg-feed-card">
                    <div class="pg-feed-card-top">
                      <span class="pg-feed-genre-badge">${escapeHtml((PG_GENRE_META[effectiveProfileGame.genre] && PG_GENRE_META[effectiveProfileGame.genre].label) || ("🕹️ " + String(effectiveProfileGame.genre || "parkour").toUpperCase()))}</span>
                      <span class="pg-feed-diff-badge">${effectiveProfileGame.is_official_emorphosis ? "🏆 RANKING + CHAT MUTANTE" : "Grade " + escapeHtml(effectiveProfileGame.grid_size || "16x10")}</span>
                    </div>
                    <h4>${escapeHtml(effectiveProfileGame.title || "Jogo Autoral de " + (userObj.name || "Membro"))}</h4>
                    <p>${escapeHtml(effectiveProfileGame.tagline || "Projeto de jogo criado no Estúdio Clique & Arraste do perfil.")}</p>
                    <div class="pg-feed-meta-row">
                      <span>${escapeHtml(PG_THEME_LABELS[effectiveProfileGame.theme] || ("Tema: " + (effectiveProfileGame.theme || "matrix")))}</span>
                      <span>${effectiveProfileGame.is_official_emorphosis ? "Arcade Dinâmico · Criado por @" + escapeHtml(userObj.username || "shdxwwww") : Object.keys(effectiveProfileGame.cells || {}).length + " blocos no mapa"}</span>
                    </div>
                    <button type="button" class="btn-solid-green pg-feed-play-btn" id="pub-modal-play-game-btn">
                      ▶ JOGAR ESTE JOGO AGORA
                    </button>
                  </div>
                  <div id="pub-modal-game-comments-mount" class="pub-modal-game-comments-wrap"></div>
                </div>`
              : ""
          }
          <div class="pub-profile-block">
            <span class="section-kicker">VITRINE DO PERFIL · FOTOS, PROJETOS &amp; TRABALHOS (${friendPortfolio.length})</span>
            <h3 class="pub-block-title">Fotos, Projetos &amp; Trabalhos de ${escapeHtml(userObj.name)}</h3>
            ${portfolioHtml}
          </div>

          <div class="pub-profile-block">
            <span class="section-kicker">FIT LAB · ACERVO DO USUÁRIO (${friendWardrobe.length})</span>
            <h3 class="pub-block-title">Peças Salvas no Fit Lab de ${escapeHtml(userObj.name)}</h3>
            ${wardrobeHtml}
          </div>

          <div class="pub-profile-block">
            <span class="section-kicker">RADAR DE MARCAS (${userObj.brands_count || 0})</span>
            <h3 class="pub-block-title">Marcas em que ${escapeHtml(userObj.name)} Está Inscrito</h3>
            ${brandsHtml}
          </div>
        </div>
      </div>
    `;

    modal.removeAttribute("hidden");

    const closeBtn = document.getElementById("pub-modal-close-btn");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => modal.setAttribute("hidden", ""));
    }

    const friendBtn = document.getElementById("pub-modal-friend-btn");
    if (friendBtn) {
      friendBtn.addEventListener("click", async () => {
        await executeSocialAction(isFriend ? "remove_friend" : "add_friend", userObj.id);
      });
    }

    const followBtn = document.getElementById("pub-modal-follow-btn");
    if (followBtn) {
      followBtn.addEventListener("click", async () => {
        await executeSocialAction("toggle_follow", userObj.id);
      });
    }

    const playGameBtn = document.getElementById("pub-modal-play-game-btn");
    if (playGameBtn && effectiveProfileGame) {
      playGameBtn.addEventListener("click", () => {
        openProfileGamePlayer(effectiveProfileGame, userObj);
      });
    }

    const pubCommentsMount = document.getElementById("pub-modal-game-comments-mount");
    if (pubCommentsMount && effectiveProfileGame) {
      withGameHub((hub) => {
        hub.mountGameCommentsWidget(pubCommentsMount, {
          ownerKey: userObj.id || userObj.username || "profile_game",
          ownerName: userObj.name || userObj.username || "Membro",
          gameTitle: effectiveProfileGame.title || ("Jogo Autoral de " + (userObj.name || "Membro")),
          isOwnProfilePage: isMe
        });
      });
    }

    modal.querySelectorAll("[data-pub-pf-zoom]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = Number(el.getAttribute("data-pub-pf-zoom"));
        if (friendPortfolio[idx]) {
          openPortfolioLightbox(friendPortfolio[idx], userObj.name);
        }
      });
    });
  }

  function renderNotifDropdown() {
    const badge = document.getElementById("emr-notif-badge");
    const listEl = document.getElementById("emr-notif-list");
    if (!badge || !listEl) return;

    const seenSet = new Set(getLocalSeenNotifs());
    const unread = newBrandsNotifs.filter((n) => !seenSet.has(n.id || n.slug));

    if (unread.length > 0) {
      badge.textContent = String(unread.length);
      badge.removeAttribute("hidden");
    } else {
      badge.setAttribute("hidden", "");
    }

    if (newBrandsNotifs.length === 0) {
      listEl.innerHTML = `<div class="emr-notif-empty">Nenhuma notificação de nova marca no momento.</div>`;
      return;
    }

    listEl.innerHTML = newBrandsNotifs.slice(0, 8).map((n) => {
      const isUnread = !seenSet.has(n.id || n.slug);
      const imgUrl = n.image ? getApiPath(n.image) : getApiPath("assets/img/favicon.png");
      return `
        <a
          href="${escapeHtml(n.instagram || getApiPath("m4rcas.html"))}"
          target="_blank"
          rel="noopener"
          class="emr-notif-item ${isUnread ? "unread" : ""}"
        >
          <img src="${escapeHtml(imgUrl)}" alt="" class="emr-notif-thumb" />
          <div class="emr-notif-info">
            <div class="emr-notif-item-top">
              <strong>${escapeHtml(n.name)}</strong>
              ${isUnread ? `<span class="emr-notif-new-pill">NOVA</span>` : ""}
            </div>
            <span class="emr-notif-handle">@${escapeHtml(n.handle || n.slug)}</span>
            <span class="emr-notif-msg">Nova marca adicionada ao catálogo Emorphosis!</span>
          </div>
        </a>
      `;
    }).join("");
  }

  // ==========================================================================
  // 6. AUTENTICAÇÃO GOOGLE (JWT OFICIAL OU LOGIN DIRETO)
  // ==========================================================================
  async function performGoogleAccountLogin(payload) {
    try {
      const localPieces = await readLocalWardrobePieces();
      const compressedWardrobe = await Promise.all(localPieces.slice(0, 30).map(compressPieceForServer));

      const res = await fetch(getApiPath("api/users.php"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "google_login",
          ...payload,
          wardrobe: compressedWardrobe
        })
      });
      const data = await res.json();
      if (!data || !data.ok || !data.user) {
        return {
          ok: false,
          error: (data && data.error) || "Não foi possível entrar. Verifique seu e-mail e senha."
        };
      }

      if (typeof payload.notify_new_brands === "boolean" && payload.notify_new_brands !== data.user.notify_new_brands) {
        data.user.notify_new_brands = payload.notify_new_brands;
      }

      saveLocalSession(data.user, data.token || "");
      if (Array.isArray(data.new_brands)) {
        newBrandsNotifs = data.new_brands;
      }
      if (Array.isArray(data.directory)) {
        publicDirectory = data.directory;
      }

      if (Array.isArray(data.user.wardrobe)) {
        for (const piece of data.user.wardrobe) {
          if (piece && piece.id && (piece.dataUrl || piece.cutout)) {
            await saveLocalWardrobePiece(piece);
          }
        }
      }

      updateHeaderAuthWidget();
      if (document.body.classList.contains("page-perfil")) {
        await renderPerfilPage();
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: "Erro de conexão ao autenticar. Tente novamente." };
    }
  }

  function renderOfficialGoogleButton(containerId) {
    if (!googleClientId) return;
    const slot = document.getElementById(containerId);
    if (!slot) return;

    function initGsi() {
      if (!window.google || !window.google.accounts || !window.google.accounts.id) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (response && response.credential) {
            await performGoogleAccountLogin({ credential: response.credential });
          }
        }
      });
      slot.removeAttribute("hidden");
      window.google.accounts.id.renderButton(slot, {
        theme: "filled_black",
        size: "large",
        shape: "rectangular",
        text: "continue_with",
        width: 320
      });
    }

    if (window.google && window.google.accounts) {
      initGsi();
    } else if (!document.getElementById("google-gsi-client-script")) {
      const s = document.createElement("script");
      s.id = "google-gsi-client-script";
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.defer = true;
      s.onload = initGsi;
      document.head.appendChild(s);
    }
  }

  // ==========================================================================
  // 7. PÁGINA DE PERFIL (p3rf1l.html): RENDERIZAÇÃO DO BANNER, FOTO, BIO E FIT LAB
  // ==========================================================================
  async function loadCatalogBrandsIfNeeded() {
    if (catalogBrands.length > 0) return;
    try {
      const res = await fetch(getApiPath("assets/data/marcas.json?v=20261205b"));
      const list = await res.json();
      if (Array.isArray(list)) {
        catalogBrands = list;
        catalogBySlug = {};
        list.forEach((b) => {
          if (b && b.slug) catalogBySlug[b.slug] = b;
        });
      }
    } catch (e) {}
  }

  function isGifImageFile(file) {
    if (!file) return false;
    const type = String(file.type || "").toLowerCase();
    const name = String(file.name || "").toLowerCase();
    return type === "image/gif" || name.endsWith(".gif");
  }

  async function uploadBannerGifToServer(file) {
    if (!file) throw new Error("Arquivo inválido");
    if (file.size > 10 * 1024 * 1024) {
      throw new Error("O GIF precisa ter no máximo 10 MB.");
    }
    if (currentUser && currentUser.email) {
      const formData = new FormData();
      formData.append("action", "upload_banner_gif");
      formData.append("email", currentUser.email);
      formData.append("token", currentUser.token || "");
      formData.append("banner_file", file, file.name || "banner.gif");

      const res = await fetch(getApiPath("api/users.php"), {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (data && data.ok && data.banner_url) {
        if (data.user) {
          saveLocalSession(data.user, currentUser.token);
        }
        if (Array.isArray(data.directory)) {
          publicDirectory = data.directory;
        }
        return data.banner_url;
      }
      throw new Error((data && data.error) || "Falha ao enviar GIF para o servidor.");
    }
    // Fallback local caso não tenha e-mail
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => resolve(String(ev.target.result || ""));
      reader.onerror = () => reject(new Error("Falha ao ler GIF"));
      reader.readAsDataURL(file);
    });
  }

  function applyBannerVisual(stageEl, imgEl, bannerUrl, presetName) {
    if (!stageEl) return;
    const presets = ["matrix", "darkwear", "chrome", "acid", "abyss"];
    presets.forEach((p) => stageEl.classList.remove("preset-" + p));
    const chosenPreset = presets.includes(presetName) ? presetName : "matrix";
    stageEl.classList.add("preset-" + chosenPreset);

    if (imgEl) {
      if (bannerUrl && (bannerUrl.startsWith("data:image/") || bannerUrl.startsWith("http") || bannerUrl.startsWith("assets/"))) {
        imgEl.src = bannerUrl.startsWith("assets/") ? getApiPath(bannerUrl) : bannerUrl;
        imgEl.removeAttribute("hidden");
      } else {
        imgEl.src = "";
        imgEl.setAttribute("hidden", "");
      }
    }
  }

  async function renderPerfilPage() {
    const authGate = document.getElementById("perfil-auth-gate");
    const dashboard = document.getElementById("perfil-dashboard");
    if (!authGate || !dashboard) return;

    await loadCatalogBrandsIfNeeded();

    if (!currentUser || !currentUser.email) {
      authGate.removeAttribute("hidden");
      dashboard.setAttribute("hidden", "");
      renderOfficialGoogleButton("perfil-gsi-button-slot");
      return;
    }

    authGate.setAttribute("hidden", "");
    dashboard.removeAttribute("hidden");

    const nameEl       = document.getElementById("perfil-user-name");
    const handleEl     = document.getElementById("perfil-user-handle");
    const emailEl      = document.getElementById("perfil-user-email");
    const sinceEl      = document.getElementById("perfil-member-since");
    const cityEl       = document.getElementById("perfil-user-city");
    const igEl         = document.getElementById("perfil-user-ig");
    const bioEl        = document.getElementById("perfil-user-bio");
    const tagsRowEl    = document.getElementById("perfil-user-style-tags");
    const avatarWrap   = document.getElementById("perfil-avatar-wrap");
    const bannerStage  = document.getElementById("perfil-banner-stage");
    const bannerImg    = document.getElementById("perfil-banner-img");

    const displayName  = currentUser.name || currentUser.email.split("@")[0];
    const handle       = (currentUser.username || currentUser.email.split("@")[0]).replace(/^@+/, "");

    if (nameEl) nameEl.textContent = displayName;
    if (handleEl) handleEl.textContent = "@" + handle;
    if (emailEl) emailEl.textContent = currentUser.email;

    if (sinceEl && currentUser.created_at) {
      const d = new Date(currentUser.created_at);
      if (!isNaN(d.getTime())) {
        sinceEl.textContent = "DESDE " + d.toLocaleDateString("pt-BR");
      }
    }

    if (cityEl) {
      if (currentUser.city && currentUser.city.trim()) {
        cityEl.textContent = "📍 " + currentUser.city.trim();
        cityEl.removeAttribute("hidden");
      } else {
        cityEl.setAttribute("hidden", "");
      }
    }

    if (igEl) {
      if (currentUser.instagram && currentUser.instagram.trim()) {
        const cleanIg = currentUser.instagram.trim().replace(/^@+/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/$/, "");
        igEl.textContent = "📸 @" + cleanIg + " ↗";
        igEl.href = "https://www.instagram.com/" + encodeURIComponent(cleanIg) + "/";
        igEl.removeAttribute("hidden");
      } else {
        igEl.setAttribute("hidden", "");
      }
    }

    if (bioEl) {
      if (currentUser.bio && currentUser.bio.trim()) {
        bioEl.textContent = currentUser.bio.trim();
        bioEl.classList.remove("is-placeholder");
      } else {
        bioEl.textContent = "Clique em ⚙️ Configurar Perfil para adicionar sua bio, foto de perfil, banner personalizado e tags de estética.";
        bioEl.classList.add("is-placeholder");
      }
    }

    if (tagsRowEl) {
      const tags = Array.isArray(currentUser.style_tags) ? currentUser.style_tags : [];
      tagsRowEl.innerHTML = tags.map((t) => `<span class="perfil-style-badge">${escapeHtml(t)}</span>`).join("");
    }

    if (avatarWrap) {
      const initial = String(displayName || "U").trim().charAt(0).toUpperCase();
      avatarWrap.innerHTML = currentUser.picture
        ? `<img src="${escapeHtml(currentUser.picture)}" alt="" class="perfil-avatar-img" referrerpolicy="no-referrer" />`
        : `<span class="perfil-avatar-fallback">${escapeHtml(initial)}</span>`;
    }

    applyBannerVisual(
      bannerStage,
      bannerImg,
      currentUser.banner || "",
      currentUser.banner_preset || "matrix"
    );

    updateProfileSocialPills();

    const toggleNewBrands = document.getElementById("toggle-notify-new-brands");
    const toggleDrops = document.getElementById("toggle-notify-drops");
    if (toggleNewBrands) toggleNewBrands.checked = currentUser.notify_new_brands !== false;
    if (toggleDrops) toggleDrops.checked = currentUser.notify_drops !== false;

    renderPerfilPortfolioSection();
    renderPerfilSubscribedBrandsSection();
    if (typeof window.emorphosisReloadFitLabWardrobe === "function") {
      await window.emorphosisReloadFitLabWardrobe();
    }
    renderPerfilNewBrandsSection();
    if (typeof loadUserProfileGameIntoStudio === "function") {
      loadUserProfileGameIntoStudio();
    }
    withGameHub((hub) => hub.refreshOwnProfileComments());
  }

  function renderPerfilPortfolioSection() {
    const grid = document.getElementById("perfil-portfolio-grid");
    const badge = document.getElementById("perfil-portfolio-counter-badge");
    if (!grid) return;

    const allItems = (currentUser && Array.isArray(currentUser.portfolio)) ? currentUser.portfolio : [];
    if (badge) {
      badge.textContent = `${allItems.length} publicação(ões) em display`;
    }

    const filtered = activePortfolioFilter === "all"
      ? allItems
      : allItems.filter((it) => (it.type || "foto") === activePortfolioFilter);

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="perfil-empty-box" style="grid-column: 1 / -1;">
          <p>Você ainda não adicionou fotos, projetos ou trabalhos nesta categoria da sua vitrine pública.</p>
          <button type="button" class="btn-solid-green" id="btn-empty-open-pf-creator">
            + PUBLICAR MINHA PRIMEIRA FOTO, PROJETO OU TRABALHO
          </button>
        </div>
      `;
      const btnOpen = document.getElementById("btn-empty-open-pf-creator");
      if (btnOpen) {
        btnOpen.addEventListener("click", () => {
          const creator = document.getElementById("perfil-portfolio-creator");
          if (creator) {
            creator.removeAttribute("hidden");
            creator.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        });
      }
      return;
    }

    grid.innerHTML = filtered.map((item) => {
      const tMeta = getPortfolioTypeMeta(item.type);
      const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleDateString("pt-BR") : "";
      return `
        <article class="pf-showcase-card">
          ${item.image ? `
            <div class="pf-card-thumb" data-pf-zoom-id="${escapeHtml(item.id)}" title="Clique para ampliar">
              <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" loading="lazy" />
              <span class="pf-zoom-hint">🔍 AMPLIAR</span>
            </div>
          ` : ""}
          <div class="pf-card-body">
            <div class="pf-card-meta-top">
              <span class="pf-card-type-badge">${tMeta.icon} ${escapeHtml(tMeta.label)}</span>
              ${dateStr ? `<span class="pf-card-date">${escapeHtml(dateStr)}</span>` : ""}
            </div>
            <h3 class="pf-card-title">${escapeHtml(item.title || "Projeto / Foto")}</h3>
            ${item.description ? `<p class="pf-card-desc">${escapeHtml(item.description)}</p>` : ""}
            <div class="pf-card-actions">
              <div class="pf-card-actions-left">
                ${item.image ? `
                  <button type="button" class="mini-action-link" data-pf-zoom-id="${escapeHtml(item.id)}">
                    🔍 AMPLIAR
                  </button>
                ` : ""}
                ${item.link ? `
                  <a href="${escapeHtml(item.link)}" target="_blank" rel="noopener" class="mini-action-link">
                    ACESSAR PROJETO ↗
                  </a>
                ` : ""}
              </div>
              <button
                type="button"
                class="mini-remove-btn"
                data-pf-delete-id="${escapeHtml(item.id)}"
                title="Remover da minha vitrine"
              >
                🗑️ Excluir
              </button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll("[data-pf-zoom-id]").forEach((el) => {
      el.addEventListener("click", () => {
        const pid = el.getAttribute("data-pf-zoom-id");
        const found = allItems.find((it) => it && it.id === pid);
        if (found) openPortfolioLightbox(found, currentUser ? currentUser.name : "");
      });
    });

    grid.querySelectorAll("[data-pf-delete-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pid = btn.getAttribute("data-pf-delete-id");
        if (!currentUser || !pid) return;
        currentUser.portfolio = (currentUser.portfolio || []).filter((it) => it && it.id !== pid);
        saveLocalSession(currentUser, currentUser.token);
        renderPerfilPortfolioSection();
        try {
          const res = await fetch(getApiPath("api/users.php"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "delete_portfolio_item",
              email: currentUser.email,
              token: currentUser.token || "",
              item_id: pid
            })
          });
          const data = await res.json();
          if (data && data.ok && data.user) {
            saveLocalSession(data.user, currentUser.token);
            if (Array.isArray(data.directory)) publicDirectory = data.directory;
            renderPerfilPortfolioSection();
          }
        } catch (e) {}
      });
    });
  }

  // ==========================================================================
  // 8. EDITOR DE CONFIGURAÇÃO DE PERFIL (FOTO, BANNER, BIO, TAGS)
  // ==========================================================================
  function populateSettingsDrawerFromUser() {
    if (!currentUser) return;
    draftAvatarDataUrl = currentUser.picture || "";
    draftBannerDataUrl = currentUser.banner || "";
    draftBannerPreset  = currentUser.banner_preset || "matrix";
    draftStyleTags     = new Set(Array.isArray(currentUser.style_tags) ? currentUser.style_tags : []);

    const nameIn  = document.getElementById("edit-profile-name");
    const userIn  = document.getElementById("edit-profile-username");
    const cityIn  = document.getElementById("edit-profile-city");
    const igIn    = document.getElementById("edit-profile-instagram");
    const bioIn   = document.getElementById("edit-profile-bio");
    const bioCnt  = document.getElementById("bio-char-counter");

    if (nameIn) nameIn.value = currentUser.name || "";
    if (userIn) userIn.value = (currentUser.username || currentUser.email.split("@")[0]).replace(/^@+/, "");
    if (cityIn) cityIn.value = currentUser.city || "";
    if (igIn) igIn.value = currentUser.instagram ? "@" + currentUser.instagram.replace(/^@+/, "") : "";
    if (bioIn) {
      bioIn.value = currentUser.bio || "";
      if (bioCnt) bioCnt.textContent = `${bioIn.value.length} / 280`;
    }

    updateSettingsAvatarPreview();
    updateSettingsBannerPreview();

    document.querySelectorAll("#banner-presets-row .banner-preset-chip").forEach((btn) => {
      const p = btn.getAttribute("data-bpreset");
      btn.classList.toggle("active", p === draftBannerPreset && !draftBannerDataUrl);
    });

    document.querySelectorAll("#settings-style-chips .style-tag-chip").forEach((chip) => {
      const tag = chip.getAttribute("data-stag");
      chip.classList.toggle("active", draftStyleTags.has(tag));
    });
  }

  function updateSettingsAvatarPreview() {
    const prev = document.getElementById("settings-avatar-preview");
    if (!prev) return;
    const initial = String((currentUser && currentUser.name) || "U").trim().charAt(0).toUpperCase();
    if (draftAvatarDataUrl) {
      prev.innerHTML = `<img src="${escapeHtml(draftAvatarDataUrl)}" alt="Prévia da foto" />`;
    } else {
      prev.innerHTML = `<span>${escapeHtml(initial)}</span>`;
    }
  }

  function updateSettingsBannerPreview() {
    const stage = document.getElementById("settings-banner-preview");
    const img   = document.getElementById("settings-banner-preview-img");
    applyBannerVisual(stage, img, draftBannerDataUrl, draftBannerPreset);
  }

  async function saveProfileCustomizationToServer(partialFields) {
    if (!currentUser || !currentUser.email) return false;
    const updatedUser = {
      ...currentUser,
      ...partialFields
    };
    saveLocalSession(updatedUser, currentUser.token);
    updateHeaderAuthWidget();
    await renderPerfilPage();

    try {
      const res = await fetch(getApiPath("api/users.php"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_profile",
          email: currentUser.email,
          token: currentUser.token || "",
          ...partialFields
        })
      });
      const data = await res.json();
      if (data && data.ok && data.user) {
        saveLocalSession(data.user, currentUser.token);
        if (Array.isArray(data.directory)) publicDirectory = data.directory;
        updateHeaderAuthWidget();
        await renderPerfilPage();
        return true;
      }
    } catch (e) {}
    return true;
  }

  function getUserSubscribedSlugs() {
    if (!currentUser) return [];
    if (currentUser.all_brands) {
      return catalogBrands.map((b) => b.slug);
    }
    return Array.isArray(currentUser.brands) ? currentUser.brands : [];
  }

  function renderPerfilSubscribedBrandsSection() {
    const grid = document.getElementById("perfil-subscribed-grid");
    const counterBadge = document.getElementById("perfil-sub-counter-badge");
    const kpiSub = document.getElementById("kpi-subscribed-count");
    if (!grid) return;

    const slugs = getUserSubscribedSlugs();
    const count = slugs.length;
    if (counterBadge) {
      counterBadge.textContent = currentUser && currentUser.all_brands
        ? `★ TODAS AS ${count} MARCAS`
        : `${count} marca(s) inscrita(s)`;
    }
    if (kpiSub) kpiSub.textContent = String(count);

    renderPerfilBrandPickerGrid();

    if (count === 0) {
      grid.innerHTML = `
        <div class="perfil-empty-box">
          <p>Você ainda não está inscrito em nenhuma marca específica.</p>
          <button type="button" class="btn-solid-green" id="btn-empty-open-picker">
            + ESCOLHER MARCAS PARA ME INSCREVER
          </button>
        </div>
      `;
      const btnOpen = document.getElementById("btn-empty-open-picker");
      if (btnOpen) {
        btnOpen.addEventListener("click", () => {
          const drawer = document.getElementById("perfil-brand-picker-drawer");
          if (drawer) drawer.removeAttribute("hidden");
        });
      }
      return;
    }

    const subscribedBrands = slugs
      .map((s) => catalogBySlug[s])
      .filter(Boolean);

    grid.innerHTML = subscribedBrands.map((b) => {
      const cats = Array.isArray(b.categories) ? b.categories.join(" · ").toUpperCase() : "ROUPAS";
      const avgTag = b.price_avg ? `MÉDIA R$ ${b.price_avg}` : "DROP / AUTORAL";
      const imgUrl = b.image || b.img || `assets/img/marcas/${b.slug}.jpg`;
      const igUrl = b.instagram || b.url || "m4rcas.html";
      return `
        <article class="perfil-brand-card">
          <a href="marca.html?slug=${encodeURIComponent(b.slug)}" class="perfil-brand-thumb-link">
            <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(b.name)}" loading="lazy" class="perfil-brand-img" />
          </a>
          <div class="perfil-brand-body">
            <div class="perfil-brand-top">
              <h3 class="perfil-brand-name">${escapeHtml(b.name)}</h3>
              <span class="perfil-brand-price">${escapeHtml(avgTag)}</span>
            </div>
            <span class="perfil-brand-handle">@${escapeHtml(b.handle)}</span>
            <span class="perfil-brand-cats">${escapeHtml(cats)}</span>
            <div class="perfil-brand-actions">
              <a href="${escapeHtml(igUrl)}" target="_blank" rel="noopener" class="mini-action-link">INSTAGRAM ↗</a>
              <button type="button" class="mini-remove-btn" data-unsub-brand="${escapeHtml(b.slug)}">
                ✕ Remover
              </button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll("[data-unsub-brand]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const slugToRemove = btn.getAttribute("data-unsub-brand");
        const nextSlugs = getUserSubscribedSlugs().filter((s) => s !== slugToRemove);
        currentUser.all_brands = false;
        currentUser.brands = nextSlugs;
        saveLocalSession(currentUser, currentUser.token);
        renderPerfilSubscribedBrandsSection();
        renderPerfilNewBrandsSection();
        await window.emorphosisSyncUserBrands(nextSlugs, false);
      });
    });
  }

  function renderPerfilBrandPickerGrid() {
    const pickerGrid = document.getElementById("perfil-brands-picker-grid");
    if (!pickerGrid) return;

    const searchInput = document.getElementById("perfil-brand-picker-search");
    const q = searchInput ? searchInput.value.trim().toLowerCase() : "";
    const selectedSet = new Set(getUserSubscribedSlugs());

    const filtered = catalogBrands.filter((b) => {
      if (!q) return true;
      return `${b.name} ${b.handle} ${(b.categories || []).join(" ")}`.toLowerCase().includes(q);
    });

    pickerGrid.innerHTML = filtered.map((b) => {
      const isSelected = selectedSet.has(b.slug);
      const imgUrl = b.image || b.img || `assets/img/marcas/${b.slug}.jpg`;
      return `
        <button
          type="button"
          class="sub-brand-chip ${isSelected ? "selected" : ""}"
          data-picker-slug="${escapeHtml(b.slug)}"
          aria-pressed="${isSelected ? "true" : "false"}"
        >
          <img src="${escapeHtml(imgUrl)}" alt="" loading="lazy" />
          <span class="sub-chip-name">${escapeHtml(b.name)}</span>
          <span class="sub-chip-check">${isSelected ? "✓" : "+"}</span>
        </button>
      `;
    }).join("");

    pickerGrid.querySelectorAll("[data-picker-slug]").forEach((chip) => {
      chip.addEventListener("click", async () => {
        const slug = chip.getAttribute("data-picker-slug");
        const curr = new Set(getUserSubscribedSlugs());
        if (curr.has(slug)) {
          curr.delete(slug);
          currentUser.all_brands = false;
        } else {
          curr.add(slug);
        }
        currentUser.brands = Array.from(curr);
        saveLocalSession(currentUser, currentUser.token);
        renderPerfilSubscribedBrandsSection();
        renderPerfilNewBrandsSection();
        await window.emorphosisSyncUserBrands(currentUser.brands, currentUser.all_brands);
      });
    });
  }

  function renderPerfilNewBrandsSection() {
    const grid = document.getElementById("perfil-new-brands-grid");
    const kpiNew = document.getElementById("kpi-newbrands-count");
    if (!grid) return;

    const seenSet = new Set(getLocalSeenNotifs());
    if (kpiNew) kpiNew.textContent = String(newBrandsNotifs.length);

    if (newBrandsNotifs.length === 0) {
      grid.innerHTML = `<div class="perfil-empty-box">Nenhuma nova marca registrada recentemente.</div>`;
      return;
    }

    const subscribedSet = new Set(getUserSubscribedSlugs());

    grid.innerHTML = newBrandsNotifs.map((n) => {
      const isUnread = !seenSet.has(n.id || n.slug);
      const isSub = subscribedSet.has(n.slug);
      const cats = Array.isArray(n.categories) ? n.categories.join(" · ").toUpperCase() : "MODA INDEPENDENTE";
      return `
        <article class="perfil-newbrand-card ${isUnread ? "is-unread" : ""}">
          <div class="newbrand-card-top">
            <span class="newbrand-pill">${isUnread ? "⚡ NOVA MARCA NO SITE" : "✓ ADICIONADA RECENTEMENTE"}</span>
            <span class="newbrand-date">${escapeHtml(n.added_br || "Recente")}</span>
          </div>
          <div class="newbrand-card-main">
            <img src="${escapeHtml(n.image || "assets/img/favicon.png")}" alt="${escapeHtml(n.name)}" class="newbrand-logo" />
            <div class="newbrand-meta">
              <h3>${escapeHtml(n.name)}</h3>
              <span class="newbrand-handle">@${escapeHtml(n.handle || n.slug)}</span>
              <span class="newbrand-cats">${escapeHtml(cats)}</span>
            </div>
          </div>
          <div class="newbrand-card-actions">
            <a href="${escapeHtml(n.instagram || "m4rcas.html")}" target="_blank" rel="noopener" class="reset-quiz-btn">
              VER INSTAGRAM ↗
            </a>
            <button
              type="button"
              class="${isSub ? "reset-quiz-btn" : "btn-solid-green"}"
              data-sub-newbrand="${escapeHtml(n.slug)}"
            >
              ${isSub ? "✓ JÁ INSCRITO" : "+ INSCREVER-SE"}
            </button>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll("[data-sub-newbrand]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const slug = btn.getAttribute("data-sub-newbrand");
        if (!currentUser) return;
        const curr = new Set(getUserSubscribedSlugs());
        if (curr.has(slug)) {
          curr.delete(slug);
          currentUser.all_brands = false;
        } else {
          curr.add(slug);
        }
        currentUser.brands = Array.from(curr);
        saveLocalSession(currentUser, currentUser.token);
        renderPerfilSubscribedBrandsSection();
        renderPerfilNewBrandsSection();
        await window.emorphosisSyncUserBrands(currentUser.brands, currentUser.all_brands);
      });
    });
  }

  // ==========================================================================
  // 9. EVENTOS INTERATIVOS DA PÁGINA DE PERFIL
  // ==========================================================================
  function initPerfilEvents() {
    const loginForm = document.getElementById("perfil-google-login-form");
    const btnTogglePwd = document.getElementById("btn-toggle-login-password");
    const loginPwdInput = document.getElementById("google-login-password");

    if (btnTogglePwd && loginPwdInput) {
      btnTogglePwd.addEventListener("click", () => {
        const isPwd = loginPwdInput.type === "password";
        loginPwdInput.type = isPwd ? "text" : "password";
        btnTogglePwd.textContent = isPwd ? "🙈" : "👁️";
      });
    }

    if (loginForm) {
      loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = document.getElementById("google-login-name").value.trim();
        const email = document.getElementById("google-login-email").value.trim();
        const password = loginPwdInput ? loginPwdInput.value : "";
        const notify = document.getElementById("google-login-notify-brands").checked;
        const fb = document.getElementById("perfil-login-feedback");

        if (password.trim().length < 4) {
          fb.textContent = "A senha deve ter pelo menos 4 caracteres.";
          fb.className = "form-feedback err";
          return;
        }

        fb.textContent = "Autenticando e sincronizando perfil...";
        fb.className = "form-feedback";
        const result = await performGoogleAccountLogin({
          name,
          email,
          password,
          notify_new_brands: notify
        });
        if (!result || !result.ok) {
          fb.textContent = (result && result.error) || "Não foi possível entrar. Verifique seu e-mail e senha.";
          fb.className = "form-feedback err";
        }
      });
    }

    // Atalhos nos selos de Amigos e Seguidores dentro do card do perfil
    const openFriendsPill = document.getElementById("perfil-open-friends-pill");
    if (openFriendsPill) {
      openFriendsPill.addEventListener("click", (e) => {
        e.stopPropagation();
        activeFriendsTab = "friends";
        const friendsDropdown = document.getElementById("emr-friends-dropdown");
        if (friendsDropdown) {
          friendsDropdown.removeAttribute("hidden");
          renderFriendsDropdown();
        }
      });
    }

    const openFollowersPill = document.getElementById("perfil-open-followers-pill");
    if (openFollowersPill) {
      openFollowersPill.addEventListener("click", (e) => {
        e.stopPropagation();
        activeFriendsTab = "follows";
        const friendsDropdown = document.getElementById("emr-friends-dropdown");
        if (friendsDropdown) {
          friendsDropdown.removeAttribute("hidden");
          renderFriendsDropdown();
        }
      });
    }

    // Troca rápida de Foto de Usuário clicando no ícone 📷 no avatar
    const btnQuickAvatar = document.getElementById("btn-quick-change-avatar");
    const quickAvatarInput = document.getElementById("quick-avatar-file-input");
    if (btnQuickAvatar && quickAvatarInput) {
      btnQuickAvatar.addEventListener("click", () => quickAvatarInput.click());
      quickAvatarInput.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = "";
        if (!file) return;
        try {
          const dataUrl = await resizeAndCropImageFile(file, 256, 256, 0.88);
          await saveProfileCustomizationToServer({ picture: dataUrl });
        } catch (err) {}
      });
    }

    // Troca rápida de Banner clicando em 🖼️ TROCAR BANNER (IMG / GIF) no topo do perfil
    const btnQuickBanner = document.getElementById("btn-quick-change-banner");
    const quickBannerInput = document.getElementById("quick-banner-file-input");
    if (btnQuickBanner && quickBannerInput) {
      btnQuickBanner.addEventListener("click", () => quickBannerInput.click());
      quickBannerInput.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = "";
        if (!file) return;
        try {
          if (isGifImageFile(file)) {
            const origLabel = btnQuickBanner.textContent;
            btnQuickBanner.textContent = "⏳ ENVIANDO GIF...";
            btnQuickBanner.disabled = true;
            try {
              const gifUrl = await uploadBannerGifToServer(file);
              draftBannerDataUrl = gifUrl;
              updateHeaderAuthWidget();
              await renderPerfilPage();
              btnQuickBanner.textContent = "✓ GIF APLICADO!";
              setTimeout(() => { btnQuickBanner.textContent = origLabel; }, 1800);
            } catch (gifErr) {
              alert(gifErr.message || "Não foi possível enviar o GIF (máximo 10 MB).");
              btnQuickBanner.textContent = origLabel;
            } finally {
              btnQuickBanner.disabled = false;
            }
          } else {
            const dataUrl = await resizeAndCropImageFile(file, 1200, 340, 0.84);
            await saveProfileCustomizationToServer({ banner: dataUrl });
          }
        } catch (err) {}
      });
    }

    // Abrir / Fechar Painel Completo de Configuração do Perfil
    const settingsDrawer = document.getElementById("perfil-settings-drawer");
    const openBtns = [
      document.getElementById("btn-open-profile-settings")
    ];
    const closeBtns = [
      document.getElementById("btn-close-profile-settings"),
      document.getElementById("btn-cancel-profile-settings")
    ];

    openBtns.forEach((btn) => {
      if (!btn) return;
      btn.addEventListener("click", () => {
        if (!settingsDrawer) return;
        const isHidden = settingsDrawer.hasAttribute("hidden");
        if (isHidden) {
          populateSettingsDrawerFromUser();
          settingsDrawer.removeAttribute("hidden");
          settingsDrawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
        } else {
          settingsDrawer.setAttribute("hidden", "");
        }
      });
    });

    closeBtns.forEach((btn) => {
      if (!btn) return;
      btn.addEventListener("click", () => {
        if (settingsDrawer) settingsDrawer.setAttribute("hidden", "");
      });
    });

    const settingsAvatarIn = document.getElementById("settings-avatar-input");
    if (settingsAvatarIn) {
      settingsAvatarIn.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = "";
        if (!file) return;
        try {
          draftAvatarDataUrl = await resizeAndCropImageFile(file, 256, 256, 0.88);
          updateSettingsAvatarPreview();
        } catch (err) {}
      });
    }

    const btnRemoveAvatar = document.getElementById("btn-remove-custom-avatar");
    if (btnRemoveAvatar) {
      btnRemoveAvatar.addEventListener("click", () => {
        draftAvatarDataUrl = "";
        updateSettingsAvatarPreview();
      });
    }

    const settingsBannerIn = document.getElementById("settings-banner-input");
    if (settingsBannerIn) {
      settingsBannerIn.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = "";
        if (!file) return;
        const fb = document.getElementById("perfil-settings-feedback");
        try {
          if (isGifImageFile(file)) {
            if (fb) {
              fb.textContent = "⏳ Enviando GIF animado para o banner...";
              fb.className = "form-feedback";
            }
            const gifUrl = await uploadBannerGifToServer(file);
            draftBannerDataUrl = gifUrl;
            updateSettingsBannerPreview();
            updateHeaderAuthWidget();
            document.querySelectorAll("#banner-presets-row .banner-preset-chip").forEach((b) => b.classList.remove("active"));
            if (fb) {
              fb.textContent = "✓ GIF animado carregado! Clique em Salvar para confirmar ou continue editando.";
              fb.className = "form-feedback ok";
            }
          } else {
            draftBannerDataUrl = await resizeAndCropImageFile(file, 1200, 340, 0.84);
            updateSettingsBannerPreview();
            document.querySelectorAll("#banner-presets-row .banner-preset-chip").forEach((b) => b.classList.remove("active"));
          }
        } catch (err) {
          if (fb) {
            fb.textContent = err.message || "Falha ao processar imagem/GIF do banner.";
            fb.className = "form-feedback err";
          }
        }
      });
    }

    const btnApplyGifUrl = document.getElementById("btn-apply-banner-gif-url");
    const gifUrlInput    = document.getElementById("settings-banner-gif-url");
    if (btnApplyGifUrl && gifUrlInput) {
      btnApplyGifUrl.addEventListener("click", () => {
        const rawUrl = (gifUrlInput.value || "").trim();
        const fb = document.getElementById("perfil-settings-feedback");
        if (!/^https?:\/\/.+/i.test(rawUrl)) {
          if (fb) {
            fb.textContent = "Informe um link válido começando com https://";
            fb.className = "form-feedback err";
          }
          return;
        }
        draftBannerDataUrl = rawUrl;
        updateSettingsBannerPreview();
        document.querySelectorAll("#banner-presets-row .banner-preset-chip").forEach((b) => b.classList.remove("active"));
        if (fb) {
          fb.textContent = "✓ Link de GIF aplicado na prévia! Clique em SALVAR ALTERAÇÕES DO PERFIL para gravar.";
          fb.className = "form-feedback ok";
        }
      });
    }

    const btnClearBanner = document.getElementById("btn-clear-custom-banner");
    if (btnClearBanner) {
      btnClearBanner.addEventListener("click", () => {
        draftBannerDataUrl = "";
        updateSettingsBannerPreview();
      });
    }

    document.querySelectorAll("#banner-presets-row .banner-preset-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        draftBannerPreset = btn.getAttribute("data-bpreset") || "matrix";
        draftBannerDataUrl = "";
        document.querySelectorAll("#banner-presets-row .banner-preset-chip").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        updateSettingsBannerPreview();
      });
    });

    const bioTextarea = document.getElementById("edit-profile-bio");
    const bioCounter  = document.getElementById("bio-char-counter");
    if (bioTextarea && bioCounter) {
      bioTextarea.addEventListener("input", () => {
        bioCounter.textContent = `${bioTextarea.value.length} / 280`;
      });
    }

    document.querySelectorAll("#settings-style-chips .style-tag-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const tag = chip.getAttribute("data-stag");
        if (!tag) return;
        if (draftStyleTags.has(tag)) {
          draftStyleTags.delete(tag);
        } else {
          draftStyleTags.add(tag);
        }
        chip.classList.toggle("active", draftStyleTags.has(tag));
      });
    });

    const settingsForm = document.getElementById("perfil-settings-form");
    if (settingsForm) {
      settingsForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fb = document.getElementById("perfil-settings-feedback");
        if (fb) {
          fb.textContent = "Salvando configurações do perfil...";
          fb.className = "form-feedback";
        }

        const newPwdIn = document.getElementById("edit-profile-new-password");
        const newPassword = newPwdIn ? newPwdIn.value.trim() : "";

        const payload = {
          name: document.getElementById("edit-profile-name").value.trim(),
          username: document.getElementById("edit-profile-username").value.trim().replace(/^@+/, ""),
          city: document.getElementById("edit-profile-city").value.trim(),
          instagram: document.getElementById("edit-profile-instagram").value.trim().replace(/^@+/, ""),
          bio: document.getElementById("edit-profile-bio").value.trim(),
          style_tags: Array.from(draftStyleTags),
          picture: draftAvatarDataUrl !== null ? draftAvatarDataUrl : (currentUser.picture || ""),
          banner: draftBannerDataUrl !== null ? draftBannerDataUrl : (currentUser.banner || ""),
          banner_preset: draftBannerPreset || "matrix"
        };
        if (newPassword.length >= 4) {
          payload.new_password = newPassword;
        }

        await saveProfileCustomizationToServer(payload);
        if (newPwdIn) newPwdIn.value = "";

        if (fb) {
          fb.textContent = "✓ Perfil atualizado com sucesso!";
          fb.className = "form-feedback ok";
        }
        setTimeout(() => {
          if (settingsDrawer) settingsDrawer.setAttribute("hidden", "");
          if (fb) fb.textContent = "";
        }, 900);
      });
    }

    const btnLogout = document.getElementById("btn-logout-google");
    if (btnLogout) {
      btnLogout.addEventListener("click", () => {
        clearLocalSession();
        updateHeaderAuthWidget();
        renderPerfilPage();
      });
    }

    const toggleNewBrands = document.getElementById("toggle-notify-new-brands");
    const toggleDrops = document.getElementById("toggle-notify-drops");
    async function saveNotifToggles() {
      if (!currentUser || !currentUser.email) return;
      currentUser.notify_new_brands = toggleNewBrands ? toggleNewBrands.checked : true;
      currentUser.notify_drops = toggleDrops ? toggleDrops.checked : true;
      saveLocalSession(currentUser, currentUser.token);
      try {
        await fetch(getApiPath("api/users.php"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "toggle_notifications",
            email: currentUser.email,
            notify_new_brands: currentUser.notify_new_brands,
            notify_drops: currentUser.notify_drops
          })
        });
      } catch (e) {}
    }
    if (toggleNewBrands) toggleNewBrands.addEventListener("change", saveNotifToggles);
    if (toggleDrops) toggleDrops.addEventListener("change", saveNotifToggles);

    const btnBrowserPush = document.getElementById("btn-enable-browser-push");
    if (btnBrowserPush) {
      btnBrowserPush.addEventListener("click", async () => {
        if (!("Notification" in window)) {
          btnBrowserPush.textContent = "🔔 ATIVO NO SINO & E-MAIL";
          return;
        }
        const perm = await Notification.requestPermission();
        if (perm === "granted") {
          btnBrowserPush.textContent = "✓ NOTIFICAÇÕES ATIVAS";
          new Notification("EMORPHOSIS // Radar de Novas Marcas", {
            body: "Você será avisado sempre que uma marca nova for adicionada ao site!",
            icon: "assets/img/favicon.png"
          });
        }
      });
    }

    const btnToggleBrandsDrawer = document.getElementById("btn-toggle-add-brands-panel");
    if (btnToggleBrandsDrawer) {
      btnToggleBrandsDrawer.addEventListener("click", () => {
        const drawer = document.getElementById("perfil-brand-picker-drawer");
        if (!drawer) return;
        if (drawer.hasAttribute("hidden")) {
          drawer.removeAttribute("hidden");
          renderPerfilBrandPickerGrid();
        } else {
          drawer.setAttribute("hidden", "");
        }
      });
    }

    const pickerSearch = document.getElementById("perfil-brand-picker-search");
    if (pickerSearch) {
      pickerSearch.addEventListener("input", renderPerfilBrandPickerGrid);
    }

    const btnSelectAll = document.getElementById("btn-perfil-select-all-brands");
    if (btnSelectAll) {
      btnSelectAll.addEventListener("click", async () => {
        if (!currentUser) return;
        currentUser.all_brands = true;
        currentUser.brands = catalogBrands.map((b) => b.slug);
        saveLocalSession(currentUser, currentUser.token);
        renderPerfilSubscribedBrandsSection();
        renderPerfilNewBrandsSection();
        await window.emorphosisSyncUserBrands(currentUser.brands, true);
      });
    }

    const btnClearAll = document.getElementById("btn-perfil-clear-all-brands");
    if (btnClearAll) {
      btnClearAll.addEventListener("click", async () => {
        if (!currentUser) return;
        currentUser.all_brands = false;
        currentUser.brands = [];
        saveLocalSession(currentUser, currentUser.token);
        renderPerfilSubscribedBrandsSection();
        renderPerfilNewBrandsSection();
        await window.emorphosisSyncUserBrands([], false);
      });
    }

    const btnMarkAllNotifs = document.getElementById("btn-perfil-mark-notifs-read");
    if (btnMarkAllNotifs) {
      btnMarkAllNotifs.addEventListener("click", async () => {
        const allIds = newBrandsNotifs.map((n) => n.id || n.slug);
        markNotifsSeenLocally(allIds);
        renderNotifDropdown();
        renderPerfilNewBrandsSection();
        if (currentUser && currentUser.email) {
          try {
            await fetch(getApiPath("api/users.php"), {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "mark_notifs_seen",
                email: currentUser.email,
                seen_ids: allIds
              })
            });
          } catch (e) {}
        }
      });
    }

    // Eventos da Vitrine de Fotos, Projetos e Trabalhos
    const btnTogglePfCreator = document.getElementById("btn-toggle-portfolio-creator");
    const btnCancelPfCreator = document.getElementById("btn-cancel-portfolio-creator");
    const pfCreatorDrawer    = document.getElementById("perfil-portfolio-creator");

    if (btnTogglePfCreator && pfCreatorDrawer) {
      btnTogglePfCreator.addEventListener("click", () => {
        if (pfCreatorDrawer.hasAttribute("hidden")) {
          pfCreatorDrawer.removeAttribute("hidden");
          pfCreatorDrawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
        } else {
          pfCreatorDrawer.setAttribute("hidden", "");
        }
      });
    }

    if (btnCancelPfCreator && pfCreatorDrawer) {
      btnCancelPfCreator.addEventListener("click", () => {
        pfCreatorDrawer.setAttribute("hidden", "");
      });
    }

    document.querySelectorAll("[data-pftype]").forEach((pill) => {
      pill.addEventListener("click", () => {
        document.querySelectorAll("[data-pftype]").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        activePortfolioFilter = pill.getAttribute("data-pftype") || "all";
        renderPerfilPortfolioSection();
      });
    });

    const pfFileInput = document.getElementById("pf-item-file");
    const pfPreviewImg = document.getElementById("pf-item-preview-img");
    const pfPlaceholder = document.getElementById("pf-item-preview-placeholder");

    if (pfFileInput) {
      pfFileInput.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          draftPortfolioImgUrl = await resizeImagePreserveAspect(file, 880, 0.85);
          if (pfPreviewImg) {
            pfPreviewImg.src = draftPortfolioImgUrl;
            pfPreviewImg.removeAttribute("hidden");
          }
          if (pfPlaceholder) {
            pfPlaceholder.setAttribute("hidden", "");
          }
          const titleIn = document.getElementById("pf-item-title");
          if (titleIn && !titleIn.value.trim()) {
            titleIn.value = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ");
          }
        } catch (err) {}
      });
    }

    const pfForm = document.getElementById("perfil-portfolio-form");
    if (pfForm) {
      pfForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!currentUser || !currentUser.email) return;

        const type  = document.getElementById("pf-item-type").value || "foto";
        const title = document.getElementById("pf-item-title").value.trim();
        const desc  = document.getElementById("pf-item-desc").value.trim();
        const link  = document.getElementById("pf-item-link").value.trim();
        const fb    = document.getElementById("pf-item-feedback");

        if (!title) return;

        const newItem = {
          id: "pf_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          type,
          title,
          description: desc,
          link,
          image: draftPortfolioImgUrl || "",
          createdAt: Date.now()
        };

        if (fb) {
          fb.textContent = "Publicando na vitrine do seu perfil...";
          fb.className = "form-feedback";
        }

        if (!Array.isArray(currentUser.portfolio)) currentUser.portfolio = [];
        currentUser.portfolio.unshift(newItem);
        saveLocalSession(currentUser, currentUser.token);
        renderPerfilPortfolioSection();

        try {
          const res = await fetch(getApiPath("api/users.php"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "add_portfolio_item",
              email: currentUser.email,
              token: currentUser.token || "",
              item: newItem
            })
          });
          const data = await res.json();
          if (data && data.ok && data.user) {
            saveLocalSession(data.user, currentUser.token);
            if (Array.isArray(data.directory)) publicDirectory = data.directory;
            renderPerfilPortfolioSection();
          }
        } catch (err) {}

        document.getElementById("pf-item-title").value = "";
        document.getElementById("pf-item-desc").value = "";
        document.getElementById("pf-item-link").value = "";
        if (pfFileInput) pfFileInput.value = "";
        draftPortfolioImgUrl = "";
        if (pfPreviewImg) {
          pfPreviewImg.src = "";
          pfPreviewImg.setAttribute("hidden", "");
        }
        if (pfPlaceholder) {
          pfPlaceholder.removeAttribute("hidden");
        }
        if (fb) {
          fb.textContent = "✓ Publicado! Já está em display no seu perfil para outros usuários.";
          fb.className = "form-feedback ok";
        }
        setTimeout(() => {
          if (pfCreatorDrawer) pfCreatorDrawer.setAttribute("hidden", "");
          if (fb) fb.textContent = "";
        }, 1000);
      });
    }

    initPerfilTabsNavigation();
    initProfileGameStudio();
  }

  // ==========================================================================
  // 9B. NAVEGAÇÃO POR ABAS DO PERFIL + CRIADOR DE JOGOS (SISTEMA CLIQUE & ARRASTE)
  // ==========================================================================
  function initPerfilTabsNavigation() {
    const tabsBar = document.getElementById("perfil-tabs-bar");
    if (!tabsBar) return;

    tabsBar.querySelectorAll("[data-ptab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetTab = btn.getAttribute("data-ptab") || "all";
        tabsBar.querySelectorAll("[data-ptab]").forEach((b) => b.classList.toggle("active", b === btn));

        document.querySelectorAll("[data-perfil-section]").forEach((sec) => {
          const secKey = sec.getAttribute("data-perfil-section");
          if (targetTab === "all" || secKey === targetTab) {
            sec.removeAttribute("hidden");
          } else {
            sec.setAttribute("hidden", "");
          }
        });
      });
    });
  }

  function isSiteOwnerUser(user) {
    if (!user) return false;
    const email = String(user.email || "").trim().toLowerCase();
    const uname = String(user.username || "").trim().toLowerCase().replace(/^@+/, "");
    const uid   = String(user.id || "").trim().toLowerCase();
    const name  = String(user.name || "").trim().toLowerCase();
    return (
      email === "giovanebsouza@gmail.com" ||
      email === "contato@emorphosis.com.br" ||
      uname === "shdxwwww" ||
      uname === "shadow" ||
      uname === "emorphosis" ||
      uid === "usr_1c4bbe0948" ||
      name === "shadow" ||
      user.is_owner === true
    );
  }

  function syncOwnerExclusiveGenreCard() {
    const isOwner = isSiteOwnerUser(currentUser);
    const ownerCard  = document.getElementById("pg-genre-card-owner-rpg");
    const publicCard = document.getElementById("pg-genre-card-public-td");

    if (ownerCard) {
      if (isOwner) {
        ownerCard.removeAttribute("hidden");
        ownerCard.style.display = "";
      } else {
        ownerCard.setAttribute("hidden", "");
        ownerCard.style.display = "none";
      }
    }

    if (publicCard) {
      if (isOwner) {
        publicCard.setAttribute("hidden", "");
        publicCard.style.display = "none";
      } else {
        publicCard.removeAttribute("hidden");
        publicCard.style.display = "";
      }
    }

    // Se o usuário atual não for o dono e o estado estiver como 'rpg', substitui automaticamente por 'tower_defense'
    if (!isOwner && pgState.genre === "rpg") {
      pgState.genre = "tower_defense";
    }
  }

  const PG_GENRE_META = {
    parkour:       { label: "🏃 PARKOUR & OBSTÁCULOS", camera: "side2d", gravity: "normal", speed: "fast", win: "portal" },
    puzzle:        { label: "🧩 PUZZLE & ENIGMA LÓGICO", camera: "fixed", gravity: "normal", speed: "tactical", win: "terminal" },
    platformer:    { label: "🕹️ PLATAFORMA 2D / ARCADE", camera: "side2d", gravity: "normal", speed: "normal", win: "portal" },
    stealth:       { label: "🌀 LABIRINTO & STEALTH CYBER", camera: "topdown", gravity: "zero", speed: "tactical", win: "keys" },
    runner:        { label: "⚡ SPEEDRUN / RUNNER NEON", camera: "side2d", gravity: "low", speed: "hyper", win: "portal" },
    arena:         { label: "🗡️ ARENA & SOBREVIVÊNCIA", camera: "fixed", gravity: "normal", speed: "fast", win: "collect_all" },
    tower_defense: { label: "🎯 DEFESA DE NÚCLEO / ESTRATÉGIA", camera: "topdown", gravity: "zero", speed: "tactical", win: "portal" },
    rpg:           { label: "📖 EXPLORAÇÃO & LORE DO PERFIL", camera: "topdown", gravity: "zero", speed: "normal", win: "collect_all" },
    rhythm:        { label: "🎵 RITMO & REFLEXO GLITCH", camera: "fixed", gravity: "low", speed: "fast", win: "portal" }
  };

  const PG_THEME_LABELS = {
    matrix:     "🟢 Matrix Topográfico",
    darkwear:   "🌑 Subterrâneo Darkwear",
    industrial: "⚙️ Concreto Industrial",
    cyber_sp:   "🌃 Telhados Cyber SP",
    acid:       "🧪 Laboratório Acid Glitch",
    void:       "⚪ Vazio Minimal"
  };

  const PG_DIFF_LABELS = {
    casual:    "Casual / Acessível",
    medium:    "Desafio Equilibrado",
    hardcore:  "Hardcore / Precisão",
    enigmatic: "Enigmático / Puzzle"
  };

  const PG_BLOCKS_CATALOG = [
    { type: "spawn",        cat: "base",    icon: "🏁", name: "Ponto de Início (Spawn)", desc: "Onde o visitante nasce no mapa" },
    { type: "goal",         cat: "base",    icon: "🌀", name: "Portal de Vitória",       desc: "Meta final para concluir o jogo" },
    { type: "wall",         cat: "base",    icon: "🧱", name: "Bloco Sólido / Piso",     desc: "Chão, parede ou plataforma fixa" },
    { type: "ladder",       cat: "base",    icon: "🪜", name: "Escada / Parede Escalável", desc: "Subida vertical e wall-climb" },
    { type: "checkpoint",   cat: "base",    icon: "🚩", name: "Checkpoint de Fase",      desc: "Salva posição do visitante" },

    { type: "jumppad",      cat: "parkour", icon: "⏫", name: "Trampolim / Jump Pad",    desc: "Impulso alto para saltos longos" },
    { type: "dashbelt",     cat: "parkour", icon: "⚡", name: "Esteira de Impulso",      desc: "Acelera velocidade / dash" },
    { type: "moving_plat",  cat: "parkour", icon: "↔️", name: "Plataforma Móvel",        desc: "Desloca na horizontal/vertical" },
    { type: "ghost_block",  cat: "parkour", icon: "💨", name: "Bloco Fantasma",          desc: "Desaparece segundos após pisar" },
    { type: "grapple",      cat: "parkour", icon: "🪝", name: "Gancho / Grapple Point",  desc: "Ponto de balanço no ar" },

    { type: "key",          cat: "puzzle",  icon: "🔑", name: "Chave Codificada",        desc: "Destranca portas do mesmo canal" },
    { type: "locked_door",  cat: "puzzle",  icon: "🚪", name: "Porta / Barreira",        desc: "Abre com chave, botão ou senha" },
    { type: "switch_pad",   cat: "puzzle",  icon: "🎛️", name: "Botão / Alavanca",        desc: "Aciona pontes, portas e lasers" },
    { type: "push_box",     cat: "puzzle",  icon: "📦", name: "Caixa Empurrável",        desc: "Bloco móvel para ativar pisos" },
    { type: "terminal",     cat: "puzzle",  icon: "💻", name: "Terminal de Senha",       desc: "Exibe enigma ou pede código" },
    { type: "teleport",     cat: "puzzle",  icon: "🔀", name: "Portal Teletransporte",   desc: "Conecta dois pontos do mapa" },

    { type: "spikes",       cat: "hazard",  icon: "🔺", name: "Espinhos / Laser",        desc: "Obstáculo que reinicia no checkpoint" },
    { type: "drone",        cat: "hazard",  icon: "⚙️", name: "Serra / Drone Sentinela", desc: "Perigo móvel de patrulha" },
    { type: "stalker",      cat: "hazard",  icon: "👾", name: "Inimigo Caçador",         desc: "Persegue o jogador quando entra no radar" },
    { type: "turret",       cat: "hazard",  icon: "🔫", name: "Torreta Laser",           desc: "Dispara projéteis de energia na direção" },
    { type: "laser_gate",   cat: "hazard",  icon: "⚡", name: "Barreira Laser Pulsante", desc: "Liga e desliga em ciclos temporizados" },
    { type: "crusher",      cat: "hazard",  icon: "🗜️", name: "Prensa Esmagadora",       desc: "Bloco pesado que desce e sobe em ritmo" },

    { type: "fit_showcase", cat: "profile", icon: "👕", name: "Expositor do Meu Fit Lab", desc: "Exibe seu Manequim dentro da fase" },
    { type: "lore_sign",    cat: "profile", icon: "💬", name: "Placa / Arte do Perfil",  desc: "Mensagem, link ou foto da vitrine" }
  ];

  const PG_BLOCKS_BY_TYPE = {};
  PG_BLOCKS_CATALOG.forEach((b) => {
    PG_BLOCKS_BY_TYPE[b.type] = b;
  });

  let pgState = {
    title: "",
    tagline: "",
    visibility: "public",
    genre: "parkour",
    theme: "matrix",
    camera: "side2d",
    difficulty: "medium",
    gravity: "normal",
    speed: "normal",
    win: "portal",
    avatar: "fitlab",
    reward: "hall_of_fame",
    grid_size: "16x10",
    abilities: ["double_jump", "wall_jump", "dash", "push_blocks", "hack_terminals"],
    cells: {}
  };

  let pgActiveCategory = "all";
  let pgActiveBrushType = "wall";
  let pgActiveTool = "place"; // place | paint | inspect | erase
  let pgSelectedCoord = null;
  let pgIsPointerPainting = false;
  let pgDragPayload = null; // { source: 'palette'|'grid', type: string, fromCoord?: string }

  function getPgGridDims() {
    const raw = pgState.grid_size || "16x10";
    const parts = raw.split("x").map(Number);
    return {
      cols: parts[0] && parts[0] >= 8 ? parts[0] : 16,
      rows: parts[1] && parts[1] >= 6 ? parts[1] : 10
    };
  }

  function buildGenreTemplateCells(genre, cols, rows) {
    const cells = {};
    const put = (x, y, type, extra) => {
      if (x < 0 || x >= cols || y < 0 || y >= rows) return;
      cells[`${x}_${y}`] = Object.assign({
        type,
        label: PG_BLOCKS_BY_TYPE[type] ? PG_BLOCKS_BY_TYPE[type].name : type,
        behavior: "static",
        rotation: 0,
        note: ""
      }, extra || {});
    };

    const bot = rows - 1;
    if (genre === "parkour") {
      for (let x = 0; x < 4; x++) put(x, bot, "wall");
      put(1, bot - 1, "spawn", { label: "Início Parkour" });
      put(3, bot - 1, "jumppad", { label: "Salto Inicial" });
      for (let x = 5; x < 8; x++) put(x, bot - 2, "wall");
      put(6, bot - 3, "dashbelt", { behavior: "moving_h" });
      put(8, bot - 4, "ghost_block");
      put(9, bot - 4, "ghost_block");
      put(10, bot - 6, "grapple", { label: "Gancho Aéreo" });
      for (let x = 11; x < cols; x++) put(x, bot - 3, "wall");
      for (let x = 4; x < 11; x++) put(x, bot, "spikes");
      put(12, bot - 4, "fit_showcase", { label: "Meu Fit no Mapa" });
      put(cols - 2, bot - 4, "goal", { label: "Portal de Vitória" });
    } else if (genre === "platformer") {
      for (let x = 0; x < cols; x++) {
        if (x < 6 || x > 8) put(x, bot, "wall");
      }
      put(1, bot - 1, "spawn", { label: "Início Arcade" });
      for (let x = 4; x < 7; x++) put(x, bot - 3, "wall");
      put(5, bot - 4, "checkpoint", { label: "Checkpoint 01" });
      put(7, bot - 5, "moving_plat", { behavior: "moving_h" });
      for (let x = 9; x < 13; x++) put(x, bot - 4, "wall");
      for (let y = bot - 3; y < bot; y++) put(12, y, "ladder");
      put(10, bot - 5, "fit_showcase", { label: "Drop Colecionável" });
      put(cols - 2, bot - 1, "goal", { label: "Fim da Fase 2D" });
    } else if (genre === "runner") {
      for (let x = 0; x < cols; x++) put(x, bot, "wall");
      put(1, bot - 1, "spawn", { label: "Largada Speedrun" });
      put(2, bot - 1, "dashbelt", { label: "Boost #1" });
      put(3, bot - 1, "dashbelt", { label: "Boost #2" });
      put(5, bot - 1, "spikes");
      put(6, bot - 2, "jumppad");
      for (let x = 8; x < 12; x++) put(x, bot - 3, "dashbelt");
      put(10, bot - 4, "drone", { behavior: "moving_v" });
      put(12, bot - 3, "grapple");
      put(cols - 2, bot - 1, "goal", { label: "Linha de Chegada" });
    } else if (genre === "puzzle") {
      for (let x = 0; x < cols; x++) {
        put(x, 0, "wall");
        put(x, bot, "wall");
      }
      for (let y = 0; y < rows; y++) {
        put(0, y, "wall");
        put(cols - 1, y, "wall");
      }
      put(2, bot - 1, "spawn", { label: "Entrada do Enigma" });
      put(5, bot - 1, "push_box", { label: "Bloco Lógico #1" });
      put(8, bot - 1, "switch_pad", { note: "Canal #1" });
      for (let y = 1; y < bot; y++) {
        if (y !== bot - 1 && y !== bot - 2) put(11, y, "wall");
      }
      put(11, bot - 1, "locked_door", { note: "Canal #1" });
      put(11, bot - 2, "terminal", { note: "Senha: EMR" });
      put(6, 2, "key", { note: "Chave Mestra" });
      put(13, bot - 1, "lore_sign", { note: "Segredo do Perfil" });
      put(cols - 3, 2, "goal", { label: "Saída do Puzzle" });
    } else if (genre === "stealth") {
      for (let x = 0; x < cols; x++) {
        put(x, 0, "wall");
        put(x, bot, "wall");
      }
      for (let y = 1; y < bot; y++) {
        put(0, y, "wall");
        put(cols - 1, y, "wall");
      }
      put(2, 2, "spawn", { label: "Infiltração" });
      for (let y = 1; y < bot - 2; y++) put(5, y, "wall");
      for (let y = 3; y < bot; y++) put(10, y, "wall");
      put(7, 4, "drone", { label: "Sentinela Laser", behavior: "moving_v" });
      put(8, 2, "terminal", { note: "Desativar Alarmes" });
      put(12, 2, "key", { note: "Cartão Stealth" });
      put(10, 2, "locked_door", { note: "Cartão Stealth" });
      put(cols - 3, bot - 2, "goal", { label: "Extração" });
    } else if (genre === "arena") {
      for (let x = 0; x < cols; x++) {
        put(x, 0, "wall");
        put(x, bot, "wall");
      }
      for (let y = 1; y < bot; y++) {
        put(0, y, "wall");
        put(cols - 1, y, "wall");
      }
      put(Math.floor(cols / 2), Math.floor(rows / 2), "spawn", { label: "Centro da Arena" });
      put(3, 2, "drone", { behavior: "moving_h" });
      put(cols - 4, 2, "drone", { behavior: "moving_v" });
      put(3, bot - 2, "drone", { behavior: "moving_v" });
      put(4, 4, "jumppad");
      put(cols - 5, 4, "jumppad");
      put(Math.floor(cols / 2), 2, "fit_showcase", { label: "Troféu da Arena" });
      put(cols - 3, bot - 2, "goal", { label: "Portal de Vitória" });
    } else if (genre === "tower_defense") {
      // Mapa Estratégico de Defesa de Núcleo / Tower Defense
      for (let x = 0; x < cols; x++) {
        put(x, 0, "wall");
        put(x, bot, "wall");
      }
      put(1, Math.floor(rows / 2), "spawn", { label: "Entrada da Onda" });
      for (let y = 1; y < bot - 2; y++) put(5, y, "wall");
      for (let y = 3; y < bot; y++) put(10, y, "wall");
      put(4, 3, "drone", { label: "Torreta Laser #1" });
      put(6, bot - 3, "drone", { label: "Torreta Laser #2" });
      put(9, 2, "drone", { label: "Torreta Laser #3" });
      put(8, Math.floor(rows / 2), "spikes", { label: "Barreira de Contenção" });
      put(12, Math.floor(rows / 2), "locked_door", { label: "Escudo do Núcleo" });
      put(cols - 2, Math.floor(rows / 2), "goal", { label: "Núcleo do Perfil" });
    } else if (genre === "rpg") {
      // Exclusivo Dono: Exploração & Lore do Perfil
      for (let x = 0; x < cols; x++) {
        put(x, 0, "wall");
        put(x, bot, "wall");
      }
      for (let y = 1; y < bot; y++) {
        put(0, y, "wall");
        put(cols - 1, y, "wall");
      }
      put(2, Math.floor(rows / 2), "spawn", { label: "Recepção do Perfil" });
      put(5, 2, "fit_showcase", { label: "Arquivo Fit Lab #01" });
      put(8, 2, "fit_showcase", { label: "Arquivo Fit Lab #02" });
      put(5, bot - 2, "lore_sign", { note: "Manifesto Emorphosis" });
      put(8, bot - 2, "lore_sign", { note: "História & Projetos" });
      put(11, Math.floor(rows / 2), "terminal", { note: "Terminal de Lore" });
      put(cols - 3, Math.floor(rows / 2), "goal", { label: "Sala Secreta do Dono" });
    } else {
      // Ritmo & Reflexo Glitch
      for (let x = 1; x < cols - 1; x += 2) {
        put(x, bot - 1, "dashbelt", { label: "Beat Pad" });
        put(x + 1, bot - 3, "teleport", { label: "Sync Portal" });
      }
      put(1, bot - 2, "spawn", { label: "Drop Beat" });
      put(cols - 2, 2, "goal", { label: "Final Track" });
    }
    return cells;
  }

  function savePgStateLocally() {
    try {
      pgState.updated_ts = Date.now();
      if (currentUser) {
        currentUser.profile_game = Object.assign({}, pgState, {
          cells: Object.assign({}, pgState.cells || {})
        });
      }
      const key = currentUser && currentUser.email
        ? "emorphosis_profile_game_" + currentUser.email.toLowerCase()
        : "emorphosis_profile_game_guest";
      localStorage.setItem(key, JSON.stringify(pgState));
    } catch (e) {}
  }

  function loadPgStateLocally() {
    try {
      const key = currentUser && currentUser.email
        ? "emorphosis_profile_game_" + currentUser.email.toLowerCase()
        : "emorphosis_profile_game_guest";
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (e) {}
    return null;
  }

  function renderPgPalette() {
    const listEl = document.getElementById("pg-palette-list");
    if (!listEl) return;

    const filtered = PG_BLOCKS_CATALOG.filter((b) => pgActiveCategory === "all" || b.cat === pgActiveCategory);
    listEl.innerHTML = filtered.map((b) => {
      const isSelected = pgActiveBrushType === b.type;
      return `
        <div
          class="pg-palette-item ${isSelected ? "active" : ""}"
          draggable="true"
          data-pg-block="${b.type}"
          title="Arraste para o mapa ou clique para selecionar (${b.name})"
        >
          <span class="pg-palette-icon">${b.icon}</span>
          <div class="pg-palette-copy">
            <strong>${escapeHtml(b.name)}</strong>
            <small>${escapeHtml(b.desc)}</small>
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll(".pg-palette-item").forEach((itemEl) => {
      const bType = itemEl.getAttribute("data-pg-block");
      itemEl.addEventListener("click", () => {
        pgActiveBrushType = bType;
        if (pgActiveTool === "erase") {
          setPgActiveTool("place");
        }
        renderPgPalette();
      });

      itemEl.addEventListener("dragstart", (ev) => {
        pgActiveBrushType = bType;
        pgDragPayload = { source: "palette", type: bType };
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = "copyMove";
          ev.dataTransfer.setData("text/plain", bType);
        }
      });
    });
  }

  function setPgActiveTool(toolName) {
    pgActiveTool = toolName;
    document.querySelectorAll("[data-pgtool]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-pgtool") === toolName);
    });
  }

  function placeOrMoveBlockAtCoord(coordKey, blockType, extraProps) {
    if (!blockType || !PG_BLOCKS_BY_TYPE[blockType]) return;

    // Se for spawn, garante apenas 1 ponto de início principal no mapa
    if (blockType === "spawn") {
      Object.keys(pgState.cells).forEach((k) => {
        if (pgState.cells[k] && pgState.cells[k].type === "spawn") {
          delete pgState.cells[k];
        }
      });
    }

    const meta = PG_BLOCKS_BY_TYPE[blockType];
    pgState.cells[coordKey] = Object.assign({
      type: blockType,
      label: meta.name,
      behavior: "static",
      rotation: 0,
      note: ""
    }, extraProps || {});

    pgState.hasCustomMapEdits = true;
    pgSelectedCoord = coordKey;
    savePgStateLocally();
    renderPgGridBoard();
    renderPgInspector();
    updatePgStatusAndPreview();
  }

  function renderPgGridBoard() {
    const boardEl = document.getElementById("pg-grid-board");
    const viewportEl = document.getElementById("pg-grid-viewport");
    if (!boardEl) return;

    if (viewportEl) {
      ["matrix", "darkwear", "industrial", "cyber_sp", "acid", "void"].forEach((t) => {
        viewportEl.classList.remove("theme-" + t);
      });
      viewportEl.classList.add("theme-" + (pgState.theme || "matrix"));
    }

    const { cols, rows } = getPgGridDims();
    boardEl.style.gridTemplateColumns = `repeat(${cols}, minmax(34px, 1fr))`;

    let html = "";
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const coordKey = `${x}_${y}`;
        const cellData = pgState.cells[coordKey];
        const blockMeta = cellData ? PG_BLOCKS_BY_TYPE[cellData.type] : null;
        const isSel = pgSelectedCoord === coordKey;
        const rotStyle = cellData && cellData.rotation ? `transform: rotate(${Number(cellData.rotation)}deg);` : "";
        const shortTag = cellData
          ? (cellData.note || (cellData.label !== (blockMeta ? blockMeta.name : "") ? cellData.label : ""))
          : "";

        html += `
          <div
            class="pg-grid-cell ${blockMeta ? "has-block" : ""} ${isSel ? "is-selected" : ""}"
            data-pg-coord="${coordKey}"
            ${blockMeta ? 'draggable="true"' : ""}
            role="gridcell"
            title="${blockMeta ? escapeHtml(cellData.label || blockMeta.name) + (cellData.note ? " · " + escapeHtml(cellData.note) : "") : `Célula (${x + 1}, ${y + 1}) — Clique ou solte um bloco aqui`}"
          >
            <span class="pg-cell-coord">${x + 1},${y + 1}</span>
            ${blockMeta ? `<span class="pg-cell-icon" style="${rotStyle}">${blockMeta.icon}</span>` : ""}
            ${shortTag ? `<span class="pg-cell-tag">${escapeHtml(shortTag)}</span>` : ""}
          </div>
        `;
      }
    }
    boardEl.innerHTML = html;

    boardEl.querySelectorAll(".pg-grid-cell").forEach((cellEl) => {
      const coordKey = cellEl.getAttribute("data-pg-coord");

      // Drag de um bloco que já está na grade para mudá-lo de posição
      cellEl.addEventListener("dragstart", (ev) => {
        const existing = pgState.cells[coordKey];
        if (!existing) {
          ev.preventDefault();
          return;
        }
        pgDragPayload = {
          source: "grid",
          type: existing.type,
          fromCoord: coordKey,
          props: Object.assign({}, existing)
        };
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = "move";
          ev.dataTransfer.setData("text/plain", existing.type);
        }
      });

      cellEl.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        cellEl.classList.add("is-drag-over");
      });

      cellEl.addEventListener("dragleave", () => {
        cellEl.classList.remove("is-drag-over");
      });

      cellEl.addEventListener("drop", (ev) => {
        ev.preventDefault();
        cellEl.classList.remove("is-drag-over");

        if (pgDragPayload && pgDragPayload.source === "grid" && pgDragPayload.fromCoord) {
          if (pgDragPayload.fromCoord !== coordKey) {
            delete pgState.cells[pgDragPayload.fromCoord];
            placeOrMoveBlockAtCoord(coordKey, pgDragPayload.type, pgDragPayload.props);
          }
          pgDragPayload = null;
          return;
        }

        const droppedType = (pgDragPayload && pgDragPayload.type)
          || (ev.dataTransfer && ev.dataTransfer.getData("text/plain"))
          || pgActiveBrushType;

        pgDragPayload = null;
        if (droppedType && PG_BLOCKS_BY_TYPE[droppedType]) {
          placeOrMoveBlockAtCoord(coordKey, droppedType);
        }
      });

      // Clique / Arraste contínuo de pintura ou borracha
      cellEl.addEventListener("mousedown", (ev) => {
        if (ev.button === 2) return; // botão direito tratado em contextmenu
        const existing = pgState.cells[coordKey];

        if (pgActiveTool === "erase") {
          pgIsPointerPainting = true;
          delete pgState.cells[coordKey];
          if (pgSelectedCoord === coordKey) pgSelectedCoord = null;
          savePgStateLocally();
          renderPgGridBoard();
          renderPgInspector();
          updatePgStatusAndPreview();
          return;
        }

        if (pgActiveTool === "inspect") {
          pgSelectedCoord = coordKey;
          renderPgGridBoard();
          renderPgInspector();
          return;
        }

        if (pgActiveTool === "paint") {
          pgIsPointerPainting = true;
          placeOrMoveBlockAtCoord(coordKey, pgActiveBrushType);
          return;
        }

        // Modo 'place': se clicou numa célula vazia, posiciona o bloco selecionado; se já tem bloco, seleciona para inspecionar/arrastar
        if (!existing) {
          placeOrMoveBlockAtCoord(coordKey, pgActiveBrushType);
        } else {
          pgSelectedCoord = coordKey;
          renderPgGridBoard();
          renderPgInspector();
        }
      });

      cellEl.addEventListener("mouseenter", () => {
        if (!pgIsPointerPainting) return;
        if (pgActiveTool === "erase") {
          if (pgState.cells[coordKey]) {
            delete pgState.cells[coordKey];
            savePgStateLocally();
            renderPgGridBoard();
            updatePgStatusAndPreview();
          }
        } else if (pgActiveTool === "paint") {
          placeOrMoveBlockAtCoord(coordKey, pgActiveBrushType);
        }
      });

      // Clique com botão direito apaga rapidamente o bloco
      cellEl.addEventListener("contextmenu", (ev) => {
        if (pgState.cells[coordKey]) {
          ev.preventDefault();
          delete pgState.cells[coordKey];
          if (pgSelectedCoord === coordKey) pgSelectedCoord = null;
          savePgStateLocally();
          renderPgGridBoard();
          renderPgInspector();
          updatePgStatusAndPreview();
        }
      });
    });
  }

  function renderPgInspector() {
    const emptyEl = document.getElementById("pg-inspector-empty");
    const fieldsEl = document.getElementById("pg-inspector-fields");
    const coordsEl = document.getElementById("pg-inspector-coords");
    const chipEl = document.getElementById("pg-selected-chip");
    if (!emptyEl || !fieldsEl) return;

    const cellData = pgSelectedCoord ? pgState.cells[pgSelectedCoord] : null;
    const blockMeta = cellData ? PG_BLOCKS_BY_TYPE[cellData.type] : null;

    if (!cellData || !blockMeta) {
      emptyEl.removeAttribute("hidden");
      fieldsEl.setAttribute("hidden", "");
      if (coordsEl) coordsEl.textContent = "Clique em um bloco no mapa para editar";
      return;
    }

    emptyEl.setAttribute("hidden", "");
    fieldsEl.removeAttribute("hidden");

    const [cx, cy] = pgSelectedCoord.split("_").map(Number);
    if (coordsEl) coordsEl.textContent = `Célula selecionada: Coluna ${cx + 1}, Linha ${cy + 1}`;
    if (chipEl) chipEl.innerHTML = `<span>${blockMeta.icon}</span> <span>${escapeHtml(blockMeta.name)}</span>`;

    const labelIn = document.getElementById("pg-cell-label");
    const behIn   = document.getElementById("pg-cell-behavior");
    const rotIn   = document.getElementById("pg-cell-rotation");
    const noteIn  = document.getElementById("pg-cell-note");

    if (labelIn) labelIn.value = cellData.label || blockMeta.name;
    if (behIn) behIn.value = cellData.behavior || "static";
    if (rotIn) rotIn.value = String(cellData.rotation || 0);
    if (noteIn) noteIn.value = cellData.note || "";
  }

  function updatePgStatusAndPreview() {
    const cellsList = Object.values(pgState.cells || {});
    const totalBlocks = cellsList.length;
    const hasSpawn = cellsList.some((c) => c && c.type === "spawn");
    const hasGoal  = cellsList.some((c) => c && c.type === "goal");
    const gMeta    = PG_GENRE_META[pgState.genre] || PG_GENRE_META.parkour;

    const statGenre = document.getElementById("pg-stat-genre");
    const statCount = document.getElementById("pg-stat-count");
    const statSpawn = document.getElementById("pg-stat-spawn");
    const statGoal  = document.getElementById("pg-stat-goal");

    if (statGenre) statGenre.innerHTML = `ESTILO: <strong>${escapeHtml(gMeta.label)}</strong>`;
    if (statCount) statCount.innerHTML = `BLOCOS NO MAPA: <strong>${totalBlocks}</strong>`;
    if (statSpawn) {
      statSpawn.innerHTML = hasSpawn
        ? `INÍCIO (SPAWN): <strong>DEFINIDO ✓</strong>`
        : `INÍCIO (SPAWN): <strong class="warn">ARRASTE 🏁 PARA O MAPA</strong>`;
    }
    if (statGoal) {
      statGoal.innerHTML = hasGoal
        ? `PORTAL FINAL: <strong>DEFINIDO ✓</strong>`
        : `PORTAL FINAL: <strong class="warn">ARRASTE 🌀 PARA O MAPA</strong>`;
    }

    // Atualiza o cartão de prévia do perfil
    const prevGenre  = document.getElementById("pg-preview-genre");
    const prevDiff   = document.getElementById("pg-preview-diff");
    const prevTitle  = document.getElementById("pg-preview-title");
    const prevTag    = document.getElementById("pg-preview-tagline");
    const prevTheme  = document.getElementById("pg-preview-theme");
    const prevBlocks = document.getElementById("pg-preview-blocks");
    const badgeTop   = document.getElementById("game-studio-status-badge");

    if (prevGenre) prevGenre.textContent = gMeta.label;
    if (prevDiff) prevDiff.textContent = PG_DIFF_LABELS[pgState.difficulty] || "Desafio Equilibrado";
    const resolvedTitle = (pgState.title && pgState.title.trim()) ? pgState.title.trim() : "MEU JOGO AUTORAL // 01";
    const resolvedTag = (pgState.tagline && pgState.tagline.trim())
      ? pgState.tagline.trim()
      : "Estrutura de jogo montada no Estúdio Clique & Arraste do meu perfil.";
    const resolvedTheme = PG_THEME_LABELS[pgState.theme] || "🟢 Matrix Topográfico";
    const resolvedGrid = pgState.grid_size || "16x10";

    if (prevTitle) prevTitle.textContent = resolvedTitle;
    if (prevTag) prevTag.textContent = resolvedTag;
    if (prevTheme) prevTheme.textContent = resolvedTheme;
    if (prevBlocks) prevBlocks.textContent = `${totalBlocks} bloco(s) · Grade ${resolvedGrid}`;
    if (badgeTop) {
      badgeTop.textContent = hasSpawn && hasGoal
        ? `DESIGN PRONTO (${totalBlocks} BLOCOS)`
        : `EM MONTAGEM (${totalBlocks} BLOCOS)`;
    }

    // Atualiza a Vitrine em Destaque "Meu Jogo Publicado no Perfil" (topo da aba)
    const pubGenre   = document.getElementById("pg-published-genre");
    const pubDiff    = document.getElementById("pg-published-diff");
    const pubGrid    = document.getElementById("pg-published-grid");
    const pubTitle   = document.getElementById("pg-published-title");
    const pubTag     = document.getElementById("pg-published-tagline");
    const pubTheme   = document.getElementById("pg-published-theme");
    const pubBlocks  = document.getElementById("pg-published-blocks");
    const pubUpdated = document.getElementById("pg-published-updated");
    const pubVis     = document.getElementById("pg-published-vis-pill");
    const miniCanvas = document.getElementById("pg-published-minimap");

    if (pubGenre) pubGenre.textContent = gMeta.label;
    if (pubDiff) pubDiff.textContent = PG_DIFF_LABELS[pgState.difficulty] || "Desafio Equilibrado";
    if (pubGrid) pubGrid.textContent = `Grade ${resolvedGrid}`;
    if (pubTitle) pubTitle.textContent = resolvedTitle;
    if (pubTag) pubTag.textContent = resolvedTag;
    if (pubTheme) pubTheme.textContent = resolvedTheme;
    if (pubBlocks) pubBlocks.textContent = `${totalBlocks} bloco(s) no mapa`;
    if (pubUpdated) {
      const camLbl = PG_CAMERA_LABELS[pgState.camera] || "↔️ 2D Lateral";
      const avLbl  = PG_AVATAR_LABELS[pgState.avatar] || "🧥 Fit Lab (Pixel Art)";
      pubUpdated.textContent = `${camLbl} · ${avLbl}`;
    }
    if (pubVis) {
      const visMap = {
        public: "🌐 PÚBLICO NO PERFIL",
        friends: "👥 APENAS AMIGOS",
        draft: "🔒 RASCUNHO PRIVADO"
      };
      pubVis.textContent = visMap[pgState.visibility] || "🌐 PÚBLICO NO PERFIL";
    }
    if (miniCanvas) {
      renderPgMiniMapCanvas(miniCanvas, pgState);
    }
  }

  function syncFormInputsFromPgState() {
    syncOwnerExclusiveGenreCard();

    if (pgState.genre === "rpg" && !isSiteOwnerUser(currentUser)) {
      pgState.genre = "tower_defense";
    }

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && val !== undefined && val !== null) el.value = val;
    };
    setVal("pg-game-title", pgState.title || "");
    setVal("pg-game-tagline", pgState.tagline || "");
    setVal("pg-game-visibility", pgState.visibility || "public");
    setVal("pg-theme-select", pgState.theme || "matrix");
    setVal("pg-camera-select", pgState.camera || "side2d");
    setVal("pg-difficulty-select", pgState.difficulty || "medium");
    setVal("pg-gravity-select", pgState.gravity || "normal");
    setVal("pg-speed-select", pgState.speed || "normal");
    setVal("pg-win-select", pgState.win || "portal");
    setVal("pg-avatar-select", pgState.avatar || "fitlab");
    setVal("pg-reward-select", pgState.reward || "hall_of_fame");
    setVal("pg-grid-size-select", pgState.grid_size || "16x10");

    document.querySelectorAll("#pg-genre-grid .game-genre-card").forEach((card) => {
      const isAct = card.getAttribute("data-genre") === pgState.genre;
      card.classList.toggle("active", isAct);
      card.setAttribute("aria-pressed", isAct ? "true" : "false");
    });

    const abSet = new Set(Array.isArray(pgState.abilities) ? pgState.abilities : []);
    document.querySelectorAll("#pg-abilities-row input[type='checkbox']").forEach((cb) => {
      cb.checked = abSet.has(cb.value);
    });
  }

  window.emorphosisSelectGameGenre = function (rawGenre) {
    let genre = String(rawGenre || "parkour").trim();
    if (genre === "rpg" && !isSiteOwnerUser(currentUser)) {
      genre = "tower_defense";
    }
    if (!PG_GENRE_META[genre]) {
      genre = "parkour";
    }

    pgState.genre = genre;
    pgState.is_official_emorphosis = (genre === "rpg" && isSiteOwnerUser(currentUser));
    if (pgState.is_official_emorphosis && (!pgState.title || pgState.title === "MEU JOGO AUTORAL // 01")) {
      pgState.title = "METAMORPHOSIS // RUA VIVA";
      pgState.tagline = "Jogo Oficial da Emorphosis — arcade dinâmico sobre identidade, rolês noturnos, contracultura, ranking anti-trapaça e chat mutante criado por todos.";
    }
    const gMeta = PG_GENRE_META[genre];
    if (gMeta) {
      pgState.camera  = gMeta.camera;
      pgState.gravity = gMeta.gravity;
      pgState.speed   = gMeta.speed;
      pgState.win     = gMeta.win;
    }

    if (!pgState.hasCustomMapEdits || Object.keys(pgState.cells || {}).length <= 2) {
      const { cols, rows } = getPgGridDims();
      pgState.cells = buildGenreTemplateCells(genre, cols, rows);
      pgState.hasCustomMapEdits = false;
    }

    pgSelectedCoord = null;
    savePgStateLocally();
    syncFormInputsFromPgState();
    renderPgGridBoard();
    renderPgInspector();
    updatePgStatusAndPreview();
  };

  function loadUserProfileGameIntoStudio() {
    syncOwnerExclusiveGenreCard();

    const serverGame = currentUser && currentUser.profile_game && typeof currentUser.profile_game === "object"
      ? currentUser.profile_game
      : null;
    const localGame = loadPgStateLocally();

    let chosen = null;
    if (localGame && serverGame) {
      const localTs  = Number(localGame.updated_ts || 0);
      const serverTs = Number(serverGame.updated_ts || 0);
      chosen = localTs >= serverTs ? localGame : serverGame;
    } else {
      chosen = localGame || serverGame;
    }

    if (chosen) {
      pgState = Object.assign({}, pgState, chosen, {
        cells: Object.assign({}, chosen.cells || {})
      });
    }

    if (isSiteOwnerUser(currentUser) && (!chosen || chosen.genre === "rpg" || chosen.is_official_emorphosis || !chosen.hasCustomMapEdits)) {
      pgState.genre = "rpg";
      pgState.is_official_emorphosis = true;
      pgState.visibility = "public";
      if (!pgState.title || pgState.title === "MEU JOGO AUTORAL // 01") {
        pgState.title = "METAMORPHOSIS // RUA VIVA";
      }
      if (!pgState.tagline || pgState.tagline.includes("Configure os blocos no mapa")) {
        pgState.tagline = "Jogo Oficial da Emorphosis — arcade dinâmico de contracultura, troca fluida de dinâmicas, ranking global anti-trapaça e chat mutante criado por todos.";
      }
    }

    if (pgState.genre === "rpg" && !isSiteOwnerUser(currentUser)) {
      pgState.genre = "tower_defense";
      const gMeta = PG_GENRE_META.tower_defense;
      if (gMeta) {
        pgState.camera  = gMeta.camera;
        pgState.gravity = gMeta.gravity;
        pgState.speed   = gMeta.speed;
        pgState.win     = gMeta.win;
      }
      if (!pgState.hasCustomMapEdits) {
        const { cols, rows } = getPgGridDims();
        pgState.cells = buildGenreTemplateCells("tower_defense", cols, rows);
      }
    }

    if (!chosen || !pgState.cells || Object.keys(pgState.cells).length === 0) {
      const { cols, rows } = getPgGridDims();
      pgState.cells = buildGenreTemplateCells(pgState.genre, cols, rows);
      pgState.hasCustomMapEdits = false;
    }

    syncFormInputsFromPgState();
    renderPgPalette();
    renderPgGridBoard();
    renderPgInspector();
    updatePgStatusAndPreview();
  }

  async function saveProfileGameToServer() {
    pgState.fit_outfit = getLiveFitOutfitSnapshot(pgState.fit_outfit);
    savePgStateLocally();
    const fb = document.getElementById("pg-save-feedback");
    const topBtn = document.getElementById("btn-save-profile-game-top");
    if (fb) {
      fb.textContent = "Salvando o design do seu jogo no perfil...";
      fb.className = "form-feedback";
    }
    if (currentUser) {
      currentUser.profile_game = Object.assign({}, pgState);
      saveLocalSession(currentUser, currentUser.token);
    }
    if (currentUser && currentUser.email) {
      try {
        const res = await fetch(getApiPath("api/users.php"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "save_profile_game",
            email: currentUser.email,
            token: currentUser.token || "",
            profile_game: pgState
          })
        });
        const data = await res.json();
        if (data && data.ok && data.user) {
          saveLocalSession(data.user, currentUser.token);
          if (Array.isArray(data.directory)) publicDirectory = data.directory;
        }
      } catch (e) {}
    }

    updatePgStatusAndPreview();

    if (fb) {
      fb.textContent = "✓ Jogo salvo e publicado no seu perfil! Clique em ▶ JOGAR AGORA acima ou no topo da página para testar.";
      fb.className = "form-feedback ok";
    }
    if (topBtn) {
      const origTxt = topBtn.textContent;
      topBtn.textContent = "✓ JOGO PUBLICADO!";
      setTimeout(() => {
        topBtn.textContent = origTxt;
      }, 1800);
    }
  }

  function initProfileGameStudio() {
    const studioSec = document.getElementById("secao-game-studio");
    if (!studioSec) return;

    window.addEventListener("mouseup", () => {
      pgIsPointerPainting = false;
    });

    // Seleção de Estilo / Gênero do Jogo (delegação + listeners diretos)
    const genreGridEl = document.getElementById("pg-genre-grid");
    if (genreGridEl) {
      genreGridEl.addEventListener("click", (ev) => {
        const card = ev.target && ev.target.closest ? ev.target.closest(".game-genre-card") : null;
        if (!card || card.hasAttribute("hidden")) return;
        const genre = card.getAttribute("data-genre") || "parkour";
        window.emorphosisSelectGameGenre(genre);
      });
    }
    document.querySelectorAll("#pg-genre-grid .game-genre-card").forEach((card) => {
      card.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const genre = card.getAttribute("data-genre") || "parkour";
        window.emorphosisSelectGameGenre(genre);
      });
    });

    // Campos de texto e selects das Etapas 1 e 2
    const bindField = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      const handler = () => {
        pgState[key] = el.value;
        savePgStateLocally();
        if (key === "theme" || key === "grid_size") {
          renderPgGridBoard();
        }
        updatePgStatusAndPreview();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    };

    bindField("pg-game-title", "title");
    bindField("pg-game-tagline", "tagline");
    bindField("pg-game-visibility", "visibility");
    bindField("pg-theme-select", "theme");
    bindField("pg-camera-select", "camera");
    bindField("pg-difficulty-select", "difficulty");
    bindField("pg-gravity-select", "gravity");
    bindField("pg-speed-select", "speed");
    bindField("pg-win-select", "win");
    bindField("pg-avatar-select", "avatar");
    bindField("pg-reward-select", "reward");
    bindField("pg-grid-size-select", "grid_size");

    // Checkboxes de Habilidades
    document.querySelectorAll("#pg-abilities-row input[type='checkbox']").forEach((cb) => {
      cb.addEventListener("change", () => {
        const list = [];
        document.querySelectorAll("#pg-abilities-row input[type='checkbox']").forEach((c) => {
          if (c.checked) list.push(c.value);
        });
        pgState.abilities = list;
        savePgStateLocally();
      });
    });

    // Categorias da Paleta
    document.querySelectorAll("#pg-palette-cats [data-pcat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pgActiveCategory = btn.getAttribute("data-pcat") || "all";
        document.querySelectorAll("#pg-palette-cats [data-pcat]").forEach((b) => b.classList.toggle("active", b === btn));
        renderPgPalette();
      });
    });

    // Modos de Ferramenta (Posicionar/Arrastar, Pintar, Configurar, Borracha)
    document.querySelectorAll("[data-pgtool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setPgActiveTool(btn.getAttribute("data-pgtool") || "place");
      });
    });

    // Botão Carregar Molde do Estilo e Botão Limpar Mapa
    const btnTemplate = document.getElementById("btn-pg-load-template");
    if (btnTemplate) {
      btnTemplate.addEventListener("click", () => {
        const { cols, rows } = getPgGridDims();
        pgState.cells = buildGenreTemplateCells(pgState.genre, cols, rows);
        pgState.hasCustomMapEdits = false;
        pgSelectedCoord = null;
        savePgStateLocally();
        renderPgGridBoard();
        renderPgInspector();
        updatePgStatusAndPreview();
      });
    }

    const btnClear = document.getElementById("btn-pg-clear-grid");
    if (btnClear) {
      btnClear.addEventListener("click", () => {
        pgState.cells = {};
        pgState.hasCustomMapEdits = true;
        pgSelectedCoord = null;
        savePgStateLocally();
        renderPgGridBoard();
        renderPgInspector();
        updatePgStatusAndPreview();
      });
    }

    // Campos do Inspetor de Bloco
    const syncSelectedCellProp = () => {
      if (!pgSelectedCoord || !pgState.cells[pgSelectedCoord]) return;
      const cell = pgState.cells[pgSelectedCoord];
      const labelIn = document.getElementById("pg-cell-label");
      const behIn   = document.getElementById("pg-cell-behavior");
      const rotIn   = document.getElementById("pg-cell-rotation");
      const noteIn  = document.getElementById("pg-cell-note");

      if (labelIn) cell.label = labelIn.value;
      if (behIn) cell.behavior = behIn.value;
      if (rotIn) cell.rotation = Number(rotIn.value || 0);
      if (noteIn) cell.note = noteIn.value;

      savePgStateLocally();
      renderPgGridBoard();
    };

    ["pg-cell-label", "pg-cell-behavior", "pg-cell-rotation", "pg-cell-note"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("input", syncSelectedCellProp);
        el.addEventListener("change", syncSelectedCellProp);
      }
    });

    const btnDelCell = document.getElementById("btn-pg-delete-cell");
    if (btnDelCell) {
      btnDelCell.addEventListener("click", () => {
        if (pgSelectedCoord && pgState.cells[pgSelectedCoord]) {
          delete pgState.cells[pgSelectedCoord];
          pgSelectedCoord = null;
          savePgStateLocally();
          renderPgGridBoard();
          renderPgInspector();
          updatePgStatusAndPreview();
        }
      });
    }

    // Botões Salvar Projeto do Jogo e Botões Jogar / Editar
    const btnSaveBottom = document.getElementById("btn-save-profile-game");
    const btnSaveTop    = document.getElementById("btn-save-profile-game-top");
    if (btnSaveBottom) btnSaveBottom.addEventListener("click", saveProfileGameToServer);
    if (btnSaveTop) btnSaveTop.addEventListener("click", saveProfileGameToServer);

    const syncPgStateFromDomControls = () => {
      const readVal = (id, key) => {
        const el = document.getElementById(id);
        if (el && el.value) pgState[key] = el.value;
      };
      readVal("pg-game-title", "title");
      readVal("pg-game-tagline", "tagline");
      readVal("pg-game-visibility", "visibility");
      readVal("pg-theme-select", "theme");
      readVal("pg-camera-select", "camera");
      readVal("pg-difficulty-select", "difficulty");
      readVal("pg-gravity-select", "gravity");
      readVal("pg-speed-select", "speed");
      readVal("pg-win-select", "win");
      readVal("pg-avatar-select", "avatar");
      readVal("pg-reward-select", "reward");
      readVal("pg-grid-size-select", "grid_size");
      pgState.fit_outfit = getLiveFitOutfitSnapshot(pgState.fit_outfit);
    };

    const launchOwnGame = () => {
      syncPgStateFromDomControls();
      savePgStateLocally();
      updatePgStatusAndPreview();
      openProfileGamePlayer(pgState, currentUser || { name: "Meu Perfil", username: "voce" });
    };
    const btnPlayHero   = document.getElementById("btn-play-published-game");
    const btnPlayTop    = document.getElementById("btn-play-profile-game-top");
    const btnPlayBottom = document.getElementById("btn-play-profile-game-bottom");
    if (btnPlayHero) btnPlayHero.addEventListener("click", launchOwnGame);
    if (btnPlayTop) btnPlayTop.addEventListener("click", launchOwnGame);
    if (btnPlayBottom) btnPlayBottom.addEventListener("click", launchOwnGame);

    const btnEditHero = document.getElementById("btn-edit-published-game");
    if (btnEditHero) {
      btnEditHero.addEventListener("click", () => {
        const studio = document.getElementById("secao-game-studio");
        if (studio) {
          studio.removeAttribute("hidden");
          studio.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }

    loadUserProfileGameIntoStudio();
    renderPgInspirationGallery();
  }

  // ==========================================================================
  // 9C. TEMAS VISUAIS IMERSIVOS, AVATARES PIXEL ART & MOTOR DE PERSPECTIVAS
  // ==========================================================================
  const PG_THEME_PALETTES = {
    matrix: {
      bgTop: "#010803", bgBot: "#06210c", grid: "rgba(57,255,72,0.14)",
      wallTop: "#1c5e2a", wallFront: "#0d3516", wallRight: "#07200d", wallBorder: "#39ff48",
      accent: "#39ff48", accent2: "#a8ffba", hazard: "#ff3355", glow: "rgba(57,255,72,0.35)"
    },
    darkwear: {
      bgTop: "#050507", bgBot: "#121218", grid: "rgba(180,185,210,0.09)",
      wallTop: "#282a34", wallFront: "#16171e", wallRight: "#0d0e13", wallBorder: "#8c92a8",
      accent: "#e2e6f2", accent2: "#ff385c", hazard: "#ff2a55", glow: "rgba(220,226,245,0.28)"
    },
    industrial: {
      bgTop: "#0d0906", bgBot: "#241910", grid: "rgba(255,180,68,0.12)",
      wallTop: "#4d3e30", wallFront: "#2c2219", wallRight: "#1b140e", wallBorder: "#ffb84d",
      accent: "#ffc25c", accent2: "#ff7b29", hazard: "#ff4422", glow: "rgba(255,184,77,0.34)"
    },
    cyber_sp: {
      bgTop: "#050414", bgBot: "#180b2e", grid: "rgba(0,240,255,0.13)",
      wallTop: "#1f2b57", wallFront: "#111733", wallRight: "#090c1f", wallBorder: "#00f0ff",
      accent: "#ff38c8", accent2: "#00f0ff", hazard: "#ff2e63", glow: "rgba(0,240,255,0.36)"
    },
    acid: {
      bgTop: "#050d02", bgBot: "#162605", grid: "rgba(204,255,40,0.15)",
      wallTop: "#36570e", wallFront: "#1e3307", wallRight: "#111f03", wallBorder: "#ccff28",
      accent: "#d6ff38", accent2: "#38ff9c", hazard: "#ff2674", glow: "rgba(204,255,40,0.36)"
    },
    void: {
      bgTop: "#08080a", bgBot: "#1c1c20", grid: "rgba(255,255,255,0.11)",
      wallTop: "#38383d", wallFront: "#222226", wallRight: "#141417", wallBorder: "#f0f0f5",
      accent: "#ffffff", accent2: "#b8b8c2", hazard: "#ff4040", glow: "rgba(255,255,255,0.32)"
    }
  };

  const PG_CAMERA_LABELS = {
    side2d:  "↔️ 2D Lateral (Side-Scroller)",
    topdown: "🔽 Visão Superior (Top-Down)",
    iso:     "📐 Isométrico 2.5D",
    fixed:   "🖥️ Tela Fixa (Arena)"
  };

  const PG_AVATAR_LABELS = {
    fitlab:       "🧥 Fit Lab (Pixel Art)",
    visitor:      "👤 Foto de Perfil",
    cyber_runner: "🤖 Ciborgue (Pixel Art)",
    ghost:        "👻 Sombra (Pixel Art)"
  };

  function parsePgDims(gridSizeStr) {
    const parts = String(gridSizeStr || "16x10").split("x").map(Number);
    return {
      cols: parts[0] && parts[0] >= 8 ? parts[0] : 16,
      rows: parts[1] && parts[1] >= 6 ? parts[1] : 10
    };
  }

  function getLiveFitOutfitSnapshot(fallbackOutfit) {
    const readSvgSlot = (imgId, shapeId, fallbackSlot) => {
      const imgEl = document.getElementById(imgId);
      const shapeEl = document.getElementById(shapeId);
      let cutout = "";
      let fill = (fallbackSlot && fallbackSlot.fill) || "#1a1a1a";
      if (imgEl && imgEl.style.display !== "none") {
        cutout = imgEl.getAttribute("href") || imgEl.getAttribute("xlink:href") || "";
      }
      if (shapeEl) {
        const sf = shapeEl.getAttribute("fill");
        if (sf && sf !== "none") fill = sf;
      }
      if (!cutout && fallbackSlot && fallbackSlot.cutout) cutout = fallbackSlot.cutout;
      return { cutout, fill, name: (fallbackSlot && fallbackSlot.name) || "" };
    };

    let stored = null;
    try {
      if (window.__EMORPHOSIS_CURRENT_FIT__) {
        stored = window.__EMORPHOSIS_CURRENT_FIT__;
      } else {
        const raw = localStorage.getItem("emorphosis_current_fit_outfit");
        if (raw) stored = JSON.parse(raw);
      }
    } catch (e) {}

    const base = stored || fallbackOutfit || {
      acc:    { cutout: "assets/img/fitlab/drestudio-bone.png", fill: "#1d1d1d" },
      top:    { cutout: "assets/img/fitlab/aevus-jaqueta.png", fill: "#181818" },
      bottom: { cutout: "assets/img/fitlab/aevus-calca.png", fill: "#141414" },
      shoes:  { cutout: "assets/img/fitlab/shoes-vilela-rock-2fivelas.png", fill: "#141414" }
    };

    if (document.getElementById("mannequin-svg")) {
      return {
        acc:    readSvgSlot("svg-acc-img", "svg-acc-shape", base.acc),
        top:    readSvgSlot("svg-top-img", "svg-top-shape", base.top),
        bottom: readSvgSlot("svg-bottom-img", "svg-bottom-shape", base.bottom),
        shoes:  readSvgSlot("svg-shoes-img", "svg-shoes-shape", base.shoes)
      };
    }
    return base;
  }

  // ---- Renderização dos 6 Temas Imersivos de Fundo ----
  function drawImmersiveThemeBackground(ctx, W, H, theme, tSec, parX, parY) {
    const pal = PG_THEME_PALETTES[theme] || PG_THEME_PALETTES.matrix;

    // 1. Gradiente atmosférico de profundidade
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, pal.bgTop);
    bgGrad.addColorStop(1, pal.bgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (theme === "matrix") {
      // Curvas topográficas animadas em profundidade
      ctx.strokeStyle = "rgba(57, 255, 72, 0.14)";
      ctx.lineWidth = 1.4;
      for (let r = 0; r < 7; r++) {
        ctx.beginPath();
        const baseY = (H / 7) * (r + 0.5) + ((parY * 0.12) % 40);
        for (let x = -20; x <= W + 20; x += 24) {
          const y = baseY + Math.sin((x + parX * 0.25) * 0.012 + tSec * 0.9 + r * 1.1) * 18
                          + Math.cos((x - parX * 0.1) * 0.025 - r) * 8;
          if (x === -20) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Chuva de código Matrix translúcida
      ctx.font = "11px monospace";
      ctx.fillStyle = "rgba(57, 255, 72, 0.2)";
      const glyphs = "01アイウエオΞΔ79";
      for (let col = 0; col < Math.ceil(W / 32); col++) {
        const sx = ((col * 32 - (parX * 0.18)) % (W + 32) + (W + 32)) % (W + 32) - 16;
        const speed = 32 + (col % 5) * 14;
        const headY = ((tSec * speed + col * 67) % (H + 90)) - 30;
        for (let k = 0; k < 5; k++) {
          const ch = glyphs[(col * 3 + k + Math.floor(tSec * 4)) % glyphs.length];
          ctx.globalAlpha = 0.26 - k * 0.045;
          ctx.fillText(ch, sx, headY - k * 14);
        }
      }
      ctx.globalAlpha = 1;
    } else if (theme === "darkwear") {
      // Arcos subterrâneos góticos & colunas em paralaxe
      const archSpacing = 128;
      const offsetX = ((-parX * 0.25) % archSpacing + archSpacing) % archSpacing;
      ctx.fillStyle = "rgba(10, 10, 15, 0.72)";
      ctx.strokeStyle = "rgba(140, 146, 168, 0.16)";
      ctx.lineWidth = 2;
      for (let ax = offsetX - archSpacing; ax < W + archSpacing; ax += archSpacing) {
        ctx.fillRect(ax - 8, 0, 16, H);
        ctx.beginPath();
        ctx.arc(ax + archSpacing / 2, H * 0.32, archSpacing * 0.44, Math.PI, 0);
        ctx.stroke();
        // Correntes suspensas
        ctx.strokeStyle = "rgba(160, 165, 190, 0.15)";
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(ax + archSpacing * 0.5, 0);
        ctx.lineTo(ax + archSpacing * 0.5, H * 0.42 + Math.sin(tSec + ax) * 4);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Holofotes volumétricos oscilantes
      for (let s = 0; s < 3; s++) {
        const lx = W * (0.2 + s * 0.3) - (parX * 0.12) % 80;
        const flick = 0.07 + 0.03 * Math.sin(tSec * (2.5 + s) + s * 2);
        const cone = ctx.createLinearGradient(lx, 0, lx, H * 0.85);
        cone.addColorStop(0, `rgba(220, 226, 248, ${flick * 1.8})`);
        cone.addColorStop(1, "rgba(220, 226, 248, 0)");
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(lx - 14, 0);
        ctx.lineTo(lx + 14, 0);
        ctx.lineTo(lx + 92, H * 0.9);
        ctx.lineTo(lx - 92, H * 0.9);
        ctx.closePath();
        ctx.fill();
      }
      // Poeira / cinzas flutuantes
      ctx.fillStyle = "rgba(226, 230, 242, 0.25)";
      for (let p = 0; p < 22; p++) {
        const px = ((p * 71 + tSec * (12 + (p % 4) * 5)) % W);
        const py = ((p * 43 + Math.sin(tSec + p) * 18) % H + H) % H;
        ctx.fillRect(px, py, 2, 2);
      }
    } else if (theme === "industrial") {
      // Treliças metálicas diagonais + engrenagens gigantes girando ao fundo
      ctx.strokeStyle = "rgba(255, 184, 77, 0.11)";
      ctx.lineWidth = 2;
      const trussW = 90;
      const txOff = ((-parX * 0.2) % trussW + trussW) % trussW;
      for (let tx = txOff - trussW; tx < W + trussW; tx += trussW) {
        ctx.beginPath();
        ctx.moveTo(tx, 0);
        ctx.lineTo(tx + trussW, 74);
        ctx.moveTo(tx + trussW, 0);
        ctx.lineTo(tx, 74);
        ctx.stroke();
      }
      // Engrenagens lentas no fundo
      const drawGear = (gx, gy, rad, teeth, speed) => {
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(tSec * speed);
        ctx.strokeStyle = "rgba(255, 175, 65, 0.14)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < teeth; k++) {
          const ang = (k / teeth) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          ctx.lineTo(Math.cos(ang) * (rad + 10), Math.sin(ang) * (rad + 10));
          ctx.stroke();
        }
        ctx.restore();
      };
      drawGear(W * 0.22 - parX * 0.08, H * 0.56, 56, 12, 0.25);
      drawGear(W * 0.78 - parX * 0.08, H * 0.34, 42, 10, -0.35);
      // Faíscas subindo
      for (let sp = 0; sp < 18; sp++) {
        const sy = H - ((tSec * (36 + (sp % 5) * 10) + sp * 47) % (H + 20));
        const sx = ((sp * 61 + Math.sin(tSec * 2 + sp) * 20) % W + W) % W;
        ctx.fillStyle = sp % 2 === 0 ? "rgba(255, 194, 92, 0.55)" : "rgba(255, 110, 40, 0.45)";
        ctx.fillRect(sx, sy, 2.5, 2.5);
      }
    } else if (theme === "cyber_sp") {
      // Horizonte noturno de São Paulo (torres, Copan, antenas, neons ciano/magenta)
      const skyGlow = ctx.createRadialGradient(W * 0.5, H * 0.78, 20, W * 0.5, H * 0.78, W * 0.65);
      skyGlow.addColorStop(0, "rgba(255, 56, 200, 0.22)");
      skyGlow.addColorStop(0.5, "rgba(0, 240, 255, 0.09)");
      skyGlow.addColorStop(1, "rgba(5, 4, 20, 0)");
      ctx.fillStyle = skyGlow;
      ctx.fillRect(0, 0, W, H);

      const bCount = 16;
      const bW = Math.ceil(W / 10);
      const bOff = ((-parX * 0.16) % (bW * bCount) + (bW * bCount)) % (bW * bCount);
      for (let i = -2; i < bCount + 2; i++) {
        const bx = i * bW - (bOff % bW);
        const seed = Math.abs((i + 17) * 37);
        const bh = 90 + (seed % 165);
        const by = H - bh;
        ctx.fillStyle = i % 2 === 0 ? "rgba(10, 14, 38, 0.88)" : "rgba(18, 12, 42, 0.85)";
        ctx.fillRect(bx, by, bW - 4, bh);
        ctx.strokeStyle = i % 3 === 0 ? "rgba(255, 56, 200, 0.26)" : "rgba(0, 240, 255, 0.22)";
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, bW - 5, bh);
        // Janelas neon acesas
        ctx.fillStyle = i % 2 === 0 ? "rgba(0, 240, 255, 0.26)" : "rgba(255, 56, 200, 0.22)";
        for (let wy = by + 12; wy < H - 14; wy += 16) {
          for (let wx = bx + 8; wx < bx + bW - 14; wx += 14) {
            if (((wx + wy + seed) % 3) !== 0) ctx.fillRect(wx, wy, 6, 4);
          }
        }
        // Luz vermelha piscante no topo de antenas
        if (seed % 3 === 0) {
          ctx.strokeStyle = "rgba(180,220,255,0.28)";
          ctx.beginPath();
          ctx.moveTo(bx + bW * 0.5, by);
          ctx.lineTo(bx + bW * 0.5, by - 22);
          ctx.stroke();
          if (Math.sin(tSec * 4 + i) > 0) {
            ctx.fillStyle = "#ff2e63";
            ctx.beginPath();
            ctx.arc(bx + bW * 0.5, by - 23, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // Chuva neon diagonal Cyber SP
      ctx.strokeStyle = "rgba(0, 240, 255, 0.24)";
      ctx.lineWidth = 1.2;
      for (let rn = 0; rn < 34; rn++) {
        const rx = ((rn * 41 + tSec * 120) % (W + 80)) - 40;
        const ry = ((rn * 59 + tSec * 310) % (H + 60)) - 30;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 7, ry + 16);
        ctx.stroke();
      }
    } else if (theme === "acid") {
      // Tubos de contenção bio-acid com bolhas subindo + glitch horizontal
      for (let v = 0; v < 4; v++) {
        const vx = W * (0.14 + v * 0.24) - (parX * 0.14) % 90;
        const vatGrad = ctx.createLinearGradient(vx - 26, 0, vx + 26, 0);
        vatGrad.addColorStop(0, "rgba(204,255,40,0.03)");
        vatGrad.addColorStop(0.5, "rgba(204,255,40,0.14)");
        vatGrad.addColorStop(1, "rgba(204,255,40,0.03)");
        ctx.fillStyle = vatGrad;
        ctx.fillRect(vx - 26, 0, 52, H);
        ctx.strokeStyle = "rgba(204, 255, 40, 0.22)";
        ctx.strokeRect(vx - 26, 0, 52, H);
        // Bolhas ácidas
        ctx.strokeStyle = "rgba(214, 255, 56, 0.45)";
        for (let b = 0; b < 5; b++) {
          const by = H - ((tSec * (28 + b * 9) + v * 90 + b * 53) % (H + 30));
          const bx = vx + Math.sin(tSec * 2 + b + v) * 12;
          ctx.beginPath();
          ctx.arc(bx, by, 3 + (b % 3) * 2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      // Faixa sutil de glitch ácido
      if (Math.sin(tSec * 7.3) > 0.82) {
        const gy = ((Math.floor(tSec * 130) * 37) % H);
        ctx.fillStyle = "rgba(255, 38, 116, 0.12)";
        ctx.fillRect(0, gy, W, 6);
        ctx.fillStyle = "rgba(204, 255, 40, 0.14)";
        ctx.fillRect(0, gy + 4, W, 3);
      }
    } else if (theme === "void") {
      // Galeria brutalista minimalista: holofote central + anéis geométricos wireframe
      const radGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 10, W * 0.5, H * 0.45, Math.max(W, H) * 0.6);
      radGrad.addColorStop(0, "rgba(255, 255, 255, 0.1)");
      radGrad.addColorStop(1, "rgba(8, 8, 10, 0)");
      ctx.fillStyle = radGrad;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.translate(W * 0.5 - parX * 0.06, H * 0.48 - parY * 0.06);
      for (let ring = 1; ring <= 3; ring++) {
        ctx.save();
        ctx.rotate(tSec * (ring % 2 === 0 ? -0.18 : 0.14) * ring);
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.14 - ring * 0.03})`;
        ctx.lineWidth = 1.2;
        const rSize = ring * 68;
        ctx.strokeRect(-rSize / 2, -rSize / 2, rSize, rSize);
        ctx.restore();
      }
      ctx.restore();
    }

    // Vinheta cinematográfica + scanline sutil
    const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.48)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // ---- Renderização de Blocos 2D Estilizados (Lateral / Top-Down / Tela Fixa) ----
  function drawStyled2DBlock(ctx, e, pal, theme, tSec, doorsUnlocked, cameraMode) {
    const x = e.x;
    const y = e.y;
    const w = e.w;
    const h = e.h;

    if (e.type === "wall" || e.type === "moving_plat" || e.type === "ghost_block" || e.type === "push_box") {
      ctx.save();
      if (e.type === "ghost_block") ctx.globalAlpha = 0.58 + 0.18 * Math.sin(tSec * 6);

      // Sombra de profundidade no modo Top-Down
      if (cameraMode === "topdown") {
        ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
        ctx.fillRect(x + 4, y + 7, w - 2, h - 2);
      }

      const topH = cameraMode === "topdown" ? Math.floor(h * 0.74) : h;
      const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
      if (e.type === "push_box") {
        bodyGrad.addColorStop(0, "#664928");
        bodyGrad.addColorStop(1, "#362513");
      } else {
        bodyGrad.addColorStop(0, pal.wallTop);
        bodyGrad.addColorStop(1, pal.wallFront);
      }
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(x + 1, y + 1, w - 2, topH - 2);

      // Face frontal 3D no modo Top-Down
      if (cameraMode === "topdown") {
        ctx.fillStyle = e.type === "push_box" ? "#261a0c" : pal.wallRight;
        ctx.fillRect(x + 1, y + topH - 1, w - 2, h - topH);
      }

      // Textura temática interna do bloco
      if (theme === "industrial" && e.type !== "push_box") {
        // Faixas diagonais de alerta amarelo/preto no topo da plataforma
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 2, y + 2, w - 4, 6);
        ctx.clip();
        ctx.fillStyle = "#ffb84d";
        ctx.fillRect(x + 2, y + 2, w - 4, 6);
        ctx.fillStyle = "#18130d";
        for (let sx = x - 6; sx < x + w + 6; sx += 10) {
          ctx.beginPath();
          ctx.moveTo(sx, y + 8);
          ctx.lineTo(sx + 5, y + 2);
          ctx.lineTo(sx + 9, y + 2);
          ctx.lineTo(sx + 4, y + 8);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (theme === "matrix") {
        // Micro-circuito Matrix interno
        ctx.strokeStyle = "rgba(57, 255, 72, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 6, y + h * 0.5);
        ctx.lineTo(x + w * 0.45, y + h * 0.5);
        ctx.lineTo(x + w * 0.6, y + h * 0.3);
        ctx.lineTo(x + w - 6, y + h * 0.3);
        ctx.stroke();
        ctx.fillStyle = pal.wallBorder;
        ctx.fillRect(x + 4, y + 4, 3, 3);
        ctx.fillRect(x + w - 7, y + h - 7, 3, 3);
      } else if (theme === "cyber_sp") {
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x + 2, y + 2, w - 4, 3);
        ctx.fillStyle = "rgba(0, 240, 255, 0.25)";
        ctx.fillRect(x + 6, y + 10, w - 12, 2);
      } else if (theme === "acid") {
        ctx.strokeStyle = "rgba(204, 255, 40, 0.35)";
        ctx.strokeRect(x + 6, y + 6, w - 12, Math.max(4, topH - 12));
      } else if (theme === "darkwear") {
        // Rebites metálicos sutis
        ctx.fillStyle = "rgba(200, 206, 224, 0.45)";
        ctx.fillRect(x + 5, y + 5, 2, 2);
        ctx.fillRect(x + w - 7, y + 5, 2, 2);
        ctx.fillRect(x + 5, y + topH - 7, 2, 2);
        ctx.fillRect(x + w - 7, y + topH - 7, 2, 2);
      }

      ctx.strokeStyle = e.type === "push_box" ? "#ffbe6b" : pal.wallBorder;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);

      // Linha de brilho na borda superior
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(x + 2, y + 2, w - 4, 1.5);

      if (e.type === "push_box") {
        ctx.strokeStyle = "rgba(255, 210, 140, 0.55)";
        ctx.beginPath();
        ctx.moveTo(x + 5, y + 5);
        ctx.lineTo(x + w - 5, y + h - 5);
        ctx.moveTo(x + w - 5, y + 5);
        ctx.lineTo(x + 5, y + h - 5);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (e.type === "goal") {
      // Vórtice animado do Portal de Vitória
      const cx = x + w / 2;
      const cy = y + h / 2;
      ctx.save();
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, w * 0.52);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.4, pal.accent);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.48, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = pal.accent2 || "#ffffff";
      ctx.lineWidth = 2;
      ctx.translate(cx, cy);
      ctx.rotate(tSec * 3.2);
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.34, 0, Math.PI * 1.45);
      ctx.stroke();
      ctx.rotate(-tSec * 6.0);
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.2, 0, Math.PI * 1.3);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (e.type === "spikes") {
      // Espinhos metálicos / laser afiados
      ctx.save();
      ctx.fillStyle = pal.hazard;
      const count = 3;
      const sw = (w - 4) / count;
      for (let i = 0; i < count; i++) {
        const bx = x + 2 + i * sw;
        ctx.beginPath();
        ctx.moveTo(bx, y + h - 2);
        ctx.lineTo(bx + sw / 2, y + 6);
        ctx.lineTo(bx + sw, y + h - 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (e.type === "drone") {
      // Drone Sentinela giratório com olho scanner
      const cx = x + w / 2;
      const cy = y + h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tSec * 4.5);
      ctx.fillStyle = "#22252e";
      ctx.strokeStyle = pal.hazard;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const r = k % 2 === 0 ? w * 0.4 : w * 0.24;
        if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.hazard;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (e.type === "stalker") {
      // Inimigo Caçador: corpo cibernético escuro + aura radar vermelha + olhos hostis
      const cx = x + w / 2;
      const cy = y + h / 2;
      ctx.save();
      const pulse = 0.16 + 0.1 * Math.sin(tSec * 6);
      ctx.fillStyle = `rgba(255, 38, 74, ${pulse})`;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#160a12";
      ctx.strokeStyle = pal.hazard;
      ctx.lineWidth = 2;
      ctx.fillRect(x + 7, y + 6, w - 14, h - 12);
      ctx.strokeRect(x + 7, y + 6, w - 14, h - 12);
      // Olhos vermelhos brilhantes
      ctx.fillStyle = "#ff2e55";
      ctx.fillRect(x + 12, y + 14, 6, 4);
      ctx.fillRect(x + w - 18, y + 14, 6, 4);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x + 14, y + 15, 2, 2);
      ctx.fillRect(x + w - 16, y + 15, 2, 2);
      ctx.restore();
      return;
    }

    if (e.type === "turret") {
      // Torreta Laser direcional
      const cx = x + w / 2;
      const cy = y + h / 2;
      ctx.save();
      ctx.fillStyle = pal.wallFront;
      ctx.strokeStyle = pal.hazard;
      ctx.lineWidth = 1.8;
      ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
      ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
      // Cano apontando para a rotação da torreta (default 90 = direita, 270 = esquerda, 0 = cima, 180 = baixo)
      const rotRad = ((Number(e.rotation || 90) - 90) * Math.PI) / 180;
      ctx.translate(cx, cy);
      ctx.rotate(rotRad);
      ctx.fillStyle = "#ff385c";
      ctx.fillRect(2, -4, w * 0.44, 8);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (e.type === "laser_gate") {
      // Barreira Laser Pulsante (ON = letal / OFF = segura para passar)
      const isOn = !!e._laserOn;
      ctx.save();
      ctx.fillStyle = "#1c1f26";
      ctx.fillRect(x + 2, y + 2, w - 4, 6);
      ctx.fillRect(x + 2, y + h - 8, w - 4, 6);
      if (isOn) {
        ctx.shadowColor = pal.hazard;
        ctx.shadowBlur = 14;
        ctx.fillStyle = pal.hazard;
        ctx.fillRect(x + w / 2 - 4, y + 8, 8, h - 16);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x + w / 2 - 1.5, y + 8, 3, h - 16);
      } else {
        ctx.strokeStyle = "rgba(255, 60, 80, 0.28)";
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(x + w / 2, y + 8);
        ctx.lineTo(x + w / 2, y + h - 8);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
      return;
    }

    if (e.type === "crusher") {
      // Prensa Industrial Esmagadora
      ctx.save();
      ctx.fillStyle = "#3a2d24";
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.strokeStyle = pal.hazard;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      // Dentes esmagadores na parte inferior
      ctx.fillStyle = "#ff4433";
      for (let k = 0; k < 4; k++) {
        const bx = x + 4 + k * ((w - 8) / 4);
        ctx.fillRect(bx, y + h - 7, 6, 5);
      }
      ctx.fillStyle = "#ffbe55";
      ctx.fillRect(x + 6, y + 6, w - 12, 4);
      ctx.restore();
      return;
    }

    if (e.type === "locked_door") {
      ctx.save();
      ctx.fillStyle = doorsUnlocked ? "rgba(57,255,72,0.14)" : "rgba(255,155,30,0.34)";
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.strokeStyle = doorsUnlocked ? "#39ff48" : "#ffaa22";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = "#ffffff";
      ctx.font = "20px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(doorsUnlocked ? "🔓" : "🚪", x + w / 2, y + h / 2 + 1);
      ctx.restore();
      return;
    }

    // EXPOSITOR DO MEU FIT LAB: vitrine de vidro iluminada com luz superior, pedestal e figura de sombra vestindo o Fit Lab em pixel art
    if (e.type === "fit_showcase") {
      ctx.save();
      // Fundo escuro interno da cabine de vidro
      ctx.fillStyle = "rgba(4, 14, 8, 0.9)";
      ctx.fillRect(x + 3, y + 1, w - 6, h - 2);
      // Cone de luz iluminado vindo da luminária do topo
      const beam = ctx.createLinearGradient(x, y + 2, x, y + h - 6);
      beam.addColorStop(0, "rgba(255, 255, 255, 0.34)");
      beam.addColorStop(0.45, pal.glow);
      beam.addColorStop(1, "rgba(0, 0, 0, 0.1)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(x + 9, y + 3);
      ctx.lineTo(x + w - 9, y + 3);
      ctx.lineTo(x + w - 4, y + h - 6);
      ctx.lineTo(x + 4, y + h - 6);
      ctx.closePath();
      ctx.fill();
      // Luminária neon no topo da vitrine
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x + 10, y + 2, w - 20, 2);
      // Pedestal metálico com brilho neon na base
      ctx.fillStyle = pal.wallTop;
      ctx.fillRect(x + 4, y + h - 7, w - 8, 6);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(x + 6, y + h - 7, w - 12, 1.5);
      // Desenha a figura de sombra vestindo o Fit Lab em pixel art dentro da vitrine
      const vitrineSpr = e._showcaseSprite && e._showcaseSprite.frames && e._showcaseSprite.frames[0];
      if (vitrineSpr) {
        ctx.imageSmoothingEnabled = false;
        const sw = Math.floor(w * 0.64);
        const sh = Math.floor(h * 0.84);
        ctx.drawImage(vitrineSpr, x + (w - sw) / 2, y + 4, sw, sh);
      }
      // Reflexos diagonais do vidro da vitrine
      ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 7, y + 13);
      ctx.lineTo(x + 15, y + 5);
      ctx.moveTo(x + w - 16, y + h - 10);
      ctx.lineTo(x + w - 7, y + h - 19);
      ctx.stroke();
      // Moldura neon da vitrine de vidro
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.7;
      ctx.strokeRect(x + 3.5, y + 1.5, w - 7, h - 3);
      ctx.restore();
      return;
    }

    // PLACA / ARTE DO PERFIL: quadro de galeria iluminado mostrando a arte real da vitrine do usuário
    if (e.type === "lore_sign") {
      ctx.save();
      ctx.fillStyle = "rgba(4, 14, 7, 0.92)";
      ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);

      if (e._artImg && e._artImg.complete && e._artImg.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 5, y + 5, w - 10, h - 10);
        ctx.clip();
        const iw = e._artImg.naturalWidth;
        const ih = e._artImg.naturalHeight;
        const sc = Math.max((w - 10) / iw, (h - 10) / ih);
        const dw = iw * sc;
        const dh = ih * sc;
        ctx.drawImage(e._artImg, x + w / 2 - dw / 2, y + h / 2 - dh / 2, dw, dh);
        ctx.restore();
        // Brilho de galeria no canto
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x + 5, y + 5, 6, 2);
      } else {
        ctx.fillStyle = pal.glow;
        ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
        ctx.font = "20px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#ffffff";
        ctx.fillText("🖼️", x + w / 2, y + h / 2);
      }
      ctx.restore();
      return;
    }

    // Demais blocos especiais (terminal, key, checkpoint, jumppad, etc.)
    ctx.save();
    if (e.type === "terminal") {
      ctx.fillStyle = e.collected ? "rgba(57,255,72,0.16)" : pal.glow;
      ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
    } else if (e.type === "jumppad") {
      ctx.fillStyle = pal.accent;
      ctx.fillRect(x + 4, y + h - 10, w - 8, 8);
    } else if (e.type === "dashbelt") {
      ctx.fillStyle = "rgba(0,240,255,0.22)";
      ctx.fillRect(x + 2, y + h - 14, w - 4, 12);
    }
    const meta = PG_BLOCKS_BY_TYPE[e.type];
    if (meta && meta.icon) {
      ctx.globalAlpha = e.collected && e.type === "terminal" ? 0.55 : 1;
      ctx.font = "22px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      const bob = e.type === "key" ? Math.sin(tSec * 3.5 + e.phase) * 2.5 : 0;
      ctx.fillText(meta.icon, x + w / 2, y + h / 2 + 1 + bob);
    }
    ctx.restore();
  }

  // ---- Mini-Mapa Estilizado na Vitrine do Perfil ----
  function renderPgMiniMapCanvas(canvas, gameData) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    if (gameData && (gameData.is_official_emorphosis || gameData.genre === "rpg")) {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#020804");
      grad.addColorStop(1, "#092610");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Skyline neon
      ctx.fillStyle = "#06180a";
      const bh = [70, 108, 62, 122, 85, 98, 72, 114];
      bh.forEach((b, i) => {
        ctx.fillRect(i * (w / 8), h - 46 - b, w / 8 - 4, b);
      });
      // Estrada neon
      ctx.fillStyle = "#040c06";
      ctx.fillRect(0, h - 46, w, 46);
      ctx.strokeStyle = "#19f028";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h - 46);
      ctx.lineTo(w, h - 46);
      ctx.stroke();

      // Pixel Runner
      ctx.fillStyle = "#19f028";
      ctx.fillRect(48, h - 84, 18, 32);
      ctx.fillStyle = "#041106";
      ctx.fillRect(51, h - 80, 12, 24);
      ctx.fillStyle = "#39ff48";
      ctx.fillRect(56, h - 77, 8, 4);

      // Textos Arcade
      ctx.textAlign = "center";
      ctx.fillStyle = "#39ff48";
      ctx.font = "bold 11px 'Share Tech Mono', monospace";
      ctx.fillText("🎮 JOGO OFICIAL EMORPHOSIS · EXPLORAÇÃO & LORE", w / 2, 34);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px 'Share Tech Mono', monospace";
      ctx.fillText("METAMORPHOSIS // RUA VIVA", w / 2, 62);
      ctx.fillStyle = "rgba(185,255,192,0.88)";
      ctx.font = "11px 'Share Tech Mono', monospace";
      ctx.fillText("CORRIDA · CONFRONTO · SINAL PIRATA · RANKING · CHAT MUTANTE", w / 2, h - 18);
      ctx.textAlign = "left";
      return;
    }

    const { cols, rows } = parsePgDims(gameData && gameData.grid_size);
    const theme = (gameData && gameData.theme) || "matrix";
    const pal = PG_THEME_PALETTES[theme] || PG_THEME_PALETTES.matrix;

    const cw = w / cols;
    const ch = h / rows;

    drawImmersiveThemeBackground(ctx, w, h, theme, 1.2, 0, 0);

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= cols; x++) {
      ctx.beginPath();
      ctx.moveTo(x * cw, 0);
      ctx.lineTo(x * cw, h);
      ctx.stroke();
    }
    for (let y = 0; y <= rows; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * ch);
      ctx.lineTo(w, y * ch);
      ctx.stroke();
    }

    const cells = (gameData && gameData.cells) || {};
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${Math.max(10, Math.floor(Math.min(cw, ch) * 0.65))}px sans-serif`;

    Object.keys(cells).forEach((key) => {
      const cell = cells[key];
      if (!cell || !cell.type) return;
      const [gx, gy] = key.split("_").map(Number);
      if (isNaN(gx) || isNaN(gy) || gx < 0 || gx >= cols || gy < 0 || gy >= rows) return;

      const px = gx * cw;
      const py = gy * ch;
      if (cell.type === "wall" || cell.type === "moving_plat" || cell.type === "ghost_block") {
        ctx.fillStyle = cell.type === "ghost_block" ? "rgba(180,255,200,0.28)" : pal.wallTop;
        ctx.fillRect(px + 1, py + 1, cw - 2, ch - 2);
        ctx.strokeStyle = pal.wallBorder;
        ctx.strokeRect(px + 1.5, py + 1.5, cw - 3, ch - 3);
      } else if (cell.type === "spikes" || cell.type === "drone") {
        ctx.fillStyle = "rgba(255,50,70,0.34)";
        ctx.fillRect(px + 1, py + 1, cw - 2, ch - 2);
      } else if (cell.type === "goal" || cell.type === "spawn") {
        ctx.fillStyle = cell.type === "goal" ? pal.glow : "rgba(0,220,255,0.28)";
        ctx.fillRect(px + 1, py + 1, cw - 2, ch - 2);
      }

      const meta = PG_BLOCKS_BY_TYPE[cell.type];
      if (meta && meta.icon && cell.type !== "wall") {
        ctx.fillStyle = "#ffffff";
        ctx.fillText(meta.icon, px + cw / 2, py + ch / 2 + 1);
      }
    });
  }

  // ---- Gerador de Sprites Pixel Art (Ciborgue, Sombra, Fit Lab) & Foto de Perfil ----
  function buildPixelMatrixCanvas(rowsStr, paletteMap) {
    const h = rowsStr.length;
    const w = rowsStr[0].length;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    for (let y = 0; y < h; y++) {
      const row = rowsStr[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        const col = paletteMap[ch];
        if (col) {
          g.fillStyle = col;
          g.fillRect(x, y, 1, 1);
        }
      }
    }
    return c;
  }

  function buildCyborgPixelFrames(accentCol) {
    const pal = {
      "O": "#090c10", // outline escuro
      "M": "#8f9bb0", // metal claro
      "D": "#4d5668", // metal escuro
      "B": "#1f2430", // armadura escura
      "V": accentCol || "#00f5ff", // visor neon
      "W": "#e6ffff", // brilho visor
      "G": "#39ff48"  // núcleo energia
    };
    const f0 = [
      ".....OOOOOO.....",
      "....OMMMMMMO....",
      "...OMDDDDDDMO...",
      "...OMOVVVWVMO...",
      "...OMOVVVVVMO...",
      "....ODDDDDDO....",
      ".....OOBBOO.....",
      "...OOBBBBBBOO...",
      "..OMOBBGGGBOMO..",
      "..ODOBBBBBBBDO..",
      "..OMOBBBBBBBMO..",
      "..O.OBBMMBBBO.O.",
      "....OBBBBBBO....",
      "....ODDOODDO....",
      "....OMMOOMMO....",
      "....ODDOODDO....",
      "...OOMMOOMMOO...",
      "...OVVVOOVVVO...",
      "...OOOOOOOOOO..."
    ];
    const f1 = [
      ".....OOOOOO.....",
      "....OMMMMMMO....",
      "...OMDDDDDDMO...",
      "...OMOVVVWVMO...",
      "...OMOVVVVVMO...",
      "....ODDDDDDO....",
      ".....OOBBOO.....",
      "...OOBBBBBBOO...",
      "..ODOBBGGGBODO..",
      "..OMOBBBBBBBMO..",
      "...OOBBBBBBBOO..",
      "....OBBMMBBBO...",
      "....OBBBBBBO....",
      "...ODDO..ODDO...",
      "..OMMO....OMMO..",
      "..ODDO....ODDO..",
      "..OVVO....OVVO..",
      "..OOOO....OOOO..",
      "................"
    ];
    return [buildPixelMatrixCanvas(f0, pal), buildPixelMatrixCanvas(f1, pal)];
  }

  function buildShadowPixelFrames(accentCol) {
    const pal = {
      "O": "#050608", // preto abissal
      "S": "#141720", // manto sombra
      "H": "#2b3142", // borda capuz
      "E": accentCol || "#ffffff", // olho brilhante
      "M": "rgba(18, 22, 32, 0.72)" // fumaça inferior
    };
    const f0 = [
      ".....OOOOOO.....",
      "....OHHHHSSO....",
      "...OHSSSSSSSO...",
      "...OSOOOOOOSO...",
      "...OSOEOOEOSO...",
      "...OSOOOOOOSO...",
      "...OHSSSSSSSO...",
      "..OHSSSSSSSSSO..",
      "..OSSSSSSSSSSO..",
      "..OSSSSSSSSSSO..",
      "..OSOSOOOOOSOO..",
      "..OSSSSSSSSSSO..",
      "..OSSSSSSSSSSO..",
      "..OS.OSSSSO.SO..",
      "..O..OSSSO..MO..",
      ".....OS.SO......",
      "....MM...MM.....",
      "................"
    ];
    const f1 = [
      "................",
      ".....OOOOOO.....",
      "....OHHHHSSO....",
      "...OHSSSSSSSO...",
      "...OSOOOOOOSO...",
      "...OSOEOOEOSO...",
      "...OSOOOOOOSO...",
      "...OHSSSSSSSO...",
      "..OHSSSSSSSSSO..",
      "..OSSSSSSSSSSO..",
      "..OSSSSSSSSSSO..",
      "..OSOSOOOOOSOO..",
      "..OSSSSSSSSSSO..",
      "..OSS.OSSO.SSO..",
      "...OM..OO..MO...",
      "....M......M....",
      "................",
      "................"
    ];
    return [buildPixelMatrixCanvas(f0, pal), buildPixelMatrixCanvas(f1, pal)];
  }

  function buildFitLabPixelSpriteController(outfit, accentCol) {
    // Resolução 44x64 pixels nativos: mantém estampas, recortes, caimento e calçados muito mais fidedignos ao manequim real
    const W = 44;
    const H = 64;
    const state = { frames: [null, null], ready: false };

    const drawContainPixel = (g, img, sx, sy, sw, sh, dx, dy, dw, dh) => {
      const srcW = sw || img.naturalWidth || img.width;
      const srcH = sh || img.naturalHeight || img.height;
      if (!srcW || !srcH) return;
      const scale = Math.min(dw / srcW, dh / srcH);
      const rw = Math.max(1, Math.round(srcW * scale));
      const rh = Math.max(1, Math.round(srcH * scale));
      const ox = Math.round(dx + (dw - rw) / 2);
      const oy = Math.round(dy + (dh - rh) / 2);
      g.drawImage(img, sx, sy, srcW, srcH, ox, oy, rw, rh);
    };

    const quantizeAndOutline = (canvas) => {
      const g = canvas.getContext("2d");
      const imgData = g.getImageData(0, 0, W, H);
      const d = imgData.data;
      const solid = new Uint8Array(W * H);

      for (let i = 0; i < W * H; i++) {
        const idx = i * 4;
        if (d[idx + 3] < 95) {
          d[idx + 3] = 0;
          solid[i] = 0;
        } else {
          // Quantização suave (passo 12) preservando estampas, lavagens jeans e detalhes reais das peças
          const r = Math.min(255, Math.round(d[idx] / 12) * 12);
          const gr = Math.min(255, Math.round(d[idx + 1] / 12) * 12);
          const b = Math.min(255, Math.round(d[idx + 2] / 12) * 12);
          d[idx]     = r;
          d[idx + 1] = gr;
          d[idx + 2] = b;
          d[idx + 3] = 255;
          solid[i] = 1;
        }
      }
      // Contorno pixel art nítido de 1px ao redor da silhueta
      const out = new Uint8ClampedArray(d);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const p = y * W + x;
          if (solid[p]) continue;
          const hasNbr =
            (x > 0 && solid[p - 1]) ||
            (x < W - 1 && solid[p + 1]) ||
            (y > 0 && solid[p - W]) ||
            (y < H - 1 && solid[p + W]);
          if (hasNbr) {
            const idx = p * 4;
            out[idx] = 7;
            out[idx + 1] = 10;
            out[idx + 2] = 13;
            out[idx + 3] = 255;
          }
        }
      }
      imgData.data.set(out);
      g.putImageData(imgData, 0, 0);
    };

    const drawBaseFrame = (loadedImgs, stride) => {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";

      // Figura de Sombra em Pixel Art (silhueta escura abissal + olhos brilhantes vestindo as roupas reais do Fit Lab)
      g.fillStyle = "#0b0d14";
      g.fillRect(16, 5, 12, 10);  // cabeça sombria
      g.fillRect(18, 4, 8, 2);    // topo da cabeça
      g.fillRect(19, 14, 6, 3);   // pescoço sombra
      g.fillStyle = "#1b2130";
      g.fillRect(17, 5, 10, 1);   // brilho sutil de contorno na sombra
      g.fillRect(16, 6, 1, 8);
      // Olhos luminosos da figura de sombra
      g.fillStyle = accentCol || "#52ff5e";
      g.fillRect(18, 9, 3, 2);    // olho esquerdo
      g.fillRect(24, 9, 3, 2);    // olho direito
      g.fillStyle = "#ffffff";
      g.fillRect(19, 9, 1, 1);
      g.fillRect(25, 9, 1, 1);

      // Tronco, braços e pernas da figura de sombra por baixo das roupas
      g.fillStyle = "#0b0d14";
      g.fillRect(12, 16, 20, 18); // tronco sombra
      g.fillRect(7, 18, 5, 16);   // braço esquerdo sombra
      g.fillRect(32, 18, 5, 16);  // braço direito sombra
      g.fillRect(13, 34, 7, 20);  // perna esquerda sombra
      g.fillRect(24, 34, 7, 20);  // perna direita sombra

      const lxOff = stride ? -2 : 0;
      const rxOff = stride ? 2 : 0;

      // 1. Sapatos / Botas (esquerdo e direito com passo animado)
      const shoesImg = loadedImgs.shoes;
      if (shoesImg) {
        const halfW = Math.floor(shoesImg.width / 2);
        drawContainPixel(g, shoesImg, 0, 0, halfW, shoesImg.height, 8 + lxOff, 51, 13, 11);
        drawContainPixel(g, shoesImg, halfW, 0, shoesImg.width - halfW, shoesImg.height, 23 + rxOff, 51, 13, 11);
      } else {
        g.fillStyle = (outfit && outfit.shoes && outfit.shoes.fill) || "#181818";
        g.fillRect(10 + lxOff, 54, 9, 7);
        g.fillRect(25 + rxOff, 54, 9, 7);
      }

      // 2. Calça / Bermuda (mantendo proporção real da peça do Fit Lab)
      const botImg = loadedImgs.bottom;
      if (botImg) {
        drawContainPixel(g, botImg, 0, 0, botImg.width, botImg.height, 8, 32, 28, 25);
      } else {
        g.fillStyle = (outfit && outfit.bottom && outfit.bottom.fill) || "#1c2028";
        g.fillRect(13, 33, 8, 22);
        g.fillRect(23, 33, 8, 22);
        g.fillRect(13, 33, 18, 6);
      }

      // 3. Parte de cima / Jaqueta / Hoodie / Camiseta (preservando estampa e corte)
      const topImg = loadedImgs.top;
      if (topImg) {
        drawContainPixel(g, topImg, 0, 0, topImg.width, topImg.height, 4, 14, 36, 24);
      } else {
        g.fillStyle = (outfit && outfit.top && outfit.top.fill) || accentCol || "#22262e";
        g.fillRect(10, 16, 24, 18);
        g.fillRect(7, 17, 5, 14);
        g.fillRect(32, 17, 5, 14);
      }

      // 4. Acessório / Boné / Chapéu
      const accImg = loadedImgs.acc;
      if (accImg) {
        drawContainPixel(g, accImg, 0, 0, accImg.width, accImg.height, 13, 0, 18, 10);
      } else if (outfit && outfit.acc && outfit.acc.fill) {
        g.fillStyle = outfit.acc.fill;
        g.fillRect(15, 3, 14, 5);
      }

      try {
        quantizeAndOutline(c);
      } catch (e) {}
      return c;
    };

    const loadedImgs = { acc: null, top: null, bottom: null, shoes: null };
    state.frames = [drawBaseFrame(loadedImgs, 0), drawBaseFrame(loadedImgs, 1)];
    state.ready = true;

    const slots = ["acc", "top", "bottom", "shoes"];
    slots.forEach((slotKey) => {
      const url = outfit && outfit[slotKey] && outfit[slotKey].cutout;
      if (!url) return;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        loadedImgs[slotKey] = img;
        state.frames = [drawBaseFrame(loadedImgs, 0), drawBaseFrame(loadedImgs, 1)];
      };
      img.src = url;
    });

    return state;
  }

  function drawIlluminatedVitrineCanvas(canvas, spriteCtrl, pal, tSec) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    const accent = (pal && pal.accent) || "#39ff48";
    const glow = (pal && pal.glow) || "rgba(57,255,72,0.34)";

    // Fundo escuro da câmara da vitrine
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#041208");
    bg.addColorStop(0.55, "#061b0c");
    bg.addColorStop(1, "#020804");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Grade pixelada sutil no fundo da vitrine
    ctx.strokeStyle = "rgba(57, 255, 72, 0.1)";
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 16) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (let gy = 0; gy < H; gy += 16) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }

    // Feixe de luz volumétrico superior da vitrine iluminada
    const pulse = 0.85 + 0.15 * Math.sin((tSec || 0) * 3.0);
    const beam = ctx.createLinearGradient(0, 14, 0, H - 36);
    beam.addColorStop(0, `rgba(255, 255, 255, ${0.34 * pulse})`);
    beam.addColorStop(0.35, glow);
    beam.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(W * 0.28, 14);
    ctx.lineTo(W * 0.72, 14);
    ctx.lineTo(W * 0.9, H - 34);
    ctx.lineTo(W * 0.1, H - 34);
    ctx.closePath();
    ctx.fill();

    // Luminária de LED no teto da vitrine
    ctx.fillStyle = "#122417";
    ctx.fillRect(W * 0.24, 6, W * 0.52, 10);
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14;
    ctx.fillRect(W * 0.28, 12, W * 0.44, 4);
    ctx.shadowBlur = 0;

    // Pedestal iluminado no piso da vitrine
    ctx.fillStyle = "#0e2214";
    ctx.fillRect(W * 0.16, H - 38, W * 0.68, 24);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(W * 0.16, H - 38, W * 0.68, 24);
    // Anel neon no topo do pedestal
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin((tSec || 0) * 4.0);
    ctx.beginPath();
    ctx.ellipse(W / 2, H - 38, W * 0.27, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Figura de Sombra em Pixel Art vestindo o look real do Fit Lab
    const spr = spriteCtrl && spriteCtrl.frames && spriteCtrl.frames[0];
    if (spr) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      const scale = Math.min((W * 0.68) / spr.width, (H * 0.72) / spr.height);
      const dw = Math.round(spr.width * scale);
      const dh = Math.round(spr.height * scale);
      const bob = Math.round(Math.sin((tSec || 0) * 2.5) * 2);
      ctx.shadowColor = accent;
      ctx.shadowBlur = 14;
      ctx.drawImage(spr, Math.round((W - dw) / 2), Math.round(H - 38 - dh + bob), dw, dh);
      ctx.restore();
    }

    // Reflexos de vidro da vitrine (faixas diagonais translúcidas)
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
    ctx.beginPath();
    ctx.moveTo(14, 70);
    ctx.lineTo(74, 10);
    ctx.lineTo(94, 10);
    ctx.lineTo(14, 90);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W - 14, H - 90);
    ctx.lineTo(W - 84, H - 20);
    ctx.lineTo(W - 68, H - 20);
    ctx.lineTo(W - 14, H - 74);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Moldura externa de vidro neon
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, W - 16, H - 16);
  }

  // ---- Galeria de Exemplos de Jogos Jogáveis para Inspiração ----
  function buildInspirationCellMap(specList) {
    const cells = {};
    specList.forEach(([x, y, type, extra]) => {
      const meta = PG_BLOCKS_BY_TYPE[type];
      cells[`${x}_${y}`] = Object.assign({
        type,
        label: meta ? meta.name : type,
        behavior: "static",
        rotation: 0,
        note: ""
      }, extra || {});
    });
    return cells;
  }

  const PG_INSPIRATION_GAMES = [
    {
      id: "insp_cyber_sp_parkour",
      title: "🌃 MEGA PARKOUR TELHADOS SP",
      tagline: "Fase gigante (28×16): escale 4 torres neon, desvie de torretas e prensas e descubra a senha secreta pelas 3 pistas nos telhados!",
      genre: "parkour",
      theme: "cyber_sp",
      camera: "side2d",
      difficulty: "hardcore",
      gravity: "normal",
      speed: "fast",
      win: "terminal",
      avatar: "cyber_runner",
      grid_size: "28x16",
      abilities: ["double_jump", "wall_jump", "dash", "hack_terminals"],
      cells: buildInspirationCellMap([
        // Piso inicial + armadilha no abismo inferior
        [0,14,"wall"],[1,14,"wall"],[2,14,"wall"],[3,14,"wall"],[4,14,"wall"],
        ...Array.from({length:23},(_,i)=>[i+5,15,"spikes"]),
        [1,13,"spawn",{label:"Base Paulista"}],
        [3,13,"lore_sign",{label:"Pista SP #1/3",note:"PISTA 1/3 DA SENHA DO HELIPONTO: Os dois primeiros dígitos são 73. Use Shift para Dash e Espaço 2x para Pulo Duplo!"}],
        [4,13,"jumppad",{label:"Impulso Torre 01"}],

        // Torre 01 (esquerda -> centro-baixo)
        [6,12,"wall"],[7,12,"wall"],[8,12,"wall"],[9,12,"wall"],
        [8,11,"laser_gate",{label:"Laser Telhado A"}],
        [10,11,"ghost_block"],[11,11,"ghost_block"],
        [12,10,"wall"],[13,10,"wall"],[14,10,"wall"],
        [13,9,"checkpoint",{label:"Checkpoint Minhocão"}],
        [14,9,"dashbelt"],

        // Zona de Prensa + Drone + Pista 2 no andar inferior secreto
        [16,12,"wall"],[17,12,"wall"],[18,12,"wall"],
        [17,11,"lore_sign",{label:"Pista SP #2/3",note:"PISTA 2/3 DA SENHA DO HELIPONTO: O terceiro dígito é 9. Agora suba pelo trampolim à direita!"}],
        [18,11,"jumppad",{label:"Impulso Subida"}],
        [16,8,"crusher",{label:"Prensa Hidráulica"}],
        [17,9,"wall"],[18,9,"wall"],[19,9,"wall"],

        // Escalada vertical + Torreta Laser + Plataformas Móveis
        [21,10,"wall"],[22,10,"wall"],[23,10,"wall"],
        [22,9,"jumppad"],
        [24,8,"wall"],[25,8,"wall"],[26,8,"wall"],
        [25,7,"turret",{label:"Torreta Paulista",rotation:270}],
        [20,7,"moving_plat",{label:"Viga Móvel",behavior:"moving_h"}],
        [15,6,"wall"],[16,6,"wall"],[17,6,"wall"],
        [16,5,"drone",{label:"Serra Neon",behavior:"moving_h"}],
        [12,5,"ghost_block"],[13,5,"ghost_block"],
        [9,5,"wall"],[10,5,"wall"],[11,5,"wall"],
        [10,4,"checkpoint",{label:"Checkpoint Copan"}],
        [9,4,"fit_showcase",{label:"Vitrine Cyber SP",note:"Look exclusivo exposto no topo do Edifício Copan!"}],

        // Pista 3 no terraço superior esquerdo
        [5,6,"wall"],[6,6,"wall"],[7,6,"wall"],
        [6,5,"laser_gate",{label:"Laser Cobertura"}],
        [2,5,"wall"],[3,5,"wall"],[4,5,"wall"],
        [3,4,"lore_sign",{label:"Pista SP #3/3",note:"PISTA 3/3 DA SENHA DO HELIPONTO: O último dígito é 1. Junte as 3 pistas e destranque o Terminal no topo à direita!"}],
        [4,4,"teleport",{label:"Teleporte Cobertura A"}],

        // Cobertura Final (direita-topo) com Terminal de Senha Secreta + Porta + Portal
        [18,3,"wall"],[19,3,"wall"],[20,3,"wall"],[21,3,"wall"],[22,3,"wall"],[23,3,"wall"],[24,3,"wall"],[25,3,"wall"],[26,3,"wall"],
        [18,2,"teleport",{label:"Teleporte Cobertura B"}],
        [20,2,"stalker",{label:"Caçador Cobertura"}],
        [22,2,"terminal",{label:"Terminal Heliponto",note:"Senha: 7391 | Dica: Reúna os 4 dígitos nas 3 placas de Pista SP espalhadas pelos telhados!"}],
        [24,2,"locked_door",{label:"Portão Heliponto"}],
        [24,1,"wall"],[24,0,"wall"],
        [26,2,"goal",{label:"Portal Cobertura SP"}]
      ])
    },
    {
      id: "insp_darkwear_vault",
      title: "🧩 COFRE SUBTERRÂNEO // SENHA",
      tagline: "Labirinto gótico gigante (24×14) com inimigos caçadores, torretas, lasers e 3 pistas escondidas para descobrir a senha do cofre!",
      genre: "puzzle",
      theme: "darkwear",
      camera: "topdown",
      difficulty: "enigmatic",
      gravity: "zero",
      speed: "tactical",
      win: "terminal",
      avatar: "ghost",
      grid_size: "24x14",
      abilities: ["dash", "push_blocks", "hack_terminals"],
      cells: buildInspirationCellMap([
        // Paredes externas 24x14
        ...Array.from({length:24},(_,x)=>[x,0,"wall"]),
        ...Array.from({length:24},(_,x)=>[x,13,"wall"]),
        ...Array.from({length:12},(_,y)=>[0,y+1,"wall"]),
        ...Array.from({length:12},(_,y)=>[23,y+1,"wall"]),

        // Divisórias das 4 alas do bunker subterrâneo
        [7,1,"wall"],[7,2,"wall"],[7,3,"wall"],[7,4,"wall"],[7,6,"wall"],[7,7,"wall"],[7,8,"wall"],[7,10,"wall"],[7,11,"wall"],[7,12,"wall"],
        [15,1,"wall"],[15,2,"wall"],[15,3,"wall"],[15,5,"wall"],[15,6,"wall"],[15,7,"wall"],[15,8,"wall"],[15,10,"wall"],[15,11,"wall"],[15,12,"wall"],
        [1,7,"wall"],[2,7,"wall"],[3,7,"wall"],[5,7,"wall"],[6,7,"wall"],
        [8,6,"wall"],[9,6,"wall"],[11,6,"wall"],[12,6,"wall"],[13,6,"wall"],[14,6,"wall"],

        // Ala 1: Entrada & Pista 1
        [2,3,"spawn",{label:"Entrada Catacumba"}],
        [4,2,"lore_sign",{label:"Pista Cofre #1/3",note:"PISTA 1/3 DA SENHA SECRETA: O código começa com 40. Cuidado com o Caçador e os lasers nas alas seguintes!"}],
        [4,7,"push_box",{label:"Caixa Pesada"}],
        [2,10,"fit_showcase",{label:"Vitrine Darkwear",note:"Look Darkwear guardado na câmara oeste."}],
        [5,11,"drone",{label:"Serra Subterrânea",behavior:"moving_h"}],
        [7,5,"laser_gate",{label:"Laser Ala Central"}],

        // Ala 2: Corredor de Caçador + Torreta + Pista 2
        [10,2,"stalker",{label:"Caçador Obsidian"}],
        [13,2,"lore_sign",{label:"Pista Cofre #2/3",note:"PISTA 2/3 DA SENHA SECRETA: O terceiro dígito é 9. Desça pelo corredor sul para achar o último dígito."}],
        [10,6,"laser_gate",{label:"Laser Sul"}],
        [9,10,"turret",{label:"Torreta Catacumba",rotation:90}],
        [13,9,"drone",{label:"Drone Sentinela",behavior:"moving_v"}],
        [11,11,"checkpoint",{label:"Checkpoint Cofre"}],
        [13,11,"lore_sign",{label:"Pista Cofre #3/3",note:"PISTA 3/3 DA SENHA SECRETA: O quarto e último dígito é 2. Digite os 4 dígitos no Terminal da Ala Leste!"}],
        [15,9,"laser_gate",{label:"Laser Cofre Leste"}],

        // Ala 3: Câmara do Terminal de Senha Secreta + Cofre Final
        [18,1,"wall"],[18,2,"wall"],[18,3,"wall"],[18,4,"wall"],[18,5,"wall"],[18,6,"wall"],[18,8,"wall"],[18,9,"wall"],[18,10,"wall"],[18,11,"wall"],[18,12,"wall"],
        [17,4,"stalker",{label:"Guardião do Cofre"}],
        [16,11,"terminal",{label:"Terminal do Cofre",note:"Senha: 4092 | Dica: Procure as 3 placas de Pista Cofre nas alas do subterrâneo para montar os 4 dígitos!"}],
        [18,7,"locked_door",{label:"Porta Blindada do Cofre"}],
        [20,4,"drone",{label:"Serra Cofre",behavior:"moving_v"}],
        [21,7,"goal",{label:"Câmara Secreta"}]
      ])
    },
    {
      id: "insp_iso_factory",
      title: "📐 COMPLEXO INDUSTRIAL 2.5D",
      tagline: "Fortaleza Isométrica 2.5D (24×14) com cubos 3D, caçadores, torretas, vitrine iluminada Fit Lab e senha secreta de controle!",
      genre: "platformer",
      theme: "industrial",
      camera: "iso",
      difficulty: "medium",
      gravity: "zero",
      speed: "normal",
      win: "terminal",
      avatar: "fitlab",
      grid_size: "24x14",
      abilities: ["dash", "push_blocks", "hack_terminals"],
      cells: buildInspirationCellMap([
        ...Array.from({length:24},(_,x)=>[x,0,"wall"]),
        ...Array.from({length:24},(_,x)=>[x,13,"wall"]),
        ...Array.from({length:12},(_,y)=>[0,y+1,"wall"]),
        ...Array.from({length:12},(_,y)=>[23,y+1,"wall"]),

        // Estruturas industriais 3D
        [6,2,"wall"],[6,3,"wall"],[6,4,"wall"],[6,5,"wall"],[6,8,"wall"],[6,9,"wall"],[6,10,"wall"],
        [12,1,"wall"],[12,2,"wall"],[12,3,"wall"],[12,5,"wall"],[12,6,"wall"],[12,7,"wall"],[12,9,"wall"],[12,10,"wall"],[12,11,"wall"],
        [18,2,"wall"],[18,3,"wall"],[18,4,"wall"],[18,5,"wall"],[18,8,"wall"],[18,9,"wall"],[18,10,"wall"],[18,11,"wall"],

        [2,2,"spawn",{label:"Doca Industrial"}],
        [3,5,"lore_sign",{label:"Pista Fábrica #1/3",note:"PISTA 1/3 DO CÓDIGO DO REATOR: Os dois primeiros números são 85. Explore os setores 3D evitando os caçadores!"}],
        [3,10,"fit_showcase",{label:"Vitrine Industrial",note:"Manequim Sombra vestindo seu Fit Lab dentro da vitrine iluminada!"}],
        [6,6,"laser_gate",{label:"Barreira Setor A"}],

        [9,3,"stalker",{label:"Bot de Segurança"}],
        [9,10,"drone",{label:"Serra Pesada",behavior:"moving_h"}],
        [10,2,"lore_sign",{label:"Pista Fábrica #2/3",note:"PISTA 2/3 DO CÓDIGO DO REATOR: O terceiro número é 1."}],
        [8,11,"turret",{label:"Torreta Fornalha",rotation:90}],
        [12,4,"laser_gate",{label:"Barreira Setor B"}],
        [12,8,"checkpoint",{label:"Checkpoint Reator"}],

        [15,3,"drone",{label:"Drone Central",behavior:"moving_v"}],
        [15,10,"stalker",{label:"Caçador Industrial"}],
        [16,11,"lore_sign",{label:"Pista Fábrica #3/3",note:"PISTA 3/3 DO CÓDIGO DO REATOR: O último número é 4. Insira os 4 dígitos no Terminal do Reator!"}],
        [16,2,"terminal",{label:"Terminal do Reator",note:"Senha: 8514 | Dica: Leia as 3 placas de Pista Fábrica nos setores 2.5D para descobrir o código!"}],
        [18,6,"locked_door",{label:"Comporta Blindada"}],
        [18,7,"locked_door",{label:"Comporta Blindada"}],
        [21,6,"goal",{label:"Elevador de Extração"}]
      ])
    },
    {
      id: "insp_acid_arena",
      title: "🧪 LAB ACID // PARKOUR HARDCORE",
      tagline: "Laboratório gigante (24×14) com saltos de precisão, prensas, torretas, lasers, teleporte e terminal secreto de evacuação!",
      genre: "runner",
      theme: "acid",
      camera: "side2d",
      difficulty: "hardcore",
      gravity: "low",
      speed: "fast",
      win: "terminal",
      avatar: "visitor",
      grid_size: "24x14",
      abilities: ["double_jump", "wall_jump", "dash", "timer", "hack_terminals"],
      cells: buildInspirationCellMap([
        // Chão ácido perigoso no fundo
        [0,12,"wall"],[1,12,"wall"],[2,12,"wall"],[3,12,"wall"],
        ...Array.from({length:20},(_,i)=>[i+4,13,"spikes"]),
        [1,11,"spawn",{label:"Câmara Bio-01"}],
        [2,11,"lore_sign",{label:"Pista Lab #1/2",note:"PISTA 1/2 DO CÓDIGO DE EVACUAÇÃO: A primeira metade da senha é 20. Aproveite a gravidade baixa para saltos longos!"}],
        [3,11,"jumppad",{label:"Mola Ácida"}],

        [5,10,"wall"],[6,10,"wall"],[7,10,"wall"],
        [6,9,"laser_gate"],
        [8,8,"moving_plat",{label:"Plataforma Bio",behavior:"moving_h"}],
        [12,9,"wall"],[13,9,"wall"],[14,9,"wall"],
        [13,8,"checkpoint",{label:"Checkpoint Bio"}],
        [13,6,"crusher",{label:"Prensa Ácida"}],
        [14,8,"dashbelt"],

        [17,8,"wall"],[18,8,"wall"],[19,8,"wall"],
        [18,7,"jumppad"],
        [20,6,"wall"],[21,6,"wall"],[22,6,"wall"],
        [21,5,"turret",{label:"Torreta Ácida",rotation:270}],
        [22,5,"lore_sign",{label:"Pista Lab #2/2",note:"PISTA 2/2 DO CÓDIGO DE EVACUAÇÃO: A segunda metade da senha é 77. Atravesse o teleporte para o andar superior!"}],
        [20,5,"teleport",{label:"Tubo Warp A"}],

        [2,4,"wall"],[3,4,"wall"],[4,4,"wall"],[5,4,"wall"],[6,4,"wall"],
        [2,3,"teleport",{label:"Tubo Warp B"}],
        [5,3,"fit_showcase",{label:"Vitrine Bio-Lab",note:"Look protegido na câmara de contenção superior!"}],
        [7,4,"ghost_block"],[8,4,"ghost_block"],[9,4,"ghost_block"],
        [10,4,"wall"],[11,4,"wall"],[12,4,"wall"],
        [11,3,"stalker",{label:"Mutante Lab"}],
        [13,4,"moving_plat",{behavior:"moving_h"}],
        [16,3,"wall"],[17,3,"wall"],[18,3,"wall"],[19,3,"wall"],[20,3,"wall"],[21,3,"wall"],[22,3,"wall"],
        [17,2,"terminal",{label:"Terminal Evacuação",note:"Senha: 2077 | Dica: Junte as 2 placas de Pista Lab espalhadas pelo laboratório!"}],
        [19,2,"locked_door",{label:"Escotilha Final"}],
        [19,1,"wall"],[19,0,"wall"],
        [21,2,"goal",{label:"Portal Evacuação"}]
      ])
    }
  ];

  function renderPgInspirationGallery() {
    const gridEl = document.getElementById("pg-inspiration-grid");
    if (!gridEl) return;

    gridEl.innerHTML = PG_INSPIRATION_GAMES.map((ex, idx) => {
      const camLbl = PG_CAMERA_LABELS[ex.camera] || ex.camera;
      const gMeta  = PG_GENRE_META[ex.genre] || PG_GENRE_META.parkour;
      return `
        <article class="pg-insp-card" data-insp-idx="${idx}">
          <div class="pg-insp-thumb-wrap">
            <canvas id="pg-insp-canvas-${idx}" width="256" height="160"></canvas>
            <span class="pg-insp-cam-tag">${escapeHtml(camLbl.split("(")[0].trim())}</span>
          </div>
          <span class="pg-feed-genre-badge" style="align-self:flex-start;">${escapeHtml(gMeta.label)}</span>
          <h4>${escapeHtml(ex.title)}</h4>
          <p>${escapeHtml(ex.tagline)}</p>
          <div class="pg-insp-actions">
            <button type="button" class="btn-solid-green" data-insp-play="${idx}">
              ▶ JOGAR
            </button>
            <button type="button" class="sub-action-btn" data-insp-clone="${idx}" title="Importa este mapa e configurações para você editar">
              📋 USAR BASE
            </button>
          </div>
        </article>
      `;
    }).join("");

    PG_INSPIRATION_GAMES.forEach((ex, idx) => {
      const cv = document.getElementById(`pg-insp-canvas-${idx}`);
      if (cv) renderPgMiniMapCanvas(cv, ex);
    });

    gridEl.querySelectorAll("[data-insp-play]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-insp-play"));
        const ex = PG_INSPIRATION_GAMES[idx];
        if (!ex) return;
        const cloned = Object.assign({}, ex, {
          _comment_owner_key: "insp_" + String(ex.id || ex.genre || idx),
          fit_outfit: getLiveFitOutfitSnapshot(pgState.fit_outfit)
        });
        openProfileGamePlayer(cloned, { id: "insp_" + String(ex.id || idx), name: "Emorphosis Studio", username: "emorphosis", picture: currentUser ? currentUser.picture : "" });
      });
    });

    gridEl.querySelectorAll("[data-insp-clone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ex = PG_INSPIRATION_GAMES[Number(btn.getAttribute("data-insp-clone"))];
        if (!ex) return;
        pgState = Object.assign({}, pgState, {
          title: ex.title,
          tagline: ex.tagline,
          genre: ex.genre,
          theme: ex.theme,
          camera: ex.camera,
          difficulty: ex.difficulty,
          gravity: ex.gravity,
          speed: ex.speed,
          win: ex.win,
          avatar: ex.avatar,
          grid_size: ex.grid_size,
          abilities: ex.abilities.slice(),
          cells: JSON.parse(JSON.stringify(ex.cells)),
          hasCustomMapEdits: true
        });
        pgSelectedCoord = null;
        savePgStateLocally();
        syncFormInputsFromPgState();
        renderPgGridBoard();
        renderPgInspector();
        updatePgStatusAndPreview();

        const board = document.getElementById("pg-grid-viewport");
        if (board) board.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  function createAvatarRenderer(avatarType, game, ownerInfo, pal) {
    const mode = avatarType || "fitlab";
    const cyborgFrames = mode === "cyber_runner" ? buildCyborgPixelFrames(pal.accent) : null;
    const shadowFrames = mode === "ghost" ? buildShadowPixelFrames(pal.accent) : null;
    const fitCtrl = mode === "fitlab"
      ? buildFitLabPixelSpriteController(getLiveFitOutfitSnapshot(game.fit_outfit), pal.accent)
      : null;

    let profilePhotoImg = null;
    let profilePhotoReady = false;
    const userInitial = String(
      (currentUser && (currentUser.name || currentUser.username)) ||
      (ownerInfo && (ownerInfo.name || ownerInfo.username)) ||
      "U"
    ).trim().charAt(0).toUpperCase();

    if (mode === "visitor") {
      const picUrl = (currentUser && currentUser.picture) || (ownerInfo && ownerInfo.picture) || "";
      if (picUrl) {
        profilePhotoImg = new Image();
        profilePhotoImg.crossOrigin = "anonymous";
        profilePhotoImg.onload = () => { profilePhotoReady = true; };
        profilePhotoImg.src = picUrl;
      }
    }

    return function drawAvatarAt(ctx, cx, bottomY, facing, isMoving, tSec, scale) {
      const sc = scale || 1;
      const walkIdx = isMoving ? (Math.floor(tSec * 9) % 2) : 0;
      const bobY = isMoving ? -Math.abs(Math.sin(tSec * 12)) * 3 * sc : Math.sin(tSec * 3.5) * 1.2 * sc;

      // Sombra de contato no chão
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.beginPath();
      ctx.ellipse(cx, bottomY - 1, 14 * sc, 5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (mode === "visitor") {
        // Foto real de perfil do usuário com aro neon
        const r = 16 * sc;
        const py = bottomY - r - 3 * sc + bobY;
        ctx.save();
        ctx.shadowColor = pal.accent;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(cx, py, r, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = "#08120a";
        ctx.fill();

        ctx.save();
        ctx.clip();
        if (profilePhotoReady && profilePhotoImg) {
          ctx.drawImage(profilePhotoImg, cx - r, py - r, r * 2, r * 2);
        } else {
          ctx.fillStyle = pal.wallTop;
          ctx.fillRect(cx - r, py - r, r * 2, r * 2);
          ctx.fillStyle = "#ffffff";
          ctx.font = `bold ${Math.round(15 * sc)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(userInitial, cx, py + 1);
        }
        ctx.restore();

        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2.4 * sc;
        ctx.beginPath();
        ctx.arc(cx, py, r, 0, Math.PI * 2);
        ctx.stroke();

        // Indicador de direção
        const dirX = cx + (facing >= 0 ? r + 3 * sc : -(r + 3 * sc));
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.arc(dirX, py, 3 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      if (mode === "fitlab" && fitCtrl && fitCtrl.frames[walkIdx]) {
        const spr = fitCtrl.frames[walkIdx];
        const drawW = 42 * sc;
        const drawH = 60 * sc;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(cx, bottomY - drawH / 2 + bobY);
        if (facing < 0) ctx.scale(-1, 1);
        ctx.drawImage(spr, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
        return;
      }

      if (mode === "cyber_runner" && cyborgFrames) {
        const spr = cyborgFrames[walkIdx];
        const drawW = 32 * sc;
        const drawH = 38 * sc;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.shadowColor = pal.accent;
        ctx.shadowBlur = 10;
        ctx.translate(cx, bottomY - drawH / 2 + bobY);
        if (facing < 0) ctx.scale(-1, 1);
        ctx.drawImage(spr, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
        return;
      }

      if (mode === "ghost" && shadowFrames) {
        const spr = shadowFrames[Math.floor(tSec * 5) % 2];
        const floatY = Math.sin(tSec * 4.2) * 4 * sc;
        const drawW = 32 * sc;
        const drawH = 36 * sc;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.shadowColor = pal.accent;
        ctx.shadowBlur = 12;
        ctx.translate(cx, bottomY - drawH / 2 - 4 * sc + floatY);
        if (facing < 0) ctx.scale(-1, 1);
        ctx.drawImage(spr, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      }
    };
  }

  let activeGamePlayerCleanup = null;

  function openProfileGamePlayer(rawGameData, ownerInfo) {
    if (
      (rawGameData && rawGameData.is_official_emorphosis) ||
      (rawGameData && rawGameData.genre === "rpg" && isSiteOwnerUser(ownerInfo || currentUser))
    ) {
      withOfficialGame((og) => og.open());
      return;
    }

    if (typeof activeGamePlayerCleanup === "function") {
      activeGamePlayerCleanup();
      activeGamePlayerCleanup = null;
    }

    const game = Object.assign({
      title: "MEU JOGO AUTORAL // 01",
      tagline: "",
      genre: "parkour",
      theme: "matrix",
      camera: "side2d",
      difficulty: "medium",
      gravity: "normal",
      speed: "normal",
      win: "portal",
      avatar: "fitlab",
      abilities: ["double_jump", "wall_jump", "dash", "push_blocks", "hack_terminals"],
      grid_size: "16x10",
      cells: {}
    }, rawGameData || {});

    const { cols, rows } = parsePgDims(game.grid_size);
    const baseCells = (game.cells && Object.keys(game.cells).length > 0)
      ? game.cells
      : buildGenreTemplateCells(game.genre || "parkour", cols, rows);

    const gMeta = PG_GENRE_META[game.genre] || PG_GENRE_META.parkour;
    const theme = PG_THEME_PALETTES[game.theme] ? game.theme : "matrix";
    const pal   = PG_THEME_PALETTES[theme];

    // A perspectiva/câmera escolhida pelo usuário agora governa 100% da renderização e física!
    const cameraMode = ["side2d", "topdown", "iso", "fixed"].includes(game.camera)
      ? game.camera
      : "side2d";

    const is4Dir = (
      cameraMode === "topdown" ||
      cameraMode === "iso" ||
      (cameraMode === "fixed" && game.gravity === "zero")
    );

    const avatarMode = ["fitlab", "visitor", "cyber_runner", "ghost"].includes(game.avatar)
      ? game.avatar
      : "fitlab";
    const drawAvatarAt = createAvatarRenderer(avatarMode, game, ownerInfo, pal);

    let modal = document.getElementById("emr-game-player-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "emr-game-player-modal";
      modal.className = "emr-game-player-backdrop";
      document.body.appendChild(modal);
    }

    const titleTxt = (game.title && game.title.trim()) ? game.title.trim() : "MEU JOGO AUTORAL // 01";
    const ownerName = (ownerInfo && (ownerInfo.name || ownerInfo.username)) ? (ownerInfo.name || ownerInfo.username) : "Emorphosis";
    const camLabel = PG_CAMERA_LABELS[cameraMode] || cameraMode;
    const avLabel  = PG_AVATAR_LABELS[avatarMode] || avatarMode;
    const thLabel  = PG_THEME_LABELS[theme] || theme;

    const VIEW_W = 800;
    const VIEW_H = 500;

    modal.innerHTML = `
      <div class="emr-game-player-window" role="dialog" aria-modal="true" aria-label="Player de Jogo do Perfil">
        <div class="emr-gp-topbar">
          <div class="emr-gp-title-wrap">
            <strong>🕹️ ${escapeHtml(titleTxt)}</strong>
            <small>${escapeHtml(gMeta.label)} · ${escapeHtml(camLabel)} · ${escapeHtml(avLabel)} · ${escapeHtml(thLabel)} · por ${escapeHtml(ownerName)}</small>
          </div>
          <div class="emr-gp-top-btns">
            <button type="button" class="sub-action-btn" id="emr-gp-comments-btn" title="Abrir comentários e enviar feedback sobre este jogo">💬 FEEDBACK</button>
            <button type="button" class="sub-action-btn" id="emr-gp-landscape-btn" title="Jogar na Horizontal (Modo Paisagem no Celular)">📱 HORIZONTAL</button>
            <button type="button" class="sub-action-btn" id="emr-gp-fullscreen-btn" title="Alternar Tela Cheia (Tecla F)">⛶ TELA CHEIA</button>
            <button type="button" class="sub-action-btn" id="emr-gp-restart-btn">↻ REINICIAR</button>
            <button type="button" class="perfil-banner-edit-btn" id="emr-gp-close-btn">✕ FECHAR</button>
          </div>
        </div>

        <div class="emr-gp-hud">
          <span id="emr-gp-hud-obj">OBJETIVO: Chegue ao 🌀 Portal</span>
          <span id="emr-gp-hud-items">🔑 0 · 💻 0 · 💬 0</span>
          <span id="emr-gp-hud-time">⏱️ 0.0s</span>
        </div>

        <div class="emr-gp-stage-wrap">
          <canvas id="emr-gp-canvas" width="${VIEW_W}" height="${VIEW_H}"></canvas>
          <div id="emr-gp-dialog" class="emr-gp-dialog-toast" hidden></div>
          <div id="emr-gp-victory" class="emr-gp-overlay" hidden>
            <h3>🏆 FASE CONCLUÍDA!</h3>
            <p id="emr-gp-victory-text">Você completou o jogo do perfil!</p>
            <div class="published-game-actions">
              <button type="button" class="btn-solid-green" id="emr-gp-replay-btn">↻ JOGAR NOVAMENTE</button>
              <button type="button" class="sub-action-btn" id="emr-gp-victory-comments-btn">💬 DEIXAR FEEDBACK</button>
              <button type="button" class="sub-action-btn" id="emr-gp-victory-close-btn">✕ VOLTAR AO PERFIL</button>
            </div>
          </div>
        </div>

        <div class="emr-gp-controls-bar">
          <div class="emr-gp-keys-hint">
            Controles: <strong>WASD / Setas</strong> mover · ${is4Dir ? "<strong>E / Espaço</strong> interagir" : "<strong>Espaço / W / ↑</strong> pular"} · <strong>Shift</strong> dash · <strong>F</strong> tela cheia · <strong>R</strong> reiniciar
          </div>
          <div class="emr-gp-touch-pad" aria-label="Controles na tela">
            <div class="emr-gp-dpad">
              <div></div>
              <button type="button" class="emr-gp-tbtn" data-gpkey="up">▲</button>
              <div></div>
              <button type="button" class="emr-gp-tbtn" data-gpkey="left">◀</button>
              <button type="button" class="emr-gp-tbtn" data-gpkey="down">▼</button>
              <button type="button" class="emr-gp-tbtn" data-gpkey="right">▶</button>
            </div>
            <div class="emr-gp-actions-pad">
              ${!is4Dir ? `<button type="button" class="emr-gp-tbtn" data-gpkey="jump">⬆ PULAR</button>` : ""}
              <button type="button" class="emr-gp-tbtn" data-gpkey="dash">⚡ DASH</button>
              <button type="button" class="emr-gp-tbtn" data-gpkey="action">💬 AÇÃO</button>
            </div>
          </div>
        </div>

        <div id="emr-gp-os-overlay" class="emr-gp-os-overlay" hidden>
          <div id="emr-gp-os-window" class="emr-gp-os-window" role="dialog" aria-modal="true">
            <div class="emr-gp-os-titlebar">
              <div class="emr-gp-os-titleleft">
                <span class="emr-gp-os-dot" aria-hidden="true"></span>
                <span id="emr-gp-os-path" class="emr-gp-os-path">C:\EMORPHOSIS\APP.EXE</span>
              </div>
              <div class="emr-gp-os-winbtns">
                <button type="button" class="emr-gp-os-wbtn" id="emr-gp-os-max-btn" title="Abrir em Tela Cheia / Restaurar">⛶</button>
                <button type="button" class="emr-gp-os-wbtn is-close" id="emr-gp-os-close-btn" title="Fechar janela (ESC)">✕</button>
              </div>
            </div>
            <div id="emr-gp-os-body" class="emr-gp-os-body"></div>
            <div class="emr-gp-os-statusbar">
              <span id="emr-gp-os-status-left">EMORPHOSIS OS // PRONTO</span>
              <span>[⛶] TELA CHEIA · [✕] FECHAR</span>
            </div>
          </div>
        </div>
      </div>
    `;

    modal.removeAttribute("hidden");

    const canvas     = document.getElementById("emr-gp-canvas");
    const ctx        = canvas.getContext("2d");
    const hudObj     = document.getElementById("emr-gp-hud-obj");
    const hudItems   = document.getElementById("emr-gp-hud-items");
    const hudTime    = document.getElementById("emr-gp-hud-time");
    const dialogEl     = document.getElementById("emr-gp-dialog");
    const osOverlayEl  = document.getElementById("emr-gp-os-overlay");
    const osWindowEl   = document.getElementById("emr-gp-os-window");
    const osPathEl     = document.getElementById("emr-gp-os-path");
    const osBodyEl     = document.getElementById("emr-gp-os-body");
    const osStatusEl   = document.getElementById("emr-gp-os-status-left");
    const osMaxBtn     = document.getElementById("emr-gp-os-max-btn");
    const osCloseBtn   = document.getElementById("emr-gp-os-close-btn");
    const victoryEl    = document.getElementById("emr-gp-victory");
    const victoryTxt   = document.getElementById("emr-gp-victory-text");

    // Prepara o Expositor Real do Fit Lab e a Galeria de Artes/Fotos do Perfil do dono do jogo
    const liveOutfitData = getLiveFitOutfitSnapshot(game.fit_outfit);
    const fitShowcaseSpriteCtrl = buildFitLabPixelSpriteController(liveOutfitData, pal.accent);
    const ownerPortfolioList = Array.isArray(ownerInfo && ownerInfo.portfolio) && ownerInfo.portfolio.length > 0
      ? ownerInfo.portfolio
      : ((currentUser && Array.isArray(currentUser.portfolio)) ? currentUser.portfolio : []);
    const preloadedArtImgs = ownerPortfolioList.map((item) => {
      if (!item || !item.image) return null;
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.src = item.image;
      return im;
    });

    const TILE = 48;
    const WORLD_W = cols * TILE;
    const WORLD_H = rows * TILE;
    const abilities = new Set(Array.isArray(game.abilities) ? game.abilities : []);

    const speedMult = { tactical: 0.78, normal: 1.0, fast: 1.28, hyper: 1.55 }[game.speed] || 1.0;
    const rawGrav = { zero: 0, low: 0.62, normal: 1.0, high: 1.38, heavy: 1.38 }[game.gravity];
    const gravMult = !is4Dir && (!rawGrav || rawGrav <= 0) ? 0.65 : (rawGrav !== undefined ? rawGrav : 1.0);

    // Estado dinâmico da partida
    let entities = [];
    let projectiles = [];
    let spawnPos = { x: TILE * 1.2, y: TILE * 1.2 };
    let checkpointPos = { x: TILE * 1.2, y: TILE * 1.2 };
    let player = { x: 0, y: 0, w: 28, h: 30, vx: 0, vy: 0, onGround: false, jumpsLeft: 2, facing: 1, dashTimer: 0, dashCd: 0, tpCd: 0 };
    let cam = { x: 0, y: 0 };
    let keysCollected = 0;
    let totalKeys = 0;
    let terminalsHacked = 0;
    let totalTerminals = 0;
    let profileItemsSeen = 0;
    let totalProfileItems = 0;
    let doorsUnlocked = false;
    let won = false;
    let startTime = performance.now();
    let dialogTimer = 0;

    let isOsWindowOpen = false;
    let activeVitrineCanvas = null;

    const closeOsAppWindow = () => {
      isOsWindowOpen = false;
      activeVitrineCanvas = null;
      if (osWindowEl) osWindowEl.classList.remove("is-maximized");
      if (osMaxBtn) osMaxBtn.textContent = "⛶";
      if (osOverlayEl) osOverlayEl.setAttribute("hidden", "");
    };

    const toggleOsWindowMaximize = () => {
      if (!osWindowEl) return;
      const isMax = osWindowEl.classList.toggle("is-maximized");
      if (osMaxBtn) osMaxBtn.textContent = isMax ? "🗗" : "⛶";
    };

    if (osCloseBtn) osCloseBtn.addEventListener("click", closeOsAppWindow);
    if (osMaxBtn) osMaxBtn.addEventListener("click", toggleOsWindowMaximize);
    if (osOverlayEl) {
      osOverlayEl.addEventListener("click", (ev) => {
        if (ev.target === osOverlayEl) closeOsAppWindow();
      });
    }

    const openOsAppWindow = (exePath, statusMsg, bodyHtml) => {
      if (!osOverlayEl || !osBodyEl) return;
      if (osPathEl) osPathEl.textContent = exePath;
      if (osStatusEl) osStatusEl.textContent = statusMsg;
      osBodyEl.innerHTML = bodyHtml;
      if (dialogEl) dialogEl.setAttribute("hidden", "");
      osOverlayEl.removeAttribute("hidden");
      isOsWindowOpen = true;
      // Limpa teclas pressionadas ao abrir a janela para o personagem não andar sozinho
      Object.keys(keys).forEach((k) => { keys[k] = false; });
    };

    const showToast = (heading, msg, durSec) => {
      if (!dialogEl) return;
      dialogEl.innerHTML = `<strong>${escapeHtml(heading)}</strong>${escapeHtml(msg)}`;
      dialogEl.removeAttribute("hidden");
      dialogTimer = durSec || 3.4;
    };

    const showRichFitShowcaseCard = (ent) => {
      const o = liveOutfitData || {};
      const slotDefs = [
        { key: "acc",    tag: "ACESSÓRIO",  data: o.acc },
        { key: "top",    tag: "PARTE DE CIMA", data: o.top },
        { key: "bottom", tag: "PARTE DE BAIXO", data: o.bottom },
        { key: "shoes",  tag: "CALÇADO",    data: o.shoes }
      ];
      const slotsHtml = slotDefs.map((s) => {
        const cut = s.data && s.data.cutout ? s.data.cutout : "";
        const nm  = (s.data && s.data.name) ? s.data.name : "Peça Equipada";
        return `
          <div class="emr-gp-fit-slot-item">
            ${cut ? `<img src="${escapeHtml(cut)}" alt="" />` : `<span style="font-size:18px;">🧥</span>`}
            <div class="emr-gp-fit-slot-copy">
              <small>${s.tag}</small>
              <strong>${escapeHtml(nm)}</strong>
            </div>
          </div>
        `;
      }).join("");

      const bodyHtml = `
        <div class="emr-gp-fit-grid">
          <div class="emr-gp-vitrine-frame">
            <canvas id="emr-gp-vitrine-canvas" width="220" height="275"></canvas>
          </div>
          <div class="emr-gp-fit-details">
            <span class="emr-gp-os-kicker">🧥 VITRINE ILUMINADA · FIT LAB PIXEL ART</span>
            <h3 class="emr-gp-os-heading">${escapeHtml(ent.label || "Expositor do Meu Fit Lab")}</h3>
            <p class="emr-gp-os-desc">${escapeHtml(ent.note || "Look oficial montado no Manequim Virtual Fit Lab em exposição dentro da vitrine iluminada.")}</p>
            <div class="emr-gp-fit-slots">${slotsHtml}</div>
          </div>
        </div>
      `;
      openOsAppWindow("C:\\EMORPHOSIS\\FIT_LAB_VITRINE.EXE", "VITRINE ILUMINADA // MANEQUIM SOMBRA PIXEL ART", bodyHtml);
      activeVitrineCanvas = document.getElementById("emr-gp-vitrine-canvas");
      if (activeVitrineCanvas) {
        drawIlluminatedVitrineCanvas(activeVitrineCanvas, fitShowcaseSpriteCtrl, pal, performance.now() / 1000);
      }
    };

    const showRichArtLoreCard = (ent) => {
      const artItem   = ent._portfolioItem || null;
      const artImgUrl = artItem && artItem.image ? artItem.image : "";
      const cardTitle = (artItem && artItem.title) ? artItem.title : (ent.label || "Arte & Placa do Perfil");
      const cardDesc  = ent.note || (artItem && artItem.description) || "Obra, foto ou projeto autoral exposto na vitrine deste perfil.";
      const artLink   = artItem && artItem.link ? artItem.link : "";

      const bodyHtml = `
        <div class="emr-gp-art-layout">
          <div class="emr-gp-art-viewer">
            ${artImgUrl
              ? `<img src="${escapeHtml(artImgUrl)}" alt="${escapeHtml(cardTitle)}" />`
              : `<div style="padding:36px;text-align:center;color:#7ee889;font-family:'Share Tech Mono',monospace;">🖼️ Nenhuma imagem na Vitrine do Perfil ainda.<br/><small>Adicione fotos ou projetos na seção Vitrine &amp; Projetos!</small></div>`
            }
          </div>
          <span class="emr-gp-os-kicker">🖼️ ARTE &amp; LORE DO PERFIL</span>
          <h3 class="emr-gp-os-heading">${escapeHtml(cardTitle)}</h3>
          <p class="emr-gp-os-desc">${escapeHtml(cardDesc)}</p>
          ${artLink ? `<div><a href="${escapeHtml(artLink)}" target="_blank" rel="noopener" class="btn-solid-green" style="display:inline-flex;text-decoration:none;padding:8px 14px;font-size:0.75rem;">ACESSAR PROJETO / LINK ↗</a></div>` : ""}
        </div>
      `;
      openOsAppWindow("C:\\EMORPHOSIS\\GALERIA_ARTE.EXE", "VISUALIZADOR DE OBRA // PERFIL AUTORAL", bodyHtml);
    };

    const parseTerminalPassword = (noteStr) => {
      const raw = String(noteStr || "");
      const m = raw.match(/senha\s*:\s*([a-zA-Z0-9_-]+)/i);
      if (!m) return { code: "", hint: raw };
      const code = m[1].trim().toUpperCase();
      const cleaned = raw.replace(m[0], "").replace(/^\s*[|\-–·:]+\s*/, "").trim();
      return { code, hint: cleaned || "Explore o mapa e leia as placas de pista para descobrir a senha secreta!" };
    };

    const showOsTerminalWindow = (ent) => {
      const parsed = parseTerminalPassword(ent.note);
      if (parsed.code && !ent.collected) {
        const bodyHtml = `
          <span class="emr-gp-os-kicker">🔒 TERMINAL PROTEGIDO POR SENHA SECRETA</span>
          <h3 class="emr-gp-os-heading">${escapeHtml(ent.label || "Terminal de Segurança")}</h3>
          <div class="emr-gp-terminal-box">&gt; ACESSO RESTRITO // AUTENTICAÇÃO EXIGIDA
&gt; DICA DO SISTEMA: ${escapeHtml(parsed.hint)}
&gt; DIGITE A SENHA SECRETA ABAIXO PARA DESTRANCAR PORTAS E PORTAL:</div>
          <form class="emr-gp-pwd-form" id="emr-gp-pwd-form">
            <input type="text" id="emr-gp-pwd-input" class="emr-gp-pwd-input" placeholder="DIGITE A SENHA..." maxlength="24" autocomplete="off" />
            <button type="submit" class="btn-solid-green">🔓 DESBLOQUEAR</button>
            <div id="emr-gp-pwd-msg" class="emr-gp-pwd-msg"></div>
          </form>
        `;
        openOsAppWindow("C:\\EMORPHOSIS\\TERMINAL_SENHA.EXE", "AGUARDANDO SENHA SECRETA...", bodyHtml);
        const pwdForm  = document.getElementById("emr-gp-pwd-form");
        const pwdInput = document.getElementById("emr-gp-pwd-input");
        const pwdMsg   = document.getElementById("emr-gp-pwd-msg");
        if (pwdInput) setTimeout(() => pwdInput.focus(), 40);
        if (pwdForm) {
          pwdForm.addEventListener("submit", (ev) => {
            ev.preventDefault();
            const guess = String((pwdInput && pwdInput.value) || "").trim().toUpperCase();
            if (guess === parsed.code) {
              ent.collected = true;
              terminalsHacked++;
              doorsUnlocked = true;
              updateHudText();
              if (pwdMsg) {
                pwdMsg.className = "emr-gp-pwd-msg ok";
                pwdMsg.textContent = "✓ SENHA ACEITA! Portas blindadas e Portal de Vitória destrancados!";
              }
              setTimeout(() => {
                showOsTerminalWindow(ent);
              }, 750);
            } else {
              if (pwdMsg) {
                pwdMsg.className = "emr-gp-pwd-msg err";
                pwdMsg.textContent = "✕ SENHA INCORRETA! Explore o mapa e leia todas as placas de pista.";
              }
              if (pwdInput) {
                pwdInput.value = "";
                pwdInput.focus();
              }
            }
          });
        }
        return;
      }

      const msg = parsed.hint || "Acesso concedido ao terminal principal. Portas codificadas e barreiras do setor foram destrancadas.";
      const bodyHtml = `
        <span class="emr-gp-os-kicker">💻 TERMINAL INTERATIVO // ACESSO LIBERADO</span>
        <h3 class="emr-gp-os-heading">${escapeHtml(ent.label || "Terminal do Sistema")}</h3>
        <div class="emr-gp-terminal-box">&gt; CONECTANDO AO NÓ DO PERFIL... OK
&gt; VERIFICANDO CREDENCIAIS... AUTORIZADO ✓${parsed.code ? "\n&gt; SENHA VALIDADA: " + escapeHtml(parsed.code) : ""}
&gt; STATUS DAS PORTAS: DESTRANCADAS
&gt; TERMINAIS ATIVADOS: ${terminalsHacked}/${totalTerminals}

MENSAGEM DO CRIADOR:
"${escapeHtml(msg)}"</div>
      `;
      openOsAppWindow("C:\\EMORPHOSIS\\TERMINAL_SISTEMA.EXE", `TERMINAL CONECTADO (${terminalsHacked}/${totalTerminals})`, bodyHtml);
    };

    function resetGame() {
      entities = [];
      projectiles = [];
      keysCollected = 0;
      totalKeys = 0;
      terminalsHacked = 0;
      totalTerminals = 0;
      profileItemsSeen = 0;
      totalProfileItems = 0;
      doorsUnlocked = false;
      won = false;
      startTime = performance.now();
      if (victoryEl) victoryEl.setAttribute("hidden", "");
      if (dialogEl) dialogEl.setAttribute("hidden", "");
      dialogTimer = 0;

      closeOsAppWindow();
      let foundSpawn = false;
      let loreSignSeq = 0;
      const occupied = new Set();

      Object.keys(baseCells).forEach((key) => {
        const c = baseCells[key];
        if (!c || !c.type) return;
        const [gx, gy] = key.split("_").map(Number);
        if (isNaN(gx) || isNaN(gy) || gx < 0 || gx >= cols || gy < 0 || gy >= rows) return;
        occupied.add(key);

        const ent = {
          id: key,
          gx,
          gy,
          x: gx * TILE,
          y: gy * TILE,
          baseX: gx * TILE,
          baseY: gy * TILE,
          w: TILE,
          h: TILE,
          type: c.type,
          label: c.label || (PG_BLOCKS_BY_TYPE[c.type] ? PG_BLOCKS_BY_TYPE[c.type].name : c.type),
          behavior: c.behavior || "static",
          rotation: Number(c.rotation || 0),
          note: c.note || "",
          active: true,
          collected: false,
          ghostTimer: 0,
          phase: (gx + gy) * 0.7
        };

        if (c.type === "spawn") {
          spawnPos = { x: gx * TILE + (TILE - player.w) / 2, y: gy * TILE + (TILE - player.h) / 2 };
          checkpointPos = { x: spawnPos.x, y: spawnPos.y };
          foundSpawn = true;
        }
        if (c.type === "key") totalKeys++;
        if (c.type === "terminal") totalTerminals++;
        if (c.type === "fit_showcase") {
          totalProfileItems++;
          ent._showcaseSprite = fitShowcaseSpriteCtrl;
        }
        if (c.type === "lore_sign") {
          totalProfileItems++;
          if (ownerPortfolioList.length > 0) {
            const pIdx = loreSignSeq % ownerPortfolioList.length;
            ent._portfolioItem = ownerPortfolioList[pIdx];
            ent._artImg = preloadedArtImgs[pIdx] || null;
          }
          loreSignSeq++;
        }
        entities.push(ent);
      });

      if (!foundSpawn) {
        outer: for (let gy = 1; gy < rows - 1; gy++) {
          for (let gx = 1; gx < cols - 1; gx++) {
            if (!occupied.has(`${gx}_${gy}`)) {
              spawnPos = { x: gx * TILE + (TILE - player.w) / 2, y: gy * TILE + (TILE - player.h) / 2 };
              checkpointPos = { x: spawnPos.x, y: spawnPos.y };
              break outer;
            }
          }
        }
      }

      player.x = spawnPos.x;
      player.y = spawnPos.y;
      player.vx = 0;
      player.vy = 0;
      player.onGround = false;
      player.jumpsLeft = abilities.has("double_jump") ? 2 : 1;
      player.dashTimer = 0;
      player.dashCd = 0;
      player.tpCd = 0;

      cam.x = player.x + player.w / 2;
      cam.y = player.y + player.h / 2;

      updateHudText();
    }

    function updateHudText() {
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(1);
      if (hudTime) hudTime.textContent = `⏱️ ${elapsed}s`;
      if (hudItems) {
        hudItems.textContent = `🔑 ${keysCollected}/${totalKeys} · 💻 ${terminalsHacked}/${totalTerminals} · 💬 ${profileItemsSeen}/${totalProfileItems}`;
      }
      if (hudObj) {
        if (game.win === "keys" && keysCollected < totalKeys) {
          hudObj.textContent = `OBJETIVO: Colete todas as chaves (${keysCollected}/${totalKeys}) e vá ao 🌀 Portal`;
        } else if (game.win === "terminal" && terminalsHacked < totalTerminals) {
          hudObj.textContent = `OBJETIVO: Hackeie os terminais (${terminalsHacked}/${totalTerminals}) e vá ao 🌀 Portal`;
        } else if (game.win === "collect_all" && (profileItemsSeen + terminalsHacked + keysCollected) < (totalProfileItems + totalTerminals + totalKeys)) {
          const cur = profileItemsSeen + terminalsHacked + keysCollected;
          const tot = totalProfileItems + totalTerminals + totalKeys;
          hudObj.textContent = `OBJETIVO: Explore/Colete itens do perfil (${cur}/${tot}) e vá ao 🌀 Portal`;
        } else {
          hudObj.textContent = `OBJETIVO: Alcance o 🌀 Portal de Vitória!`;
        }
      }
    }

    const keys = { left: false, right: false, up: false, down: false, jump: false, dash: false, action: false };
    let jumpJustPressed = false;
    let dashJustPressed = false;
    let actionJustPressed = false;

    const mapKeyName = (ev) => {
      const k = ev.key.toLowerCase();
      if (k === "arrowleft" || k === "a") return "left";
      if (k === "arrowright" || k === "d") return "right";
      if (k === "arrowup" || k === "w") return "up";
      if (k === "arrowdown" || k === "s") return "down";
      if (k === " ") return is4Dir ? "action" : "jump";
      if (k === "shift") return "dash";
      if (k === "e" || k === "enter") return "action";
      return null;
    };

    const onKeyDown = (ev) => {
      const openCommModal = document.getElementById("emr-game-comments-modal");
      if (openCommModal) {
        if (ev.key === "Escape") openCommModal.remove();
        return;
      }
      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (ev.target && ev.target.isContentEditable)) {
        return;
      }
      if (ev.key === "Escape") {
        if (isOsWindowOpen) {
          closeOsAppWindow();
        } else if (playerWinEl && playerWinEl.classList.contains("is-fullscreen-mode")) {
          togglePlayerFullscreen();
        } else {
          closePlayer();
        }
        return;
      }
      if (isOsWindowOpen) return;
      if (ev.key.toLowerCase() === "r") { resetGame(); return; }
      if (ev.key.toLowerCase() === "f") { togglePlayerFullscreen(); return; }
      const mapped = mapKeyName(ev);
      if (!mapped) return;
      ev.preventDefault();
      if (!keys[mapped]) {
        if (mapped === "jump" || (!is4Dir && mapped === "up")) jumpJustPressed = true;
        if (mapped === "dash") dashJustPressed = true;
        if (mapped === "action") actionJustPressed = true;
      }
      keys[mapped] = true;
    };

    const onKeyUp = (ev) => {
      const mapped = mapKeyName(ev);
      if (!mapped) return;
      keys[mapped] = false;
    };

    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);

    modal.querySelectorAll("[data-gpkey]").forEach((btn) => {
      const k = btn.getAttribute("data-gpkey");
      const press = (ev) => {
        ev.preventDefault();
        btn.classList.add("is-pressed");
        if (!keys[k]) {
          if (k === "jump" || (!is4Dir && k === "up")) jumpJustPressed = true;
          if (k === "dash") dashJustPressed = true;
          if (k === "action") actionJustPressed = true;
        }
        keys[k] = true;
      };
      const release = (ev) => {
        ev.preventDefault();
        btn.classList.remove("is-pressed");
        keys[k] = false;
      };
      btn.addEventListener("touchstart", press, { passive: false });
      btn.addEventListener("touchend", release, { passive: false });
      btn.addEventListener("touchcancel", release, { passive: false });
      btn.addEventListener("mousedown", press);
      btn.addEventListener("mouseup", release);
      btn.addEventListener("mouseleave", release);
    });

    const aabb = (a, b) => (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );

    function isSolidEnt(e) {
      if (!e.active) return false;
      if (e.type === "wall" || e.type === "moving_plat" || e.type === "push_box") return true;
      if (e.type === "ghost_block" && e.active) return true;
      if (e.type === "locked_door" && !doorsUnlocked) return true;
      return false;
    }

    function triggerWin() {
      if (won) return;
      won = true;
      const elapsed = ((performance.now() - startTime) / 1000).toFixed(2);
      if (victoryTxt) {
        victoryTxt.textContent = `Você concluiu "${titleTxt}" em ${elapsed}s! (${keysCollected} chaves · ${terminalsHacked} terminais · ${profileItemsSeen} itens do perfil)`;
      }
      if (victoryEl) victoryEl.removeAttribute("hidden");
    }

    function respawnAtCheckpoint(reason) {
      player.x = checkpointPos.x;
      player.y = checkpointPos.y;
      player.vx = 0;
      player.vy = 0;
      if (reason) showToast("⚠️ REINICIADO NO CHECKPOINT", reason, 2.2);
    }

    // ---- Renderizador Isométrico 2.5D Real (Projeção Diamante + Cubos Extrudados + Z-Sort) ----
    const ISO_W = 60;
    const ISO_H = 30;
    const ISO_Z = 24;

    function toIsoScreen(gx, gy, originX, originY) {
      return {
        sx: originX + (gx - gy) * (ISO_W / 2),
        sy: originY + (gx + gy) * (ISO_H / 2)
      };
    }

    function drawIsoDiamond(sx, sy, fillCol, strokeCol) {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + ISO_W / 2, sy + ISO_H / 2);
      ctx.lineTo(sx, sy + ISO_H);
      ctx.lineTo(sx - ISO_W / 2, sy + ISO_H / 2);
      ctx.closePath();
      if (fillCol) { ctx.fillStyle = fillCol; ctx.fill(); }
      if (strokeCol) { ctx.strokeStyle = strokeCol; ctx.lineWidth = 1; ctx.stroke(); }
    }

    function drawIsoCube(sx, sy, zHeight, topCol, leftCol, rightCol, borderCol, alpha) {
      ctx.save();
      if (alpha !== undefined) ctx.globalAlpha = alpha;
      // Face esquerda
      ctx.beginPath();
      ctx.moveTo(sx - ISO_W / 2, sy + ISO_H / 2 - zHeight);
      ctx.lineTo(sx, sy + ISO_H - zHeight);
      ctx.lineTo(sx, sy + ISO_H);
      ctx.lineTo(sx - ISO_W / 2, sy + ISO_H / 2);
      ctx.closePath();
      ctx.fillStyle = leftCol;
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Face direita
      ctx.beginPath();
      ctx.moveTo(sx + ISO_W / 2, sy + ISO_H / 2 - zHeight);
      ctx.lineTo(sx, sy + ISO_H - zHeight);
      ctx.lineTo(sx, sy + ISO_H);
      ctx.lineTo(sx + ISO_W / 2, sy + ISO_H / 2);
      ctx.closePath();
      ctx.fillStyle = rightCol;
      ctx.fill();
      ctx.stroke();

      // Face superior (teto)
      drawIsoDiamond(sx, sy - zHeight, topCol, borderCol);
      ctx.restore();
    }

    let lastTs = performance.now();
    let rafId = 0;

    function step(now) {
      const dt = Math.min(0.035, (now - lastTs) / 1000);
      lastTs = now;
      const tSec = now / 1000;

      if (dialogTimer > 0) {
        dialogTimer -= dt;
        if (dialogTimer <= 0 && dialogEl) dialogEl.setAttribute("hidden", "");
      }
      if (isOsWindowOpen && activeVitrineCanvas) {
        drawIlluminatedVitrineCanvas(activeVitrineCanvas, fitShowcaseSpriteCtrl, pal, tSec);
      }

      if (!won && !isOsWindowOpen) {
        entities.forEach((e) => {
          if (e.type === "moving_plat" || e.type === "drone" || e.behavior === "moving_h" || e.behavior === "moving_v") {
            const amp = e.type === "drone" ? TILE * 1.55 : TILE * 1.35;
            if (e.behavior === "moving_v") {
              e.y = e.baseY + Math.sin(tSec * 2.3 + e.phase) * amp;
            } else if (e.behavior === "moving_h" || e.type === "moving_plat" || e.type === "drone") {
              e.x = e.baseX + Math.sin(tSec * 2.3 + e.phase) * amp;
            }
          }
          if (e.type === "laser_gate") {
            // Alterna LIGADO (1.9s) / DESLIGADO (1.5s) com fase por bloco
            const cyc = (tSec + e.phase * 0.45) % 3.4;
            e._laserOn = cyc < 1.9;
          }
          if (e.type === "crusher") {
            // Sobe devagar e esmaga rápido para baixo
            const cyc = (tSec * 1.4 + e.phase) % 2.4;
            const dropRatio = cyc < 0.35 ? (cyc / 0.35) : (cyc < 1.0 ? 1 : Math.max(0, 1 - (cyc - 1.0) / 1.4));
            e.y = e.baseY + dropRatio * TILE * 1.65;
          }
          if (e.type === "stalker") {
            // Inimigo Caçador: persegue o jogador quando entra no raio de 5.5 blocos (respeitando paredes)
            const px = player.x + player.w / 2;
            const py = player.y + player.h / 2;
            const ex = e.x + e.w / 2;
            const ey = e.y + e.h / 2;
            const dist = Math.hypot(px - ex, py - ey);
            let mvx = 0;
            let mvy = 0;
            if (dist < TILE * 5.8 && dist > 6) {
              const spd = 102 * speedMult;
              mvx = ((px - ex) / dist) * spd * dt;
              mvy = is4Dir ? ((py - ey) / dist) * spd * dt : 0;
            } else {
              // Patrulha ao redor da base quando o jogador está longe
              const targetX = e.baseX + Math.sin(tSec * 1.6 + e.phase) * TILE * 1.3;
              mvx = (targetX - e.x) * Math.min(1, dt * 3);
            }
            const tryBoxX = { x: e.x + mvx + 4, y: e.y + 4, w: e.w - 8, h: e.h - 8 };
            if (!entities.some((o) => o !== e && isSolidEnt(o) && aabb(tryBoxX, o))) {
              e.x = Math.max(0, Math.min(WORLD_W - e.w, e.x + mvx));
            }
            if (is4Dir && mvy !== 0) {
              const tryBoxY = { x: e.x + 4, y: e.y + mvy + 4, w: e.w - 8, h: e.h - 8 };
              if (!entities.some((o) => o !== e && isSolidEnt(o) && aabb(tryBoxY, o))) {
                e.y = Math.max(0, Math.min(WORLD_H - e.h, e.y + mvy));
              }
            }
          }
          if (e.type === "turret") {
            e._fireCd = (e._fireCd !== undefined ? e._fireCd : 1.0) - dt;
            if (e._fireCd <= 0) {
              e._fireCd = 2.05;
              const rot = Number(e.rotation || 90);
              const vx = rot === 90 ? 230 : (rot === 270 ? -230 : 0);
              const vy = rot === 180 ? 230 : (rot === 0 ? -230 : 0);
              projectiles.push({
                x: e.x + e.w / 2 - 5,
                y: e.y + e.h / 2 - 5,
                w: 10,
                h: 10,
                vx,
                vy,
                life: 4.5
              });
            }
          }
          if (e.type === "ghost_block" && e.ghostTimer > 0) {
            e.ghostTimer -= dt;
            if (e.ghostTimer <= 0) {
              e.active = !e.active;
              if (!e.active) e.ghostTimer = 2.6;
            }
          }
        });

        // Atualiza projéteis das torretas laser
        for (let pi = projectiles.length - 1; pi >= 0; pi--) {
          const pr = projectiles[pi];
          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;
          pr.life -= dt;
          const outOfBounds = pr.life <= 0 || pr.x < 0 || pr.y < 0 || pr.x > WORLD_W || pr.y > WORLD_H;
          const hitWall = entities.some((o) => isSolidEnt(o) && aabb(pr, o));
          if (outOfBounds || hitWall) {
            projectiles.splice(pi, 1);
            continue;
          }
          if (aabb(player, pr)) {
            projectiles.splice(pi, 1);
            respawnAtCheckpoint("Você foi atingido por um tiro de Torreta Laser!");
            break;
          }
        }

        if (player.dashCd > 0) player.dashCd -= dt;
        if (player.dashTimer > 0) player.dashTimer -= dt;
        if (player.tpCd > 0) player.tpCd -= dt;

        const moveSpeed = 240 * speedMult;
        const onLadder = entities.some((e) => e.type === "ladder" && aabb(player, e));

        if (is4Dir) {
          let inX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
          let inY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
          if (inX !== 0) player.facing = inX;

          // No modo Isométrico 2.5D, converte as setas da tela para os eixos diagonais isométricos
          let dx = inX;
          let dy = inY;
          if (cameraMode === "iso" && (inX !== 0 || inY !== 0)) {
            dx = inX + inY;
            dy = inY - inX;
          }
          const mag = Math.hypot(dx, dy);
          if (mag > 0) {
            dx /= mag;
            dy /= mag;
          }
          if (dashJustPressed && abilities.has("dash") && player.dashCd <= 0 && mag > 0) {
            player.dashTimer = 0.16;
            player.dashCd = 0.85;
          }
          const boost = player.dashTimer > 0 ? 2.3 : 1.0;
          player.vx = dx * moveSpeed * boost;
          player.vy = dy * moveSpeed * boost;
        } else {
          // Plataforma 2D (2D Lateral ou Tela Fixa com gravidade)
          const dirX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
          if (dirX !== 0) player.facing = dirX;

          if (dashJustPressed && abilities.has("dash") && player.dashCd <= 0) {
            player.dashTimer = 0.16;
            player.dashCd = 0.85;
            player.vx = player.facing * moveSpeed * 2.4;
            player.vy = 0;
          }

          if (player.dashTimer <= 0) {
            player.vx = dirX * moveSpeed;
            if (onLadder) {
              const dirY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
              player.vy = dirY * 185;
              player.jumpsLeft = abilities.has("double_jump") ? 2 : 1;
            } else {
              player.vy += 1020 * gravMult * dt;
              if (player.vy > 700) player.vy = 700;
            }
          }

          if (jumpJustPressed && (player.onGround || player.jumpsLeft > 0 || onLadder)) {
            player.vy = -465 * (gravMult < 0.8 ? 0.92 : 1.0);
            player.onGround = false;
            player.jumpsLeft = Math.max(0, player.jumpsLeft - 1);
          }
        }

        // Eixo X
        player.x += player.vx * dt;
        if (player.x < 0) player.x = 0;
        if (player.x + player.w > WORLD_W) player.x = WORLD_W - player.w;

        for (let i = 0; i < entities.length; i++) {
          const e = entities[i];
          if (!isSolidEnt(e)) continue;
          if (aabb(player, e)) {
            if (e.type === "push_box" && abilities.has("push_blocks")) {
              const pushStep = player.vx > 0 ? 4 : -4;
              const nextBox = { x: e.x + pushStep, y: e.y, w: e.w, h: e.h };
              const blocked = nextBox.x < 0 || nextBox.x + nextBox.w > WORLD_W || entities.some((o) => o !== e && isSolidEnt(o) && aabb(nextBox, o));
              if (!blocked) e.x += pushStep;
            }
            if (player.vx > 0) player.x = e.x - player.w;
            else if (player.vx < 0) player.x = e.x + e.w;
            if (!is4Dir && abilities.has("wall_jump") && !player.onGround) {
              player.jumpsLeft = Math.max(player.jumpsLeft, 1);
            }
          }
        }

        // Eixo Y
        player.y += player.vy * dt;
        player.onGround = false;
        if (player.y < 0) {
          player.y = 0;
          player.vy = 0;
        }
        if (player.y + player.h > WORLD_H) {
          if (is4Dir) {
            player.y = WORLD_H - player.h;
            player.vy = 0;
          } else {
            respawnAtCheckpoint("Você caiu fora dos limites do mapa.");
          }
        }

        for (let i = 0; i < entities.length; i++) {
          const e = entities[i];
          if (!isSolidEnt(e)) continue;
          if (aabb(player, e)) {
            if (e.type === "push_box" && is4Dir && abilities.has("push_blocks")) {
              const pushStep = player.vy > 0 ? 4 : -4;
              const nextBox = { x: e.x, y: e.y + pushStep, w: e.w, h: e.h };
              const blocked = nextBox.y < 0 || nextBox.y + nextBox.h > WORLD_H || entities.some((o) => o !== e && isSolidEnt(o) && aabb(nextBox, o));
              if (!blocked) e.y += pushStep;
            }
            if (player.vy > 0) {
              player.y = e.y - player.h;
              player.vy = 0;
              player.onGround = true;
              player.jumpsLeft = abilities.has("double_jump") ? 2 : 1;
              if (e.type === "ghost_block" && e.ghostTimer <= 0) e.ghostTimer = 0.65;
            } else if (player.vy < 0) {
              player.y = e.y + e.h;
              player.vy = 0;
            }
          }
        }

        // Interações especiais
        const teleports = entities.filter((e) => e.type === "teleport");
        for (let i = 0; i < entities.length; i++) {
          const e = entities[i];
          if (!e.active) continue;
          const touching = aabb(player, { x: e.x + 4, y: e.y + 4, w: e.w - 8, h: e.h - 8 });
          if (!touching) {
            e._touchLock = false;
            continue;
          }

          if (e.type === "checkpoint") {
            checkpointPos = { x: e.x + (TILE - player.w) / 2, y: e.y + (TILE - player.h) / 2 };
            if (!e.collected) {
              e.collected = true;
              showToast("🚩 CHECKPOINT ATIVADO", e.label || "Sua posição foi salva!", 2.0);
            }
          } else if (e.type === "jumppad") {
            player.vy = is4Dir ? -280 : -650;
            player.onGround = false;
          } else if (e.type === "dashbelt") {
            player.x += (e.rotation === 270 ? -1 : 1) * 270 * dt;
          } else if (e.type === "grapple" && (keys.jump || keys.up || keys.action)) {
            player.vy = -350;
          } else if (e.type === "key" && !e.collected) {
            e.collected = true;
            e.active = false;
            keysCollected++;
            if (keysCollected >= totalKeys) doorsUnlocked = true;
            showToast("🔑 CHAVE COLETADA", e.note || "Portas codificadas do mapa foram destrancadas!", 2.5);
          } else if (e.type === "switch_pad" && !e.collected) {
            e.collected = true;
            doorsUnlocked = true;
            showToast("🎛️ ALAVANCA ACIONADA", e.note || "Barreiras e portas liberadas!", 2.5);
          } else if (e.type === "terminal" && (!e._touchLock || actionJustPressed)) {
            const hasPwd = /senha\s*:/i.test(String(e.note || ""));
            if (!e.collected && !hasPwd) {
              e.collected = true;
              terminalsHacked++;
              doorsUnlocked = true;
            }
            e._touchLock = true;
            showOsTerminalWindow(e);
            break;
          } else if (e.type === "lore_sign" && (!e._touchLock || actionJustPressed)) {
            if (!e.collected) { e.collected = true; profileItemsSeen++; }
            e._touchLock = true;
            showRichArtLoreCard(e);
            break;
          } else if (e.type === "fit_showcase" && (!e._touchLock || actionJustPressed)) {
            if (!e.collected) { e.collected = true; profileItemsSeen++; }
            e._touchLock = true;
            showRichFitShowcaseCard(e);
            break;
          } else if (e.type === "teleport" && player.tpCd <= 0 && teleports.length >= 2) {
            const idxTp = teleports.indexOf(e);
            const dest = teleports[(idxTp + 1) % teleports.length];
            if (dest) {
              player.x = dest.x + (TILE - player.w) / 2;
              player.y = dest.y + (TILE - player.h) / 2;
              player.tpCd = 1.1;
              showToast("🔀 TELETRANSPORTE", "Você atravessou o portal de conexão!", 1.8);
            }
          } else if (
            e.type === "spikes" ||
            e.type === "drone" ||
            e.type === "stalker" ||
            e.type === "crusher" ||
            (e.type === "laser_gate" && e._laserOn)
          ) {
            respawnAtCheckpoint(`Você foi interceptado por ${e.label || "um obstáculo hostil"}!`);
            break;
          } else if (e.type === "goal") {
            const needKeys = game.win === "keys" && keysCollected < totalKeys;
            const needTerm = game.win === "terminal" && terminalsHacked < totalTerminals;
            if (needKeys) {
              showToast("🔒 PORTAL TRANCADO", `Colete todas as chaves (${keysCollected}/${totalKeys}) antes de entrar no portal.`, 2.4);
            } else if (needTerm) {
              showToast("🔒 PORTAL TRANCADO", `Hackeie todos os terminais (${terminalsHacked}/${totalTerminals}) antes de sair.`, 2.4);
            } else {
              triggerWin();
              break;
            }
          }
        }

        // Suavização da câmera seguindo o jogador
        const targetX = player.x + player.w / 2;
        const targetY = player.y + player.h / 2;
        cam.x += (targetX - cam.x) * Math.min(1, dt * 8.5);
        cam.y += (targetY - cam.y) * Math.min(1, dt * 8.5);

        updateHudText();
      }

      jumpJustPressed = false;
      dashJustPressed = false;
      actionJustPressed = false;

      const isMoving = Math.hypot(player.vx, player.vy) > 15;

      // =====================================================================
      // RENDERIZAÇÃO POR PERSPECTIVA / CÂMERA REAL
      // =====================================================================
      if (cameraMode === "iso") {
        // 1. MODO ISOMÉTRICO 2.5D REAL
        const pgx = (player.x + player.w / 2) / TILE;
        const pgy = (player.y + player.h / 2) / TILE;
        const camGx = cam.x / TILE;
        const camGy = cam.y / TILE;
        const camIsoX = (camGx - camGy) * (ISO_W / 2);
        const camIsoY = (camGx + camGy) * (ISO_H / 2);
        const originX = VIEW_W / 2 - camIsoX;
        const originY = VIEW_H / 2 - camIsoY;

        drawImmersiveThemeBackground(ctx, VIEW_W, VIEW_H, theme, tSec, camIsoX, camIsoY);

        // Chão Isométrico em diamantes
        for (let gy = 0; gy < rows; gy++) {
          for (let gx = 0; gx < cols; gx++) {
            const { sx, sy } = toIsoScreen(gx, gy, originX, originY);
            const checker = (gx + gy) % 2 === 0 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.12)";
            drawIsoDiamond(sx, sy, checker, pal.grid);
          }
        }

        // Lista de renderização com ordenação de profundidade (Painter's Algorithm)
        const drawQueue = [];
        entities.forEach((e) => {
          if (!e.active) return;
          const egx = e.x / TILE;
          const egy = e.y / TILE;
          drawQueue.push({ kind: "ent", depth: egx + egy, egx, egy, ent: e });
        });
        drawQueue.push({ kind: "player", depth: pgx + pgy + 0.08, egx: pgx, egy: pgy });
        drawQueue.sort((a, b) => a.depth - b.depth);

        drawQueue.forEach((item) => {
          if (item.kind === "player") {
            const { sx, sy } = toIsoScreen(item.egx - 0.5, item.egy - 0.5, originX, originY);
            drawAvatarAt(ctx, sx, sy + ISO_H * 0.65, player.facing, isMoving, tSec, 1.0);
            return;
          }
          const e = item.ent;
          const { sx, sy } = toIsoScreen(item.egx, item.egy, originX, originY);

          if (e.type === "wall" || e.type === "moving_plat" || e.type === "ghost_block" || e.type === "push_box" || e.type === "locked_door") {
            const zH = e.type === "locked_door" && doorsUnlocked ? 4 : (e.type === "push_box" ? 18 : ISO_Z);
            const topC = e.type === "push_box" ? "#7a5832" : (e.type === "locked_door" ? (doorsUnlocked ? "#245c30" : "#b87414") : pal.wallTop);
            const leftC = e.type === "push_box" ? "#543b1e" : pal.wallFront;
            const rightC = e.type === "push_box" ? "#362511" : pal.wallRight;
            const bCol = e.type === "locked_door" ? (doorsUnlocked ? "#39ff48" : "#ffaa22") : pal.wallBorder;
            drawIsoCube(sx, sy, zH, topC, leftC, rightC, bCol, e.type === "ghost_block" ? 0.65 : 1);
            if (e.type === "locked_door") {
              ctx.font = "16px sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillStyle = "#ffffff";
              ctx.fillText(doorsUnlocked ? "🔓" : "🚪", sx, sy + ISO_H / 2 - zH);
            }
          } else if (e.type === "fit_showcase") {
            // Expositor 2.5D: vitrine de vidro iluminada + pedestal + figura de sombra vestindo o Fit Lab em pixel art
            drawIsoCube(sx, sy, 7, pal.wallTop, pal.wallFront, pal.wallRight, pal.accent, 0.96);
            ctx.save();
            // Feixe de luz vertical dentro da vitrine de vidro 2.5D
            const beamG = ctx.createLinearGradient(sx, sy - 46, sx, sy + ISO_H / 2 - 6);
            beamG.addColorStop(0, "rgba(255,255,255,0.34)");
            beamG.addColorStop(0.5, pal.glow);
            beamG.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = beamG;
            ctx.fillRect(sx - 18, sy - 44, 36, 52);
            const vitSpr = e._showcaseSprite && e._showcaseSprite.frames && e._showcaseSprite.frames[0];
            if (vitSpr) {
              ctx.imageSmoothingEnabled = false;
              ctx.shadowColor = pal.accent;
              ctx.shadowBlur = 10;
              ctx.drawImage(vitSpr, sx - 17, sy + ISO_H / 2 - 49, 34, 48);
              ctx.shadowBlur = 0;
            }
            // Vidro e luminária neon da vitrine 2.5D
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.4;
            ctx.strokeRect(sx - 19, sy - 46, 38, 54);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(sx - 12, sy - 46, 24, 2);
            ctx.restore();
          } else if (e.type === "lore_sign") {
            // Quadro de galeria 2.5D com a arte real da vitrine do perfil
            drawIsoDiamond(sx, sy, pal.glow, pal.accent);
            ctx.save();
            const fw = 30;
            const fh = 32;
            const fx = sx - fw / 2;
            const fy = sy + ISO_H / 2 - fh - 6;
            ctx.fillStyle = "#040d06";
            ctx.fillRect(fx, fy, fw, fh);
            if (e._artImg && e._artImg.complete && e._artImg.naturalWidth > 0) {
              ctx.save();
              ctx.beginPath();
              ctx.rect(fx + 2, fy + 2, fw - 4, fh - 4);
              ctx.clip();
              const sc = Math.max((fw - 4) / e._artImg.naturalWidth, (fh - 4) / e._artImg.naturalHeight);
              const dw = e._artImg.naturalWidth * sc;
              const dh = e._artImg.naturalHeight * sc;
              ctx.drawImage(e._artImg, fx + fw / 2 - dw / 2, fy + fh / 2 - dh / 2, dw, dh);
              ctx.restore();
            } else {
              ctx.font = "18px sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillStyle = "#ffffff";
              ctx.fillText("🖼️", sx, fy + fh / 2);
            }
            ctx.strokeStyle = pal.accent;
            ctx.lineWidth = 1.6;
            ctx.strokeRect(fx, fy, fw, fh);
            ctx.restore();
          } else {
            // Piso iluminado + ícone flutuando em 2.5D (com suporte a laser_gate ligado/desligado e inimigos)
            const isDanger = (e.type === "spikes" || e.type === "drone" || e.type === "stalker" || e.type === "turret" || e.type === "crusher" || (e.type === "laser_gate" && e._laserOn));
            const glowCol = isDanger
              ? "rgba(255,50,70,0.42)"
              : (e.type === "goal" ? pal.glow : (e.type === "laser_gate" ? "rgba(255,50,70,0.08)" : "rgba(255,255,255,0.08)"));
            drawIsoDiamond(sx, sy, glowCol, isDanger ? pal.hazard : pal.accent);
            const meta = PG_BLOCKS_BY_TYPE[e.type];
            if (meta && meta.icon) {
              ctx.save();
              ctx.globalAlpha = (e.type === "laser_gate" && !e._laserOn) ? 0.28 : 1;
              const floatH = e.type === "goal" ? 10 + Math.sin(tSec * 4) * 3 : 8 + Math.sin(tSec * 3 + e.phase) * 2;
              ctx.font = "20px sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillStyle = "#ffffff";
              ctx.fillText(meta.icon, sx, sy + ISO_H / 2 - floatH);
              ctx.restore();
            }
          }
        });

        // Projéteis de torreta na projeção Isométrica 2.5D
        projectiles.forEach((pr) => {
          const { sx, sy } = toIsoScreen((pr.x + pr.w / 2) / TILE - 0.5, (pr.y + pr.h / 2) / TILE - 0.5, originX, originY);
          ctx.save();
          ctx.shadowColor = pal.hazard;
          ctx.shadowBlur = 12;
          ctx.fillStyle = pal.hazard;
          ctx.beginPath();
          ctx.arc(sx, sy + ISO_H / 2 - 10, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(sx, sy + ISO_H / 2 - 10, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      } else {
        // 2. MODOS 2D LATERAL (ZOOM+SCROLL), VISÃO SUPERIOR (TOP-DOWN) E TELA FIXA (ARENA)
        let zoom = 1.0;
        let offsetX = 0;
        let offsetY = 0;

        if (cameraMode === "fixed") {
          // Tela fixa: encaixa o mapa inteiro perfeitamente dentro do canvas sem scroll
          const scaleX = (VIEW_W - 24) / WORLD_W;
          const scaleY = (VIEW_H - 24) / WORLD_H;
          zoom = Math.min(scaleX, scaleY);
          offsetX = (VIEW_W - WORLD_W * zoom) / 2;
          offsetY = (VIEW_H - WORLD_H * zoom) / 2;
        } else {
          // Câmera dinâmica com zoom acompanhando o jogador (side2d = 1.42x, topdown = 1.24x)
          zoom = cameraMode === "side2d" ? 1.42 : 1.24;
          const minCamX = VIEW_W / (2 * zoom);
          const maxCamX = Math.max(minCamX, WORLD_W - VIEW_W / (2 * zoom));
          const minCamY = VIEW_H / (2 * zoom);
          const maxCamY = Math.max(minCamY, WORLD_H - VIEW_H / (2 * zoom));
          const clampedX = WORLD_W * zoom <= VIEW_W ? WORLD_W / 2 : Math.max(minCamX, Math.min(maxCamX, cam.x));
          const clampedY = WORLD_H * zoom <= VIEW_H ? WORLD_H / 2 : Math.max(minCamY, Math.min(maxCamY, cam.y));
          offsetX = VIEW_W / 2 - clampedX * zoom;
          offsetY = VIEW_H / 2 - clampedY * zoom;
        }

        drawImmersiveThemeBackground(ctx, VIEW_W, VIEW_H, theme, tSec, -offsetX, -offsetY);

        ctx.save();
        ctx.translate(offsetX, offsetY);
        ctx.scale(zoom, zoom);

        // Grade do mapa no espaço do mundo
        ctx.strokeStyle = pal.grid;
        ctx.lineWidth = 1;
        for (let gx = 0; gx <= cols; gx++) {
          ctx.beginPath();
          ctx.moveTo(gx * TILE, 0);
          ctx.lineTo(gx * TILE, WORLD_H);
          ctx.stroke();
        }
        for (let gy = 0; gy <= rows; gy++) {
          ctx.beginPath();
          ctx.moveTo(0, gy * TILE);
          ctx.lineTo(WORLD_W, gy * TILE);
          ctx.stroke();
        }

        // Borda externa da arena
        ctx.strokeStyle = pal.wallBorder;
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, WORLD_W, WORLD_H);

        // Blocos estilizados
        entities.forEach((e) => {
          if (!e.active) return;
          drawStyled2DBlock(ctx, e, pal, theme, tSec, doorsUnlocked, cameraMode);
        });

        // Projéteis de energia das torretas laser
        projectiles.forEach((pr) => {
          ctx.save();
          ctx.shadowColor = pal.hazard;
          ctx.shadowBlur = 12;
          ctx.fillStyle = pal.hazard;
          ctx.beginPath();
          ctx.arc(pr.x + pr.w / 2, pr.y + pr.h / 2, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(pr.x + pr.w / 2, pr.y + pr.h / 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });

        // Avatar do jogador (Pixel Art Fit Lab / Foto de Perfil / Ciborgue / Sombra)
        drawAvatarAt(ctx, player.x + player.w / 2, player.y + player.h, player.facing, isMoving, tSec, 0.96);

        ctx.restore();

        // Moldura tática sutil exclusiva do modo Tela Fixa (Arena)
        if (cameraMode === "fixed") {
          ctx.save();
          ctx.strokeStyle = pal.wallBorder;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 2;
          const m = 8;
          const len = 18;
          ctx.beginPath();
          ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
          ctx.moveTo(VIEW_W - m - len, m); ctx.lineTo(VIEW_W - m, m); ctx.lineTo(VIEW_W - m, m + len);
          ctx.moveTo(m, VIEW_H - m - len); ctx.lineTo(m, VIEW_H - m); ctx.lineTo(m + len, VIEW_H - m);
          ctx.moveTo(VIEW_W - m - len, VIEW_H - m); ctx.lineTo(VIEW_W - m, VIEW_H - m); ctx.lineTo(VIEW_W - m, VIEW_H - m - len);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Badge discreta no canto superior direito do Canvas mostrando a perspectiva ativa
      ctx.save();
      ctx.fillStyle = "rgba(2, 8, 4, 0.72)";
      ctx.fillRect(VIEW_W - 186, 10, 176, 22);
      ctx.strokeStyle = pal.wallBorder;
      ctx.lineWidth = 1;
      ctx.strokeRect(VIEW_W - 186, 10, 176, 22);
      ctx.fillStyle = pal.accent;
      ctx.font = "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(camLabel.toUpperCase(), VIEW_W - 98, 21);
      ctx.restore();

      rafId = requestAnimationFrame(step);
    }

    const playerWinEl = modal.querySelector(".emr-game-player-window");
    const btnFs       = document.getElementById("emr-gp-fullscreen-btn");
    const btnLand     = document.getElementById("emr-gp-landscape-btn");
    const prevBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const syncFullscreenBtnUI = () => {
      if (!btnFs || !playerWinEl) return;
      const isNativeFs = Boolean(document.fullscreenElement === playerWinEl || document.webkitFullscreenElement === playerWinEl);
      const isCssFs    = playerWinEl.classList.contains("is-fullscreen-mode");
      const active     = isNativeFs || isCssFs;
      btnFs.textContent = active ? "🗗 SAIR TELA CHEIA" : "⛶ TELA CHEIA";
    };

    const enterHorizontalLandscapeMode = async () => {
      if (!playerWinEl) return;
      playerWinEl.classList.add("is-fullscreen-mode");
      try {
        if (!document.fullscreenElement && playerWinEl.requestFullscreen) {
          await playerWinEl.requestFullscreen();
        } else if (!document.webkitFullscreenElement && playerWinEl.webkitRequestFullscreen) {
          playerWinEl.webkitRequestFullscreen();
        }
      } catch (e) {}
      syncFullscreenBtnUI();

      let locked = false;
      try {
        if (window.screen && window.screen.orientation && typeof window.screen.orientation.lock === "function") {
          await window.screen.orientation.lock("landscape");
          locked = true;
        }
      } catch (e) {}

      if (!locked && window.innerHeight > window.innerWidth) {
        showToast("📱 MODO HORIZONTAL ATIVO", "Gire seu telefone de lado (horizontal) para jogar em tela larga com gamepad flutuante!", 3.6);
      }
    };

    const togglePlayerFullscreen = () => {
      if (!playerWinEl) return;
      const isNativeFs = Boolean(document.fullscreenElement === playerWinEl || document.webkitFullscreenElement === playerWinEl);
      const isCssFs    = playerWinEl.classList.contains("is-fullscreen-mode");

      if (isNativeFs || isCssFs) {
        playerWinEl.classList.remove("is-fullscreen-mode");
        try {
          if (window.screen && window.screen.orientation && typeof window.screen.orientation.unlock === "function") {
            window.screen.orientation.unlock();
          }
        } catch (e) {}
        if (isNativeFs) {
          if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        }
      } else {
        playerWinEl.classList.add("is-fullscreen-mode");
        if (playerWinEl.requestFullscreen) {
          playerWinEl.requestFullscreen().catch(() => {});
        } else if (playerWinEl.webkitRequestFullscreen) {
          try { playerWinEl.webkitRequestFullscreen(); } catch (e) {}
        }
      }
      syncFullscreenBtnUI();
    };

    const onFsChange = () => {
      if (playerWinEl && !document.fullscreenElement && !document.webkitFullscreenElement) {
        playerWinEl.classList.remove("is-fullscreen-mode");
      }
      syncFullscreenBtnUI();
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);

    function closePlayer() {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
      try {
        if (window.screen && window.screen.orientation && typeof window.screen.orientation.unlock === "function") {
          window.screen.orientation.unlock();
        }
      } catch (e) {}
      if (document.fullscreenElement) {
        if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      }
      if (playerWinEl) playerWinEl.classList.remove("is-fullscreen-mode");
      document.body.style.overflow = prevBodyOverflow || "";
      if (modal) modal.setAttribute("hidden", "");
      activeGamePlayerCleanup = null;
    }

    activeGamePlayerCleanup = closePlayer;

    const btnClose    = document.getElementById("emr-gp-close-btn");
    const btnRestart  = document.getElementById("emr-gp-restart-btn");
    const btnReplay   = document.getElementById("emr-gp-replay-btn");
    const btnVicClose = document.getElementById("emr-gp-victory-close-btn");
    const btnComments = document.getElementById("emr-gp-comments-btn");
    const btnVicComm  = document.getElementById("emr-gp-victory-comments-btn");
    const openPlayerFeedbackModal = () => {
      const commentOwnerKey = (rawGameData && rawGameData._comment_owner_key)
        || (ownerInfo && (ownerInfo.id || ownerInfo.email || ownerInfo.username))
        || "showcase_profile_demo";
      withGameHub((hub) => {
        hub.openGameCommentsModal(commentOwnerKey, ownerName, titleTxt);
      });
    };
    if (btnComments) btnComments.addEventListener("click", openPlayerFeedbackModal);
    if (btnVicComm) btnVicComm.addEventListener("click", openPlayerFeedbackModal);
    if (btnLand) btnLand.addEventListener("click", enterHorizontalLandscapeMode);
    if (btnFs) btnFs.addEventListener("click", togglePlayerFullscreen);
    if (btnClose) btnClose.addEventListener("click", closePlayer);
    if (btnVicClose) btnVicClose.addEventListener("click", closePlayer);
    if (btnRestart) btnRestart.addEventListener("click", resetGame);
    if (btnReplay) btnReplay.addEventListener("click", resetGame);

    resetGame();
    rafId = requestAnimationFrame(step);
  }

  window.emorphosisPlayProfileGame = openProfileGamePlayer;

  // ==========================================================================
  // 10. INICIALIZAÇÃO GLOBAL (EXECUTA EM TODAS AS PÁGINAS)
  // ==========================================================================
  async function initEmorphosisAuth() {
    currentUser = loadLocalSession();
    injectHeaderAuthWidget();

    if (document.body.classList.contains("page-perfil")) {
      initPerfilEvents();
      await renderPerfilPage();
    }

    try {
      const emailParam = currentUser && currentUser.email
        ? `&email=${encodeURIComponent(currentUser.email)}`
        : "";
      const res = await fetch(getApiPath(`api/users.php?action=me${emailParam}&t=${Date.now()}`), {
        cache: "no-store"
      });
      const data = await res.json();
      if (data && data.ok) {
        if (data.google_client_id) {
          googleClientId = data.google_client_id;
        }
        if (Array.isArray(data.new_brands)) {
          newBrandsNotifs = data.new_brands;
        }
        if (Array.isArray(data.directory)) {
          publicDirectory = data.directory;
        }
        if (data.user && currentUser && data.user.email === currentUser.email) {
          saveLocalSession(data.user, currentUser.token);
          const localPieces = await readLocalWardrobePieces();
          if (localPieces.length > (data.user.wardrobe || []).length) {
            await syncWardrobeToServer(localPieces);
          }
        }
      }
    } catch (e) {}

    updateHeaderAuthWidget();

    if (document.body.classList.contains("page-perfil")) {
      await renderPerfilPage();
    }

    // Se a URL tiver ?user=<id_ou_username>, abre automaticamente o perfil público daquele usuário
    const urlParams = new URLSearchParams(window.location.search);
    const viewUserParam = urlParams.get("user");
    if (viewUserParam) {
      openPublicUserProfileModal(viewUserParam);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initEmorphosisAuth);
  } else {
    initEmorphosisAuth();
  }
})();
