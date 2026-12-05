import "../kit/date-picker.mjs";

for (const form of document.querySelectorAll("[data-date-demo]")) {
  const output = form.querySelector("output");
  form.addEventListener("submit", event => {
    event.preventDefault();
    const pairs = [...new FormData(form)];
    output.textContent = pairs.map(([name, value]) => name + ": " + value).join(" · ");
  });
  form.addEventListener("reset", () => { output.textContent = ""; });
}
