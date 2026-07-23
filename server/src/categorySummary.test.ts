import { describe, expect, it } from "vitest";
import { aggregateCategorySummary } from "./categorySummary";

function txn(overrides: Partial<Parameters<typeof aggregateCategorySummary>[0][number]>) {
  return { amount: 10, userCategory: null, plaidCategoryPrimary: "FOOD_AND_DRINK", ...overrides };
}

describe("aggregateCategorySummary", () => {
  it("sums amounts within the same category", () => {
    const result = aggregateCategorySummary([
      txn({ amount: 10 }),
      txn({ amount: 15.5 }),
    ]);
    expect(result).toEqual([{ category: "FOOD_AND_DRINK", total: 25.5 }]);
  });

  it("prefers userCategory over Plaid's own guess", () => {
    const result = aggregateCategorySummary([
      txn({ amount: 20, userCategory: "Groceries", plaidCategoryPrimary: "FOOD_AND_DRINK" }),
    ]);
    expect(result).toEqual([{ category: "Groceries", total: 20 }]);
  });

  it("falls back to UNCATEGORIZED when neither category is set", () => {
    const result = aggregateCategorySummary([
      txn({ amount: 5, userCategory: null, plaidCategoryPrimary: null }),
    ]);
    expect(result).toEqual([{ category: "UNCATEGORIZED", total: 5 }]);
  });

  it("excludes non-positive amounts (Plaid convention: credits are negative)", () => {
    const result = aggregateCategorySummary([
      txn({ amount: 10 }),
      txn({ amount: -50, plaidCategoryPrimary: "INCOME" }), // a refund/deposit
      txn({ amount: 0 }),
    ]);
    expect(result).toEqual([{ category: "FOOD_AND_DRINK", total: 10 }]);
  });

  it("rounds to the nearest cent", () => {
    const result = aggregateCategorySummary([
      txn({ amount: 0.1 }),
      txn({ amount: 0.2 }),
    ]);
    // floating point: 0.1 + 0.2 === 0.30000000000000004 without rounding
    expect(result).toEqual([{ category: "FOOD_AND_DRINK", total: 0.3 }]);
  });

  it("sorts categories by total descending", () => {
    const result = aggregateCategorySummary([
      txn({ amount: 5, plaidCategoryPrimary: "SMALL" }),
      txn({ amount: 50, plaidCategoryPrimary: "BIG" }),
      txn({ amount: 20, plaidCategoryPrimary: "MEDIUM" }),
    ]);
    expect(result.map((r) => r.category)).toEqual(["BIG", "MEDIUM", "SMALL"]);
  });

  it("returns an empty array for no transactions", () => {
    expect(aggregateCategorySummary([])).toEqual([]);
  });
});
