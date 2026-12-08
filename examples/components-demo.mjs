import "../kit/components.mjs";

const toastButton = document.querySelector("[data-demo-toast]");
const toasts = document.querySelector("[data-demo-toast-region]");
toastButton.hidden = false;
toastButton.addEventListener("click", () => toasts.show({ message: "Build complete", tone: "success" }));

for (const form of document.querySelectorAll("[data-demo-form]")) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = Array.from(new FormData(form).values());
    form.querySelector("output").textContent = values.length ? values.join(", ") : "No options selected.";
  });
}

// A reading outline for the live demos. Keep the links native so bookmarks,
// history, and navigation still work without the scroll tracking script.
const outline = document.querySelector(".mm-catalogue-outline");
const catalogue = document.querySelector(".mm-catalogue");
const contents = outline.querySelector("ul");
const toggle = outline.querySelector("button");
const position = toggle.querySelector(".mm-catalogue-position");
const compact = matchMedia("(max-width: 959px)");
const entries = [...contents.querySelectorAll("a")].map(link => ({
  link,
  heading: document.getElementById(link.hash.slice(1)),
}));
let current;
let frame = 0;

function showCurrent() {
  frame = 0;
  const scroller = document.scrollingElement;
  const line = compact.matches
    ? parseFloat(getComputedStyle(outline).insetBlockStart) + outline.offsetHeight + 20
    : 96;
  let next = entries[0];
  for (const entry of entries) {
    if (entry.heading.getBoundingClientRect().top > line) break;
    next = entry;
  }
  if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 2) {
    // At the end, several anchors can share the same clamped scroll position.
    next = entries.find(({ heading }) => {
      if (heading !== document.activeElement) return false;
      const top = heading.getBoundingClientRect().top;
      return top >= parseFloat(getComputedStyle(heading).scrollMarginBlockStart) - 2 && top < scroller.clientHeight;
    }) ?? entries.at(-1);
  }
  if (next === current) return;
  current?.link.removeAttribute("aria-current");
  current = next;
  current.link.setAttribute("aria-current", "location");
  position.textContent = current.link.textContent;
  revealCurrent();
}

function revealCurrent() {
  if (!current || !contents.clientHeight) return;
  const box = contents.getBoundingClientRect();
  const link = current.link.getBoundingClientRect();
  if (link.top < box.top) contents.scrollTop += link.top - box.top - 4;
  if (link.bottom > box.bottom) contents.scrollTop += link.bottom - box.bottom + 4;
}

function scheduleCurrent() {
  if (!frame) frame = requestAnimationFrame(showCurrent);
}

function setExpanded(open) {
  toggle.setAttribute("aria-expanded", String(open));
  if (open) revealCurrent();
}

toggle.hidden = false;
outline.dataset.ready = "";
toggle.addEventListener("click", () => setExpanded(toggle.getAttribute("aria-expanded") !== "true"));
contents.addEventListener("click", event => {
  if (event.target.closest("a") && compact.matches && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) setExpanded(false);
  scheduleCurrent();
});
outline.addEventListener("keydown", event => {
  if (event.key === "Escape" && compact.matches && toggle.getAttribute("aria-expanded") === "true") {
    event.preventDefault();
    setExpanded(false);
    toggle.focus();
  }
});
document.addEventListener("pointerdown", event => {
  if (!outline.contains(event.target) && compact.matches) setExpanded(false);
});
compact.addEventListener("change", () => {
  setExpanded(false);
  revealCurrent();
  scheduleCurrent();
});
window.addEventListener("scroll", scheduleCurrent, { passive: true });
window.addEventListener("resize", scheduleCurrent);
window.addEventListener("hashchange", scheduleCurrent);
new ResizeObserver(scheduleCurrent).observe(catalogue);
scheduleCurrent();
