const nextId = (() => {
  let index = 0;
  return (prefix) => {
    let candidate;
    do candidate = `mm-${prefix}-${++index}`; while (document.getElementById(candidate));
    return candidate;
  };
})();
const ensureId = (element, prefix) => element.id || (element.id = nextId(prefix));
const named = (element, prefix) => element instanceof Element ? ensureId(element, prefix) : null;

class MarmotteElement extends HTMLElement {
  connectedCallback() {
    if (this.ready) return;
    this.ready = true;
    this.setup();
  }

  emit(name, detail) {
    return this.dispatchEvent(new CustomEvent(name, { bubbles: true, detail, cancelable: true }));
  }
}

function associate(control, host) {
  const hint = host.querySelector("[data-help]");
  const error = host.querySelector("[data-error]");
  const descriptions = new Set((control.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
  if (hint) {
    hint.classList.add("mm-control-hint");
    descriptions.add(ensureId(hint, "help"));
  }
  if (error) {
    error.classList.add("mm-control-error");
    if (!error.hidden) {
      descriptions.add(ensureId(error, "error"));
      control.setAttribute("aria-invalid", "true");
    }
  }
  if (descriptions.size) control.setAttribute("aria-describedby", [...descriptions].join(" "));
}

class MmWordmark extends MarmotteElement {
  setup() {
    let brand = this.querySelector("a, span");
    if (!brand) {
      brand = document.createElement(this.hasAttribute("href") ? "a" : "span");
      if (brand instanceof HTMLAnchorElement) brand.href = this.getAttribute("href");
      const image = document.createElement("img");
      image.alt = "";
      image.src = new URL("./assets/marmotte-mascot.png", import.meta.url);
      brand.append(image, "Marmotte");
      const product = (this.getAttribute("product") || "").replace(/^\./, "");
      if (product) {
        const suffix = document.createElement("strong");
        suffix.textContent = `.${product}`;
        brand.append(suffix);
      }
      this.append(brand);
    }
    brand.classList.add("mm-brand");
  }
}

class MmButton extends MarmotteElement {
  static observedAttributes = ["variant", "disabled", "busy"];
  setup() {
    this.button = this.querySelector("button");
    if (!this.button) {
      this.button = document.createElement("button");
      this.button.append(...this.childNodes);
      this.append(this.button);
    }
    if (!this.button.hasAttribute("type")) this.button.type = "button";
    this.nativeDisabled = this.button.disabled;
    this.update();
  }
  attributeChangedCallback() {
    if (this.button) this.update();
  }
  update() {
    const busy = this.hasAttribute("busy");
    this.button.classList.add("mm-button");
    this.button.classList.remove("mm-primary", "mm-outline", "mm-danger");
    const variant = this.getAttribute("variant");
    this.button.classList.add(variant === "secondary" ? "mm-outline" : variant === "danger" ? "mm-danger" : "mm-primary");
    this.button.disabled = this.nativeDisabled || this.hasAttribute("disabled") || busy;
    this.button.setAttribute("aria-busy", String(busy));
    this.mark ??= Object.assign(document.createElement("span"), { className: "mm-loading-mark" });
    this.mark.setAttribute("aria-hidden", "true");
    if (busy) this.button.prepend(this.mark);
    else this.mark.remove();
  }
}

class MmCard extends MarmotteElement {
  setup() {
    this.classList.add("mm-card");
    this.classList.toggle("mm-paper", this.getAttribute("variant") === "paper");
  }
}

class MmBadge extends MarmotteElement {
  setup() { this.classList.add("mm-badge"); }
}

class MmCodeWindow extends MarmotteElement {
  setup() {
    this.classList.add("mm-window");
    const code = this.querySelector("pre code");
    if (!code) return;
    let bar = this.querySelector(".mm-bar");
    if (!bar && (this.hasAttribute("caption") || this.hasAttribute("copyable"))) {
      bar = document.createElement("div");
      bar.className = "mm-bar";
      const caption = document.createElement("span");
      caption.textContent = this.getAttribute("caption") || "";
      bar.append(caption);
      this.prepend(bar);
    }
    if (!this.hasAttribute("copyable") || !bar) return;
    const button = bar.querySelector("button") || document.createElement("button");
    button.hidden = false;
    button.type = "button";
    button.classList.add("mm-button", "mm-outline", "mm-copy");
    button.textContent = this.getAttribute("copy-label") || "Copy";
    if (!button.parentNode) bar.append(button);
    const status = document.createElement("span");
    status.className = "mm-copy-status";
    status.setAttribute("role", "status");
    this.append(status);
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(code.textContent);
        status.textContent = this.getAttribute("copied-label") || "Copied.";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        status.textContent = this.getAttribute("copy-error-label") || "Automatic copy unavailable. Copy the selected code manually.";
      }
    });
  }
}

