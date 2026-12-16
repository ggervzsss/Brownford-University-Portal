import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for (const user of ["admin", "faculty", "student"]) {
  test(
    user + " pages at phone, tablet and desktop widths",
    async ({ page }) => {
      test.setTimeout(180000);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      await page.fill("#username", user);
      await page.fill("#password", "Brownford!26");
      await page.click(".submit");
      await page.waitForSelector(".heading");
      const links = await page
        .locator("nav a")
        .evaluateAll((els) => els.map((a) => a.getAttribute("href")!));
      for (const link of links) {
        await page.evaluate((link) => {
          location.hash = link;
        }, link);
        await page
          .locator('nav a[aria-current=page][href="' + link + '"]')
          .waitFor({ state: "attached" });
        await page.waitForLoadState("networkidle");
        await expect(page.getByRole("alert")).toHaveCount(0);
        for (const width of [320, 375, 390, 768, 1024, 1280, 1440, 1920]) {
          await page.setViewportSize({ width, height: 900 });
          expect
            .soft(
              await page.evaluate(() => document.documentElement.scrollWidth),
              link + " overflow at " + width,
            )
            .toBeLessThanOrEqual(width);
          if (width !== 1440 && width !== 375) continue;
          const results = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze();
          expect
            .soft(
              results.violations.map((v) => [
                v.id,
                v.nodes.slice(0, 3).map((n) => n.target),
              ]),
              link + " " + width,
            )
            .toEqual([]);
        }
      }
    },
  );
}
