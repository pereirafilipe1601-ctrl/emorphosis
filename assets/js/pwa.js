/* EMORPHOSIS PWA Controller — Service Worker + Guia Interativo de Instalação Android & iOS */
(function () {
  "use strict";

  // 1. Registra o Service Worker sempre buscando a versão mais recente (sem cache HTTP)
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker
        .register("/sw.js?v=20261205h", { scope: "/", updateViaCache: "none" })
        .then(function (reg) {
          if (reg && typeof reg.update === "function") reg.update().catch(function () {});
        })
        .catch(function () {});
    });
  }

  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  if (isStandalone) {
    document.documentElement.classList.add("is-pwa-standalone");
  }

  const homeBtn = document.getElementById("home-install-app-btn");
  if (isStandalone) {
    if (homeBtn) homeBtn.style.display = "none";
    return;
  }

  const DISMISS_KEY = "emorphosis_pwa_dismissed_until";
  const ua = navigator.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);

  let deferredPrompt = null;
  let pillEl = null;
  let guideModalEl = null;

  function injectStyles() {
    if (document.getElementById("emorph-pwa-styles")) return;
    const style = document.createElement("style");
    style.id = "emorph-pwa-styles";
    style.textContent = `
      .emorph-pwa-pill {
        position: fixed;
        right: 14px;
        bottom: 14px;
        z-index: 180;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: rgba(2, 12, 4, 0.94);
        border: 1.5px solid #39ff48;
        border-radius: 999px;
        padding: 4px 6px 4px 12px;
        box-shadow: 0 8px 26px rgba(0, 0, 0, 0.88), 0 0 14px rgba(57, 255, 72, 0.32);
        font-family: "Share Tech Mono", "Chakra Petch", monospace;
      }
      .emorph-pwa-install-btn {
        appearance: none;
        background: transparent;
        border: none;
        color: #39ff48;
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 700;
        letter-spacing: 0.08em;
        cursor: pointer;
        padding: 4px 4px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .emorph-pwa-install-btn:hover { color: #ffffff; }
      .emorph-pwa-close-btn {
        appearance: none;
        background: rgba(57, 255, 72, 0.14);
        border: 1px solid rgba(57, 255, 72, 0.45);
        color: #bfffc4;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        font-size: 11px;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .emorph-pwa-close-btn:hover {
        background: #39ff48;
        color: #000000;
      }
      .emorph-pwa-modal-bg {
        position: fixed;
        inset: 0;
        z-index: 320;
        background: rgba(0, 4, 1, 0.86);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
      }
      .emorph-pwa-modal {
        width: min(460px, 100%);
        background: #020a04;
        border: 1.5px solid #39ff48;
        border-radius: 14px;
        overflow: hidden;
        color: #e6ffe8;
        font-family: "Share Tech Mono", "Inter", monospace;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.95), 0 0 28px rgba(57, 255, 72, 0.28);
      }
      .emorph-pwa-modal-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 12px 16px;
        background: rgba(8, 34, 12, 0.85);
        border-bottom: 1px solid rgba(57, 255, 72, 0.35);
      }
      .emorph-pwa-modal-head-left {
        display: inline-flex;
        align-items: center;
        gap: 10px;
      }
      .emorph-pwa-modal-icon {
        width: 30px;
        height: 30px;
        border-radius: 7px;
        border: 1px solid rgba(57, 255, 72, 0.65);
      }
      .emorph-pwa-modal-title {
        margin: 0;
        font-size: 13.5px;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: #39ff48;
      }
      .emorph-pwa-modal-x {
        appearance: none;
        background: rgba(0, 0, 0, 0.75);
        border: 1px solid rgba(57, 255, 72, 0.55);
        color: #39ff48;
        width: 28px;
        height: 28px;
        border-radius: 6px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
      .emorph-pwa-modal-x:hover {
        background: #39ff48;
        color: #000000;
      }
      .emorph-pwa-modal-body {
        padding: 16px;
      }
      .emorph-pwa-sub {
        margin: 0 0 14px;
        font-size: 12.5px;
        line-height: 1.5;
        color: #c8ffce;
      }
      .emorph-pwa-direct-btn {
        width: 100%;
        appearance: none;
        background: #39ff48;
        color: #000000;
        border: 1px solid #39ff48;
        border-radius: 8px;
        padding: 11px 14px;
        margin-bottom: 14px;
        font-family: inherit;
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.08em;
        cursor: pointer;
        box-shadow: 0 0 18px rgba(57, 255, 72, 0.42);
      }
      .emorph-pwa-direct-btn:hover {
        background: #5eff6a;
      }
      .emorph-pwa-tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        margin-bottom: 12px;
      }
      .emorph-pwa-tab {
        appearance: none;
        background: rgba(0, 0, 0, 0.75);
        border: 1px solid rgba(57, 255, 72, 0.4);
        color: #9effa6;
        border-radius: 7px;
        padding: 8px 10px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.06em;
        cursor: pointer;
      }
      .emorph-pwa-tab.active {
        background: rgba(57, 255, 72, 0.18);
        border-color: #39ff48;
        color: #ffffff;
        box-shadow: 0 0 10px rgba(57, 255, 72, 0.28);
      }
      .emorph-pwa-steps {
        margin: 0 0 14px;
        padding: 12px 14px 12px 30px;
        background: rgba(0, 0, 0, 0.72);
        border: 1px solid rgba(57, 255, 72, 0.28);
        border-radius: 9px;
        font-size: 12.5px;
        line-height: 1.65;
        color: #e4ffe7;
      }
      .emorph-pwa-steps li { margin-bottom: 4px; }
      .emorph-pwa-steps li:last-child { margin-bottom: 0; }
      .emorph-pwa-steps strong { color: #39ff48; }
      .emorph-pwa-ok-btn {
        width: 100%;
        appearance: none;
        background: rgba(57, 255, 72, 0.14);
        color: #39ff48;
        border: 1px solid #39ff48;
        border-radius: 8px;
        padding: 10px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.08em;
        cursor: pointer;
      }
      .emorph-pwa-ok-btn:hover {
        background: #39ff48;
        color: #000000;
      }
      @media (max-width: 720px) {
        .emorph-pwa-pill {
          right: 10px;
          bottom: 12px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function closeGuideModal() {
    if (guideModalEl) {
      guideModalEl.remove();
      guideModalEl = null;
    }
  }

  function openInstallGuide() {
    injectStyles();
    closeGuideModal();

    const defaultTab = isIOS ? "ios" : "android";

    guideModalEl = document.createElement("div");
    guideModalEl.className = "emorph-pwa-modal-bg";
    guideModalEl.innerHTML = `
      <div class="emorph-pwa-modal" role="dialog" aria-modal="true" aria-label="Como adicionar o App Emorphosis">
        <div class="emorph-pwa-modal-head">
          <div class="emorph-pwa-modal-head-left">
            <img src="assets/img/pwa/icon-192.png?v=20261203i" alt="" class="emorph-pwa-modal-icon" />
            <h3 class="emorph-pwa-modal-title">ADICIONAR APP EMORPHOSIS</h3>
          </div>
          <button type="button" class="emorph-pwa-modal-x" aria-label="Fechar">✕</button>
        </div>
        <div class="emorph-pwa-modal-body">
          <p class="emorph-pwa-sub">
            Instale a <strong>EMORPHOSIS</strong> na tela inicial do seu celular para abrir em tela cheia como aplicativo, com acesso rápido a marcas, drops, comunidade e &ldquo;WTF 1S&rdquo;.
          </p>
          ${
            deferredPrompt
              ? '<button type="button" class="emorph-pwa-direct-btn" id="emorph-pwa-direct-install">⬇ INSTALAR AGORA EM 1 CLIQUE</button>'
              : ""
          }
          <div class="emorph-pwa-tabs" role="tablist">
            <button type="button" class="emorph-pwa-tab ${defaultTab === "android" ? "active" : ""}" data-os="android" role="tab">ANDROID (CHROME)</button>
            <button type="button" class="emorph-pwa-tab ${defaultTab === "ios" ? "active" : ""}" data-os="ios" role="tab">IPHONE (SAFARI)</button>
          </div>
          <ol class="emorph-pwa-steps" data-panel="android" ${defaultTab === "android" ? "" : "hidden"}>
            <li>Abra <strong>emorphosis.com.br</strong> no navegador <strong>Chrome</strong>.</li>
            <li>Toque no menu <strong>⋮</strong> (três pontinhos no canto superior direito).</li>
            <li>Toque em <strong>&ldquo;Instalar aplicativo&rdquo;</strong> ou <strong>&ldquo;Adicionar à tela inicial&rdquo;</strong>.</li>
            <li>Confirme em <strong>Instalar</strong> — o ícone da Emorphosis aparecerá junto aos seus apps.</li>
          </ol>
          <ol class="emorph-pwa-steps" data-panel="ios" ${defaultTab === "ios" ? "" : "hidden"}>
            <li>Abra <strong>emorphosis.com.br</strong> no navegador <strong>Safari</strong>.</li>
            <li>Toque no ícone <strong>Compartilhar (⬆)</strong> na barra inferior da tela.</li>
            <li>Role as opções para baixo e toque em <strong>&ldquo;Adicionar à Tela de Início&rdquo;</strong>.</li>
            <li>Toque em <strong>Adicionar</strong> — pronto, o app abrirá em tela cheia com ícone próprio.</li>
          </ol>
          <button type="button" class="emorph-pwa-ok-btn">FECHAR GUIA</button>
        </div>
      </div>
    `;

    guideModalEl.addEventListener("click", function (e) {
      if (
        e.target === guideModalEl ||
        e.target.classList.contains("emorph-pwa-modal-x") ||
        e.target.classList.contains("emorph-pwa-ok-btn")
      ) {
        closeGuideModal();
        return;
      }
      const tab = e.target.closest(".emorph-pwa-tab");
      if (tab) {
        const os = tab.getAttribute("data-os");
        guideModalEl.querySelectorAll(".emorph-pwa-tab").forEach(function (t) {
          t.classList.toggle("active", t.getAttribute("data-os") === os);
        });
        guideModalEl.querySelectorAll(".emorph-pwa-steps").forEach(function (ol) {
          ol.hidden = ol.getAttribute("data-panel") !== os;
        });
      }
    });

    const directBtn = guideModalEl.querySelector("#emorph-pwa-direct-install");
    if (directBtn) {
      directBtn.addEventListener("click", async function () {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        try {
          const choice = await deferredPrompt.userChoice;
          if (choice && choice.outcome === "accepted") {
            closeGuideModal();
            if (homeBtn) homeBtn.style.display = "none";
            if (pillEl) pillEl.remove();
          }
        } catch (_) {}
        deferredPrompt = null;
      });
    }

    document.body.appendChild(guideModalEl);
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && guideModalEl) closeGuideModal();
  });

  // Liga o botão dedicado no canto inferior direito da H0M3
  if (homeBtn) {
    homeBtn.addEventListener("click", openInstallGuide);
  }

  function dismissForAWeek() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
    } catch (_) {}
    if (pillEl) pillEl.remove();
  }

  function isDismissed() {
    try {
      return Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now();
    } catch (_) {
      return false;
    }
  }

  function mountInstallPill() {
    // Na H0M3 já existe o botão dedicado no canto inferior direito, então não duplica a pílula lá
    if (homeBtn || pillEl || isDismissed()) return;
    injectStyles();
    pillEl = document.createElement("div");
    pillEl.className = "emorph-pwa-pill";
    pillEl.innerHTML = `
      <button type="button" class="emorph-pwa-install-btn" aria-label="Instalar aplicativo Emorphosis">
        <span>⬇</span><span>INSTALAR APP</span>
      </button>
      <button type="button" class="emorph-pwa-close-btn" aria-label="Fechar aviso de instalação">✕</button>
    `;
    pillEl.querySelector(".emorph-pwa-install-btn").addEventListener("click", openInstallGuide);
    pillEl.querySelector(".emorph-pwa-close-btn").addEventListener("click", dismissForAWeek);
    document.body.appendChild(pillEl);
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
    mountInstallPill();
  });

  window.addEventListener("appinstalled", function () {
    if (pillEl) pillEl.remove();
    if (homeBtn) homeBtn.style.display = "none";
    closeGuideModal();
    deferredPrompt = null;
  });

  if (isIOS && isSafari) {
    window.addEventListener("load", function () {
      setTimeout(mountInstallPill, 1500);
    });
  }

  window.EmorphosisPWA = { openInstallGuide: openInstallGuide };
})();
