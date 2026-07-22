export interface Transaction {
  id: string;
  amount: number;
  date: string;
  name: string;
  merchantName?: string | null;
  plaidCategoryPrimary?: string | null;
  userCategory?: string | null;
  pending: boolean;
  account: { name: string; mask?: string | null };
}

export interface CategoryBreakdown {
  month: string;
  breakdown: { category: string; total: number }[];
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

export const api = {
  createLinkToken: () =>
    fetch("/api/create_link_token", { method: "POST" }).then(json<{ link_token: string }>),

  exchangePublicToken: (publicToken: string) =>
    fetch("/api/exchange_public_token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ public_token: publicToken }),
    }).then(json<{ item_id: string; institution_name?: string }>),

  syncTransactions: () =>
    fetch("/api/transactions/sync", { method: "POST" }).then(
      json<{ added: number; modified: number; removed: number }>
    ),

  listTransactions: () => fetch("/api/transactions").then(json<Transaction[]>),

  categorySummary: (month?: string) =>
    fetch(`/api/transactions/summary${month ? `?month=${month}` : ""}`).then(
      json<CategoryBreakdown>
    ),

  setCategory: (id: string, category: string) =>
    fetch(`/api/transactions/${id}/category`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category }),
    }).then(json<Transaction>),
};
