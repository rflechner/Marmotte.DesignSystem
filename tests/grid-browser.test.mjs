import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const url = process.env.MARMOTTE_TEST_URL ?? 'http://localhost:8000/';
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  args: ['--no-sandbox'],
});
test.after(() => browser.close());

test('catalog and grid load under a project subpath; large paging and inline controls work', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await page.getByRole('link', { name: 'Examples ↗', exact: true }).click();
    await page.getByRole('navigation', { name: 'Example catalogue' }).getByRole('link', { name: 'Data grid', exact: true }).click();
    await page.getByText('Page 1 of 1000. Rows 1–10 of 10000.').waitFor();
    assert.equal(await page.locator('tbody mm-badge').count(), 10);
    assert.equal(await page.locator('tbody mm-progress progress').count(), 10);
    const jump = page.getByLabel('Go to page');
    await jump.fill('0');
    await jump.press('Enter');
    assert.equal(await jump.getAttribute('aria-invalid'), 'true');
    await jump.fill('527');
    await jump.press('Enter');
    await page.locator('.mm-grid-links [aria-current=page]').getByText('527', { exact: true }).waitFor();
    assert.deepEqual(await page.locator('.mm-grid-links button').allTextContents(), ['Previous', '1', '526', '527', '528', '1,000', 'Next']);
    await jump.fill('1000');
    await page.getByRole('button', { name: 'Go', exact: true }).click();
    assert.ok(await page.locator('.mm-grid-links').getByRole('button', { name: 'Next' }).isDisabled());
    await page.setViewportSize({ width: 320, height: 700 });
    assert.ok(await page.locator('.mm-grid-mobile').isVisible());
    assert.equal(await page.locator('.mm-grid-mobile span').textContent(), '1,000 / 1,000');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Project', exact: true }).click();
    assert.equal(await page.locator('[aria-sort]').getAttribute('aria-sort'), 'ascending');
    assert.ok(await page.locator('.mm-grid-links').getByRole('button', { name: 'Previous' }).isDisabled());
    await page.locator('.mm-grid-toolbar select').first().selectOption('Running');
    assert.equal(await page.locator('tbody mm-badge').first().textContent(), 'Running');
    const row = page.locator('tbody tr').first();
    const before = await row.locator('td').nth(3).textContent();
    const after = before === 'Windows' ? 'macOS' : 'Windows';
    await row.getByRole('button', { name: /Edit build/ }).click();
    await row.getByLabel('Runner').selectOption(after);
    await row.getByRole('button', { name: 'Cancel' }).click();
    assert.equal(await row.locator('td').nth(3).textContent(), before);
    await row.getByRole('button', { name: /Edit build/ }).click();
    await row.getByLabel('Runner').selectOption(after);
    await row.getByRole('button', { name: 'Save' }).click();
    await page.getByText(/Changes saved/).waitFor();
    assert.equal(await row.locator('td').nth(3).textContent(), after);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

test('server errors preserve the draft and stale pages cannot replace the current result', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(new URL('examples/data-grid.html', url).href);
    await page.locator('tbody th').first().waitFor();
    await page.evaluate(async () => {
      const grid = document.querySelector('mm-data-grid');
      window.requests = [];
      const config = {
        caption: 'Test',
        rowKey: i => i.id, columns: [{ key: 'name', header: 'Name', editable: true }],
        pageSize: 1,
        itemsProvider: q => new Promise(resolve => window.requests.push({ q, resolve })),
        save: () => ({ errors: { name: 'Name is taken.' } }),
      };
      grid.configure(config);
      window.requests.shift().resolve({ items: [{ id: 1, name: 'First' }], totalCount: 4 });
    });
    await page.getByText('First', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('textbox', { name: 'Name' }).fill('Edited');
    await page.getByRole('button', { name: 'Save' }).click();
    assert.equal(await page.getByRole('textbox', { name: 'Name' }).inputValue(), 'Edited');
    assert.equal(await page.getByRole('textbox', { name: 'Name' }).getAttribute('aria-invalid'), 'true');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Page 2', exact: true }).click();
    await page.getByRole('button', { name: 'Page 3', exact: true }).click();
    await page.evaluate(() => {
      const [old, latest] = window.requests;
      latest.resolve({ items: [{ id: 3, name: 'Current' }], totalCount: 4 });
      old.resolve({ items: [{ id: 2, name: 'Stale' }], totalCount: 4 });
    });
    await page.getByText('Current', { exact: true }).waitFor();
    assert.equal(await page.getByText('Stale', { exact: true }).count(), 0);
  } finally { await page.close(); }
});

test('a failed page keeps previous rows read-only and Retry requests the failed page', async () => {
  const page = await browser.newPage();
  try {
    await page.goto(new URL('examples/data-grid.html', url).href);
    await page.locator('tbody th').first().waitFor();
    await page.evaluate(async () => {
      const grid = document.querySelector('mm-data-grid');
      window.pageRequests = [];
      let failPageTwo = true;
      await grid.configure({
        rowKey: i => i.id, columns: [{ key: 'name', header: 'Name', editable: true }],
        pageSize: 1,
        itemsProvider: async q => {
          window.pageRequests.push(q.pageIndex);
          if ((q.pageIndex === 1 && failPageTwo) || (q.pageIndex === 0 && window.pageRequests.length === 4)) {
            if (q.pageIndex === 1) failPageTwo = false;
            throw new Error('Temporary service error');
          }
          return { items: [{ id: q.pageIndex + 1, name: q.pageIndex ? 'Second' : 'First' }], totalCount: 2 };
        },
        save: () => ({}),
      });
    });
    await page.getByText('First', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Page 2', exact: true }).click();
    await page.getByRole('button', { name: 'Retry', exact: true }).waitFor();
    assert.equal(await page.locator('tbody td').first().textContent(), 'First');
    assert.equal(await page.locator('.mm-grid-links [aria-current=page]').textContent(), '1');
    assert.equal(await page.evaluate(() => document.querySelector('mm-data-grid').query.pageIndex), 0);
    assert.ok(await page.getByRole('button', { name: 'Edit', exact: true }).isDisabled());
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await page.getByText('Second', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.querySelector('mm-data-grid').query.pageIndex), 1);
    assert.deepEqual(await page.evaluate(() => window.pageRequests), [0, 1, 1]);
    assert.ok(await page.getByRole('button', { name: 'Edit', exact: true }).isEnabled());
    await page.getByRole('button', { name: 'Page 1', exact: true }).click();
    await page.getByRole('button', { name: 'Retry', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.querySelector('mm-data-grid').query.pageIndex), 1);
    await page.getByRole('button', { name: 'Reload previous results' }).click();
    await page.getByRole('button', { name: 'Edit', exact: true }).waitFor();
    assert.ok(await page.getByRole('button', { name: 'Edit', exact: true }).isEnabled());
    assert.deepEqual(await page.evaluate(() => window.pageRequests), [0, 1, 1, 0, 1]);
  } finally { await page.close(); }
});
