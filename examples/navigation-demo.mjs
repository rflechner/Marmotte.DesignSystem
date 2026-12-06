const navigation = document.querySelector("mm-side-nav nav");
function showLocation() {
  const section = location.hash || "#overview";
  navigation.querySelectorAll("a[href]").forEach(link => {
    if (link.hash === section) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}
showLocation();
window.addEventListener("hashchange", showLocation);
