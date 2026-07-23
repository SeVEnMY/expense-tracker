import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const webhookVerificationKeyGet = vi.fn();
vi.mock("../plaidClient", () => ({
  plaidClient: { webhookVerificationKeyGet: (...args: unknown[]) => webhookVerificationKeyGet(...args) },
}));
vi.mock("../db", () => ({ prisma: {} }));
vi.mock("../plaidSync", () => ({ syncPlaidItem: vi.fn() }));

// vi.mock calls above are hoisted above this import by vitest's transform.
import { verifyPlaidWebhook } from "./webhook";

// The module caches verification keys by kid (a deliberate feature — see
// webhook.ts), so each test needs its own kid or it'll get a previous
// test's cached key instead of calling the mock again.
let KID: string;
let privateKey: Awaited<ReturnType<typeof generateKeyPair>>["privateKey"];

beforeEach(async () => {
  KID = `test-key-${Math.random()}`;
  const { publicKey, privateKey: sk } = await generateKeyPair("ES256");
  privateKey = sk;
  const jwk = await exportJWK(publicKey);

  webhookVerificationKeyGet.mockReset().mockResolvedValue({
    data: { key: { ...jwk, kty: jwk.kty, crv: jwk.crv, alg: "ES256", use: "sig", kid: KID, expired_at: null } },
  });
});

function bodyHash(body: Buffer) {
  return createHash("sha256").update(body).digest("hex");
}

async function sign(payload: Record<string, unknown>, opts: { kid?: string; iatSecondsAgo?: number } = {}) {
  let jwt = new SignJWT(payload).setProtectedHeader({ alg: "ES256", kid: opts.kid ?? KID });
  if (opts.iatSecondsAgo !== undefined) {
    jwt = jwt.setIssuedAt(Math.floor(Date.now() / 1000) - opts.iatSecondsAgo);
  } else {
    jwt = jwt.setIssuedAt();
  }
  return jwt.sign(privateKey);
}

describe("verifyPlaidWebhook", () => {
  it("accepts a validly signed, fresh webhook whose body hash matches", async () => {
    const rawBody = Buffer.from(JSON.stringify({ webhook_type: "TRANSACTIONS" }));
    const token = await sign({ request_body_sha256: bodyHash(rawBody) });

    await expect(verifyPlaidWebhook(token, rawBody)).resolves.toBe(true);
  });

  it("rejects when the body doesn't match the signed hash (tampered payload)", async () => {
    const signedBody = Buffer.from(JSON.stringify({ webhook_type: "TRANSACTIONS" }));
    const token = await sign({ request_body_sha256: bodyHash(signedBody) });

    const tamperedBody = Buffer.from(JSON.stringify({ webhook_type: "SOMETHING_ELSE" }));
    await expect(verifyPlaidWebhook(token, tamperedBody)).resolves.toBe(false);
  });

  it("rejects a stale token (older than 5 minutes)", async () => {
    const rawBody = Buffer.from(JSON.stringify({ webhook_type: "TRANSACTIONS" }));
    const token = await sign({ request_body_sha256: bodyHash(rawBody) }, { iatSecondsAgo: 10 * 60 });

    await expect(verifyPlaidWebhook(token, rawBody)).resolves.toBe(false);
  });

  it("rejects a token with no kid in its header", async () => {
    const rawBody = Buffer.from(JSON.stringify({ webhook_type: "TRANSACTIONS" }));
    const jwt = await new SignJWT({ request_body_sha256: bodyHash(rawBody) })
      .setProtectedHeader({ alg: "ES256" })
      .setIssuedAt()
      .sign(privateKey);

    await expect(verifyPlaidWebhook(jwt, rawBody)).resolves.toBe(false);
  });

  it("rejects a token signed by a different key than the one Plaid reports for that kid", async () => {
    const { privateKey: otherKey } = await generateKeyPair("ES256");
    const rawBody = Buffer.from(JSON.stringify({ webhook_type: "TRANSACTIONS" }));
    const forged = await new SignJWT({ request_body_sha256: bodyHash(rawBody) })
      .setProtectedHeader({ alg: "ES256", kid: KID })
      .setIssuedAt()
      .sign(otherKey);

    await expect(verifyPlaidWebhook(forged, rawBody)).rejects.toThrow();
  });
});
