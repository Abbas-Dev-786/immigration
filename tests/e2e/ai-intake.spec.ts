import path from "node:path"

import { expect, test, type Page } from "@playwright/test"

import { DEFAULT_PLAYBOOK_KEY, getPlaybook } from "../../lib/playbooks/catalog"

const FIXTURE_DIR = path.join(
  process.cwd(),
  "fixtures",
  "synthetic-case",
  "files"
)
const playbook = getPlaybook(DEFAULT_PLAYBOOK_KEY)!

const ANSWERS: Readonly<Record<string, string>> = {
  full_name: "Asha Verma",
  date_of_birth: "1990-03-21",
  passport_number: "X9999999",
  passport_expiry: "2030-05-01",
  purpose_summary: "Study a master's degree in data analytics in Canada.",
  education_background: "BSc Computer Science, 2012",
  employment_background: "Data analyst at Example Ltd for four years",
  available_funds: "INR 25,00,000",
  funding_source: "Savings and an education loan",
  previous_refusals: "no",
  documents_available: "Passport, transcripts, bank statements",
  institution_and_program: "Example University — MSc Data Analytics",
  study_plan: "The program builds on my analytics experience.",
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${String(Date.now())}-${String(Math.floor(Math.random() * 1_000_000))}@example.test`
}

async function signUp(page: Page): Promise<void> {
  await page.goto("/signup")
  await page.getByLabel("Email").fill(uniqueEmail("e2e-ai-intake"))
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

test("playbook intake produces a consultant brief and answer-to-document QA", async ({
  page,
}) => {
  test.setTimeout(720_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await signUp(page)

  await page.getByRole("button", { name: "New case" }).click()
  await page.getByLabel("Title").fill("Asha — AI intake E2E")
  await page.getByLabel("Client name (optional)").fill("Asha Verma")
  await page
    .getByLabel("Client email (optional)")
    .fill("asha.intake@example.test")
  await page.getByLabel("Client phone (optional)").fill("+91 99999 00000")
  await page.getByLabel("Starter playbook").selectOption(DEFAULT_PLAYBOOK_KEY)
  await page.getByRole("button", { name: "Create case" }).click()
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]+/, { timeout: 60_000 })

  const intakePanel = page.locator('[aria-label="Client intake"]')
  await expect(intakePanel).toBeVisible()
  await expect(intakePanel.getByText(playbook.name)).toBeVisible()
  await expect(intakePanel.getByText("No link created")).toBeVisible()
  await expectNoHorizontalOverflow(page, "mobile consultant intake panel")

  await intakePanel
    .getByRole("button", { name: "Create client intake link" })
    .click()
  const intakeLink = intakePanel.getByRole("textbox", {
    name: "Client intake link",
  })
  await expect(intakeLink).toBeVisible()
  const intakeUrl = await intakeLink.inputValue()
  expect(intakeUrl).toMatch(/\/intake\/[A-Za-z0-9_-]{40,}$/)

  const intakePage = await page.context().newPage()
  await intakePage.setViewportSize({ width: 390, height: 844 })
  await intakePage.goto(intakeUrl)
  await expect(
    intakePage.getByRole("heading", { name: "Before you begin" })
  ).toBeVisible()
  await expect(intakePage.getByText(playbook.name)).toBeVisible()
  await expect(intakePage.getByText("Asha — AI intake E2E")).toBeVisible()
  await expectNoHorizontalOverflow(intakePage, "mobile public intake welcome")
  await intakePage.getByRole("button", { name: "Start interview" }).click()

  for (const [index, question] of playbook.questions.entries()) {
    await expect(
      intakePage.getByRole("heading", { name: question.prompt })
    ).toBeVisible({ timeout: 30_000 })
    await expect(
      intakePage.getByText(
        `Question ${String(index + 1)} of ${String(playbook.questions.length)}`
      )
    ).toBeVisible()

    const answer = ANSWERS[question.key]
    expect(answer, `missing E2E answer for ${question.key}`).toBeDefined()
    const input = intakePage.getByLabel("Your answer")
    if (question.type === "boolean" || question.type === "single_select") {
      await input.selectOption(answer ?? "")
    } else {
      await input.fill(answer ?? "")
    }

    const isLast = index === playbook.questions.length - 1
    await intakePage
      .getByRole("button", { name: isLast ? "Submit interview" : "Continue" })
      .click()
  }

  await expect(
    intakePage.getByRole("heading", { name: "Interview submitted", level: 1 })
  ).toBeVisible({ timeout: 180_000 })
  await expect(
    intakePage.getByText("Case brief", { exact: true })
  ).toBeVisible()
  await expect(
    intakePage.getByText(
      "Your answers are saved. Your consultant will review them."
    )
  ).toBeVisible()
  await expectNoHorizontalOverflow(
    intakePage,
    "mobile public intake completion"
  )
  await intakePage.close()

  await page.reload()
  await expect(intakePanel).toBeVisible()
  await expect(
    intakePanel.getByText("Completed", { exact: true })
  ).toBeVisible()
  await expect(intakePanel.getByText("AI brief ready")).toBeVisible()
  await intakePanel.getByText("View all 13 client answers").click()
  const answerList = intakePanel.getByRole("list", {
    name: "Client intake answers",
  })
  await expect(answerList).toContainText("Asha Verma")
  await expect(answerList).toContainText("X9999999")
  await expect(
    intakePanel.getByRole("heading", { name: "AI-generated case brief" })
  ).toBeVisible()

  const checklist = page.locator('[aria-label="Client document checklist"]')
  await checklist
    .getByRole("button", { name: "Create client upload link" })
    .click()
  const uploadLink = checklist.getByRole("textbox", {
    name: "Client upload link",
  })
  await expect(uploadLink).toBeVisible()
  const uploadUrl = await uploadLink.inputValue()

  const uploadPage = await page.context().newPage()
  await uploadPage.goto(uploadUrl)
  const fileInput = uploadPage.locator(
    'input[type="file"][aria-label="Upload files for Passport bio page"]'
  )
  await fileInput.setInputFiles(
    path.join(FIXTURE_DIR, "D1-passport-extract.pdf")
  )
  await expect(
    uploadPage.getByRole("list", {
      name: "Uploaded files for Passport bio page",
    })
  ).toContainText("D1-passport-extract.pdf", { timeout: 60_000 })
  await uploadPage.close()

  await page.reload()
  await page.getByRole("button", { name: "Run analysis" }).click()
  await expect(page.getByText(/Last run (completed|partial) in/)).toBeVisible({
    timeout: 300_000,
  })

  const qa = page.locator('[aria-label="Packet QA"]')
  await qa.getByRole("button", { name: "Run QA checks" }).click()
  await expect(
    qa.getByText(/Name in intake differs from D1-passport-extract\.pdf/).first()
  ).toBeVisible({ timeout: 60_000 })
  await expect(
    qa
      .getByText(
        /Passport number in intake differs from D1-passport-extract\.pdf/
      )
      .first()
  ).toBeVisible()
  await expect(
    qa
      .getByText(
        /Passport expiry in intake differs from D1-passport-extract\.pdf/
      )
      .first()
  ).toBeVisible()

  await page.getByRole("tab", { name: "Audit" }).click()
  await expect(page.getByText("Client intake link created")).toBeVisible()
  await expect(
    page.getByText("Client intake interview completed")
  ).toBeVisible()

  await expectNoHorizontalOverflow(page, "mobile consultant after intake QA")
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(intakePanel).toBeVisible()
  await expect(qa).toBeVisible()
  await expectNoHorizontalOverflow(page, "desktop consultant after intake QA")
})
