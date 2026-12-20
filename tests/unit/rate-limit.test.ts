import { describe, expect, it } from "vitest"

import { SlidingWindowRateLimiter } from "@/lib/rate-limit"

describe("SlidingWindowRateLimiter", () => {
  it("allows requests up to the limit and reports retry timing", () => {
    let now = 1_000
    const limiter = new SlidingWindowRateLimiter(() => now)

    expect(limiter.check("token", { limit: 2, windowMs: 1_000 }).allowed).toBe(
      true
    )
    now = 1_100
    expect(limiter.check("token", { limit: 2, windowMs: 1_000 }).allowed).toBe(
      true
    )
    now = 1_200
    const blocked = limiter.check("token", { limit: 2, windowMs: 1_000 })
    expect(blocked.allowed).toBe(false)
    expect(blocked.remaining).toBe(0)
    expect(blocked.retryAfterMs).toBe(800)

    now = 2_001
    expect(limiter.check("token", { limit: 2, windowMs: 1_000 }).allowed).toBe(
      true
    )
  })

  it("keeps separate buckets per key", () => {
    const now = 1_000
    const limiter = new SlidingWindowRateLimiter(() => now)
    expect(limiter.check("a", { limit: 1, windowMs: 1_000 }).allowed).toBe(true)
    expect(limiter.check("a", { limit: 1, windowMs: 1_000 }).allowed).toBe(
      false
    )
    expect(limiter.check("b", { limit: 1, windowMs: 1_000 }).allowed).toBe(true)
  })
})
