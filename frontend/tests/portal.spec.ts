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
  await expect(
    page.getByText("Grades appear after faculty publication."),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
test("publish a two-term curriculum and progress from registration to released results", async ({
  page,
}) => {
  test.setTimeout(150000);
  const seed = Date.now().toString().slice(-8);
  const code = "QA" + seed,
    course = "C" + seed,
    next = "N" + seed,
    plan = "P" + seed,
    section = "A" + seed;
  const teacher = "fac" + seed,
    student = "stu" + seed;
  const dialog = page.getByRole("dialog");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const nav = (name: string) =>
    page
      .getByRole("navigation")
      .getByRole("link", { name, exact: true })
      .click();
  const field = (name: string) => dialog.locator("[name=" + name + "]");
  async function done(name = "Save changes") {
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
  async function file(name: string, format: string) {
    const result = page.waitForEvent("download");
    await button("Download " + name + " " + format).click();
    const download = await result;
    expect(download.suggestedFilename()).toMatch(
      new RegExp("[.]" + format + "$", "i"),
    );
    expect(await download.failure()).toBeNull();
    const stream = await download.createReadStream();
    let size = 0;
    for await (const chunk of stream) size += chunk.length;
    expect(size).toBeGreaterThan(50);
  }
  page.on("pageerror", (e) => {
    throw e;
  });
  await login(page, "admin");
  await nav("Academic catalog");
  await button("New program").click();
  await field("id").fill(code);
  await field("name").fill("Applied Sciences " + seed);
  await field("required_units").fill("6");
  await done();
  await button("Courses").click();
  for (const id of [course, next]) {
    await button("New course").click();
    await field("id").fill(id);
    await field("name").fill("Foundations " + id);
    if (id === next) {
      await button("+ Add requirement").click();
      await field("needed0").selectOption(course);
    }
    await done();
  }
  await button("Curricula").click();
  await button("New curriculum").click();
  await field("id").fill(plan);
  await field("name").fill("Science " + seed);
  await field("effective").fill("2026");
  await field("program").selectOption(code);
  await done("Save draft");
  await page
    .getByRole("row")
    .filter({ hasText: plan })
    .getByText("View plan")
    .click();
  for (const [term, id] of [
    ["1", course],
    ["2", next],
  ]) {
    await page.locator("select[name=course]").selectOption(id);
    await page.locator("select[name=semester]").selectOption(term);
    await button("Assign course").click();
    await expect(
      page.getByRole("cell", { name: id, exact: true }),
    ).toBeVisible();
  }
  await button("Activate curriculum").click();
  await done("Confirm");
  await expect(button("New curriculum")).toBeVisible();
  await nav("Sections & schedules");
  await button("New section").click();
  await field("id").fill(section);
  await field("period").selectOption("2026-1");
  await field("curriculum").selectOption(plan);
  await done();
  await nav("People");
  for (const [kind, username] of [
    ["FACULTY", teacher],
    ["STUDENT", student],
  ]) {
    await button("Add account").click();
    await field("first_name").fill("Demo");
    await field("last_name").fill(username);
    await field("username").fill(username);
    await field("email").fill(username + "@example.org");
    await field("password").fill(password);
    await field("kind").selectOption(kind);
    if (kind === "STUDENT") {
      await field("program").selectOption(code);
      await field("admission").fill("2026");
    }
    await done("Create account");
  }
  await nav("Sections & schedules");
  await button(section).click();
  await button("Assign").click();
  await field("faculty").selectOption({
    label:
      "Demo " +
      teacher +
      " · " +
      (await field("faculty")
        .locator("option")
        .filter({ hasText: teacher })
        .innerText()
        .then((t) => t.split(" · ")[1])),
  });
  await field("room0").fill("Room " + seed);
  await field("starts0").fill("10:00");
  await field("ends0").fill("11:00");
  await done("Save schedule");
  await expect(page.getByText("1 of 1 staffed")).toBeVisible();
  await logout(page);
  await login(page, student);
  await nav("Enrollment");
  await button("View courses").click();
  await page.getByRole("checkbox").check();
  await button("Review enrollment").click();
  await done("Submit request");
  await expect(page.locator("td .status")).toHaveText("Pending");
  await logout(page);
  await login(page, "admin");
  await nav("Enrollments");
  await page.getByPlaceholder("Search records").fill(student);
  await page
    .getByRole("row")
    .filter({ hasText: student })
    .getByText("Review")
    .click();
  await expect(page.getByText("Previous results")).toBeVisible();
  await button("Approve enrollment").click();
  await done("Confirm");
  await expect(page.locator("td .status")).toHaveText("Approved");
  await logout(page);
  await login(page, student);
  await nav("Schedule");
  await expect(page.getByText("Room " + seed)).toBeVisible();
  await file("Certificate of Registration", "PDF");
  await logout(page);
  await login(page, teacher);
  await nav("Class lists");
  await expect(
    page.getByRole("cell", { name: "Demo " + student }),
  ).toBeVisible();
  await file("Class list", "XLSX");
  await page.getByText("Open grading sheet").click();
  await page.getByLabel("Demo " + student + " midterm").selectOption("1.50");
  await page.getByLabel("Demo " + student + " finals").selectOption("1.75");
  await expect(page.getByText("1.625", { exact: true })).toBeVisible();
  await button("Save draft").click();
  await expect(page.getByText("Draft saved")).toBeVisible();
  await button("Submit grades").click();
  await button("Publish grades").click();
  await done("Confirm");
  await expect(page.locator("td .status")).toHaveText("Published");
  await logout(page);
  await login(page, student);
  await expect(
    page.getByText("Grade released for " + course + "."),
  ).toBeVisible();
  await nav("Grades");
  await expect(page.getByText("Passed")).toBeVisible();
  await expect(page.getByText("1.63", { exact: true })).toBeVisible();
  await file("Academic history", "CSV");
  await nav("Enrollment");
  await expect(
    page.getByText(/Next required load · Year 1 · Second semester/),
  ).toBeVisible();
  await logout(page);
  await login(page, "admin");
  await nav("Student records");
  await page.getByLabel("Find student").fill(student);
  await page
    .locator("select[name=account] option")
    .filter({ hasText: student })
    .waitFor({ state: "attached" });
  await page.locator("select[name=account]").selectOption({ index: 1 });
  await expect(page.getByText("Passed")).toBeVisible();
  await logout(page);
});
