(function (global) {
  "use strict";

  const FZ = (global.FinanZen = global.FinanZen || {});
  const M = FZ.Models;
  const I = FZ.I18n;
  const C = FZ.Calc;
  const D = I.DateUtils;
  const F = I.FormatUtils;

  // ---------- 1. BUDGETS SCREEN ----------
  function renderBudgetsScreen(state, ui) {
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const mk = ui.budgetMonthKey || D.currentMonthKey();
    const curMk = D.currentMonthKey();
    const startKey = D.monthStartKey(mk);
    const endKey = D.monthEndKey(mk);
    const todayKey = D.todayKey();
    const totalDays = D.daysInMonth(Math.floor(mk / 100), mk % 100);
    const remDays = mk === curMk ? Math.max(1, totalDays - D.dayOf(todayKey) + 1) : (mk > curMk ? totalDays : 1);

    const spentByCat = {};
    let totalExp = 0;
    (state.movements || []).forEach((m) => {
      if (m.type === M.MovementType.EXPENSE && m.dateKey >= startKey && m.dateKey <= endKey) {
        const p = C.movementAmountInPrimary(m, s);
        totalExp += p;
        spentByCat[m.categoryId] = (spentByCat[m.categoryId] || 0) + p;
      }
    });

    const globalB = (state.budgets || []).find((b) => b.monthKey === mk && !b.categoryId);
    const catBudgets = (state.budgets || []).filter((b) => b.monthKey === mk && b.categoryId);
    const ratio = C.compute503020(mk, state);
    const catsById = {};
    (state.categories || []).forEach((c) => { catsById[c.id] = c; });

    const gbLim = globalB ? Number(globalB.limitAmount) || 0 : 0;
    const gbPct = gbLim > 0 ? Math.min(100, (totalExp / gbLim) * 100) : 0;
    const gbRem = F.round2(gbLim - totalExp);

    return `
      <div class="stack-col">
        <div class="section-header">
          <h2 class="page-title">${M.esc(strings.budgetsTitle)}</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outlined btn-sm" data-action="copy-prev-budgets">${M.esc(strings.copyPrevMonth)}</button>
            <button class="btn btn-tonal btn-sm" data-action="open-suggest-limits">${M.esc(strings.suggestLimitsBtn)}</button>
            <button class="btn btn-primary btn-sm" data-action="open-budget-modal">${M.iconSvg("add", 17, isPixel, true)} ${M.esc(strings.newBtn)}</button>
          </div>
        </div>

        <div class="card-tonal" style="display:flex;align-items:center;justify-content:space-between;padding:8px 14px;">
          <button class="icon-btn" data-action="shift-budget-month" data-delta="-1" aria-label="Prev">${M.iconSvg("chevron_left", 20, isPixel, true)}</button>
          <strong>${M.esc(D.formatMonthYear(mk, lang))}</strong>
          <button class="icon-btn" data-action="shift-budget-month" data-delta="1" aria-label="Next">${M.iconSvg("chevron_right", 20, isPixel, true)}</button>
        </div>

        <!-- 50/30/20 Rule Status -->
        <div class="card">
          <div class="section-header" style="margin-bottom:10px;">
            <h3 class="section-title">${M.esc(strings.ruleStatusTitle)}</h3>
            <button class="btn btn-text btn-sm" data-action="open-suggest-limits">${M.esc(strings.rule503020Btn)}</button>
          </div>
          <div class="grid-3">
            ${[
              { label: C.localized(lang, "Necesarios (Meta 50%)", "Needs (50% target)"), pct: ratio.necessaryPct, amt: ratio.necessary, target: 50, col: "var(--fz-primary)" },
              { label: C.localized(lang, "Deseos (Meta 30%)", "Wants (30% target)"), pct: ratio.wantsPct, amt: ratio.wants, target: 30, col: "var(--fz-warning)" },
              { label: C.localized(lang, "Ahorro (Meta 20%)", "Savings (20% target)"), pct: ratio.savingsPct, amt: ratio.savings, target: 20, col: "var(--fz-income)" }
            ].map((b) => `
              <div class="card-tonal" style="padding:12px;border-radius:16px;">
                <div class="text-xs muted">${M.esc(b.label)}</div>
                <div class="mono" style="font-size:18px;font-weight:800;margin:4px 0;">${b.pct.toFixed(1)}%</div>
                <div class="text-xs mono muted">${F.formatMoney(b.amt, s)}</div>
                <div class="progress-track" style="margin-top:8px;">
                  <div class="progress-fill" style="width:${Math.min(100, b.pct)}%;background:${b.col};"></div>
                </div>
              </div>
            `).join("")}
          </div>
        </div>

        <!-- Global Budget -->
        <div class="card">
          <div class="section-header">
            <div>
              <h3 class="section-title">${M.esc(strings.globalMonthBudget)}</h3>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:3px;">
                <span class="text-xs muted">${C.localized(lang, "Umbral de alerta", "Alert threshold")}: ${(globalB && globalB.alertThresholdPercent) || s.budgetAlertThresholdPct || 80}%</span>
                ${globalB && globalB.autoCarryover ? `<span class="badge badge-primary">${C.localized(lang, "Arrastre auto", "Auto carry-over")}</span>` : ""}
              </div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-tonal btn-sm" data-action="open-budget-modal" data-id="${globalB ? M.esc(globalB.id) : ""}" data-global="1">
                ${globalB ? M.esc(strings.edit) : M.esc(strings.configure)}
              </button>
              ${globalB ? `<button class="icon-btn" data-action="delete-budget" data-id="${M.esc(globalB.id)}" aria-label="${M.esc(strings.delete)}">${M.iconSvg("delete", 18, isPixel, true)}</button>` : ""}
            </div>
          </div>
          ${globalB ? `
            <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;">
              <span class="mono" style="font-size:20px;font-weight:800;">${F.formatMoney(totalExp, s)} <small class="muted" style="font-weight:500;">${M.esc(strings.ofPreposition)} ${F.formatMoney(gbLim, s)}</small></span>
              <span class="badge ${gbRem >= 0 ? "badge-income" : "badge-expense"} mono">
                ${gbRem >= 0 ? C.localized(lang, "Disponible:", "Remaining:") : C.localized(lang, "Excedido:", "Exceeded:")} ${F.formatMoney(Math.abs(gbRem), s)}
              </span>
            </div>
            <div class="progress-track" style="margin-top:10px;height:10px;">
              <div class="progress-fill" style="width:${gbPct}%;background:${gbPct >= 100 ? "var(--fz-expense)" : (gbPct >= ((globalB.alertThresholdPercent) || s.budgetAlertThresholdPct || 80) ? "var(--fz-warning)" : "var(--fz-primary)")};"></div>
            </div>
            <div class="text-xs muted" style="margin-top:6px;">
              ${C.localized(lang, "Disponible diario seguro:", "Safe daily allowance:")} <strong class="mono">${F.formatMoney(Math.max(0, gbRem) / remDays, s)}/d</strong> (${remDays} ${M.esc(strings.daysUnit)})
            </div>
          ` : `<p class="text-sm muted" style="margin:10px 0 0;">${M.esc(strings.noGlobalBudgetMsg)}</p>`}
        </div>

        <!-- Category Budgets + Unconfigured Expense Categories -->
        <div class="card">
          <h3 class="section-title" style="margin-bottom:12px;">${M.esc(strings.budgetByCategoryTitle)}</h3>
          ${catBudgets.length ? `
            <div class="grid-2" style="margin-bottom:14px;">
              ${catBudgets.map((b) => {
                const cat = catsById[b.categoryId];
                const spent = spentByCat[b.categoryId] || 0;
                const lim = Number(b.limitAmount) || 0;
                const pct = lim > 0 ? Math.min(100, (spent / lim) * 100) : 0;
                const rem = F.round2(lim - spent);
                const dailySafe = Math.max(0, rem) / remDays;
                const col = cat ? M.colorFromLong(cat.colorHex) : "#007BFF";
                const thr = b.alertThresholdPercent || s.budgetAlertThresholdPct || 80;
                const impact = rem < -0.01 ? C.computeBudgetImpact(mk, b.categoryId, 0, null, state) : null;
                return `
                  <div class="card-tonal" style="padding:14px;border-radius:18px;">
                    <div class="section-header">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                        <span class="cat-badge" style="width:36px;height:36px;border-radius:11px;background:color-mix(in srgb,${col} 18%,transparent);color:${col};">
                          ${M.iconSvg(cat ? cat.iconKey : "category", 18, isPixel, true)}
                        </span>
                        <div style="min-width:0;">
                          <strong class="truncate" style="display:block;">${M.esc(cat ? I.categoryDisplayName(cat, lang) : b.categoryId)}</strong>
                          <div class="text-xs muted mono">${pct.toFixed(0)}% · ${thr}%${b.autoCarryover ? " · Auto" : ""}</div>
                        </div>
                      </div>
                      <div style="display:flex;gap:2px;">
                        <button class="icon-btn" data-action="open-budget-modal" data-id="${M.esc(b.id)}" aria-label="${M.esc(strings.edit)}">${M.iconSvg("edit", 17, isPixel, true)}</button>
                        <button class="icon-btn" data-action="delete-budget" data-id="${M.esc(b.id)}" aria-label="${M.esc(strings.delete)}">${M.iconSvg("delete", 17, isPixel, true)}</button>
                      </div>
                    </div>
                    <div style="margin-top:10px;display:flex;justify-content:space-between;" class="text-sm mono">
                      <strong>${F.formatMoney(spent, s)}</strong>
                      <span class="muted">${M.esc(strings.ofPreposition)} ${F.formatMoney(lim, s)}</span>
                    </div>
                    <div class="progress-track" style="margin:6px 0;">
                      <div class="progress-fill" style="width:${pct}%;background:${pct >= 100 ? "var(--fz-expense)" : (pct >= thr ? "var(--fz-warning)" : col)};"></div>
                    </div>
                    <div class="text-xs muted" style="display:flex;justify-content:space-between;">
                      <span>${rem >= 0 ? C.localized(lang, "Queda:", "Left:") : C.localized(lang, "Exceso:", "Over:")} <strong class="mono">${F.formatMoney(Math.abs(rem), s)}</strong></span>
                      <span class="mono">${F.formatMoney(dailySafe, s)}/d</span>
                    </div>
                    ${impact && impact.canRebalance ? `
                      <button class="btn btn-tonal btn-sm btn-block" style="margin-top:8px;"
                        data-action="rebalance-budget"
                        data-donor-id="${M.esc(impact.rebalance.donorBudgetId)}"
                        data-target-id="${M.esc(b.id)}"
                        data-transfer="${impact.rebalance.transferAmount}">
                        ${M.iconSvg("balance", 15, isPixel, true)}
                        ${M.esc(strings.rebalanceOneTapBtn)} (+${F.formatMoney(impact.rebalance.transferAmount, s)} ← ${M.esc(impact.rebalance.donorCategoryName)})
                      </button>
                    ` : ""}
                  </div>
                `;
              }).join("")}
            </div>
          ` : `<p class="text-sm muted" style="margin-bottom:12px;">${C.localized(lang, "Aún no hay límites por categoría en este mes. Usa Sugerir límites o define cada categoría abajo.", "No category limits for this month yet. Use Suggest limits or configure categories below.")}</p>`}

          ${(() => {
            const configuredSet = new Set(catBudgets.map((b) => b.categoryId));
            const unconfigured = (state.categories || []).filter((c) => c.type === M.MovementType.EXPENSE && !configuredSet.has(c.id));
            if (!unconfigured.length) return "";
            return `
              <div style="border-top:1px solid var(--fz-outline-soft);padding-top:12px;">
                <div class="text-xs muted" style="font-weight:700;margin-bottom:8px;">${C.localized(lang, "Otras categorías de gasto sin límite", "Unconfigured expense categories")}</div>
                <div class="chip-wrap">
                  ${unconfigured.map((c) => `
                    <button class="chip" data-action="open-budget-modal" data-cat-id="${M.esc(c.id)}">
                      ${M.iconSvg(c.iconKey || "category", 14, isPixel, true)}
                      ${M.esc(I.categoryDisplayName(c, lang))} +
                    </button>
                  `).join("")}
                </div>
              </div>
            `;
          })()}
        </div>
      </div>
    `;
  }

  // ---------- 2. GOALS SCREEN (100% GoalsScreen.kt parity) ----------
  function renderGoalsScreen(state) {
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const goals = state.goals || [];
    const accsById = {}; (state.accounts || []).forEach((a) => { accsById[a.id] = a; });
    const todayKey = D.todayKey();

    const avgMonthly = C.computeAverageMonthlyExpense(state.movements, s) || 0;
    const target3m = F.round2(avgMonthly * 3);
    const target6m = F.round2(avgMonthly * 6);

    const totalOwedByMe = (state.debts || [])
      .filter((d) => d.kind === M.DebtKind.OWED_BY_ME && !d.isSettled && Number(d.remainingAmount) > 0.005)
      .reduce((a, d) => a + C.amountInPrimary(d.remainingAmount, d.currencyCode, s), 0);
    const hasDebtGoal = goals.some((g) => Boolean(g.isDebtGoal));

    return `
      <div class="stack-col">
        <div class="section-header">
          <h2 class="page-title">${M.esc(strings.goalsTitle)}</h2>
          <button class="btn btn-primary btn-sm" data-action="open-goal-modal">${M.iconSvg("add", 17, isPixel, true)} ${M.esc(strings.newGoalBtn)}</button>
        </div>

        <!-- Emergency Fund Advisor (always visible like Android GoalsScreen.kt) -->
        <div class="card card-primary-soft" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
          <div style="flex:1;min-width:220px;">
            <strong>${M.esc(strings.suggestedEmergencyFund)}</strong>
            ${avgMonthly > 0 ? `
              <div class="text-sm muted" style="margin-top:4px;">
                ${C.localized(lang, "Gasto mensual promedio:", "Avg monthly expense:")} <strong class="mono">${F.formatMoney(avgMonthly, s)}</strong><br/>
                ${C.localized(lang, "3 meses:", "3 months:")} <strong class="mono">${F.formatMoney(target3m, s)}</strong> · ${C.localized(lang, "6 meses:", "6 months:")} <strong class="mono">${F.formatMoney(target6m, s)}</strong>
              </div>
            ` : `
              <div class="text-sm muted" style="margin-top:4px;">
                ${C.localized(lang, "Registra gastos para estimar automáticamente un colchón de 3 a 6 meses.", "Log expenses to automatically estimate a 3–6 month emergency buffer.")}
              </div>
            `}
          </div>
          <button class="btn btn-primary btn-sm" data-action="create-emergency-goal" data-amount="${target3m > 0 ? target3m : 1000}">
            ${M.iconSvg("add", 16, isPixel, true)} ${M.esc(strings.createEmergencyGoal)}
          </button>
        </div>

        <!-- Debt Payoff Goal Advisor -->
        ${totalOwedByMe > 0.005 && !hasDebtGoal ? `
          <div class="card" style="background:color-mix(in srgb,var(--fz-expense-container) 62%,var(--fz-surface));border-color:color-mix(in srgb,var(--fz-expense) 35%,transparent);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
            <div style="flex:1;min-width:220px;">
              <strong style="color:var(--fz-expense);">${M.esc(strings.debtGoalAdvisorTitle)}</strong>
              <div class="text-sm muted" style="margin-top:3px;">
                ${M.esc(strings.debtGoalAdvisorBody)}
                <strong class="mono">(${F.formatMoney(totalOwedByMe, s)})</strong>
              </div>
            </div>
            <button class="btn btn-danger btn-sm" data-action="create-debt-goal" data-amount="${F.round2(totalOwedByMe)}">
              ${M.esc(strings.createDebtGoalBtn)}
            </button>
          </div>
        ` : ""}

        ${goals.length ? `
          <div class="grid-2">
            ${goals.map((g) => {
              const plan = C.computeGoalPlan(g, s);
              const col = M.colorFromLong(g.colorHex);
              const acc = g.linkedAccountId ? accsById[g.linkedAccountId] : null;
              const gCur = F.effectiveCurrencyCode(g.currencyCode, s);
              const isForeign = F.isForeignCurrency(gCur, s);
              const isOverdue = Boolean(g.deadlineDateKey && g.deadlineDateKey <= todayKey && !plan.isCompleted);
              return `
                <div class="card" style="${g.isDebtGoal ? "border-color:color-mix(in srgb,var(--fz-expense) 42%,transparent);" : ""}">
                  <div class="section-header">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                      <span class="cat-badge" style="background:color-mix(in srgb,${col} 18%,transparent);color:${col};">
                        ${M.iconSvg(g.iconKey || "savings", 20, isPixel, true)}
                      </span>
                      <div style="min-width:0;">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                          <strong style="font-size:15.5px;" class="truncate">${M.esc(g.title)}</strong>
                          ${g.isDebtGoal ? `<span class="badge badge-expense">${M.esc(strings.debtGoalBadge)}</span>` : ""}
                          ${isForeign ? `<span class="badge badge-warning">${M.esc(gCur)}</span>` : ""}
                        </div>
                        <div class="text-xs muted">
                          ${g.deadlineDateKey ? D.formatDate(g.deadlineDateKey, s.dateFormat) : C.localized(lang, "Sin fecha límite", "No deadline")}
                          ${acc ? ` · ${M.esc(I.accountDisplayName(acc, lang))}` : ""}
                        </div>
                      </div>
                    </div>
                    <div style="display:flex;gap:2px;">
                      <button class="icon-btn" data-action="edit-goal" data-id="${M.esc(g.id)}" aria-label="${M.esc(strings.edit)}">${M.iconSvg("edit", 17, isPixel, true)}</button>
                      <button class="icon-btn" data-action="delete-goal" data-id="${M.esc(g.id)}" aria-label="${M.esc(strings.delete)}">${M.iconSvg("delete", 17, isPixel, true)}</button>
                    </div>
                  </div>

                  <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:6px;">
                    <span class="mono" style="font-size:20px;font-weight:800;color:${col};">${F.formatMoneyInCurrency(plan.current, gCur, s)}</span>
                    <span class="text-xs muted mono">${M.esc(strings.ofPreposition)} ${F.formatMoneyInCurrency(plan.target, gCur, s)} (${plan.progressPct.toFixed(0)}%)</span>
                  </div>
                  ${isForeign ? `
                    <div class="text-xs muted mono" style="margin-top:2px;">≈ ${F.formatMoney(C.amountInPrimary(plan.current, gCur, s), s)} / ${F.formatMoney(C.amountInPrimary(plan.target, gCur, s), s)}</div>
                  ` : ""}
                  <div class="progress-track" style="margin:8px 0;height:9px;">
                    <div class="progress-fill" style="width:${plan.progressPct}%;background:${plan.isCompleted ? "var(--fz-income)" : col};"></div>
                  </div>

                  <div class="card-tonal text-xs" style="padding:8px 12px;border-radius:12px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:12px;${isOverdue ? "background:var(--fz-expense-container);color:var(--fz-expense);" : ""}">
                    <span>${C.localized(lang, "Falta:", "Left:")} <strong class="mono">${F.formatMoneyInCurrency(plan.remaining, gCur, s)}</strong></span>
                    ${isOverdue
                      ? `<strong>${C.localized(lang, "Fecha límite vencida", "Deadline reached")}</strong>`
                      : `<span>${C.localized(lang, "Ritmo:", "Pace:")} <strong class="mono">${F.formatMoneyInCurrency(plan.monthlyRequired, gCur, s)}/m</strong> · <strong class="mono">${F.formatMoneyInCurrency(plan.weeklyRequired, gCur, s)}/sem</strong></span>`}
                  </div>

                  <div style="display:flex;gap:8px;">
                    <button class="btn btn-tonal btn-sm" style="flex:1;" data-action="goal-tx" data-mode="deposit" data-id="${M.esc(g.id)}">+ ${M.esc(strings.depositBtn)}</button>
                    <button class="btn btn-outlined btn-sm" style="flex:1;" data-action="goal-tx" data-mode="withdraw" data-id="${M.esc(g.id)}" ${plan.current <= 0 ? "disabled" : ""}>- ${M.esc(strings.withdrawBtn)}</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        ` : `
          <div class="card" style="text-align:center;padding:30px 16px;">
            <p class="muted" style="margin:0 0 12px;">${C.localized(lang, "Aún no has definido metas de ahorro.", "No savings goals created yet.")}</p>
            <button class="btn btn-primary btn-sm" data-action="open-goal-modal">${M.iconSvg("add", 17, isPixel, true)} ${M.esc(strings.newGoalBtn)}</button>
          </div>
        `}
      </div>
    `;
  }

  // ---------- 3. DEBTS SCREEN (100% DebtsScreen.kt parity) ----------
  function renderDebtsScreen(state, ui) {
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const debts = state.debts || [];
    const todayKey = D.todayKey();
    const accsById = {}; (state.accounts || []).forEach((a) => { accsById[a.id] = a; });

    const owedByMe = debts.filter((d) => d.kind === M.DebtKind.OWED_BY_ME);
    const owedToMe = debts.filter((d) => d.kind === M.DebtKind.OWED_TO_ME);
    const activeOwed = owedByMe.filter((d) => !d.isSettled && Number(d.remainingAmount) > 0.005);
    const totalOwedByMe = activeOwed.reduce((a, d) => a + C.amountInPrimary(d.remainingAmount, d.currencyCode, s), 0);
    const totalOwedToMe = owedToMe.filter((d) => !d.isSettled && Number(d.remainingAmount) > 0.005).reduce((a, d) => a + C.amountInPrimary(d.remainingAmount, d.currencyCode, s), 0);

    const sumMinPayments = activeOwed.reduce((acc, d) => acc + C.amountInPrimary(d.minimumMonthlyPayment || 0, d.currencyCode, s), 0);
    const defaultBudget = activeOwed.length ? Math.max(F.round2(sumMinPayments), Math.max(10, F.round2(totalOwedByMe / 6))) : 0;
    const budgetPrimary = (ui.debtMonthlyBudget !== undefined && ui.debtMonthlyBudget !== null && ui.debtMonthlyBudget !== "")
      ? Math.max(0, Number(ui.debtMonthlyBudget) || 0)
      : defaultBudget;

    const method = ui.debtPayoffMethod || M.DebtPayoffMethod.AVALANCHE;
    const plan = C.computeDebtPayoffPlan(debts, budgetPrimary, method, s, todayKey);
    const hasDebtGoal = (state.goals || []).some((g) => Boolean(g.isDebtGoal));

    const renderDebtCard = (d) => {
      const rem = Math.max(0, Number(d.remainingAmount) || 0);
      const tot = Math.max(0, Number(d.totalAmount) || 0);
      const paid = F.round2(Math.max(0, tot - rem));
      const pct = tot > 0 ? Math.min(100, (paid / tot) * 100) : 0;
      const isOwed = d.kind === M.DebtKind.OWED_BY_ME;
      const dCur = F.effectiveCurrencyCode(d.currencyCode, s);
      const isForeign = F.isForeignCurrency(dCur, s);
      const inUseAcc = d.isInUse && d.accountId ? accsById[d.accountId] : null;
      const isOverdue = !d.isSettled && d.dueDateKey && d.dueDateKey < todayKey;
      return `
        <div class="card">
          <div class="section-header">
            <div style="min-width:0;flex:1;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong style="font-size:15.5px;">${M.esc(d.personName || d.title)}</strong>
                ${d.isSettled ? `<span class="badge badge-income">${C.localized(lang, "Saldada", "Settled")}</span>` : ""}
                ${d.annualInterestRate > 0 ? `<span class="badge badge-primary mono">${d.annualInterestRate}% APR</span>` : ""}
                ${d.isInUse && isOwed ? `<span class="badge badge-warning">${C.localized(lang, "En uso", "In use")}${inUseAcc ? ` · ${M.esc(I.accountDisplayName(inUseAcc, lang))}` : ""}</span>` : ""}
              </div>
              <div class="text-xs muted" style="margin-top:2px;">
                ${M.esc(d.title)}
                ${d.dueDateKey ? ` · <span style="${isOverdue ? "color:var(--fz-expense);font-weight:700;" : ""}">${D.formatDate(d.dueDateKey, s.dateFormat)}</span>` : ""}
              </div>
            </div>
            <div style="display:flex;gap:2px;">
              <button class="icon-btn" data-action="edit-debt" data-id="${M.esc(d.id)}" aria-label="${M.esc(strings.edit)}">${M.iconSvg("edit", 17, isPixel, true)}</button>
              <button class="icon-btn" data-action="delete-debt" data-id="${M.esc(d.id)}" aria-label="${M.esc(strings.delete)}">${M.iconSvg("delete", 17, isPixel, true)}</button>
            </div>
          </div>

          <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:6px;">
            <span class="mono" style="font-size:20px;font-weight:800;color:${isOwed ? "var(--fz-expense)" : "var(--fz-income)"};">
              ${F.formatMoneyInCurrency(rem, dCur, s)}
            </span>
            <span class="text-xs muted mono">${C.localized(lang, "Abonado", "Paid")} ${F.formatMoneyInCurrency(paid, dCur, s)} / ${F.formatMoneyInCurrency(tot, dCur, s)} (${pct.toFixed(0)}%)</span>
          </div>
          ${isForeign && rem > 0 ? `<div class="text-xs muted mono">≈ ${F.formatMoney(C.amountInPrimary(rem, dCur, s), s)}</div>` : ""}
          <div class="progress-track" style="margin:8px 0;">
            <div class="progress-fill" style="width:${pct}%;background:${isOwed ? "var(--fz-primary)" : "var(--fz-income)"};"></div>
          </div>

          ${!d.isSettled ? `
            <button class="btn btn-tonal btn-sm btn-block" data-action="open-debt-payment" data-id="${M.esc(d.id)}" style="margin-top:8px;">
              ${M.esc(strings.recordPaymentBtn)}
            </button>
          ` : ""}
        </div>
      `;
    };

    const plannerOpen = ui.debtPlannerExpanded !== false;

    return `
      <div class="stack-col">
        <div class="section-header">
          <h2 class="page-title">${M.esc(strings.debtsTitle)}</h2>
          <button class="btn btn-primary btn-sm" data-action="open-debt-modal">${M.iconSvg("add", 17, isPixel, true)} ${M.esc(strings.registerDebtBtn)}</button>
        </div>

        <div class="grid-2">
          <div class="card" style="background:color-mix(in srgb,var(--fz-expense-container) 48%,var(--fz-surface));">
            <div class="text-xs muted">${M.esc(strings.owedByMeTitle)}</div>
            <div class="mono" style="font-size:24px;font-weight:800;color:var(--fz-expense);margin-top:4px;">${F.formatMoney(totalOwedByMe, s)}</div>
          </div>
          <div class="card" style="background:color-mix(in srgb,var(--fz-income-container) 48%,var(--fz-surface));">
            <div class="text-xs muted">${M.esc(strings.owedToMeTitle)}</div>
            <div class="mono" style="font-size:24px;font-weight:800;color:var(--fz-income);margin-top:4px;">${F.formatMoney(totalOwedToMe, s)}</div>
          </div>
        </div>

        ${plan.items.length > 0 ? `
          <div class="card stack-col">
            <div class="section-header" data-action="toggle-debt-planner" style="cursor:pointer;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="cat-badge" style="width:36px;height:36px;border-radius:11px;background:var(--fz-primary-container);color:var(--fz-on-primary-container);">
                  ${M.iconSvg("trending_up", 18, isPixel, true)}
                </span>
                <div>
                  <h3 class="section-title" style="font-size:16px;">${M.esc(strings.debtPayoffPlanTitle)}</h3>
                  <div class="text-xs muted">
                    ${plan.isBudgetSufficient && plan.totalMonths > 0
                      ? `${C.localized(lang, "Libre de deudas en", "Debt-free in")} ${plan.totalMonths}m · ${plan.debtFreeDateKey ? D.formatDate(plan.debtFreeDateKey, s.dateFormat) : ""}`
                      : C.localized(lang, "Simula avalancha o bola de nieve", "Simulate Avalanche or Snowball payoff")}
                  </div>
                </div>
              </div>
              <span class="badge badge-primary">${plannerOpen ? "▲" : "▼"}</span>
            </div>

            ${plannerOpen ? `
              <div class="stack-col">
                <div class="segmented">
                  <button class="${method === M.DebtPayoffMethod.AVALANCHE ? "active" : ""}" data-action="set-debt-method" data-method="AVALANCHE">${M.esc(strings.methodAvalanche)}</button>
                  <button class="${method === M.DebtPayoffMethod.SNOWBALL ? "active" : ""}" data-action="set-debt-method" data-method="SNOWBALL">${M.esc(strings.methodSnowball)}</button>
                </div>

                <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:end;">
                  <div class="field-group" style="flex:1;min-width:190px;">
                    <label class="field-label">${M.esc(strings.payoffBudgetLabel)} (${M.esc(s.currencyCode)})</label>
                    <input id="debt-budget-input" class="input mono" type="number" min="0" step="10" value="${F.formatEditableAmount(budgetPrimary)}" placeholder="${F.round2(plan.minimumRequiredPrimary || 50)}" />
                  </div>
                  ${plan.isBudgetSufficient ? `
                    <div class="card-tonal" style="padding:10px 14px;border-radius:14px;flex:1;min-width:160px;background:color-mix(in srgb,var(--fz-income-container) 55%,var(--fz-surface));">
                      <div class="text-xs muted">${M.esc(strings.debtFreeDateLabel)}</div>
                      <div class="mono" style="font-size:16px;font-weight:800;color:var(--fz-income);">
                        ${plan.debtFreeDateKey ? D.formatMonthYear(D.monthKeyFromDateKey(plan.debtFreeDateKey), lang) : "—"} (${plan.totalMonths}m)
                      </div>
                    </div>
                    <div class="card-tonal" style="padding:10px 14px;border-radius:14px;flex:1;min-width:160px;">
                      <div class="text-xs muted">${M.esc(strings.totalInterestEstLabel)}</div>
                      <div class="mono" style="font-size:16px;font-weight:800;">${F.formatMoney(plan.totalInterestPrimary, s)}</div>
                    </div>
                  ` : ""}
                </div>

                ${!plan.isBudgetSufficient ? `
                  <div class="badge badge-expense" style="white-space:normal;padding:10px 12px;line-height:1.4;">
                    ${M.esc(strings.budgetTooLowWarning(F.formatMoney(plan.minimumRequiredPrimary, s)))}
                  </div>
                ` : ""}

                <div class="stack-col" style="gap:8px;">
                  ${plan.items.map((it) => {
                    const itCur = F.effectiveCurrencyCode(it.debt.currencyCode, s);
                    return `
                      <div class="card-tonal" style="padding:10px 12px;border-radius:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                          <span class="badge badge-primary mono">#${it.orderIndex}</span>
                          <div style="min-width:0;">
                            <strong style="font-size:13.5px;">${M.esc(it.debt.personName || it.debt.title)}</strong>
                            <div class="text-xs muted mono">
                              ${it.annualInterestRate > 0 ? `${it.annualInterestRate}% APR · ` : ""}${C.localized(lang, "Saldo", "Bal")}: ${F.formatMoneyInCurrency(it.remainingOriginal, itCur, s)}
                            </div>
                          </div>
                        </div>
                        <div style="text-align:right;">
                          <div class="mono text-sm" style="font-weight:800;">${F.formatMoney(it.firstMonthPaymentPrimary, s)}/${C.localized(lang, "mes", "mo")}</div>
                          <div class="text-xs muted mono">${it.estimatedPayoffDateKey ? `${it.payoffMonths}m · ${D.formatMonthYear(D.monthKeyFromDateKey(it.estimatedPayoffDateKey), lang)}` : "—"}</div>
                        </div>
                      </div>
                    `;
                  }).join("")}
                </div>

                ${plan.isBudgetSufficient && plan.schedule.length ? `
                  <button class="btn btn-outlined btn-sm" data-action="toggle-amort-table">
                    ${ui.showAmortizationTable ? C.localized(lang, "Ocultar tabla de amortización", "Hide amortization table") : C.localized(lang, "Ver tabla mensual de amortización", "View monthly amortization table")}
                  </button>
                  ${ui.showAmortizationTable ? `
                    <div class="table-wrap" style="max-height:280px;">
                      <table class="data-table">
                        <thead>
                          <tr>
                            <th>${C.localized(lang, "Mes", "Mo")}</th>
                            <th>${C.localized(lang, "Fecha", "Date")}</th>
                            <th>${C.localized(lang, "Pago", "Payment")}</th>
                            <th>${C.localized(lang, "Capital", "Principal")}</th>
                            <th>${C.localized(lang, "Interés", "Interest")}</th>
                            <th>${C.localized(lang, "Saldo", "Remaining")}</th>
                          </tr>
                        </thead>
                        <tbody class="mono">
                          ${plan.schedule.slice(0, 60).map((r) => `
                            <tr>
                              <td>#${r.monthNumber}</td>
                              <td>${D.formatMonthYear(D.monthKeyFromDateKey(r.dateKey), lang)}</td>
                              <td>${F.formatMoney(r.totalPaymentPrimary, s)}</td>
                              <td>${F.formatMoney(r.principalPaidPrimary, s)}</td>
                              <td>${F.formatMoney(r.interestPaidPrimary, s)}</td>
                              <td>${F.formatMoney(r.remainingDebtPrimary, s)}${r.paidOffInMonthNames && r.paidOffInMonthNames.length ? ` ✓ ${M.esc(r.paidOffInMonthNames.join(", "))}` : ""}</td>
                            </tr>
                          `).join("")}
                        </tbody>
                      </table>
                    </div>
                  ` : ""}
                ` : ""}

                ${!hasDebtGoal && totalOwedByMe > 0.005 ? `
                  <button class="btn btn-tonal btn-sm" data-action="create-debt-goal" data-amount="${F.round2(totalOwedByMe)}">
                    ${M.iconSvg("savings", 16, isPixel, true)} ${M.esc(strings.createDebtGoalBtn)}
                  </button>
                ` : ""}
              </div>
            ` : ""}
          </div>
        ` : ""}

        <div class="stack-col">
          <h3 class="section-title">${M.esc(strings.owedByMeTitle)}</h3>
          ${owedByMe.length ? `<div class="grid-2">${owedByMe.map(renderDebtCard).join("")}</div>` : `<p class="text-sm muted">${C.localized(lang, "No tienes deudas registradas por pagar.", "No debts owed.")}</p>`}
        </div>

        <div class="stack-col">
          <h3 class="section-title">${M.esc(strings.owedToMeTitle)}</h3>
          ${owedToMe.length ? `<div class="grid-2">${owedToMe.map(renderDebtCard).join("")}</div>` : `<p class="text-sm muted">${C.localized(lang, "No hay préstamos por cobrar.", "No loans owed to you.")}</p>`}
        </div>
      </div>
    `;
  }

  // ---------- 4. TIPS, STREAKS & ACHIEVEMENTS, AI ASSISTANT ----------
  function renderTipsScreen(state, ui) {
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const sub = ui.tipsSubTab || "TIPS";

    const switcher = `
      <div class="segmented" style="max-width:520px;">
        <button class="${sub === "TIPS" ? "active" : ""}" data-action="set-tips-subtab" data-sub="TIPS">${M.esc(strings.tipsTab)}</button>
        <button class="${sub === "ACHIEVEMENTS" ? "active" : ""}" data-action="set-tips-subtab" data-sub="ACHIEVEMENTS">${M.esc(strings.achievementsTab)}</button>
        <button class="${sub === "AI" ? "active" : ""}" data-action="set-tips-subtab" data-sub="AI">${M.esc(strings.aiAssistantTab)}</button>
      </div>
    `;

    if (sub === "ACHIEVEMENTS") {
      const ach = C.evaluateAchievements(state);
      const strip = C.computeRecentStreakDaysMask(state.movements, D.todayKey(), 7);
      const pctToNext = Math.min(100, (ach.streak / Math.max(1, ach.nextMilestone)) * 100);
      return `
        <div class="stack-col">
          ${switcher}
          <div class="hero-card">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
              <div>
                <div class="text-xs" style="opacity:0.85;">${C.localized(lang, "Racha diaria actual", "Current daily streak")}</div>
                <div class="mono" style="font-size:36px;font-weight:800;">🔥 ${ach.streak} ${M.esc(strings.daysUnit)}</div>
                <div class="text-xs" style="opacity:0.85;">
                  ${C.localized(lang, "Récord histórico:", "Best streak:")} ${ach.longest}d · ${C.localized(lang, "Sin impulsos:", "Impulse-free:")} ${ach.zeroImpulse}d
                </div>
              </div>
              <div style="min-width:200px;">
                <div class="text-xs" style="margin-bottom:6px;">${C.localized(lang, "Próximo hito:", "Next milestone:")} <strong>${ach.nextMilestone} ${M.esc(strings.daysUnit)}</strong></div>
                <div class="progress-track" style="background:rgba(255,255,255,0.22);">
                  <div class="progress-fill" style="width:${pctToNext}%;background:#FBBF24;"></div>
                </div>
                <div style="display:flex;gap:6px;margin-top:10px;">
                  ${strip.map((d) => `
                    <div style="flex:1;text-align:center;padding:5px 2px;border-radius:10px;background:${d.active ? "rgba(16,185,129,0.9)" : "rgba(255,255,255,0.14)"};font-size:10.5px;font-weight:700;">
                      ${D.weekdayShort(d.dateKey, lang).slice(0, 2)}
                    </div>
                  `).join("")}
                </div>
              </div>
            </div>
          </div>

          <div class="section-header">
            <h3 class="section-title">${C.localized(lang, "Logros desbloqueados", "Unlocked achievements")} (${ach.unlockedCount}/${ach.totalCount})</h3>
          </div>

          <div class="grid-3">
            ${ach.list.map((a) => `
              <div class="card" style="${a.unlocked ? "border-color:var(--fz-income);" : "opacity:0.76;"}">
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
                  <span class="cat-badge" style="background:${a.unlocked ? "var(--fz-income-container)" : "var(--fz-surface-variant)"};color:${a.unlocked ? "var(--fz-income)" : "var(--fz-on-surface-variant)"};">
                    ${M.iconSvg(a.icon, 20, isPixel, true)}
                  </span>
                  <div style="flex:1;min-width:0;">
                    <strong style="font-size:14px;">${M.esc(a.title)}</strong>
                    <div class="text-xs muted">${M.esc(a.desc)}</div>
                  </div>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${Math.min(100, (a.progress / a.target) * 100)}%;background:${a.unlocked ? "var(--fz-income)" : "var(--fz-primary)"};"></div>
                </div>
                <div class="text-xs muted mono" style="margin-top:4px;text-align:right;">${a.progress}/${a.target}</div>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    if (sub === "AI") {
      const hist = ui.aiChatHistory || [];
      const hasKey = Boolean((s.userNvidiaApiKey || "").trim());
      return `
        <div class="stack-col">
          ${switcher}
          <div class="card card-primary-soft" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <strong>${M.esc(strings.aiAssistantTab)}</strong>
              <div class="text-xs muted">
                ${hasKey
                  ? `${C.localized(lang, "Conectado a modelo:", "Connected model:")} ${M.esc(s.selectedNvidiaModel)}`
                  : C.localized(lang, "Modo diagnóstico local instantáneo (puedes añadir tu API key opcional en Ajustes)", "Instant local engine active (optional NVIDIA NIM key can be configured in Settings)")}
              </div>
            </div>
            <button class="btn btn-outlined btn-sm" data-action="clear-ai-chat">${M.esc(strings.clear)}</button>
          </div>

          <div class="chip-row">
            ${[
              C.localized(lang, "¿Cómo van mis finanzas este mes?", "How are my finances this month?"),
              C.localized(lang, "¿Dónde puedo recortar gastos?", "Where can I cut spending?"),
              C.localized(lang, "Dame un plan 50/30/20 personalizado", "Give me a custom 50/30/20 plan")
            ].map((q) => `<button class="chip" data-action="ai-quick-prompt" data-prompt="${M.esc(q)}">${M.esc(q)}</button>`).join("")}
          </div>

          <div class="card stack-col" style="min-height:260px;max-height:420px;overflow-y:auto;">
            ${hist.length ? hist.map((msg) => `
              <div style="align-self:${msg.role === "user" ? "flex-end" : "flex-start"};max-width:86%;padding:10px 14px;border-radius:18px;background:${msg.role === "user" ? "var(--fz-primary)" : "var(--fz-surface-container)"};color:${msg.role === "user" ? "#FFFFFF" : "var(--fz-on-surface)"};white-space:pre-wrap;font-size:13.5px;">
                ${M.esc(msg.text)}
                ${msg.source ? `<div style="font-size:10.5px;opacity:0.7;margin-top:4px;">${M.esc(msg.source)}</div>` : ""}
              </div>
            `).join("") : `<p class="muted text-sm" style="margin:auto;text-align:center;">${C.localized(lang, "Haz una pregunta sobre tus ingresos, gastos, metas o deudas.", "Ask a question about your income, expenses, goals, or debts.")}</p>`}
            ${ui.aiLoading ? `<div class="text-xs muted">${C.localized(lang, "Analizando tus datos...", "Analyzing your data...")}</div>` : ""}
          </div>

          <form id="ai-chat-form" style="display:flex;gap:8px;">
            <input id="ai-prompt-input" class="input" type="text" placeholder="${C.localized(lang, "Escribe tu consulta financiera...", "Type your financial question...")}" />
            <button class="btn btn-primary" type="submit" ${ui.aiLoading ? "disabled" : ""}>${M.iconSvg("send", 18, isPixel, true)}</button>
          </form>
        </div>
      `;
    }

    // TIPS default subtab
    const tips = C.generateSmartTips(state);
    return `
      <div class="stack-col">
        <div class="section-header">
          ${switcher}
          ${tips.dismissedCount > 0 ? `<button class="btn btn-outlined btn-sm" data-action="restore-tips">${C.localized(lang, "Restaurar descartados", "Restore dismissed")} (${tips.dismissedCount})</button>` : ""}
        </div>

        <div class="stack-col">
          <h3 class="section-title">${C.localized(lang, "Alertas y análisis inteligente", "Smart alerts & insights")}</h3>
          ${tips.smartTips.length ? tips.smartTips.map((t) => `
            <div class="card" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
              <div>
                <span class="badge ${t.severity === "ALERT" ? "badge-expense" : (t.severity === "WARN" ? "badge-warning" : (t.severity === "GOOD" ? "badge-income" : "badge-primary"))}" style="margin-bottom:6px;">
                  ${M.esc(t.title)}
                </span>
                <p class="text-sm" style="margin:0;">${M.esc(t.body)}</p>
              </div>
              <button class="icon-btn" data-action="dismiss-tip" data-id="${M.esc(t.id)}" aria-label="${M.esc(strings.close)}">${M.iconSvg("close", 17, isPixel, true)}</button>
            </div>
          `).join("") : `<p class="text-sm muted">${C.localized(lang, "No hay alertas pendientes hoy.", "No pending alerts today.")}</p>`}
        </div>

        <div class="stack-col">
          <h3 class="section-title">${C.localized(lang, "Educación financiera práctica", "Practical financial guides")}</h3>
          <div class="grid-2">
            ${tips.eduTips.map((t) => `
              <div class="card">
                <div style="display:flex;justify-content:space-between;align-items:start;gap:8px;">
                  <strong style="font-size:15px;">${M.esc(t.title)}</strong>
                  <button class="icon-btn" data-action="dismiss-tip" data-id="${M.esc(t.id)}" aria-label="${M.esc(strings.close)}">${M.iconSvg("close", 16, isPixel, true)}</button>
                </div>
                <p class="text-sm muted" style="margin:6px 0 0;">${M.esc(t.body)}</p>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  // ---------- 5. SETTINGS HUB & 8 SUB-SCREENS (No Widgets, No Notifications) ----------
  function renderSettingsScreen(state, ui) {
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const sub = ui.settingsSub;

    if (!sub) {
      const q = String(ui.settingsSearch || "").trim().toLowerCase();
      const sections = [
        { key: "LANGUAGE_REGION", icon: "translate", title: C.localized(lang, "Idioma y Región", "Language & Region"), desc: C.localized(lang, "5 idiomas, formato de fecha e inicio de semana", "5 languages, date format & week start"), keywords: "idioma language region fecha date español english" },
        { key: "CURRENCY_FX", icon: "fx", title: C.localized(lang, "Divisa y Tasas FX", "Currency & FX Rates"), desc: C.localized(lang, "Divisa principal, compacto 25k, tasas en vivo y CUP", "Primary currency, compact 25k, live FX & CUP"), keywords: "divisa moneda currency fx tasa cambio cup eltoque compacto" },
        { key: "APPEARANCE_SECURITY", icon: "palette", title: C.localized(lang, "Apariencia y Seguridad", "Appearance & Security"), desc: C.localized(lang, "Temas (Por defecto / Pixel), modo oscuro, ocultar saldos y PIN", "Themes (Default / Pixel), dark mode, privacy mode & PIN"), keywords: "tema theme pixel oscuro claro privacy ocultar pin seguridad security nombre" },
        { key: "MONTHLY_PROFILE", icon: "calendar", title: C.localized(lang, "Ingresos y Gastos Fijos", "Income & Fixed Profile"), desc: C.localized(lang, "Modo de salario flexible y umbral de alertas", "Flexible salary schedule & budget alert threshold"), keywords: "salario salary fijo irregular cobro umbral presupuesto" },
        { key: "ORGANIZATION", icon: "folder", title: C.localized(lang, "Organización", "Organization"), desc: C.localized(lang, "Categorías, Cuentas, Etiquetas y Recurrentes", "Categories, Accounts, Tags & Recurring rules"), keywords: "categorias cuentas etiquetas tags recurrentes reglas" },
        { key: "BACKUP_DATA", icon: "backup", title: C.localized(lang, "Respaldos y Datos", "Backup & Data"), desc: C.localized(lang, "localStorage, respaldo JSON/CSV, ejemplo 12m y borrado", "localStorage, JSON/CSV backup, 12m sample & clear all"), keywords: "respaldo backup json csv exportar importar borrar sample ejemplo" },
        { key: "AI_SETTINGS", icon: "auto_awesome", title: C.localized(lang, "Asistente IA opcional", "Optional AI Assistant"), desc: C.localized(lang, "API key opcional de NVIDIA NIM y modelo", "Optional NVIDIA NIM API key & model"), keywords: "ia ai asistente nvidia llama deepseek" },
        { key: "ABOUT", icon: "info", title: C.localized(lang, "Información y Cambios", "About & Changelog"), desc: C.localized(lang, "Versión 1.3.0 Web, créditos Google Gemini y guía", "Version 1.3.0 Web, Google Gemini credits & tour"), keywords: "info acerca version 1.3.0 cambios changelog gemini tour" }
      ];

      const filtered = q
        ? sections.filter((sec) => (sec.title + " " + sec.desc + " " + sec.keywords).toLowerCase().includes(q))
        : sections;

      return `
        <div class="stack-col">
          <div class="section-header">
            <h2 class="page-title">${M.esc(strings.settingsTitle)}</h2>
            <span class="badge badge-primary">v1.3.0 Web</span>
          </div>

          <input id="settings-search-input" class="input" type="search" value="${M.esc(ui.settingsSearch || "")}" placeholder="${M.esc(strings.settingsSearchPlaceholder)}" />

          <div class="grid-2">
            ${filtered.map((sec) => `
              <button class="settings-hub-card" data-action="open-settings-sub" data-sub="${sec.key}">
                <span class="cat-badge" style="background:var(--fz-primary-container);color:var(--fz-on-primary-container);">
                  ${M.iconSvg(sec.icon, 21, isPixel, true)}
                </span>
                <div style="flex:1;min-width:0;">
                  <strong style="display:block;font-size:15px;">${M.esc(sec.title)}</strong>
                  <span class="text-xs muted">${M.esc(sec.desc)}</span>
                </div>
                ${M.iconSvg("chevron_right", 20, isPixel, true)}
              </button>
            `).join("")}
          </div>
        </div>
      `;
    }

    const backHeader = (title) => `
      <div style="display:flex;align-items:center;gap:10px;">
        <button class="icon-btn tonal" data-action="open-settings-sub" data-sub="" aria-label="${M.esc(strings.back)}">${M.iconSvg("back", 20, isPixel, true)}</button>
        <h2 class="page-title" style="font-size:21px;">${M.esc(title)}</h2>
      </div>
    `;

    if (sub === "LANGUAGE_REGION") {
      return `
        <div class="stack-col">
          ${backHeader(C.localized(lang, "Idioma y Región", "Language & Region"))}
          <div class="card stack-col">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Idioma de la aplicación", "App language")}</label>
              <div class="chip-wrap">
                ${M.LANGUAGE_META.map((lm) => `
                  <button class="chip ${s.language === lm.code ? "selected" : ""}" data-action="set-setting" data-key="language" data-val="${lm.code}">
                    ${M.esc(lm.nativeName)}
                  </button>
                `).join("")}
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Formato de fecha", "Date format")}</label>
              <div class="chip-wrap">
                <button class="chip ${s.dateFormat === "DMY" ? "selected" : ""}" data-action="set-setting" data-key="dateFormat" data-val="DMY">DD/MM/YYYY</button>
                <button class="chip ${s.dateFormat === "MDY" ? "selected" : ""}" data-action="set-setting" data-key="dateFormat" data-val="MDY">MM/DD/YYYY</button>
                <button class="chip ${s.dateFormat === "YMD" ? "selected" : ""}" data-action="set-setting" data-key="dateFormat" data-val="YMD">YYYY-MM-DD</button>
              </div>
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Primer día de la semana", "First day of week")}</label>
              <div class="chip-wrap">
                <button class="chip ${s.firstDayOfWeek === "MONDAY" ? "selected" : ""}" data-action="set-setting" data-key="firstDayOfWeek" data-val="MONDAY">${M.esc(strings.firstDays.MONDAY)}</button>
                <button class="chip ${s.firstDayOfWeek === "SUNDAY" ? "selected" : ""}" data-action="set-setting" data-key="firstDayOfWeek" data-val="SUNDAY">${M.esc(strings.firstDays.SUNDAY)}</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (sub === "CURRENCY_FX") {
      const cupRate = C.effectiveCupPerUsd(s);
      return `
        <div class="stack-col">
          ${backHeader(C.localized(lang, "Divisa y Tasas FX", "Currency & FX Rates"))}
          <div class="card stack-col">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Divisa principal", "Primary currency")}</label>
              <select id="setting-currency-select" class="select">
                ${M.CURRENCIES.map((c) => `<option value="${c.code}" ${s.currencyCode === c.code ? "selected" : ""}>${c.code} (${c.defaultSymbol}) — ${M.esc(c.names[lang] || c.names.ES)}</option>`).join("")}
              </select>
            </div>
            <div class="field-group" style="max-width:200px;">
              <label class="field-label">${C.localized(lang, "Símbolo personalizado", "Custom symbol")}</label>
              <input id="setting-symbol-input" class="input" type="text" maxlength="5" value="${M.esc(s.currencySymbol)}" />
            </div>
            <div class="switch-row">
              <div>
                <strong>${C.localized(lang, "Montos compactos (25k / 1.5M)", "Compact numbers (25k / 1.5M)")}</strong>
                <div class="text-xs muted">${C.localized(lang, "Acorta cifras grandes en tarjetas y resúmenes", "Shorten large figures on cards and summaries")}</div>
              </div>
              <button class="toggle-switch ${s.compactAmounts ? "on" : ""}" data-action="toggle-setting" data-key="compactAmounts" aria-label="Compact amounts"></button>
            </div>
          </div>

          <div class="card stack-col">
            <div class="section-header">
              <div>
                <strong>${C.localized(lang, "Tasas de cambio en vivo", "Live exchange rates")}</strong>
                <div class="text-xs muted">
                  ${s.fxLastUpdatedMillis ? `${M.esc(s.fxSourceName || "FX")} · ${D.formatTimestamp(s.fxLastUpdatedMillis, s.dateFormat)}` : C.localized(lang, "Usando tasas base sin conexión", "Using offline baseline rates")}
                </div>
              </div>
              <button class="btn btn-primary btn-sm" data-action="refresh-fx-rates">${M.iconSvg("refresh", 17, isPixel, true)} ${C.localized(lang, "Actualizar FX", "Refresh FX")}</button>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:end;">
              <div class="field-group" style="flex:1;min-width:170px;">
                <label class="field-label">1 USD → CUP (${C.localized(lang, "manual o elTOQUE", "manual or elTOQUE")})</label>
                <input id="setting-cup-rate" class="input mono" type="number" step="1" min="1" value="${M.esc(s.manualCupPerUsd || cupRate)}" />
              </div>
              <button class="btn btn-tonal" data-action="save-cup-rate">${M.esc(strings.apply)}</button>
              <button class="btn btn-outlined" data-action="fetch-eltoque-cup">elTOQUE</button>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-outlined btn-sm" data-action="open-fx-exchange">${M.esc(strings.toolFxExchange)}</button>
              <button class="btn btn-outlined btn-sm" data-action="open-cuba-converter">${M.esc(strings.toolConverterChange)}</button>
            </div>
          </div>
        </div>
      `;
    }

    if (sub === "APPEARANCE_SECURITY") {
      return `
        <div class="stack-col">
          ${backHeader(C.localized(lang, "Apariencia y Seguridad", "Appearance & Security"))}
          <div class="card stack-col">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Tu nombre (saludo personalizado)", "Your name (custom greeting)")}</label>
              <div style="display:flex;gap:8px;">
                <input id="setting-username-input" class="input" type="text" value="${M.esc(s.userName || "")}" placeholder="${C.localized(lang, "Ej: Alex", "e.g. Alex")}" />
                <button class="btn btn-tonal" data-action="save-username">${M.esc(strings.save)}</button>
              </div>
            </div>

            <div class="field-group">
              <label class="field-label">${M.esc(strings.visualThemesTitle)}</label>
              <div class="text-xs muted" style="margin-bottom:6px;">${M.esc(strings.visualThemesSubtitle)}</div>
              <div class="grid-2">
                <button class="theme-preview-card ${s.visualTheme === "DEFAULT" ? "selected" : ""}" data-action="set-setting" data-key="visualTheme" data-val="DEFAULT">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong>${M.esc(strings.visualThemeDefault)}</strong>
                    ${s.visualTheme === "DEFAULT" ? M.iconSvg("check_circle", 18, false, true) : ""}
                  </div>
                  <div class="text-xs muted">${M.esc(strings.visualThemeDefaultDesc)}</div>
                  <div style="display:flex;gap:6px;">
                    <span style="width:24px;height:14px;border-radius:5px;background:#007BFF;"></span>
                    <span style="width:24px;height:14px;border-radius:5px;background:#0891B2;"></span>
                    <span style="width:24px;height:14px;border-radius:5px;background:#10B981;"></span>
                  </div>
                </button>
                <button class="theme-preview-card ${s.visualTheme === "PIXEL" ? "selected" : ""}" data-action="set-setting" data-key="visualTheme" data-val="PIXEL">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong>${M.esc(strings.visualThemePixel)}</strong>
                    ${s.visualTheme === "PIXEL" ? M.iconSvg("check_circle", 18, true, true) : ""}
                  </div>
                  <div class="text-xs muted">${M.esc(strings.visualThemePixelDesc)}</div>
                  <div style="display:flex;gap:6px;">
                    <span style="width:24px;height:14px;border-radius:999px;background:#0B57D0;"></span>
                    <span style="width:24px;height:14px;border-radius:999px;background:#D3E3FD;"></span>
                    <span style="width:24px;height:14px;border-radius:999px;background:#146C2E;"></span>
                  </div>
                </button>
              </div>
            </div>

            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Modo de color", "Color mode")}</label>
              <div class="chip-wrap">
                ${["LIGHT", "DARK", "SYSTEM"].map((m) => `
                  <button class="chip ${s.themeMode === m ? "selected" : ""}" data-action="set-setting" data-key="themeMode" data-val="${m}">${M.esc(strings.themeModes[m])}</button>
                `).join("")}
              </div>
            </div>

            <div class="switch-row">
              <div>
                <strong>${C.localized(lang, "Modo privacidad (ocultar montos)", "Privacy mode (hide amounts)")}</strong>
                <div class="text-xs muted">${C.localized(lang, "Reemplaza todos los montos por •••••• en pantalla y gráficos", "Masks all currency figures with •••••• across screens & charts")}</div>
              </div>
              <button class="toggle-switch ${s.privacyMode ? "on" : ""}" data-action="toggle-setting" data-key="privacyMode" aria-label="Privacy mode"></button>
            </div>
          </div>

          <div class="card stack-col">
            <div class="section-header">
              <div>
                <strong>${C.localized(lang, "Bloqueo con PIN local (4 dígitos)", "Local 4-digit PIN lock")}</strong>
                <div class="text-xs muted">${s.pinHash ? C.localized(lang, "PIN activo: también protege eliminaciones e importaciones", "PIN active: also protects deletes and imports") : C.localized(lang, "Sin PIN configurado", "No PIN configured")}</div>
              </div>
              <div style="display:flex;gap:8px;">
                <button class="btn btn-tonal btn-sm" data-action="open-pin-setup">${s.pinHash ? M.esc(strings.change) : M.esc(strings.configure)}</button>
                ${s.pinHash ? `<button class="btn btn-danger-soft btn-sm" data-action="remove-pin">${M.esc(strings.delete)}</button>` : ""}
              </div>
            </div>
            <button class="btn btn-outlined btn-sm" data-action="reopen-wizard">${C.localized(lang, "Abrir asistente inicial de configuración", "Reopen initial setup wizard")}</button>
          </div>
        </div>
      `;
    }

    if (sub === "MONTHLY_PROFILE") {
      const days = s.salaryWeekdays || [];
      return `
        <div class="stack-col">
          ${backHeader(C.localized(lang, "Ingresos y Gastos Fijos", "Income & Fixed Profile"))}
          <div class="card stack-col">
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Modo de ingreso / salario", "Salary schedule mode")}</label>
              <div class="stack-col" style="gap:8px;">
                ${[
                  { k: M.SalaryScheduleMode.FIXED, t: C.localized(lang, "Fijo / Mensual / Quincenal", "Fixed / Monthly / Biweekly"), d: C.localized(lang, "Proyecta ingresos recurrentes futuros en el mes", "Includes upcoming recurring salary in forecasts") },
                  { k: M.SalaryScheduleMode.MULTI_WEEKDAY, t: C.localized(lang, "Varios días por semana", "Multiple weekdays"), d: C.localized(lang, "Selecciona los días habituales de cobro", "Pick your regular paydays") },
                  { k: M.SalaryScheduleMode.IRREGULAR_VARIABLE, t: C.localized(lang, "Irregular / Variable (conservador)", "Irregular / Variable (conservative)"), d: C.localized(lang, "No proyecta ingresos futuros; usa solo lo ya cobrado y muestra '+ Cobro'", "No future income projection; uses collected income only and shows '+ Collect'") }
                ].map((opt) => `
                  <button class="theme-preview-card ${s.salaryMode === opt.k ? "selected" : ""}" data-action="set-setting" data-key="salaryMode" data-val="${opt.k}">
                    <strong>${M.esc(opt.t)}</strong>
                    <span class="text-xs muted">${M.esc(opt.d)}</span>
                  </button>
                `).join("")}
              </div>
            </div>

            ${s.salaryMode === M.SalaryScheduleMode.MULTI_WEEKDAY ? `
              <div class="field-group">
                <label class="field-label">${C.localized(lang, "Días de cobro", "Paydays")}</label>
                <div class="chip-wrap">
                  ${[1, 2, 3, 4, 5, 6, 7].map((iso) => `
                    <button class="chip ${days.includes(iso) ? "selected" : ""}" data-action="toggle-salary-weekday" data-day="${iso}">
                      ${D.weekdayShortByIso(iso, lang)}
                    </button>
                  `).join("")}
                </div>
              </div>
            ` : ""}

            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Umbral de alerta en presupuestos (%)", "Budget alert threshold (%)")}: <strong class="mono">${s.budgetAlertThresholdPct || 80}%</strong></label>
              <input id="setting-threshold-range" type="range" min="50" max="100" step="5" value="${s.budgetAlertThresholdPct || 80}" style="width:100%;accent-color:var(--fz-primary);" />
            </div>
          </div>
        </div>
      `;
    }

    if (sub === "ORGANIZATION") {
      const tab = ui.orgTab || "CATEGORIES";
      return `
        <div class="stack-col">
          ${backHeader(C.localized(lang, "Organización", "Organization"))}
          <div class="segmented">
            <button class="${tab === "CATEGORIES" ? "active" : ""}" data-action="set-org-tab" data-tab="CATEGORIES">${C.localized(lang, "Categorías", "Categories")}</button>
            <button class="${tab === "TAGS" ? "active" : ""}" data-action="set-org-tab" data-tab="TAGS">${C.localized(lang, "Etiquetas", "Tags")}</button>
            <button class="${tab === "RECURRING" ? "active" : ""}" data-action="set-org-tab" data-tab="RECURRING">${C.localized(lang, "Recurrentes", "Recurring")}</button>
          </div>

          ${tab === "CATEGORIES" ? `
            <div class="card stack-col">
              <div class="section-header">
                <strong>${C.localized(lang, "Categorías", "Categories")} (${(state.categories || []).length})</strong>
                <button class="btn btn-primary btn-sm" data-action="open-category-modal">${M.iconSvg("add", 16, isPixel, true)} ${M.esc(strings.newBtn)}</button>
              </div>
              <div class="grid-2">
                ${(state.categories || []).map((c) => {
                  const col = M.colorFromLong(c.colorHex);
                  return `
                    <div class="movement-row">
                      <span class="cat-badge" style="background:color-mix(in srgb,${col} 18%,transparent);color:${col};">${M.iconSvg(c.iconKey, 18, isPixel, true)}</span>
                      <div style="flex:1;min-width:0;">
                        <strong class="truncate">${M.esc(I.categoryDisplayName(c, lang))}</strong>
                        <div class="text-xs muted">${M.esc(strings.movTypes[c.type])}</div>
                      </div>
                      <button class="icon-btn" data-action="edit-category" data-id="${M.esc(c.id)}">${M.iconSvg("edit", 16, isPixel, true)}</button>
                      <button class="icon-btn" data-action="delete-category" data-id="${M.esc(c.id)}">${M.iconSvg("delete", 16, isPixel, true)}</button>
                    </div>
                  `;
                }).join("")}
              </div>
            </div>
          ` : ""}

          ${tab === "TAGS" ? `
            <div class="card stack-col">
              <form id="add-tag-form" style="display:flex;gap:8px;">
                <input id="new-tag-input" class="input" type="text" placeholder="${C.localized(lang, "Nueva etiqueta...", "New tag...")}" />
                <button class="btn btn-primary" type="submit">${M.esc(strings.add)}</button>
              </form>
              <div class="chip-wrap">
                ${(s.customTags || []).map((tg) => `
                  <span class="chip">
                    #${M.esc(tg)}
                    <button type="button" data-action="delete-tag" data-tag="${M.esc(tg)}" style="border:none;background:none;padding:0 2px;font-weight:800;">×</button>
                  </span>
                `).join("")}
              </div>
            </div>
          ` : ""}

          ${tab === "RECURRING" ? `
            <div class="card stack-col">
              <div class="section-header">
                <strong>${C.localized(lang, "Reglas recurrentes", "Recurring rules")} (${(state.recurringRules || []).length})</strong>
                <button class="btn btn-primary btn-sm" data-action="open-recurring-modal">${M.iconSvg("add", 16, isPixel, true)} ${M.esc(strings.newBtn)}</button>
              </div>
              ${(state.recurringRules || []).length ? (state.recurringRules || []).map((r) => `
                <div class="movement-row">
                  <div style="flex:1;min-width:0;">
                    <strong>${M.esc(r.title)}</strong>
                    <div class="text-xs muted">${M.esc(strings.frequencies[r.frequency] || r.frequency)} · ${C.localized(lang, "Próx:", "Next:")} ${D.formatDate(r.nextDueDateKey, s.dateFormat)}</div>
                  </div>
                  <div class="mono" style="font-weight:700;">${F.formatMoneyInCurrency(r.amount, r.currencyCode, s)}</div>
                  <button class="toggle-switch ${r.active ? "on" : ""}" data-action="toggle-recurring" data-id="${M.esc(r.id)}" aria-label="Toggle rule"></button>
                  <button class="icon-btn" data-action="delete-recurring" data-id="${M.esc(r.id)}">${M.iconSvg("delete", 16, isPixel, true)}</button>
                </div>
              `).join("") : `<p class="text-sm muted">${C.localized(lang, "Sin reglas recurrentes configuradas.", "No recurring rules yet.")}</p>`}
            </div>
          ` : ""}
        </div>
      `;
    }

    if (sub === "BACKUP_DATA") {
      const snap = FZ.Storage.loadAutoBackupSnapshot();
      return `
        <div class="stack-col">
          ${backHeader(C.localized(lang, "Respaldos y Datos", "Backup & Data"))}
          <div class="card stack-col">
            <div class="switch-row">
              <div>
                <strong>${C.localized(lang, "Auto-respaldo semanal en localStorage", "Weekly auto-backup in localStorage")}</strong>
                <div class="text-xs muted">
                  ${snap ? `${C.localized(lang, "Última copia:", "Last snapshot:")} ${D.formatTimestamp(snap.savedAtMillis, s.dateFormat)}` : C.localized(lang, "Aún no se ha guardado una copia automática", "No automatic snapshot saved yet")}
                </div>
              </div>
              <button class="toggle-switch ${s.autoBackupEnabled ? "on" : ""}" data-action="toggle-setting" data-key="autoBackupEnabled" aria-label="Auto backup"></button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-tonal btn-sm" data-action="save-snapshot-now">${C.localized(lang, "Guardar instantánea ahora", "Save snapshot now")}</button>
              ${snap ? `<button class="btn btn-outlined btn-sm" data-action="restore-snapshot">${C.localized(lang, "Restaurar instantánea", "Restore snapshot")}</button>` : ""}
            </div>
          </div>

          <div class="card stack-col">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong>${C.localized(lang, "Portabilidad entre Android y Web", "Cross-device Android & Web portability")}</strong>
              <span class="badge badge-income">${M.esc(strings.androidCompatBadge)}</span>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" data-action="export-json">${M.iconSvg("download", 16, isPixel, true)} ${C.localized(lang, "Exportar JSON", "Export JSON")}</button>
              <button class="btn btn-tonal btn-sm" data-action="export-json-encrypted">${M.iconSvg("lock", 16, isPixel, true)} ${M.esc(strings.exportEncryptedJsonBtn)}</button>
              <button class="btn btn-tonal btn-sm" data-action="import-json">${M.iconSvg("backup", 16, isPixel, true)} ${C.localized(lang, "Importar JSON", "Import JSON")}</button>
              <button class="btn btn-outlined btn-sm" data-action="export-all-csv">${M.iconSvg("download", 16, isPixel, true)} ${C.localized(lang, "Exportar CSV", "Export CSV")}</button>
            </div>
          </div>

          <div class="card stack-col" style="border-color:color-mix(in srgb,var(--fz-expense) 35%,transparent);">
            <strong style="color:var(--fz-expense);">${C.localized(lang, "Zona de pruebas y reinicio", "Sample data & reset zone")}</strong>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-tonal btn-sm" data-action="load-sample">${M.esc(strings.loadSampleData)}</button>
              <button class="btn btn-danger-soft btn-sm" data-action="clear-all-data">${C.localized(lang, "Borrar todos los datos", "Delete all data")}</button>
            </div>
          </div>
        </div>
      `;
    }

    if (sub === "AI_SETTINGS") {
      return `
        <div class="stack-col">
          ${backHeader(C.localized(lang, "Asistente IA opcional", "Optional AI Assistant"))}
          <div class="card stack-col">
            <p class="text-sm muted" style="margin:0;">
              ${C.localized(lang, "Opcional: añade tu clave de NVIDIA NIM para usar modelos en la nube. Si la dejas vacía, FinanZen Web usará su motor financiero local.", "Optional: add a NVIDIA NIM API key for cloud LLM answers. If empty, FinanZen Web uses its built-in local financial engine.")}
            </p>
            <div class="field-group">
              <label class="field-label">NVIDIA NIM API Key</label>
              <input id="setting-nvidia-key" class="input mono" type="password" value="${M.esc(s.userNvidiaApiKey || "")}" placeholder="nvapi-..." />
            </div>
            <div class="field-group">
              <label class="field-label">${C.localized(lang, "Modelo preferido", "Preferred model")}</label>
              <select id="setting-nvidia-model" class="select">
                ${M.NVIDIA_AI_MODEL_OPTIONS.map((m) => `<option value="${M.esc(m.id)}" ${s.selectedNvidiaModel === m.id ? "selected" : ""}>${M.esc(m.label)}</option>`).join("")}
              </select>
            </div>
            <div>
              <button class="btn btn-primary" data-action="save-ai-settings">${M.esc(strings.save)}</button>
            </div>
          </div>
        </div>
      `;
    }

    // ABOUT & CHANGELOG + PWA INSTALL CARD
    const releases = I.changelogFor(lang);
    const approxBytes = new Blob([JSON.stringify(state)]).size;
    return `
      <div class="stack-col">
        ${backHeader(C.localized(lang, "Información y Registro de Cambios", "About & Changelog"))}
        <div class="card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;">
          <div style="display:flex;align-items:center;gap:14px;">
            <img src="assets/img_app_icon.webp" alt="FinanZen" style="width:62px;height:62px;border-radius:16px;object-fit:cover;" />
            <div>
              <strong style="font-size:18px;">FinanZen Web</strong>
              <div class="text-xs muted">${C.localized(lang, "Versión", "Version")} 1.3.0 Web · localStorage</div>
              <div class="text-xs" style="color:var(--fz-primary);margin-top:2px;">${M.esc(strings.creditsAiValue)}</div>
            </div>
          </div>
          ${ui.isStandalone
            ? `<span class="badge badge-income">${M.iconSvg("check_circle", 14, isPixel, true)} ${M.esc(strings.installAppInstalled)}</span>`
            : `<button class="btn btn-primary btn-sm" data-action="install-pwa">${M.iconSvg("download", 16, isPixel, true)} ${M.esc(strings.installAppBtn)}</button>`}
        </div>

        <div class="card stack-col">
          <div class="section-header">
            <strong>${C.localized(lang, "Diagnósticos locales", "Local diagnostics")}</strong>
            <button class="btn btn-tonal btn-sm" data-action="start-tour">${C.localized(lang, "Iniciar tour guiado", "Start guided tour")}</button>
          </div>
          <div class="grid-3 text-sm">
            <div class="card-tonal" style="padding:10px 12px;border-radius:12px;">
              <div class="text-xs muted">${M.esc(strings.movementsTab)}</div>
              <strong class="mono">${(state.movements || []).length}</strong>
            </div>
            <div class="card-tonal" style="padding:10px 12px;border-radius:12px;">
              <div class="text-xs muted">${M.esc(strings.accountsTab)} / ${M.esc(strings.goalsTitle)}</div>
              <strong class="mono">${(state.accounts || []).length} / ${(state.goals || []).length}</strong>
            </div>
            <div class="card-tonal" style="padding:10px 12px;border-radius:12px;">
              <div class="text-xs muted">localStorage</div>
              <strong class="mono">${(approxBytes / 1024).toFixed(1)} KB</strong>
            </div>
          </div>
        </div>

        <div class="card stack-col">
          <h3 class="section-title">${C.localized(lang, "Registro de cambios", "Changelog")}</h3>
          ${releases.map((rel) => `
            <div class="card-tonal" style="padding:14px;border-radius:16px;">
              <div class="section-header" style="margin-bottom:6px;">
                <strong>v${M.esc(rel.versionName)} · ${M.esc(rel.title)}</strong>
                <span class="badge badge-primary">${M.esc(rel.dateLabel)}</span>
              </div>
              <ul style="margin:6px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:5px;" class="text-sm">
                ${rel.entries.map((e) => `<li><strong>[${M.esc(e.kind)}]</strong> ${M.esc(e.text)}</li>`).join("")}
              </ul>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  FZ.ScreensSecondary = {
    renderBudgetsScreen,
    renderGoalsScreen,
    renderDebtsScreen,
    renderTipsScreen,
    renderSettingsScreen
  };
})(window);
