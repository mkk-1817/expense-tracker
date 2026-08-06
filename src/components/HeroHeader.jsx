import ArrowDownwardRoundedIcon from "@mui/icons-material/ArrowDownwardRounded";
import ArrowUpwardRoundedIcon from "@mui/icons-material/ArrowUpwardRounded";
import SavingsRoundedIcon from "@mui/icons-material/SavingsRounded";
import Gauge from "./Gauge";

export default function HeroHeader({
  totalSpent,
  totalInflow,
  netBalance,
  savingsRate,
  totalBudget,
  money,
  pace,
  daysInMonth,
  nowDate,
}) {
  const isNegative = netBalance < 0;
  const budgetUsed = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : null;

  return (
    <section className="ios-section">
      <div className="balance-card">
        <div className="balance-label">Net cashflow this month</div>
        <div className={`balance-value ${isNegative ? "neg" : "pos"}`}>
          {isNegative ? "−" : "+"}
          {money(netBalance)}
        </div>

        {totalInflow > 0 && (
          <div className={`balance-delta${isNegative ? " is-neg" : ""}`}>
            <SavingsRoundedIcon style={{ fontSize: 14 }} />
            {savingsRate}% of income saved
          </div>
        )}

        <div className="stat-pair">
          <div className="stat-tile">
            <div className="stat-tile-label">
              <ArrowDownwardRoundedIcon style={{ fontSize: 14, color: "var(--tint)" }} />
              Money in
            </div>
            <div className="stat-tile-value pos">{money(totalInflow)}</div>
          </div>
          <div className="stat-tile">
            <div className="stat-tile-label">
              <ArrowUpwardRoundedIcon style={{ fontSize: 14, color: "var(--red)" }} />
              Money out
            </div>
            <div className="stat-tile-value">{money(totalSpent)}</div>
          </div>
        </div>
      </div>

      <div className="ios-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            marginBottom: 10,
            gap: 10,
          }}
        >
          <span style={{ fontSize: 15, fontWeight: 500 }}>Budget used</span>
          <span className="num" style={{ fontSize: 15, color: "var(--label-2)" }}>
            {budgetUsed === null ? "No budget set" : `${budgetUsed}%`}
          </span>
        </div>
        <Gauge spent={totalSpent} budget={totalBudget} pace={pace} tall />
        <div style={{ fontSize: 13, color: "var(--label-2)", marginTop: 10 }}>
          {budgetUsed === null
            ? "Add monthly limits in Budgets to track your pace."
            : pace != null
            ? `Day ${nowDate} of ${daysInMonth} — the marker shows where you should be.`
            : `${money(totalSpent)} spent against ${money(totalBudget)} budgeted.`}
        </div>
      </div>
    </section>
  );
}
