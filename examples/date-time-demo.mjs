import "../kit/date-picker.mjs";

const mode = document.querySelector("[data-native-calendar]");
const syncMode = () => {
  for (const picker of document.querySelectorAll('mm-date-picker:has(input[type="date"], input[type="datetime-local"])')) {
    picker.calendar = mode.checked ? "native" : "marmotte";
  }
};
mode.addEventListener("change", syncMode);
syncMode();
mode.closest("[data-calendar-mode-switch]").hidden = false;

for (const form of document.querySelectorAll("[data-date-demo]")) {
  const output = form.querySelector("output");
  form.addEventListener("submit", event => {
    event.preventDefault();
    const pairs = [...new FormData(form)];
    output.textContent = pairs.map(([name, value]) => name + ": " + value).join(" · ");
  });
  form.addEventListener("reset", () => { output.textContent = ""; });
}
