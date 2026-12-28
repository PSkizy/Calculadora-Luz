const PIN_FAMILIAR = "1234"; // 👈 CAMBIA AQUÍ EL PIN DE 4 DÍGITOS PARA EL ACCESO FAMILIAR

/**
 * Calculadora de Recibo de Luz Familiar — Lógica Principal
 * HTML5 + CSS3 + JavaScript puro (sin frameworks ni compiladores)
 */

(function () {
  "use strict";

  const STORAGE_KEY_AUTH = "luz_familiar_pin_auth_v1";
  const STORAGE_KEY_DRAFT = "luz_familiar_borrador_v1";

  const MONTH_NAMES = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre"
  ];

  // Estado de la aplicación
  const state = {
    editingId: null,
    month: 1,
    year: 2026,
    exactDate: "",
    priceKwh: "",
    igv: "",
    alumbrado: "",
    otros: "0",
    notes: "",
    families: [],
    records: [],
    unsubscribeCloud: null,
    initialized: false
  };

  // Referencias al DOM
  const dom = {};

  function cacheDom() {
    // Pantalla PIN
    dom.pinScreen = document.getElementById("pin-screen");
    dom.pinForm = document.getElementById("pin-form");
    dom.pinInputsWrap = document.getElementById("pin-inputs");
    dom.pinDigits = Array.from(document.querySelectorAll(".pin-digit"));
    dom.pinError = document.getElementById("pin-error");

    // App principal
    dom.appShell = document.getElementById("app-shell");
    dom.lockBtn = document.getElementById("lock-btn");
    dom.syncStatusBtn = document.getElementById("sync-status-btn");
    dom.syncStatusText = document.getElementById("sync-status-text");

    // Banner edición
    dom.editingBanner = document.getElementById("editing-banner");
    dom.editingBannerMsg = document.getElementById("editing-banner-msg");
    dom.newRecordBtn = document.getElementById("new-record-btn");

    // Fecha
    dom.selectMonth = document.getElementById("select-month");
    dom.selectYear = document.getElementById("select-year");
    dom.inputDate = document.getElementById("input-date");
    dom.datePreviewBadge = document.getElementById("date-preview-badge");

    // Tarifa y cargos fijos
    dom.inputPriceKwh = document.getElementById("input-price-kwh");
    dom.inputIgv = document.getElementById("input-igv");
    dom.inputAlumbrado = document.getElementById("input-alumbrado");
    dom.inputOtros = document.getElementById("input-otros");
    dom.totalFixedDisplay = document.getElementById("total-fixed-display");
    dom.fixedPerFamilyDisplay = document.getElementById("fixed-per-family-display");
    dom.familyCountLabel = document.getElementById("family-count-label");

    // Familias
    dom.familiesTbody = document.getElementById("families-tbody");
    dom.addFamilyBtn = document.getElementById("add-family-btn");
    dom.carryReadingsBtn = document.getElementById("carry-readings-btn");

    // Resumen
    dom.summaryTotalKwh = document.getElementById("summary-total-kwh");
    dom.summaryTotalEnergy = document.getElementById("summary-total-energy");
    dom.summaryTotalFixed = document.getElementById("summary-total-fixed");
    dom.summaryGrandTotal = document.getElementById("summary-grand-total");
    dom.inputNotes = document.getElementById("input-notes");
    dom.copyWhatsappBtn = document.getElementById("copy-whatsapp-btn");
    dom.saveRecordBtn = document.getElementById("save-record-btn");

    // Historial
    dom.historyList = document.getElementById("history-list");
    dom.historyYearFilter = document.getElementById("history-year-filter");

    // Modal y toasts
    dom.modalBackdrop = document.getElementById("modal-backdrop");
    dom.modalTitle = document.getElementById("modal-title");
    dom.modalBody = document.getElementById("modal-body");
    dom.modalCancelBtn = document.getElementById("modal-cancel-btn");
    dom.modalConfirmBtn = document.getElementById("modal-confirm-btn");
    dom.toastContainer = document.getElementById("toast-container");
  }

  // =========================================================================
  // UTILIDADES DE FORMATO Y FECHA
  // =========================================================================

  function getTodayLocal() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return { year, month, day, iso };
  }

  function parseNum(value) {
    if (value === "" || value === null || value === undefined) return 0;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  function hasNumericValue(value) {
    return value !== "" && value !== null && value !== undefined && Number.isFinite(Number(value));
  }

  function formatSoles(amount) {
    const safe = Number.isFinite(amount) ? amount : 0;
    return `S/ ${safe.toLocaleString("es-PE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  }

  function formatKwh(value) {
    const safe = Number.isFinite(value) ? value : 0;
    return `${safe.toLocaleString("es-PE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })} kWh`;
  }

  function formatDateDisplay(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return "—";
    const [y, m, d] = isoDate.split("-");
    return `${d}/${m}/${y}`;
  }

  function uid() {
    return "fam_" + Math.random().toString(36).slice(2, 9);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function createDefaultFamilies() {
    return [
      { id: uid(), name: "Familia 1 (Piso 1)", prevReading: "", currReading: "", paid: false },
      { id: uid(), name: "Familia 2 (Piso 2)", prevReading: "", currReading: "", paid: false },
      { id: uid(), name: "Familia 3 (Piso 3)", prevReading: "", currReading: "", paid: false }
    ];
  }

  // =========================================================================
  // NOTIFICACIONES TOAST Y MODAL
  // =========================================================================

  function showToast(message, type = "default") {
    const toast = document.createElement("div");
    toast.className = `toast ${type === "success" ? "toast-success" : type === "error" ? "toast-error" : ""}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(6px)";
      toast.style.transition = "opacity 0.2s ease, transform 0.2s ease";
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  let activeModalResolve = null;

  function openModal({ title, body, confirmText = "Confirmar", cancelText = "Cancelar", danger = false, hideCancel = false }) {
    dom.modalTitle.textContent = title;
    dom.modalBody.textContent = body;
    dom.modalConfirmBtn.textContent = confirmText;
    dom.modalConfirmBtn.className = danger ? "btn btn-danger" : "btn btn-primary";
    dom.modalCancelBtn.textContent = cancelText;
    dom.modalCancelBtn.hidden = hideCancel;
    dom.modalBackdrop.hidden = false;
    dom.modalConfirmBtn.focus();

    return new Promise((resolve) => {
      activeModalResolve = resolve;
    });
  }

  function closeModal(result) {
    dom.modalBackdrop.hidden = true;
    if (activeModalResolve) {
      const resolve = activeModalResolve;
      activeModalResolve = null;
      resolve(result);
    }
  }

  // =========================================================================
  // PANTALLA DE ACCESO CON PIN
  // =========================================================================

  function getAuthToken() {
    return `unlocked_${PIN_FAMILIAR}`;
  }

  function isUnlocked() {
    try {
      return localStorage.getItem(STORAGE_KEY_AUTH) === getAuthToken();
    } catch (_) {
      return false;
    }
  }

  function clearPinFields() {
    dom.pinDigits.forEach((input) => {
      input.value = "";
    });
  }

  function getEnteredPin() {
    return dom.pinDigits.map((input) => input.value.trim()).join("");
  }

  function unlockApp() {
    try {
      localStorage.setItem(STORAGE_KEY_AUTH, getAuthToken());
    } catch (_) {
      // Continuar incluso si localStorage está restringido
    }
    dom.pinError.textContent = "";
    dom.pinInputsWrap.classList.remove("has-error", "shake");
    dom.pinScreen.hidden = true;
    dom.appShell.hidden = false;

    if (!state.initialized) {
      initMainApp();
    }
  }

  function lockApp() {
    try {
      localStorage.removeItem(STORAGE_KEY_AUTH);
    } catch (_) {
      // Ignorar
    }
    dom.appShell.hidden = true;
    dom.pinScreen.hidden = false;
    dom.pinError.textContent = "";
    dom.pinInputsWrap.classList.remove("has-error", "shake");
    clearPinFields();
    setTimeout(() => dom.pinDigits[0].focus(), 60);
  }

  function showPinError(msg) {
    dom.pinError.textContent = msg;
    dom.pinInputsWrap.classList.remove("shake");
    // Reiniciar animación shake
    void dom.pinInputsWrap.offsetWidth;
    dom.pinInputsWrap.classList.add("has-error", "shake");
    clearPinFields();
    dom.pinDigits[0].focus();
  }

  function setupPinScreen() {
    dom.pinDigits.forEach((input, idx) => {
      input.addEventListener("input", (e) => {
        const clean = e.target.value.replace(/\D/g, "");
        e.target.value = clean.slice(-1);
        dom.pinError.textContent = "";
        dom.pinInputsWrap.classList.remove("has-error");

        if (e.target.value && idx < dom.pinDigits.length - 1) {
          dom.pinDigits[idx + 1].focus();
        }
      });

      input.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !input.value && idx > 0) {
          dom.pinDigits[idx - 1].value = "";
          dom.pinDigits[idx - 1].focus();
        } else if (e.key === "ArrowLeft" && idx > 0) {
          dom.pinDigits[idx - 1].focus();
        } else if (e.key === "ArrowRight" && idx < dom.pinDigits.length - 1) {
          dom.pinDigits[idx + 1].focus();
        }
      });

      input.addEventListener("paste", (e) => {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData)
          .getData("text")
          .replace(/\D/g, "")
          .slice(0, 4);
        if (!pasted) return;
        pasted.split("").forEach((digit, i) => {
          if (dom.pinDigits[i]) dom.pinDigits[i].value = digit;
        });
        const nextIdx = Math.min(pasted.length, dom.pinDigits.length - 1);
        dom.pinDigits[nextIdx].focus();
      });
    });

    dom.pinForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const entered = getEnteredPin();
      if (entered === PIN_FAMILIAR) {
        unlockApp();
      } else {
        showPinError("PIN incorrecto");
      }
    });

    dom.lockBtn.addEventListener("click", lockApp);
  }

  // =========================================================================
  // CÁLCULOS EN TIEMPO REAL
  // =========================================================================

  function computeTotals() {
    const priceKwh = parseNum(state.priceKwh);
    const igv = parseNum(state.igv);
    const alumbrado = parseNum(state.alumbrado);
    const otros = parseNum(state.otros);

    const totalFixed = igv + alumbrado + otros;
    const count = state.families.length;
    const fixedPerFamily = count > 0 ? totalFixed / count : 0;

    let totalKwh = 0;
    let totalEnergyCost = 0;
    let grandTotal = 0;

    const familyResults = state.families.map((fam) => {
      const hasPrev = hasNumericValue(fam.prevReading);
      const hasCurr = hasNumericValue(fam.currReading);
      const prev = parseNum(fam.prevReading);
      const curr = parseNum(fam.currReading);

      let consumption = 0;
      let invalidReading = false;

      if (hasPrev && hasCurr) {
        if (curr < prev) {
          invalidReading = true;
          consumption = 0;
        } else {
          consumption = Math.round((curr - prev) * 10000) / 10000;
        }
      }

      const energyCost = consumption * priceKwh;
      const totalToPay = energyCost + fixedPerFamily;

      totalKwh += consumption;
      totalEnergyCost += energyCost;
      grandTotal += totalToPay;

      return {
        ...fam,
        consumption,
        energyCost,
        fixedShare: fixedPerFamily,
        totalToPay,
        invalidReading
      };
    });

    return {
      priceKwh,
      igv,
      alumbrado,
      otros,
      totalFixed,
      fixedPerFamily,
      totalKwh,
      totalEnergyCost,
      grandTotal,
      familyResults
    };
  }

  function updateCalculatedUI() {
    const calc = computeTotals();
    const count = state.families.length;

    // Tarifa y cargos fijos
    dom.totalFixedDisplay.textContent = formatSoles(calc.totalFixed);
    dom.fixedPerFamilyDisplay.textContent = formatSoles(calc.fixedPerFamily);
    dom.familyCountLabel.textContent = `(${count} ${count === 1 ? "familia" : "familias"})`;

    // Actualizar solo las celdas calculadas de cada fila (sin perder el foco de escritura)
    calc.familyResults.forEach((fam) => {
      const row = dom.familiesTbody.querySelector(`tr[data-family-id="${fam.id}"]`);
      if (!row) return;

      const kwhCell = row.querySelector('[data-cell="kwh"]');
      const energyCell = row.querySelector('[data-cell="energy"]');
      const fixedCell = row.querySelector('[data-cell="fixed"]');
      const totalChip = row.querySelector('[data-cell="total"]');
      const currInput = row.querySelector('[data-field="currReading"]');

      if (kwhCell) {
        kwhCell.innerHTML = fam.invalidReading
          ? `<span class="cell-kwh">0.00 kWh</span><br><span class="reading-warning">Lectura menor</span>`
          : `<span class="cell-kwh">${formatKwh(fam.consumption)}</span>`;
      }
      if (currInput) {
        currInput.classList.toggle("input-error", fam.invalidReading);
      }
      if (energyCell) energyCell.textContent = formatSoles(fam.energyCost);
      if (fixedCell) fixedCell.textContent = formatSoles(fam.fixedShare);
      if (totalChip) {
        totalChip.textContent = formatSoles(fam.totalToPay);
        totalChip.classList.toggle("has-warning", fam.invalidReading);
      }
    });

    // Resumen general
    dom.summaryTotalKwh.textContent = formatKwh(calc.totalKwh);
    dom.summaryTotalEnergy.textContent = formatSoles(calc.totalEnergyCost);
    dom.summaryTotalFixed.textContent = formatSoles(calc.totalFixed);
    dom.summaryGrandTotal.textContent = formatSoles(calc.grandTotal);

    saveDraftToLocal();
  }

  function updateDatePreview() {
    const monthName = MONTH_NAMES[state.month - 1] || "";
    dom.datePreviewBadge.textContent = `${monthName} ${state.year}`;
  }

  function updateEditingBanner() {
    if (state.editingId) {
      const monthName = MONTH_NAMES[state.month - 1] || "";
      dom.editingBannerMsg.textContent = `Editando recibo guardado de ${monthName} ${state.year}`;
      dom.editingBanner.hidden = false;
      dom.saveRecordBtn.querySelector("span").textContent = "Actualizar recibo";
    } else {
      dom.editingBanner.hidden = true;
      dom.saveRecordBtn.querySelector("span").textContent = "Guardar recibo";
    }
  }

  // =========================================================================
  // RENDERIZADO DE FILAS DE FAMILIAS
  // =========================================================================

  function renderFamilies() {
    dom.familiesTbody.innerHTML = "";

    state.families.forEach((fam, index) => {
      const tr = document.createElement("tr");
      tr.dataset.familyId = fam.id;

      tr.innerHTML = `
        <td class="td-name" data-label="Familia / Piso">
          <input
            type="text"
            class="input-control"
            data-field="name"
            value="${escapeHtml(fam.name)}"
            placeholder="Ej. Familia ${index + 1}"
            aria-label="Nombre de la familia ${index + 1}"
          >
        </td>
        <td data-label="Lectura Anterior (kWh)">
          <input
            type="number"
            class="input-control"
            data-field="prevReading"
            step="0.01"
            min="0"
            inputmode="decimal"
            value="${escapeHtml(fam.prevReading)}"
            placeholder="0.00"
            aria-label="Lectura anterior de ${escapeHtml(fam.name)}"
          >
        </td>
        <td data-label="Lectura Actual (kWh)">
          <input
            type="number"
            class="input-control"
            data-field="currReading"
            step="0.01"
            min="0"
            inputmode="decimal"
            value="${escapeHtml(fam.currReading)}"
            placeholder="0.00"
            aria-label="Lectura actual de ${escapeHtml(fam.name)}"
          >
        </td>
        <td class="cell-calc td-kwh" data-label="Consumo (kWh)" data-cell="kwh">0.00 kWh</td>
        <td class="cell-calc" data-label="Costo por consumo" data-cell="energy">S/ 0.00</td>
        <td class="cell-calc" data-label="Cargos fijos" data-cell="fixed">S/ 0.00</td>
        <td class="cell-total" data-label="Total a pagar">
          <span class="total-chip" data-cell="total">S/ 0.00</span>
        </td>
        <td class="cell-status" data-label="Estado">
          <button
            type="button"
            class="paid-toggle ${fam.paid ? "is-paid" : ""}"
            data-action="toggle-paid"
            aria-pressed="${fam.paid ? "true" : "false"}"
          >
            ${fam.paid ? "✓ Pagado" : "Pendiente"}
          </button>
        </td>
        <td class="cell-action" data-label="Eliminar">
          <button
            type="button"
            class="btn-icon-danger"
            data-action="remove-family"
            title="Eliminar familia"
            aria-label="Eliminar ${escapeHtml(fam.name)}"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 6h18"/>
              <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
              <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
            </svg>
          </button>
        </td>
      `;

      dom.familiesTbody.appendChild(tr);
    });

    updateCalculatedUI();
  }

  function addFamily() {
    const num = state.families.length + 1;
    state.families.push({
      id: uid(),
      name: `Familia ${num} (Piso ${num})`,
      prevReading: "",
      currReading: "",
      paid: false
    });
    renderFamilies();
    const lastInput = dom.familiesTbody.querySelector("tr:last-child input[data-field='name']");
    if (lastInput) lastInput.focus();
  }

  async function removeFamily(familyId) {
    if (state.families.length <= 1) {
      showToast("Debe quedar al menos una familia registrada.", "error");
      return;
    }
    const target = state.families.find((f) => f.id === familyId);
    const confirmed = await openModal({
      title: "Eliminar familia",
      body: `¿Seguro que deseas quitar a "${target ? target.name : "esta familia"}" de este recibo? Los cargos fijos se volverán a dividir entre las familias restantes.`,
      confirmText: "Sí, eliminar",
      danger: true
    });
    if (!confirmed) return;

    state.families = state.families.filter((f) => f.id !== familyId);
    renderFamilies();
    showToast("Familia eliminada del cálculo.");
  }

  function carryOverPreviousReadings() {
    if (!state.records.length) {
      showToast("Aún no hay recibos guardados para traer lecturas.", "error");
      return;
    }

    // Buscar el recibo más reciente distinto al que se edita actualmente (o el más reciente)
    const sourceRecord =
      state.records.find((r) => r.id !== state.editingId) || state.records[0];

    if (!sourceRecord || !Array.isArray(sourceRecord.families) || !sourceRecord.families.length) {
      showToast("El recibo anterior no tiene familias con lecturas.", "error");
      return;
    }

    state.families = sourceRecord.families.map((fam) => ({
      id: uid(),
      name: fam.name || "Familia",
      prevReading: fam.currReading !== undefined && fam.currReading !== "" ? String(fam.currReading) : "",
      currReading: "",
      paid: false
    }));

    if (sourceRecord.priceKwh && !state.priceKwh) {
      state.priceKwh = String(sourceRecord.priceKwh);
      dom.inputPriceKwh.value = state.priceKwh;
    }

    renderFamilies();
    const srcMonth = MONTH_NAMES[(sourceRecord.month || 1) - 1] || "";
    showToast(`Lecturas actuales de ${srcMonth} ${sourceRecord.year} copiadas como anteriores.`, "success");
  }

  // =========================================================================
  // BORRADOR LOCAL AUTOMÁTICO
  // =========================================================================

  function saveDraftToLocal() {
    if (state.editingId) return; // No pisar borrador nuevo al ver un registro del historial
    try {
      const draft = {
        month: state.month,
        year: state.year,
        exactDate: state.exactDate,
        priceKwh: state.priceKwh,
        igv: state.igv,
        alumbrado: state.alumbrado,
        otros: state.otros,
        notes: state.notes,
        families: state.families
      };
      localStorage.setItem(STORAGE_KEY_DRAFT, JSON.stringify(draft));
    } catch (_) {
      // Ignorar errores de cuota
    }
  }

  function loadDraftFromLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_DRAFT);
      if (!raw) return false;
      const draft = JSON.parse(raw);
      if (!draft || !Array.isArray(draft.families) || !draft.families.length) return false;

      state.priceKwh = draft.priceKwh ?? "";
      state.igv = draft.igv ?? "";
      state.alumbrado = draft.alumbrado ?? "";
      state.otros = draft.otros ?? "0";
      state.notes = draft.notes ?? "";
      state.families = draft.families.map((f) => ({
        id: f.id || uid(),
        name: f.name || "Familia",
        prevReading: f.prevReading ?? "",
        currReading: f.currReading ?? "",
        paid: Boolean(f.paid)
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  // =========================================================================
  // GUARDAR, CARGAR, ELIMINAR Y COMPARTIR RECIBOS
  // =========================================================================

  function buildRecordPayload(recordId) {
    const calc = computeTotals();
    const exactDate = state.exactDate || getTodayLocal().iso;
    const dayPart = Number(exactDate.split("-")[2]) || getTodayLocal().day;

    return {
      id: recordId,
      year: Number(state.year),
      month: Number(state.month),
      monthName: MONTH_NAMES[state.month - 1] || "",
      day: dayPart,
      exactDate,
      priceKwh: calc.priceKwh,
      igv: calc.igv,
      alumbrado: calc.alumbrado,
      otros: calc.otros,
      totalFixed: Number(calc.totalFixed.toFixed(2)),
      fixedPerFamily: Number(calc.fixedPerFamily.toFixed(2)),
      totalKwh: Number(calc.totalKwh.toFixed(2)),
      totalEnergyCost: Number(calc.totalEnergyCost.toFixed(2)),
      grandTotal: Number(calc.grandTotal.toFixed(2)),
      notes: state.notes.trim(),
      families: calc.familyResults.map((f) => ({
        id: f.id,
        name: f.name.trim() || "Sin nombre",
        prevReading: f.prevReading,
        currReading: f.currReading,
        consumption: Number(f.consumption.toFixed(2)),
        energyCost: Number(f.energyCost.toFixed(2)),
        fixedShare: Number(f.fixedShare.toFixed(2)),
        totalToPay: Number(f.totalToPay.toFixed(2)),
        paid: Boolean(f.paid)
      }))
    };
  }

  async function handleSaveRecord() {
    const calc = computeTotals();
    const hasInvalid = calc.familyResults.some((f) => f.invalidReading);
    if (hasInvalid) {
      showToast("Revisa las lecturas en rojo: la lectura actual no puede ser menor que la anterior.", "error");
      return;
    }

    const periodId = `${state.year}-${String(state.month).padStart(2, "0")}`;
    const targetId = state.editingId || periodId;

    // Si se crea un recibo nuevo para un mes/año que ya existe, confirmar reemplazo
    if (!state.editingId) {
      const existing = state.records.find((r) => r.id === periodId);
      if (existing) {
        const monthName = MONTH_NAMES[state.month - 1];
        const ok = await openModal({
          title: "Recibo ya existente",
          body: `Ya existe un recibo guardado para ${monthName} ${state.year} (${formatSoles(existing.grandTotal)}).\n\n¿Deseas reemplazarlo con los datos actuales?`,
          confirmText: "Sí, reemplazar",
          danger: false
        });
        if (!ok) return;
      }
    }

    const payload = buildRecordPayload(targetId);

    dom.saveRecordBtn.disabled = true;
    try {
      const result = await window.FirebaseService.saveRecord(payload);
      state.editingId = payload.id;
      updateEditingBanner();

      // Si estamos en modo local, actualizar la lista inmediatamente
      if (!result.syncedToCloud) {
        const filtered = state.records.filter((r) => r.id !== payload.id);
        filtered.push(result.record);
        state.records = sortRecordsDesc(filtered);
        renderHistory();
      }

      showToast(
        result.syncedToCloud
          ? `Recibo de ${payload.monthName} ${payload.year} guardado en la nube.`
          : `Recibo de ${payload.monthName} ${payload.year} guardado en este dispositivo.`,
        "success"
      );
    } catch (err) {
      console.error("Error guardando recibo:", err);
      showToast("No se pudo guardar en la nube. Se conservó una copia local.", "error");
    } finally {
      dom.saveRecordBtn.disabled = false;
    }
  }

  function sortRecordsDesc(records) {
    return [...records].sort((a, b) => {
      if ((b.year || 0) !== (a.year || 0)) return (b.year || 0) - (a.year || 0);
      if ((b.month || 0) !== (a.month || 0)) return (b.month || 0) - (a.month || 0);
      return String(b.exactDate || "").localeCompare(String(a.exactDate || ""));
    });
  }

  function loadRecordIntoForm(record) {
    state.editingId = record.id;
    state.month = Number(record.month) || getTodayLocal().month;
    state.year = Number(record.year) || getTodayLocal().year;
    state.exactDate = record.exactDate || getTodayLocal().iso;
    state.priceKwh = record.priceKwh !== undefined ? String(record.priceKwh) : "";
    state.igv = record.igv !== undefined ? String(record.igv) : "";
    state.alumbrado = record.alumbrado !== undefined ? String(record.alumbrado) : "";
    state.otros = record.otros !== undefined ? String(record.otros) : "0";
    state.notes = record.notes || "";
    state.families = Array.isArray(record.families) && record.families.length
      ? record.families.map((f) => ({
          id: f.id || uid(),
          name: f.name || "Familia",
          prevReading: f.prevReading ?? "",
          currReading: f.currReading ?? "",
          paid: Boolean(f.paid)
        }))
      : createDefaultFamilies();

    syncInputsFromState();
    renderFamilies();
    updateDatePreview();
    updateEditingBanner();
    renderHistory();

    window.scrollTo({ top: 0, behavior: "smooth" });
    showToast(`Recibo de ${MONTH_NAMES[state.month - 1]} ${state.year} cargado.`);
  }

  function resetToNewRecord() {
    const today = getTodayLocal();
    state.editingId = null;
    state.month = today.month;
    state.year = Math.min(2030, Math.max(2024, today.year));
    state.exactDate = today.iso;
    state.igv = "";
    state.alumbrado = "";
    state.otros = "0";
    state.notes = "";
    state.families = state.families.map((f) => ({
      id: uid(),
      name: f.name,
      prevReading: f.currReading !== "" ? String(f.currReading) : "",
      currReading: "",
      paid: false
    }));

    syncInputsFromState();
    renderFamilies();
    updateDatePreview();
    updateEditingBanner();
    renderHistory();
    showToast("Listo para registrar un nuevo recibo.");
  }

  async function handleDeleteRecord(record) {
    const monthName = MONTH_NAMES[(record.month || 1) - 1] || "";
    const confirmed = await openModal({
      title: "Eliminar recibo guardado",
      body: `¿Seguro que deseas eliminar el recibo de ${monthName} ${record.year} (${formatSoles(record.grandTotal)})? Esta acción no se puede deshacer.`,
      confirmText: "Eliminar",
      danger: true
    });
    if (!confirmed) return;

    try {
      const res = await window.FirebaseService.deleteRecord(record.id);
      if (state.editingId === record.id) {
        state.editingId = null;
        updateEditingBanner();
      }
      if (!res.syncedToCloud) {
        state.records = state.records.filter((r) => r.id !== record.id);
        renderHistory();
      }
      showToast(`Recibo de ${monthName} ${record.year} eliminado.`);
    } catch (err) {
      console.error("Error eliminando recibo:", err);
      showToast("Error al eliminar el recibo.", "error");
    }
  }

  function buildWhatsappText(recordLike) {
    const monthName = MONTH_NAMES[(recordLike.month || 1) - 1] || "";
    const lines = [
      `⚡ *RECIBO DE LUZ — ${monthName} ${recordLike.year}*`,
      `📅 Fecha: ${formatDateDisplay(recordLike.exactDate)}`,
      `💡 Tarifa: S/ ${Number(recordLike.priceKwh || 0).toFixed(4)} / kWh`,
      `🧾 Cargos fijos: ${formatSoles(recordLike.totalFixed)} (${formatSoles(recordLike.fixedPerFamily)} c/familia)`,
      "",
      "*Detalle por familia:*"
    ];

    (recordLike.families || []).forEach((f) => {
      const status = f.paid ? " ✅ Pagado" : "";
      lines.push(
        `• ${f.name}: ${Number(f.consumption || 0).toFixed(2)} kWh → *${formatSoles(f.totalToPay)}*${status}`
      );
    });

    lines.push("");
    lines.push(`💰 *TOTAL GENERAL: ${formatSoles(recordLike.grandTotal)}* (${Number(recordLike.totalKwh || 0).toFixed(2)} kWh)`);

    if (recordLike.notes) {
      lines.push(`📝 ${recordLike.notes}`);
    }

    return lines.join("\n");
  }

  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {
      // Usar fallback
    }

    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  async function copyWhatsappSummary(recordLike) {
    const text = buildWhatsappText(recordLike);
    const copied = await copyTextToClipboard(text);
    if (copied) {
      showToast("Resumen copiado. ¡Ya puedes pegarlo en WhatsApp!", "success");
    } else {
      showToast("No se pudo copiar automáticamente.", "error");
    }
  }

  // =========================================================================
  // RENDERIZADO DEL HISTORIAL
  // =========================================================================

  function renderHistory() {
    const selectedYear = dom.historyYearFilter.value;
    const filtered = selectedYear === "all"
      ? state.records
      : state.records.filter((r) => String(r.year) === selectedYear);

    if (!filtered.length) {
      dom.historyList.innerHTML = `
        <div class="history-empty">
          <strong>Aún no hay recibos guardados${selectedYear !== "all" ? ` para ${selectedYear}` : ""}</strong>
          <p>Completa los datos arriba y presiona "Guardar recibo" para llevar el control mes a mes.</p>
        </div>
      `;
      return;
    }

    dom.historyList.innerHTML = "";

    filtered.forEach((rec) => {
      const families = Array.isArray(rec.families) ? rec.families : [];
      const paidCount = families.filter((f) => f.paid).length;
      const allPaid = families.length > 0 && paidCount === families.length;
      const monthName = MONTH_NAMES[(rec.month || 1) - 1] || rec.monthName || "Mes";

      const item = document.createElement("div");
      item.className = `history-item ${state.editingId === rec.id ? "is-active" : ""}`;

      item.innerHTML = `
        <div class="history-info">
          <div class="history-period">
            <span class="history-title">${escapeHtml(monthName)} ${escapeHtml(rec.year)}</span>
            <span class="${allPaid ? "badge-paid" : "badge-pending"}">
              ${paidCount}/${families.length} pagaron
            </span>
          </div>
          <div class="history-meta">
            <span>Fecha: ${escapeHtml(formatDateDisplay(rec.exactDate))}</span>
            <span>•</span>
            <span>${formatKwh(rec.totalKwh)}</span>
            <span>•</span>
            <span>${families.length} ${families.length === 1 ? "familia" : "familias"}</span>
          </div>
        </div>
        <div class="history-right">
          <strong class="history-amount">${formatSoles(rec.grandTotal)}</strong>
          <div class="history-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-history-action="load">Ver / Editar</button>
            <button type="button" class="btn btn-ghost btn-sm" data-history-action="copy" title="Copiar resumen para WhatsApp">Copiar</button>
            <button type="button" class="btn-icon-danger" data-history-action="delete" title="Eliminar recibo" aria-label="Eliminar recibo de ${escapeHtml(monthName)} ${escapeHtml(rec.year)}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 6h18"/>
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </div>
      `;

      item.querySelector('[data-history-action="load"]').addEventListener("click", () => {
        loadRecordIntoForm(rec);
      });
      item.querySelector('[data-history-action="copy"]').addEventListener("click", () => {
        copyWhatsappSummary(rec);
      });
      item.querySelector('[data-history-action="delete"]').addEventListener("click", () => {
        handleDeleteRecord(rec);
      });

      dom.historyList.appendChild(item);
    });
  }

  // =========================================================================
  // SINCRONIZACIÓN DE INPUTS Y EVENTOS
  // =========================================================================

  function syncInputsFromState() {
    dom.selectMonth.value = String(state.month);
    dom.selectYear.value = String(state.year);
    dom.inputDate.value = state.exactDate;
    dom.inputPriceKwh.value = state.priceKwh;
    dom.inputIgv.value = state.igv;
    dom.inputAlumbrado.value = state.alumbrado;
    dom.inputOtros.value = state.otros;
    dom.inputNotes.value = state.notes;
  }

  function updateSyncBadge(mode) {
    if (mode === "cloud") {
      dom.syncStatusBtn.className = "sync-pill sync-cloud";
      dom.syncStatusText.textContent = "Nube sincronizada";
    } else {
      dom.syncStatusBtn.className = "sync-pill sync-local";
      dom.syncStatusText.textContent = "Modo local";
    }
  }

  function bindEvents() {
    // Fecha
    dom.selectMonth.addEventListener("change", (e) => {
      state.month = Number(e.target.value);
      updateDatePreview();
      saveDraftToLocal();
    });

    dom.selectYear.addEventListener("change", (e) => {
      state.year = Number(e.target.value);
      updateDatePreview();
      saveDraftToLocal();
    });

    dom.inputDate.addEventListener("change", (e) => {
      state.exactDate = e.target.value;
      saveDraftToLocal();
    });

    // Tarifa y cargos fijos (cálculo en tiempo real)
    dom.inputPriceKwh.addEventListener("input", (e) => {
      state.priceKwh = e.target.value;
      updateCalculatedUI();
    });

    dom.inputIgv.addEventListener("input", (e) => {
      state.igv = e.target.value;
      updateCalculatedUI();
    });

    dom.inputAlumbrado.addEventListener("input", (e) => {
      state.alumbrado = e.target.value;
      updateCalculatedUI();
    });

    dom.inputOtros.addEventListener("input", (e) => {
      state.otros = e.target.value;
      updateCalculatedUI();
    });

    dom.inputNotes.addEventListener("input", (e) => {
      state.notes = e.target.value;
      saveDraftToLocal();
    });

    // Delegación de eventos en la tabla/tarjetas de familias
    dom.familiesTbody.addEventListener("input", (e) => {
      const input = e.target.closest("input[data-field]");
      if (!input) return;
      const tr = input.closest("tr[data-family-id]");
      if (!tr) return;

      const fam = state.families.find((f) => f.id === tr.dataset.familyId);
      if (!fam) return;

      fam[input.dataset.field] = input.value;
      updateCalculatedUI();
    });

    dom.familiesTbody.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const tr = btn.closest("tr[data-family-id]");
      if (!tr) return;

      const familyId = tr.dataset.familyId;
      if (btn.dataset.action === "remove-family") {
        removeFamily(familyId);
      } else if (btn.dataset.action === "toggle-paid") {
        const fam = state.families.find((f) => f.id === familyId);
        if (!fam) return;
        fam.paid = !fam.paid;
        btn.classList.toggle("is-paid", fam.paid);
        btn.setAttribute("aria-pressed", String(fam.paid));
        btn.textContent = fam.paid ? "✓ Pagado" : "Pendiente";
        saveDraftToLocal();
      }
    });

    // Botones principales
    dom.addFamilyBtn.addEventListener("click", addFamily);
    dom.carryReadingsBtn.addEventListener("click", carryOverPreviousReadings);
    dom.saveRecordBtn.addEventListener("click", handleSaveRecord);
    dom.newRecordBtn.addEventListener("click", resetToNewRecord);

    dom.copyWhatsappBtn.addEventListener("click", () => {
      const payload = buildRecordPayload(state.editingId || "preview");
      copyWhatsappSummary(payload);
    });

    // Filtro de historial
    dom.historyYearFilter.addEventListener("change", renderHistory);

    // Estado de sincronización
    dom.syncStatusBtn.addEventListener("click", () => {
      const status = window.FirebaseService.getStatus();
      openModal({
        title: status.mode === "cloud" ? "Sincronización en la nube activa" : "Guardado en Modo Local",
        body: status.message,
        confirmText: "Entendido",
        hideCancel: true
      });
    });

    // Modal
    dom.modalCancelBtn.addEventListener("click", () => closeModal(false));
    dom.modalConfirmBtn.addEventListener("click", () => closeModal(true));
    dom.modalBackdrop.addEventListener("click", (e) => {
      if (e.target === dom.modalBackdrop) closeModal(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !dom.modalBackdrop.hidden) {
        closeModal(false);
      }
    });
  }

  // =========================================================================
  // INICIALIZACIÓN
  // =========================================================================

  function initMainApp() {
    state.initialized = true;

    const today = getTodayLocal();
    state.month = today.month;
    state.year = Math.min(2030, Math.max(2024, today.year));
    state.exactDate = today.iso;

    const hadDraft = loadDraftFromLocal();
    if (!hadDraft) {
      state.families = createDefaultFamilies();
    }

    syncInputsFromState();
    updateDatePreview();
    updateEditingBanner();
    renderFamilies();
    bindEvents();

    // Iniciar Firebase Firestore (o respaldo local automático)
    const fbStatus = window.FirebaseService.init();
    updateSyncBadge(fbStatus.mode);

    state.unsubscribeCloud = window.FirebaseService.subscribeRecords(
      (records) => {
        state.records = records;
        renderHistory();
      },
      () => {
        updateSyncBadge("local");
        showToast("Sin conexión a Firebase. Mostrando copia local.", "error");
      }
    );
  }

  document.addEventListener("DOMContentLoaded", () => {
    cacheDom();
    setupPinScreen();

    if (isUnlocked()) {
      unlockApp();
    } else {
      dom.pinScreen.hidden = false;
      dom.appShell.hidden = true;
      setTimeout(() => dom.pinDigits[0].focus(), 80);
    }
  });
})();
