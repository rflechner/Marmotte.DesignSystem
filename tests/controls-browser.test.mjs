import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const url = new URL("examples/components.html", base);

test("Web catalogue: control semantics and no-JavaScript fallback", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("native controls remain usable without JavaScript", async () => {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.goto(url.href);
    const select = page.locator("mm-select select");
    assert.equal(await select.isVisible(), true);
    await select.selectOption("macos");
    assert.equal(await select.inputValue(), "macos");
    const runners = page.locator("mm-multi-select");
    await runners.getByRole("checkbox", { name: "Windows" }).check();
    assert.equal(await runners.getByRole("checkbox", { name: "Windows" }).isChecked(), true);
    assert.equal(await page.locator("mm-tabs [data-tab-panel=runs]").isVisible(), true);
    const slider = page.getByRole("slider", { name: "Parallel jobs" });
    await slider.press("ArrowRight");
    assert.equal(await slider.inputValue(), "5");
    assert.equal(await page.locator("[data-slider-value]").isVisible(), false);
    assert.equal(await page.locator("mm-spinner").textContent(), "Loading build logs…");
    await page.close();
  });

  await t.test("slider and spinner work in the dark catalogue at mobile width", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(url.href);
    const slider = page.getByRole("slider", { name: "Parallel jobs" });
    const readout = page.locator("[data-slider-value]");
    await readout.waitFor();
    assert.equal(await readout.textContent(), "4");
    assert.equal(await readout.getAttribute("aria-hidden"), "true");
    await slider.press("ArrowRight");
    assert.equal(await readout.textContent(), "5");
    assert.equal(await slider.evaluate(input => new FormData(input.form).get("parallelism")), "5");
    const host = page.locator("mm-slider");
    await host.evaluate(node => { node.value = 100; });
    assert.equal(await readout.textContent(), "16");
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await page.waitForFunction(() => document.querySelector("[data-slider-value]").textContent === "4");

    const spinner = page.locator("mm-spinner[role=status]");
    assert.equal(await spinner.textContent(), "Loading build logs…");
    const animation = () => spinner.evaluate(node => getComputedStyle(node, "::before").animationName);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.equal(await animation(), "mm-spin");
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await animation(), "none");
    assert.equal(await spinner.isVisible(), true);
    for (const component of [host, spinner]) {
      assert.equal(await component.evaluate(node => getComputedStyle(node).colorScheme), "dark");
    }
    await page.close();
  });

  await t.test("both dropdowns overlay nearby content without moving it at mobile width", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(url.href);

    for (const selector of ["mm-select", "mm-multi-select"]) {
      const host = page.locator(selector);
      await host.locator(".mm-select-trigger").waitFor();
      for (const above of [false, true]) {
        const result = await host.evaluate((node, above) => {
          const field = node.querySelector(".mm-select-trigger");
          const shell = field.parentElement;
          const panel = node.querySelector(".mm-select-panel");
          const form = node.closest("form");
          const submit = form.querySelector('button[type="submit"]');
          const card = node.closest("section");
          const next = card.nextElementSibling;
          field.focus({ preventScroll: true });
          const targetBottom = above ? innerHeight - 55 : innerHeight / 2;
          scrollBy(0, field.getBoundingClientRect().bottom - targetBottom);
          const positions = () => [field, submit, card, next].map(element => {
            const rect = element.getBoundingClientRect();
            return [rect.top + scrollY, rect.height];
          });
          const before = positions();
          field.click();
          const after = positions();
          const frame = shell.getBoundingClientRect();
          const popup = panel.getBoundingClientRect();
          const x = popup.left + popup.width / 2;
          const y = above ? popup.top + popup.height / 2 : submit.getBoundingClientRect().top + 8;
          return {
            before, after, openedAbove: shell.hasAttribute("data-above"),
            seam: above ? frame.top - popup.bottom : popup.top - frame.bottom,
            widthDelta: Math.abs(frame.width - popup.width),
            hitPanel: panel.contains(document.elementFromPoint(x, y)),
            sameDarkSurface: getComputedStyle(panel).backgroundColor === "rgb(6, 24, 28)"
              && getComputedStyle(shell).backgroundColor === getComputedStyle(panel).backgroundColor,
          };
        }, above);
        assert.equal(result.openedAbove, above, selector);
        assert.deepEqual(result.after, result.before, "trigger, submit button and nearby cards stay put");
        assert.ok(Math.abs(result.seam) < 2 && result.widthDelta < 2, JSON.stringify(result));
        assert.equal(result.hitPanel, true, "the menu takes pointer input above surrounding controls");
        assert.equal(result.sameDarkSurface, true, "the menu and field share the same dark surface");
        await page.keyboard.press("Escape");
        assert.equal(await host.locator(".mm-select-panel").isVisible(), false);
      }
    }
    await page.close();
  });

  await t.test("enhanced controls preserve form values and keyboard behavior", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error));
    await page.goto(url.href);
    await page.locator("mm-select [role=combobox]").waitFor();
    assert.equal(await page.evaluate(() => new Set(
      [...document.querySelectorAll("main *")].map(node => node.localName).filter(name => name.startsWith("mm-") && customElements.get(name)),
    ).size), 18);

    const select = page.locator("mm-select");
    const trigger = select.getByRole("combobox", { name: "Platform" });
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    assert.equal(await select.evaluate(node => node.value), "windows");
    assert.deepEqual(await select.evaluate(node => [...new FormData(node.closest("form")).entries()]), [["platform", "windows"]]);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    assert.equal(await select.evaluate(node => node.value), "windows");
    await trigger.click();
    assert.equal(await select.evaluate(node => {
      const field = node.querySelector(".mm-select-trigger").getBoundingClientRect();
      const panel = node.querySelector(".mm-select-panel").getBoundingClientRect();
      const seam = Math.min(Math.abs(field.bottom - panel.top), Math.abs(field.top - panel.bottom));
      return Math.abs(field.width - panel.width) <= 2 && seam <= 2;
    }), true);
    await page.keyboard.press("Escape");

    const placement = await select.evaluate(node => {
      const field = node.querySelector(".mm-select-trigger");
      field.scrollIntoView({ block: "center" });
      window.scrollBy(0, field.getBoundingClientRect().bottom - window.innerHeight + 45);
      const oldTop = field.getBoundingClientRect().top;
      field.focus({ preventScroll: true });
      node.open();
      const visualPanel = node.querySelector(".mm-select-panel").getBoundingClientRect();
      const openedField = field.getBoundingClientRect();
      return { above: node.querySelector(".mm-select-group").hasAttribute("data-above"),
        seam: openedField.top - visualPanel.bottom, movement: oldTop - openedField.top };
    });
    assert.equal(placement.above, true);
    assert.ok(Math.abs(placement.seam) <= 2 && Math.abs(placement.movement) <= 1, JSON.stringify(placement));
    await page.keyboard.press("Escape");

    const multi = page.locator("mm-multi-select");
    const multiTrigger = multi.locator(".mm-select-trigger");
    await multiTrigger.click();
    await multi.getByRole("checkbox", { name: "Windows" }).check();
    assert.equal(await multiTrigger.getAttribute("aria-expanded"), "true");
    assert.deepEqual(await multi.evaluate(node => new FormData(node.closest("form")).getAll("runner")), ["linux", "windows", "macos"]);
    await page.keyboard.press("Escape");
    assert.equal(await multiTrigger.evaluate(node => node === document.activeElement), true);
    assert.equal(await multiTrigger.getAttribute("aria-expanded"), "false");

    const mixed = page.getByRole("checkbox", { name: "Mixed" });
    assert.equal(await mixed.evaluate(node => node.indeterminate), true);
    await mixed.click();
    assert.equal(await mixed.evaluate(node => node.checked && !node.indeterminate), true);
    await page.getByRole("radio", { name: "Debug" }).check();
    assert.equal(await page.locator("mm-radio-group").evaluate(node => node.value), "debug");

    const overview = page.getByRole("tab", { name: "Overview" });
    const runs = page.getByRole("tab", { name: "Runs" });
    await overview.focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await runs.evaluate(node => node === document.activeElement), true);
    assert.equal(await overview.getAttribute("aria-selected"), "true");
    await page.keyboard.press("Enter");
    assert.equal(await runs.getAttribute("aria-selected"), "true");
    assert.equal(await page.getByRole("tabpanel", { name: "Runs" }).isVisible(), true);

    const open = page.getByRole("button", { name: "Review publication" });
    await open.click();
    const modal = page.getByRole("dialog", { name: "Publish build?" });
    assert.equal(await modal.isVisible(), true);
    assert.equal(await modal.getByRole("button", { name: "Cancel" }).evaluate(node => node === document.activeElement), true);
    await page.keyboard.press("Escape");
    assert.equal(await modal.isVisible(), false);
    assert.equal(await open.evaluate(node => node === document.activeElement), true);

    const show = page.getByRole("button", { name: "Show toast" });
    await show.click();
    const toast = page.locator("mm-toast-region");
    assert.equal(await toast.getByRole("status").textContent(), "Build complete");
    await toast.getByRole("button", { name: "Dismiss notification" }).click();
    assert.equal(await toast.locator(".mm-toast").count(), 0);
    assert.equal(await show.evaluate(node => node === document.activeElement), true);
    assert.deepEqual(errors.map(error => error.message), []);

    await page.setViewportSize({ width: 320, height: 800 });
    await trigger.click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 320), true);
    await page.close();
  });

  await t.test("copy retains the exact code text, and failure keeps it selectable", async () => {
    const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    await page.goto(url.href);
    const code = page.locator("mm-code-window code");
    const copy = page.getByRole("button", { name: "Copy", exact: true });
    const status = page.locator("mm-code-window [role=status]");
    await copy.click();
    await page.waitForFunction(() => document.querySelector("mm-code-window [role=status]").textContent === "Copied.");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await code.textContent());
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "writeText", {
        configurable: true, value: () => Promise.reject(new Error("denied")),
      });
    });
    await copy.click();
    await page.waitForFunction(() => document.querySelector("mm-code-window [role=status]").textContent.includes("unavailable"));
    assert.match(await status.textContent(), /unavailable/);
    assert.equal(await page.evaluate(() => String(getSelection())), await code.textContent());
    assert.equal(await copy.evaluate(node => node === document.activeElement), true);
    await context.close();
  });
});
