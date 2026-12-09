/* ------------------------------------------------------------------ */
/*  Database Layer: Prisma API Server + Supabase + Local SQLite (IDB) */
/* ------------------------------------------------------------------ */

import initSqlJs from "sql.js";
import { supabase, isSupabaseConfigured } from "./supabase";

export function normalizeApiBase(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

const API_BASE = normalizeApiBase(import.meta.env.VITE_API_URL);

const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 11);

let sqliteDb = null;
let isPrismaActive = false;

const LEGACY_DB_STORAGE_KEY = "expense_tracker_sqlite_db";
const PHONE_STORAGE_KEY = "expense_tracker_user_phone";
const LAST_PHONE_KEY = "expense_tracker_last_phone";
const AUTH_TOKEN_KEY = "expense_tracker_auth_token";

const IDB_NAME = "ledgerly_sqlite_idb";
const IDB_STORE = "db_files";
const IDB_KEY = "main_sqlite";

const DEFAULT_CATEGORIES = [
  { name: "Rent", budget: 0 },
  { name: "Groceries", budget: 0 },
  { name: "Eating out", budget: 0 },
  { name: "Transport", budget: 0 },
  { name: "Utilities", budget: 0 },
  { name: "Fun", budget: 0 },
  { name: "Cash Withdrawal / Transfer", budget: 0 },
];

const DEFAULT_ACCOUNTS = [
  { name: "Main Bank Account", type: "Bank", balance: 0 },
  { name: "Cash Wallet", type: "Cash", balance: 0 },
];

/* ---- Auth & Token Helpers ---------------------------------------- */

export function getUserPhone() {
  return localStorage.getItem(PHONE_STORAGE_KEY) || "";
}

export function getLastUsedPhone() {
  return localStorage.getItem(LAST_PHONE_KEY) || "";
}

export function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY) || "";
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  }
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

export function logoutUser() {
  setUserPhone("");
  setAuthToken("");
}

async function hashLocalPassword(password, salt) {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(`${salt}:${password}`);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `${salt}:${password}`;
}

async function apiFetch(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    logoutUser();
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || "Session expired. Please sign in again.");
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }

  return res.json();
}

export async function loginWithMobile(phone, password = "", mode = undefined) {
  const clean = String(phone || "").trim();
  if (clean.length < 8) {
    throw new Error("Please enter a valid mobile number.");
  }
  if (!password || String(password).length < 4) {
    throw new Error("Password must be at least 4 characters.");
  }

  if (isPrismaActive) {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: clean, password, ...(mode ? { mode } : {}) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Sign in failed");
    }
    setAuthToken(data.token || "");
    setUserPhone(clean);
    return { success: true, phone: clean };
  }

  if (sqliteDb) {
    const stmt = sqliteDb.prepare(`SELECT phone, password_hash FROM users WHERE phone = ?`);
    stmt.bind([clean]);
    let existing = null;
    if (stmt.step()) existing = stmt.getAsObject();
    stmt.free();

    const hash = await hashLocalPassword(password, clean);

    if (!existing) {
      if (mode === "login") {
        throw new Error("No local ledger found for this mobile number. Switch to Create Account.");
      }
      sqliteDb.run(`INSERT INTO users (phone, password_hash) VALUES (?, ?)`, [clean, hash]);
      seedSqliteUser(clean);
      await saveSqliteDB();
    } else {
      if (mode === "register") {
        throw new Error("An account already exists for this mobile number. Please sign in.");
      }
      if (existing.password_hash && existing.password_hash !== hash) {
        throw new Error("Incorrect password for this mobile number.");
      }
      if (!existing.password_hash) {
        sqliteDb.run(`UPDATE users SET password_hash = ? WHERE phone = ?`, [hash, clean]);
        await saveSqliteDB();
      }
    }
  }

  setUserPhone(clean);
  return { success: true, phone: clean };
}

/* ---- IndexedDB & SQLite Storage Helpers -------------------------- */

