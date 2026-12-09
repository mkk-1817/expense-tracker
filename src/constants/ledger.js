export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const PAYMENT_MODES = [
  "UPI", "Credit Card", "Debit Card", "Cash", "Net Banking", "Bank Transfer", "Other",
];

export const CATEGORY_ICONS = {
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

export const QUICK_PRESETS = [
  { label: "☕ Coffee", amount: 100, note: "Coffee", type: "outflow", mode: "UPI" },
  { label: "⛽ Fuel", amount: 500, note: "Fuel / Petrol", type: "outflow", mode: "UPI" },
  { label: "🍔 Lunch", amount: 250, note: "Lunch / Food", type: "outflow", mode: "UPI" },
  { label: "🛒 Groceries", amount: 1000, note: "Groceries", type: "outflow", mode: "UPI" },
  { label: "🏧 ATM Cash", amount: 2000, note: "ATM Cash Withdrawal", type: "transfer", mode: "Cash" },
];

export const getCategoryIcon = (name) => CATEGORY_ICONS[name] || "🏷️";

export const pad = (n) => String(n).padStart(2, "0");
export const keyOf = (y, m) => `${y}-${pad(m + 1)}`;

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Safely parse currency/numeric input string.
 * Supports optional leading minus when `allowNegative` is true, and ignores extra decimals.
 */
export function parseAmount(raw, { allowNegative = false } = {}) {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return 0;
    return allowNegative ? raw : Math.max(0, raw);
  }
  const str = String(raw ?? "").trim();
  if (!str) return 0;
  const isNeg = allowNegative && str.startsWith("-");
  const cleaned = str.replace(/[^0-9.]/g, "");
  const dotIdx = cleaned.indexOf(".");
  const normalized =
    dotIdx === -1
      ? cleaned
      : cleaned.slice(0, dotIdx + 1) + cleaned.slice(dotIdx + 1).replace(/\./g, "");
  const val = parseFloat(normalized);
  if (!Number.isFinite(val)) return 0;
  return isNeg ? -val : val;
}
