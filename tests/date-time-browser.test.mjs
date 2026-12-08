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
    await single("datetime-local").getByLabel("Local date and time", { exact: true }).fill("2028-02-29");
    await single("datetime-local").getByLabel("Local date and time (time)", { exact: true }).fill("07:45");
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

  await t.test("native month selects align with the other Marmotte dropdown chevrons", async () => {
    const page = await browser.newPage({ viewport: { width: 620, height: 810 } });
    t.after(() => page.close());
    await page.goto(new URL("examples/components.html", base).href + "#single-heading");
    const trigger = page.locator("#single-heading + form .mm-select-trigger");
    await trigger.waitFor();
    const reference = await trigger.evaluate(button => {
      const field = button.parentElement.getBoundingClientRect();
      const arrow = button.querySelector(".mm-select-chevron").getBoundingClientRect();
      return { end: field.right - arrow.right, mid: arrow.top + arrow.height / 2 - field.top - field.height / 2,
        width: arrow.width, rotation: getComputedStyle(button.querySelector(".mm-select-chevron")).transform };
    });
    await page.goto(url.href + "#single-month-title");
    const months = page.locator("select[data-date-month]");
    assert.equal(await months.count(), 3);
    for (const select of await months.all()) {
      const chevron = select.locator("..").locator(".mm-select-chevron");
      const field = await select.boundingBox();
      const arrow = await chevron.boundingBox();
      assert.ok(Math.abs((field.x + field.width - arrow.x - arrow.width) - reference.end) < 1);
      assert.ok(Math.abs((arrow.y + arrow.height / 2 - field.y - field.height / 2) - reference.mid) < 1);
      assert.ok(Math.abs(arrow.width - reference.width) < 1);
      assert.equal(await chevron.evaluate(el => getComputedStyle(el).transform), reference.rotation);
      assert.equal(await select.evaluate(el => getComputedStyle(el).appearance), "none");
    }
    await page.locator("#single-month-month").selectOption("02");
    const demo = page.locator('[aria-labelledby="single-month-title"]');
    await demo.getByRole("button", { name: "Show value" }).click();
    assert.equal(await demo.locator("output").textContent(), "month: 02 · year: 2026");
  });

  await t.test("the in-field icon opens the calendar without taking over text editing", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    t.after(() => page.close());
    await page.goto(url.href + "#inline-calendar-title");
    const example = page.locator('[aria-labelledby="inline-calendar-title"]');
    const field = example.getByRole("textbox", { name: "Date with calendar icon", exact: true });
    const trigger = example.getByRole("button", { name: "Open calendar: Date with calendar icon", exact: true });
    const dialog = example.getByRole("dialog");
    await field.tap({ position: { x: 25, y: 22 } });
    assert.ok(await field.evaluate(node => node === document.activeElement));
    assert.equal(await dialog.count(), 0);
    const inputBox = await field.boundingBox();
    const buttonBox = await trigger.boundingBox();
    assert.ok(buttonBox.width >= 44 && buttonBox.height >= 44);
    assert.ok(buttonBox.x > inputBox.x && buttonBox.x + buttonBox.width <= inputBox.x + inputBox.width + 0.5);
    assert.ok(buttonBox.y >= inputBox.y && buttonBox.y + buttonBox.height <= inputBox.y + inputBox.height + 0.5);
    assert.ok(await trigger.locator("svg").isVisible());
    assert.equal(await trigger.locator(".mm-calendar-trigger-label").isVisible(), false);

    await trigger.tap();
    assert.ok(await dialog.isVisible());
    await dialog.locator('[data-date="2026-12-10"]').tap();
    assert.equal(await field.inputValue(), "2026-12-10");
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    assert.ok(await trigger.evaluate(node => node === document.activeElement));
    await trigger.press("Enter");
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");

    await field.fill("2026-12-12");
    await example.getByRole("button", { name: "Show value" }).tap();
    assert.equal(await example.locator("output").textContent(), "value: 2026-12-12");

    const native = page.getByLabel("Use the native calendar");
    await native.check();
    assert.equal(await trigger.count(), 0);
    const original = example.locator('input[type="date"]');
    assert.ok(await original.isVisible());
    assert.equal(await original.inputValue(), "2026-12-12");
    await native.uncheck();
    assert.ok(await trigger.isVisible());
    assert.equal(await field.inputValue(), "2026-12-12");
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
      const fill = async value => {
        if (mode === "datetime-local") {
          const [date, time] = value.split("T");
          await end.fill(date);
          await section.getByLabel("End (time)", { exact: true }).fill(time);
        } else await end.fill(value);
      };
      await fill(before);
      assert.equal(await end.getAttribute("aria-invalid"), "true");
      assert.equal(await error.textContent(), "End must be on or after start.");
      assert.equal(await end.evaluate(input => input.form.checkValidity()), false);
      await fill(validEnd);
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

  await t.test("calendar overlays the page, navigates with the keyboard and keeps values when switching mode", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await page.goto(url.href);
    const section = page.locator('[aria-labelledby="single-date-title"]');
    const trigger = section.getByRole("button", { name: "Open calendar: Date" });
    await trigger.scrollIntoViewIfNeeded();
    const buttonTop = () => section.getByRole("button", { name: "Show value" }).evaluate(node => node.getBoundingClientRect().top + scrollY);
    const originalTop = await buttonTop();
    await trigger.click();
    page.setDefaultTimeout(5000);
    const cal = section.getByRole("dialog");
    assert.equal(await cal.getByRole("grid").isVisible(), true);
    assert.equal(await buttonTop(), originalTop);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.date), "2026-12-05");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.date), "2026-12-06");
    await page.keyboard.press("Enter");
    assert.equal(await cal.isVisible(), false);
    assert.equal(await trigger.evaluate(node => node === document.activeElement), true);
    assert.equal(await section.getByLabel("Date", { exact: true }).inputValue(), "2026-12-06");

    await trigger.click();
    await cal.getByRole("button", { name: "Next month" }).click();
    assert.equal(await cal.getByRole("grid").getAttribute("aria-labelledby") !== null, true);
    await cal.locator('[data-date="2027-01-08"]').click();
    assert.equal(await section.getByLabel("Date", { exact: true }).inputValue(), "2027-01-08");

    const toggle = page.getByRole("checkbox", { name: "Use the native calendar" });
    await toggle.check();
    await trigger.waitFor({ state: "hidden" });
    const native = section.getByLabel("Date", { exact: true });
    assert.equal(await native.getAttribute("type"), "date");
    assert.equal(await native.inputValue(), "2027-01-08");
    const datetime = page.locator('[aria-labelledby="single-datetime-local-title"]');
    const nativeDatetime = datetime.getByLabel("Local date and time", { exact: true });
    await nativeDatetime.fill("2028-02-29T17:15");
    await toggle.uncheck();
    await trigger.waitFor();
    assert.equal(await section.getByLabel("Date", { exact: true }).getAttribute("type"), "text");
    assert.equal(await section.getByLabel("Date", { exact: true }).inputValue(), "2027-01-08");
    assert.equal(await datetime.getByLabel("Local date and time", { exact: true }).inputValue(), "2028-02-29");
    assert.equal(await datetime.getByLabel("Local date and time (time)", { exact: true }).inputValue(), "17:15");

    await section.getByLabel("Date", { exact: true }).fill("2027-02-29");
    assert.equal(await section.locator("form").evaluate(node => node.checkValidity()), false);
    await section.getByRole("button", { name: "Reset" }).click();
    await page.waitForFunction(() => document.querySelector("#single-date").value === "2026-12-05");

    const range = page.locator('[aria-labelledby="range-date-title"]');
    const end = range.getByLabel("End", { exact: true });
    const data = () => range.locator("form").evaluate(node => [...new FormData(node)]);
    const valid = () => range.locator("form").evaluate(node => node.checkValidity());
    const backwards = [["start", "2026-12-05"], ["end", "2026-12-01"]];
    await end.fill("2026-12-01");
    assert.deepEqual(await data(), backwards);
    assert.equal(await valid(), false);
    await toggle.check();
    assert.deepEqual(await data(), backwards);
    assert.equal(await valid(), false);
    await toggle.uncheck();
    assert.deepEqual(await data(), backwards);
    assert.equal(await valid(), false);
    const endTrigger = range.getByRole("button", { name: "Open calendar: End" });
    await endTrigger.click();
    await page.keyboard.press("Escape");
    assert.equal(await endTrigger.evaluate(node => node === document.activeElement), true);
    await endTrigger.click();
    await range.getByRole("dialog").locator('[data-date="2026-12-08"]').click();
    assert.deepEqual(await data(), [["start", "2026-12-05"], ["end", "2026-12-08"]]);
    assert.equal(await valid(), true);
    assert.equal(await range.locator("[data-range-error]").textContent(), "");

    await page.close();
  });

  await t.test("unavailable dates are skipped and rejected in custom and native modes", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
    await page.goto(url.href);
    const section = page.locator('[aria-labelledby="single-date-title"]');
    const picker = section.locator("mm-date-picker");
    const input = section.getByLabel("Date", { exact: true });
    const trigger = section.getByRole("button", { name: "Open calendar: Date" });
    const check = () => section.locator("form").evaluate(form => form.checkValidity());
    const fallback = page.getByRole("checkbox", { name: "Use the native calendar" });
    await input.fill("2026-12-24");
    await trigger.click();
    assert.equal(await section.locator('[data-date="2026-12-25"]').isDisabled(), true);
    assert.equal(await section.locator('[data-date="2026-12-26"]').getAttribute("tabindex"), "-1");
    assert.equal(await section.locator('[data-date="2026-12-24"]').isEnabled(), true);
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.date), "2026-12-27");
    await page.keyboard.press("Enter");
    assert.equal(await input.inputValue(), "2026-12-27");
    assert.equal(await check(), true);

    await input.fill("2026-12-25");
    assert.equal(await check(), false);
    assert.equal(await input.evaluate(field => field.validationMessage), "This date is unavailable.");
    await fallback.check();
    assert.equal(await input.getAttribute("type"), "date");
    assert.equal(await input.inputValue(), "2026-12-25");
    assert.equal(await check(), false);
    await picker.evaluate(node => { node.disabledDates = ["2026-12-26"]; });
    assert.equal(await check(), true);
    await input.fill("2026-12-26");
    assert.equal(await check(), false);
    await fallback.uncheck();
    assert.equal(await check(), false);
    await picker.evaluate(node => { node.disabledDates = []; });
    assert.equal(await check(), true);

    const dates = page.locator('[aria-labelledby="range-datetime-local-title"]');
    const endPicker = dates.locator("[data-range-end]");
    const end = dates.getByLabel("End", { exact: true });
    const valid = () => dates.locator("form").evaluate(form => form.checkValidity());
    await endPicker.evaluate(node => { node.disabledDates = ["2026-12-05", "2026-12-06"]; });
    assert.equal(await valid(), false, "all times of an unavailable date are blocked");
    await end.fill("2026-12-05");
    assert.equal(await valid(), false);
    await endPicker.evaluate(node => { node.disabledDates = []; });
    assert.equal(await dates.locator("[data-range-error]").textContent(), "End must be on or after start.");
    assert.equal(await valid(), false);
    await end.fill("2026-12-06");
    assert.equal(await valid(), true);

    await page.close();
  });

  await t.test("months slide in both directions and the year grid keeps the date uncommitted", async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(url.href);
    const section = page.locator('[aria-labelledby="single-date-title"]');
    const trigger = section.getByRole("button", { name: "Open calendar: Date" });
    const date = section.getByLabel("Date", { exact: true });
    await trigger.click();
    const calendar = section.getByRole("dialog");
    const animation = locator => locator.evaluate(node => getComputedStyle(node).animationName);
    const row = calendar.locator("tbody tr").first();

    await calendar.getByRole("button", { name: "Next month" }).click();
    assert.equal(await animation(row), "mm-month-enter-right");
    assert.equal(await calendar.getByRole("button", { name: "Choose year: 2027" }).isVisible(), true);
    await calendar.getByRole("button", { name: "Previous month" }).click();
    assert.equal(await animation(row), "mm-month-enter-left");

    await calendar.getByRole("button", { name: "Choose year: 2026" }).click();
    const years = calendar.getByRole("group", { name: "Choose year" });
    assert.equal(await years.getByRole("button").count(), 12);
    assert.equal(await animation(years), "mm-years-enter");
    assert.equal(await years.getByRole("button", { name: "2026", exact: true }).getAttribute("aria-current"), "true");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.year), "2026");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.year), "2027");
    await page.keyboard.press("Enter");
    assert.equal(await calendar.getByRole("grid").getAttribute("role"), "grid");
    assert.equal(await calendar.getByRole("button", { name: "Choose year: 2027" }).isVisible(), true);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.date), "2027-12-05");
    assert.equal(await date.inputValue(), "2026-12-05", "year browsing must not submit or select a date");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await calendar.getByRole("button", { name: "Previous month" }).click();
    assert.equal(await animation(row), "none");
    await calendar.getByRole("button", { name: "Choose year: 2027" }).click();
    assert.equal(await animation(years), "none");
    await calendar.getByRole("button", { name: "Next years" }).click();
    assert.equal(await years.getByRole("button", { name: "2034", exact: true }).isVisible(), true);
    await page.keyboard.press("Escape");
    assert.equal(await years.isVisible(), false);
    assert.equal(await calendar.getByRole("button", { name: "Choose year: 2027" }).evaluate(node => node === document.activeElement), true);
    await page.keyboard.press("Escape");
    assert.equal(await calendar.isVisible(), false);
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
