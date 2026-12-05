(function (global) {
  "use strict";

  const FZ = (global.FinanZen = global.FinanZen || {});
  const M = FZ.Models;
  const I = FZ.I18n;
  const C = FZ.Calc;
  const S = FZ.Storage;
  const D = I.DateUtils;
  const F = I.FormatUtils;

  const COLOR_SWATCHES = [
    "#007BFF", "#0891B2", "#10B981", "#F97316",
    "#8B5CF6", "#EC4899", "#EF4444", "#EAB308",
    "#6366F1", "#14B8A6", "#F43F5E", "#64748B"
  ];

  function renderColorSwatches(selectedLong, dataAttr) {
    const curHex = M.colorFromLong(selectedLong, "#007BFF").toUpperCase();
    return `
      <div class="color-swatch-row">
        ${COLOR_SWATCHES.map((hex) => {
          const isSel = curHex === hex.toUpperCase();
          return `
            <button type="button" class="color-swatch ${isSel ? "selected" : ""}" style="background:${hex};" ${dataAttr}="${hex}" aria-label="${hex}">
              ${isSel ? M.iconSvg("check", 15, false, true) : ""}
            </button>
          `;
        }).join("")}
      </div>
    `;
  }

  function renderIconPicker(selectedIcon, dataAttr, isPixel) {
    return `
      <div class="icon-picker-grid">
        ${M.ICON_CATALOG_KEYS.map((k) => {
          const isSel = selectedIcon === k;
          return `
            <button type="button" class="icon-pick-btn ${isSel ? "selected" : ""}" ${dataAttr}="${k}" title="${k}" aria-label="${k}">
              ${M.iconSvg(k, 19, isPixel, true)}
            </button>
          `;
        }).join("")}
      </div>
    `;
  }

  function sheetWrap(title, bodyHtml, widthMax) {
    return `
      <div class="modal-backdrop" data-modal-backdrop="1">
        <div class="modal-sheet" style="${widthMax ? `max-width:${widthMax}px;` : ""}" role="dialog" aria-modal="true">
          <div class="modal-handle"></div>
          <div class="section-header" style="margin-bottom:14px;">
            <h3 class="section-title">${M.esc(title)}</h3>
            <button class="icon-btn" data-action="close-modal" aria-label="Close">${M.iconSvg("close", 20, false, true)}</button>
          </div>
          ${bodyHtml}
        </div>
      </div>
    `;
  }

  // ---------- 1. Security PIN Gate & Destructive Confirm Modal ----------
  function showSecurityConfirmModal(opts) {
    const root = document.getElementById("modal-root");
    const state = opts.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const hasPin = Boolean(s.pinHash);

    root.innerHTML = sheetWrap(opts.title || C.localized(lang, "Confirmar acción", "Confirm action"), `
      <div class="stack-col">
        <p class="text-sm" style="margin:0;">${M.esc(opts.message || "")}</p>
        ${hasPin ? `
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Ingresa tu PIN de 4 dígitos para autorizar", "Enter your 4-digit PIN to authorize")}</label>
            <input id="sec-pin-input" class="input mono" type="password" inputmode="numeric" maxlength="4" placeholder="••••" autocomplete="off" />
            <div id="sec-pin-err" class="text-xs" style="color:var(--fz-expense);display:none;">${M.esc(strings.pinIncorrect)}</div>
          </div>
        ` : ""}
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:6px;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="sec-confirm-btn" class="btn ${opts.danger ? "btn-danger" : "btn-primary"}">${M.esc(opts.confirmLabel || strings.confirm)}</button>
        </div>
      </div>
    `, 440);

    const btn = document.getElementById("sec-confirm-btn");
    const pinInput = document.getElementById("sec-pin-input");
    if (pinInput) setTimeout(() => pinInput.focus(), 60);

    btn.onclick = () => {
      if (hasPin) {
        const val = pinInput ? pinInput.value.trim() : "";
        if (!S.verifyPin(val, s)) {
          const err = document.getElementById("sec-pin-err");
          if (err) err.style.display = "block";
          return;
        }
      }
      root.innerHTML = "";
      if (typeof opts.onConfirm === "function") opts.onConfirm();
    };
  }

  // ---------- 2. Quick Movement Sheet (Keypad + Centered Date + Smart Impact) ----------
  function showQuickMovementModal(app, initialType) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;

    let type = initialType || M.MovementType.EXPENSE;
    let amtText = "0";
    let dateKey = D.todayKey();
    let accId = (state.accounts[0] && state.accounts[0].id) || "acc_cash";
    let toAccId = (state.accounts[1] && state.accounts[1].id) || accId;
    let catId = type === M.MovementType.INCOME ? "cat_inc_salary" : "cat_exp_food";
    let desc = "";

    const render = () => {
      const cats = (state.categories || []).filter((c) =>
        type === M.MovementType.INCOME ? c.type === M.MovementType.INCOME : c.type === M.MovementType.EXPENSE
      );
      if (!cats.some((c) => c.id === catId) && cats[0]) catId = cats[0].id;
      const acc = state.accounts.find((a) => a.id === accId) || state.accounts[0];
      const curCode = F.effectiveCurrencyCode(acc && acc.currencyCode, s);
      const curOpt = F.currencyOption(curCode);

      root.innerHTML = sheetWrap(strings.quickRegisterTitle, `
        <div class="stack-col" style="gap:12px;">
          <div class="segmented">
            <button type="button" class="${type === M.MovementType.EXPENSE ? "active" : ""}" data-q-type="EXPENSE">${M.esc(strings.movTypes.EXPENSE)}</button>
            <button type="button" class="${type === M.MovementType.INCOME ? "active" : ""}" data-q-type="INCOME">${M.esc(strings.movTypes.INCOME)}</button>
            <button type="button" class="${type === M.MovementType.TRANSFER ? "active" : ""}" data-q-type="TRANSFER">${M.esc(strings.movTypes.TRANSFER)}</button>
          </div>

          <div class="card-tonal" style="text-align:center;padding:12px;border-radius:18px;">
            <div class="text-xs muted">${M.esc(curCode)}</div>
            <div class="mono" style="font-size:32px;font-weight:800;letter-spacing:-0.02em;">
              ${M.esc(curOpt.defaultSymbol)}${M.esc(amtText)}
            </div>
          </div>

          <!-- Centered Date Button -->
          <div style="display:flex;justify-content:center;">
            <label class="chip" style="justify-content:center;min-width:190px;cursor:pointer;position:relative;">
              ${M.iconSvg("calendar", 16, isPixel, true)}
              <span>${D.formatDate(dateKey, s.dateFormat)}</span>
              <input id="qm-date-input" type="date" value="${D.toIsoDate(dateKey)}" style="position:absolute;inset:0;opacity:0;cursor:pointer;" />
            </label>
          </div>

          <div class="chip-row">
            ${(state.accounts || []).map((a) => `
              <button type="button" class="chip ${a.id === accId ? "selected" : ""}" data-q-acc="${M.esc(a.id)}">${M.esc(I.accountDisplayName(a, lang))}</button>
            `).join("")}
          </div>

          ${type === M.MovementType.TRANSFER ? `
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Cuenta destino", "Destination account")}</label>
              <div class="chip-row">
                ${(state.accounts || []).filter((a) => a.id !== accId).map((a) => `
                  <button type="button" class="chip ${a.id === toAccId ? "selected" : ""}" data-q-toacc="${M.esc(a.id)}">${M.esc(I.accountDisplayName(a, lang))}</button>
                `).join("")}
              </div>
            </div>
          ` : `
            <div class="chip-row">
              ${cats.map((c) => `
                <button type="button" class="chip ${c.id === catId ? "selected" : ""}" data-q-cat="${M.esc(c.id)}">
                  ${M.iconSvg(c.iconKey, 15, isPixel, true)} ${M.esc(I.categoryDisplayName(c, lang))}
                </button>
              `).join("")}
            </div>
          `}

          <input id="qm-desc-input" class="input" type="text" value="${M.esc(desc)}" placeholder="${C.localized(lang, "Descripción opcional...", "Optional description...")}" />

          <div class="keypad-grid">
            ${["1","2","3","4","5","6","7","8","9",".","0","DEL"].map((k) => `
              <button type="button" class="keypad-key" data-q-key="${k}">${k === "DEL" ? M.iconSvg("backspace", 20, isPixel, true) : k}</button>
            `).join("")}
          </div>

          <div style="display:flex;gap:10px;">
            <button type="button" id="qm-more-btn" class="btn btn-outlined" style="flex:1;">${M.esc(strings.moreOptionsBtn)}</button>
            <button type="button" id="qm-save-btn" class="btn btn-primary" style="flex:1.4;">${M.esc(strings.save)}</button>
          </div>
        </div>
      `, 470);

      root.querySelectorAll("[data-q-type]").forEach((el) => {
        el.onclick = () => { type = el.dataset.qType; render(); };
      });
      root.querySelectorAll("[data-q-acc]").forEach((el) => {
        el.onclick = () => {
          accId = el.dataset.qAcc;
          if (toAccId === accId) {
            const alt = state.accounts.find((a) => a.id !== accId);
            if (alt) toAccId = alt.id;
          }
          render();
        };
      });
      root.querySelectorAll("[data-q-toacc]").forEach((el) => {
        el.onclick = () => { toAccId = el.dataset.qToacc; render(); };
      });
      root.querySelectorAll("[data-q-cat]").forEach((el) => {
        el.onclick = () => { catId = el.dataset.qCat; render(); };
      });
      document.getElementById("qm-date-input").onchange = (e) => {
        dateKey = D.fromIsoDate(e.target.value);
        render();
      };
      document.getElementById("qm-desc-input").oninput = (e) => { desc = e.target.value; };
      root.querySelectorAll("[data-q-key]").forEach((el) => {
        el.onclick = () => {
          const k = el.dataset.qKey;
          if (k === "DEL") amtText = amtText.length > 1 ? amtText.slice(0, -1) : "0";
          else if (k === ".") { if (!amtText.includes(".")) amtText += "."; }
          else { amtText = amtText === "0" ? k : (amtText.length < 10 ? amtText + k : amtText); }
          render();
        };
      });
      document.getElementById("qm-more-btn").onclick = () => {
        const num = parseFloat(amtText) || 0;
        showMovementEditorModal(app, null, {
          type, amount: num || "", dateKey, accountId: accId, toAccountId: toAccId, categoryId: catId, description: desc
        });
      };
      document.getElementById("qm-save-btn").onclick = () => {
        const amt = parseFloat(amtText);
        if (!amt || amt <= 0) {
          app.toast(C.localized(lang, "Ingresa un monto mayor a 0", "Enter an amount above 0"));
          return;
        }
        if (type === M.MovementType.TRANSFER && (!toAccId || toAccId === accId)) {
          app.toast(C.localized(lang, "Elige una cuenta destino diferente", "Choose a different destination account"));
          return;
        }
        const curAcc = state.accounts.find((a) => a.id === accId);
        const movCur = F.effectiveCurrencyCode(curAcc && curAcc.currencyCode, s);
        const dstAcc = type === M.MovementType.TRANSFER ? state.accounts.find((a) => a.id === toAccId) : null;
        const dstCur = dstAcc ? F.effectiveCurrencyCode(dstAcc.currencyCode, s) : movCur;
        const convertedDest = type === M.MovementType.TRANSFER && dstCur !== movCur
          ? C.convertAmount(amt, movCur, dstCur, s)
          : null;

        const payload = {
          id: "mov_" + M.uuid(),
          type,
          amount: F.round2(amt),
          currencyCode: F.isForeignCurrency(movCur, s) ? movCur : null,
          fxRateToPrimary: F.isForeignCurrency(movCur, s) ? C.computeConversionRate(movCur, s.currencyCode, s) : null,
          convertedToAmount: convertedDest,
          categoryId: type === M.MovementType.TRANSFER ? "cat_exp_savings" : catId,
          subcategory: "",
          accountId: accId,
          toAccountId: type === M.MovementType.TRANSFER ? toAccId : null,
          nature: (state.categories.find((c) => c.id === catId) || {}).defaultNature || M.ExpenseNature.NECESSARY,
          paymentMethod: curAcc && curAcc.type === M.AccountType.CREDIT_CARD
            ? M.PaymentMethod.CREDIT_CARD
            : (type === M.MovementType.TRANSFER ? M.PaymentMethod.TRANSFER : M.PaymentMethod.CASH),
          dateKey,
          description: desc.trim(),
          note: "",
          tags: [],
          isRecurringInstance: false,
          recurringRuleId: null,
          createdAtMillis: Date.now()
        };

        const commitSave = () => {
          root.innerHTML = "";
          app.saveMovement(payload, null);
        };

        if (type === M.MovementType.EXPENSE || type === M.MovementType.TRANSFER) {
          const chk = C.checkSpendAvailability(accId, amt, movCur, null, state);
          if (!chk.ok) {
            showOverdraftModal(app, chk, commitSave);
            return;
          }
        }
        commitSave();
      };
    };

    render();
  }

  function showOverdraftModal(app, chk, onProceed) {
    const root = document.getElementById("modal-root");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    root.innerHTML = sheetWrap(C.localized(lang, "Saldo insuficiente en cuenta", "Insufficient account balance"), `
      <div class="stack-col">
        <p class="text-sm" style="margin:0;">
          ${C.localized(
            lang,
            `El disponible en ${I.accountDisplayName(chk.account, lang)} es ${F.formatMoneyInCurrency(chk.availableNative, chk.currencyCode, s)} y faltan ${F.formatMoneyInCurrency(chk.shortfallNative, chk.currencyCode, s)}.`,
            `Available balance in ${I.accountDisplayName(chk.account, lang)} is ${F.formatMoneyInCurrency(chk.availableNative, chk.currencyCode, s)}; shortfall is ${F.formatMoneyInCurrency(chk.shortfallNative, chk.currencyCode, s)}.`
          )}
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="ov-create-debt" class="btn btn-tonal">${C.localized(lang, "Crear deuda en uso", "Create in-use debt")}</button>
          <button id="ov-force-save" class="btn btn-danger">${C.localized(lang, "Guardar de todos modos", "Save anyway")}</button>
        </div>
      </div>
    `, 470);
    document.getElementById("ov-force-save").onclick = onProceed;
    document.getElementById("ov-create-debt").onclick = () => {
      root.innerHTML = "";
      showDebtModal(app, null, {
        kind: M.DebtKind.OWED_BY_ME,
        title: C.localized(lang, "Respaldo de cuenta", "Account overdraft coverage"),
        totalAmount: chk.shortfallNative,
        remainingAmount: chk.shortfallNative,
        currencyCode: chk.currencyCode,
        isInUse: true,
        accountId: chk.account ? chk.account.id : null
      });
    };
  }

  // ---------- 3. Full Movement Editor Sheet (Split + Subcategory + Notes + Cross-Currency Transfer + Recurring + Rebalance) ----------
  function showMovementEditorModal(app, existingMov, seed) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const isEdit = Boolean(existingMov);

    const draft = Object.assign({
      type: M.MovementType.EXPENSE,
      amount: "",
      currencyCode: s.currencyCode,
      fxRateToPrimary: "",
      convertedToAmount: "",
      categoryId: "cat_exp_food",
      subcategory: "",
      accountId: (state.accounts[0] && state.accounts[0].id) || "acc_cash",
      toAccountId: (state.accounts[1] && state.accounts[1].id) || ((state.accounts[0] && state.accounts[0].id) || "acc_bank"),
      nature: M.ExpenseNature.NECESSARY,
      paymentMethod: M.PaymentMethod.CASH,
      dateKey: D.todayKey(),
      description: "",
      note: "",
      tags: []
    }, existingMov || {}, seed || {});

    if (!draft.currencyCode) {
      const a = state.accounts.find((x) => x.id === draft.accountId);
      draft.currencyCode = F.effectiveCurrencyCode(a && a.currencyCode, s);
    }

    let splitMode = false;
    let splitLines = [
      { categoryId: draft.categoryId, amount: "" },
      { categoryId: "cat_exp_other", amount: "" }
    ];
    let repeatAuto = false;
    let recFrequency = M.RecurringFrequency.MONTHLY;
    let recAnchorDay = D.dayOf(draft.dateKey);

    const render = () => {
      const cats = (state.categories || []).filter((c) =>
        draft.type === M.MovementType.INCOME ? c.type === M.MovementType.INCOME : c.type === M.MovementType.EXPENSE
      );
      if (!cats.some((c) => c.id === draft.categoryId) && cats[0]) draft.categoryId = cats[0].id;
      if (draft.type === M.MovementType.TRANSFER && draft.toAccountId === draft.accountId) {
        const alt = (state.accounts || []).find((a) => a.id !== draft.accountId);
        if (alt) draft.toAccountId = alt.id;
      }

      const foreign = F.isForeignCurrency(draft.currencyCode, s);
      const effRate = Number(draft.fxRateToPrimary) > 0
        ? Number(draft.fxRateToPrimary)
        : C.computeConversionRate(draft.currencyCode, s.currencyCode, s);
      const numAmt = parseFloat(draft.amount) || 0;
      const primaryAmt = foreign ? F.round2(numAmt * effRate) : numAmt;

      const toAcc = draft.type === M.MovementType.TRANSFER
        ? (state.accounts || []).find((x) => x.id === draft.toAccountId)
        : null;
      const toCur = toAcc ? F.effectiveCurrencyCode(toAcc.currencyCode, s) : draft.currencyCode;
      const crossCurrencyTransfer = draft.type === M.MovementType.TRANSFER && toAcc && toCur !== draft.currencyCode;
      const autoDestAmt = crossCurrencyTransfer && numAmt > 0
        ? C.convertAmount(numAmt, draft.currencyCode, toCur, s)
        : "";

      let impactHtml = "";
      if (draft.type === M.MovementType.EXPENSE && !splitMode && numAmt > 0) {
        const imp = C.computeBudgetImpact(D.monthKeyFromDateKey(draft.dateKey), draft.categoryId, primaryAmt, existingMov ? existingMov.id : null, state);
        if (imp.hasCategoryBudget) {
          const over = imp.catExceededBy > 0;
          impactHtml = `
            <div class="card-tonal" style="padding:10px 12px;border-radius:14px;border:1px solid ${over ? "var(--fz-expense)" : "var(--fz-outline-soft)"};">
              <div class="text-xs" style="display:flex;justify-content:space-between;">
                <span>${C.localized(lang, "Impacto en presupuesto", "Budget impact")}</span>
                <strong class="mono">${imp.catPctAfter.toFixed(0)}% (${F.formatMoney(imp.catSpentAfter, s)} / ${F.formatMoney(imp.catLimit, s)})</strong>
              </div>
              ${over && imp.canRebalance ? `
                <button type="button" id="me-rebalance-btn" class="btn btn-tonal btn-sm" style="margin-top:8px;">
                  ${C.localized(lang, `Rebalancear ${F.formatMoney(imp.rebalance.transferAmount, s)} desde ${imp.rebalance.donorCategoryName}`, `Rebalance ${F.formatMoney(imp.rebalance.transferAmount, s)} from ${imp.rebalance.donorCategoryName}`)}
                </button>
              ` : ""}
            </div>
          `;
        }
      }

      root.innerHTML = sheetWrap(isEdit ? strings.editMovementTitle : strings.newMovementTitle, `
        <div class="stack-col" style="gap:12px;">
          <div class="segmented">
            <button type="button" class="${draft.type === "EXPENSE" ? "active" : ""}" data-me-type="EXPENSE">${M.esc(strings.movTypes.EXPENSE)}</button>
            <button type="button" class="${draft.type === "INCOME" ? "active" : ""}" data-me-type="INCOME">${M.esc(strings.movTypes.INCOME)}</button>
            <button type="button" class="${draft.type === "TRANSFER" ? "active" : ""}" data-me-type="TRANSFER">${M.esc(strings.movTypes.TRANSFER)}</button>
          </div>

          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Monto", "Amount")}</label>
              <input id="me-amt" class="input mono" type="number" step="0.01" min="0" value="${M.esc(draft.amount)}" placeholder="0.00" />
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Divisa", "Currency")}</label>
              <select id="me-cur" class="select">
                ${M.CURRENCIES.map((c) => `<option value="${c.code}" ${draft.currencyCode === c.code ? "selected" : ""}>${c.code} (${c.defaultSymbol})</option>`).join("")}
              </select>
            </div>
          </div>

          ${foreign ? `
            <div class="grid-2 card-tonal" style="padding:10px 12px;border-radius:14px;">
              <div class="field-group">
                <label class="field-label">1 ${M.esc(draft.currencyCode)} → ${M.esc(s.currencyCode)}</label>
                <input id="me-fx" class="input mono" type="number" step="0.0001" value="${M.esc(draft.fxRateToPrimary || effRate.toFixed(4))}" />
              </div>
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Equivalente", "Equivalent")}</label>
                <div class="mono" style="padding-top:10px;font-weight:700;">≈ ${F.formatMoney(primaryAmt, s)}</div>
              </div>
            </div>
          ` : ""}

          ${crossCurrencyTransfer ? `
            <div class="field-group card-tonal" style="padding:10px 12px;border-radius:14px;">
              <label class="field-label">${M.esc(strings.destAmountLabel)} (${M.esc(toCur)})</label>
              <input id="me-dest-amt" class="input mono" type="number" step="0.01" value="${M.esc(draft.convertedToAmount || autoDestAmt)}" placeholder="${autoDestAmt || "0.00"}" />
            </div>
          ` : ""}

          <div style="display:flex;justify-content:center;">
            <label class="chip" style="justify-content:center;min-width:200px;cursor:pointer;position:relative;">
              ${M.iconSvg("calendar", 16, isPixel, true)}
              <span>${D.formatDate(draft.dateKey, s.dateFormat)}</span>
              <input id="me-date" type="date" value="${D.toIsoDate(draft.dateKey)}" style="position:absolute;inset:0;opacity:0;cursor:pointer;" />
            </label>
          </div>

          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${draft.type === "TRANSFER" ? C.localized(lang, "Cuenta origen", "From account") : C.localized(lang, "Cuenta", "Account")}</label>
              <select id="me-acc" class="select">
                ${(state.accounts || []).map((a) => `<option value="${M.esc(a.id)}" ${draft.accountId === a.id ? "selected" : ""}>${M.esc(I.accountDisplayName(a, lang))}</option>`).join("")}
              </select>
            </div>
            ${draft.type === "TRANSFER" ? `
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Cuenta destino", "To account")}</label>
                <select id="me-toacc" class="select">
                  ${(state.accounts || []).filter((a) => a.id !== draft.accountId).map((a) => `<option value="${M.esc(a.id)}" ${draft.toAccountId === a.id ? "selected" : ""}>${M.esc(I.accountDisplayName(a, lang))}</option>`).join("")}
                </select>
              </div>
            ` : `
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Categoría", "Category")}</label>
                <select id="me-cat" class="select" ${splitMode ? "disabled" : ""}>
                  ${cats.map((c) => `<option value="${M.esc(c.id)}" ${draft.categoryId === c.id ? "selected" : ""}>${M.esc(I.categoryDisplayName(c, lang))}</option>`).join("")}
                </select>
              </div>
            `}
          </div>

          ${draft.type !== "TRANSFER" ? `
            <div class="field-group">
              <label class="field-label">${M.esc(strings.subcategoryLabel)}</label>
              <input id="me-subcat" class="input" type="text" value="${M.esc(draft.subcategory || "")}" placeholder="${C.localized(lang, "Ej: Frutas, Uber, Farmacia...", "e.g. Groceries, Uber, Pharmacy...")}" />
            </div>
          ` : ""}

          ${!isEdit && draft.type === "EXPENSE" ? `
            <div class="switch-row">
              <strong>${M.esc(strings.splitModeToggle)}</strong>
              <button type="button" id="me-split-toggle" class="toggle-switch ${splitMode ? "on" : ""}"></button>
            </div>
          ` : ""}

          ${splitMode ? `
            <div class="card-tonal stack-col" style="padding:12px;border-radius:16px;gap:8px;">
              ${splitLines.map((ln, idx) => `
                <div style="display:flex;gap:8px;align-items:center;">
                  <select class="select" data-split-cat="${idx}" style="flex:1.4;">
                    ${cats.map((c) => `<option value="${M.esc(c.id)}" ${ln.categoryId === c.id ? "selected" : ""}>${M.esc(I.categoryDisplayName(c, lang))}</option>`).join("")}
                  </select>
                  <input class="input mono" data-split-amt="${idx}" type="number" step="0.01" value="${M.esc(ln.amount)}" placeholder="0.00" style="flex:1;" />
                </div>
              `).join("")}
              <button type="button" id="me-add-split" class="btn btn-text btn-sm">+ ${C.localized(lang, "Añadir línea", "Add line")}</button>
            </div>
          ` : ""}

          ${draft.type === "EXPENSE" ? `
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Naturaleza del gasto", "Expense nature")}</label>
              <div class="chip-wrap">
                ${["NECESSARY", "UNNECESSARY", "SAVINGS_INVESTMENT"].map((n) => `
                  <button type="button" class="chip ${draft.nature === n ? "selected" : ""}" data-me-nat="${n}">${M.esc(strings.naturesShort[n])}</button>
                `).join("")}
              </div>
            </div>
          ` : ""}

          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Método de pago", "Payment method")}</label>
            <select id="me-pm" class="select">
              ${Object.keys(M.PaymentMethod).map((pm) => `<option value="${pm}" ${draft.paymentMethod === pm ? "selected" : ""}>${M.esc(strings.paymentMethods[pm] || pm)}</option>`).join("")}
            </select>
          </div>

          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Descripción", "Description")}</label>
            <input id="me-desc" class="input" type="text" value="${M.esc(draft.description || "")}" placeholder="${C.localized(lang, "Ej: Supermercado", "e.g. Groceries")}" />
          </div>

          <div class="field-group">
            <label class="field-label">${M.esc(strings.notesLabel)}</label>
            <textarea id="me-note" class="textarea" style="min-height:62px;" placeholder="${C.localized(lang, "Detalles o comentarios adicionales...", "Extra notes or details...")}">${M.esc(draft.note || "")}</textarea>
          </div>

          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Etiquetas", "Tags")}</label>
            <div class="chip-wrap">
              ${(s.customTags || []).map((tg) => `
                <button type="button" class="chip ${(draft.tags || []).includes(tg) ? "selected" : ""}" data-me-tag="${M.esc(tg)}">#${M.esc(tg)}</button>
              `).join("")}
            </div>
          </div>

          ${!isEdit && !splitMode ? `
            <div class="card-tonal stack-col" style="padding:10px 12px;border-radius:14px;gap:8px;">
              <div class="switch-row" style="padding:0;">
                <strong>${M.esc(strings.repeatAutoLabel)}</strong>
                <button type="button" id="me-repeat-toggle" class="toggle-switch ${repeatAuto ? "on" : ""}"></button>
              </div>
              ${repeatAuto ? `
                <div class="grid-2">
                  <div class="field-group">
                    <label class="field-label">${C.localized(lang, "Frecuencia", "Frequency")}</label>
                    <select id="me-rec-freq" class="select">
                      ${Object.keys(M.RecurringFrequency).map((fq) => `<option value="${fq}" ${recFrequency === fq ? "selected" : ""}>${M.esc(strings.frequencies[fq])}</option>`).join("")}
                    </select>
                  </div>
                  <div class="field-group">
                    <label class="field-label">${M.esc(strings.anchorDayLabel)}</label>
                    <input id="me-rec-anchor" class="input mono" type="number" min="1" max="31" value="${recAnchorDay}" />
                  </div>
                </div>
              ` : ""}
            </div>
          ` : ""}

          ${impactHtml}

          <div style="display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;">
            ${isEdit ? `<button type="button" id="me-delete-btn" class="btn btn-danger-soft">${M.iconSvg("delete", 17, isPixel, true)} ${M.esc(strings.delete)}</button>` : "<span></span>"}
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
              <button type="button" id="me-save-btn" class="btn btn-primary">${M.esc(isEdit ? strings.updateMovementBtn : strings.saveMovementBtn)}</button>
            </div>
          </div>
        </div>
      `, 560);

      root.querySelectorAll("[data-me-type]").forEach((el) => { el.onclick = () => { draft.type = el.dataset.meType; render(); }; });
      document.getElementById("me-amt").oninput = (e) => { draft.amount = e.target.value; };
      document.getElementById("me-cur").onchange = (e) => { draft.currencyCode = e.target.value; draft.fxRateToPrimary = ""; render(); };
      const fxIn = document.getElementById("me-fx");
      if (fxIn) fxIn.oninput = (e) => { draft.fxRateToPrimary = e.target.value; };
      const destIn = document.getElementById("me-dest-amt");
      if (destIn) destIn.oninput = (e) => { draft.convertedToAmount = e.target.value; };
      document.getElementById("me-date").onchange = (e) => {
        draft.dateKey = D.fromIsoDate(e.target.value);
        recAnchorDay = D.dayOf(draft.dateKey);
        render();
      };
      document.getElementById("me-acc").onchange = (e) => { draft.accountId = e.target.value; render(); };
      const toAccEl = document.getElementById("me-toacc");
      if (toAccEl) toAccEl.onchange = (e) => { draft.toAccountId = e.target.value; draft.convertedToAmount = ""; render(); };
      const catEl = document.getElementById("me-cat");
      if (catEl) catEl.onchange = (e) => { draft.categoryId = e.target.value; render(); };
      const subEl = document.getElementById("me-subcat");
      if (subEl) subEl.oninput = (e) => { draft.subcategory = e.target.value; };
      document.getElementById("me-pm").onchange = (e) => { draft.paymentMethod = e.target.value; };
      document.getElementById("me-desc").oninput = (e) => { draft.description = e.target.value; };
      document.getElementById("me-note").oninput = (e) => { draft.note = e.target.value; };
      root.querySelectorAll("[data-me-nat]").forEach((el) => { el.onclick = () => { draft.nature = el.dataset.meNat; render(); }; });
      root.querySelectorAll("[data-me-tag]").forEach((el) => {
        el.onclick = () => {
          const tg = el.dataset.meTag;
          draft.tags = (draft.tags || []).includes(tg) ? draft.tags.filter((x) => x !== tg) : [...(draft.tags || []), tg];
          render();
        };
      });
      const splitBtn = document.getElementById("me-split-toggle");
      if (splitBtn) splitBtn.onclick = () => { splitMode = !splitMode; if (splitMode) repeatAuto = false; render(); };
      root.querySelectorAll("[data-split-cat]").forEach((el) => {
        el.onchange = () => { splitLines[Number(el.dataset.splitCat)].categoryId = el.value; };
      });
      root.querySelectorAll("[data-split-amt]").forEach((el) => {
        el.oninput = () => { splitLines[Number(el.dataset.splitAmt)].amount = el.value; };
      });
      const addSplit = document.getElementById("me-add-split");
      if (addSplit) addSplit.onclick = () => { splitLines.push({ categoryId: draft.categoryId, amount: "" }); render(); };

      const repBtn = document.getElementById("me-repeat-toggle");
      if (repBtn) repBtn.onclick = () => { repeatAuto = !repeatAuto; render(); };
      const freqSel = document.getElementById("me-rec-freq");
      if (freqSel) freqSel.onchange = (e) => { recFrequency = e.target.value; };
      const anchIn = document.getElementById("me-rec-anchor");
      if (anchIn) anchIn.oninput = (e) => { recAnchorDay = Math.min(31, Math.max(1, parseInt(e.target.value, 10) || 1)); };

      const rebBtn = document.getElementById("me-rebalance-btn");
      if (rebBtn) {
        rebBtn.onclick = () => {
          const imp = C.computeBudgetImpact(D.monthKeyFromDateKey(draft.dateKey), draft.categoryId, primaryAmt, existingMov ? existingMov.id : null, state);
          if (imp.rebalance) {
            app.applyBudgetRebalance(imp.rebalance);
            render();
          }
        };
      }

      const delBtn = document.getElementById("me-delete-btn");
      if (delBtn) {
        delBtn.onclick = () => {
          showSecurityConfirmModal({
            state,
            danger: true,
            title: C.localized(lang, "Eliminar movimiento", "Delete transaction"),
            message: C.localized(lang, "¿Deseas eliminar este movimiento de forma permanente?", "Do you want to permanently delete this transaction?"),
            confirmLabel: strings.delete,
            onConfirm: () => app.deleteMovements([existingMov.id])
          });
        };
      }

      document.getElementById("me-save-btn").onclick = () => {
        const amt = parseFloat(draft.amount);
        const curRate = F.isForeignCurrency(draft.currencyCode, s) ? (parseFloat(draft.fxRateToPrimary) || effRate) : null;
        if (splitMode) {
          const validLines = splitLines.filter((l) => (parseFloat(l.amount) || 0) > 0);
          const sumLines = F.round2(validLines.reduce((a, l) => a + (parseFloat(l.amount) || 0), 0));
          if (!validLines.length || (amt > 0 && Math.abs(sumLines - amt) > 0.05)) {
            app.toast(C.localized(lang, "Las líneas divididas deben sumar el total.", "Split lines must equal total amount."));
            return;
          }
          const items = validLines.map((l) => ({
            id: "mov_" + M.uuid(),
            type: M.MovementType.EXPENSE,
            amount: F.round2(parseFloat(l.amount)),
            currencyCode: F.isForeignCurrency(draft.currencyCode, s) ? draft.currencyCode : null,
            fxRateToPrimary: curRate,
            convertedToAmount: null,
            categoryId: l.categoryId,
            subcategory: (draft.subcategory || "").trim(),
            accountId: draft.accountId,
            toAccountId: null,
            nature: draft.nature,
            paymentMethod: draft.paymentMethod,
            dateKey: draft.dateKey,
            description: (draft.description || "").trim(),
            note: (draft.note || "").trim(),
            tags: draft.tags || [],
            isRecurringInstance: false,
            recurringRuleId: null,
            createdAtMillis: Date.now()
          }));
          root.innerHTML = "";
          app.saveSplitMovements(items);
          return;
        }

        if (!amt || amt <= 0) {
          app.toast(C.localized(lang, "Ingresa un monto válido", "Enter a valid amount"));
          return;
        }
        if (draft.type === M.MovementType.TRANSFER && (!draft.toAccountId || draft.toAccountId === draft.accountId)) {
          app.toast(C.localized(lang, "Elige una cuenta destino diferente", "Choose a different destination account"));
          return;
        }

        let ruleObj = null;
        let ruleId = existingMov ? existingMov.recurringRuleId : null;
        let isRecInst = existingMov ? existingMov.isRecurringInstance : false;
        if (!isEdit && repeatAuto) {
          ruleId = "rule_" + M.uuid();
          isRecInst = true;
          const catObj = (state.categories || []).find((c) => c.id === draft.categoryId);
          ruleObj = {
            id: ruleId,
            title: (draft.description || "").trim() || (catObj ? I.categoryDisplayName(catObj, lang) : strings.movTypes[draft.type]),
            type: draft.type,
            amount: F.round2(amt),
            currencyCode: F.isForeignCurrency(draft.currencyCode, s) ? draft.currencyCode : null,
            categoryId: draft.type === M.MovementType.TRANSFER ? "cat_exp_savings" : draft.categoryId,
            subcategory: (draft.subcategory || "").trim(),
            accountId: draft.accountId,
            toAccountId: draft.type === M.MovementType.TRANSFER ? draft.toAccountId : null,
            nature: draft.nature,
            paymentMethod: draft.paymentMethod,
            frequency: recFrequency,
            anchorDayOfMonth: recAnchorDay,
            nextDueDateKey: D.nextRecurringDueKey(draft.dateKey, recFrequency, recAnchorDay),
            lastGeneratedDateKey: draft.dateKey,
            active: true,
            tags: Array.isArray(draft.tags) && draft.tags.length ? draft.tags.slice() : ["Fijo"],
            note: (draft.note || "").trim()
          };
        }

        const parsedDest = crossCurrencyTransfer ? parseFloat(draft.convertedToAmount) : null;
        const item = {
          id: existingMov ? existingMov.id : "mov_" + M.uuid(),
          type: draft.type,
          amount: F.round2(amt),
          currencyCode: F.isForeignCurrency(draft.currencyCode, s) ? draft.currencyCode : null,
          fxRateToPrimary: curRate,
          convertedToAmount: crossCurrencyTransfer && parsedDest > 0 ? F.round2(parsedDest) : (crossCurrencyTransfer ? autoDestAmt : null),
          categoryId: draft.type === M.MovementType.TRANSFER ? "cat_exp_savings" : draft.categoryId,
          subcategory: draft.type === M.MovementType.TRANSFER ? "" : (draft.subcategory || "").trim(),
          accountId: draft.accountId,
          toAccountId: draft.type === M.MovementType.TRANSFER ? draft.toAccountId : null,
          nature: draft.nature,
          paymentMethod: draft.paymentMethod,
          dateKey: draft.dateKey,
          description: (draft.description || "").trim(),
          note: (draft.note || "").trim(),
          tags: draft.tags || [],
          isRecurringInstance: isRecInst,
          recurringRuleId: ruleId,
          createdAtMillis: existingMov ? existingMov.createdAtMillis : Date.now()
        };

        const proceed = () => {
          root.innerHTML = "";
          if (ruleObj) app.saveRecurringRule(ruleObj);
          app.saveMovement(item, existingMov ? existingMov.id : null);
        };

        if (draft.type === M.MovementType.EXPENSE || draft.type === M.MovementType.TRANSFER) {
          const chk = C.checkSpendAvailability(draft.accountId, amt, draft.currencyCode, existingMov ? existingMov.id : null, state);
          if (!chk.ok) {
            showOverdraftModal(app, chk, proceed);
            return;
          }
        }
        proceed();
      };
    };

    render();
  }

  // ---------- 4. Cuba Tools: FX Exchange, Converter/Mixed Change ----------
  function showFxExchangeModal(app) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const accs = state.accounts || [];
    if (accs.length < 2) {
      app.toast(C.localized(lang, "Necesitas al menos 2 cuentas para cambiar divisa", "Create at least 2 accounts first"));
      return;
    }
    const fromA = accs[0], toA = accs[1];
    const fromCur = F.effectiveCurrencyCode(fromA.currencyCode, s);
    const toCur = F.effectiveCurrencyCode(toA.currencyCode, s);
    const defRate = C.computeConversionRate(fromCur, toCur, s);

    root.innerHTML = sheetWrap(strings.toolFxExchange, `
      <div class="stack-col">
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Cuenta origen", "Source account")}</label>
            <select id="fx-from-acc" class="select">
              ${accs.map((a) => `<option value="${M.esc(a.id)}">${M.esc(I.accountDisplayName(a, lang))} (${F.effectiveCurrencyCode(a.currencyCode, s)})</option>`).join("")}
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Cuenta destino", "Target account")}</label>
            <select id="fx-to-acc" class="select">
              ${accs.map((a, idx) => `<option value="${M.esc(a.id)}" ${idx === 1 ? "selected" : ""}>${M.esc(I.accountDisplayName(a, lang))} (${F.effectiveCurrencyCode(a.currencyCode, s)})</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Monto enviado", "Amount sent")}</label>
            <input id="fx-send-amt" class="input mono" type="number" step="0.01" placeholder="100" />
          </div>
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Tasa aplicada", "Exchange rate")}</label>
            <input id="fx-rate-val" class="input mono" type="number" step="0.0001" value="${defRate.toFixed(4)}" />
          </div>
        </div>
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Monto recibido en destino", "Amount received")}</label>
          <input id="fx-recv-amt" class="input mono" type="number" step="0.01" placeholder="0.00" />
        </div>
        <p class="text-xs muted" style="margin:0;">${C.localized(lang, "Se registra como transferencia interna: actualiza ambas cuentas sin inflar tus ingresos ni gastos.", "Logged as an internal transfer: updates both accounts without inflating income or expense stats.")}</p>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="fx-save-btn" class="btn btn-primary">${M.esc(strings.save)}</button>
        </div>
      </div>
    `, 480);

    const fromSel = document.getElementById("fx-from-acc");
    const toSel = document.getElementById("fx-to-acc");
    const sendIn = document.getElementById("fx-send-amt");
    const rateIn = document.getElementById("fx-rate-val");
    const recvIn = document.getElementById("fx-recv-amt");

    const recalcRate = () => {
      const a1 = accs.find((x) => x.id === fromSel.value);
      const a2 = accs.find((x) => x.id === toSel.value);
      const r = C.computeConversionRate(F.effectiveCurrencyCode(a1 && a1.currencyCode, s), F.effectiveCurrencyCode(a2 && a2.currencyCode, s), s);
      rateIn.value = r.toFixed(4);
      const v = parseFloat(sendIn.value) || 0;
      if (v > 0) recvIn.value = F.round2(v * r).toFixed(2);
    };
    fromSel.onchange = recalcRate;
    toSel.onchange = recalcRate;
    sendIn.oninput = () => {
      const v = parseFloat(sendIn.value) || 0;
      const r = parseFloat(rateIn.value) || 1;
      recvIn.value = v > 0 ? F.round2(v * r).toFixed(2) : "";
    };
    rateIn.oninput = () => {
      const v = parseFloat(sendIn.value) || 0;
      const r = parseFloat(rateIn.value) || 1;
      if (v > 0) recvIn.value = F.round2(v * r).toFixed(2);
    };
    document.getElementById("fx-save-btn").onclick = () => {
      const sent = parseFloat(sendIn.value) || 0;
      const recv = parseFloat(recvIn.value) || 0;
      if (sent <= 0 || recv <= 0 || fromSel.value === toSel.value) {
        app.toast(C.localized(lang, "Verifica las cuentas y montos", "Verify accounts and amounts"));
        return;
      }
      const a1 = accs.find((x) => x.id === fromSel.value);
      const c1 = F.effectiveCurrencyCode(a1 && a1.currencyCode, s);
      const proceed = () => {
        root.innerHTML = "";
        app.saveMovement({
          id: "mov_" + M.uuid(),
          type: M.MovementType.TRANSFER,
          amount: F.round2(sent),
          currencyCode: F.isForeignCurrency(c1, s) ? c1 : null,
          fxRateToPrimary: F.isForeignCurrency(c1, s) ? C.computeConversionRate(c1, s.currencyCode, s) : null,
          convertedToAmount: F.round2(recv),
          categoryId: "cat_exp_savings",
          subcategory: "",
          accountId: fromSel.value,
          toAccountId: toSel.value,
          nature: M.ExpenseNature.SAVINGS_INVESTMENT,
          paymentMethod: M.PaymentMethod.TRANSFER,
          dateKey: D.todayKey(),
          description: strings.toolFxExchange,
          note: `Rate ${rateIn.value}`,
          tags: [],
          isRecurringInstance: false,
          recurringRuleId: null,
          createdAtMillis: Date.now()
        }, null);
      };
      const chk = C.checkSpendAvailability(fromSel.value, sent, c1, null, state);
      if (!chk.ok) {
        showOverdraftModal(app, chk, proceed);
        return;
      }
      proceed();
    };
  }

  function showCubaConverterModal(app) {
    const root = document.getElementById("modal-root");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const cupPerUsd = C.effectiveCupPerUsd(s);
    let mode = "CONVERTER";

    const render = () => {
      root.innerHTML = sheetWrap(strings.toolConverterChange, `
        <div class="stack-col">
          <div class="segmented">
            <button type="button" class="${mode === "CONVERTER" ? "active" : ""}" data-cuba-tab="CONVERTER">${C.localized(lang, "Conversor rápido", "Quick converter")}</button>
            <button type="button" class="${mode === "CHANGE" ? "active" : ""}" data-cuba-tab="CHANGE">${C.localized(lang, "Calculadora de vuelto", "Mixed change calc")}</button>
          </div>

          ${mode === "CONVERTER" ? `
            <div class="grid-2">
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Monto", "Amount")}</label>
                <input id="conv-amt" class="input mono" type="number" step="0.01" value="100" />
              </div>
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "De", "From")}</label>
                <select id="conv-from" class="select">
                  ${M.CURRENCIES.map((c) => `<option value="${c.code}" ${c.code === "USD" ? "selected" : ""}>${c.code}</option>`).join("")}
                </select>
              </div>
            </div>
            <div id="conv-results" class="grid-2"></div>
          ` : `
            <div class="field-group">
              <label class="field-label">1 USD = CUP</label>
              <input id="chg-rate" class="input mono" type="number" step="1" value="${cupPerUsd}" />
            </div>
            <div class="grid-2">
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Total a pagar (CUP)", "Bill total (CUP)")}</label>
                <input id="chg-total-cup" class="input mono" type="number" step="1" placeholder="2500" />
              </div>
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Pagas en USD", "Paid in USD")}</label>
                <input id="chg-paid-usd" class="input mono" type="number" step="0.01" placeholder="10" />
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Y además pagas en CUP", "Plus paid in CUP")}</label>
              <input id="chg-paid-cup" class="input mono" type="number" step="1" placeholder="0" />
            </div>
            <div id="chg-output" class="card-tonal" style="padding:14px;border-radius:16px;"></div>
          `}
        </div>
      `, 500);

      root.querySelectorAll("[data-cuba-tab]").forEach((el) => {
        el.onclick = () => { mode = el.dataset.cubaTab; render(); };
      });

      if (mode === "CONVERTER") {
        const amtEl = document.getElementById("conv-amt");
        const fromEl = document.getElementById("conv-from");
        const resEl = document.getElementById("conv-results");
        const updateConv = () => {
          const val = parseFloat(amtEl.value) || 0;
          const from = fromEl.value;
          const targets = ["USD", "CUP", "EUR", s.currencyCode].filter((v, i, a) => a.indexOf(v) === i);
          resEl.innerHTML = targets.map((t) => {
            const converted = C.convertAmount(val, from, t, s);
            return `
              <div class="card-tonal" style="padding:12px;border-radius:14px;">
                <div class="text-xs muted">${M.esc(t)}</div>
                <div class="mono" style="font-size:18px;font-weight:800;">${F.formatMoneyInCurrency(converted, t, s)}</div>
              </div>
            `;
          }).join("");
        };
        amtEl.oninput = updateConv;
        fromEl.onchange = updateConv;
        updateConv();
      } else {
        const rEl = document.getElementById("chg-rate");
        const totEl = document.getElementById("chg-total-cup");
        const usdEl = document.getElementById("chg-paid-usd");
        const cupEl = document.getElementById("chg-paid-cup");
        const outEl = document.getElementById("chg-output");
        const updateChg = () => {
          const r = parseFloat(rEl.value) || cupPerUsd;
          const tot = parseFloat(totEl.value) || 0;
          const pUsd = parseFloat(usdEl.value) || 0;
          const pCup = parseFloat(cupEl.value) || 0;
          const paidCupTotal = pUsd * r + pCup;
          const diff = F.round2(paidCupTotal - tot);
          if (s.privacyMode) {
            outEl.innerHTML = `<div class="mono" style="font-weight:800;">••••••</div>`;
            return;
          }
          if (diff >= 0) {
            outEl.innerHTML = `
              <div class="text-xs muted">${C.localized(lang, "Tu vuelto exacto", "Your exact change")}</div>
              <div class="mono" style="font-size:20px;font-weight:800;color:var(--fz-income);">${diff.toLocaleString("en-US")} CUP</div>
              <div class="text-xs muted mono">≈ $${(diff / r).toFixed(2)} USD</div>
            `;
          } else {
            outEl.innerHTML = `
              <div class="text-xs muted">${C.localized(lang, "Falta por pagar", "Still owed")}</div>
              <div class="mono" style="font-size:20px;font-weight:800;color:var(--fz-expense);">${Math.abs(diff).toLocaleString("en-US")} CUP</div>
              <div class="text-xs muted mono">≈ $${(Math.abs(diff) / r).toFixed(2)} USD</div>
            `;
          }
        };
        [rEl, totEl, usdEl, cupEl].forEach((el) => { el.oninput = updateChg; });
        updateChg();
      }
    };
    render();
  }

  // ---------- 5. Filters, Account, Budget, Goal, Debt, Category, Recurring, Suggest Limits, Catalog, Encrypted Backup ----------
  function showFiltersModal(app) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const f = JSON.parse(JSON.stringify(app.ui.filter));

    const render = () => {
      root.innerHTML = sheetWrap(strings.filtersBtn, `
        <div class="stack-col">
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Ordenar por", "Sort by")}</label>
            <select id="flt-sort" class="select">
              ${Object.keys(M.SortOrder).map((k) => `<option value="${k}" ${f.sortOrder === k ? "selected" : ""}>${M.esc(strings.sortOrders[k] || k)}</option>`).join("")}
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Tipo", "Type")}</label>
            <div class="chip-wrap">
              ${Object.keys(M.MovementType).map((t) => `
                <button type="button" class="chip ${f.types.includes(t) ? "selected" : ""}" data-flt-type="${t}">${M.esc(strings.movTypes[t])}</button>
              `).join("")}
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Cuentas", "Accounts")}</label>
            <div class="chip-wrap">
              ${(state.accounts || []).map((a) => `
                <button type="button" class="chip ${f.accountIds.includes(a.id) ? "selected" : ""}" data-flt-acc="${M.esc(a.id)}">${M.esc(I.accountDisplayName(a, lang))}</button>
              `).join("")}
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Categorías", "Categories")}</label>
            <div class="chip-wrap" style="max-height:130px;overflow-y:auto;">
              ${(state.categories || []).map((c) => `
                <button type="button" class="chip ${(f.categoryIds || []).includes(c.id) ? "selected" : ""}" data-flt-cat="${M.esc(c.id)}">${M.esc(I.categoryDisplayName(c, lang))}</button>
              `).join("")}
            </div>
          </div>
          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Desde", "From")}</label>
              <input id="flt-from" class="input" type="date" value="${f.dateFrom ? D.toIsoDate(f.dateFrom) : ""}" />
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Hasta", "To")}</label>
              <input id="flt-to" class="input" type="date" value="${f.dateTo ? D.toIsoDate(f.dateTo) : ""}" />
            </div>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;">
            <button type="button" id="flt-reset" class="btn btn-outlined">${M.esc(strings.reset)}</button>
            <button type="button" id="flt-apply" class="btn btn-primary">${M.esc(strings.apply)}</button>
          </div>
        </div>
      `, 500);

      document.getElementById("flt-sort").onchange = (e) => { f.sortOrder = e.target.value; };
      root.querySelectorAll("[data-flt-type]").forEach((el) => {
        el.onclick = () => {
          const t = el.dataset.fltType;
          f.types = f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t];
          render();
        };
      });
      root.querySelectorAll("[data-flt-acc]").forEach((el) => {
        el.onclick = () => {
          const id = el.dataset.fltAcc;
          f.accountIds = f.accountIds.includes(id) ? f.accountIds.filter((x) => x !== id) : [...f.accountIds, id];
          render();
        };
      });
      root.querySelectorAll("[data-flt-cat]").forEach((el) => {
        el.onclick = () => {
          const id = el.dataset.fltCat;
          f.categoryIds = (f.categoryIds || []).includes(id) ? f.categoryIds.filter((x) => x !== id) : [...(f.categoryIds || []), id];
          render();
        };
      });
      document.getElementById("flt-from").onchange = (e) => { f.dateFrom = e.target.value ? D.fromIsoDate(e.target.value) : null; };
      document.getElementById("flt-to").onchange = (e) => { f.dateTo = e.target.value ? D.fromIsoDate(e.target.value) : null; };
      document.getElementById("flt-reset").onclick = () => {
        root.innerHTML = "";
        app.setFilter(C.defaultFilterState());
      };
      document.getElementById("flt-apply").onclick = () => {
        root.innerHTML = "";
        app.setFilter(f);
      };
    };
    render();
  }

  function showAccountModal(app, existing) {
    const root = document.getElementById("modal-root");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const acc = Object.assign({
      name: "", type: M.AccountType.BANK, initialBalance: 0, colorHex: 0xff007bff, iconKey: "bank", creditLimit: 0, cutoffDay: 20, paymentDueDay: 5, currencyCode: s.currencyCode
    }, existing || {});
    if (!acc.currencyCode) acc.currencyCode = s.currencyCode;

    const render = () => {
      const isCard = acc.type === M.AccountType.CREDIT_CARD;
      root.innerHTML = sheetWrap(existing ? strings.editAccount : strings.newAccount, `
        <div class="stack-col">
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Nombre de la cuenta", "Account name")}</label>
            <input id="acc-name" class="input" type="text" value="${M.esc(acc.name)}" />
          </div>
          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Tipo", "Type")}</label>
              <select id="acc-type" class="select">
                ${Object.keys(M.AccountType).map((t) => `<option value="${t}" ${acc.type === t ? "selected" : ""}>${M.esc(strings.accountTypes[t])}</option>`).join("")}
              </select>
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Divisa", "Currency")}</label>
              <select id="acc-cur" class="select">
                ${M.CURRENCIES.map((c) => `<option value="${c.code}" ${acc.currencyCode === c.code ? "selected" : ""}>${c.code}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Saldo inicial", "Initial balance")}</label>
              <input id="acc-bal" class="input mono" type="number" step="0.01" value="${acc.initialBalance || 0}" />
            </div>
            ${isCard ? `
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Límite de crédito", "Credit limit")}</label>
                <input id="acc-limit" class="input mono" type="number" step="0.01" value="${acc.creditLimit || 0}" />
              </div>
            ` : `<span></span>`}
          </div>
          ${isCard ? `
            <div class="grid-2">
              <div class="field-group">
                <label class="field-label">${M.esc(strings.cutoffDayLabel)} (1-31)</label>
                <input id="acc-cutoff" class="input mono" type="number" min="1" max="31" value="${acc.cutoffDay || 20}" />
              </div>
              <div class="field-group">
                <label class="field-label">${M.esc(strings.dueDayLabel)} (1-31)</label>
                <input id="acc-dueday" class="input mono" type="number" min="1" max="31" value="${acc.paymentDueDay || 5}" />
              </div>
            </div>
          ` : ""}
          <div class="field-group">
            <label class="field-label">${M.esc(strings.colorLabel)}</label>
            ${renderColorSwatches(acc.colorHex, "data-acc-color")}
          </div>
          <div class="field-group">
            <label class="field-label">${M.esc(strings.iconLabel)}</label>
            ${renderIconPicker(acc.iconKey, "data-acc-icon", isPixel)}
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;">
            <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
            <button id="acc-save" class="btn btn-primary">${M.esc(strings.save)}</button>
          </div>
        </div>
      `, 500);

      document.getElementById("acc-name").oninput = (e) => { acc.name = e.target.value; };
      document.getElementById("acc-type").onchange = (e) => {
        acc.type = e.target.value;
        const iconMap = { CASH: "wallet", BANK: "bank", CREDIT_CARD: "credit_card", SAVINGS: "savings", DIGITAL_WALLET: "smartphone" };
        if (!existing) acc.iconKey = iconMap[acc.type] || "wallet";
        render();
      };
      document.getElementById("acc-cur").onchange = (e) => { acc.currencyCode = e.target.value; };
      document.getElementById("acc-bal").oninput = (e) => { acc.initialBalance = e.target.value; };
      const limEl = document.getElementById("acc-limit");
      if (limEl) limEl.oninput = (e) => { acc.creditLimit = e.target.value; };
      const cutEl = document.getElementById("acc-cutoff");
      if (cutEl) cutEl.oninput = (e) => { acc.cutoffDay = e.target.value; };
      const dueEl = document.getElementById("acc-dueday");
      if (dueEl) dueEl.oninput = (e) => { acc.paymentDueDay = e.target.value; };

      root.querySelectorAll("[data-acc-color]").forEach((el) => {
        el.onclick = () => { acc.colorHex = M.colorToLong(el.dataset.accColor); render(); };
      });
      root.querySelectorAll("[data-acc-icon]").forEach((el) => {
        el.onclick = () => { acc.iconKey = el.dataset.accIcon; render(); };
      });

      document.getElementById("acc-save").onclick = () => {
        const name = String(acc.name || "").trim();
        if (!name) return;
        const bal = parseFloat(acc.initialBalance) || 0;
        const lim = acc.type === M.AccountType.CREDIT_CARD ? Math.max(0, parseFloat(acc.creditLimit) || 0) : 0;
        const cutoff = Math.min(31, Math.max(1, parseInt(acc.cutoffDay, 10) || 20));
        const dueday = Math.min(31, Math.max(1, parseInt(acc.paymentDueDay, 10) || 5));
        root.innerHTML = "";
        app.saveAccount({
          id: existing ? existing.id : "acc_" + M.uuid(),
          name,
          type: acc.type,
          initialBalance: F.round2(bal),
          colorHex: Number(acc.colorHex) || 0xff007bff,
          iconKey: acc.iconKey || "wallet",
          creditLimit: F.round2(lim),
          cutoffDay: cutoff,
          paymentDueDay: dueday,
          currencyCode: acc.currencyCode === s.currencyCode ? null : acc.currencyCode
        });
      };
    };

    render();
  }

  function showBudgetModal(app, existing, forceGlobal, preselectCatId) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const mk = app.ui.budgetMonthKey || D.currentMonthKey();
    const expCats = (state.categories || []).filter((c) => c.type === M.MovementType.EXPENSE);
    const isGlobal = Boolean(forceGlobal || (existing && !existing.categoryId));
    const initCat = existing ? (existing.categoryId || "") : (preselectCatId || "");
    let autoCarry = existing ? Boolean(existing.autoCarryover) : true;
    let threshold = (existing && existing.alertThresholdPercent) || s.budgetAlertThresholdPct || 80;

    const render = () => {
      root.innerHTML = sheetWrap(C.localized(lang, "Configurar presupuesto", "Configure budget"), `
        <div class="stack-col">
          ${isGlobal ? `
            <div class="badge badge-primary">${M.esc(strings.globalMonthBudget)} · ${D.formatMonthYear(mk, lang)}</div>
          ` : `
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Categoría", "Category")}</label>
              <select id="b-cat" class="select">
                <option value="">${M.esc(strings.globalMonthBudget)}</option>
                ${expCats.map((c) => `<option value="${M.esc(c.id)}" ${initCat === c.id ? "selected" : ""}>${M.esc(I.categoryDisplayName(c, lang))}</option>`).join("")}
              </select>
            </div>
          `}
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Límite mensual", "Monthly limit")} (${M.esc(s.currencyCode)})</label>
            <input id="b-limit" class="input mono" type="number" step="0.01" value="${existing ? existing.limitAmount : ""}" placeholder="300" />
          </div>
          <div class="field-group">
            <label class="field-label">${M.esc(strings.alertThresholdLabel)}: <strong id="b-thr-val" class="mono">${threshold}%</strong></label>
            <input id="b-thr" type="range" min="50" max="100" step="5" value="${threshold}" style="width:100%;accent-color:var(--fz-primary);" />
          </div>
          <div class="switch-row">
            <strong>${M.esc(strings.autoCarryoverLabel)}</strong>
            <button type="button" id="b-carry" class="toggle-switch ${autoCarry ? "on" : ""}"></button>
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;">
            <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
            <button id="b-save" class="btn btn-primary">${M.esc(strings.save)}</button>
          </div>
        </div>
      `, 450);

      document.getElementById("b-thr").oninput = (e) => {
        threshold = parseInt(e.target.value, 10) || 80;
        const lbl = document.getElementById("b-thr-val");
        if (lbl) lbl.textContent = threshold + "%";
      };
      document.getElementById("b-carry").onclick = (e) => {
        autoCarry = !autoCarry;
        e.currentTarget.classList.toggle("on", autoCarry);
      };

      document.getElementById("b-save").onclick = () => {
        const lim = parseFloat(document.getElementById("b-limit").value) || 0;
        if (lim <= 0) return;
        const catId = isGlobal ? null : (document.getElementById("b-cat").value || null);
        root.innerHTML = "";
        app.saveBudget({
          id: existing ? existing.id : "b_" + M.uuid(),
          monthKey: mk,
          categoryId: catId,
          limitAmount: F.round2(lim),
          autoCarryover: autoCarry,
          alertThresholdPercent: Math.min(100, Math.max(50, threshold))
        });
      };
    };

    render();
  }

  function showSuggestLimitsModal(app) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const mk = app.ui.budgetMonthKey || D.currentMonthKey();
    const sum = C.computePeriodSummary(M.SummaryPeriod.MONTHLY, D.todayKey(), state);
    const baseInc = sum.totalIncome > 0 ? sum.totalIncome : 1500;

    root.innerHTML = sheetWrap(strings.suggestLimitsBtn, `
      <div class="stack-col">
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Ingreso mensual de referencia", "Reference monthly income")}</label>
          <input id="sl-inc" class="input mono" type="number" step="10" value="${baseInc}" />
        </div>
        <div id="sl-preview" class="stack-col" style="gap:6px;max-height:240px;overflow-y:auto;"></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="sl-apply" class="btn btn-primary">${M.esc(strings.apply)}</button>
        </div>
      </div>
    `, 490);

    const incIn = document.getElementById("sl-inc");
    const prev = document.getElementById("sl-preview");
    const renderPrev = () => {
      const list = C.suggest503020CategoryLimits(parseFloat(incIn.value) || 0, state);
      prev.innerHTML = list.map((item) => `
        <div style="display:flex;justify-content:space-between;padding:6px 8px;border-radius:10px;background:var(--fz-surface-container);" class="text-sm">
          <span>${M.esc(item.name)}</span>
          <strong class="mono">${F.formatMoney(item.suggestedLimit, s)}</strong>
        </div>
      `).join("");
    };
    incIn.oninput = renderPrev;
    renderPrev();

    document.getElementById("sl-apply").onclick = () => {
      const inc = parseFloat(incIn.value) || 0;
      const list = C.suggest503020CategoryLimits(inc, state);
      root.innerHTML = "";
      app.applySuggestedBudgets(mk, inc, list);
    };
  }

  function showGoalModal(app, existing, seed) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const g = Object.assign({
      title: "",
      targetAmount: "",
      currentAmount: 0,
      deadlineDateKey: D.addMonths(D.todayKey(), 6),
      linkedAccountId: "",
      currencyCode: s.currencyCode,
      colorHex: 0xff10b981,
      iconKey: "savings",
      isDebtGoal: false
    }, existing || {}, seed || {});
    if (!g.currencyCode) g.currencyCode = s.currencyCode;

    const render = () => {
      const foreign = F.isForeignCurrency(g.currencyCode, s);
      const tNum = parseFloat(g.targetAmount) || 0;
      root.innerHTML = sheetWrap(existing ? strings.edit : strings.newGoalBtn, `
        <div class="stack-col">
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Nombre de la meta", "Goal title")}</label>
            <input id="g-title" class="input" type="text" value="${M.esc(g.title)}" />
          </div>
          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Monto objetivo", "Target amount")}</label>
              <input id="g-target" class="input mono" type="number" step="0.01" value="${g.targetAmount}" />
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Divisa", "Currency")}</label>
              <select id="g-cur" class="select">
                ${M.CURRENCIES.map((c) => `<option value="${c.code}" ${g.currencyCode === c.code ? "selected" : ""}>${c.code} (${c.defaultSymbol})</option>`).join("")}
              </select>
            </div>
          </div>
          ${foreign && tNum > 0 ? `
            <div class="text-xs muted mono">≈ ${F.formatMoney(C.amountInPrimary(tNum, g.currencyCode, s), s)} (${s.currencyCode})</div>
          ` : ""}
          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Ahorro actual", "Current saved")}</label>
              <input id="g-current" class="input mono" type="number" step="0.01" value="${g.currentAmount}" />
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Fecha objetivo", "Target date")}</label>
              <input id="g-date" class="input" type="date" value="${D.toIsoDate(g.deadlineDateKey || D.addMonths(D.todayKey(), 6))}" />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Cuenta vinculada", "Linked account")}</label>
            <select id="g-acc" class="select">
              <option value="">${M.esc(strings.noAccountOption)}</option>
              ${(state.accounts || []).map((a) => `<option value="${M.esc(a.id)}" ${g.linkedAccountId === a.id ? "selected" : ""}>${M.esc(I.accountDisplayName(a, lang))}</option>`).join("")}
            </select>
          </div>
          <div class="switch-row">
            <strong>${M.esc(strings.debtGoalBadge)}</strong>
            <button type="button" id="g-debt-flag" class="toggle-switch ${g.isDebtGoal ? "on" : ""}"></button>
          </div>
          <div class="field-group">
            <label class="field-label">${M.esc(strings.colorLabel)}</label>
            ${renderColorSwatches(g.colorHex, "data-goal-color")}
          </div>
          <div class="field-group">
            <label class="field-label">${M.esc(strings.iconLabel)}</label>
            ${renderIconPicker(g.iconKey, "data-goal-icon", isPixel)}
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;">
            <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
            <button id="g-save" class="btn btn-primary">${M.esc(strings.save)}</button>
          </div>
        </div>
      `, 500);

      document.getElementById("g-title").oninput = (e) => { g.title = e.target.value; };
      document.getElementById("g-target").oninput = (e) => { g.targetAmount = e.target.value; };
      document.getElementById("g-current").oninput = (e) => { g.currentAmount = e.target.value; };
      document.getElementById("g-cur").onchange = (e) => { g.currencyCode = e.target.value; render(); };
      document.getElementById("g-date").onchange = (e) => { g.deadlineDateKey = D.fromIsoDate(e.target.value); };
      document.getElementById("g-acc").onchange = (e) => { g.linkedAccountId = e.target.value; };
      document.getElementById("g-debt-flag").onclick = () => { g.isDebtGoal = !g.isDebtGoal; render(); };
      root.querySelectorAll("[data-goal-color]").forEach((el) => {
        el.onclick = () => { g.colorHex = M.colorToLong(el.dataset.goalColor); render(); };
      });
      root.querySelectorAll("[data-goal-icon]").forEach((el) => {
        el.onclick = () => { g.iconKey = el.dataset.goalIcon; render(); };
      });

      document.getElementById("g-save").onclick = () => {
        const title = String(g.title || "").trim();
        const target = parseFloat(g.targetAmount) || 0;
        const cur = parseFloat(g.currentAmount) || 0;
        if (!title || target <= 0) return;
        root.innerHTML = "";
        app.saveGoal({
          id: existing ? existing.id : "goal_" + M.uuid(),
          title,
          targetAmount: F.round2(target),
          currentAmount: F.round2(Math.max(0, cur)),
          deadlineDateKey: g.deadlineDateKey || D.addMonths(D.todayKey(), 6),
          linkedAccountId: g.linkedAccountId || null,
          currencyCode: g.currencyCode === s.currencyCode ? null : g.currencyCode,
          colorHex: Number(g.colorHex) || 0xff10b981,
          iconKey: g.iconKey || "savings",
          isDebtGoal: Boolean(g.isDebtGoal)
        });
      };
    };

    render();
  }

  function showGoalTxModal(app, goal, mode) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const gCur = F.effectiveCurrencyCode(goal.currencyCode, s);
    const balances = C.computeAccountBalances(state.accounts, state.movements, s, null, state.debts);

    root.innerHTML = sheetWrap(mode === "deposit" ? strings.depositBtn : strings.withdrawBtn, `
      <div class="stack-col">
        <div class="text-sm"><strong>${M.esc(goal.title)}</strong> · <span class="mono">${F.formatMoneyInCurrency(goal.currentAmount, gCur, s)}</span></div>
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Monto", "Amount")} (${M.esc(gCur)})</label>
          <input id="gtx-amt" class="input mono" type="number" step="0.01" placeholder="50" />
        </div>
        <div class="field-group">
          <label class="field-label">${M.esc(strings.linkedAccountLabel)}</label>
          <select id="gtx-acc" class="select">
            <option value="">${M.esc(strings.noAccountOption)}</option>
            ${balances.summaries.map((b) => `
              <option value="${M.esc(b.account.id)}" ${goal.linkedAccountId === b.account.id ? "selected" : ""}>
                ${M.esc(I.accountDisplayName(b.account, lang))} (${F.formatMoneyInCurrency(b.spendableNative, b.currencyCode, s)})
              </option>
            `).join("")}
          </select>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="gtx-save" class="btn btn-primary">${M.esc(strings.confirm)}</button>
        </div>
      </div>
    `, 440);

    document.getElementById("gtx-save").onclick = () => {
      const amt = parseFloat(document.getElementById("gtx-amt").value) || 0;
      const accId = document.getElementById("gtx-acc").value || null;
      if (amt <= 0) return;
      if (mode === "withdraw" && amt > (Number(goal.currentAmount) || 0) + 0.005) {
        app.toast(C.localized(lang, "El retiro supera el ahorro actual en esta meta", "Withdrawal exceeds saved goal amount"));
        return;
      }
      const proceed = () => {
        root.innerHTML = "";
        app.adjustGoalAmount(goal.id, mode === "deposit" ? amt : -amt, accId);
      };
      if (mode === "deposit" && accId) {
        const chk = C.checkSpendAvailability(accId, amt, gCur, null, state);
        if (!chk.ok) {
          showOverdraftModal(app, chk, proceed);
          return;
        }
      }
      proceed();
    };
  }

  function showDebtModal(app, existing, seed) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const d = Object.assign({
      title: "",
      personName: "",
      kind: M.DebtKind.OWED_BY_ME,
      totalAmount: "",
      remainingAmount: "",
      annualInterestRate: 0,
      minimumMonthlyPayment: 0,
      dueDateKey: D.addMonths(D.todayKey(), 6),
      currencyCode: s.currencyCode,
      isInUse: false,
      accountId: (state.accounts[0] && state.accounts[0].id) || null,
      isSettled: false,
      note: ""
    }, existing || {}, seed || {});
    if (!d.currencyCode) d.currencyCode = s.currencyCode;
    let errText = "";

    const render = () => {
      const isOwedByMe = d.kind === M.DebtKind.OWED_BY_ME;
      root.innerHTML = sheetWrap(existing ? strings.edit : strings.registerDebtBtn, `
        <div class="stack-col">
          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Tipo", "Kind")}</label>
              <select id="d-kind" class="select">
                <option value="OWED_BY_ME" ${d.kind === "OWED_BY_ME" ? "selected" : ""}>${M.esc(strings.owedByMeTitle)}</option>
                <option value="OWED_TO_ME" ${d.kind === "OWED_TO_ME" ? "selected" : ""}>${M.esc(strings.owedToMeTitle)}</option>
              </select>
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Divisa", "Currency")}</label>
              <select id="d-cur" class="select">
                ${M.CURRENCIES.map((c) => `<option value="${c.code}" ${d.currencyCode === c.code ? "selected" : ""}>${c.code} (${c.defaultSymbol})</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Persona o entidad", "Person or lender")}</label>
              <input id="d-person" class="input" type="text" value="${M.esc(d.personName || "")}" placeholder="${C.localized(lang, "Ej: Banco / María", "e.g. Bank / Alex")}" />
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Concepto", "Description")}</label>
              <input id="d-title" class="input" type="text" value="${M.esc(d.title)}" placeholder="${C.localized(lang, "Ej: Préstamo personal", "e.g. Personal loan")}" />
            </div>
          </div>

          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Monto total", "Total amount")}</label>
              <input id="d-total" class="input mono" type="number" step="0.01" value="${d.totalAmount}" />
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Saldo pendiente", "Remaining balance")}</label>
              <input id="d-rem" class="input mono" type="number" step="0.01" value="${d.remainingAmount !== "" ? d.remainingAmount : d.totalAmount}" />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Fecha límite / vencimiento", "Due date")}</label>
            <input id="d-due" class="input" type="date" value="${D.toIsoDate(d.dueDateKey || D.addMonths(D.todayKey(), 6))}" />
          </div>

          ${isOwedByMe ? `
            <div class="grid-2">
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Interés anual (%)", "Annual APR (%)")}</label>
                <input id="d-apr" class="input mono" type="number" step="0.1" value="${d.annualInterestRate || 0}" />
              </div>
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Cuota mínima mensual", "Min monthly payment")}</label>
                <input id="d-min" class="input mono" type="number" step="0.01" value="${d.minimumMonthlyPayment || 0}" />
              </div>
            </div>

            <div class="card-tonal stack-col" style="padding:12px;border-radius:16px;gap:8px;">
              <div class="switch-row" style="padding:0;">
                <div>
                  <strong>${M.esc(strings.inUseDebtLabel)}</strong>
                  <div class="text-xs muted">${M.esc(strings.inUseDebtDesc)}</div>
                </div>
                <button type="button" id="d-inuse" class="toggle-switch ${d.isInUse ? "on" : ""}"></button>
              </div>
              ${d.isInUse ? `
                <div class="field-group">
                  <label class="field-label">${C.localized(lang, "Cuenta donde se usa el dinero", "Account holding funds")}</label>
                  <select id="d-acc" class="select">
                    ${(state.accounts || []).map((a) => `<option value="${M.esc(a.id)}" ${d.accountId === a.id ? "selected" : ""}>${M.esc(I.accountDisplayName(a, lang))}</option>`).join("")}
                  </select>
                </div>
              ` : ""}
            </div>
          ` : ""}

          ${errText ? `<div class="badge badge-expense" style="white-space:normal;padding:10px 12px;">${M.esc(errText)}</div>` : ""}

          <div style="display:flex;gap:8px;justify-content:flex-end;">
            <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
            <button id="d-save" class="btn btn-primary">${M.esc(strings.save)}</button>
          </div>
        </div>
      `, 510);

      document.getElementById("d-kind").onchange = (e) => { d.kind = e.target.value; render(); };
      document.getElementById("d-cur").onchange = (e) => { d.currencyCode = e.target.value; };
      document.getElementById("d-person").oninput = (e) => { d.personName = e.target.value; };
      document.getElementById("d-title").oninput = (e) => { d.title = e.target.value; };
      document.getElementById("d-total").oninput = (e) => { d.totalAmount = e.target.value; };
      document.getElementById("d-rem").oninput = (e) => { d.remainingAmount = e.target.value; };
      document.getElementById("d-due").onchange = (e) => { d.dueDateKey = D.fromIsoDate(e.target.value); };
      const aprEl = document.getElementById("d-apr");
      if (aprEl) aprEl.oninput = (e) => { d.annualInterestRate = e.target.value; };
      const minEl = document.getElementById("d-min");
      if (minEl) minEl.oninput = (e) => { d.minimumMonthlyPayment = e.target.value; };
      const inUseEl = document.getElementById("d-inuse");
      if (inUseEl) inUseEl.onclick = () => {
        d.isInUse = !d.isInUse;
        if (d.isInUse && !d.accountId && state.accounts[0]) d.accountId = state.accounts[0].id;
        render();
      };
      const accEl = document.getElementById("d-acc");
      if (accEl) accEl.onchange = (e) => { d.accountId = e.target.value; };

      document.getElementById("d-save").onclick = () => {
        const title = String(d.title || "").trim() || String(d.personName || "").trim();
        const personName = String(d.personName || "").trim() || title;
        const total = parseFloat(d.totalAmount) || 0;
        const remRaw = parseFloat(d.remainingAmount);
        if (!title || total <= 0) return;
        const finalRem = Number.isFinite(remRaw) ? Math.min(total, Math.max(0, remRaw)) : total;
        const useFlag = d.kind === M.DebtKind.OWED_BY_ME && Boolean(d.isInUse) && Boolean(d.accountId);

        const nextDebt = {
          id: existing ? existing.id : "debt_" + M.uuid(),
          title,
          personName,
          kind: d.kind,
          totalAmount: F.round2(total),
          remainingAmount: F.round2(finalRem),
          annualInterestRate: d.kind === M.DebtKind.OWED_BY_ME ? F.round2(Math.max(0, parseFloat(d.annualInterestRate) || 0)) : 0,
          minimumMonthlyPayment: d.kind === M.DebtKind.OWED_BY_ME ? F.round2(Math.max(0, parseFloat(d.minimumMonthlyPayment) || 0)) : 0,
          dueDateKey: d.dueDateKey || D.addMonths(D.todayKey(), 6),
          currencyCode: d.currencyCode === s.currencyCode ? null : d.currencyCode,
          isInUse: useFlag,
          accountId: useFlag ? d.accountId : null,
          isSettled: finalRem <= 0.01,
          note: existing ? existing.note : ""
        };

        const block = existing
          ? C.validateInUseDebtChange(state.accounts, state.movements, state.debts, existing, nextDebt, s)
          : null;
        if (block) {
          const accName = I.accountDisplayName(block.account, lang);
          const defStr = F.formatMoneyInCurrency(block.deficitInAccountCurrency, block.accountCurrencyCode, s);
          errText = C.localized(
            lang,
            `Ya gastaste parte de esta deuda en ${accName} (faltarían ${defStr}). Registra un abono o reduce gastos antes de cambiarla.`,
            `Part of this debt in ${accName} has already been spent (${defStr} short). Record a payment or adjust expenses first.`
          );
          render();
          return;
        }

        root.innerHTML = "";
        app.saveDebt(nextDebt);
      };
    };

    render();
  }

  function showDebtPaymentModal(app, debt) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const dCur = F.effectiveCurrencyCode(debt.currencyCode, s);
    const balances = C.computeAccountBalances(state.accounts, state.movements, s, null, state.debts);
    const requiresAcc = debt.kind === M.DebtKind.OWED_BY_ME && Boolean(debt.isInUse && debt.accountId);
    const defaultAcc = (debt.isInUse && debt.accountId) ? debt.accountId : ((state.accounts[0] && state.accounts[0].id) || "");
    const debtGoal = debt.kind === M.DebtKind.OWED_BY_ME
      ? ((state.goals || []).find((g) => g.isDebtGoal && Number(g.currentAmount) + 0.005 < Number(g.targetAmount)) || (state.goals || []).find((g) => g.isDebtGoal))
      : null;

    root.innerHTML = sheetWrap(strings.recordPaymentBtn, `
      <div class="stack-col">
        <div class="text-sm"><strong>${M.esc(debt.personName || debt.title)}</strong> · ${C.localized(lang, "Saldo:", "Remaining:")} <span class="mono">${F.formatMoneyInCurrency(debt.remainingAmount, dCur, s)}</span></div>
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Monto del abono", "Payment amount")} (${M.esc(dCur)})</label>
          <input id="dp-amt" class="input mono" type="number" step="0.01" value="${debt.minimumMonthlyPayment > 0 ? Math.min(debt.remainingAmount, debt.minimumMonthlyPayment) : debt.remainingAmount}" />
        </div>
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Cuenta vinculada", "Account")}</label>
          <select id="dp-acc" class="select">
            ${!requiresAcc ? `<option value="">${M.esc(strings.noAccountOption)}</option>` : ""}
            ${balances.summaries.map((b) => `
              <option value="${M.esc(b.account.id)}" ${b.account.id === defaultAcc ? "selected" : ""}>
                ${M.esc(I.accountDisplayName(b.account, lang))} (${F.formatMoneyInCurrency(b.spendableNative, b.currencyCode, s)})
              </option>
            `).join("")}
          </select>
        </div>
        ${debtGoal ? `
          <label class="switch-row" style="cursor:pointer;">
            <span class="text-sm"><strong>${M.esc(strings.countTowardDebtGoal)}:</strong> ${M.esc(debtGoal.title)}</span>
            <input id="dp-sync-goal" type="checkbox" checked style="width:18px;height:18px;accent-color:var(--fz-primary);" />
          </label>
        ` : ""}
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="dp-save" class="btn btn-primary">${M.esc(strings.confirm)}</button>
        </div>
      </div>
    `, 450);

    document.getElementById("dp-save").onclick = () => {
      const amt = parseFloat(document.getElementById("dp-amt").value) || 0;
      const accId = document.getElementById("dp-acc").value || null;
      const syncChk = document.getElementById("dp-sync-goal");
      const countTowardGoal = syncChk ? syncChk.checked : true;
      if (amt <= 0) return;
      root.innerHTML = "";
      app.recordDebtPayment(debt.id, amt, accId, countTowardGoal);
    };
  }

  function showCategoryModal(app, existing) {
    const root = document.getElementById("modal-root");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const cat = Object.assign({
      name: "", type: M.MovementType.EXPENSE, iconKey: "category", colorHex: 0xff007bff, defaultNature: M.ExpenseNature.NECESSARY
    }, existing || {});

    const render = () => {
      root.innerHTML = sheetWrap(existing ? strings.edit : strings.newBtn, `
        <div class="stack-col">
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Nombre", "Name")}</label>
            <input id="cat-name" class="input" type="text" value="${M.esc(cat.name)}" />
          </div>
          <div class="grid-2">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Tipo", "Type")}</label>
              <select id="cat-type" class="select">
                <option value="EXPENSE" ${cat.type === "EXPENSE" ? "selected" : ""}>${M.esc(strings.movTypes.EXPENSE)}</option>
                <option value="INCOME" ${cat.type === "INCOME" ? "selected" : ""}>${M.esc(strings.movTypes.INCOME)}</option>
              </select>
            </div>
            ${cat.type === "EXPENSE" ? `
              <div class="field-group">
                <label class="field-label">${M.esc(strings.defaultNatureLabel)}</label>
                <select id="cat-nat" class="select">
                  ${["NECESSARY", "UNNECESSARY", "SAVINGS_INVESTMENT"].map((n) => `<option value="${n}" ${cat.defaultNature === n ? "selected" : ""}>${M.esc(strings.naturesShort[n])}</option>`).join("")}
                </select>
              </div>
            ` : `<span></span>`}
          </div>
          <div class="field-group">
            <label class="field-label">${M.esc(strings.colorLabel)}</label>
            ${renderColorSwatches(cat.colorHex, "data-cat-color")}
          </div>
          <div class="field-group">
            <label class="field-label">${M.esc(strings.iconLabel)}</label>
            ${renderIconPicker(cat.iconKey, "data-cat-icon", isPixel)}
          </div>
          <div style="display:flex;gap:8px;justify-content:flex-end;">
            <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
            <button id="cat-save" class="btn btn-primary">${M.esc(strings.save)}</button>
          </div>
        </div>
      `, 490);

      document.getElementById("cat-name").oninput = (e) => { cat.name = e.target.value; };
      document.getElementById("cat-type").onchange = (e) => { cat.type = e.target.value; render(); };
      const natEl = document.getElementById("cat-nat");
      if (natEl) natEl.onchange = (e) => { cat.defaultNature = e.target.value; };
      root.querySelectorAll("[data-cat-color]").forEach((el) => {
        el.onclick = () => { cat.colorHex = M.colorToLong(el.dataset.catColor); render(); };
      });
      root.querySelectorAll("[data-cat-icon]").forEach((el) => {
        el.onclick = () => { cat.iconKey = el.dataset.catIcon; render(); };
      });

      document.getElementById("cat-save").onclick = () => {
        const name = String(cat.name || "").trim();
        if (!name) return;
        root.innerHTML = "";
        app.saveCategory({
          id: existing ? existing.id : "cat_" + M.uuid(),
          name,
          type: cat.type,
          iconKey: cat.iconKey || "category",
          colorHex: Number(cat.colorHex) || 0xff007bff,
          defaultNature: cat.type === M.MovementType.EXPENSE ? cat.defaultNature : M.ExpenseNature.NECESSARY,
          orderIndex: existing ? existing.orderIndex : (app.state.categories || []).length,
          isCustom: existing ? Boolean(existing.isCustom) : true
        });
      };
    };

    render();
  }

  function showRecurringModal(app) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const today = D.todayKey();

    root.innerHTML = sheetWrap(C.localized(lang, "Nueva regla recurrente", "New recurring rule"), `
      <div class="stack-col">
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Título", "Title")}</label>
          <input id="rec-title" class="input" type="text" placeholder="Internet / Salario" />
        </div>
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Tipo", "Type")}</label>
            <select id="rec-type" class="select">
              <option value="EXPENSE">${M.esc(strings.movTypes.EXPENSE)}</option>
              <option value="INCOME">${M.esc(strings.movTypes.INCOME)}</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Monto", "Amount")}</label>
            <input id="rec-amt" class="input mono" type="number" step="0.01" placeholder="50" />
          </div>
        </div>
        <div class="grid-3">
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Frecuencia", "Frequency")}</label>
            <select id="rec-freq" class="select">
              ${Object.keys(M.RecurringFrequency).map((f) => `<option value="${f}" ${f === "MONTHLY" ? "selected" : ""}>${M.esc(strings.frequencies[f])}</option>`).join("")}
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Próxima fecha", "Next due date")}</label>
            <input id="rec-date" class="input" type="date" value="${D.toIsoDate(today)}" />
          </div>
          <div class="field-group">
            <label class="field-label">${M.esc(strings.anchorDayLabel)}</label>
            <input id="rec-anchor" class="input mono" type="number" min="1" max="31" value="${D.dayOf(today)}" />
          </div>
        </div>
        <div class="grid-2">
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Cuenta", "Account")}</label>
            <select id="rec-acc" class="select">
              ${(state.accounts || []).map((a) => `<option value="${M.esc(a.id)}">${M.esc(I.accountDisplayName(a, lang))}</option>`).join("")}
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">${C.localized(lang, "Categoría", "Category")}</label>
            <select id="rec-cat" class="select">
              ${(state.categories || []).map((c) => `<option value="${M.esc(c.id)}">${M.esc(I.categoryDisplayName(c, lang))}</option>`).join("")}
            </select>
          </div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="rec-save" class="btn btn-primary">${M.esc(strings.save)}</button>
        </div>
      </div>
    `, 510);

    document.getElementById("rec-date").onchange = (e) => {
      const dk = D.fromIsoDate(e.target.value);
      const anc = document.getElementById("rec-anchor");
      if (anc) anc.value = D.dayOf(dk);
    };

    document.getElementById("rec-save").onclick = () => {
      const title = document.getElementById("rec-title").value.trim();
      const amt = parseFloat(document.getElementById("rec-amt").value) || 0;
      if (!title || amt <= 0) return;
      const dk = D.fromIsoDate(document.getElementById("rec-date").value);
      const ancVal = Math.min(31, Math.max(1, parseInt(document.getElementById("rec-anchor").value, 10) || D.dayOf(dk)));
      const catId = document.getElementById("rec-cat").value;
      const catObj = (state.categories || []).find((c) => c.id === catId);
      const accId = document.getElementById("rec-acc").value;
      const accObj = (state.accounts || []).find((a) => a.id === accId);
      root.innerHTML = "";
      app.saveRecurringRule({
        id: "rule_" + M.uuid(),
        title,
        type: document.getElementById("rec-type").value,
        amount: F.round2(amt),
        currencyCode: accObj && accObj.currencyCode ? accObj.currencyCode : null,
        categoryId: catId,
        subcategory: "",
        accountId: accId,
        toAccountId: null,
        nature: (catObj && catObj.defaultNature) || M.ExpenseNature.NECESSARY,
        paymentMethod: M.PaymentMethod.TRANSFER,
        frequency: document.getElementById("rec-freq").value,
        anchorDayOfMonth: ancVal,
        nextDueDateKey: dk,
        lastGeneratedDateKey: null,
        active: true,
        tags: ["Fijo"],
        note: ""
      });
    };
  }

  function showPinSetupModal(app) {
    const root = document.getElementById("modal-root");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    root.innerHTML = sheetWrap(C.localized(lang, "Configurar PIN de 4 dígitos", "Set 4-digit PIN"), `
      <div class="stack-col">
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Nuevo PIN (4 dígitos)", "New 4-digit PIN")}</label>
          <input id="pin-new-1" class="input mono" type="password" inputmode="numeric" maxlength="4" placeholder="••••" />
        </div>
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Confirmar PIN", "Confirm PIN")}</label>
          <input id="pin-new-2" class="input mono" type="password" inputmode="numeric" maxlength="4" placeholder="••••" />
        </div>
        <div id="pin-setup-err" class="text-xs" style="color:var(--fz-expense);display:none;"></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="pin-setup-save" class="btn btn-primary">${M.esc(strings.save)}</button>
        </div>
      </div>
    `, 400);

    document.getElementById("pin-setup-save").onclick = () => {
      const p1 = document.getElementById("pin-new-1").value.trim();
      const p2 = document.getElementById("pin-new-2").value.trim();
      const err = document.getElementById("pin-setup-err");
      if (!/^\d{4}$/.test(p1) || p1 !== p2) {
        err.textContent = C.localized(lang, "El PIN debe tener 4 dígitos y coincidir.", "PIN must be 4 matching digits.");
        err.style.display = "block";
        return;
      }
      const { salt, hash } = S.hashPin(p1);
      root.innerHTML = "";
      app.updateSettings({ pinSalt: salt, pinHash: hash });
      app.toast(C.localized(lang, "PIN guardado", "PIN saved"));
    };
  }

  function showChartsCatalogModal(app) {
    const root = document.getElementById("modal-root");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    root.innerHTML = sheetWrap(strings.chartsTitle, `
      <div class="grid-2" style="gap:8px;">
        ${M.CHART_KINDS_ORDERED.map((c) => `
          <button class="theme-preview-card ${app.ui.selectedChartKind === c.key ? "selected" : ""}" data-pick-chart="${c.key}" style="padding:10px 12px;">
            <strong class="text-sm">${c.number}. ${M.esc(strings.chartTitles[c.key] || c.key)}</strong>
          </button>
        `).join("")}
      </div>
    `, 560);
    root.querySelectorAll("[data-pick-chart]").forEach((el) => {
      el.onclick = () => {
        root.innerHTML = "";
        app.selectChartKind(el.dataset.pickChart);
      };
    });
  }

  function showBulkRecategorizeModal(app) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    root.innerHTML = sheetWrap(strings.bulkRecategorizeBtn, `
      <div class="stack-col">
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Nueva categoría para seleccionados", "New category for selected")}</label>
          <select id="bulk-cat-sel" class="select">
            ${(state.categories || []).map((c) => `<option value="${M.esc(c.id)}">${M.esc(I.categoryDisplayName(c, lang))}</option>`).join("")}
          </select>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="bulk-cat-save" class="btn btn-primary">${M.esc(strings.apply)}</button>
        </div>
      </div>
    `, 420);
    document.getElementById("bulk-cat-save").onclick = () => {
      const cid = document.getElementById("bulk-cat-sel").value;
      root.innerHTML = "";
      app.bulkRecategorize(cid);
    };
  }

  // ---------- Encrypted Android/Web Backup Export & Decrypt Modals ----------
  function showEncryptedBackupExportModal(app) {
    const root = document.getElementById("modal-root");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);

    root.innerHTML = sheetWrap(strings.encryptedBackupTitle, `
      <div class="stack-col">
        <p class="text-sm muted" style="margin:0;">${M.esc(strings.encryptedBackupDesc)}</p>
        <div class="field-group">
          <label class="field-label">${M.esc(strings.encryptedPasswordLabel)}</label>
          <input id="enc-pass-1" class="input" type="password" autocomplete="new-password" placeholder="••••" />
        </div>
        <div class="field-group">
          <label class="field-label">${M.esc(strings.encryptedPasswordConfirmLabel)}</label>
          <input id="enc-pass-2" class="input" type="password" autocomplete="new-password" placeholder="••••" />
        </div>
        <div id="enc-err" class="text-xs" style="color:var(--fz-expense);display:none;"></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="enc-export-btn" class="btn btn-primary">${M.esc(strings.exportEncryptedJsonBtn)}</button>
        </div>
      </div>
    `, 450);

    const btn = document.getElementById("enc-export-btn");
    const p1El = document.getElementById("enc-pass-1");
    setTimeout(() => p1El && p1El.focus(), 50);

    btn.onclick = async () => {
      const p1 = p1El.value;
      const p2 = document.getElementById("enc-pass-2").value;
      const err = document.getElementById("enc-err");
      if (!p1 || p1.length < 4) {
        err.textContent = C.localized(lang, "La contraseña debe tener al menos 4 caracteres.", "Password must be at least 4 characters.");
        err.style.display = "block";
        return;
      }
      if (p1 !== p2) {
        err.textContent = C.localized(lang, "Las contraseñas no coinciden.", "Passwords do not match.");
        err.style.display = "block";
        return;
      }
      err.style.display = "none";
      btn.disabled = true;
      btn.textContent = C.localized(lang, "Cifrando...", "Encrypting...");
      try {
        const plainJson = S.exportBackupJson(app.state);
        const encJson = await S.encryptBackupJson(plainJson, p1);
        S.triggerDownload(`finanzen_backup_enc_${D.todayKey()}.json`, encJson, "application/json;charset=utf-8");
        root.innerHTML = "";
        app.toast(C.localized(lang, "Respaldo cifrado AES-256 exportado", "AES-256 encrypted backup exported"));
      } catch (e) {
        btn.disabled = false;
        btn.textContent = strings.exportEncryptedJsonBtn;
        err.textContent = (e && e.message) || "Encryption error";
        err.style.display = "block";
      }
    };
  }

  function showEncryptedBackupPasswordModal(app, rawText) {
    const root = document.getElementById("modal-root");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);

    root.innerHTML = sheetWrap(strings.decryptBackupTitle, `
      <div class="stack-col">
        <p class="text-sm muted" style="margin:0;">${M.esc(strings.decryptBackupPrompt)}</p>
        <div class="field-group">
          <label class="field-label">${C.localized(lang, "Contraseña", "Password")}</label>
          <input id="dec-pass" class="input" type="password" autocomplete="current-password" placeholder="••••" />
        </div>
        <div id="dec-err" class="text-xs" style="color:var(--fz-expense);display:none;"></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
          <button id="dec-btn" class="btn btn-primary">${M.esc(strings.decryptBtn)}</button>
        </div>
      </div>
    `, 440);

    const passEl = document.getElementById("dec-pass");
    const btn = document.getElementById("dec-btn");
    setTimeout(() => passEl && passEl.focus(), 50);

    btn.onclick = async () => {
      const pass = passEl.value;
      const err = document.getElementById("dec-err");
      if (!pass) {
        err.textContent = strings.wrongPasswordOrCorrupt;
        err.style.display = "block";
        return;
      }
      btn.disabled = true;
      btn.textContent = C.localized(lang, "Descifrando...", "Decrypting...");
      try {
        const plain = await S.decryptBackupJson(rawText, pass);
        const parsed = S.parseBackupJson(plain);
        showImportModeModal(app, parsed.state, parsed.preview);
      } catch (e) {
        btn.disabled = false;
        btn.textContent = strings.decryptBtn;
        err.textContent = strings.wrongPasswordOrCorrupt;
        err.style.display = "block";
      }
    };
  }

  function showImportModeModal(app, importedState, preview) {
    const root = document.getElementById("modal-root");
    const state = app.state;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const pv = preview || {
      exportedAtMillis: 0,
      movementsCount: (importedState.movements || []).length,
      accountsCount: (importedState.accounts || []).length,
      categoriesCount: (importedState.categories || []).length,
      budgetsCount: (importedState.budgets || []).length,
      goalsCount: (importedState.goals || []).length,
      debtsCount: (importedState.debts || []).length,
      recurringCount: (importedState.recurringRules || []).length
    };

    root.innerHTML = sheetWrap(C.localized(lang, "Importar respaldo JSON", "Import JSON backup"), `
      <div class="stack-col">
        ${pv.exportedAtMillis ? `
          <div class="text-xs muted">${C.localized(lang, "Exportado el:", "Exported at:")} ${D.formatTimestamp(pv.exportedAtMillis, s.dateFormat)}</div>
        ` : ""}
        <div class="grid-3 text-xs">
          <div class="card-tonal" style="padding:8px 10px;border-radius:12px;"><span class="muted">${M.esc(strings.movementsTab)}</span><div class="mono" style="font-size:15px;font-weight:800;">${pv.movementsCount}</div></div>
          <div class="card-tonal" style="padding:8px 10px;border-radius:12px;"><span class="muted">${M.esc(strings.accountsTab)}</span><div class="mono" style="font-size:15px;font-weight:800;">${pv.accountsCount}</div></div>
          <div class="card-tonal" style="padding:8px 10px;border-radius:12px;"><span class="muted">${M.esc(strings.budgetsTitle)}</span><div class="mono" style="font-size:15px;font-weight:800;">${pv.budgetsCount}</div></div>
          <div class="card-tonal" style="padding:8px 10px;border-radius:12px;"><span class="muted">${M.esc(strings.goalsTitle)}</span><div class="mono" style="font-size:15px;font-weight:800;">${pv.goalsCount}</div></div>
          <div class="card-tonal" style="padding:8px 10px;border-radius:12px;"><span class="muted">${M.esc(strings.debtsTitle)}</span><div class="mono" style="font-size:15px;font-weight:800;">${pv.debtsCount}</div></div>
          <div class="card-tonal" style="padding:8px 10px;border-radius:12px;"><span class="muted">${C.localized(lang, "Recurrentes", "Recurring")}</span><div class="mono" style="font-size:15px;font-weight:800;">${pv.recurringCount}</div></div>
        </div>
        <button id="imp-merge" class="btn btn-tonal">${C.localized(lang, "Combinar con datos actuales (Merge)", "Merge with current data")}</button>
        <button id="imp-replace" class="btn btn-danger">${C.localized(lang, "Reemplazar todo el historial (Replace)", "Replace all current data")}</button>
        <button class="btn btn-outlined" data-action="close-modal">${M.esc(strings.cancel)}</button>
      </div>
    `, 470);

    document.getElementById("imp-merge").onclick = () => {
      showSecurityConfirmModal({
        state,
        danger: false,
        title: C.localized(lang, "Confirmar combinación", "Confirm merge"),
        message: C.localized(lang, "¿Combinar los registros del archivo con tus datos actuales?", "Merge backup records into your current browser data?"),
        onConfirm: () => app.applyImportedState(importedState, true)
      });
    };
    document.getElementById("imp-replace").onclick = () => {
      showSecurityConfirmModal({
        state,
        danger: true,
        title: C.localized(lang, "Reemplazar todos los datos", "Replace all data"),
        message: C.localized(lang, "Esto sobrescribirá por completo tus datos actuales en localStorage.", "This will completely overwrite your current localStorage data."),
        onConfirm: () => app.applyImportedState(importedState, false)
      });
    };
  }

  function showPwaInstallInstructionsModal(app) {
    const root = document.getElementById("modal-root");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    root.innerHTML = sheetWrap(strings.iosInstallStepsTitle, `
      <div class="stack-col">
        <div style="display:flex;align-items:center;gap:12px;">
          <img src="assets/icon-192.png" alt="FinanZen" style="width:48px;height:48px;border-radius:14px;" />
          <div>
            <strong>FinanZen</strong>
            <div class="text-xs muted">${M.esc(strings.installAppTitle)}</div>
          </div>
        </div>
        <p class="text-sm" style="margin:0;">${M.esc(strings.iosInstallStepsBody)}</p>
        <div class="card-tonal text-xs muted" style="padding:10px 12px;border-radius:14px;line-height:1.5;">
          ${C.localized(
            lang,
            "• iOS Safari: Compartir (cuadro con flecha) → Añadir a pantalla de inicio.\n• Android Chrome: Menú ⋮ → Instalar aplicación.\n• Escritorio (Chrome/Edge): Ícono de instalar en la barra de direcciones (requiere HTTPS o localhost).",
            "• iOS Safari: Share button → Add to Home Screen.\n• Android Chrome: Menu ⋮ → Install app.\n• Desktop (Chrome/Edge): Install icon in address bar (requires HTTPS or localhost)."
          ).replace(/\n/g, "<br/>")}
        </div>
        <button class="btn btn-primary" data-action="close-modal">${M.esc(strings.accept)}</button>
      </div>
    `, 440);
  }

  // ---------- 6. Initial 5-Step Welcome Setup Wizard ----------
  function renderWizardOverlay(app) {
    const overlay = document.getElementById("wizard-overlay");
    const s = app.state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    let step = 0;

    const renderStep = () => {
      overlay.classList.remove("hidden");
      overlay.innerHTML = `
        <div class="card" style="width:min(520px,100%);padding:24px;">
          <div class="section-header" style="margin-bottom:14px;">
            <span class="badge badge-primary">${step + 1} / 5</span>
            <button id="wiz-skip" class="btn btn-text btn-sm">${C.localized(lang, "Omitir", "Skip")}</button>
          </div>
          <div class="progress-track" style="margin-bottom:18px;">
            <div class="progress-fill" style="width:${((step + 1) / 5) * 100}%;background:var(--fz-primary);"></div>
          </div>

          ${step === 0 ? `
            <div class="stack-col" style="text-align:center;align-items:center;">
              <img src="assets/img_app_icon.webp" alt="FinanZen" style="width:76px;height:76px;border-radius:20px;" />
              <h2 style="margin:4px 0;">${C.localized(lang, "¡Bienvenido a FinanZen Web!", "Welcome to FinanZen Web!")}</h2>
              <p class="text-sm muted" style="margin:0;">${C.localized(lang, "Tus finanzas 100% privadas en tu navegador, listas en móvil y escritorio.", "100% private browser finances, responsive on mobile and desktop.")}</p>
              <div class="field-group" style="width:100%;text-align:left;margin-top:8px;">
                <label class="field-label">${C.localized(lang, "¿Cómo te llamas?", "What's your name?")}</label>
                <input id="wiz-name" class="input" type="text" value="${M.esc(s.userName || "")}" placeholder="${C.localized(lang, "Ej: Laura", "e.g. Alex")}" />
              </div>
            </div>
          ` : ""}

          ${step === 1 ? `
            <div class="stack-col">
              <h3 style="margin:0;">${C.localized(lang, "Elige tu idioma", "Choose your language")}</h3>
              <div class="chip-wrap">
                ${M.LANGUAGE_META.map((lm) => `
                  <button type="button" class="chip ${s.language === lm.code ? "selected" : ""}" data-wiz-lang="${lm.code}">${M.esc(lm.nativeName)}</button>
                `).join("")}
              </div>
            </div>
          ` : ""}

          ${step === 2 ? `
            <div class="stack-col">
              <h3 style="margin:0;">${C.localized(lang, "Elige tu estilo visual", "Choose your visual theme")}</h3>
              <div class="grid-2">
                <button type="button" class="theme-preview-card ${s.visualTheme === "DEFAULT" ? "selected" : ""}" data-wiz-vis="DEFAULT">
                  <strong>${M.esc(strings.visualThemeDefault)}</strong>
                  <span class="text-xs muted">${M.esc(strings.visualThemeDefaultDesc)}</span>
                </button>
                <button type="button" class="theme-preview-card ${s.visualTheme === "PIXEL" ? "selected" : ""}" data-wiz-vis="PIXEL">
                  <strong>${M.esc(strings.visualThemePixel)}</strong>
                  <span class="text-xs muted">${M.esc(strings.visualThemePixelDesc)}</span>
                </button>
              </div>
            </div>
          ` : ""}

          ${step === 3 ? `
            <div class="stack-col">
              <h3 style="margin:0;">${C.localized(lang, "Divisa principal", "Primary currency")}</h3>
              <select id="wiz-cur" class="select">
                ${M.CURRENCIES.map((c) => `<option value="${c.code}" ${s.currencyCode === c.code ? "selected" : ""}>${c.code} (${c.defaultSymbol}) — ${M.esc(c.names[lang] || c.names.ES)}</option>`).join("")}
              </select>
            </div>
          ` : ""}

          ${step === 4 ? `
            <div class="stack-col">
              <h3 style="margin:0;">${C.localized(lang, "¿Cómo quieres empezar?", "How would you like to start?")}</h3>
              <button type="button" id="wiz-sample" class="btn btn-tonal">${M.esc(strings.loadSampleData)}</button>
              <button type="button" id="wiz-empty" class="btn btn-primary">${C.localized(lang, "Empezar desde cero", "Start fresh")}</button>
            </div>
          ` : ""}

          <div style="display:flex;justify-content:space-between;margin-top:20px;">
            <button type="button" id="wiz-prev" class="btn btn-outlined" ${step === 0 ? "disabled" : ""}>${M.esc(strings.back)}</button>
            ${step < 4 ? `<button type="button" id="wiz-next" class="btn btn-primary">${C.localized(lang, "Siguiente", "Next")}</button>` : "<span></span>"}
          </div>
        </div>
      `;

      const saveName = () => {
        const nm = document.getElementById("wiz-name");
        if (nm) app.updateSettings({ userName: nm.value.trim() }, true);
      };
      document.getElementById("wiz-skip").onclick = () => {
        saveName();
        overlay.classList.add("hidden");
        app.updateSettings({ initialSetupCompleted: true });
      };
      document.getElementById("wiz-prev").onclick = () => { if (step > 0) { step--; renderStep(); } };
      const nextBtn = document.getElementById("wiz-next");
      if (nextBtn) nextBtn.onclick = () => { saveName(); step++; renderStep(); };

      overlay.querySelectorAll("[data-wiz-lang]").forEach((el) => {
        el.onclick = () => { app.updateSettings({ language: el.dataset.wizLang }, true); renderStep(); };
      });
      overlay.querySelectorAll("[data-wiz-vis]").forEach((el) => {
        el.onclick = () => { app.updateSettings({ visualTheme: el.dataset.wizVis }, true); renderStep(); };
      });
      const curSel = document.getElementById("wiz-cur");
      if (curSel) {
        curSel.onchange = () => {
          const opt = F.currencyOption(curSel.value);
          app.updateSettings({ currencyCode: opt.code, currencySymbol: opt.defaultSymbol }, true);
        };
      }
      const smp = document.getElementById("wiz-sample");
      if (smp) smp.onclick = () => {
        overlay.classList.add("hidden");
        app.loadSampleDataDirect();
      };
      const emp = document.getElementById("wiz-empty");
      if (emp) emp.onclick = () => {
        overlay.classList.add("hidden");
        app.updateSettings({ initialSetupCompleted: true });
      };
    };

    renderStep();
  }

  function buildPrintStatement(state, ui) {
    const el = document.getElementById("print-report");
    if (!el) return;
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const sum = C.computePeriodSummary(ui.analyticsPeriod, ui.analyticsAnchorKey, state, ui.analyticsCustomStart, ui.analyticsCustomEnd);
    el.innerHTML = `
      <h1>FinanZen · ${M.esc(strings.summariesTitle)}</h1>
      <p>${M.esc(sum.periodLabel)} · ${D.formatDate(D.todayKey(), s.dateFormat)}</p>
      <hr />
      <p><strong>${M.esc(strings.totalIncomeLabel)}:</strong> ${F.formatMoney(sum.totalIncome, s)}</p>
      <p><strong>${M.esc(strings.totalExpenseLabel)}:</strong> ${F.formatMoney(sum.totalExpense, s)}</p>
      <p><strong>${M.esc(strings.netBalanceLabel)}:</strong> ${F.formatMoney(sum.netBalance, s)}</p>
      <p>${M.esc(sum.insightText)}</p>
      <h3>${M.esc(strings.top5Categories)}</h3>
      <ul>
        ${sum.topCategories.map((c) => `<li>${M.esc(c.name)}: ${F.formatMoney(c.amount, s)} (${c.pct.toFixed(1)}%)</li>`).join("")}
      </ul>
    `;
  }

  FZ.Modals = {
    showSecurityConfirmModal,
    showQuickMovementModal,
    showMovementEditorModal,
    showFxExchangeModal,
    showCubaConverterModal,
    showFiltersModal,
    showAccountModal,
    showBudgetModal,
    showSuggestLimitsModal,
    showGoalModal,
    showGoalTxModal,
    showDebtModal,
    showDebtPaymentModal,
    showCategoryModal,
    showRecurringModal,
    showPinSetupModal,
    showChartsCatalogModal,
    showBulkRecategorizeModal,
    showEncryptedBackupExportModal,
    showEncryptedBackupPasswordModal,
    showImportModeModal,
    showPwaInstallInstructionsModal,
    renderWizardOverlay,
    buildPrintStatement
  };
})(window);
