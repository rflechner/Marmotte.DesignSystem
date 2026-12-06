import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const url = new URL("examples/carousel.html", base);

test("Image Carousel: buttons, keyboard, swipe, and no-script fallback", async t => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("manual controls keep focus and do not move the page", async () => {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, reducedMotion: "reduce" });
    await page.goto(url.href);
    const carousel = page.getByRole("region", { name: "A day with the Marmotte mascot" });
    const next = carousel.getByRole("button", { name: "Next slide" });
    const previous = carousel.getByRole("button", { name: "Previous slide" });
    const status = carousel.locator(".mm-carousel-status");
    await next.scrollIntoViewIfNeeded();
    assert.equal(await status.textContent(), "1 / 3 · At the workshop");
    assert.equal(await page.waitForFunction(() => document.querySelector("mm-carousel img").naturalWidth === 960).then(Boolean), true);
    assert.equal(await previous.getAttribute("aria-disabled"), "true");
    const start = await page.evaluate(() => [window.scrollX, window.scrollY, location.hash]);
    await next.click();
    await carousel.locator('[aria-current=true]').filter({ hasNotText: /.+/ }).waitFor();
    await page.waitForFunction(() => document.querySelector(".mm-carousel-status").textContent.startsWith("2 / 3"));
    assert.deepEqual(await page.evaluate(() => [window.scrollX, window.scrollY, location.hash]), start);
    assert.ok(await next.evaluate(button => button === document.activeElement));
    await next.press("End");
    await page.waitForFunction(() => document.querySelector(".mm-carousel-status").textContent.startsWith("3 / 3"));
    assert.equal(await next.getAttribute("aria-disabled"), "true");
    assert.equal(await carousel.getByRole("button", { name: "Go to slide 3: A quiet read" }).getAttribute("aria-current"), "true");
    await next.press("Home");
    await page.waitForFunction(() => document.querySelector(".mm-carousel-status").textContent.startsWith("1 / 3"));
    await carousel.getByRole("button", { name: "Go to slide 3: A quiet read" }).click();
    await page.waitForFunction(() => document.querySelector(".mm-carousel-status").textContent.startsWith("3 / 3"));
    await page.close();
  });

  await t.test("a mobile touch swipe updates the active indicator and survives resizing", async () => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 820 }, isMobile: true, hasTouch: true, reducedMotion: "reduce"
    });
    await page.goto(url.href);
    const track = page.locator("[data-carousel-track]");
    await track.scrollIntoViewIfNeeded();
    const box = await track.boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const y = Math.round(box.y + Math.min(box.height / 2, 100));
    const x = Math.round(box.x + box.width - 22);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: Math.round(x - (box.width - 44) * i / 8), y }] });
      await page.waitForTimeout(20);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForFunction(() => document.querySelector(".mm-carousel-status").textContent.startsWith("2 / 3"));
    await page.setViewportSize({ width: 500, height: 820 });
    await page.waitForFunction(() => {
      const track = document.querySelector("[data-carousel-track]");
      return Math.abs(track.scrollLeft - track.clientWidth) <= 1;
    });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await page.close();
  });

  await t.test("without JavaScript all slides are visible, with no inert controls", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 820 }, javaScriptEnabled: false });
    await page.goto(url.href);
    const slides = page.locator("mm-carousel figure");
    assert.equal(await slides.count(), 3);
    for (const img of await slides.locator("img").all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate(node => node.decode());
      assert.equal(await img.evaluate(node => node.naturalWidth), 960);
    }
    const tops = await slides.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
    assert.ok(tops[0] < tops[1] && tops[1] < tops[2]);
    assert.equal(await page.locator("mm-carousel button").count(), 0);
    await page.close();
  });
});
