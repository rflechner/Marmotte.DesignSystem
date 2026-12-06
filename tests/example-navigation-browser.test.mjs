import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const entry = path => new URL("examples/" + path + ".html", base).href;

test("The catalogue shares one responsive side menu across its example pages", async t => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("mobile: open a calendar category, jump across pages, then reach a second calendar variant", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
    await page.goto(entry("components"));
    const trigger = page.getByRole("button", { name: "Examples" });
    await trigger.tap();
    let drawer = page.getByRole("dialog", { name: "Examples" });
    await drawer.getByText("Date & time", { exact: true }).tap();
    await drawer.getByText("Single values", { exact: true }).tap();
    await drawer.getByRole("link", { name: "Day picker" }).tap();
    await page.waitForURL(entry("date-time") + "#single-date-title");
    await page.getByRole("heading", { name: "Day", exact: true }).waitFor();
    assert.equal(await page.getByRole("dialog").count(), 0);
    await trigger.tap();
    drawer = page.getByRole("dialog", { name: "Examples" });
    assert.equal(await drawer.getByRole("link", { name: "Day picker" }).getAttribute("aria-current"), "location");
    await drawer.getByText("Periods", { exact: true }).tap();
    await drawer.getByRole("link", { name: "Period with times" }).tap();
    await page.waitForURL(entry("date-time") + "#range-datetime-local-title");
    await page.waitForFunction(() => document.activeElement.id === "range-datetime-local-title");
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await trigger.tap();
    await drawer.getByRole("link", { name: "Data grid" }).tap();
    await page.waitForURL(entry("data-grid"));
    await page.close();
  });

  await t.test("desktop: each of the eight pages has one sidebar, one current page, and no duplicates", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    for (const name of ["components", "data-grid", "date-time", "layout", "navigation", "typography", "markdown", "carousel"]) {
      await page.goto(entry(name));
      const nav = page.getByRole("navigation", { name: "Example catalogue" });
      assert.equal(await nav.count(), 1, name);
      assert.equal(await nav.locator('[aria-current="page"]').count(), 1, name);
      assert.equal(await nav.locator('[aria-current="page"]').isVisible(), true, name);
      assert.equal(await page.getByRole("button", { name: "Examples" }).count(), 0, name);
      const aside = await nav.boundingBox();
      const main = await page.locator("main").boundingBox();
      assert.ok(aside.x + aside.width < main.x, name);
    }
    await page.close();
  });
});
