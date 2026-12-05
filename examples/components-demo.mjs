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