class MmAlert extends MarmotteElement {
  setup() {
    this.classList.add("mm-alert");
    if (this.getAttribute("announce") === "polite") this.setAttribute("role", "status");
    if (this.getAttribute("announce") === "urgent") this.setAttribute("role", "alert");
  }
}

class MmTextField extends MarmotteElement {
  setup() {
    const input = this.querySelector("input, textarea");
    if (!input) return;
    input.classList.add("mm-control");
    const label = this.querySelector("label");
    if (label) {
      label.classList.add("mm-control-label");
      label.htmlFor = ensureId(input, "field");
    }
    associate(input, this);
  }
  get value() { return this.querySelector("input, textarea")?.value ?? ""; }
  set value(value) { const input = this.querySelector("input, textarea"); if (input) input.value = value; }
}

class MmTabs extends MarmotteElement {
  setup() {
    const list = this.querySelector("[data-tab-list]");
    if (!list) return;
    this.panels = Array.from(this.querySelectorAll("[data-tab-panel]"));
    this.tabs = Array.from(list.querySelectorAll("button[data-tab]")).filter(tab => this.panels.some(panel => panel.dataset.tabPanel === tab.dataset.tab));
    if (!this.tabs.length) return;
    list.hidden = false;
    list.classList.add("mm-tab-list");
    list.setAttribute("role", "tablist");
    for (const [index, tab] of this.tabs.entries()) {
      tab.classList.add("mm-tab");
      tab.type = "button";
      tab.setAttribute("role", "tab");
      const panel = this.panel(tab);
      panel.classList.add("mm-tab-panel");
      panel.setAttribute("role", "tabpanel");
      panel.tabIndex = 0;
      tab.setAttribute("aria-controls", ensureId(panel, "panel"));
      panel.setAttribute("aria-labelledby", ensureId(tab, "tab"));
      tab.addEventListener("click", () => this.select(tab.dataset.tab));
      tab.addEventListener("keydown", (event) => {
        const steps = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: this.tabs.length - 1 };
        if (!(event.key in steps)) return;
        event.preventDefault();
        const target = this.tabs[(steps[event.key] + this.tabs.length) % this.tabs.length];
        this.tabs.forEach(candidate => candidate.tabIndex = candidate === target ? 0 : -1);
        target.focus();
      });
    }
    this.select(this.getAttribute("selected") || this.tabs[0].dataset.tab, false);
  }
  panel(tab) { return this.panels.find(panel => panel.dataset.tabPanel === tab.dataset.tab); }
  select(id, notify = true) {
    if (!this.tabs?.some(tab => tab.dataset.tab === id)) id = this.tabs?.[0]?.dataset.tab;
    if (!id) return;
    const prior = this.selectedId;
    this.selectedId = id;
    for (const tab of this.tabs) {
      const active = tab.dataset.tab === id;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      this.panel(tab).hidden = !active;
    }
    if (notify && prior !== id) this.emit("mm-tab-change", { id });
  }
}

