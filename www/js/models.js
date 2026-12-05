(function (global) {
  "use strict";

  const FZ = (global.FinanZen = global.FinanZen || {});

  function esc(val) {
    if (val === null || val === undefined) return "";
    return String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function uuid() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return "fz_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
  }

  function colorFromLong(hexNum, fallback) {
    if (typeof hexNum === "string" && /^#[0-9a-fA-F]{6}$/.test(hexNum)) return hexNum;
    const n = Number(hexNum);
    if (!Number.isFinite(n)) return fallback || "#007BFF";
    const rgb = (n >>> 0) & 0x00ffffff;
    return "#" + rgb.toString(16).padStart(6, "0");
  }

  function colorToLong(hexStr) {
    const clean = String(hexStr || "#007BFF").replace("#", "").slice(0, 6);
    const val = parseInt(clean, 16);
    return Number.isFinite(val) ? (0xff000000 + val) : 0xff007bff;
  }

  const AppTab = {
    HOME: "HOME",
    MOVEMENTS: "MOVEMENTS",
    ANALYTICS: "ANALYTICS",
    BUDGETS: "BUDGETS",
    GOALS: "GOALS",
    DEBTS: "DEBTS",
    TIPS: "TIPS",
    SETTINGS: "SETTINGS"
  };

  const ALL_TABS = [
    AppTab.HOME,
    AppTab.MOVEMENTS,
    AppTab.ANALYTICS,
    AppTab.BUDGETS,
    AppTab.GOALS,
    AppTab.DEBTS,
    AppTab.TIPS,
    AppTab.SETTINGS
  ];

  const AppVisualTheme = {
    DEFAULT: "DEFAULT",
    PIXEL: "PIXEL"
  };

  const ThemeMode = {
    LIGHT: "LIGHT",
    DARK: "DARK",
    SYSTEM: "SYSTEM"
  };

  const AppLanguage = {
    ES: "ES",
    EN: "EN",
    CS: "CS",
    UK: "UK",
    AZ: "AZ"
  };

  const LANGUAGE_META = [
    { code: "ES", iso: "es", nativeName: "Español" },
    { code: "EN", iso: "en", nativeName: "English" },
    { code: "CS", iso: "cs", nativeName: "Čeština" },
    { code: "UK", iso: "uk", nativeName: "Українська" },
    { code: "AZ", iso: "az", nativeName: "Azərbaycan dili" }
  ];

  const DateFormatOption = {
    DMY: "DMY",
    MDY: "MDY",
    YMD: "YMD"
  };

  const FirstDayOfWeek = {
    MONDAY: "MONDAY",
    SUNDAY: "SUNDAY"
  };

  const SalaryScheduleMode = {
    FIXED: "FIXED",
    MULTI_WEEKDAY: "MULTI_WEEKDAY",
    IRREGULAR_VARIABLE: "IRREGULAR_VARIABLE"
  };

  const MovementType = {
    INCOME: "INCOME",
    EXPENSE: "EXPENSE",
    TRANSFER: "TRANSFER"
  };

  const ExpenseNature = {
    NECESSARY: "NECESSARY",
    UNNECESSARY: "UNNECESSARY",
    SAVINGS_INVESTMENT: "SAVINGS_INVESTMENT"
  };

  const PaymentMethod = {
    CASH: "CASH",
    DEBIT_CARD: "DEBIT_CARD",
    CREDIT_CARD: "CREDIT_CARD",
    TRANSFER: "TRANSFER",
    DIGITAL_WALLET: "DIGITAL_WALLET",
    TRANSFERMOVIL: "TRANSFERMOVIL",
    ENZONA: "ENZONA"
  };

  const AccountType = {
    CASH: "CASH",
    BANK: "BANK",
    CREDIT_CARD: "CREDIT_CARD",
    SAVINGS: "SAVINGS",
    DIGITAL_WALLET: "DIGITAL_WALLET"
  };

  const RecurringFrequency = {
    DAILY: "DAILY",
    WEEKLY: "WEEKLY",
    BIWEEKLY: "BIWEEKLY",
    MONTHLY: "MONTHLY",
    YEARLY: "YEARLY"
  };

  const SummaryPeriod = {
    DAILY: "DAILY",
    WEEKLY: "WEEKLY",
    MONTHLY: "MONTHLY",
    QUARTERLY: "QUARTERLY",
    SEMIANNUAL: "SEMIANNUAL",
    ANNUAL: "ANNUAL",
    CUSTOM: "CUSTOM"
  };

  const SortOrder = {
    DATE_DESC: "DATE_DESC",
    DATE_ASC: "DATE_ASC",
    AMOUNT_DESC: "AMOUNT_DESC",
    AMOUNT_ASC: "AMOUNT_ASC"
  };

  const DebtKind = {
    OWED_BY_ME: "OWED_BY_ME",
    OWED_TO_ME: "OWED_TO_ME"
  };

  const DebtPayoffMethod = {
    AVALANCHE: "AVALANCHE",
    SNOWBALL: "SNOWBALL"
  };

  const ChartKind = {
    INCOME_VS_EXPENSE: "INCOME_VS_EXPENSE",
    CUMULATIVE_BALANCE: "CUMULATIVE_BALANCE",
    EXPENSE_BY_CATEGORY: "EXPENSE_BY_CATEGORY",
    NECESSARY_VS_UNNECESSARY: "NECESSARY_VS_UNNECESSARY",
    TOP_CATEGORIES: "TOP_CATEGORIES",
    CATEGORY_TREND: "CATEGORY_TREND",
    CALENDAR_HEATMAP: "CALENDAR_HEATMAP",
    SPEND_BY_WEEKDAY: "SPEND_BY_WEEKDAY",
    SPEND_BY_PAYMENT_METHOD: "SPEND_BY_PAYMENT_METHOD",
    SPEND_BY_ACCOUNT: "SPEND_BY_ACCOUNT",
    BUDGET_VS_ACTUAL: "BUDGET_VS_ACTUAL",
    SAVINGS_RATE_TREND: "SAVINGS_RATE_TREND",
    WATERFALL: "WATERFALL",
    END_OF_MONTH_PROJECTION: "END_OF_MONTH_PROJECTION",
    YEAR_OVER_YEAR: "YEAR_OVER_YEAR"
  };

  const CHART_KINDS_ORDERED = [
    { key: ChartKind.INCOME_VS_EXPENSE, number: 1 },
    { key: ChartKind.CUMULATIVE_BALANCE, number: 2 },
    { key: ChartKind.EXPENSE_BY_CATEGORY, number: 3 },
    { key: ChartKind.NECESSARY_VS_UNNECESSARY, number: 4 },
    { key: ChartKind.TOP_CATEGORIES, number: 5 },
    { key: ChartKind.CATEGORY_TREND, number: 6 },
    { key: ChartKind.CALENDAR_HEATMAP, number: 7 },
    { key: ChartKind.SPEND_BY_WEEKDAY, number: 8 },
    { key: ChartKind.SPEND_BY_PAYMENT_METHOD, number: 9 },
    { key: ChartKind.SPEND_BY_ACCOUNT, number: 10 },
    { key: ChartKind.BUDGET_VS_ACTUAL, number: 11 },
    { key: ChartKind.SAVINGS_RATE_TREND, number: 12 },
    { key: ChartKind.WATERFALL, number: 13 },
    { key: ChartKind.END_OF_MONTH_PROJECTION, number: 14 },
    { key: ChartKind.YEAR_OVER_YEAR, number: 15 }
  ];

  const CURRENCIES = [
    { code: "USD", defaultSymbol: "$", decimals: 2, names: { ES: "Dólar estadounidense", EN: "US Dollar", CS: "Americký dolar", UK: "Долар США", AZ: "ABŞ dolları" } },
    { code: "EUR", defaultSymbol: "€", decimals: 2, names: { ES: "Euro", EN: "Euro", CS: "Euro", UK: "Євро", AZ: "Avro" } },
    { code: "AZN", defaultSymbol: "₼", decimals: 2, names: { ES: "Manat azerbaiyano", EN: "Azerbaijani Manat", CS: "Ázerbájdžánský manat", UK: "Азербайджанський манат", AZ: "Azərbaycan manatı" } },
    { code: "CZK", defaultSymbol: "Kč", decimals: 2, names: { ES: "Corona checa", EN: "Czech Koruna", CS: "Česká koruna", UK: "Чеська крона", AZ: "Çexiya kronası" } },
    { code: "CUP", defaultSymbol: "$", decimals: 2, names: { ES: "Peso cubano (CUP)", EN: "Cuban Peso (CUP)", CS: "Kubánské peso (CUP)", UK: "Кубинський песо (CUP)", AZ: "Kuba pesosu (CUP)" } },
    { code: "COP", defaultSymbol: "$", decimals: 0, names: { ES: "Peso colombiano", EN: "Colombian Peso", CS: "Kolumbijské peso", UK: "Колумбійський песо", AZ: "Kolumbiya pesosu" } },
    { code: "MXN", defaultSymbol: "$", decimals: 2, names: { ES: "Peso mexicano", EN: "Mexican Peso", CS: "Mexické peso", UK: "Мексиканський песо", AZ: "Meksika pesosu" } },
    { code: "ARS", defaultSymbol: "$", decimals: 2, names: { ES: "Peso argentino", EN: "Argentine Peso", CS: "Argentinské peso", UK: "Аргентинський песо", AZ: "Argentina pesosu" } },
    { code: "CLP", defaultSymbol: "$", decimals: 0, names: { ES: "Peso chileno", EN: "Chilean Peso", CS: "Chilské peso", UK: "Чилійський песо", AZ: "Çili pesosu" } },
    { code: "PEN", defaultSymbol: "S/", decimals: 2, names: { ES: "Sol peruano", EN: "Peruvian Sol", CS: "Peruánský sol", UK: "Перуанський соль", AZ: "Peru solu" } },
    { code: "GBP", defaultSymbol: "£", decimals: 2, names: { ES: "Libra esterlina", EN: "British Pound", CS: "Britská libra", UK: "Фунт стерлінгів", AZ: "Britaniya funtu" } },
    { code: "BRL", defaultSymbol: "R$", decimals: 2, names: { ES: "Real brasileño", EN: "Brazilian Real", CS: "Brazilský real", UK: "Бразильський реал", AZ: "Braziliya realı" } }
  ];

  const BASELINE_USD_RATES = {
    USD: 1.0,
    EUR: 0.92,
    AZN: 1.70,
    CZK: 23.40,
    CUP: 320.0,
    COP: 4200.0,
    MXN: 20.10,
    ARS: 1010.0,
    CLP: 960.0,
    PEN: 3.75,
    GBP: 0.79,
    BRL: 5.80
  };

  const DEFAULT_NVIDIA_MODEL_ID = "meta/llama-3.3-70b-instruct";
  const NVIDIA_AI_MODEL_OPTIONS = [
    { id: "meta/llama-3.3-70b-instruct", label: "Llama 3.3 70B Instruct" },
    { id: "deepseek-ai/deepseek-r1", label: "DeepSeek R1" },
    { id: "qwen/qwen2.5-72b-instruct", label: "Qwen 2.5 72B Instruct" },
    { id: "mistralai/mistral-large-2-instruct", label: "Mistral Large 2" },
    { id: "google/gemma-2-27b-it", label: "Gemma 2 27B IT" }
  ];

  function defaultCategories() {
    return [
      { id: "cat_inc_salary", name: "Salario", type: MovementType.INCOME, iconKey: "work", colorHex: 0xff10b981, defaultNature: ExpenseNature.NECESSARY, orderIndex: 0 },
      { id: "cat_inc_business", name: "Negocio", type: MovementType.INCOME, iconKey: "store", colorHex: 0xff059669, defaultNature: ExpenseNature.NECESSARY, orderIndex: 1 },
      { id: "cat_inc_freelance", name: "Freelance", type: MovementType.INCOME, iconKey: "laptop", colorHex: 0xff0ea5e9, defaultNature: ExpenseNature.NECESSARY, orderIndex: 2 },
      { id: "cat_inc_invest", name: "Inversiones", type: MovementType.INCOME, iconKey: "trending_up", colorHex: 0xff6366f1, defaultNature: ExpenseNature.SAVINGS_INVESTMENT, orderIndex: 3 },
      { id: "cat_inc_gifts", name: "Regalos", type: MovementType.INCOME, iconKey: "gift", colorHex: 0xffec4899, defaultNature: ExpenseNature.NECESSARY, orderIndex: 4 },
      { id: "cat_inc_other", name: "Otros ingresos", type: MovementType.INCOME, iconKey: "more", colorHex: 0xff14b8a6, defaultNature: ExpenseNature.NECESSARY, orderIndex: 5 },

      { id: "cat_exp_housing", name: "Vivienda", type: MovementType.EXPENSE, iconKey: "home", colorHex: 0xff007bff, defaultNature: ExpenseNature.NECESSARY, orderIndex: 0 },
      { id: "cat_exp_food", name: "Alimentación", type: MovementType.EXPENSE, iconKey: "restaurant", colorHex: 0xfff97316, defaultNature: ExpenseNature.NECESSARY, orderIndex: 1 },
      { id: "cat_exp_transport", name: "Transporte", type: MovementType.EXPENSE, iconKey: "car", colorHex: 0xff0891b2, defaultNature: ExpenseNature.NECESSARY, orderIndex: 2 },
      { id: "cat_exp_utilities", name: "Servicios", type: MovementType.EXPENSE, iconKey: "bolt", colorHex: 0xffeab308, defaultNature: ExpenseNature.NECESSARY, orderIndex: 3 },
      { id: "cat_exp_health", name: "Salud", type: MovementType.EXPENSE, iconKey: "heart", colorHex: 0xffef4444, defaultNature: ExpenseNature.NECESSARY, orderIndex: 4 },
      { id: "cat_exp_education", name: "Educación", type: MovementType.EXPENSE, iconKey: "school", colorHex: 0xff8b5cf6, defaultNature: ExpenseNature.NECESSARY, orderIndex: 5 },
      { id: "cat_exp_leisure", name: "Ocio", type: MovementType.EXPENSE, iconKey: "movie", colorHex: 0xffec4899, defaultNature: ExpenseNature.UNNECESSARY, orderIndex: 6 },
      { id: "cat_exp_clothing", name: "Ropa", type: MovementType.EXPENSE, iconKey: "shopping_bag", colorHex: 0xffd946ef, defaultNature: ExpenseNature.UNNECESSARY, orderIndex: 7 },
      { id: "cat_exp_tech", name: "Tecnología", type: MovementType.EXPENSE, iconKey: "devices", colorHex: 0xff3b82f6, defaultNature: ExpenseNature.UNNECESSARY, orderIndex: 8 },
      { id: "cat_exp_subs", name: "Suscripciones", type: MovementType.EXPENSE, iconKey: "subscriptions", colorHex: 0xfff43f5e, defaultNature: ExpenseNature.UNNECESSARY, orderIndex: 9 },
      { id: "cat_exp_debts", name: "Pago de deudas", type: MovementType.EXPENSE, iconKey: "credit_card", colorHex: 0xffdc2626, defaultNature: ExpenseNature.NECESSARY, orderIndex: 10 },
      { id: "cat_exp_pets", name: "Mascotas", type: MovementType.EXPENSE, iconKey: "pets", colorHex: 0xffa855f7, defaultNature: ExpenseNature.NECESSARY, orderIndex: 11 },
      { id: "cat_exp_gifts", name: "Regalos", type: MovementType.EXPENSE, iconKey: "gift", colorHex: 0xfff472b6, defaultNature: ExpenseNature.UNNECESSARY, orderIndex: 12 },
      { id: "cat_exp_savings", name: "Ahorro e Inversión", type: MovementType.EXPENSE, iconKey: "savings", colorHex: 0xff10b981, defaultNature: ExpenseNature.SAVINGS_INVESTMENT, orderIndex: 13 },
      { id: "cat_exp_other", name: "Otros gastos", type: MovementType.EXPENSE, iconKey: "more", colorHex: 0xff6b7280, defaultNature: ExpenseNature.UNNECESSARY, orderIndex: 14 }
    ];
  }

  function defaultAccounts() {
    return [
      { id: "acc_cash", name: "Efectivo", type: AccountType.CASH, initialBalance: 0.0, colorHex: 0xff10b981, iconKey: "wallet", creditLimit: 0, cutoffDay: 20, paymentDueDay: 5, currencyCode: null },
      { id: "acc_bank", name: "Cuenta Principal", type: AccountType.BANK, initialBalance: 0.0, colorHex: 0xff007bff, iconKey: "bank", creditLimit: 0, cutoffDay: 20, paymentDueDay: 5, currencyCode: null },
      { id: "acc_savings", name: "Ahorros", type: AccountType.SAVINGS, initialBalance: 0.0, colorHex: 0xff0891b2, iconKey: "savings", creditLimit: 0, cutoffDay: 20, paymentDueDay: 5, currencyCode: null }
    ];
  }

  function defaultSettings() {
    return {
      userName: "",
      initialSetupCompleted: false,
      visualTheme: AppVisualTheme.DEFAULT,
      themeMode: ThemeMode.SYSTEM,
      language: AppLanguage.ES,
      currencyCode: "USD",
      currencySymbol: "$",
      compactAmounts: false,
      privacyMode: false,
      dateFormat: DateFormatOption.DMY,
      firstDayOfWeek: FirstDayOfWeek.MONDAY,
      salaryMode: SalaryScheduleMode.FIXED,
      salaryWeekdays: [],
      salaryCustomLabel: "",
      pinHash: "",
      pinSalt: "",
      customTags: ["Fijo", "Trabajo", "Urgente", "Vacaciones", "Hogar", "Personal"],
      dismissedTipIds: [],
      dismissedTipsDateKey: 0,
      dismissedBannerIds: [],
      fxBaseCode: "USD",
      fxRatesMap: {},
      fxLastUpdatedMillis: 0,
      fxSourceName: "",
      manualCupPerUsd: null,
      elToqueCupPerUsd: null,
      autoBackupEnabled: true,
      autoBackupLastMillis: 0,
      selectedNvidiaModel: DEFAULT_NVIDIA_MODEL_ID,
      userNvidiaApiKey: "",
      availableNvidiaModels: NVIDIA_AI_MODEL_OPTIONS.map((m) => m.id),
      budgetAlertThresholdPct: 80,
      onboardingCompleted: false
    };
  }

  // Dual Icon Catalog (DEFAULT crisp filled vs PIXEL smooth rounded/outlined)
  const SVG_PATHS = {
    home: '<path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/>',
    home_outline: '<path d="M12 5.69l5 4.5V18h-2v-6H9v6H7v-7.81l5-4.5M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3z"/>',
    list: '<path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/>',
    analytics: '<path d="M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z"/>',
    pie: '<path d="M11 2v20c-5.07-.5-9-4.79-9-10s3.93-9.5 9-10zm2 0v9h9c-.47-4.74-4.26-8.53-9-9zm0 11v9c4.74-.47 8.53-4.26 9-9h-9z"/>',
    savings: '<path d="M19.83 7.5l-2.27-2.27c.07-.42.18-.81.32-1.15.27-.65-.2-1.35-.9-1.35-.41 0-.79.23-.96.6-.32.68-.5 1.44-.5 2.25 0 .14.01.28.02.42H9.5c-3.04 0-5.5 2.46-5.5 5.5 0 2.08 1.15 3.88 2.84 4.82L7 19h3l.5-2h3l.5 2h3l.2-2.66c1.5-.85 2.61-2.36 2.86-4.14H21c.55 0 1-.45 1-1v-2c0-.55-.45-1-1-1h-1.17zM15.5 11c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1z"/>',
    payments: '<path d="M19 14V6c0-1.1-.9-2-2-2H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zm-9-1c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm13-6v11c0 1.1-.9 2-2 2H4v-2h17V7h2z"/>',
    lightbulb: '<path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z"/>',
    settings: '<path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/>',
    more: '<path d="M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z"/>',
    add: '<path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/>',
    menu: '<path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z"/>',
    back: '<path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>',
    close: '<path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>',
    eye: '<path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>',
    eye_off: '<path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z"/>',
    sun: '<path d="M6.76 4.84l-1.8-1.79-1.41 1.41 1.79 1.79 1.42-1.41zM4 10.5H1v2h3v-2zm9-9.95h-2V3.5h2V.55zm7.45 3.91l-1.41-1.41-1.79 1.79 1.41 1.41 1.79-1.79zm-3.21 13.7l1.79 1.8 1.41-1.41-1.8-1.79-1.4 1.4zM20 10.5v2h3v-2h-3zm-8-5c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6zm-1 16.95h2V19.5h-2v2.95zm-7.45-3.91l1.41 1.41 1.79-1.8-1.41-1.41-1.79 1.8z"/>',
    moon: '<path d="M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-.46-.04-.92-.1-1.36-.98 1.37-2.58 2.26-4.4 2.26-2.98 0-5.4-2.42-5.4-5.4 0-1.81.89-3.42 2.26-4.4-.44-.06-.9-.1-1.36-.1z"/>',
    fire: '<path d="M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z"/>',
    fx: '<path d="M12.89 11.1c-1.78-.59-2.64-.96-2.64-1.9 0-1.02 1.11-1.39 1.81-1.39 1.31 0 1.79.99 1.9 1.34l1.58-.67c-.15-.44-.82-1.91-2.66-2.23V5h-1.75v1.26c-2.6.56-2.62 2.85-2.62 2.96 0 2.27 2.25 2.91 3.35 3.31 1.58.56 2.28 1.07 2.28 2.03 0 1.13-1.05 1.61-1.98 1.61-1.82 0-2.34-1.87-2.4-2.09l-1.66.67c.63 2.19 2.28 2.78 3.02 2.96V19h1.75v-1.24c.52-.09 3.02-.59 3.02-3.22 0-1.4-.6-2.61-3-3.44zM3 12c0-4.97 4.03-9 9-9 2.95 0 5.56 1.43 7.21 3.63l1.57-1.57C18.74 2.55 15.56 1 12 1 5.92 1 1 5.92 1 12s4.92 11 11 11c4.53 0 8.42-2.74 10.1-6.65l-1.94-.82C18.75 18.67 15.63 21 12 21c-4.97 0-9-4.03-9-9z"/>',
    calc: '<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5.97 4.06L14.09 6l1.41 1.41L16.91 6l1.06 1.06-1.41 1.41 1.41 1.41-1.06 1.06-1.41-1.4-1.41 1.41-1.06-1.06 1.41-1.41-1.41-1.42zm-6.78.66h5v1.5h-5v-1.5zM11.5 16h-2v2H8v-2H6v-1.5h2v-2h1.5v2h2V16zm6.5 1.25h-5v-1.5h5v1.5zm0-2.5h-5v-1.5h5v1.5z"/>',
    arrow_up: '<path d="M4 12l1.41 1.41L11 7.83V20h2V7.83l5.58 5.59L20 12l-8-8-8 8z"/>',
    arrow_down: '<path d="M20 12l-1.41-1.41L13 16.17V4h-2v12.17l-5.58-5.59L4 12l8 8 8-8z"/>',
    compare_arrows: '<path d="M9.01 14H2v2h7.01v3L13 15l-3.99-4v3zm5.98-1v-3H22V8h-7.01V5L11 9l3.99 4z"/>',
    chevron_right: '<path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/>',
    chevron_left: '<path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/>',
    refresh: '<path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/>',
    search: '<path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/>',
    filter: '<path d="M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z"/>',
    edit: '<path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>',
    delete: '<path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>',
    calendar: '<path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z"/>',
    work: '<path d="M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z"/>',
    store: '<path d="M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z"/>',
    laptop: '<path d="M20 18c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2H0v2h24v-2h-4zM4 6h16v10H4V6z"/>',
    trending_up: '<path d="M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z"/>',
    gift: '<path d="M20 6h-2.18c.11-.31.18-.65.18-1a2.996 2.996 0 0 0-5.5-1.65l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6z"/>',
    restaurant: '<path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/>',
    car: '<path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>',
    bolt: '<path d="M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66.19-.34.05-.08.07-.12C8.48 10.94 10.42 7.54 13 3h1l-1 7h3.5c.49 0 .56.33.47.51l-.07.15C12.96 17.55 11 21 11 21z"/>',
    heart: '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
    school: '<path d="M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z"/>',
    movie: '<path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z"/>',
    shopping_bag: '<path d="M18 6h-2c0-2.21-1.79-4-4-4S8 3.79 8 6H6c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6-2c1.1 0 2 .9 2 2h-4c0-1.1.9-2 2-2zm6 16H6V8h2v2c0 .55.45 1 1 1s1-.45 1-1V8h4v2c0 .55.45 1 1 1s1-.45 1-1V8h2v12z"/>',
    devices: '<path d="M4 6h18V4H4c-1.1 0-2 .9-2 2v11H0v3h14v-3H4V6zm19 2h-6c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h6c.55 0 1-.45 1-1V9c0-.55-.45-1-1-1zm-1 9h-4v-7h4v7z"/>',
    subscriptions: '<path d="M12 6v3l4-4-4-4v3c-4.42 0-8 3.58-8 8 0 1.57.46 3.03 1.24 4.26L6.7 14.8c-.45-.83-.7-1.79-.7-2.8 0-3.31 2.69-6 6-6zm6.76 1.74L17.3 9.2c.44.84.7 1.79.7 2.8 0 3.31-2.69 6-6 6v-3l-4 4 4 4v-3c4.42 0 8-3.58 8-8 0-1.57-.46-3.03-1.24-4.26z"/>',
    credit_card: '<path d="M20 4H4c-1.11 0-1.99.89-1.99 2L2 18c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V6c0-1.11-.89-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2z"/>',
    pets: '<path d="M4.5 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zm5-3a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zm5 0a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zm5 3a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zM17.34 14.86c-.87-1.02-1.6-1.89-2.48-2.91-.46-.54-1.05-1.08-1.75-1.32-.11-.04-.22-.07-.33-.09-.25-.04-.52-.04-.78-.04s-.53 0-.79.05c-.11.02-.22.05-.33.09-.7.24-1.28.78-1.75 1.32-.87 1.02-1.6 1.89-2.48 2.91-1.31 1.31-2.92 2.76-2.62 4.79.29 1.02 1.02 2.03 2.33 2.32.73.15 3.06-.44 5.54-.44h.18c2.48 0 4.81.58 5.54.44 1.31-.29 2.04-1.31 2.33-2.32.31-2.04-1.3-3.49-2.61-4.8z"/>',
    wallet: '<path d="M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/>',
    bank: '<path d="M4 10v7h3v-7H4zm6 0v7h3v-7h-3zM2 22h19v-3H2v3zm14-12v7h3v-7h-3zm-4.5-9L2 6v2h19V6l-9.5-5z"/>',
    smartphone: '<path d="M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z"/>',
    flight: '<path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>',
    shield: '<path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/>',
    star: '<path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>',
    trophy: '<path d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z"/>',
    balance: '<path d="M12 3c-.55 0-1 .45-1 1v2H5.5l-2 5h4l-2-5H11v12H7v2h10v-2h-4V6h5.5l-2 5h4l-2-5H13V4c0-.55-.45-1-1-1z"/>',
    flag: '<path d="M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z"/>',
    warning: '<path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>',
    auto_awesome: '<path d="M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z"/>',
    lock: '<path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>',
    backspace: '<path d="M22 3H7c-.69 0-1.23.35-1.59.88L0 12l5.41 8.11c.36.53.9.89 1.59.89h15c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-3 12.59L17.59 17 14 13.41 10.41 17 9 15.59 12.59 12 9 8.41 10.41 7 14 10.59 17.59 7 19 8.41 15.41 12 19 15.59z"/>',
    translate: '<path d="M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"/>',
    palette: '<path d="M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/>',
    backup: '<path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM14 13v4h-4v-4H7l5-5 5 5h-3z"/>',
    folder: '<path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/>',
    info: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>',
    help: '<path d="M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z"/>',
    download: '<path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>',
    pdf: '<path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z"/>',
    check: '<path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>',
    check_circle: '<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>',
    send: '<path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>',
    grid: '<path d="M3 3v8h8V3H3zm6 6H5V5h4v4zm-6 4v8h8v-8H3zm6 6H5v-4h4v4zm4-16v8h8V3h-8zm6 6h-4V5h4v4zm-6 4v8h8v-8h-8zm6 6h-4v-4h4v4z"/>',
    category: '<path d="M12 2l-5.5 9h11zM17.5 13c-2.49 0-4.5 2.01-4.5 4.5s2.01 4.5 4.5 4.5 4.5-2.01 4.5-4.5-2.01-4.5-4.5-4.5zM3 21.5h8v-8H3v8z"/>'
  };

  function iconSvg(name, size, isPixel, selected) {
    const px = size || 20;
    let key = name;
    if (isPixel && selected === false && name === "home") key = "home_outline";
    const path = SVG_PATHS[key] || SVG_PATHS.category;
    const strokeAttrs = isPixel && selected === false
      ? 'fill="currentColor" opacity="0.82"'
      : 'fill="currentColor"';
    return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" ${strokeAttrs} aria-hidden="true" style="flex-shrink:0">${path}</svg>`;
  }

  function tabIconKey(tab) {
    switch (tab) {
      case AppTab.HOME: return "home";
      case AppTab.MOVEMENTS: return "list";
      case AppTab.ANALYTICS: return "analytics";
      case AppTab.BUDGETS: return "pie";
      case AppTab.GOALS: return "savings";
      case AppTab.DEBTS: return "payments";
      case AppTab.TIPS: return "lightbulb";
      case AppTab.SETTINGS: return "settings";
      default: return "more";
    }
  }

  const ICON_CATALOG_KEYS = [
    "work", "store", "laptop", "trending_up", "gift", "home",
    "restaurant", "car", "bolt", "heart", "school", "movie",
    "shopping_bag", "devices", "subscriptions", "credit_card",
    "pets", "savings", "wallet", "bank", "smartphone", "flight",
    "shield", "star", "fire", "trophy", "balance", "flag"
  ];

  FZ.Models = {
    esc,
    uuid,
    colorFromLong,
    colorToLong,
    AppTab,
    ALL_TABS,
    AppVisualTheme,
    ThemeMode,
    AppLanguage,
    LANGUAGE_META,
    DateFormatOption,
    FirstDayOfWeek,
    SalaryScheduleMode,
    MovementType,
    ExpenseNature,
    PaymentMethod,
    AccountType,
    RecurringFrequency,
    SummaryPeriod,
    SortOrder,
    DebtKind,
    DebtPayoffMethod,
    ChartKind,
    CHART_KINDS_ORDERED,
    CURRENCIES,
    BASELINE_USD_RATES,
    DEFAULT_NVIDIA_MODEL_ID,
    NVIDIA_AI_MODEL_OPTIONS,
    ICON_CATALOG_KEYS,
    defaultCategories,
    defaultAccounts,
    defaultSettings,
    iconSvg,
    tabIconKey
  };
})(window);
