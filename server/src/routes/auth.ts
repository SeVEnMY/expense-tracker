import { Router } from "express";
import { verifyPassword } from "../crypto";

export const authRouter = Router();

authRouter.post("/login", (req, res) => {
  const { password } = req.body as { password?: string };
  const hash = process.env.AUTH_PASSWORD_HASH;

  if (!hash) {
    res.status(500).json({ error: "AUTH_PASSWORD_HASH is not configured" });
    return;
  }
  if (!password || !verifyPassword(password, hash)) {
    res.status(401).json({ error: "Incorrect password" });
    return;
  }

  req.session.authenticated = true;
  res.json({ authenticated: true });
});

authRouter.post("/logout", (req, res) => {
  req.session.destroy(() => res.json({ authenticated: false }));
});

authRouter.get("/status", (req, res) => {
  res.json({ authenticated: Boolean(req.session.authenticated) });
});