class MmDialog extends MarmotteElement {
  setup() {
    this.dialog = this.querySelector("dialog");
    if (!this.dialog) return;
    this.dialog.classList.add("mm-dialog");
    const heading = this.dialog.querySelector("[data-dialog-title], h1, h2, h3, h4");
    if (heading) this.dialog.setAttribute("aria-labelledby", ensureId(heading, "dialog-title"));
    this.querySelectorAll("[data-dialog-open]").forEach(button => {
      button.hidden = false;
      button.addEventListener("click", () => this.show());
    });
    this.dialog.querySelectorAll("[data-dialog-close]").forEach(button => {
      button.addEventListener("click", () => this.close(button.getAttribute("data-dialog-close") || "close"));
    });
    this.dialog.addEventListener("close", () => {
      if (this.trigger?.isConnected) this.trigger.focus();
      this.emit("mm-dialog-close", { reason: this.dialog.returnValue || "escape" });
    });
  }
  show() {
    if (!this.dialog || this.dialog.open) return;
    this.trigger = document.activeElement;
    this.dialog.returnValue = "";
    this.dialog.showModal();
  }
  close(reason = "close") { if (this.dialog?.open) this.dialog.close(reason); }
}

class MmEmptyState extends MarmotteElement {
  setup() { this.classList.add("mm-empty-state"); }
}

class MmProgress extends MarmotteElement {
  static observedAttributes = ["max", "value", "label"];
  setup() {
    this.progress = this.querySelector("progress");
    if (!this.progress) {
      this.progress = document.createElement("progress");
      this.append(this.progress);
    }
    this.originalValue = this.progress.getAttribute("value");
    this.originalMax = this.progress.getAttribute("max");
    this.classList.add("mm-progress");
    this.update();
  }
  attributeChangedCallback() { if (this.progress) this.update(); }
  update() {
    const inputMax = Number(this.getAttribute("max") ?? this.originalMax ?? "100");
    this.progress.max = Number.isFinite(inputMax) && inputMax > 0 ? inputMax : 100;
    const raw = this.getAttribute("value") ?? this.originalValue;
    const value = Number(raw);
    if (raw === null || raw.trim() === "" || !Number.isFinite(value)) this.progress.removeAttribute("value");
    else this.progress.value = Math.max(0, Math.min(this.progress.max, value));
    if (this.hasAttribute("label")) this.progress.setAttribute("aria-label", this.getAttribute("label"));
  }
}

class MmToastRegion extends MarmotteElement {
  setup() {
    this.status = document.createElement("span");
    this.status.className = "mm-sr-only";
    this.status.setAttribute("role", "status");
    this.list = document.createElement("div");
    this.append(this.status, this.list);
  }
  show({ message, tone = "info", dismissible = true }) {
    if (!this.ready || typeof message !== "string" || !message.trim()) return null;
    const row = document.createElement("div");
    row.className = "mm-toast";
    row.setAttribute("tone", tone);
    const label = document.createElement("span");
    label.textContent = message;
    row.append(label);
    if (dismissible) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "×";
      button.setAttribute("aria-label", this.getAttribute("dismiss-label") || "Dismiss notification");
      const source = document.activeElement;
      button.addEventListener("click", () => {
        const focused = document.activeElement === button;
        const next = row.nextElementSibling?.querySelector("button") ?? row.previousElementSibling?.querySelector("button");
        row.remove();
        if (focused && next) next.focus();
        else if (focused && source instanceof HTMLElement && source.isConnected && source !== document.body) source.focus();
      });
      row.append(button);
    }
    this.list.append(row);
    this.status.replaceChildren(document.createTextNode(message));
    return row;
  }
}

class MmCheckbox extends MarmotteElement {
  static observedAttributes = ["indeterminate", "disabled"];
  setup() {
    this.input = this.querySelector('input[type="checkbox"]');
    if (!this.input) return;
    this.initialDisabled = this.input.disabled;
    this.querySelector("label")?.classList.add("mm-option-label");
    this.attributeChangedCallback();
    this.input.addEventListener("change", () => this.removeAttribute("indeterminate"));
  }
  attributeChangedCallback() {
    if (!this.input) return;
    this.input.indeterminate = this.hasAttribute("indeterminate");
    this.input.disabled = this.initialDisabled || this.hasAttribute("disabled");
  }
  get checked() { return Boolean(this.input?.checked); }
  set checked(value) { if (this.input) this.input.checked = Boolean(value); }
}

