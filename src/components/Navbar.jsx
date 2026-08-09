import { useEffect, useState } from "react";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function Navbar({
  title,
  subtitle,
  year,
  month,
  setYear,
  setMonth,
  theme,
  toggleTheme,
  onRefresh,
  showMonthStrip = true,
}) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const shiftMonth = (delta) => {
    const next = new Date(year, month + delta, 1);
    setYear(next.getFullYear());
    setMonth(next.getMonth());
  };

  const goToday = () => {
    const now = new Date();
    setYear(now.getFullYear());
    setMonth(now.getMonth());
  };

  const handleRefresh = () => {
    if (onRefresh) onRefresh();
  };

  const now = new Date();
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();

  return (
    <header className={`ios-nav${scrolled ? " is-scrolled" : ""}`}>
      <div className="ios-nav-inner">
        <div className="ios-nav-row">
          <div className="ios-nav-brand">
            <img src="/logo.png" alt="" />
            {title}
          </div>
          <div className="ios-nav-actions">
            <button
              className="ios-nav-btn"
              onClick={handleRefresh}
              aria-label="Refresh page"
              title="Refresh page"
            >
              <RefreshRoundedIcon style={{ fontSize: 20 }} />
            </button>
            <button
              className="ios-nav-btn"
              onClick={toggleTheme}
              aria-label={theme === "light" ? "Switch to dark appearance" : "Switch to light appearance"}
              title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            >
              {theme === "light" ? (
                <DarkModeRoundedIcon style={{ fontSize: 20 }} />
              ) : (
                <LightModeRoundedIcon style={{ fontSize: 20 }} />
              )}
            </button>
          </div>
        </div>

        <h1 className="ios-large-title">{title}</h1>
        {subtitle && <p className="ios-nav-sub">{subtitle}</p>}

        {showMonthStrip && (
          <div className="month-strip">
            <div className="month-stepper">
              <button onClick={() => shiftMonth(-1)} aria-label="Previous month">
                <ChevronLeftRoundedIcon style={{ fontSize: 24 }} />
              </button>
              <div className="month-label num">
                {MONTHS[month]} {year}
              </div>
              <button onClick={() => shiftMonth(1)} aria-label="Next month">
                <ChevronRightRoundedIcon style={{ fontSize: 24 }} />
              </button>
            </div>
            {!isCurrentMonth && (
              <button className="today-btn" onClick={goToday}>
                Today
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
