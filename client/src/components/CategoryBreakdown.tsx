import "./CategoryBreakdown.css";
import type { CategoryBreakdown as CategoryBreakdownData } from "../api";
import { colorVarFor, foldCategories, labelFor } from "./categoryBreakdown.utils";

export function CategoryBreakdown({ data }: { data: CategoryBreakdownData | null }) {
  if (!data || data.breakdown.length === 0) {
    return (
      <div className="viz-root">
        <p className="viz-title">Spend by category — {data?.month ?? ""}</p>
        <p className="viz-empty">No transactions yet. Link an account and sync to see data.</p>
      </div>
    );
  }

  const rows = foldCategories(data.breakdown);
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
