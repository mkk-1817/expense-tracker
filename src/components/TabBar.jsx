import { TABS } from "../constants/tabs";

export default function TabBar({ active, onChange }) {
  return (
    <nav className="ios-tabbar" aria-label="Main sections">
      <div className="ios-tabbar-inner">
        {TABS.map(({ id, label, Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              className={`ios-tab${isActive ? " is-active" : ""}`}
              onClick={() => onChange(id)}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon style={{ fontSize: 25 }} />
              <span className="ios-tab-label">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
