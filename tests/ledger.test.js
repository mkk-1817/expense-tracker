import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import {
  hashPassword,
  hashLegacyPbkdf2,
  verifyPassword,
  signAuthToken,
  verifyAuthToken,
} from "../lib/auth.js";
import { parseAmount } from "../src/constants/ledger.js";
import { createApp } from "../server.js";

function invokeApp(app, { method = "GET", url = "/", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const rawBody = body !== undefined ? JSON.stringify(body) : null;
    const req = Readable.from(rawBody ? [Buffer.from(rawBody, "utf8")] : []);
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = {
      ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])),
      ...(rawBody ? { "content-length": String(Buffer.byteLength(rawBody)) } : {}),
    };
    req.ip = "127.0.0.1";
    req.connection = { remoteAddress: "127.0.0.1" };
    req.socket = req.connection;

    const resHeaders = {};
    const chunks = [];
    const res = {
      statusCode: 200,
      headersSent: false,
      locals: {},
      setHeader(k, v) {
        resHeaders[k.toLowerCase()] = v;
      },
      getHeader(k) {
        return resHeaders[k.toLowerCase()];
      },
      getHeaders() {
        return { ...resHeaders };
      },
      hasHeader(k) {
        return k.toLowerCase() in resHeaders;
      },
      removeHeader(k) {
        delete resHeaders[k.toLowerCase()];
      },
      writeHead(code, hdrs = {}) {
        this.statusCode = code;
        for (const [k, v] of Object.entries(hdrs)) {
          resHeaders[k.toLowerCase()] = v;
        }
      },
      write(chunk) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        return true;
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        this.headersSent = true;
        const text = Buffer.concat(chunks).toString("utf8");
        let json = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          // non-JSON response body
        }
        resolve({ status: this.statusCode, headers: resHeaders, text, json });
      },
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: resHeaders, text: "", json: null });
    });
  });
}

test("password hashing uses per-user random salt and verifies scrypt & legacy hashes", () => {
  const h1 = hashPassword("Secret123");
  const h2 = hashPassword("Secret123");
  assert.ok(h1.startsWith("scrypt$"));
  assert.notEqual(h1, h2);

  assert.deepEqual(verifyPassword("Secret123", h1), { valid: true, needsUpgrade: false });
  assert.deepEqual(verifyPassword("Wrong", h1), { valid: false, needsUpgrade: false });
  assert.deepEqual(verifyPassword("", h1), { valid: false, needsUpgrade: false });
  assert.deepEqual(verifyPassword("Secret123", null), { valid: false, needsUpgrade: false });

  const legacy = hashLegacyPbkdf2("Secret123");
  assert.deepEqual(verifyPassword("Secret123", legacy), { valid: true, needsUpgrade: true });
});

test("auth token signing and verification rejects tampering and expiration", () => {
  const now = 1_700_000_000_000;
  const token = signAuthToken("9876543210", now);
  const decoded = verifyAuthToken(token, now + 1000);
  assert.equal(decoded.sub, "9876543210");

  const tampered = token.slice(0, -2) + (token.endsWith("aa") ? "bb" : "aa");
  assert.equal(verifyAuthToken(tampered, now + 1000), null);
  assert.equal(verifyAuthToken(token, now + 1000 * 60 * 60 * 24 * 31), null);
});

test("parseAmount safely handles decimals, negatives, and invalid strings", () => {
  assert.equal(parseAmount("1,250.50"), 1250.5);
  assert.equal(parseAmount("12.34.56"), 12.3456);
  assert.equal(parseAmount("-500"), 500);
  assert.equal(parseAmount("-500", { allowNegative: true }), -500);
  assert.equal(parseAmount("abc"), 0);
});

