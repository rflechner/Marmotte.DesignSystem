import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const routes = [
  ["", "Guide"], ["examples/components.html", "Examples"], ["examples/data-grid.html", "Examples"],
  ["examples/date-time.html", "Examples"], ["examples/layout.html", "Examples"],
  ["examples/navigation.html", "Examples"], ["examples/typography.html", "Examples"],
  ["examples/markdown.html", "Examples"], ["examples/carousel.html", "Examples"], ["examples/starter.html", "Starter"],
];

test("all public pages share one usable global hierarchy", async t => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("every entry page identifies its location and offers the same exits at narrow and desktop widths", async () => {
    for (const width of [320, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: width === 320, hasTouch: width === 320 });
      for (const [path, label] of routes) {
        const response = await page.goto(new URL(path, base).href);
        assert.equal(response.status(), 200, path);
        const nav = page.getByRole("navigation", { name: "Design system", exact: true });
        assert.equal(await nav.count(), 1, path);
        assert.deepEqual(await nav.getByRole("link").allTextContents(), ["Guide", "Examples", "Starter"], path);
        assert.equal(await nav.locator("a[aria-current]").textContent(), label, path);
        for (const name of ["Guide", "Examples", "Starter"]) assert.equal(await nav.getByRole("link", { name, exact: true }).isVisible(), true, path);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, path + " at " + width);
        assert.equal(await page.locator("main").count(), 1, path);
      }
      await page.close();
    }
  });

  await t.test("a direct mobile Starter visit has local sections, a standalone download, and a way to the catalogue", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 840 }, isMobile: true, hasTouch: true, javaScriptEnabled: false });
    await page.goto(new URL("examples/starter.html#setup", base).href);
    assert.equal(await page.getByText("Starter template preview", { exact: true }).isVisible(), true);
    assert.equal(await page.getByRole("navigation", { name: "Design system", exact: true }).getByRole("link", { name: "Starter" }).getAttribute("aria-current"), "page");
    const local = page.getByRole("navigation", { name: "In this preview" });
    await local.getByRole("link", { name: "Features" }).click();
    assert.equal(new URL(page.url()).hash, "#features");
    const asset = page.getByRole("link", { name: "Download HTML" });
    assert.equal(await asset.getAttribute("download"), "index.html");
    const download = await page.request.get(new URL(await asset.getAttribute("href"), page.url()).href);
    assert.equal(download.status(), 200);
    const html = await download.text();
    assert.match(html, /href="kit\/marmotte\.css"/);
    assert.doesNotMatch(html, /site-navigation\.css|mm-site-nav/);
    await page.getByRole("navigation", { name: "Design system", exact: true }).getByRole("link", { name: "Examples" }).click();
    await page.waitForURL(new URL("examples/components.html", base).href);
    assert.equal(await page.getByRole("navigation", { name: "Example catalogue" }).isVisible(), true, "local catalogue remains usable without JS");
    await page.close();
  });
});
