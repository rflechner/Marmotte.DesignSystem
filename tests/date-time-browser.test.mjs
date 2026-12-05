import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_TEST_URL || "http://127.0.0.1:8000/");
const url = new URL("examples/date-time.html", base);

test("Date & Time: native precision, form values and period validation", async (t) => {
  const executablePath = process.env.CHROMIUM_PATH || process.env.MARMOTTE_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());

  await t.test("all five precisions are usable on a mobile viewport", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on("pageerror", error => errors.push(error));
    await page.goto(url.href);
    await page.waitForFunction(() => customElements.get("mm-date-range"));
    const single = mode => page.locator('[aria-labelledby="single-' + mode + '-title"]');

    await single("year").getByLabel("Year").fill("2035");
    await single("month").getByLabel("Year").fill("2028");
    await single("month").getByLabel("Month", { exact: true }).selectOption("02");
    await single("date").getByLabel("Date", { exact: true }).fill("2028-02-29");
    await single("time").getByLabel("Time", { exact: true }).fill("07:45");
    await single("datetime-local").getByLabel("Local date and time").fill("2028-02-29T07:45");
    for (const [mode, expected] of [
      ["year", "2035"], ["month", "2028-02"], ["date", "2028-02-29"],
      ["time", "07:45"], ["datetime-local", "2028-02-29T07:45"],
    ]) {
      assert.equal(await single(mode).locator("mm-date-picker").evaluate(picker => picker.value), expected);
    }
    await single("month").getByRole("button", { name: "Show value" }).click();
    assert.equal(await single("month").locator("output").textContent(), "month: 02 · year: 2028");
    assert.equal(await page.locator("body").evaluate(node => getComputedStyle(node).colorScheme), "dark");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    await page.close();
  });

  await t.test("periods reject reversed values and preserve correct granularity", async () => {
    const page = await browser.newPage();
    await page.goto(url.href);
    await page.waitForFunction(() => customElements.get("mm-date-range"));

    for (const [mode, before, validEnd] of [
      ["year", "2025", "2026"], ["date", "2026-12-01", "2026-12-05"],
      ["time", "07:15", "09:30"], ["datetime-local", "2026-12-05T05:30", "2026-12-06T06:00"],
    ]) {
      const section = page.locator('[aria-labelledby="range-' + mode + '-title"]');
      const end = section.getByLabel("End", { exact: true });
      const error = section.locator("[data-range-error]");
      await end.fill(before);
      assert.equal(await end.getAttribute("aria-invalid"), "true");
      assert.equal(await error.textContent(), "End must be on or after start.");
      assert.equal(await end.evaluate(input => input.form.checkValidity()), false);
      await end.fill(validEnd);
      assert.equal(await end.evaluate(input => input.form.checkValidity()), true);
      assert.equal(await error.textContent(), "");
      assert.equal(await end.getAttribute("aria-invalid"), null);
    }

    const months = page.locator('[aria-labelledby="range-month-title"]');
    const endYear = months.locator("#end-month-year");
    const endMonth = months.locator("#end-month-month");
    assert.equal(await endMonth.evaluate(input => input.form.checkValidity()), true, "December to February across a year");
    await endYear.fill("2026");
    assert.equal(await endMonth.evaluate(input => input.form.checkValidity()), false);
    await months.getByRole("button", { name: "Reset" }).click();
    await page.waitForFunction(() => document.querySelector("#end-month-month").validity.valid);
    assert.deepEqual(await endMonth.evaluate(input => Object.fromEntries(new FormData(input.form))), {
      start_month: "12", start_year: "2026", end_month: "02", end_year: "2027",
    });
    await page.close();
  });

  await t.test("native controls and complete month fields work without JavaScript", async () => {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.goto(url.href);
    for (const [id, type] of [
      ["single-date", "date"], ["single-time", "time"], ["single-datetime-local", "datetime-local"],
    ]) {
      const input = page.locator("#" + id);
      assert.equal(await input.getAttribute("type"), type);
      assert.equal(await input.isVisible(), true);
    }
    const month = page.locator("#single-month-month");
    await month.selectOption("06");
    assert.equal(await month.inputValue(), "06");
    assert.equal(await page.locator("#single-month-year").isVisible(), true);
    await page.close();
  });
});
