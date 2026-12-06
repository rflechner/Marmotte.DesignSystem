let nextId = 0;

class ImageCarousel extends HTMLElement {
  #track;
  #slides;
  #previous;
  #next;
  #status;
  #dots;
  #active = -1;
  #requested;
  #timer;
  #resize;
  #abort;

  connectedCallback() {
    if (!this.#track) {
      const track = this.querySelector(":scope > [data-carousel-track]");
      const slides = [...(track?.children ?? [])];
      if (slides.length < 2) return;
      this.#track = track;
      this.#slides = slides;
      this.#mount();
    }
    const { defaultView: view } = this.ownerDocument;
    this.#abort = new AbortController();
    const { signal } = this.#abort;
    this.#track.addEventListener("scroll", this.#schedule, { passive: true, signal });
    this.#track.addEventListener("scrollend", this.#settle, { signal });
    for (const type of ["pointerdown", "wheel"]) {
      this.#track.addEventListener(type, () => { this.#requested = undefined; }, { passive: true, signal });
    }
    let trackWidth = this.#track.clientWidth;
    this.#resize = new view.ResizeObserver(() => {
      if (trackWidth === this.#track.clientWidth) return;
      trackWidth = this.#track.clientWidth;
      const index = this.#requested ?? Math.max(0, this.#active);
      this.#jump(index, "instant");
    });
    this.#resize.observe(this.#track);
    this.#settle();
  }

  disconnectedCallback() {
    this.#abort?.abort();
    this.#resize?.disconnect();
    this.ownerDocument.defaultView?.clearTimeout(this.#timer);
    this.#requested = undefined;
  }

  #mount() {
    const doc = this.ownerDocument;
    const create = (tag, className) => {
      const node = doc.createElement(tag);
      node.className = className;
      return node;
    };
    if (!this.#track.id) {
      const root = this.getRootNode();
      let id;
      do { id = "mm-carousel-track-" + (++nextId); } while (root.getElementById?.(id));
      this.#track.id = id;
    }
    if (!this.hasAttribute("role")) this.setAttribute("role", "region");
    if (!this.hasAttribute("aria-label") && !this.hasAttribute("aria-labelledby")) this.setAttribute("aria-label", "Image gallery");
    this.setAttribute("aria-roledescription", "carousel");
    this.#track.tabIndex = 0;
    this.#track.setAttribute("role", "group");
    this.#track.setAttribute("aria-label", "Slides. Use the left and right arrow keys to browse.");
    const controls = create("div", "mm-carousel-controls");
    const steps = create("div", "mm-carousel-steps");
    steps.setAttribute("role", "group");
    steps.setAttribute("aria-label", "Slide selection");
    this.#status = create("p", "mm-carousel-status");
    this.#status.setAttribute("aria-live", "polite");
    this.#status.setAttribute("aria-atomic", "true");
    const button = (label, className) => {
      const node = create("button", className);
      node.type = "button";
      node.setAttribute("aria-label", label);
      node.setAttribute("aria-controls", this.#track.id);
      return node;
    };
    this.#previous = button("Previous slide", "mm-carousel-arrow mm-carousel-previous");
    this.#next = button("Next slide", "mm-carousel-arrow mm-carousel-next");
    this.#previous.addEventListener("click", () => this.#go((this.#requested ?? this.#active) - 1));
    this.#next.addEventListener("click", () => this.#go((this.#requested ?? this.#active) + 1));
    this.#dots = this.#slides.map((slide, index) => {
      const dot = button("Go to slide " + (index + 1) + ": " + this.#title(index), "mm-carousel-dot");
      dot.addEventListener("click", () => this.#go(index));
      steps.append(dot);
      return dot;
    });
    controls.append(this.#previous, steps, this.#next);
    this.append(controls, this.#status);
    for (const region of [this.#track, controls]) {
      region.addEventListener("keydown", event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
        const index = this.#requested ?? this.#active;
        const rtl = doc.defaultView.getComputedStyle(this.#track).direction === "rtl";
        let target;
        if (event.key === "ArrowLeft") target = index + (rtl ? 1 : -1);
        else if (event.key === "ArrowRight") target = index + (rtl ? -1 : 1);
        else if (event.key === "Home") target = 0;
        else if (event.key === "End") target = this.#slides.length - 1;
        else return;
        event.preventDefault();
        this.#go(target);
      });
    }
    this.setAttribute("data-carousel-ready", "");
  }

  #title(index) {
    const slide = this.#slides[index];
    return slide.getAttribute("data-slide-title") || slide.querySelector("figcaption")?.textContent.trim() || "Slide " + (index + 1);
  }

  #go(index) {
    if (index < 0 || index >= this.#slides.length) return;
    this.#requested = index;
    const { defaultView: view } = this.ownerDocument;
    const behavior = view.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    this.#jump(index, behavior);
    this.#schedule();
  }

  #jump(index, behavior) {
    const track = this.#track.getBoundingClientRect();
    const slide = this.#slides[index].getBoundingClientRect();
    const left = (slide.left + slide.right - track.left - track.right) / 2;
    this.#track.scrollBy({ left, behavior });
  }

  #schedule = () => {
    const { defaultView: view } = this.ownerDocument;
    view.clearTimeout(this.#timer);
    this.#timer = view.setTimeout(this.#settle, 140);
  };

  #settle = () => {
    this.ownerDocument.defaultView.clearTimeout(this.#timer);
    const track = this.#track.getBoundingClientRect();
    if (!track.width) return;
    const center = (track.left + track.right) / 2;
    let nearest = 0;
    let distance = Infinity;
    this.#slides.forEach((slide, index) => {
      const rect = slide.getBoundingClientRect();
      const delta = Math.abs((rect.left + rect.right) / 2 - center);
      if (delta < distance) {
        nearest = index;
        distance = delta;
      }
    });
    this.#requested = undefined;
    if (nearest === this.#active) return;
    this.#active = nearest;
    this.#previous.setAttribute("aria-disabled", String(nearest === 0));
    this.#next.setAttribute("aria-disabled", String(nearest === this.#slides.length - 1));
    this.#dots.forEach((dot, index) => {
      if (index === nearest) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
    this.#status.textContent = (nearest + 1) + " / " + this.#slides.length + " · " + this.#title(nearest);
  };
}

if (!customElements.get("mm-carousel")) customElements.define("mm-carousel", ImageCarousel);
