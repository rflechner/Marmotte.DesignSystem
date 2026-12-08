import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const catalogue = new URL("examples/components.html", base).href;

test("The component catalogue has a single column and a local reading outline", async t => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("desktop: one row per component, jump from Spinner to Button, and follow scrolling", async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
    t.after(() => page.close());
    await page.goto(catalogue);
    const examples = page.getByRole("navigation", { name: "Example catalogue" });
    await examples.getByRole("link", { name: "All components" }).click();
    const outline = page.getByRole("navigation", { name: "On this page" });
    const cards = await page.locator(".mm-catalogue > section").evaluateAll(sections =>
      sections.map(section => {
        const { x, y, width, bottom, right } = section.getBoundingClientRect();
        return { x, y, width, bottom, right, href: "#" + section.getAttribute("aria-labelledby") };
      }));
    assert.ok(cards.length > 10);
    assert.deepEqual(await outline.locator("a").evaluateAll(links => links.map(link => link.hash)), cards.map(card => card.href));
    for (const [i, card] of cards.entries()) {
      assert.equal(card.x, cards[0].x);
      assert.equal(card.width, cards[0].width);
      if (i) assert.ok(card.y > cards[i - 1].bottom);
    }
    assert.ok((await outline.boundingBox()).x > cards[0].right);
    const spinner = outline.getByRole("link", { name: "Spinner" });
    assert.ok((await spinner.boundingBox()).y < 800, "Spinner is reachable from the top of the desktop page");
    await spinner.click();
    await page.waitForURL(catalogue + "#spinner-heading");
    await page.waitForFunction(() => document.querySelector(".mm-catalogue-outline [aria-current]")?.textContent === "Spinner");
    await outline.getByRole("link", { name: "Button", exact: true }).click();
    await page.waitForURL(catalogue + "#button-heading");
    await page.evaluate(() => window.scrollBy(0, document.getElementById("tabs-heading").getBoundingClientRect().top - 35));
    await page.waitForFunction(() => document.querySelector(".mm-catalogue-outline [aria-current]")?.textContent === "Tabs");
    assert.equal(new URL(page.url()).hash, "#button-heading", "scroll does not rewrite bookmarks or history");
    assert.ok((await outline.boundingBox()).y >= 0);
    await page.goBack();
    await page.waitForURL(catalogue + "#spinner-heading");
    await page.waitForFunction(() => document.querySelector(".mm-catalogue-outline [aria-current]")?.textContent === "Spinner");
  });

  for (const width of [390, 820]) {
    await t.test(`width ${width}: the outline and Examples remain usable independently`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
      t.after(() => page.close());
      await page.goto(catalogue + "#spinner-heading");
      const outline = page.getByRole("navigation", { name: "On this page" });
      const toggle = outline.getByRole("button", { name: "On this page" });
      const examples = page.getByRole("button", { name: "Examples" });
      await page.waitForFunction(() => document.querySelector(".mm-catalogue-position")?.textContent === "Spinner");
      const { y, height } = await examples.boundingBox();
      const bounds = await toggle.boundingBox();
      assert.ok(y + height < bounds.y);
      assert.ok((await page.locator("#spinner-heading").boundingBox()).y > bounds.y + bounds.height);
      await toggle.tap();
      await outline.getByRole("link", { name: "Button", exact: true }).tap();
      await page.waitForURL(catalogue + "#button-heading");
      await page.waitForFunction(() => document.querySelector(".mm-catalogue-position")?.textContent === "Button");
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      await toggle.tap();
      await page.keyboard.press("Escape");
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      assert.ok(await toggle.evaluate(el => el === document.activeElement));
      await examples.tap();
      await page.getByRole("dialog", { name: "Examples" }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    });
  }

  await t.test("the catalogue leads directly to the in-field date picker", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    t.after(() => page.close());
    await page.goto(catalogue);
    await page.getByRole("link", { name: "date picker with an in-field icon" }).tap();
    await page.waitForURL(new URL("examples/date-time.html#inline-calendar-title", base).href);
    const trigger = page.getByRole("button", { name: "Open calendar: Date with calendar icon", exact: true });
    await trigger.tap();
    await page.getByRole("dialog", { name: "Choose date: Date with calendar icon" }).waitFor();
  });

  await t.test("the outline links work without JavaScript", async () => {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    t.after(() => page.close());
    await page.goto(catalogue);
    await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Tabs" }).click();
    await page.waitForURL(catalogue + "#tabs-heading");
    assert.ok(await page.getByRole("heading", { name: "Tabs", exact: true }).isVisible());
  });
});