class MmRadioGroup extends MarmotteElement {
  static observedAttributes = ["disabled"];
  setup() {
    this.fieldset = this.querySelector("fieldset");
    if (!this.fieldset) return;
    this.initialDisabled = this.fieldset.disabled;
    this.fieldset.classList.add("mm-radio-options");
    this.fieldset.querySelector("legend")?.classList.add("mm-control-label");
    this.fieldset.querySelectorAll("label").forEach(label => label.classList.add("mm-option-label"));
    this.attributeChangedCallback();
  }
  attributeChangedCallback() {
    if (this.fieldset) this.fieldset.disabled = Boolean(this.initialDisabled || this.hasAttribute("disabled"));
  }
  get value() { return this.querySelector("input[type=radio]:checked")?.value ?? null; }
  set value(value) {
    for (const input of this.querySelectorAll("input[type=radio]")) input.checked = value != null && input.value === String(value);
  }
}

function makeShell() {
  const shell = document.createElement("div");
  shell.className = "mm-select-group";
  const trigger = document.createElement("button");
  trigger.className = "mm-select-trigger";
  trigger.type = "button";
  trigger.setAttribute("aria-expanded", "false");
  const text = document.createElement("span");
  text.id = nextId("select-value");
  const icon = document.createElement("span");
  icon.className = "mm-select-chevron";
  icon.setAttribute("aria-hidden", "true");
  trigger.append(text, icon);
  shell.append(trigger);
  return { shell, trigger, text };
}

function openPanel(shell, trigger, panel) {
  const { top, bottom } = trigger.getBoundingClientRect();
  const viewport = window.visualViewport;
  const viewportTop = viewport?.offsetTop ?? 0;
  const viewportBottom = viewportTop + (viewport?.height ?? document.documentElement.clientHeight);
  const roomBelow = viewportBottom - bottom;
  const roomAbove = top - viewportTop;
  const above = roomBelow < 180 && roomAbove > roomBelow;
  shell.style.setProperty("--mm-option-room", `${Math.max(0, (above ? roomAbove : roomBelow) - 12)}px`);
  shell.toggleAttribute("data-above", above);
  shell.setAttribute("data-open", "");
  panel.hidden = false;
  shell.style.setProperty("--mm-panel-height", `${panel.getBoundingClientRect().height}px`);
  trigger.setAttribute("aria-expanded", "true");
}

