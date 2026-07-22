import { useCallback, useEffect, useState } from "react";
import { api, CategoryBreakdown as CategoryBreakdownData, Transaction, UnauthorizedError } from "./api";
import { LinkButton } from "./components/LinkButton";
import { TransactionList } from "./components/TransactionList";
import { CategoryBreakdown } from "./components/CategoryBreakdown";
import { Login } from "./components/Login";

type AuthState = "loading" | "authenticated" | "unauthenticated";

export default function App() {
  const [authState, setAuthState] = useState<AuthState>("loading");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<CategoryBreakdownData | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    api.authStatus().then((r) => setAuthState(r.authenticated ? "authenticated" : "unauthenticated"));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [txns, sum] = await Promise.all([api.listTransactions(), api.categorySummary()]);
      setTransactions(txns);
      setSummary(sum);
    } catch (err) {
      if (err instanceof UnauthorizedError) setAuthState("unauthenticated");
      else throw err;
    }
  }, []);

  useEffect(() => {
    if (authState === "authenticated") refresh();
  }, [authState, refresh]);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    try {
      await api.syncTransactions();
      await refresh();
    } finally {
      setSyncing(false);
    }
  }, [refresh]);

  const handleLogout = useCallback(async () => {
    await api.logout();
    setAuthState("unauthenticated");
  }, []);

  if (authState === "loading") return null;
  if (authState === "unauthenticated") {
    return <Login onLoggedIn={() => setAuthState("authenticated")} />;
  }

  return (
    <div style={{ maxWidth: 760, margin: "40px auto", fontFamily: "system-ui, sans-serif", padding: "0 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <h1 style={{ fontSize: 20 }}>Expense Tracker</h1>
        <button onClick={handleLogout}>Log out</button>
      </div>
      <div style={{ display: "flex", gap: 8, margin: "16px 0 24px" }}>
        <LinkButton onLinked={refresh} />
        <button onClick={handleSync} disabled={syncing}>
          {syncing ? "Syncing…" : "Sync transactions"}
        </button>
      </div>

      <CategoryBreakdown data={summary} />

      <h2 style={{ fontSize: 16, marginTop: 32 }}>Recent transactions</h2>
      <TransactionList transactions={transactions} />
    </div>
  );
}
