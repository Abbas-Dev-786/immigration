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

async function expectNoHorizontalOverflow(
  page: Page,
  context: string
): Promise<void> {
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const root = document.documentElement
          return Math.max(root.scrollWidth, document.body.scrollWidth) -
            root.clientWidth
        }),
      { message: `${context}: page must not overflow horizontally` }
    )
    .toBeLessThanOrEqual(0)
}

async function expectWorkspaceLayout(
  page: Page,
  expected: "stacked" | "two-pane",
  context: string
): Promise<void> {
  const shell = page.locator('[data-slot="workspace-shell"]')
  const evidence = page.getByRole("region", {
    name: "Evidence canvas",
    exact: true,
  })
  const inspector = page.getByRole("region", {
    name: "Candidate inspector",
    exact: true,
  })

  await expect(shell).toBeVisible()
  await expect(evidence).toBeVisible()
  await expect(inspector).toBeVisible()

  await expect
    .poll(
      async () =>
        shell.evaluate((element) =>
          getComputedStyle(element)
            .gridTemplateColumns.split(/\s+/)
            .filter(Boolean).length
        ),
      { message: `${context}: expected ${expected} workspace columns` }
    )
    .toBe(expected === "two-pane" ? 2 : 1)

  await expect
    .poll(
      async () => {
        const evidenceBox = await evidence.boundingBox()
        const inspectorBox = await inspector.boundingBox()
        if (evidenceBox === null || inspectorBox === null) return false
        if (expected === "two-pane") {
          return inspectorBox.x >= evidenceBox.x + evidenceBox.width - 1
        }
        return inspectorBox.y >= evidenceBox.y + evidenceBox.height - 1
      },
      { message: `${context}: panes must follow the ${expected} layout` }
    )
    .toBe(true)

  await expectNoHorizontalOverflow(page, context)
}

test("reviewer cross-examines, rejects, and downloads a proof pack", async ({
  page,
}) => {
  test.setTimeout(420_000)

  await page.setViewportSize({ width: 390, height: 844 })
  await signUp(page)
  await page.getByRole("button", { name: "Load synthetic demo case" }).click()
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]+/, { timeout: 60_000 })
  await expectWorkspaceLayout(page, "stacked", "mobile before analysis")

  // Mobile opens on the scannable Candidates view; Graph remains one tap away.
  await expect(
    page.getByRole("tab", { name: "Candidates", exact: true })
  ).toHaveAttribute("aria-selected", "true")
  await expect(page.getByText("No candidate links yet")).toBeVisible()
  await expect(
    page.getByRole("tab", { name: "Graph", exact: true })
  ).toBeVisible()

  // The primary action lives in the cockpit header and is visible on first paint.
  const runButton = page.getByRole("button", { name: "Run analysis" })
  const runButtonBox = await runButton.boundingBox()
  const viewport = page.viewportSize()
  expect(runButtonBox).not.toBeNull()
  expect(viewport).not.toBeNull()
  expect(runButtonBox!.y).toBeGreaterThanOrEqual(0)
  expect(runButtonBox!.y + runButtonBox!.height).toBeLessThanOrEqual(
    viewport!.height
  )
  await runButton.click()
  await expect(page.getByText(/Last run completed in/)).toBeVisible({
    timeout: 300_000,
  })
  await expectWorkspaceLayout(page, "stacked", "mobile after analysis")

  await page.getByRole("tab", { name: "Candidates", exact: true }).click()
  const table = page.getByRole("table")
  const detail = page.locator('[aria-label="Candidate details"]')
  await table.getByRole("button", { name: pairPattern("D1", "D7") }).click()
  await expect(detail.getByText(/explicit conflict/)).toBeVisible()
  const workflow = page.getByRole("navigation", { name: "Reviewer workflow" })
  await expect(workflow.getByText("Next: Cross-examine")).toBeVisible()
  await expect(
    page.locator('[data-slot="tabs"] + section').getByRole("heading", {
      name: "Evidence tray",
    })
  ).toBeVisible()
  await expectWorkspaceLayout(
    page,
    "stacked",
    "mobile after candidate selection"
  )

  await page.setViewportSize({ width: 768, height: 1024 })
  await expectWorkspaceLayout(
    page,
    "stacked",
    "tablet after candidate selection"
  )

  await page.setViewportSize({ width: 1024, height: 768 })
  await expectWorkspaceLayout(
    page,
    "two-pane",
    "laptop after candidate selection"
  )
  const laptopInspectorWidth = (
    await page
      .getByRole("region", { name: "Candidate inspector", exact: true })
      .boundingBox()
  )?.width
  expect(laptopInspectorWidth).toBeGreaterThan(0)

  const crossExaminationSection = detail.locator(
    'section[aria-label="Adversarial cross-examination"]'
  )
  await detail.getByRole("button", { name: "Cross-examine" }).click()
  const outcome = crossExaminationSection
    .getByText(
      /Validated citations|Argument rejected|No cross-examination generated/
    )
    .first()
  await expect(outcome).toBeVisible({ timeout: 120_000 })
  await expect(
    detail.getByRole("heading", { name: "Prosecutor" })
  ).toBeVisible()
  await expect(workflow.getByText("Next: Record decision")).toBeVisible()

  const outcomeText = (await outcome.textContent()) ?? ""
  const crossExaminationStatus = outcomeText.includes("Validated citations")
    ? "valid"
    : outcomeText.includes("Argument rejected")
      ? "rejected"
      : "not_generated"
  const reasonLocator = crossExaminationSection.locator("p.font-mono").first()
  const crossExaminationReason =
    crossExaminationStatus === "valid" || (await reasonLocator.count()) === 0
      ? null
      : ((await reasonLocator.textContent())?.trim() ?? null)

  await detail.getByRole("button", { name: "Reject" }).click()
  await expect(page.getByText("Decision recorded: Rejected")).toBeVisible({
    timeout: 30_000,
  })
  await expect(workflow.getByText("Next: Export proof pack")).toBeVisible()
  await expectWorkspaceLayout(page, "two-pane", "laptop after decision")

  const downloadPromise = page.waitForEvent("download")
  await page.getByRole("button", { name: "Export" }).click()
  await page.getByRole("menuitem", { name: "Proof pack Markdown" }).click()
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
  expect(proofPack).toContain(`— status: ${crossExaminationStatus}`)
  if (crossExaminationReason !== null) {
    expect(proofPack).toContain(`- reason: ${crossExaminationReason}`)
  }
  expect(proofPack).toContain("Rejected by reviewer")
  expect(proofPack).toContain("Human review decisions")
  expect(proofPack).toContain("Audit artifact — not a legal filing.")

  await page.setViewportSize({ width: 1280, height: 900 })
  await expectWorkspaceLayout(page, "two-pane", "desktop after export")
  const desktopInspectorWidth = (
    await page
      .getByRole("region", { name: "Candidate inspector", exact: true })
      .boundingBox()
  )?.width
  expect(desktopInspectorWidth).toBeGreaterThan(laptopInspectorWidth ?? 0)
})
