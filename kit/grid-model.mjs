/** Returns up to seven page slots. Null denotes a noninteractive ellipsis. Pages are one-based. */
export function pageSlots(pageCount, currentPage) {
  if (!Number.isSafeInteger(pageCount) || pageCount < 1) return [];
  const page = Math.max(1, Math.min(pageCount, Number.isSafeInteger(currentPage) ? currentPage : 1));
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, null, pageCount];
  if (page >= pageCount - 3) return [1, null, pageCount - 4, pageCount - 3, pageCount - 2, pageCount - 1, pageCount];
  return [1, null, page - 1, page, page + 1, null, pageCount];
}

export function parsePage(value, pageCount) {
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return null;
  const page = Number(text);
  return Number.isSafeInteger(page) && page >= 1 && page <= pageCount ? page : null;
}

export const getColumnValue = (column, item) => column.value ? column.value(item) : item[column.key];

function textOf(value) {
  return String(value ?? '').toLocaleLowerCase();
}

/** Derives the current page from raw row data, never from rendered cells. */
export function queryItems(items, columns, query) {
  const phrase = textOf(query.search).trim();
  const enabled = columns.filter(column => column.searchable);
  const local = items.filter(item => {
    if (phrase && !enabled.some(column => textOf(getColumnValue(column, item)).includes(phrase))) return false;
    return columns.every(column => {
      const filter = Object.hasOwn(query.filters, column.key) ? query.filters[column.key] : undefined;
      if (filter === undefined || filter === '' || (Array.isArray(filter) && !filter.length)) return true;
      const value = getColumnValue(column, item);
      if (column.filter?.matches) return column.filter.matches(value, filter, item);
      if (Array.isArray(filter)) return filter.includes(String(value ?? ''));
      if (column.filter?.kind === 'select') return String(value ?? '') === filter;
      return textOf(value).includes(textOf(filter).trim());
    });
  });
  const sortColumn = columns.find(column => column.key === query.sort?.key && column.sortable);
  if (sortColumn) {
    const sign = query.sort.direction === 'desc' ? -1 : 1;
    local.sort((a, b) => {
      const av = getColumnValue(sortColumn, a), bv = getColumnValue(sortColumn, b);
      let result;
      if (sortColumn.compare) result = sortColumn.compare(av, bv, a, b);
      else if (typeof av === 'number' && typeof bv === 'number') result = av - bv;
      else result = String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true, sensitivity: 'base' });
      return sign * result;
    });
  }
  const last = Math.max(0, Math.ceil(local.length / query.pageSize) - 1);
  const pageIndex = Math.min(last, query.pageIndex);
  const start = pageIndex * query.pageSize;
  return { items: local.slice(start, start + query.pageSize), totalCount: local.length, pageIndex };
}
