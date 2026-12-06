import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const url = new URL("examples/layout.html", base);

test("Stack Panel: responsive tracks and vertical spacing work without JavaScript", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  const rowCount = node => {
    const rects = [...node.children].map(item => item.getBoundingClientRect());
    return rects.filter(rect => rect.top === rects[0].top).length;
  };

  await t.test("rows adapt to a nested container, not the viewport", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(url.href);
    const stack = page.locator("[data-stack-rows]");
    assert.equal(await stack.evaluate(rowCount), 3);
    await stack.evaluate(node => {
      const fixture = document.createElement("aside");
      fixture.id = "resizable-stack";
      node.before(fixture);
      fixture.append(node);
      for (const [index, item] of [...node.children].entries()) {
        const button = document.createElement("button");
        button.textContent = "Job " + index;
        item.append(button);
      }
    });
    const sidebar = page.locator("#resizable-stack");
    for (const [width, count] of [[900, 3], [600, 3], [599, 2], [396, 2], [395, 1], [180, 1]]) {
      await sidebar.evaluate((node, size) => { node.style.width = size + "px"; }, width);
      assert.equal(await stack.evaluate(rowCount), count, "container width " + width);
      assert.equal(await stack.evaluate(node => node.scrollWidth <= node.clientWidth), true);
    }
    await stack.getByRole("button", { name: "Job 0" }).focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Job 1");

    await sidebar.evaluate(node => { node.style.width = "900px"; });
    await stack.evaluate(node => { [...node.children].slice(2).forEach(item => item.remove()); });
    const widths = await stack.evaluate(node => {
      const [a, b] = [...node.children].map(item => item.getBoundingClientRect());
      return [a.width, b.width, b.right - a.left, node.clientWidth];
    });
    assert.ok(Math.abs(widths[0] - widths[1]) < 1);
    assert.ok(Math.abs(widths[2] - widths[3]) < 1, "two items fill all available width");
    await page.close();
  });

  await t.test("vertical gaps, including one override, work on mobile with scripts disabled", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false, isMobile: true });
    await page.goto(url.href);
    const rows = page.locator("[data-stack-rows]");
    const column = page.locator("[data-stack-column]");
    const gaps = node => {
      const rects = [...node.children].filter(item => !item.hidden).map(item => item.getBoundingClientRect());
      return rects.slice(1).map((rect, i) => rect.top - rects[i].bottom);
    };
    assert.equal(await rows.evaluate(rowCount), 1);
    assert.deepEqual(await column.evaluate(gaps), [8, 32, 8]);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await column.evaluate(node => {
      node.firstElementChild.hidden = true;
      node.children[1].setAttribute("space-before", "xl");
      const nested = document.createElement("mm-stack");
      nested.setAttribute("gap", "xs");
      nested.id = "nested";
      nested.innerHTML = "<p>A</p><p>B</p>";
      node.append(nested);
    });
    assert.equal(await column.evaluate(node => node.children[1].getBoundingClientRect().top - node.getBoundingClientRect().top), 0);
    assert.deepEqual(await page.locator("#nested").evaluate(gaps), [4]);
    await page.close();
  });
});
