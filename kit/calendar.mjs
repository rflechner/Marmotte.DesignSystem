const dayMs = 86400000;
const yearPageSize = 12;
const yearColumns = 3;
let nextId = 0;
const make = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};

function utc(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date;
}
const iso = date => date.toISOString().slice(0, 10);
const startMonth = date => utc(date.getUTCFullYear(), date.getUTCMonth(), 1);
const today = () => {
  const now = new Date();
  return utc(now.getFullYear(), now.getMonth(), now.getDate());
};
export function parseCalendarDate(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value) || value.startsWith("0000")) return null;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(+date) && iso(date) === value ? date : null;
}
function shiftMonth(date, amount) {
  const first = utc(date.getUTCFullYear(), date.getUTCMonth() + amount, 1);
  const last = utc(first.getUTCFullYear(), first.getUTCMonth() + 1, 0).getUTCDate();
  return utc(first.getUTCFullYear(), first.getUTCMonth(), Math.min(last, date.getUTCDate()));
}
const formatter = options => new Intl.DateTimeFormat(
  document.documentElement.lang || undefined, { ...options, timeZone: "UTC" },
);

export class MarmotteCalendar {
  constructor(input, { isDisabled, unavailableMessage }) {
    this.input = input;
    this.isDisabled = isDisabled;
    this.unavailableMessage = unavailableMessage;
    this.dateTime = input.type === "datetime-local";
    this.originalId = input.id;
    this.validator = input.cloneNode();
    this.label = input.labels?.[0]?.textContent.trim() || input.getAttribute("aria-label") || "Date";
    this.min = parseCalendarDate(input.min.slice(0, 10)) || utc(1, 0, 1);
    this.max = parseCalendarDate(input.max.slice(0, 10)) || utc(9999, 11, 31);
    this.group = make("div", "mm-calendar-fields");
    this.anchor = make("div", "mm-calendar-anchor");
    this.text = make("input", "mm-control");
    this.text.type = "text";
    this.text.placeholder = "YYYY-MM-DD";
    this.text.autocomplete = "off";
    this.text.required = this.dateTime ? false : input.required;
    if (!input.labels?.length || input.hasAttribute("aria-label")) this.text.setAttribute("aria-label", this.label);
    for (const attr of ["form", "aria-describedby", "aria-labelledby"]) {
      if (input.hasAttribute(attr)) this.text.setAttribute(attr, input.getAttribute(attr));
    }
    const id = "mm-calendar-" + (++nextId);
    this.trigger = make("button", "mm-button mm-outline mm-calendar-trigger");
    const svgNS = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(svgNS, "svg");
    icon.setAttribute("class", "mm-calendar-trigger-icon");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    icon.setAttribute("focusable", "false");
    const calendar = document.createElementNS(svgNS, "path");
    calendar.setAttribute("d", "M7 3v4m10-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z");
    icon.append(calendar);
    this.trigger.append(make("span", "mm-calendar-trigger-label", "Calendar"), icon);
    this.trigger.type = "button";
    this.trigger.setAttribute("aria-label", "Open calendar: " + this.label);
    this.trigger.setAttribute("aria-controls", id);
    this.trigger.setAttribute("aria-haspopup", "dialog");
    this.trigger.setAttribute("aria-expanded", "false");
    this.panel = make("div", "mm-calendar-panel");
    this.panel.id = id;
    this.panel.hidden = true;
    this.panel.setAttribute("role", "dialog");
    this.panel.setAttribute("aria-label", "Choose date: " + this.label);
    const header = make("div", "mm-calendar-header");
    this.prev = make("button", "mm-calendar-nav", "‹");
    this.next = make("button", "mm-calendar-nav", "›");
    for (const [button, amount] of [[this.prev, -1], [this.next, 1]]) {
      button.type = "button";
      button.addEventListener("click", () => {
        if (this.inYears) this.pageYears(amount);
        else this.go(shiftMonth(this.active, amount), true);
      });
    }
    this.title = make("span", "mm-sr-only");
    this.title.id = id + "-month";
    this.title.setAttribute("aria-live", "polite");
    this.month = make("span", "mm-calendar-month");
    this.yearToggle = make("button", "mm-calendar-year-toggle");
    this.yearToggle.type = "button";
    this.yearToggle.setAttribute("aria-controls", id + "-years");
    this.yearToggle.setAttribute("aria-expanded", "false");
    this.yearToggle.addEventListener("click", () => this.inYears ? this.closeYears(true) : this.openYears());
    const caption = make("div", "mm-calendar-title");
    caption.append(this.title, this.month, this.yearToggle);
    header.append(this.prev, caption, this.next);
    const table = this.table = make("table", "mm-calendar-grid");
    table.setAttribute("role", "grid");
    table.setAttribute("aria-labelledby", this.title.id);
    const weekdays = table.createTHead().insertRow();
    const shortWeekday = formatter({ weekday: "short" });
    const longWeekday = formatter({ weekday: "long" });
    for (let n = 0; n < 7; n++) {
      const date = utc(2024, 0, 1 + n); // A Monday.
      const th = make("th", "", shortWeekday.format(date));
      th.scope = "col";
      th.setAttribute("aria-label", longWeekday.format(date));
      weekdays.append(th);
    }
    this.days = table.createTBody();
    this.monthTitle = formatter({ month: "long", year: "numeric" });
    this.monthName = formatter({ month: "long" });
    this.dayLabel = formatter({ dateStyle: "full" });
    this.years = make("div", "mm-calendar-years");
    this.years.id = id + "-years";
    this.years.hidden = true;
    this.years.setAttribute("role", "group");
    this.years.setAttribute("aria-label", "Choose year");
    this.panel.append(header, table, this.years);
    this.anchor.append(this.text, this.trigger, this.panel);
    this.group.append(this.anchor);
    if (this.dateTime) {
      this.time = make("input", "mm-control");
      this.time.type = "time";
      this.time.step = "any"; // The original datetime field defines the combined step.
      this.time.id = id + "-time";
      const label = make("label", "mm-control-label", this.label + " (time)");
      label.htmlFor = this.time.id;
      const timeGroup = make("div", "mm-calendar-time");
      timeGroup.append(label, this.time);
      this.group.append(timeGroup);
      this.time.addEventListener("input", () => this.sync());
      this.time.addEventListener("change", () => this.sync());
    }
    this.text.addEventListener("input", () => this.sync());
    this.text.addEventListener("change", () => this.sync());
    this.trigger.addEventListener("click", () => this.panel.hidden ? this.open() : this.close(true));
    this.anchor.addEventListener("focusout", event => {
      if (this.anchor.contains(event.relatedTarget)) return;
      requestAnimationFrame(() => {
        if (!this.anchor.contains(document.activeElement)) this.close();
      });
    });
    this.anchor.addEventListener("keydown", event => this.onKeydown(event));
  }

