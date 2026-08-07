import React, { useState } from "react";
import RemoveCircleRoundedIcon from "@mui/icons-material/RemoveCircleRounded";
import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import CustomSelect from "./CustomSelect";

export default function RecurringBills({
  subscriptions,
  money,
  editingSubs,
  setEditingSubs,
  newSubName,
  setNewSubName,
  newSubAmount,
  setNewSubAmount,
  newSubMode,
  setNewSubMode,
  newSubDueDay,
  setNewSubDueDay,
  paymentModeOptions,
  handleAddSubscription,
  handleDeleteSubscription,
  onLogBill,
}) {
  const [loggingSubId, setLoggingSubId] = useState(null);
  const [isAddingSub, setIsAddingSub] = useState(false);
  const list = subscriptions || [];
  const monthlyTotal = list.reduce((sum, s) => sum + (s.amount || 0), 0);

  const handleLog = async (sub) => {
    setLoggingSubId(sub.id);
    try {
      await onLogBill(sub);
    } finally {
      setLoggingSubId(null);
    }
  };

  const handleAdd = async () => {
    setIsAddingSub(true);
    try {
      await handleAddSubscription();
    } finally {
      setIsAddingSub(false);
    }
  };

  return (
    <section className="ios-section">
      <div className="ios-section-head">
        <span className="ios-section-title">Recurring bills</span>
        <button className="link-btn" onClick={() => setEditingSubs(!editingSubs)}>
          {editingSubs ? "Done" : "Edit"}
        </button>
      </div>

      <div className="ios-list">
        {list.map((sub) => (
          <div className="ios-row inset-sep" key={sub.id}>
            {editingSubs ? (
              <button
                className="icon-btn destructive"
                style={{ width: 30, height: 30, flex: "0 0 30px" }}
                onClick={() => handleDeleteSubscription(sub.id)}
                aria-label={`Delete ${sub.name}`}
              >
                <RemoveCircleRoundedIcon style={{ fontSize: 22 }} />
              </button>
            ) : (
              <div className="ios-row-icon" style={{ background: "#AF52DE" }}>
                <AutorenewRoundedIcon style={{ fontSize: 18 }} />
              </div>
            )}
            <div className="ios-row-body">
              <div className="ios-row-title">{sub.name}</div>
              <div className="ios-row-sub">
                Due day {sub.dueDay} · {sub.mode}
              </div>
            </div>
            <div className="ios-row-trail">
              <span className="ios-row-value">{money(sub.amount)}</span>
              {!editingSubs && (
                <button
                  className="ios-btn tinted small"
                  onClick={() => handleLog(sub)}
                  disabled={loggingSubId === sub.id}
                  style={{ minWidth: 64 }}
                >
                  {loggingSubId === sub.id ? <span className="spinner-sm" /> : "Log"}
                </button>
              )}
            </div>
          </div>
        ))}

        {list.length === 0 && (
          <div className="ios-empty">
            <span className="ios-empty-glyph">🔁</span>
            No recurring bills yet. Tap Edit to add subscriptions like rent or Netflix.
          </div>
        )}

        {list.length > 0 && (
          <div className="ios-row" style={{ justifyContent: "space-between" }}>
            <span style={{ fontSize: 17, fontWeight: 600 }}>Per month</span>
            <span className="num" style={{ fontSize: 17, fontWeight: 600 }}>
              {money(monthlyTotal)}
            </span>
          </div>
        )}
      </div>

      {editingSubs && (
        <>
          <div className="ios-section-head" style={{ marginTop: 12 }}>
            <span className="ios-section-title">New bill</span>
          </div>
          <div className="ios-list">
            <div className="field-row">
              <span className="field-label">Name</span>
              <div className="field-control">
                <input
                  placeholder="e.g. Netflix"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                />
              </div>
            </div>
            <div className="field-row">
              <span className="field-label">Amount</span>
              <div className="field-control">
                <input
                  className="num"
                  inputMode="decimal"
                  placeholder="0"
                  value={newSubAmount}
                  onChange={(e) => setNewSubAmount(e.target.value)}
                />
              </div>
            </div>
            <div className="field-row">
              <span className="field-label">Due day</span>
              <div className="field-control">
                <input
                  className="num"
                  type="number"
                  min="1"
                  max="31"
                  inputMode="numeric"
                  value={newSubDueDay}
                  onChange={(e) => setNewSubDueDay(e.target.value)}
                  aria-label="Due day of month"
                />
              </div>
            </div>
            <div className="field-row">
              <span className="field-label">Pay with</span>
              <div className="field-control">
                <CustomSelect
                  bare
                  value={newSubMode}
                  onChange={setNewSubMode}
                  options={paymentModeOptions}
                  ariaLabel="Payment method"
                />
              </div>
            </div>
          </div>
          <button
            className="ios-btn block"
            onClick={handleAdd}
            disabled={!newSubName.trim() || isAddingSub}
            style={{ marginTop: 4 }}
          >
            {isAddingSub ? (
              <>
                <span className="spinner-sm" /> Adding Bill…
              </>
            ) : (
              "Add Bill"
            )}
          </button>
        </>
      )}
    </section>
  );
}
