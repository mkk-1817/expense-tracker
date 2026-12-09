import React from "react";
import SwipeRow from "./SwipeRow";
import { getCategoryIcon } from "../constants/ledger";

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
  const parts = [
    `${expense.date.slice(8)} ${monthShort}`,
    expense.mode || "UPI",
    isTransfer ? "Transfer" : categoryName,
  ];
  if (expense.tags) {
    parts.push(`#${expense.tags}`);
  }
  const meta = parts.join(" · ");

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
