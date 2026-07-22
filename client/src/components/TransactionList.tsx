import type { Transaction } from "../api";

export function TransactionList({ transactions }: { transactions: Transaction[] }) {
  if (transactions.length === 0) {
    return <p style={{ color: "#898781", fontSize: 13 }}>No transactions yet.</p>;
  }

  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
      <thead>
        <tr style={{ textAlign: "left", borderBottom: "1px solid #e1e0d9" }}>
          <th style={{ padding: "6px 8px" }}>Date</th>
          <th style={{ padding: "6px 8px" }}>Merchant</th>
          <th style={{ padding: "6px 8px" }}>Account</th>
          <th style={{ padding: "6px 8px" }}>Category</th>
          <th style={{ padding: "6px 8px", textAlign: "right" }}>Amount</th>
        </tr>
      </thead>
      <tbody>
        {transactions.map((t) => (
          <tr key={t.id} style={{ borderBottom: "1px solid #e1e0d9" }}>
            <td style={{ padding: "6px 8px" }}>{t.date}</td>
            <td style={{ padding: "6px 8px" }}>{t.merchantName ?? t.name}</td>
            <td style={{ padding: "6px 8px" }}>
              {t.account.name}
              {t.account.mask ? ` ••${t.account.mask}` : ""}
            </td>
            <td style={{ padding: "6px 8px" }}>{t.userCategory ?? t.plaidCategoryPrimary ?? "—"}</td>
            <td style={{ padding: "6px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
              {t.amount.toFixed(2)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
