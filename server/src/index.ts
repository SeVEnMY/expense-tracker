import "dotenv/config";
import express from "express";
import cors from "cors";
import { linkRouter } from "./routes/link";
import { transactionsRouter } from "./routes/transactions";
import { webhookRouter } from "./routes/webhook";
import { devRouter } from "./routes/dev";

const app = express();
app.use(cors());

// Mounted before express.json() so the handler gets the raw body needed to
// verify Plaid's signature (see webhook.ts for the hash it's checked against).
app.use("/api/plaid/webhook", express.raw({ type: "*/*" }), webhookRouter);

app.use(express.json());

app.use("/api", linkRouter);
app.use("/api/transactions", transactionsRouter);
app.use("/api/dev", devRouter);

app.get("/api/health", (_req, res) => res.json({ ok: true }));

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`expense-tracker server listening on :${port}`));
