/* global process */
import "dotenv/config";
import express from "express";
import cors from "cors";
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
  { name: "Rent", budget: 1200 },
  { name: "Groceries", budget: 400 },
  { name: "Eating out", budget: 180 },
  { name: "Transport", budget: 120 },
  { name: "Utilities", budget: 150 },
  { name: "Fun", budget: 100 },
];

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
          password: providedPassword || null,
        },
      });
    } else {
      if (user.password && user.password !== providedPassword) {
        return res.status(401).json({ error: "Incorrect password for this mobile number." });
      }
      if (!user.password && providedPassword) {
        user = await prisma.user.update({
          where: { phone: cleanPhone },
          data: { password: providedPassword },
        });
      }
    }

    // Seed default categories if user has no categories yet
    const count = await prisma.category.count({ where: { phone: cleanPhone } });
    if (count === 0) {
      await prisma.setting.upsert({
        where: { phone_key: { phone: cleanPhone, key: "currency" } },
        update: {},
        create: { phone: cleanPhone, key: "currency", value: "₹" },
      });
      await prisma.category.createMany({
        data: DEFAULT_CATEGORIES.map((c) => ({ ...c, phone: cleanPhone })),
      });
    }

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

app.get("/api/settings/:key", async (req, res) => {
  try {
    const key = req.params.key;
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

/* Categories */
app.get("/api/categories", async (req, res) => {
  try {
    const phone = await ensureUserExists(req.query.phone);
    const categories = await prisma.category.findMany({
      where: { phone },
      orderBy: { createdAt: "asc" },
    });

    if (categories.length === 0) {
      await prisma.category.createMany({
        data: DEFAULT_CATEGORIES.map((c) => ({ ...c, phone })),
      });
      const seeded = await prisma.category.findMany({
        where: { phone },
        orderBy: { createdAt: "asc" },
      });
      return res.json(seeded);
    }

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

/* Expenses with type (inflow/outflow) and mode (UPI, Card, etc.) */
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
    const { amount, note, type, mode, catId, date } = req.body;
    const phone = await ensureUserExists(req.body.phone);
    const expense = await prisma.expense.create({
      data: {
        phone,
        amount: Number(amount) || 0,
        note: note || (type === "inflow" ? "Income" : "Expense"),
        type: type || "outflow",
        mode: mode || "UPI",
        catId: catId || null,
        date,
      },
    });
    res.json(expense);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch("/api/expenses/:id", async (req, res) => {
  try {
    const { amount, note, type, mode, catId, date } = req.body;
    const data = {};
    if (amount !== undefined) data.amount = parseFloat(amount);
    if (note !== undefined) data.note = note;
    if (type !== undefined) data.type = type;
    if (mode !== undefined) data.mode = mode;
    if (catId !== undefined) data.catId = catId || null;
    if (date !== undefined) data.date = date;
    const expense = await prisma.expense.update({ where: { id: req.params.id }, data });
    res.json(expense);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/api/expenses/:id", async (req, res) => {
  try {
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
    await prisma.setting.upsert({
      where: { phone_key: { phone, key: "currency" } },
      update: { value: "₹" },
      create: { phone, key: "currency", value: "₹" },
    });

    await prisma.category.createMany({
      data: DEFAULT_CATEGORIES.map((c) => ({ ...c, phone })),
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(port, () => {
  console.log(`Prisma API server listening on http://localhost:${port}`);
});
