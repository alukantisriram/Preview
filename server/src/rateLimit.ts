import { rateLimit, RateLimitRequestHandler } from "express-rate-limit";

// Each limiter counts requests per client IP in a fixed window. Once a client goes over
// `limit` within `windowMs`, it gets 429 Too Many Requests until the window resets.
// The counters live in this process's memory for now (lost on restart).
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function createLimiter(name: string, limit: number): RateLimitRequestHandler {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit,
    standardHeaders: "draft-7", // sends `RateLimit` / `RateLimit-Policy` headers
    legacyHeaders: false, // no old-style `X-RateLimit-*` headers
    message: { message: `Too many /${name} requests. Please wait and try again.` },
  });
}

export const buildLimiter = createLimiter("build", 20);
export const chatLimiter = createLimiter("chat", 30);
