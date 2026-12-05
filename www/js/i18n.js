(function (global) {
  "use strict";

  const FZ = (global.FinanZen = global.FinanZen || {});
  const M = FZ.Models;

  // ---------- DateUtils (Integer YYYYMMDD DateKey & YYYYMM MonthKey) ----------
  const DateUtils = {
    toDateKey(year, month, day) {
      return year * 10000 + month * 100 + day;
    },
    yearOf(dateKey) { return Math.floor(dateKey / 10000); },
    monthOf(dateKey) { return Math.floor((dateKey % 10000) / 100); },
    dayOf(dateKey) { return dateKey % 100; },
    monthKeyFromDateKey(dateKey) { return Math.floor(dateKey / 100); },
    daysInMonth(year, month) {
      return new Date(year, month, 0).getDate();
    },
    fromJsDate(d) {
      return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    },
    toJsDate(dateKey) {
      return new Date(this.yearOf(dateKey), this.monthOf(dateKey) - 1, this.dayOf(dateKey), 12, 0, 0, 0);
    },
    toIsoDate(dateKey) {
      const y = String(this.yearOf(dateKey)).padStart(4, "0");
      const m = String(this.monthOf(dateKey)).padStart(2, "0");
      const d = String(this.dayOf(dateKey)).padStart(2, "0");
      return `${y}-${m}-${d}`;
    },
    fromIsoDate(iso) {
      if (!iso) return this.todayKey();
      const parts = String(iso).split("-");
      if (parts.length !== 3) return this.todayKey();
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[2], 10);
      if (!y || !m || !d) return this.todayKey();
      return this.toDateKey(y, m, d);
    },
    todayKey() {
      return this.fromJsDate(new Date());
    },
    currentMonthKey() {
      return this.monthKeyFromDateKey(this.todayKey());
    },
    monthStartKey(monthKey) {
      return monthKey * 100 + 1;
    },
    monthEndKey(monthKey) {
      const y = Math.floor(monthKey / 100);
      const m = monthKey % 100;
      return monthKey * 100 + this.daysInMonth(y, m);
    },
    prevMonthKey(monthKey) {
      const y = Math.floor(monthKey / 100);
      const m = monthKey % 100;
      return m === 1 ? (y - 1) * 100 + 12 : y * 100 + (m - 1);
    },
    nextMonthKey(monthKey) {
      const y = Math.floor(monthKey / 100);
      const m = monthKey % 100;
      return m === 12 ? (y + 1) * 100 + 1 : y * 100 + (m + 1);
    },
    addDays(dateKey, delta) {
      const d = this.toJsDate(dateKey);
      d.setDate(d.getDate() + delta);
      return this.fromJsDate(d);
    },
    addMonths(dateKey, delta) {
      const y = this.yearOf(dateKey);
      const m = this.monthOf(dateKey);
      const day = this.dayOf(dateKey);
      const totalMonths = y * 12 + (m - 1) + delta;
      const ny = Math.floor(totalMonths / 12);
      const nm = (totalMonths % 12 + 12) % 12 + 1;
      const maxD = this.daysInMonth(ny, nm);
      return this.toDateKey(ny, nm, Math.min(day, maxD));
    },
    nextRecurringDueKey(currentDateKey, freq, anchorDay) {
      if (freq === M.RecurringFrequency.DAILY) return this.addDays(currentDateKey, 1);
      if (freq === M.RecurringFrequency.WEEKLY) return this.addDays(currentDateKey, 7);
      if (freq === M.RecurringFrequency.BIWEEKLY) return this.addDays(currentDateKey, 14);
      if (freq === M.RecurringFrequency.MONTHLY) {
        const nextMk = this.nextMonthKey(this.monthKeyFromDateKey(currentDateKey));
        const ny = Math.floor(nextMk / 100);
        const nm = nextMk % 100;
        const target = anchorDay || this.dayOf(currentDateKey);
        return this.toDateKey(ny, nm, Math.min(target, this.daysInMonth(ny, nm)));
      }
      if (freq === M.RecurringFrequency.YEARLY) {
        const ny = this.yearOf(currentDateKey) + 1;
        const nm = this.monthOf(currentDateKey);
        const target = anchorDay || this.dayOf(currentDateKey);
        return this.toDateKey(ny, nm, Math.min(target, this.daysInMonth(ny, nm)));
      }
      return this.addMonths(currentDateKey, 1);
    },
    daysBetweenInclusive(startKey, endKey) {
      const a = this.toJsDate(startKey).getTime();
      const b = this.toJsDate(endKey).getTime();
      return Math.max(1, Math.round((b - a) / 86400000) + 1);
    },
    // Monday=1..Sunday=7 ISO weekday
    isoWeekday(dateKey) {
      const js = this.toJsDate(dateKey).getDay(); // 0=Sun..6=Sat
      return js === 0 ? 7 : js;
    },
    weekStart(dateKey, firstDay) {
      const jsDay = this.toJsDate(dateKey).getDay(); // 0=Sun..6=Sat
      const targetStart = firstDay === M.FirstDayOfWeek.SUNDAY ? 0 : 1;
      const diff = (jsDay - targetStart + 7) % 7;
      return this.addDays(dateKey, -diff);
    },
    periodRange(period, anchorKey, firstDay, customStart, customEnd) {
      const y = this.yearOf(anchorKey);
      const m = this.monthOf(anchorKey);
      switch (period) {
        case M.SummaryPeriod.DAILY:
          return [anchorKey, anchorKey];
        case M.SummaryPeriod.WEEKLY: {
          const s = this.weekStart(anchorKey, firstDay);
          return [s, this.addDays(s, 6)];
        }
        case M.SummaryPeriod.MONTHLY: {
          const mk = this.monthKeyFromDateKey(anchorKey);
          return [this.monthStartKey(mk), this.monthEndKey(mk)];
        }
        case M.SummaryPeriod.QUARTERLY: {
          const qStartM = Math.floor((m - 1) / 3) * 3 + 1;
          const qEndM = qStartM + 2;
          return [this.toDateKey(y, qStartM, 1), this.toDateKey(y, qEndM, this.daysInMonth(y, qEndM))];
        }
        case M.SummaryPeriod.SEMIANNUAL: {
          const sStartM = m <= 6 ? 1 : 7;
          const sEndM = m <= 6 ? 6 : 12;
          return [this.toDateKey(y, sStartM, 1), this.toDateKey(y, sEndM, this.daysInMonth(y, sEndM))];
        }
        case M.SummaryPeriod.ANNUAL:
          return [this.toDateKey(y, 1, 1), this.toDateKey(y, 12, 31)];
        case M.SummaryPeriod.CUSTOM: {
          const s = Math.min(customStart || anchorKey, customEnd || anchorKey);
          const e = Math.max(customStart || anchorKey, customEnd || anchorKey);
          return [s, e];
        }
        default:
          return [this.monthStartKey(this.monthKeyFromDateKey(anchorKey)), this.monthEndKey(this.monthKeyFromDateKey(anchorKey))];
      }
    },
    shiftPeriod(period, anchorKey, delta) {
      switch (period) {
        case M.SummaryPeriod.DAILY: return this.addDays(anchorKey, delta);
        case M.SummaryPeriod.WEEKLY: return this.addDays(anchorKey, delta * 7);
        case M.SummaryPeriod.MONTHLY: return this.addMonths(anchorKey, delta);
        case M.SummaryPeriod.QUARTERLY: return this.addMonths(anchorKey, delta * 3);
        case M.SummaryPeriod.SEMIANNUAL: return this.addMonths(anchorKey, delta * 6);
        case M.SummaryPeriod.ANNUAL: return this.addMonths(anchorKey, delta * 12);
        default: return anchorKey;
      }
    },
    previousPeriodRange(period, startKey, endKey, firstDay) {
      switch (period) {
        case M.SummaryPeriod.DAILY: {
          const d = this.addDays(startKey, -1);
          return [d, d];
        }
        case M.SummaryPeriod.WEEKLY: {
          const s = this.addDays(startKey, -7);
          return [s, this.addDays(s, 6)];
        }
        case M.SummaryPeriod.MONTHLY: {
          const prevMk = this.prevMonthKey(this.monthKeyFromDateKey(startKey));
          return [this.monthStartKey(prevMk), this.monthEndKey(prevMk)];
        }
        case M.SummaryPeriod.QUARTERLY: {
          const prevAnchor = this.addMonths(startKey, -3);
          return this.periodRange(M.SummaryPeriod.QUARTERLY, prevAnchor, firstDay);
        }
        case M.SummaryPeriod.SEMIANNUAL: {
          const prevAnchor = this.addMonths(startKey, -6);
          return this.periodRange(M.SummaryPeriod.SEMIANNUAL, prevAnchor, firstDay);
        }
        case M.SummaryPeriod.ANNUAL: {
          const prevAnchor = this.addMonths(startKey, -12);
          return this.periodRange(M.SummaryPeriod.ANNUAL, prevAnchor, firstDay);
        }
        default: {
          const span = this.daysBetweenInclusive(startKey, endKey);
          const pEnd = this.addDays(startKey, -1);
          return [this.addDays(pEnd, -(span - 1)), pEnd];
        }
      }
    },
    monthNamesShort(lang) {
      return {
        ES: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"],
        EN: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
        CS: ["Led", "Úno", "Bře", "Dub", "Kvě", "Čvn", "Čvc", "Srp", "Zář", "Říj", "Lis", "Pro"],
        UK: ["Січ", "Лют", "Бер", "Кві", "Тра", "Чер", "Лип", "Сер", "Вер", "Жов", "Лис", "Гру"],
        AZ: ["Yan", "Fev", "Mar", "Apr", "May", "İyn", "İyl", "Avq", "Sen", "Okt", "Noy", "Dek"]
      }[lang || "ES"];
    },
    weekdayShort(dateKey, lang) {
      const iso = this.isoWeekday(dateKey); // 1=Mon..7=Sun
      const map = {
        ES: ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"],
        EN: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        CS: ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"],
        UK: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"],
        AZ: ["B.e", "Ç.a", "Çər", "C.a", "Cüm", "Şən", "Baz"]
      }[lang || "ES"];
      return map[iso - 1] || "";
    },
    weekdayShortByIso(isoDay, lang) {
      const map = {
        ES: ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"],
        EN: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        CS: ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"],
        UK: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"],
        AZ: ["B.e", "Ç.a", "Çər", "C.a", "Cüm", "Şən", "Baz"]
      }[lang || "ES"];
      return map[(isoDay - 1) % 7] || "";
    },
    formatDate(dateKey, format) {
      const y = String(this.yearOf(dateKey)).padStart(4, "0");
      const m = String(this.monthOf(dateKey)).padStart(2, "0");
      const d = String(this.dayOf(dateKey)).padStart(2, "0");
      if (format === M.DateFormatOption.MDY) return `${m}/${d}/${y}`;
      if (format === M.DateFormatOption.YMD) return `${y}-${m}-${d}`;
      return `${d}/${m}/${y}`;
    },
    formatMonthYear(monthKey, lang) {
      const y = Math.floor(monthKey / 100);
      const m = monthKey % 100;
      const arr = this.monthNamesShort(lang);
      return `${arr[Math.max(0, Math.min(11, m - 1))]} ${y}`;
    },
    formatPeriodLabel(period, startKey, endKey, format, lang) {
      if (period === M.SummaryPeriod.DAILY) return this.formatDate(startKey, format);
      if (period === M.SummaryPeriod.MONTHLY) return this.formatMonthYear(this.monthKeyFromDateKey(startKey), lang);
      if (period === M.SummaryPeriod.ANNUAL) return String(this.yearOf(startKey));
      if (period === M.SummaryPeriod.QUARTERLY) {
        const q = Math.floor((this.monthOf(startKey) - 1) / 3) + 1;
        return `Q${q} ${this.yearOf(startKey)}`;
      }
      if (period === M.SummaryPeriod.SEMIANNUAL) {
        const half = this.monthOf(startKey) <= 6 ? 1 : 2;
        return `S${half} ${this.yearOf(startKey)}`;
      }
      return `${this.formatDate(startKey, format)} - ${this.formatDate(endKey, format)}`;
    },
    formatTimestamp(millis, format) {
      if (!millis) return "";
      const d = new Date(millis);
      const dk = this.fromJsDate(d);
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      return `${this.formatDate(dk, format)} ${hh}:${mm}`;
    }
  };

  // ---------- FormatUtils (Privacy Mode, Compact 25k/1.5M, Multi-Currency) ----------
  const FormatUtils = {
    round2(n) {
      if (!Number.isFinite(n)) return 0;
      return Math.round((n + Number.EPSILON) * 100) / 100;
    },
    currencyOption(code) {
      const upper = String(code || "USD").toUpperCase();
      return M.CURRENCIES.find((c) => c.code === upper) || M.CURRENCIES[0];
    },
    effectiveCurrencyCode(itemCurrencyCode, settings) {
      const c = String(itemCurrencyCode || "").trim().toUpperCase();
      return c || String((settings && settings.currencyCode) || "USD").toUpperCase();
    },
    isForeignCurrency(itemCurrencyCode, settings) {
      const itemC = String(itemCurrencyCode || "").trim().toUpperCase();
      const prim = String((settings && settings.currencyCode) || "USD").toUpperCase();
      return Boolean(itemC && itemC !== prim);
    },
    formatCompactNumber(absVal, decimals) {
      if (absVal >= 1e9) {
        const v = (absVal / 1e9).toFixed(1).replace(/\.0$/, "");
        return v + "B";
      }
      if (absVal >= 1e6) {
        const v = (absVal / 1e6).toFixed(1).replace(/\.0$/, "");
        return v + "M";
      }
      if (absVal >= 1e3) {
        const v = (absVal / 1e3).toFixed(1).replace(/\.0$/, "");
        return v + "k";
      }
      return absVal.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    },
    formatMoneyWithCurrency(amount, currencyOpt, symbol, compact) {
      const safe = Number.isFinite(amount) ? amount : 0;
      const sign = safe < -0.004 ? "-" : "";
      const abs = Math.abs(safe);
      const dec = currencyOpt.decimals === 0 ? 0 : 2;
      const body = compact
        ? this.formatCompactNumber(abs, dec)
        : abs.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
      return `${sign}${symbol}${body}`;
    },
    formatMoney(amount, settings, forceFull) {
      const s = settings || {};
      if (s.privacyMode) return "••••••";
      const opt = this.currencyOption(s.currencyCode);
      const sym = (s.currencySymbol && s.currencySymbol.trim()) ? s.currencySymbol : opt.defaultSymbol;
      return this.formatMoneyWithCurrency(amount, opt, sym, Boolean(s.compactAmounts) && !forceFull);
    },
    formatMoneyInCurrency(amount, currencyCode, settings) {
      const s = settings || {};
      if (s.privacyMode) return "••••••";
      const eff = this.effectiveCurrencyCode(currencyCode, s);
      const opt = this.currencyOption(eff);
      const primary = String(s.currencyCode || "USD").toUpperCase();
      const sym = eff === primary
        ? ((s.currencySymbol && s.currencySymbol.trim()) ? s.currencySymbol : opt.defaultSymbol)
        : (eff === "CUP" ? "CUP " : (eff === "USD" && primary !== "USD" ? "US$" : opt.defaultSymbol));
      return this.formatMoneyWithCurrency(amount, opt, sym, Boolean(s.compactAmounts));
    },
    formatMoneyShort(amount, settings) {
      const s = settings || {};
      if (s.privacyMode) return "••••";
      const opt = this.currencyOption(s.currencyCode);
      const sym = (s.currencySymbol && s.currencySymbol.trim()) ? s.currencySymbol : opt.defaultSymbol;
      return this.formatMoneyWithCurrency(amount, opt, sym, true);
    },
    formatPercent(val, decimals) {
      const d = decimals === undefined ? 1 : decimals;
      return `${Number(val || 0).toFixed(d)}%`;
    },
    formatRate(val) {
      if (!Number.isFinite(val)) return "1";
      return val >= 10 ? Number(val).toFixed(2).replace(/\.?0+$/, "") : Number(val).toFixed(4).replace(/\.?0+$/, "");
    },
    formatEditableAmount(val) {
      if (val === null || val === undefined || val === 0) return "";
      const r = this.round2(val);
      return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0$/, "");
    }
  };

  // ---------- Dictionary for 5 Languages ----------
  const DICT = {
    ES: {
      appSubtitle: "Control financiero inteligente",
      moreLabel: "Más",
      allSections: "Todas las secciones",
      hideBalances: "Ocultar saldos",
      showBalances: "Mostrar saldos",
      changeTheme: "Cambiar tema claro/oscuro",
      undo: "Deshacer",
      back: "Volver",
      cancel: "Cancelar",
      save: "Guardar",
      accept: "Aceptar",
      confirm: "Confirmar",
      apply: "Aplicar",
      reset: "Restablecer",
      close: "Cerrar",
      edit: "Editar",
      delete: "Eliminar",
      add: "Agregar",
      newBtn: "Nuevo",
      change: "Cambiar",
      configure: "Configurar",
      clear: "Limpiar",
      tabs: { HOME: "Inicio", MOVEMENTS: "Movimientos", ANALYTICS: "Análisis", BUDGETS: "Presupuestos", GOALS: "Metas", DEBTS: "Deudas", TIPS: "Consejos", SETTINGS: "Ajustes" },
      shortTabs: { HOME: "Inicio", MOVEMENTS: "Movim.", ANALYTICS: "Análisis", BUDGETS: "Presup.", GOALS: "Metas", DEBTS: "Deudas", TIPS: "Consejos", SETTINGS: "Ajustes" },
      analyticsTabs: ["Resúmenes", "Gráficos"],
      movTypes: { INCOME: "Ingreso", EXPENSE: "Gasto", TRANSFER: "Transferencia" },
      movTypesShort: { INCOME: "Ingreso", EXPENSE: "Gasto", TRANSFER: "Transf." },
      natures: { NECESSARY: "Necesario", UNNECESSARY: "Innecesario / Deseo", SAVINGS_INVESTMENT: "Ahorro / Inversión" },
      naturesShort: { NECESSARY: "Necesario", UNNECESSARY: "Deseo", SAVINGS_INVESTMENT: "Ahorro" },
      paymentMethods: { CASH: "Efectivo", DEBIT_CARD: "Tarjeta de débito", CREDIT_CARD: "Tarjeta de crédito", TRANSFER: "Transferencia", DIGITAL_WALLET: "Billetera digital", TRANSFERMOVIL: "Transfermóvil", ENZONA: "EnZona" },
      accountTypes: { CASH: "Efectivo", BANK: "Banco", CREDIT_CARD: "Tarjeta de crédito", SAVINGS: "Ahorros", DIGITAL_WALLET: "Billetera digital" },
      frequencies: { DAILY: "Diario", WEEKLY: "Semanal", BIWEEKLY: "Quincenal", MONTHLY: "Mensual", YEARLY: "Anual" },
      periods: { DAILY: "Diario", WEEKLY: "Semanal", MONTHLY: "Mensual", QUARTERLY: "Trimestral", SEMIANNUAL: "Semestral", ANNUAL: "Anual", CUSTOM: "Personalizado" },
      themeModes: { LIGHT: "Claro", DARK: "Oscuro", SYSTEM: "Auto" },
      firstDays: { MONDAY: "Lunes", SUNDAY: "Domingo" },
      sortOrders: { DATE_DESC: "Más recientes", DATE_ASC: "Más antiguos", AMOUNT_DESC: "Mayor monto", AMOUNT_ASC: "Menor monto" },
      greetings: ["Buenos días", "Buenas tardes", "Buenas noches"],
      greetingWithName: (g, n) => n ? `${g}, ${n}` : g,
      streakSuffix: "días racha",
      daysUnit: "días",
      availableThisMonthToday: "Disponible este mes / hoy",
      availableTodayPerDay: "Disponible hoy",
      daysRemainingInMonth: (d) => `Quedan ${d} días del mes`,
      deficitThisMonthHint: "Déficit proyectado este mes: revisa gastos o ingresos",
      totalNetWorth: "Patrimonio neto total",
      monthBalance: "Balance del mes",
      monthIncome: "Ingresos del mes",
      monthExpense: "Gastos del mes",
      vsPrevMonth: "vs mes anterior",
      noPrevMonth: "Primer mes registrado",
      savingsRate: "Tasa de ahorro",
      suggestedGoal20: "Meta sugerida: 20%",
      necessaryVsWant: "Necesarios vs Deseos",
      wantsPrefix: "Deseos:",
      healthScoreTitle: "Salud financiera",
      tapToSeeScoreCalc: "Toca para ver el desglose del cálculo",
      scoreSavingsRate: "Tasa de ahorro",
      scoreUnnecessaryControl: "Control de deseos",
      scoreBudgetCompliance: "Cumplimiento presupuestos",
      scoreEmergencyFund: "Colchón de emergencia",
      globalMonthBudget: "Presupuesto global del mes",
      manageArrow: "Gestionar →",
      ofPreposition: "de",
      noGlobalBudgetMsg: "Aún no defines un presupuesto mensual global.",
      last30Days: "Últimos 30 días",
      view15Charts: "Ver 15 gráficos →",
      tipOfDayPrefix: "Consejo del día",
      accountsSection: "Cuentas",
      viewAccounts: "Ver cuentas",
      debtPrefix: "Deuda:",
      last5Movements: "Últimos 5 movimientos",
      viewAll: "Ver todos",
      emptyHomeTitle: "Comienza tu control financiero",
      emptyHomeBody: "Registra tu primer movimiento o carga 12 meses de ejemplo para explorar gráficos, presupuestos y metas.",
      loadSampleData: "Cargar 12 meses de ejemplo",
      addMovement: "Registrar movimiento",
      quickActions: { expense: "Gasto", income: "Ingreso", transfer: "Transf.", payDebt: "Pagar deuda" },
      cubaToolsTitle: "Divisas, vuelto y remesas",
      toolFxExchange: "Cambio divisa",
      toolConverterChange: "Conversor / Vuelto",
      toolRemittance: "Remesa",
      salaryIrregularQuickCollect: "+ Cobro",
      salaryIrregularBadge: "Solo cobrado",
      monthlyForecastTitle: "Proyección fin de mes",
      monthlyForecastProjectedEnd: "Cierre neto estimado",
      monthlyForecastVariablePace: "Ritmo variable diario",
      monthlyForecastPendingRec: "Recurrentes pendientes",
      movementsTab: "Movimientos",
      accountsTab: "Cuentas",
      searchMovementsHint: "Buscar descripción, nota, etiqueta...",
      filtersBtn: "Filtros",
      incomesPill: "Ingresos",
      expensesPill: "Gastos",
      wantsPill: "Deseos",
      multiSelectBtn: "Selección múltiple",
      bulkRecategorizeBtn: "Recategorizar",
      bulkDeleteBtn: "Eliminar",
      newAccount: "Nueva cuenta",
      editAccount: "Editar cuenta",
      totalNetWorthAccounts: "Patrimonio en cuentas",
      cardDebtAccumulated: "Deuda acumulada en tarjetas",
      quickRegisterTitle: "Registro rápido",
      moreOptionsBtn: "Más opciones",
      newMovementTitle: "Nuevo movimiento",
      editMovementTitle: "Editar movimiento",
      splitModeToggle: "Dividir en categorías",
      saveMovementBtn: "Guardar movimiento",
      updateMovementBtn: "Actualizar movimiento",
      summariesTitle: "Resúmenes del periodo",
      pdfButton: "Imprimir / PDF",
      autoAnalysisTitle: "Análisis automático",
      totalIncomeLabel: "Ingresos totales",
      totalExpenseLabel: "Gastos totales",
      netBalanceLabel: "Balance neto",
      breakdownByClass: "Desglose por naturaleza",
      top5Categories: "Top 5 categorías de gasto",
      periodDetailsTitle: "Detalles del periodo",
      largestIncomeLabel: "Mayor ingreso",
      largestExpenseLabel: "Mayor gasto",
      projectedCloseLabel: "Proyección de cierre",
      bestDayMonthLabel: "Mejor periodo",
      worstDayMonthLabel: "Mayor gasto en",
      chartsTitle: "15 Gráficos interactivos",
      chartsSubtitle: "Pasa el cursor o arrastra para inspeccionar valores",
      catalogBtn: "Catálogo",
      downloadPngBtn: "Descargar PNG",
      budgetsTitle: "Presupuestos",
      copyPrevMonth: "Copiar mes anterior",
      rule503020Btn: "Aplicar 50/30/20",
      suggestLimitsBtn: "Sugerir límites",
      ruleStatusTitle: "Equilibrio Regla 50 / 30 / 20",
      budgetByCategoryTitle: "Presupuestos por categoría",
      goalsTitle: "Metas de ahorro",
      newGoalBtn: "Nueva meta",
      suggestedEmergencyFund: "Fondo de emergencia recomendado",
      createEmergencyGoal: "Crear meta de emergencia",
      depositBtn: "Abonar",
      withdrawBtn: "Retirar",
      debtsTitle: "Deudas y préstamos",
      registerDebtBtn: "Registrar deuda",
      owedByMeTitle: "Lo que debo",
      owedToMeTitle: "Me deben",
      recordPaymentBtn: "Registrar abono",
      debtPayoffPlanTitle: "Planificador inteligente de pago",
      methodAvalanche: "Avalancha (menos interés)",
      methodSnowball: "Bola de nieve (saldo menor)",
      tipsTab: "Consejos",
      achievementsTab: "Logros y rachas",
      aiAssistantTab: "Asistente IA",
      settingsTitle: "Ajustes",
      settingsSearchPlaceholder: "Buscar ajuste (idioma, divisa, tema, PIN, respaldo...)",
      visualThemesTitle: "Temas visuales",
      visualThemesSubtitle: "Cambia la apariencia, colores, animaciones e iconos de toda la aplicación",
      visualThemeDefault: "Por defecto",
      visualThemeDefaultDesc: "Estilo clásico NeoFlow de FinanZen",
      visualThemePixel: "Pixel",
      visualThemePixelDesc: "Android puro · Material You, superficies tonales e iconos suaves",
      creditsAiValue: "Google Gemini + arquitectura local FinanZen",
      pinProtectedTitle: "FinanZen Web bloqueado",
      pinPrompt: "Ingresa tu PIN de 4 dígitos para continuar",
      pinIncorrect: "PIN incorrecto. Intenta de nuevo.",
      androidCompatBadge: "100% compatible con FinanZen Android (v2 y AES-256)",
      exportEncryptedJsonBtn: "Exportar JSON cifrado (AES-256)",
      encryptedBackupTitle: "Exportar respaldo cifrado",
      encryptedBackupDesc: "Protege tu respaldo con AES-256-GCM (PBKDF2 100k), compatible con la app de Android FinanZen.",
      encryptedPasswordLabel: "Contraseña del respaldo (mín. 4 caracteres)",
      encryptedPasswordConfirmLabel: "Confirmar contraseña",
      decryptBackupTitle: "Respaldo cifrado detectado",
      decryptBackupPrompt: "Ingresa la contraseña con la que cifraste este archivo en Android o Web:",
      decryptBtn: "Descifrar respaldo",
      wrongPasswordOrCorrupt: "Contraseña incorrecta o archivo cifrado dañado.",
      installAppTitle: "Instalar como aplicación",
      installAppDesc: "Crea un acceso directo en tu pantalla de inicio o escritorio y úsalo sin conexión.",
      installAppBtn: "Instalar acceso directo",
      installAppInstalled: "Aplicación instalada",
      iosInstallStepsTitle: "Instalar en pantalla de inicio",
      iosInstallStepsBody: "En Safari o tu navegador móvil, toca el botón Compartir o Menú (⋮) y elige \"Añadir a pantalla de inicio\" o \"Instalar aplicación\".",
      inUseDebtLabel: "Dinero en uso en cuenta",
      inUseDebtDesc: "El saldo pendiente se suma temporalmente a tu cuenta hasta pagarlo.",
      activeDebtFundsPill: "Fondos de deuda en uso",
      payoffBudgetLabel: "Presupuesto mensual para deudas",
      budgetTooLowWarning: (minStr) => `Presupuesto insuficiente. Necesitas al menos ${minStr}/mes para cubrir mínimos e intereses.`,
      debtFreeDateLabel: "Libre de deudas",
      totalInterestEstLabel: "Interés total est.",
      createDebtGoalBtn: "Crear meta de pago de deudas",
      debtGoalAdvisorTitle: "Meta recomendada para salir de deudas",
      debtGoalAdvisorBody: "Agrupa tus deudas activas en una meta dedicada para seguir tu progreso y asignar abonos automáticos.",
      debtGoalBadge: "Meta de deuda",
      countTowardDebtGoal: "Contar abono hacia meta de deudas",
      noAccountOption: "Solo registro (sin cuenta)",
      autoCarryoverLabel: "Arrastrar automáticamente al mes siguiente",
      alertThresholdLabel: "Alerta preventiva (% del límite)",
      setLimitBtn: "Definir límite",
      rebalanceOneTapBtn: "Rebalancear en 1 toque",
      subcategoryLabel: "Subcategoría (opcional)",
      notesLabel: "Notas",
      destAmountLabel: "Monto acreditado en cuenta destino",
      repeatAutoLabel: "Repetir automáticamente",
      anchorDayLabel: "Día fijo del mes (1-31)",
      colorLabel: "Color",
      iconLabel: "Ícono",
      cutoffDayLabel: "Día de corte",
      dueDayLabel: "Día límite de pago",
      defaultNatureLabel: "Naturaleza por defecto",
      linkedAccountLabel: "Cuenta asociada (opcional)",
      dismissTipBtn: "Ocultar",
      chartTitles: {
        INCOME_VS_EXPENSE: "Ingresos vs Gastos",
        CUMULATIVE_BALANCE: "Balance acumulado",
        EXPENSE_BY_CATEGORY: "Gastos por categoría",
        NECESSARY_VS_UNNECESSARY: "Necesarios vs Deseos",
        TOP_CATEGORIES: "Top categorías",
        CATEGORY_TREND: "Tendencia por categoría",
        CALENDAR_HEATMAP: "Mapa de calor",
        SPEND_BY_WEEKDAY: "Gasto por día",
        SPEND_BY_PAYMENT_METHOD: "Por método de pago",
        SPEND_BY_ACCOUNT: "Gasto por cuenta",
        BUDGET_VS_ACTUAL: "Presupuesto vs Real",
        SAVINGS_RATE_TREND: "Tasa de ahorro (%)",
        WATERFALL: "Cascada de flujo",
        END_OF_MONTH_PROJECTION: "Proyección de fin de mes",
        YEAR_OVER_YEAR: "Año actual vs anterior"
      }
    },
    EN: {
      appSubtitle: "Smart financial control",
      moreLabel: "More",
      allSections: "All sections",
      hideBalances: "Hide balances",
      showBalances: "Show balances",
      changeTheme: "Toggle light/dark theme",
      undo: "Undo",
      back: "Back",
      cancel: "Cancel",
      save: "Save",
      accept: "OK",
      confirm: "Confirm",
      apply: "Apply",
      reset: "Reset",
      close: "Close",
      edit: "Edit",
      delete: "Delete",
      add: "Add",
      newBtn: "New",
      change: "Change",
      configure: "Configure",
      clear: "Clear",
      tabs: { HOME: "Home", MOVEMENTS: "Activity", ANALYTICS: "Analytics", BUDGETS: "Budgets", GOALS: "Goals", DEBTS: "Debts", TIPS: "Advisor", SETTINGS: "Settings" },
      shortTabs: { HOME: "Home", MOVEMENTS: "Activity", ANALYTICS: "Analytics", BUDGETS: "Budgets", GOALS: "Goals", DEBTS: "Debts", TIPS: "Tips", SETTINGS: "Settings" },
      analyticsTabs: ["Summaries", "Charts"],
      movTypes: { INCOME: "Income", EXPENSE: "Expense", TRANSFER: "Transfer" },
      movTypesShort: { INCOME: "Income", EXPENSE: "Expense", TRANSFER: "Transf." },
      natures: { NECESSARY: "Necessary", UNNECESSARY: "Unnecessary / Want", SAVINGS_INVESTMENT: "Savings / Investment" },
      naturesShort: { NECESSARY: "Necessary", UNNECESSARY: "Want", SAVINGS_INVESTMENT: "Savings" },
      paymentMethods: { CASH: "Cash", DEBIT_CARD: "Debit card", CREDIT_CARD: "Credit card", TRANSFER: "Bank transfer", DIGITAL_WALLET: "Digital wallet", TRANSFERMOVIL: "Transfermóvil", ENZONA: "EnZona" },
      accountTypes: { CASH: "Cash", BANK: "Bank", CREDIT_CARD: "Credit card", SAVINGS: "Savings", DIGITAL_WALLET: "Digital wallet" },
      frequencies: { DAILY: "Daily", WEEKLY: "Weekly", BIWEEKLY: "Biweekly", MONTHLY: "Monthly", YEARLY: "Yearly" },
      periods: { DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly", QUARTERLY: "Quarterly", SEMIANNUAL: "Semiannual", ANNUAL: "Annual", CUSTOM: "Custom" },
      themeModes: { LIGHT: "Light", DARK: "Dark", SYSTEM: "Auto" },
      firstDays: { MONDAY: "Monday", SUNDAY: "Sunday" },
      sortOrders: { DATE_DESC: "Newest first", DATE_ASC: "Oldest first", AMOUNT_DESC: "Highest amount", AMOUNT_ASC: "Lowest amount" },
      greetings: ["Good morning", "Good afternoon", "Good evening"],
      greetingWithName: (g, n) => n ? `${g}, ${n}` : g,
      streakSuffix: "day streak",
      daysUnit: "days",
      availableThisMonthToday: "Available this month / today",
      availableTodayPerDay: "Available today",
      daysRemainingInMonth: (d) => `${d} days left this month`,
      deficitThisMonthHint: "Projected monthly deficit: review spending or income",
      totalNetWorth: "Total net worth",
      monthBalance: "Month balance",
      monthIncome: "Month income",
      monthExpense: "Month expense",
      vsPrevMonth: "vs prev month",
      noPrevMonth: "First recorded month",
      savingsRate: "Savings rate",
      suggestedGoal20: "Suggested goal: 20%",
      necessaryVsWant: "Necessary vs Wants",
      wantsPrefix: "Wants:",
      healthScoreTitle: "Financial health",
      tapToSeeScoreCalc: "Tap to see score breakdown",
      scoreSavingsRate: "Savings rate",
      scoreUnnecessaryControl: "Wants control",
      scoreBudgetCompliance: "Budget adherence",
      scoreEmergencyFund: "Emergency buffer",
      globalMonthBudget: "Global monthly budget",
      manageArrow: "Manage →",
      ofPreposition: "of",
      noGlobalBudgetMsg: "You haven't set a global monthly budget yet.",
      last30Days: "Last 30 days",
      view15Charts: "View 15 charts →",
      tipOfDayPrefix: "Tip of the day",
      accountsSection: "Accounts",
      viewAccounts: "View accounts",
      debtPrefix: "Debt:",
      last5Movements: "Last 5 transactions",
      viewAll: "View all",
      emptyHomeTitle: "Start your financial control",
      emptyHomeBody: "Log your first transaction or load 12 months of sample data to explore charts, budgets, and goals.",
      loadSampleData: "Load 12-month sample",
      addMovement: "Add transaction",
      quickActions: { expense: "Expense", income: "Income", transfer: "Transfer", payDebt: "Pay debt" },
      cubaToolsTitle: "FX, change & remittances",
      toolFxExchange: "FX Exchange",
      toolConverterChange: "Converter / Change",
      toolRemittance: "Remittance",
      salaryIrregularQuickCollect: "+ Collect",
      salaryIrregularBadge: "Collected only",
      monthlyForecastTitle: "End-of-month forecast",
      monthlyForecastProjectedEnd: "Projected net close",
      monthlyForecastVariablePace: "Daily variable pace",
      monthlyForecastPendingRec: "Pending recurring",
      movementsTab: "Activity",
      accountsTab: "Accounts",
      searchMovementsHint: "Search description, note, tag...",
      filtersBtn: "Filters",
      incomesPill: "Income",
      expensesPill: "Expenses",
      wantsPill: "Wants",
      multiSelectBtn: "Multi-select",
      bulkRecategorizeBtn: "Recategorize",
      bulkDeleteBtn: "Delete",
      newAccount: "New account",
      editAccount: "Edit account",
      totalNetWorthAccounts: "Accounts net worth",
      cardDebtAccumulated: "Credit card debt",
      quickRegisterTitle: "Quick entry",
      moreOptionsBtn: "More options",
      newMovementTitle: "New transaction",
      editMovementTitle: "Edit transaction",
      splitModeToggle: "Split across categories",
      saveMovementBtn: "Save transaction",
      updateMovementBtn: "Update transaction",
      summariesTitle: "Period summaries",
      pdfButton: "Print / PDF",
      autoAnalysisTitle: "Smart analysis",
      totalIncomeLabel: "Total income",
      totalExpenseLabel: "Total expense",
      netBalanceLabel: "Net balance",
      breakdownByClass: "Breakdown by nature",
      top5Categories: "Top 5 expense categories",
      periodDetailsTitle: "Period details",
      largestIncomeLabel: "Largest income",
      largestExpenseLabel: "Largest expense",
      projectedCloseLabel: "Projected close",
      bestDayMonthLabel: "Best bucket",
      worstDayMonthLabel: "Highest spend",
      chartsTitle: "15 Interactive charts",
      chartsSubtitle: "Hover or drag to inspect values",
      catalogBtn: "Catalog",
      downloadPngBtn: "Download PNG",
      budgetsTitle: "Budgets",
      copyPrevMonth: "Copy prev month",
      rule503020Btn: "Apply 50/30/20",
      suggestLimitsBtn: "Suggest limits",
      ruleStatusTitle: "50 / 30 / 20 Rule balance",
      budgetByCategoryTitle: "Category budgets",
      goalsTitle: "Savings goals",
      newGoalBtn: "New goal",
      suggestedEmergencyFund: "Recommended emergency fund",
      createEmergencyGoal: "Create emergency goal",
      depositBtn: "Deposit",
      withdrawBtn: "Withdraw",
      debtsTitle: "Debts & loans",
      registerDebtBtn: "Add debt",
      owedByMeTitle: "Owed by me",
      owedToMeTitle: "Owed to me",
      recordPaymentBtn: "Record payment",
      debtPayoffPlanTitle: "Smart debt payoff planner",
      methodAvalanche: "Avalanche (lowest interest)",
      methodSnowball: "Snowball (smallest balance)",
      tipsTab: "Tips",
      achievementsTab: "Streaks & Badges",
      aiAssistantTab: "AI Assistant",
      settingsTitle: "Settings",
      settingsSearchPlaceholder: "Search setting (language, FX, theme, PIN, backup...)",
      visualThemesTitle: "Visual themes",
      visualThemesSubtitle: "Changes look, colors, animations and icons across the entire app",
      visualThemeDefault: "Default",
      visualThemeDefaultDesc: "Classic FinanZen NeoFlow style",
      visualThemePixel: "Pixel",
      visualThemePixelDesc: "Pure Android · Material You, tonal surfaces & soft icons",
      creditsAiValue: "Google Gemini + FinanZen local engine",
      pinProtectedTitle: "FinanZen Web locked",
      pinPrompt: "Enter your 4-digit PIN to continue",
      pinIncorrect: "Incorrect PIN. Try again.",
      androidCompatBadge: "100% compatible with FinanZen Android (v2 & AES-256)",
      exportEncryptedJsonBtn: "Export Encrypted JSON (AES-256)",
      encryptedBackupTitle: "Export Encrypted Backup",
      encryptedBackupDesc: "Protect your backup with AES-256-GCM (PBKDF2 100k), compatible with the FinanZen Android app.",
      encryptedPasswordLabel: "Backup password (min. 4 chars)",
      encryptedPasswordConfirmLabel: "Confirm password",
      decryptBackupTitle: "Encrypted backup detected",
      decryptBackupPrompt: "Enter the password used to encrypt this file on Android or Web:",
      decryptBtn: "Decrypt backup",
      wrongPasswordOrCorrupt: "Incorrect password or corrupted encrypted file.",
      installAppTitle: "Install as an app",
      installAppDesc: "Create a shortcut on your home screen or desktop and use FinanZen offline.",
      installAppBtn: "Install shortcut",
      installAppInstalled: "App installed",
      iosInstallStepsTitle: "Add to Home Screen",
      iosInstallStepsBody: "In Safari or your browser menu (⋮), tap Share or \"Add to Home Screen\" / \"Install app\".",
      inUseDebtLabel: "Funds currently in account",
      inUseDebtDesc: "Remaining balance is temporarily added to the selected account until repaid.",
      activeDebtFundsPill: "Active debt funds",
      payoffBudgetLabel: "Monthly debt payoff budget",
      budgetTooLowWarning: (minStr) => `Budget too low. You need at least ${minStr}/mo to cover minimums and interest.`,
      debtFreeDateLabel: "Debt-free date",
      totalInterestEstLabel: "Est. total interest",
      createDebtGoalBtn: "Create debt-free goal",
      debtGoalAdvisorTitle: "Recommended debt payoff goal",
      debtGoalAdvisorBody: "Track your active debts inside a dedicated goal and count payments automatically.",
      debtGoalBadge: "Debt goal",
      countTowardDebtGoal: "Count payment toward debt goal",
      noAccountOption: "Record only (no account)",
      autoCarryoverLabel: "Auto carry-over to next month",
      alertThresholdLabel: "Warning threshold (% of limit)",
      setLimitBtn: "Set limit",
      rebalanceOneTapBtn: "1-tap rebalance",
      subcategoryLabel: "Subcategory (optional)",
      notesLabel: "Notes",
      destAmountLabel: "Destination account credit",
      repeatAutoLabel: "Repeat automatically",
      anchorDayLabel: "Fixed day of month (1-31)",
      colorLabel: "Color",
      iconLabel: "Icon",
      cutoffDayLabel: "Statement closing day",
      dueDayLabel: "Payment due day",
      defaultNatureLabel: "Default nature",
      linkedAccountLabel: "Linked account (optional)",
      dismissTipBtn: "Dismiss",
      chartTitles: {
        INCOME_VS_EXPENSE: "Income vs Expense",
        CUMULATIVE_BALANCE: "Cumulative balance",
        EXPENSE_BY_CATEGORY: "Expense by category",
        NECESSARY_VS_UNNECESSARY: "Necessary vs Wants",
        TOP_CATEGORIES: "Top categories",
        CATEGORY_TREND: "Category trend",
        CALENDAR_HEATMAP: "Calendar heatmap",
        SPEND_BY_WEEKDAY: "Spend by weekday",
        SPEND_BY_PAYMENT_METHOD: "By payment method",
        SPEND_BY_ACCOUNT: "Spend by account",
        BUDGET_VS_ACTUAL: "Budget vs Actual",
        SAVINGS_RATE_TREND: "Savings rate (%)",
        WATERFALL: "Cashflow waterfall",
        END_OF_MONTH_PROJECTION: "Month-end projection",
        YEAR_OVER_YEAR: "Year over year"
      }
    }
  };

  // Add CS, UK, AZ inheriting EN fallback for any keys not overridden
  DICT.CS = Object.assign({}, DICT.EN, {
    appSubtitle: "Chytrá kontrola financí",
    moreLabel: "Více",
    tabs: { HOME: "Domů", MOVEMENTS: "Pohyby", ANALYTICS: "Analýza", BUDGETS: "Rozpočty", GOALS: "Cíle", DEBTS: "Dluhy", TIPS: "Rady", SETTINGS: "Nastavení" },
    shortTabs: { HOME: "Domů", MOVEMENTS: "Pohyby", ANALYTICS: "Analýza", BUDGETS: "Rozp.", GOALS: "Cíle", DEBTS: "Dluhy", TIPS: "Rady", SETTINGS: "Nastav." },
    analyticsTabs: ["Přehledy", "Grafy"],
    movTypes: { INCOME: "Příjem", EXPENSE: "Výdaj", TRANSFER: "Převod" },
    natures: { NECESSARY: "Nezbytný", UNNECESSARY: "Zbytný / Přání", SAVINGS_INVESTMENT: "Úspory / Investice" },
    themeModes: { LIGHT: "Světlý", DARK: "Tmavý", SYSTEM: "Auto" },
    firstDays: { MONDAY: "Pondělí", SUNDAY: "Neděle" },
    visualThemesTitle: "Vizuální motivy",
    visualThemeDefault: "Výchozí",
    visualThemePixel: "Pixel",
    settingsTitle: "Nastavení",
    save: "Uložit", cancel: "Zrušit", close: "Zavřít", delete: "Smazat", edit: "Upravit"
  });
  DICT.UK = Object.assign({}, DICT.EN, {
    appSubtitle: "Розумний фінансовий контроль",
    moreLabel: "Ще",
    tabs: { HOME: "Головна", MOVEMENTS: "Операції", ANALYTICS: "Аналітика", BUDGETS: "Бюджети", GOALS: "Цілі", DEBTS: "Борги", TIPS: "Поради", SETTINGS: "Налаштування" },
    shortTabs: { HOME: "Гол.", MOVEMENTS: "Опер.", ANALYTICS: "Аналіт.", BUDGETS: "Бюдж.", GOALS: "Цілі", DEBTS: "Борги", TIPS: "Поради", SETTINGS: "Налашт." },
    analyticsTabs: ["Звіти", "Графіки"],
    movTypes: { INCOME: "Дохід", EXPENSE: "Витрата", TRANSFER: "Переказ" },
    natures: { NECESSARY: "Необхідне", UNNECESSARY: "Бажання", SAVINGS_INVESTMENT: "Заощадження" },
    themeModes: { LIGHT: "Світла", DARK: "Темна", SYSTEM: "Авто" },
    firstDays: { MONDAY: "Понеділок", SUNDAY: "Неділя" },
    visualThemesTitle: "Візуальні теми",
    visualThemeDefault: "За замовчуванням",
    visualThemePixel: "Pixel",
    settingsTitle: "Налаштування",
    save: "Зберегти", cancel: "Скасувати", close: "Закрити", delete: "Видалити", edit: "Редагувати"
  });
  DICT.AZ = Object.assign({}, DICT.EN, {
    appSubtitle: "Ağıllı maliyyə nəzarəti",
    moreLabel: "Daha çox",
    tabs: { HOME: "Ana səhifə", MOVEMENTS: "Əməliyyatlar", ANALYTICS: "Təhlil", BUDGETS: "Büdcələr", GOALS: "Hədəflər", DEBTS: "Borclar", TIPS: "Məsləhətlər", SETTINGS: "Tənzimləmələr" },
    shortTabs: { HOME: "Ana", MOVEMENTS: "Əməl.", ANALYTICS: "Təhlil", BUDGETS: "Büdcə", GOALS: "Hədəf", DEBTS: "Borc", TIPS: "Məsl.", SETTINGS: "Ayar" },
    analyticsTabs: ["Xülasələr", "Qrafiklər"],
    movTypes: { INCOME: "Gəlir", EXPENSE: "Xərc", TRANSFER: "Köçürmə" },
    natures: { NECESSARY: "Zəruri", UNNECESSARY: "İstək", SAVINGS_INVESTMENT: "Yığım" },
    themeModes: { LIGHT: "Açıq", DARK: "Tünd", SYSTEM: "Avto" },
    firstDays: { MONDAY: "Bazar ertəsi", SUNDAY: "Bazar" },
    visualThemesTitle: "Temalar",
    visualThemeDefault: "Standart",
    visualThemePixel: "Pixel",
    settingsTitle: "Tənzimləmələr",
    save: "Yadda saxla", cancel: "Ləğv et", close: "Bağla", delete: "Sil", edit: "Redaktə et"
  });

  const CATEGORY_NAMES = {
    cat_inc_salary: { ES: "Salario", EN: "Salary", CS: "Mzda", UK: "Зарплата", AZ: "Maaş" },
    cat_inc_business: { ES: "Negocio", EN: "Business", CS: "Podnikání", UK: "Бізнес", AZ: "Biznes" },
    cat_inc_freelance: { ES: "Freelance", EN: "Freelance", CS: "Freelance", UK: "Фриланс", AZ: "Frilans" },
    cat_inc_invest: { ES: "Inversiones", EN: "Investments", CS: "Investice", UK: "Інвестиції", AZ: "İnvestisiya" },
    cat_inc_gifts: { ES: "Regalos", EN: "Gifts", CS: "Dárky", UK: "Подарунки", AZ: "Hədiyyələr" },
    cat_inc_other: { ES: "Otros ingresos", EN: "Other income", CS: "Ostatní příjmy", UK: "Інші доходи", AZ: "Digər gəlirlər" },
    cat_exp_housing: { ES: "Vivienda", EN: "Housing", CS: "Bydlení", UK: "Житло", AZ: "Mənzil" },
    cat_exp_food: { ES: "Alimentación", EN: "Food & dining", CS: "Jídlo", UK: "Харчування", AZ: "Qida" },
    cat_exp_transport: { ES: "Transporte", EN: "Transport", CS: "Doprava", UK: "Транспорт", AZ: "Nəqliyyat" },
    cat_exp_utilities: { ES: "Servicios", EN: "Utilities", CS: "Energie a služby", UK: "Комунальні", AZ: "Kommunal" },
    cat_exp_health: { ES: "Salud", EN: "Health", CS: "Zdraví", UK: "Здоров'я", AZ: "Sağlamlıq" },
    cat_exp_education: { ES: "Educación", EN: "Education", CS: "Vzdělání", UK: "Освіта", AZ: "Təhsil" },
    cat_exp_leisure: { ES: "Ocio", EN: "Leisure", CS: "Zábava", UK: "Дозвілля", AZ: "Əyləncə" },
    cat_exp_clothing: { ES: "Ropa", EN: "Clothing", CS: "Oblečení", UK: "Одяг", AZ: "Geyim" },
    cat_exp_tech: { ES: "Tecnología", EN: "Tech", CS: "Technika", UK: "Техніка", AZ: "Texnika" },
    cat_exp_subs: { ES: "Suscripciones", EN: "Subscriptions", CS: "Předplatné", UK: "Підписки", AZ: "Abunəliklər" },
    cat_exp_debts: { ES: "Pago de deudas", EN: "Debt payments", CS: "Splátky dluhů", UK: "Погашення боргів", AZ: "Borc ödənişi" },
    cat_exp_pets: { ES: "Mascotas", EN: "Pets", CS: "Mazlíčci", UK: "Улюбленці", AZ: "Ev heyvanları" },
    cat_exp_gifts: { ES: "Regalos", EN: "Gifts", CS: "Dárky", UK: "Подарунки", AZ: "Hədiyyələr" },
    cat_exp_savings: { ES: "Ahorro e Inversión", EN: "Savings & Invest", CS: "Úspory", UK: "Заощадження", AZ: "Yığım" },
    cat_exp_other: { ES: "Otros gastos", EN: "Other expenses", CS: "Ostatní výdaje", UK: "Інші витрати", AZ: "Digər xərclər" }
  };

  const ACCOUNT_DEFAULT_NAMES = {
    acc_cash: { ES: "Efectivo", EN: "Cash", CS: "Hotovost", UK: "Готівка", AZ: "Nağd pul" },
    acc_bank: { ES: "Cuenta Principal", EN: "Main Account", CS: "Hlavní účet", UK: "Основний рахунок", AZ: "Əsas hesab" },
    acc_savings: { ES: "Ahorros", EN: "Savings", CS: "Spoření", UK: "Заощадження", AZ: "Yığım" }
  };

  const CHANGELOG_RELEASES = {
    ES: [
      {
        versionName: "1.3.0 Web",
        versionCode: 4,
        dateLabel: "Dic 2026",
        title: "Versión Web completa en localStorage + Tema Pixel",
        entries: [
          { kind: "FEATURE", text: "Versión web idéntica con almacenamiento localStorage en tu navegador y diseño adaptable para escritorio (barra lateral Navigation Rail) y móvil." },
          { kind: "FEATURE", text: "Temas visuales Por defecto (NeoFlow) y Pixel (Material You con superficies tonales e iconos suaves)." },
          { kind: "FEATURE", text: "Herramientas de divisas y remesas: Cambio de divisas entre cuentas sin doble conteo, Conversor y Calculadora de Vuelto (USD + CUP mixto)." },
          { kind: "FEATURE", text: "Salario flexible (Fijo, varios días por semana e Irregular conservador) y panel ampliado de rachas y logros (3, 7, 14, 30, 60 y 90 días)." },
          { kind: "FEATURE", text: "Seguridad reforzada: PIN local SHA-256 requerido antes de borrar o cargar datos manualmente y confirmaciones en acciones destructivas." }
        ]
      },
      {
        versionName: "1.2.0",
        versionCode: 3,
        dateLabel: "Nov 2026",
        title: "Control Conservador y Análisis Pro",
        entries: [
          { kind: "FEATURE", text: "Impacto en presupuesto en vivo, rebalanceo en un toque, división en múltiples categorías y protección ante sobregiros." },
          { kind: "FEATURE", text: "Totales filtrados, acciones por lotes, tabla de amortización de deudas e informes listos para imprimir en PDF." },
          { kind: "FIX", text: "Tasas históricas fijadas por movimiento, transferencias multimoneda y día ancla mensual exacto en recurrentes." }
        ]
      },
      {
        versionName: "1.0.0",
        versionCode: 1,
        dateLabel: "Oct 2026",
        title: "Lanzamiento inicial de FinanZen",
        entries: [
          { kind: "FEATURE", text: "Ingresos, gastos, transferencias, cuentas multimoneda, 15 gráficos interactivos, presupuestos, metas de ahorro y deudas." }
        ]
      }
    ],
    EN: [
      {
        versionName: "1.3.0 Web",
        versionCode: 4,
        dateLabel: "Dec 2026",
        title: "Full Web Edition in localStorage + Pixel Theme",
        entries: [
          { kind: "FEATURE", text: "Full browser edition powered by localStorage with responsive Desktop Navigation Rail and Mobile layout." },
          { kind: "FEATURE", text: "Visual themes: Default (NeoFlow) and Pixel (Material You tonal surfaces and rounded iconography)." },
          { kind: "FEATURE", text: "FX & Remittance suite: cross-account currency exchange without double-counting, quick Currency Converter & mixed USD/CUP Change Calculator." },
          { kind: "FEATURE", text: "Flexible salary modes (Fixed, multi-weekday, conservative Irregular) and expanded Streaks & Achievements (3, 7, 14, 30, 60, 90 days)." },
          { kind: "FEATURE", text: "PIN gate before destructive deletes/imports plus confirmation alerts." }
        ]
      },
      {
        versionName: "1.2.0",
        versionCode: 3,
        dateLabel: "Nov 2026",
        title: "Conservative Controls & Pro Analytics",
        entries: [
          { kind: "FEATURE", text: "Live budget impact preview, one-tap rebalance, multi-category splits, and overdraft protection." },
          { kind: "FEATURE", text: "Filtered totals, bulk actions, debt amortization table, and printable PDF reports." }
        ]
      }
    ]
  };

  function stringsFor(lang) {
    return DICT[lang] || DICT.ES;
  }

  function categoryDisplayName(cat, lang) {
    if (!cat) return "";
    const entry = CATEGORY_NAMES[cat.id];
    if (entry) return entry[lang] || entry.ES || cat.name;
    return cat.name;
  }

  function accountDisplayName(acc, lang) {
    if (!acc) return "";
    const entry = ACCOUNT_DEFAULT_NAMES[acc.id];
    if (entry && (acc.name === entry.ES || acc.name === entry.EN)) {
      return entry[lang] || entry.ES || acc.name;
    }
    return acc.name;
  }

  function defaultTagsFor(lang) {
    return {
      ES: ["Fijo", "Trabajo", "Urgente", "Vacaciones", "Hogar", "Personal"],
      EN: ["Fixed", "Work", "Urgent", "Vacation", "Home", "Personal"],
      CS: ["Fixní", "Práce", "Naléhavé", "Dovolená", "Domov", "Osobní"],
      UK: ["Фіксований", "Робота", "Терміново", "Відпустка", "Дім", "Особисте"],
      AZ: ["Sabit", "İş", "Təcili", "Tətil", "Ev", "Şəxsi"]
    }[lang || "ES"];
  }

  function isFixedTag(tag) {
    const t = String(tag || "").trim().toLowerCase();
    return ["fijo", "fixed", "fixní", "pevný", "фіксований", "постійний", "sabit"].includes(t);
  }

  function isRemittanceTag(tag) {
    const t = String(tag || "").trim().toLowerCase();
    return ["remesa", "remesas", "remittance", "remitenční", "грошовий переказ", "pul köçürməsi"].includes(t);
  }

  function onboardingSteps(lang) {
    if (lang === "EN") {
      return [
        { tab: M.AppTab.HOME, title: "1. Home & Availability", body: "Track your Total Net Worth, Monthly Balance, daily allowance, Financial Health Score, and quick Cuba FX/Change tools in one glance." },
        { tab: M.AppTab.MOVEMENTS, title: "2. Activity & Accounts", body: "Search, filter, split transactions across multiple categories, run bulk edits, and manage Cash, Bank, Card, and Savings accounts." },
        { tab: M.AppTab.ANALYTICS, title: "3. Summaries & 15 Interactive Charts", body: "Inspect automated insights, 50/30/20 ratios, printable PDF reports, and 15 interactive Canvas charts with hover/touch scrubbing." },
        { tab: M.AppTab.BUDGETS, title: "4. Budgets & 50/30/20", body: "Set global and category limits, auto-suggest caps from your income, copy previous months, and apply 1-tap rebalance suggestions." },
        { tab: M.AppTab.GOALS, title: "5. Goals, Debts & Streaks", body: "Plan your Emergency Fund, simulate Avalanche vs Snowball debt payoff with monthly schedules, and unlock streak milestones." },
        { tab: M.AppTab.SETTINGS, title: "6. Themes, Currency & Backups", body: "Switch between Default and Google Pixel themes, update FX & CUP rates, protect with a PIN, and export JSON/CSV backups stored in your browser." }
      ];
    }
    return [
      { tab: M.AppTab.HOME, title: "1. Inicio y Disponible", body: "Controla tu Patrimonio neto, Balance del mes, disponible diario, Puntaje de Salud Financiera y herramientas rápidas de divisas y vuelto." },
      { tab: M.AppTab.MOVEMENTS, title: "2. Movimientos y Cuentas", body: "Filtra, divide gastos en varias categorías, realiza acciones por lotes y administra tus cuentas de Efectivo, Banco, Tarjeta y Ahorro." },
      { tab: M.AppTab.ANALYTICS, title: "3. Resúmenes y 15 Gráficos", body: "Explora análisis automáticos, regla 50/30/20, informes PDF imprimibles y 15 gráficos interactivos al pasar el cursor o arrastrar." },
      { tab: M.AppTab.BUDGETS, title: "4. Presupuestos inteligentes", body: "Define topes globales y por categoría, calcula límites sugeridos desde tus ingresos y aprovecha rebalanceos en un toque." },
      { tab: M.AppTab.GOALS, title: "5. Metas, Deudas y Rachas", body: "Planifica tu fondo de emergencia, simula pagos Avalancha vs Bola de nieve con tabla mensual y desbloquea logros por constancia." },
      { tab: M.AppTab.SETTINGS, title: "6. Temas, Divisas y Respaldos", body: "Alterna entre el estilo NeoFlow o Google Pixel, actualiza tasas FX y CUP, protege con PIN y exporta o importa respaldos JSON/CSV." }
    ];
  }

  FZ.I18n = {
    DateUtils,
    FormatUtils,
    stringsFor,
    categoryDisplayName,
    accountDisplayName,
    defaultTagsFor,
    isFixedTag,
    isRemittanceTag,
    changelogFor: (lang) => CHANGELOG_RELEASES[lang] || CHANGELOG_RELEASES.ES,
    onboardingSteps
  };
})(window);
