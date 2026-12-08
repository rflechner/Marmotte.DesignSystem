import assert from "node:assert/strict";
import { test } from "node:test";

const { chromium } = await import(process.env.MARMOTTE_PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MARMOTTE_BLAZOR_URL || "http://127.0.0.1:5182/");

test("The Blazor catalogue loads packaged assets and keeps bindings after navigation", async t => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    // Newer SDKs probe for dotnet watch settings even under dotnet run.
    // Only this optional tooling endpoint may be absent; app assets must load.
    if (response.status() === 404 && new URL(response.url()).pathname === "/_framework/dotnet-browser-tools/hot-reload-settings.json") return;
    if (response.status() >= 400 && new URL(response.url()).origin === base.origin) errors.push(`${response.status()} ${response.url()}`);
  });
  const result = async (id, value) => {
    await page.waitForFunction(([key, text]) => document.querySelector(`[data-testid="${key}"]`)?.textContent.trim() === text, [id, value]);
  };

  await page.goto(base.href);
  await page.locator("mm-markdown .mm-md-body").waitFor();
  const button = page.getByRole("button", { name: "Run build", exact: true });
  await button.click();
  await result("build-count", "Builds run: 1");
  const project = page.getByRole("textbox", { name: "Project name" });
  await project.fill("QA");
  await project.press("Tab");
  await result("text-values", "QA · Update build logs.");

  const platform = page.getByRole("combobox", { name: "Platform" });
  await platform.click();
  await page.getByRole("option", { name: "macOS", exact: true }).click();
  await result("select-values", "macos · linux, windows");
  const multi = page.locator("mm-multi-select");
  await multi.locator(".mm-select-trigger").click();
  await multi.getByText("macOS", { exact: true }).click();
  await result("select-values", "macos · linux, windows, macos");
  await page.keyboard.press("Escape");

  const dateDemo = page.locator("article").filter({ has: page.getByRole("heading", { name: "Day picker with an in-field icon" }) });
  const calendar = dateDemo.getByRole("button", { name: "Open calendar: Release date" });
  await calendar.click();
  assert.ok(await dateDemo.locator('[data-date="2026-12-25"]').isDisabled());
  await dateDemo.locator('[data-date="2026-12-10"]').click();
  await result("release-date", "2026-12-10");
  const native = dateDemo.getByRole("checkbox", { name: "Use the native calendar" });
  await native.check();
  await dateDemo.locator('input[type=date]:visible').waitFor();
  assert.equal(await dateDemo.locator('input[type=date]:visible').inputValue(), "2026-12-10");
  await native.uncheck();
  await calendar.waitFor();
  const releaseWindow = page.getByRole("group", { name: "Release window", exact: true });
  const ends = releaseWindow.getByRole("textbox", { name: "End", exact: true });
  await ends.fill("2026-12-01");
  await ends.press("Tab");
  await releaseWindow.getByText("End must be on or after start.", { exact: true }).waitFor();
  await ends.fill("2026-12-13");
  await ends.press("Tab");
  await page.getByText(/2026-12-05 to 2026-12-13/).waitFor();


  await page.getByRole("tab", { name: "Overview" }).press("ArrowRight");
  await result("tab-value", "Runs");
  await page.getByRole("button", { name: "Review build" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await result("confirmed-count", "Confirmed builds: 1");

  const grid = page.locator(".mm-blazor-grid");
  assert.equal(await grid.getByText("Page 1 of 3 · 7 rows").count(), 1);
  await grid.getByRole("button", { name: "Build", exact: true }).click();
  await grid.locator("tbody tr").first().filter({ hasText: "Build 102" }).waitFor();
  await grid.getByRole("button", { name: "Next", exact: true }).click();
  await grid.locator("tbody tr").first().filter({ hasText: "Build 105" }).waitFor();
  await grid.getByRole("searchbox", { name: "Filter rows" }).fill("108");
  await grid.getByText("Page 1 of 1 · 1 rows").waitFor();
  await grid.getByRole("button", { name: "Edit", exact: true }).click();
  await grid.getByRole("combobox", { name: "Runner" }).click();
  await grid.getByRole("option", { name: "macOS", exact: true }).click();
  await grid.getByRole("cell", { name: "macOS", exact: true }).waitFor();

  await page.getByRole("button", { name: "Try 1,000 pages" }).click();
  await grid.getByText("Page 1 of 1000 · 10000 rows").waitFor();
  const jump = grid.getByRole("spinbutton", { name: "Go to page" });
  await jump.fill("1000");
  await jump.press("Tab");
  await grid.getByText("Page 1000 of 1000 · 10000 rows").waitFor();
  assert.ok(await grid.getByRole("button", { name: "Next", exact: true }).isDisabled());
  await grid.getByRole("cell", { name: "Build 10000", exact: true }).waitFor();

  const carousel = page.locator("mm-carousel");
  await carousel.getByRole("button", { name: "Next slide" }).click();
  await carousel.getByText(/2 \/ 3/).waitFor();
  await page.locator("mm-markdown").getByRole("heading", { name: "Prepare" }).waitFor();
  assert.ok(await carousel.locator("img").first().evaluate(img => img.complete && img.naturalWidth > 0));

  await page.getByRole("link", { name: "About this demo", exact: true }).first().click();
  await page.waitForURL(new URL("about", base).href);
  await page.getByRole("link", { name: "Back to the component catalogue" }).click();
  await page.waitForURL(base.href);
  await page.locator("mm-markdown .mm-md-body").waitFor();
  await button.click();
  await result("build-count", "Builds run: 1");
  await platform.click();
  await page.getByRole("option", { name: "Windows", exact: true }).click();
  await result("select-values", "windows · linux, windows");
  await calendar.click();
  await dateDemo.locator('[data-date="2026-12-11"]').click();
  await result("release-date", "2026-12-11");
  assert.deepEqual(errors, []);
});

test("The Blazor catalogue keeps links and dialogs usable on a phone viewport", async t => {
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(7500);
  await page.goto(base.href);
  await page.locator("mm-markdown .mm-md-body").waitFor();
  const nav = page.getByRole("button", { name: "Examples", exact: true });
  await nav.tap();
  await page.locator(".mm-side-trigger[aria-expanded=true]").waitFor();
  assert.equal(await nav.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  await page.locator(".mm-side-trigger[aria-expanded=false]").waitFor();
  assert.equal(await nav.getAttribute("aria-expanded"), "false");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  const icon = page.getByRole("button", { name: "Open calendar: Release date", exact: true });
  await icon.tap();
  await page.getByRole("dialog", { name: "Choose date: Release date" }).waitFor();
});
