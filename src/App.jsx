import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useLocation, useNavigate, Routes, Route, Navigate } from "react-router-dom";
import "./App.css";
import Navbar from "./components/Navbar";
import TabBar from "./components/TabBar";
import { TABS } from "./constants/tabs";
import {
  MONTHS,
  PAYMENT_MODES,
  QUICK_PRESETS,
  getCategoryIcon,
  keyOf,
  todayISO,
  parseAmount,
} from "./constants/ledger";
import HeroHeader from "./components/HeroHeader";
import AccountList from "./components/AccountList";
import SavingsGoals from "./components/SavingsGoals";
import CategoryBudgets from "./components/CategoryBudgets";
import CashflowBarChart from "./components/CashflowBarChart";
import DonutChart from "./components/DonutChart";
import RecurringBills from "./components/RecurringBills";
import TransactionModal from "./components/TransactionModal";
import TransactionList from "./components/TransactionList";
import ExportImportFooter from "./components/ExportImportFooter";
import LoadingScreen from "./components/LoadingScreen";
import ErrorBoundary from "./components/ErrorBoundary";
import SegmentedControl from "./components/SegmentedControl";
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
  updateSubscription,
  deleteSubscription,
  getAllSavingsGoals,
  insertSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
} from "./db";

const PAGE_STEP = 15;

/* ------------------------------------------------------------------ */
/*  Sign-in / Register screen                                          */
/* ------------------------------------------------------------------ */

