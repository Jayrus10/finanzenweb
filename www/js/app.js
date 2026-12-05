(function (global) {
  "use strict";

  const FZ = (global.FinanZen = global.FinanZen || {});
  const M = FZ.Models;
  const I = FZ.I18n;
  const C = FZ.Calc;
  const S = FZ.Storage;
  const D = I.DateUtils;
  const F = I.FormatUtils;

  const App = {
    state: null,
    ui: {
      tab: M.AppTab.HOME,
      drawerOpen: false,
      pinUnlocked: false,
      homeHealthExpanded: false,
      homeChartHoverIdx: -1,
      analyticsChartHoverIdx: -1,
      movementsSubTab: "MOVEMENTS",
      multiSelectMode: false,
      selectedMovementIds: new Set(),
      filter: C.defaultFilterState(),
      analyticsSubTab: "SUMMARIES",
      analyticsPeriod: M.SummaryPeriod.MONTHLY,
      analyticsAnchorKey: D.todayKey(),
      analyticsCustomStart: null,
      analyticsCustomEnd: null,
      selectedChartKind: M.ChartKind.INCOME_VS_EXPENSE,
      trendCategoryId: "cat_exp_food",
      budgetMonthKey: D.currentMonthKey(),
      debtPayoffMethod: M.DebtPayoffMethod.AVALANCHE,
      debtMonthlyBudget: null,
      debtPlannerExpanded: true,
      showAmortizationTable: false,
      tipsSubTab: "TIPS",
      aiChatHistory: [],
      aiLoading: false,
      settingsSub: null,
      settingsSearch: "",
      orgTab: "CATEGORIES",
      tourStep: -1,
      undoStack: null,
      deferredInstallPrompt: null,
      isStandalone: Boolean((global.matchMedia && global.matchMedia("(display-mode: standalone)").matches) || global.navigator.standalone === true),
      dismissedInstallBanner: false,
      pendingShortcutAction: null
    },

    init() {
      const loaded = S.loadState();
      const mat = S.materializeRecurringRules(loaded);
      const carry = S.ensureCurrentMonthBudgetsCarryOver(mat.state);
      this.state = carry.state;
      if (mat.addedCount > 0 || carry.addedCount > 0) S.saveState(this.state);
      this.ui.aiChatHistory = S.loadAiHistory();
      this.ui.pinUnlocked = !Boolean(this.state.settings.pinHash);

      if (global.location && global.location.search) {
        try {
          const sp = new URLSearchParams(global.location.search);
          const tabParam = sp.get("tab");
          const actionParam = sp.get("action");
          if (tabParam && M.AppTab[tabParam]) this.ui.tab = M.AppTab[tabParam];
          if (actionParam === "new-movement") this.ui.pendingShortcutAction = "new-movement";
        } catch (_) {}
      }

      if ("serviceWorker" in navigator && global.location && global.location.protocol !== "file:") {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
      }

      this.applyTheme();
      this.bindGlobalEvents();
      this.renderAll();
      this.runSplashSequence();
    },

    runPendingShortcutIfReady() {
      if (!this.ui.pendingShortcutAction) return;
      const act = this.ui.pendingShortcutAction;
      this.ui.pendingShortcutAction = null;
      if (act === "new-movement") {
        FZ.Modals.showQuickMovementModal(this, M.MovementType.EXPENSE);
      }
    },

    applyTheme() {
      const s = this.state.settings;
      const root = document.documentElement;
      root.dataset.visual = s.visualTheme === M.AppVisualTheme.PIXEL ? "PIXEL" : "DEFAULT";

      let mode = s.themeMode || M.ThemeMode.SYSTEM;
      if (mode === M.ThemeMode.SYSTEM) {
        mode = global.matchMedia && global.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      } else {
        mode = mode === M.ThemeMode.DARK ? "dark" : "light";
      }
      root.dataset.mode = mode;
      root.lang = (M.LANGUAGE_META.find((l) => l.code === s.language) || { iso: "es" }).iso;
    },

    runSplashSequence() {
      const splash = document.getElementById("splash-overlay");
      const fill = document.getElementById("splash-progress-fill");
      const sub = document.getElementById("splash-subtitle");
      if (sub) sub.textContent = I.stringsFor(this.state.settings.language).appSubtitle;
      if (fill) {
        requestAnimationFrame(() => { fill.style.width = "100%"; });
      }
      setTimeout(() => {
        if (splash) {
          splash.classList.add("fade-out");
          setTimeout(() => splash.classList.add("hidden"), 290);
        }
        if (!this.ui.pinUnlocked) {
          this.renderPinGate();
        } else if (!this.state.settings.initialSetupCompleted && (this.state.movements || []).length === 0) {
          FZ.Modals.renderWizardOverlay(this);
        } else {
          this.runPendingShortcutIfReady();
        }
      }, 650);
    },

    renderPinGate() {
      const overlay = document.getElementById("pin-overlay");
      const s = this.state.settings;
      const strings = I.stringsFor(s.language);
      const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
      let typed = "";
      let errMsg = "";

      const draw = () => {
        overlay.classList.remove("hidden");
        overlay.innerHTML = `
          <div class="pin-card">
            <span class="cat-badge" style="width:62px;height:62px;border-radius:20px;background:var(--fz-primary-container);color:var(--fz-primary);">
              ${M.iconSvg("lock", 30, isPixel, true)}
            </span>
            <div>
              <h2 style="margin:0 0 6px;">${M.esc(strings.pinProtectedTitle)}</h2>
              <p class="text-sm muted" style="margin:0;">${M.esc(strings.pinPrompt)}</p>
            </div>
            <div class="pin-dots">
              ${[0, 1, 2, 3].map((i) => `<span class="pin-dot ${i < typed.length ? "filled" : ""}"></span>`).join("")}
            </div>
            ${errMsg ? `<div class="text-xs" style="color:var(--fz-expense);font-weight:700;">${M.esc(errMsg)}</div>` : ""}
            <div class="keypad-grid">
              ${["1","2","3","4","5","6","7","8","9","","0","DEL"].map((k) =>
                k === "" ? `<span></span>` : `<button type="button" class="keypad-key" data-pin-key="${k}">${k === "DEL" ? M.iconSvg("backspace", 20, isPixel, true) : k}</button>`
              ).join("")}
            </div>
          </div>
        `;
        overlay.querySelectorAll("[data-pin-key]").forEach((btn) => {
          btn.onclick = () => {
            const k = btn.dataset.pinKey;
            errMsg = "";
            if (k === "DEL") typed = typed.slice(0, -1);
            else if (typed.length < 4) typed += k;
            if (typed.length === 4) {
              if (S.verifyPin(typed, s)) {
                this.ui.pinUnlocked = true;
                overlay.classList.add("hidden");
                overlay.innerHTML = "";
                if (!s.initialSetupCompleted && (this.state.movements || []).length === 0) {
                  FZ.Modals.renderWizardOverlay(this);
                } else {
                  this.runPendingShortcutIfReady();
                }
                return;
              }
              errMsg = strings.pinIncorrect;
              typed = "";
            }
            draw();
          };
        });
      };
      draw();
    },

    persistAndRender(skipSave) {
      if (!skipSave) S.saveState(this.state);
      this.applyTheme();
      this.renderAll();
    },

    toast(message, undoFn) {
      const root = document.getElementById("toast-root");
      if (!root) return;
      const strings = I.stringsFor(this.state.settings.language);
      const item = document.createElement("div");
      item.className = "toast-item";
      item.innerHTML = `<span>${M.esc(message)}</span>${undoFn ? `<button type="button" class="btn btn-text btn-sm" style="color:#60A5FA;">${M.esc(strings.undo)}</button>` : ""}`;
      if (undoFn) {
        item.querySelector("button").onclick = () => {
          undoFn();
          item.remove();
        };
      }
      root.innerHTML = "";
      root.appendChild(item);
      setTimeout(() => { if (item.parentNode) item.remove(); }, undoFn ? 5000 : 3200);
    },

    // ---------- Mutations ----------
    updateSettings(patch, skipSave) {
      this.state.settings = Object.assign({}, this.state.settings, patch);
      this.persistAndRender(skipSave);
    },

    saveMovement(item, replaceId) {
      const movs = (this.state.movements || []).slice();
      if (replaceId) {
        const idx = movs.findIndex((m) => m.id === replaceId);
        if (idx >= 0) movs[idx] = item;
        else movs.unshift(item);
      } else {
        movs.unshift(item);
      }
      this.state.movements = movs;
      this.state.hasManualData = true;
      this.state.settings.initialSetupCompleted = true;
      this.persistAndRender();
      this.toast(C.localized(this.state.settings.language, "Movimiento guardado", "Transaction saved"));
    },

    saveSplitMovements(items) {
      this.state.movements = [...items, ...(this.state.movements || [])];
      this.state.hasManualData = true;
      this.state.settings.initialSetupCompleted = true;
      this.persistAndRender();
      this.toast(C.localized(this.state.settings.language, `Se guardaron ${items.length} partes`, `Saved ${items.length} split lines`));
    },

    deleteMovements(ids) {
      const prev = (this.state.movements || []).slice();
      const set = new Set(ids);
      this.state.movements = prev.filter((m) => !set.has(m.id));
      this.ui.selectedMovementIds.clear();
      this.ui.multiSelectMode = false;
      this.persistAndRender();
      this.toast(
        C.localized(this.state.settings.language, "Eliminado", "Deleted"),
        () => {
          this.state.movements = prev;
          this.persistAndRender();
        }
      );
    },

    bulkRecategorize(catId) {
      const set = this.ui.selectedMovementIds;
      this.state.movements = (this.state.movements || []).map((m) =>
        set.has(m.id) ? Object.assign({}, m, { categoryId: catId }) : m
      );
      this.ui.selectedMovementIds.clear();
      this.ui.multiSelectMode = false;
      this.persistAndRender();
      this.toast(C.localized(this.state.settings.language, "Categoría actualizada", "Category updated"));
    },

    applyBudgetRebalance(reb) {
      if (!reb || !reb.donorBudgetId || !reb.targetBudgetId) return;
      const amt = F.round2(Math.max(0, Number(reb.transferAmount) || 0));
      if (amt <= 0) return;
      this.state.budgets = (this.state.budgets || []).map((b) => {
        if (b.id === reb.donorBudgetId) return Object.assign({}, b, { limitAmount: F.round2(Math.max(0, (Number(b.limitAmount) || 0) - amt)) });
        if (b.id === reb.targetBudgetId) return Object.assign({}, b, { limitAmount: F.round2((Number(b.limitAmount) || 0) + amt) });
        return b;
      });
      this.persistAndRender();
      this.toast(C.localized(this.state.settings.language, "Presupuesto rebalanceado", "Budget rebalanced"));
    },

    saveAccount(acc) {
      const list = (this.state.accounts || []).slice();
      const idx = list.findIndex((a) => a.id === acc.id);
      if (idx >= 0) list[idx] = acc; else list.push(acc);
      this.state.accounts = list;
      this.state.hasManualData = true;
      this.persistAndRender();
    },

    deleteAccount(id) {
      if ((this.state.accounts || []).length <= 1) return;
      this.state.accounts = this.state.accounts.filter((a) => a.id !== id);
      this.persistAndRender();
    },

    saveBudget(b) {
      const list = (this.state.budgets || []).slice();
      const idx = list.findIndex((x) => x.id === b.id || (x.monthKey === b.monthKey && x.categoryId === b.categoryId));
      if (idx >= 0) list[idx] = Object.assign({}, list[idx], b);
      else list.push(b);
      this.state.budgets = list;
      this.persistAndRender();
    },

    deleteBudget(id) {
      this.state.budgets = (this.state.budgets || []).filter((b) => b.id !== id);
      this.persistAndRender();
    },

    applySuggestedBudgets(mk, income, list) {
      const others = (this.state.budgets || []).filter((b) => b.monthKey !== mk);
      const next = [
        { id: "b_glob_" + mk, monthKey: mk, categoryId: null, limitAmount: F.round2(income * 0.8), autoCarryover: false },
        ...list.map((item) => ({
          id: "b_" + mk + "_" + item.categoryId,
          monthKey: mk,
          categoryId: item.categoryId,
          limitAmount: item.suggestedLimit,
          autoCarryover: false
        }))
      ];
      this.state.budgets = [...others, ...next];
      this.persistAndRender();
      this.toast(C.localized(this.state.settings.language, "Límites 50/30/20 aplicados", "50/30/20 limits applied"));
    },

    saveGoal(g) {
      const list = (this.state.goals || []).slice();
      const idx = list.findIndex((x) => x.id === g.id);
      if (idx >= 0) list[idx] = g; else list.push(g);
      this.state.goals = list;
      this.state.hasManualData = true;
      this.persistAndRender();
    },

    adjustGoalAmount(id, delta, linkedAccountId) {
      const goal = (this.state.goals || []).find((g) => g.id === id);
      if (!goal) return;
      const s = this.state.settings;
      const cleanDelta = F.round2(Number(delta) || 0);
      this.state.goals = (this.state.goals || []).map((g) =>
        g.id === id ? Object.assign({}, g, { currentAmount: F.round2(Math.max(0, (Number(g.currentAmount) || 0) + cleanDelta)) }) : g
      );

      if (linkedAccountId && Math.abs(cleanDelta) > 0.005) {
        const isDeposit = cleanDelta > 0;
        const absAmt = F.round2(Math.abs(cleanDelta));
        const gCur = F.effectiveCurrencyCode(goal.currencyCode, s);
        const primary = String(s.currencyCode || "USD").toUpperCase();
        const fxRate = gCur !== primary ? C.computeConversionRate(gCur, primary, s) : null;
        this.state.movements = [{
          id: "mov_goal_" + M.uuid(),
          type: isDeposit ? M.MovementType.EXPENSE : M.MovementType.INCOME,
          amount: absAmt,
          currencyCode: goal.currencyCode || null,
          fxRateToPrimary: fxRate,
          convertedToAmount: null,
          categoryId: isDeposit ? "cat_exp_savings" : "cat_inc_other",
          subcategory: goal.title || "",
          accountId: linkedAccountId,
          toAccountId: null,
          nature: isDeposit ? M.ExpenseNature.SAVINGS_INVESTMENT : M.ExpenseNature.NECESSARY,
          paymentMethod: M.PaymentMethod.TRANSFER,
          dateKey: D.todayKey(),
          description: goal.title || C.localized(s.language, "Movimiento de meta", "Goal transaction"),
          note: "",
          tags: [],
          isRecurringInstance: false,
          recurringRuleId: null,
          createdAtMillis: Date.now()
        }, ...(this.state.movements || [])];
        this.state.hasManualData = true;
      }

      this.persistAndRender();
      this.toast(cleanDelta >= 0
        ? C.localized(s.language, "Aporte registrado en la meta", "Goal contribution saved")
        : C.localized(s.language, "Retiro registrado en la meta", "Goal withdrawal saved"));
    },

    deleteGoal(id) {
      this.state.goals = (this.state.goals || []).filter((g) => g.id !== id);
      this.persistAndRender();
    },

    saveDebt(d) {
      const list = (this.state.debts || []).slice();
      const idx = list.findIndex((x) => x.id === d.id);
      if (idx >= 0) list[idx] = d; else list.push(d);
      this.state.debts = list;
      this.state.hasManualData = true;
      this.persistAndRender();
    },

    recordDebtPayment(debtId, amt, accId, countTowardDebtGoal) {
      const debt = (this.state.debts || []).find((d) => d.id === debtId);
      if (!debt) return;
      const s = this.state.settings;
      const lang = s.language || "ES";
      const curRem = Math.max(0, Number(debt.remainingAmount) || 0);
      const clamped = F.round2(Math.min(curRem, Math.max(0, Number(amt) || 0)));
      if (clamped <= 0) return;

      const dCur = F.effectiveCurrencyCode(debt.currencyCode, s);
      const isInUseOwed = debt.kind === M.DebtKind.OWED_BY_ME && debt.isInUse && debt.accountId;

      if (isInUseOwed) {
        const sourceId = accId || debt.accountId;
        if (sourceId !== debt.accountId) {
          const check = C.checkSpendAvailability(sourceId, clamped, dCur, null, this.state);
          if (!check.ok) {
            this.toast(C.localized(lang, "Saldo insuficiente en la cuenta seleccionada", "Insufficient funds in selected account"));
            return;
          }
          const srcAcc = (this.state.accounts || []).find((a) => a.id === sourceId);
          const dstAcc = (this.state.accounts || []).find((a) => a.id === debt.accountId);
          const srcCur = F.effectiveCurrencyCode(srcAcc && srcAcc.currencyCode, s);
          const dstCur = F.effectiveCurrencyCode(dstAcc && dstAcc.currencyCode, s);
          const conv = dstCur !== dCur ? C.convertAmount(clamped, dCur, dstCur, s) : null;
          const primary = String(s.currencyCode || "USD").toUpperCase();
          this.state.movements = [{
            id: "mov_dp_" + M.uuid(),
            type: M.MovementType.TRANSFER,
            amount: dCur === srcCur ? clamped : C.convertAmount(clamped, dCur, srcCur, s),
            currencyCode: srcAcc && srcAcc.currencyCode ? srcAcc.currencyCode : debt.currencyCode || null,
            fxRateToPrimary: srcCur !== primary ? C.computeConversionRate(srcCur, primary, s) : null,
            convertedToAmount: conv || (dstCur !== srcCur ? C.convertAmount(clamped, dCur, dstCur, s) : null),
            categoryId: "cat_exp_debts",
            subcategory: debt.personName || debt.title || "",
            accountId: sourceId,
            toAccountId: debt.accountId,
            nature: M.ExpenseNature.NECESSARY,
            paymentMethod: M.PaymentMethod.TRANSFER,
            dateKey: D.todayKey(),
            description: `${C.localized(lang, "Abono deuda", "Debt payment")}: ${debt.title}`,
            note: "",
            tags: [],
            isRecurringInstance: false,
            recurringRuleId: null,
            createdAtMillis: Date.now()
          }, ...(this.state.movements || [])];
        } else {
          const nextRemProbe = F.round2(Math.max(0, curRem - clamped));
          const simulated = Object.assign({}, debt, { remainingAmount: nextRemProbe, isSettled: nextRemProbe <= 0.01 });
          const err = C.validateInUseDebtChange(this.state.accounts, this.state.movements, this.state.debts, debt, simulated, s);
          if (err) {
            this.toast(C.localized(
              lang,
              `Faltan ${F.formatMoneyInCurrency(err.deficitInAccountCurrency, err.accountCurrencyCode, s)} en ${err.account.name} para cubrir este abono`,
              `${err.account.name} is short ${F.formatMoneyInCurrency(err.deficitInAccountCurrency, err.accountCurrencyCode, s)} to cover this payment`
            ));
            return;
          }
        }
      } else if (accId) {
        if (debt.kind === M.DebtKind.OWED_BY_ME) {
          const check = C.checkSpendAvailability(accId, clamped, dCur, null, this.state);
          if (!check.ok) {
            this.toast(C.localized(lang, "Saldo insuficiente en la cuenta seleccionada", "Insufficient funds in selected account"));
            return;
          }
        }
        const primary = String(s.currencyCode || "USD").toUpperCase();
        this.state.movements = [{
          id: "mov_dp_" + M.uuid(),
          type: debt.kind === M.DebtKind.OWED_BY_ME ? M.MovementType.EXPENSE : M.MovementType.INCOME,
          amount: clamped,
          currencyCode: debt.currencyCode || null,
          fxRateToPrimary: dCur !== primary ? C.computeConversionRate(dCur, primary, s) : null,
          convertedToAmount: null,
          categoryId: debt.kind === M.DebtKind.OWED_BY_ME ? "cat_exp_debts" : "cat_inc_other",
          subcategory: debt.personName || "",
          accountId: accId,
          toAccountId: null,
          nature: M.ExpenseNature.NECESSARY,
          paymentMethod: M.PaymentMethod.TRANSFER,
          dateKey: D.todayKey(),
          description: `${C.localized(lang, "Abono", "Payment")}: ${debt.title}`,
          note: "",
          tags: [],
          isRecurringInstance: false,
          recurringRuleId: null,
          createdAtMillis: Date.now()
        }, ...(this.state.movements || [])];
      }

      const newRem = F.round2(Math.max(0, curRem - clamped));
      this.state.debts = this.state.debts.map((d) =>
        d.id === debtId ? Object.assign({}, d, { remainingAmount: newRem, isSettled: newRem <= 0.01 }) : d
      );

      let syncedGoalTitle = "";
      if (debt.kind === M.DebtKind.OWED_BY_ME && countTowardDebtGoal) {
        const allGoals = this.state.goals || [];
        const targetGoal = allGoals.find((g) => g.isDebtGoal && Number(g.currentAmount) < Number(g.targetAmount))
          || allGoals.find((g) => g.isDebtGoal);
        if (targetGoal) {
          const gCur = F.effectiveCurrencyCode(targetGoal.currencyCode, s);
          const addToGoal = dCur === gCur ? clamped : C.convertAmount(clamped, dCur, gCur, s);
          this.state.goals = allGoals.map((g) =>
            g.id === targetGoal.id ? Object.assign({}, g, { currentAmount: F.round2((Number(g.currentAmount) || 0) + addToGoal) }) : g
          );
          syncedGoalTitle = targetGoal.title;
        }
      }

      this.state.hasManualData = true;
      this.persistAndRender();
      this.toast(syncedGoalTitle
        ? C.localized(lang, `Abono registrado y sumado a "${syncedGoalTitle}"`, `Payment recorded & synced to "${syncedGoalTitle}"`)
        : C.localized(lang, "Abono registrado", "Payment recorded"));
    },

    deleteDebt(id) {
      const existing = (this.state.debts || []).find((d) => d.id === id);
      const s = this.state.settings;
      const err = C.validateInUseDebtChange(this.state.accounts, this.state.movements, this.state.debts, existing, null, s);
      if (err) {
        this.toast(C.localized(
          s.language,
          `No se puede eliminar: parte de este dinero ya fue gastado en ${err.account.name} (faltan ${F.formatMoneyInCurrency(err.deficitInAccountCurrency, err.accountCurrencyCode, s)})`,
          `Cannot delete: borrowed funds were spent in ${err.account.name} (${F.formatMoneyInCurrency(err.deficitInAccountCurrency, err.accountCurrencyCode, s)} short)`
        ));
        return;
      }
      this.state.debts = (this.state.debts || []).filter((d) => d.id !== id);
      this.persistAndRender();
    },

    saveCategory(cat) {
      const list = (this.state.categories || []).slice();
      const idx = list.findIndex((c) => c.id === cat.id);
      if (idx >= 0) list[idx] = cat; else list.push(cat);
      this.state.categories = list;
      this.persistAndRender();
    },

    deleteCategory(id) {
      this.state.categories = (this.state.categories || []).filter((c) => c.id !== id);
      this.persistAndRender();
    },

    saveRecurringRule(r) {
      this.state.recurringRules = [...(this.state.recurringRules || []), r];
      this.persistAndRender();
    },

    setFilter(nextFilter) {
      this.ui.filter = nextFilter;
      this.renderMain();
    },

    selectChartKind(kind) {
      this.ui.selectedChartKind = kind;
      this.ui.analyticsChartHoverIdx = -1;
      this.renderMain();
    },

    loadSampleDataDirect() {
      const generated = S.generate12MonthsSample(this.state.settings);
      this.state = generated;
      this.persistAndRender();
      this.toast(C.localized(this.state.settings.language, "12 meses de ejemplo cargados", "12-month sample loaded"));
    },

    applyImportedState(imported, merge) {
      const base = merge
        ? S.mergeStates(this.state, imported)
        : Object.assign({}, imported, {
            settings: Object.assign({}, this.state.settings, imported.settings || {}, {
              pinHash: this.state.settings.pinHash,
              pinSalt: this.state.settings.pinSalt
            })
          });
      const mat = S.materializeRecurringRules(base);
      const carry = S.ensureCurrentMonthBudgetsCarryOver(mat.state);
      this.state = carry.state;
      const cats = this.state.categories || [];
      if (!cats.some((c) => c.id === this.ui.trendCategoryId) && cats.length) {
        const expCat = cats.find((c) => c.type === M.MovementType.EXPENSE) || cats[0];
        this.ui.trendCategoryId = expCat.id;
      }
      this.persistAndRender();
      this.toast(C.localized(this.state.settings.language, "Respaldo importado correctamente", "Backup imported successfully"));
    },

    // ---------- Rendering Chrome + Active Screen ----------
    renderAll() {
      this.renderTopBar();
      this.renderNavRail();
      this.renderBottomNav();
      this.renderDrawer();
      this.renderFab();
      this.renderMain();
      this.renderTourOverlay();
    },

    renderTopBar() {
      const el = document.getElementById("top-bar");
      const s = this.state.settings;
      const lang = s.language || "ES";
      const strings = I.stringsFor(lang);
      const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
      const isDark = document.documentElement.dataset.mode === "dark";

      el.innerHTML = `
        <div class="top-bar-left">
          <button class="icon-btn mobile-menu-btn" data-action="toggle-drawer" aria-label="Menu">${M.iconSvg("menu", 22, isPixel, true)}</button>
          <img src="assets/img_app_icon.webp" alt="FinanZen" style="width:28px;height:28px;border-radius:8px;object-fit:cover;" />
          <h1 class="top-bar-title">${M.esc(strings.tabs[this.ui.tab] || "FinanZen")}</h1>
        </div>
        <div class="top-bar-actions">
          <button class="icon-btn" data-action="toggle-privacy" title="${M.esc(s.privacyMode ? strings.showBalances : strings.hideBalances)}" aria-label="${M.esc(s.privacyMode ? strings.showBalances : strings.hideBalances)}">
            ${M.iconSvg(s.privacyMode ? "eye_off" : "eye", 20, isPixel, true)}
          </button>
          <button class="icon-btn" data-action="cycle-theme-mode" title="${M.esc(strings.changeTheme)}" aria-label="${M.esc(strings.changeTheme)}">
            ${M.iconSvg(isDark ? "sun" : "moon", 20, isPixel, true)}
          </button>
          <span class="badge badge-primary desktop-only-pill">${M.esc(s.currencyCode)}</span>
        </div>
      `;
    },

    renderNavRail() {
      const el = document.getElementById("nav-rail");
      const s = this.state.settings;
      const strings = I.stringsFor(s.language);
      const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;

      el.innerHTML = `
        <div class="rail-brand">
          <img src="assets/img_app_icon.webp" alt="FinanZen" />
          <div class="rail-brand-text">
            <strong>FinanZen</strong>
            <small>v1.3.0 Web</small>
          </div>
        </div>
        <button class="rail-fab-btn" data-action="open-quick-mov" aria-label="${M.esc(strings.addMovement)}">
          ${M.iconSvg("add", 20, isPixel, true)}
          <span class="rail-fab-label">${M.esc(strings.newBtn)}</span>
        </button>
        ${M.ALL_TABS.map((t) => `
          <button class="rail-item ${this.ui.tab === t ? "active" : ""}" data-action="go-tab" data-tab="${t}">
            ${M.iconSvg(M.tabIconKey(t), 20, isPixel, this.ui.tab === t)}
            <span>${M.esc(strings.tabs[t])}</span>
          </button>
        `).join("")}
      `;
    },

    renderBottomNav() {
      const el = document.getElementById("bottom-nav");
      const s = this.state.settings;
      const strings = I.stringsFor(s.language);
      const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
      const primaryTabs = [M.AppTab.HOME, M.AppTab.MOVEMENTS, M.AppTab.ANALYTICS, M.AppTab.BUDGETS];
      const inMore = !primaryTabs.includes(this.ui.tab);

      el.innerHTML = [
        ...primaryTabs.slice(0, 3).map((t) => {
          const act = this.ui.tab === t;
          return `
            <button class="bottom-nav-btn ${act ? "active" : ""}" data-action="go-tab" data-tab="${t}">
              <span class="bottom-nav-indicator">${M.iconSvg(M.tabIconKey(t), 20, isPixel, act)}</span>
              <span>${M.esc(strings.shortTabs[t])}</span>
            </button>
          `;
        }),
        `
          <button class="bottom-nav-btn ${inMore ? "active" : ""}" data-action="toggle-drawer">
            <span class="bottom-nav-indicator">${M.iconSvg("more", 20, isPixel, inMore)}</span>
            <span>${M.esc(strings.moreLabel)}</span>
          </button>
        `
      ].join("");
    },

    renderDrawer() {
      const dr = document.getElementById("app-drawer");
      const bd = document.getElementById("drawer-backdrop");
      const s = this.state.settings;
      const strings = I.stringsFor(s.language);
      const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;

      dr.classList.toggle("open", this.ui.drawerOpen);
      bd.classList.toggle("hidden", !this.ui.drawerOpen);

      dr.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;padding:6px 10px 12px;">
          <img src="assets/img_app_icon.webp" alt="FinanZen" style="width:42px;height:42px;border-radius:12px;object-fit:cover;" />
          <div style="flex:1;min-width:0;">
            <strong style="font-size:16px;">FinanZen</strong>
            <div class="text-xs muted">${M.esc(strings.appSubtitle)}</div>
          </div>
          <button class="icon-btn" data-action="close-drawer" aria-label="Close">${M.iconSvg("close", 20, isPixel, true)}</button>
        </div>
        <div class="drawer-divider"></div>
        <div class="drawer-section-label">${M.esc(strings.allSections)}</div>
        ${M.ALL_TABS.map((t) => `
          <button class="drawer-item ${this.ui.tab === t ? "active" : ""}" data-action="go-tab" data-tab="${t}">
            ${M.iconSvg(M.tabIconKey(t), 20, isPixel, this.ui.tab === t)}
            <span>${M.esc(strings.tabs[t])}</span>
          </button>
        `).join("")}
        ${!this.ui.isStandalone ? `
          <div class="drawer-divider"></div>
          <button class="drawer-item" data-action="install-pwa">
            ${M.iconSvg("download", 20, isPixel, true)}
            <span>${M.esc(strings.installAppBtn)}</span>
          </button>
        ` : ""}
      `;
    },

    renderFab() {
      const fab = document.getElementById("main-fab");
      const strings = I.stringsFor(this.state.settings.language);
      const isPixel = this.state.settings.visualTheme === M.AppVisualTheme.PIXEL;
      const hide = this.ui.tab === M.AppTab.SETTINGS;
      fab.classList.toggle("fab-hidden", hide);
      fab.innerHTML = `${M.iconSvg("add", 22, isPixel, true)} <span>${M.esc(strings.newBtn)}</span>`;
      fab.onclick = () => FZ.Modals.showQuickMovementModal(this, M.MovementType.EXPENSE);
    },

    renderMain() {
      const main = document.getElementById("main-content");
      let html = "";
      switch (this.ui.tab) {
        case M.AppTab.HOME:
          html = FZ.ScreensCore.renderHomeScreen(this.state, this.ui);
          break;
        case M.AppTab.MOVEMENTS:
          html = FZ.ScreensCore.renderMovementsScreen(this.state, this.ui);
          break;
        case M.AppTab.ANALYTICS:
          html = FZ.ScreensCore.renderAnalyticsScreen(this.state, this.ui);
          break;
        case M.AppTab.BUDGETS:
          html = FZ.ScreensSecondary.renderBudgetsScreen(this.state, this.ui);
          break;
        case M.AppTab.GOALS:
          html = FZ.ScreensSecondary.renderGoalsScreen(this.state, this.ui);
          break;
        case M.AppTab.DEBTS:
          html = FZ.ScreensSecondary.renderDebtsScreen(this.state, this.ui);
          break;
        case M.AppTab.TIPS:
          html = FZ.ScreensSecondary.renderTipsScreen(this.state, this.ui);
          break;
        case M.AppTab.SETTINGS:
          html = FZ.ScreensSecondary.renderSettingsScreen(this.state, this.ui);
          break;
      }
      main.innerHTML = html;
      this.drawActiveCanvases();
      this.bindDynamicInputs();
    },

    drawActiveCanvases() {
      const s = this.state.settings;
      if (this.ui.tab === M.AppTab.HOME) {
        const cv = document.getElementById("home-quick30-canvas");
        const tip = document.getElementById("home-chart-tooltip");
        if (cv) {
          const days = FZ.ChartDataSets.buildQuick30DaysChart(this.state);
          const paint = (idx) => FZ.Charts.renderQuick30Chart(cv, days, s, tip, idx);
          paint(this.ui.homeChartHoverIdx);
          FZ.Charts.attachCanvasPointer(cv, (idx) => {
            this.ui.homeChartHoverIdx = idx;
            paint(idx);
          });
        }
      } else if (this.ui.tab === M.AppTab.ANALYTICS && this.ui.analyticsSubTab === "CHARTS") {
        const cv = document.getElementById("analytics-main-canvas");
        const tip = document.getElementById("analytics-chart-tooltip");
        if (cv) {
          const data = FZ.ChartDataSets.buildChartData(this.ui.selectedChartKind, this.state, {
            period: this.ui.analyticsPeriod,
            anchorKey: this.ui.analyticsAnchorKey,
            customStart: this.ui.analyticsCustomStart,
            customEnd: this.ui.analyticsCustomEnd,
            trendCategoryId: this.ui.trendCategoryId
          });
          const paint = (idx) => FZ.Charts.renderMainChart(cv, data, s, tip, idx);
          paint(this.ui.analyticsChartHoverIdx);
          FZ.Charts.attachCanvasPointer(cv, (idx) => {
            this.ui.analyticsChartHoverIdx = idx;
            paint(idx);
          });
        }
      }
    },

    bindDynamicInputs() {
      const movSearch = document.getElementById("mov-search-input");
      if (movSearch) {
        movSearch.oninput = (e) => {
          this.ui.filter.searchQuery = e.target.value;
          const pos = movSearch.selectionStart;
          this.renderMain();
          const again = document.getElementById("mov-search-input");
          if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (_) {} }
        };
      }

      const setSearch = document.getElementById("settings-search-input");
      if (setSearch) {
        setSearch.oninput = (e) => {
          this.ui.settingsSearch = e.target.value;
          const pos = setSearch.selectionStart;
          this.renderMain();
          const again = document.getElementById("settings-search-input");
          if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (_) {} }
        };
      }

      const cStart = document.getElementById("custom-start-date");
      const cEnd = document.getElementById("custom-end-date");
      if (cStart) cStart.onchange = () => { this.ui.analyticsCustomStart = D.fromIsoDate(cStart.value); this.renderMain(); };
      if (cEnd) cEnd.onchange = () => { this.ui.analyticsCustomEnd = D.fromIsoDate(cEnd.value); this.renderMain(); };

      const trendSel = document.getElementById("trend-category-select");
      if (trendSel) trendSel.onchange = () => { this.ui.trendCategoryId = trendSel.value; this.renderMain(); };

      const debtBudgetInp = document.getElementById("debt-budget-input");
      if (debtBudgetInp) {
        debtBudgetInp.oninput = (e) => {
          const raw = String(e.target.value || "");
          this.ui.debtMonthlyBudget = raw === "" ? 0 : Math.max(0, parseFloat(raw) || 0);
          const pos = debtBudgetInp.selectionStart;
          this.renderMain();
          const again = document.getElementById("debt-budget-input");
          if (again) {
            if (raw === "" || /\.$/.test(raw)) again.value = raw;
            again.focus();
            try { again.setSelectionRange(pos, pos); } catch (_) {}
          }
        };
      }

      const aiForm = document.getElementById("ai-chat-form");
      if (aiForm) {
        aiForm.onsubmit = (e) => {
          e.preventDefault();
          const inp = document.getElementById("ai-prompt-input");
          const q = inp ? inp.value.trim() : "";
          if (q) this.submitAiPrompt(q);
        };
      }

      const curSel = document.getElementById("setting-currency-select");
      if (curSel) {
        curSel.onchange = () => {
          const opt = F.currencyOption(curSel.value);
          this.updateSettings({ currencyCode: opt.code, currencySymbol: opt.defaultSymbol });
        };
      }

      const symIn = document.getElementById("setting-symbol-input");
      if (symIn) {
        symIn.onchange = () => {
          if (symIn.value.trim()) this.updateSettings({ currencySymbol: symIn.value.trim() });
        };
      }

      const thrRange = document.getElementById("setting-threshold-range");
      if (thrRange) {
        thrRange.onchange = () => this.updateSettings({ budgetAlertThresholdPct: Number(thrRange.value) || 80 });
      }

      const tagForm = document.getElementById("add-tag-form");
      if (tagForm) {
        tagForm.onsubmit = (e) => {
          e.preventDefault();
          const inp = document.getElementById("new-tag-input");
          const tg = inp ? inp.value.trim() : "";
          if (tg && !(this.state.settings.customTags || []).includes(tg)) {
            this.updateSettings({ customTags: [...(this.state.settings.customTags || []), tg] });
          }
        };
      }
    },

    async submitAiPrompt(q) {
      this.ui.aiChatHistory = [...this.ui.aiChatHistory, { role: "user", text: q }];
      this.ui.aiLoading = true;
      S.saveAiHistory(this.ui.aiChatHistory);
      this.renderMain();

      const res = await S.askAiAdvisor(q, this.state);
      this.ui.aiLoading = false;
      this.ui.aiChatHistory = [...this.ui.aiChatHistory, { role: "assistant", text: res.text, source: res.source }];
      S.saveAiHistory(this.ui.aiChatHistory);
      this.renderMain();
    },

    renderTourOverlay() {
      const ov = document.getElementById("tour-overlay");
      if (this.ui.tourStep < 0) {
        ov.classList.add("hidden");
        ov.innerHTML = "";
        return;
      }
      const steps = I.onboardingSteps(this.state.settings.language);
      const st = steps[this.ui.tourStep];
      if (!st) {
        this.ui.tourStep = -1;
        ov.classList.add("hidden");
        return;
      }
      const lang = this.state.settings.language || "ES";
      ov.classList.remove("hidden");
      ov.innerHTML = `
        <div class="tour-card">
          <div class="section-header" style="margin-bottom:8px;">
            <span class="badge badge-primary">${this.ui.tourStep + 1} / ${steps.length}</span>
            <button id="tour-skip" class="btn btn-text btn-sm">${C.localized(lang, "Cerrar", "Close")}</button>
          </div>
          <h3 style="margin:0 0 6px;">${M.esc(st.title)}</h3>
          <p class="text-sm muted" style="margin:0 0 14px;">${M.esc(st.body)}</p>
          <div style="display:flex;justify-content:space-between;">
            <button id="tour-prev" class="btn btn-outlined btn-sm" ${this.ui.tourStep === 0 ? "disabled" : ""}>${M.esc(I.stringsFor(lang).back)}</button>
            <button id="tour-next" class="btn btn-primary btn-sm">${this.ui.tourStep === steps.length - 1 ? C.localized(lang, "Finalizar", "Finish") : C.localized(lang, "Siguiente", "Next")}</button>
          </div>
        </div>
      `;
      document.getElementById("tour-skip").onclick = () => {
        this.ui.tourStep = -1;
        this.updateSettings({ onboardingCompleted: true });
      };
      document.getElementById("tour-prev").onclick = () => {
        if (this.ui.tourStep > 0) {
          this.ui.tourStep -= 1;
          this.ui.tab = steps[this.ui.tourStep].tab;
          this.renderAll();
        }
      };
      document.getElementById("tour-next").onclick = () => {
        if (this.ui.tourStep < steps.length - 1) {
          this.ui.tourStep += 1;
          this.ui.tab = steps[this.ui.tourStep].tab;
          this.renderAll();
        } else {
          this.ui.tourStep = -1;
          this.updateSettings({ onboardingCompleted: true });
        }
      };
    },

    bindGlobalEvents() {
      // System theme listener
      if (global.matchMedia) {
        global.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
          if (this.state.settings.themeMode === M.ThemeMode.SYSTEM) {
            this.applyTheme();
            this.drawActiveCanvases();
          }
        });
      }

      // Redraw charts on resize
      global.addEventListener("resize", () => this.drawActiveCanvases());

      // Auto-hide FAB when scrolling down on mobile
      let lastScrollY = global.scrollY || 0;
      global.addEventListener("scroll", () => {
        const fab = document.getElementById("main-fab");
        if (!fab || this.ui.tab === M.AppTab.SETTINGS) return;
        const curY = global.scrollY || 0;
        fab.classList.toggle("fab-hidden", curY > lastScrollY + 12 && curY > 120);
        lastScrollY = curY;
      }, { passive: true });

      // PWA install prompt & installed lifecycle
      global.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        this.ui.deferredInstallPrompt = e;
        this.renderAll();
      });
      global.addEventListener("appinstalled", () => {
        this.ui.isStandalone = true;
        this.ui.deferredInstallPrompt = null;
        this.renderAll();
        this.toast(I.stringsFor(this.state.settings.language).appInstalledBadge);
      });

      // JSON file import handler (plain Android v2 + AES-256-GCM finanzen-enc-v1)
      const jsonInput = document.getElementById("json-file-input");
      if (jsonInput) {
        jsonInput.onchange = (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result || "");
            const lang = this.state.settings.language || "ES";
            if (S.isEncryptedBackup(raw)) {
              const fmt = S.getEncryptedBackupFormat(raw);
              if (fmt === "finanzen-auto-v1") {
                this.toast(C.localized(
                  lang,
                  "Copia automática cifrada por hardware Android: usa 'Exportar JSON' con contraseña en tu teléfono.",
                  "Android hardware auto-backup: export a password-encrypted JSON on your phone first."
                ));
                return;
              }
              FZ.Modals.showEncryptedBackupPasswordModal(this, raw);
              return;
            }
            try {
              const parsed = S.parseBackupJson(raw);
              FZ.Modals.showImportModeModal(this, parsed.state, parsed.preview);
            } catch (err) {
              if (err && err.message === "ENCRYPTED_BACKUP") {
                FZ.Modals.showEncryptedBackupPasswordModal(this, raw);
              } else {
                this.toast(C.localized(lang, "Archivo JSON no válido", "Invalid JSON backup file"));
              }
            }
          };
          reader.readAsText(file);
          jsonInput.value = "";
        };
      }

      // Drawer backdrop close
      document.getElementById("drawer-backdrop").onclick = () => {
        this.ui.drawerOpen = false;
        this.renderDrawer();
      };

      // Delegated clicks across whole document
      document.addEventListener("click", (e) => {
        if (e.target && e.target.dataset && e.target.dataset.modalBackdrop) {
          document.getElementById("modal-root").innerHTML = "";
          return;
        }
        const btn = e.target.closest("[data-action]");
        if (!btn) return;
        this.handleAction(btn.dataset.action, btn.dataset, btn);
      });
    },

    async handleAction(action, ds) {
      const s = this.state.settings;
      const lang = s.language || "ES";
      const strings = I.stringsFor(lang);

      switch (action) {
        case "close-modal":
          document.getElementById("modal-root").innerHTML = "";
          return;
        case "toggle-drawer":
          this.ui.drawerOpen = !this.ui.drawerOpen;
          this.renderDrawer();
          return;
        case "close-drawer":
          this.ui.drawerOpen = false;
          this.renderDrawer();
          return;
        case "go-tab":
          this.ui.tab = ds.tab;
          this.ui.drawerOpen = false;
          if (ds.tab !== M.AppTab.SETTINGS) this.ui.settingsSub = null;
          this.renderAll();
          global.scrollTo({ top: 0, behavior: "smooth" });
          return;
        case "go-accounts":
          this.ui.tab = M.AppTab.MOVEMENTS;
          this.ui.movementsSubTab = "ACCOUNTS";
          this.renderAll();
          return;
        case "go-movements":
          this.ui.tab = M.AppTab.MOVEMENTS;
          this.ui.movementsSubTab = "MOVEMENTS";
          this.renderAll();
          return;
        case "go-charts":
          this.ui.tab = M.AppTab.ANALYTICS;
          this.ui.analyticsSubTab = "CHARTS";
          this.renderAll();
          return;
        case "toggle-privacy":
          this.updateSettings({ privacyMode: !s.privacyMode });
          return;
        case "cycle-theme-mode": {
          const isDark = document.documentElement.dataset.mode === "dark";
          this.updateSettings({ themeMode: isDark ? M.ThemeMode.LIGHT : M.ThemeMode.DARK });
          return;
        }
        case "toggle-health-expand":
          this.ui.homeHealthExpanded = !this.ui.homeHealthExpanded;
          this.renderMain();
          return;
        case "open-quick-mov":
          FZ.Modals.showQuickMovementModal(this, ds.type || M.MovementType.EXPENSE);
          return;
        case "quick-collect-income":
          FZ.Modals.showQuickMovementModal(this, M.MovementType.INCOME);
          return;
        case "open-full-mov":
          FZ.Modals.showMovementEditorModal(this, null, null);
          return;
        case "open-remittance":
          FZ.Modals.showMovementEditorModal(this, null, {
            type: M.MovementType.INCOME,
            currencyCode: "USD",
            tags: [lang === "EN" ? "Remittance" : "Remesa"],
            description: lang === "EN" ? "Family remittance" : "Remesa recibida"
          });
          return;
        case "edit-mov": {
          const mv = (this.state.movements || []).find((m) => m.id === ds.id);
          if (mv) FZ.Modals.showMovementEditorModal(this, mv, null);
          return;
        }
        case "open-fx-exchange":
          FZ.Modals.showFxExchangeModal(this);
          return;
        case "open-cuba-converter":
          FZ.Modals.showCubaConverterModal(this);
          return;
        case "open-streaks-hub":
          this.ui.tab = M.AppTab.TIPS;
          this.ui.tipsSubTab = "ACHIEVEMENTS";
          this.renderAll();
          return;

        // Movements & Accounts
        case "set-mov-subtab":
          this.ui.movementsSubTab = ds.sub;
          this.renderMain();
          return;
        case "open-filters-modal":
          FZ.Modals.showFiltersModal(this);
          return;
        case "quick-filter-type": {
          const t = ds.type;
          const active = this.ui.filter.types.length === 1 && this.ui.filter.types[0] === t;
          this.ui.filter.types = active ? [] : [t];
          this.renderMain();
          return;
        }
        case "quick-filter-want": {
          const active = this.ui.filter.natures.length === 1 && this.ui.filter.natures[0] === M.ExpenseNature.UNNECESSARY;
          this.ui.filter.natures = active ? [] : [M.ExpenseNature.UNNECESSARY];
          this.renderMain();
          return;
        }
        case "clear-filters":
          this.ui.filter = C.defaultFilterState();
          this.renderMain();
          return;
        case "toggle-multiselect":
          this.ui.multiSelectMode = !this.ui.multiSelectMode;
          if (!this.ui.multiSelectMode) this.ui.selectedMovementIds.clear();
          this.renderMain();
          return;
        case "toggle-select-mov":
          if (this.ui.selectedMovementIds.has(ds.id)) this.ui.selectedMovementIds.delete(ds.id);
          else this.ui.selectedMovementIds.add(ds.id);
          this.renderMain();
          return;
        case "bulk-recategorize":
          FZ.Modals.showBulkRecategorizeModal(this);
          return;
        case "bulk-delete":
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: strings.bulkDeleteBtn,
            message: C.localized(lang, `¿Eliminar ${this.ui.selectedMovementIds.size} movimientos seleccionados?`, `Delete ${this.ui.selectedMovementIds.size} selected transactions?`),
            confirmLabel: strings.delete,
            onConfirm: () => this.deleteMovements(Array.from(this.ui.selectedMovementIds))
          });
          return;
        case "export-filtered-csv": {
          const list = C.filterMovements(this.state.movements, this.ui.filter, this.state);
          S.triggerDownload(`finanzen_movimientos_${D.todayKey()}.csv`, S.exportMovementsCsv(this.state, list), "text/csv;charset=utf-8");
          return;
        }
        case "open-account-modal":
          FZ.Modals.showAccountModal(this, null);
          return;
        case "edit-account": {
          const acc = (this.state.accounts || []).find((a) => a.id === ds.id);
          if (acc) FZ.Modals.showAccountModal(this, acc);
          return;
        }
        case "delete-account":
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: C.localized(lang, "Eliminar cuenta", "Delete account"),
            message: C.localized(lang, "¿Seguro que deseas eliminar esta cuenta?", "Are you sure you want to delete this account?"),
            confirmLabel: strings.delete,
            onConfirm: () => this.deleteAccount(ds.id)
          });
          return;

        // Analytics
        case "set-analytics-subtab":
          this.ui.analyticsSubTab = ds.sub;
          this.renderMain();
          return;
        case "set-analytics-period":
          this.ui.analyticsPeriod = ds.period;
          this.renderMain();
          return;
        case "shift-analytics-period":
          this.ui.analyticsAnchorKey = D.shiftPeriod(this.ui.analyticsPeriod, this.ui.analyticsAnchorKey, Number(ds.delta));
          this.renderMain();
          return;
        case "print-summary-pdf":
          FZ.Modals.buildPrintStatement(this.state, this.ui);
          global.print();
          return;
        case "select-chart-kind":
          this.selectChartKind(ds.kind);
          return;
        case "open-charts-catalog":
          FZ.Modals.showChartsCatalogModal(this);
          return;
        case "download-chart-png":
          FZ.Charts.downloadCanvasPng(document.getElementById("analytics-main-canvas"), `finanzen_${this.ui.selectedChartKind}.png`);
          return;

        // Budgets
        case "shift-budget-month":
          this.ui.budgetMonthKey = Number(ds.delta) < 0 ? D.prevMonthKey(this.ui.budgetMonthKey) : D.nextMonthKey(this.ui.budgetMonthKey);
          this.renderMain();
          return;
        case "open-budget-modal": {
          const b = ds.id ? (this.state.budgets || []).find((x) => x.id === ds.id) : null;
          FZ.Modals.showBudgetModal(this, b, ds.global === "1", ds.catId || null);
          return;
        }
        case "rebalance-budget":
          this.applyBudgetRebalance({
            donorBudgetId: ds.donorId,
            targetBudgetId: ds.targetId,
            transferAmount: parseFloat(ds.transfer) || 0
          });
          return;
        case "delete-budget":
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: C.localized(lang, "Eliminar presupuesto", "Delete budget"),
            message: C.localized(lang, "¿Deseas eliminar este límite presupuestario?", "Delete this budget limit?"),
            confirmLabel: strings.delete,
            onConfirm: () => this.deleteBudget(ds.id)
          });
          return;
        case "open-suggest-limits":
          FZ.Modals.showSuggestLimitsModal(this);
          return;
        case "copy-prev-budgets": {
          const prevMk = D.prevMonthKey(this.ui.budgetMonthKey);
          const prevList = (this.state.budgets || []).filter((b) => b.monthKey === prevMk);
          if (!prevList.length) {
            this.toast(C.localized(lang, "No hay presupuestos en el mes anterior", "No budgets found in previous month"));
            return;
          }
          const others = (this.state.budgets || []).filter((b) => b.monthKey !== this.ui.budgetMonthKey);
          const cloned = prevList.map((b) => Object.assign({}, b, { id: "b_" + M.uuid(), monthKey: this.ui.budgetMonthKey }));
          this.state.budgets = [...others, ...cloned];
          this.persistAndRender();
          this.toast(C.localized(lang, "Presupuestos copiados", "Budgets copied"));
          return;
        }

        // Goals
        case "open-goal-modal":
          FZ.Modals.showGoalModal(this, null, null);
          return;
        case "edit-goal": {
          const g = (this.state.goals || []).find((x) => x.id === ds.id);
          if (g) FZ.Modals.showGoalModal(this, g, null);
          return;
        }
        case "delete-goal":
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: C.localized(lang, "Eliminar meta", "Delete goal"),
            message: C.localized(lang, "¿Deseas eliminar esta meta de ahorro?", "Delete this savings goal?"),
            confirmLabel: strings.delete,
            onConfirm: () => this.deleteGoal(ds.id)
          });
          return;
        case "goal-tx": {
          const g = (this.state.goals || []).find((x) => x.id === ds.id);
          if (g) FZ.Modals.showGoalTxModal(this, g, ds.mode);
          return;
        }
        case "create-emergency-goal":
          FZ.Modals.showGoalModal(this, null, {
            title: C.localized(lang, "Fondo de Emergencia", "Emergency Fund"),
            targetAmount: F.round2(parseFloat(ds.amount) || 1500),
            deadlineDateKey: D.addMonths(D.todayKey(), 12),
            linkedAccountId: ((this.state.accounts || []).find((a) => a.type === M.AccountType.SAVINGS) || {}).id || "",
            colorHex: 0xff10b981,
            iconKey: "shield",
            isDebtGoal: false
          });
          return;
        case "create-debt-goal":
          FZ.Modals.showGoalModal(this, null, {
            title: C.localized(lang, "Liquidar deudas", "Debt Payoff Goal"),
            targetAmount: F.round2(parseFloat(ds.amount) || 500),
            deadlineDateKey: D.addMonths(D.todayKey(), 12),
            linkedAccountId: "",
            colorHex: 0xffef4444,
            iconKey: "balance",
            isDebtGoal: true
          });
          return;

        // Debts
        case "open-debt-modal":
          FZ.Modals.showDebtModal(this, null, null);
          return;
        case "edit-debt": {
          const d = (this.state.debts || []).find((x) => x.id === ds.id);
          if (d) FZ.Modals.showDebtModal(this, d, null);
          return;
        }
        case "delete-debt":
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: C.localized(lang, "Eliminar deuda", "Delete debt"),
            message: C.localized(lang, "¿Seguro que deseas eliminar este registro de deuda?", "Are you sure you want to delete this debt?"),
            confirmLabel: strings.delete,
            onConfirm: () => this.deleteDebt(ds.id)
          });
          return;
        case "open-debt-payment": {
          const d = (this.state.debts || []).find((x) => x.id === ds.id);
          if (d) FZ.Modals.showDebtPaymentModal(this, d);
          return;
        }
        case "toggle-debt-planner":
          this.ui.debtPlannerExpanded = this.ui.debtPlannerExpanded === false;
          this.renderMain();
          return;
        case "set-debt-method":
          this.ui.debtPayoffMethod = ds.method;
          this.renderMain();
          return;
        case "toggle-amort-table":
          this.ui.showAmortizationTable = !this.ui.showAmortizationTable;
          this.renderMain();
          return;

        // Tips & AI
        case "set-tips-subtab":
          this.ui.tipsSubTab = ds.sub;
          this.renderMain();
          return;
        case "dismiss-tip": {
          const tk = D.todayKey();
          const list = s.dismissedTipsDateKey === tk ? (s.dismissedTipIds || []) : [];
          this.updateSettings({ dismissedTipsDateKey: tk, dismissedTipIds: [...list, ds.id] });
          return;
        }
        case "restore-tips":
          this.updateSettings({ dismissedTipsDateKey: 0, dismissedTipIds: [] });
          return;
        case "ai-quick-prompt":
          this.submitAiPrompt(ds.prompt);
          return;
        case "clear-ai-chat":
          this.ui.aiChatHistory = [];
          S.saveAiHistory([]);
          this.renderMain();
          return;

        // Settings
        case "open-settings-sub":
          this.ui.settingsSub = ds.sub || null;
          this.renderMain();
          return;
        case "set-setting":
          this.updateSettings({ [ds.key]: ds.val });
          return;
        case "toggle-setting":
          this.updateSettings({ [ds.key]: !s[ds.key] });
          return;
        case "save-username": {
          const inp = document.getElementById("setting-username-input");
          if (inp) {
            this.updateSettings({ userName: inp.value.trim() });
            this.toast(C.localized(lang, "Nombre guardado", "Name saved"));
          }
          return;
        }
        case "refresh-fx-rates": {
          this.toast(C.localized(lang, "Actualizando tasas FX...", "Refreshing FX rates..."));
          const res = await S.fetchLiveFxRates(s.currencyCode);
          if (res.ok) {
            this.updateSettings({
              fxBaseCode: res.baseCode,
              fxRatesMap: res.rates,
              fxSourceName: res.sourceName,
              fxLastUpdatedMillis: res.updatedAtMillis
            });
            this.toast(C.localized(lang, `Tasas actualizadas (${res.sourceName})`, `Rates updated (${res.sourceName})`));
          } else {
            this.toast(C.localized(lang, "Sin conexión o bloqueado; usando tasas base", "Offline or blocked; keeping baseline rates"));
          }
          return;
        }
        case "save-cup-rate": {
          const el = document.getElementById("setting-cup-rate");
          const v = el ? parseFloat(el.value) : 0;
          if (v > 0) {
            this.updateSettings({ manualCupPerUsd: v });
            this.toast(`1 USD = ${v} CUP`);
          }
          return;
        }
        case "fetch-eltoque-cup": {
          const r = await S.fetchElToqueCupRate();
          if (r.ok) {
            this.updateSettings({ elToqueCupPerUsd: r.cupPerUsd, manualCupPerUsd: null });
            this.toast(`elTOQUE: 1 USD = ${r.cupPerUsd} CUP`);
          } else {
            this.toast(C.localized(lang, "elTOQUE bloqueado por CORS en navegador; usa la tasa manual", "elTOQUE blocked by browser CORS; use manual CUP rate"));
          }
          return;
        }
        case "open-pin-setup":
          FZ.Modals.showPinSetupModal(this);
          return;
        case "remove-pin":
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: C.localized(lang, "Quitar PIN", "Remove PIN"),
            message: C.localized(lang, "¿Deseas desactivar la protección con PIN local?", "Remove local PIN protection?"),
            confirmLabel: strings.delete,
            onConfirm: () => {
              this.updateSettings({ pinHash: "", pinSalt: "" });
              this.toast(C.localized(lang, "PIN eliminado", "PIN removed"));
            }
          });
          return;
        case "reopen-wizard":
          FZ.Modals.renderWizardOverlay(this);
          return;
        case "toggle-salary-weekday": {
          const d = Number(ds.day);
          const cur = s.salaryWeekdays || [];
          const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b);
          this.updateSettings({ salaryWeekdays: next });
          return;
        }
        case "set-org-tab":
          this.ui.orgTab = ds.tab;
          this.renderMain();
          return;
        case "open-category-modal":
          FZ.Modals.showCategoryModal(this, null);
          return;
        case "edit-category": {
          const cat = (this.state.categories || []).find((c) => c.id === ds.id);
          if (cat) FZ.Modals.showCategoryModal(this, cat);
          return;
        }
        case "delete-category":
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: C.localized(lang, "Eliminar categoría", "Delete category"),
            message: C.localized(lang, "¿Seguro que deseas eliminar esta categoría?", "Are you sure you want to delete this category?"),
            confirmLabel: strings.delete,
            onConfirm: () => this.deleteCategory(ds.id)
          });
          return;
        case "delete-tag":
          this.updateSettings({ customTags: (s.customTags || []).filter((t) => t !== ds.tag) });
          return;
        case "open-recurring-modal":
          FZ.Modals.showRecurringModal(this);
          return;
        case "toggle-recurring":
          this.state.recurringRules = (this.state.recurringRules || []).map((r) =>
            r.id === ds.id ? Object.assign({}, r, { active: !r.active }) : r
          );
          this.persistAndRender();
          return;
        case "delete-recurring":
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: C.localized(lang, "Eliminar regla recurrente", "Delete recurring rule"),
            message: C.localized(lang, "¿Eliminar esta regla recurrente?", "Delete this recurring rule?"),
            confirmLabel: strings.delete,
            onConfirm: () => {
              this.state.recurringRules = (this.state.recurringRules || []).filter((r) => r.id !== ds.id);
              this.persistAndRender();
            }
          });
          return;
        case "save-snapshot-now":
          S.saveManualAutoBackupSnapshot(this.state);
          this.renderMain();
          this.toast(C.localized(lang, "Instantánea guardada en localStorage", "Snapshot saved to localStorage"));
          return;
        case "restore-snapshot": {
          const snap = S.loadAutoBackupSnapshot();
          if (!snap || !snap.payload) return;
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: C.localized(lang, "Restaurar instantánea", "Restore snapshot"),
            message: C.localized(lang, "Esto restaurará los datos guardados en la copia automática.", "This will restore data from your automatic snapshot."),
            confirmLabel: strings.confirm,
            onConfirm: () => this.applyImportedState(snap.payload, false)
          });
          return;
        }
        case "export-json":
          S.triggerDownload(`finanzen_backup_${D.todayKey()}.json`, S.exportBackupJson(this.state), "application/json;charset=utf-8");
          return;
        case "export-json-encrypted":
          FZ.Modals.showEncryptedBackupExportModal(this);
          return;
        case "import-json":
          document.getElementById("json-file-input").click();
          return;
        case "export-all-csv":
          S.triggerDownload(`finanzen_all_${D.todayKey()}.csv`, S.exportMovementsCsv(this.state, this.state.movements), "text/csv;charset=utf-8");
          return;
        case "install-pwa": {
          const promptEvt = this.ui.deferredInstallPrompt;
          if (promptEvt && typeof promptEvt.prompt === "function") {
            promptEvt.prompt();
            try {
              const choice = await promptEvt.userChoice;
              if (choice && choice.outcome === "accepted") {
                this.ui.isStandalone = true;
              }
            } catch (_) {}
            this.ui.deferredInstallPrompt = null;
            this.renderAll();
          } else {
            FZ.Modals.showPwaInstallInstructionsModal(this);
          }
          return;
        }
        case "dismiss-install-banner":
          this.ui.dismissedInstallBanner = true;
          this.renderMain();
          return;
        case "load-sample":
          if (this.state.hasManualData || Boolean(s.pinHash)) {
            FZ.Modals.showSecurityConfirmModal({
              state: this.state,
              danger: true,
              title: strings.loadSampleData,
              message: C.localized(lang, "Esto reemplazará tus registros actuales por 12 meses de datos de ejemplo.", "This will replace your current records with 12 months of sample data."),
              confirmLabel: strings.confirm,
              onConfirm: () => this.loadSampleDataDirect()
            });
          } else {
            this.loadSampleDataDirect();
          }
          return;
        case "clear-all-data":
          FZ.Modals.showSecurityConfirmModal({
            state: this.state,
            danger: true,
            title: C.localized(lang, "Borrar todos los datos", "Delete all data"),
            message: C.localized(lang, "Acción irreversible: eliminará movimientos, presupuestos, metas y deudas de este navegador.", "Irreversible action: clears transactions, budgets, goals, and debts from this browser."),
            confirmLabel: strings.delete,
            onConfirm: () => {
              const preservedPin = { pinHash: s.pinHash, pinSalt: s.pinSalt, language: s.language, visualTheme: s.visualTheme, themeMode: s.themeMode };
              this.state = S.createEmptyState();
              this.state.settings = Object.assign(this.state.settings, preservedPin, { initialSetupCompleted: true });
              this.persistAndRender();
              this.toast(C.localized(lang, "Todos los datos eliminados", "All data cleared"));
            }
          });
          return;
        case "save-ai-settings": {
          const kEl = document.getElementById("setting-nvidia-key");
          const mEl = document.getElementById("setting-nvidia-model");
          this.updateSettings({
            userNvidiaApiKey: kEl ? kEl.value.trim() : "",
            selectedNvidiaModel: mEl ? mEl.value : M.DEFAULT_NVIDIA_MODEL_ID
          });
          this.toast(C.localized(lang, "Configuración de IA guardada", "AI settings saved"));
          return;
        }
        case "start-tour":
          this.ui.tourStep = 0;
          this.ui.tab = M.AppTab.HOME;
          this.renderAll();
          return;
      }
    }
  };

  document.addEventListener("DOMContentLoaded", () => App.init());
  FZ.App = App;
})(window);
