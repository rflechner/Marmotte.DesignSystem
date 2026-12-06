import MarkdownIt from "./vendor/markdown-it-15.0.3.mjs";

const parser = new MarkdownIt({ html: false, linkify: false, typographer: false });
const safeLink = parser.validateLink.bind(parser);
parser.validateLink = url => safeLink(url) && /^(?:https?:|mailto:|(?![a-z][a-z\d+.-]*:))/i.test(url);
// Even ordinary remote images can track when a chat message is opened.
parser.renderer.rules.image = (tokens, index, options, env, renderer) =>
  parser.utils.escapeHtml(renderer.renderInlineAsText(tokens[index].children, options, env));

let instance = 0;
const headingSelector = "h1, h2, h3, h4, h5, h6";
const slug = text => text.normalize("NFKC").toLowerCase().trim()
  .replace(/[^\p{Letter}\p{Number}\p{Mark}]+/gu, "-").replace(/^-|-$/g, "");
function element(doc, tag, className) {
  const node = doc.createElement(tag);
  node.className = className;
  return node;
}
function fragmentId(hash) {
  try { return decodeURIComponent(hash.slice(1)); } catch { return ""; }
}

class MarkdownViewer extends HTMLElement {
  #value;
  #article;
  #outline;
  #toggle;
  #label;
  #caption;
  #count;
  #list;
  #prefix;
  #headings = [];
  #allHeadings = new Map();
  #links = [];
  #active = -1;
  #key;
  #frame;
  #renderFrame;
  #abort;
  #observer;
  #view;

  get markdown() {
    return this.#value ?? this.querySelector(":scope > pre[data-markdown]")?.textContent ?? "";
  }

