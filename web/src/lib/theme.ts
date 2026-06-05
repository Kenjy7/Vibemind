// Theme switching: presets swap the CSS-variable palette via data-theme on
// <html>; a custom accent is applied as an inline style (and wins). Both are
// persisted in localStorage so the choice sticks across sessions.

export interface ThemeDef {
  id: string;
  label: string;
  bg: string; // preview swatch
  accent: string; // preview swatch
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
    root.style.setProperty("--color-accent", hex);
    root.style.setProperty(
      "--color-accent-soft",
      `color-mix(in srgb, ${hex} 18%, transparent)`
    );
    localStorage.setItem(ACCENT_KEY, hex);
  } else {
    root.style.removeProperty("--color-accent");
    root.style.removeProperty("--color-accent-soft");
    localStorage.removeItem(ACCENT_KEY);
  }
}

// Apply persisted choices early (call before first paint).
export function initTheme(): void {
  applyTheme(getTheme());
  const accent = getAccent();
  if (accent) applyAccent(accent);
}
