import { afterEach, describe, expect, it, vi } from "vitest";

const { redisConstructor } = vi.hoisted(() => ({
  redisConstructor: vi.fn(),
}));

vi.mock("@upstash/redis", () => ({
  Redis: class {
    constructor(config: { url: string; token: string }) {
      redisConstructor(config);
    }
  },
}));

vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow = vi.fn(() => ({}));
  },
}));

vi.mock("express-rate-limit", () => ({
  default: vi.fn(
    () => (_req: unknown, _res: unknown, next: () => void) => next()
  ),
}));

const ENV_KEYS = [
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
] as const;

afterEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
  redisConstructor.mockClear();
  vi.resetModules();
});

describe("configuration Redis du rate limiting", () => {
  it("accepte les noms KV_REST_API_* posés par Vercel Marketplace", async () => {
    process.env.KV_REST_API_URL = "https://kv.example.upstash.io";
    process.env.KV_REST_API_TOKEN = "kv-token";

    const { isRedisRateLimitEnabled } = await import("./rateLimit.js");

    expect(isRedisRateLimitEnabled()).toBe(true);
    expect(redisConstructor).toHaveBeenCalledWith({
      url: "https://kv.example.upstash.io",
      token: "kv-token",
    });
  });

  it("garde la priorité aux noms UPSTASH_REDIS_REST_*", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://upstash.example.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "upstash-token";
    process.env.KV_REST_API_URL = "https://kv.example.upstash.io";
    process.env.KV_REST_API_TOKEN = "kv-token";

    const { isRedisRateLimitEnabled } = await import("./rateLimit.js");

    expect(isRedisRateLimitEnabled()).toBe(true);
    expect(redisConstructor).toHaveBeenCalledWith({
      url: "https://upstash.example.io",
      token: "upstash-token",
    });
  });

  it("retombe en mémoire sans aucune paire configurée", async () => {
    const { isRedisRateLimitEnabled } = await import("./rateLimit.js");

    expect(isRedisRateLimitEnabled()).toBe(false);
    expect(redisConstructor).not.toHaveBeenCalled();
  });
});
