import React from "react";
import SwipeRow from "./SwipeRow";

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

const getCategoryIcon = (name) => CATEGORY_ICONS[name] || "🏷️";

export default React.memo(function ExpenseRow({
  expense,
  categoryName,
  monthShort,
  formattedAmount,
  onRemove,
  onEdit,
}) {
  const isInflow = expense.type === "inflow";
  const isTransfer = expense.type === "transfer";
  const icon = isTransfer ? "🏧" : isInflow ? "💰" : getCategoryIcon(categoryName);
  const meta = [
    `${expense.date.slice(8)} ${monthShort}`,
    expense.mode || "UPI",
    isTransfer ? "Transfer" : categoryName,
  ].join(" · ");

  return (
    <SwipeRow
      onEdit={() => onEdit(expense.id)}
      onDelete={() => onRemove(expense.id)}
    >
      <div className="tx-row">
        <div className="tx-icon">{icon}</div>
        <div className="tx-body">
          <div className="tx-note">{expense.note}</div>
          <div className="tx-meta">{meta}</div>
        </div>
        <div className={`tx-amount ${isInflow ? "pos" : isTransfer ? "transfer" : ""}`}>
          {isInflow ? "+" : isTransfer ? "" : "−"}
          {formattedAmount}
        </div>
      </div>
    </SwipeRow>
  );
});
