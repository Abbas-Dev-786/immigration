import { expect, test, type Page } from "@playwright/test";

function uniqueEmail(prefix: string): string {
  return `${prefix}-${String(Date.now())}-${String(Math.floor(Math.random() * 1_000_000))}@example.test`;
}

/** Pair labels follow canonical mention order (A/B), which is arbitrary relative to doc labels. */
function pairPattern(a: string, b: string): RegExp {
  return new RegExp(`${a} ↔ ${b}|${b} ↔ ${a}`);
}

async function signUp(page: Page): Promise<void> {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(uniqueEmail("e2e-demo"));
  await page.getByLabel("Password").fill("Synthetic!Pass123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/cases/, { timeout: 30_000 });
}

test("synthetic demo case: load → run → accept/reject/defer → audit persists", async ({ page }) => {
  test.setTimeout(420_000);
  await signUp(page);

  await page.getByRole("button", { name: "Load synthetic demo case" }).click();
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]+/, { timeout: 60_000 });

  // Eight synthetic documents are listed in the left rail.
  await expect(
    page.getByRole("list", { name: "Case documents" }).getByRole("listitem"),
  ).toHaveCount(8);

  // Run analysis (concurrent is the default mode) and wait for completion.
  await page.getByRole("button", { name: "Run analysis" }).click();
  await expect(page.getByText(/Run completed in/)).toBeVisible({ timeout: 300_000 });
  await expect(
    page.getByRole("status").filter({ hasText: "8 completed, 0 failed" }),
  ).toBeVisible();

  // Evidence graph: 16 nodes (8 documents + 8 mentions) and 36 edges (28 candidate + 8 source links).
  await expect(page.locator(".react-flow__node")).toHaveCount(16, { timeout: 30_000 });
  await expect(page.locator(".react-flow__edge")).toHaveCount(36, { timeout: 30_000 });

  // Candidates tab: select D1 ↔ D2 and accept it.
  await page.getByRole("tab", { name: /Candidates \(28\)/ }).click();
  const table = page.getByRole("table");
  const detail = page.locator('[aria-label="Candidate details"]');

  await table.getByRole("button", { name: pairPattern("D1", "D2") }).click();
  await expect(detail.getByText("Match ranking score")).toBeVisible();
  await expect(detail.getByText("AI-generated summary")).toBeVisible();
  await expect(detail.getByText("Possible equivalent").first()).toBeVisible();
  await detail.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByText("Decision recorded: Accepted")).toBeVisible({ timeout: 20_000 });
  await expect(detail.getByText("Accepted by reviewer").first()).toBeVisible();

  // Lookalike D1 ↔ D7 shows conflicts → reject with a note.
  await table.getByRole("button", { name: pairPattern("D1", "D7") }).click();
  await expect(detail.getByText(/explicit conflict/)).toBeVisible();
  await detail
    .getByLabel("Reviewer note (optional)")
    .fill("Different date of birth, place and passport number.");
  await detail.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByText("Decision recorded: Rejected")).toBeVisible({ timeout: 20_000 });

  // Ambiguous relationship D5 ↔ D8 → defer with a note.
  await table.getByRole("button", { name: pairPattern("D5", "D8") }).click();
  await detail
    .getByLabel("Reviewer note (optional)")
    .fill("The statement calls Ahmad her brother; other records say father.");
  await detail.getByRole("button", { name: "Defer" }).click();
  await expect(page.getByText("Decision recorded: Deferred")).toBeVisible({ timeout: 20_000 });

  // Audit timeline lists all three decisions with the reviewer note.
  await page.getByRole("tab", { name: "Audit timeline" }).click();
  await expect(page.getByText(new RegExp(`Review: Accepted — (D1 ↔ D2|D2 ↔ D1)`))).toBeVisible();
  await expect(page.getByText(new RegExp(`Review: Rejected — (D1 ↔ D7|D7 ↔ D1)`))).toBeVisible();
  await expect(page.getByText(new RegExp(`Review: Deferred — (D5 ↔ D8|D8 ↔ D5)`))).toBeVisible();
  await expect(page.getByText("Different date of birth, place and passport number.")).toBeVisible();

  // Reload: decisions persisted.
  await page.reload();
  await page.getByRole("tab", { name: /Candidates/ }).click();
  await expect(page.getByRole("table").getByText("Accepted by reviewer")).toBeVisible();
  await expect(page.getByRole("table").getByText("Rejected by reviewer")).toBeVisible();
  await expect(page.getByRole("table").getByText("Deferred").first()).toBeVisible();
});
