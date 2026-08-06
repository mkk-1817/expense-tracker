import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const DISMISS_DISTANCE = 100;
const DISMISS_VELOCITY = 0.6;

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
    const onKey = (e) => {
      if (e.key === "Escape" && sheetStack[sheetStack.length - 1] === token) {
        e.stopPropagation();
        requestClose();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      sheetStack.splice(sheetStack.indexOf(token), 1);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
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
              <button className="link-btn" onClick={requestClose}>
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
