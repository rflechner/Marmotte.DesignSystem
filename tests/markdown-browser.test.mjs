import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const url = new URL("examples/markdown.html", base);
const active = viewer => viewer.locator(".mm-md-jump[aria-current=location]");
const checkActive = (page, id, label) => page.waitForFunction(([selector, text]) =>
  document.querySelector(selector + " .mm-md-jump[aria-current=location]")?.textContent === text, [id, label]);

test("Markdown Viewer: document navigation, chat streaming, and untrusted input", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("the desktop outline is hierarchical, follows scrolling and restores an anchor after reload", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 750 }, reducedMotion: "reduce" });
    await page.goto(url.href);
    const viewer = page.locator("#release-guide");
    const nav = viewer.getByRole("navigation", { name: "On this page" });
    assert.equal(await nav.isVisible(), true);
    assert.equal(await nav.locator("ol ol").count() > 0, true);
    const body = viewer.locator(".mm-md-body");
    assert.equal(await nav.evaluate(node => node.getBoundingClientRect().left) > await body.evaluate(node => node.getBoundingClientRect().left), true);
    await nav.getByRole("link", { name: "Verification", exact: true }).click();
    await checkActive(page, "#release-guide", "Verification");
    const hash = new URL(page.url()).hash;
    assert.equal(hash, "#mm-md-release-guide-section-verification");
    assert.equal(await page.evaluate(() => document.activeElement.id), hash.slice(1));
    await page.reload();
    await checkActive(page, "#release-guide", "Verification");
    await viewer.getByRole("heading", { name: "Pack artifacts" }).evaluate(node =>
      window.scrollTo({ top: window.scrollY + node.getBoundingClientRect().top + 8, behavior: "instant" }));
    await checkActive(page, "#release-guide", "Pack artifacts");
    assert.equal(new URL(page.url()).hash, hash, "scrolling changes the marker, not browser history");
    await page.close();
  });

  await t.test("narrow layout is a keyboard accessible disclosure, with no layout jump", async () => {
    const page = await browser.newPage({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
    await page.goto(url.href);
    const viewer = page.locator("#release-guide");
    const button = viewer.getByRole("button", { name: "On this page" });
    const body = viewer.locator(".mm-md-body");
    await button.scrollIntoViewIfNeeded();
    const before = await body.evaluate(node => node.offsetTop);
    assert.equal(await button.getAttribute("aria-expanded"), "false");
    assert.equal(await viewer.getByRole("navigation").count(), 0);
    await button.focus();
    await page.keyboard.press("Enter");
    assert.equal(await button.getAttribute("aria-expanded"), "true");
    assert.equal(await body.evaluate(node => node.offsetTop), before);
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Release guide");
    await page.keyboard.press("Escape");
    assert.equal(await button.getAttribute("aria-expanded"), "false");
    assert.equal(await button.evaluate(node => document.activeElement === node), true);
    await button.click();
    await viewer.getByRole("link", { name: "Build", exact: true }).click();
    await checkActive(page, "#release-guide", "Build");
    assert.equal(await button.getAttribute("aria-expanded"), "false");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    await page.close();
  });

  await t.test("tablet and phone keep the Examples trigger above the Markdown outline as the article scrolls", async () => {
    for (const width of [390, 768, 820]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
      await page.goto(url.href);
      const viewer = page.locator("#release-guide");
      const sections = ["Release guide", "Choose a version", "Build", "Verification"];
      const examples = page.getByRole("button", { name: "Examples", exact: true });
      const outline = viewer.getByRole("button", { name: "On this page" });
      await outline.waitFor();
      for (const name of sections) {
        await viewer.getByRole("heading", { name, exact: true }).evaluate(node =>
          window.scrollBy({ top: node.getBoundingClientRect().top - 125, behavior: "instant" }));
        const a = await examples.boundingBox();
        const b = await outline.boundingBox();
        assert.ok(b.y >= a.y + a.height + 4, `Examples and outline overlap at ${width}px / ${name}: ${JSON.stringify({ a, b })}`);
      }
      await outline.tap();
      await examples.tap();
      const drawer = page.getByRole("dialog", { name: "Examples" });
      await drawer.waitFor();
      await drawer.getByRole("button", { name: "Close menu" }).tap();
      assert.equal(await outline.getAttribute("aria-expanded"), "false");
      await outline.tap();
      await viewer.getByRole("link", { name: "Build", exact: true }).tap();
      await checkActive(page, "#release-guide", "Build");
      const section = await viewer.getByRole("heading", { name: "Build", exact: true }).boundingBox();
      const button = await outline.boundingBox();
      assert.ok(section.y >= button.y + button.height + 4, "jump leaves the target visible below the outline");
      await page.close();
    }
  });

  await t.test("compact jumps stay inside chat and streaming retains existing headings and focus", async () => {
    const page = await browser.newPage({ viewport: { width: 1250, height: 850 }, reducedMotion: "reduce" });
    await page.goto(url.href);
    const chat = page.getByRole("region", { name: "Example conversation" });
    const viewer = page.locator("#chat-answer");
    await viewer.evaluate(node => {
      node.markdown += "\n\n## More detail\n\n" + "A long section for an independently scrollable pane.\n\n".repeat(12);
    });
    const button = viewer.getByRole("button", { name: "In this reply" });
    await button.scrollIntoViewIfNeeded();
    // Expose the whole chat pane before measuring page movement.
    await chat.evaluate(node => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await button.click();
    const previousWindow = await page.evaluate(() => [window.scrollY, location.hash]);
    await viewer.getByRole("link", { name: "More detail" }).click();
    await checkActive(page, "#chat-answer", "More detail");
    assert.equal(await chat.evaluate(node => node.scrollTop > 20), true);
    assert.deepEqual(await page.evaluate(() => [window.scrollY, location.hash]), previousWindow);
    const section = await viewer.getByRole("heading", { name: "More detail" }).elementHandle();
    assert.equal(await section.evaluate(node => document.activeElement === node), true);
    await viewer.evaluate(node => { node.markdown += "\n## Streamed heading\n\nNew text."; });
    await viewer.getByRole("heading", { name: "Streamed heading" }).waitFor();
    assert.equal(await section.evaluate(node => node.isConnected && document.activeElement === node), true);
    await button.click();
    const nav = viewer.getByRole("navigation");
    assert.equal(await nav.getByRole("link", { name: "Streamed heading" }).count(), 1);
    assert.equal(await active(viewer).textContent(), "More detail");
    await page.close();
  });

  await t.test("HTML and unsafe URLs stay inert; identical titles get distinct scoped IDs", async () => {
    const page = await browser.newPage();
    const external = [];
    page.on("request", request => {
      if (new URL(request.url()).origin !== url.origin) external.push(request.url());
    });
    await page.goto(url.href);
    await page.locator("#chat-answer").evaluate(node => {
      node.markdown = [
        "# Repeat", "## Repeat", "## Repeat-2", "",
        "<script>window.unexpected = true</script>", "",
        "[Not a link](javascript:alert%281%29) [also not](data:text/html,test)",
        "![Private image](https://example.invalid/track)",
        "[Allowed](https://example.org/) [Section](#repeat-2)", "",
        "```md", "## Not a heading", "```"
      ].join("\n");
    });
    const body = page.locator("#chat-answer .mm-md-body");
    await body.getByRole("heading", { name: "Repeat-2" }).waitFor();
    assert.deepEqual(await body.locator("h1,h2").evaluateAll(nodes => nodes.map(node => node.id)), [
      "mm-md-chat-answer-section-repeat", "mm-md-chat-answer-section-repeat-2", "mm-md-chat-answer-section-repeat-2-2"
    ]);
    assert.equal(await body.locator("script,img").count(), 0);
    assert.equal(await body.getByText("Private image", { exact: false }).count() >= 1, true);
    assert.equal(await body.getByRole("link").count(), 2);
    assert.equal(await body.getByRole("link", { name: "Section" }).getAttribute("href"), "#mm-md-chat-answer-section-repeat-2");
    assert.deepEqual(external, []);
    await page.locator("#chat-answer").evaluate(node => { node.markdown = "## Short reply\n\nNo clutter."; });
    await body.getByRole("heading", { name: "Short reply" }).waitFor();
    assert.equal(await page.locator("#chat-answer .mm-md-outline").isVisible(), false);
    await page.close();
  });

  await t.test("without JavaScript the Markdown source is readable", async () => {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.goto(url.href);
    assert.equal(await page.locator("#release-guide pre[data-markdown]").isVisible(), true);
    await page.close();
  });
});
