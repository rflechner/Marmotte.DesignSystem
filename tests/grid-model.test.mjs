import assert from 'node:assert/strict';
import test from 'node:test';
import { pageSlots, parsePage, queryItems } from '../kit/grid-model.mjs';

test('pagination stays bounded at both ends and around page 527', () => {
  assert.deepEqual(pageSlots(0, 0), []);
  assert.deepEqual(pageSlots(1, 1), [1]);
  assert.deepEqual(pageSlots(7, 4), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(pageSlots(1000, 1), [1, 2, 3, 4, 5, null, 1000]);
  assert.deepEqual(pageSlots(1000, 527), [1, null, 526, 527, 528, null, 1000]);
  assert.deepEqual(pageSlots(1000, 1000), [1, null, 996, 997, 998, 999, 1000]);
  for (let page = 1; page <= 1000; page++) {
    const slots = pageSlots(1000, page);
    const numbers = slots.filter(n => n !== null);
    assert.ok(slots.length <= 7 && numbers.includes(page));
    assert.deepEqual(numbers, [...new Set(numbers)].sort((a, b) => a - b));
  }
});

test('direct access validates the whole number without silently changing page', () => {
  assert.equal(parsePage(' 1000 ', 1000), 1000);
  for (const bad of ['', '0', '-1', '1e3', '2.5', '1001', 'x', '9'.repeat(50)]) assert.equal(parsePage(bad, 1000), null);
});

test('search and multi-filter operate on raw values before stable sort and paging', () => {
  const columns = [
    { key: 'name', searchable: true },
    { key: 'score', sortable: true, value: row => row.stats.score, render: () => 'Rendered badge' },
    { key: 'status', filter: { kind: 'multi' } },
    { key: 'os', filter: { kind: 'select' } },
  ];
  const rows = [
    { id: 1, name: 'A dev', stats: { score: 2 }, status: 'passed', os: 'Linux' },
    { id: 2, name: 'B dev', stats: { score: 9 }, status: 'queued', os: 'Linux' },
    { id: 3, name: 'C dev', stats: { score: 9 }, status: 'passed', os: 'Linux' },
    { id: 4, name: 'D docs', stats: { score: 99 }, status: 'passed', os: 'Linux' },
    { id: 5, name: 'E dev', stats: { score: 99 }, status: 'passed', os: 'Windows' },
    { id: 6, name: 'F dev', stats: { score: 99 }, status: 'failed', os: 'Linux' },
  ];
  const query = { search: 'DEV', filters: { status: ['passed', 'queued'], os: 'Linux' }, sort: { key: 'score', direction: 'desc' }, pageIndex: 0, pageSize: 2 };
  assert.deepEqual(queryItems(rows, columns, query), { items: [rows[1], rows[2]], totalCount: 3, pageIndex: 0 });
  assert.deepEqual(queryItems(rows, columns, { ...query, pageIndex: 100 }), { items: [rows[0]], totalCount: 3, pageIndex: 1 });
  assert.equal(rows[0].id, 1);
});
