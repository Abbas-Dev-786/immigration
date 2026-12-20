import { readFile } from "node:fs/promises"
import path from "node:path"

import { expect, test, type Page } from "@playwright/test"
import { strFromU8, unzipSync } from "fflate"

import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "../../lib/playbooks/catalog"

const FIXTURE_DIR = path.join(
  process.cwd(),
  "fixtures",
  "synthetic-case",
  "files"
)
const PASSPORT_FIXTURE = path.join(FIXTURE_DIR, "D1-passport-extract.pdf")
const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!

const ANSWERS: Readonly<Record<string, string>> = {
  full_name: "Asha Verma",
  date_of_birth: "1990-03-21",
  passport_number: "X9999999",
  passport_expiry: "2030-05-01",
  purpose_summary: "Study a master's degree in data analytics in Canada.",
  education_background: "BSc Computer Science, 2012",
  employment_background: "Data analyst at Example Ltd for four years",
  available_funds: "About 20 lakh INR",
  funding_source: "Savings and an education loan",
  previous_refusals: "no",
  documents_available: "Passport, transcripts, bank statements",
  institution_and_program: "Example University — MSc Data Analytics",
  study_plan: "The program builds on my analytics experience.",
}

const ASK_STATUS_LABELS: Readonly<Record<string, string>> = {
  answered: "Grounded answer",
  insufficient_evidence: "Insufficient evidence",
  rejected: "Citations rejected",
  not_generated: "Not generated",
}

const FOLLOW_UP_STATUS_LABELS: Readonly<Record<string, string>> = {
  valid: "Follow-ups ready",
  rejected: "Citations rejected",
  not_generated: "Not generated",
}

