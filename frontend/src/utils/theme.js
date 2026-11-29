const DAY_BG = {
  bg: [248, 247, 244],
  surface: [255, 255, 255],
  surfaceMuted: [242, 240, 235],
  surfaceHover: [234, 231, 224],
  navBg: [248, 247, 244, 0.86],
};

const NIGHT_BG = {
  bg: [11, 11, 14],
  surface: [20, 20, 24],
  surfaceMuted: [27, 27, 33],
  surfaceHover: [35, 35, 43],
  navBg: [11, 11, 14, 0.84],
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function rgb(c1, c2, t) {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r}, ${g}, ${b})`;
}

function rgba(c1, c2, t, overrideAlpha) {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  const a =
    overrideAlpha !== undefined
      ? overrideAlpha
      : lerp(c1[3] ?? 1, c2[3] ?? 1, t).toFixed(3);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function applyThemeProgress(rawT) {
  const t = Math.max(0, Math.min(1, Number(rawT) || 0));
  const root = document.documentElement;
  const s = root.style;

  // 1. Smoothly interpolate background surfaces from Day -> Dusk -> Night
  s.setProperty("--bg", rgb(DAY_BG.bg, NIGHT_BG.bg, t));
  s.setProperty("--surface", rgb(DAY_BG.surface, NIGHT_BG.surface, t));
  s.setProperty("--surface-muted", rgb(DAY_BG.surfaceMuted, NIGHT_BG.surfaceMuted, t));
  s.setProperty("--surface-hover", rgb(DAY_BG.surfaceHover, NIGHT_BG.surfaceHover, t));
  s.setProperty("--nav-bg", rgba(DAY_BG.navBg, NIGHT_BG.navBg, t));

  // 2. Keep foreground text high-contrast at EVERY drag position (never cross gray-on-gray).
  //    For t < 0.48 (light -> warm dusk), use deep dark ink.
  //    For t >= 0.48 (twilight -> night), switch to crisp bone-white ink.
  const isDarkSurface = t >= 0.48;

  if (!isDarkSurface) {
    // Light to mid-dusk: keep ink ultra-crisp dark, darkening secondary/muted slightly as bg deepens
    const duskBoost = t / 0.48; // 0 -> 1
    s.setProperty("--ink", rgb([20, 20, 22], [10, 10, 12], duskBoost));
    s.setProperty("--ink-secondary", rgb([82, 81, 90], [28, 28, 32], duskBoost));
    s.setProperty("--ink-muted", rgb([120, 118, 128], [45, 45, 50], duskBoost));

    s.setProperty("--primary", "rgb(20, 20, 23)");
    s.setProperty("--primary-hover", "rgb(40, 40, 46)");
    s.setProperty("--primary-ink", "rgb(255, 255, 255)");
    s.setProperty("--primary-soft", "rgba(20, 20, 23, 0.08)");

    s.setProperty("--accent", rgb([194, 78, 40], [138, 42, 16], duskBoost));
    s.setProperty("--accent-soft", "rgba(194, 78, 40, 0.14)");
    s.setProperty("--border-focus", rgb([194, 78, 40], [138, 42, 16], duskBoost));

    s.setProperty("--teal", rgb([21, 128, 61], [10, 82, 38], duskBoost));
    s.setProperty("--teal-soft", "rgba(21, 128, 61, 0.13)");

    s.setProperty("--danger", "rgb(180, 24, 24)");
    s.setProperty("--danger-soft", "rgba(180, 24, 24, 0.12)");

    s.setProperty("--border", rgba([20, 20, 22, 0.1], [20, 20, 22, 0.22], duskBoost));
    s.setProperty("--border-strong", rgba([20, 20, 22, 0.19], [20, 20, 22, 0.34], duskBoost));
    s.setProperty("--grid-dot", "rgba(20, 20, 22, 0.07)");
  } else {
    // Twilight to full night: keep ink crisp white, lightening secondary/muted on mid-dark surfaces
    const nightBoost = (t - 0.48) / 0.52; // 0 -> 1
    s.setProperty("--ink", rgb([255, 255, 255], [244, 243, 239], nightBoost));
    s.setProperty("--ink-secondary", rgb([232, 231, 236], [168, 167, 176], nightBoost));
    s.setProperty("--ink-muted", rgb([206, 205, 212], [116, 115, 124], nightBoost));

    s.setProperty("--primary", "rgb(245, 244, 240)");
    s.setProperty("--primary-hover", "rgb(255, 255, 255)");
    s.setProperty("--primary-ink", "rgb(11, 11, 14)");
    s.setProperty("--primary-soft", "rgba(245, 244, 240, 0.1)");

    s.setProperty("--accent", rgb([255, 158, 128], [224, 122, 95], nightBoost));
    s.setProperty("--accent-soft", "rgba(224, 122, 95, 0.16)");
    s.setProperty("--border-focus", rgb([255, 158, 128], [224, 122, 95], nightBoost));

    s.setProperty("--teal", rgb([110, 231, 183], [52, 211, 153], nightBoost));
    s.setProperty("--teal-soft", "rgba(52, 211, 153, 0.15)");

    s.setProperty("--danger", "rgb(252, 165, 165)");
    s.setProperty("--danger-soft", "rgba(248, 113, 113, 0.15)");

    s.setProperty("--border", rgba([255, 255, 255, 0.2], [255, 255, 255, 0.09], nightBoost));
    s.setProperty("--border-strong", rgba([255, 255, 255, 0.32], [255, 255, 255, 0.18], nightBoost));
    s.setProperty("--grid-dot", "rgba(255, 255, 255, 0.06)");
  }

  s.setProperty("--theme-t", String(t));
  root.style.colorScheme = isDarkSurface ? "dark" : "light";
}

const THEME_KEY = "reachio_theme_t";

export function getSavedThemeProgress() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === null) return 0.0;
  const num = parseFloat(saved);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 0.0;
}

export function saveThemeProgress(t) {
  localStorage.setItem(THEME_KEY, String(t));
}
