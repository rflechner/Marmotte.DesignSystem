import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const url = new URL("examples/typography.html", base);

test("Typography renders native prose and copyable examples", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("mobile text wraps and long code scrolls without page overflow", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
    const failures = [];
    page.on("pageerror", error => failures.push(error));
    await page.goto(url.href);
    const scale = page.locator(".mm-typography-scale dd");
    const sizes = await scale.evaluateAll(nodes => nodes.map(node => parseFloat(getComputedStyle(node).fontSize)));
    assert.equal(sizes.length, 6);
    assert.ok(sizes.every((size, i) => !i || sizes[i - 1] > size), sizes.toString());
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.locator("#technical .mm-type pre").evaluate(node => node.scrollWidth > node.clientWidth), true);
    assert.equal(await page.locator("#inline .mm-type a").evaluate(node => getComputedStyle(node).textDecorationLine), "underline");
    assert.equal(await page.locator("#prose .mm-typography-sample").evaluate(node => getComputedStyle(node).backgroundColor), "rgb(6, 24, 28)");
    assert.deepEqual(failures, []);
    await page.close();
  });

  await t.test("desktop examples show the HTML alongside the rendered text", async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    await page.goto(url.href);
    const rendered = page.locator("#prose .mm-typography-sample");
    const source = page.locator("#prose mm-code-window");
    const left = await rendered.boundingBox();
    const right = await source.boundingBox();
    assert.ok(right.x >= left.x + left.width && Math.abs(left.y - right.y) < 2);
    const html = await source.locator("pre code").textContent();
    assert.match(html, /^<div class="mm-type">/);
    await source.getByRole("button", { name: "Copy" }).click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), html);
    await context.close();
  });

  await t.test("prose styles and selectable HTML work without JavaScript", async () => {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.goto(url.href);
    assert.equal(await page.locator("#quotes blockquote").isVisible(), true);
    assert.equal(await page.locator("#scale mm-code-window pre code").textContent().then(text => text.includes("<h6>")), true);
    assert.equal(await page.locator("#scale mm-code-window button").isVisible(), false);
    await page.close();
  });
});
