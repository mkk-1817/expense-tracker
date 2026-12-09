import React, { useState, useMemo } from "react";

export default React.memo(function CashflowBarChart({
  expenses,
  month,
  year,
  currency,
}) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const dailyData = useMemo(() => {
    const days = Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      inflow: 0,
      outflow: 0,
    }));
    for (const e of expenses) {
      if (!e?.date || e.date.length < 10) continue;
      const d = parseInt(e.date.slice(8, 10), 10);
      if (d >= 1 && d <= daysInMonth) {
        if (e.type === "inflow") days[d - 1].inflow += e.amount;
        else if (e.type === "outflow") days[d - 1].outflow += e.amount;
      }
    }
    const maxVal = Math.max(...days.map((d) => Math.max(d.inflow, d.outflow)), 100);
    return { days, maxVal };
  }, [expenses, daysInMonth]);

  const [activeDay, setActiveDay] = useState(null);

  const selected = activeDay ? dailyData.days[activeDay - 1] : null;

  return (
    <section className="ios-section">
      <div className="ios-section-head">
        <span className="ios-section-title">Daily activity</span>
        <span className="ios-section-note">
          <span style={{ color: "var(--tint)" }}>●</span> In{" "}
          <span style={{ color: "var(--red)" }}>●</span> Out
        </span>
      </div>

      <div className="ios-card">
        <div className="bar-chart-body">
          {dailyData.days.map((d) => (
            <button
              key={d.day}
              type="button"
              className={`bar-group${activeDay === d.day ? " is-active" : ""}`}
              onClick={() => setActiveDay((prev) => (prev === d.day ? null : d.day))}
              aria-label={`Day ${d.day}: in ${currency}${d.inflow.toLocaleString()}, out ${currency}${d.outflow.toLocaleString()}`}
            >
              <div className="bar-track">
                {d.inflow > 0 && (
                  <div
                    className="bar-fill inflow"
                    style={{ height: `${Math.max((d.inflow / dailyData.maxVal) * 100, 8)}%` }}
                  />
                )}
                {d.outflow > 0 && (
                  <div
                    className="bar-fill outflow"
                    style={{ height: `${Math.max((d.outflow / dailyData.maxVal) * 100, 8)}%` }}
                  />
                )}
              </div>
            </button>
          ))}
        </div>

        <div className="bar-axis">
          <span>1</span>
          <span>{Math.round(daysInMonth / 2)}</span>
          <span>{daysInMonth}</span>
        </div>

        <div className="bar-readout">
          {selected ? (
            <>
              <span style={{ color: "var(--label)", fontWeight: 600 }}>Day {selected.day}</span>
              <span className="pos">
                +{currency}
                {selected.inflow.toLocaleString()}
              </span>
              <span className="neg">
                −{currency}
                {selected.outflow.toLocaleString()}
              </span>
            </>
          ) : (
            <span>Tap a bar to see that day's totals.</span>
          )}
        </div>
      </div>
    </section>
  );
});
