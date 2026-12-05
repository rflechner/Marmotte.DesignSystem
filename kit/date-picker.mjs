class MmDatePicker extends HTMLElement {
  get controls() { return Array.from(this.querySelectorAll("input, select")); }
  get primaryControl() { return this.controls[0]; }

  get selection() {
    const controls = this.controls;
    if (controls.some(control => !control.value || !control.validity.valid)) return null;

    // Two real controls keep whole-month selection usable without a native month widget.
    if (this.getAttribute("precision") === "month") {
      const year = this.querySelector("[data-date-year]")?.valueAsNumber;
      const month = Number(this.querySelector("[data-date-month]")?.value);
      if (!Number.isInteger(year) || year < 1 || year > 9999
          || !Number.isInteger(month) || month < 1 || month > 12) return null;
      return {
        precision: "month",
        key: year * 12 + month,
        value: String(year).padStart(4, "0") + "-" + String(month).padStart(2, "0"),
      };
    }

    const field = this.primaryControl;
    if (!field || !Number.isFinite(field.valueAsNumber)) return null;
    return { precision: field.type, key: field.valueAsNumber, value: field.value };
  }

  get value() { return this.selection?.value ?? ""; }
}

class MmDateRange extends HTMLElement {
  onChange = () => this.refresh();
  onReset = () => requestAnimationFrame(() => { if (this.isConnected) this.refresh(); });

  connectedCallback() {
    this.start = this.querySelector("mm-date-picker[data-range-start]");
    this.end = this.querySelector("mm-date-picker[data-range-end]");
    if (!this.start || !this.end?.primaryControl) return;
    this.error = this.querySelector("[data-range-error]");
    this.form = this.end.primaryControl.form;
    this.addEventListener("input", this.onChange);
    this.addEventListener("change", this.onChange);
    this.form?.addEventListener("reset", this.onReset);
    this.refresh();
  }

  disconnectedCallback() {
    this.removeEventListener("input", this.onChange);
    this.removeEventListener("change", this.onChange);
    this.form?.removeEventListener("reset", this.onReset);
    this.setError("");
  }

  setError(message) {
    const field = this.end?.primaryControl;
    if (!field) return;
    if (message || this.ownsError) field.setCustomValidity(message);
    field.toggleAttribute("data-range-invalid", Boolean(message));
    if (message) field.setAttribute("aria-invalid", "true");
    else if (this.ownsError) field.removeAttribute("aria-invalid");
    this.ownsError = Boolean(message);
    if (this.error && this.error.textContent !== message) this.error.textContent = message;
  }

  refresh() {
    const field = this.end?.primaryControl;
    if (!field) return;
    // Temporarily clear just our error to re-read the end value and its native validity.
    if (this.ownsError) field.setCustomValidity("");
    const start = this.start.selection;
    const end = this.end.selection;
    const backwards = start && end && start.precision === end.precision && end.key < start.key;
    this.setError(backwards ? (this.getAttribute("error-message") || "End must be on or after start.") : "");
  }
}

for (const [name, element] of [["mm-date-picker", MmDatePicker], ["mm-date-range", MmDateRange]]) {
  if (!customElements.get(name)) customElements.define(name, element);
}
