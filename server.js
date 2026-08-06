/* global process */
import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";

const app = express();
const port = process.env.PORT || 3001;
const prisma = new PrismaClient();

app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json());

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

// Simple secure password hashing helper
function hashPassword(password) {
  if (!password) return null;
  return crypto.pbkdf2Sync(password, "ledgerly_salt_2026", 1000, 64, "sha512").toString("hex");
}

function verifyPassword(password, storedHash) {
  if (!storedHash) return true;
  if (!password) return false;
  const hash = hashPassword(password);
  return hash === storedHash;
}

/* Helper to guarantee User row exists before creating linked records */
async function ensureUserExists(phoneInput) {
  const phone = String(phoneInput || "default").trim();
  await prisma.user.upsert({
    where: { phone },
    update: {},
    create: { phone },
  });
  return phone;
}

/* Seed default user data if empty */
async function seedUserDataIfEmpty(phone) {
  const catCount = await prisma.category.count({ where: { phone } });
  if (catCount === 0) {
    await prisma.setting.upsert({
      where: { phone_key: { phone, key: "currency" } },
      update: {},
      create: { phone, key: "currency", value: "₹" },
    });
    await prisma.category.createMany({
      data: DEFAULT_CATEGORIES.map((c) => ({ ...c, phone })),
    });
  }

  const accCount = await prisma.account.count({ where: { phone } });
  if (accCount === 0) {
    await prisma.account.createMany({
      data: DEFAULT_ACCOUNTS.map((a) => ({ ...a, phone })),
    });
  }
}

