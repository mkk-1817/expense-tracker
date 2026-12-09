import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";

export default React.memo(function CustomSelect({
  value,
  onChange,
  options = [],
  placeholder,
  ariaLabel,
  bare = false,
  icon: IconComponent,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [menuStyle, setMenuStyle] = useState({ top: 0, left: 0, width: 200 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const selectedIdx = options.findIndex((o) => String(o.value) === String(value));
  const selected = selectedIdx >= 0 ? options[selectedIdx] : null;

  const displayLabel = selected
    ? selected.label
    : value
    ? String(value)
    : placeholder || (options[0] ? options[0].label : "Select");

  const toggleMenu = () => {
    setIsOpen((prev) => {
      if (!prev) setHighlightedIdx(selectedIdx >= 0 ? selectedIdx : 0);
      return !prev;
    });
  };

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = bare ? 220 : Math.max(rect.width, 180);
    let left = bare ? rect.right - width : rect.left;
    if (left + width > window.innerWidth - 12) {
      left = window.innerWidth - width - 12;
    }
    if (left < 12) left = 12;

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpwards = spaceBelow < 160 && spaceAbove > spaceBelow;

    if (openUpwards) {
      setMenuStyle({
        position: "fixed",
        bottom: `${window.innerHeight - rect.top + 6}px`,
        top: undefined,
        left: `${left}px`,
        width: `${width}px`,
        maxHeight: `${Math.max(100, Math.min(spaceAbove, 280))}px`,
      });
    } else {
      setMenuStyle({
        position: "fixed",
        top: `${rect.bottom + 6}px`,
        bottom: undefined,
        left: `${left}px`,
        width: `${width}px`,
        maxHeight: `${Math.max(100, Math.min(spaceBelow, 280))}px`,
      });
    }
  }, [isOpen, bare]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target) &&
        menuRef.current &&
        !menuRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = (e) => {
      if (e && e.target && menuRef.current && (menuRef.current === e.target || menuRef.current.contains(e.target))) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIdx((prev) => (options.length ? (prev + 1) % options.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIdx((prev) => (options.length ? (prev - 1 + options.length) % options.length : 0));
      } else if (e.key === "Home") {
        e.preventDefault();
        setHighlightedIdx(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setHighlightedIdx(Math.max(0, options.length - 1));
      } else if (e.key === "Enter" || e.key === " ") {
        if (options[highlightedIdx]) {
          e.preventDefault();
          onChange(options[highlightedIdx].value);
          setIsOpen(false);
          triggerRef.current?.focus();
        }
      }
    };

    document.addEventListener("pointerdown", handleClickOutside);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handleClickOutside);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, options, highlightedIdx, onChange]);

  const handleSelect = (optValue) => {
    onChange(optValue);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className={`glass-select-wrap${bare ? " bare" : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className={`glass-select-trigger${isOpen ? " is-open" : ""}`}
        onClick={toggleMenu}
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        {IconComponent && (
          <span className="glass-select-icon">
            <IconComponent style={{ fontSize: 18 }} />
          </span>
        )}
        <span className="glass-select-value">{displayLabel}</span>
        <span className={`glass-select-caret${isOpen ? " is-active" : ""}`}>
          <KeyboardArrowDownRoundedIcon style={{ fontSize: 18 }} />
        </span>
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            className="glass-select-portal-menu"
            style={menuStyle}
            role="listbox"
          >
            <div className="glass-select-menu-inner">
              {options.map((opt, idx) => {
                const isSelected = String(opt.value) === String(value);
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={`glass-select-item${isSelected ? " is-selected" : ""}${isHighlighted ? " is-highlighted" : ""}`}
                    onClick={() => handleSelect(opt.value)}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <span className="glass-select-item-label">{opt.label}</span>
                    {isSelected && (
                      <span className="glass-select-check">
                        <CheckRoundedIcon style={{ fontSize: 16 }} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
});
