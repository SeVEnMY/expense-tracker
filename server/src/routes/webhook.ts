import { createHash } from "node:crypto";
import { Router } from "express";
import { decodeProtectedHeader, importJWK, jwtVerify } from "jose";
import { plaidClient } from "../plaidClient";
import { prisma } from "../db";
import { syncPlaidItem } from "../plaidSync";

export const webhookRouter = Router();

type VerificationKey = Awaited<ReturnType<typeof importJWK>>;

// Plaid recommends caching verification keys (they rotate infrequently) and
// only re-fetching when a kid is unseen or Plaid reports it expired.
const keyCache = new Map<string, { key: VerificationKey; expiredAt: number | null }>();

async function getVerificationKey(kid: string): Promise<VerificationKey> {
  const cached = keyCache.get(kid);
  if (cached && !cached.expiredAt) return cached.key;

  const response = await plaidClient.webhookVerificationKeyGet({ key_id: kid });
  const jwk = response.data.key;
  const key = await importJWK(
    { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, alg: jwk.alg, use: jwk.use },
    jwk.alg
  );
  keyCache.set(kid, { key, expiredAt: jwk.expired_at ?? null });
  return key;
}

// Verifies Plaid's JWT signature, freshness, and body hash per
// https://plaid.com/docs/api/webhooks/webhook-verification/. Requires the
// raw request body (see index.ts, which parses this route with express.raw).
export async function verifyPlaidWebhook(token: string, rawBody: Buffer): Promise<boolean> {
  const { kid } = decodeProtectedHeader(token);
  if (!kid) return false;

  const key = await getVerificationKey(kid);
  const { payload } = await jwtVerify(token, key, { algorithms: ["ES256"] });

  const issuedAt = typeof payload.iat === "number" ? payload.iat : 0;
  const ageSeconds = Date.now() / 1000 - issuedAt;
  if (ageSeconds > 5 * 60) return false; // stale; reject to avoid replay

  const bodyHash = createHash("sha256").update(rawBody).digest("hex");
  return payload.request_body_sha256 === bodyHash;
}

webhookRouter.post("/", async (req, res) => {
  const rawBody = req.body as Buffer;
  const token = req.header("Plaid-Verification");

  if (!token) {
    res.status(400).json({ error: "Missing Plaid-Verification header" });
    return;
  }

  let verified = false;
  try {
    verified = await verifyPlaidWebhook(token, rawBody);
  } catch (err) {
    console.error("webhook verification failed", err);
  }

  if (!verified) {
    res.status(401).json({ error: "Signature verification failed" });
    return;
  }

  // Ack immediately — Plaid expects a fast response and will retry on
  // failure/timeout, so the sync itself runs after we've responded.
  res.status(200).json({ received: true });

  const payload = JSON.parse(rawBody.toString("utf8")) as {
    webhook_type?: string;
    webhook_code?: string;
    item_id?: string;
  };

  const syncCodes = new Set([
    "SYNC_UPDATES_AVAILABLE",
    "INITIAL_UPDATE",
    "HISTORICAL_UPDATE",
    "DEFAULT_UPDATE",
  ]);
  if (
    payload.webhook_type !== "TRANSACTIONS" ||
    !syncCodes.has(payload.webhook_code ?? "") ||
    !payload.item_id
  ) {
    return;
  }

  const item = await prisma.plaidItem.findUnique({
    where: { plaidItemId: payload.item_id },
    include: { accounts: true },
  });
  if (!item) {
    console.warn("webhook for unknown item", payload.item_id);
    return;
  }

  syncPlaidItem(item).catch((err) => console.error("webhook-triggered sync failed", err));
});
