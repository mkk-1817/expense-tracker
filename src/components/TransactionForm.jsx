import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import WarningRoundedIcon from "@mui/icons-material/WarningRounded";
import CustomSelect from "./CustomSelect";
import SegmentedControl from "./SegmentedControl";

export default function TransactionForm({
  type,
  setType,
  amt,
  setAmt,
  note,
  setNote,
  mode,
  setMode,
  catId,
  setCatId,
  fromAcc,
  setFromAcc,
  toAcc,
  setToAcc,
  tags,
  setTags,
  setCustomDate,
  date,
  currency,
  isOverBalance,
  selectedFromAccount,
  money,
  categoryOptions,
  accountOptions,
  paymentModeOptions,
  quickPresets,
  applyPreset,
}) {
  const notePlaceholder =
    type === "transfer"
      ? "ATM withdrawal"
      : type === "inflow"
      ? "Salary, dividend…"
      : "Coffee, groceries…";

  return (
    <>
      <div>
        <div className="amount-field">
          <span className="amount-currency">{currency}</span>
          <input
            className="amount-input"
            inputMode="decimal"
            placeholder="0"
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
            aria-label="Amount"
            autoFocus
            size={Math.max(String(amt).length || 1, 1)}
          />
        </div>

        <SegmentedControl
          value={type}
          onChange={setType}
          ariaLabel="Transaction type"
          options={[
            {
              value: "outflow",
              label: "Expense",
              icon: <ArrowUpwardRoundedIcon style={{ fontSize: 15 }} />,
              activeColor: "var(--red)",
            },
            {
              value: "inflow",
              label: "Income",
              icon: <ArrowDownwardRoundedIcon style={{ fontSize: 15 }} />,
              activeColor: "var(--tint)",
            },
            {
              value: "transfer",
              label: "Transfer",
              icon: <SwapHorizRoundedIcon style={{ fontSize: 15 }} />,
              activeColor: "var(--blue)",
            },
          ]}
        />
      </div>

      {quickPresets && (
        <div className="chip-scroller" style={{ margin: "-8px -16px 0", paddingBottom: 2 }}>
          {quickPresets.map((p, i) => (
            <button key={i} type="button" className="chip" onClick={() => applyPreset(p)}>
              {p.label}
            </button>
          ))}
        </div>
      )}

      {isOverBalance && selectedFromAccount && (
        <div
          className="pill warn"
          style={{ padding: "10px 14px", borderRadius: 12, fontSize: 13, lineHeight: 1.35 }}
        >
          <WarningRoundedIcon style={{ fontSize: 16 }} />
          Over balance — {selectedFromAccount.balance < 0 ? "−" : ""}
          {money(selectedFromAccount.balance)} available in {selectedFromAccount.name}.
        </div>
      )}

      <div className="ios-list">
        <div className="field-row">
          <span className="field-label">Note</span>
          <div className="field-control">
            <input
              type="text"
              placeholder={notePlaceholder}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-label="Note"
            />
          </div>
        </div>

        {type !== "transfer" && (
          <div className="field-row">
            <span className="field-label">Category</span>
            <div className="field-control">
              <CustomSelect
                bare
                value={catId}
                onChange={setCatId}
                options={categoryOptions}
                ariaLabel="Category"
              />
            </div>
          </div>
        )}

        <div className="field-row">
          <span className="field-label">Paid with</span>
          <div className="field-control">
            <CustomSelect
              bare
              value={mode}
              onChange={setMode}
              options={paymentModeOptions}
              ariaLabel="Payment method"
            />
          </div>
        </div>

        {(type === "outflow" || type === "transfer") && accountOptions.length > 0 && (
          <div className="field-row">
            <span className="field-label">From</span>
            <div className="field-control">
              <CustomSelect
                bare
                value={fromAcc}
                onChange={setFromAcc}
                options={accountOptions}
                ariaLabel="From account"
              />
            </div>
          </div>
        )}

        {(type === "inflow" || type === "transfer") && accountOptions.length > 0 && (
          <div className="field-row">
            <span className="field-label">To</span>
            <div className="field-control">
              <CustomSelect
                bare
                value={toAcc}
                onChange={setToAcc}
                options={accountOptions}
                ariaLabel="To account"
              />
            </div>
          </div>
        )}

        <div className="field-row">
          <span className="field-label">Tags</span>
          <div className="field-control">
            <input
              type="text"
              placeholder="work, travel…"
              value={tags || ""}
              onChange={(e) => setTags && setTags(e.target.value)}
              aria-label="Tags"
            />
          </div>
        </div>

        <div className="field-row">
          <span className="field-label">Date</span>
          <div className="field-control">
            <input
              type="date"
              value={date}
              onChange={(e) => setCustomDate(e.target.value)}
              aria-label="Date"
              style={{ textAlign: "right" }}
            />
          </div>
        </div>
      </div>
    </>
  );
}
