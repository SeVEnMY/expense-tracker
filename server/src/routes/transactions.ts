import { Router } from "express";
import { prisma } from "../db";
import { syncAllItems } from "../plaidSync";
import { aggregateCategorySummary } from "../categorySummary";

export const transactionsRouter = Router();

// Manual trigger for the same sync the webhook runs automatically.
transactionsRouter.post("/sync", async (_req, res) => {
  try {
    const totals = await syncAllItems();
    res.json(totals);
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

  const breakdown = aggregateCategorySummary(transactions);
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
