import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useLocation, useNavigate, Routes, Route, Navigate } from "react-router-dom";
import "./App.css";
import Navbar from "./components/Navbar";
import TabBar from "./components/TabBar";
import { TABS } from "./constants/tabs";
import HeroHeader from "./components/HeroHeader";
import AccountList from "./components/AccountList";
import CategoryBudgets from "./components/CategoryBudgets";
import CashflowBarChart from "./components/CashflowBarChart";
import DonutChart from "./components/DonutChart";
import RecurringBills from "./components/RecurringBills";
import TransactionModal from "./components/TransactionModal";
import TransactionList from "./components/TransactionList";
import ExportImportFooter from "./components/ExportImportFooter";
import LoadingScreen from "./components/LoadingScreen";
import { OverviewSkeleton, BudgetsSkeleton, AccountsSkeleton } from "./components/TabSkeletons";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import {
  initDB,
  getSetting,
  setSetting,
  getAllCategories,
  insertCategory,
  updateCategory,
  deleteCategory,
  getExpensesByMonth,
  insertExpense,
  deleteExpense,
  resetAll,
  exportDataAsJSON,
  exportDataAsCSV,
  importDataFromJSON,
  getActiveDbProviderName,
  getUserPhone,
  getLastUsedPhone,
  loginWithMobile,
  logoutUser,
  updateExpense,
  getAllAccounts,
  insertAccount,
  updateAccount,
  deleteAccount,
  getAllSubscriptions,
  insertSubscription,
  deleteSubscription,
} from "./db";

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const PAYMENT_MODES = [
  "UPI", "Credit Card", "Debit Card", "Cash", "Net Banking", "Bank Transfer", "Other",
];

const CATEGORY_ICONS = {
  Rent: "🏠",
  Groceries: "🛒",
  "Eating out": "🍔",
  Transport: "🚗",
  Utilities: "⚡",
  Fun: "🎮",
  Salary: "💼",
  Income: "💰",
  Investment: "📈",
  Shopping: "🛍️",
  Health: "🏥",
  "Cash Withdrawal / Transfer": "🏧",
};

const QUICK_PRESETS = [
  { label: "☕ Coffee", amount: 100, note: "Coffee", type: "outflow", mode: "UPI" },
  { label: "⛽ Fuel", amount: 500, note: "Fuel / Petrol", type: "outflow", mode: "UPI" },
  { label: "🍔 Lunch", amount: 250, note: "Lunch / Food", type: "outflow", mode: "UPI" },
  { label: "🛒 Groceries", amount: 1000, note: "Groceries", type: "outflow", mode: "UPI" },
  { label: "🏧 ATM Cash", amount: 2000, note: "ATM Cash Withdrawal", type: "transfer", mode: "Cash" },
];

const PAGE_STEP = 15;

const getCategoryIcon = (name) => CATEGORY_ICONS[name] || "🏷️";

const pad = (n) => String(n).padStart(2, "0");
const keyOf = (y, m) => `${y}-${pad(m + 1)}`;
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/* ------------------------------------------------------------------ */
/*  Sign-in screen                                                     */
/* ------------------------------------------------------------------ */

