/* ------------------------------------------------------------------ */
/*  Database Layer: Prisma API Server + Mobile Auth + Fallbacks      */
/* ------------------------------------------------------------------ */

import initSqlJs from "sql.js";
import { supabase, isSupabaseConfigured } from "./supabase";

const API_BASE = import.meta.env.VITE_API_URL || "";

const uid = () => Math.random().toString(36).slice(2, 9);

let sqliteDb = null;
let isPrismaActive = false;
const DB_STORAGE_KEY = "expense_tracker_sqlite_db";
const PHONE_STORAGE_KEY = "expense_tracker_user_phone";
const LAST_PHONE_KEY = "expense_tracker_last_phone";

export function getUserPhone() {
  return localStorage.getItem(PHONE_STORAGE_KEY) || "";
}

export function getLastUsedPhone() {
  return localStorage.getItem(LAST_PHONE_KEY) || "";
}

export function setUserPhone(phone) {
  if (phone) {
    const trimmed = phone.trim();
    localStorage.setItem(PHONE_STORAGE_KEY, trimmed);
    localStorage.setItem(LAST_PHONE_KEY, trimmed);
  } else {
    localStorage.removeItem(PHONE_STORAGE_KEY);
  }
}

export async function loginWithMobile(phone, password = "") {
  if (!phone || phone.trim().length < 8) {
    throw new Error("Please enter a valid mobile number.");
  }
  const clean = phone.trim();

  try {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: clean, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Login failed");
    }
    setUserPhone(clean);
    return { success: true, phone: clean };
  } catch (e) {
    if (e.message && e.message.includes("Incorrect password")) {
      throw e;
    }
    console.warn("Prisma login endpoint offline, saving phone locally", e);
  }

  setUserPhone(clean);
  return { success: true, phone: clean };
}

export function logoutUser() {
  setUserPhone("");
}

const DEFAULT_CATEGORIES = [
  { id: "cat_rent", name: "Rent", budget: 1200 },
  { id: "cat_groc", name: "Groceries", budget: 400 },
  { id: "cat_eat", name: "Eating out", budget: 180 },
  { id: "cat_trans", name: "Transport", budget: 120 },
  { id: "cat_util", name: "Utilities", budget: 150 },
  { id: "cat_fun", name: "Fun", budget: 100 },
];

/* ---- SQLite Storage Helpers -------------------------------------- */
function saveSqliteDB() {
  if (!sqliteDb) return;
  try {
    const bytes = sqliteDb.export();
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    localStorage.setItem(DB_STORAGE_KEY, btoa(binary));
  } catch (err) {
    console.error("Failed to save SQLite DB:", err);
  }
}

function loadSqliteDBFromStorage() {
  try {
    const base64 = localStorage.getItem(DB_STORAGE_KEY);
    if (!base64) return null;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch (err) {
    console.error("Failed to restore SQLite DB:", err);
    return null;
  }
}

/* ================================================================== */
/*  Initialisation                                                     */
/* ================================================================== */

export async function initDB() {
  try {
    const healthUrl = API_BASE ? `${API_BASE}/api/health` : "/api/health";
    const res = await fetch(healthUrl);
    const contentType = res.headers.get("content-type") || "";
    if (res.ok && contentType.includes("application/json")) {
      const data = await res.json();
      if (data.status === "ok") {
        isPrismaActive = true;
        return;
      }
    }
  } catch {
    isPrismaActive = false;
  }

  if (isSupabaseConfigured) {
    try {
      const { data: catData } = await supabase.from("categories").select("id").limit(1);
      if (!catData || catData.length === 0) {
        await supabase.from("settings").upsert({ key: "currency", value: "₹" });
        await supabase.from("categories").upsert(DEFAULT_CATEGORIES);
      }
    } catch (err) {
      console.warn("Supabase initial setup check:", err);
    }
    return;
  }

  if (sqliteDb) return;
  const SQL = await initSqlJs({ locateFile: () => `/sql-wasm.wasm` });
  const savedData = loadSqliteDBFromStorage();
  if (savedData) {
    sqliteDb = new SQL.Database(savedData);
  } else {
    sqliteDb = new SQL.Database();
  }

  sqliteDb.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      budget REAL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      amount REAL NOT NULL,
      note TEXT,
      type TEXT DEFAULT 'outflow',
      mode TEXT DEFAULT 'UPI',
      cat_id TEXT,
      date TEXT NOT NULL
    );
  `);

  const stmt = sqliteDb.prepare(`SELECT COUNT(*) as cnt FROM categories`);
  stmt.step();
  const count = stmt.getAsObject().cnt;
  stmt.free();

  if (count === 0) {
    sqliteDb.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('currency', '₹')`);
    for (const c of DEFAULT_CATEGORIES) {
      sqliteDb.run(`INSERT OR IGNORE INTO categories (id, name, budget) VALUES (?, ?, ?)`, [
        c.id,
        c.name,
        c.budget,
      ]);
    }
    saveSqliteDB();
  }
}