  mount() {
    this.input.removeAttribute("id");
    if (this.originalId) this.text.id = this.originalId;
    this.input.hidden = true;
    this.input.readOnly = true; // Keep submitting its value; validate on the visible field.
    this.input.after(this.group);
    if (this.savedDraft?.submitted === this.input.value) {
      this.text.value = this.savedDraft.date;
      if (this.time) this.time.value = this.savedDraft.time;
      this.sync();
    } else this.resetDisplay();
    this.savedDraft = null;
  }

  unmount() {
    this.savedDraft = { submitted: this.input.value, date: this.text.value, time: this.time?.value };
    this.close();
    this.group.remove();
    this.text.removeAttribute("id");
    if (this.originalId) this.input.id = this.originalId;
    this.input.hidden = false;
    this.input.readOnly = false;
  }

  resetDisplay() {
    const [date, time] = this.input.value.split("T");
    this.text.value = date;
    if (this.time) this.time.value = time || "";
    this.sync();
  }

  sync() {
    const text = this.text.value;
    const time = this.time?.value;
    const complete = Boolean(text && (!this.dateTime || time));
    const validDate = !text || parseCalendarDate(text);
    this.validator.value = complete && validDate ? (this.dateTime ? text + "T" + time : text) : "";
    this.input.value = this.validator.value;
    if (!validDate) this.error = "Enter a valid date in YYYY-MM-DD format.";
    else if (text && this.isDisabled(text)) this.error = this.unavailableMessage();
    else if (!complete && (this.input.required || text || time)) {
      this.error = this.dateTime ? "Enter both a date and a time." : "";
    } else if (complete && !this.validator.validity.valid) {
      this.error = this.validator.validationMessage || "Choose a date and time within the allowed range.";
    } else this.error = "";
    this.updateValidity();
  }

  get selection() {
    return this.error || !this.input.value ? null : {
      precision: this.input.type, key: this.input.valueAsNumber, value: this.input.value,
    };
  }

  updateValidity() {
    const message = this.error || this.rangeError || "";
    this.text.setCustomValidity(message);
    if (message) this.text.setAttribute("aria-invalid", "true");
    else this.text.removeAttribute("aria-invalid");
  }