/* Mobile & Password Auth Endpoint */
app.post("/api/auth/login", async (req, res) => {
  try {
    const { phone, password } = req.body;
    if (!phone || String(phone).trim().length < 8) {
      return res.status(400).json({ error: "Please enter a valid mobile number." });
    }

    const cleanPhone = String(phone).trim();
    const providedPassword = password !== undefined ? String(password) : "";

    let user = await prisma.user.findUnique({ where: { phone: cleanPhone } });

    if (!user) {
      user = await prisma.user.create({
        data: {
          phone: cleanPhone,
          password: hashPassword(providedPassword),
        },
      });
    } else {
      if (user.password && !verifyPassword(providedPassword, user.password)) {
        return res.status(401).json({ error: "Incorrect password for this mobile number." });
      }
      // Upgrade plain text unhashed passwords to pbkdf2 hash
      if (user.password && user.password === providedPassword && user.password !== hashPassword(providedPassword)) {
        user = await prisma.user.update({
          where: { phone: cleanPhone },
          data: { password: hashPassword(providedPassword) },
        });
      } else if (!user.password && providedPassword) {
        user = await prisma.user.update({
          where: { phone: cleanPhone },
          data: { password: hashPassword(providedPassword) },
        });
      }
    }

    await seedUserDataIfEmpty(cleanPhone);

    res.json({ success: true, user: { phone: user.phone } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* Healthcheck */
app.get("/api/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok", database: "prisma" });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
});

/* Settings */
app.get("/api/settings", async (req, res) => {
  try {
    const key = String(req.query.key || "currency");
    const phone = await ensureUserExists(req.query.phone);
    const setting = await prisma.setting.findUnique({
      where: { phone_key: { phone, key } },
    });
    res.json({ value: setting ? setting.value : "₹" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/settings", async (req, res) => {
  try {
    const { key, value } = req.body;
    const phone = await ensureUserExists(req.body.phone);
    const setting = await prisma.setting.upsert({
      where: { phone_key: { phone, key } },
      update: { value },
      create: { phone, key, value },
    });
    res.json(setting);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* Accounts (Bank, Cash, Credit Card, Wallet) */
app.get("/api/accounts", async (req, res) => {
  try {
    const phone = await ensureUserExists(req.query.phone);
    await seedUserDataIfEmpty(phone);
    const accounts = await prisma.account.findMany({
      where: { phone },
      orderBy: { createdAt: "asc" },
    });
    res.json(accounts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/accounts", async (req, res) => {
  try {
    const { name, type, balance } = req.body;
    const phone = await ensureUserExists(req.body.phone);
    const account = await prisma.account.create({
      data: {
        phone,
        name: name || "New Account",
        type: type || "Bank",
        balance: Number(balance) || 0,
      },
    });
    res.json(account);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch("/api/accounts/:id", async (req, res) => {
  try {
    const { name, type, balance } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (type !== undefined) data.type = type;
    if (balance !== undefined) data.balance = Number(balance) || 0;

    const account = await prisma.account.update({
      where: { id: req.params.id },
      data,
    });
    res.json(account);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/accounts/:id", async (req, res) => {
  try {
    await prisma.account.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* Categories */
app.get("/api/categories", async (req, res) => {
  try {
    const phone = await ensureUserExists(req.query.phone);
    await seedUserDataIfEmpty(phone);
    const categories = await prisma.category.findMany({
      where: { phone },
      orderBy: { createdAt: "asc" },
    });
    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/categories", async (req, res) => {
  try {
    const { name, budget } = req.body;
    const phone = await ensureUserExists(req.body.phone);
    const category = await prisma.category.create({
      data: { phone, name, budget: Number(budget) || 0 },
    });
    res.json(category);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch("/api/categories/:id", async (req, res) => {
  try {
    const { name, budget } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (budget !== undefined) data.budget = Number(budget) || 0;

    const category = await prisma.category.update({
      where: { id: req.params.id },
      data,
    });
    res.json(category);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/categories/:id", async (req, res) => {
  try {
    await prisma.expense.updateMany({
      where: { catId: req.params.id },
      data: { catId: null },
    });

    await prisma.category.delete({
      where: { id: req.params.id },
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* Subscriptions */
app.get("/api/subscriptions", async (req, res) => {
  try {
    const phone = await ensureUserExists(req.query.phone);
    await seedUserDataIfEmpty(phone);
    const subscriptions = await prisma.subscription.findMany({
      where: { phone },
      orderBy: { createdAt: "asc" },
    });
    res.json(subscriptions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/subscriptions", async (req, res) => {
  try {
    const { name, amount, catId, mode, dueDay } = req.body;
    const phone = await ensureUserExists(req.body.phone);
    const sub = await prisma.subscription.create({
      data: {
        phone,
        name,
        amount: Number(amount) || 0,
        catId: catId || null,
        mode: mode || "UPI",
        dueDay: Number(dueDay) || 1,
      },
    });
    res.json(sub);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/subscriptions/:id", async (req, res) => {
  try {
    await prisma.subscription.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* Savings Goals */
app.get("/api/savings-goals", async (req, res) => {
  try {
    const phone = await ensureUserExists(req.query.phone);
    await seedUserDataIfEmpty(phone);
    const goals = await prisma.savingsGoal.findMany({
      where: { phone },
      orderBy: { createdAt: "asc" },
    });
    res.json(goals);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/savings-goals", async (req, res) => {
  try {
    const { name, targetAmount, savedAmount } = req.body;
    const phone = await ensureUserExists(req.body.phone);
    const goal = await prisma.savingsGoal.create({
      data: {
        phone,
        name,
        targetAmount: Number(targetAmount) || 0,
        savedAmount: Number(savedAmount) || 0,
      },
    });
    res.json(goal);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch("/api/savings-goals/:id", async (req, res) => {
  try {
    const { name, targetAmount, savedAmount } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (targetAmount !== undefined) data.targetAmount = Number(targetAmount) || 0;
    if (savedAmount !== undefined) data.savedAmount = Number(savedAmount) || 0;

    const goal = await prisma.savingsGoal.update({
      where: { id: req.params.id },
      data,
    });
    res.json(goal);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/savings-goals/:id", async (req, res) => {
  try {
    await prisma.savingsGoal.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* Expenses with type (inflow/outflow/transfer) and account links */
app.get("/api/expenses", async (req, res) => {
  try {
    const phone = await ensureUserExists(req.query.phone);
    const { monthKey } = req.query;
    let where = { phone };
    if (monthKey) {
      where.date = { startsWith: monthKey };
    }
    const expenses = await prisma.expense.findMany({
      where,
      orderBy: { date: "desc" },
    });
    res.json(expenses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/expenses", async (req, res) => {
  try {
    const { amount, note, type, mode, catId, fromAccount, toAccount, tags, date } = req.body;
    const phone = await ensureUserExists(req.body.phone);
    const amtVal = Number(amount) || 0;

    const expense = await prisma.expense.create({
      data: {
        phone,
        amount: amtVal,
        note: note || (type === "transfer" ? "Transfer / Withdrawal" : type === "inflow" ? "Income" : "Expense"),
        type: type || "outflow",
        mode: mode || "UPI",
        catId: catId || null,
        fromAccount: fromAccount || null,
        toAccount: toAccount || null,
        tags: tags || null,
        date,
      },
    });

    // Dynamically adjust bank account balances if accounts specified
    if (type === "transfer") {
      if (fromAccount) {
        await prisma.account.updateMany({
          where: { id: fromAccount, phone },
          data: { balance: { decrement: amtVal } },
        });
      }
      if (toAccount) {
        await prisma.account.updateMany({
          where: { id: toAccount, phone },
          data: { balance: { increment: amtVal } },
        });
      }
    } else if (type === "inflow") {
      const targetAcc = toAccount || fromAccount;
      if (targetAcc) {
        await prisma.account.updateMany({
          where: { id: targetAcc, phone },
          data: { balance: { increment: amtVal } },
        });
      }
    } else if (type === "outflow") {
      const sourceAcc = fromAccount || toAccount;
      if (sourceAcc) {
        await prisma.account.updateMany({
          where: { id: sourceAcc, phone },
          data: { balance: { decrement: amtVal } },
        });
      }
    }

    res.json(expense);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch("/api/expenses/:id", async (req, res) => {
  try {
    const { amount, note, type, mode, catId, fromAccount, toAccount, tags, date } = req.body;
    const data = {};
    if (amount !== undefined) data.amount = parseFloat(amount);
    if (note !== undefined) data.note = note;
    if (type !== undefined) data.type = type;
    if (mode !== undefined) data.mode = mode;
    if (catId !== undefined) data.catId = catId || null;
    if (fromAccount !== undefined) data.fromAccount = fromAccount || null;
    if (toAccount !== undefined) data.toAccount = toAccount || null;
    if (tags !== undefined) data.tags = tags || null;
    if (date !== undefined) data.date = date;

    const expense = await prisma.expense.update({ where: { id: req.params.id }, data });
    res.json(expense);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/expenses/:id", async (req, res) => {
  try {
    const expense = await prisma.expense.findUnique({ where: { id: req.params.id } });
    if (expense) {
      const amtVal = expense.amount || 0;
      if (expense.type === "transfer") {
        if (expense.fromAccount) {
          await prisma.account.updateMany({
            where: { id: expense.fromAccount, phone: expense.phone },
            data: { balance: { increment: amtVal } },
          });
        }
        if (expense.toAccount) {
          await prisma.account.updateMany({
            where: { id: expense.toAccount, phone: expense.phone },
            data: { balance: { decrement: amtVal } },
          });
        }
      } else if (expense.type === "inflow") {
        const targetAcc = expense.toAccount || expense.fromAccount;
        if (targetAcc) {
          await prisma.account.updateMany({
            where: { id: targetAcc, phone: expense.phone },
            data: { balance: { decrement: amtVal } },
          });
        }
      } else if (expense.type === "outflow") {
        const sourceAcc = expense.fromAccount || expense.toAccount;
        if (sourceAcc) {
          await prisma.account.updateMany({
            where: { id: sourceAcc, phone: expense.phone },
            data: { balance: { increment: amtVal } },
          });
        }
      }
    }

    await prisma.expense.delete({
      where: { id: req.params.id },
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* Reset */
app.post("/api/reset", async (req, res) => {
  try {
    const phone = await ensureUserExists(req.body.phone);
    await prisma.expense.deleteMany({ where: { phone } });
    await prisma.category.deleteMany({ where: { phone } });
    await prisma.account.deleteMany({ where: { phone } });
    await prisma.subscription.deleteMany({ where: { phone } });
    await prisma.savingsGoal.deleteMany({ where: { phone } });

    await prisma.setting.upsert({
      where: { phone_key: { phone, key: "currency" } },
      update: { value: "₹" },
      create: { phone, key: "currency", value: "₹" },
    });

    await prisma.category.createMany({
      data: DEFAULT_CATEGORIES.map((c) => ({ ...c, phone })),
    });
    await prisma.account.createMany({
      data: DEFAULT_ACCOUNTS.map((a) => ({ ...a, phone })),
    });
    await prisma.subscription.createMany({
      data: DEFAULT_SUBSCRIPTIONS.map((s) => ({ ...s, phone })),
    });
    await prisma.savingsGoal.createMany({
      data: DEFAULT_SAVINGS_GOALS.map((g) => ({ ...g, phone })),
    });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Express global error handler
app.use((err, req, res, next) => {
  console.error("API Express Error:", err);
  res.status(500).json({ error: err.message || "Internal Server Error" });
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception caught:", err);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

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
