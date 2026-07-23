export interface CategorizableTransaction {
  amount: number;
  userCategory: string | null;
  plaidCategoryPrimary: string | null;
}

export interface CategoryTotal {
  category: string;
  total: number;
}

// Groups spend by category, preferring a user override over Plaid's own
// guess. Only counts money out (Plaid convention: positive amount = debit),
// and rounds to cents since floating-point sums can drift.
export function aggregateCategorySummary(transactions: CategorizableTransaction[]): CategoryTotal[] {
  const totals = new Map<string, number>();
  for (const t of transactions) {
    if (t.amount <= 0) continue;
    const category = t.userCategory ?? t.plaidCategoryPrimary ?? "UNCATEGORIZED";
    totals.set(category, (totals.get(category) ?? 0) + t.amount);
  }

  return [...totals.entries()]
    .map(([category, total]) => ({ category, total: Math.round(total * 100) / 100 }))
    .sort((a, b) => b.total - a.total);
}
