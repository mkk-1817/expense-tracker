import React from "react";

export function OverviewSkeleton() {
  return (
    <div className="ios-section" style={{ gap: 20 }}>
      {/* Hero card skeleton */}
      <div className="ios-card balance-card">
        <div className="skeleton" style={{ height: 14, width: 110 }} />
        <div className="skeleton" style={{ height: 42, width: 190, marginTop: 10, borderRadius: 10 }} />
        <div className="skeleton" style={{ height: 26, width: 130, marginTop: 12, borderRadius: 999 }} />
        <div className="stat-pair" style={{ marginTop: 16 }}>
          <div className="stat-tile">
            <div className="skeleton" style={{ height: 12, width: 65 }} />
            <div className="skeleton" style={{ height: 22, width: 90, marginTop: 6 }} />
          </div>
          <div className="stat-tile">
            <div className="skeleton" style={{ height: 12, width: 65 }} />
            <div className="skeleton" style={{ height: 22, width: 90, marginTop: 6 }} />
          </div>
        </div>
      </div>

      {/* Cashflow bar chart skeleton */}
      <div className="ios-card">
        <div className="ios-section-head" style={{ padding: 0, marginBottom: 12 }}>
          <div className="skeleton" style={{ height: 14, width: 120 }} />
        </div>
        <div className="bar-chart-body" style={{ height: 90, gap: 8 }}>
          {[40, 75, 50, 90, 60, 30, 80, 45, 65, 85, 40, 70].map((h, i) => (
            <div key={i} className="skeleton" style={{ height: `${h}%`, flex: 1, borderRadius: 4 }} />
          ))}
        </div>
      </div>

      {/* Donut chart skeleton */}
      <div className="ios-card">
        <div className="ios-section-head" style={{ padding: 0, marginBottom: 16 }}>
          <div className="skeleton" style={{ height: 14, width: 140 }} />
        </div>
        <div style={{ display: "flex", justifyContent: "center", padding: "12px 0" }}>
          <div className="skeleton" style={{ width: 150, height: 150, borderRadius: "50%" }} />
        </div>
      </div>
    </div>
  );
}

export function BudgetsSkeleton() {
  return (
    <section className="ios-section">
      <div className="ios-section-head">
        <div className="skeleton" style={{ height: 14, width: 130 }} />
      </div>
      <div className="ios-list">
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="budget-row" key={i}>
            <div className="budget-head">
              <div className="skeleton" style={{ height: 16, width: 120 }} />
              <div className="skeleton" style={{ height: 14, width: 80 }} />
            </div>
            <div className="skeleton" style={{ height: 8, width: "100%", borderRadius: 999, marginTop: 6 }} />
          </div>
        ))}
      </div>
    </section>
  );
}

export function AccountsSkeleton() {
  return (
    <section className="ios-section" style={{ gap: 20 }}>
      <div className="ios-list">
        {[0, 1, 2].map((i) => (
          <div className="ios-row inset-sep" key={i}>
            <div className="skeleton" style={{ width: 30, height: 30, borderRadius: 8 }} />
            <div className="ios-row-body">
              <div className="skeleton" style={{ height: 16, width: 140 }} />
              <div className="skeleton" style={{ height: 12, width: 80, marginTop: 6 }} />
            </div>
            <div className="skeleton" style={{ height: 18, width: 75 }} />
          </div>
        ))}
      </div>

      <div className="ios-list">
        {[0, 1].map((i) => (
          <div className="ios-row inset-sep" key={i}>
            <div className="skeleton" style={{ width: 30, height: 30, borderRadius: 8 }} />
            <div className="ios-row-body">
              <div className="skeleton" style={{ height: 16, width: 110 }} />
              <div className="skeleton" style={{ height: 12, width: 90, marginTop: 6 }} />
            </div>
            <div className="skeleton" style={{ height: 18, width: 60 }} />
          </div>
        ))}
      </div>
    </section>
  );
}