function openIdb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function writeIdbBytes(bytes) {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function readIdbBytes() {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
    req.onsuccess = () => {
      db.close();
      resolve(req.result || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

function loadLegacyLocalStorageBytes() {
  try {
    const base64 = localStorage.getItem(LEGACY_DB_STORAGE_KEY);
    if (!base64) return null;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch (err) {
    console.error("Failed to restore legacy SQLite DB:", err);
    return null;
  }
}

async function saveSqliteDB() {
  if (!sqliteDb) return;
  try {
    const bytes = sqliteDb.export();
    await writeIdbBytes(bytes);
  } catch (err) {
    console.warn("IndexedDB save failed, falling back to localStorage:", err);
    try {
      const bytes = sqliteDb.export();
      let binary = "";
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
      }
      localStorage.setItem(LEGACY_DB_STORAGE_KEY, btoa(binary));
    } catch (lsErr) {
      console.error("Failed to save SQLite DB:", lsErr);
    }
  }
}

async function loadSqliteDBFromStorage() {
  try {
    const idbBytes = await readIdbBytes();
    if (idbBytes) return new Uint8Array(idbBytes);
  } catch (err) {
    console.warn("IndexedDB read failed, checking legacy localStorage:", err);
  }

  const legacyBytes = loadLegacyLocalStorageBytes();
  if (legacyBytes) {
    try {
      await writeIdbBytes(legacyBytes);
      localStorage.removeItem(LEGACY_DB_STORAGE_KEY);
    } catch {
      // keep legacy copy if IDB migration fails
    }
    return legacyBytes;
  }
  return null;
}

function ensureSqliteColumn(table, column, definition) {
  const stmt = sqliteDb.prepare(`PRAGMA table_info(${table})`);
  const cols = [];
  while (stmt.step()) cols.push(stmt.getAsObject().name);
  stmt.free();
  if (!cols.includes(column)) {
    sqliteDb.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function seedSqliteUser(phone) {
  if (!sqliteDb) return;
  const catStmt = sqliteDb.prepare(`SELECT COUNT(*) as cnt FROM categories WHERE phone = ?`);
  catStmt.bind([phone]);
  catStmt.step();
  const catCount = catStmt.getAsObject().cnt;
  catStmt.free();

  if (catCount === 0) {
    sqliteDb.run(`INSERT OR IGNORE INTO settings (phone, key, value) VALUES (?, 'currency', '₹')`, [
      phone,
    ]);
    for (const c of DEFAULT_CATEGORIES) {
      sqliteDb.run(`INSERT INTO categories (id, phone, name, budget) VALUES (?, ?, ?, ?)`, [
        uid(),
        phone,
        c.name,
        c.budget,
      ]);
    }
  }

  const accStmt = sqliteDb.prepare(`SELECT COUNT(*) as cnt FROM accounts WHERE phone = ?`);
  accStmt.bind([phone]);
  accStmt.step();
  const accCount = accStmt.getAsObject().cnt;
  accStmt.free();

  if (accCount === 0) {
    for (const a of DEFAULT_ACCOUNTS) {
      sqliteDb.run(`INSERT INTO accounts (id, phone, name, type, balance) VALUES (?, ?, ?, ?, ?)`, [
        uid(),
        phone,
        a.name,
        a.type,
        a.balance,
      ]);
    }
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
        // If user was previously signed in without a JWT token, force clean re-login
        if (getUserPhone() && !getAuthToken()) {
          logoutUser();
        }
        return;
      }
    } else {
      console.warn(`Backend healthcheck failed (${res.status}) at ${healthUrl}, falling back to offline storage.`);
    }
  } catch (err) {
    console.warn("Backend API unreachable, falling back to offline storage:", err?.message || err);
    isPrismaActive = false;
  }

  if (isSupabaseConfigured) {
    const phone = getUserPhone() || "default";
    try {
      const { data: catData } = await supabase
        .from("categories")
        .select("id")
        .eq("phone", phone)
        .limit(1);
      if (!catData || catData.length === 0) {
        await supabase.from("settings").upsert({ phone, key: "currency", value: "₹" });
        await supabase
          .from("categories")
          .insert(DEFAULT_CATEGORIES.map((c) => ({ id: uid(), phone, ...c })));
      }
    } catch (err) {
      console.warn("Supabase initial setup check:", err);
    }
    return;
  }

  if (sqliteDb) return;
  const SQL = await initSqlJs({ locateFile: () => `/sql-wasm.wasm` });
  const savedData = await loadSqliteDBFromStorage();
  sqliteDb = savedData ? new SQL.Database(savedData) : new SQL.Database();

  sqliteDb.run(`
    CREATE TABLE IF NOT EXISTS users (
      phone TEXT PRIMARY KEY,
      password_hash TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
      phone TEXT NOT NULL DEFAULT 'default',
      key TEXT NOT NULL,
      value TEXT,
      PRIMARY KEY (phone, key)
    );
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      budget REAL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      type TEXT DEFAULT 'Bank',
      balance REAL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      cat_id TEXT,
      mode TEXT DEFAULT 'UPI',
      due_day INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS savings_goals (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL DEFAULT 'default',
      name TEXT NOT NULL,
      target_amount REAL NOT NULL,
      saved_amount REAL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL DEFAULT 'default',
      amount REAL NOT NULL,
      note TEXT,
      type TEXT DEFAULT 'outflow',
      mode TEXT DEFAULT 'UPI',
      cat_id TEXT,
      from_account TEXT,
      to_account TEXT,
      tags TEXT,
      date TEXT NOT NULL
    );
  `);

  // Migrate legacy single-user tables if present
  ensureSqliteColumn("categories", "phone", "TEXT NOT NULL DEFAULT 'default'");
  ensureSqliteColumn("expenses", "phone", "TEXT NOT NULL DEFAULT 'default'");
  ensureSqliteColumn("expenses", "from_account", "TEXT");
  ensureSqliteColumn("expenses", "to_account", "TEXT");
  ensureSqliteColumn("expenses", "tags", "TEXT");

  // Legacy settings table had `key TEXT PRIMARY KEY` without phone
  const settingsInfo = sqliteDb.prepare(`PRAGMA table_info(settings)`);
  const settingCols = [];
  while (settingsInfo.step()) settingCols.push(settingsInfo.getAsObject().name);
  settingsInfo.free();
  if (!settingCols.includes("phone")) {
    sqliteDb.run(`
      ALTER TABLE settings RENAME TO settings_legacy;
      CREATE TABLE settings (
        phone TEXT NOT NULL DEFAULT 'default',
        key TEXT NOT NULL,
        value TEXT,
        PRIMARY KEY (phone, key)
      );
      INSERT INTO settings (phone, key, value)
      SELECT 'default', key, value FROM settings_legacy;
      DROP TABLE settings_legacy;
    `);
  }

  seedSqliteUser(getUserPhone() || "default");
  await saveSqliteDB();
}

export function getActiveDbProviderName() {
  if (isPrismaActive) return "Express Server (Prisma + PostgreSQL)";
  if (isSupabaseConfigured) return "Supabase Database";
  return "Local SQLite (IndexedDB)";
}

/* ================================================================== */
/*  Settings                                                           */
/* ================================================================== */

export async function getSetting(key) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    try {
      const data = await apiFetch(`/api/settings?key=${encodeURIComponent(key)}`);
      return data.value || "₹";
    } catch (e) {
      console.error("Prisma getSetting error:", e);
      return "₹";
    }
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("settings")
      .select("value")
      .eq("phone", phone)
      .eq("key", key)
      .maybeSingle();
    return data ? data.value : "₹";
  }

  if (!sqliteDb) return "₹";
  const stmt = sqliteDb.prepare(`SELECT value FROM settings WHERE phone = ? AND key = ?`);
  stmt.bind([phone, key]);
  let val;
  if (stmt.step()) val = stmt.getAsObject().value;
  stmt.free();
  return val || "₹";
}

export async function setSetting(key, value) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    await apiFetch(`/api/settings`, {
      method: "POST",
      body: JSON.stringify({ key, value }),
    });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("settings").upsert({ phone, key, value });
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(
    `INSERT INTO settings (phone, key, value) VALUES (?, ?, ?)
     ON CONFLICT(phone, key) DO UPDATE SET value = excluded.value`,
    [phone, key, value]
  );
  await saveSqliteDB();
}

/* ================================================================== */
/*  Categories                                                         */
/* ================================================================== */

export async function getAllCategories() {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    try {
      const data = await apiFetch(`/api/categories`);
      if (!Array.isArray(data)) return [];
      return data.map((c) => ({ id: c.id, name: c.name, budget: Number(c.budget) || 0 }));
    } catch (e) {
      console.error("Prisma getAllCategories error:", e);
      return [];
    }
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("categories")
      .select("id, name, budget")
      .eq("phone", phone)
      .order("created_at", { ascending: true });
    return (data || []).map((c) => ({ ...c, budget: Number(c.budget) || 0 }));
  }

  if (!sqliteDb) return [];
  seedSqliteUser(phone);
  const stmt = sqliteDb.prepare(
    `SELECT id, name, budget FROM categories WHERE phone = ? ORDER BY rowid`
  );
  stmt.bind([phone]);
  const rows = [];
  while (stmt.step()) {
    const obj = stmt.getAsObject();
    rows.push({ ...obj, budget: Number(obj.budget) || 0 });
  }
  stmt.free();
  return rows;
}

