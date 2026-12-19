// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ReviewControls } from "@/components/workspace/review-controls"

const { apiRequestMock, refreshMock, toastAddMock } = vi.hoisted(() => ({
  apiRequestMock: vi.fn(),
  refreshMock: vi.fn(),
  toastAddMock: vi.fn(),
}))

vi.mock("@/lib/api-client", () => ({
  ApiClientError: class ApiClientError extends Error {},
  apiRequest: apiRequestMock,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}))

vi.mock("@/components/ui/toast", () => ({
  useToastManager: () => ({ add: toastAddMock }),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("ReviewControls", () => {
  it("reports the recorded review status immediately after the API succeeds", async () => {
    apiRequestMock.mockResolvedValueOnce({
      candidate: { id: "candidate-1", reviewStatus: "rejected_by_reviewer" },
      event: { id: "event-1" },
    })
    const onDecisionRecorded = vi.fn()

    render(
      <ReviewControls
        candidateId="candidate-1"
        reviewStatus="needs_review"
        onDecisionRecorded={onDecisionRecorded}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Reject" }))

    await waitFor(() =>
      expect(onDecisionRecorded).toHaveBeenCalledWith("rejected_by_reviewer")
    )
    expect(refreshMock).toHaveBeenCalled()
  })
})