class MmSelect extends MarmotteElement {
  setup() {
    this.native = this.querySelector("select");
    if (!this.native || this.native.multiple || this.native.size > 1 || this.native.querySelector("optgroup")) return;
    this.native.classList.add("mm-control");
    const label = this.querySelector("label");
    if (label) {
      label.classList.add("mm-control-label");
      label.htmlFor = ensureId(this.native, "select");
    }
    Object.assign(this, makeShell());
    this.trigger.setAttribute("role", "combobox");
    this.trigger.setAttribute("aria-haspopup", "listbox");
    this.trigger.id = nextId("select-trigger");
    const labelId = named(label, "select-label");
    const labelledBy = labelId || this.native.getAttribute("aria-labelledby");
    if (labelledBy) this.trigger.setAttribute("aria-labelledby", labelledBy);
    else this.trigger.setAttribute("aria-label", this.native.getAttribute("aria-label") || "Select");
    this.panel = document.createElement("ul");
    this.panel.id = nextId("select-panel");
    this.panel.className = "mm-select-panel";
    this.panel.setAttribute("role", "listbox");
    if (labelledBy) this.panel.setAttribute("aria-labelledby", labelledBy);
    else this.panel.setAttribute("aria-label", this.native.getAttribute("aria-label") || "Options");
    this.trigger.setAttribute("aria-controls", this.panel.id);
    this.panel.hidden = true;
    this.shell.append(this.panel);
    this.native.after(this.shell);
    this.native.hidden = true;
    if (label) label.htmlFor = this.trigger.id;
    this.trigger.disabled = this.native.matches(":disabled");
    this.trigger.setAttribute("aria-required", String(this.native.required));
    associate(this.trigger, this);
    this.native.addEventListener("change", () => this.sync());
    this.nativeError = document.createElement("span");
    this.nativeError.className = "mm-control-error";
    this.nativeError.id = nextId("select-error");
    this.nativeError.hidden = true;
    this.nativeError.setAttribute("role", "status");
    this.shell.after(this.nativeError);
    const descriptions = this.trigger.getAttribute("aria-describedby");
    this.trigger.setAttribute("aria-describedby", descriptions ? `${descriptions} ${this.nativeError.id}` : this.nativeError.id);
    this.native.addEventListener("invalid", (event) => {
      event.preventDefault();
      this.setAttribute("data-native-invalid", "");
      this.setValidity();
      this.trigger.focus();
      this.open();
    });
    this.native.form?.addEventListener("reset", () => {
      setTimeout(() => {
        this.removeAttribute("data-native-invalid");
        this.close();
        this.sync();
      });
    });
    this.trigger.addEventListener("click", () => this.panel.hidden ? this.open() : this.close());
    this.trigger.addEventListener("keydown", (event) => this.keydown(event));
    this.shell.addEventListener("focusout", (event) => {
      if (!this.shell.contains(event.relatedTarget)) setTimeout(() => {
        if (!this.shell.contains(document.activeElement)) this.close();
      });
    });
    this.observer = new MutationObserver(() => this.sync());
    this.observer.observe(this.native, { childList: true, subtree: true, attributes: true, characterData: true });
    this.sync();
  }
  setValidity() {
    this.trigger.disabled = this.native.matches(":disabled");
    this.trigger.setAttribute("aria-required", String(this.native.required));
    const error = this.querySelector("[data-error]");
    const invalid = this.hasAttribute("data-native-invalid") || this.native.getAttribute("aria-invalid") === "true" || Boolean(error && !error.hidden);
    this.trigger.setAttribute("aria-invalid", String(invalid));
    this.shell.toggleAttribute("data-invalid", invalid);
    if (this.nativeError) {
      this.nativeError.hidden = !this.hasAttribute("data-native-invalid");
      this.nativeError.textContent = this.nativeError.hidden ? "" : this.native.validationMessage;
    }
  }
  sync() {
    this.setValidity();
    this.options = [...this.native.options];
    this.text.textContent = this.options[this.native.selectedIndex]?.label || this.getAttribute("placeholder") || "Select an option";
    this.renderOptions();
  }
  renderOptions() {
    this.rows = this.options.map((option, index) => {
      const row = document.createElement("li");
      row.id = `${this.panel.id}-${index}`;
      row.className = "mm-select-option";
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(index === this.native.selectedIndex));
      if (option.disabled) row.setAttribute("aria-disabled", "true");
      if (option.hidden) row.hidden = true;
      const mark = document.createElement("span");
      mark.setAttribute("aria-hidden", "true");
      if (index === this.native.selectedIndex) mark.textContent = "✓";
      row.append(mark, option.label);
      row.addEventListener("mousedown", event => event.preventDefault());
      row.addEventListener("click", () => this.choose(index));
      return row;
    });
    this.panel.replaceChildren(...this.rows);
    if (!this.panel.hidden) this.setActive(this.active);
  }
  available() { return this.options.flatMap((option, index) => option.disabled || option.hidden ? [] : [index]); }
  open(direction = 1) {
    if (this.trigger.disabled) return;
    openPanel(this.shell, this.trigger, this.panel);
    const available = this.available();
    if (available.length) this.setActive(available.includes(this.native.selectedIndex) ? this.native.selectedIndex : available.at(direction === 1 ? 0 : -1));
  }
  close() {
    this.panel.hidden = true;
    this.shell.removeAttribute("data-open");
    this.shell.removeAttribute("data-above");
    this.trigger.setAttribute("aria-expanded", "false");
    this.trigger.removeAttribute("aria-activedescendant");
    this.rows.forEach(row => row.removeAttribute("data-active"));
  }
  setActive(index) {
    if (!this.rows[index] || !this.available().includes(index)) return;
    this.active = index;
    this.rows.forEach((row, i) => row.toggleAttribute("data-active", i === index));
    this.trigger.setAttribute("aria-activedescendant", this.rows[index].id);
    const row = this.rows[index];
    const panel = this.panel.getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    if (bounds.top < panel.top) this.panel.scrollTop -= panel.top - bounds.top;
    else if (bounds.bottom > panel.bottom) this.panel.scrollTop += bounds.bottom - panel.bottom;
  }
  choose(index) {
    if (!this.available().includes(index)) return;
    const changed = index !== this.native.selectedIndex;
    this.native.selectedIndex = index;
    if (this.native.validity.valid) this.removeAttribute("data-native-invalid");
    this.close();
    this.trigger.focus();
    if (changed) {
      this.native.dispatchEvent(new Event("input", { bubbles: true }));
      this.native.dispatchEvent(new Event("change", { bubbles: true }));
      this.emit("mm-select-change", { value: this.native.value });
    } else this.sync();
  }
  keydown(event) {
    const key = event.key;
    if (key === "Escape" && !this.panel.hidden) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    } else if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (this.panel.hidden) this.open();
      else this.choose(this.active);
    } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) {
      event.preventDefault();
      if (this.panel.hidden) this.open(key === "ArrowUp" ? -1 : 1);
      else {
        const available = this.available();
        const step = key === "ArrowDown" ? 1 : -1;
        const at = Math.max(0, Math.min(available.length - 1, available.indexOf(this.active) + step));
        this.setActive(key === "Home" ? available[0] : key === "End" ? available.at(-1) : available[at]);
      }
    } else if (key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      if (this.panel.hidden) this.open();
      const now = performance.now();
      this.search = (now - (this.searchAt || 0) > 550 ? "" : this.search || "") + key.toLocaleLowerCase();
      this.searchAt = now;
      const available = this.available();
      const start = available.indexOf(this.active);
      const ordered = [...available.slice(start + 1), ...available.slice(0, start + 1)];
      const target = ordered.find(index => this.options[index].label.toLocaleLowerCase().startsWith(this.search));
      if (target !== undefined) this.setActive(target);
    }
  }
  get value() { return this.querySelector("select")?.value ?? ""; }
  set value(value) { const native = this.querySelector("select"); if (native) { native.value = value; if (this.native && this.panel) this.sync(); } }
}

