import { createPortal } from "react-dom";

export default function AlertDialog({
  isOpen,
  title,
  message,
  confirmLabel = "OK",
  cancelLabel = "Cancel",
  destructive,
  onConfirm,
  onCancel,
}) {
  if (!isOpen) return null;

  return createPortal(
    <div className="alert-backdrop" onClick={onCancel} role="presentation">
      <div
        className="alert-card"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="alert-body">
          <div className="alert-title">{title}</div>
          {message && <div className="alert-text">{message}</div>}
        </div>
        <div className="alert-actions">
          <button className="alert-btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            className={`alert-btn bold${destructive ? " destructive" : ""}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
