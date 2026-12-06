import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const url = new URL("examples/navigation.html", base);

test("Side Navigation uses one set of semantic links as a sidebar and modal drawer", async t => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("desktop navigation stays alongside the document and remains sticky", async () => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 650 } });
    await page.goto(url.href);
    const shell = page.locator("mm-side-nav");
    const nav = shell.getByRole("navigation", { name: "Example catalogue" });
    assert.equal(await nav.isVisible(), true);
    assert.equal(await shell.getByRole("button", { name: "Examples" }).count(), 0);
    assert.equal(await page.locator("mm-side-nav nav").count(), 1);
    const box = await nav.boundingBox();
    assert.ok(box.x + box.width < (await page.locator("mm-side-layout > main").boundingBox()).x);
    await page.evaluate(top => window.scrollTo(0, top), box.y + 55);
    await page.waitForFunction(top => window.scrollY >= top - 1, box.y + 55);
    assert.ok((await nav.boundingBox()).y >= 0);
    assert.ok((await nav.boundingBox()).y <= 17);
    await page.close();
  });

  await t.test("mobile drawer is in the top layer without layout shift and dismisses by outside tap or Escape", async () => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 800 }, reducedMotion: "reduce", isMobile: true, hasTouch: true
    });
    await page.goto(url.href);
    const trigger = page.getByRole("button", { name: "Examples" });
    const main = page.locator("mm-side-layout > main");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    const triggerTop = (await trigger.boundingBox()).y;
    await page.evaluate(top => window.scrollTo(0, top), triggerTop + 40);
    await page.waitForFunction(() => document.querySelector(".mm-side-trigger").getBoundingClientRect().top <= 17);
    const before = await main.boundingBox();
    const y = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => {
      const probe = document.createElement("button");
      probe.id = "layer-probe";
      probe.style.cssText = "position:fixed;inset:auto 0 0;z-index:2147483647;height:32px";
      document.body.append(probe);
      probe.addEventListener("click", () => { probe.dataset.clicked = "true"; });
    });
    await trigger.tap();
    const dialog = page.getByRole("dialog", { name: "Examples" });
    const close = dialog.getByRole("button", { name: "Close menu" });
    assert.equal(await dialog.isVisible(), true);
    assert.equal(await dialog.evaluate(node => node.matches(":modal")), true);
    assert.equal(await close.evaluate(node => document.activeElement === node), true);
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    assert.equal(await dialog.evaluate(node => getComputedStyle(node).animationName), "none");
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");
    assert.deepEqual(await main.boundingBox(), before);
    assert.equal(await page.evaluate(() => window.scrollY), y);
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "All components");
    await page.tap("dialog .mm-side-title");
    assert.equal(await dialog.isVisible(), true, "tap inside the blank part of the panel leaves it open");
    await page.touchscreen.tap(383, 787);
    assert.equal(await dialog.isVisible(), false);
    assert.equal(await page.locator("#layer-probe").getAttribute("data-clicked"), null, "overlay prevents background activation");
    assert.equal(await trigger.evaluate(node => document.activeElement === node), true);
    await trigger.tap();
    await page.keyboard.press("Escape");
    assert.equal(await dialog.isVisible(), false);
    assert.equal(await trigger.evaluate(node => document.activeElement === node), true);
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), "hidden");
    await page.close();
  });

  await t.test("link selection closes the drawer and focuses the intended section", async () => {
    const page = await browser.newPage({ viewport: { width: 430, height: 730 }, reducedMotion: "reduce" });
    await page.goto(url.href);
    await page.getByRole("button", { name: "Examples" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Integration" }).click();
    await page.waitForFunction(() => document.activeElement.id === "integration");
    assert.equal(new URL(page.url()).hash, "#integration");
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(await page.locator('mm-side-nav nav a[href="#integration"]').getAttribute("aria-current"), "location");
    await page.close();
  });

  await t.test("crossing the breakpoint restores the same live navigation to the sidebar", async () => {
    const page = await browser.newPage({ viewport: { width: 670, height: 760 }, reducedMotion: "reduce" });
    await page.goto(url.href);
    const shell = page.locator("mm-side-nav");
    const node = await shell.locator("nav").elementHandle();
    await shell.evaluate(node => { node.setAttribute("breakpoint", "900"); node.setAttribute("side", "end"); });
    await page.getByRole("button", { name: "Examples" }).click();
    const link = page.getByRole("dialog").getByRole("link", { name: "Side navigation" });
    await link.focus();
    assert.ok((await page.getByRole("dialog").boundingBox()).x > 0);
    await page.setViewportSize({ width: 900, height: 760 });
    await page.waitForFunction(() => !document.querySelector("mm-side-nav dialog").open);
    assert.equal(await node.evaluate(node => node.parentElement.tagName), "MM-SIDE-NAV");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Side navigation");
    assert.ok((await node.boundingBox()).x > (await page.locator("mm-side-layout > main").boundingBox()).x);
    assert.equal(await shell.locator("nav").count(), 1);
    await page.setViewportSize({ width: 899, height: 760 });
    await page.waitForFunction(() => document.activeElement.classList.contains("mm-side-trigger"));
    assert.equal(await shell.getByRole("navigation").count(), 0);
    assert.equal(await shell.getByRole("dialog").count(), 0);
    await page.close();
  });

  await t.test("without scripts the navigation remains available and links work", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 800 }, javaScriptEnabled: false });
    await page.goto(url.href);
    const nav = page.getByRole("navigation", { name: "Example catalogue" });
    assert.equal(await nav.isVisible(), true);
    await nav.getByRole("link", { name: "Integration" }).click();
    assert.equal(new URL(page.url()).hash, "#integration");
    await page.close();
  });
});
