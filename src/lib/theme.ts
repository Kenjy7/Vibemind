// Theme switching for the desktop app: presets swap the CSS-variable palette
// via data-theme on <html>; a custom accent is applied inline (and wins). Both
// persist in localStorage. The `preview` colors render the theme cards in
// Settings without activating the theme itself.

export interface ThemeDef {
  id: string;
  label: string;
  kind: "dark" | "light";
  preview: {
    bg: string; // card backdrop — may be a CSS gradient
    surface: string; // mini window body
    line: string;
    text: string;
    accent: string; // mini button — may be a CSS gradient
  };
}

export const THEMES: ThemeDef[] = [
  {
    id: "dark",
    label: "Dark",
    kind: "dark",
    preview: {
      bg: "#06080c",
      surface: "#0c1118",
      line: "#1f2733",
      text: "#8b95a5",
      accent: "#34d399",
    },
  },
  {
    id: "midnight",
    label: "Midnight",
    kind: "dark",
    preview: {
      bg: "#0a0f1f",
      surface: "#111831",
      line: "#26314f",
      text: "#93a0bd",
      accent: "#60a5fa",
    },
  },
  {
    id: "dusk",
    label: "Dusk",
    kind: "dark",
    preview: {
      bg: "#0e0a16",
      surface: "#160f24",
      line: "#312646",
      text: "#a294c0",
      accent: "#a78bfa",
    },
  },
  {
    id: "carbon",
    label: "Carbon",
    kind: "dark",
    preview: {
      bg: "#000000",
      surface: "#0b0b0d",
      line: "#2a2a30",
      text: "#9a9aa2",
      accent: "#f59e0b",
    },
  },
  {
    id: "light",
    label: "Light",
    kind: "light",
    preview: {
      bg: "#f6f7f9",
      surface: "#ffffff",
      line: "#d9dee6",
      text: "#5a6478",
      accent: "#2563eb",
    },
  },
  {
    id: "dracula",
    label: "Dracula",
    kind: "dark",
    preview: {
      bg: "#16171f",
      surface: "#282a36",
      line: "#3b3d51",
      text: "#a9abc4",
      accent: "#ff79c6",
    },
  },
  {
    id: "nord",
    label: "Nord",
    kind: "dark",
    preview: {
      bg: "#242933",
      surface: "#2e3440",
      line: "#4c566a",
      text: "#aeb8cc",
      accent: "#88c0d0",
    },
  },
  {
    id: "tokyo-night",
    label: "Tokyo Night",
    kind: "dark",
    preview: {
      bg: "#16161e",
      surface: "#1a1b26",
      line: "#343a55",
      text: "#9aa5ce",
      accent: "#7aa2f7",
    },
  },
  {
    id: "catppuccin",
    label: "Catppuccin",
    kind: "dark",
    preview: {
      bg: "#181825",
      surface: "#1e1e2e",
      line: "#45475a",
      text: "#a6adc8",
      accent: "#cba6f7",
    },
  },
  {
    id: "rose-pine",
    label: "Rosé Pine",
    kind: "dark",
    preview: {
      bg: "#14121d",
      surface: "#191724",
      line: "#403d52",
      text: "#908caa",
      accent: "#eb6f92",
    },
  },
  {
    id: "solarized-dark",
    label: "Solarized Dark",
    kind: "dark",
    preview: {
      bg: "#00212b",
      surface: "#002b36",
      line: "#1c4a55",
      text: "#93a1a1",
      accent: "#e0742c",
    },
  },
  {
    id: "solarized-light",
    label: "Solarized Light",
    kind: "light",
    preview: {
      bg: "#f7f0dc",
      surface: "#fdf6e3",
      line: "#d6cdb0",
      text: "#657b83",
      accent: "#2aa198",
    },
  },
  {
    id: "gruvbox-dark",
    label: "Gruvbox Dark",
    kind: "dark",
    preview: {
      bg: "#1d2021",
      surface: "#282828",
      line: "#504945",
      text: "#bdae93",
      accent: "#fe8019",
    },
  },
  {
    id: "gruvbox-light",
    label: "Gruvbox Light",
    kind: "light",
    preview: {
      bg: "#f2e9c9",
      surface: "#fbf1c7",
      line: "#d5c4a1",
      text: "#665c54",
      accent: "#d65d0e",
    },
  },
  {
    id: "cyber-wave",
    label: "Cyber Wave",
    kind: "dark",
    preview: {
      bg: "linear-gradient(135deg, #0b1622 0%, #1a1033 100%)",
      surface: "#102132",
      line: "#23405c",
      text: "#9fb6d4",
      accent: "linear-gradient(90deg, #22d3ee 0%, #c084fc 100%)",
    },
  },
  {
    id: "willow-dream",
    label: "Willow Dream",
    kind: "dark",
    preview: {
      bg: "linear-gradient(135deg, #0c1f17 0%, #17382a 100%)",
      surface: "#11281e",
      line: "#2c5642",
      text: "#a4c4b2",
      accent: "linear-gradient(90deg, #fb923c 0%, #f59e6b 100%)",
    },
  },
];

const THEME_KEY = "vibemind-theme";
const ACCENT_KEY = "vibemind-accent";

export function getTheme(): string {
  const stored = localStorage.getItem(THEME_KEY) ?? "dark";
  // Guard against ids removed in an update.
  return THEMES.some((t) => t.id === stored) ? stored : "dark";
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
