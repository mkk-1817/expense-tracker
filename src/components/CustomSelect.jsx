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
  const [menuStyle, setMenuStyle] = useState({ top: 0, left: 0, width: 200 });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const selected = options.find((o) => String(o.value) === String(value));

  const displayLabel = selected
    ? selected.label
    : value
    ? String(value)
    : placeholder || (options[0] ? options[0].label : "Select");

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = bare ? 220 : Math.max(rect.width, 180);
    let left = bare ? rect.right - width : rect.left;
    if (left + width > window.innerWidth - 12) {
      left = window.innerWidth - width - 12;
    }
    if (left < 12) left = 12;

    const actualMenuHeight = menuRef.current
      ? menuRef.current.offsetHeight
      : Math.min(options.length * 42 + 12, 240);

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;

    let top;
    let maxHeight = 260;

    if (spaceBelow >= actualMenuHeight || spaceBelow >= spaceAbove) {
      // Open downwards
      top = rect.bottom + 6;
      maxHeight = Math.max(120, spaceBelow);
    } else {
      // Open upwards directly above trigger
      top = rect.top - actualMenuHeight - 6;
      maxHeight = Math.max(120, spaceAbove);
    }

    setMenuStyle({
      top: Math.max(12, top),
      left,
      width,
      maxHeight,
    });
  };

  const toggleMenu = () => {
    setIsOpen((prev) => !prev);
  };

  useLayoutEffect(() => {
    if (isOpen) {
      updatePosition();
    }
  }, [isOpen]);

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

    const handleScrollOrResize = () => {
      setIsOpen(false);
    };

    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsOpen(false);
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
  }, [isOpen]);

  const handleSelect = (optValue) => {
    onChange(optValue);
    setIsOpen(false);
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
            style={{
              top: `${menuStyle.top}px`,
              left: `${menuStyle.left}px`,
              width: `${menuStyle.width}px`,
              maxHeight: menuStyle.maxHeight ? `${menuStyle.maxHeight}px` : undefined,
            }}
            role="listbox"
          >
            <div className="glass-select-menu-inner">
              {options.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={`glass-select-item${isSelected ? " is-selected" : ""}`}
                    onClick={() => handleSelect(opt.value)}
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
