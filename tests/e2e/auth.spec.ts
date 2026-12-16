import { expect, test } from "@playwright/test";

function uniqueEmail(prefix: string): string {
  return `${prefix}-${String(Date.now())}-${String(Math.floor(Math.random() * 1_000_000))}@example.test`;
}

test("guests are redirected to login and can sign up, sign out and sign in", async ({ page }) => {
  await page.goto("/cases");
  await expect(page).toHaveURL(/\/login/);

  const email = uniqueEmail("e2e-auth");
  const password = "Synthetic!Pass123";

  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/cases/, { timeout: 30_000 });
  await expect(
    page.getByText("Synthetic data demo — do not upload real client records"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/cases/);
});
