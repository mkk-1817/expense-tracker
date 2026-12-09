import { useState } from "react";
import RemoveCircleRoundedIcon from "@mui/icons-material/RemoveCircleRounded";
import SavingsRoundedIcon from "@mui/icons-material/SavingsRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import Gauge from "./Gauge";
import { parseAmount } from "../constants/ledger";

export default function SavingsGoals({
  goals,
  money,
  editingGoals,
  setEditingGoals,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
}) {
  const [newName, setNewName] = useState("");
  const [newTarget, setNewTarget] = useState("");
  const [newSaved, setNewSaved] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [depositId, setDepositId] = useState(null);
  const [depositAmt, setDepositAmt] = useState("");

  const list = goals || [];
  const totalSaved = list.reduce((s, g) => s + (g.savedAmount || 0), 0);
  const totalTarget = list.reduce((s, g) => s + (g.targetAmount || 0), 0);

  const handleAdd = async () => {
    const targetVal = parseAmount(newTarget);
    const savedVal = parseAmount(newSaved);
    if (!newName.trim() || targetVal <= 0) return;
    setIsAdding(true);
    try {
      await onAddGoal({
        name: newName.trim(),
        targetAmount: targetVal,
        savedAmount: savedVal,
      });
      setNewName("");
      setNewTarget("");
      setNewSaved("");
    } finally {
      setIsAdding(false);
    }
  };

  const handleAdjustSaved = async (goal, sign = 1) => {
    const delta = parseAmount(depositAmt);
    if (delta <= 0) return;
    const nextSaved = Math.max(0, (goal.savedAmount || 0) + sign * delta);
    setDepositId(null);
    setDepositAmt("");
    await onUpdateGoal(goal.id, { savedAmount: nextSaved });
  };

  return (
    <section className="ios-section">
      <div className="ios-section-head">
        <span className="ios-section-title">Savings goals</span>
        <button type="button" className="link-btn" onClick={() => setEditingGoals(!editingGoals)}>
          {editingGoals ? "Done" : "Edit"}
        </button>
      </div>

      <div className="ios-list">
        {list.map((goal) => {
          const pct = goal.targetAmount > 0 ? Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100)) : 0;
          const reached = goal.targetAmount > 0 && goal.savedAmount >= goal.targetAmount;
          const isDepositing = depositId === goal.id;

          return (
            <div className="budget-row" key={goal.id}>
              <div className="budget-head">
                <div className="budget-name">
                  {editingGoals ? (
                    <button
                      type="button"
                      className="icon-btn destructive"
                      style={{ width: 28, height: 28, flex: "0 0 28px" }}
                      onClick={() => onDeleteGoal(goal.id)}
                      aria-label={`Delete ${goal.name}`}
                    >
                      <RemoveCircleRoundedIcon style={{ fontSize: 22 }} />
                    </button>
                  ) : (
                    <SavingsRoundedIcon style={{ fontSize: 18, color: "var(--tint)" }} />
                  )}
                  <span>{goal.name}</span>
                  {reached && <span className="pill good">Reached</span>}
                  {!reached && <span className="pill info">{pct}%</span>}
                </div>
                <div className="budget-nums" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span>
                    <b>{money(goal.savedAmount)}</b> / {money(goal.targetAmount)}
                  </span>
                  {!editingGoals && (
                    <button
                      type="button"
                      className="ios-btn tinted small"
                      onClick={() => {
                        setDepositId(isDepositing ? null : goal.id);
                        setDepositAmt("");
                      }}
                      aria-label={`Add savings to ${goal.name}`}
                    >
                      <AddRoundedIcon style={{ fontSize: 16 }} />
                      Update
                    </button>
                  )}
                </div>
              </div>

              <Gauge spent={goal.savedAmount} budget={goal.targetAmount} />

              {isDepositing && !editingGoals && (
                <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center" }}>
                  <input
                    className="num"
                    inputMode="decimal"
                    placeholder="Amount"
                    value={depositAmt}
                    onChange={(e) => setDepositAmt(e.target.value)}
                    aria-label={`Amount for ${goal.name}`}
                    style={{ flex: 1 }}
                    autoFocus
                  />
                  <button
                    type="button"
                    className="ios-btn small"
                    onClick={() => handleAdjustSaved(goal, 1)}
                    disabled={parseAmount(depositAmt) <= 0}
                  >
                    + Add
                  </button>
                  <button
                    type="button"
                    className="ios-btn gray small"
                    onClick={() => handleAdjustSaved(goal, -1)}
                    disabled={parseAmount(depositAmt) <= 0}
                  >
                    − Withdraw
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {list.length === 0 && (
          <div className="ios-empty">
            <span className="ios-empty-glyph">🎯</span>
            No savings goals yet. Tap Edit to create an emergency fund or trip target.
          </div>
        )}

        {list.length > 0 && (
          <div className="ios-row" style={{ justifyContent: "space-between" }}>
            <span style={{ fontSize: 17, fontWeight: 600 }}>Total saved</span>
            <span className="num" style={{ fontSize: 17, fontWeight: 600 }}>
              {money(totalSaved)} <span style={{ color: "var(--label-2)", fontWeight: 400 }}>/ {money(totalTarget)}</span>
            </span>
          </div>
        )}
      </div>

      {editingGoals && (
        <>
          <div className="ios-section-head" style={{ marginTop: 12 }}>
            <span className="ios-section-title">New savings goal</span>
          </div>
          <div className="ios-list">
            <div className="field-row">
              <span className="field-label">Name</span>
              <div className="field-control">
                <input
                  placeholder="e.g. Emergency Fund"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>
            </div>
            <div className="field-row">
              <span className="field-label">Target</span>
              <div className="field-control">
                <input
                  className="num"
                  inputMode="decimal"
                  placeholder="100000"
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                />
              </div>
            </div>
            <div className="field-row">
              <span className="field-label">Saved so far</span>
              <div className="field-control">
                <input
                  className="num"
                  inputMode="decimal"
                  placeholder="0"
                  value={newSaved}
                  onChange={(e) => setNewSaved(e.target.value)}
                />
              </div>
            </div>
          </div>
          <button
            type="button"
            className="ios-btn block"
            onClick={handleAdd}
            disabled={!newName.trim() || parseAmount(newTarget) <= 0 || isAdding}
            style={{ marginTop: 4 }}
          >
            {isAdding ? (
              <>
                <span className="spinner-sm" /> Adding Goal…
              </>
            ) : (
              "Add Savings Goal"
            )}
          </button>
        </>
      )}
    </section>
  );
}
