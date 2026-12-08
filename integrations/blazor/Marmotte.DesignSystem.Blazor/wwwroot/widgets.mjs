import "./kit/components.mjs";
import "./kit/date-picker.mjs";
import "./kit/markdown-viewer.mjs";
import "./kit/carousel.mjs";

// Blazor owns only the empty host element. The existing kit can enhance or
// move its own descendants without invalidating a Razor render tree.
const mounts = new WeakMap();
let nextId = 0;
const unique = () => `mm-blazor-${++nextId}`;
function node(tag, className = "", text) {
  const result = document.createElement(tag);
  result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}
function label(text, id) {
  const result = node("label", "mm-control-label", text);
  result.htmlFor = id;
  return result;
}
function makeOption(value, text) {
  const option = node("option", "", text);
  option.value = value;
  return option;
}
function same(left, right) { return JSON.stringify(left) === JSON.stringify(right); }
function emit(mount, values) {
  if (same(values, mount.values)) return;
  mount.values = values;
  mount.callback.invokeMethodAsync("ChangedAsync", values).catch(error => {
    if (mount.host.isConnected) console.error(error);
  });
}
function selectWidget(s, mount, multiple) {
  const widget = node(multiple ? "mm-multi-select" : "mm-select");
  const id = unique();
  if (multiple) {
    const fieldset = node("fieldset", "mm-radio-options");
    fieldset.disabled = s.disabled;
    fieldset.append(node("legend", "mm-control-label", s.label));
    for (const { key, value } of s.options) {
      const row = node("label", "mm-option-label");
      const input = node("input");
      input.type = "checkbox";
      input.value = key;
      input.checked = s.values.includes(key);
      if (s.name) input.name = s.name;
      row.append(input, document.createTextNode(value));
      fieldset.append(row);
    }
    widget.append(fieldset);
    widget.addEventListener("mm-multi-select-change", e => emit(mount, e.detail.values));
  } else {
    const select = node("select", "mm-control");
    select.id = id;
    select.disabled = s.disabled;
    select.required = s.required;
    if (s.name) select.name = s.name;
    if (!s.options.some(o => o.key === "")) select.append(makeOption("", "Select an option"));
    for (const { key, value } of s.options) select.append(makeOption(key, value));
    select.value = s.value;
    widget.append(label(s.label, id), select);
    widget.addEventListener("change", () => emit(mount, [select.value]));
  }
  return widget;
}
function dateWidget(s, text, name) {
  const picker = node("mm-date-picker");
  const id = unique();
  if (s.inlineIcon) picker.setAttribute("calendar-trigger", "icon");
  if (s.native) picker.setAttribute("calendar", "native");
  if (s.disabledDates.length) picker.setAttribute("disabled-dates", s.disabledDates.join(" "));
  let setValue;
  let isEmpty;
  if (s.precision === "month") {
    picker.setAttribute("precision", "month");
    const fields = node("div", "mm-date-parts");
    const months = node("select", "mm-control");
    months.id = id + "-month";
    months.setAttribute("data-date-month", "");
    months.append(makeOption("", "Choose month"));
    const formatter = new Intl.DateTimeFormat(document.documentElement.lang || undefined, { month: "long", timeZone: "UTC" });
    for (let i = 0; i < 12; i++) months.append(makeOption(String(i + 1).padStart(2, "0"), formatter.format(new Date(Date.UTC(2020, i, 1)))));
    const frame = node("div", "mm-date-month-select");
    const indicator = node("span", "mm-date-month-indicator");
    indicator.setAttribute("aria-hidden", "true");
    indicator.append(node("span", "mm-select-chevron"));
    frame.append(months, indicator);
    const monthCell = node("div");
    monthCell.append(label("Month", months.id), frame);
    const year = node("input", "mm-control");
    year.id = id + "-year";
    year.type = "number";
    year.min = "1";
    year.max = "9999";
    year.setAttribute("data-date-year", "");
    if (name) { months.name = name + "_month"; year.name = name + "_year"; }
    months.required = year.required = s.required;
    const yearCell = node("div");
    yearCell.append(label("Year", year.id), year);
    fields.append(monthCell, yearCell);
    const group = node("fieldset", "mm-date-group");
    group.append(node("legend", "mm-control-label", text), fields);
    picker.append(group);
    setValue = value => {
      const [yyyy = "", mm = ""] = value.split("-");
      months.value = mm;
      year.value = yyyy;
    };
    isEmpty = () => !months.value && !year.value;
  } else {
    const input = node("input", "mm-control");
    input.id = id;
    input.type = ({ year: "number", time: "time", "datetime-local": "datetime-local" })[s.precision] || "date";
    input.required = s.required;
    if (name) input.name = name;
    if (s.min || input.type === "number") input.min = s.min || "1";
    if (s.max || input.type === "number") input.max = s.max || "9999";
    picker.append(label(text, id), input);
    setValue = value => { input.value = value; picker.resetDisplay?.(); };
    isEmpty = () => !(picker.primaryControl ?? input).value;
  }
  return { picker, setValue, isEmpty };
}
function dateWidgets(s, mount, range) {
  const a = dateWidget(s, range ? "Start" : s.label, range && s.name ? s.name + "_start" : s.name);
  a.setValue(range ? s.start : s.value);
  const fields = [a];
  let widget = a.picker;
  if (range) {
    const b = dateWidget(s, "End", s.name ? s.name + "_end" : undefined);
    b.setValue(s.end);
    fields.push(b);
    a.picker.setAttribute("data-range-start", "");
    b.picker.setAttribute("data-range-end", "");
    widget = node("mm-date-range");
    const wrapper = node("fieldset", "mm-date-group");
    wrapper.append(node("legend", "mm-control-label", s.label));
    const grid = node("div", "mm-date-range-fields");
    const error = node("p", "mm-control-error");
    error.setAttribute("data-range-error", "");
    error.setAttribute("aria-live", "polite");
    grid.append(a.picker, b.picker);
    wrapper.append(grid, error);
    widget.append(wrapper);
  }
  widget.addEventListener("change", () => {
    widget.refresh?.();
    const values = fields.map(({ picker, isEmpty }) => picker.value || (!s.required && isEmpty() ? "" : null));
    if (values.every(x => x !== null)) emit(mount, values);
  });
  return { widget, fields };
}
function carousel(s) {
  const result = node("mm-carousel");
  result.setAttribute("aria-label", s.label);
  const track = node("div");
  track.setAttribute("data-carousel-track", "");
  for (const slide of s.slides) {
    const figure = node("figure");
    figure.setAttribute("data-slide-title", slide.caption);
    const image = node("img");
    // Only browser image protocols; do not turn untrusted strings into markup.
    try {
      const src = new URL(slide.src, document.baseURI);
      if (["http:", "https:", "blob:"].includes(src.protocol)) image.src = src.href;
    } catch { /* Leave a broken URL unset and keep its alt text. */ }
    image.alt = slide.alt;
    image.loading = "lazy";
    figure.append(image, node("figcaption", "", slide.caption));
    track.append(figure);
  }
  result.append(track);
  return result;
}
export function sync(host, kind, s, callback) {
  const { value, values, start, end, native, markdown, disabledDates, ...shape } = s;
  const key = JSON.stringify([kind, shape]);
  const incoming = kind === "range" ? [start, end] : values ?? [value];
  let mount = mounts.get(host);
  if (!mount || mount.key !== key) {
    mount = { key, host, callback, values: incoming };
    mounts.set(host, mount);
    if (kind === "select" || kind === "multiselect") mount.widget = selectWidget(s, mount, kind === "multiselect");
    if (kind === "date" || kind === "range") Object.assign(mount, dateWidgets(s, mount, kind === "range"));
    if (kind === "carousel") mount.widget = carousel(s);
    if (kind === "markdown") {
      mount.widget = node("mm-markdown");
      mount.widget.setAttribute("toc-label", s.label);
      if (s.compact) mount.widget.setAttribute("mode", "compact");
      mount.widget.markdown = markdown;
    }
    host.replaceChildren(mount.widget);
    return;
  }
  if (kind === "markdown") {
    if (mount.widget.markdown !== markdown) mount.widget.markdown = markdown;
    return;
  }
  if (mount.fields) {
    const blocked = disabledDates.join(" ");
    for (const { picker } of mount.fields) {
      if (picker.calendar !== (native ? "native" : "marmotte")) picker.calendar = native ? "native" : "marmotte";
      if ((picker.getAttribute("disabled-dates") ?? "") !== blocked) picker.setAttribute("disabled-dates", blocked);
    }
    if (!same(incoming, mount.values)) {
      mount.fields.forEach(({ setValue }, i) => { if (incoming[i] !== mount.values[i]) setValue(incoming[i]); });
      mount.widget.refresh?.();
    }
  } else if (!same(incoming, mount.values)) {
    if (kind === "select") mount.widget.value = value;
    if (kind === "multiselect") mount.widget.values = values;
  }
  mount.values = incoming;
}

export function showDialog(dialog) {
  if (!dialog.open) dialog.showModal();
}
export function closeDialog(dialog) {
  if (dialog.open) dialog.close();
}
export async function copyText(text) {
  if (!navigator.clipboard) return false;
  try { await navigator.clipboard.writeText(text); return true; }
  catch { return false; }
}