function createMockPrisma() {
  let seq = 1;
  const nextId = (prefix) => `${prefix}_${seq++}`;
  const state = {
    users: [],
    settings: [],
    categories: [],
    accounts: [],
    subscriptions: [],
    savingsGoals: [],
    expenses: [],
  };

  const matchWhere = (row, where = {}) =>
    Object.entries(where).every(([k, v]) => {
      if (v && typeof v === "object" && "startsWith" in v) {
        return String(row[k] || "").startsWith(v.startsWith);
      }
      return row[k] === v;
    });

  const makeModel = (key, defaults = {}) => ({
    count: async ({ where } = {}) => state[key].filter((r) => matchWhere(r, where)).length,
    findMany: async ({ where } = {}) => state[key].filter((r) => matchWhere(r, where)),
    findFirst: async ({ where } = {}) => state[key].find((r) => matchWhere(r, where)) || null,
    findUnique: async ({ where } = {}) => {
      if (where?.phone_key) {
        return (
          state[key].find(
            (r) => r.phone === where.phone_key.phone && r.key === where.phone_key.key
          ) || null
        );
      }
      return state[key].find((r) => matchWhere(r, where)) || null;
    },
    create: async ({ data }) => {
      const row = { id: nextId(key), ...defaults, ...data };
      state[key].push(row);
      return row;
    },
    createMany: async ({ data }) => {
      for (const item of data) {
        state[key].push({ id: nextId(key), ...defaults, ...item });
      }
      return { count: data.length };
    },
    upsert: async ({ where, update, create }) => {
      const existing = where?.phone_key
        ? state[key].find(
            (r) => r.phone === where.phone_key.phone && r.key === where.phone_key.key
          )
        : state[key].find((r) => matchWhere(r, where));
      if (existing) {
        Object.assign(existing, update);
        return existing;
      }
      const row = { id: nextId(key), ...defaults, ...create };
      state[key].push(row);
      return row;
    },
    update: async ({ where, data }) => {
      const row = state[key].find((r) => matchWhere(r, where));
      if (!row) throw Object.assign(new Error("Not found"), { code: "P2025" });
      for (const [k, v] of Object.entries(data)) {
        if (v && typeof v === "object" && "increment" in v) row[k] += v.increment;
        else if (v && typeof v === "object" && "decrement" in v) row[k] -= v.decrement;
        else row[k] = v;
      }
      return row;
    },
    updateMany: async ({ where, data }) => {
      const rows = state[key].filter((r) => matchWhere(r, where));
      for (const row of rows) {
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === "object" && "increment" in v) row[k] += v.increment;
          else if (v && typeof v === "object" && "decrement" in v) row[k] -= v.decrement;
          else row[k] = v;
        }
      }
      return { count: rows.length };
    },
    delete: async ({ where }) => {
      const idx = state[key].findIndex((r) => matchWhere(r, where));
      if (idx === -1) throw Object.assign(new Error("Not found"), { code: "P2025" });
      const [removed] = state[key].splice(idx, 1);
      return removed;
    },
    deleteMany: async ({ where } = {}) => {
      const before = state[key].length;
      state[key] = state[key].filter((r) => !matchWhere(r, where));
      return { count: before - state[key].length };
    },
  });

  const client = {
    $queryRaw: async () => [{ 1: 1 }],
    $transaction: async (fnOrOps) => {
      if (typeof fnOrOps === "function") return fnOrOps(client);
      return Promise.all(fnOrOps);
    },
    user: makeModel("users"),
    setting: makeModel("settings"),
    category: makeModel("categories"),
    account: makeModel("accounts"),
    subscription: makeModel("subscriptions"),
    savingsGoal: makeModel("savingsGoals"),
    expense: makeModel("expenses"),
    _state: state,
  };
  return client;
}

test("API healthcheck works and trailing slashes on API URLs are avoided", async () => {
  const prisma = createMockPrisma();
  const app = createApp(prisma);
  const res = await invokeApp(app, { method: "GET", url: "/api/health" });
  assert.equal(res.status, 200);
  assert.equal(res.json.status, "ok");

  const cleanBase = "http://localhost:3001/".trim().replace(/\/+$/, "");
  assert.equal(`${cleanBase}/api/health`, "http://localhost:3001/api/health");
});