  setRangeError(message) {
    this.rangeError = message;
    this.text.toggleAttribute("data-range-invalid", Boolean(message));
    this.updateValidity();
  }

  clamp(date) {
    return +date < +this.min ? this.min : +date > +this.max ? this.max : date;
  }

  unavailable(date) {
    return +date < +this.min || +date > +this.max || this.isDisabled(iso(date));
  }

  updateAvailability() {
    this.sync();
    if (!this.panel.hidden && !this.inYears) this.go(this.active, this.days.contains(document.activeElement));
  }

  go(date, focus) {
    const previous = this.active;
    this.active = this.clamp(date);
    if (this.unavailable(this.active)) {
      const month = +startMonth(this.active);
      for (let distance = 1; distance < 31; distance++) {
        const choices = [new Date(+this.active + distance * dayMs), new Date(+this.active - distance * dayMs)];
        const available = choices.find(day => +startMonth(day) === month && !this.unavailable(day));
        if (available) {
          this.active = available;
          break;
        }
      }
    }
    this.render(previous ? Math.sign(+startMonth(this.active) - +startMonth(previous)) : 0);
    if (focus) {
      const next = this.days.querySelector('button[tabindex="0"]') || (!this.next.disabled ? this.next : !this.prev.disabled ? this.prev : this.trigger);
      next.focus({ preventScroll: true });
    }
  }

  moveDays(delta) {
    if (!delta) return;
    let candidate = new Date(+this.active + delta * dayMs);
    const step = Math.sign(delta) * dayMs;
    while (+candidate >= +this.min && +candidate <= +this.max) {
      if (!this.unavailable(candidate)) {
        this.go(candidate, true);
        return;
      }
      candidate = new Date(+candidate + step);
    }
  }

  open() {
    this.active = this.clamp(parseCalendarDate(this.text.value) || today());
    const rect = this.anchor.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const bottom = top + (viewport?.height ?? document.documentElement.clientHeight);
    const below = bottom - rect.bottom;
    const above = rect.top - top;
    const openAbove = below < 340 && above > below;
    this.anchor.toggleAttribute("data-above", openAbove);
    this.anchor.style.setProperty("--mm-calendar-room", Math.max(0, (openAbove ? above : below) - 8) + "px");
    this.panel.hidden = false;
    this.trigger.setAttribute("aria-expanded", "true");
    this.go(this.active, true);
  }

  close(restore = false) {
    if (this.panel.hidden) return;
    if (this.inYears) this.closeYears(false);
    this.panel.hidden = true;
    this.trigger.setAttribute("aria-expanded", "false");
    if (restore) this.trigger.focus({ preventScroll: true });
  }

  openYears() {
    this.inYears = true;
    const year = this.active.getUTCFullYear();
    this.yearStart = Math.max(1, Math.min(10000 - yearPageSize, year - 5));
    this.month.textContent = "Year";
    this.yearToggle.setAttribute("aria-expanded", "true");
    this.yearToggle.setAttribute("aria-label", "Back to days");
    this.table.hidden = true;
    this.years.hidden = false;
    this.renderYears(year);
  }

  closeYears(focus, year) {
    const next = year == null ? this.active : shiftMonth(this.active, (year - this.active.getUTCFullYear()) * 12);
    this.inYears = false;
    this.years.hidden = true;
    this.yearToggle.setAttribute("aria-expanded", "false");
    this.table.hidden = false;
    this.go(next, focus && year != null);
    if (focus && year == null) this.yearToggle.focus({ preventScroll: true });
  }

  pageYears(direction) {
    const minStart = Math.max(1, this.min.getUTCFullYear() - yearPageSize + 1);
    const maxStart = Math.min(10000 - yearPageSize, this.max.getUTCFullYear());
    this.yearStart = Math.max(minStart, Math.min(maxStart, this.yearStart + direction * yearPageSize));
    this.renderYears(direction < 0 ? this.yearStart + yearPageSize - 1 : this.yearStart);
  }

  renderYears(focused) {
    const end = this.yearStart + yearPageSize - 1;
    const min = this.min.getUTCFullYear();
    const max = this.max.getUTCFullYear();
    this.prev.disabled = this.yearStart <= min;
    this.next.disabled = end >= max;
    this.prev.setAttribute("aria-label", "Previous years");
    this.next.setAttribute("aria-label", "Next years");
    this.title.textContent = "Years " + this.yearStart + "–" + end;
    const focusYear = Math.max(min, this.yearStart, Math.min(max, end, focused));
    const items = document.createDocumentFragment();
    for (let year = this.yearStart; year <= end; year++) {
      const button = make("button", "mm-calendar-year", String(year));
      button.type = "button";
      button.dataset.year = year;
      button.disabled = year < min || year > max;
      button.tabIndex = year === focusYear ? 0 : -1;
      if (year === this.active.getUTCFullYear()) button.setAttribute("aria-current", "true");
      button.addEventListener("click", () => this.closeYears(true, year));
      items.append(button);
    }
    this.years.replaceChildren(items);
    this.years.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }

