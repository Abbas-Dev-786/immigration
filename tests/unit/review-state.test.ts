import { describe, expect, it } from "vitest";

import { isAppError } from "@/lib/errors";
import { nextReviewStatus } from "@/lib/review";
import type { ReviewAction, ReviewStatus } from "@/lib/supabase/database.types";

function expectNoOp(current: ReviewStatus, action: ReviewAction): void {
  try {
    nextReviewStatus(current, action);
    throw new Error("Expected NO_OP_TRANSITION");
  } catch (error) {
    expect(isAppError(error)).toBe(true);
    if (isAppError(error)) expect(error.code).toBe("NO_OP_TRANSITION");
  }
}

describe("nextReviewStatus", () => {
  it("maps actions from needs_review", () => {
    expect(nextReviewStatus("needs_review", "accepted")).toBe("accepted_by_reviewer");
    expect(nextReviewStatus("needs_review", "rejected")).toBe("rejected_by_reviewer");
    expect(nextReviewStatus("needs_review", "deferred")).toBe("deferred");
    expectNoOp("needs_review", "reopened");
  });

  it("rejects a no-op decision in a decided state", () => {
    expectNoOp("accepted_by_reviewer", "accepted");
    expectNoOp("rejected_by_reviewer", "rejected");
    expectNoOp("deferred", "deferred");
  });

  it("allows changing a decision (append-only history)", () => {
    expect(nextReviewStatus("accepted_by_reviewer", "rejected")).toBe("rejected_by_reviewer");
    expect(nextReviewStatus("accepted_by_reviewer", "deferred")).toBe("deferred");
    expect(nextReviewStatus("deferred", "accepted")).toBe("accepted_by_reviewer");
    expect(nextReviewStatus("rejected_by_reviewer", "accepted")).toBe("accepted_by_reviewer");
  });

  it("reopens a decided candidate back to needs_review", () => {
    expect(nextReviewStatus("accepted_by_reviewer", "reopened")).toBe("needs_review");
    expect(nextReviewStatus("rejected_by_reviewer", "reopened")).toBe("needs_review");
    expect(nextReviewStatus("deferred", "reopened")).toBe("needs_review");
  });
});