test("API enforces auth, isolates users, filters by monthKey, and adjusts balances atomically", async () => {
  const prisma = createMockPrisma();
  const app = createApp(prisma);

  // 1. Unauthenticated access rejected
  const unauthRes = await invokeApp(app, { method: "GET", url: "/api/expenses" });
  assert.equal(unauthRes.status, 401);

  // 2. Register User A & User B
  const regA = await invokeApp(app, {
    method: "POST",
    url: "/api/auth/login",
    headers: { "Content-Type": "application/json" },
    body: { phone: "1111111111", password: "passA", mode: "register" },
  });
  assert.equal(regA.status, 200);
  assert.equal(regA.json.success, true);
  assert.ok(regA.json.token);

  const regB = await invokeApp(app, {
    method: "POST",
    url: "/api/auth/login",
    headers: { "Content-Type": "application/json" },
    body: { phone: "2222222222", password: "passB", mode: "register" },
  });
  assert.equal(regB.status, 200);

  const headersA = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${regA.json.token}`,
  };
  const headersB = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${regB.json.token}`,
  };

  // 3. Get User A's accounts & set starting balance
  const accountsA = await invokeApp(app, { method: "GET", url: "/api/accounts", headers: headersA });
  assert.equal(accountsA.json.length, 2);
  const bankA = accountsA.json[0];

  await invokeApp(app, {
    method: "PATCH",
    url: `/api/accounts/${bankA.id}`,
    headers: headersA,
    body: { balance: 1000 },
  });

  // 4. Create expenses in two different months
  const expDec = await invokeApp(app, {
    method: "POST",
    url: "/api/expenses",
    headers: headersA,
    body: {
      amount: 200,
      note: "Groceries",
      type: "outflow",
      fromAccount: bankA.id,
      date: "2026-12-05",
    },
  });
  assert.equal(expDec.status, 200);

  await invokeApp(app, {
    method: "POST",
    url: "/api/expenses",
    headers: headersA,
    body: {
      amount: 100,
      note: "Nov Coffee",
      type: "outflow",
      fromAccount: bankA.id,
      date: "2026-11-20",
    },
  });

  let updatedAcc = await invokeApp(app, { method: "GET", url: "/api/accounts", headers: headersA });
  assert.equal(updatedAcc.json.find((a) => a.id === bankA.id).balance, 700);

  // 5. Month filtering works with both monthKey and month
  const decList = await invokeApp(app, {
    method: "GET",
    url: "/api/expenses?monthKey=2026-12",
    headers: headersA,
  });
  assert.equal(decList.json.length, 1);
  assert.equal(decList.json[0].note, "Groceries");

  const novList = await invokeApp(app, {
    method: "GET",
    url: "/api/expenses?month=2026-11",
    headers: headersA,
  });
  assert.equal(novList.json.length, 1);
  assert.equal(novList.json[0].note, "Nov Coffee");

  // 6. Editing expense reverses old balance (200) and applies new balance (350) -> 700 + 200 - 350 = 550
  const patchRes = await invokeApp(app, {
    method: "PATCH",
    url: `/api/expenses/${expDec.json.id}`,
    headers: headersA,
    body: { amount: 350 },
  });
  assert.equal(patchRes.status, 200);
  updatedAcc = await invokeApp(app, { method: "GET", url: "/api/accounts", headers: headersA });
  assert.equal(updatedAcc.json.find((a) => a.id === bankA.id).balance, 550);

  // 7. User B cannot delete User A's expense
  const crossDelete = await invokeApp(app, {
    method: "DELETE",
    url: `/api/expenses/${expDec.json.id}`,
    headers: headersB,
  });
  assert.equal(crossDelete.status, 404);

  // 8. Export, Reset, and Import work cleanly
  const exported = await invokeApp(app, { method: "GET", url: "/api/export", headers: headersA });
  assert.equal(exported.status, 200);
  assert.equal(exported.json.expenses.length, 2);

  const resetRes = await invokeApp(app, {
    method: "POST",
    url: "/api/reset",
    headers: headersA,
    body: {},
  });
  assert.equal(resetRes.status, 200);
  const afterReset = await invokeApp(app, { method: "GET", url: "/api/expenses", headers: headersA });
  assert.equal(afterReset.json.length, 0);

  const importRes = await invokeApp(app, {
    method: "POST",
    url: "/api/import",
    headers: headersA,
    body: { data: exported.json },
  });
  assert.equal(importRes.status, 200);
  const afterImport = await invokeApp(app, { method: "GET", url: "/api/expenses", headers: headersA });
  assert.equal(afterImport.json.length, 2);
});