const RED_TEAM_STATUS_LABELS: Readonly<Record<string, string>> = {
  valid: "Review ready",
  rejected: "Citations rejected",
  not_generated: "Not generated",
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${String(Date.now())}-${String(Math.floor(Math.random() * 1_000_000))}@example.test`
}

async function signUp(page: Page): Promise<void> {
  await page.goto("/signup")
  await page.getByLabel("Email").fill(uniqueEmail("e2e-stunners"))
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
          return (
            Math.max(root.scrollWidth, document.body.scrollWidth) -
            root.clientWidth
          )
        }),
      { message: `${context}: page must not overflow horizontally` }
    )
    .toBeLessThanOrEqual(0)
}

async function createCase(page: Page, title: string, clientName: string) {
  await page.getByRole("button", { name: "New case" }).click()
  await page.getByLabel("Title").fill(title)
  await page.getByLabel("Client name (optional)").fill(clientName)
  await page
    .getByLabel("Client email (optional)")
    .fill(`${clientName.toLowerCase().replace(/\s+/g, ".")}@example.test`)
  await page.getByLabel("Starter playbook").selectOption(DEFAULT_PLAYBOOK_KEY)
  await page.getByRole("button", { name: "Create case" }).click()
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]+/, { timeout: 60_000 })
  return page.url()
}

async function completeIntake(page: Page): Promise<void> {
  const intakePanel = page.locator('[aria-label="Client intake"]')
  await intakePanel
    .getByRole("button", { name: "Create client intake link" })
    .click()
  const intakeUrl = await intakePanel
    .getByRole("textbox", { name: "Client intake link" })
    .inputValue()

  const intakePage = await page.context().newPage()
  await intakePage.goto(intakeUrl)
  await intakePage.getByRole("button", { name: "Start interview" }).click()
  for (const [index, question] of playbook.questions.entries()) {
    await expect(
      intakePage.getByRole("heading", { name: question.prompt })
    ).toBeVisible({ timeout: 30_000 })
    const input = intakePage.getByLabel("Your answer")
    if (question.type === "boolean" || question.type === "single_select") {
      await input.selectOption(ANSWERS[question.key] ?? "")
    } else {
      await input.fill(ANSWERS[question.key] ?? "")
    }
    const isLast = index === playbook.questions.length - 1
    await intakePage
      .getByRole("button", { name: isLast ? "Submit interview" : "Continue" })
      .click()
  }
  await expect(
    intakePage.getByRole("heading", { name: "Interview submitted", level: 1 })
  ).toBeVisible({ timeout: 180_000 })
  await intakePage.close()
  await page.reload()
}

async function uploadPassport(page: Page): Promise<void> {
  const checklist = page.locator('[aria-label="Client document checklist"]')
  await checklist
    .getByRole("button", { name: "Create client upload link" })
    .click()
  const uploadUrl = await checklist
    .getByRole("textbox", { name: "Client upload link" })
    .inputValue()
  const uploadPage = await page.context().newPage()
  await uploadPage.goto(uploadUrl)
  await uploadPage
    .locator(
      'input[type="file"][aria-label="Upload files for Passport bio page"]'
    )
    .setInputFiles(PASSPORT_FIXTURE)
  await expect(
    uploadPage.getByRole("list", {
      name: "Uploaded files for Passport bio page",
    })
  ).toContainText("D1-passport-extract.pdf", { timeout: 60_000 })
  await uploadPage.close()
  await page.reload()
}

test("judge story: follow-ups → grounded Q&A → Evidence Lens → Red Team → ZIP → reuse", async ({
  page,
}) => {
  test.setTimeout(840_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await signUp(page)
  const firstCaseUrl = await createCase(
    page,
    "Asha — Hackathon stunner E2E",
    "Asha Verma"
  )

  await completeIntake(page)

  const matrix = page.locator('[aria-label="Case evidence matrix"]')
  const followUps = page.locator(
    '[aria-label="Adaptive follow-up interview"]'
  )
  const ask = page.locator('[aria-label="Ask the case"]')
  const reuse = page.locator('[aria-label="Document reuse alerts"]')
  const redTeam = page.locator('[aria-label="Pre-submission Red Team"]')
  const trust = page.locator('[aria-label="AI trust and telemetry"]')
  await expect(matrix).toBeVisible()
  await expect(followUps).toBeVisible()
  await expect(ask).toBeVisible()
  await expect(reuse).toBeVisible()
  await expect(redTeam).toBeVisible()
  await expect(trust).toBeVisible()
  await expect(
    reuse.getByText(/No identical document fingerprints/i)
  ).toBeVisible()

  const followUpResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/intake/follow-ups") &&
      response.request().method() === "POST"
  )
  await followUps
    .getByRole("button", { name: "Generate follow-ups" })
    .click()
  const followUpResponse = await followUpResponsePromise
  expect(followUpResponse.status()).toBe(201)
  const followUpBody = (await followUpResponse.json()) as {
    round: { status: string; follow_ups: Array<{ question?: string }> }
  }
  await expect(
    followUps
      .getByText(FOLLOW_UP_STATUS_LABELS[followUpBody.round.status] ?? "", {
        exact: true,
      })
      .first()
  ).toBeVisible()
  if (followUpBody.round.status === "valid") {
    const firstQuestion = followUpBody.round.follow_ups[0]?.question
    if (typeof firstQuestion === "string") {
      await expect(followUps.getByText(firstQuestion)).toBeVisible()
    }
  }

  const askResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/ask") && response.request().method() === "POST"
  )
  await ask
    .getByLabel("Question about this case")
    .fill("Which required checklist items are still missing?")
  await ask.getByRole("button", { name: "Ask case" }).click()
  const askResponse = await askResponsePromise
  expect(askResponse.status()).toBe(201)
  const askBody = (await askResponse.json()) as {
    question: { status: string; answer: string | null; citations: unknown[] }
  }
  await expect(
    ask
      .getByText(ASK_STATUS_LABELS[askBody.question.status] ?? "", {
        exact: true,
      })
      .first()
  ).toBeVisible()
  if (askBody.question.status === "answered") {
    await expect(
      ask.getByRole("list", { name: "Answer sources" })
    ).toBeVisible()
  }

  await uploadPassport(page)
  await page.getByRole("button", { name: "Run analysis" }).click()
  await expect(page.getByText(/Last run (completed|partial) in/)).toBeVisible({
    timeout: 360_000,
  })

  const nameEvidence = matrix.getByRole("button", {
    name: "Inspect Full name evidence from D1-passport-extract.pdf",
  })
  await expect(nameEvidence).toBeVisible({ timeout: 30_000 })
  await nameEvidence.click()
  const lens = matrix.getByRole("region", { name: "Evidence lens" })
  await expect(lens).toBeVisible()
  await expect(lens.getByText("Client said")).toBeVisible()
  await expect(lens.getByText("Document says")).toBeVisible()
  await expect(lens.getByText("Asha Verma")).toBeVisible()
  await expect(lens).toContainText(/MARYAM/i)
  await expect(lens).toContainText(/RAHIMI/i)

  const redTeamResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/red-team") &&
      response.request().method() === "POST"
  )
  await redTeam.getByRole("button", { name: "Run Red Team review" }).click()
  const redTeamResponse = await redTeamResponsePromise
  expect(redTeamResponse.status()).toBe(201)
  const redTeamBody = (await redTeamResponse.json()) as {
    review: { status: string }
  }
  await expect(
    redTeam
      .getByText(RED_TEAM_STATUS_LABELS[redTeamBody.review.status] ?? "", {
        exact: true,
      })
      .first()
  ).toBeVisible()
  if (redTeamBody.review.status === "valid") {
    await expect(
      redTeam.getByRole("heading", { name: "Advocate" })
    ).toBeVisible()
    await expect(
      redTeam.getByRole("heading", { name: "Challenger" })
    ).toBeVisible()
  }
  await expect(redTeam.getByText("Non-legal review")).toBeVisible()

  const downloadPromise = page.waitForEvent("download")
  await page
    .getByRole("link", { name: "Download review packet ZIP" })
    .click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(
    /^identitygraph-review-packet-[0-9a-f-]{8}\.zip$/
  )
  const downloadPath = await download.path()
  if (downloadPath === null) throw new Error("Review packet ZIP had no path")
  const zipEntries = unzipSync(new Uint8Array(await readFile(downloadPath)))
  const zipNames = Object.keys(zipEntries)
  expect(zipNames).toEqual(
    expect.arrayContaining([
      "review-packet/README.md",
      "review-packet/manifest.json",
      "review-packet/reports/intake-brief.md",
      "review-packet/reports/qa-report.md",
      "review-packet/reports/preparation-manifest.md",
      "review-packet/reports/audit-trail.md",
      "review-packet/documents/originals/D1-passport-extract.pdf",
    ])
  )
  expect(strFromU8(zipEntries["review-packet/README.md"]!)).toContain(
    "not legal advice"
  )
  if (redTeamBody.review.status === "valid") {
    expect(zipNames).toContain("review-packet/reports/red-team.md")
  }

  const redTeamTelemetry = trust
    .locator("dl > div")
    .filter({ hasText: "Red Team reviews" })
  const expectedRedTeamMetric =
    redTeamBody.review.status === "valid"
      ? "1 total · 1 valid"
      : "1 total · 0 valid"
  await expect(redTeamTelemetry).toContainText(expectedRedTeamMetric, {
    timeout: 30_000,
  })
  await expect(trust.getByText("Run history (1)")).toBeVisible()
  await expect(
    trust.getByText("Pinned model", { exact: true }).first()
  ).toBeVisible()
  await expectNoHorizontalOverflow(page, "mobile stunner case workspace")
  await page.screenshot({
    path: "test-results/hackathon-stunners-mobile.png",
    fullPage: true,
  })

  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(matrix).toBeVisible()
  await expect(redTeam).toBeVisible()
  await expect(trust).toBeVisible()
  await expectNoHorizontalOverflow(page, "desktop stunner case workspace")
  await page.screenshot({
    path: "test-results/hackathon-stunners-desktop.png",
    fullPage: true,
  })

  await page.goto("/cases")
  const secondCaseUrl = await createCase(
    page,
    "Rohan — Reuse check E2E",
    "Rohan Mehta"
  )
  await uploadPassport(page)

  await page.goto(firstCaseUrl)
  const reuseAfter = page.locator('[aria-label="Document reuse alerts"]')
  await expect(
    reuseAfter.getByText("Same file fingerprint appears in 2 cases")
  ).toBeVisible({ timeout: 30_000 })
  await expect(
    reuseAfter.getByRole("link", { name: /Rohan — Reuse check E2E/ })
  ).toHaveAttribute("href", new URL(secondCaseUrl).pathname)
})