export async function insertCategory({ name, budget = 0 }) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    return apiFetch(`/api/categories`, {
      method: "POST",
      body: JSON.stringify({ name, budget }),
    });
  }

  const id = uid();
  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("categories")
      .insert({ id, phone, name, budget })
      .select("id, name, budget")
      .single();
    return data || { id, name, budget };
  }

  sqliteDb.run(`INSERT INTO categories (id, phone, name, budget) VALUES (?, ?, ?, ?)`, [
    id,
    phone,
    name,
    budget,
  ]);
  await saveSqliteDB();
  return { id, name, budget };
}

export async function updateCategory(id, fields) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    return apiFetch(`/api/categories/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(fields),
    });
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("categories")
      .update(fields)
      .eq("id", id)
      .eq("phone", phone)
      .select("id, name, budget")
      .single();
    return data;
  }

  const existingCategories = await getAllCategories();
  const existing = existingCategories.find((c) => c.id === id);
  if (!existing) return null;

  const merged = { ...existing, ...fields, id };
  sqliteDb.run(`UPDATE categories SET name = ?, budget = ? WHERE id = ? AND phone = ?`, [
    merged.name,
    merged.budget,
    id,
    phone,
  ]);
  await saveSqliteDB();
  return merged;
}

export async function deleteCategory(id) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    await apiFetch(`/api/categories/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("expenses").update({ cat_id: null }).eq("cat_id", id).eq("phone", phone);
    await supabase.from("categories").delete().eq("id", id).eq("phone", phone);
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(`UPDATE expenses SET cat_id = NULL WHERE cat_id = ? AND phone = ?`, [id, phone]);
  sqliteDb.run(`UPDATE subscriptions SET cat_id = NULL WHERE cat_id = ? AND phone = ?`, [id, phone]);
  sqliteDb.run(`DELETE FROM categories WHERE id = ? AND phone = ?`, [id, phone]);
  await saveSqliteDB();
}

/* ================================================================== */
/*  Account Balance Helpers (Supabase & SQLite)                        */
/* ================================================================== */

function normalizeExpense(e) {
  return {
    id: e.id,
    amount: Number(e.amount),
    note: e.note || "",
    type: e.type || "outflow",
    mode: e.mode || "UPI",
    catId: e.catId || e.cat_id || "none",
    fromAccount: e.fromAccount || e.from_account || "",
    toAccount: e.toAccount || e.to_account || "",
    tags: e.tags || "",
    date: e.date,
  };
}

function applySqliteBalanceDelta(phone, expense, direction = 1) {
  const amtVal = Number(expense.amount) || 0;
  if (amtVal <= 0 || !sqliteDb) return;
  const delta = amtVal * direction;

  if (expense.type === "transfer") {
    if (expense.fromAccount) {
      sqliteDb.run(`UPDATE accounts SET balance = balance - ? WHERE id = ? AND phone = ?`, [
        delta,
        expense.fromAccount,
        phone,
      ]);
    }
    if (expense.toAccount) {
      sqliteDb.run(`UPDATE accounts SET balance = balance + ? WHERE id = ? AND phone = ?`, [
        delta,
        expense.toAccount,
        phone,
      ]);
    }
  } else if (expense.type === "inflow") {
    const target = expense.toAccount || expense.fromAccount;
    if (target) {
      sqliteDb.run(`UPDATE accounts SET balance = balance + ? WHERE id = ? AND phone = ?`, [
        delta,
        target,
        phone,
      ]);
    }
  } else {
    const source = expense.fromAccount || expense.toAccount;
    if (source) {
      sqliteDb.run(`UPDATE accounts SET balance = balance - ? WHERE id = ? AND phone = ?`, [
        delta,
        source,
        phone,
      ]);
    }
  }
}

