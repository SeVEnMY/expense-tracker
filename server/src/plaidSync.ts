import type { Account, PlaidItem } from "@prisma/client";
import { plaidClient } from "./plaidClient";
import { prisma } from "./db";
import { decrypt } from "./crypto";

export interface SyncResult {
  added: number;
  modified: number;
  removed: number;
}

// Pulls new/updated/removed transactions for one linked item using Plaid's
// cursor-based sync, so repeated calls only fetch what changed since the
// last stored cursor. Shared by the manual /sync endpoint and the webhook.
export async function syncPlaidItem(
  item: PlaidItem & { accounts: Account[] }
): Promise<SyncResult> {
  const accountByPlaidId = new Map(item.accounts.map((a) => [a.plaidAccountId, a.id]));
  const accessToken = decrypt(item.accessToken);
  let cursor = item.syncCursor ?? undefined;
  let hasMore = true;
  let added = 0;
  let modified = 0;
  let removed = 0;

  while (hasMore) {
    const response = await plaidClient.transactionsSync({
      access_token: accessToken,
      cursor,
    });
    const data = response.data;

    for (const t of [...data.added, ...data.modified]) {
      const localAccountId = accountByPlaidId.get(t.account_id);
      if (!localAccountId) continue; // account not yet synced; will pick up next run

      await prisma.transaction.upsert({
        where: { plaidTransactionId: t.transaction_id },
        update: {
          amount: t.amount,
          isoCurrencyCode: t.iso_currency_code ?? undefined,
          date: t.date,
          merchantName: t.merchant_name ?? undefined,
          name: t.name,
          plaidCategoryPrimary: t.personal_finance_category?.primary ?? undefined,
          plaidCategoryDetailed: t.personal_finance_category?.detailed ?? undefined,
          pending: t.pending,
        },
        create: {
          plaidTransactionId: t.transaction_id,
          accountId: localAccountId,
          amount: t.amount,
          isoCurrencyCode: t.iso_currency_code ?? undefined,
          date: t.date,
          merchantName: t.merchant_name ?? undefined,
          name: t.name,
          plaidCategoryPrimary: t.personal_finance_category?.primary ?? undefined,
          plaidCategoryDetailed: t.personal_finance_category?.detailed ?? undefined,
          pending: t.pending,
        },
      });
    }
    added += data.added.length;
    modified += data.modified.length;

    for (const r of data.removed) {
      if (!r.transaction_id) continue;
      await prisma.transaction
        .delete({ where: { plaidTransactionId: r.transaction_id } })
        .catch(() => undefined); // already gone / never synced
      removed += 1;
    }

    cursor = data.next_cursor;
    hasMore = data.has_more;
  }

  await prisma.plaidItem.update({ where: { id: item.id }, data: { syncCursor: cursor } });

  return { added, modified, removed };
}

export async function syncAllItems(): Promise<SyncResult> {
  const items = await prisma.plaidItem.findMany({ include: { accounts: true } });
  const totals: SyncResult = { added: 0, modified: 0, removed: 0 };

  for (const item of items) {
    const result = await syncPlaidItem(item);
    totals.added += result.added;
    totals.modified += result.modified;
    totals.removed += result.removed;
  }

  return totals;
}
