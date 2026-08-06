import React, { useMemo } from "react";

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

/* Apple system colours, ordered for maximum separation between neighbours. */
const SLICE_COLORS = [
  "#34C759", "#007AFF", "#FF9500", "#AF52DE",
  "#FF375F", "#5AC8FA", "#FFCC00", "#5856D6",
];

export default React.memo(function DonutChart({ categories, spentBy, currency }) {
  const chart = useMemo(() => {
    let total = 0;
    const items = (categories || [])
      .map((c, i) => {
        const spent = spentBy[c.id] || 0;
        total += spent;
        return { name: c.name, spent, color: SLICE_COLORS[i % SLICE_COLORS.length] };
      })
      .filter((item) => item.spent > 0)
      .sort((a, b) => b.spent - a.spent);

    if (total === 0) return { total: 0, items: [] };

    let cumulative = 0;
    return {
      total,
      items: items.map((item) => {
        const percent = item.spent / total;
        const offset = cumulative;
        cumulative += percent;
        return { ...item, percent, offset };
      }),
    };
  }, [categories, spentBy]);

  if (chart.total === 0) {
    return (
      <section className="ios-section">
        <div className="ios-section-head">
          <span className="ios-section-title">Where it went</span>
        </div>
        <div className="ios-list">
          <div className="ios-empty">
            <span className="ios-empty-glyph">🥧</span>
            No categorised spending this month.
          </div>
        </div>
      </section>
    );
  }

  const radius = 40;
  const strokeWidth = 13;
  const circumference = 2 * Math.PI * radius;

  return (
    <section className="ios-section">
      <div className="ios-section-head">
        <span className="ios-section-title">Where it went</span>
      </div>

      <div className="ios-card">
        <div className="donut-wrap">
          <div className="donut-figure">
            <svg viewBox="0 0 100 100" className="donut-svg" role="img" aria-label="Spending by category">
              {chart.items.map((item, idx) => (
                <circle
                  key={idx}
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="transparent"
                  stroke={item.color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="butt"
                  strokeDasharray={`${item.percent * circumference} ${circumference}`}
                  strokeDashoffset={-item.offset * circumference}
                />
              ))}
            </svg>
            <div className="donut-center">
              <div className="donut-center-label">Total out</div>
              <div className="donut-center-value">
                {currency}
                {Math.round(chart.total).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="ios-list">
        {chart.items.map((item, idx) => (
          <div className="ios-row inset-sep" key={idx}>
            <div
              className="ios-row-icon"
              style={{ background: item.color, fontSize: 15 }}
            >
              {getCategoryIcon(item.name)}
            </div>
            <div className="ios-row-body">
              <div className="ios-row-title">{item.name}</div>
              <div className="ios-row-sub">{Math.round(item.percent * 100)}% of spending</div>
            </div>
            <div className="ios-row-trail">
              <span className="ios-row-value">
                {currency}
                {item.spent.toLocaleString()}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
});
