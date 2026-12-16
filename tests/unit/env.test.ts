import { describe, expect, it } from "vitest";

import { parsePublicEnv, parseServerEnv } from "@/lib/env/schema";

const VALID_ENV: Record<string, string> = {
  FIREWORKS_API_KEY: "fw_test_key",
  FIREWORKS_MODEL_ID: "accounts/fireworks/models/glm-5p3-flash",
  FIREWORKS_BASE_URL: "https://api.fireworks.ai/inference/v1",
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  SUPABASE_SECRET_KEY: "sb_secret_test",
};

describe("parseServerEnv", () => {
  it("applies documented defaults when optional limits are unset", () => {
    const env = parseServerEnv(VALID_ENV);

    expect(env.FIREWORKS_MODEL_ID).toBe("accounts/fireworks/models/glm-5p3-flash");
    expect(env.MAX_DOCUMENTS_PER_CASE).toBe(12);
    expect(env.MAX_FILE_SIZE_MB).toBe(10);
    expect(env.MAX_PAGES_PER_DOCUMENT).toBe(3);
    expect(env.MAX_CONCURRENT_DOCUMENTS).toBe(4);
    expect(env.MODEL_REQUEST_TIMEOUT_MS).toBe(60_000);
    expect(env.MODEL_MAX_RETRIES).toBe(2);
  });

  it("coerces numeric overrides", () => {
    const env = parseServerEnv({
      ...VALID_ENV,
      MAX_CONCURRENT_DOCUMENTS: "2",
      MODEL_MAX_RETRIES: "0",
      MODEL_REQUEST_TIMEOUT_MS: "15000",
    });

    expect(env.MAX_CONCURRENT_DOCUMENTS).toBe(2);
    expect(env.MODEL_MAX_RETRIES).toBe(0);
    expect(env.MODEL_REQUEST_TIMEOUT_MS).toBe(15_000);
  });

  it("rejects the auto router as a model id", () => {
    expect(() => parseServerEnv({ ...VALID_ENV, FIREWORKS_MODEL_ID: "auto" })).toThrow(
      /pinned model ID/,
    );
  });

  it("rejects a missing Fireworks API key", () => {
    const withoutKey = { ...VALID_ENV };
    delete withoutKey.FIREWORKS_API_KEY;
    expect(() => parseServerEnv(withoutKey)).toThrow(/FIREWORKS_API_KEY/);
  });

  it("rejects a public-prefixed secret key", () => {
    expect(() =>
      parseServerEnv({ ...VALID_ENV, SUPABASE_SECRET_KEY: "NEXT_PUBLIC_leak" }),
    ).toThrow(/server-only secret/);
  });

  it("rejects out-of-range or non-numeric limits", () => {
    expect(() => parseServerEnv({ ...VALID_ENV, MAX_DOCUMENTS_PER_CASE: "99" })).toThrow(
      /Invalid server environment/,
    );
    expect(() =>
      parseServerEnv({ ...VALID_ENV, MAX_CONCURRENT_DOCUMENTS: "not-a-number" }),
    ).toThrow(/Invalid server environment/);
  });
});

describe("parsePublicEnv", () => {
  it("accepts the public Supabase variables", () => {
    const env = parsePublicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    });
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://example.supabase.co");
  });

  it("rejects a missing publishable key", () => {
    expect(() =>
      parsePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co" }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it("rejects a malformed URL", () => {
    expect(() =>
      parsePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: "not-a-url",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      }),
    ).toThrow(/valid URL/);
  });
});