export function getActiveDbProviderName() {
  if (isPrismaActive) return "Express Server (Prisma + Supabase DB)";
  if (isSupabaseConfigured) return "Supabase Database";
  return "Local Storage";
}

/* ================================================================== */
/*  Settings                                                           */
/* ================================================================== */

export async function getSetting(key) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    try {
      const res = await fetch(`${API_BASE}/api/settings?key=${key}&phone=${phone}`);
      const data = await res.json();
      return data.value || "₹";
    } catch (e) {
      console.error("Prisma getSetting error:", e);
      return "₹";
    }
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
    return data ? data.value : "₹";
  }

  if (!sqliteDb) return "₹";
  const stmt = sqliteDb.prepare(`SELECT value FROM settings WHERE key = ?`);
  stmt.bind([key]);
  let val;
  if (stmt.step()) val = stmt.getAsObject().value;
  stmt.free();
  return val || "₹";
}

export async function setSetting(key, value) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    await fetch(`${API_BASE}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value, phone }),
    });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("settings").upsert({ key, value });
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
  saveSqliteDB();
}

/* ================================================================== */
/*  Categories                                                         */
/* ================================================================== */

export async function getAllCategories() {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    try {
      const res = await fetch(`${API_BASE}/api/categories?phone=${phone}`);
      if (!res.ok) return [];
      const data = await res.json();
      if (!Array.isArray(data)) return [];
      return data.map((c) => ({ id: c.id, name: c.name, budget: Number(c.budget) || 0 }));
    } catch (e) {
      console.error("Prisma getAllCategories error:", e);
      return [];
    }
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase.from("categories").select("id, name, budget").order("created_at", { ascending: true });
    return (data || []).map((c) => ({ ...c, budget: Number(c.budget) || 0 }));
  }

  if (!sqliteDb) return [];
  const stmt = sqliteDb.prepare(`SELECT id, name, budget FROM categories ORDER BY rowid`);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

export async function insertCategory({ name, budget = 0 }) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/categories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, budget, phone }),
    });
    return res.json();
  }

  const id = uid();
  if (isSupabaseConfigured) {
    const { data } = await supabase.from("categories").insert({ id, name, budget }).select("id, name, budget").single();
    return data || { id, name, budget };
  }

  sqliteDb.run(`INSERT INTO categories (id, name, budget) VALUES (?, ?, ?)`, [id, name, budget]);
  saveSqliteDB();
  return { id, name, budget };
}

export async function updateCategory(id, fields) {
  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    return res.json();
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase.from("categories").update(fields).eq("id", id).select("id, name, budget").single();
    return data;
  }

  const existingCategories = await getAllCategories();
  const existing = existingCategories.find((c) => c.id === id);
  if (!existing) return null;

  const merged = { ...existing, ...fields, id };
  sqliteDb.run(`UPDATE categories SET name = ?, budget = ? WHERE id = ?`, [merged.name, merged.budget, id]);
  saveSqliteDB();
  return merged;
}

export async function deleteCategory(id) {
  if (isPrismaActive) {
    await fetch(`${API_BASE}/api/categories/${id}`, {
      method: "DELETE",
    });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("categories").delete().eq("id", id);
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(`DELETE FROM categories WHERE id = ?`, [id]);
  sqliteDb.run(`UPDATE expenses SET cat_id = NULL WHERE cat_id = ?`, [id]);
  saveSqliteDB();
}

/* ================================================================== */
/*  Expenses                                                           */
/* ================================================================== */

export async function getExpensesByMonth(monthKey) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    try {
      const res = await fetch(`${API_BASE}/api/expenses?month=${monthKey}&phone=${phone}`);
      if (!res.ok) return [];
      const data = await res.json();
      if (!Array.isArray(data)) return [];
      return data.map((e) => ({
        id: e.id,
        amount: Number(e.amount),
        note: e.note || "",
        type: e.type || "outflow",
        mode: e.mode || "UPI",
        catId: e.catId || "none",
        date: e.date,
      }));
    } catch (err) {
      console.error("Prisma getExpensesByMonth error:", err);
      return [];
    }
  }

  if (isSupabaseConfigured) {
    const startStr = `${monthKey}-01`;
    const parts = monthKey.split("-");
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const lastDay = new Date(y, m, 0).getDate();
    const endStr = `${monthKey}-${String(lastDay).padStart(2, "0")}`;

    const { data } = await supabase
      .from("expenses")
      .select("id, amount, note, type, mode, cat_id, date")
      .gte("date", startStr)
      .lte("date", endStr)
      .order("date", { ascending: false });

    return (data || []).map((e) => ({
      id: e.id,
      amount: Number(e.amount),
      note: e.note || "",
      type: e.type || "outflow",
      mode: e.mode || "UPI",
      catId: e.cat_id || "none",
      date: e.date,
    }));
  }

  if (!sqliteDb) return [];
  const stmt = sqliteDb.prepare(
    `SELECT id, amount, note, type, mode, cat_id as catId, date FROM expenses WHERE date LIKE ? ORDER BY date DESC`
  );
  stmt.bind([`${monthKey}-%`]);
  const rows = [];
  while (stmt.step()) {
    const obj = stmt.getAsObject();
    rows.push({
      ...obj,
      type: obj.type || "outflow",
      mode: obj.mode || "UPI",
      catId: obj.catId || "none",
    });
  }
  stmt.free();
  return rows;
}

export async function insertExpense({ amount, note = "", type = "outflow", mode = "UPI", catId = "", fromAccount = "", toAccount = "", tags = "", date }) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount, note, type, mode, catId, fromAccount, toAccount, tags, date, phone }),
    });
    const e = await res.json();
    return {
      id: e.id,
      amount: Number(e.amount),
      note: e.note || "",
      type: e.type || "outflow",
      mode: e.mode || "UPI",
      catId: e.catId || "none",
      fromAccount: e.fromAccount || "",
      toAccount: e.toAccount || "",
      tags: e.tags || "",
      date: e.date,
    };
  }

  const id = uid();
  const cat_id = catId || null;

  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("expenses")
      .insert({ id, amount, note, type, mode, cat_id, date })
      .select("id, amount, note, type, mode, cat_id, date")
      .single();

    return data
      ? { ...data, catId: data.cat_id || "none" }
      : { id, amount, note, type, mode, catId: cat_id || "none", date };
  }

  sqliteDb.run(
    `INSERT INTO expenses (id, amount, note, type, mode, cat_id, date) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, amount, note, type, mode, cat_id, date]
  );
  saveSqliteDB();
  return { id, amount, note, type, mode, catId: cat_id || "none", fromAccount, toAccount, tags, date };
}

