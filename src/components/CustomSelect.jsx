import React, { useEffect, useMemo, useRef, useState } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import UnfoldMoreRoundedIcon from "@mui/icons-material/UnfoldMoreRounded";
import BottomSheet from "./BottomSheet";

/* Phones and narrow windows get a native-feeling action sheet; roomy pointer
   setups keep the inline popover. */
const shouldUseSheetPicker = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(pointer: coarse), (max-width: 620px)").matches;

export default React.memo(function CustomSelect({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
  bare = false,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const list = useMemo(() => options || [], [options]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const selected = useMemo(
    () => list.find((o) => String(o.value) === String(value)),
    [list, value]
  );

  const pick = (next) => {
    onChange(next);
    setOpen(false);
  };

  const optionList = list.map((opt) => {
    const isSelected = String(opt.value) === String(value);
    return (
      <button
        key={opt.value}
        type="button"
        className={`picker-option${isSelected ? " is-selected" : ""}`}
        onClick={() => pick(opt.value)}
      >
        <span>{opt.label}</span>
        {isSelected && <CheckRoundedIcon style={{ fontSize: 19 }} />}
      </button>
    );
  });

  return (
    <div className={`select-wrap${bare ? " bare" : ""}`} ref={containerRef}>
      <button
        type="button"
        className="select-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="select-value">
          {selected ? selected.label : placeholder || "Select"}
        </span>
        <span className="select-caret">
          <UnfoldMoreRoundedIcon style={{ fontSize: 17 }} />
        </span>
      </button>

      {open && shouldUseSheetPicker() && (
        <BottomSheet
          isOpen
          onClose={() => setOpen(false)}
          title={ariaLabel || "Select"}
          zIndex={250}
        >
          <div className="ios-list">{optionList}</div>
        </BottomSheet>
      )}

      {open && !shouldUseSheetPicker() && (
        <div className="select-popover" role="listbox">
          {optionList}
        </div>
      )}
    </div>
  );
});
