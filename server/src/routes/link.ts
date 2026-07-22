import { Router } from "express";
import { CountryCode, Products } from "plaid";
import { plaidClient } from "../plaidClient";
import { prisma } from "../db";
import { encrypt } from "../crypto";

export const linkRouter = Router();

const PRODUCTS = (process.env.PLAID_PRODUCTS ?? "transactions")
  .split(",")
  .map((p) => p.trim()) as Products[];

const COUNTRY_CODES = (process.env.PLAID_COUNTRY_CODES ?? "US")
  .split(",")
  .map((c) => c.trim()) as CountryCode[];

// Single-user personal app: one fixed client_user_id is fine.
const CLIENT_USER_ID = "local-user";

linkRouter.post("/create_link_token", async (_req, res) => {
  try {
    const response = await plaidClient.linkTokenCreate({
      user: { client_user_id: CLIENT_USER_ID },
      client_name: "Expense Tracker",
      products: PRODUCTS,
      country_codes: COUNTRY_CODES,
      language: "en",
      webhook: process.env.PLAID_WEBHOOK_URL || undefined,
    });
    res.json({ link_token: response.data.link_token });
  } catch (err) {
    console.error("create_link_token failed", err);
    res.status(500).json({ error: "Failed to create link token" });
  }
});

linkRouter.post("/exchange_public_token", async (req, res) => {
  const { public_token } = req.body as { public_token?: string };
  if (!public_token) {
    res.status(400).json({ error: "public_token is required" });
    return;
  }

  try {
    const exchange = await plaidClient.itemPublicTokenExchange({ public_token });
    const { access_token: accessToken, item_id: plaidItemId } = exchange.data;

    let institutionName: string | undefined;
    try {
      const itemResponse = await plaidClient.itemGet({ access_token: accessToken });
      const institutionId = itemResponse.data.item.institution_id;
      if (institutionId) {
        const institution = await plaidClient.institutionsGetById({
          institution_id: institutionId,
          country_codes: COUNTRY_CODES,
        });
        institutionName = institution.data.institution.name;
      }
    } catch (lookupErr) {
      console.warn("institution lookup failed", lookupErr);
    }

    const encryptedAccessToken = encrypt(accessToken);
    const item = await prisma.plaidItem.upsert({
      where: { plaidItemId },
      update: { accessToken: encryptedAccessToken, institutionName },
      create: { plaidItemId, accessToken: encryptedAccessToken, institutionName },
    });

    const accountsResponse = await plaidClient.accountsGet({ access_token: accessToken });
    for (const account of accountsResponse.data.accounts) {
      await prisma.account.upsert({
        where: { plaidAccountId: account.account_id },
        update: {
          name: account.name,
          mask: account.mask ?? undefined,
          type: account.type,
          subtype: account.subtype ?? undefined,
        },
        create: {
          plaidAccountId: account.account_id,
          plaidItemId: item.id,
          name: account.name,
          mask: account.mask ?? undefined,
          type: account.type,
          subtype: account.subtype ?? undefined,
        },
      });
    }

    res.json({ item_id: item.id, institution_name: institutionName });
  } catch (err) {
    console.error("exchange_public_token failed", err);
    res.status(500).json({ error: "Failed to exchange public token" });
  }
});
