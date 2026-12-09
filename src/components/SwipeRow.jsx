import { useEffect, useRef, useState } from "react";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import DeleteRoundedIcon from "@mui/icons-material/DeleteRounded";

const ACTION_WIDTH = 76;

export default function SwipeRow({ onEdit, onDelete, children }) {
  const [offset, setOffset] = useState(0);
  const [animating, setAnimating] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const drag = useRef(null);
  const rowRef = useRef(null);
  const openWidth = (onEdit ? ACTION_WIDTH : 0) + (onDelete ? ACTION_WIDTH : 0);

  useEffect(() => {
    if (offset === 0) return;
    const closeOnOutside = (e) => {
      if (rowRef.current && !rowRef.current.contains(e.target)) setOffset(0);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, [offset]);

  const handlePointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { startX: e.clientX, startY: e.clientY, base: offset, axis: null };
  };

  const handlePointerMove = (e) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.startX;
    const dy = e.clientY - drag.current.startY;

    if (!drag.current.axis) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      drag.current.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (drag.current.axis === "x") e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (drag.current.axis !== "x") return;

    setAnimating(false);
    const next = Math.min(0, drag.current.base + dx);
    setOffset(next < -openWidth ? -openWidth + (next + openWidth) / 4 : next);
  };

  const handlePointerUp = () => {
    if (!drag.current) return;
    const wasDragging = drag.current.axis === "x";
    drag.current = null;
    if (!wasDragging) return;
    setAnimating(true);
    setOffset((current) => (current < -openWidth / 2 ? -openWidth : 0));
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowLeft" || (e.key === "Enter" && e.target === e.currentTarget)) {
      e.preventDefault();
      setAnimating(true);
      setOffset((current) => (current < 0 && e.key === "Enter" ? 0 : -openWidth));
    } else if (e.key === "ArrowRight" || e.key === "Escape") {
      if (offset !== 0) {
        e.preventDefault();
        setAnimating(true);
        setOffset(0);
      }
    }
  };

  const runAction = (action, isDeleteAction = false) => {
    setAnimating(true);
    setOffset(0);
    if (isDeleteAction) {
      setIsDeleting(true);
      setTimeout(() => {
        action();
      }, 150);
    } else {
      action();
    }
  };

  const isOpen = offset < 0;

  return (
    <div
      ref={rowRef}
      className={`swipe${isDeleting ? " is-deleting" : ""}${isOpen ? " is-open" : ""}`}
      onKeyDown={handleKeyDown}
    >
      <div className="swipe-actions" aria-hidden={!isOpen}>
        {onEdit && (
          <button
            type="button"
            className="swipe-action edit"
            tabIndex={isOpen ? 0 : -1}
            onClick={() => runAction(onEdit, false)}
          >
            <EditRoundedIcon style={{ fontSize: 20 }} />
            Edit
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            className="swipe-action delete"
            tabIndex={isOpen ? 0 : -1}
            onClick={() => runAction(onDelete, true)}
          >
            <DeleteRoundedIcon style={{ fontSize: 20 }} />
            Delete
          </button>
        )}
      </div>

      <div
        className={`swipe-content${animating ? " is-animating" : ""}`}
        style={{ transform: `translateX(${offset}px)` }}
        tabIndex={0}
        role="group"
        aria-label="Transaction item. Press Enter or Left Arrow to reveal Edit and Delete actions."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {children}
      </div>
    </div>
  );
}
