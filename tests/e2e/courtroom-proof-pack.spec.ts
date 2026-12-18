import { readFile } from "node:fs/promises"
import { expect, test, type Page } from "@playwright/test"

function uniqueEmail(prefix: string): string {
  return `${prefix}-${String(Date.now())}-${String(Math.floor(Math.random() * 1_000_000))}@example.test`
}

/** Pair labels follow canonical mention order (A/B), which is arbitrary relative to doc labels. */
function pairPattern(a: string, b: string): RegExp {
  return new RegExp(`${a} ↔ ${b}|${b} ↔ ${a}`)
}

async function signUp(page: Page): Promise<void> {
  await page.goto("/signup")
  await page.getByLabel("Email").fill(uniqueEmail("e2e-courtroom"))
  await page.getByLabel("Password").fill("Synthetic!Pass123")
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page).toHaveURL(/\/cases/, { timeout: 30_000 })
}

test("reviewer cross-examines, rejects, and downloads a proof pack", async ({
  page,
}) => {
  test.setTimeout(420_000)

  await signUp(page)
  await page.getByRole("button", { name: "Load synthetic demo case" }).click()
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]+/, { timeout: 60_000 })
  await page.getByRole("button", { name: "Run analysis" }).click()
  await expect(page.getByText(/Run completed in/)).toBeVisible({
    timeout: 300_000,
  })

  await page.getByRole("tab", { name: /Candidates/ }).click()
  const table = page.getByRole("table")
  const detail = page.locator('[aria-label="Candidate details"]')
  await table.getByRole("button", { name: pairPattern("D1", "D7") }).click()
  await expect(detail.getByText(/explicit conflict/)).toBeVisible()

  await detail.getByRole("button", { name: "Cross-examine" }).click()
  await expect(
    page.getByText(
      /Validated citations|Argument rejected|No cross-examination generated/
    )
  ).toBeVisible({ timeout: 120_000 })
  await expect(
    detail.getByRole("heading", { name: "Prosecutor" })
  ).toBeVisible()

  await detail.getByRole("button", { name: "Reject" }).click()
  await expect(page.getByText("Decision recorded: Rejected")).toBeVisible({
    timeout: 30_000,
  })

  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("link", { name: "Export proof pack" }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(
    /^identitygraph-proof-pack-[0-9a-f-]{8}\.md$/
  )

  const downloadPath = await download.path()
  if (downloadPath === null) {
    throw new Error("The proof-pack download did not produce a file.")
  }
  const proofPack = await readFile(downloadPath, "utf8")
  expect(proofPack).toContain("# IdentityGraph proof pack")
  expect(proofPack).toContain("Adversarial review")
  expect(proofPack).toContain("Rejected by reviewer")
  expect(proofPack).toContain("Human review decisions")
  expect(proofPack).toContain("Audit artifact — not a legal filing.")
})
