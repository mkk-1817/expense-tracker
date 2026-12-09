import { useState } from "react";
import AccountBalanceRoundedIcon from "@mui/icons-material/AccountBalanceRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import CreditCardRoundedIcon from "@mui/icons-material/CreditCardRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import RemoveCircleRoundedIcon from "@mui/icons-material/RemoveCircleRounded";
import CustomSelect from "./CustomSelect";

const ACCOUNT_STYLES = {
  Bank: { Icon: AccountBalanceRoundedIcon, color: "#007AFF" },
  Cash: { Icon: PaymentsRoundedIcon, color: "#34C759" },
  Wallet: { Icon: AccountBalanceWalletRoundedIcon, color: "#FF9500" },
  "Credit Card": { Icon: CreditCardRoundedIcon, color: "#FF375F" },
};

export default function AccountList({
  accounts,
  totalBankBalance,
  money,
  editingAccounts,
  setEditingAccounts,
  editingAccId,
  setEditingAccId,
  editingAccBal,
  setEditingAccBal,
  newAccName,
  setNewAccName,
  newAccType,
  setNewAccType,
  newAccBalance,
  setNewAccBalance,
  handleUpdateAccountBalance,
  handleAddAccount,
  handleDeleteAccount,
}) {
  const [isAddingAcc, setIsAddingAcc] = useState(false);
  const list = accounts || [];

  const hasCreditCard = list.some((a) => a.type === "Credit Card");
  const assetsTotal = list
    .filter((a) => a.type !== "Credit Card")
    .reduce((sum, a) => sum + (a.balance || 0), 0);
  const creditTotal = list
    .filter((a) => a.type === "Credit Card")
    .reduce((sum, a) => sum + (a.balance || 0), 0);

  const formatSigned = (val) => `${val < 0 ? "−" : ""}${money(val)}`;

  const handleAdd = async () => {
    setIsAddingAcc(true);
    try {
      await handleAddAccount();
    } finally {
      setIsAddingAcc(false);
    }
  };

  return (
    <section className="ios-section">
      <div className="ios-section-head">
        <span className="ios-section-title">Accounts</span>
        <button type="button" className="link-btn" onClick={() => setEditingAccounts(!editingAccounts)}>
          {editingAccounts ? "Done" : "Edit"}
        </button>
      </div>

      <div className="ios-list">
        {list.map((acc) => {
          const style = ACCOUNT_STYLES[acc.type] || ACCOUNT_STYLES["Credit Card"];
          const isEditingThis = editingAccId === acc.id;
          return (
            <div className="ios-row inset-sep" key={acc.id}>
              {editingAccounts && (
                <button
                  type="button"
                  className="icon-btn destructive"
                  style={{ width: 28, height: 28, flex: "0 0 28px" }}
                  onClick={() => handleDeleteAccount(acc.id)}
                  aria-label={`Delete ${acc.name}`}
                >
                  <RemoveCircleRoundedIcon style={{ fontSize: 22 }} />
                </button>
              )}
              <div className="ios-row-icon" style={{ background: style.color }}>
                <style.Icon style={{ fontSize: 18 }} />
              </div>
              <div className="ios-row-body">
                <div className="ios-row-title">{acc.name}</div>
                <div className="ios-row-sub">{acc.type}</div>
              </div>

              {isEditingThis ? (
                <input
                  className="num"
                  autoFocus
                  inputMode="text"
                  style={{ maxWidth: 130, textAlign: "right" }}
                  value={editingAccBal}
                  onChange={(e) => setEditingAccBal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleUpdateAccountBalance(acc.id, editingAccBal);
                    if (e.key === "Escape") setEditingAccId(null);
                  }}
                  onBlur={() => handleUpdateAccountBalance(acc.id, editingAccBal)}
                  aria-label={`New balance for ${acc.name}`}
                />
              ) : (
                <button
                  type="button"
                  className="ios-row-trail"
                  style={{ background: "none", border: "none", font: "inherit", cursor: "pointer", padding: "6px 0" }}
                  onClick={() => {
                    setEditingAccId(acc.id);
                    setEditingAccBal(String(acc.balance));
                  }}
                  aria-label={`Edit balance for ${acc.name}`}
                >
                  <span className={`ios-row-value${acc.balance < 0 ? " neg" : ""}`}>
                    {formatSigned(acc.balance)}
                  </span>
                </button>
              )}
            </div>
          );
        })}

        {list.length === 0 && (
          <div className="ios-empty">
            <span className="ios-empty-glyph">🏦</span>
            No accounts yet. Tap Edit to add your bank or cash wallet.
          </div>
        )}

        {hasCreditCard && (
          <div className="ios-row" style={{ justifyContent: "space-between", fontSize: 14, color: "var(--label-2)" }}>
            <span>Assets · Credit cards</span>
            <span className="num">
              {formatSigned(assetsTotal)} · {formatSigned(creditTotal)}
            </span>
          </div>
        )}

        <div className="ios-row" style={{ justifyContent: "space-between" }}>
          <span style={{ fontSize: 17, fontWeight: 600 }}>{hasCreditCard ? "Net balance" : "Total"}</span>
          <span className={`num${totalBankBalance < 0 ? " neg" : ""}`} style={{ fontSize: 17, fontWeight: 600 }}>
            {formatSigned(totalBankBalance)}
          </span>
        </div>
      </div>

      {editingAccounts && (
        <>
          <div className="ios-section-head" style={{ marginTop: 12 }}>
            <span className="ios-section-title">New account</span>
          </div>
          <div className="ios-list">
            <div className="field-row">
              <span className="field-label">Name</span>
              <div className="field-control">
                <input
                  placeholder="e.g. HDFC"
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                />
              </div>
            </div>
            <div className="field-row">
              <span className="field-label">Balance</span>
              <div className="field-control">
                <input
                  className="num"
                  inputMode="text"
                  placeholder="0"
                  value={newAccBalance}
                  onChange={(e) => setNewAccBalance(e.target.value)}
                />
              </div>
            </div>
            <div className="field-row">
              <span className="field-label">Type</span>
              <div className="field-control">
                <CustomSelect
                  bare
                  value={newAccType}
                  onChange={setNewAccType}
                  options={[
                    { value: "Bank", label: "Bank Account" },
                    { value: "Cash", label: "Cash Wallet" },
                    { value: "Wallet", label: "Digital Wallet" },
                    { value: "Credit Card", label: "Credit Card" },
                  ]}
                  ariaLabel="Account type"
                />
              </div>
            </div>
          </div>
          <button
            type="button"
            className="ios-btn block"
            onClick={handleAdd}
            disabled={!newAccName.trim() || isAddingAcc}
            style={{ marginTop: 4 }}
          >
            {isAddingAcc ? (
              <>
                <span className="spinner-sm" /> Adding Account…
              </>
            ) : (
              "Add Account"
            )}
          </button>
        </>
      )}
    </section>
  );
}
