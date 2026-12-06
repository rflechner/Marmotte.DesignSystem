import "../kit/markdown-viewer.mjs";

const button = document.querySelector("#stream-demo");
const viewer = document.querySelector("#chat-answer");
const status = document.querySelector("#stream-status");
const chunks = [
  "\n\n## Share the outcome\n\nKeep the message short: which artifact was checked, ",
  "which targets passed, and what is still open. Link to the manifest so the next reader can verify it.\n",
  "\n### If a check fails\n\nKeep the logs and rerun only after identifying the failing step."
];
button.hidden = false;
button.addEventListener("click", async () => {
  button.disabled = true;
  status.textContent = "Adding to the reply…";
  for (const chunk of chunks) {
    await new Promise(resolve => setTimeout(resolve, 270));
    viewer.markdown += chunk;
  }
  status.textContent = "Reply updated. The new sections are in the outline.";
});