class MmMultiSelect extends MarmotteElement {
  setup() {
    this.fieldset = this.querySelector("fieldset");
    if (!this.fieldset) return;
    const legend = this.fieldset.querySelector("legend");
    this.label = document.createElement("span");
    this.label.className = "mm-control-label";
    this.label.id = nextId("multi-label");
    this.label.textContent = legend?.textContent?.trim() || "Select multiple options";
    this.prepend(this.label);
    legend?.classList.add("mm-sr-only");
    Object.assign(this, makeShell());
    this.fieldset.before(this.shell);
    this.shell.append(this.fieldset);
    this.fieldset.classList.add("mm-select-panel");
    this.fieldset.id ||= nextId("multi-panel");
    this.fieldset.querySelectorAll("label").forEach(label => label.classList.add("mm-option-label", "mm-select-option"));
    this.trigger.setAttribute("aria-controls", this.fieldset.id);
    this.trigger.setAttribute("aria-labelledby", `${this.label.id} ${this.text.id}`);
    this.trigger.disabled = this.fieldset.matches(":disabled");
    associate(this.trigger, this);
    this.shell.toggleAttribute("data-invalid", this.trigger.getAttribute("aria-invalid") === "true");
    this.close(false);
    this.trigger.addEventListener("click", () => this.fieldset.hidden ? this.open() : this.close(true));
    this.shell.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !this.fieldset.hidden) {
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
      }
    });
    this.shell.addEventListener("focusout", (event) => {
      if (!this.shell.contains(event.relatedTarget)) setTimeout(() => {
        if (!this.shell.contains(document.activeElement)) this.close(false);
      });
    });
    this.fieldset.addEventListener("change", () => {
      this.update();
      this.emit("mm-multi-select-change", { values: this.values });
    });
    this.querySelector("input[type=checkbox]")?.form?.addEventListener("reset", () => setTimeout(() => this.update()));
    this.update();
  }
  get values() { return Array.from(new Set(Array.from(this.querySelectorAll('input[type="checkbox"]:checked'), input => input.value))); }
  set values(values) {
    const selected = new Set(Array.from(values ?? [], String));
    this.querySelectorAll("input[type=checkbox]").forEach(input => { input.checked = selected.has(input.value); });
    if (this.text) this.update();
  }
  update() {
    const count = this.values.length;
    this.text.textContent = count ? (this.getAttribute("selected-label") || "{count} selected").replace("{count}", String(count)) : (this.getAttribute("placeholder") || "Choose options");
  }
  open() {
    if (this.trigger.disabled) return;
    openPanel(this.shell, this.trigger, this.fieldset);
  }
  close(restore) {
    this.fieldset.hidden = true;
    this.shell.removeAttribute("data-open");
    this.shell.removeAttribute("data-above");
    this.trigger.setAttribute("aria-expanded", "false");
    if (restore) this.trigger.focus();
  }
}

