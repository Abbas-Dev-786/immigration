import { describe, expect, it } from "vitest"

import {
  generatePortalToken,
  hashPortalToken,
  isUploadLinkUsable,
  portalLinkExpiry,
} from "@/lib/portal/tokens"

describe("portal tokens", () => {
  it("generates high-entropy URL-safe tokens", () => {
    const first = generatePortalToken()
    const second = generatePortalToken()

    expect(first).not.toBe(second)
    expect(first).toMatch(/^[A-Za-z0-9_-]{43,}$/)
    expect(second).toMatch(/^[A-Za-z0-9_-]{43,}$/)
  })

  it("stores only a deterministic SHA-256 hash of the token", () => {
    const token = "example-portal-token"
    const first = hashPortalToken(token)
    const second = hashPortalToken(token)

    expect(first).toBe(second)
    expect(first).toMatch(/^[0-9a-f]{64}$/)
    expect(first).not.toContain(token)
  })

  it("accepts only unrevoked, unexpired links", () => {
    const now = new Date("2026-12-20T10:00:00.000Z")

    expect(
      isUploadLinkUsable(
        { expires_at: "2026-12-21T10:00:00.000Z", revoked_at: null },
        now
      )
    ).toBe(true)
    expect(
      isUploadLinkUsable(
        { expires_at: "2026-12-20T10:00:00.000Z", revoked_at: null },
        now
      )
    ).toBe(false)
    expect(
      isUploadLinkUsable(
        {
          expires_at: "2026-12-21T10:00:00.000Z",
          revoked_at: "2026-12-20T09:00:00.000Z",
        },
        now
      )
    ).toBe(false)
  })

  it("calculates an expiry timestamp from a supplied clock", () => {
    const now = new Date("2026-12-20T10:00:00.000Z")
    expect(portalLinkExpiry(now, 14)).toBe("2027-01-03T10:00:00.000Z")
  })
})
