import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Account, PlaidItem } from "@prisma/client";

const transactionsSync = vi.fn();
vi.mock("./plaidClient", () => ({
  plaidClient: { transactionsSync: (...args: unknown[]) => transactionsSync(...args) },
}));

const transactionUpsert = vi.fn();
const transactionDelete = vi.fn().mockResolvedValue(undefined);
const plaidItemUpdate = vi.fn();
const plaidItemFindMany = vi.fn();
vi.mock("./db", () => ({
  prisma: {
    transaction: {
      upsert: (...args: unknown[]) => transactionUpsert(...args),
      delete: (...args: unknown[]) => transactionDelete(...args),
    },
    plaidItem: {
      update: (...args: unknown[]) => plaidItemUpdate(...args),
      findMany: (...args: unknown[]) => plaidItemFindMany(...args),
    },
  },
}));

vi.mock("./crypto", () => ({
  decrypt: (ciphertext: string) => `decrypted:${ciphertext}`,
}));

// vi.mock calls above are hoisted above this import by vitest's transform.
import { syncAllItems, syncPlaidItem } from "./plaidSync";

function makeItem(overrides: Partial<PlaidItem> = {}): PlaidItem & { accounts: Account[] } {
  return {
    id: "item-1",
    plaidItemId: "plaid-item-1",
    accessToken: "enc-token",
    institutionName: "Test Bank",
    syncCursor: null,
    createdAt: new Date(),
    ...overrides,
    accounts: [
      { id: "local-acc-1", plaidAccountId: "acc1", plaidItemId: "item-1", name: "Checking", mask: "1234", type: "depository", subtype: "checking", createdAt: new Date() },
    ],
  } as PlaidItem & { accounts: Account[] };
}

function txn(overrides: Record<string, unknown>) {
  return {
    transaction_id: "tx",
    account_id: "acc1",
    amount: 10,
    iso_currency_code: "USD",
    date: "2026-07-01",
    merchant_name: "Merchant",
    name: "Merchant Inc",
    personal_finance_category: { primary: "FOOD_AND_DRINK", detailed: "FOOD_AND_DRINK_COFFEE" },
    pending: false,
    ...overrides,
  };
}

beforeEach(() => {
  transactionsSync.mockReset();
  transactionUpsert.mockReset().mockResolvedValue(undefined);
  transactionDelete.mockReset().mockResolvedValue(undefined);
  plaidItemUpdate.mockReset().mockResolvedValue(undefined);
  plaidItemFindMany.mockReset();
});

describe("syncPlaidItem", () => {
  it("paginates with the stored cursor, upserts known-account transactions, skips unknown accounts, deletes removed, and persists the final cursor", async () => {
    transactionsSync
      .mockResolvedValueOnce({
        data: {
          added: [txn({ transaction_id: "tx1" }), txn({ transaction_id: "tx3", account_id: "unknown-acc" })],
          modified: [],
          removed: [],
          next_cursor: "cursor1",
          has_more: true,
        },
      })
      .mockResolvedValueOnce({
        data: {
          added: [],
          modified: [txn({ transaction_id: "tx2" })],
          removed: [{ transaction_id: "tx-removed" }],
          next_cursor: "cursor2",
          has_more: false,
        },
      });

    const item = makeItem({ syncCursor: null });
    const result = await syncPlaidItem(item);

    expect(result).toEqual({ added: 2, modified: 1, removed: 1 });

    expect(transactionsSync).toHaveBeenCalledTimes(2);
    expect(transactionsSync.mock.calls[0][0]).toMatchObject({
      access_token: "decrypted:enc-token",
      cursor: undefined,
    });
    expect(transactionsSync.mock.calls[1][0]).toMatchObject({ cursor: "cursor1" });

    // tx1 and tx2 upserted; tx3 skipped because its account isn't linked
    expect(transactionUpsert).toHaveBeenCalledTimes(2);
    const upsertedIds = transactionUpsert.mock.calls.map((c) => c[0].where.plaidTransactionId);
    expect(upsertedIds).toEqual(["tx1", "tx2"]);

    expect(transactionDelete).toHaveBeenCalledTimes(1);
    expect(transactionDelete).toHaveBeenCalledWith({
      where: { plaidTransactionId: "tx-removed" },
    });

    expect(plaidItemUpdate).toHaveBeenCalledTimes(1);
    expect(plaidItemUpdate).toHaveBeenCalledWith({
      where: { id: "item-1" },
      data: { syncCursor: "cursor2" },
    });
  });

  it("passes the item's stored cursor on the first call", async () => {
    transactionsSync.mockResolvedValueOnce({
      data: { added: [], modified: [], removed: [], next_cursor: "next", has_more: false },
    });

    const item = makeItem({ syncCursor: "existing-cursor" });
    await syncPlaidItem(item);

    expect(transactionsSync.mock.calls[0][0]).toMatchObject({ cursor: "existing-cursor" });
  });

  it("tolerates deleting a transaction that no longer exists locally", async () => {
    transactionDelete.mockRejectedValueOnce(new Error("not found"));
    transactionsSync.mockResolvedValueOnce({
      data: {
        added: [],
        modified: [],
        removed: [{ transaction_id: "already-gone" }],
        next_cursor: "c",
        has_more: false,
      },
    });

    const result = await syncPlaidItem(makeItem());
    expect(result.removed).toBe(1);
  });
});

describe("syncAllItems", () => {
  it("syncs every linked item and aggregates totals", async () => {
    plaidItemFindMany.mockResolvedValueOnce([makeItem({ id: "item-1" }), makeItem({ id: "item-2" })]);
    transactionsSync
      .mockResolvedValueOnce({
        data: { added: [txn({ transaction_id: "a" })], modified: [], removed: [], next_cursor: "c1", has_more: false },
      })
      .mockResolvedValueOnce({
        data: { added: [], modified: [txn({ transaction_id: "b" })], removed: [], next_cursor: "c2", has_more: false },
      });

    const totals = await syncAllItems();

    expect(totals).toEqual({ added: 1, modified: 1, removed: 0 });
    expect(plaidItemUpdate).toHaveBeenCalledTimes(2);
  });
});