async function applySupabaseBalanceDelta(phone, expense, direction = 1) {
  const amtVal = Number(expense.amount) || 0;
  if (amtVal <= 0) return;
  const adjust = async (accId, diff) => {
    if (!accId) return;
    const { data } = await supabase
      .from("accounts")
      .select("balance")
      .eq("id", accId)
      .eq("phone", phone)
      .maybeSingle();
    if (data) {
      await supabase
        .from("accounts")
        .update({ balance: (Number(data.balance) || 0) + diff })
        .eq("id", accId)
        .eq("phone", phone);
    }
  };

  if (expense.type === "transfer") {
    await adjust(expense.fromAccount, -amtVal * direction);
    await adjust(expense.toAccount, amtVal * direction);
  } else if (expense.type === "inflow") {
    await adjust(expense.toAccount || expense.fromAccount, amtVal * direction);
  } else {
    await adjust(expense.fromAccount || expense.toAccount, -amtVal * direction);
  }
}

/* ================================================================== */
/*  Expenses                                                           */
/* ================================================================== */

export async function getExpensesByMonth(monthKey) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    try {
      const data = await apiFetch(`/api/expenses?monthKey=${encodeURIComponent(monthKey)}`);
      if (!Array.isArray(data)) return [];
      return data.map(normalizeExpense);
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
      .select("id, amount, note, type, mode, cat_id, from_account, to_account, tags, date")
      .eq("phone", phone)
      .gte("date", startStr)
      .lte("date", endStr)
      .order("date", { ascending: false });

    return (data || []).map(normalizeExpense);
  }

  if (!sqliteDb) return [];
  const stmt = sqliteDb.prepare(
    `SELECT id, amount, note, type, mode, cat_id as catId, from_account as fromAccount, to_account as toAccount, tags, date
     FROM expenses WHERE phone = ? AND date LIKE ? ORDER BY date DESC`
  );
  stmt.bind([phone, `${monthKey}-%`]);
  const rows = [];
  while (stmt.step()) {
    rows.push(normalizeExpense(stmt.getAsObject()));
  }
  stmt.free();
  return rows;
}

export async function insertExpense({
  amount,
  note = "",
  type = "outflow",
  mode = "UPI",
  catId = "",
  fromAccount = "",
  toAccount = "",
  tags = "",
  date,
}) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    const e = await apiFetch(`/api/expenses`, {
      method: "POST",
      body: JSON.stringify({ amount, note, type, mode, catId, fromAccount, toAccount, tags, date }),
    });
    return normalizeExpense(e);
  }

  const id = uid();
  const cat_id = type === "transfer" ? null : catId || null;

  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("expenses")
      .insert({
        id,
        phone,
        amount,
        note,
        type,
        mode,
        cat_id,
        from_account: fromAccount || null,
        to_account: toAccount || null,
        tags: tags || null,
        date,
      })
      .select("id, amount, note, type, mode, cat_id, from_account, to_account, tags, date")
      .single();

    const normalized = normalizeExpense(
      data || { id, amount, note, type, mode, cat_id, from_account: fromAccount, to_account: toAccount, tags, date }
    );
    await applySupabaseBalanceDelta(phone, normalized, 1);
    return normalized;
  }

  sqliteDb.run(
    `INSERT INTO expenses (id, phone, amount, note, type, mode, cat_id, from_account, to_account, tags, date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, phone, amount, note, type, mode, cat_id, fromAccount || null, toAccount || null, tags || null, date]
  );
  const created = normalizeExpense({
    id,
    amount,
    note,
    type,
    mode,
    catId: cat_id,
    fromAccount,
    toAccount,
    tags,
    date,
  });
  applySqliteBalanceDelta(phone, created, 1);
  await saveSqliteDB();
  return created;
}

export async function updateExpense(id, fields) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    const e = await apiFetch(`/api/expenses/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(fields),
    });
    return normalizeExpense(e);
  }

  if (isSupabaseConfigured) {
    const { data: existingRow } = await supabase
      .from("expenses")
      .select("id, amount, note, type, mode, cat_id, from_account, to_account, tags, date")
      .eq("id", id)
      .eq("phone", phone)
      .maybeSingle();

    const dbFields = {};
    if (fields.amount !== undefined) dbFields.amount = fields.amount;
    if (fields.note !== undefined) dbFields.note = fields.note;
    if (fields.type !== undefined) dbFields.type = fields.type;
    if (fields.mode !== undefined) dbFields.mode = fields.mode;
    if (fields.catId !== undefined) dbFields.cat_id = fields.catId || null;
    if (fields.fromAccount !== undefined) dbFields.from_account = fields.fromAccount || null;
    if (fields.toAccount !== undefined) dbFields.to_account = fields.toAccount || null;
    if (fields.tags !== undefined) dbFields.tags = fields.tags || null;
    if (fields.date !== undefined) dbFields.date = fields.date;

    const { data } = await supabase
      .from("expenses")
      .update(dbFields)
      .eq("id", id)
      .eq("phone", phone)
      .select("id, amount, note, type, mode, cat_id, from_account, to_account, tags, date")
      .single();

    if (existingRow && data) {
      await applySupabaseBalanceDelta(phone, normalizeExpense(existingRow), -1);
      await applySupabaseBalanceDelta(phone, normalizeExpense(data), 1);
    }
    return data ? normalizeExpense(data) : null;
  }

  if (!sqliteDb) return null;
  const oldStmt = sqliteDb.prepare(
    `SELECT id, amount, note, type, mode, cat_id as catId, from_account as fromAccount, to_account as toAccount, tags, date
     FROM expenses WHERE id = ? AND phone = ?`
  );
  oldStmt.bind([id, phone]);
  const oldRow = oldStmt.step() ? normalizeExpense(oldStmt.getAsObject()) : null;
  oldStmt.free();
  if (!oldRow) return null;

  const merged = normalizeExpense({ ...oldRow, ...fields, id });
  sqliteDb.run(
    `UPDATE expenses
     SET amount = ?, note = ?, type = ?, mode = ?, cat_id = ?, from_account = ?, to_account = ?, tags = ?, date = ?
     WHERE id = ? AND phone = ?`,
    [
      merged.amount,
      merged.note,
      merged.type,
      merged.mode,
      merged.type === "transfer" || merged.catId === "none" ? null : merged.catId || null,
      merged.fromAccount || null,
      merged.toAccount || null,
      merged.tags || null,
      merged.date,
      id,
      phone,
    ]
  );

  applySqliteBalanceDelta(phone, oldRow, -1);
  applySqliteBalanceDelta(phone, merged, 1);
  await saveSqliteDB();
  return merged;
}

