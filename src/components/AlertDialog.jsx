import { useEffect, useRef } from "react";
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
  const cancelBtnRef = useRef(null);
  const confirmBtnRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const previousActive = document.activeElement;
    cancelBtnRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      } else if (e.key === "Tab") {
        if (e.shiftKey && document.activeElement === cancelBtnRef.current) {
          e.preventDefault();
          confirmBtnRef.current?.focus();
        } else if (!e.shiftKey && document.activeElement === confirmBtnRef.current) {
          e.preventDefault();
          cancelBtnRef.current?.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previousActive && typeof previousActive.focus === "function") {
        previousActive.focus();
      }
    };
  }, [isOpen, onCancel]);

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
          <button ref={cancelBtnRef} type="button" className="alert-btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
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
