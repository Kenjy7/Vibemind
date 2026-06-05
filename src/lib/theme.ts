// Theme switching for the desktop app: presets swap the CSS-variable palette
// via data-theme on <html>; a custom accent is applied inline (and wins). Both
// persist in localStorage.

export interface ThemeDef {
  id: string;
  label: string;
  bg: string;
  accent: string;
}

export const THEMES: ThemeDef[] = [
  { id: "dark", label: "Dark", bg: "#06080c", accent: "#34d399" },
  { id: "midnight", label: "Midnight", bg: "#0a0f1f", accent: "#60a5fa" },
  { id: "dusk", label: "Dusk", bg: "#0e0a16", accent: "#a78bfa" },
  { id: "carbon", label: "Carbon", bg: "#000000", accent: "#f59e0b" },
  { id: "light", label: "Light", bg: "#f6f7f9", accent: "#2563eb" },
];

const THEME_KEY = "vibemind-theme";
const ACCENT_KEY = "vibemind-accent";

export function getTheme(): string {
  return localStorage.getItem(THEME_KEY) ?? "dark";
}

export function getAccent(): string | null {
  return localStorage.getItem(ACCENT_KEY);
}

export function applyTheme(id: string): void {
  document.documentElement.dataset.theme = id;
  localStorage.setItem(THEME_KEY, id);
}

export function applyAccent(hex: string | null): void {
  const root = document.documentElement;
  if (hex) {
    root.style.setProperty("--accent", hex);
    root.style.setProperty(
      "--accent-soft",
      `color-mix(in srgb, ${hex} 18%, transparent)`
    );
    localStorage.setItem(ACCENT_KEY, hex);
  } else {
    root.style.removeProperty("--accent");
    root.style.removeProperty("--accent-soft");
    localStorage.removeItem(ACCENT_KEY);
  }
}

export function initTheme(): void {
  applyTheme(getTheme());
  const accent = getAccent();
  if (accent) applyAccent(accent);
}
