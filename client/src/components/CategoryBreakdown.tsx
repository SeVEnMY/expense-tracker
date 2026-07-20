import "./CategoryBreakdown.css";
import type { CategoryBreakdown as CategoryBreakdownData } from "../api";

// Fixed hue-assignment order (not cycled): the first 8 known Plaid primary
// categories each get their own stable slot; anything else folds into "Other".
const CATEGORY_SLOTS: Record<string, number> = {
  FOOD_AND_DRINK: 1,
  GENERAL_MERCHANDISE: 2,
  TRANSPORTATION: 3,
  RENT_AND_UTILITIES: 4,
  ENTERTAINMENT: 5,
  MEDICAL: 6,
  PERSONAL_CARE: 7,
  TRAVEL: 8,
};

function labelFor(category: string): string {
  if (category === "UNCATEGORIZED") return "Uncategorized";
  if (category === "OTHER") return "Other";
  return category
    .toLowerCase()
    .split("_")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

function colorVarFor(category: string): string {
  const slot = CATEGORY_SLOTS[category];
  return slot ? `var(--series-${slot})` : "var(--series-other)";
}

export function CategoryBreakdown({ data }: { data: CategoryBreakdownData | null }) {
  if (!data || data.breakdown.length === 0) {
    return (
      <div className="viz-root">
        <p className="viz-title">Spend by category — {data?.month ?? ""}</p>
        <p className="viz-empty">No transactions yet. Link an account and sync to see data.</p>
      </div>
    );
  }

  // Categories beyond the 8 stable slots fold into a single "Other" row.
  const folded = new Map<string, number>();
  for (const { category, total } of data.breakdown) {
    const key = category in CATEGORY_SLOTS || category === "UNCATEGORIZED" ? category : "OTHER";
    folded.set(key, (folded.get(key) ?? 0) + total);
  }
  const rows = [...folded.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);

  const max = Math.max(...rows.map((r) => r.total));

  return (
    <div className="viz-root">
      <p className="viz-title">Spend by category — {data.month}</p>
      {rows.map((row) => (
        <div className="viz-row" key={row.category}>
          <span className="viz-label">{labelFor(row.category)}</span>
          <span className="viz-track" title={`${labelFor(row.category)}: $${row.total.toFixed(2)}`}>
            <span
              className="viz-bar"
              style={{
                width: `${(row.total / max) * 100}%`,
                background: colorVarFor(row.category),
              }}
            />
          </span>
          <span className="viz-amount">${row.total.toFixed(2)}</span>
        </div>
      ))}
    </div>
  );
}
