// Recording-laag die in de pagina geïnjecteerd wordt (page.addInitScript). Puur
// browser-JS, geen app-wijziging. Voegt de montage-elementen toe die een kale
// Playwright-opname mist, zodat de video aantrekkelijk wordt om te bekijken:
//   1. een zichtbare muiscursor die de (door Playwright gedispatchte) mousemove
//      volgt, met een klik-ripple;
//   2. een onderschrift (lower-third) per stap, via window.__demoCaption(text);
//   3. een zoom/inzoom-effect op de app (#root) voor nadruk op kleine knoppen,
//      via window.__demoZoom(x, y, scale);
//   4. een toets-badge die opflitst bij elke shortcut, via window.__demoKey(label).
//
// De functie moet self-contained zijn (addInitScript serialiseert de broncode);
// geen verwijzingen naar variabelen buiten de functie. De zoom transformeert
// #root (de React-mount), terwijl cursor/caption/badge buiten #root in de body
// leven — die blijven dus scherp en onbewogen bovenop de inzoom.
export function demoOverlayInit(): void {
  const CURSOR_ID = "demo-cursor";
  const CAPTION_ID = "demo-caption";
  const KEY_ID = "demo-key";

  function install() {
    if (document.getElementById(CURSOR_ID)) return;

    const style = document.createElement("style");
    style.textContent = `
      #root{transition:transform .6s cubic-bezier(.33,0,.2,1);transform-origin:50% 50%}
      #${CURSOR_ID}{position:fixed;left:0;top:0;width:26px;height:26px;
        margin:-13px 0 0 -13px;border-radius:50%;
        background:radial-gradient(circle at 35% 35%, #ffffff, #cbd5e1 60%, #94a3b8);
        box-shadow:0 2px 10px rgba(0,0,0,.45),0 0 0 2px rgba(15,23,42,.55);
        z-index:2147483647;pointer-events:none;transition:transform .07s ease-out;
        transform:translate3d(960px,540px,0)}
      .demo-ripple{position:fixed;left:0;top:0;width:14px;height:14px;
        margin:-7px 0 0 -7px;border-radius:50%;border:2px solid rgba(125,211,252,.95);
        z-index:2147483646;pointer-events:none;animation:demoRipple .55s ease-out forwards}
      @keyframes demoRipple{from{opacity:.95;transform:translate3d(var(--rx),var(--ry),0) scale(.4)}
        to{opacity:0;transform:translate3d(var(--rx),var(--ry),0) scale(3.2)}}
      #${CAPTION_ID}{position:fixed;left:50%;bottom:62px;transform:translateX(-50%) translateY(16px);
        max-width:1240px;padding:18px 36px;border-radius:16px;
        background:linear-gradient(180deg, rgba(15,23,42,.94), rgba(15,23,42,.84));
        border:1px solid rgba(96,165,250,.38);
        box-shadow:0 18px 50px rgba(0,0,0,.55);
        color:#f1f5f9;font:600 31px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;
        text-align:center;letter-spacing:.2px;z-index:2147483646;pointer-events:none;
        opacity:0;transition:opacity .35s ease, transform .35s ease;white-space:pre-line}
      #${CAPTION_ID}.show{opacity:1;transform:translateX(-50%) translateY(0)}
      #${KEY_ID}{position:fixed;left:50%;top:84px;transform:translateX(-50%) scale(.7);
        display:flex;gap:10px;align-items:center;padding:14px 26px;border-radius:14px;
        background:linear-gradient(180deg, rgba(30,41,59,.96), rgba(15,23,42,.92));
        border:1px solid rgba(148,163,184,.45);
        box-shadow:0 12px 34px rgba(0,0,0,.5);
        color:#e2e8f0;font:700 34px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
        letter-spacing:1px;z-index:2147483647;pointer-events:none;opacity:0;
        transition:opacity .18s ease, transform .18s cubic-bezier(.2,1.4,.4,1)}
      #${KEY_ID}.show{opacity:1;transform:translateX(-50%) scale(1)}
    `;
    document.head.appendChild(style);

    const cursor = document.createElement("div");
    cursor.id = CURSOR_ID;
    document.body.appendChild(cursor);

    const caption = document.createElement("div");
    caption.id = CAPTION_ID;
    document.body.appendChild(caption);

    const keychip = document.createElement("div");
    keychip.id = KEY_ID;
    document.body.appendChild(keychip);

    let x = 960;
    let y = 540;
    const place = () => {
      cursor.style.transform = `translate3d(${x}px,${y}px,0)`;
    };
    place();

    window.addEventListener(
      "mousemove",
      (e) => {
        x = e.clientX;
        y = e.clientY;
        place();
      },
      true
    );
    window.addEventListener(
      "mousedown",
      () => {
        const r = document.createElement("div");
        r.className = "demo-ripple";
        r.style.setProperty("--rx", x + "px");
        r.style.setProperty("--ry", y + "px");
        document.body.appendChild(r);
        window.setTimeout(() => r.remove(), 580);
      },
      true
    );

    const W = window as unknown as Record<string, unknown>;

    // Onderschrift.
    W.__demoCaption = (t: string) => {
      caption.textContent = t;
      caption.classList.add("show");
    };
    W.__demoCaptionHide = () => caption.classList.remove("show");

    // Inzoom op de app rond een punt (viewport-coördinaten). scale 1 = uit.
    const root = document.getElementById("root");
    W.__demoZoom = (zx: number, zy: number, scale: number) => {
      if (!root) return;
      root.style.transformOrigin = `${zx}px ${zy}px`;
      root.style.transform = `scale(${scale})`;
    };

    // Toets-badge die kort opflitst (bv. "⌘T").
    let keyTimer = 0;
    W.__demoKey = (label: string) => {
      keychip.textContent = label;
      keychip.classList.add("show");
      window.clearTimeout(keyTimer);
      keyTimer = window.setTimeout(() => keychip.classList.remove("show"), 1100);
    };
  }

  if (document.body) install();
  else document.addEventListener("DOMContentLoaded", install);
}
