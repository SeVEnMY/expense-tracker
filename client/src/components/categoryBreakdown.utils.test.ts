import { describe, expect, it } from "vitest";
import { colorVarFor, foldCategories, labelFor } from "./categoryBreakdown.utils";

describe("labelFor", () => {
  it("title-cases a Plaid category name", () => {
    expect(labelFor("FOOD_AND_DRINK")).toBe("Food And Drink");
    expect(labelFor("GENERAL_MERCHANDISE")).toBe("General Merchandise");
  });

  it("special-cases UNCATEGORIZED and OTHER", () => {
    expect(labelFor("UNCATEGORIZED")).toBe("Uncategorized");
    expect(labelFor("OTHER")).toBe("Other");
  });
});

describe("colorVarFor", () => {
  it("assigns a fixed slot to each of the 8 known categories", () => {
    expect(colorVarFor("FOOD_AND_DRINK")).toBe("var(--series-1)");
    expect(colorVarFor("TRAVEL")).toBe("var(--series-8)");
  });

  it("falls back to the neutral 'other' color for unknown categories", () => {
    expect(colorVarFor("SOME_NEW_PLAID_CATEGORY")).toBe("var(--series-other)");
    expect(colorVarFor("UNCATEGORIZED")).toBe("var(--series-other)");
  });
});

describe("foldCategories", () => {
  it("keeps the 8 known categories as their own rows", () => {
    const rows = foldCategories([
      { category: "FOOD_AND_DRINK", total: 50 },
      { category: "TRAVEL", total: 30 },
    ]);
    expect(rows).toEqual([
      { category: "FOOD_AND_DRINK", total: 50 },
      { category: "TRAVEL", total: 30 },
    ]);
  });

  it("keeps UNCATEGORIZED as its own row rather than folding it into Other", () => {
    const rows = foldCategories([{ category: "UNCATEGORIZED", total: 10 }]);
    expect(rows).toEqual([{ category: "UNCATEGORIZED", total: 10 }]);
  });

  it("folds categories outside the 8 stable slots into a single Other row", () => {
    const rows = foldCategories([
      { category: "LOAN_PAYMENTS", total: 40 },
      { category: "GOVERNMENT_AND_NON_PROFIT", total: 10 },
    ]);
    expect(rows).toEqual([{ category: "OTHER", total: 50 }]);
  });

  it("sorts rows by total descending after folding", () => {
    const rows = foldCategories([
      { category: "TRAVEL", total: 5 },
      { category: "FOOD_AND_DRINK", total: 100 },
      { category: "MEDICAL", total: 20 },
    ]);
    expect(rows.map((r) => r.category)).toEqual(["FOOD_AND_DRINK", "MEDICAL", "TRAVEL"]);
  });

  it("returns an empty array for an empty breakdown", () => {
    expect(foldCategories([])).toEqual([]);
  });
});
