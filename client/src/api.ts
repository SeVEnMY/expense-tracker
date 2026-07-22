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

export class UnauthorizedError extends Error {}

async function json<T>(res: Response): Promise<T> {
  if (res.status === 401) throw new UnauthorizedError();
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

function request(path: string, init?: RequestInit) {
  return fetch(path, { ...init, credentials: "include" });
}

export const api = {
  authStatus: () => request("/api/auth/status").then(json<{ authenticated: boolean }>),

  login: (password: string) =>
    request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).then(json<{ authenticated: boolean }>),

  logout: () => request("/api/auth/logout", { method: "POST" }).then(json<{ authenticated: boolean }>),

  createLinkToken: () =>
    request("/api/create_link_token", { method: "POST" }).then(json<{ link_token: string }>),

  exchangePublicToken: (publicToken: string) =>
    request("/api/exchange_public_token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ public_token: publicToken }),
    }).then(json<{ item_id: string; institution_name?: string }>),

  syncTransactions: () =>
    request("/api/transactions/sync", { method: "POST" }).then(
      json<{ added: number; modified: number; removed: number }>
    ),

  listTransactions: () => request("/api/transactions").then(json<Transaction[]>),

  categorySummary: (month?: string) =>
    request(`/api/transactions/summary${month ? `?month=${month}` : ""}`).then(
      json<CategoryBreakdown>
    ),

  setCategory: (id: string, category: string) =>
    request(`/api/transactions/${id}/category`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category }),
    }).then(json<Transaction>),
};
