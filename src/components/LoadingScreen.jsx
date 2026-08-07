import React from "react";

export default function LoadingScreen({ message = "Loading your ledger…" }) {
  return (
    <div className="ios-loading-screen">
      <div className="ios-loading-card">
        <div className="ios-loading-logo-wrap">
          <img src="/logo.png" alt="Ledgerly" className="ios-loading-logo" />
          <div className="ios-loading-pulse" />
        </div>
        <div className="ios-loading-spinner" />
        <h2 className="ios-loading-title">Ledgerly</h2>
        <p className="ios-loading-text">{message}</p>
      </div>
    </div>
  );
}