export async function deleteExpense(id) {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    await apiFetch(`/api/expenses/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    return;
  }

  if (isSupabaseConfigured) {
    const { data: existingRow } = await supabase
      .from("expenses")
      .select("id, amount, type, from_account, to_account")
      .eq("id", id)
      .eq("phone", phone)
      .maybeSingle();
    if (existingRow) {
      await applySupabaseBalanceDelta(phone, normalizeExpense(existingRow), -1);
    }
    await supabase.from("expenses").delete().eq("id", id).eq("phone", phone);
    return;
  }

  if (!sqliteDb) return;
  const oldStmt = sqliteDb.prepare(
    `SELECT id, amount, type, from_account as fromAccount, to_account as toAccount FROM expenses WHERE id = ? AND phone = ?`
  );
  oldStmt.bind([id, phone]);
  const oldRow = oldStmt.step() ? normalizeExpense(oldStmt.getAsObject()) : null;
  oldStmt.free();

  if (oldRow) {
    applySqliteBalanceDelta(phone, oldRow, -1);
  }
  sqliteDb.run(`DELETE FROM expenses WHERE id = ? AND phone = ?`, [id, phone]);
  await saveSqliteDB();
}

/* ================================================================== */
/*  Reset All                                                          */
/* ================================================================== */

export async function resetAll() {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    await apiFetch(`/api/reset`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("expenses").delete().eq("phone", phone);
    await supabase.from("subscriptions").delete().eq("phone", phone);
    await supabase.from("savings_goals").delete().eq("phone", phone);
    await supabase.from("accounts").delete().eq("phone", phone);
    await supabase.from("categories").delete().eq("phone", phone);
    await supabase.from("settings").delete().eq("phone", phone);
    await supabase.from("settings").upsert({ phone, key: "currency", value: "₹" });
    await supabase
      .from("categories")
      .insert(DEFAULT_CATEGORIES.map((c) => ({ id: uid(), phone, ...c })));
    await supabase
      .from("accounts")
      .insert(DEFAULT_ACCOUNTS.map((a) => ({ id: uid(), phone, ...a })));
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(`DELETE FROM expenses WHERE phone = ?`, [phone]);
  sqliteDb.run(`DELETE FROM subscriptions WHERE phone = ?`, [phone]);
  sqliteDb.run(`DELETE FROM savings_goals WHERE phone = ?`, [phone]);
  sqliteDb.run(`DELETE FROM accounts WHERE phone = ?`, [phone]);
  sqliteDb.run(`DELETE FROM categories WHERE phone = ?`, [phone]);
  sqliteDb.run(`DELETE FROM settings WHERE phone = ?`, [phone]);
  seedSqliteUser(phone);
  await saveSqliteDB();
}

/* ================================================================== */
/*  Export / Backup & Import Functions                                */
/* ================================================================== */

export function sanitizeCsvCell(val) {
  const str = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function exportDataAsJSON() {
  const phone = getUserPhone() || "default";

  if (isPrismaActive) {
    const data = await apiFetch(`/api/export`);
    return JSON.stringify(data, null, 2);
  }

  const [currency, categories, accounts, subscriptions, savingsGoals] = await Promise.all([
    getSetting("currency"),
    getAllCategories(),
    getAllAccounts(),
    getAllSubscriptions(),
    getAllSavingsGoals(),
  ]);

  let expenses = [];
  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("expenses")
      .select("*")
      .eq("phone", phone)
      .order("date", { ascending: false });
    expenses = (data || []).map(normalizeExpense);
  } else if (sqliteDb) {
    const stmt = sqliteDb.prepare(
      `SELECT id, amount, note, type, mode, cat_id as catId, from_account as fromAccount, to_account as toAccount, tags, date
       FROM expenses WHERE phone = ? ORDER BY date DESC`
    );
    stmt.bind([phone]);
    while (stmt.step()) expenses.push(normalizeExpense(stmt.getAsObject()));
    stmt.free();
  }

  return JSON.stringify(
    {
      version: 2,
      exportDate: new Date().toISOString(),
      settings: { currency },
      categories,
      accounts,
      subscriptions,
      savingsGoals,
      expenses,
    },
    null,
    2
  );
}

export async function exportDataAsCSV(monthKey = "") {
  const phone = getUserPhone() || "default";
  const [currency, categories, accounts] = await Promise.all([
    getSetting("currency"),
    getAllCategories(),
    getAllAccounts(),
  ]);
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));

  let expenses = [];
  if (isPrismaActive) {
    const qs = monthKey ? `?monthKey=${encodeURIComponent(monthKey)}` : "";
    const data = await apiFetch(`/api/export${qs}`);
    expenses = (data.expenses || []).map(normalizeExpense);
  } else if (monthKey) {
    expenses = await getExpensesByMonth(monthKey);
  } else if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("expenses")
      .select("*")
      .eq("phone", phone)
      .order("date", { ascending: false });
    expenses = (data || []).map(normalizeExpense);
  } else if (sqliteDb) {
    const stmt = sqliteDb.prepare(
      `SELECT id, amount, note, type, mode, cat_id as catId, from_account as fromAccount, to_account as toAccount, tags, date
       FROM expenses WHERE phone = ? ORDER BY date DESC`
    );
    stmt.bind([phone]);
    while (stmt.step()) expenses.push(normalizeExpense(stmt.getAsObject()));
    stmt.free();
  }

  const headers = [
    "ID",
    "Date",
    "Type",
    "Note",
    "Category",
    "Payment Mode",
    "From Account",
    "To Account",
    "Tags",
    `Amount (${currency})`,
  ];
  const csvRows = [headers.map(sanitizeCsvCell).join(",")];

  for (const e of expenses) {
    const catName =
      e.type === "transfer"
        ? "Transfer"
        : catMap.get(e.catId) || "Unassigned";
    const row = [
      sanitizeCsvCell(e.id),
      sanitizeCsvCell(e.date),
      sanitizeCsvCell(e.type || "outflow"),
      sanitizeCsvCell(e.note || ""),
      sanitizeCsvCell(catName),
      sanitizeCsvCell(e.mode || "UPI"),
      sanitizeCsvCell(accMap.get(e.fromAccount) || ""),
      sanitizeCsvCell(accMap.get(e.toAccount) || ""),
      sanitizeCsvCell(e.tags || ""),
      Number(e.amount) || 0,
    ];
    csvRows.push(row.join(","));
  }

  return csvRows.join("\n");
}

export async function importDataFromJSON(jsonString) {
  try {
    const data = JSON.parse(jsonString);
    if (!data || (!Array.isArray(data.categories) && !Array.isArray(data.expenses))) {
      return false;
    }

    const phone = getUserPhone() || "default";

    if (isPrismaActive) {
      await apiFetch(`/api/import`, {
        method: "POST",
        body: JSON.stringify({ data }),
      });
      return true;
    }

    if (data.settings?.currency) {
      await setSetting("currency", data.settings.currency);
    }

    if (Array.isArray(data.categories)) {
      for (const c of data.categories) {
        if (!c?.name) continue;
        const id = c.id || uid();
        if (isSupabaseConfigured) {
          await supabase.from("categories").upsert({
            id,
            phone,
            name: c.name,
            budget: Number(c.budget) || 0,
          });
        } else if (sqliteDb) {
          sqliteDb.run(
            `INSERT INTO categories (id, phone, name, budget) VALUES (?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name=excluded.name, budget=excluded.budget`,
            [id, phone, c.name, Number(c.budget) || 0]
          );
        }
      }
    }

    if (Array.isArray(data.accounts)) {
      for (const a of data.accounts) {
        if (!a?.name) continue;
        const id = a.id || uid();
        if (isSupabaseConfigured) {
          await supabase.from("accounts").upsert({
            id,
            phone,
            name: a.name,
            type: a.type || "Bank",
            balance: Number(a.balance) || 0,
          });
        } else if (sqliteDb) {
          sqliteDb.run(
            `INSERT INTO accounts (id, phone, name, type, balance) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name=excluded.name, type=excluded.type, balance=excluded.balance`,
            [id, phone, a.name, a.type || "Bank", Number(a.balance) || 0]
          );
        }
      }
    }

    if (Array.isArray(data.subscriptions)) {
      for (const s of data.subscriptions) {
        if (!s?.name) continue;
        const id = s.id || uid();
        if (isSupabaseConfigured) {
          await supabase.from("subscriptions").upsert({
            id,
            phone,
            name: s.name,
            amount: Number(s.amount) || 0,
            cat_id: s.catId || s.cat_id || null,
            mode: s.mode || "UPI",
            due_day: Number(s.dueDay ?? s.due_day) || 1,
          });
        } else if (sqliteDb) {
          sqliteDb.run(
            `INSERT INTO subscriptions (id, phone, name, amount, cat_id, mode, due_day) VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name=excluded.name, amount=excluded.amount, cat_id=excluded.cat_id, mode=excluded.mode, due_day=excluded.due_day`,
            [id, phone, s.name, Number(s.amount) || 0, s.catId || s.cat_id || null, s.mode || "UPI", Number(s.dueDay ?? s.due_day) || 1]
          );
        }
      }
    }

    if (Array.isArray(data.savingsGoals)) {
      for (const g of data.savingsGoals) {
        if (!g?.name) continue;
        const id = g.id || uid();
        if (isSupabaseConfigured) {
          await supabase.from("savings_goals").upsert({
            id,
            phone,
            name: g.name,
            target_amount: Number(g.targetAmount ?? g.target_amount) || 0,
            saved_amount: Number(g.savedAmount ?? g.saved_amount) || 0,
          });
        } else if (sqliteDb) {
          sqliteDb.run(
            `INSERT INTO savings_goals (id, phone, name, target_amount, saved_amount) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name=excluded.name, target_amount=excluded.target_amount, saved_amount=excluded.saved_amount`,
            [id, phone, g.name, Number(g.targetAmount ?? g.target_amount) || 0, Number(g.savedAmount ?? g.saved_amount) || 0]
          );
        }
      }
    }

    if (Array.isArray(data.expenses)) {
      for (const e of data.expenses) {
        const id = e.id || uid();
        const catId = e.catId || e.cat_id || null;
        const fromAcc = e.fromAccount || e.from_account || null;
        const toAcc = e.toAccount || e.to_account || null;
        if (isSupabaseConfigured) {
          await supabase.from("expenses").upsert({
            id,
            phone,
            amount: Number(e.amount) || 0,
            note: e.note || "",
            type: e.type || "outflow",
            mode: e.mode || "UPI",
            cat_id: catId === "none" ? null : catId,
            from_account: fromAcc,
            to_account: toAcc,
            tags: e.tags || null,
            date: e.date,
          });
        } else if (sqliteDb) {
          sqliteDb.run(
            `INSERT INTO expenses (id, phone, amount, note, type, mode, cat_id, from_account, to_account, tags, date)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET amount=excluded.amount, note=excluded.note, type=excluded.type, mode=excluded.mode, cat_id=excluded.cat_id, from_account=excluded.from_account, to_account=excluded.to_account, tags=excluded.tags, date=excluded.date`,
            [
              id,
              phone,
              Number(e.amount) || 0,
              e.note || "",
              e.type || "outflow",
              e.mode || "UPI",
              catId === "none" ? null : catId,
              fromAcc,
              toAcc,
              e.tags || null,
              e.date,
            ]
          );
        }
      }
    }

    if (!isPrismaActive && !isSupabaseConfigured) {
      await saveSqliteDB();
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
      const data = await apiFetch(`/api/accounts`);
      return Array.isArray(data)
        ? data.map((a) => ({ ...a, balance: Number(a.balance) || 0 }))
        : [];
    } catch (e) {
      console.error("Prisma getAllAccounts error:", e);
      return [];
    }
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("accounts")
      .select("id, name, type, balance")
      .eq("phone", phone)
      .order("created_at", { ascending: true });
    return (data || []).map((a) => ({ ...a, balance: Number(a.balance) || 0 }));
  }

  if (!sqliteDb) return [];
  seedSqliteUser(phone);
  const stmt = sqliteDb.prepare(
    `SELECT id, name, type, balance FROM accounts WHERE phone = ? ORDER BY rowid`
  );
  stmt.bind([phone]);
  const rows = [];
  while (stmt.step()) {
    const obj = stmt.getAsObject();
    rows.push({ ...obj, balance: Number(obj.balance) || 0 });
  }
  stmt.free();
  return rows;
}

export async function insertAccount({ name, type = "Bank", balance = 0 }) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    return apiFetch(`/api/accounts`, {
      method: "POST",
      body: JSON.stringify({ name, type, balance }),
    });
  }

  const id = uid();
  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("accounts")
      .insert({ id, phone, name, type, balance })
      .select("id, name, type, balance")
      .single();
    return data || { id, name, type, balance };
  }

  sqliteDb.run(`INSERT INTO accounts (id, phone, name, type, balance) VALUES (?, ?, ?, ?, ?)`, [
    id,
    phone,
    name,
    type,
    balance,
  ]);
  await saveSqliteDB();
  return { id, name, type, balance };
}

export async function updateAccount(id, fields) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    return apiFetch(`/api/accounts/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(fields),
    });
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("accounts")
      .update(fields)
      .eq("id", id)
      .eq("phone", phone)
      .select("id, name, type, balance")
      .single();
    return data;
  }

  const existing = (await getAllAccounts()).find((a) => a.id === id);
  if (!existing) return null;
  const merged = { ...existing, ...fields, id };
  sqliteDb.run(`UPDATE accounts SET name = ?, type = ?, balance = ? WHERE id = ? AND phone = ?`, [
    merged.name,
    merged.type,
    Number(merged.balance) || 0,
    id,
    phone,
  ]);
  await saveSqliteDB();
  return merged;
}

