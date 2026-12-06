import "../kit/side-nav.mjs";

const menu = document.querySelector(".mm-example-menu");
const pageLink = menu.querySelector('[aria-current="page"]');
const local = new Map([...menu.querySelectorAll('a[href^="#"]')].map(link => [link.hash, link]));

function updateCurrent() {
  const section = local.get(location.hash);
  for (const link of local.values()) link.removeAttribute("aria-current");
  if (section) {
    pageLink?.removeAttribute("aria-current");
    section.setAttribute("aria-current", "location");
    for (let parent = section.parentElement; parent && parent !== menu; parent = parent.parentElement) {
      if (parent.tagName === "DETAILS") parent.open = true;
    }
  } else {
    pageLink?.setAttribute("aria-current", "page");
  }
}

updateCurrent();
window.addEventListener("hashchange", updateCurrent);