export async function updateExpense(id, fields) {
  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/expenses/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    return res.json();
  }

  if (isSupabaseConfigured) {
    const dbFields = {};
    if (fields.amount !== undefined) dbFields.amount = fields.amount;
    if (fields.note !== undefined) dbFields.note = fields.note;
    if (fields.type !== undefined) dbFields.type = fields.type;
    if (fields.mode !== undefined) dbFields.mode = fields.mode;
    if (fields.catId !== undefined) dbFields.cat_id = fields.catId || null;
    if (fields.date !== undefined) dbFields.date = fields.date;
    const { data } = await supabase
      .from("expenses")
      .update(dbFields)
      .eq("id", id)
      .select("id, amount, note, type, mode, cat_id, date")
      .single();
    return data ? { ...data, catId: data.cat_id || "none" } : null;
  }

  if (!sqliteDb) return null;
  const setClauses = [];
  const values = [];
  if (fields.amount !== undefined) { setClauses.push("amount = ?"); values.push(fields.amount); }
  if (fields.note !== undefined) { setClauses.push("note = ?"); values.push(fields.note); }
  if (fields.type !== undefined) { setClauses.push("type = ?"); values.push(fields.type); }
  if (fields.mode !== undefined) { setClauses.push("mode = ?"); values.push(fields.mode); }
  if (fields.catId !== undefined) { setClauses.push("cat_id = ?"); values.push(fields.catId || null); }
  if (fields.date !== undefined) { setClauses.push("date = ?"); values.push(fields.date); }
  if (setClauses.length === 0) return null;
  values.push(id);
  sqliteDb.run(`UPDATE expenses SET ${setClauses.join(", ")} WHERE id = ?`, values);
  saveSqliteDB();
  return { id, ...fields };
}

