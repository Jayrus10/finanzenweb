(function (global) {
  "use strict";

  const FZ = (global.FinanZen = global.FinanZen || {});
  const M = FZ.Models;
  const I = FZ.I18n;
  const C = FZ.Calc;
  const D = I.DateUtils;
  const F = I.FormatUtils;

  function renderMovementRow(mov, state, opts) {
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const cats = {}; (state.categories || []).forEach((c) => { cats[c.id] = c; });
    const accs = {}; (state.accounts || []).forEach((a) => { accs[a.id] = a; });

    const cat = cats[mov.categoryId];
    const acc = accs[mov.accountId];
    const toAcc = mov.toAccountId ? accs[mov.toAccountId] : null;
    const catColor = mov.type === M.MovementType.TRANSFER
      ? "var(--fz-primary)"
      : (cat ? M.colorFromLong(cat.colorHex) : "#64748B");
    const iconKey = mov.type === M.MovementType.TRANSFER
      ? "compare_arrows"
      : (cat ? cat.iconKey : "category");

    const title = mov.description
      ? M.esc(mov.description)
      : (mov.type === M.MovementType.TRANSFER
          ? `${acc ? M.esc(I.accountDisplayName(acc, lang)) : ""} → ${toAcc ? M.esc(I.accountDisplayName(toAcc, lang)) : ""}`
          : M.esc(cat ? I.categoryDisplayName(cat, lang) : strings.movTypes[mov.type]));

    const movCur = C.movementCurrency(mov, accs, s);
    const isForeign = F.isForeignCurrency(movCur, s);
    const primaryAmt = C.movementAmountInPrimary(mov, s);
    const sign = mov.type === M.MovementType.INCOME ? "+" : (mov.type === M.MovementType.EXPENSE ? "-" : "");
    const amtColor = mov.type === M.MovementType.INCOME
      ? "var(--fz-income)"
      : (mov.type === M.MovementType.EXPENSE ? "var(--fz-expense)" : "var(--fz-primary)");

    const nativeStr = isForeign
      ? `${sign}${F.formatMoneyInCurrency(mov.amount, movCur, s)}`
      : `${sign}${F.formatMoney(primaryAmt, s)}`;
    const equivHtml = isForeign
      ? `<div class="text-xs muted mono">≈ ${sign}${F.formatMoney(primaryAmt, s)}</div>`
      : "";

    const multi = Boolean(opts && opts.multiSelect);
    const selected = Boolean(opts && opts.selectedIds && opts.selectedIds.has(mov.id));
    const fixedTag = mov.isRecurringInstance || (mov.tags || []).some(I.isFixedTag);
    const remTag = (mov.tags || []).some(I.isRemittanceTag);

    return `
      <div class="movement-row" data-action="${multi ? "toggle-select-mov" : "edit-mov"}" data-id="${M.esc(mov.id)}" style="cursor:pointer;${selected ? "border-color:var(--fz-primary);background:color-mix(in srgb,var(--fz-primary-container) 35%,var(--fz-surface));" : ""}">
        ${multi ? `<input type="checkbox" ${selected ? "checked" : ""} aria-label="Select" style="width:18px;height:18px;accent-color:var(--fz-primary);" />` : ""}
        <div class="cat-badge" style="background:color-mix(in srgb,${catColor} 16%,transparent);color:${catColor};">
          ${M.iconSvg(iconKey, 20, isPixel, true)}
        </div>
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong class="truncate" style="font-size:14px;">${title}</strong>
            ${mov.subcategory ? `<span class="text-xs muted">· ${M.esc(mov.subcategory)}</span>` : ""}
            ${fixedTag ? `<span class="badge badge-primary">${C.localized(lang, "Fijo", "Fixed")}</span>` : ""}
            ${remTag ? `<span class="badge badge-savings">${C.localized(lang, "Remesa", "Remit.")}</span>` : ""}
            ${isForeign ? `<span class="badge badge-warning">${M.esc(movCur)}</span>` : ""}
          </div>
          <div class="text-xs muted truncate" style="margin-top:2px;">
            ${acc ? M.esc(I.accountDisplayName(acc, lang)) : ""}${toAcc ? ` → ${M.esc(I.accountDisplayName(toAcc, lang))}` : ""} · ${D.formatDate(mov.dateKey, s.dateFormat)}
            ${mov.type === M.MovementType.EXPENSE ? ` · ${M.esc(strings.naturesShort[mov.nature] || "")}` : ""}
            ${mov.note ? ` · 📝` : ""}
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0;">
          <div class="mono" style="font-weight:800;font-size:14.5px;color:${amtColor};">${nativeStr}</div>
          ${equivHtml}
        </div>
      </div>
    `;
  }

  // ---------- HOME DASHBOARD ----------
  function renderHomeScreen(state, ui) {
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const todayKey = D.todayKey();
    const curMk = D.currentMonthKey();

    const hr = new Date().getHours();
    const gIdx = hr < 12 ? 0 : (hr < 19 ? 1 : 2);
    const greeting = strings.greetingWithName(strings.greetings[gIdx], s.userName);

    const avail = C.computeMonthlyAvailability(curMk, state);
    const sum = C.computePeriodSummary(M.SummaryPeriod.MONTHLY, todayKey, state);
    const ratio = C.compute503020(curMk, state);
    const forecast = C.computeMonthlyForecast(curMk, state);
    const health = C.computeHealthScore(curMk, state);
    const balances = C.computeAccountBalances(state.accounts, state.movements, s, null, state.debts);
    const streak = C.computeStreakDays(state.movements, todayKey);
    const tips = C.generateSmartTips(state);
    const bannerAlerts = C.generateBannerAlerts(state);

    const globalBudget = (state.budgets || []).find((b) => b.monthKey === curMk && !b.categoryId);
    const gbLimit = globalBudget ? Number(globalBudget.limitAmount) || 0 : 0;
    const gbPct = gbLimit > 0 ? Math.min(100, (sum.totalExpense / gbLimit) * 100) : 0;
    const recent5 = C.filterMovements(state.movements, C.defaultFilterState(), state).slice(0, 5);
    const isIrregular = s.salaryMode === M.SalaryScheduleMode.IRREGULAR_VARIABLE;

    const emptyBanner = (state.movements || []).length === 0 ? `
      <div class="card card-primary-soft" style="display:flex;flex-wrap:wrap;align-items:center;gap:16px;">
        <img src="assets/img_empty_finances.webp" alt="" style="width:92px;height:92px;border-radius:18px;object-fit:cover;flex-shrink:0;" />
        <div style="flex:1;min-width:220px;">
          <h3 style="margin:0 0 4px;font-size:17px;">${M.esc(strings.emptyHomeTitle)}</h3>
          <p class="text-sm muted" style="margin:0 0 12px;">${M.esc(strings.emptyHomeBody)}</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button class="btn btn-primary btn-sm" data-action="open-full-mov">${M.iconSvg("add", 17, isPixel, true)} ${M.esc(strings.addMovement)}</button>
            <button class="btn btn-tonal btn-sm" data-action="load-sample">${M.esc(strings.loadSampleData)}</button>
          </div>
        </div>
      </div>
    ` : "";

    const bannersHtml = bannerAlerts.map((b) => `
      <div class="banner-alert-card ${b.priority === "HIGH" ? "high" : ""}">
        <div style="flex:1;min-width:0;">
          <strong style="font-size:13.5px;display:block;color:${b.priority === "HIGH" ? "var(--fz-expense)" : "var(--fz-primary)"};">${M.esc(b.title)}</strong>
          <div class="text-xs muted" style="margin-top:2px;">${M.esc(b.body)}</div>
        </div>
        <button class="btn btn-text btn-sm" data-action="dismiss-tip" data-id="${M.esc(b.id)}">${M.esc(strings.dismissTipBtn)}</button>
      </div>
    `).join("");

    const pwaInstallBanner = (!ui.isStandalone && !ui.dismissedInstallBanner) ? `
      <div class="install-pwa-card">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
          <img src="assets/icon-192.png" alt="" style="width:38px;height:38px;border-radius:11px;flex-shrink:0;" />
          <div style="min-width:0;">
            <strong style="font-size:13.5px;display:block;">${M.esc(strings.installAppTitle)}</strong>
            <div class="text-xs muted truncate">${M.esc(strings.installAppDesc)}</div>
          </div>
        </div>
        <div style="display:flex;gap:4px;flex-shrink:0;">
          <button class="btn btn-primary btn-sm" data-action="install-pwa">${M.iconSvg("download", 15, isPixel, true)} ${M.esc(strings.installAppBtn)}</button>
          <button class="icon-btn" data-action="dismiss-install-banner" aria-label="${M.esc(strings.close)}">${M.iconSvg("close", 16, isPixel, true)}</button>
        </div>
      </div>
    ` : "";

    return `
      <div class="stack-col">
        <!-- Greeting + Streak + Quick Collect (if irregular salary) -->
        <div class="section-header">
          <div>
            <h2 class="page-title">${M.esc(greeting)} 👋</h2>
            <div class="text-xs muted">${M.esc(D.formatMonthYear(curMk, lang))}</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${isIrregular ? `
              <button class="btn btn-tonal btn-sm" data-action="quick-collect-income" style="background:var(--fz-income-container);color:var(--fz-income);">
                ${M.esc(strings.salaryIrregularQuickCollect)}
              </button>
            ` : ""}
            <button class="chip" data-action="open-streaks-hub" style="border-color:color-mix(in srgb,var(--fz-primary) 30%,transparent);background:var(--fz-primary-container);color:var(--fz-on-primary-container);">
              ${M.iconSvg("fire", 16, isPixel, true)}
              <span class="mono">${streak}</span> ${M.esc(strings.streakSuffix)}
            </button>
          </div>
        </div>

        ${emptyBanner}
        ${bannersHtml}
        ${pwaInstallBanner}

        <!-- Quick Actions (4 buttons) -->
        <div class="grid-4">
          <button class="quick-action-tile" data-action="open-quick-mov" data-type="EXPENSE">
            <span class="quick-action-icon" style="background:var(--fz-expense-container);color:var(--fz-expense);">${M.iconSvg("arrow_up", 20, isPixel, true)}</span>
            <span>${M.esc(strings.quickActions.expense)}</span>
          </button>
          <button class="quick-action-tile" data-action="open-quick-mov" data-type="INCOME">
            <span class="quick-action-icon" style="background:var(--fz-income-container);color:var(--fz-income);">${M.iconSvg("arrow_down", 20, isPixel, true)}</span>
            <span>${M.esc(strings.quickActions.income)}</span>
          </button>
          <button class="quick-action-tile" data-action="open-quick-mov" data-type="TRANSFER">
            <span class="quick-action-icon" style="background:var(--fz-primary-container);color:var(--fz-primary);">${M.iconSvg("compare_arrows", 20, isPixel, true)}</span>
            <span>${M.esc(strings.quickActions.transfer)}</span>
          </button>
          <button class="quick-action-tile" data-action="go-tab" data-tab="DEBTS">
            <span class="quick-action-icon" style="background:var(--fz-warning-container);color:var(--fz-warning);">${M.iconSvg("payments", 20, isPixel, true)}</span>
            <span>${M.esc(strings.quickActions.payDebt)}</span>
          </button>
        </div>

        <!-- Cuba Tools Strip (FX Exchange, Converter / Change, Remittance) -->
        <div class="chip-row">
          <button class="chip" data-action="open-fx-exchange">${M.iconSvg("fx", 16, isPixel, true)} ${M.esc(strings.toolFxExchange)}</button>
          <button class="chip" data-action="open-cuba-converter">${M.iconSvg("calc", 16, isPixel, true)} ${M.esc(strings.toolConverterChange)}</button>
          <button class="chip" data-action="open-remittance">${M.iconSvg("send", 16, isPixel, true)} ${M.esc(strings.toolRemittance)}</button>
          <button class="chip" data-action="open-full-mov">${M.iconSvg("edit", 16, isPixel, true)} ${M.esc(strings.moreOptionsBtn)}</button>
        </div>

        <!-- Hero Card + End-of-Month Forecast -->
        <div class="grid-dashboard-top">
          <div class="hero-card">
            <img src="assets/img_zen_hero.webp" alt="" class="hero-card-art" />
            <div style="position:relative;z-index:1;display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span class="text-xs" style="opacity:0.86;font-weight:600;">${M.esc(strings.totalNetWorth)}</span>
                <span class="badge" style="background:rgba(255,255,255,0.18);color:#fff;">
                  ${M.esc(strings.daysRemainingInMonth(avail.daysRemaining))}
                </span>
              </div>
              <div class="mono" style="font-size:32px;font-weight:800;letter-spacing:-0.02em;">
                ${F.formatMoney(balances.totalNetWorth, s)}
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.18);">
                <div>
                  <div class="text-xs" style="opacity:0.8;">${M.esc(strings.availableThisMonthToday)}</div>
                  <div class="mono" style="font-size:17px;font-weight:700;">${F.formatMoney(avail.availableThisMonth, s)}</div>
                </div>
                <div>
                  <div class="text-xs" style="opacity:0.8;">${M.esc(strings.availableTodayPerDay)}</div>
                  <div class="mono" style="font-size:17px;font-weight:700;">${F.formatMoney(avail.availablePerDay, s)}</div>
                </div>
              </div>
              ${avail.isDeficit ? `<div class="badge" style="background:rgba(239,68,68,0.28);color:#FEE2E2;">${M.esc(strings.deficitThisMonthHint)}</div>` : ""}
            </div>
          </div>

          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div class="section-header">
              <strong style="font-size:15px;">${M.esc(strings.monthlyForecastTitle)}</strong>
              ${forecast.isIrregularMode ? `<span class="badge badge-warning">${M.esc(strings.salaryIrregularBadge)}</span>` : `<span class="badge badge-primary">${forecast.elapsedDays}/${forecast.totalDays}d</span>`}
            </div>
            <div>
              <div class="text-xs muted">${M.esc(strings.monthlyForecastProjectedEnd)}</div>
              <div class="mono" style="font-size:24px;font-weight:800;color:${forecast.projectedNetEnd >= 0 ? "var(--fz-income)" : "var(--fz-expense)"};">
                ${F.formatMoney(forecast.projectedNetEnd, s)}
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div class="card-tonal" style="padding:10px 12px;border-radius:14px;">
                <div class="text-xs muted">${M.esc(strings.monthlyForecastVariablePace)}</div>
                <div class="mono" style="font-weight:700;font-size:13.5px;">${F.formatMoney(forecast.variableDailyPace, s)}/d</div>
              </div>
              <div class="card-tonal" style="padding:10px 12px;border-radius:14px;">
                <div class="text-xs muted">${M.esc(strings.monthlyForecastPendingRec)}</div>
                <div class="mono" style="font-weight:700;font-size:13.5px;color:var(--fz-expense);">-${F.formatMoney(forecast.pendingRecurringExpense, s)}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 4 KPI Cards -->
        <div class="grid-kpi">
          <div class="card">
            <div class="text-xs muted">${M.esc(strings.monthIncome)}</div>
            <div class="mono" style="font-size:20px;font-weight:800;color:var(--fz-income);margin-top:4px;">${F.formatMoney(sum.totalIncome, s)}</div>
            <div class="text-xs muted" style="margin-top:4px;">${sum.incomeDeltaPct !== null ? `${sum.incomeDeltaPct >= 0 ? "+" : ""}${sum.incomeDeltaPct.toFixed(0)}% ${M.esc(strings.vsPrevMonth)}` : M.esc(strings.noPrevMonth)}</div>
          </div>
          <div class="card">
            <div class="text-xs muted">${M.esc(strings.monthExpense)}</div>
            <div class="mono" style="font-size:20px;font-weight:800;color:var(--fz-expense);margin-top:4px;">${F.formatMoney(sum.totalExpense, s)}</div>
            <div class="text-xs muted" style="margin-top:4px;">${sum.expenseDeltaPct !== null ? `${sum.expenseDeltaPct >= 0 ? "+" : ""}${sum.expenseDeltaPct.toFixed(0)}% ${M.esc(strings.vsPrevMonth)}` : M.esc(strings.noPrevMonth)}</div>
          </div>
          <div class="card">
            <div class="text-xs muted">${M.esc(strings.savingsRate)}</div>
            <div class="mono" style="font-size:20px;font-weight:800;color:var(--fz-savings);margin-top:4px;">${F.formatPercent(sum.savingsRatePct)}</div>
            <div class="text-xs muted" style="margin-top:4px;">${M.esc(strings.suggestedGoal20)}</div>
          </div>
          <div class="card">
            <div class="text-xs muted">${M.esc(strings.necessaryVsWant)}</div>
            <div class="mono" style="font-size:16px;font-weight:800;margin-top:4px;">${ratio.necessaryPct.toFixed(0)}% / ${ratio.wantsPct.toFixed(0)}%</div>
            <div class="progress-track" style="margin-top:8px;">
              <div class="progress-fill" style="width:${Math.min(100, ratio.wantsPct)}%;background:${ratio.wantsPct > 30 ? "var(--fz-warning)" : "var(--fz-income)"};"></div>
            </div>
          </div>
        </div>

        <!-- Expandable Health Score + Global Budget -->
        <div class="grid-2">
          <div class="card" data-action="toggle-health-expand" style="cursor:pointer;">
            <div class="section-header">
              <div>
                <strong>${M.esc(strings.healthScoreTitle)}</strong>
                <div class="text-xs muted">${M.esc(strings.tapToSeeScoreCalc)}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="badge ${health.totalScore >= 70 ? "badge-income" : (health.totalScore >= 50 ? "badge-warning" : "badge-expense")} mono" style="font-size:14px;padding:6px 12px;">
                  ${health.totalScore}/100 · ${M.esc(health.grade)}
                </span>
              </div>
            </div>
            <div class="progress-track" style="margin-top:12px;">
              <div class="progress-fill" style="width:${health.totalScore}%;background:${health.totalScore >= 70 ? "var(--fz-income)" : (health.totalScore >= 50 ? "var(--fz-warning)" : "var(--fz-expense)")};"></div>
            </div>
            ${ui.homeHealthExpanded ? `
              <div class="stack-col" style="margin-top:12px;gap:8px;">
                <div class="text-xs" style="display:flex;justify-content:space-between;"><span>${M.esc(strings.scoreSavingsRate)}</span><strong class="mono">${health.savingsScore}/35</strong></div>
                <div class="text-xs" style="display:flex;justify-content:space-between;"><span>${M.esc(strings.scoreUnnecessaryControl)}</span><strong class="mono">${health.wantsScore}/25</strong></div>
                <div class="text-xs" style="display:flex;justify-content:space-between;"><span>${M.esc(strings.scoreBudgetCompliance)}</span><strong class="mono">${health.budgetScore}/25</strong></div>
                <div class="text-xs" style="display:flex;justify-content:space-between;"><span>${M.esc(strings.scoreEmergencyFund)}</span><strong class="mono">${health.emergencyScore}/15</strong></div>
              </div>
            ` : ""}
          </div>

          <div class="card">
            <div class="section-header">
              <strong>${M.esc(strings.globalMonthBudget)}</strong>
              <button class="btn btn-text btn-sm" data-action="go-tab" data-tab="BUDGETS">${M.esc(strings.manageArrow)}</button>
            </div>
            ${gbLimit > 0 ? `
              <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:baseline;">
                <span class="mono" style="font-size:18px;font-weight:800;">${F.formatMoney(sum.totalExpense, s)}</span>
                <span class="text-xs muted mono">${M.esc(strings.ofPreposition)} ${F.formatMoney(gbLimit, s)} (${gbPct.toFixed(0)}%)</span>
              </div>
              <div class="progress-track" style="margin-top:8px;">
                <div class="progress-fill" style="width:${gbPct}%;background:${gbPct >= 100 ? "var(--fz-expense)" : (gbPct >= (s.budgetAlertThresholdPct || 80) ? "var(--fz-warning)" : "var(--fz-primary)")};"></div>
              </div>
            ` : `
              <p class="text-sm muted" style="margin:10px 0 0;">${M.esc(strings.noGlobalBudgetMsg)}</p>
            `}
          </div>
        </div>

        <!-- Quick 30-day Chart + Tip of the Day -->
        <div class="grid-2">
          <div class="card">
            <div class="section-header" style="margin-bottom:8px;">
              <strong>${M.esc(strings.last30Days)}</strong>
              <button class="btn btn-text btn-sm" data-action="go-charts">${M.esc(strings.view15Charts)}</button>
            </div>
            <div id="home-chart-tooltip" class="chart-tooltip-banner" style="margin-bottom:8px;">${C.localized(lang, "Pasa el cursor o toca una barra", "Hover or tap a bar")}</div>
            <canvas id="home-quick30-canvas" class="chart-canvas small"></canvas>
          </div>

          <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <div class="section-header">
                <span class="badge badge-primary">${M.iconSvg("lightbulb", 14, isPixel, true)} ${M.esc(strings.tipOfDayPrefix)}</span>
                <button class="btn btn-text btn-sm" data-action="go-tab" data-tab="TIPS">${M.esc(strings.tabs.TIPS)} →</button>
              </div>
              <h4 style="margin:10px 0 6px;font-size:15.5px;">${M.esc(tips.tipOfDay.title)}</h4>
              <p class="text-sm muted" style="margin:0;">${M.esc(tips.tipOfDay.body)}</p>
            </div>
          </div>
        </div>

        <!-- Accounts Strip (with fixed "Ver cuentas" navigating to MOVEMENTS -> ACCOUNTS) -->
        <div class="card">
          <div class="section-header" style="margin-bottom:10px;">
            <h3 class="section-title">${M.esc(strings.accountsSection)}</h3>
            <button class="btn btn-text btn-sm" data-action="go-accounts">${M.esc(strings.viewAccounts)} →</button>
          </div>
          <div class="accounts-strip">
            ${balances.summaries.map((bs) => {
              const a = bs.account;
              const col = M.colorFromLong(a.colorHex);
              const foreign = F.isForeignCurrency(bs.currencyCode, s);
              return `
                <div class="card-tonal account-mini-card" data-action="go-accounts" style="cursor:pointer;padding:12px 14px;border-radius:18px;">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                    <span class="cat-badge" style="width:34px;height:34px;border-radius:10px;background:color-mix(in srgb,${col} 18%,transparent);color:${col};">
                      ${M.iconSvg(a.iconKey || "wallet", 17, isPixel, true)}
                    </span>
                    <div style="min-width:0;flex:1;">
                      <div class="truncate" style="font-weight:700;font-size:13.5px;">${M.esc(I.accountDisplayName(a, lang))}</div>
                      <div class="text-xs muted">${M.esc(strings.accountTypes[a.type] || a.type)}</div>
                    </div>
                  </div>
                  <div class="mono" style="font-size:16px;font-weight:800;">
                    ${F.formatMoneyInCurrency(bs.nativeBalance, bs.currencyCode, s)}
                  </div>
                  ${foreign ? `<div class="text-xs muted mono">≈ ${F.formatMoney(bs.primaryBalance, s)}</div>` : ""}
                  ${bs.activeDebtFunds > 0.005 ? `<div class="badge badge-warning" style="margin-top:4px;">${M.esc(strings.activeDebtFundsPill)}: <span class="mono">${F.formatMoneyInCurrency(bs.activeDebtFunds, bs.currencyCode, s)}</span></div>` : ""}
                  ${bs.isCreditCard && bs.debtNative > 0 ? `<div class="text-xs" style="color:var(--fz-expense);margin-top:3px;">${M.esc(strings.debtPrefix)} <span class="mono">${F.formatMoneyInCurrency(bs.debtNative, bs.currencyCode, s)}</span></div>` : ""}
                </div>
              `;
            }).join("")}
          </div>
        </div>

        <!-- Last 5 Movements -->
        <div class="card">
          <div class="section-header" style="margin-bottom:10px;">
            <h3 class="section-title">${M.esc(strings.last5Movements)}</h3>
            <button class="btn btn-text btn-sm" data-action="go-movements">${M.esc(strings.viewAll)} →</button>
          </div>
          ${recent5.length ? `
            <div class="stack-col" style="gap:8px;">
              ${recent5.map((m) => renderMovementRow(m, state)).join("")}
            </div>
          ` : `<p class="text-sm muted" style="margin:6px 0;">${C.localized(lang, "Todavía no hay movimientos.", "No transactions yet.")}</p>`}
        </div>
      </div>
    `;
  }

  // ---------- MOVEMENTS & ACCOUNTS SCREEN ----------
  function renderMovementsScreen(state, ui) {
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const sub = ui.movementsSubTab === "ACCOUNTS" ? "ACCOUNTS" : "MOVEMENTS";

    const switcher = `
      <div class="segmented" style="max-width:420px;">
        <button class="${sub === "MOVEMENTS" ? "active" : ""}" data-action="set-mov-subtab" data-sub="MOVEMENTS">${M.esc(strings.movementsTab)}</button>
        <button class="${sub === "ACCOUNTS" ? "active" : ""}" data-action="set-mov-subtab" data-sub="ACCOUNTS">${M.esc(strings.accountsTab)}</button>
      </div>
    `;

    if (sub === "ACCOUNTS") {
      const balances = C.computeAccountBalances(state.accounts, state.movements, s, null, state.debts);
      return `
        <div class="stack-col">
          <div class="section-header">
            ${switcher}
            <button class="btn btn-primary btn-sm" data-action="open-account-modal">${M.iconSvg("add", 18, isPixel, true)} ${M.esc(strings.newAccount)}</button>
          </div>

          <div class="grid-2">
            <div class="card">
              <div class="text-xs muted">${M.esc(strings.totalNetWorthAccounts)}</div>
              <div class="mono" style="font-size:24px;font-weight:800;margin-top:4px;">${F.formatMoney(balances.totalNetWorth, s)}</div>
            </div>
            <div class="card">
              <div class="text-xs muted">${M.esc(strings.cardDebtAccumulated)}</div>
              <div class="mono" style="font-size:24px;font-weight:800;color:${balances.totalCardDebt > 0 ? "var(--fz-expense)" : "var(--fz-income)"};margin-top:4px;">${F.formatMoney(balances.totalCardDebt, s)}</div>
            </div>
          </div>

          <div class="grid-2">
            ${balances.summaries.map((bs) => {
              const a = bs.account;
              const col = M.colorFromLong(a.colorHex);
              const foreign = F.isForeignCurrency(bs.currencyCode, s);
              const utilPct = bs.isCreditCard && bs.creditLimitNative > 0
                ? Math.min(100, (bs.debtNative / bs.creditLimitNative) * 100)
                : 0;
              return `
                <div class="card">
                  <div class="section-header">
                    <div style="display:flex;align-items:center;gap:10px;">
                      <span class="cat-badge" style="background:color-mix(in srgb,${col} 18%,transparent);color:${col};">
                        ${M.iconSvg(a.iconKey || "wallet", 20, isPixel, true)}
                      </span>
                      <div>
                        <strong style="font-size:15.5px;">${M.esc(I.accountDisplayName(a, lang))}</strong>
                        <div class="text-xs muted">${M.esc(strings.accountTypes[a.type] || a.type)} · ${M.esc(bs.currencyCode)}</div>
                      </div>
                    </div>
                    <div style="display:flex;gap:4px;">
                      <button class="icon-btn" data-action="edit-account" data-id="${M.esc(a.id)}" aria-label="${M.esc(strings.edit)}">${M.iconSvg("edit", 18, isPixel, true)}</button>
                      ${(state.accounts || []).length > 1 ? `<button class="icon-btn" data-action="delete-account" data-id="${M.esc(a.id)}" aria-label="${M.esc(strings.delete)}">${M.iconSvg("delete", 18, isPixel, true)}</button>` : ""}
                    </div>
                  </div>
                  <div style="margin-top:12px;">
                    <div class="mono" style="font-size:22px;font-weight:800;">${F.formatMoneyInCurrency(bs.nativeBalance, bs.currencyCode, s)}</div>
                    ${foreign ? `<div class="text-xs muted mono">≈ ${F.formatMoney(bs.primaryBalance, s)}</div>` : ""}
                    ${bs.activeDebtFunds > 0.005 ? `<div class="badge badge-warning" style="margin-top:6px;">${M.esc(strings.activeDebtFundsPill)}: <span class="mono">${F.formatMoneyInCurrency(bs.activeDebtFunds, bs.currencyCode, s)}</span></div>` : ""}
                  </div>
                  ${bs.isCreditCard ? `
                    <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--fz-outline-soft);">
                      <div class="text-xs" style="display:flex;justify-content:space-between;margin-bottom:5px;flex-wrap:wrap;gap:4px;">
                        <span>${M.esc(strings.debtPrefix)} <strong class="mono">${F.formatMoneyInCurrency(bs.debtNative, bs.currencyCode, s)}</strong></span>
                        <span class="muted mono">${C.localized(lang, "Disponible", "Available")}: ${F.formatMoneyInCurrency(bs.availableCreditNative, bs.currencyCode, s)} / ${F.formatMoneyInCurrency(bs.creditLimitNative, bs.currencyCode, s)}</span>
                      </div>
                      <div class="progress-track">
                        <div class="progress-fill" style="width:${utilPct}%;background:${utilPct > 75 ? "var(--fz-expense)" : "var(--fz-primary)"};"></div>
                      </div>
                      <div class="text-xs muted" style="margin-top:5px;">
                        ${C.localized(lang, "Corte día", "Cutoff")} ${a.cutoffDay || 20} · ${C.localized(lang, "Pago día", "Due")} ${a.paymentDueDay || 5}
                      </div>
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }

    // MOVEMENTS list view
    const f = ui.filter;
    const filtered = C.filterMovements(state.movements, f, state);
    const totals = C.computeFilteredTotals(filtered, s);
    const activeFilterCount = (f.types.length ? 1 : 0) + (f.natures.length ? 1 : 0) + (f.categoryIds.length ? 1 : 0) + (f.accountIds.length ? 1 : 0) + (f.tag ? 1 : 0) + (f.dateFrom || f.dateTo ? 1 : 0);

    // Group by dateKey
    const groups = [];
    const byDate = new Map();
    filtered.forEach((m) => {
      if (!byDate.has(m.dateKey)) {
        const arr = [];
        byDate.set(m.dateKey, arr);
        groups.push({ dateKey: m.dateKey, items: arr });
      }
      byDate.get(m.dateKey).push(m);
    });

    const isIncActive = f.types.length === 1 && f.types[0] === M.MovementType.INCOME;
    const isExpActive = f.types.length === 1 && f.types[0] === M.MovementType.EXPENSE;
    const isWantActive = f.natures.length === 1 && f.natures[0] === M.ExpenseNature.UNNECESSARY;

    return `
      <div class="stack-col">
        <div class="section-header">
          ${switcher}
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outlined btn-sm" data-action="export-filtered-csv">${M.iconSvg("download", 16, isPixel, true)} CSV</button>
            <button class="btn ${ui.multiSelectMode ? "btn-primary" : "btn-outlined"} btn-sm" data-action="toggle-multiselect">${M.esc(strings.multiSelectBtn)}</button>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <div style="flex:1;min-width:210px;position:relative;">
            <input id="mov-search-input" class="input" type="search" value="${M.esc(f.searchQuery)}" placeholder="${M.esc(strings.searchMovementsHint)}" />
          </div>
          <button class="btn btn-tonal" data-action="open-filters-modal">
            ${M.iconSvg("filter", 18, isPixel, true)} ${M.esc(strings.filtersBtn)}${activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </button>
        </div>

        <div class="chip-row">
          <button class="chip ${isIncActive ? "selected" : ""}" data-action="quick-filter-type" data-type="INCOME">${M.esc(strings.incomesPill)}</button>
          <button class="chip ${isExpActive ? "selected" : ""}" data-action="quick-filter-type" data-type="EXPENSE">${M.esc(strings.expensesPill)}</button>
          <button class="chip ${isWantActive ? "selected" : ""}" data-action="quick-filter-want">${M.esc(strings.wantsPill)}</button>
          ${activeFilterCount > 0 || f.searchQuery ? `<button class="chip" data-action="clear-filters">${M.iconSvg("close", 14, isPixel, true)} ${M.esc(strings.clear)}</button>` : ""}
        </div>

        <!-- Filtered Totals Strip -->
        <div class="card-tonal" style="padding:12px 14px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;align-items:center;">
          <span class="text-xs muted"><strong>${totals.count}</strong> ${C.localized(lang, "movimientos", "transactions")}</span>
          <div style="display:flex;flex-wrap:wrap;gap:14px;font-size:13px;" class="mono">
            <span style="color:var(--fz-income);font-weight:700;">+${F.formatMoney(totals.incomeTotal, s)}</span>
            <span style="color:var(--fz-expense);font-weight:700;">-${F.formatMoney(totals.expenseTotal, s)}</span>
            <span style="font-weight:800;">= ${F.formatMoney(totals.netTotal, s)}</span>
          </div>
        </div>

        ${ui.multiSelectMode ? `
          <div class="card card-primary-soft" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;">
            <strong>${ui.selectedMovementIds.size} ${C.localized(lang, "seleccionados", "selected")}</strong>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-tonal btn-sm" data-action="bulk-recategorize" ${ui.selectedMovementIds.size === 0 ? "disabled" : ""}>${M.esc(strings.bulkRecategorizeBtn)}</button>
              <button class="btn btn-danger btn-sm" data-action="bulk-delete" ${ui.selectedMovementIds.size === 0 ? "disabled" : ""}>${M.esc(strings.bulkDeleteBtn)}</button>
              <button class="btn btn-text btn-sm" data-action="toggle-multiselect">${M.esc(strings.cancel)}</button>
            </div>
          </div>
        ` : ""}

        ${groups.length ? groups.map((g) => `
          <div class="stack-col" style="gap:8px;">
            <div class="text-xs muted" style="font-weight:700;padding:4px 4px 0;">
              ${D.weekdayShort(g.dateKey, lang)} · ${D.formatDate(g.dateKey, s.dateFormat)}
            </div>
            ${g.items.map((m) => renderMovementRow(m, state, { multiSelect: ui.multiSelectMode, selectedIds: ui.selectedMovementIds })).join("")}
          </div>
        `).join("") : `
          <div class="card" style="text-align:center;padding:32px 16px;">
            <p class="muted" style="margin:0 0 12px;">${C.localized(lang, "No se encontraron movimientos con estos filtros.", "No transactions matched these filters.")}</p>
            <button class="btn btn-primary btn-sm" data-action="open-quick-mov">${M.iconSvg("add", 17, isPixel, true)} ${M.esc(strings.addMovement)}</button>
          </div>
        `}
      </div>
    `;
  }

  // ---------- ANALYTICS SCREEN (Summaries + 15 Charts) ----------
  function renderAnalyticsScreen(state, ui) {
    const s = state.settings;
    const lang = s.language || "ES";
    const strings = I.stringsFor(lang);
    const isPixel = s.visualTheme === M.AppVisualTheme.PIXEL;
    const sub = ui.analyticsSubTab === "CHARTS" ? "CHARTS" : "SUMMARIES";

    const switcher = `
      <div class="segmented" style="max-width:420px;">
        <button class="${sub === "SUMMARIES" ? "active" : ""}" data-action="set-analytics-subtab" data-sub="SUMMARIES">${M.esc(strings.analyticsTabs[0])}</button>
        <button class="${sub === "CHARTS" ? "active" : ""}" data-action="set-analytics-subtab" data-sub="CHARTS">${M.esc(strings.analyticsTabs[1])}</button>
      </div>
    `;

    const periodPills = Object.keys(M.SummaryPeriod).map((pk) => `
      <button class="chip ${ui.analyticsPeriod === pk ? "selected" : ""}" data-action="set-analytics-period" data-period="${pk}">
        ${M.esc(strings.periods[pk] || pk)}
      </button>
    `).join("");

    const sum = C.computePeriodSummary(ui.analyticsPeriod, ui.analyticsAnchorKey, state, ui.analyticsCustomStart, ui.analyticsCustomEnd);

    if (sub === "SUMMARIES") {
      const totNat = Math.max(1, sum.necessaryExpense + sum.unnecessaryExpense + sum.savingsExpense);
      return `
        <div class="stack-col">
          <div class="section-header">
            ${switcher}
            <button class="btn btn-tonal btn-sm" data-action="print-summary-pdf">${M.iconSvg("pdf", 17, isPixel, true)} ${M.esc(strings.pdfButton)}</button>
          </div>

          <div class="chip-row">${periodPills}</div>

          ${ui.analyticsPeriod === M.SummaryPeriod.CUSTOM ? `
            <div class="card-tonal" style="display:flex;flex-wrap:wrap;gap:10px;align-items:end;padding:12px;">
              <div class="field-group" style="flex:1;min-width:140px;">
                <label class="field-label">${C.localized(lang, "Desde", "From")}</label>
                <input class="input" type="date" id="custom-start-date" value="${D.toIsoDate(ui.analyticsCustomStart || ui.analyticsAnchorKey)}" />
              </div>
              <div class="field-group" style="flex:1;min-width:140px;">
                <label class="field-label">${C.localized(lang, "Hasta", "To")}</label>
                <input class="input" type="date" id="custom-end-date" value="${D.toIsoDate(ui.analyticsCustomEnd || ui.analyticsAnchorKey)}" />
              </div>
            </div>
          ` : `
            <div class="card-tonal" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;">
              <button class="icon-btn" data-action="shift-analytics-period" data-delta="-1" aria-label="Prev">${M.iconSvg("chevron_left", 20, isPixel, true)}</button>
              <strong>${M.esc(sum.periodLabel)}</strong>
              <button class="icon-btn" data-action="shift-analytics-period" data-delta="1" aria-label="Next">${M.iconSvg("chevron_right", 20, isPixel, true)}</button>
            </div>
          `}

          <div class="card card-primary-soft">
            <div class="text-xs" style="font-weight:700;color:var(--fz-primary);margin-bottom:4px;">${M.esc(strings.autoAnalysisTitle)}</div>
            <p style="margin:0;font-size:14px;">${M.esc(sum.insightText)}</p>
          </div>

          <div class="grid-3">
            <div class="card">
              <div class="text-xs muted">${M.esc(strings.totalIncomeLabel)}</div>
              <div class="mono" style="font-size:21px;font-weight:800;color:var(--fz-income);margin-top:4px;">${F.formatMoney(sum.totalIncome, s)}</div>
            </div>
            <div class="card">
              <div class="text-xs muted">${M.esc(strings.totalExpenseLabel)}</div>
              <div class="mono" style="font-size:21px;font-weight:800;color:var(--fz-expense);margin-top:4px;">${F.formatMoney(sum.totalExpense, s)}</div>
            </div>
            <div class="card">
              <div class="text-xs muted">${M.esc(strings.netBalanceLabel)}</div>
              <div class="mono" style="font-size:21px;font-weight:800;color:${sum.netBalance >= 0 ? "var(--fz-primary)" : "var(--fz-expense)"};margin-top:4px;">${F.formatMoney(sum.netBalance, s)}</div>
            </div>
          </div>

          <div class="grid-2">
            <div class="card">
              <h3 class="section-title" style="margin-bottom:12px;">${M.esc(strings.breakdownByClass)}</h3>
              ${[
                { label: strings.natures.NECESSARY, val: sum.necessaryExpense, col: "var(--fz-primary)" },
                { label: strings.natures.UNNECESSARY, val: sum.unnecessaryExpense, col: "var(--fz-warning)" },
                { label: strings.natures.SAVINGS_INVESTMENT, val: sum.savingsExpense, col: "var(--fz-income)" }
              ].map((r) => {
                const pct = (r.val / totNat) * 100;
                return `
                  <div style="margin-bottom:10px;">
                    <div class="text-xs" style="display:flex;justify-content:space-between;margin-bottom:4px;">
                      <span>${M.esc(r.label)}</span>
                      <span class="mono"><strong>${F.formatMoney(r.val, s)}</strong> (${pct.toFixed(0)}%)</span>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${r.col};"></div></div>
                  </div>
                `;
              }).join("")}
            </div>

            <div class="card">
              <h3 class="section-title" style="margin-bottom:12px;">${M.esc(strings.top5Categories)}</h3>
              ${sum.topCategories.length ? sum.topCategories.map((c) => `
                <div style="margin-bottom:10px;">
                  <div class="text-xs" style="display:flex;justify-content:space-between;margin-bottom:4px;">
                    <span>${M.esc(c.name)}</span>
                    <span class="mono"><strong>${F.formatMoney(c.amount, s)}</strong> (${c.pct.toFixed(0)}%)</span>
                  </div>
                  <div class="progress-track"><div class="progress-fill" style="width:${c.pct}%;background:${c.colorHex};"></div></div>
                </div>
              `).join("") : `<p class="text-sm muted">${C.localized(lang, "Sin gastos registrados.", "No expenses recorded.")}</p>`}
            </div>
          </div>

          <div class="card">
            <h3 class="section-title" style="margin-bottom:10px;">${M.esc(strings.periodDetailsTitle)}</h3>
            <div class="grid-2 text-sm">
              <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--fz-outline-soft);">
                <span class="muted">${M.esc(strings.largestIncomeLabel)}</span>
                <strong class="mono">${sum.largestIncome ? F.formatMoney(sum.largestIncome.primary, s) : "—"}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--fz-outline-soft);">
                <span class="muted">${M.esc(strings.largestExpenseLabel)}</span>
                <strong class="mono">${sum.largestExpense ? F.formatMoney(sum.largestExpense.primary, s) : "—"}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--fz-outline-soft);">
                <span class="muted">${M.esc(strings.bestDayMonthLabel)}</span>
                <strong>${M.esc(sum.bestBucketLabel)}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--fz-outline-soft);">
                <span class="muted">${M.esc(strings.worstDayMonthLabel)}</span>
                <strong>${M.esc(sum.worstBucketLabel)}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;padding:6px 0;">
                <span class="muted">${M.esc(strings.projectedCloseLabel)}</span>
                <strong class="mono">${F.formatMoney(sum.projectedClose, s)}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;padding:6px 0;">
                <span class="muted">${C.localized(lang, "Promedio diario", "Daily average")}</span>
                <strong class="mono">${F.formatMoney(sum.avgDailyExpense, s)}/d</strong>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    // CHARTS subtab (15 interactive charts)
    const activeKind = ui.selectedChartKind || M.ChartKind.INCOME_VS_EXPENSE;
    const expCats = (state.categories || []).filter((c) => c.type === M.MovementType.EXPENSE);
    const chartData = FZ.ChartDataSets.buildChartData(activeKind, state, {
      period: ui.analyticsPeriod,
      anchorKey: ui.analyticsAnchorKey,
      customStart: ui.analyticsCustomStart,
      customEnd: ui.analyticsCustomEnd,
      trendCategoryId: ui.trendCategoryId
    });

    return `
      <div class="stack-col">
        <div class="section-header">
          ${switcher}
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outlined btn-sm" data-action="open-charts-catalog">${M.iconSvg("grid", 16, isPixel, true)} ${M.esc(strings.catalogBtn)}</button>
            <button class="btn btn-tonal btn-sm" data-action="download-chart-png">${M.iconSvg("download", 16, isPixel, true)} ${M.esc(strings.downloadPngBtn)}</button>
          </div>
        </div>

        <div class="chip-row">
          ${M.CHART_KINDS_ORDERED.map((c) => `
            <button class="chip ${activeKind === c.key ? "selected" : ""}" data-action="select-chart-kind" data-kind="${c.key}">
              ${c.number}. ${M.esc(strings.chartTitles[c.key] || c.key)}
            </button>
          `).join("")}
        </div>

        ${activeKind === M.ChartKind.CATEGORY_TREND ? `
          <div class="field-group" style="max-width:320px;">
            <label class="field-label">${C.localized(lang, "Categoría a analizar", "Category to analyze")}</label>
            <select id="trend-category-select" class="select">
              ${expCats.map((c) => `<option value="${M.esc(c.id)}" ${ui.trendCategoryId === c.id ? "selected" : ""}>${M.esc(I.categoryDisplayName(c, lang))}</option>`).join("")}
            </select>
          </div>
        ` : ""}

        <div class="card">
          <div class="section-header" style="margin-bottom:8px;">
            <div>
              <h3 class="section-title">${M.esc(strings.chartTitles[activeKind] || activeKind)}</h3>
              <div class="text-xs muted">${M.esc(strings.chartsSubtitle)} · ${M.esc(sum.periodLabel)}</div>
            </div>
          </div>
          <div id="analytics-chart-tooltip" class="chart-tooltip-banner" style="margin-bottom:10px;">
            ${C.localized(lang, "Pasa el cursor o arrastra sobre el gráfico", "Hover or drag across the chart")}
          </div>
          <div class="chart-canvas-wrap">
            <canvas id="analytics-main-canvas" class="chart-canvas"></canvas>
          </div>
          ${chartData.series && chartData.series.length ? `
            <div class="chip-wrap" style="margin-top:12px;">
              ${chartData.series.map((sr) => `
                <span class="badge" style="background:var(--fz-surface-variant);color:var(--fz-on-surface);">
                  <span style="width:9px;height:9px;border-radius:50%;background:${sr.color};display:inline-block;"></span>
                  ${M.esc(sr.name)}
                </span>
              `).join("")}
            </div>
          ` : ""}
        </div>
      </div>
    `;
  }

  FZ.ScreensCore = {
    renderMovementRow,
    renderHomeScreen,
    renderMovementsScreen,
    renderAnalyticsScreen
  };
})(window);
