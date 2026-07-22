import "dotenv/config";
import express from "express";
import cors from "cors";
import session from "express-session";
import { linkRouter } from "./routes/link";
import { transactionsRouter } from "./routes/transactions";
import { webhookRouter } from "./routes/webhook";
import { devRouter } from "./routes/dev";
import { authRouter } from "./routes/auth";
import { requireAuth } from "./requireAuth";

const app = express();
app.set("trust proxy", 1);
app.use(cors({ origin: true, credentials: true }));

// Mounted before express.json() so the handler gets the raw body needed to
// verify Plaid's signature (see webhook.ts for the hash it's checked
// against). Plaid calls this directly, so it's unauthenticated by design —
// the JWT signature check is what protects it, not the session.
app.use("/api/plaid/webhook", express.raw({ type: "*/*" }), webhookRouter);

app.use(express.json());

const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) throw new Error("SESSION_SECRET is not set");

app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    },
  })
);

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);

app.use("/api", requireAuth, linkRouter);
app.use("/api/transactions", requireAuth, transactionsRouter);
app.use("/api/dev", requireAuth, devRouter);

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`expense-tracker server listening on :${port}`));
