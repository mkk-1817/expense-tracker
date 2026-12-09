import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const DISMISS_DISTANCE = 100;
const DISMISS_VELOCITY = 0.6;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/* Only the frontmost sheet should react to Escape, so a picker opened on top
   of the compose sheet dismisses itself without taking the sheet with it. */
const sheetStack = [];

export default function BottomSheet({
  isOpen,
  onClose,
  title,
  leadingAction,
  trailingAction,
  zIndex,
  children,
}) {
  const [closing, setClosing] = useState(false);
  const sheetRef = useRef(null);
  const drag = useRef(null);

  const requestClose = useCallback(() => {
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 240);
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const token = {};
    sheetStack.push(token);
    const previousActive = document.activeElement;

    const focusTimer = window.setTimeout(() => {
      if (!sheetRef.current) return;
      const firstInput = sheetRef.current.querySelector("input:not([disabled])");
      const firstFocusable = firstInput || sheetRef.current.querySelector(FOCUSABLE_SELECTOR);
      if (firstFocusable && typeof firstFocusable.focus === "function") {
        firstFocusable.focus();
      }
    }, 20);

    const onKey = (e) => {
      if (sheetStack[sheetStack.length - 1] !== token) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        requestClose();
        return;
      }
      if (e.key === "Tab" && sheetRef.current) {
        const focusables = Array.from(sheetRef.current.querySelectorAll(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(focusTimer);
      const idx = sheetStack.indexOf(token);
      if (idx !== -1) sheetStack.splice(idx, 1);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      if (previousActive && typeof previousActive.focus === "function") {
        previousActive.focus();
      }
    };
  }, [isOpen, requestClose]);

  const handlePointerDown = (e) => {
    drag.current = { startY: e.clientY, startTime: Date.now(), offset: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!drag.current) return;
    const offset = Math.max(0, e.clientY - drag.current.startY);
    drag.current.offset = offset;
    if (sheetRef.current) {
      sheetRef.current.style.transition = "none";
      sheetRef.current.style.transform = `translateY(${offset}px)`;
    }
  };

  const handlePointerUp = () => {
    if (!drag.current) return;
    const { offset, startTime } = drag.current;
    const velocity = offset / Math.max(Date.now() - startTime, 1);
    drag.current = null;

    if (offset > DISMISS_DISTANCE || velocity > DISMISS_VELOCITY) {
      requestClose();
      return;
    }
    if (sheetRef.current) {
      sheetRef.current.style.transition = "transform 0.34s cubic-bezier(0.32,0.72,0,1)";
      sheetRef.current.style.transform = "translateY(0)";
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className={`sheet-backdrop${closing ? " is-closing" : ""}`}
      onClick={requestClose}
      role="presentation"
      style={zIndex ? { zIndex } : undefined}
    >
      <div
        ref={sheetRef}
        className={`sheet${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="sheet-drag-area"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <div className="sheet-grabber" />
          <div className="sheet-header">
            {leadingAction || (
              <button type="button" className="link-btn" onClick={requestClose}>
                Cancel
              </button>
            )}
            <div className="sheet-title">{title}</div>
            {trailingAction || <span style={{ minWidth: 68 }} />}
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}
