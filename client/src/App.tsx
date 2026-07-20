import { useCallback, useEffect, useState } from "react";
import { api, CategoryBreakdown as CategoryBreakdownData, Transaction } from "./api";
import { LinkButton } from "./components/LinkButton";
import { TransactionList } from "./components/TransactionList";
import { CategoryBreakdown } from "./components/CategoryBreakdown";

export default function App() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<CategoryBreakdownData | null>(null);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(async () => {
    const [txns, sum] = await Promise.all([api.listTransactions(), api.categorySummary()]);
    setTransactions(txns);
    setSummary(sum);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    try {
      await api.syncTransactions();
      await refresh();
    } finally {
      setSyncing(false);
    }
  }, [refresh]);

  return (
    <div style={{ maxWidth: 760, margin: "40px auto", fontFamily: "system-ui, sans-serif", padding: "0 16px" }}>
      <h1 style={{ fontSize: 20 }}>Expense Tracker</h1>
      <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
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
