export default function SegmentedControl({ value, onChange, options, ariaLabel }) {
  const index = Math.max(
    options.findIndex((o) => String(o.value) === String(value)),
    0
  );
  const width = 100 / options.length;

  return (
    <div
      className="seg"
      role="radiogroup"
      aria-label={ariaLabel}
      style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}
    >
      <span
        className="seg-thumb"
        style={{
          width: `calc(${width}% - 4px)`,
          left: 2,
          transform: `translateX(calc(${index} * (100% + 4px)))`,
        }}
      />
      {options.map((opt) => {
        const isActive = String(opt.value) === String(value);
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            className={`seg-btn${isActive ? " is-active" : ""}`}
            style={isActive && opt.activeColor ? { color: opt.activeColor } : undefined}
            onClick={() => onChange(opt.value)}
          >
            {opt.icon}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