export async function deleteAccount(id) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    await apiFetch(`/api/accounts/${encodeURIComponent(id)}`, { method: "DELETE" });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("accounts").delete().eq("id", id).eq("phone", phone);
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(`DELETE FROM accounts WHERE id = ? AND phone = ?`, [id, phone]);
  await saveSqliteDB();
}

/* ================================================================== */
/*  Subscriptions & Recurring Bills                                   */
/* ================================================================== */

export async function getAllSubscriptions() {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    try {
      const data = await apiFetch(`/api/subscriptions`);
      return Array.isArray(data)
        ? data.map((s) => ({ ...s, amount: Number(s.amount) || 0, dueDay: Number(s.dueDay) || 1 }))
        : [];
    } catch (e) {
      console.error("Prisma getAllSubscriptions error:", e);
      return [];
    }
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("subscriptions")
      .select("id, name, amount, cat_id, mode, due_day")
      .eq("phone", phone)
      .order("created_at", { ascending: true });
    return (data || []).map((s) => ({
      id: s.id,
      name: s.name,
      amount: Number(s.amount) || 0,
      catId: s.cat_id || null,
      mode: s.mode || "UPI",
      dueDay: Number(s.due_day) || 1,
    }));
  }

  if (!sqliteDb) return [];
  const stmt = sqliteDb.prepare(
    `SELECT id, name, amount, cat_id as catId, mode, due_day as dueDay
     FROM subscriptions WHERE phone = ? ORDER BY rowid`
  );
  stmt.bind([phone]);
  const rows = [];
  while (stmt.step()) {
    const obj = stmt.getAsObject();
    rows.push({
      ...obj,
      amount: Number(obj.amount) || 0,
      dueDay: Number(obj.dueDay) || 1,
    });
  }
  stmt.free();
  return rows;
}

