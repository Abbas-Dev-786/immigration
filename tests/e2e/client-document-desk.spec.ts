import { readFile } from "node:fs/promises"
import path from "node:path"

import { expect, test, type Page } from "@playwright/test"

const FIXTURE_DIR = path.join(
  process.cwd(),
  "fixtures",
  "synthetic-case",
  "files"
)

function fixture(name: string): string {
  return path.join(FIXTURE_DIR, name)
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${String(Date.now())}-${String(Math.floor(Math.random() * 1_000_000))}@example.test`
}

async function signUp(page: Page): Promise<void> {
  await page.goto("/signup")
  await page.getByLabel("Email").fill(uniqueEmail("e2e-document-desk"))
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

async function uploadToItem(
  portalPage: Page,
  itemTitle: string,
  filenames: readonly string[]
): Promise<void> {
  const input = portalPage.locator(
    `input[type="file"][aria-label="Upload files for ${itemTitle}"]`
  )
  await input.setInputFiles(filenames.map(fixture))
  const list = portalPage.getByRole("list", {
    name: `Uploaded files for ${itemTitle}`,
  })
  await expect(list).toBeVisible({ timeout: 60_000 })
  for (const filename of filenames) {
    await expect(list).toContainText(filename)
  }
}

test("consultant collects, prepares, QAs, reminds, and exports a client packet", async ({
  page,
}) => {
  test.setTimeout(720_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await signUp(page)

  await page.getByRole("button", { name: "New case" }).click()
  await page.getByLabel("Title").fill("Asha — E2E document desk")
  await page.getByLabel("Client name (optional)").fill("Asha Verma")
  await page.getByLabel("Client email (optional)").fill("asha.e2e@example.test")
  await page.getByLabel("Client phone (optional)").fill("+91 99999 00000")
  await page
    .getByLabel("Starter checklist")
    .selectOption("canada-study-permit-starter")
  await page.getByRole("button", { name: "Create case" }).click()
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]+/, { timeout: 60_000 })

  const checklist = page.locator('[aria-label="Client document checklist"]')
  await expect(checklist).toBeVisible()
  await expect(checklist.getByText("Asha Verma")).toBeVisible()
  await expect(
    checklist.getByRole("listitem").filter({ hasText: "Passport bio page" })
  ).toBeVisible()
  await expectNoHorizontalOverflow(page, "mobile consultant checklist")

  await page.getByRole("button", { name: "Create client upload link" }).click()
  const linkInput = page.getByRole("textbox", { name: "Client upload link" })
  await expect(linkInput).toBeVisible()
  const uploadUrl = await linkInput.inputValue()
  expect(uploadUrl).toMatch(/\/upload\/[A-Za-z0-9_-]{40,}$/)

  const portalPage = await page.context().newPage()
  await portalPage.setViewportSize({ width: 390, height: 844 })
  await portalPage.goto(uploadUrl)
  await expect(
    portalPage.getByRole("heading", { name: "Upload your documents" })
  ).toBeVisible()
  await expect(portalPage.getByText("Asha — E2E document desk")).toBeVisible()
  await expectNoHorizontalOverflow(portalPage, "mobile public upload portal")

  await uploadToItem(portalPage, "Passport bio page", [
    "D1-passport-extract.pdf",
  ])
  await uploadToItem(portalPage, "Academic transcripts and certificates", [
    "D3-previous-application.pdf",
    "D6-government-record.pdf",
  ])
  await uploadToItem(portalPage, "Language test result", [
    "D5-family-attestation.pdf",
    "D8-supporting-statement.txt",
  ])
  await portalPage.close()

  await page.reload()
  await expect(checklist).toBeVisible()
  await expect(checklist.getByText("D1-passport-extract.pdf")).toBeVisible()
  await expect(checklist.getByText("D8-supporting-statement.txt")).toBeVisible()

  const academicRow = checklist
    .getByRole("listitem")
    .filter({ hasText: "Academic transcripts and certificates" })
  await academicRow
    .getByRole("button", {
      name: "Approve Academic transcripts and certificates",
    })
    .click()
  await expect(academicRow.getByText("Approved")).toBeVisible()
  await academicRow
    .getByRole("button", {
      name: "Reopen Academic transcripts and certificates",
    })
    .click()
  await expect(academicRow.getByText("Received")).toBeVisible()

  await checklist.getByRole("button", { name: "Email reminder" }).click()
  await expect(
    checklist.getByRole("link", { name: "Open email draft" })
  ).toHaveAttribute("href", /^mailto:/)

  const preparation = page.locator('[aria-label="File preparation"]')
  await expect(preparation).toBeVisible()
  await preparation.getByRole("button", { name: "Prepare files" }).click()
  await expect(
    preparation.getByText(
      /03-academic-transcripts-and-certificates__package-v1\.pdf/
    )
  ).toBeVisible({ timeout: 120_000 })

  const manifestDownloadPromise = page.waitForEvent("download")
  await preparation.getByRole("link", { name: /Download manifest/i }).click()
  const manifestDownload = await manifestDownloadPromise
  const manifestPath = await manifestDownload.path()
  if (manifestPath === null)
    throw new Error("Manifest download produced no file")
  const manifest = await readFile(manifestPath, "utf8")
  const plainManifest = manifest.replace(/\\_/g, "_")
  expect(plainManifest).toContain(
    "03-academic-transcripts-and-certificates__package-v1.pdf"
  )
  expect(plainManifest).toContain("D3-previous-application.pdf")
  expect(plainManifest).toContain("Original uploads remain unchanged")

  await page.getByRole("button", { name: "Run analysis" }).click()
  await expect(page.getByText(/Last run (completed|partial) in/)).toBeVisible({
    timeout: 360_000,
  })

  const qa = page.locator('[aria-label="Packet QA"]')
  await expect(qa).toBeVisible()
  await qa.getByRole("button", { name: "Run QA checks" }).click()
  await expect(
    qa.getByText(/Relationship claim differs between/).first()
  ).toBeVisible({ timeout: 60_000 })
  await expect(qa.getByText(/Missing required document/).first()).toBeVisible()

  const relationshipTitle =
    "Relationship claim differs between D5-family-attestation.pdf and D8-supporting-statement.txt"
  const relationshipFinding = qa
    .locator("li")
    .filter({ hasText: relationshipTitle })
  const resolveResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/qa/") &&
      response.request().method() === "PATCH" &&
      response.ok()
  )
  await relationshipFinding
    .getByRole("button", { name: /^Resolve Relationship claim differs/ })
    .click()
  await resolveResponsePromise
  await expect(
    relationshipFinding.getByText("Resolved", { exact: true })
  ).toBeVisible()

  const qaReportLink = qa.getByRole("link", { name: /Download QA report/i })
  const qaReportHref = await qaReportLink.getAttribute("href")
  expect(qaReportHref).toMatch(
    /\/api\/cases\/[0-9a-f-]+\/qa-report\?format=md$/
  )
  const qaReportResponse = await page.request.get(qaReportHref ?? "")
  expect(qaReportResponse.ok()).toBe(true)
  expect(qaReportResponse.headers()["content-disposition"]).toContain(
    'attachment; filename="qa-report-'
  )
  const qaReport = await qaReportResponse.text()
  expect(qaReport).toContain("# Packet QA report")
  expect(qaReport).toContain("Relationship claim differs")
  expect(qaReport).toContain("not legal advice")
  expect(qaReport).toContain("- Status: resolved")

  await page.getByRole("tab", { name: "Audit" }).click()
  await expect(page.getByText("Client reminder prepared")).toBeVisible()
  await expect(page.getByText("Documents prepared")).toBeVisible()
  await expect(
    page.getByText("Packet QA checks completed").first()
  ).toBeVisible()
  await expect(page.getByText(/Client document uploaded/).first()).toBeVisible()

  await expectNoHorizontalOverflow(
    page,
    "mobile document desk after full workflow"
  )
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(checklist).toBeVisible()
  await expect(preparation).toBeVisible()
  await expect(qa).toBeVisible()
  await expectNoHorizontalOverflow(
    page,
    "desktop document desk after full workflow"
  )
})
