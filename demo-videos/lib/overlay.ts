// Recording-laag die in de pagina geïnjecteerd wordt (page.addInitScript). Puur
// browser-JS, geen app-wijziging. Voegt twee dingen toe die een Playwright-
// opname mist:
//   1. een zichtbare muiscursor die de (door Playwright gedispatchte) mousemove
//      volgt, met een klik-ripple — Playwright-video toont standaard geen muis;
//   2. een onderschrift (lower-third) dat per stap de feature uitlegt, gestuurd
//      via window.__demoCaption(text).
//
// De functie moet self-contained zijn (addInitScript serialiseert de broncode);
// geen verwijzingen naar variabelen buiten de functie.
export function demoOverlayInit(): void {
  const CURSOR_ID = "demo-cursor";
  const CAPTION_ID = "demo-caption";

  function install() {
    if (document.getElementById(CURSOR_ID)) return;

    const style = document.createElement("style");
    style.textContent = `
      #${CURSOR_ID}{position:fixed;left:0;top:0;width:26px;height:26px;
        margin:-13px 0 0 -13px;border-radius:50%;
        background:radial-gradient(circle at 35% 35%, #ffffff, #cbd5e1 60%, #94a3b8);
        box-shadow:0 2px 10px rgba(0,0,0,.45),0 0 0 2px rgba(15,23,42,.55);
        z-index:2147483647;pointer-events:none;transition:transform .08s ease-out;
        transform:translate3d(960px,540px,0)}
      #${CURSOR_ID}.down{transform:translate3d(var(--x,960px),var(--y,540px),0) scale(.8)}
      .demo-ripple{position:fixed;left:0;top:0;width:14px;height:14px;
        margin:-7px 0 0 -7px;border-radius:50%;border:2px solid rgba(125,211,252,.9);
        z-index:2147483646;pointer-events:none;animation:demoRipple .5s ease-out forwards}
      @keyframes demoRipple{from{opacity:.9;transform:translate3d(var(--rx),var(--ry),0) scale(.4)}
        to{opacity:0;transform:translate3d(var(--rx),var(--ry),0) scale(3)}}
      #${CAPTION_ID}{position:fixed;left:50%;bottom:64px;transform:translateX(-50%) translateY(14px);
        max-width:1180px;padding:18px 34px;border-radius:16px;
        background:linear-gradient(180deg, rgba(15,23,42,.92), rgba(15,23,42,.82));
        border:1px solid rgba(96,165,250,.35);
        box-shadow:0 18px 50px rgba(0,0,0,.5);
        color:#f1f5f9;font:600 30px/1.35 -apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;
        text-align:center;letter-spacing:.2px;z-index:2147483646;pointer-events:none;
        opacity:0;transition:opacity .35s ease, transform .35s ease;white-space:pre-line}
      #${CAPTION_ID}.show{opacity:1;transform:translateX(-50%) translateY(0)}
    `;
    document.head.appendChild(style);

    const cursor = document.createElement("div");
    cursor.id = CURSOR_ID;
    document.body.appendChild(cursor);

    const caption = document.createElement("div");
    caption.id = CAPTION_ID;
    document.body.appendChild(caption);

    let x = 960;
    let y = 540;
    const place = () => {
      cursor.style.setProperty("--x", x + "px");
      cursor.style.setProperty("--y", y + "px");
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
        cursor.classList.add("down");
        const r = document.createElement("div");
        r.className = "demo-ripple";
        r.style.setProperty("--rx", x + "px");
        r.style.setProperty("--ry", y + "px");
        document.body.appendChild(r);
        window.setTimeout(() => r.remove(), 520);
      },
      true
    );
    window.addEventListener("mouseup", () => cursor.classList.remove("down"), true);

    // Stuurbaar onderschrift.
    (window as unknown as { __demoCaption: (t: string) => void }).__demoCaption = (
      t: string
    ) => {
      caption.textContent = t;
      caption.classList.add("show");
    };
    (window as unknown as { __demoCaptionHide: () => void }).__demoCaptionHide = () => {
      caption.classList.remove("show");
    };
  }

  if (document.body) install();
  else document.addEventListener("DOMContentLoaded", install);
}
