import "dotenv/config";
import express from "express";
import cors from "cors";
import { linkRouter } from "./routes/link";
import { transactionsRouter } from "./routes/transactions";

const app = express();
app.use(cors());
app.use(express.json());

app.use("/api", linkRouter);
app.use("/api/transactions", transactionsRouter);

app.get("/api/health", (_req, res) => res.json({ ok: true }));

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`expense-tracker server listening on :${port}`));