export async function insertSubscription({ name, amount, catId = null, mode = "UPI", dueDay = 1 }) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    return apiFetch(`/api/subscriptions`, {
      method: "POST",
      body: JSON.stringify({ name, amount, catId, mode, dueDay }),
    });
  }

  const id = uid();
  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("subscriptions")
      .insert({ id, phone, name, amount, cat_id: catId || null, mode, due_day: dueDay })
      .select("id, name, amount, cat_id, mode, due_day")
      .single();
    return data
      ? { id: data.id, name: data.name, amount: Number(data.amount), catId: data.cat_id, mode: data.mode, dueDay: data.due_day }
      : { id, name, amount, catId, mode, dueDay };
  }

  sqliteDb.run(
    `INSERT INTO subscriptions (id, phone, name, amount, cat_id, mode, due_day) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, phone, name, amount, catId || null, mode, dueDay]
  );
  await saveSqliteDB();
  return { id, name, amount, catId, mode, dueDay };
}

export async function updateSubscription(id, fields) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    return apiFetch(`/api/subscriptions/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(fields),
    });
  }

  if (isSupabaseConfigured) {
    const dbFields = {};
    if (fields.name !== undefined) dbFields.name = fields.name;
    if (fields.amount !== undefined) dbFields.amount = fields.amount;
    if (fields.catId !== undefined) dbFields.cat_id = fields.catId || null;
    if (fields.mode !== undefined) dbFields.mode = fields.mode;
    if (fields.dueDay !== undefined) dbFields.due_day = fields.dueDay;
    const { data } = await supabase
      .from("subscriptions")
      .update(dbFields)
      .eq("id", id)
      .eq("phone", phone)
      .select("id, name, amount, cat_id, mode, due_day")
      .single();
    return data
      ? { id: data.id, name: data.name, amount: Number(data.amount), catId: data.cat_id, mode: data.mode, dueDay: data.due_day }
      : null;
  }

  const existing = (await getAllSubscriptions()).find((s) => s.id === id);
  if (!existing) return null;
  const merged = { ...existing, ...fields, id };
  sqliteDb.run(
    `UPDATE subscriptions SET name = ?, amount = ?, cat_id = ?, mode = ?, due_day = ? WHERE id = ? AND phone = ?`,
    [merged.name, Number(merged.amount) || 0, merged.catId || null, merged.mode, Number(merged.dueDay) || 1, id, phone]
  );
  await saveSqliteDB();
  return merged;
}

