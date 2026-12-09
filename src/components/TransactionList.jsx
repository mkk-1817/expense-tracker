import { useMemo } from "react";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CustomSelect from "./CustomSelect";
import SegmentedControl from "./SegmentedControl";
import ExpenseRow from "./ExpenseRow";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDayHeading(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date();
  const isSameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (isSameDay(date, today)) return "Today";
  if (isSameDay(date, yesterday)) return "Yesterday";
  return `${WEEKDAYS[date.getDay()]}, ${d} ${MONTHS_SHORT[m - 1]}`;
}

export default function TransactionList({
  MONTHS,
  month,
  processedExpenses,
  monthExpenses,
  money,
  searchQuery,
  setSearchQuery,
  filterType,
  setFilterType,
  filterMode,
  setFilterMode,
  filterCat,
  setFilterCat,
  sortBy,
  setSortBy,
  loading,
  visibleExpenses,
  categoryMap,
  monthShort,
  removeExpense,
  onEditExpense,
  filterCategoryOptions,
  paymentModeOptions,
  sortOptions,
  hasMore,
  onLoadMore,
}) {
  const isFiltered =
    Boolean(searchQuery) || filterCat !== "all" || filterMode !== "all" || filterType !== "all";

  // Day headers only make sense while the list is in date order.
  const groups = useMemo(() => {
    if (!sortBy.startsWith("date")) {
      return [{ date: "all", heading: null, items: visibleExpenses }];
    }
    const byDay = [];
    let current = null;
    for (const e of visibleExpenses) {
      if (!current || current.date !== e.date) {
        current = { date: e.date, heading: formatDayHeading(e.date), items: [] };
        byDay.push(current);
      }
      current.items.push(e);
    }
    return byDay;
  }, [visibleExpenses, sortBy]);

  return (
    <>
      <section className="ios-section">
        <div className="search-wrap">
          <SearchRoundedIcon style={{ fontSize: 19 }} />
          <input
            type="search"
            placeholder="Search transactions"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search transactions"
          />
        </div>

        <SegmentedControl
          value={filterType}
          onChange={setFilterType}
          ariaLabel="Filter by type"
          options={[
            { value: "all", label: "All" },
            { value: "outflow", label: "Out" },
            { value: "inflow", label: "In" },
            { value: "transfer", label: "Transfers" },
          ]}
        />

        <div className="chip-scroller" style={{ paddingBottom: 0 }}>
          <div style={{ flex: "0 0 auto", minWidth: 130 }}>
            <CustomSelect
              value={filterCat}
              onChange={setFilterCat}
              options={filterCategoryOptions}
              ariaLabel="Category"
            />
          </div>
          <div style={{ flex: "0 0 auto", minWidth: 130 }}>
            <CustomSelect
              value={filterMode}
              onChange={setFilterMode}
              options={[{ value: "all", label: "All Modes" }, ...paymentModeOptions]}
              ariaLabel="Payment method"
            />
          </div>
          <div style={{ flex: "0 0 auto", minWidth: 150 }}>
            <CustomSelect
              value={sortBy}
              onChange={setSortBy}
              options={sortOptions}
              ariaLabel="Sort by"
            />
          </div>
        </div>
      </section>

      <section className="ios-section">
        <div className="ios-section-head">
          <span className="ios-section-title">
            {isFiltered ? "Matching" : MONTHS[month]}
          </span>
          <span className="ios-section-note">
            {processedExpenses.length}
            {isFiltered ? ` of ${monthExpenses.length}` : ""} entries
          </span>
        </div>

        {loading ? (
          <div className="ios-list">
            {[0, 1, 2, 3].map((i) => (
              <div className="tx-row" key={i}>
                <div className="tx-icon skeleton" />
                <div className="tx-body">
                  <div className="skeleton" style={{ height: 14, width: "55%" }} />
                  <div className="skeleton" style={{ height: 11, width: "35%", marginTop: 7 }} />
                </div>
                <div className="skeleton" style={{ height: 15, width: 62 }} />
              </div>
            ))}
          </div>
        ) : processedExpenses.length === 0 ? (
          <div className="ios-list">
            <div className="ios-empty">
              <span className="ios-empty-glyph">{isFiltered ? "🔍" : "🧾"}</span>
              {isFiltered
                ? "No transactions match these filters."
                : `Nothing logged for ${MONTHS[month]} yet. Tap + to add your first entry.`}
            </div>
          </div>
        ) : (
          <>
            {groups.map((group) => (
              <div key={group.date}>
                {group.heading && <div className="tx-day-header">{group.heading}</div>}
                <div className="ios-list">
                  {group.items.map((e) => (
                    <ExpenseRow
                      key={e.id}
                      expense={e}
                      categoryName={categoryMap.get(e.catId) || "Unassigned"}
                      monthShort={monthShort}
                      formattedAmount={money(e.amount)}
                      onRemove={removeExpense}
                      onEdit={onEditExpense}
                    />
                  ))}
                </div>
              </div>
            ))}

            {hasMore && (
              <button className="ios-btn tinted block" onClick={onLoadMore} style={{ marginTop: 6 }}>
                Load more
              </button>
            )}

            <p className="ios-section-foot">Swipe a row left or use its action buttons to edit or delete it.</p>
          </>
        )}
      </section>
    </>
  );
}
