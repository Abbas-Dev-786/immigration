import { describe, expect, it } from "vitest";

import { mapAuthErrorMessage } from "@/lib/auth/messages";
import { safeRedirectPath } from "@/lib/auth/redirect";

describe("safeRedirectPath", () => {
  it("allows same-origin absolute paths", () => {
    expect(safeRedirectPath("/cases/abc")).toBe("/cases/abc");
    expect(safeRedirectPath("/cases/abc?tab=graph")).toBe("/cases/abc?tab=graph");
  });

  it("falls back for empty input", () => {
    expect(safeRedirectPath(null)).toBe("/cases");
    expect(safeRedirectPath(undefined)).toBe("/cases");
    expect(safeRedirectPath("")).toBe("/cases");
  });

  it("rejects protocol-relative, absolute and backslash URLs", () => {
    expect(safeRedirectPath("//evil.example")).toBe("/cases");
    expect(safeRedirectPath("https://evil.example")).toBe("/cases");
    expect(safeRedirectPath("/\\evil")).toBe("/cases");
  });

  it("rejects auth pages to avoid redirect loops", () => {
    expect(safeRedirectPath("/login")).toBe("/cases");
    expect(safeRedirectPath("/signup?x=1")).toBe("/cases");
  });
});

describe("mapAuthErrorMessage", () => {
  it("maps known Supabase messages", () => {
    expect(mapAuthErrorMessage("Invalid login credentials")).toBe(
      "Incorrect email or password.",
    );
    expect(mapAuthErrorMessage("User already registered")).toContain("already exists");
  });

  it("never leaks unknown messages", () => {
    expect(mapAuthErrorMessage("some internal detail")).toBe(
      "Authentication failed. Please try again.",
    );
    expect(mapAuthErrorMessage(null)).toBe("Authentication failed. Please try again.");
  });
});
