import { getColumnValue, pageSlots, parsePage, queryItems } from './grid-model.mjs';

const element = (tag, className = '', text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const control = (label, className = 'mm-grid-button') => {
  const node = element('button', className, label);
  node.type = 'button';
  return node;
};
const field = (label, input) => {
  const node = element('label', 'mm-grid-field');
  node.append(element('span', '', label), input);
  return node;
};
const EN = {
  search: 'Filter rows', previous: 'Previous', next: 'Next', jump: 'Go to page', go: 'Go',
  pageSize: 'Rows per page', pagination: 'Pagination', actions: 'Actions', loading: 'Loading rows…',
  saving: 'Saving…', saved: 'Changes saved.', loadError: 'Could not load rows.', retry: 'Retry',
  previousResults: 'Showing previous results. Editing is unavailable until rows are reloaded.',
  reloadPrevious: 'Reload previous results',
  empty: 'No rows yet.', noResults: 'No rows match the filters.', edit: 'Edit', save: 'Save', cancel: 'Cancel',
  finishEdit: 'Save or cancel the current edit first.', saveError: 'Could not save this row.',
  jumpError: total => `Enter a whole page number from 1 to ${total}.`,
  pageLabel: (page, total) => `Page ${page} of ${total}`,
  range: (first, last, total) => `Rows ${first}–${last} of ${total}`,
  pageButton: page => `Page ${page}`,
};
let sequence = 0;

export class MmDataGrid extends HTMLElement {
  #config;
  #state;
  #result;
  #root;
  #head;
  #body;
  #table;
  #status;
  #retry;
  #reloadPrevious;
  #syncControls = [];
  #successfulQuery;
  #failedLoad;
  #pager;
  #edit;
  #pending;
  #saveRequest;
  #cellScope;
  #loadFailed = false;
  #id = ++sequence;

  connectedCallback() {
    if (this.#config && !this.#root) { this.#mount(); void this.refresh(); }
    else if (this.#config && !this.#result) void this.refresh();
  }

  disconnectedCallback() {
    this.#pending?.abort();
    this.#saveRequest?.abort();
    this.#pending = undefined;
    this.#saveRequest = undefined;
    this.#cellScope?.abort();
    this.#result = undefined;
    this.#edit = undefined;
  }

  configure(config) {
    if (!Array.isArray(config.columns) || !config.columns.length) throw new TypeError('columns are required');
    if (new Set(config.columns.map(c => c.key)).size !== config.columns.length) throw new TypeError('Column keys must be unique');
    if (typeof config.rowKey !== 'function') throw new TypeError('rowKey is required');
    if (config.itemsProvider && typeof config.itemsProvider !== 'function') throw new TypeError('itemsProvider must be a function');
    const pageSize = config.pageSize ?? 25;
    if (!Number.isSafeInteger(pageSize) || pageSize <= 0) throw new RangeError('pageSize must be a positive integer');
    const pageSizes = [...new Set([pageSize, ...(config.pageSizes ?? [])])].sort((a, b) => a - b);
    if (pageSizes.some(size => !Number.isSafeInteger(size) || size <= 0)) throw new RangeError('pageSizes must be positive integers');
    this.#pending?.abort();
    this.#saveRequest?.abort();
    this.#saveRequest = undefined;
    this.#cellScope?.abort();
    this.#config = { ...config, pageSizes, items: [...(config.items ?? [])], labels: { ...EN, ...config.labels } };
    this.#state = { search: '', filters: Object.create(null), sort: null, pageIndex: 0, pageSize };
    this.#edit = undefined;
    this.#result = undefined;
    this.#successfulQuery = undefined;
    this.#failedLoad = undefined;
    this.#root = undefined;
    if (this.isConnected) { this.#mount(); return this.refresh(); }
  }

  get query() {
    if (!this.#state) return null;
    return { ...this.#state, filters: Object.fromEntries(Object.entries(this.#state.filters).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value])), sort: this.#state.sort && { ...this.#state.sort } };
  }

  #restoreQuery(query) {
    this.#state = { ...query, filters: Object.assign(Object.create(null), query.filters) };
    for (const sync of this.#syncControls) sync();
  }

  #mount() {
    const { labels, columns, pageSizes, search } = this.#config;
    this.#root = element('div', 'mm-grid');
    const toolbar = element('div', 'mm-grid-toolbar');
    const controls = [];
    if (columns.some(c => c.searchable)) {
      const input = element('input');
      input.type = 'search';
      input.addEventListener('change', () => this.#change(() => { this.#state.search = input.value; this.#state.pageIndex = 0; }, () => { input.value = this.#state.search; }));
      toolbar.append(field(search?.label ?? labels.search, input));
      controls.push([input, () => { input.value = this.#state.search; }]);
    }
    for (const column of columns.filter(c => c.filter)) {
      const { filter, key } = column;
      const selection = ['select', 'multi'].includes(filter.kind);
      const input = element(selection ? 'select' : 'input');
      if (filter.kind === 'multi') input.multiple = true;
      if (filter.kind === 'select') {
        const all = element('option', '', filter.allLabel ?? 'All');
        all.value = '';
        input.append(all);
      }
      if (selection) for (const option of filter.options ?? []) {
        const node = element('option', '', option.label);
        node.value = String(option.value);
        node.disabled = Boolean(option.disabled);
        input.append(node);
      }
      const sync = () => {
        const selected = this.#state.filters[key];
        if (input.multiple) for (const option of input.options) option.selected = selected?.includes(option.value) ?? false;
        else input.value = selected ?? '';
      };
      input.addEventListener('change', () => this.#change(() => {
        this.#state.filters[key] = input.multiple ? [...input.selectedOptions].map(o => o.value) : input.value;
        this.#state.pageIndex = 0;
      }, sync));
      toolbar.append(field(filter.label ?? column.header ?? key, input));
      controls.push([input, sync]);
    }
    if (pageSizes.length > 1) {
      const input = element('select');
      for (const size of pageSizes) {
        const option = element('option', '', size.toLocaleString());
        option.value = String(size);
        input.append(option);
      }
      const sync = () => { input.value = String(this.#state.pageSize); };
      sync();
      input.addEventListener('change', () => this.#change(() => { this.#state.pageSize = Number(input.value); this.#state.pageIndex = 0; }, sync));
      toolbar.append(field(labels.pageSize, input));
      controls.push([input, sync]);
    }
    this.#status = element('div', 'mm-grid-status');
    this.#status.setAttribute('role', 'status');
    this.#status.setAttribute('aria-atomic', 'true');
    this.#retry = control(labels.retry);
    this.#retry.hidden = true;
    this.#retry.addEventListener('click', () => {
      const failed = this.#failedLoad;
      if (!failed) return;
      this.#restoreQuery(failed.query);
      void this.refresh({ message: failed.message });
    });
    this.#reloadPrevious = control(labels.reloadPrevious);
    this.#reloadPrevious.hidden = true;
    this.#reloadPrevious.addEventListener('click', () => void this.refresh());
    const recovery = element('div', 'mm-grid-actions');
    recovery.append(this.#retry, this.#reloadPrevious);
    const scroll = element('div', 'mm-grid-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-labelledby', `mm-grid-caption-${this.#id}`);
    this.#table = element('table', 'mm-grid-table');
    const caption = element('caption', '', this.#config.caption ?? 'Results');
    caption.id = `mm-grid-caption-${this.#id}`;
    this.#head = element('thead');
    this.#body = element('tbody');
    this.#table.append(caption, this.#head, this.#body);
    scroll.append(this.#table);
    this.#pager = element('nav', 'mm-grid-pager');
    this.#pager.setAttribute('aria-label', labels.pagination);
    this.#root.append(toolbar, this.#status, recovery, scroll, this.#pager);
    this.replaceChildren(this.#root);
    this.#syncControls = controls.map(([, sync]) => sync);
    for (const sync of this.#syncControls) sync();
  }

  #change(change, undo = () => {}) {
    if (this.#edit) {
      undo();
      this.#status.textContent = this.#config.labels.finishEdit;
      return false;
    }
    change();
    void this.refresh();
    return true;
  }

  async refresh({ message } = {}) {
    if (!this.#root || !this.isConnected || this.#edit) return;
    this.#pending?.abort();
    const request = new AbortController();
    this.#pending = request;
    const query = this.query;
    const { itemsProvider, labels, items, columns } = this.#config;
    const recovering = [this.#retry, this.#reloadPrevious].includes(document.activeElement);
    this.#loadFailed = false;
    this.#failedLoad = undefined;
    this.#retry.hidden = this.#reloadPrevious.hidden = true;
    this.#table.setAttribute('aria-busy', 'true');
    for (const button of this.#body.querySelectorAll('[data-grid-edit]')) button.disabled = true;
    if (itemsProvider) this.#status.textContent = labels.loading;
    try {
      let result = itemsProvider ? await itemsProvider(query, request.signal) : queryItems(items, columns, query);
      if (request.signal.aborted || this.#pending !== request) return;
      if (!Array.isArray(result?.items) || !Number.isSafeInteger(result.totalCount) || result.totalCount < 0 ||
          result.items.length > query.pageSize || result.items.length > result.totalCount) {
        throw new TypeError('itemsProvider must return { items, totalCount } for the requested page');
      }
      const last = Math.max(0, Math.ceil(result.totalCount / query.pageSize) - 1);
      if (itemsProvider && query.pageIndex > last) {
        this.#state.pageIndex = last;
        return this.refresh({ message });
      }
      result = { ...result, pageIndex: itemsProvider ? query.pageIndex : result.pageIndex, pageSize: query.pageSize };
      const keys = result.items.map(item => this.#config.rowKey(item));
      if (keys.some(key => !['string', 'number'].includes(typeof key)) || new Set(keys.map(String)).size !== keys.length) {
        throw new TypeError('rowKey must return a unique string or number for each row');
      }
      this.#state.pageIndex = result.pageIndex;
      this.#result = result;
      this.#render();
      this.#successfulQuery = this.query;
      if (recovering && document.activeElement === document.body) this.querySelector('.mm-grid-scroll')?.focus();
      this.#status.textContent = message ? `${message} ${this.#resultMessage()}` : this.#resultMessage();
      this.dispatchEvent(new CustomEvent('mm-grid-page', { bubbles: true, detail: { ...this.query, totalCount: result.totalCount } }));
    } catch (error) {
      if (!request.signal.aborted && this.#pending === request) {
        this.#loadFailed = true;
        this.#failedLoad = { query, message };
        if (this.#successfulQuery) this.#restoreQuery(this.#successfulQuery);
        this.#retry.hidden = false;
        this.#reloadPrevious.hidden = !this.#result;
        this.#status.textContent = this.#result ? `${labels.loadError} ${labels.previousResults}` : labels.loadError;
        this.#render();
        if (recovering && document.activeElement === document.body) this.#retry.focus();
        this.dispatchEvent(new CustomEvent('mm-grid-error', { bubbles: true, detail: { error } }));
      }
    } finally {
      if (this.#pending === request) {
        this.#pending = undefined;
        this.#table.removeAttribute('aria-busy');
      }
    }
  }

  #resultMessage() {
    const { labels } = this.#config;
    const result = this.#result;
    if (!result?.totalCount) return (this.#state.search || Object.values(this.#state.filters).some(value => Array.isArray(value) ? value.length : value)) ? labels.noResults : labels.empty;
    const first = result.pageIndex * result.pageSize + 1;
    return `${labels.pageLabel(result.pageIndex + 1, Math.ceil(result.totalCount / result.pageSize))}. ${labels.range(first, first + result.items.length - 1, result.totalCount)}.`;
  }

  #render({ focus } = {}) {
    const active = document.activeElement;
    const previousFocus = this.contains(active) ? active.dataset.gridFocus : undefined;
    const { columns, labels, save } = this.#config;
    const header = element('tr');
    for (const column of columns) {
      const cell = element('th');
      cell.scope = 'col';
      const sort = this.#state.sort?.key === column.key ? this.#state.sort.direction : null;
      if (sort) cell.setAttribute('aria-sort', sort === 'asc' ? 'ascending' : 'descending');
      if (column.sortable) {
        const button = control(column.header ?? column.key, 'mm-grid-sort');
        const indicator = element('span', '', sort === 'asc' ? ' ↑' : sort === 'desc' ? ' ↓' : ' ↕');
        indicator.setAttribute('aria-hidden', 'true');
        button.append(indicator);
        button.dataset.gridFocus = `sort-${column.key}`;
        button.addEventListener('click', () => this.#change(() => {
          this.#state.sort = sort === 'desc' ? null : { key: column.key, direction: sort === 'asc' ? 'desc' : 'asc' };
          this.#state.pageIndex = 0;
        }));
        cell.append(button);
      } else cell.textContent = column.header ?? column.key;
      header.append(cell);
    }
    if (save && columns.some(c => c.editable || c.edit)) {
      const actions = element('th', '', labels.actions);
      actions.scope = 'col';
      header.append(actions);
    }
    this.#head.replaceChildren(header);
    this.#cellScope?.abort();
    this.#cellScope = new AbortController();
    this.#body.replaceChildren();
    for (const item of this.#result?.items ?? []) this.#body.append(this.#row(item));
    if (!this.#result?.items.length) {
      const row = element('tr');
      const cell = element('td', '', this.#loadFailed ? labels.loadError : this.#resultMessage());
      cell.colSpan = header.cells.length;
      row.append(cell);
      this.#body.append(row);
    }
    this.#renderPager();
    if (focus || (previousFocus && !active.isConnected)) {
      const candidates = [...this.querySelectorAll('[data-grid-focus]')].filter(n => n.getClientRects().length && !n.disabled);
      const target = candidates.find(n => n.dataset.gridFocus === (focus ?? previousFocus)) ??
        candidates.find(n => n.getAttribute('aria-current') === 'page') ?? this.querySelector('.mm-grid-scroll');
      target?.focus({ preventScroll: true });
    }
  }

  #row(item) {
    const { columns, rowKey, labels, save, rowLabel } = this.#config;
    const key = rowKey(item);
    const row = element('tr');
    const edit = this.#edit?.key === key ? this.#edit : null;
    row.toggleAttribute('data-editing', Boolean(edit));
    for (const column of columns) {
      const cell = element(column.rowHeader ? 'th' : 'td');
      if (column.rowHeader) cell.scope = 'row';
      const context = {
        item, key, column, value: edit ? getColumnValue(column, edit.draft) : getColumnValue(column, item),
        draft: edit?.draft, error: edit?.errors[column.key], signal: this.#cellScope.signal,
        setValue: value => {
          if (!edit || this.#edit !== edit || edit.saving) return;
          edit.draft = column.setValue ? column.setValue(edit.draft, value) : { ...edit.draft, [column.key]: value };
        },
      };
      if (edit && (column.editable || column.edit)) {
        const input = column.edit ? column.edit(context) : this.#defaultEditor(context);
        if (!(input instanceof HTMLElement)) throw new TypeError('An edit renderer must return an HTMLElement');
        input.dataset.gridFocus ??= `editor-${String(key)}-${column.key}`;
        cell.append(input);
        if (context.error) {
          const error = element('div', 'mm-grid-error', context.error);
          error.id = `mm-grid-error-${this.#id}-${columns.indexOf(column)}`;
          const target = input.matches('input,button,select,textarea,[role]') ? input : input.querySelector('input,button,select,textarea,[role]');
          if (target) {
            target.setAttribute('aria-invalid', 'true');
            target.setAttribute('aria-describedby', [target.getAttribute('aria-describedby'), error.id].filter(Boolean).join(' '));
          }
          cell.append(error);
        }
      } else {
        const value = column.render ? column.render(context) : context.value;
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value == null ? '' : String(value);
      }
      row.append(cell);
    }
    if (save && columns.some(c => c.editable || c.edit)) {
      const cell = element('td');
      const actions = element('div', 'mm-grid-actions');
      if (!edit) {
        const button = control(labels.edit);
        if (rowLabel) button.setAttribute('aria-label', `${labels.edit} ${rowLabel(item)}`);
        button.dataset.gridFocus = `edit-${String(key)}`;
        button.toggleAttribute('data-grid-edit', true);
        button.disabled = this.#loadFailed;
        button.addEventListener('click', () => {
          if (this.#edit || this.#pending || this.#loadFailed) return;
          this.#edit = { key, item, draft: this.#config.cloneDraft ? this.#config.cloneDraft(item) : { ...item }, errors: Object.create(null) };
          const first = columns.find(c => c.editable || c.edit);
          this.#render({ focus: `editor-${String(key)}-${first.key}` });
        });
        actions.append(button);
      } else {
        const submit = control(edit.saving ? labels.saving : labels.save);
        const cancel = control(labels.cancel);
        submit.toggleAttribute('data-primary', true);
        submit.disabled = cancel.disabled = Boolean(edit.saving);
        submit.dataset.gridFocus = `save-${String(key)}`;
        submit.addEventListener('click', () => void this.#save());
        cancel.addEventListener('click', () => {
          this.#edit = undefined;
          this.#render({ focus: `edit-${String(key)}` });
          this.#status.textContent = this.#resultMessage();
        });
        actions.append(submit, cancel);
      }
      cell.append(actions);
      row.append(cell);
    }
    return row;
  }

  #defaultEditor(context) {
    const input = element('input', 'mm-grid-editor');
    input.type = typeof context.value === 'number' ? 'number' : 'text';
    input.value = context.value ?? '';
    input.setAttribute('aria-label', context.column.header ?? context.column.key);
    input.addEventListener('input', () => context.setValue(input.type === 'number' && input.value !== '' ? input.valueAsNumber : input.value));
    return input;
  }

  async #save() {
    const edit = this.#edit;
    if (!edit || edit.saving) return;
    const { validate, save, labels, items, rowKey } = this.#config;
    const request = new AbortController();
    this.#saveRequest = request;
    edit.saving = true;
    edit.errors = Object.create(null);
    // Keep editors mounted while saving. A duplicate click is ignored by the guard above.
    this.#status.textContent = labels.saving;
    this.#table.toggleAttribute('data-saving', true);
    this.querySelector('[data-editing]')?.setAttribute('inert', '');
    try {
      const errors = await validate?.(edit.draft, edit.item);
      if (request.signal.aborted || this.#edit !== edit) return;
      if (errors && Object.keys(errors).length) { edit.errors = errors; return; }
      const result = await save({ key: edit.key, draft: edit.draft, original: edit.item, signal: request.signal });
      if (request.signal.aborted || this.#edit !== edit) return;
      if (result?.errors && Object.keys(result.errors).length) { edit.errors = result.errors; return; }
      const next = result?.item ?? edit.draft;
      if (rowKey(next) !== edit.key) throw new Error('Editing must preserve row keys');
      const index = items.findIndex(item => rowKey(item) === edit.key);
      if (index >= 0) items[index] = next;
      this.#edit = undefined;
      // Render before the load, so focus can return to Edit even for a slow provider.
      this.#render({ focus: `edit-${String(edit.key)}` });
      await this.refresh({ message: labels.saved });
    } catch (error) {
      if (!request.signal.aborted && this.#edit === edit) {
        this.#status.textContent = labels.saveError;
        this.dispatchEvent(new CustomEvent('mm-grid-error', { bubbles: true, detail: { error } }));
      }
    } finally {
      if (this.#saveRequest === request) {
        this.#saveRequest = undefined;
        this.#table.removeAttribute('data-saving');
        if (this.#edit === edit) {
          edit.saving = false;
          const bad = this.#config.columns.find(column => edit.errors[column.key]);
          this.#render({ focus: bad ? `editor-${String(edit.key)}-${bad.key}` : `save-${String(edit.key)}` });
          if (bad) this.#status.textContent = Object.values(edit.errors).join(' ');
        }
      }
    }
  }

  #renderPager() {
    const { labels } = this.#config;
    const result = this.#result;
    const count = result ? Math.ceil(result.totalCount / result.pageSize) : 0;
    this.#pager.hidden = count <= 1;
    this.#pager.replaceChildren();
    if (count <= 1) return;
    const current = result.pageIndex + 1;
    const fmt = number => number.toLocaleString(this.lang || document.documentElement.lang || undefined);
    const navigate = (page, label, name, prefix, disabled = false) => {
      const button = control(label);
      button.disabled = disabled;
      button.dataset.gridFocus = `${prefix}-${name}`;
      button.addEventListener('click', () => this.#go(page));
      return button;
    };
    const numberList = element('div', 'mm-grid-links');
    numberList.append(navigate(current - 1, labels.previous, 'previous', 'wide', current === 1));
    for (const slot of pageSlots(count, current)) {
      if (slot === null) {
        const gap = element('span', 'mm-grid-gap', '…');
        gap.setAttribute('aria-hidden', 'true');
        numberList.append(gap);
      } else {
        const page = navigate(slot, fmt(slot), slot, 'wide');
        page.setAttribute('aria-label', labels.pageButton(fmt(slot)));
        if (slot === current) page.setAttribute('aria-current', 'page');
        numberList.append(page);
      }
    }
    numberList.append(navigate(current + 1, labels.next, 'next', 'wide', current === count));
    const compact = element('div', 'mm-grid-mobile');
    const label = element('span', '', `${fmt(current)} / ${fmt(count)}`);
    label.setAttribute('aria-label', labels.pageLabel(fmt(current), fmt(count)));
    compact.append(navigate(current - 1, labels.previous, 'previous', 'compact', current === 1), label,
      navigate(current + 1, labels.next, 'next', 'compact', current === count));
    const jump = element('div', 'mm-grid-jump');
    const input = element('input');
    input.inputMode = 'numeric';
    input.value = String(current);
    input.dataset.gridFocus = 'jump';
    const go = control(labels.go);
    go.dataset.gridFocus = 'jump-go';
    const error = element('span', 'mm-grid-error');
    error.id = `mm-grid-jump-error-${this.#id}`;
    error.setAttribute('aria-live', 'polite');
    error.hidden = true;
    input.setAttribute('aria-describedby', error.id);
    input.addEventListener('input', () => { error.hidden = true; input.removeAttribute('aria-invalid'); });
    const submit = () => {
      const page = parsePage(input.value, count);
      if (page === null) {
        error.textContent = labels.jumpError(fmt(count));
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      } else this.#go(page);
    };
    go.addEventListener('click', submit);
    input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); submit(); } });
    jump.append(field(labels.jump, input), go, error);
    this.#pager.append(numberList, compact, jump);
  }

  #go(page) {
    const result = this.#result;
    if (!result || (!this.#loadFailed && page === result.pageIndex + 1) || page < 1 || page > Math.ceil(result.totalCount / result.pageSize)) return;
    this.#change(() => { this.#state.pageIndex = page - 1; });
  }
}

if (!customElements.get('mm-data-grid')) customElements.define('mm-data-grid', MmDataGrid);