export async function deleteSubscription(id) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    await apiFetch(`/api/subscriptions/${encodeURIComponent(id)}`, { method: "DELETE" });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("subscriptions").delete().eq("id", id).eq("phone", phone);
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(`DELETE FROM subscriptions WHERE id = ? AND phone = ?`, [id, phone]);
  await saveSqliteDB();
}

/* ================================================================== */
/*  Savings Goals                                                     */
/* ================================================================== */

export async function getAllSavingsGoals() {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    try {
      const data = await apiFetch(`/api/savings-goals`);
      return Array.isArray(data)
        ? data.map((g) => ({
            ...g,
            targetAmount: Number(g.targetAmount) || 0,
            savedAmount: Number(g.savedAmount) || 0,
          }))
        : [];
    } catch (e) {
      console.error("Prisma getAllSavingsGoals error:", e);
      return [];
    }
  }

  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("savings_goals")
      .select("id, name, target_amount, saved_amount")
      .eq("phone", phone)
      .order("created_at", { ascending: true });
    return (data || []).map((g) => ({
      id: g.id,
      name: g.name,
      targetAmount: Number(g.target_amount) || 0,
      savedAmount: Number(g.saved_amount) || 0,
    }));
  }

  if (!sqliteDb) return [];
  const stmt = sqliteDb.prepare(
    `SELECT id, name, target_amount as targetAmount, saved_amount as savedAmount
     FROM savings_goals WHERE phone = ? ORDER BY rowid`
  );
  stmt.bind([phone]);
  const rows = [];
  while (stmt.step()) {
    const obj = stmt.getAsObject();
    rows.push({
      ...obj,
      targetAmount: Number(obj.targetAmount) || 0,
      savedAmount: Number(obj.savedAmount) || 0,
    });
  }
  stmt.free();
  return rows;
}

export async function insertSavingsGoal({ name, targetAmount, savedAmount = 0 }) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    return apiFetch(`/api/savings-goals`, {
      method: "POST",
      body: JSON.stringify({ name, targetAmount, savedAmount }),
    });
  }

  const id = uid();
  if (isSupabaseConfigured) {
    const { data } = await supabase
      .from("savings_goals")
      .insert({ id, phone, name, target_amount: targetAmount, saved_amount: savedAmount })
      .select("id, name, target_amount, saved_amount")
      .single();
    return data
      ? { id: data.id, name: data.name, targetAmount: Number(data.target_amount), savedAmount: Number(data.saved_amount) }
      : { id, name, targetAmount, savedAmount };
  }

  sqliteDb.run(
    `INSERT INTO savings_goals (id, phone, name, target_amount, saved_amount) VALUES (?, ?, ?, ?, ?)`,
    [id, phone, name, targetAmount, savedAmount]
  );
  await saveSqliteDB();
  return { id, name, targetAmount, savedAmount };
}

export async function updateSavingsGoal(id, fields) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    return apiFetch(`/api/savings-goals/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(fields),
    });
  }

  if (isSupabaseConfigured) {
    const dbFields = {};
    if (fields.name !== undefined) dbFields.name = fields.name;
    if (fields.targetAmount !== undefined) dbFields.target_amount = fields.targetAmount;
    if (fields.savedAmount !== undefined) dbFields.saved_amount = fields.savedAmount;
    const { data } = await supabase
      .from("savings_goals")
      .update(dbFields)
      .eq("id", id)
      .eq("phone", phone)
      .select("id, name, target_amount, saved_amount")
      .single();
    return data
      ? { id: data.id, name: data.name, targetAmount: Number(data.target_amount), savedAmount: Number(data.saved_amount) }
      : null;
  }

  const existing = (await getAllSavingsGoals()).find((g) => g.id === id);
  if (!existing) return null;
  const merged = { ...existing, ...fields, id };
  sqliteDb.run(
    `UPDATE savings_goals SET name = ?, target_amount = ?, saved_amount = ? WHERE id = ? AND phone = ?`,
    [merged.name, Number(merged.targetAmount) || 0, Number(merged.savedAmount) || 0, id, phone]
  );
  await saveSqliteDB();
  return merged;
}

export async function deleteSavingsGoal(id) {
  const phone = getUserPhone() || "default";
  if (isPrismaActive) {
    await apiFetch(`/api/savings-goals/${encodeURIComponent(id)}`, { method: "DELETE" });
    return;
  }

  if (isSupabaseConfigured) {
    await supabase.from("savings_goals").delete().eq("id", id).eq("phone", phone);
    return;
  }

  if (!sqliteDb) return;
  sqliteDb.run(`DELETE FROM savings_goals WHERE id = ? AND phone = ?`, [id, phone]);
  await saveSqliteDB();
}
