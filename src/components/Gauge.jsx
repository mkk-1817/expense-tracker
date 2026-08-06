import React from "react";

export default React.memo(function Gauge({ spent, budget, pace, tall }) {
  const ratio = budget > 0 ? spent / budget : 0;
  const over = ratio > 1;
  const fill = Math.min(ratio, 1) * 100;
  return (
    <div className={"gauge" + (tall ? " gauge-tall" : "")}>
      <div className="gauge-track" />
      <div
        className={"gauge-fill" + (over ? " is-over" : "")}
        style={{ width: `${budget > 0 ? fill : 0}%` }}
      />
      {pace != null && budget > 0 && (
        <div className="gauge-pace" style={{ left: `${pace * 100}%` }} />
      )}
    </div>
  );
});
