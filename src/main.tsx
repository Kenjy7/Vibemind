import React from "react";
import ReactDOM from "react-dom/client";

// Resilience against external DOM mutation (Google Translate, browser
// extensions). They move/replace text nodes behind React's back, so when
// React later removes/inserts, the node's parent has changed and the DOM API
// throws NotFoundError ("removeChild ... not a child of this node"), crashing
// the app. Making removeChild/insertBefore no-throw on a parent mismatch lets
// React recover instead of dying. See facebook/react#11538.
if (typeof Node === "function" && Node.prototype) {
  const realRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child.parentNode !== this) {
      if (console) console.warn("removeChild: node has a different parent", child, this);
      return child;
    }
    return realRemoveChild.call(this, child) as T;
  };
  const realInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(
    newNode: T,
    referenceNode: Node | null
  ): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      if (console) console.warn("insertBefore: reference node has a different parent", referenceNode, this);
      return newNode;
    }
    return realInsertBefore.call(this, newNode, referenceNode) as T;
  };
}

function showFatal(msg: string) {
  const root = document.getElementById("root");
  if (!root) return;
  root.innerHTML = `<pre style="color:#f87171;background:#0c0f14;padding:20px;font:12px ui-monospace,monospace;white-space:pre-wrap;height:100vh;overflow:auto;margin:0;">${msg.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c] as string))}</pre>`;
}

// Benign DOM races from extensions/translate shouldn't nuke the whole app.
function isBenignDomError(msg: string): boolean {
  return (
    /removeChild|insertBefore/.test(msg) && /not a child|different parent/i.test(msg)
  );
}

// Tauri commands are unavailable on the web; a stray rejection from one
// shouldn't show the fatal screen — the app degrades gracefully without them.
function isTauriUnavailable(x: unknown): boolean {
  const name = (x as { name?: string })?.name;
  const msg = (x as { message?: string })?.message ?? String(x);
  return name === "TauriUnavailableError" || /unavailable in the browser/.test(msg);
}

window.addEventListener("error", (e) => {
  if (isBenignDomError(e.message)) return;
  showFatal(`window.error\n\n${e.message}\n\n${e.error?.stack ?? ""}`);
});
window.addEventListener("unhandledrejection", (e) => {
  const r = e.reason;
  if (isTauriUnavailable(r)) return;
  showFatal(`unhandledrejection\n\n${r?.message ?? String(r)}\n\n${r?.stack ?? ""}`);
});

(async () => {
  try {
    await import("./styles.css");
    const { initTheme } = await import("./lib/theme");
    initTheme();
    const { initPrefs } = await import("./store/prefs");
    initPrefs();
    const { initAnalytics } = await import("./lib/analytics");
    initAnalytics();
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
