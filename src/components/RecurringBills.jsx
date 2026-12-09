import { useState } from "react";
import RemoveCircleRoundedIcon from "@mui/icons-material/RemoveCircleRounded";
import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import CustomSelect from "./CustomSelect";
import { parseAmount } from "../constants/ledger";

export default function RecurringBills({
  subscriptions,
  monthExpenses = [],
  categories = [],
  categoryOptions = [],
  accountOptions = [],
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
  newSubCatId,
  setNewSubCatId,
  paymentModeOptions,
  handleAddSubscription,
  handleUpdateSubscription,
  handleDeleteSubscription,
  onLogBill,
}) {
  const [loggingSubId, setLoggingSubId] = useState(null);
  const [isAddingSub, setIsAddingSub] = useState(false);
  const [selectedAccId, setSelectedAccId] = useState("");
  const list = subscriptions || [];
  const monthlyTotal = list.reduce((sum, s) => sum + (s.amount || 0), 0);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const todayDay = new Date().getDate();
  const effectiveAccId = selectedAccId || accountOptions[0]?.value || "";

  const isLoggedThisMonth = (sub) =>
    monthExpenses.some(
      (e) =>
        e.type === "outflow" &&
        (e.note || "").toLowerCase() === `${sub.name} bill`.toLowerCase()
    );

  const handleLog = async (sub) => {
    setLoggingSubId(sub.id);
    try {
      await onLogBill(sub, effectiveAccId);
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
        <button type="button" className="link-btn" onClick={() => setEditingSubs(!editingSubs)}>
          {editingSubs ? "Done" : "Edit"}
        </button>
      </div>

      {!editingSubs && list.length > 0 && accountOptions.length > 0 && (
        <div className="ios-list" style={{ marginBottom: 4 }}>
          <div className="field-row">
            <span className="field-label">Log from account</span>
            <div className="field-control">
              <CustomSelect
                bare
                value={effectiveAccId}
                onChange={setSelectedAccId}
                options={accountOptions}
                ariaLabel="Account to pay recurring bills from"
              />
            </div>
          </div>
        </div>
      )}

      <div className="ios-list">
        {list.map((sub) => {
          const logged = isLoggedThisMonth(sub);
          const dueDiff = (sub.dueDay || 1) - todayDay;
          const dueSoon = !logged && dueDiff >= 0 && dueDiff <= 3;

          if (editingSubs && handleUpdateSubscription) {
            return (
              <div className="ios-row inset-sep" key={sub.id} style={{ flexWrap: "wrap", gap: 8 }}>
                <button
                  type="button"
                  className="icon-btn destructive"
                  style={{ width: 30, height: 30, flex: "0 0 30px" }}
                  onClick={() => handleDeleteSubscription(sub.id)}
                  aria-label={`Delete ${sub.name}`}
                >
                  <RemoveCircleRoundedIcon style={{ fontSize: 22 }} />
                </button>
                <input
                  style={{ flex: "1 1 120px", background: "none", padding: "6px 0" }}
                  defaultValue={sub.name}
                  onBlur={(e) => {
                    const next = e.target.value.trim();
                    if (next && next !== sub.name) handleUpdateSubscription(sub.id, { name: next });
                  }}
                  aria-label={`Name for ${sub.name}`}
                />
                <input
                  className="num"
                  style={{ width: 84, textAlign: "right" }}
                  inputMode="decimal"
                  defaultValue={String(sub.amount)}
                  onBlur={(e) => {
                    const next = parseAmount(e.target.value);
                    if (next > 0 && next !== sub.amount) handleUpdateSubscription(sub.id, { amount: next });
                  }}
                  aria-label={`Amount for ${sub.name}`}
                />
                <input
                  className="num"
                  type="number"
                  min="1"
                  max="31"
                  style={{ width: 52, textAlign: "right" }}
                  defaultValue={String(sub.dueDay || 1)}
                  onBlur={(e) => {
                    const d = Math.min(31, Math.max(1, parseInt(e.target.value, 10) || 1));
                    if (d !== sub.dueDay) handleUpdateSubscription(sub.id, { dueDay: d });
                  }}
                  aria-label={`Due day for ${sub.name}`}
                />
              </div>
            );
          }

          return (
            <div className="ios-row inset-sep" key={sub.id}>
              <div className="ios-row-icon" style={{ background: "#AF52DE" }}>
                <AutorenewRoundedIcon style={{ fontSize: 18 }} />
              </div>
              <div className="ios-row-body">
                <div className="ios-row-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span>{sub.name}</span>
                  {logged && <span className="pill good">Logged</span>}
                  {dueSoon && <span className="pill warn">Due soon</span>}
                </div>
                <div className="ios-row-sub">
                  Due day {sub.dueDay} · {sub.mode}
                  {sub.catId && catMap.get(sub.catId) ? ` · ${catMap.get(sub.catId)}` : ""}
                </div>
              </div>
              <div className="ios-row-trail">
                <span className="ios-row-value">{money(sub.amount)}</span>
                <button
                  type="button"
                  className="ios-btn tinted small"
                  onClick={() => handleLog(sub)}
                  disabled={loggingSubId === sub.id}
                  style={{ minWidth: 64 }}
                >
                  {loggingSubId === sub.id ? <span className="spinner-sm" /> : logged ? "Again" : "Log"}
                </button>
              </div>
            </div>
          );
        })}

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
            {categoryOptions.length > 0 && setNewSubCatId && (
              <div className="field-row">
                <span className="field-label">Category</span>
                <div className="field-control">
                  <CustomSelect
                    bare
                    value={newSubCatId}
                    onChange={setNewSubCatId}
                    options={categoryOptions}
                    ariaLabel="Bill category"
                  />
                </div>
              </div>
            )}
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
            type="button"
            className="ios-btn block"
            onClick={handleAdd}
            disabled={!newSubName.trim() || parseAmount(newSubAmount) <= 0 || isAddingSub}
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
