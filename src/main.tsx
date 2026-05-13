import React from "react";
import ReactDOM from "react-dom/client";

function showFatal(msg: string) {
  const root = document.getElementById("root");
  if (!root) return;
  root.innerHTML = `<pre style="color:#f87171;background:#0c0f14;padding:20px;font:12px ui-monospace,monospace;white-space:pre-wrap;height:100vh;overflow:auto;margin:0;">${msg.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c] as string))}</pre>`;
}

window.addEventListener("error", (e) => {
  showFatal(`window.error\n\n${e.message}\n\n${e.error?.stack ?? ""}`);
});
window.addEventListener("unhandledrejection", (e) => {
  const r = e.reason;
  showFatal(`unhandledrejection\n\n${r?.message ?? String(r)}\n\n${r?.stack ?? ""}`);
});

(async () => {
  try {
    await import("./styles.css");
    const { default: App } = await import("./App");
    ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  } catch (err: any) {
    showFatal(`boot error\n\n${err?.message ?? String(err)}\n\n${err?.stack ?? ""}`);
  }
})();