class MmSlider extends MarmotteElement {
  connectedCallback() {
    super.connectedCallback();
    this.sliderForm = this.range?.form;
    this.sliderForm?.addEventListener("reset", this.afterReset);
    this.refresh();
  }
  disconnectedCallback() {
    this.sliderForm?.removeEventListener("reset", this.afterReset);
  }
  setup() {
    this.range = this.querySelector('input[type="range"]');
    if (!this.range) return;
    this.readout = this.querySelector("[data-slider-value]");
    if (!this.readout) {
      this.readout = document.createElement("span");
      this.readout.setAttribute("data-slider-value", "");
      this.append(this.readout);
    }
    this.readout.setAttribute("aria-hidden", "true");
    this.readout.hidden = false;
    this.range.addEventListener("input", () => this.refresh());
    this.range.addEventListener("change", () => this.refresh());
    this.afterReset = () => requestAnimationFrame(() => this.refresh());
  }
  get value() { return this.range?.value ?? this.querySelector('input[type="range"]')?.value ?? ""; }
  set value(value) {
    const range = this.range ?? this.querySelector('input[type="range"]');
    if (range) range.value = value;
    this.refresh();
  }
  refresh() {
    if (this.readout) this.readout.textContent = this.range.value;
  }
}

class MmSpinner extends MarmotteElement {
  setup() {
    if (!this.hasAttribute("role")) this.setAttribute("role", "status");
    if (!this.textContent.trim()) this.append("Loading…");
  }
}

const components = {
  "mm-wordmark": MmWordmark, "mm-button": MmButton, "mm-card": MmCard, "mm-badge": MmBadge,
  "mm-code-window": MmCodeWindow, "mm-alert": MmAlert, "mm-text-field": MmTextField, "mm-tabs": MmTabs,
  "mm-dialog": MmDialog, "mm-empty-state": MmEmptyState, "mm-progress": MmProgress,
  "mm-toast-region": MmToastRegion, "mm-select": MmSelect, "mm-multi-select": MmMultiSelect,
  "mm-checkbox": MmCheckbox, "mm-radio-group": MmRadioGroup,
  "mm-slider": MmSlider, "mm-spinner": MmSpinner,
};
for (const [name, definition] of Object.entries(components)) {
  if (!customElements.get(name)) customElements.define(name, definition);
}
