import '../kit/components.mjs';
import '../kit/data-grid.mjs';
import { queryItems } from '../kit/grid-model.mjs';

const projects = ['Marmotte.Devops', 'Marmotte.ChatUi', 'Marmotte.DesignSystem'];
const states = ['Passed', 'Running', 'Queued', 'Failed'];
const runners = ['Linux', 'Windows', 'macOS'];
const tones = { Passed: 'success', Running: 'info', Queued: 'neutral', Failed: 'danger' };
const items = Array.from({ length: 10_000 }, (_, i) => ({
  id: i + 1,
  project: projects[i % projects.length],
  status: states[i % states.length],
  runner: runners[i % runners.length],
  progress: [100, 60, 0, 40][i % states.length],
}));
const columns = [
  { key: 'id', header: 'Run', sortable: true, rowHeader: true,
    render: ({ value }) => `#${value}` },
  { key: 'project', header: 'Project', sortable: true, searchable: true,
    render: ({ value }) => {
      const link = document.createElement('a');
      link.textContent = value;
      link.href = `https://github.com/rflechner/${value}`;
      return link;
    } },
  { key: 'status', header: 'Status', sortable: true,
    filter: { kind: 'select', label: 'Status', options: states.map(label => ({ value: label, label })) },
    render: ({ value }) => {
      const badge = document.createElement('mm-badge');
      badge.setAttribute('tone', tones[value]);
      badge.textContent = value;
      return badge;
    } },
  { key: 'progress', header: 'Progress', sortable: true,
    render: ({ value, item }) => {
      const content = document.createElement('span');
      const progress = document.createElement('mm-progress');
      const native = document.createElement('progress');
      native.max = 100;
      native.value = value;
      native.setAttribute('aria-label', `Build #${item.id} progress`);
      progress.append(native);
      content.append(progress, document.createTextNode(` ${value}%`));
      return content;
    } },
  { key: 'runner', header: 'Runner', sortable: true,
    edit: ({ value, setValue }) => {
      const select = document.createElement('select');
      select.className = 'mm-grid-editor';
      select.setAttribute('aria-label', 'Runner');
      for (const runner of runners) select.add(new Option(runner, runner));
      select.value = value;
      select.addEventListener('change', () => setValue(select.value));
      return select;
    } },
];

const grid = document.querySelector('#build-runs');
grid.configure({
  caption: 'Build runs', columns, rowKey: item => item.id, rowLabel: item => `build #${item.id}`,
  pageSize: 10, pageSizes: [10, 25, 50], search: { label: 'Filter by project' },
  itemsProvider: async (query, signal) => {
    // Replace this in-memory fixture with a fetch to any backend, forwarding the signal.
    signal.throwIfAborted();
    return queryItems(items, columns, query);
  },
  save: async ({ key, draft, signal }) => {
    signal.throwIfAborted();
    if (!runners.includes(draft.runner)) return { errors: { runner: 'Select a supported runner.' } };
    const position = items.findIndex(item => item.id === key);
    items[position] = { ...draft };
    return { item: items[position] };
  },
});
