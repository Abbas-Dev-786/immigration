import { describe, expect, it, vi } from "vitest"

import { AppError } from "@/lib/errors"

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(),
}))

import { createServerSupabaseClient } from "@/lib/supabase/server"
import { requireCaseOwner } from "@/lib/auth"

const createServerSupabaseClientMock = vi.mocked(createServerSupabaseClient)

function makeRlsScopedCaseClient(authenticatedUserId: string) {
  return {
    auth: {
      getClaims: async () => ({
        data: {
          claims: {
            sub: authenticatedUserId,
            email: `${authenticatedUserId}@example.test`,
          },
        },
        error: null,
      }),
    },
    from: (table: string) => {
      expect(table).toBe("cases")
      return {
        select: (columns: string) => {
          expect(columns).toBe("*")
          return {
            eq: (column: string, value: string) => {
              expect(column).toBe("id")
              expect(value).toBe("case-1")
              return {
                maybeSingle: async () => ({ data: null, error: null }),
              }
            },
          }
        },
      }
    },
  } as never
}

describe("requireCaseOwner RLS behavior", () => {
  it("returns NOT_FOUND when a different authenticated user cannot see the case through RLS", async () => {
    createServerSupabaseClientMock.mockResolvedValue(
      makeRlsScopedCaseClient("user-2")
    )

    const error = await requireCaseOwner("case-1").then(
      () => null,
      (candidate: unknown) => candidate
    )

    expect(error).toBeInstanceOf(AppError)
    expect(error).toMatchObject({
      code: "NOT_FOUND",
      status: 404,
      message: "The requested case was not found.",
    })
  })
})