export async function deleteExpense(id) {
  if (isPrismaActive) {
    await fetch(`${API_BASE}/api/expenses/${id}`, {
      method: "DELETE",
    });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("expenses").delete().eq("id", id);
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(`DELETE FROM expenses WHERE id = ?`, [id]);
  saveSqliteDB();
}

/* ================================================================== */
/*  Reset All                                                          */
/* ================================================================== */

export async function resetAll() {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    await fetch(`${API_BASE}/api/reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
    });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("expenses").delete().neq("id", "");
    await supabase.from("categories").delete().neq("id", "");
    await supabase.from("settings").delete().neq("key", "");
    await supabase.from("settings").upsert({ key: "currency", value: "₹" });
    await supabase.from("categories").upsert(DEFAULT_CATEGORIES);
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(`DELETE FROM expenses`);
  sqliteDb.run(`DELETE FROM categories`);
  sqliteDb.run(`DELETE FROM settings`);
  sqliteDb.run(`INSERT INTO settings (key, value) VALUES ('currency', '₹')`);
  for (const c of DEFAULT_CATEGORIES) {
    sqliteDb.run(`INSERT INTO categories (id, name, budget) VALUES (?, ?, ?)`, [
      c.id,
      c.name,
      c.budget,
    ]);
  }
  saveSqliteDB();
}

/* ================================================================== */
/*  Export / Backup & Import Functions                                */
/* ================================================================== */

export async function exportDataAsJSON() {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/export?phone=${phone}`);
    const data = await res.json();
    return JSON.stringify(data, null, 2);
  }

  const currency = await getSetting("currency");
  const categories = await getAllCategories();

  let expenses = [];
  if (isSupabaseConfigured) {
    const { data } = await supabase.from("expenses").select("*");
    expenses = data || [];
  } else if (sqliteDb) {
    const stmt = sqliteDb.prepare(`SELECT * FROM expenses`);
    while (stmt.step()) expenses.push(stmt.getAsObject());
    stmt.free();
  }

  const backupData = {
    version: 1,
    exportDate: new Date().toISOString(),
    settings: { currency },
    categories,
    expenses,
  };

  return JSON.stringify(backupData, null, 2);
}

export async function exportDataAsCSV() {
  const currency = await getSetting("currency");
  const categories = await getAllCategories();
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  let expenses = [];
  if (isPrismaActive) {
    const phone = getUserPhone() || "default";
    const res = await fetch(`${API_BASE}/api/export?phone=${phone}`);
    const data = await res.json();
    expenses = data.expenses || [];
  } else if (isSupabaseConfigured) {
    const { data } = await supabase.from("expenses").select("*");
    expenses = data || [];
  } else if (sqliteDb) {
    const stmt = sqliteDb.prepare(`SELECT * FROM expenses`);
    while (stmt.step()) expenses.push(stmt.getAsObject());
    stmt.free();
  }

  const headers = ["ID", "Date", "Type", "Note", "Category", "Payment Mode", `Amount (${currency})`];
  const csvRows = [headers.join(",")];

  for (const e of expenses) {
    const catName = catMap.get(e.catId || e.cat_id) || "Unassigned";
    const noteEscaped = `"${(e.note || "").replace(/"/g, '""')}"`;
    const row = [
      e.id,
      e.date,
      e.type || "outflow",
      noteEscaped,
      `"${catName}"`,
      e.mode || "UPI",
      e.amount,
    ];
    csvRows.push(row.join(","));
  }

  return csvRows.join("\n");
}

