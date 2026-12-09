import crypto from "node:crypto";
import express, { type Request, type Response } from "express";

/**
 * Drop-in Express router for EzHog Backend (`backend/src/routes/auth/desktop.ts`).
 *
 * Mount in `backend/src/routes/auth/index.ts`:
 *   import desktopAuthRouter from "./desktop";
 *   router.use("/desktop", desktopAuthRouter);
 *
 * Also exempt `POST /api/auth/desktop/exchange` from CSRF in `backend/src/middleware/csrf.ts`
 * (just like `/api/auth/mobile-google-login` and `/api/auth/mobile-apple-login`).
 *
 * Flow:
 * 1. Desktop app opens `https://api.ezhog.com/api/auth/desktop/start?provider=google` in system browser.
 * 2. Browser signs in on `https://app.ezhog.com/login` (or already has an active session).
 * 3. Backend mints a 60-second, single-use authorization code (SHA-256 hashed in Redis — never raw JWT in URL!)
 *    and redirects to `https://www.ezhog.com/auth/desktop-complete?code=<ONE_TIME_CODE>`.
 * 4. `/auth/desktop-complete` triggers `ezhog://auth/callback?code=<ONE_TIME_CODE>`.
 * 5. Desktop app exchanges the code via `POST /api/auth/desktop/exchange` for an authenticated session.
 */

interface DesktopCodeRecord {
  userId: string;
  email: string;
  next: string;
  expiresAt: number;
}

const CODE_TTL_SECONDS = 60;
const CODE_PREFIX = "ezhog:desktop-auth-code:";

// Replace with your existing `redis` client from `../../config/redis` when dropping into backend:
// import { redis } from "../../config/redis";
// import { authenticateToken } from "../../middleware/auth";
// import { issueSessionToken } from "../../security/sessionTokens";
// import { setAuthCookies } from "../../config/authCookies";
const fallbackMemoryStore = new Map<string, DesktopCodeRecord>();

function hashCode(rawCode: string): string {
  return crypto.createHash("sha256").update(rawCode).digest("hex");
}

function sanitizeNextPath(raw?: unknown): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value.startsWith("/") || value.startsWith("//")) return "/workspace";
  return value;
}

export function createDesktopAuthRouter(deps: {
  redis?: {
    set: (key: string, value: string, mode: "EX", ttl: number) => Promise<unknown>;
    getdel?: (key: string) => Promise<string | null>;
    get: (key: string) => Promise<string | null>;
    del: (key: string) => Promise<unknown>;
  };
  appOrigin?: string;
  marketingOrigin?: string;
  getAuthenticatedUser: (req: Request) => Promise<{ id: string; email: string } | null>;
  issueSessionForUser: (userId: string, res: Response) => Promise<{ token: string; csrfToken: string }>;
}) {
  const router = express.Router();
  const appOrigin = (deps.appOrigin || "https://app.ezhog.com").replace(/\/+$/, "");
  const marketingOrigin = (deps.marketingOrigin || "https://www.ezhog.com").replace(/\/+$/, "");

  /**
   * GET /api/auth/desktop/start?provider=google|apple&next=/workspace
   */
  router.get("/start", async (req: Request, res: Response) => {
    const provider = String(req.query.provider || "google").trim().toLowerCase();
    const nextPath = sanitizeNextPath(req.query.next);
    const user = await deps.getAuthenticatedUser(req);

    if (!user) {
      const returnTo = `/api/auth/desktop/start?provider=${encodeURIComponent(provider)}&next=${encodeURIComponent(nextPath)}`;
      const loginUrl = new URL("/login", appOrigin);
      loginUrl.searchParams.set("provider", provider);
      loginUrl.searchParams.set("desktop_oauth", "1");
      loginUrl.searchParams.set("next", returnTo);
      return res.redirect(302, loginUrl.toString());
    }

    const rawCode = crypto.randomBytes(32).toString("base64url");
    const key = `${CODE_PREFIX}${hashCode(rawCode)}`;
    const record: DesktopCodeRecord = {
      userId: user.id,
      email: user.email,
      next: nextPath,
      expiresAt: Date.now() + CODE_TTL_SECONDS * 1000,
    };

    if (deps.redis) {
      await deps.redis.set(key, JSON.stringify(record), "EX", CODE_TTL_SECONDS);
    } else {
      fallbackMemoryStore.set(key, record);
    }

    const completeUrl = new URL("/auth/desktop-complete", marketingOrigin);
    completeUrl.searchParams.set("code", rawCode);
    completeUrl.searchParams.set("next", nextPath);

    res.setHeader("Cache-Control", "private, no-store");
    return res.redirect(302, completeUrl.toString());
  });

  /**
   * POST /api/auth/desktop/exchange
   * Body: { code: string }
   */
  router.post("/exchange", async (req: Request, res: Response) => {
    const rawCode = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!rawCode || rawCode.length < 20) {
      return res.status(400).json({ error: "Missing or malformed authorization code" });
    }

    const key = `${CODE_PREFIX}${hashCode(rawCode)}`;
    let record: DesktopCodeRecord | null = null;

    if (deps.redis) {
      let serialized: string | null = null;
      if (typeof deps.redis.getdel === "function") {
        serialized = await deps.redis.getdel(key);
      } else {
        serialized = await deps.redis.get(key);
        if (serialized) await deps.redis.del(key);
      }
      if (serialized) {
        record = JSON.parse(serialized) as DesktopCodeRecord;
      }
    } else {
      record = fallbackMemoryStore.get(key) ?? null;
      fallbackMemoryStore.delete(key);
    }

    if (!record || record.expiresAt < Date.now()) {
      return res.status(401).json({ error: "Desktop authorization code is invalid or expired" });
    }

    const { token, csrfToken } = await deps.issueSessionForUser(record.userId, res);

    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).json({
      ok: true,
      token,
      csrfToken,
      next: record.next,
      user: {
        id: record.userId,
        email: record.email,
      },
    });
  });

  return router;
}
