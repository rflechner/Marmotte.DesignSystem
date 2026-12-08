// The direct click preserves the browser's clipboard user gesture on server-rendered Blazor.
export function connectCopy(button, code, status) {
  const events = new AbortController();
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      status.textContent = "Copied.";
    } catch {
      status.textContent = "Could not copy. You can still select the code.";
    }
  }, { signal: events.signal });
  return { disconnect: () => events.abort() };
}
