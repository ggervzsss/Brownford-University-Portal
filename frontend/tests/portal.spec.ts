import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const password = "Brownford!26";
async function login(page: Page, id: string) {
  await page.goto("/");
  await page.getByLabel("University ID or email").fill(id);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator(".heading")).toContainText("Welcome,");
}
async function logout(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.locator("#username")).toBeVisible();
}
async function scan(page: Page) {
  // Measure the settled text colors after the entrance transition.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    );
  });
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([]);
}
test("sign in, gallery, accessible dashboard and mobile navigation", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#username")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".photo")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByLabel("Next photo").click();
  await expect(page.getByText("University Green")).toBeVisible();
  await scan(page);
  await page.locator("#username").fill("student");
  await page.locator("#password").fill("wrong password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Check your ID");
  await login(page, "student");
  await expect(page.getByText("Introduction to Computing")).toBeVisible();
  await scan(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByLabel("Open navigation").click();
  await page.getByRole("link", { name: "Grades", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Grades" })).toBeVisible();
  await expect(page.getByText("1.50")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
test("registrar creates student, student requests a class, registrar approves and faculty publishes", async ({
  page,
}) => {
  const id = "S-" + Date.now();
  const name = "Demo " + id;
  await login(page, "admin");
  await page.getByText("Academic catalog", { exact: true }).click();
  await expect(page.getByRole("columnheader", { name: "Name" })).toBeVisible();
  await page.getByRole("button", { name: "Extra meetings" }).click();
  await page.getByRole("button", { name: "Add extra meeting" }).click();
  await expect(page.getByRole("dialog").getByLabel("Offering")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByText("People", { exact: true }).click();
  await page.getByRole("button", { name: "Add account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("[name=id]").fill(id);
  await dialog.locator("[name=name]").fill(name);
  await dialog.locator("[name=email]").fill(id + "@example.org");
  await dialog.locator("[name=kind]").selectOption("STUDENT");
  await dialog.locator("[name=program]").selectOption("BSCS");
  await dialog.locator("[name=password]").fill(password);
  await dialog.getByRole("button", { name: "Save account" }).click();
  await expect(dialog).toHaveCount(0);
  await logout(page);
  await login(page, id);
  await page.getByText("View enrollment").click();
  await page.getByRole("button", { name: "Submit enrollment" }).click();
  await expect(page.getByText("Request in review")).toBeVisible();
  await logout(page);
  await login(page, "admin");
  await page.getByText("Review requests").click();
  const row = page.locator(".review").filter({ hasText: name });
  await row.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(row).toHaveCount(0);
  await logout(page);
  await login(page, "faculty");
  await page.getByText("Grading sheet", { exact: true }).click();
  const grade = page.getByRole("row").filter({ hasText: name });
  await grade.locator("select").first().selectOption("1.50");
  await grade.locator("select").last().selectOption("2.00");
  await grade.getByText("Publish").click();
  await expect(
    grade.getByText("1.75", { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await logout(page);
  await login(page, id);
  await page.getByRole("link", { name: "Grades", exact: true }).click();
  await expect(page.getByText("Passed")).toBeVisible();
  await expect(page.getByText("1.75", { exact: true })).toBeVisible();
});