function MobileAuthModal({ onLoginSuccess, defaultPhone }) {
  const [phone, setPhone] = useState(defaultPhone || "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isReturning = Boolean(defaultPhone);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (phone.trim().length < 8) {
      setError("Enter a valid mobile number.");
      return;
    }
    setBusy(true);
    try {
      await loginWithMobile(phone.trim(), password);
      onLoginSuccess(phone.trim());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-inner">
        <img src="/logo.png" alt="" className="auth-logo" />
        <h1 className="auth-title">{isReturning ? "Welcome back" : "Welcome to Ledgerly"}</h1>
        <p className="auth-sub">
          {isReturning
            ? "Enter your password to unlock your ledger."
            : "Sign in with your mobile number, or register a new ledger."}
        </p>

        <form onSubmit={handleSubmit}>
          <div className="auth-fields">
            <input
              type="tel"
              className="num"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="Mobile number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoFocus={!isReturning}
            />
            <input
              type="password"
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus={isReturning}
            />
          </div>

          {error && (
            <div className="auth-error">
              <ErrorOutlineRoundedIcon style={{ fontSize: 17 }} />
              {error}
            </div>
          )}

          <button type="submit" className="ios-btn block" disabled={busy}>
            {busy ? "Signing in…" : isReturning ? "Continue" : "Sign In / Register"}
          </button>
        </form>

        <div className="auth-foot">
          <LockRoundedIcon style={{ fontSize: 13 }} />
          Your ledger is private to this number
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main app                                                           */
/* ------------------------------------------------------------------ */

export default function ExpenseLedger() {
  const location = useLocation();
  const navigate = useNavigate();

  const currentPath = location.pathname.replace("/", "") || "overview";
  const tab = TABS.some((t) => t.id === currentPath) ? currentPath : "overview";

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const fileInputRef = useRef(null);

  const [userPhone, setUserPhoneState] = useState(getUserPhone());
  const [theme, setTheme] = useState(() => localStorage.getItem("expense_theme") || "light");
  const [toast, setToast] = useState("");
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("expense_theme", theme);
    document.documentElement.style.backgroundColor = theme === "dark" ? "#0C0E16" : "#F4F5F9";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0C0E16" : "#F4F5F9");
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const toggleTheme = () => setTheme((t) => (t === "light" ? "dark" : "light"));

  /* DB revision trigger */
  const [rev, setRev] = useState(0);
  const bump = useCallback(() => setRev((r) => r + 1), []);

  /* DB data */
  const [currency, setCurrency] = useState("₹");
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [monthExpenses, setMonthExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  const mKey = keyOf(year, month);

  // Initial DB Boot check
  useEffect(() => {
    let mounted = true;
    async function boot() {
      try {
        await initDB();
      } catch (err) {
        console.error("DB init warning:", err);
      } finally {
        if (mounted) setIsInitializing(false);
      }
    }
    boot();
    return () => {
      mounted = false;
    };
  }, []);

  // Silent refresh data in background without setting full loading state
  const silentRefresh = useCallback(async () => {
    if (!userPhone) return;
    try {
      const [curr, cats, accs, subs, exps] = await Promise.all([
        getSetting("currency"),
        getAllCategories(),
        getAllAccounts(),
        getAllSubscriptions(),
        getExpensesByMonth(mKey),
      ]);
      setCurrency(curr || "₹");
      setCategories(cats || []);
      setAccounts(accs || []);
      setSubscriptions(subs || []);
      setMonthExpenses(exps || []);
    } catch (err) {
      console.error("Silent refresh error:", err);
    }
  }, [mKey, userPhone]);

  /* Subscriptions */
  const [editingSubs, setEditingSubs] = useState(false);
  const [newSubName, setNewSubName] = useState("");
  const [newSubAmount, setNewSubAmount] = useState("");
  const [newSubMode, setNewSubMode] = useState("UPI");
  const [newSubDueDay, setNewSubDueDay] = useState("1");

  const handleAddSubscription = useCallback(async () => {
    if (!newSubName.trim()) return;
    const amtVal = parseFloat(String(newSubAmount).replace(/[^0-9.]/g, "")) || 0;
    if (amtVal <= 0) return;
    const created = await insertSubscription({
      name: newSubName.trim(),
      amount: amtVal,
      mode: newSubMode,
      dueDay: parseInt(newSubDueDay, 10) || 1,
    });
    setNewSubName("");
    setNewSubAmount("");
    setToast("Bill added");
    if (created && created.id) {
      setSubscriptions((prev) => [...prev, created]);
    }
    silentRefresh();
  }, [newSubName, newSubAmount, newSubMode, newSubDueDay, silentRefresh]);

  const handleDeleteSubscription = useCallback(
    async (id) => {
      const prevSubs = [...subscriptions];
      setSubscriptions((prev) => prev.filter((s) => s.id !== id));
      setToast("Bill deleted");

      try {
        await deleteSubscription(id);
        silentRefresh();
      } catch (err) {
        console.error("Failed to delete bill:", err);
        setSubscriptions(prevSubs);
        setToast("Failed to delete bill");
      }
    },
    [subscriptions, silentRefresh]
  );

  const handleLogBill = useCallback(
    async (sub) => {
      setToast(`Logging ${sub.name}…`);
      try {
        await insertExpense({
          amount: sub.amount,
          note: `${sub.name} Bill`,
          type: "outflow",
          mode: sub.mode,
          catId: sub.catId,
          date: todayISO(),
        });
        setToast(`Logged ${sub.name}`);
        silentRefresh();
      } catch (err) {
        setToast("Failed to log bill");
      }
    },
    [silentRefresh]
  );

  /* Accounts */
  const [editingAccounts, setEditingAccounts] = useState(false);
  const [editingAccId, setEditingAccId] = useState(null);
  const [editingAccBal, setEditingAccBal] = useState("");
  const [newAccName, setNewAccName] = useState("");
  const [newAccType, setNewAccType] = useState("Bank");
  const [newAccBalance, setNewAccBalance] = useState("");

  const handleUpdateAccountBalance = useCallback(
    async (id, balanceVal) => {
      const num = parseFloat(String(balanceVal).replace(/[^0-9.]/g, "")) || 0;
      setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, balance: num } : a)));
      setEditingAccId(null);
      try {
        await updateAccount(id, { balance: num });
        silentRefresh();
      } catch (err) {
        setToast("Failed to update balance");
        silentRefresh();
      }
    },
    [silentRefresh]
  );

  const handleAddAccount = useCallback(async () => {
    if (!newAccName.trim()) return;
    const num = parseFloat(String(newAccBalance).replace(/[^0-9.]/g, "")) || 0;
    const created = await insertAccount({ name: newAccName.trim(), type: newAccType, balance: num });
    setNewAccName("");
    setNewAccBalance("");
    setToast("Account added");
    if (created && created.id) {
      setAccounts((prev) => [...prev, created]);
    }
    silentRefresh();
  }, [newAccName, newAccType, newAccBalance, silentRefresh]);

  const handleDeleteAccount = useCallback(
    async (id) => {
      const prevAccs = [...accounts];
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      setToast("Account deleted");

      try {
        await deleteAccount(id);
        silentRefresh();
      } catch (err) {
        console.error("Failed to delete account:", err);
        setAccounts(prevAccs);
        setToast("Failed to delete account");
      }
    },
    [accounts, silentRefresh]
  );

  /* Search, filter & sort */
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [filterMode, setFilterMode] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [sortBy, setSortBy] = useState("date-desc");

  const isThisMonth = year === now.getFullYear() && month === now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const pace = isThisMonth ? now.getDate() / daysInMonth : null;
  const monthShort = useMemo(() => MONTHS[month].slice(0, 3), [month]);

  useEffect(() => {
    if (!userPhone) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [curr, cats, accs, subs, exps] = await Promise.all([
          getSetting("currency"),
          getAllCategories(),
          getAllAccounts(),
          getAllSubscriptions(),
          getExpensesByMonth(mKey),
        ]);
        if (!cancelled) {
          setCurrency(curr || "₹");
          setCategories(cats || []);
          setAccounts(accs || []);
          setSubscriptions(subs || []);
          setMonthExpenses(exps || []);
        }
      } catch (err) {
        console.error("Failed to load DB state:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [mKey, rev, userPhone]);

  const categoryMap = useMemo(() => {
    const map = new Map();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const { totalSpent, totalInflow, netBalance, spentBy } = useMemo(() => {
    let spent = 0;
    let inflow = 0;
    const sMap = {};
    for (const e of monthExpenses) {
      if (e.type === "inflow") {
        inflow += e.amount;
      } else if (e.type === "outflow") {
        spent += e.amount;
        const key = e.catId || "none";
        sMap[key] = (sMap[key] || 0) + e.amount;
      }
    }
    return { totalSpent: spent, totalInflow: inflow, netBalance: inflow - spent, spentBy: sMap };
  }, [monthExpenses]);

  const savingsRate = useMemo(() => {
    if (totalInflow <= 0) return 0;
    return Math.max(Math.round(((totalInflow - totalSpent) / totalInflow) * 100), 0);
  }, [totalInflow, totalSpent]);

  const totalBudget = useMemo(
    () => categories.reduce((s, c) => s + (c.budget || 0), 0),
    [categories]
  );

  const totalBankBalance = useMemo(
    () => (Array.isArray(accounts) ? accounts : []).reduce((sum, a) => sum + (a.balance || 0), 0),
    [accounts]
  );

  const money = useCallback(
    (n) =>
      currency +
      Math.abs(n).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    [currency]
  );

  const processedExpenses = useMemo(() => {
    let result = [...monthExpenses];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (e) =>
          (e.note || "").toLowerCase().includes(q) ||
          (categoryMap.get(e.catId) || "").toLowerCase().includes(q) ||
          (e.mode || "").toLowerCase().includes(q)
      );
    }
    if (filterType !== "all") result = result.filter((e) => (e.type || "outflow") === filterType);
    if (filterMode !== "all") result = result.filter((e) => (e.mode || "UPI") === filterMode);
    if (filterCat !== "all") result = result.filter((e) => (e.catId || "none") === filterCat);

    result.sort((a, b) => {
      if (sortBy === "date-desc") return b.date.localeCompare(a.date);
      if (sortBy === "date-asc") return a.date.localeCompare(b.date);
      if (sortBy === "amt-desc") return b.amount - a.amount;
      if (sortBy === "amt-asc") return a.amount - b.amount;
      return 0;
    });

    return result;
  }, [monthExpenses, searchQuery, filterType, filterMode, filterCat, sortBy, categoryMap]);

  /* Paging resets itself whenever the query changes */
  const filterKey = `${searchQuery}|${filterType}|${filterMode}|${filterCat}|${sortBy}|${mKey}`;
  const [paging, setPaging] = useState({ key: filterKey, count: PAGE_STEP });
  const visibleCount = paging.key === filterKey ? paging.count : PAGE_STEP;

  const loadMore = useCallback(
    () => setPaging({ key: filterKey, count: visibleCount + PAGE_STEP }),
    [filterKey, visibleCount]
  );

  const visibleExpenses = useMemo(
    () => processedExpenses.slice(0, visibleCount),
    [processedExpenses, visibleCount]
  );

  /* Compose / edit sheet */
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [amt, setAmt] = useState("");
  const [note, setNote] = useState("");
  const [type, setType] = useState("outflow");
  const [mode, setMode] = useState("UPI");
  const [catId, setCatId] = useState("");
  const [fromAcc, setFromAcc] = useState("");
  const [toAcc, setToAcc] = useState("");
  const [customDate, setCustomDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const defaultDate = isThisMonth ? todayISO() : `${mKey}-01`;
  const date = customDate || defaultDate;

  /* Fall back to the first accounts until the user picks explicitly. */
  const effectiveFromAcc = fromAcc || accounts[0]?.id || "";
  const effectiveToAcc = toAcc || accounts[1]?.id || accounts[0]?.id || "";

  const openAddSheet = useCallback(() => {
    setEditingExpense(null);
    setAmt("");
    setNote("");
    setType("outflow");
    setMode("UPI");
    setCatId("");
    setCustomDate("");
    setSheetOpen(true);
  }, []);

  const openEditSheet = useCallback(
    (id) => {
      const expense = monthExpenses.find((e) => e.id === id);
      if (!expense) return;
      setEditingExpense(expense);
      setAmt(String(expense.amount));
      setNote(expense.note || "");
      setType(expense.type || "outflow");
      setMode(expense.mode || "UPI");
      setCatId(expense.catId === "none" ? "" : expense.catId || "");
      setCustomDate(expense.date);
      setSheetOpen(true);
    },
    [monthExpenses]
  );

  const selectedFromAccount = useMemo(
    () => accounts.find((a) => a.id === effectiveFromAcc),
    [accounts, effectiveFromAcc]
  );
  const inputAmountVal = parseFloat(String(amt).replace(/[^0-9.]/g, "")) || 0;
  const isOverBalance =
    (type === "outflow" || type === "transfer") &&
    selectedFromAccount &&
    inputAmountVal > selectedFromAccount.balance;

  const submitTransaction = useCallback(async () => {
    const value = parseFloat(String(amt).replace(/[^0-9.]/g, ""));
    if (!value || value <= 0 || isSubmitting) return;

    setIsSubmitting(true);
    const fallbackNote =
      type === "transfer" ? "Cash Withdrawal / Transfer" : type === "inflow" ? "Income" : "Expense";
    const targetDate = date || defaultDate;

    setSheetOpen(false);

    if (editingExpense) {
      setMonthExpenses((prev) =>
        prev.map((e) =>
          e.id === editingExpense.id
            ? { ...e, amount: value, note: note.trim() || fallbackNote, type, mode, catId, date: targetDate }
            : e
        )
      );
      setToast("Transaction updated");

      try {
        await updateExpense(editingExpense.id, {
          amount: value,
          note: note.trim() || fallbackNote,
          type,
          mode,
          catId,
          date: targetDate,
        });
        await silentRefresh();
      } catch (err) {
        setToast("Failed to save transaction changes");
        bump();
      } finally {
        setIsSubmitting(false);
        setEditingExpense(null);
        setAmt("");
        setNote("");
      }
    } else {
      const tempId = "temp_" + Date.now();
      const newTx = {
        id: tempId,
        amount: value,
        note: note.trim() || fallbackNote,
        type,
        mode,
        catId: catId || "none",
        fromAccount: effectiveFromAcc,
        toAccount: effectiveToAcc,
        date: targetDate,
      };

      setMonthExpenses((prev) => [newTx, ...prev]);
      setToast("Transaction added");

      try {
        await insertExpense({
          amount: value,
          note: note.trim() || fallbackNote,
          type,
          mode,
          catId,
          fromAccount: effectiveFromAcc,
          toAccount: effectiveToAcc,
          date: targetDate,
        });
        await silentRefresh();
      } catch (err) {
        setToast("Failed to add transaction");
        setMonthExpenses((prev) => prev.filter((e) => e.id !== tempId));
      } finally {
        setIsSubmitting(false);
        setAmt("");
        setNote("");
      }
    }
  }, [amt, note, type, mode, catId, effectiveFromAcc, effectiveToAcc, date, defaultDate, editingExpense, isSubmitting, silentRefresh, bump]);

  const applyPreset = useCallback((preset) => {
    setAmt(String(preset.amount));
    setNote(preset.note);
    setType(preset.type);
    setMode(preset.mode);
  }, []);

  const removeExpense = useCallback(
    async (id) => {
      const prevExpenses = [...monthExpenses];
      setMonthExpenses((prev) => prev.filter((e) => e.id !== id));
      setToast("Transaction deleted");

      try {
        await deleteExpense(id);
        silentRefresh();
      } catch (err) {
        console.error("Failed to delete transaction:", err);
        setMonthExpenses(prevExpenses);
        setToast("Failed to delete transaction");
      }
    },
    [monthExpenses, silentRefresh]
  );

  /* Dropdown options */
  const paymentModeOptions = useMemo(
    () => PAYMENT_MODES.map((pm) => ({ value: pm, label: pm })),
    []
  );

  const accountOptions = useMemo(
    () =>
      accounts.map((a) => ({
        value: a.id,
        label: `${a.name} · ${currency}${a.balance.toLocaleString()}`,
      })),
    [accounts, currency]
  );

  const categoryOptions = useMemo(
    () => [
      ...categories.map((c) => ({ value: c.id, label: `${getCategoryIcon(c.name)} ${c.name}` })),
      { value: "", label: "🏷️ Unassigned" },
    ],
    [categories]
  );

  const filterCategoryOptions = useMemo(
    () => [
      { value: "all", label: "All Categories" },
      ...categories.map((c) => ({ value: c.id, label: `${getCategoryIcon(c.name)} ${c.name}` })),
      { value: "none", label: "🏷️ Unassigned" },
    ],
    [categories]
  );

  const sortOptions = useMemo(
    () => [
      { value: "date-desc", label: "Newest first" },
      { value: "date-asc", label: "Oldest first" },
      { value: "amt-desc", label: "Largest first" },
      { value: "amt-asc", label: "Smallest first" },
    ],
    []
  );

  const currencyOptions = useMemo(
    () =>
      [
        { value: "₹", label: "₹  Rupee" },
        { value: "$", label: "$  Dollar" },
        { value: "£", label: "£  Pound" },
        { value: "€", label: "€  Euro" },
        { value: "¥", label: "¥  Yen" },
        { value: "R$", label: "R$  Real" },
        { value: "kr ", label: "kr  Krona" },
      ],
    []
  );

  /* Budgets */
  const [editing, setEditing] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [newBudget, setNewBudget] = useState("");

  const handleSetBudget = useCallback(
    async (id, v) => {
      const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^0-9.]/g, "")) || 0;
      setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, budget: n } : c)));
      try {
        await updateCategory(id, { budget: n });
        silentRefresh();
      } catch (err) {
        silentRefresh();
      }
    },
    [silentRefresh]
  );

  const renameCat = useCallback(
    async (id, name) => {
      setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
      try {
        await updateCategory(id, { name });
        silentRefresh();
      } catch (err) {
        silentRefresh();
      }
    },
    [silentRefresh]
  );

  const addCat = useCallback(async () => {
    if (!newCat.trim()) return;
    const bVal = parseFloat(String(newBudget).replace(/[^0-9.]/g, "")) || 0;
    const created = await insertCategory({
      name: newCat.trim(),
      budget: bVal,
    });
    setNewCat("");
    setNewBudget("");
    setToast("Category added");
    if (created && created.id) {
      setCategories((prev) => [...prev, created]);
    }
    silentRefresh();
  }, [newCat, newBudget, silentRefresh]);

  const removeCat = useCallback(
    async (id) => {
      const prevCats = [...categories];
      setCategories((prev) => prev.filter((c) => c.id !== id));
      setToast("Category deleted");

      try {
        await deleteCategory(id);
        silentRefresh();
      } catch (err) {
        console.error("Failed to delete category:", err);
        setCategories(prevCats);
        setToast("Failed to delete category");
      }
    },
    [categories, silentRefresh]
  );

  const handleCurrencyChange = useCallback(
    async (value) => {
      setCurrency(value);
      try {
        await setSetting("currency", value);
        silentRefresh();
      } catch (err) {
        bump();
      }
    },
    [silentRefresh, bump]
  );

  /* Backup & restore */
  const handleExportJSON = useCallback(async () => {
    const json = await exportDataAsJSON();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ledgerly_backup_${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleExportCSV = useCallback(async () => {
    const csv = await exportDataAsCSV();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ledgerly_${mKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [mKey]);

  const handleImport = useCallback(
    (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (evt) => {
        const ok = await importDataFromJSON(evt.target.result);
        setToast(ok ? "Backup restored" : "Couldn't read that backup file");
        if (ok) bump();
      };
      reader.readAsText(file);
      e.target.value = "";
    },
    [bump]
  );

  const [confirmClear, setConfirmClear] = useState(false);
  const clearAll = useCallback(async () => {
    await resetAll();
    setConfirmClear(false);
    setToast("All data erased");
    bump();
  }, [bump]);

  const sortedCats = useMemo(
    () =>
      [...categories].sort((a, b) => {
        const ra = a.budget ? (spentBy[a.id] || 0) / a.budget : 0;
        const rb = b.budget ? (spentBy[b.id] || 0) / b.budget : 0;
        return rb - ra;
      }),
    [categories, spentBy]
  );

  const handleLogout = () => {
    logoutUser();
    setUserPhoneState("");
  };

  const changeTab = useCallback(
    (next) => {
      const targetPath = next === "overview" ? "/" : `/${next}`;
      navigate(targetPath);
      window.scrollTo({ top: 0 });
    },
    [navigate]
  );

  if (isInitializing) {
    return <LoadingScreen message="Setting up your ledger…" />;
  }

  if (!userPhone) {
    return (
      <MobileAuthModal
        onLoginSuccess={(p) => setUserPhoneState(p)}
        defaultPhone={getLastUsedPhone()}
      />
    );
  }

  const activeTab = TABS.find((t) => t.id === tab) || TABS[0];

  return (
    <div className="ios-app">
      <Navbar
        title={tab === "overview" ? "Ledgerly" : activeTab.title}
        subtitle={tab === "overview" ? MONTHS[month] + " summary" : null}
        year={year}
        month={month}
        setYear={setYear}
        setMonth={setMonth}
        theme={theme}
        toggleTheme={toggleTheme}
        onRefresh={silentRefresh}
        showMonthStrip={tab !== "settings"}
      />

      <main className="ios-shell ios-main">
        <Routes>
          <Route
            path="/"
            element={
              loading ? (
                <OverviewSkeleton />
              ) : (
                <>
                  <HeroHeader
                    totalSpent={totalSpent}
                    totalInflow={totalInflow}
                    netBalance={netBalance}
                    savingsRate={savingsRate}
                    totalBudget={totalBudget}
                    money={money}
                    pace={pace}
                    daysInMonth={daysInMonth}
                    nowDate={now.getDate()}
                  />
                  <CashflowBarChart
                    expenses={monthExpenses}
                    month={month}
                    year={year}
                    currency={currency}
                  />
                  <DonutChart categories={categories} spentBy={spentBy} currency={currency} />
                </>
              )
            }
          />
          <Route path="/overview" element={<Navigate to="/" replace />} />
          <Route
            path="/accounts"
            element={
              loading ? (
                <AccountsSkeleton />
              ) : (
                <>
                  <AccountList
                    accounts={accounts}
                    totalBankBalance={totalBankBalance}
                    money={money}
                    editingAccounts={editingAccounts}
                    setEditingAccounts={setEditingAccounts}
                    editingAccId={editingAccId}
                    setEditingAccId={setEditingAccId}
                    editingAccBal={editingAccBal}
                    setEditingAccBal={setEditingAccBal}
                    newAccName={newAccName}
                    setNewAccName={setNewAccName}
                    newAccType={newAccType}
                    setNewAccType={setNewAccType}
                    newAccBalance={newAccBalance}
                    setNewAccBalance={setNewAccBalance}
                    handleUpdateAccountBalance={handleUpdateAccountBalance}
                    handleAddAccount={handleAddAccount}
                    handleDeleteAccount={handleDeleteAccount}
                  />
                  <RecurringBills
                    subscriptions={subscriptions}
                    money={money}
                    editingSubs={editingSubs}
                    setEditingSubs={setEditingSubs}
                    newSubName={newSubName}
                    setNewSubName={setNewSubName}
                    newSubAmount={newSubAmount}
                    setNewSubAmount={setNewSubAmount}
                    newSubMode={newSubMode}
                    setNewSubMode={setNewSubMode}
                    newSubDueDay={newSubDueDay}
                    setNewSubDueDay={setNewSubDueDay}
                    paymentModeOptions={paymentModeOptions}
                    handleAddSubscription={handleAddSubscription}
                    handleDeleteSubscription={handleDeleteSubscription}
                    onLogBill={handleLogBill}
                  />
                </>
              )
            }
          />
          <Route
            path="/budgets"
            element={
              loading ? (
                <BudgetsSkeleton />
              ) : (
                <CategoryBudgets
                  sortedCats={sortedCats}
                  spentBy={spentBy}
                  money={money}
                  editing={editing}
                  setEditing={setEditing}
                  renameCat={renameCat}
                  handleSetBudget={handleSetBudget}
                  removeCat={removeCat}
                  newCat={newCat}
                  setNewCat={setNewCat}
                  newBudget={newBudget}
                  setNewBudget={setNewBudget}
                  addCat={addCat}
                />
              )
            }
          />
          <Route
            path="/activity"
            element={
              <TransactionList
                MONTHS={MONTHS}
                month={month}
                processedExpenses={processedExpenses}
                monthExpenses={monthExpenses}
                money={money}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                filterType={filterType}
                setFilterType={setFilterType}
                filterMode={filterMode}
                setFilterMode={setFilterMode}
                filterCat={filterCat}
                setFilterCat={setFilterCat}
                sortBy={sortBy}
                setSortBy={setSortBy}
                loading={loading}
                visibleExpenses={visibleExpenses}
                categoryMap={categoryMap}
                monthShort={monthShort}
                removeExpense={removeExpense}
                onEditExpense={openEditSheet}
                filterCategoryOptions={filterCategoryOptions}
                paymentModeOptions={paymentModeOptions}
                sortOptions={sortOptions}
                hasMore={visibleCount < processedExpenses.length}
                onLoadMore={loadMore}
              />
            }
          />
          <Route
            path="/settings"
            element={
              <ExportImportFooter
                currency={currency}
                handleCurrencyChange={handleCurrencyChange}
                currencyOptions={currencyOptions}
                handleExportCSV={handleExportCSV}
                handleExportJSON={handleExportJSON}
                fileInputRef={fileInputRef}
                handleImport={handleImport}
                confirmClear={confirmClear}
                setConfirmClear={setConfirmClear}
                handleResetAll={clearAll}
                dbProviderName={getActiveDbProviderName()}
                userPhone={userPhone}
                onLogout={handleLogout}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <button className="ios-fab" onClick={openAddSheet} aria-label="Add transaction">
        <AddRoundedIcon style={{ fontSize: 30 }} />
      </button>

      <TabBar active={tab} onChange={changeTab} />

      {toast && <div className="toast">{toast}</div>}

      <TransactionModal
        isOpen={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
          setEditingExpense(null);
        }}
        isEditing={Boolean(editingExpense)}
        onSubmit={submitTransaction}
        isSubmitting={isSubmitting}
        type={type}
        setType={setType}
        amt={amt}
        setAmt={setAmt}
        note={note}
        setNote={setNote}
        mode={mode}
        setMode={setMode}
        catId={catId}
        setCatId={setCatId}
        fromAcc={effectiveFromAcc}
        setFromAcc={setFromAcc}
        toAcc={effectiveToAcc}
        setToAcc={setToAcc}
        setCustomDate={setCustomDate}
        date={date}
        currency={currency}
        loading={loading}
        isOverBalance={isOverBalance}
        selectedFromAccount={selectedFromAccount}
        money={money}
        categoryOptions={categoryOptions}
        accountOptions={accountOptions}
        paymentModeOptions={paymentModeOptions}
        quickPresets={QUICK_PRESETS}
        applyPreset={applyPreset}
      />
    </div>
  );
}
