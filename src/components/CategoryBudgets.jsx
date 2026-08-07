import React, { useState } from "react";
import RemoveCircleRoundedIcon from "@mui/icons-material/RemoveCircleRounded";
import Gauge from "./Gauge";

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

function CategoryEditRow({ category, onRename, onSetBudget, onRemove }) {
  const [name, setName] = React.useState(category.name);
  const [budget, setBudget] = React.useState(String(category.budget));

  const handleNameBlur = () => {
    if (name.trim() && name.trim() !== category.name) onRename(category.id, name.trim());
  };

  const handleBudgetBlur = () => {
    const val = parseFloat(String(budget).replace(/[^0-9.]/g, "")) || 0;
    if (val !== category.budget) onSetBudget(category.id, val);
  };

  return (
    <div className="ios-row">
      <button
        className="icon-btn destructive"
        style={{ width: 28, height: 28, flex: "0 0 28px" }}
        onClick={() => onRemove(category.id)}
        aria-label={`Delete ${category.name}`}
      >
        <RemoveCircleRoundedIcon style={{ fontSize: 22 }} />
      </button>
      <input
        style={{ background: "none", padding: "6px 0" }}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={handleNameBlur}
        aria-label="Category name"
      />
      <input
        className="num"
        style={{ maxWidth: 92, textAlign: "right" }}
        inputMode="decimal"
        value={budget}
        onChange={(e) => setBudget(e.target.value)}
        onBlur={handleBudgetBlur}
        aria-label={`Monthly budget for ${category.name}`}
      />
    </div>
  );
}

export default function CategoryBudgets({
  sortedCats,
  spentBy,
  money,
  editing,
  setEditing,
  renameCat,
  handleSetBudget,
  removeCat,
  newCat,
  setNewCat,
  newBudget,
  setNewBudget,
  addCat,
}) {
  const [isAddingCat, setIsAddingCat] = useState(false);
  const cats = sortedCats || [];

  const handleAdd = async () => {
    setIsAddingCat(true);
    try {
      await addCat();
    } finally {
      setIsAddingCat(false);
    }
  };

  return (
    <section className="ios-section">
      <div className="ios-section-head">
        <span className="ios-section-title">Monthly budgets</span>
        <button className="link-btn" onClick={() => setEditing(!editing)}>
          {editing ? "Done" : "Edit"}
        </button>
      </div>

      <div className="ios-list">
        {cats.length === 0 && (
          <div className="ios-empty">
            <span className="ios-empty-glyph">🎯</span>
            No categories yet. Tap Edit to create one.
          </div>
        )}

        {cats.map((c) => {
          const spent = spentBy[c.id] || 0;
          const over = c.budget > 0 && spent > c.budget;
          const ratio = c.budget > 0 ? spent / c.budget : 0;

          if (editing) {
            return (
              <CategoryEditRow
                key={c.id}
                category={c}
                onRename={renameCat}
                onSetBudget={handleSetBudget}
                onRemove={removeCat}
              />
            );
          }

          return (
            <div className="budget-row" key={c.id}>
              <div className="budget-head">
                <div className="budget-name">
                  <span>{getCategoryIcon(c.name)}</span>
                  <span>{c.name}</span>
                  {over && <span className="pill warn">Over</span>}
                  {!over && ratio >= 0.8 && c.budget > 0 && (
                    <span className="pill warn">Near limit</span>
                  )}
                </div>
                <div className={`budget-nums${over ? " over" : ""}`}>
                  <b>{money(spent)}</b>
                  {c.budget > 0 ? ` / ${money(c.budget)}` : ""}
                </div>
              </div>
              <Gauge spent={spent} budget={c.budget} />
            </div>
          );
        })}

        {spentBy.none > 0 && !editing && (
          <div className="budget-row">
            <div className="budget-head" style={{ marginBottom: 0 }}>
              <div className="budget-name">
                <span>🏷️</span>
                <span style={{ color: "var(--label-2)" }}>Unassigned</span>
              </div>
              <div className="budget-nums">
                <b>{money(spentBy.none)}</b> / no budget
              </div>
            </div>
          </div>
        )}
      </div>

      {editing && (
        <>
          <div className="ios-section-head" style={{ marginTop: 12 }}>
            <span className="ios-section-title">New category</span>
          </div>
          <div className="ios-list">
            <div className="field-row">
              <span className="field-label">Name</span>
              <div className="field-control">
                <input
                  placeholder="e.g. Coffee"
                  value={newCat || ""}
                  onChange={(e) => setNewCat && setNewCat(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addCat && handleAdd()}
                />
              </div>
            </div>
            <div className="field-row">
              <span className="field-label">Budget</span>
              <div className="field-control">
                <input
                  className="num"
                  inputMode="decimal"
                  placeholder="0"
                  value={newBudget || ""}
                  onChange={(e) => setNewBudget && setNewBudget(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addCat && handleAdd()}
                />
              </div>
            </div>
          </div>
          <button
            className="ios-btn block"
            onClick={handleAdd}
            disabled={!String(newCat || "").trim() || isAddingCat}
            style={{ marginTop: 4 }}
          >
            {isAddingCat ? (
              <>
                <span className="spinner-sm" /> Adding Category…
              </>
            ) : (
              "Add Category"
            )}
          </button>
        </>
      )}
    </section>
  );
}