  navigateYears(event) {
    const year = Number(event.target.dataset.year);
    if (!year) return;
    const dir = getComputedStyle(this.panel).direction === "rtl" ? -1 : 1;
    const delta = { ArrowLeft: -dir, ArrowRight: dir, ArrowUp: -yearColumns, ArrowDown: yearColumns }[event.key];
    if (delta !== undefined) this.renderYears(year + delta);
    else if (event.key === "Home") this.renderYears(this.yearStart);
    else if (event.key === "End") this.renderYears(this.yearStart + yearPageSize - 1);
    else if (event.key === "PageUp" && !this.prev.disabled) this.pageYears(-1);
    else if (event.key === "PageDown" && !this.next.disabled) this.pageYears(1);
    else return;
    event.preventDefault();
  }

  render(direction = 0) {
    const first = startMonth(this.active);
    const offset = (first.getUTCDay() + 6) % 7;
    const maxDay = shiftMonth(first, 1).getTime() - dayMs;
    const title = this.monthTitle.format(first);
    if (this.title.textContent !== title) this.title.textContent = title;
    this.month.textContent = this.monthName.format(first);
    const year = String(first.getUTCFullYear());
    if (this.yearToggle.textContent !== year) this.yearToggle.textContent = year;
    this.yearToggle.setAttribute("aria-label", "Choose year: " + year);
    this.prev.setAttribute("aria-label", "Previous month");
    this.next.setAttribute("aria-label", "Next month");
    const rtl = getComputedStyle(this.panel).direction === "rtl";
    this.days.dataset.monthMotion = direction === 0 ? "" : (rtl ? -direction : direction) > 0 ? "right" : "left";
    this.prev.disabled = +first <= +startMonth(this.min);
    this.next.disabled = +first >= +startMonth(this.max);
    const selected = this.text.value;
    const current = iso(today());
    const frag = document.createDocumentFragment();
    for (let week = 0; week < 6; week++) {
      const row = make("tr");
      for (let weekday = 0; weekday < 7; weekday++) {
        const cell = make("td");
        const ms = +first + (week * 7 + weekday - offset) * dayMs;
        if (ms >= +first && ms <= maxDay) {
          const date = new Date(ms);
          const value = iso(date);
          const button = make("button", "mm-calendar-day", String(date.getUTCDate()));
          button.type = "button";
          button.dataset.date = value;
          const blocked = this.isDisabled(value);
          button.disabled = this.unavailable(date);
          button.toggleAttribute("data-unavailable", blocked);
          button.tabIndex = !button.disabled && ms === +this.active ? 0 : -1;
          button.setAttribute("aria-label", this.dayLabel.format(date));
          cell.setAttribute("aria-selected", String(value === selected));
          if (value === current) button.setAttribute("aria-current", "date");
          button.addEventListener("click", () => {
            if (this.unavailable(date)) return;
            this.text.value = value;
            this.text.dispatchEvent(new Event("input", { bubbles: true }));
            this.text.dispatchEvent(new Event("change", { bubbles: true }));
            this.close(true);
          });
          cell.append(button);
        }
        row.append(cell);
      }
      frag.append(row);
    }
    this.days.replaceChildren(frag);
  }

  onKeydown(event) {
    if (this.panel.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (this.inYears) this.closeYears(true);
      else this.close(true);
      return;
    }
    if (this.inYears) {
      this.navigateYears(event);
      return;
    }
    if (!event.target.matches(".mm-calendar-day")) return;
    const offset = (this.active.getUTCDay() + 6) % 7;
    const direction = getComputedStyle(this.panel).direction === "rtl" ? -1 : 1;
    const move = { ArrowLeft: -direction, ArrowRight: direction, ArrowUp: -7, ArrowDown: 7, Home: -offset, End: 6 - offset };
    const delta = move[event.key];
    if (delta !== undefined) this.moveDays(delta);
    else if (event.key === "PageUp" || event.key === "PageDown") {
      this.go(shiftMonth(this.active, (event.key === "PageUp" ? -1 : 1) * (event.shiftKey ? 12 : 1)), true);
    } else return;
    event.preventDefault();
  }
}
