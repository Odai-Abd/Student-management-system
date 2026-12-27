const express = require("express");
const { runAgent } = require("../agentRunner");
const { normalizeRole } = require("../skillsRegistry");
const { authenticate } = require("../../middleware/middleware");

const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 20;
const buckets = new Map();

const agentRateLimit = (req, res, next) => {
  const key = String(req.user?.id ?? req.user?.userId ?? req.user?.sub ?? req.ip);
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now - entry.start > WINDOW_MS) {
    buckets.set(key, { start: now, count: 1 });
    return next();
  }

  if (entry.count >= MAX_REQUESTS) {
    return res.status(429).json({ error: "Too many requests. Please wait a moment." });
  }

  entry.count += 1;
  return next();
};

const router = express.Router();

router.post("/chat", authenticate, agentRateLimit, async (req, res) => {
  try {
    const { message, history } = req.body || {};

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "message is required" });
    }

    const userId = req.user.id ?? req.user.userId ?? req.user.sub ?? null;
    const verifiedRole = normalizeRole(req.user.role);

    if (!userId) {
      return res.status(401).json({ error: "Invalid user identity in token" });
    }

    const result = await runAgent({
      message: message.trim(),
      role: verifiedRole,
      userId,
      history: Array.isArray(history) ? history : [],
    });

    return res.json(result);
  } catch (err) {
    const isAbort = err?.name === "AbortError";
    console.error("Agent error:", isAbort ? "Groq timeout" : err?.message || err);
    return res
      .status(isAbort ? 504 : 500)
      .json({ error: isAbort ? "Request timed out" : "Failed to run agent" });
  }
});

module.exports = router;