import "dotenv/config";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import { PrismaClient } from "@prisma/client";
import { hashPassword, verifyPassword, signAuthToken, verifyAuthToken } from "./lib/auth.js";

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

const VALID_TYPES = new Set(["outflow", "inflow", "transfer"]);
const VALID_ACCOUNT_TYPES = new Set(["Bank", "Cash", "Credit Card", "Wallet"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

function parseFiniteNumber(val, fallback = null) {
  if (val === undefined || val === null || val === "") return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function parsePositiveNumber(val) {
  const num = parseFiniteNumber(val, null);
  return num !== null && num > 0 ? num : null;
}

function normalizePhone(phone) {
  return String(phone || "").trim();
}

function getCorsOriginChecker() {
  const configured = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return (origin, callback) => {
    if (!origin) return callback(null, true);
    if (configured.length > 0) {
      return callback(null, configured.includes(origin));
    }
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Not allowed by CORS"));
  };
}

/**
 * Simple sliding-window rate limiter for auth attempts.
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, maxAttempts = 20 } = {}) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.ip || "unknown"}:${normalizePhone(req.body?.phone)}`;
    const timestamps = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (timestamps.length >= maxAttempts) {
      return res.status(429).json({ error: "Too many login attempts. Please wait and try again." });
    }
    timestamps.push(now);
    buckets.set(key, timestamps);
    if (buckets.size > 5000) {
      for (const [k, list] of buckets.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) buckets.delete(k);
      }
    }
    next();
  };
}

/**
 * Build Prisma updateMany operations to apply or reverse an expense's impact on account balances.
 */
function buildBalanceDeltaOps(prismaClient, phone, expense, direction = 1) {
  const amtVal = Number(expense.amount) || 0;
  if (amtVal <= 0) return [];
  const ops = [];

  if (expense.type === "transfer") {
    if (expense.fromAccount) {
      ops.push(
        prismaClient.account.updateMany({
          where: { id: expense.fromAccount, phone },
          data: { balance: direction > 0 ? { decrement: amtVal } : { increment: amtVal } },
        })
      );
    }
    if (expense.toAccount) {
      ops.push(
        prismaClient.account.updateMany({
          where: { id: expense.toAccount, phone },
          data: { balance: direction > 0 ? { increment: amtVal } : { decrement: amtVal } },
        })
      );
    }
  } else if (expense.type === "inflow") {
    const targetAcc = expense.toAccount || expense.fromAccount;
    if (targetAcc) {
      ops.push(
        prismaClient.account.updateMany({
          where: { id: targetAcc, phone },
          data: { balance: direction > 0 ? { increment: amtVal } : { decrement: amtVal } },
        })
      );
    }
  } else {
    const sourceAcc = expense.fromAccount || expense.toAccount;
    if (sourceAcc) {
      ops.push(
        prismaClient.account.updateMany({
          where: { id: sourceAcc, phone },
          data: { balance: direction > 0 ? { decrement: amtVal } : { increment: amtVal } },
        })
      );
    }
  }

  return ops;
}

async function seedUserDataIfEmpty(prismaClient, phone) {
  const catCount = await prismaClient.category.count({ where: { phone } });
  const accCount = await prismaClient.account.count({ where: { phone } });
  const ops = [];

  if (catCount === 0) {
    ops.push(
      prismaClient.setting.upsert({
        where: { phone_key: { phone, key: "currency" } },
        update: {},
        create: { phone, key: "currency", value: "₹" },
      }),
      prismaClient.category.createMany({
        data: DEFAULT_CATEGORIES.map((c) => ({ ...c, phone })),
      })
    );
  }

  if (accCount === 0) {
    ops.push(
      prismaClient.account.createMany({
        data: DEFAULT_ACCOUNTS.map((a) => ({ ...a, phone })),
      })
    );
  }

  if (ops.length > 0) {
    await prismaClient.$transaction(ops);
  }
}

export function createApp(prismaClient = new PrismaClient()) {
  const app = express();
  const loginLimiter = createRateLimiter();

  app.use(
    cors({
      origin: getCorsOriginChecker(),
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );
  app.use(express.json({ limit: "2mb" }));

  const requireAuth = (req, res, next) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const payload = verifyAuthToken(token);
    if (!payload) {
      return res.status(401).json({ error: "Authentication required. Please sign in again." });
    }
    req.userPhone = payload.sub;
    next();
  };

  /* Healthcheck */
  app.get("/api/health", async (_req, res) => {
    try {
      await prismaClient.$queryRaw`SELECT 1`;
      res.json({ status: "ok", database: "prisma" });
    } catch {
      res.status(500).json({ status: "error", message: "Database connection failed" });
    }
  });

  /* Mobile & Password Auth Endpoint */
  app.post("/api/auth/login", loginLimiter, async (req, res, next) => {
    try {
      const cleanPhone = normalizePhone(req.body?.phone);
      const providedPassword = req.body?.password !== undefined ? String(req.body.password) : "";
      const mode = req.body?.mode; // optional: "login" | "register"

      if (!cleanPhone || cleanPhone.length < 8 || cleanPhone.length > 20) {
        return res.status(400).json({ error: "Please enter a valid mobile number (8–20 digits)." });
      }
      if (!providedPassword || providedPassword.length < 4) {
        return res.status(400).json({ error: "Password must be at least 4 characters." });
      }

      let user = await prismaClient.user.findUnique({ where: { phone: cleanPhone } });

      if (!user) {
        if (mode === "login") {
          return res.status(404).json({ error: "No ledger found for this mobile number. Switch to Create Account." });
        }
        user = await prismaClient.user.create({
          data: {
            phone: cleanPhone,
            password: hashPassword(providedPassword),
          },
        });
        await seedUserDataIfEmpty(prismaClient, cleanPhone);
      } else {
        if (mode === "register") {
          return res.status(409).json({ error: "An account already exists for this mobile number. Please sign in." });
        }
        if (!user.password) {
          // Legacy account created with no password: set the provided password now
          user = await prismaClient.user.update({
            where: { phone: cleanPhone },
            data: { password: hashPassword(providedPassword) },
          });
        } else {
          const check = verifyPassword(providedPassword, user.password);
          if (!check.valid) {
            return res.status(401).json({ error: "Incorrect password for this mobile number." });
          }
          if (check.needsUpgrade) {
            user = await prismaClient.user.update({
              where: { phone: cleanPhone },
              data: { password: hashPassword(providedPassword) },
            });
          }
        }
        await seedUserDataIfEmpty(prismaClient, cleanPhone);
      }

      const token = signAuthToken(user.phone);
      res.json({ success: true, token, user: { phone: user.phone } });
    } catch (err) {
      next(err);
    }
  });

  /* Settings */
  app.get("/api/settings", requireAuth, async (req, res, next) => {
    try {
      const key = String(req.query.key || "currency").slice(0, 64);
      const setting = await prismaClient.setting.findUnique({
        where: { phone_key: { phone: req.userPhone, key } },
      });
      res.json({ value: setting ? setting.value : "₹" });
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/settings", requireAuth, async (req, res, next) => {
    try {
      const key = String(req.body?.key || "").trim();
      const value = String(req.body?.value ?? "");
      if (!key || key.length > 64) {
        return res.status(400).json({ error: "Invalid setting key." });
      }
      const setting = await prismaClient.setting.upsert({
        where: { phone_key: { phone: req.userPhone, key } },
        update: { value },
        create: { phone: req.userPhone, key, value },
      });
      res.json(setting);
    } catch (err) {
      next(err);
    }
  });

  /* Accounts */
  app.get("/api/accounts", requireAuth, async (req, res, next) => {
    try {
      const accounts = await prismaClient.account.findMany({
        where: { phone: req.userPhone },
        orderBy: { createdAt: "asc" },
      });
      res.json(accounts);
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/accounts", requireAuth, async (req, res, next) => {
    try {
      const name = String(req.body?.name || "").trim();
      const type = VALID_ACCOUNT_TYPES.has(req.body?.type) ? req.body.type : "Bank";
      const balance = parseFiniteNumber(req.body?.balance, 0);
      if (!name) {
        return res.status(400).json({ error: "Account name is required." });
      }
      if (balance === null) {
        return res.status(400).json({ error: "Account balance must be a valid number." });
      }
      const account = await prismaClient.account.create({
        data: { phone: req.userPhone, name, type, balance },
      });
      res.json(account);
    } catch (err) {
      next(err);
    }
  });

  app.patch("/api/accounts/:id", requireAuth, async (req, res, next) => {
    try {
      const existing = await prismaClient.account.findFirst({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (!existing) return res.status(404).json({ error: "Account not found." });

      const data = {};
      if (req.body?.name !== undefined) {
        const name = String(req.body.name).trim();
        if (!name) return res.status(400).json({ error: "Account name cannot be empty." });
        data.name = name;
      }
      if (req.body?.type !== undefined) {
        if (!VALID_ACCOUNT_TYPES.has(req.body.type)) {
          return res.status(400).json({ error: "Invalid account type." });
        }
        data.type = req.body.type;
      }
      if (req.body?.balance !== undefined) {
        const balance = parseFiniteNumber(req.body.balance, null);
        if (balance === null) return res.status(400).json({ error: "Invalid balance." });
        data.balance = balance;
      }

      const account = await prismaClient.account.update({
        where: { id: existing.id },
        data,
      });
      res.json(account);
    } catch (err) {
      next(err);
    }
  });

  app.delete("/api/accounts/:id", requireAuth, async (req, res, next) => {
    try {
      const deleted = await prismaClient.account.deleteMany({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (deleted.count === 0) return res.status(404).json({ error: "Account not found." });
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  /* Categories */
  app.get("/api/categories", requireAuth, async (req, res, next) => {
    try {
      const categories = await prismaClient.category.findMany({
        where: { phone: req.userPhone },
        orderBy: { createdAt: "asc" },
      });
      res.json(categories);
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/categories", requireAuth, async (req, res, next) => {
    try {
      const name = String(req.body?.name || "").trim();
      const budget = parseFiniteNumber(req.body?.budget, 0);
      if (!name) return res.status(400).json({ error: "Category name is required." });
      if (budget === null || budget < 0) {
        return res.status(400).json({ error: "Budget must be zero or positive." });
      }
      const category = await prismaClient.category.create({
        data: { phone: req.userPhone, name, budget },
      });
      res.json(category);
    } catch (err) {
      next(err);
    }
  });

  app.patch("/api/categories/:id", requireAuth, async (req, res, next) => {
    try {
      const existing = await prismaClient.category.findFirst({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (!existing) return res.status(404).json({ error: "Category not found." });

      const data = {};
      if (req.body?.name !== undefined) {
        const name = String(req.body.name).trim();
        if (!name) return res.status(400).json({ error: "Category name cannot be empty." });
        data.name = name;
      }
      if (req.body?.budget !== undefined) {
        const budget = parseFiniteNumber(req.body.budget, null);
        if (budget === null || budget < 0) {
          return res.status(400).json({ error: "Budget must be zero or positive." });
        }
        data.budget = budget;
      }

      const category = await prismaClient.category.update({
        where: { id: existing.id },
        data,
      });
      res.json(category);
    } catch (err) {
      next(err);
    }
  });

  app.delete("/api/categories/:id", requireAuth, async (req, res, next) => {
    try {
      const existing = await prismaClient.category.findFirst({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (!existing) return res.status(404).json({ error: "Category not found." });

      await prismaClient.$transaction([
        prismaClient.expense.updateMany({
          where: { catId: existing.id, phone: req.userPhone },
          data: { catId: null },
        }),
        prismaClient.subscription.updateMany({
          where: { catId: existing.id, phone: req.userPhone },
          data: { catId: null },
        }),
        prismaClient.category.delete({
          where: { id: existing.id },
        }),
      ]);
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  /* Subscriptions */
  app.get("/api/subscriptions", requireAuth, async (req, res, next) => {
    try {
      const subscriptions = await prismaClient.subscription.findMany({
        where: { phone: req.userPhone },
        orderBy: { createdAt: "asc" },
      });
      res.json(subscriptions);
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/subscriptions", requireAuth, async (req, res, next) => {
    try {
      const name = String(req.body?.name || "").trim();
      const amount = parsePositiveNumber(req.body?.amount);
      const dueDay = parseFiniteNumber(req.body?.dueDay, 1);
      const mode = String(req.body?.mode || "UPI").trim() || "UPI";
      const catId = req.body?.catId ? String(req.body.catId) : null;

      if (!name) return res.status(400).json({ error: "Bill name is required." });
      if (amount === null) return res.status(400).json({ error: "Bill amount must be positive." });
      if (dueDay === null || dueDay < 1 || dueDay > 31) {
        return res.status(400).json({ error: "Due day must be between 1 and 31." });
      }

      const sub = await prismaClient.subscription.create({
        data: {
          phone: req.userPhone,
          name,
          amount,
          catId,
          mode,
          dueDay: Math.trunc(dueDay),
        },
      });
      res.json(sub);
    } catch (err) {
      next(err);
    }
  });

  app.patch("/api/subscriptions/:id", requireAuth, async (req, res, next) => {
    try {
      const existing = await prismaClient.subscription.findFirst({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (!existing) return res.status(404).json({ error: "Subscription not found." });

      const data = {};
      if (req.body?.name !== undefined) {
        const name = String(req.body.name).trim();
        if (!name) return res.status(400).json({ error: "Bill name cannot be empty." });
        data.name = name;
      }
      if (req.body?.amount !== undefined) {
        const amount = parsePositiveNumber(req.body.amount);
        if (amount === null) return res.status(400).json({ error: "Bill amount must be positive." });
        data.amount = amount;
      }
      if (req.body?.dueDay !== undefined) {
        const dueDay = parseFiniteNumber(req.body.dueDay, null);
        if (dueDay === null || dueDay < 1 || dueDay > 31) {
          return res.status(400).json({ error: "Due day must be between 1 and 31." });
        }
        data.dueDay = Math.trunc(dueDay);
      }
      if (req.body?.mode !== undefined) data.mode = String(req.body.mode || "UPI");
      if (req.body?.catId !== undefined) data.catId = req.body.catId || null;

      const sub = await prismaClient.subscription.update({
        where: { id: existing.id },
        data,
      });
      res.json(sub);
    } catch (err) {
      next(err);
    }
  });

  app.delete("/api/subscriptions/:id", requireAuth, async (req, res, next) => {
    try {
      const deleted = await prismaClient.subscription.deleteMany({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (deleted.count === 0) return res.status(404).json({ error: "Subscription not found." });
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  /* Savings Goals */
  app.get("/api/savings-goals", requireAuth, async (req, res, next) => {
    try {
      const goals = await prismaClient.savingsGoal.findMany({
        where: { phone: req.userPhone },
        orderBy: { createdAt: "asc" },
      });
      res.json(goals);
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/savings-goals", requireAuth, async (req, res, next) => {
    try {
      const name = String(req.body?.name || "").trim();
      const targetAmount = parsePositiveNumber(req.body?.targetAmount);
      const savedAmount = parseFiniteNumber(req.body?.savedAmount, 0);
      if (!name) return res.status(400).json({ error: "Goal name is required." });
      if (targetAmount === null) return res.status(400).json({ error: "Target amount must be positive." });
      if (savedAmount === null || savedAmount < 0) {
        return res.status(400).json({ error: "Saved amount cannot be negative." });
      }

      const goal = await prismaClient.savingsGoal.create({
        data: {
          phone: req.userPhone,
          name,
          targetAmount,
          savedAmount,
        },
      });
      res.json(goal);
    } catch (err) {
      next(err);
    }
  });

  app.patch("/api/savings-goals/:id", requireAuth, async (req, res, next) => {
    try {
      const existing = await prismaClient.savingsGoal.findFirst({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (!existing) return res.status(404).json({ error: "Savings goal not found." });

      const data = {};
      if (req.body?.name !== undefined) {
        const name = String(req.body.name).trim();
        if (!name) return res.status(400).json({ error: "Goal name cannot be empty." });
        data.name = name;
      }
      if (req.body?.targetAmount !== undefined) {
        const targetAmount = parsePositiveNumber(req.body.targetAmount);
        if (targetAmount === null) return res.status(400).json({ error: "Target amount must be positive." });
        data.targetAmount = targetAmount;
      }
      if (req.body?.savedAmount !== undefined) {
        const savedAmount = parseFiniteNumber(req.body.savedAmount, null);
        if (savedAmount === null || savedAmount < 0) {
          return res.status(400).json({ error: "Saved amount cannot be negative." });
        }
        data.savedAmount = savedAmount;
      }

      const goal = await prismaClient.savingsGoal.update({
        where: { id: existing.id },
        data,
      });
      res.json(goal);
    } catch (err) {
      next(err);
    }
  });

  app.delete("/api/savings-goals/:id", requireAuth, async (req, res, next) => {
    try {
      const deleted = await prismaClient.savingsGoal.deleteMany({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (deleted.count === 0) return res.status(404).json({ error: "Savings goal not found." });
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  /* Expenses */
  app.get("/api/expenses", requireAuth, async (req, res, next) => {
    try {
      const monthKey = String(req.query.monthKey || req.query.month || "").trim();
      const where = { phone: req.userPhone };
      if (monthKey) {
        if (!MONTH_RE.test(monthKey)) {
          return res.status(400).json({ error: "Invalid monthKey format (expected YYYY-MM)." });
        }
        where.date = { startsWith: monthKey };
      }
      const expenses = await prismaClient.expense.findMany({
        where,
        orderBy: { date: "desc" },
      });
      res.json(expenses);
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/expenses", requireAuth, async (req, res, next) => {
    try {
      const amount = parsePositiveNumber(req.body?.amount);
      const type = VALID_TYPES.has(req.body?.type) ? req.body.type : "outflow";
      const date = String(req.body?.date || "").trim();
      const mode = String(req.body?.mode || "UPI").trim() || "UPI";
      const note = req.body?.note ? String(req.body.note).trim() : "";
      const catId = type === "transfer" ? null : req.body?.catId || null;
      const fromAccount = req.body?.fromAccount || null;
      const toAccount = req.body?.toAccount || null;
      const tags = req.body?.tags ? String(req.body.tags).trim() : null;

      if (amount === null) return res.status(400).json({ error: "Amount must be greater than zero." });
      if (!DATE_RE.test(date)) return res.status(400).json({ error: "Invalid date format (expected YYYY-MM-DD)." });

      if (catId) {
        const cat = await prismaClient.category.findFirst({ where: { id: catId, phone: req.userPhone } });
        if (!cat) return res.status(400).json({ error: "Invalid category." });
      }

      const expenseData = {
        phone: req.userPhone,
        amount,
        note: note || (type === "transfer" ? "Transfer / Withdrawal" : type === "inflow" ? "Income" : "Expense"),
        type,
        mode,
        catId,
        fromAccount,
        toAccount,
        tags,
        date,
      };

      const [expense] = await prismaClient.$transaction([
        prismaClient.expense.create({ data: expenseData }),
        ...buildBalanceDeltaOps(prismaClient, req.userPhone, expenseData, 1),
      ]);

      res.json(expense);
    } catch (err) {
      next(err);
    }
  });

  app.patch("/api/expenses/:id", requireAuth, async (req, res, next) => {
    try {
      const existing = await prismaClient.expense.findFirst({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (!existing) return res.status(404).json({ error: "Transaction not found." });

      const data = {};
      if (req.body?.amount !== undefined) {
        const amount = parsePositiveNumber(req.body.amount);
        if (amount === null) return res.status(400).json({ error: "Amount must be greater than zero." });
        data.amount = amount;
      }
      if (req.body?.note !== undefined) data.note = String(req.body.note).trim();
      if (req.body?.type !== undefined) {
        if (!VALID_TYPES.has(req.body.type)) return res.status(400).json({ error: "Invalid transaction type." });
        data.type = req.body.type;
      }
      if (req.body?.mode !== undefined) data.mode = String(req.body.mode || "UPI");
      if (req.body?.catId !== undefined) data.catId = req.body.catId || null;
      if (req.body?.fromAccount !== undefined) data.fromAccount = req.body.fromAccount || null;
      if (req.body?.toAccount !== undefined) data.toAccount = req.body.toAccount || null;
      if (req.body?.tags !== undefined) data.tags = req.body.tags ? String(req.body.tags).trim() : null;
      if (req.body?.date !== undefined) {
        const date = String(req.body.date).trim();
        if (!DATE_RE.test(date)) return res.status(400).json({ error: "Invalid date format." });
        data.date = date;
      }

      if ((data.type ?? existing.type) === "transfer") {
        data.catId = null;
      }

      if (data.catId) {
        const cat = await prismaClient.category.findFirst({ where: { id: data.catId, phone: req.userPhone } });
        if (!cat) return res.status(400).json({ error: "Invalid category." });
      }

      const nextState = { ...existing, ...data };
      const txResults = await prismaClient.$transaction([
        ...buildBalanceDeltaOps(prismaClient, req.userPhone, existing, -1),
        prismaClient.expense.update({
          where: { id: existing.id },
          data,
        }),
        ...buildBalanceDeltaOps(prismaClient, req.userPhone, nextState, 1),
      ]);
      const updated = txResults.find((r) => r && r.id === existing.id) || nextState;

      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  app.delete("/api/expenses/:id", requireAuth, async (req, res, next) => {
    try {
      const existing = await prismaClient.expense.findFirst({
        where: { id: req.params.id, phone: req.userPhone },
      });
      if (!existing) return res.status(404).json({ error: "Transaction not found." });

      await prismaClient.$transaction([
        ...buildBalanceDeltaOps(prismaClient, req.userPhone, existing, -1),
        prismaClient.expense.delete({ where: { id: existing.id } }),
      ]);

      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  /* Export & Import */
  app.get("/api/export", requireAuth, async (req, res, next) => {
    try {
      const monthKey = String(req.query.monthKey || "").trim();
      if (monthKey && !MONTH_RE.test(monthKey)) {
        return res.status(400).json({ error: "Invalid monthKey format." });
      }

      const currencySetting = await prismaClient.setting.findUnique({
        where: { phone_key: { phone: req.userPhone, key: "currency" } },
      });
      const categories = await prismaClient.category.findMany({
        where: { phone: req.userPhone },
        orderBy: { createdAt: "asc" },
      });
      const accounts = await prismaClient.account.findMany({
        where: { phone: req.userPhone },
        orderBy: { createdAt: "asc" },
      });
      const subscriptions = await prismaClient.subscription.findMany({
        where: { phone: req.userPhone },
        orderBy: { createdAt: "asc" },
      });
      const savingsGoals = await prismaClient.savingsGoal.findMany({
        where: { phone: req.userPhone },
        orderBy: { createdAt: "asc" },
      });
      const expenses = await prismaClient.expense.findMany({
        where: {
          phone: req.userPhone,
          ...(monthKey ? { date: { startsWith: monthKey } } : {}),
        },
        orderBy: { date: "desc" },
      });

      res.json({
        version: 2,
        exportDate: new Date().toISOString(),
        settings: { currency: currencySetting ? currencySetting.value : "₹" },
        categories,
        accounts,
        subscriptions,
        savingsGoals,
        expenses,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/import", requireAuth, async (req, res, next) => {
    try {
      const payload = req.body?.data;
      if (!payload || typeof payload !== "object" || (!Array.isArray(payload.categories) && !Array.isArray(payload.expenses))) {
        return res.status(400).json({ error: "Invalid backup payload." });
      }

      // Pre-fetch existing IDs for this user so we avoid long-lived interactive transactions
      const existingCats = await prismaClient.category.findMany({
        where: { phone: req.userPhone },
        select: { id: true },
      });
      const existingAccs = await prismaClient.account.findMany({
        where: { phone: req.userPhone },
        select: { id: true },
      });
      const existingSubs = await prismaClient.subscription.findMany({
        where: { phone: req.userPhone },
        select: { id: true },
      });
      const existingGoals = await prismaClient.savingsGoal.findMany({
        where: { phone: req.userPhone },
        select: { id: true },
      });
      const existingExps = await prismaClient.expense.findMany({
        where: { phone: req.userPhone },
        select: { id: true },
      });

      const ownedCatIds = new Set(existingCats.map((r) => r.id));
      const ownedAccIds = new Set(existingAccs.map((r) => r.id));
      const ownedSubIds = new Set(existingSubs.map((r) => r.id));
      const ownedGoalIds = new Set(existingGoals.map((r) => r.id));
      const ownedExpIds = new Set(existingExps.map((r) => r.id));

      const ops = [];

      if (payload.settings?.currency) {
        ops.push(
          prismaClient.setting.upsert({
            where: { phone_key: { phone: req.userPhone, key: "currency" } },
            update: { value: String(payload.settings.currency) },
            create: { phone: req.userPhone, key: "currency", value: String(payload.settings.currency) },
          })
        );
      }

      const catIdMap = new Map();
      const newCats = [];
      if (Array.isArray(payload.categories)) {
        for (const c of payload.categories) {
          if (!c?.name) continue;
          const budget = Math.max(0, parseFiniteNumber(c.budget, 0) || 0);
          if (c.id && ownedCatIds.has(String(c.id))) {
            const id = String(c.id);
            ops.push(
              prismaClient.category.update({
                where: { id },
                data: { name: String(c.name), budget },
              })
            );
            catIdMap.set(c.id, id);
          } else {
            const newId = crypto.randomUUID();
            newCats.push({ id: newId, phone: req.userPhone, name: String(c.name), budget });
            if (c.id) catIdMap.set(c.id, newId);
          }
        }
      }
      if (newCats.length > 0) {
        ops.push(prismaClient.category.createMany({ data: newCats }));
      }

      const accIdMap = new Map();
      const newAccs = [];
      if (Array.isArray(payload.accounts)) {
        for (const a of payload.accounts) {
          if (!a?.name) continue;
          const accType = VALID_ACCOUNT_TYPES.has(a.type) ? a.type : "Bank";
          const accBalance = parseFiniteNumber(a.balance, 0) ?? 0;
          if (a.id && ownedAccIds.has(String(a.id))) {
            const id = String(a.id);
            ops.push(
              prismaClient.account.update({
                where: { id },
                data: { name: String(a.name), type: accType, balance: accBalance },
              })
            );
            accIdMap.set(a.id, id);
          } else {
            const newId = crypto.randomUUID();
            newAccs.push({ id: newId, phone: req.userPhone, name: String(a.name), type: accType, balance: accBalance });
            if (a.id) accIdMap.set(a.id, newId);
          }
        }
      }
      if (newAccs.length > 0) {
        ops.push(prismaClient.account.createMany({ data: newAccs }));
      }

      const newSubs = [];
      if (Array.isArray(payload.subscriptions)) {
        for (const s of payload.subscriptions) {
          if (!s?.name) continue;
          const amount = parsePositiveNumber(s.amount);
          if (amount === null) continue;
          const mappedCatId = s.catId ? catIdMap.get(s.catId) || null : null;
          const dueDay = Math.min(31, Math.max(1, Math.trunc(parseFiniteNumber(s.dueDay, 1) || 1)));
          const data = { name: String(s.name), amount, catId: mappedCatId, mode: String(s.mode || "UPI"), dueDay };
          if (s.id && ownedSubIds.has(String(s.id))) {
            ops.push(prismaClient.subscription.update({ where: { id: String(s.id) }, data }));
          } else {
            newSubs.push({ phone: req.userPhone, ...data });
          }
        }
      }
      if (newSubs.length > 0) {
        ops.push(prismaClient.subscription.createMany({ data: newSubs }));
      }

      const newGoals = [];
      if (Array.isArray(payload.savingsGoals)) {
        for (const g of payload.savingsGoals) {
          if (!g?.name) continue;
          const targetAmount = parsePositiveNumber(g.targetAmount);
          if (targetAmount === null) continue;
          const savedAmount = Math.max(0, parseFiniteNumber(g.savedAmount, 0) || 0);
          const data = { name: String(g.name), targetAmount, savedAmount };
          if (g.id && ownedGoalIds.has(String(g.id))) {
            ops.push(prismaClient.savingsGoal.update({ where: { id: String(g.id) }, data }));
          } else {
            newGoals.push({ phone: req.userPhone, ...data });
          }
        }
      }
      if (newGoals.length > 0) {
        ops.push(prismaClient.savingsGoal.createMany({ data: newGoals }));
      }

      const newExps = [];
      if (Array.isArray(payload.expenses)) {
        for (const e of payload.expenses) {
          const amount = parsePositiveNumber(e?.amount);
          const date = String(e?.date || "").trim();
          if (amount === null || !DATE_RE.test(date)) continue;
          const type = VALID_TYPES.has(e.type) ? e.type : "outflow";
          const rawCat = e.catId || e.cat_id || null;
          const mappedCat = type === "transfer" ? null : rawCat ? catIdMap.get(rawCat) || null : null;
          const mappedFrom = e.fromAccount ? accIdMap.get(e.fromAccount) || null : null;
          const mappedTo = e.toAccount ? accIdMap.get(e.toAccount) || null : null;

          const data = {
            amount,
            note: String(e.note || ""),
            type,
            mode: String(e.mode || "UPI"),
            catId: mappedCat,
            fromAccount: mappedFrom,
            toAccount: mappedTo,
            tags: e.tags ? String(e.tags) : null,
            date,
          };
          if (e.id && ownedExpIds.has(String(e.id))) {
            ops.push(prismaClient.expense.update({ where: { id: String(e.id) }, data }));
          } else {
            newExps.push({ phone: req.userPhone, ...data });
          }
        }
      }
      if (newExps.length > 0) {
        ops.push(prismaClient.expense.createMany({ data: newExps }));
      }

      if (ops.length > 0) {
        await prismaClient.$transaction(ops);
      }

      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  /* Reset */
  app.post("/api/reset", requireAuth, async (req, res, next) => {
    try {
      await prismaClient.$transaction([
        prismaClient.expense.deleteMany({ where: { phone: req.userPhone } }),
        prismaClient.category.deleteMany({ where: { phone: req.userPhone } }),
        prismaClient.account.deleteMany({ where: { phone: req.userPhone } }),
        prismaClient.subscription.deleteMany({ where: { phone: req.userPhone } }),
        prismaClient.savingsGoal.deleteMany({ where: { phone: req.userPhone } }),
        prismaClient.setting.upsert({
          where: { phone_key: { phone: req.userPhone, key: "currency" } },
          update: { value: "₹" },
          create: { phone: req.userPhone, key: "currency", value: "₹" },
        }),
        prismaClient.category.createMany({
          data: DEFAULT_CATEGORIES.map((c) => ({ ...c, phone: req.userPhone })),
        }),
        prismaClient.account.createMany({
          data: DEFAULT_ACCOUNTS.map((a) => ({ ...a, phone: req.userPhone })),
        }),
      ]);

      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  // Global error handler — avoid leaking internal DB details
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.message === "Not allowed by CORS" ? 403 : 500);
    if (status >= 500) {
      console.error("API Express Error:", err);
    }
    const message = status >= 500 && process.env.NODE_ENV === "production"
      ? "Internal Server Error"
      : err.message || "Internal Server Error";
    res.status(status).json({ error: message });
  });

  return app;
}

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const port = process.env.PORT || 3001;
  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`Prisma API server listening on http://localhost:${port}`);
  });

  server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
      console.error(`⚠️  Port ${port} is already in use! The server is already running.`);
    } else {
      console.error("Server listen error:", err);
    }
  });
}
