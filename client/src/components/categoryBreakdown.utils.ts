import type { CategoryBreakdown as CategoryBreakdownData } from "../api";

// Fixed hue-assignment order (not cycled): the first 8 known Plaid primary
// categories each get their own stable slot; anything else folds into "Other".
export const CATEGORY_SLOTS: Record<string, number> = {
  FOOD_AND_DRINK: 1,
  GENERAL_MERCHANDISE: 2,
  TRANSPORTATION: 3,
  RENT_AND_UTILITIES: 4,
  ENTERTAINMENT: 5,
  MEDICAL: 6,
  PERSONAL_CARE: 7,
  TRAVEL: 8,
};

export function labelFor(category: string): string {
  if (category === "UNCATEGORIZED") return "Uncategorized";
  if (category === "OTHER") return "Other";
  return category
    .toLowerCase()
    .split("_")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

export function colorVarFor(category: string): string {
  const slot = CATEGORY_SLOTS[category];
  return slot ? `var(--series-${slot})` : "var(--series-other)";
}

export interface FoldedRow {
  category: string;
  total: number;
}

// Categories beyond the 8 stable slots fold into a single "Other" row, sorted
// by total descending so the biggest bars render first.
export function foldCategories(breakdown: CategoryBreakdownData["breakdown"]): FoldedRow[] {
  const folded = new Map<string, number>();
  for (const { category, total } of breakdown) {
    const key = category in CATEGORY_SLOTS || category === "UNCATEGORIZED" ? category : "OTHER";
    folded.set(key, (folded.get(key) ?? 0) + total);
  }
  return [...folded.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);
}