function MobileAuthModal({ onLoginSuccess, defaultPhone }) {
  const [authMode, setAuthMode] = useState(defaultPhone ? "login" : "register");
  const [phone, setPhone] = useState(defaultPhone || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isRegister = authMode === "register";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const cleanPhone = phone.trim();
    if (cleanPhone.length < 8) {
      setError("Enter a valid mobile number (at least 8 digits).");
      return;
    }
    if (password.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    if (isRegister && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      await loginWithMobile(cleanPhone, password, authMode);
      onLoginSuccess(cleanPhone);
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
        <h1 className="auth-title">{isRegister ? "Create your ledger" : "Welcome back"}</h1>
        <p className="auth-sub">
          {isRegister
            ? "Pick a mobile number and password to start a private ledger."
            : "Enter your mobile number and password to unlock your ledger."}
        </p>

        <div style={{ marginBottom: 14 }}>
          <SegmentedControl
            value={authMode}
            onChange={(val) => {
              setAuthMode(val);
              setError("");
            }}
            ariaLabel="Authentication mode"
            options={[
              { value: "login", label: "Sign In" },
              { value: "register", label: "Create Account" },
            ]}
          />
        </div>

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
              autoFocus={!defaultPhone}
              aria-label="Mobile number"
            />
            <input
              type="password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              placeholder="Password (min 4 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus={Boolean(defaultPhone)}
              aria-label="Password"
            />
            {isRegister && (
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Confirm password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                aria-label="Confirm password"
              />
            )}
          </div>

          {error && (
            <div className="auth-error">
              <ErrorOutlineRoundedIcon style={{ fontSize: 17 }} />
              {error}
            </div>
          )}

          <button type="submit" className="ios-btn block" disabled={busy}>
            {busy ? "Please wait…" : isRegister ? "Create Account" : "Sign In"}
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
  const [savingsGoals, setSavingsGoals] = useState([]);
  const [monthExpenses, setMonthExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  const mKey = keyOf(year, month);

  useEffect(() => {
    let mounted = true;
    async function boot() {
      try {
        await initDB();
        if (mounted) setUserPhoneState(getUserPhone());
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

  const silentRefresh = useCallback(async () => {
    if (!userPhone) return;
    try {
      const [curr, cats, accs, subs, goals, exps] = await Promise.all([
        getSetting("currency"),
        getAllCategories(),
        getAllAccounts(),
        getAllSubscriptions(),
        getAllSavingsGoals(),
        getExpensesByMonth(mKey),
      ]);
      setCurrency(curr || "₹");
      setCategories(cats || []);
      setAccounts(accs || []);
      setSubscriptions(subs || []);
      setSavingsGoals(goals || []);
      setMonthExpenses(exps || []);
    } catch (err) {
      console.error("Silent refresh error:", err);
      if (!getUserPhone()) {
        setUserPhoneState("");
      }
    }
  }, [mKey, userPhone]);

  /* Subscriptions */
  const [editingSubs, setEditingSubs] = useState(false);
  const [newSubName, setNewSubName] = useState("");
  const [newSubAmount, setNewSubAmount] = useState("");
  const [newSubMode, setNewSubMode] = useState("UPI");
  const [newSubDueDay, setNewSubDueDay] = useState("1");
  const [newSubCatId, setNewSubCatId] = useState("");

  const handleAddSubscription = async () => {
    if (!newSubName.trim()) return;
    const amtVal = parseAmount(newSubAmount);
    if (amtVal <= 0) return;
    const created = await insertSubscription({
      name: newSubName.trim(),
      amount: amtVal,
      catId: newSubCatId || null,
      mode: newSubMode,
      dueDay: Math.min(31, Math.max(1, parseInt(newSubDueDay, 10) || 1)),
    });
    setNewSubName("");
    setNewSubAmount("");
    setNewSubCatId("");
    setToast("Bill added");
    if (created && created.id) {
      setSubscriptions((prev) => [...prev, created]);
    }
    silentRefresh();
  };

  const handleUpdateSubscription = async (id, fields) => {
    setSubscriptions((prev) => prev.map((s) => (s.id === id ? { ...s, ...fields } : s)));
    try {
      await updateSubscription(id, fields);
      setToast("Bill updated");
      silentRefresh();
    } catch (err) {
      console.error("Failed to update bill:", err);
      setToast("Failed to update bill");
      silentRefresh();
    }
  };

  const handleDeleteSubscription = async (id) => {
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
  };

  const handleLogBill = async (sub, fromAccountId = "") => {
    setToast(`Logging ${sub.name}…`);
    try {
      await insertExpense({
        amount: sub.amount,
        note: `${sub.name} Bill`,
        type: "outflow",
        mode: sub.mode,
        catId: sub.catId || "",
        fromAccount: fromAccountId || accounts[0]?.id || "",
        date: todayISO(),
      });
      setToast(`Logged ${sub.name}`);
      silentRefresh();
    } catch {
      setToast("Failed to log bill");
    }
  };

  /* Savings Goals */
  const [editingGoals, setEditingGoals] = useState(false);

  const handleAddGoal = async (payload) => {
    const created = await insertSavingsGoal(payload);
    setToast("Goal added");
    if (created && created.id) {
      setSavingsGoals((prev) => [...prev, created]);
    }
    silentRefresh();
  };

  const handleUpdateGoal = async (id, fields) => {
    setSavingsGoals((prev) => prev.map((g) => (g.id === id ? { ...g, ...fields } : g)));
    try {
      await updateSavingsGoal(id, fields);
      setToast("Goal updated");
      silentRefresh();
    } catch {
      setToast("Failed to update goal");
      silentRefresh();
    }
  };

  const handleDeleteGoal = async (id) => {
    const prevGoals = [...savingsGoals];
    setSavingsGoals((prev) => prev.filter((g) => g.id !== id));
    setToast("Goal deleted");
    try {
      await deleteSavingsGoal(id);
      silentRefresh();
    } catch {
      setSavingsGoals(prevGoals);
      setToast("Failed to delete goal");
    }
  };

  /* Accounts */
  const [editingAccounts, setEditingAccounts] = useState(false);
  const [editingAccId, setEditingAccId] = useState(null);
  const [editingAccBal, setEditingAccBal] = useState("");
  const [newAccName, setNewAccName] = useState("");
  const [newAccType, setNewAccType] = useState("Bank");
  const [newAccBalance, setNewAccBalance] = useState("");

  const handleUpdateAccountBalance = async (id, balanceVal) => {
    const num = parseAmount(balanceVal, { allowNegative: true });
    setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, balance: num } : a)));
    setEditingAccId(null);
    try {
      await updateAccount(id, { balance: num });
      silentRefresh();
    } catch {
      setToast("Failed to update balance");
      silentRefresh();
    }
  };

  const handleAddAccount = async () => {
    if (!newAccName.trim()) return;
    const num = parseAmount(newAccBalance, { allowNegative: true });
    const created = await insertAccount({ name: newAccName.trim(), type: newAccType, balance: num });
    setNewAccName("");
    setNewAccBalance("");
    setToast("Account added");
    if (created && created.id) {
      setAccounts((prev) => [...prev, created]);
    }
    silentRefresh();
  };

  const handleDeleteAccount = async (id) => {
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
  };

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
        const [curr, cats, accs, subs, goals, exps] = await Promise.all([
          getSetting("currency"),
          getAllCategories(),
          getAllAccounts(),
          getAllSubscriptions(),
          getAllSavingsGoals(),
          getExpensesByMonth(mKey),
        ]);
        if (!cancelled) {
          setCurrency(curr || "₹");
          setCategories(cats || []);
          setAccounts(accs || []);
          setSubscriptions(subs || []);
          setSavingsGoals(goals || []);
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
          (e.mode || "").toLowerCase().includes(q) ||
          (e.tags || "").toLowerCase().includes(q)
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
  const [tags, setTags] = useState("");
  const [customDate, setCustomDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const defaultDate = isThisMonth ? todayISO() : `${mKey}-01`;
  const date = customDate || defaultDate;

  /* Fall back to the first accounts until the user picks explicitly. */
  const effectiveFromAcc = fromAcc || accounts[0]?.id || "";
  const effectiveToAcc = toAcc || accounts[1]?.id || accounts[0]?.id || "";

  const openAddSheet = () => {
    setEditingExpense(null);
    setAmt("");
    setNote("");
    setType("outflow");
    setMode("UPI");
    setCatId("");
    setFromAcc("");
    setToAcc("");
    setTags("");
    setCustomDate("");
    setSheetOpen(true);
  };

  const openEditSheet = (id) => {
    const expense = monthExpenses.find((e) => e.id === id);
    if (!expense) return;
    setEditingExpense(expense);
    setAmt(String(expense.amount));
    setNote(expense.note || "");
    setType(expense.type || "outflow");
    setMode(expense.mode || "UPI");
    setCatId(expense.catId === "none" ? "" : expense.catId || "");
    setFromAcc(expense.fromAccount || "");
    setToAcc(expense.toAccount || "");
    setTags(expense.tags || "");
    setCustomDate(expense.date);
    setSheetOpen(true);
  };

  const selectedFromAccount = useMemo(
    () => accounts.find((a) => a.id === effectiveFromAcc),
    [accounts, effectiveFromAcc]
  );
  const inputAmountVal = parseAmount(amt);
  const isOverBalance =
    (type === "outflow" || type === "transfer") &&
    selectedFromAccount &&
    selectedFromAccount.type !== "Credit Card" &&
    inputAmountVal > selectedFromAccount.balance;

  const submitTransaction = async () => {
    const value = parseAmount(amt);
    if (!value || value <= 0 || isSubmitting) return;

    setIsSubmitting(true);
    const fallbackNote =
      type === "transfer" ? "Cash Withdrawal / Transfer" : type === "inflow" ? "Income" : "Expense";
    const targetDate = date || defaultDate;
    const payload = {
      amount: value,
      note: note.trim() || fallbackNote,
      type,
      mode,
      catId: type === "transfer" ? "" : catId,
      fromAccount: type === "inflow" ? "" : effectiveFromAcc,
      toAccount: type === "outflow" ? "" : effectiveToAcc,
      tags: tags.trim(),
      date: targetDate,
    };

    setSheetOpen(false);

    if (editingExpense) {
      setMonthExpenses((prev) =>
        prev.map((e) =>
          e.id === editingExpense.id
            ? { ...e, ...payload, catId: payload.catId || "none" }
            : e
        )
      );
      setToast("Transaction updated");

      try {
        await updateExpense(editingExpense.id, payload);
        await silentRefresh();
      } catch {
        setToast("Failed to save transaction changes");
        bump();
      } finally {
        setIsSubmitting(false);
        setEditingExpense(null);
        setAmt("");
        setNote("");
        setTags("");
      }
    } else {
      const tempId = "temp_" + Date.now();
      const newTx = {
        id: tempId,
        ...payload,
        catId: payload.catId || "none",
      };

      setMonthExpenses((prev) => [newTx, ...prev]);
      setToast("Transaction added");

      try {
        await insertExpense(payload);
        await silentRefresh();
      } catch {
        setToast("Failed to add transaction");
        setMonthExpenses((prev) => prev.filter((e) => e.id !== tempId));
      } finally {
        setIsSubmitting(false);
        setAmt("");
        setNote("");
        setTags("");
      }
    }
  };

  const applyPreset = (preset) => {
    setAmt(String(preset.amount));
    setNote(preset.note);
    setType(preset.type);
    setMode(preset.mode);
  };

  const removeExpense = async (id) => {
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
  };

  /* Dropdown options */
  const paymentModeOptions = useMemo(
    () => PAYMENT_MODES.map((pm) => ({ value: pm, label: pm })),
    []
  );

  const accountOptions = useMemo(
    () =>
      accounts.map((a) => ({
        value: a.id,
        label: `${a.name} · ${a.balance < 0 ? "−" : ""}${currency}${Math.abs(a.balance).toLocaleString()}`,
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
    () => [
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

  const handleSetBudget = async (id, v) => {
    const n = parseAmount(v);
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, budget: n } : c)));
    try {
      await updateCategory(id, { budget: n });
      silentRefresh();
    } catch {
      silentRefresh();
    }
  };

  const renameCat = async (id, name) => {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
    try {
      await updateCategory(id, { name });
      silentRefresh();
    } catch {
      silentRefresh();
    }
  };

  const addCat = async () => {
    if (!newCat.trim()) return;
    const bVal = parseAmount(newBudget);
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
  };

  const removeCat = async (id) => {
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
  };

  const handleCurrencyChange = async (value) => {
    setCurrency(value);
    try {
      await setSetting("currency", value);
      silentRefresh();
    } catch {
      bump();
    }
  };

  /* Backup & restore */
  const handleExportJSON = async () => {
    try {
      const json = await exportDataAsJSON();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ledgerly_backup_${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setToast(err.message || "Export failed");
    }
  };

  const handleExportCSV = async () => {
    try {
      const csv = await exportDataAsCSV(mKey);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ledgerly_${mKey}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setToast(err.message || "CSV export failed");
    }
  };

  const handleImport = (e) => {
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
  };

  const [confirmClear, setConfirmClear] = useState(false);
  const clearAll = async () => {
    try {
      await resetAll();
      setConfirmClear(false);
      setToast("All data erased");
      bump();
    } catch (err) {
      setConfirmClear(false);
      setToast(err.message || "Failed to reset data");
    }
  };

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
        <ErrorBoundary>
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
                      key={`${year}-${month}`}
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
                    <SavingsGoals
                      goals={savingsGoals}
                      money={money}
                      editingGoals={editingGoals}
                      setEditingGoals={setEditingGoals}
                      onAddGoal={handleAddGoal}
                      onUpdateGoal={handleUpdateGoal}
                      onDeleteGoal={handleDeleteGoal}
                    />
                    <RecurringBills
                      subscriptions={subscriptions}
                      monthExpenses={monthExpenses}
                      categories={categories}
                      categoryOptions={categoryOptions}
                      accountOptions={accountOptions}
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
                      newSubCatId={newSubCatId}
                      setNewSubCatId={setNewSubCatId}
                      paymentModeOptions={paymentModeOptions}
                      handleAddSubscription={handleAddSubscription}
                      handleUpdateSubscription={handleUpdateSubscription}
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
        </ErrorBoundary>
      </main>

      <button type="button" className="ios-fab" onClick={openAddSheet} aria-label="Add transaction">
        <AddRoundedIcon style={{ fontSize: 30 }} />
      </button>

      <TabBar active={tab} onChange={changeTab} />

      {toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}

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
        tags={tags}
        setTags={setTags}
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
