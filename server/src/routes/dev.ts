import { Router } from "express";
import { SandboxItemFireWebhookRequestWebhookCodeEnum } from "plaid";
import { plaidClient } from "../plaidClient";
import { prisma } from "../db";
import { decrypt } from "../crypto";

export const devRouter = Router();

// Sandbox-only convenience: fires a real SYNC_UPDATES_AVAILABLE webhook from
// Plaid against a linked item, so the webhook flow can be tested locally
// without waiting for actual bank activity. See README for ngrok setup.
devRouter.post("/fire-webhook", async (req, res) => {
  if ((process.env.PLAID_ENV ?? "sandbox") !== "sandbox") {
    res.status(403).json({ error: "Only available in the Plaid sandbox environment" });
    return;
  }

  const { itemId } = req.body as { itemId?: string };
  const item = itemId
    ? await prisma.plaidItem.findUnique({ where: { id: itemId } })
    : await prisma.plaidItem.findFirst();

  if (!item) {
    res.status(404).json({ error: "No linked item found" });
    return;
  }

  try {
    await plaidClient.sandboxItemFireWebhook({
      access_token: decrypt(item.accessToken),
      webhook_code: SandboxItemFireWebhookRequestWebhookCodeEnum.SyncUpdatesAvailable,
    });
    res.json({ fired: true, itemId: item.id });
  } catch (err) {
    console.error("sandboxItemFireWebhook failed", err);
    res.status(500).json({ error: "Failed to fire test webhook" });
  }
});
