let menuCount = 0;
const focusable = "a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex='-1'])";

class SideNav extends HTMLElement {
  static observedAttributes = ["breakpoint", "label", "close-label"];

  #nav;
  #openButton;
  #title;
  #closeButton;
  #dialog;
  #panel;
  #media;
  #pressedBackdrop = false;

  connectedCallback() {
    if (!this.#nav) {
      this.#nav = this.querySelector(":scope > nav");
      if (!this.#nav) return;
      const dialog = this.ownerDocument.createElement("dialog");
      if (typeof dialog.showModal !== "function") return; // Real links remain visible.
      this.#mount(dialog);
    }
    if (!this.#dialog) return;
    this.#labels();
    this.#watchWidth();
    this.setAttribute("data-mm-nav-ready", "");
  }

  disconnectedCallback() {
    this.#media?.removeEventListener("change", this.#syncWidth);
    if (this.#dialog?.open) this.#close(false);
  }

  attributeChangedCallback(name) {
    if (!this.isConnected || !this.#dialog) return;
    if (name === "breakpoint") this.#watchWidth();
    else this.#labels();
  }

  #labels() {
    this.#title.textContent = this.getAttribute("label") || this.#nav.getAttribute("aria-label") || "Menu";
    this.#openButton.lastElementChild.textContent = this.#title.textContent;
    this.#closeButton.setAttribute("aria-label", this.getAttribute("close-label") || "Close menu");
  }

  #watchWidth() {
    this.#media?.removeEventListener("change", this.#syncWidth);
    const value = Number(this.getAttribute("breakpoint"));
    const width = Number.isInteger(value) && value >= 320 && value <= 2400 ? value + "px" : "48rem";
    this.#media = this.ownerDocument.defaultView.matchMedia("(min-width: " + width + ")");
    this.#media.addEventListener("change", this.#syncWidth);
    this.#syncWidth();
  }

  #syncWidth = () => {
    const active = this.ownerDocument.activeElement;
    const wasOpen = this.#dialog.open;
    const wasCompact = !this.hasAttribute("data-wide");
    const wide = this.#media.matches;
    this.toggleAttribute("data-wide", wide);
    if (wide && wasOpen) {
      const next = this.#nav.contains(active) ? active : this.#nav.querySelector(focusable);
      this.#close(false);
      (next || this.#nav).focus({ preventScroll: true });
    } else if (wide && wasCompact && active === this.#openButton) {
      (this.#nav.querySelector(focusable) || this.#nav).focus({ preventScroll: true });
    } else if (!wide && this.#nav.contains(active)) {
      this.#openButton.focus({ preventScroll: true });
    }
  };

  #mount(dialog) {
    const doc = this.ownerDocument;
    const make = (name, className) => {
      const node = doc.createElement(name);
      node.className = className;
      return node;
    };
    do { dialog.id = "mm-side-nav-" + (++menuCount); } while (doc.getElementById(dialog.id) || doc.getElementById(dialog.id + "-title"));
    dialog.className = "mm-side-dialog";
    this.#dialog = dialog;
    this.#panel = make("div", "mm-side-panel");
    const header = make("div", "mm-side-panel-header");
    this.#title = make("span", "mm-side-title");
    this.#title.id = dialog.id + "-title";
    dialog.setAttribute("aria-labelledby", this.#title.id);
    this.#openButton = make("button", "mm-side-trigger");
    this.#openButton.type = "button";
    this.#openButton.setAttribute("aria-haspopup", "dialog");
    this.#openButton.setAttribute("aria-expanded", "false");
    this.#openButton.setAttribute("aria-controls", dialog.id);
    const menuGlyph = make("span", "mm-side-hamburger");
    menuGlyph.setAttribute("aria-hidden", "true");
    this.#openButton.append(menuGlyph, doc.createElement("span"));
    this.#closeButton = make("button", "mm-side-close");
    this.#closeButton.type = "button";
    this.#closeButton.autofocus = true;
    const closeGlyph = make("span", "mm-side-x");
    closeGlyph.setAttribute("aria-hidden", "true");
    this.#closeButton.append(closeGlyph);
    header.append(this.#title, this.#closeButton);
    this.#panel.append(header);
    dialog.append(this.#panel);
    this.prepend(this.#openButton);
    this.append(dialog);

    this.#openButton.addEventListener("click", this.#open);
    this.#closeButton.addEventListener("click", () => this.#close());
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      this.#close();
    });
    dialog.addEventListener("pointerdown", event => { this.#pressedBackdrop = event.target === dialog; });
    dialog.addEventListener("click", event => {
      if (this.#pressedBackdrop && event.target === dialog) this.#close();
      this.#pressedBackdrop = false;
    });
    dialog.addEventListener("close", () => {
      if (!dialog.open && this.#openButton.getAttribute("aria-expanded") === "true") this.#close();
    });
    this.#nav.addEventListener("click", event => {
      const link = event.target.closest("a[href]");
      if (!this.#dialog.open || !link || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.hasAttribute("download") ||
          (link.target && link.target !== "_self")) return;
      const target = this.#hashTarget(link);
      this.#close(!target);
      if (target) {
        this.ownerDocument.defaultView.requestAnimationFrame(() => {
          if (!target.isConnected) return;
          if (!target.matches(focusable) && !target.hasAttribute("tabindex")) target.tabIndex = -1;
          target.focus({ preventScroll: true });
        });
      }
    });
  }

  #hashTarget(link) {
    const current = this.ownerDocument.defaultView.location;
    if (!link.hash || link.origin !== current.origin || link.pathname !== current.pathname || link.search !== current.search) return null;
    try { return this.ownerDocument.getElementById(decodeURIComponent(link.hash.slice(1))); }
    catch { return null; }
  }

  #open = () => {
    if (this.#media.matches || this.#dialog.open) return;
    this.#pressedBackdrop = false;
    this.#panel.append(this.#nav);
    try {
      this.#dialog.showModal();
    } catch {
      this.#dialog.before(this.#nav);
      return;
    }
    this.#openButton.setAttribute("aria-expanded", "true");
  };

  #close(restoreFocus = true) {
    if (this.#dialog.open) this.#dialog.close();
    this.#dialog.before(this.#nav);
    this.#openButton.setAttribute("aria-expanded", "false");
    if (restoreFocus && this.isConnected) this.#openButton.focus({ preventScroll: true });
  }
}
if (!customElements.get("mm-side-nav")) customElements.define("mm-side-nav", SideNav);
