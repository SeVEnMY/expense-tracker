import { useCallback, useEffect, useState } from "react";
import { usePlaidLink } from "react-plaid-link";
import { api } from "../api";

export function LinkButton({ onLinked }: { onLinked: () => void }) {
  const [linkToken, setLinkToken] = useState<string | null>(null);

  useEffect(() => {
    api.createLinkToken().then((r) => setLinkToken(r.link_token));
  }, []);

  const onSuccess = useCallback(
    async (publicToken: string) => {
      await api.exchangePublicToken(publicToken);
      onLinked();
    },
    [onLinked]
  );

  const { open, ready } = usePlaidLink({
    token: linkToken ?? "",
    onSuccess,
  });

  return (
    <button onClick={() => open()} disabled={!ready || !linkToken}>
      Link a bank account
    </button>
  );
}
