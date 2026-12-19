import { expect, test } from "@playwright/test";

const hasSecrets = Boolean(
  process.env.E2E_STUDENT_WEB_URL &&
    process.env.E2E_STUDENT_REG_NO &&
    process.env.E2E_STUDENT_DOB
);

test.describe("Student web smoke", () => {
  test.skip(
    !hasSecrets,
    "Skipping student-web E2E: E2E_STUDENT_WEB_URL / credentials not set"
  );

  test("loads splash and navigates to college selector", async ({ page }) => {
    await page.goto(process.env.E2E_STUDENT_WEB_URL!);
    await expect(page.getByText("My College Bus")).toBeVisible();
    await page.getByRole("button", { name: /continue/i }).click();
    await expect(page.getByText(/choose your college/i)).toBeVisible();
  });
});
