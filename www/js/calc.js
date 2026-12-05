(function (global) {
  "use strict";

  const FZ = (global.FinanZen = global.FinanZen || {});
  const M = FZ.Models;
  const I = FZ.I18n;
  const D = I.DateUtils;
  const F = I.FormatUtils;

  const STREAK_MILESTONES = [3, 7, 14, 30, 60, 90, 180, 365];

  function localized(lang, es, en, cs, uk, az) {
    if (lang === "EN") return en;
    if (lang === "CS") return cs || en;
    if (lang === "UK") return uk || en;
    if (lang === "AZ") return az || en;
    return es;
  }

  // ---------- FX & Currency Math ----------
  function effectiveCupPerUsd(settings) {
    const s = settings || {};
    if (Number(s.manualCupPerUsd) > 0) return Number(s.manualCupPerUsd);
    if (Number(s.elToqueCupPerUsd) > 0) return Number(s.elToqueCupPerUsd);
    const map = s.fxRatesMap || {};
    const base = String(s.fxBaseCode || "USD").toUpperCase();
    if (Number(map.CUP) > 0) {
      if (base === "USD") return Number(map.CUP);
      const baseUsd = Number(map.USD) || M.BASELINE_USD_RATES[base] || 1;
      if (base === "USD" || baseUsd > 0) {
        return Number(map.CUP) / (Number(map.USD) || (1 / (M.BASELINE_USD_RATES[base] || 1)));
      }
    }
    return M.BASELINE_USD_RATES.CUP;
  }

  // Returns map: 1 USD = rate[CODE] units of CODE
  function effectiveUsdRates(settings) {
    const s = settings || {};
    const out = Object.assign({}, M.BASELINE_USD_RATES);
    const base = String(s.fxBaseCode || "USD").toUpperCase();
    const map = s.fxRatesMap || {};
    const keys = Object.keys(map);
    if (keys.length > 0) {
      if (base === "USD") {
        keys.forEach((k) => {
          const v = Number(map[k]);
          if (v > 0) out[k.toUpperCase()] = v;
        });
      } else {
        const usdPerBase = Number(map.USD) > 0 ? Number(map.USD) : (1 / (out[base] || 1));
        out[base] = 1 / usdPerBase;
        keys.forEach((k) => {
          const v = Number(map[k]);
          if (v > 0) out[k.toUpperCase()] = v / usdPerBase;
        });
      }
    }
    out.USD = 1.0;
    out.CUP = effectiveCupPerUsd(s);
    return out;
  }

  function computeConversionRate(fromCode, toCode, settings) {
    const from = String(fromCode || (settings && settings.currencyCode) || "USD").toUpperCase();
    const to = String(toCode || (settings && settings.currencyCode) || "USD").toUpperCase();
    if (from === to) return 1.0;
    const usdRates = effectiveUsdRates(settings);
    const rFrom = usdRates[from] || M.BASELINE_USD_RATES[from] || 1.0;
    const rTo = usdRates[to] || M.BASELINE_USD_RATES[to] || 1.0;
    if (rFrom <= 0) return 1.0;
    return rTo / rFrom;
  }

  function convertAmount(amount, fromCode, toCode, settings) {
    const safe = Number(amount) || 0;
    if (Math.abs(safe) < 1e-9) return 0;
    const from = String(fromCode || (settings && settings.currencyCode) || "USD").toUpperCase();
    const to = String(toCode || (settings && settings.currencyCode) || "USD").toUpperCase();
    if (from === to) return F.round2(safe);
    return F.round2(safe * computeConversionRate(from, to, settings));
  }

  function amountInPrimary(amount, itemCurrencyCode, settings, fxRateOverride) {
    const safe = Number(amount) || 0;
    const primary = String((settings && settings.currencyCode) || "USD").toUpperCase();
    const itemCur = F.effectiveCurrencyCode(itemCurrencyCode, settings);
    if (itemCur === primary) return F.round2(safe);
    if (Number(fxRateOverride) > 0) return F.round2(safe * Number(fxRateOverride));
    return convertAmount(safe, itemCur, primary, settings);
  }

  function movementAmountInPrimary(mov, settings) {
    if (!mov) return 0;
    return amountInPrimary(mov.amount, mov.currencyCode, settings, mov.fxRateToPrimary);
  }

  function movementCurrency(mov, accountsById, settings) {
    if (mov && mov.currencyCode) return String(mov.currencyCode).toUpperCase();
    const acc = mov && accountsById && accountsById[mov.accountId];
    if (acc && acc.currencyCode) return String(acc.currencyCode).toUpperCase();
    return String((settings && settings.currencyCode) || "USD").toUpperCase();
  }

  // ---------- Account Balances & Spend Protection (100% FinanceCalculator.kt parity) ----------
  function computeAccountBalances(accounts, movements, settings, excludeMovementId, debts) {
    const accs = accounts || [];
    const movs = movements || [];
    const primary = String((settings && settings.currencyCode) || "USD").toUpperCase();

    const byId = {};
    const nativeMap = {};
    const debtFundsMap = {};
    accs.forEach((a) => {
      byId[a.id] = a;
      nativeMap[a.id] = Number(a.initialBalance) || 0;
      debtFundsMap[a.id] = 0;
    });

    movs.forEach((m) => {
      if (excludeMovementId && m.id === excludeMovementId) return;
      const srcAcc = byId[m.accountId];
      const srcCur = F.effectiveCurrencyCode(srcAcc && srcAcc.currencyCode, settings);
      const movCur = F.effectiveCurrencyCode(m.currencyCode || srcCur, settings);

      const amtInSrc = movCur === srcCur
        ? Number(m.amount) || 0
        : (srcCur === primary && Number(m.fxRateToPrimary) > 0
            ? F.round2((Number(m.amount) || 0) * Number(m.fxRateToPrimary))
            : convertAmount(m.amount, movCur, srcCur, settings));

      if (m.type === M.MovementType.INCOME) {
        if (nativeMap[m.accountId] !== undefined) nativeMap[m.accountId] += amtInSrc;
      } else if (m.type === M.MovementType.EXPENSE) {
        if (nativeMap[m.accountId] !== undefined) nativeMap[m.accountId] -= amtInSrc;
      } else if (m.type === M.MovementType.TRANSFER) {
        if (nativeMap[m.accountId] !== undefined) nativeMap[m.accountId] -= amtInSrc;
        if (m.toAccountId && nativeMap[m.toAccountId] !== undefined) {
          const dstAcc = byId[m.toAccountId];
          const dstCur = F.effectiveCurrencyCode(dstAcc && dstAcc.currencyCode, settings);
          let credit = Number(m.convertedToAmount) > 0 ? Number(m.convertedToAmount) : null;
          if (credit === null) {
            credit = dstCur === movCur
              ? (Number(m.amount) || 0)
              : convertAmount(m.amount, movCur, dstCur, settings);
          }
          nativeMap[m.toAccountId] += credit;
        }
      }
    });

    (debts || []).forEach((d) => {
      if (d.kind === M.DebtKind.OWED_BY_ME && d.isInUse && d.accountId && debtFundsMap[d.accountId] !== undefined) {
        const rem = Math.max(0, Number(d.remainingAmount) || 0);
        if (rem > 0) {
          const dCur = F.effectiveCurrencyCode(d.currencyCode, settings);
          const aCur = F.effectiveCurrencyCode(byId[d.accountId].currencyCode, settings);
          debtFundsMap[d.accountId] += dCur === aCur ? rem : F.round2(convertAmount(rem, dCur, aCur, settings));
        }
      }
    });

    const summaries = accs.map((a) => {
      const accCur = F.effectiveCurrencyCode(a.currencyCode, settings);
      const debtFundsNative = F.round2(debtFundsMap[a.id] || 0);
      const nativeBal = F.round2((nativeMap[a.id] || 0) + debtFundsNative);
      const primaryBal = convertAmount(nativeBal, accCur, primary, settings);
      const isCard = a.type === M.AccountType.CREDIT_CARD;
      const debtNative = isCard ? F.round2(Math.max(0, -nativeBal)) : 0;
      const debtPrimary = isCard ? convertAmount(debtNative, accCur, primary, settings) : 0;
      const limitNative = isCard ? Math.max(0, Number(a.creditLimit) || 0) : 0;
      // Exact Android parity: limit + currentBalance when creditLimit > 0
      const rawCardAvail = isCard && limitNative > 0 ? F.round2(limitNative + nativeBal) : nativeBal;
      const availCreditNative = isCard && limitNative > 0 ? F.round2(Math.max(0, rawCardAvail)) : nativeBal;
      const spendableNative = isCard ? rawCardAvail : Math.max(0, nativeBal);

      return {
        account: a,
        currencyCode: accCur,
        nativeBalance: nativeBal,
        primaryBalance: primaryBal,
        activeDebtFunds: debtFundsNative,
        isCreditCard: isCard,
        debtNative,
        debtInUsePrimary: debtPrimary,
        creditLimitNative: limitNative,
        availableCreditNative: availCreditNative,
        spendableNative
      };
    });

    const summaryById = {};
    let totalNetWorth = 0;
    let totalCardDebt = 0;
    summaries.forEach((s) => {
      summaryById[s.account.id] = s;
      totalNetWorth += s.primaryBalance;
      totalCardDebt += s.debtInUsePrimary;
    });

    return {
      summaries,
      summaryById,
      totalNetWorth: F.round2(totalNetWorth),
      totalCardDebt: F.round2(totalCardDebt)
    };
  }

  function checkSpendAvailability(accountId, amountInMovCur, movCurCode, excludeMovementId, state) {
    const balances = computeAccountBalances(state.accounts, state.movements, state.settings, excludeMovementId, state.debts);
    const info = balances.summaryById[accountId];
    if (!info) return { ok: true, availableNative: 0, shortfallNative: 0, isCreditCard: false, account: null };
    const accCur = info.currencyCode;
    const neededNative = convertAmount(amountInMovCur, F.effectiveCurrencyCode(movCurCode, state.settings), accCur, state.settings);
    const avail = info.spendableNative;
    const shortfall = F.round2(Math.max(0, neededNative - Math.max(0, avail)));
    return {
      ok: shortfall <= 0.005,
      availableNative: avail,
      neededNative,
      shortfallNative: shortfall,
      isCreditCard: info.isCreditCard,
      currencyCode: accCur,
      account: info.account
    };
  }

  function validateInUseDebtChange(accounts, movements, debts, oldDebt, newDebt, settings) {
    if (!oldDebt || oldDebt.kind !== M.DebtKind.OWED_BY_ME || !oldDebt.isInUse || !oldDebt.accountId) return null;
    const oldAccountId = oldDebt.accountId;
    const oldRem = Math.max(0, Number(oldDebt.remainingAmount) || 0);
    if (oldRem <= 0) return null;

    const oldBal = computeAccountBalances(accounts, movements, settings, null, debts).summaryById[oldAccountId];
    if (!oldBal) return null;
    const updatedDebts = (debts || []).filter((d) => d.id !== oldDebt.id).concat(newDebt ? [newDebt] : []);
    const newBal = computeAccountBalances(accounts, movements, settings, null, updatedDebts).summaryById[oldAccountId];
    if (!newBal) return null;

    const oldSpendable = oldBal.isCreditCard && oldBal.creditLimitNative > 0 ? (oldBal.creditLimitNative + oldBal.nativeBalance) : oldBal.nativeBalance;
    const newSpendable = newBal.isCreditCard && newBal.creditLimitNative > 0 ? (newBal.creditLimitNative + newBal.nativeBalance) : newBal.nativeBalance;
    if (newSpendable < oldSpendable - 0.005 && newSpendable < -0.005) {
      return {
        account: newBal.account,
        deficitInAccountCurrency: F.round2(-newSpendable),
        accountCurrencyCode: newBal.currencyCode
      };
    }
    return null;
  }

  // ---------- Budgets & 1-Tap Rebalance ----------
  function computeBudgetImpact(monthKey, categoryId, addedPrimary, excludeMovementId, state) {
    const settings = state.settings;
    const startKey = D.monthStartKey(monthKey);
    const endKey = D.monthEndKey(monthKey);
    const monthExp = (state.movements || []).filter((m) =>
      m.type === M.MovementType.EXPENSE &&
      m.id !== excludeMovementId &&
      m.dateKey >= startKey && m.dateKey <= endKey
    );

    const spentByCat = {};
    let totalSpent = 0;
    monthExp.forEach((m) => {
      const p = movementAmountInPrimary(m, settings);
      totalSpent += p;
      spentByCat[m.categoryId] = (spentByCat[m.categoryId] || 0) + p;
    });

    const catBudget = (state.budgets || []).find((b) => b.monthKey === monthKey && b.categoryId === categoryId);
    const globalBudget = (state.budgets || []).find((b) => b.monthKey === monthKey && !b.categoryId);

    const catSpentBefore = F.round2(spentByCat[categoryId] || 0);
    const catSpentAfter = F.round2(catSpentBefore + (Number(addedPrimary) || 0));
    const catLimit = catBudget ? Number(catBudget.limitAmount) || 0 : 0;
    const catPctAfter = catLimit > 0 ? (catSpentAfter / catLimit) * 100 : 0;
    const catExceededBy = catLimit > 0 ? F.round2(Math.max(0, catSpentAfter - catLimit)) : 0;

    const globalSpentBefore = F.round2(totalSpent);
    const globalSpentAfter = F.round2(globalSpentBefore + (Number(addedPrimary) || 0));
    const globalLimit = globalBudget ? Number(globalBudget.limitAmount) || 0 : 0;
    const globalPctAfter = globalLimit > 0 ? (globalSpentAfter / globalLimit) * 100 : 0;

    // Look for donor category with enough spare headroom for 1-tap rebalance
    let donor = null;
    if (catExceededBy > 0.01) {
      const candidates = (state.budgets || []).filter((b) =>
        b.monthKey === monthKey && b.categoryId && b.categoryId !== categoryId && Number(b.limitAmount) > 0
      );
      let bestHeadroom = 0;
      candidates.forEach((b) => {
        const s = spentByCat[b.categoryId] || 0;
        const rem = F.round2(Number(b.limitAmount) - s);
        if (rem >= catExceededBy && rem > bestHeadroom) {
          bestHeadroom = rem;
          const catObj = (state.categories || []).find((c) => c.id === b.categoryId);
          donor = {
            donorBudgetId: b.id,
            donorCategoryId: b.categoryId,
            donorCategoryName: catObj ? I.categoryDisplayName(catObj, settings.language) : b.categoryId,
            donorRemaining: rem,
            transferAmount: catExceededBy,
            targetBudgetId: catBudget ? catBudget.id : null
          };
        }
      });
    }

    return {
      hasCategoryBudget: catLimit > 0,
      catLimit,
      catSpentBefore,
      catSpentAfter,
      catPctAfter,
      catExceededBy,
      hasGlobalBudget: globalLimit > 0,
      globalLimit,
      globalSpentBefore,
      globalSpentAfter,
      globalPctAfter,
      canRebalance: Boolean(donor),
      rebalance: donor
    };
  }

  // ---------- Monthly Availability ----------
  function computeMonthlyAvailability(monthKey, state) {
    const todayKey = D.todayKey();
    const curMonth = D.monthKeyFromDateKey(todayKey);
    const startKey = D.monthStartKey(monthKey);
    const endKey = D.monthEndKey(monthKey);
    const totalDays = D.daysInMonth(Math.floor(monthKey / 100), monthKey % 100);
    const daysRemaining = monthKey === curMonth
      ? Math.max(1, D.dayOf(endKey) - D.dayOf(todayKey) + 1)
      : (monthKey > curMonth ? totalDays : 1);

    const settings = state.settings;
    const isIrregular = settings.salaryMode === M.SalaryScheduleMode.IRREGULAR_VARIABLE;
    const monthMovs = (state.movements || []).filter((m) => m.dateKey >= startKey && m.dateKey <= endKey);

    let income = 0;
    let expense = 0;
    monthMovs.forEach((m) => {
      const p = movementAmountInPrimary(m, settings);
      if (m.type === M.MovementType.INCOME) income += p;
      else if (m.type === M.MovementType.EXPENSE) expense += p;
    });

    // Pending recurring expenses/incomes for remaining days of monthKey
    let pendingRecurringExpense = 0;
    let pendingRecurringIncome = 0;
    if (monthKey >= curMonth) {
      const refStart = monthKey === curMonth ? todayKey : startKey;
      (state.recurringRules || []).forEach((r) => {
        if (!r.active) return;
        const p = amountInPrimary(r.amount, r.currencyCode, settings);
        if (r.type === M.MovementType.EXPENSE && r.nextDueDateKey >= refStart && r.nextDueDateKey <= endKey) {
          pendingRecurringExpense += p;
        }
        if (!isIrregular && r.type === M.MovementType.INCOME && r.nextDueDateKey >= refStart && r.nextDueDateKey <= endKey) {
          pendingRecurringIncome += p;
        }
      });
    }

    const globalBudget = (state.budgets || []).find((b) => b.monthKey === monthKey && !b.categoryId);
    const basePool = globalBudget && Number(globalBudget.limitAmount) > 0
      ? Number(globalBudget.limitAmount)
      : (income + pendingRecurringIncome);

    const availableThisMonth = F.round2(basePool - expense - pendingRecurringExpense);
    const availablePerDay = F.round2(availableThisMonth / daysRemaining);
    const balances = computeAccountBalances(state.accounts, state.movements, settings, null, state.debts);

    return {
      monthKey,
      income: F.round2(income),
      expense: F.round2(expense),
      pendingRecurringExpense: F.round2(pendingRecurringExpense),
      pendingRecurringIncome: F.round2(pendingRecurringIncome),
      availableThisMonth,
      availablePerDay,
      daysRemaining,
      totalDays,
      isDeficit: availableThisMonth < 0,
      isIrregularMode: isIrregular,
      totalNetWorth: balances.totalNetWorth
    };
  }

  // ---------- Filter & Sort Movements ----------
  function defaultFilterState() {
    return {
      searchQuery: "",
      types: [],
      natures: [],
      categoryIds: [],
      accountIds: [],
      tag: "",
      dateFrom: null,
      dateTo: null,
      sortOrder: M.SortOrder.DATE_DESC
    };
  }

  function filterMovements(movements, filter, state) {
    const f = filter || defaultFilterState();
    const settings = state.settings || {};
    const catsById = {};
    (state.categories || []).forEach((c) => { catsById[c.id] = c; });
    const accsById = {};
    (state.accounts || []).forEach((a) => { accsById[a.id] = a; });

    const q = String(f.searchQuery || "").trim().toLowerCase();
    const hasTypes = Array.isArray(f.types) && f.types.length > 0;
    const hasNatures = Array.isArray(f.natures) && f.natures.length > 0;
    const hasCats = Array.isArray(f.categoryIds) && f.categoryIds.length > 0;
    const hasAccs = Array.isArray(f.accountIds) && f.accountIds.length > 0;
    const tagQ = String(f.tag || "").trim().toLowerCase();

    const out = (movements || []).filter((m) => {
      if (hasTypes && !f.types.includes(m.type)) return false;
      if (hasNatures && m.type === M.MovementType.EXPENSE && !f.natures.includes(m.nature)) return false;
      if (hasNatures && m.type !== M.MovementType.EXPENSE) return false;
      if (hasCats && !f.categoryIds.includes(m.categoryId)) return false;
      if (hasAccs && !f.accountIds.includes(m.accountId) && !(m.toAccountId && f.accountIds.includes(m.toAccountId))) return false;
      if (f.dateFrom && m.dateKey < f.dateFrom) return false;
      if (f.dateTo && m.dateKey > f.dateTo) return false;
      if (tagQ) {
        const tags = (m.tags || []).map((t) => String(t).toLowerCase());
        if (!tags.includes(tagQ)) return false;
      }
      if (q) {
        const cat = catsById[m.categoryId];
        const acc = accsById[m.accountId];
        const catName = cat ? I.categoryDisplayName(cat, settings.language).toLowerCase() : "";
        const accName = acc ? I.accountDisplayName(acc, settings.language).toLowerCase() : "";
        const hay = [
          m.description || "",
          m.note || "",
          catName,
          accName,
          (m.tags || []).join(" ")
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sort = f.sortOrder || M.SortOrder.DATE_DESC;
    out.sort((a, b) => {
      if (sort === M.SortOrder.DATE_DESC) {
        if (b.dateKey !== a.dateKey) return b.dateKey - a.dateKey;
        return (b.createdAtMillis || 0) - (a.createdAtMillis || 0);
      }
      if (sort === M.SortOrder.DATE_ASC) {
        if (a.dateKey !== b.dateKey) return a.dateKey - b.dateKey;
        return (a.createdAtMillis || 0) - (b.createdAtMillis || 0);
      }
      const pa = movementAmountInPrimary(a, settings);
      const pb = movementAmountInPrimary(b, settings);
      if (sort === M.SortOrder.AMOUNT_DESC) return pb - pa;
      if (sort === M.SortOrder.AMOUNT_ASC) return pa - pb;
      return 0;
    });

    return out;
  }

  function computeFilteredTotals(movements, settings) {
    let incomeTotal = 0;
    let expenseTotal = 0;
    let transferTotal = 0;
    (movements || []).forEach((m) => {
      const p = movementAmountInPrimary(m, settings);
      if (m.type === M.MovementType.INCOME) incomeTotal += p;
      else if (m.type === M.MovementType.EXPENSE) expenseTotal += p;
      else if (m.type === M.MovementType.TRANSFER) transferTotal += p;
    });
    return {
      count: (movements || []).length,
      incomeTotal: F.round2(incomeTotal),
      expenseTotal: F.round2(expenseTotal),
      transferTotal: F.round2(transferTotal),
      netTotal: F.round2(incomeTotal - expenseTotal)
    };
  }

  // ---------- Monthly Forecast & Fixed/Variable ----------
  function computeMonthlyForecast(monthKey, state) {
    const settings = state.settings;
    const isIrregular = settings.salaryMode === M.SalaryScheduleMode.IRREGULAR_VARIABLE;
    const startKey = D.monthStartKey(monthKey);
    const endKey = D.monthEndKey(monthKey);
    const todayKey = D.todayKey();
    const curMonth = D.monthKeyFromDateKey(todayKey);
    const totalDays = D.daysInMonth(Math.floor(monthKey / 100), monthKey % 100);
    const elapsedDays = monthKey < curMonth ? totalDays : (monthKey > curMonth ? 1 : Math.max(1, D.dayOf(todayKey)));
    const remainingDays = Math.max(0, totalDays - elapsedDays);

    const monthMovs = (state.movements || []).filter((m) => m.dateKey >= startKey && m.dateKey <= endKey);
    let actualIncome = 0;
    let actualFixedExp = 0;
    let actualVarExp = 0;

    monthMovs.forEach((m) => {
      const p = movementAmountInPrimary(m, settings);
      if (m.type === M.MovementType.INCOME) actualIncome += p;
      else if (m.type === M.MovementType.EXPENSE) {
        const isFixed = m.isRecurringInstance || (m.tags || []).some(I.isFixedTag);
        if (isFixed) actualFixedExp += p;
        else actualVarExp += p;
      }
    });

    let pendingRecIncome = 0;
    let pendingRecExpense = 0;
    if (monthKey >= curMonth) {
      const refStart = monthKey === curMonth ? todayKey : startKey;
      (state.recurringRules || []).forEach((r) => {
        if (!r.active) return;
        const p = amountInPrimary(r.amount, r.currencyCode, settings);
        if (r.type === M.MovementType.EXPENSE && r.nextDueDateKey >= refStart && r.nextDueDateKey <= endKey) {
          pendingRecExpense += p;
        }
        if (!isIrregular && r.type === M.MovementType.INCOME && r.nextDueDateKey >= refStart && r.nextDueDateKey <= endKey) {
          pendingRecIncome += p;
        }
      });
    }

    const variableDailyPace = F.round2(actualVarExp / elapsedDays);
    const projectedExtraVarExp = F.round2(variableDailyPace * remainingDays);
    const projectedTotalIncome = F.round2(actualIncome + pendingRecIncome);
    const projectedTotalExpense = F.round2(actualFixedExp + actualVarExp + pendingRecExpense + projectedExtraVarExp);
    const projectedNetEnd = F.round2(projectedTotalIncome - projectedTotalExpense);

    return {
      monthKey,
      elapsedDays,
      remainingDays,
      totalDays,
      actualIncome: F.round2(actualIncome),
      actualExpense: F.round2(actualFixedExp + actualVarExp),
      variableDailyPace,
      pendingRecurringIncome: F.round2(pendingRecIncome),
      pendingRecurringExpense: F.round2(pendingRecExpense),
      projectedTotalIncome,
      projectedTotalExpense,
      projectedNetEnd,
      isIrregularMode: isIrregular
    };
  }

  // ---------- Period Summary ----------
  function computePeriodSummary(period, anchorKey, state, customStart, customEnd) {
    const settings = state.settings;
    const lang = settings.language || "ES";
    const [startKey, endKey] = D.periodRange(period, anchorKey, settings.firstDayOfWeek, customStart, customEnd);
    const [prevStart, prevEnd] = D.previousPeriodRange(period, startKey, endKey, settings.firstDayOfWeek);

    const inRange = (s, e) => (state.movements || []).filter((m) => m.dateKey >= s && m.dateKey <= e);
    const curMovs = inRange(startKey, endKey);
    const prevMovs = inRange(prevStart, prevEnd);

    let totalIncome = 0;
    let totalExpense = 0;
    let necessaryExpense = 0;
    let unnecessaryExpense = 0;
    let savingsExpense = 0;
    let largestIncome = null;
    let largestExpense = null;
    const byCategory = {};
    const byBucket = {};

    curMovs.forEach((m) => {
      const p = movementAmountInPrimary(m, settings);
      if (m.type === M.MovementType.INCOME) {
        totalIncome += p;
        if (!largestIncome || p > largestIncome.primary) largestIncome = { mov: m, primary: p };
      } else if (m.type === M.MovementType.EXPENSE) {
        totalExpense += p;
        if (m.nature === M.ExpenseNature.NECESSARY) necessaryExpense += p;
        else if (m.nature === M.ExpenseNature.UNNECESSARY) unnecessaryExpense += p;
        else savingsExpense += p;

        if (!largestExpense || p > largestExpense.primary) largestExpense = { mov: m, primary: p };
        byCategory[m.categoryId] = (byCategory[m.categoryId] || 0) + p;

        const bucket = period === M.SummaryPeriod.ANNUAL || period === M.SummaryPeriod.SEMIANNUAL || period === M.SummaryPeriod.QUARTERLY
          ? String(D.monthKeyFromDateKey(m.dateKey))
          : String(m.dateKey);
        byBucket[bucket] = (byBucket[bucket] || 0) + p;
      }
    });

    let prevIncome = 0;
    let prevExpense = 0;
    prevMovs.forEach((m) => {
      const p = movementAmountInPrimary(m, settings);
      if (m.type === M.MovementType.INCOME) prevIncome += p;
      else if (m.type === M.MovementType.EXPENSE) prevExpense += p;
    });

    const netBalance = F.round2(totalIncome - totalExpense);
    const savingsRatePct = totalIncome > 0 ? F.round2(((totalIncome - totalExpense + savingsExpense) / totalIncome) * 100) : 0;
    const incomeDeltaPct = prevIncome > 0 ? F.round2(((totalIncome - prevIncome) / prevIncome) * 100) : null;
    const expenseDeltaPct = prevExpense > 0 ? F.round2(((totalExpense - prevExpense) / prevExpense) * 100) : null;

    const catsById = {};
    (state.categories || []).forEach((c) => { catsById[c.id] = c; });
    const topCategories = Object.keys(byCategory)
      .map((cid) => {
        const c = catsById[cid];
        const amt = F.round2(byCategory[cid]);
        return {
          categoryId: cid,
          name: c ? I.categoryDisplayName(c, lang) : cid,
          colorHex: c ? M.colorFromLong(c.colorHex) : "#64748B",
          iconKey: c ? c.iconKey : "category",
          amount: amt,
          pct: totalExpense > 0 ? F.round2((amt / totalExpense) * 100) : 0
        };
      })
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);

    const bucketEntries = Object.keys(byBucket).map((k) => ({ key: k, amount: F.round2(byBucket[k]) }));
    bucketEntries.sort((a, b) => a.amount - b.amount);
    const bestBucket = bucketEntries.length ? bucketEntries[0] : null;
    const worstBucket = bucketEntries.length ? bucketEntries[bucketEntries.length - 1] : null;

    const formatBucket = (b) => {
      if (!b) return "—";
      if (b.key.length === 6) return D.formatMonthYear(Number(b.key), lang);
      return D.formatDate(Number(b.key), settings.dateFormat);
    };

    const days = D.daysBetweenInclusive(startKey, endKey);
    const avgDailyExpense = F.round2(totalExpense / days);

    const forecast = computeMonthlyForecast(D.monthKeyFromDateKey(startKey), state);
    const projectedClose = period === M.SummaryPeriod.MONTHLY ? forecast.projectedNetEnd : netBalance;

    let insightText = "";
    if (curMovs.length === 0) {
      insightText = localized(
        lang,
        "No hay movimientos registrados en este periodo.",
        "No transactions recorded in this period."
      );
    } else if (totalIncome === 0) {
      insightText = localized(
        lang,
        `Has gastado ${F.formatMoney(totalExpense, settings)} en este periodo (promedio ${F.formatMoney(avgDailyExpense, settings)}/día).`,
        `You spent ${F.formatMoney(totalExpense, settings)} in this period (avg ${F.formatMoney(avgDailyExpense, settings)}/day).`
      );
    } else if (netBalance >= 0) {
      insightText = localized(
        lang,
        `Balance positivo de ${F.formatMoney(netBalance, settings)} con una tasa de ahorro del ${savingsRatePct.toFixed(1)}%. ${expenseDeltaPct !== null ? (expenseDeltaPct <= 0 ? `Tus gastos bajaron ${Math.abs(expenseDeltaPct).toFixed(0)}% vs el periodo anterior.` : `Tus gastos subieron ${expenseDeltaPct.toFixed(0)}% vs el periodo anterior.`) : ""}`,
        `Positive balance of ${F.formatMoney(netBalance, settings)} with a ${savingsRatePct.toFixed(1)}% savings rate. ${expenseDeltaPct !== null ? (expenseDeltaPct <= 0 ? `Spending fell ${Math.abs(expenseDeltaPct).toFixed(0)}% vs prior period.` : `Spending rose ${expenseDeltaPct.toFixed(0)}% vs prior period.`) : ""}`
      );
    } else {
      insightText = localized(
        lang,
        `Déficit de ${F.formatMoney(Math.abs(netBalance), settings)} en este periodo. Revisa tus deseos (${F.formatMoney(unnecessaryExpense, settings)}) para recuperar equilibrio.`,
        `Deficit of ${F.formatMoney(Math.abs(netBalance), settings)} in this period. Review wants (${F.formatMoney(unnecessaryExpense, settings)}) to rebalance.`
      );
    }

    return {
      period,
      startKey,
      endKey,
      periodLabel: D.formatPeriodLabel(period, startKey, endKey, settings.dateFormat, lang),
      movementCount: curMovs.length,
      totalIncome: F.round2(totalIncome),
      totalExpense: F.round2(totalExpense),
      netBalance,
      prevIncome: F.round2(prevIncome),
      prevExpense: F.round2(prevExpense),
      hasPrevData: prevMovs.length > 0,
      incomeDeltaPct,
      expenseDeltaPct,
      savingsRatePct,
      necessaryExpense: F.round2(necessaryExpense),
      unnecessaryExpense: F.round2(unnecessaryExpense),
      savingsExpense: F.round2(savingsExpense),
      topCategories,
      largestIncome,
      largestExpense,
      bestBucketLabel: formatBucket(bestBucket),
      worstBucketLabel: formatBucket(worstBucket),
      avgDailyExpense,
      projectedClose,
      insightText
    };
  }

  // ---------- Health Score (0..100) ----------
  function computeHealthScore(monthKey, state) {
    const settings = state.settings;
    const startKey = D.monthStartKey(monthKey);
    const endKey = D.monthEndKey(monthKey);
    const movs = (state.movements || []).filter((m) => m.dateKey >= startKey && m.dateKey <= endKey);

    let inc = 0;
    let exp = 0;
    let wants = 0;
    let savingsExp = 0;
    const spentByCat = {};

    movs.forEach((m) => {
      const p = movementAmountInPrimary(m, settings);
      if (m.type === M.MovementType.INCOME) inc += p;
      else if (m.type === M.MovementType.EXPENSE) {
        exp += p;
        if (m.nature === M.ExpenseNature.UNNECESSARY) wants += p;
        else if (m.nature === M.ExpenseNature.SAVINGS_INVESTMENT) savingsExp += p;
        spentByCat[m.categoryId] = (spentByCat[m.categoryId] || 0) + p;
      }
    });

    // 1) Savings rate (max 35)
    const savingsRatePct = inc > 0 ? Math.max(-20, ((inc - exp + savingsExp) / inc) * 100) : 0;
    const savingsScore = inc > 0
      ? Math.max(0, Math.min(35, Math.round((Math.min(savingsRatePct, 25) / 25) * 35)))
      : 10;

    // 2) Wants control (max 25, ideal <= 30% of income or <= 35% of expense)
    const wantsShare = inc > 0 ? (wants / inc) * 100 : (exp > 0 ? (wants / exp) * 100 : 0);
    const wantsScore = movs.length === 0
      ? 15
      : Math.max(0, Math.min(25, wantsShare <= 30 ? 25 : Math.round(25 - ((wantsShare - 30) * 0.7))));

    // 3) Budget compliance (max 25)
    const monthBudgets = (state.budgets || []).filter((b) => b.monthKey === monthKey && Number(b.limitAmount) > 0);
    let budgetScore = 18;
    if (monthBudgets.length > 0) {
      let okCount = 0;
      monthBudgets.forEach((b) => {
        const spent = b.categoryId ? (spentByCat[b.categoryId] || 0) : exp;
        if (spent <= Number(b.limitAmount)) okCount += 1;
      });
      budgetScore = Math.round((okCount / monthBudgets.length) * 25);
    }

    // 4) Emergency buffer (max 15): Liquid non-card balance vs average monthly expense
    const balances = computeAccountBalances(state.accounts, state.movements, settings, null, state.debts);
    const liquidNet = balances.summaries
      .filter((s) => !s.isCreditCard)
      .reduce((acc, s) => acc + Math.max(0, s.primaryBalance), 0);
    const refMonthly = Math.max(exp, 200);
    const monthsCovered = liquidNet / refMonthly;
    const emergencyScore = Math.max(0, Math.min(15, Math.round((Math.min(monthsCovered, 3) / 3) * 15)));

    const totalScore = Math.max(0, Math.min(100, savingsScore + wantsScore + budgetScore + emergencyScore));
    const lang = settings.language || "ES";
    let grade = "";
    if (totalScore >= 85) grade = localized(lang, "Excelente", "Excellent");
    else if (totalScore >= 70) grade = localized(lang, "Muy bien", "Very good");
    else if (totalScore >= 50) grade = localized(lang, "Estable", "Fair");
    else grade = localized(lang, "En alerta", "Needs attention");

    return {
      totalScore,
      grade,
      savingsScore,
      wantsScore,
      budgetScore,
      emergencyScore,
      savingsRatePct: F.round2(savingsRatePct),
      wantsSharePct: F.round2(wantsShare),
      monthsCovered: F.round2(monthsCovered)
    };
  }

  // ---------- Rule 50/30/20 & Suggested Limits ----------
  function compute503020(monthKey, state) {
    const settings = state.settings;
    const startKey = D.monthStartKey(monthKey);
    const endKey = D.monthEndKey(monthKey);
    const movs = (state.movements || []).filter((m) => m.dateKey >= startKey && m.dateKey <= endKey);

    let income = 0;
    let necessary = 0;
    let wants = 0;
    let savingsExp = 0;
    let totalExp = 0;

    movs.forEach((m) => {
      const p = movementAmountInPrimary(m, settings);
      if (m.type === M.MovementType.INCOME) income += p;
      else if (m.type === M.MovementType.EXPENSE) {
        totalExp += p;
        if (m.nature === M.ExpenseNature.NECESSARY) necessary += p;
        else if (m.nature === M.ExpenseNature.UNNECESSARY) wants += p;
        else savingsExp += p;
      }
    });

    const netSavings = Math.max(0, (income - totalExp) + savingsExp);
    const base = income > 0 ? income : Math.max(1, totalExp);
    return {
      income: F.round2(income),
      necessary: F.round2(necessary),
      wants: F.round2(wants),
      savings: F.round2(netSavings),
      necessaryPct: F.round2((necessary / base) * 100),
      wantsPct: F.round2((wants / base) * 100),
      savingsPct: F.round2((netSavings / base) * 100),
      targetNecessary: F.round2(base * 0.50),
      targetWants: F.round2(base * 0.30),
      targetSavings: F.round2(base * 0.20)
    };
  }

  function suggest503020CategoryLimits(monthlyIncome, state) {
    const inc = Number(monthlyIncome) || 0;
    if (inc <= 0) return [];
    const expCats = (state.categories || []).filter((c) => c.type === M.MovementType.EXPENSE);
    const lang = state.settings.language || "ES";

    const needCats = expCats.filter((c) => c.defaultNature === M.ExpenseNature.NECESSARY);
    const wantCats = expCats.filter((c) => c.defaultNature === M.ExpenseNature.UNNECESSARY);
    const savCats = expCats.filter((c) => c.defaultNature === M.ExpenseNature.SAVINGS_INVESTMENT);

    // Weighted shares within each group
    const weightFor = (id) => {
      if (id === "cat_exp_housing") return 3.0;
      if (id === "cat_exp_food") return 2.4;
      if (id === "cat_exp_utilities") return 1.3;
      if (id === "cat_exp_transport") return 1.2;
      if (id === "cat_exp_leisure") return 1.8;
      if (id === "cat_exp_savings") return 2.5;
      return 1.0;
    };

    const assignGroup = (list, pool) => {
      const totalW = list.reduce((acc, c) => acc + weightFor(c.id), 0) || 1;
      return list.map((c) => ({
        categoryId: c.id,
        name: I.categoryDisplayName(c, lang),
        nature: c.defaultNature,
        colorHex: M.colorFromLong(c.colorHex),
        suggestedLimit: F.round2((pool * weightFor(c.id)) / totalW)
      }));
    };

    return [
      ...assignGroup(needCats, inc * 0.50),
      ...assignGroup(wantCats, inc * 0.30),
      ...assignGroup(savCats, inc * 0.20)
    ];
  }

  // ---------- Goals & Debt Payoff Planner ----------
  function computeGoalPlan(goal, settings) {
    const curMonth = D.currentMonthKey();
    const target = Math.max(0, Number(goal.targetAmount) || 0);
    const current = Math.max(0, Number(goal.currentAmount) || 0);
    const remaining = F.round2(Math.max(0, target - current));
    const progressPct = target > 0 ? Math.min(100, F.round2((current / target) * 100)) : 0;

    let monthsLeft = 6;
    if (goal.deadlineDateKey) {
      const targetMk = D.monthKeyFromDateKey(goal.deadlineDateKey);
      const y1 = Math.floor(curMonth / 100), m1 = curMonth % 100;
      const y2 = Math.floor(targetMk / 100), m2 = targetMk % 100;
      monthsLeft = Math.max(1, (y2 - y1) * 12 + (m2 - m1) + 1);
    }
    const monthlyRequired = remaining > 0 ? F.round2(remaining / monthsLeft) : 0;
    const weeklyRequired = remaining > 0 ? F.round2(monthlyRequired / 4.33) : 0;

    return {
      target,
      current,
      remaining,
      progressPct,
      monthsLeft,
      monthlyRequired,
      weeklyRequired,
      isCompleted: target > 0 && current >= target
    };
  }

  function computeAverageMonthlyExpense(movements, settings) {
    const expenses = (movements || []).filter((m) => m.type === M.MovementType.EXPENSE);
    if (expenses.length === 0) return 0;
    const byMonth = {};
    expenses.forEach((m) => {
      const mk = D.monthKeyFromDateKey(m.dateKey);
      byMonth[mk] = (byMonth[mk] || 0) + movementAmountInPrimary(m, settings);
    });
    const vals = Object.values(byMonth);
    return vals.length ? F.round2(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  }

  // Exact match to FinanceCalculator.kt computeDebtPayoffPlan (monthlyBudgetPrimary)
  function computeDebtPayoffPlan(debts, monthlyBudgetPrimary, method, settings, startDateKeyOverride) {
    const startDateKey = startDateKeyOverride || D.todayKey();
    const s = settings || M.defaultSettings();
    const activeNodes = (debts || [])
      .filter((d) => d.kind === M.DebtKind.OWED_BY_ME && Number(d.remainingAmount) > 0.005)
      .map((d) => {
        const remOrig = F.round2(Math.max(0, Number(d.remainingAmount) || 0));
        const remPrimary = amountInPrimary(remOrig, d.currencyCode, s);
        const rate = Number(d.annualInterestRate) > 0 && Number.isFinite(Number(d.annualInterestRate)) ? Number(d.annualInterestRate) : 0;
        const minRaw = Number(d.minimumMonthlyPayment) > 0 && Number.isFinite(Number(d.minimumMonthlyPayment))
          ? Math.min(remPrimary, amountInPrimary(Number(d.minimumMonthlyPayment), d.currencyCode, s))
          : 0;
        return {
          debt: d,
          remainingOriginal: remOrig,
          remainingPrimary: remPrimary,
          annualRate: rate,
          minPaymentPrimary: minRaw
        };
      });

    const sorted = activeNodes.slice().sort((a, b) => {
      if (method === M.DebtPayoffMethod.AVALANCHE) {
        if (b.annualRate !== a.annualRate) return b.annualRate - a.annualRate;
        if (a.remainingPrimary !== b.remainingPrimary) return a.remainingPrimary - b.remainingPrimary;
        return (a.debt.dueDateKey || 0) - (b.debt.dueDateKey || 0);
      }
      if (a.remainingPrimary !== b.remainingPrimary) return a.remainingPrimary - b.remainingPrimary;
      if (b.annualRate !== a.annualRate) return b.annualRate - a.annualRate;
      return (a.debt.dueDateKey || 0) - (b.debt.dueDateKey || 0);
    });

    const totalDebtPrimary = F.round2(sorted.reduce((acc, x) => acc + x.remainingPrimary, 0));
    const cleanBudget = F.round2(Math.max(0, Number(monthlyBudgetPrimary) || 0));

    if (sorted.length === 0) {
      return {
        method,
        monthlyBudgetPrimary: cleanBudget,
        totalDebtPrimary: 0,
        minimumRequiredPrimary: 0,
        isBudgetSufficient: true,
        items: [],
        totalMonths: 0,
        debtFreeDateKey: startDateKey,
        totalInterestPrimary: 0,
        schedule: []
      };
    }

    const sumMinPayments = F.round2(sorted.reduce((acc, x) => acc + x.minPaymentPrimary, 0));
    const firstMonthInterest = sorted.reduce((acc, x) => acc + (x.remainingPrimary * ((x.annualRate / 100) / 12)), 0);
    const minRequired = F.round2(Math.max(sumMinPayments, firstMonthInterest > 0.005 ? firstMonthInterest + 1.0 : 0.01));

    if (cleanBudget <= 0.005 || cleanBudget + 0.005 < sumMinPayments || cleanBudget <= firstMonthInterest + 0.0001) {
      const items = sorted.map((node, idx) => {
        const minAllocPrim = F.round2(
          (idx === 0 && node.minPaymentPrimary === 0) ? Math.min(cleanBudget, node.remainingPrimary) : Math.min(node.minPaymentPrimary, cleanBudget)
        );
        const minAllocOrig = convertAmount(minAllocPrim, s.currencyCode, F.effectiveCurrencyCode(node.debt.currencyCode, s), s);
        return {
          debt: node.debt,
          orderIndex: idx + 1,
          remainingOriginal: node.remainingOriginal,
          remainingPrimary: node.remainingPrimary,
          annualInterestRate: node.annualRate,
          firstMonthPaymentPrimary: minAllocPrim,
          firstMonthPaymentOriginal: minAllocOrig,
          payoffMonths: 0,
          estimatedPayoffDateKey: null,
          totalInterestPrimary: 0
        };
      });
      return {
        method,
        monthlyBudgetPrimary: cleanBudget,
        totalDebtPrimary,
        minimumRequiredPrimary: minRequired,
        isBudgetSufficient: false,
        items,
        totalMonths: 0,
        debtFreeDateKey: null,
        totalInterestPrimary: 0,
        schedule: []
      };
    }

    const n = sorted.length;
    const balances = sorted.map((x) => x.remainingPrimary);
    const accruedInterest = new Array(n).fill(0);
    const firstMonthPaid = new Array(n).fill(0);
    const payoffMonth = new Array(n).fill(0);
    const schedule = [];
    const maxMonths = 600;

    for (let month = 1; month <= maxMonths; month++) {
      if (balances.every((b) => b <= 0.005)) break;

      let monthInterestTotal = 0;
      for (let i = 0; i < n; i++) {
        if (balances[i] > 0.005) {
          const monthlyRate = (sorted[i].annualRate / 100) / 12;
          if (monthlyRate > 0) {
            const interest = balances[i] * monthlyRate;
            balances[i] += interest;
            accruedInterest[i] += interest;
            monthInterestTotal += interest;
          }
        }
      }

      let budgetLeft = cleanBudget;
      const paidThisMonth = new Array(n).fill(0);

      for (let i = 0; i < n; i++) {
        if (balances[i] > 0.005 && budgetLeft > 0.0001 && sorted[i].minPaymentPrimary > 0) {
          const reqMin = Math.min(balances[i], sorted[i].minPaymentPrimary);
          const payMin = Math.min(reqMin, budgetLeft);
          balances[i] -= payMin;
          budgetLeft -= payMin;
          paidThisMonth[i] += payMin;
        }
      }

      for (let i = 0; i < n; i++) {
        if (balances[i] > 0.005 && budgetLeft > 0.0001) {
          const extra = Math.min(balances[i], budgetLeft);
          balances[i] -= extra;
          budgetLeft -= extra;
          paidThisMonth[i] += extra;
        }
      }

      if (month === 1) {
        for (let i = 0; i < n; i++) firstMonthPaid[i] = F.round2(paidThisMonth[i]);
      }

      const paidOffNames = [];
      for (let i = 0; i < n; i++) {
        if (payoffMonth[i] === 0 && balances[i] <= 0.005) {
          payoffMonth[i] = month;
          paidOffNames.push(sorted[i].debt.personName || sorted[i].debt.title || "");
        }
      }

      const totalPaidMonth = F.round2(paidThisMonth.reduce((a, b) => a + b, 0));
      const interestRounded = F.round2(monthInterestTotal);
      const principalRounded = F.round2(Math.max(0, totalPaidMonth - interestRounded));
      const remainingRounded = F.round2(balances.reduce((a, b) => a + Math.max(0, b), 0));
      if (month <= 60 || paidOffNames.length > 0 || remainingRounded <= 0.005) {
        schedule.push({
          monthNumber: month,
          dateKey: D.addMonths(startDateKey, month),
          totalPaymentPrimary: totalPaidMonth,
          principalPaidPrimary: principalRounded,
          interestPaidPrimary: interestRounded,
          remainingDebtPrimary: remainingRounded,
          paidOffInMonthNames: paidOffNames
        });
      }
    }

    const allPaid = payoffMonth.every((m) => m > 0);
    const totalMonths = allPaid ? Math.max(...payoffMonth) : 0;
    const debtFreeDateKey = (allPaid && totalMonths > 0) ? D.addMonths(startDateKey, totalMonths) : null;
    const totalInterestPrimary = F.round2(accruedInterest.reduce((a, b) => a + b, 0));

    const items = sorted.map((node, i) => {
      const m = payoffMonth[i];
      const firstPrim = firstMonthPaid[i];
      const firstOrig = convertAmount(firstPrim, s.currencyCode, F.effectiveCurrencyCode(node.debt.currencyCode, s), s);
      return {
        debt: node.debt,
        orderIndex: i + 1,
        remainingOriginal: node.remainingOriginal,
        remainingPrimary: node.remainingPrimary,
        annualInterestRate: node.annualRate,
        firstMonthPaymentPrimary: firstPrim,
        firstMonthPaymentOriginal: firstOrig,
        payoffMonths: m,
        estimatedPayoffDateKey: m > 0 ? D.addMonths(startDateKey, m) : null,
        totalInterestPrimary: F.round2(accruedInterest[i])
      };
    });

    return {
      method,
      monthlyBudgetPrimary: cleanBudget,
      totalDebtPrimary,
      minimumRequiredPrimary: minRequired,
      isBudgetSufficient: true,
      items,
      totalMonths,
      debtFreeDateKey,
      totalInterestPrimary,
      schedule
    };
  }

  // ---------- Streaks & 15 Achievements ----------
  function uniqueDateKeys(movements) {
    const set = new Set();
    (movements || []).forEach((m) => set.add(m.dateKey));
    return Array.from(set).sort((a, b) => a - b);
  }

  function computeStreakDays(movements, todayKey) {
    const tKey = todayKey || D.todayKey();
    const set = new Set((movements || []).map((m) => m.dateKey));
    if (set.size === 0) return 0;
    let cursor = set.has(tKey) ? tKey : D.addDays(tKey, -1);
    if (!set.has(cursor)) return 0;
    let count = 0;
    while (set.has(cursor)) {
      count += 1;
      cursor = D.addDays(cursor, -1);
    }
    return count;
  }

  function computeLongestStreakDays(movements) {
    const dates = uniqueDateKeys(movements);
    if (dates.length === 0) return 0;
    let best = 1;
    let cur = 1;
    for (let i = 1; i < dates.length; i++) {
      if (D.addDays(dates[i - 1], 1) === dates[i]) {
        cur += 1;
        if (cur > best) best = cur;
      } else {
        cur = 1;
      }
    }
    return best;
  }

  function computeZeroImpulseStreakDays(movements, todayKey) {
    const tKey = todayKey || D.todayKey();
    const allDates = uniqueDateKeys(movements);
    if (allDates.length === 0) return 0;
    const firstKey = allDates[0];
    const wantDays = new Set();
    (movements || []).forEach((m) => {
      if (m.type === M.MovementType.EXPENSE && m.nature === M.ExpenseNature.UNNECESSARY) {
        wantDays.add(m.dateKey);
      }
    });
    let streak = 0;
    let cursor = tKey;
    while (cursor >= firstKey && streak < 365) {
      if (wantDays.has(cursor)) break;
      streak += 1;
      cursor = D.addDays(cursor, -1);
    }
    return streak;
  }

  function computeRecentStreakDaysMask(movements, todayKey, daysCount) {
    const tKey = todayKey || D.todayKey();
    const count = daysCount || 7;
    const set = new Set((movements || []).map((m) => m.dateKey));
    const arr = [];
    for (let i = count - 1; i >= 0; i--) {
      const dk = D.addDays(tKey, -i);
      arr.push({ dateKey: dk, active: set.has(dk) });
    }
    return arr;
  }

  function nextStreakMilestone(streakDays) {
    for (let i = 0; i < STREAK_MILESTONES.length; i++) {
      if (streakDays < STREAK_MILESTONES[i]) return STREAK_MILESTONES[i];
    }
    return 365;
  }

  function evaluateAchievements(state) {
    const lang = (state.settings && state.settings.language) || "ES";
    const movs = state.movements || [];
    const streak = computeStreakDays(movs);
    const longest = computeLongestStreakDays(movs);
    const zeroImpulse = computeZeroImpulseStreakDays(movs);
    const curMonth = D.currentMonthKey();
    const health = computeHealthScore(curMonth, state);
    const goals = state.goals || [];
    const budgets = state.budgets || [];
    const debts = state.debts || [];
    const curSet = new Set(movs.map((m) => F.effectiveCurrencyCode(m.currencyCode, state.settings)));

    const list = [
      { id: "ach_first", icon: "star", title: localized(lang, "Primer paso", "First step"), desc: localized(lang, "Registra tu primer movimiento", "Log your first transaction"), unlocked: movs.length >= 1, progress: Math.min(1, movs.length), target: 1 },
      { id: "ach_s3", icon: "fire", title: localized(lang, "Racha de 3 días", "3-day streak"), desc: localized(lang, "3 días seguidos registrando", "3 consecutive active days"), unlocked: longest >= 3, progress: Math.min(3, longest), target: 3 },
      { id: "ach_s7", icon: "fire", title: localized(lang, "Semana imparable", "7-day streak"), desc: localized(lang, "7 días seguidos de control", "7 consecutive days logged"), unlocked: longest >= 7, progress: Math.min(7, longest), target: 7 },
      { id: "ach_s14", icon: "fire", title: localized(lang, "Dos semanas constantes", "14-day streak"), desc: localized(lang, "14 días manteniendo tu racha", "14 consecutive active days"), unlocked: longest >= 14, progress: Math.min(14, longest), target: 14 },
      { id: "ach_s30", icon: "trophy", title: localized(lang, "Maestro del mes (30d)", "Monthly master (30d)"), desc: localized(lang, "30 días seguidos registrando", "30-day unbroken streak"), unlocked: longest >= 30, progress: Math.min(30, longest), target: 30 },
      { id: "ach_s60", icon: "trophy", title: localized(lang, "Hábito de hierro (60d)", "Iron habit (60d)"), desc: localized(lang, "60 días seguidos de disciplina", "60-day unbroken streak"), unlocked: longest >= 60, progress: Math.min(60, longest), target: 60 },
      { id: "ach_s90", icon: "trophy", title: localized(lang, "Leyenda FinanZen (90d)", "FinanZen Legend (90d)"), desc: localized(lang, "90 días continuos sin fallar", "90 consecutive days active"), unlocked: longest >= 90, progress: Math.min(90, longest), target: 90 },
      { id: "ach_zero7", icon: "shield", title: localized(lang, "7 días sin impulsos", "7 impulse-free days"), desc: localized(lang, "7 días sin gastos etiquetados como Deseo", "7 days with zero 'Want' spending"), unlocked: zeroImpulse >= 7, progress: Math.min(7, zeroImpulse), target: 7 },
      { id: "ach_budget", icon: "pie", title: localized(lang, "Presupuesto activo", "Budget builder"), desc: localized(lang, "Define al menos un presupuesto mensual", "Create at least one monthly budget"), unlocked: budgets.length >= 1, progress: Math.min(1, budgets.length), target: 1 },
      { id: "ach_goal", icon: "savings", title: localized(lang, "Soñador con plan", "Goal planner"), desc: localized(lang, "Crea una meta de ahorro", "Create a savings goal"), unlocked: goals.length >= 1, progress: Math.min(1, goals.length), target: 1 },
      { id: "ach_goal_done", icon: "check_circle", title: localized(lang, "Meta cumplida", "Goal crushed"), desc: localized(lang, "Alcanza el 100% de una meta", "Complete a savings goal"), unlocked: goals.some((g) => Number(g.currentAmount) >= Number(g.targetAmount) && Number(g.targetAmount) > 0), progress: goals.some((g) => Number(g.currentAmount) >= Number(g.targetAmount) && Number(g.targetAmount) > 0) ? 1 : 0, target: 1 },
      { id: "ach_debt_free", icon: "payments", title: localized(lang, "Deuda liquidada", "Debt slayer"), desc: localized(lang, "Liquida por completo una deuda", "Fully settle a debt"), unlocked: debts.some((d) => d.isSettled), progress: debts.some((d) => d.isSettled) ? 1 : 0, target: 1 },
      { id: "ach_50movs", icon: "list", title: localized(lang, "50 registros", "50 entries"), desc: localized(lang, "Alcanza 50 movimientos registrados", "Reach 50 recorded transactions"), unlocked: movs.length >= 50, progress: Math.min(50, movs.length), target: 50 },
      { id: "ach_health80", icon: "heart", title: localized(lang, "Salud Zen 80+", "Zen Health 80+"), desc: localized(lang, "Puntaje de salud financiera >= 80", "Financial health score >= 80"), unlocked: health.totalScore >= 80, progress: Math.min(80, health.totalScore), target: 80 },
      { id: "ach_multicur", icon: "fx", title: localized(lang, "Multidivisa", "Multi-currency"), desc: localized(lang, "Opera con 2 o más divisas", "Track activity in 2+ currencies"), unlocked: curSet.size >= 2, progress: Math.min(2, curSet.size), target: 2 }
    ];

    return {
      streak,
      longest,
      zeroImpulse,
      nextMilestone: nextStreakMilestone(streak),
      unlockedCount: list.filter((a) => a.unlocked).length,
      totalCount: list.length,
      list
    };
  }

  // ---------- Smart Tips & Educational Tips ----------
  function generateSmartTips(state) {
    const settings = state.settings;
    const lang = settings.language || "ES";
    const todayKey = D.todayKey();
    const curMonth = D.currentMonthKey();
    const dismissed = (settings.dismissedTipsDateKey === todayKey) ? (settings.dismissedTipIds || []) : [];

    const forecast = computeMonthlyForecast(curMonth, state);
    const ratio = compute503020(curMonth, state);
    const health = computeHealthScore(curMonth, state);
    const balances = computeAccountBalances(state.accounts, state.movements, settings, null, state.debts);
    const debts = (state.debts || []).filter((d) => d.kind === M.DebtKind.OWED_BY_ME && !d.isSettled);
    const goals = state.goals || [];

    const tips = [];
    if (forecast.projectedNetEnd < 0) {
      tips.push({
        id: "tip_deficit",
        kind: "SMART",
        severity: "ALERT",
        title: localized(lang, "Alerta de déficit proyectado", "Projected deficit alert"),
        body: localized(lang, `Al ritmo actual (${F.formatMoney(forecast.variableDailyPace, settings)}/día), cerrarías el mes en ${F.formatMoney(forecast.projectedNetEnd, settings)}.`, `At your current pace (${F.formatMoney(forecast.variableDailyPace, settings)}/day), you may finish the month at ${F.formatMoney(forecast.projectedNetEnd, settings)}.`)
      });
    }
    if (ratio.wantsPct > 32 && ratio.income > 0) {
      tips.push({
        id: "tip_wants",
        kind: "SMART",
        severity: "WARN",
        title: localized(lang, "Deseos por encima del 30%", "Wants above 30%"),
        body: localized(lang, `Tus gastos de Deseo representan el ${ratio.wantsPct.toFixed(0)}% de tus ingresos. Reducir 10% liberaría ${F.formatMoney(ratio.wants * 0.1, settings)} este mes.`, `Wants are ${ratio.wantsPct.toFixed(0)}% of income. Cutting 10% frees ${F.formatMoney(ratio.wants * 0.1, settings)} this month.`)
      });
    }
    if (balances.totalCardDebt > 0) {
      tips.push({
        id: "tip_card_debt",
        kind: "SMART",
        severity: "WARN",
        title: localized(lang, "Saldo utilizado en tarjetas de crédito", "Active credit card balance"),
        body: localized(lang, `Tienes ${F.formatMoney(balances.totalCardDebt, settings)} en deuda de tarjetas. Programa un abono antes de la fecha límite para evitar intereses.`, `You have ${F.formatMoney(balances.totalCardDebt, settings)} on credit cards. Schedule a payment before your due date.`)
      });
    }
    if (health.monthsCovered < 1.5 && forecast.actualExpense > 0) {
      tips.push({
        id: "tip_emergency",
        kind: "SMART",
        severity: "INFO",
        title: localized(lang, "Refuerza tu fondo de emergencia", "Strengthen your emergency fund"),
        body: localized(lang, `Tu colchón líquido cubre ${health.monthsCovered.toFixed(1)} meses de gastos. Meta recomendada: 3 a 6 meses.`, `Your liquid buffer covers ${health.monthsCovered.toFixed(1)} months of spending. Target: 3–6 months.`)
      });
    }
    if (debts.length > 0) {
      tips.push({
        id: "tip_avalanche",
        kind: "SMART",
        severity: "INFO",
        title: localized(lang, "Acelera tus deudas con Avalancha", "Accelerate debt payoff with Avalanche"),
        body: localized(lang, `Tienes ${debts.length} deudas activas. Simula pagos extra en la pestaña Deudas para ver cuántos intereses ahorras.`, `You have ${debts.length} active debts. Simulate extra payments in Debts to see interest saved.`)
      });
    }
    if (goals.length === 0) {
      tips.push({
        id: "tip_first_goal",
        kind: "SMART",
        severity: "GOOD",
        title: localized(lang, "Crea una meta de ahorro con fecha", "Set a dated savings goal"),
        body: localized(lang, "Poner nombre y fecha a tus ahorros multiplica la constancia. FinanZen calcula cuánto apartar cada semana.", "Naming your savings with a target date builds consistency. FinanZen calculates your weekly target.")
      });
    }
    if (ratio.savingsPct >= 20 && ratio.income > 0) {
      tips.push({
        id: "tip_great_savings",
        kind: "SMART",
        severity: "GOOD",
        title: localized(lang, "¡Superaste el 20% de ahorro!", "Above 20% savings rate!"),
        body: localized(lang, `Llevas ${ratio.savingsPct.toFixed(1)}% de tasa de ahorro este mes. Considera abonar un extra a metas o inversión.`, `You're saving ${ratio.savingsPct.toFixed(1)}% this month. Consider allocating extra toward goals or investments.`)
      });
    }

    const edu = [
      { id: "edu_1", title: localized(lang, "Regla 50 / 30 / 20", "50 / 30 / 20 Rule"), body: localized(lang, "50% necesidades esenciales, 30% deseos y estilo de vida, 20% ahorro, inversión o amortización de deudas.", "50% essential needs, 30% lifestyle wants, 20% savings, investing, or debt payoff.") },
      { id: "edu_2", title: localized(lang, "Págate a ti primero", "Pay yourself first"), body: localized(lang, "Aparta tu ahorro el mismo día que cobras mediante una transferencia hacia tu cuenta de Ahorros.", "Transfer savings on payday into your Savings account before discretionary spending.") },
      { id: "edu_3", title: localized(lang, "Regla de las 48 horas", "48-hour impulse rule"), body: localized(lang, "Antes de una compra no esencial, espera 48 horas. Más de la mitad de los impulsos desaparecen.", "Wait 48 hours before non-essential purchases. Most impulse urges pass.") },
      { id: "edu_4", title: localized(lang, "Avalancha vs Bola de Nieve", "Avalanche vs Snowball"), body: localized(lang, "Avalancha prioriza la tasa de interés más alta (ahorra dinero); Bola de nieve elimina primero el saldo más pequeño (gana impulso).", "Avalanche targets highest APR (saves most money); Snowball clears smallest balance first (quick wins).") },
      { id: "edu_5", title: localized(lang, "Gastos hormiga bajo control", "Watch micro-expenses"), body: localized(lang, "Cafés, entregas y suscripciones pequeñas pueden sumar 10–15% del presupuesto mensual sin notarlo.", "Daily small treats and unused subscriptions quietly eat 10–15% of monthly budgets.") },
      { id: "edu_6", title: localized(lang, "Fondo de emergencia líquido", "Liquid emergency buffer"), body: localized(lang, "Mantén 3 a 6 meses de gastos esenciales en cuentas de acceso inmediato, separado del gasto diario.", "Keep 3–6 months of core living costs in liquid accounts separate from daily checking.") },
      { id: "edu_7", title: localized(lang, "Protege tu tipo de cambio histórico", "Lock historical FX rates"), body: localized(lang, "En economías multidivisa, fija la tasa del día en cada operación para que tus reportes históricos nunca se distorsionen.", "In multi-currency budgets, keep per-transaction historical rates so past reports never drift.") }
    ].map((e) => ({ id: e.id, kind: "EDU", severity: "EDU", title: e.title, body: e.body }));

    const activeSmart = tips.filter((t) => !dismissed.includes(t.id));
    const activeEdu = edu.filter((t) => !dismissed.includes(t.id));
    const tipOfDayPool = activeSmart.length ? activeSmart : (activeEdu.length ? activeEdu : edu);
    const tipOfDay = tipOfDayPool[todayKey % tipOfDayPool.length];

    return {
      smartTips: activeSmart,
      eduTips: activeEdu,
      dismissedCount: dismissed.length,
      tipOfDay
    };
  }

  function generateBannerAlerts(state) {
    const settings = state.settings || M.defaultSettings();
    const lang = settings.language || "ES";
    const todayKey = D.todayKey();
    const curMonth = D.currentMonthKey();
    const dismissed = (settings.dismissedTipsDateKey === todayKey) ? (settings.dismissedTipIds || []) : [];
    const alerts = [];

    // 1) Overdue or near-due debts (within 3 days)
    const soonLimit = D.addDays(todayKey, 3);
    (state.debts || []).forEach((d) => {
      if (d.isSettled || Number(d.remainingAmount) <= 0.005) return;
      const who = d.personName || d.title || "Deuda";
      if (d.dueDateKey < todayKey) {
        alerts.push({
          id: `banner_debt_over_${d.id}`,
          priority: "HIGH",
          title: localized(lang, `Deuda vencida: ${who}`, `Overdue debt: ${who}`),
          body: localized(lang, `Restante: ${F.formatMoneyInCurrency(d.remainingAmount, d.currencyCode, settings)} (vencía ${D.formatDate(d.dueDateKey, settings.dateFormat)}).`, `Remaining: ${F.formatMoneyInCurrency(d.remainingAmount, d.currencyCode, settings)} (due ${D.formatDate(d.dueDateKey, settings.dateFormat)}).`)
        });
      } else if (d.dueDateKey <= soonLimit) {
        alerts.push({
          id: `banner_debt_soon_${d.id}`,
          priority: "MEDIUM",
          title: localized(lang, `Vence pronto: ${who}`, `Due soon: ${who}`),
          body: localized(lang, `Fecha límite ${D.formatDate(d.dueDateKey, settings.dateFormat)} · ${F.formatMoneyInCurrency(d.remainingAmount, d.currencyCode, settings)}.`, `Due ${D.formatDate(d.dueDateKey, settings.dateFormat)} · ${F.formatMoneyInCurrency(d.remainingAmount, d.currencyCode, settings)}.`)
        });
      }
    });

    // 2) Over-limit or near-threshold budgets in current month
    const mStart = D.monthStartKey(curMonth), mEnd = D.monthEndKey(curMonth);
    const spentMap = {};
    let totalSpent = 0;
    (state.movements || []).forEach((m) => {
      if (m.type === M.MovementType.EXPENSE && m.dateKey >= mStart && m.dateKey <= mEnd) {
        const p = movementAmountInPrimary(m, settings);
        totalSpent += p;
        spentMap[m.categoryId] = (spentMap[m.categoryId] || 0) + p;
      }
    });
    const catsById = {}; (state.categories || []).forEach((c) => { catsById[c.id] = c; });
    (state.budgets || []).filter((b) => b.monthKey === curMonth && Number(b.limitAmount) > 0).forEach((b) => {
      const spent = b.categoryId ? (spentMap[b.categoryId] || 0) : totalSpent;
      const pct = (spent / Number(b.limitAmount)) * 100;
      const thr = b.alertThresholdPercent || settings.budgetAlertThresholdPct || 80;
      const label = b.categoryId ? (catsById[b.categoryId] ? I.categoryDisplayName(catsById[b.categoryId], lang) : b.categoryId) : (lang === "EN" ? "Global budget" : "Presupuesto global");
      if (pct >= 100) {
        alerts.push({
          id: `banner_b_over_${b.id}`,
          priority: "HIGH",
          title: localized(lang, `Límite superado: ${label}`, `Over limit: ${label}`),
          body: localized(lang, `Llevas ${F.formatMoney(spent, settings)} de ${F.formatMoney(b.limitAmount, settings)} (${pct.toFixed(0)}%).`, `Spent ${F.formatMoney(spent, settings)} of ${F.formatMoney(b.limitAmount, settings)} (${pct.toFixed(0)}%).`)
        });
      } else if (pct >= thr) {
        alerts.push({
          id: `banner_b_warn_${b.id}`,
          priority: "MEDIUM",
          title: localized(lang, `Cerca del tope: ${label}`, `Near limit: ${label}`),
          body: localized(lang, `${pct.toFixed(0)}% usado (${F.formatMoney(spent, settings)} de ${F.formatMoney(b.limitAmount, settings)}).`, `${pct.toFixed(0)}% used (${F.formatMoney(spent, settings)} of ${F.formatMoney(b.limitAmount, settings)}).`)
        });
      }
    });

    // 3) Projected deficit
    const avail = computeMonthlyAvailability(curMonth, state);
    if (avail.isDeficit && (avail.expense > 0 || avail.pendingRecurringExpense > 0)) {
      alerts.push({
        id: "banner_deficit",
        priority: "HIGH",
        title: localized(lang, "Déficit proyectado este mes", "Projected monthly deficit"),
        body: localized(lang, `Disponible ajustado: ${F.formatMoney(avail.availableThisMonth, settings)}.`, `Adjusted available: ${F.formatMoney(avail.availableThisMonth, settings)}.`)
      });
    }

    return alerts.filter((a) => !dismissed.includes(a.id)).slice(0, 4);
  }

  function buildAiFinancialContext(state) {
    const settings = state.settings;
    const curMonth = D.currentMonthKey();
    const sum = computePeriodSummary(M.SummaryPeriod.MONTHLY, D.todayKey(), state);
    const health = computeHealthScore(curMonth, state);
    const ratio = compute503020(curMonth, state);
    const forecast = computeMonthlyForecast(curMonth, state);
    const bal = computeAccountBalances(state.accounts, state.movements, settings, null, state.debts);

    return [
      `Currency: ${settings.currencyCode} (${settings.currencySymbol})`,
      `NetWorth: ${F.formatMoney(bal.totalNetWorth, settings, true)} | CardDebt: ${F.formatMoney(bal.totalCardDebt, settings, true)}`,
      `Month(${sum.periodLabel}): Income=${F.formatMoney(sum.totalIncome, settings, true)}, Expense=${F.formatMoney(sum.totalExpense, settings, true)}, Net=${F.formatMoney(sum.netBalance, settings, true)}`,
      `50/30/20: Needs=${ratio.necessaryPct.toFixed(1)}%, Wants=${ratio.wantsPct.toFixed(1)}%, Savings=${ratio.savingsPct.toFixed(1)}%`,
      `HealthScore: ${health.totalScore}/100 (${health.grade})`,
      `Forecast end-of-month net: ${F.formatMoney(forecast.projectedNetEnd, settings, true)}`,
      `Top categories: ${sum.topCategories.map((c) => `${c.name}:${F.formatMoney(c.amount, settings, true)}`).join(", ") || "None"}`,
      `Goals: ${(state.goals || []).length}, Debts(owed): ${(state.debts || []).filter((d) => d.kind === M.DebtKind.OWED_BY_ME && !d.isSettled).length}`
    ].join("\n");
  }

  function localSmartAiReply(promptText, state) {
    const lang = state.settings.language || "ES";
    const s = state.settings;
    const curMonth = D.currentMonthKey();
    const sum = computePeriodSummary(M.SummaryPeriod.MONTHLY, D.todayKey(), state);
    const health = computeHealthScore(curMonth, state);
    const ratio = compute503020(curMonth, state);
    const forecast = computeMonthlyForecast(curMonth, state);
    const bal = computeAccountBalances(state.accounts, state.movements, s, null, state.debts);

    if (lang === "EN") {
      return [
        `📊 Financial snapshot (${sum.periodLabel}):`,
        `• Net worth: ${F.formatMoney(bal.totalNetWorth, s)} | Month net: ${F.formatMoney(sum.netBalance, s)}`,
        `• Health score: ${health.totalScore}/100 (${health.grade}) · 50/30/20 split: ${ratio.necessaryPct.toFixed(0)}% / ${ratio.wantsPct.toFixed(0)}% / ${ratio.savingsPct.toFixed(0)}%`,
        sum.topCategories[0] ? `• Top expense category: ${sum.topCategories[0].name} (${F.formatMoney(sum.topCategories[0].amount, s)}).` : "• No expense categories logged this month yet.",
        `• End-of-month projection: ${F.formatMoney(forecast.projectedNetEnd, s)} (pace ${F.formatMoney(forecast.variableDailyPace, s)}/day).`,
        promptText ? `\n💡 Regarding "${promptText}": focus on keeping Wants below 30% (${F.formatMoney(ratio.targetWants, s)}) and routing surplus to your highest-priority goal or debt.` : ""
      ].join("\n");
    }

    return [
      `📊 Diagnóstico financiero local (${sum.periodLabel}):`,
      `• Patrimonio neto: ${F.formatMoney(bal.totalNetWorth, s)} · Balance del mes: ${F.formatMoney(sum.netBalance, s)}`,
      `• Salud financiera: ${health.totalScore}/100 (${health.grade}) · Regla 50/30/20 actual: ${ratio.necessaryPct.toFixed(0)}% / ${ratio.wantsPct.toFixed(0)}% / ${ratio.savingsPct.toFixed(0)}%`,
      sum.topCategories[0] ? `• Mayor categoría de gasto: ${sum.topCategories[0].name} (${F.formatMoney(sum.topCategories[0].amount, s)}).` : "• Aún no registras gastos este mes.",
      `• Proyección fin de mes: ${F.formatMoney(forecast.projectedNetEnd, s)} (ritmo variable ${F.formatMoney(forecast.variableDailyPace, s)}/día).`,
      promptText ? `\n💡 Sobre "${promptText}": mantén tus Deseos bajo ${F.formatMoney(ratio.targetWants, s)} (30%) y prioriza metas o deudas con mayor interés.` : ""
    ].join("\n");
  }

  // ---------- 15 ChartDataSets + Quick 30d Bar Chart ----------
  function buildQuick30DaysChart(state) {
    const todayKey = D.todayKey();
    const settings = state.settings;
    const days = [];
    const expByDay = {};
    const incByDay = {};
    const startKey = D.addDays(todayKey, -29);
    (state.movements || []).forEach((m) => {
      if (m.dateKey < startKey || m.dateKey > todayKey) return;
      const p = movementAmountInPrimary(m, settings);
      if (m.type === M.MovementType.EXPENSE) expByDay[m.dateKey] = (expByDay[m.dateKey] || 0) + p;
      else if (m.type === M.MovementType.INCOME) incByDay[m.dateKey] = (incByDay[m.dateKey] || 0) + p;
    });
    for (let i = 29; i >= 0; i--) {
      const dk = D.addDays(todayKey, -i);
      days.push({
        dateKey: dk,
        label: `${D.dayOf(dk)}/${D.monthOf(dk)}`,
        expense: F.round2(expByDay[dk] || 0),
        income: F.round2(incByDay[dk] || 0)
      });
    }
    return days;
  }

  function buildChartData(chartKind, state, opts) {
    const o = opts || {};
    const settings = state.settings;
    const lang = settings.language || "ES";
    const anchorKey = o.anchorKey || D.todayKey();
    const curMonth = D.monthKeyFromDateKey(anchorKey);
    const period = o.period || M.SummaryPeriod.MONTHLY;
    const [startKey, endKey] = D.periodRange(period, anchorKey, settings.firstDayOfWeek, o.customStart, o.customEnd);
    const movs = state.movements || [];
    const catsById = {};
    (state.categories || []).forEach((c) => { catsById[c.id] = c; });

    const lastNMonths = (count) => {
      const arr = [];
      let mk = curMonth;
      for (let i = 0; i < count; i++) {
        arr.unshift(mk);
        mk = D.prevMonthKey(mk);
      }
      return arr;
    };

    switch (chartKind) {
      case M.ChartKind.INCOME_VS_EXPENSE: {
        const months = lastNMonths(6);
        const seriesA = [];
        const seriesB = [];
        const labels = [];
        months.forEach((mk) => {
          const s = D.monthStartKey(mk), e = D.monthEndKey(mk);
          let inc = 0, exp = 0;
          movs.forEach((m) => {
            if (m.dateKey >= s && m.dateKey <= e) {
              const p = movementAmountInPrimary(m, settings);
              if (m.type === M.MovementType.INCOME) inc += p;
              else if (m.type === M.MovementType.EXPENSE) exp += p;
            }
          });
          labels.push(D.formatMonthYear(mk, lang).split(" ")[0]);
          seriesA.push(F.round2(inc));
          seriesB.push(F.round2(exp));
        });
        return {
          kind: chartKind,
          renderType: "grouped_bar",
          labels,
          series: [
            { name: localized(lang, "Ingresos", "Income"), color: "#10B981", values: seriesA },
            { name: localized(lang, "Gastos", "Expense"), color: "#EF4444", values: seriesB }
          ]
        };
      }

      case M.ChartKind.CUMULATIVE_BALANCE: {
        const months = lastNMonths(6);
        let running = (state.accounts || []).reduce((acc, a) => {
          return acc + convertAmount(a.initialBalance || 0, F.effectiveCurrencyCode(a.currencyCode, settings), settings.currencyCode, settings);
        }, 0);
        const firstStart = D.monthStartKey(months[0]);
        movs.forEach((m) => {
          if (m.dateKey < firstStart) {
            const p = movementAmountInPrimary(m, settings);
            if (m.type === M.MovementType.INCOME) running += p;
            else if (m.type === M.MovementType.EXPENSE) running -= p;
          }
        });
        const labels = [];
        const values = [];
        months.forEach((mk) => {
          const s = D.monthStartKey(mk), e = D.monthEndKey(mk);
          movs.forEach((m) => {
            if (m.dateKey >= s && m.dateKey <= e) {
              const p = movementAmountInPrimary(m, settings);
              if (m.type === M.MovementType.INCOME) running += p;
              else if (m.type === M.MovementType.EXPENSE) running -= p;
            }
          });
          labels.push(D.formatMonthYear(mk, lang).split(" ")[0]);
          values.push(F.round2(running));
        });
        return {
          kind: chartKind,
          renderType: "line",
          labels,
          series: [{ name: localized(lang, "Patrimonio acumulado", "Cumulative net worth"), color: "#007BFF", values }]
        };
      }

      case M.ChartKind.EXPENSE_BY_CATEGORY: {
        const sums = {};
        movs.forEach((m) => {
          if (m.type === M.MovementType.EXPENSE && m.dateKey >= startKey && m.dateKey <= endKey) {
            sums[m.categoryId] = (sums[m.categoryId] || 0) + movementAmountInPrimary(m, settings);
          }
        });
        const slices = Object.keys(sums).map((cid) => {
          const c = catsById[cid];
          return {
            label: c ? I.categoryDisplayName(c, lang) : cid,
            value: F.round2(sums[cid]),
            color: c ? M.colorFromLong(c.colorHex) : "#64748B"
          };
        }).sort((a, b) => b.value - a.value);
        return { kind: chartKind, renderType: "donut", slices };
      }

      case M.ChartKind.NECESSARY_VS_UNNECESSARY: {
        let nec = 0, want = 0, sav = 0;
        movs.forEach((m) => {
          if (m.type === M.MovementType.EXPENSE && m.dateKey >= startKey && m.dateKey <= endKey) {
            const p = movementAmountInPrimary(m, settings);
            if (m.nature === M.ExpenseNature.NECESSARY) nec += p;
            else if (m.nature === M.ExpenseNature.UNNECESSARY) want += p;
            else sav += p;
          }
        });
        return {
          kind: chartKind,
          renderType: "donut",
          slices: [
            { label: localized(lang, "Necesarios", "Necessary"), value: F.round2(nec), color: "#0891B2" },
            { label: localized(lang, "Deseos", "Wants"), value: F.round2(want), color: "#F97316" },
            { label: localized(lang, "Ahorro / Inversión", "Savings / Invest"), value: F.round2(sav), color: "#10B981" }
          ].filter((s) => s.value > 0)
        };
      }

      case M.ChartKind.TOP_CATEGORIES: {
        const sums = {};
        movs.forEach((m) => {
          if (m.type === M.MovementType.EXPENSE && m.dateKey >= startKey && m.dateKey <= endKey) {
            sums[m.categoryId] = (sums[m.categoryId] || 0) + movementAmountInPrimary(m, settings);
          }
        });
        const bars = Object.keys(sums).map((cid) => {
          const c = catsById[cid];
          return {
            label: c ? I.categoryDisplayName(c, lang) : cid,
            value: F.round2(sums[cid]),
            color: c ? M.colorFromLong(c.colorHex) : "#007BFF"
          };
        }).sort((a, b) => b.value - a.value).slice(0, 7);
        return { kind: chartKind, renderType: "hbar", bars };
      }

      case M.ChartKind.CATEGORY_TREND: {
        const months = lastNMonths(6);
        let catId = o.trendCategoryId;
        if (!catId) {
          const expCats = (state.categories || []).filter((c) => c.type === M.MovementType.EXPENSE);
          catId = expCats[0] ? expCats[0].id : "cat_exp_food";
        }
        const catObj = catsById[catId];
        const labels = [];
        const values = [];
        months.forEach((mk) => {
          const s = D.monthStartKey(mk), e = D.monthEndKey(mk);
          let sum = 0;
          movs.forEach((m) => {
            if (m.dateKey >= s && m.dateKey <= e && m.categoryId === catId) {
              sum += movementAmountInPrimary(m, settings);
            }
          });
          labels.push(D.formatMonthYear(mk, lang).split(" ")[0]);
          values.push(F.round2(sum));
        });
        return {
          kind: chartKind,
          renderType: "line",
          labels,
          series: [{
            name: catObj ? I.categoryDisplayName(catObj, lang) : catId,
            color: catObj ? M.colorFromLong(catObj.colorHex) : "#007BFF",
            values
          }]
        };
      }

      case M.ChartKind.CALENDAR_HEATMAP: {
        const y = Math.floor(curMonth / 100);
        const m = curMonth % 100;
        const daysCount = D.daysInMonth(y, m);
        const byDay = {};
        movs.forEach((mv) => {
          if (mv.type === M.MovementType.EXPENSE && D.monthKeyFromDateKey(mv.dateKey) === curMonth) {
            byDay[D.dayOf(mv.dateKey)] = (byDay[D.dayOf(mv.dateKey)] || 0) + movementAmountInPrimary(mv, settings);
          }
        });
        const cells = [];
        for (let d = 1; d <= daysCount; d++) {
          cells.push({
            day: d,
            dateKey: D.toDateKey(y, m, d),
            value: F.round2(byDay[d] || 0)
          });
        }
        const firstIso = D.isoWeekday(D.toDateKey(y, m, 1));
        return { kind: chartKind, renderType: "heatmap", monthKey: curMonth, firstIsoWeekday: firstIso, cells };
      }

      case M.ChartKind.SPEND_BY_WEEKDAY: {
        const sums = [0, 0, 0, 0, 0, 0, 0];
        movs.forEach((m) => {
          if (m.type === M.MovementType.EXPENSE && m.dateKey >= startKey && m.dateKey <= endKey) {
            const iso = D.isoWeekday(m.dateKey); // 1=Mon..7=Sun
            sums[iso - 1] += movementAmountInPrimary(m, settings);
          }
        });
        const labels = [];
        for (let i = 1; i <= 7; i++) labels.push(D.weekdayShortByIso(i, lang));
        return {
          kind: chartKind,
          renderType: "grouped_bar",
          labels,
          series: [{ name: localized(lang, "Gasto", "Expense"), color: "#007BFF", values: sums.map(F.round2) }]
        };
      }

      case M.ChartKind.SPEND_BY_PAYMENT_METHOD: {
        const s = I.stringsFor(lang);
        const map = {};
        movs.forEach((m) => {
          if (m.type === M.MovementType.EXPENSE && m.dateKey >= startKey && m.dateKey <= endKey) {
            const k = m.paymentMethod || M.PaymentMethod.CASH;
            map[k] = (map[k] || 0) + movementAmountInPrimary(m, settings);
          }
        });
        const palette = ["#007BFF", "#10B981", "#F97316", "#8B5CF6", "#0891B2", "#EC4899", "#EAB308"];
        const slices = Object.keys(map).map((k, idx) => ({
          label: (s.paymentMethods && s.paymentMethods[k]) || k,
          value: F.round2(map[k]),
          color: palette[idx % palette.length]
        })).sort((a, b) => b.value - a.value);
        return { kind: chartKind, renderType: "donut", slices };
      }

      case M.ChartKind.SPEND_BY_ACCOUNT: {
        const accsById = {};
        (state.accounts || []).forEach((a) => { accsById[a.id] = a; });
        const map = {};
        movs.forEach((m) => {
          if (m.type === M.MovementType.EXPENSE && m.dateKey >= startKey && m.dateKey <= endKey) {
            map[m.accountId] = (map[m.accountId] || 0) + movementAmountInPrimary(m, settings);
          }
        });
        const bars = Object.keys(map).map((aid) => {
          const a = accsById[aid];
          return {
            label: a ? I.accountDisplayName(a, lang) : aid,
            value: F.round2(map[aid]),
            color: a ? M.colorFromLong(a.colorHex) : "#0891B2"
          };
        }).sort((a, b) => b.value - a.value);
        return { kind: chartKind, renderType: "hbar", bars };
      }

      case M.ChartKind.BUDGET_VS_ACTUAL: {
        const s = D.monthStartKey(curMonth), e = D.monthEndKey(curMonth);
        const spent = {};
        movs.forEach((m) => {
          if (m.type === M.MovementType.EXPENSE && m.dateKey >= s && m.dateKey <= e) {
            spent[m.categoryId] = (spent[m.categoryId] || 0) + movementAmountInPrimary(m, settings);
          }
        });
        const bList = (state.budgets || []).filter((b) => b.monthKey === curMonth && b.categoryId && Number(b.limitAmount) > 0);
        const labels = [];
        const limVals = [];
        const actVals = [];
        bList.forEach((b) => {
          const c = catsById[b.categoryId];
          labels.push(c ? I.categoryDisplayName(c, lang) : b.categoryId);
          limVals.push(F.round2(Number(b.limitAmount)));
          actVals.push(F.round2(spent[b.categoryId] || 0));
        });
        return {
          kind: chartKind,
          renderType: "grouped_bar",
          labels,
          series: [
            { name: localized(lang, "Límite", "Budget"), color: "#94A3B8", values: limVals },
            { name: localized(lang, "Real", "Actual"), color: "#007BFF", values: actVals }
          ]
        };
      }

      case M.ChartKind.SAVINGS_RATE_TREND: {
        const months = lastNMonths(6);
        const labels = [];
        const values = [];
        months.forEach((mk) => {
          const r = compute503020(mk, state);
          labels.push(D.formatMonthYear(mk, lang).split(" ")[0]);
          values.push(r.savingsPct);
        });
        return {
          kind: chartKind,
          renderType: "line",
          isPercent: true,
          targetLine: 20,
          targetLabel: "20%",
          labels,
          series: [{ name: localized(lang, "Tasa de ahorro %", "Savings rate %"), color: "#10B981", values }]
        };
      }

      case M.ChartKind.WATERFALL: {
        const r = compute503020(curMonth, state);
        const net = F.round2(r.income - r.necessary - r.wants - r.savings);
        return {
          kind: chartKind,
          renderType: "waterfall",
          steps: [
            { label: localized(lang, "Ingresos", "Income"), value: r.income, type: "start" },
            { label: localized(lang, "Necesarios", "Needs"), value: -r.necessary, type: "neg" },
            { label: localized(lang, "Deseos", "Wants"), value: -r.wants, type: "neg" },
            { label: localized(lang, "Ahorro cat.", "Sav. exp"), value: -r.savings, type: "sav" },
            { label: localized(lang, "Remanente", "Remaining"), value: net, type: "end" }
          ]
        };
      }

      case M.ChartKind.END_OF_MONTH_PROJECTION: {
        const y = Math.floor(curMonth / 100);
        const m = curMonth % 100;
        const totalDays = D.daysInMonth(y, m);
        const todayKey = D.todayKey();
        const elapsed = curMonth === D.monthKeyFromDateKey(todayKey) ? D.dayOf(todayKey) : totalDays;
        const byDay = {};
        movs.forEach((mv) => {
          if (mv.type === M.MovementType.EXPENSE && D.monthKeyFromDateKey(mv.dateKey) === curMonth) {
            byDay[D.dayOf(mv.dateKey)] = (byDay[D.dayOf(mv.dateKey)] || 0) + movementAmountInPrimary(mv, settings);
          }
        });
        const labels = [];
        const actualSeries = [];
        const projSeries = [];
        let cum = 0;
        for (let d = 1; d <= elapsed; d++) {
          cum += (byDay[d] || 0);
          labels.push(String(d));
          actualSeries.push(F.round2(cum));
          projSeries.push(d === elapsed ? F.round2(cum) : null);
        }
        const dailyPace = elapsed > 0 ? cum / elapsed : 0;
        let pCum = cum;
        for (let d = elapsed + 1; d <= totalDays; d++) {
          pCum += dailyPace;
          labels.push(String(d));
          actualSeries.push(null);
          projSeries.push(F.round2(pCum));
        }
        return {
          kind: chartKind,
          renderType: "line",
          labels,
          series: [
            { name: localized(lang, "Gasto acumulado", "Actual spend"), color: "#007BFF", values: actualSeries },
            { name: localized(lang, "Proyección fin de mes", "Projected path"), color: "#F97316", dashed: true, values: projSeries }
          ]
        };
      }

      case M.ChartKind.YEAR_OVER_YEAR: {
        const curY = Math.floor(curMonth / 100);
        const prevY = curY - 1;
        const shortNames = D.monthNamesShort(lang);
        const curVals = [];
        const prevVals = [];
        for (let m = 1; m <= 12; m++) {
          const mkC = curY * 100 + m;
          const mkP = prevY * 100 + m;
          let sC = 0, sP = 0;
          movs.forEach((mv) => {
            if (mv.type !== M.MovementType.EXPENSE) return;
            const mk = D.monthKeyFromDateKey(mv.dateKey);
            if (mk === mkC) sC += movementAmountInPrimary(mv, settings);
            else if (mk === mkP) sP += movementAmountInPrimary(mv, settings);
          });
          curVals.push(F.round2(sC));
          prevVals.push(F.round2(sP));
        }
        return {
          kind: chartKind,
          renderType: "grouped_bar",
          labels: shortNames,
          series: [
            { name: String(curY), color: "#007BFF", values: curVals },
            { name: String(prevY), color: "#94A3B8", values: prevVals }
          ]
        };
      }

      default:
        return { kind: chartKind, renderType: "empty" };
    }
  }

  FZ.Calc = {
    localized,
    effectiveCupPerUsd,
    effectiveUsdRates,
    computeConversionRate,
    convertAmount,
    amountInPrimary,
    movementAmountInPrimary,
    movementCurrency,
    computeAccountBalances,
    checkSpendAvailability,
    validateInUseDebtChange,
    computeBudgetImpact,
    computeMonthlyAvailability,
    defaultFilterState,
    filterMovements,
    computeFilteredTotals,
    computeMonthlyForecast,
    computePeriodSummary,
    computeHealthScore,
    computeAverageMonthlyExpense,
    compute503020,
    suggest503020CategoryLimits,
    computeGoalPlan,
    computeDebtPayoffPlan,
    computeStreakDays,
    computeLongestStreakDays,
    computeZeroImpulseStreakDays,
    computeRecentStreakDaysMask,
    nextStreakMilestone,
    evaluateAchievements,
    generateSmartTips,
    generateBannerAlerts,
    buildAiFinancialContext,
    localSmartAiReply
  };

  FZ.ChartDataSets = {
    buildQuick30DaysChart,
    buildChartData
  };
})(window);
