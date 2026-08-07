import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import "./App.css";
import {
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
} from "./db";

/* ------------------------------------------------------------------ */
/*  Constants & Category Icons                                         */
/* ------------------------------------------------------------------ */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const PAYMENT_MODES = [
  "UPI", "Credit Card", "Debit Card", "Cash", "Net Banking", "Bank Transfer", "Other"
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
};

const getCategoryIcon = (name) => CATEGORY_ICONS[name] || "🏷️";

const pad = (n) => String(n).padStart(2, "0");
const keyOf = (y, m) => `${y}-${pad(m + 1)}`;
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/* ------------------------------------------------------------------ */
/*  Modern Custom Select Component                                     */
/* ------------------------------------------------------------------ */

const CustomSelect = React.memo(function CustomSelect({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const [opensUp, setOpensUp] = useState(false);
  const containerRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open || !containerRef.current || !menuRef.current) return;
    const triggerRect = containerRef.current.getBoundingClientRect();
    const menuHeight = menuRef.current.offsetHeight;
    const spaceBelow = window.innerHeight - triggerRect.bottom - 8;
    const spaceAbove = triggerRect.top - 8;
    setOpensUp(spaceBelow < menuHeight && spaceAbove > spaceBelow);
  }, [open]);

  const selectedOption = useMemo(
    () => options.find((o) => String(o.value) === String(value)) || options[0],
    [options, value]
  );

  return (
    <div className="custom-select-wrap" ref={containerRef} aria-label={ariaLabel}>
      <button
        type="button"
        className={`custom-select-trigger ${open ? "is-open" : ""}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="select-val">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span className="chevron">▾</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          className={`custom-select-menu${opensUp ? " opens-up" : ""}`}
        >
          {options.map((opt) => (
            <div
              key={opt.value}
              className={`custom-select-option ${String(opt.value) === String(value) ? "selected" : ""}`}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
            >
              <span>{opt.label}</span>
              {String(opt.value) === String(value) && <span className="check">✓</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  Gauge Component                                                    */
/* ------------------------------------------------------------------ */

const Gauge = React.memo(function Gauge({ spent, budget, pace, tall }) {
  const ratio = budget > 0 ? spent / budget : 0;
  const over = ratio > 1;
  const fill = Math.min(ratio, 1) * 100;
  return (
    <div className={"gauge" + (tall ? " gauge-tall" : "")}>
      <div className="gauge-track" />
      <div
        className={"gauge-fill" + (over ? " is-over" : "")}
        style={{ width: `${budget > 0 ? fill : 0}%` }}
      />
      {pace != null && budget > 0 && (
        <div className="gauge-pace" style={{ left: `${pace * 100}%` }} />
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  Donut Chart Component                                             */
/* ------------------------------------------------------------------ */

const DonutChart = React.memo(function DonutChart({ categories, spentBy, currency }) {
  const chartData = useMemo(() => {
    const colors = ["#10B981", "#3B82F6", "#8B5CF6", "#EC4899", "#F59E0B", "#06B6D4", "#6366F1"];
    let total = 0;
    const items = categories
      .map((c, i) => {
        const spent = spentBy[c.id] || 0;
        total += spent;
        return { name: c.name, spent, color: colors[i % colors.length] };
      })
      .filter((item) => item.spent > 0);

    if (total === 0) return { total: 0, items: [] };

    let cumulativePercent = 0;
    const slices = items.map((item) => {
      const percent = item.spent / total;
      const offset = cumulativePercent;
      cumulativePercent += percent;
      return { ...item, percent, offset };
    });

    return { total, items: slices };
  }, [categories, spentBy]);

  if (chartData.total === 0) {
    return <div className="empty" style={{ padding: "20px 0" }}>No category spending logged yet.</div>;
  }

  const radius = 38;
  const strokeWidth = 14;
  const center = 50;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="chart-container">
      <div className="donut-wrapper">
        <svg viewBox="0 0 100 100" className="donut-svg">
          {chartData.items.map((item, idx) => (
            <circle
              key={idx}
              cx={center}
              cy={center}
              r={radius}
              fill="transparent"
              stroke={item.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${item.percent * circumference} ${circumference}`}
              strokeDashoffset={-item.offset * circumference}
              transform="rotate(-90 50 50)"
            />
          ))}
        </svg>
        <div className="donut-total">
          <div className="lbl">Outflow</div>
          <div className="num" style={{ fontWeight: 700, fontSize: 13 }}>
            {currency}{chartData.total.toLocaleString()}
          </div>
        </div>
      </div>
      <div className="chart-legend">
        {chartData.items.map((item, idx) => (
          <div className="legend-item" key={idx}>
            <span className="legend-dot" style={{ background: item.color }} />
            <span className="legend-name">
              {getCategoryIcon(item.name)} {item.name}
            </span>
            <span className="legend-val num">
              {currency}{item.spent.toLocaleString()} ({Math.round(item.percent * 100)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  Daily Cashflow Activity Bar Chart                                  */
/* ------------------------------------------------------------------ */

const CashflowBarChart = React.memo(function CashflowBarChart({ expenses, month, year, currency }) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dailyData = useMemo(() => {
    const days = Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      inflow: 0,
      outflow: 0,
    }));
    for (const e of expenses) {
      const d = parseInt(e.date.slice(8), 10);
      if (d >= 1 && d <= daysInMonth) {
        if (e.type === "inflow") {
          days[d - 1].inflow += e.amount;
        } else {
          days[d - 1].outflow += e.amount;
        }
      }
    }
    const maxVal = Math.max(...days.map((d) => Math.max(d.inflow, d.outflow)), 100);
    return { days, maxVal };
  }, [expenses, daysInMonth]);

  const [activeDay, setActiveDay] = useState(null);

  return (
    <div className="bar-chart-card">
      <div className="bar-chart-header">
        <div className="lbl">Daily Activity Visualization</div>
        <div className="bar-legend">
          <span className="legend-pill inflow">● Inflow</span>
          <span className="legend-pill outflow">● Outflow</span>
        </div>
      </div>
      <div className="bar-chart-body">
        {dailyData.days.map((d) => {
          const inH = (d.inflow / dailyData.maxVal) * 100;
          const outH = (d.outflow / dailyData.maxVal) * 100;
          const isHovered = activeDay === d.day;
          return (
            <div
              key={d.day}
              className={`bar-group ${isHovered ? "active" : ""}`}
              onMouseEnter={() => setActiveDay(d.day)}
              onMouseLeave={() => setActiveDay(null)}
            >
              <div className="bar-track">
                {d.inflow > 0 && (
                  <div
                    className="bar-fill inflow"
                    style={{ height: `${Math.max(inH, 12)}%` }}
                  />
                )}
                {d.outflow > 0 && (
                  <div
                    className="bar-fill outflow"
                    style={{ height: `${Math.max(outH, 12)}%` }}
                  />
                )}
              </div>
              <div className="bar-day-label">{d.day}</div>
            </div>
          );
        })}
      </div>
      {activeDay && (
        <div className="bar-tooltip">
          <span>Day {activeDay}:</span>
          <span className="pos">
            +{currency}{dailyData.days[activeDay - 1].inflow.toLocaleString()}
          </span>
          <span className="neg">
            −{currency}{dailyData.days[activeDay - 1].outflow.toLocaleString()}
          </span>
        </div>
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  Category Edit Row Component                                       */
/* ------------------------------------------------------------------ */

const CategoryEditRow = React.memo(function CategoryEditRow({
  category,
  onRename,
  onSetBudget,
  onRemove,
}) {
  const [name, setName] = useState(category.name);
  const [budget, setBudget] = useState(String(category.budget));

  const handleNameBlur = () => {
    if (name.trim() !== category.name) {
      onRename(category.id, name.trim());
    }
  };

  const handleBudgetBlur = () => {
    const val = parseFloat(String(budget).replace(/[^0-9.]/g, "")) || 0;
    if (val !== category.budget) {
      onSetBudget(category.id, val);
    }
  };

  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <input
        className="edit-in"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={handleNameBlur}
        aria-label="Category name"
      />
      <input
        className="edit-in num w-amt"
        inputMode="decimal"
        value={budget}
        onChange={(e) => setBudget(e.target.value)}
        onBlur={handleBudgetBlur}
        aria-label="Monthly budget"
      />
      <button
        className="x"
        onClick={() => onRemove(category.id)}
        aria-label={"Remove " + category.name}
      >
        ✕
      </button>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  Expense Row Component                                             */
/* ------------------------------------------------------------------ */

const ExpenseRow = React.memo(function ExpenseRow({
  expense,
  categoryName,
  monthShort,
  formattedAmount,
  onRemove,
  onEdit,
}) {
  const isInflow = expense.type === "inflow";
  const catIcon = getCategoryIcon(categoryName);

  return (
    <div className={`row ${isInflow ? "is-inflow" : ""}`}>
      <div className="row-icon">{isInflow ? "💰" : catIcon}</div>
      <div className="d num">
        {expense.date.slice(8)}&nbsp;{monthShort}
      </div>
      <div className="n">
        <span className="note-text">{expense.note}</span>
        <span className="type-tag">{isInflow ? "INFLOW" : "OUTFLOW"}</span>
      </div>
      <div className="c">{categoryName}</div>
      <div className="m-badge">{expense.mode || "UPI"}</div>
      <div className={`a num ${isInflow ? "pos" : ""}`}>
        {isInflow ? "+" : "−"}{formattedAmount}
      </div>
      <button
        className="edit-btn"
        onClick={() => onEdit(expense.id)}
        aria-label={"Edit " + expense.note}
      >
        ✎
      </button>
      <button
        className="x"
        onClick={() => onRemove(expense.id)}
        aria-label={"Delete " + expense.note}
      >
        ✕
      </button>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  Expense Edit Row Component                                         */
/* ------------------------------------------------------------------ */

const ExpenseEditRow = React.memo(function ExpenseEditRow({
  expense,
  categories,
  onSave,
  onCancel,
}) {
  const [amount, setAmount] = useState(String(expense.amount));
  const [note, setNote] = useState(expense.note || "");
  const [type, setType] = useState(expense.type || "outflow");
  const [mode, setMode] = useState(expense.mode || "UPI");
  const [catId, setCatId] = useState(expense.catId === "none" ? "" : expense.catId || "");
  const [date, setDate] = useState(expense.date);

  const catOptions = useMemo(
    () => [
      ...categories.map((c) => ({ value: c.id, label: `${getCategoryIcon(c.name)} ${c.name}` })),
      { value: "", label: "🏷️ Unassigned" },
    ],
    [categories]
  );
  const modeOptions = useMemo(
    () => PAYMENT_MODES.map((pm) => ({ value: pm, label: pm })),
    []
  );

  const handleSave = () => {
    const value = parseFloat(String(amount).replace(/[^0-9.]/g, ""));
    if (!value || value <= 0) return;
    onSave(expense.id, {
      amount: value,
      note: note.trim() || (type === "inflow" ? "Income" : "Expense"),
      type,
      mode,
      catId,
      date,
    });
  };

  return (
    <div className="row-edit">
      <div className="row-edit-type">
        <button
          type="button"
          className={`type-btn ${type === "outflow" ? "active outflow" : ""}`}
          onClick={() => setType("outflow")}
        >
          💸 Outflow
        </button>
        <button
          type="button"
          className={`type-btn ${type === "inflow" ? "active inflow" : ""}`}
          onClick={() => setType("inflow")}
        >
          💰 Inflow
        </button>
      </div>
      <div className="row-edit-fields">
        <input
          className="edit-in num"
          inputMode="decimal"
          placeholder="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          autoFocus
        />
        <input
          className="edit-in"
          placeholder="Description"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSave()}
        />
        <CustomSelect value={mode} onChange={setMode} options={modeOptions} ariaLabel="Payment Mode" />
        <CustomSelect value={catId} onChange={setCatId} options={catOptions} ariaLabel="Category" />
        <input
          type="date"
          className="edit-in"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <div className="row-edit-actions">
          <button className="btn" onClick={handleSave}>Save</button>
          <button className="btn ghost" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  Mobile & Password Auth Modal Component                             */
/* ------------------------------------------------------------------ */

function MobileAuthModal({ onLoginSuccess, defaultPhone }) {
  const [phone, setPhone] = useState(defaultPhone || "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const isReturning = Boolean(defaultPhone);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (phone.trim().length < 8) {
      setError("Please enter a valid mobile number.");
      return;
    }
    try {
      await loginWithMobile(phone.trim(), password);
      onLoginSuccess(phone.trim());
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="auth-overlay">
      <div className="auth-card">
        <img src="/logo.png" alt="Ledgerly Logo" style={{ width: 52, height: 52, borderRadius: 14, marginBottom: 12 }} />
        <div className="auth-badge">📱 Mobile & Password Auth</div>
        <h2>{isReturning ? "Welcome back!" : "Welcome to Ledgerly"}</h2>
        <p>
          {isReturning
            ? "Your number is remembered. Enter your password to continue."
            : "Enter your mobile number and password to access or register your financial ledger."}
        </p>
        <form onSubmit={handleSubmit}>
          <input
            type="tel"
            className="auth-input num"
            placeholder="Mobile Number (e.g. 9876543210)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoFocus={!isReturning}
          />
          <input
            type="password"
            className="auth-input"
            placeholder="Password (Optional / Any text)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus={isReturning}
            style={{ fontSize: 16, textAlign: "left", marginBottom: 16 }}
          />
          {error && <div className="auth-error">{error}</div>}
          <button type="submit" className="btn auth-btn">
            {isReturning ? "Continue →" : "Login / Register →"}
          </button>
        </form>
        {isReturning && (
          <p style={{ marginTop: 12, fontSize: 12, color: "var(--soft)", textAlign: "center" }}>
            Your session is saved on this device.
          </p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Ledger Component                                             */
/* ------------------------------------------------------------------ */

export default function ExpenseLedger() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const fileInputRef = useRef(null);

  /* Auth User state */
  const [userPhone, setUserPhoneState] = useState(getUserPhone());

  /* Theme state: 'light' or 'dark' */
  const [theme, setTheme] = useState(() => localStorage.getItem("expense_theme") || "light");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("expense_theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((t) => (t === "light" ? "dark" : "light"));
  };

  /* DB Revision trigger */
  const [rev, setRev] = useState(0);
  const bump = useCallback(() => setRev((r) => r + 1), []);

  /* DB Data States */
  const [currency, setCurrency] = useState("₹");
  const [categories, setCategories] = useState([]);
  const [monthExpenses, setMonthExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  /* Search, Filter & Sort */
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCat, setFilterCat] = useState("all");
  const [filterMode, setFilterMode] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [sortBy, setSortBy] = useState("date-desc");

  const mKey = keyOf(year, month);
  const isThisMonth = year === now.getFullYear() && month === now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const pace = isThisMonth ? now.getDate() / daysInMonth : null;
  const monthShort = useMemo(() => MONTHS[month].slice(0, 3), [month]);

  /* Load data from DB asynchronously */
  useEffect(() => {
    if (!userPhone) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [curr, cats, exps] = await Promise.all([
          getSetting("currency"),
          getAllCategories(),
          getExpensesByMonth(mKey),
        ]);
        if (!cancelled) {
          setCurrency(curr || "₹");
          setCategories(cats || []);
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

  /* Category Map for O(1) lookups */
  const categoryMap = useMemo(() => {
    const map = new Map();
    for (const c of categories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [categories]);

  /* Derived total Outflow (Expenses) & Inflow (Income) */
  const { totalSpent, totalInflow, netBalance, spentBy } = useMemo(() => {
    let spent = 0;
    let inflow = 0;
    const sMap = {};

    for (const e of monthExpenses) {
      if (e.type === "inflow") {
        inflow += e.amount;
      } else {
        spent += e.amount;
        const key = e.catId || "none";
        sMap[key] = (sMap[key] || 0) + e.amount;
      }
    }
    return {
      totalSpent: spent,
      totalInflow: inflow,
      netBalance: inflow - spent,
      spentBy: sMap,
    };
  }, [monthExpenses]);

  const totalBudget = useMemo(
    () => categories.reduce((s, c) => s + (c.budget || 0), 0),
    [categories]
  );

  /* money formatter */
  const money = useCallback(
    (n) =>
      currency +
      Math.abs(n).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    [currency]
  );

  /* pace label */
  const paceLabel = useMemo(() => {
    if (!isThisMonth || totalBudget <= 0) return null;
    const r = totalSpent / totalBudget;
    if (r > pace + 0.07) return { text: "Ahead of pace", tone: "warn" };
    if (r < pace - 0.07) return { text: "Under pace", tone: "good" };
    return { text: "On pace", tone: "good" };
  }, [isThisMonth, totalBudget, totalSpent, pace]);

  /* Filtered and sorted expenses */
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

    if (filterType !== "all") {
      result = result.filter((e) => (e.type || "outflow") === filterType);
    }

    if (filterMode !== "all") {
      result = result.filter((e) => (e.mode || "UPI") === filterMode);
    }

    if (filterCat !== "all") {
      result = result.filter((e) => (e.catId || "none") === filterCat);
    }

    result.sort((a, b) => {
      if (sortBy === "date-desc") return b.date.localeCompare(a.date);
      if (sortBy === "date-asc") return a.date.localeCompare(b.date);
      if (sortBy === "amt-desc") return b.amount - a.amount;
      if (sortBy === "amt-asc") return a.amount - b.amount;
      return 0;
    });

    return result;
  }, [monthExpenses, searchQuery, filterType, filterMode, filterCat, sortBy, categoryMap]);

  /* Options for Custom Dropdowns */
  const paymentModeOptions = useMemo(
    () => PAYMENT_MODES.map((pm) => ({ value: pm, label: pm })),
    []
  );

  const categoryOptions = useMemo(
    () => [
      ...categories.map((c) => ({ value: c.id, label: `${getCategoryIcon(c.name)} ${c.name}` })),
      { value: "", label: "🏷️ Unassigned" },
    ],
    [categories]
  );

  const filterTypeOptions = useMemo(
    () => [
      { value: "all", label: "All Types" },
      { value: "outflow", label: "Outflows (Spent)" },
      { value: "inflow", label: "Inflows (Income)" },
    ],
    []
  );

  const filterModeOptions = useMemo(
    () => [
      { value: "all", label: "All Payment Modes" },
      ...PAYMENT_MODES.map((pm) => ({ value: pm, label: pm })),
    ],
    []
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
      { value: "date-desc", label: "Newest First" },
      { value: "date-asc", label: "Oldest First" },
      { value: "amt-desc", label: "Highest Amount" },
      { value: "amt-asc", label: "Lowest Amount" },
    ],
    []
  );

  const currencyOptions = useMemo(
    () => ["₹", "$", "£", "€", "¥", "R$", "kr "].map((s) => ({ value: s, label: s.trim() })),
    []
  );

  /* ================================================================ */
  /*  Expense operations                                               */
  /* ================================================================ */

  const defaultDate = isThisMonth ? todayISO() : `${mKey}-01`;
  const [amt, setAmt] = useState("");
  const [note, setNote] = useState("");
  const [type, setType] = useState("outflow"); // 'outflow' | 'inflow'
  const [mode, setMode] = useState("UPI");
  const [catId, setCatId] = useState("");
  const [customDate, setCustomDate] = useState("");
  const [prevMKey, setPrevMKey] = useState(mKey);

  if (prevMKey !== mKey) {
    setPrevMKey(mKey);
    setCustomDate("");
  }

  const date = customDate || defaultDate;

  const addExpense = useCallback(async () => {
    const value = parseFloat(String(amt).replace(/[^0-9.]/g, ""));
    if (!value || value <= 0) return;
    await insertExpense({
      amount: value,
      note: note.trim() || (type === "inflow" ? "Income" : "Expense"),
      type,
      mode,
      catId: catId,
      date,
    });
    setAmt("");
    setNote("");
    bump();
  }, [amt, note, type, mode, catId, categories, date, bump, setAmt, setNote]);

  const removeExpense = useCallback(
    async (id) => {
      await deleteExpense(id);
      bump();
    },
    [bump]
  );

  const [editingExpenseId, setEditingExpenseId] = useState(null);

  const handleEditExpense = useCallback(
    async (id, fields) => {
      await updateExpense(id, fields);
      setEditingExpenseId(null);
      bump();
    },
    [bump]
  );

  /* ================================================================ */
  /*  Category / budget operations                                     */
  /* ================================================================ */

  const [editing, setEditing] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [newBudget, setNewBudget] = useState("");

  const handleSetBudget = useCallback(
    async (id, v) => {
      const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^0-9.]/g, "")) || 0;
      await updateCategory(id, { budget: n });
      bump();
    },
    [bump]
  );

  const renameCat = useCallback(
    async (id, name) => {
      await updateCategory(id, { name });
      bump();
    },
    [bump]
  );

  const addCat = useCallback(async () => {
    if (!newCat.trim()) return;
    await insertCategory({
      name: newCat.trim(),
      budget: parseFloat(String(newBudget).replace(/[^0-9.]/g, "")) || 0,
    });
    setNewCat("");
    setNewBudget("");
    bump();
  }, [newCat, newBudget, bump, setNewCat, setNewBudget]);

  const removeCat = useCallback(
    async (id) => {
      await deleteCategory(id);
      bump();
    },
    [bump]
  );

  /* ================================================================ */
  /*  Settings — currency                                              */
  /* ================================================================ */

  const handleCurrencyChange = useCallback(
    async (value) => {
      await setSetting("currency", value);
      bump();
    },
    [bump]
  );

  /* ================================================================ */
  /*  Data Backup & Restore                                            */
  /* ================================================================ */

  const handleExportJSON = useCallback(async () => {
    const json = await exportDataAsJSON();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `expense_ledger_backup_${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleExportCSV = useCallback(async () => {
    const csv = await exportDataAsCSV();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `expense_ledger_${mKey}.csv`;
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
        if (ok) {
          bump();
          alert("Backup data restored successfully!");
        } else {
          alert("Failed to import. Invalid backup file format.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    },
    [bump]
  );

  /* ================================================================ */
  /*  Navigation                                                       */
  /* ================================================================ */

  const shift = useCallback(
    (d) => {
      const nd = new Date(year, month + d, 1);
      setYear(nd.getFullYear());
      setMonth(nd.getMonth());
    },
    [year, month]
  );

  /* ================================================================ */
  /*  Clear / Reset                                                    */
  /* ================================================================ */

  const [confirmClear, setConfirmClear] = useState(false);
  const clearAll = useCallback(async () => {
    await resetAll();
    setConfirmClear(false);
    bump();
  }, [bump, setConfirmClear]);

  /* ================================================================ */
  /*  Derived: memoized sorted categories                              */
  /* ================================================================ */

  const sortedCats = useMemo(() => {
    return [...categories].sort((a, b) => {
      const ra = a.budget ? (spentBy[a.id] || 0) / a.budget : 0;
      const rb = b.budget ? (spentBy[b.id] || 0) / b.budget : 0;
      return rb - ra;
    });
  }, [categories, spentBy]);

  const activeProvider = getActiveDbProviderName();

  const handleLogout = () => {
    logoutUser();
    setUserPhoneState("");
  };

  /* Show Login Modal if no mobile number authenticated */
  if (!userPhone) {
    return (
      <MobileAuthModal
        onLoginSuccess={(p) => setUserPhoneState(p)}
        defaultPhone={getLastUsedPhone()}
      />
    );
  }

  /* ================================================================ */
  /*  Render App                                                       */
  /* ================================================================ */

  return (
    <div className="ledger">
      <div className="wrap">
        <div className="top">
          <div>
            <div className="mark" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <img src="/logo.png" alt="Ledgerly Logo" style={{ width: 34, height: 34, borderRadius: 8 }} />
              Ledger<span>ly</span>
            </div>
            <div className="top-meta">
              <div className={`db-badge ${activeProvider !== "Local Storage" ? "supabase" : ""}`}>
                <span>● {activeProvider}</span>
              </div>
              <div className="user-badge" title="Authenticated Mobile User">
                📱 {userPhone}
                <button className="logout-btn" onClick={handleLogout} title="Logout">
                  Logout
                </button>
              </div>
            </div>
          </div>
          <div className="top-actions">
            <button className="theme-toggle-btn" onClick={toggleTheme} title="Toggle Theme">
              {theme === "light" ? "🌙 Dark" : "☀️ Light"}
            </button>
            <div className="nav">
              <button onClick={() => shift(-1)} aria-label="Previous month">‹</button>
              <div className="mon">
                {MONTHS[month]} {year}
              </div>
              <button onClick={() => shift(1)} aria-label="Next month">›</button>
            </div>
          </div>
        </div>

        {/* ---------- Grid Layout ---------- */}
        <div className="grid-main">
          {/* Left Column */}
          <div className="grid-col">
            {/* ---------- summary ---------- */}
            <div className="card hero-card">
              <div className="figs">
                <div className="fig">
                  <div className="fig-icon inflow-icon">📈</div>
                  <div>
                    <div className="lbl">Inflow (Income)</div>
                    <div className="v num pos">+{money(totalInflow)}</div>
                  </div>
                </div>
                <div className="fig">
                  <div className="fig-icon outflow-icon">📉</div>
                  <div>
                    <div className="lbl">Outflow (Spent)</div>
                    <div className="v num">−{money(totalSpent)}</div>
                  </div>
                </div>
                <div className="fig">
                  <div className="fig-icon net-icon">⚖️</div>
                  <div>
                    <div className="lbl">Net Cashflow</div>
                    <div className={`v num ${netBalance < 0 ? "neg" : "pos"}`}>
                      {netBalance >= 0 ? "+" : "−"}{money(netBalance)}
                    </div>
                  </div>
                </div>
                <div className="fig">
                  <div className="fig-icon budget-icon">🎯</div>
                  <div>
                    <div className="lbl">Budgeted</div>
                    <div className="v num">
                      {money(totalBudget)}
                      {paceLabel && <span className={"tag " + paceLabel.tone}>{paceLabel.text}</span>}
                    </div>
                  </div>
                </div>
              </div>

              <Gauge spent={totalSpent} budget={totalBudget} pace={pace} tall />
              <div className="foot">
                <span>
                  {totalBudget > 0
                    ? `${Math.round((totalSpent / totalBudget) * 100)}% of budget spent`
                    : "Set a budget below to track your pace"}
                </span>
                {pace != null && (
                  <span>
                    dashed line = day {now.getDate()} of {daysInMonth}
                  </span>
                )}
              </div>
            </div>

            {/* ---------- Daily Cashflow Activity Bar Chart ---------- */}
            <div className="card">
              <CashflowBarChart
                expenses={monthExpenses}
                month={month}
                year={year}
                currency={currency}
              />
            </div>

            {/* ---------- Log Entry (Inflow / Outflow) ---------- */}
            <div className="card">
              <div className="lbl" style={{ marginBottom: 12 }}>
                Log Transaction (Inflow / Outflow)
              </div>

              <div className="type-toggle-bar">
                <button
                  type="button"
                  className={`type-btn ${type === "outflow" ? "active outflow" : ""}`}
                  onClick={() => setType("outflow")}
                >
                  💸 Outflow (Expense)
                </button>
                <button
                  type="button"
                  className={`type-btn ${type === "inflow" ? "active inflow" : ""}`}
                  onClick={() => setType("inflow")}
                >
                  💰 Inflow (Income)
                </button>
              </div>

              <div className="addgrid">
                <input
                  className="amt num"
                  inputMode="decimal"
                  placeholder={currency + "0.00"}
                  value={amt}
                  onChange={(e) => setAmt(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addExpense()}
                  aria-label="Amount"
                />
                <input
                  placeholder={type === "inflow" ? "Source / Note (e.g. Salary, Cashback)" : "What was it for?"}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addExpense()}
                  aria-label="Description"
                />

                <CustomSelect
                  value={mode}
                  onChange={setMode}
                  options={paymentModeOptions}
                  ariaLabel="Payment Mode"
                />

                <CustomSelect
                  value={catId}
                  onChange={setCatId}
                  options={categoryOptions}
                  ariaLabel="Category"
                />

                <input
                  type="date"
                  value={date}
                  onChange={(e) => setCustomDate(e.target.value)}
                  aria-label="Date"
                />
                <button className={`btn ${type === "inflow" ? "btn-inflow" : ""}`} onClick={addExpense} disabled={loading}>
                  {type === "inflow" ? "Add Income +" : "Add Expense −"}
                </button>
              </div>
            </div>

            {/* ---------- Category Donut Chart ---------- */}
            <div className="card">
              <div className="lbl" style={{ marginBottom: 14 }}>
                Outflow Category Breakdown
              </div>
              <DonutChart categories={categories} spentBy={spentBy} currency={currency} />
            </div>
          </div>

          {/* Right Column */}
          <div className="grid-col">
            {/* ---------- budgets ---------- */}
            <div className="card">
              <div className="sec-head">
                <div className="lbl">Budgets · every month</div>
                <button className="linkbtn" onClick={() => setEditing(!editing)}>
                  {editing ? "Done" : "Edit"}
                </button>
              </div>

              {sortedCats.map((c) => {
                const s = spentBy[c.id] || 0;
                const over = c.budget > 0 && s > c.budget;
                const catIcon = getCategoryIcon(c.name);
                return (
                  <div className="brow" key={c.id}>
                    {editing ? (
                      <CategoryEditRow
                        category={c}
                        onRename={renameCat}
                        onSetBudget={handleSetBudget}
                        onRemove={removeCat}
                      />
                    ) : (
                      <>
                        <div className="brow-top">
                          <div className="bname">
                            <span className="bname-icon">{catIcon}</span> {c.name}
                          </div>
                          <div className={"bnum num" + (over ? " over" : "")}>
                            <b>{money(s)}</b> / {money(c.budget)}
                          </div>
                        </div>
                        <Gauge spent={s} budget={c.budget} pace={pace} />
                      </>
                    )}
                  </div>
                );
              })}

              {spentBy.none > 0 && !editing && (
                <div className="brow">
                  <div className="brow-top">
                    <div className="bname" style={{ color: "var(--soft)" }}>
                      🏷️ Unassigned
                    </div>
                    <div className="bnum num">
                      <b>{money(spentBy.none)}</b> / no budget
                    </div>
                  </div>
                </div>
              )}

              {editing && (
                <div className="brow" style={{ display: "flex", gap: 8 }}>
                  <input
                    className="edit-in"
                    placeholder="New category"
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addCat()}
                  />
                  <input
                    className="edit-in num w-amt"
                    inputMode="decimal"
                    placeholder="0"
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addCat()}
                  />
                  <button className="btn" onClick={addCat}>
                    Add
                  </button>
                </div>
              )}
            </div>

            {/* ---------- transactions ---------- */}
            <div className="card">
              <div className="sec-head" style={{ marginBottom: 12 }}>
                <div className="lbl">
                  {MONTHS[month]} entries · {processedExpenses.length} of {monthExpenses.length}
                </div>
                <div className="lbl num">
                  Net: {netBalance >= 0 ? "+" : "−"}{money(netBalance)}
                </div>
              </div>

              {/* Controls: Search, Filter Type, Filter Mode, Filter Category, Sort */}
              <div className="tx-controls">
                <input
                  type="text"
                  placeholder="🔍 Search note, category, mode..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="search-in"
                />

                <CustomSelect
                  value={filterType}
                  onChange={setFilterType}
                  options={filterTypeOptions}
                  ariaLabel="Filter Type"
                />

                <CustomSelect
                  value={filterMode}
                  onChange={setFilterMode}
                  options={filterModeOptions}
                  ariaLabel="Filter Mode"
                />

                <CustomSelect
                  value={filterCat}
                  onChange={setFilterCat}
                  options={filterCategoryOptions}
                  ariaLabel="Filter Category"
                />

                <CustomSelect
                  value={sortBy}
                  onChange={setSortBy}
                  options={sortOptions}
                  ariaLabel="Sort By"
                />
              </div>

              {loading ? (
                <div className="empty">Loading entries...</div>
              ) : processedExpenses.length === 0 ? (
                <div className="empty">
                  {searchQuery || filterCat !== "all" || filterMode !== "all" || filterType !== "all"
                    ? "No transactions match your search/filter."
                    : `Nothing logged for ${MONTHS[month]} yet.`}
                </div>
              ) : (
                <div className="rows">
                  {processedExpenses.map((e) =>
                    editingExpenseId === e.id ? (
                      <ExpenseEditRow
                        key={e.id}
                        expense={e}
                        categories={categories}
                        onSave={handleEditExpense}
                        onCancel={() => setEditingExpenseId(null)}
                      />
                    ) : (
                      <ExpenseRow
                        key={e.id}
                        expense={e}
                        categoryName={categoryMap.get(e.catId) || "Unassigned"}
                        monthShort={monthShort}
                        formattedAmount={money(e.amount)}
                        onRemove={removeExpense}
                        onEdit={setEditingExpenseId}
                      />
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ---------- tail ---------- */}
        <div className="tail">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            Currency{" "}
            <CustomSelect
              value={currency}
              onChange={handleCurrencyChange}
              options={currencyOptions}
              ariaLabel="Currency"
            />
          </span>

          <span style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button className="linkbtn" onClick={handleExportCSV} title="Export current month to CSV spreadsheet">
              Export CSV
            </button>
            <button className="linkbtn" onClick={handleExportJSON} title="Backup data as JSON file">
              Export Backup
            </button>
            <button
              className="linkbtn"
              onClick={() => fileInputRef.current && fileInputRef.current.click()}
              title="Restore backup from JSON file"
            >
              Import Backup
            </button>
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: "none" }}
              accept=".json"
              onChange={handleImport}
            />

            {confirmClear ? (
              <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                Erase everything?
                <button className="btn ghost" onClick={() => setConfirmClear(false)}>
                  Keep
                </button>
                <button className="btn" onClick={clearAll}>
                  Erase
                </button>
              </span>
            ) : (
              <button className="linkbtn" onClick={() => setConfirmClear(true)}>
                Clear all data
              </button>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
