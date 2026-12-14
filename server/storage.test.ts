import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./_core/env.js", () => ({ ENV: { blobToken: "" } }));

import { isRemoteDatabaseUrl, storagePut } from "./storage.js";

const ENV_KEYS = [
  "DATABASE_URL",
  "TURSO_DATABASE_URL",
  "ALLOW_LOCAL_UPLOADS",
  "VERCEL",
] as const;

afterEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
});

describe("isRemoteDatabaseUrl", () => {
  it("reconnaît une base Turso distante", () => {
    expect(isRemoteDatabaseUrl("libsql://example.turso.io")).toBe(true);
    expect(isRemoteDatabaseUrl("https://example.turso.io")).toBe(true);
  });

  it("laisse passer les bases locales", () => {
    expect(isRemoteDatabaseUrl(undefined)).toBe(false);
    expect(isRemoteDatabaseUrl("file:local.db")).toBe(false);
    expect(isRemoteDatabaseUrl("http://localhost:8080")).toBe(false);
    expect(isRemoteDatabaseUrl("http://127.0.0.1:8080")).toBe(false);
  });
});

describe("storagePut sans Blob", () => {
  it("refuse un upload local si la base est distante", async () => {
    process.env.TURSO_DATABASE_URL = "libsql://example.turso.io";
    await expect(
      storagePut("gallery/covers/test.png", Buffer.from("x"), "image/png")
    ).rejects.toThrow(/Upload local refusé/);
  });

  it("autorise l'échappatoire explicite ALLOW_LOCAL_UPLOADS=1", async () => {
    process.env.TURSO_DATABASE_URL = "libsql://example.turso.io";
    process.env.ALLOW_LOCAL_UPLOADS = "1";
    const result = await storagePut(
      "gallery/covers/test-guard.png",
      Buffer.from("x"),
      "image/png"
    );
    expect(result.url).toBe("/uploads/gallery/covers/test-guard.png");
  });
});