export async function importDataFromJSON(jsonString) {
  try {
    const data = JSON.parse(jsonString);
    if (!data || (!data.categories && !data.expenses)) {
      return false;
    }

    const phone = getUserPhone() || "default";

    if (isPrismaActive) {
      const res = await fetch(`${API_BASE}/api/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data, phone }),
      });
      return res.ok;
    }

    if (data.settings && data.settings.currency) {
      await setSetting("currency", data.settings.currency);
    }

    if (Array.isArray(data.categories)) {
      for (const c of data.categories) {
        if (isSupabaseConfigured) {
          await supabase.from("categories").upsert({
            id: c.id,
            name: c.name,
            budget: Number(c.budget) || 0,
          });
        } else if (sqliteDb) {
          sqliteDb.run(
            `INSERT INTO categories (id, name, budget) VALUES (?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name=excluded.name, budget=excluded.budget`,
            [c.id, c.name, Number(c.budget) || 0]
          );
        }
      }
    }

    if (Array.isArray(data.expenses)) {
      for (const e of data.expenses) {
        const catId = e.catId || e.cat_id || null;
        if (isSupabaseConfigured) {
          await supabase.from("expenses").upsert({
            id: e.id,
            amount: Number(e.amount),
            note: e.note || "",
            type: e.type || "outflow",
            mode: e.mode || "UPI",
            cat_id: catId,
            date: e.date,
          });
        } else if (sqliteDb) {
          sqliteDb.run(
            `INSERT INTO expenses (id, amount, note, type, mode, cat_id, date) VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET amount=excluded.amount, note=excluded.note, type=excluded.type, mode=excluded.mode, cat_id=excluded.cat_id, date=excluded.date`,
            [e.id, Number(e.amount), e.note || "", e.type || "outflow", e.mode || "UPI", catId, e.date]
          );
        }
      }
    }

    if (!isPrismaActive && !isSupabaseConfigured) {
      saveSqliteDB();
    }

    return true;
  } catch (err) {
    console.error("Failed to import JSON data:", err);
    return false;
  }
}

/* ================================================================== */
/*  Accounts (Bank, Cash, Credit Card, Wallet)                        */
/* ================================================================== */

export async function getAllAccounts() {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    try {
      const res = await fetch(`${API_BASE}/api/accounts?phone=${phone}`);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch (e) {
      console.error("Prisma getAllAccounts error:", e);
      return [];
    }
  }
  return [
    { id: "acc_bank", name: "Main Bank Account", type: "Bank", balance: 50000 },
    { id: "acc_cash", name: "Cash Wallet", type: "Cash", balance: 5000 },
    { id: "acc_card", name: "Credit Card", type: "Credit Card", balance: 0 },
  ];
}

export async function insertAccount({ name, type = "Bank", balance = 0 }) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/accounts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, type, balance, phone }),
    });
    return await res.json();
  }
  return { id: uid(), name, type, balance };
}

export async function updateAccount(id, fields) {
  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/accounts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    return await res.json();
  }
  return { id, ...fields };
}

export async function deleteAccount(id) {
  if (isPrismaActive) {
    await fetch(`${API_BASE}/api/accounts/${id}`, { method: "DELETE" });
  }
}

/* ================================================================== */
/*  Subscriptions & Recurring Bills                                   */
/* ================================================================== */

export async function getAllSubscriptions() {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    try {
      const res = await fetch(`${API_BASE}/api/subscriptions?phone=${phone}`);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch (e) {
      console.error("Prisma getAllSubscriptions error:", e);
      return [];
    }
  }
  return [
    { id: "sub_1", name: "Netflix", amount: 649, mode: "Credit Card", dueDay: 5 },
    { id: "sub_2", name: "Broadband Internet", amount: 999, mode: "UPI", dueDay: 10 },
    { id: "sub_3", name: "Spotify", amount: 119, mode: "UPI", dueDay: 15 },
  ];
}

export async function insertSubscription({ name, amount, catId, mode = "UPI", dueDay = 1 }) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/subscriptions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, amount, catId, mode, dueDay, phone }),
    });
    return await res.json();
  }
  return { id: uid(), name, amount, catId, mode, dueDay };
}

export async function deleteSubscription(id) {
  if (isPrismaActive) {
    await fetch(`${API_BASE}/api/subscriptions/${id}`, { method: "DELETE" });
  }
}

/* ================================================================== */
/*  Savings Goals                                                     */
/* ================================================================== */

export async function getAllSavingsGoals() {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    try {
      const res = await fetch(`${API_BASE}/api/savings-goals?phone=${phone}`);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch (e) {
      console.error("Prisma getAllSavingsGoals error:", e);
      return [];
    }
  }
  return [
    { id: "goal_1", name: "Emergency Fund", targetAmount: 100000, savedAmount: 35000 },
    { id: "goal_2", name: "Vacation Trip", targetAmount: 40000, savedAmount: 15000 },
  ];
}

export async function insertSavingsGoal({ name, targetAmount, savedAmount = 0 }) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/savings-goals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, targetAmount, savedAmount, phone }),
    });
    return await res.json();
  }
  return { id: uid(), name, targetAmount, savedAmount };
}

export async function updateSavingsGoal(id, fields) {
  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/savings-goals/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    return await res.json();
  }
  return { id, ...fields };
}

export async function deleteSavingsGoal(id) {
  if (isPrismaActive) {
    await fetch(`${API_BASE}/api/savings-goals/${id}`, { method: "DELETE" });
  }
}