  set markdown(value) {
    this.#value = String(value ?? "");
    if (this.#article && this.isConnected && this.#renderFrame == null) {
      this.#renderFrame = this.#view.requestAnimationFrame(() => {
        this.#renderFrame = undefined;
        this.#render();
      });
    }
  }

  connectedCallback() {
    if (Object.hasOwn(this, "markdown")) {
      const value = this.markdown;
      delete this.markdown;
      this.markdown = value;
    }
    const doc = this.ownerDocument;
    this.#view = doc.defaultView;
    if (!this.#article) this.#mount(doc);
    this.#abort = new AbortController();
    const { signal } = this.#abort;
    doc.addEventListener("pointerdown", event => {
      if (!event.composedPath().includes(this.#outline)) this.#close();
    }, { signal });
    doc.addEventListener("scroll", this.#schedule, { capture: true, passive: true, signal });
    this.#view.addEventListener("resize", this.#schedule, { signal });
    this.#view.addEventListener("hashchange", this.#followHash, { signal });
    this.#observer = new ResizeObserver(this.#schedule);
    this.#observer.observe(this.#article);
    this.#observer.observe(this.#outline);
    this.#render();
    if (!this.#compact()) this.#followHash();
  }

  disconnectedCallback() {
    this.#abort?.abort();
    this.#observer?.disconnect();
    this.#view?.cancelAnimationFrame(this.#frame);
    this.#view?.cancelAnimationFrame(this.#renderFrame);
    this.#frame = this.#renderFrame = undefined;
  }

  #mount(doc) {
    const base = slug(this.id) || String(++instance);
    this.#prefix = "mm-md-" + base;
    while (doc.getElementById(this.#prefix + "-outline")) this.#prefix = "mm-md-instance-" + (++instance);
    const layout = element(doc, "div", "mm-md-layout");
    this.#article = element(doc, "div", "mm-md-body mm-type");
    this.#outline = element(doc, "div", "mm-md-outline");
    this.#toggle = element(doc, "button", "mm-md-toggle");
    this.#toggle.type = "button";
    this.#toggle.setAttribute("aria-expanded", "false");
    this.#toggle.setAttribute("aria-controls", this.#prefix + "-outline");
    this.#label = element(doc, "span", "mm-md-toggle-label");
    this.#caption = element(doc, "span", "mm-md-current");
    this.#caption.setAttribute("aria-hidden", "true");
    this.#toggle.append(this.#label, this.#caption);
    const nav = element(doc, "nav", "mm-md-nav");
    nav.id = this.#prefix + "-outline";
    const header = element(doc, "div", "mm-md-nav-heading");
    const title = element(doc, "span", "mm-md-title");
    title.textContent = this.getAttribute("toc-label") || "Contents";
    this.#label.textContent = title.textContent;
    nav.setAttribute("aria-label", title.textContent);
    this.#count = element(doc, "span", "mm-md-count");
    this.#count.setAttribute("aria-hidden", "true");
    header.append(title, this.#count);
    this.#list = element(doc, "ol", "mm-md-list");
    this.#list.setAttribute("role", "list");
    nav.append(header, this.#list);
    this.#outline.append(this.#toggle, nav);
    layout.append(this.#outline, this.#article);
    this.append(layout);

    this.#toggle.addEventListener("click", () => {
      const open = this.#toggle.getAttribute("aria-expanded") !== "true";
      this.#toggle.setAttribute("aria-expanded", String(open));
      if (open) {
        this.#placeMenu();
        this.#revealActive();
      }
    });
    this.#outline.addEventListener("keydown", event => {
      if (event.key === "Escape" && this.#collapsedLayout() && this.#toggle.getAttribute("aria-expanded") === "true") {
        event.preventDefault();
        event.stopPropagation();
        this.#close();
        this.#toggle.focus();
      }
    });
    this.#outline.addEventListener("focusout", event => {
      if (event.relatedTarget && !this.#outline.contains(event.relatedTarget)) this.#close();
    });
    layout.addEventListener("click", event => {
      const link = event.target.closest("a[href^='#']");
      if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const id = fragmentId(link.hash);
      const target = this.#allHeadings.get(id);
      if (!target) return;
      event.preventDefault();
      this.#close();
      if (!this.#compact() && this.#view.location.hash !== link.hash) this.#view.history.pushState(null, "", link.hash);
      this.#go(target, true);
    });
  }

  #render() {
    const doc = this.ownerDocument;
    const template = doc.createElement("template");
    template.innerHTML = parser.render(this.markdown);
    const slugs = new Set();
    const nextSuffix = new Map();
    const headings = [...template.content.querySelectorAll(headingSelector)];
    for (const heading of headings) {
      const base = slug(heading.textContent) || "section";
      let name = base;
      let i = nextSuffix.get(base) || 2;
      while (slugs.has(name)) name = base + "-" + i++;
      nextSuffix.set(base, i);
      slugs.add(name);
      heading.id = this.#prefix + "-section-" + name;
      heading.tabIndex = -1;
    }
    for (const link of template.content.querySelectorAll("a[href^='#']")) {
      const name = fragmentId(link.getAttribute("href"));
      if (slugs.has(name)) link.setAttribute("href", "#" + encodeURIComponent(this.#prefix + "-section-" + name));
    }
    for (const table of template.content.querySelectorAll("table")) {
      const scroller = element(doc, "div", "mm-md-table");
      scroller.tabIndex = 0;
      scroller.setAttribute("role", "region");
      scroller.setAttribute("aria-label", "Table");
      table.replaceWith(scroller);
      scroller.append(table);
    }

    // Keep an unchanged prefix in place as a response is streamed.
    let oldNode = this.#article.firstChild;
    while (oldNode && template.content.firstChild?.isEqualNode(oldNode)) {
      template.content.firstChild.remove();
      oldNode = oldNode.nextSibling;
    }
    while (oldNode) {
      const next = oldNode.nextSibling;
      oldNode.remove();
      oldNode = next;
    }
    this.#article.append(template.content);
    const source = this.querySelector(":scope > pre[data-markdown]");
    if (source) source.hidden = true;
    const depth = /^[1-6]$/.test(this.getAttribute("toc-depth") || "") ? Number(this.getAttribute("toc-depth")) : 6;
    const renderedHeadings = [...this.#article.querySelectorAll(headingSelector)];
    this.#allHeadings = new Map(renderedHeadings.map(heading => [heading.id, heading]));
    this.#headings = renderedHeadings.filter(heading => Number(heading.tagName[1]) <= depth);
    const key = JSON.stringify(this.#headings.map(heading => [heading.id, heading.tagName, heading.textContent]));
    if (key !== this.#key) {
      const focused = this.#list.contains(doc.activeElement) ? doc.activeElement.getAttribute("href") : null;
      this.#key = key;
      this.#buildOutline();
      if (focused && !this.#outline.hidden) this.#links.find(link => link.getAttribute("href") === focused)?.focus({ preventScroll: true });
    }
    this.#updateCurrent();
  }

  #buildOutline() {
    const doc = this.ownerDocument;
    const root = this.#list;
    const stack = [{ level: 0, list: root }];
    root.replaceChildren();
    this.#active = -1;
    this.#outline.hidden = this.#headings.length < 2;
    this.#links = this.#headings.map(heading => {
      const level = Number(heading.tagName[1]);
      while (stack.length > 1 && level <= stack.at(-1).level) stack.pop();
      const parent = stack.at(-1);
      const link = element(doc, "a", "mm-md-jump");
      const item = doc.createElement("li");
      link.textContent = heading.textContent.trim() || "Section";
      link.href = "#" + encodeURIComponent(heading.id);
      if (!parent.list) {
        parent.list = doc.createElement("ol");
        parent.list.setAttribute("role", "list");
        parent.item.append(parent.list);
      }
      parent.list.append(item);
      item.append(link);
      stack.push({ level, item });
      return link;
    });
  }

  #compact() { return this.getAttribute("mode") === "compact"; }
  #collapsedLayout() { return this.#view.getComputedStyle(this.#toggle).display !== "none"; }
  #close() { this.#toggle.setAttribute("aria-expanded", "false"); }

  #scrollRoot() {
    for (let root = this.parentElement; root && root !== this.ownerDocument.documentElement; root = root.parentElement) {
      if (/(auto|scroll|overlay)/.test(this.#view.getComputedStyle(root).overflowY) && root.scrollHeight > root.clientHeight + 1) return root;
    }
    return this.ownerDocument.scrollingElement;
  }

  #geometry() {
    const root = this.#scrollRoot();
    const viewport = root === this.ownerDocument.scrollingElement;
    const top = viewport ? 0 : root.getBoundingClientRect().top + root.clientTop;
    const height = viewport ? this.#view.innerHeight : root.clientHeight;
    const padding = Number.parseFloat(this.#view.getComputedStyle(root).scrollPaddingTop) || 0;
    const offset = this.#collapsedLayout() && !this.#outline.hidden ? this.#toggle.offsetHeight : 0;
    const target = this.#article.querySelector(headingSelector);
    const margin = target ? Number.parseFloat(this.#view.getComputedStyle(target).scrollMarginTop) || 0 : 0;
    const inset = this.#collapsedLayout() ? Number.parseFloat(this.#view.getComputedStyle(this.#outline).top) || 0 : 0;
    return { root, viewport, top, height, line: top + padding + offset + margin + inset };
  }

  #go(target, focus) {
    const { root, viewport, line } = this.#geometry();
    const top = root.scrollTop + target.getBoundingClientRect().top - line;
    if (focus) target.focus({ preventScroll: true });
    const behavior = focus && !this.#view.matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant";
    (viewport ? this.#view : root).scrollTo({ top, behavior });
  }

  #followHash = () => {
    if (this.#compact()) return;
    const id = fragmentId(this.#view.location.hash);
    const target = this.#allHeadings.get(id);
    if (target) this.#go(target, false);
  };

  #schedule = () => {
    if (this.#frame != null) return;
    this.#frame = this.#view.requestAnimationFrame(() => {
      this.#frame = undefined;
      this.#updateCurrent();
    });
  };

  #updateCurrent() {
    if (this.#headings.length < 2) return;
    const { root, top, height, line } = this.#geometry();
    if (this.#toggle.getAttribute("aria-expanded") === "true") this.#placeMenu();
    const article = this.#article.getBoundingClientRect();
    let left = 0;
    let right = this.#headings.length - 1;
    while (left < right) {
      const probe = Math.ceil((left + right) / 2);
      if (this.#headings[probe].getBoundingClientRect().top <= line + 2) left = probe;
      else right = probe - 1;
    }
    let index = left;
    const last = this.#headings.at(-1);
    if (root.scrollTop > 0 && root.scrollTop + height >= root.scrollHeight - 2 &&
      article.bottom <= top + height + 2 && last.getBoundingClientRect().top <= top + height) index = this.#headings.length - 1;
    if (index === this.#active) return;
    this.#links[this.#active]?.removeAttribute("aria-current");
    this.#active = index;
    this.#links[index].setAttribute("aria-current", "location");
    this.#caption.textContent = this.#links[index].textContent;
    this.#count.textContent = (index + 1) + " / " + this.#headings.length;
    this.#revealActive();
  }

  #placeMenu() {
    const { top, height } = this.#geometry();
    const rect = this.#toggle.getBoundingClientRect();
    const below = Math.min(this.#view.innerHeight, top + height) - rect.bottom;
    const above = rect.top - Math.max(0, top);
    const openAbove = below < 160 && above > below;
    this.#outline.toggleAttribute("data-above", openAbove);
    this.#outline.style.setProperty("--mm-md-menu-space", Math.max(72, Math.floor((openAbove ? above : below) - 8)) + "px");
  }

  #revealActive() {
    const link = this.#links[this.#active];
    if (!link?.getClientRects().length) return;
    const item = link.getBoundingClientRect();
    const list = this.#list.getBoundingClientRect();
    if (item.top < list.top) this.#list.scrollTop += item.top - list.top;
    else if (item.bottom > list.bottom) this.#list.scrollTop += item.bottom - list.bottom;
  }
}

if (!customElements.get("mm-markdown")) customElements.define("mm-markdown", MarkdownViewer);
