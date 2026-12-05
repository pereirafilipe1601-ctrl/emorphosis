/* ==========================================================================
   EMORPHOSIS — Gerenciador de Calendário Exclusivo do Dono (c4l3ndar10.html)
   - Desbloqueio automático via conta proprietária logada (@shdxwwww / dono)
     ou via ADMIN_DROP_TOKEN no painel inline (sem prompt() nativo).
   - Permite adicionar, editar, aprovar sugestões e excluir eventos no
     calendário com preenchimento rápido de marcas do catálogo e clique em dias.
   ========================================================================== */
(function () {
  if (window.__EMORPH_CALENDAR_OWNER_LOADED__) return;
  window.__EMORPH_CALENDAR_OWNER_LOADED__ = true;

  const USER_SESSION_KEY  = "emorphosis_user_session_v1";
  const ADMIN_TOKEN_KEY   = "emorphosis_cal_admin_token_v1";
  const SITE_ADMIN_KEY    = "emorphosis_admin_token_v1";
  const PANEL_STATE_KEY   = "emorphosis_owner_cal_open_v1";
  const TOAST_MSG_KEY     = "emorphosis_owner_cal_toast_v1";

  const MONTHS_PT = {
    janeiro: 1, fevereiro: 2, "março": 3, marco: 3, abril: 4, maio: 5, junho: 6,
    julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
    jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
    january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
    july: 7, august: 8, september: 9, october: 10, november: 11, december: 12
  };

  let ownerVerified    = false;
  let ownerLabel       = "";
  let cachedAdminToken = "";
  let catalogBrands    = [];
  let liveEvents       = [];
  let suggestions      = [];
  let editingEvent     = null;
  let autoTitleDirty   = false;
  let gridObserver     = null;

  function els() {
    return {
      lockBtn:       document.getElementById("admin-calendar-btn"),
      addEventBtn:   document.getElementById("owner-add-event-btn"),
      dayAddBtn:     document.getElementById("cal-add-day-btn"),
      panel:         document.getElementById("owner-cal-panel"),
      authView:      document.getElementById("owner-cal-auth-view"),
      managerView:   document.getElementById("owner-cal-manager-view"),
      keyInput:      document.getElementById("owner-cal-key-input"),
      unlockBtn:     document.getElementById("owner-cal-unlock-btn"),
      authErr:       document.getElementById("owner-cal-auth-err"),
      closeBtn:      document.getElementById("owner-cal-close-btn"),
      lockOutBtn:    document.getElementById("owner-cal-lockout-btn"),
      ownerBadge:    document.getElementById("owner-cal-badge"),
      form:          document.getElementById("owner-cal-form"),
      formTitle:     document.getElementById("owner-cal-form-heading"),
      brandInput:    document.getElementById("owner-cal-brand"),
      brandsList:    document.getElementById("owner-cal-brands-list"),
      titleInput:    document.getElementById("owner-cal-title"),
      dateInput:     document.getElementById("owner-cal-date"),
      allDayCheck:   document.getElementById("owner-cal-allday"),
      timeInput:     document.getElementById("owner-cal-time"),
      linkInput:     document.getElementById("owner-cal-link"),
      submitBtn:     document.getElementById("owner-cal-submit-btn"),
      cancelEditBtn: document.getElementById("owner-cal-cancel-btn"),
      statusBox:     document.getElementById("owner-cal-status"),
      sugWrap:       document.getElementById("owner-cal-suggestions"),
      grid:          document.getElementById("live-calendar-grid"),
      calApp:        document.getElementById("emorph-calendar-app"),
      catBtns:       Array.from(document.querySelectorAll(".owner-cal-cat-pill")),
    };
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function readUserSession() {
    try {
      const raw = localStorage.getItem(USER_SESSION_KEY);
      if (!raw) return null;
      const u = JSON.parse(raw);
      return u && u.email && u.token ? u : null;
    } catch (e) {
      return null;
    }
  }

  function isLikelyOwnerUser(u) {
    if (!u) return false;
    const em = String(u.email || "").trim().toLowerCase();
    const un = String(u.username || "").trim().toLowerCase().replace(/^@+/, "");
    const id = String(u.id || "").trim().toLowerCase();
    return (
      em === "giovanebsouza@gmail.com" ||
      em === "contato@emorphosis.com.br" ||
      un === "shdxwwww" ||
      un === "shadow" ||
      un === "emorphosis" ||
      id === "usr_1c4bbe0948"
    );
  }

  function buildAuthPayload() {
    const u = readUserSession();
    const tok =
      cachedAdminToken ||
      sessionStorage.getItem(ADMIN_TOKEN_KEY) ||
      localStorage.getItem(ADMIN_TOKEN_KEY) ||
      sessionStorage.getItem(SITE_ADMIN_KEY) ||
      localStorage.getItem(SITE_ADMIN_KEY) ||
      "";
    const out = {};
    if (tok) out.admin_token = tok;
    if (u && u.email && u.token) {
      out.viewer_email = u.email;
      out.viewer_token = u.token;
    }
    return out;
  }

  function setStatus(msg, isErr) {
    const { statusBox } = els();
    if (!statusBox) return;
    if (!msg) {
      statusBox.hidden = true;
      statusBox.textContent = "";
      statusBox.classList.remove("is-err", "is-ok");
      return;
    }
    statusBox.hidden = false;
    statusBox.textContent = msg;
    statusBox.classList.toggle("is-err", !!isErr);
    statusBox.classList.toggle("is-ok", !isErr);
  }

  function selectedCategory() {
    const active = document.querySelector(".owner-cal-cat-pill.is-active");
    return active ? (active.getAttribute("data-cat") || "Drop") : "Drop";
  }

  function setCategory(cat) {
    const pills = document.querySelectorAll(".owner-cal-cat-pill");
    pills.forEach((p) => {
      const match = (p.getAttribute("data-cat") || "") === cat;
      p.classList.toggle("is-active", match);
      p.setAttribute("aria-pressed", match ? "true" : "false");
    });
  }

  function findBrandMatch(inputVal) {
    const q = String(inputVal || "").trim().toLowerCase();
    if (!q) return null;
    return catalogBrands.find((b) =>
      b.name.toLowerCase() === q ||
      b.slug.toLowerCase() === q ||
      (b.handle && b.handle.toLowerCase() === q)
    ) || null;
  }

  function maybeAutofillBrandData() {
    const { brandInput, titleInput, linkInput } = els();
    if (!brandInput) return;
    const rawBrand = brandInput.value.trim();
    const matched = findBrandMatch(rawBrand);

    if (matched && linkInput && (!linkInput.value.trim() || linkInput.dataset.autofilled === "1")) {
      linkInput.value = matched.url || "";
      linkInput.dataset.autofilled = "1";
    }
    if (titleInput && !autoTitleDirty && !editingEvent) {
      const cat = selectedCategory();
      const brandDisplay = matched ? matched.name : rawBrand;
      if (brandDisplay) {
        const prefix = cat === "Pop-Up" ? "Pop-Up" : cat;
        titleInput.value = `${prefix} ${brandDisplay}`;
      } else {
        titleInput.value = "";
      }
    }
  }

  function syncTimeField() {
    const { allDayCheck, timeInput } = els();
    if (!allDayCheck || !timeInput) return;
    const isAllDay = !!allDayCheck.checked;
    timeInput.disabled = isAllDay;
    timeInput.style.opacity = isAllDay ? "0.45" : "1";
    if (isAllDay) timeInput.value = "";
  }

  function resetForm() {
    editingEvent = null;
    autoTitleDirty = false;
    const {
      form, formTitle, brandInput, titleInput, dateInput, allDayCheck, timeInput,
      linkInput, submitBtn, cancelEditBtn
    } = els();
    if (form) form.reset();
    setCategory("Drop");
    if (formTitle) formTitle.textContent = "+ ADICIONAR EVENTO AO CALENDÁRIO";
    if (submitBtn) submitBtn.textContent = "[ ✓ PUBLICAR NO CALENDÁRIO ]";
    if (cancelEditBtn) cancelEditBtn.hidden = true;
    if (brandInput) brandInput.value = "";
    if (titleInput) titleInput.value = "";
    if (linkInput) {
      linkInput.value = "";
      linkInput.dataset.autofilled = "1";
    }
    if (dateInput && !dateInput.value) {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      dateInput.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    }
    if (allDayCheck) allDayCheck.checked = true;
    if (timeInput) timeInput.value = "";
    syncTimeField();
  }

  function startEditEvent(ev) {
    editingEvent = ev;
    autoTitleDirty = true;
    const {
      panel, authView, managerView, formTitle, brandInput, titleInput,
      dateInput, allDayCheck, timeInput, linkInput, submitBtn, cancelEditBtn
    } = els();
    if (panel) panel.hidden = false;
    if (authView) authView.hidden = true;
    if (managerView) managerView.hidden = false;
    sessionStorage.setItem(PANEL_STATE_KEY, "1");

    const titleStr = String(ev.title || "");
    let cat = "Drop";
    if (/pop[-\s]?up/i.test(titleStr)) cat = "Pop-Up";
    else if (/cole[cç][aã]o/i.test(titleStr)) cat = "Coleção";
    else if (/evento/i.test(titleStr)) cat = "Evento";
    else if (/sale/i.test(titleStr)) cat = "Sale";
    setCategory(cat);

    if (formTitle) formTitle.textContent = `✎ EDITANDO EVENTO: ${ev.title || ev.marca}`;
    if (brandInput) brandInput.value = ev.marca || "";
    if (titleInput) titleInput.value = ev.title || "";
    if (dateInput) dateInput.value = ev.iso_date || "";

    const isAllDay = !ev.time_br || ev.time_br.toLowerCase() === "dia todo";
    if (allDayCheck) allDayCheck.checked = isAllDay;
    if (timeInput) timeInput.value = isAllDay ? "" : String(ev.time_br || "").slice(0, 5);
    syncTimeField();

    if (linkInput) {
      linkInput.value = ev.url || ev.ig_url || "";
      linkInput.dataset.autofilled = "0";
    }
    if (submitBtn) submitBtn.textContent = "[ ✓ SALVAR ALTERAÇÕES ]";
    if (cancelEditBtn) cancelEditBtn.hidden = false;
    setStatus("", false);
    if (panel) panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function apiPost(action, extra) {
    const res = await fetch("api/calendar_admin.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...buildAuthPayload(), ...(extra || {}) })
    });
    const data = await res.json().catch(() => ({ ok: false, error: "Resposta inválida do servidor." }));
    return { status: res.status, data };
  }

  async function verifyOwner(silent) {
    const auth = buildAuthPayload();
    if (!auth.admin_token && !auth.viewer_token) {
      ownerVerified = false;
      syncLockButton();
      return false;
    }
    if (!auth.admin_token && auth.viewer_email && !isLikelyOwnerUser(readUserSession())) {
      ownerVerified = false;
      syncLockButton();
      return false;
    }
    try {
      const { status, data } = await apiPost("verify", {});
      if (status === 200 && data && data.ok && data.is_owner) {
        ownerVerified = true;
        ownerLabel = data.owner_label || "DONO";
        if (data.session_token) {
          cachedAdminToken = data.session_token;
          try {
            sessionStorage.setItem(ADMIN_TOKEN_KEY, data.session_token);
            localStorage.setItem(SITE_ADMIN_KEY, data.session_token);
          } catch (e) {}
        }
        suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
        renderSuggestions();
        syncLockButton();
        decorateLiveCards();
        return true;
      }
    } catch (e) {}
    if (!silent) {
      ownerVerified = false;
      syncLockButton();
    }
    return false;
  }

  function syncLockButton() {
    const { lockBtn, addEventBtn, dayAddBtn, ownerBadge, authView, managerView } = els();
    if (lockBtn) {
      if (ownerVerified) {
        lockBtn.textContent = "🔓 GERENCIAR";
        lockBtn.classList.add("is-unlocked");
        lockBtn.title = `Modo Dono ativo (${ownerLabel}) — Clique para abrir/fechar o gerenciador`;
      } else {
        lockBtn.textContent = "🔒";
        lockBtn.classList.remove("is-unlocked");
        lockBtn.title = "Acesso exclusivo do Dono para gerenciar o calendário";
      }
    }
    if (addEventBtn) addEventBtn.hidden = !ownerVerified;
    if (dayAddBtn) dayAddBtn.hidden = !ownerVerified;
    if (ownerBadge) {
      ownerBadge.textContent = ownerVerified ? `🔓 ${ownerLabel} // MODO DONO ATIVO` : "🔒 ACESSO RESTRITO AO DONO";
    }
    if (authView && managerView) {
      authView.hidden = ownerVerified;
      managerView.hidden = !ownerVerified;
    }
    updatePublicRadarCopy();
  }

  function openAddForm(isoDate) {
    const { panel, authView, managerView, dateInput, brandInput, keyInput } = els();
    if (!panel) return;
    panel.hidden = false;
    sessionStorage.setItem(PANEL_STATE_KEY, "1");
    syncLockButton();
    if (ownerVerified) {
      if (authView) authView.hidden = true;
      if (managerView) managerView.hidden = false;
      resetForm();
      if (dateInput && typeof isoDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
        dateInput.value = isoDate;
        setStatus(`📅 Adicionando evento para ${isoDate.split("-").reverse().join("/")}`, false);
      } else {
        setStatus("", false);
      }
      panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      if (brandInput) setTimeout(() => brandInput.focus(), 60);
    } else {
      panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      if (keyInput) setTimeout(() => keyInput.focus(), 60);
    }
  }

  function renderSuggestions() {
    const { sugWrap } = els();
    if (!sugWrap) return;
    if (!ownerVerified || !suggestions.length) {
      sugWrap.hidden = true;
      sugWrap.innerHTML = "";
      return;
    }
    sugWrap.hidden = false;
    const rowsHtml = suggestions.map((s) => `
      <div class="owner-cal-sug-row" data-sug-id="${escapeHtml(s.id)}">
        <div class="owner-cal-sug-info">
          <strong>${escapeHtml(s.category || "Drop")} · ${escapeHtml(s.marca)}</strong>
          <span>${escapeHtml(s.drop_date)}${s.drop_time ? " · " + escapeHtml(s.drop_time) : " · Dia todo"}</span>
          ${s.link_post ? `<a href="${escapeHtml(s.link_post)}" target="_blank" rel="noopener noreferrer">Link ↗</a>` : ""}
        </div>
        <div class="owner-cal-sug-actions">
          <button type="button" class="owner-cal-mini-btn is-approve" data-sug-approve="${escapeHtml(s.id)}">✓ PUBLICAR</button>
          <button type="button" class="owner-cal-mini-btn is-dismiss" data-sug-dismiss="${escapeHtml(s.id)}">✕</button>
        </div>
      </div>
    `).join("");

    sugWrap.innerHTML = `
      <div class="owner-cal-sug-header">SUGESTÕES DE VISITANTES AGUARDANDO APROVAÇÃO (${suggestions.length})</div>
      <div class="owner-cal-sug-list">${rowsHtml}</div>
    `;
  }

  function findMatchingEventForCard(card) {
    const delBtn = card.querySelector("[data-uid]");
    if (delBtn) {
      const uid = delBtn.getAttribute("data-uid");
      const byUid = liveEvents.find((e) => e.uid === uid);
      if (byUid) return byUid;
    }
    const text = (card.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    const link = card.querySelector("a[href]");
    const href = link ? (link.getAttribute("href") || "").trim() : "";

    return liveEvents.find((e) => {
      const matchDate = e.date_br && text.includes(e.date_br.toLowerCase());
      const matchTitle = e.title && text.includes(e.title.toLowerCase());
      const matchLink = href && (e.url === href || e.ig_url === href);
      return (matchDate && matchTitle) || (matchDate && matchLink);
    }) || null;
  }

  function decorateLiveCards() {
    const { grid } = els();
    if (!grid) return;
    const cards = Array.from(grid.children);
    cards.forEach((card) => {
      const existingBar = card.querySelector(".owner-card-controls");
      if (!ownerVerified) {
        if (existingBar) existingBar.remove();
        return;
      }
      if (existingBar) return;
      const ev = findMatchingEventForCard(card);
      if (!ev) return;

      const bar = document.createElement("div");
      bar.className = "owner-card-controls";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "owner-card-btn is-edit";
      editBtn.textContent = "✎ Editar";
      editBtn.title = "Editar este evento no painel do dono";
      editBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        startEditEvent(ev);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "owner-card-btn is-delete";
      delBtn.textContent = "🗑 Excluir";
      delBtn.title = "Remover este evento do calendário";
      delBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!window.confirm(`Remover "${ev.title}" (${ev.date_br}) do calendário?`)) return;
        delBtn.disabled = true;
        delBtn.textContent = "...";
        const { status, data } = await apiPost("delete", {
          uid: ev.uid,
          dedup_key: ev.dedup_key,
          source: ev.source || ""
        });
        if (status === 200 && data && data.ok) {
          sessionStorage.setItem(PANEL_STATE_KEY, "1");
          sessionStorage.setItem(TOAST_MSG_KEY, `✓ Evento "${ev.title}" removido do calendário.`);
          window.location.reload();
        } else {
          delBtn.disabled = false;
          delBtn.textContent = "🗑 Excluir";
          alert((data && data.error) || "Erro ao excluir evento.");
        }
      });

      bar.appendChild(editBtn);
      bar.appendChild(delBtn);
      card.appendChild(bar);
    });
  }

  function installCalendarDayPicker() {
    const { calApp, dateInput } = els();
    if (!calApp) return;

    calApp.addEventListener("click", (ev) => {
      if (!ownerVerified) return;
      const { panel } = els();
      if (!panel || panel.hidden) return;
      const cell = ev.target && ev.target.closest ? ev.target.closest("[data-cal-iso], [data-date], [data-iso], td, button, .emorph-cal-day, .cal-day") : null;
      if (!cell || !calApp.contains(cell)) return;

      let iso = cell.getAttribute("data-cal-iso") || cell.getAttribute("data-date") || cell.getAttribute("data-iso") || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        const dayMatch = (cell.textContent || "").trim().match(/^(\d{1,2})\b/);
        if (!dayMatch) return;
        const dayNum = parseInt(dayMatch[1], 10);
        if (dayNum < 1 || dayNum > 31) return;

        const headerText = (calApp.querySelector("h2, h3, .cal-month-title, .emorph-cal-title")?.textContent || calApp.textContent || "").toLowerCase();
        const ymMatch = headerText.match(/(janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|january|february|march|april|may|june|july|august|september|october|november|december)\s*(?:de\s*)?(\d{4})/i);
        if (!ymMatch) return;
        const monthNum = MONTHS_PT[ymMatch[1].toLowerCase()];
        const yearNum = parseInt(ymMatch[2], 10);
        if (!monthNum || !yearNum) return;
        const pad = (n) => String(n).padStart(2, "0");
        iso = `${yearNum}-${pad(monthNum)}-${pad(dayNum)}`;
      }
      if (dateInput && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        dateInput.value = iso;
        setStatus(`📅 Data selecionada pelo calendário: ${iso.split("-").reverse().join("/")}`, false);
      }
    });
  }

  async function loadCatalogAndEvents() {
    try {
      const [bRes, eRes] = await Promise.all([
        fetch("api/calendar_admin.php?action=brands").then((r) => r.json()).catch(() => null),
        fetch("api/get_calendar_drops.php?include_past=1").then((r) => r.json()).catch(() => null)
      ]);
      if (bRes && bRes.ok && Array.isArray(bRes.brands)) {
        catalogBrands = bRes.brands;
        const { brandsList } = els();
        if (brandsList) {
          brandsList.innerHTML = catalogBrands.map((b) =>
            `<option value="${escapeHtml(b.name)}">${escapeHtml(b.handle ? "@" + b.handle : b.slug)}</option>`
          ).join("");
        }
      }
      if (eRes && eRes.ok && Array.isArray(eRes.events)) {
        liveEvents = eRes.events;
        decorateLiveCards();
      }
    } catch (e) {}
  }

  function updatePublicRadarCopy() {
    const radarForm = document.getElementById("drops-radar-form");
    if (!radarForm) return;
    const submitBtn = radarForm.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.textContent = ownerVerified
        ? "[ + PUBLICAR DIRETO NO CALENDÁRIO (DONO) ]"
        : "[ ENVIAR SUGESTÃO PARA CURADORIA ↗ ]";
    }
    const section = document.getElementById("radar-drops");
    const desc = section ? section.querySelector("p") : null;
    if (desc) {
      desc.textContent = ownerVerified
        ? "Modo Dono ativo: eventos enviados por aqui (ou pelo painel '+ ADICIONAR EVENTO' acima) são publicados imediatamente no calendário oficial."
        : "Sugira lançamentos ou datas para o calendário oficial Emorphosis. Todas as sugestões passam pela curadoria exclusiva do dono antes de ir ao ar.";
    }
    const emailIn = radarForm.querySelector('input[name="email"]');
    if (emailIn) {
      emailIn.required = !ownerVerified;
    }
  }

  async function init() {
    const {
      lockBtn, addEventBtn, dayAddBtn, panel, unlockBtn, keyInput, authErr, closeBtn, lockOutBtn,
      form, brandInput, titleInput, allDayCheck, linkInput, cancelEditBtn,
      sugWrap, grid, catBtns
    } = els();

    window.EmorphosisOwnerCal = {
      isOwner: () => ownerVerified,
      openAddForm,
      buildAuthPayload,
      verifyOwner
    };

    if (addEventBtn) {
      addEventBtn.addEventListener("click", (e) => {
        e.preventDefault();
        openAddForm("");
      });
    }

    if (dayAddBtn) {
      dayAddBtn.addEventListener("click", (e) => {
        e.preventDefault();
        const iso = dayAddBtn.getAttribute("data-selected-iso") || "";
        openAddForm(iso);
      });
    }

    if (lockBtn) {
      lockBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (!panel) return;
        const willOpen = panel.hidden;
        panel.hidden = !willOpen;
        sessionStorage.setItem(PANEL_STATE_KEY, willOpen ? "1" : "0");
        syncLockButton();
        if (willOpen && !ownerVerified && keyInput) {
          setTimeout(() => keyInput.focus(), 40);
        }
      }, true);
    }

    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        if (panel) panel.hidden = true;
        sessionStorage.setItem(PANEL_STATE_KEY, "0");
      });
    }

    if (lockOutBtn) {
      lockOutBtn.addEventListener("click", () => {
        cachedAdminToken = "";
        try {
          sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          localStorage.removeItem(ADMIN_TOKEN_KEY);
          sessionStorage.removeItem(SITE_ADMIN_KEY);
          localStorage.removeItem(SITE_ADMIN_KEY);
        } catch (e) {}
        ownerVerified = false;
        syncLockButton();
        decorateLiveCards();
        if (panel) panel.hidden = true;
        sessionStorage.setItem(PANEL_STATE_KEY, "0");
      });
    }

    if (unlockBtn) {
      const attemptUnlock = async () => {
        const val = keyInput ? keyInput.value.trim() : "";
        if (!val) {
          if (authErr) authErr.textContent = "Digite a chave admin ou faça login como dono.";
          return;
        }
        if (authErr) authErr.textContent = "";
        unlockBtn.disabled = true;
        unlockBtn.textContent = "VERIFICANDO...";
        cachedAdminToken = val;
        const ok = await verifyOwner(false);
        unlockBtn.disabled = false;
        unlockBtn.textContent = "[ DESBLOQUEAR ]";
        if (ok) {
          if (keyInput) keyInput.value = "";
          if (authErr) authErr.textContent = "";
          resetForm();
        } else {
          cachedAdminToken = "";
          if (authErr) authErr.textContent = "Chave inválida. Acesso negado.";
        }
      };
      unlockBtn.addEventListener("click", attemptUnlock);
      if (keyInput) {
        keyInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            attemptUnlock();
          }
        });
      }
    }

    catBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        setCategory(btn.getAttribute("data-cat") || "Drop");
        maybeAutofillBrandData();
      });
    });

    if (brandInput) {
      brandInput.addEventListener("input", maybeAutofillBrandData);
      brandInput.addEventListener("change", maybeAutofillBrandData);
    }

    if (titleInput) {
      titleInput.addEventListener("input", () => {
        autoTitleDirty = titleInput.value.trim().length > 0;
      });
    }

    if (linkInput) {
      linkInput.addEventListener("input", () => {
        linkInput.dataset.autofilled = "0";
      });
    }

    if (allDayCheck) {
      allDayCheck.addEventListener("change", syncTimeField);
    }

    if (cancelEditBtn) {
      cancelEditBtn.addEventListener("click", () => {
        resetForm();
        setStatus("Edição cancelada.", false);
      });
    }

    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!ownerVerified) {
          setStatus("Somente o dono autenticado pode salvar no calendário.", true);
          return;
        }
        const { submitBtn, dateInput, timeInput, allDayCheck: allDay, titleInput: tIn, brandInput: bIn, linkInput: lIn } = els();
        const dropDate = dateInput ? dateInput.value.trim() : "";
        const marca = bIn ? bIn.value.trim() : "";
        const title = tIn ? tIn.value.trim() : "";
        if (!dropDate || (!marca && !title)) {
          setStatus("Preencha ao menos a data e a marca ou título do evento.", true);
          return;
        }

        const hasTime = allDay ? !allDay.checked : false;
        const dropTime = hasTime && timeInput ? timeInput.value.trim() : "";
        if (hasTime && !/^\d{2}:\d{2}$/.test(dropTime)) {
          setStatus("Informe o horário (HH:MM) ou marque 'Dia inteiro'.", true);
          return;
        }

        const matched = findBrandMatch(marca);
        const payload = {
          category: selectedCategory(),
          marca: marca || title,
          slug: matched ? matched.slug : "",
          title,
          drop_date: dropDate,
          has_time: hasTime,
          drop_time: dropTime,
          link_post: lIn ? lIn.value.trim() : "",
        };

        let act = "add";
        if (editingEvent) {
          act = "update";
          payload.uid = editingEvent.uid || "";
          payload.old_dedup_key = editingEvent.dedup_key || "";
        }

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "SALVANDO...";
        }
        setStatus("Salvando no calendário Emorphosis...", false);

        const { status, data } = await apiPost(act, payload);
        if (submitBtn) submitBtn.disabled = false;

        if (status === 200 && data && data.ok && data.event) {
          sessionStorage.setItem(PANEL_STATE_KEY, "1");
          sessionStorage.setItem(
            TOAST_MSG_KEY,
            `✓ "${data.event.title}" (${data.event.drop_date}) salvo no calendário!`
          );
          window.location.reload();
        } else {
          if (submitBtn) {
            submitBtn.textContent = editingEvent ? "[ ✓ SALVAR ALTERAÇÕES ]" : "[ ✓ PUBLICAR NO CALENDÁRIO ]";
          }
          setStatus((data && data.error) || "Erro ao salvar evento.", true);
        }
      });
    }

    if (sugWrap) {
      sugWrap.addEventListener("click", async (e) => {
        const approveId = e.target.getAttribute && e.target.getAttribute("data-sug-approve");
        const dismissId = e.target.getAttribute && e.target.getAttribute("data-sug-dismiss");
        if (approveId) {
          const item = suggestions.find((s) => s.id === approveId);
          if (!item) return;
          const { status, data } = await apiPost("approve_suggestion", {
            suggestion_id: item.id,
            category: item.category || "Drop",
            marca: item.marca || "",
            title: item.title || "",
            drop_date: item.drop_date || "",
            has_time: !!item.has_time,
            drop_time: item.drop_time || "",
            link_post: item.link_post || "",
          });
          if (status === 200 && data && data.ok) {
            sessionStorage.setItem(PANEL_STATE_KEY, "1");
            sessionStorage.setItem(TOAST_MSG_KEY, `✓ Sugestão "${item.marca}" aprovada e publicada!`);
            window.location.reload();
          }
        } else if (dismissId) {
          const { status, data } = await apiPost("dismiss_suggestion", { id: dismissId });
          if (status === 200 && data && data.ok) {
            suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
            renderSuggestions();
          }
        }
      });
    }

    if (grid) {
      gridObserver = new MutationObserver(() => {
        if (ownerVerified) decorateLiveCards();
      });
      gridObserver.observe(grid, { childList: true, subtree: false });
    }

    installCalendarDayPicker();
    updatePublicRadarCopy();
    resetForm();

    await Promise.all([loadCatalogAndEvents(), verifyOwner(true)]);
    window.addEventListener("emorphosis:calendar-reloaded", () => {
      loadCatalogAndEvents();
    });

    // Se dono estiver autenticado e o painel estava aberto (ex: pós-salvamento) ou acabou de salvar
    const toast = sessionStorage.getItem(TOAST_MSG_KEY);
    if (toast) {
      sessionStorage.removeItem(TOAST_MSG_KEY);
      if (panel && ownerVerified) panel.hidden = false;
      setStatus(toast, false);
    } else if (ownerVerified && sessionStorage.getItem(PANEL_STATE_KEY) === "1" && panel) {
      panel.hidden = false;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
