import { Router } from "express";
import { plaidClient } from "../plaidClient";
import { prisma } from "../db";

export const transactionsRouter = Router();

// Pulls new/updated/removed transactions for every linked item using Plaid's
// cursor-based sync, so repeated calls only fetch what changed.
transactionsRouter.post("/sync", async (_req, res) => {
  try {
    const items = await prisma.plaidItem.findMany({ include: { accounts: true } });
    let added = 0;
    let modified = 0;
    let removed = 0;

    for (const item of items) {
      const accountByPlaidId = new Map(item.accounts.map((a) => [a.plaidAccountId, a.id]));
      let cursor = item.syncCursor ?? undefined;
      let hasMore = true;

      while (hasMore) {
        const response = await plaidClient.transactionsSync({
          access_token: item.accessToken,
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
    }

    res.json({ added, modified, removed });
  } catch (err) {
    console.error("transactions/sync failed", err);
    res.status(500).json({ error: "Failed to sync transactions" });
  }
});

transactionsRouter.get("/", async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 100), 500);
  const transactions = await prisma.transaction.findMany({
    orderBy: { date: "desc" },
    take: limit,
    include: { account: true },
  });
  res.json(transactions);
});

// Category spend breakdown for a given month (default: current), used by the
// client's category-breakdown chart. Uses userCategory when set, else Plaid's guess.
transactionsRouter.get("/summary", async (req, res) => {
  const month = (req.query.month as string) ?? new Date().toISOString().slice(0, 7); // YYYY-MM
  const transactions = await prisma.transaction.findMany({
    where: { date: { startsWith: month } },
  });

  const totals = new Map<string, number>();
  for (const t of transactions) {
    if (t.amount <= 0) continue; // Plaid convention: positive amount = money out
    const category = t.userCategory ?? t.plaidCategoryPrimary ?? "UNCATEGORIZED";
    totals.set(category, (totals.get(category) ?? 0) + t.amount);
  }

  const breakdown = [...totals.entries()]
    .map(([category, total]) => ({ category, total: Math.round(total * 100) / 100 }))
    .sort((a, b) => b.total - a.total);

  res.json({ month, breakdown });
});

transactionsRouter.patch("/:id/category", async (req, res) => {
  const { category } = req.body as { category?: string };
  if (!category) {
    res.status(400).json({ error: "category is required" });
    return;
  }
  const updated = await prisma.transaction.update({
    where: { id: req.params.id },
    data: { userCategory: category },
  });
  res.json(updated);
});
