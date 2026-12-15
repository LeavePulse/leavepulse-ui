import type { TokenSet } from "./tokens"

/*
 * Built-in theme presets — plain TokenSet objects (JSON). These ARE the themes;
 * there are no [data-theme] CSS rules. Apps ship these, let users tweak them,
 * and persist the result as JSON.
 */

const sharedShape = { radiusControl: 8, radiusCard: 14, radiusPill: 9999 }
const sharedDensity = { spacingUnit: 4, controlSm: 32, controlMd: 38, controlLg: 44 }
const interFont = {
  sans: '"Inter", "Segoe UI", system-ui, sans-serif',
  mono: '"JetBrains Mono", "SF Mono", ui-monospace, monospace',
}

/*
 * The kit's dark theme, a near-black neutral. It was displayed as "Onyx" while
 * the LeavePulse site theme held the "Dark" label; with that theme gone the
 * label is back here.
 */
export const dark: TokenSet = {
  name: "Dark",
  mode: "dark",
  colors: {
    surface: "#080b0d",
    surfaceRaised: "#12171d",
    surfaceSoft: "#172027",
    ink: "#eef5f1",
    inkInverse: "#06100b",
    muted: "#9aa8a2",
    mutedStrong: "#c7d2cc",
    brand: "#00bcff",
    brandHover: "#19c6ff",
    brandSoft: "rgba(0, 188, 255, 0.16)",
    action: "#39e58c",
    actionHover: "#4dffa1",
    actionSoft: "rgba(57, 229, 140, 0.14)",
    accent: "#f0b35a",
    accentHover: "#f2bf74",
    accentSoft: "rgba(240, 179, 90, 0.14)",
    danger: "#ff6f6f",
    dangerHover: "#ff8585",
    dangerSoft: "rgba(255, 111, 111, 0.14)",
    line: "rgba(255, 255, 255, 0.1)",
    lineStrong: "rgba(255, 255, 255, 0.18)",
    ring: "rgba(0, 188, 255, 0.45)",
  },
  shape: { ...sharedShape },
  density: { ...sharedDensity },
  font: { ...interFont },
}

export const light: TokenSet = {
  name: "Light",
  mode: "light",
  colors: {
    surface: "#f6f8f7",
    surfaceRaised: "#ffffff",
    surfaceSoft: "#eceff0",
    ink: "#0d1714",
    inkInverse: "#f8fff9",
    muted: "#5d6b65",
    mutedStrong: "#34433d",
    brand: "#0086c7",
    brandHover: "#0095db",
    brandSoft: "rgba(0, 134, 199, 0.12)",
    action: "#1f9d5f",
    actionHover: "#23b06b",
    actionSoft: "rgba(31, 157, 95, 0.12)",
    accent: "#aa6f1d",
    accentHover: "#b88641",
    accentSoft: "rgba(170, 111, 29, 0.12)",
    danger: "#c2333b",
    dangerHover: "#d23b44",
    dangerSoft: "rgba(194, 51, 59, 0.12)",
    line: "rgba(13, 23, 20, 0.12)",
    lineStrong: "rgba(13, 23, 20, 0.22)",
    ring: "rgba(0, 134, 199, 0.4)",
  },
  shape: { ...sharedShape },
  density: { ...sharedDensity },
  font: { ...interFont },
}

export const lime: TokenSet = {
  name: "Lime",
  mode: "dark",
  colors: {
    surface: "#050505",
    surfaceRaised: "#0c0d0a",
    surfaceSoft: "#14160f",
    ink: "#f4f7ee",
    inkInverse: "#0a0c05",
    muted: "#8b8f80",
    mutedStrong: "#c3c8b6",
    brand: "#c4f042",
    brandHover: "#d2ff5c",
    brandSoft: "rgba(196, 240, 66, 0.14)",
    action: "#5fd97a",
    actionHover: "#74e88d",
    actionSoft: "rgba(95, 217, 122, 0.14)",
    accent: "#ffb84d",
    accentHover: "#ffc369",
    accentSoft: "rgba(255, 184, 77, 0.14)",
    danger: "#ff6f6f",
    dangerHover: "#ff8585",
    dangerSoft: "rgba(255, 111, 111, 0.14)",
    line: "rgba(255, 255, 255, 0.08)",
    lineStrong: "rgba(196, 240, 66, 0.3)",
    ring: "rgba(196, 240, 66, 0.4)",
  },
  // a sharper theme — overrides the shape axis too
  shape: { radiusControl: 4, radiusCard: 6, radiusPill: 4 },
  density: { ...sharedDensity },
  // a distinct typeface so the theme has its own voice (not just colour)
  font: {
    sans: '"Space Grotesk", "Inter", system-ui, sans-serif',
    mono: '"IBM Plex Mono", "JetBrains Mono", ui-monospace, monospace',
  },
}

export const rose: TokenSet = {
  name: "Rose",
  mode: "dark",
  colors: {
    surface: "#120a0d",
    surfaceRaised: "#1c1014",
    surfaceSoft: "#26161b",
    ink: "#fdeef1",
    inkInverse: "#1a0d11",
    muted: "#a98a92",
    mutedStrong: "#d8c0c6",
    brand: "#fb7185",
    brandHover: "#fd8a9b",
    brandSoft: "rgba(251, 113, 133, 0.14)",
    action: "#34d399",
    actionHover: "#4adeaa",
    actionSoft: "rgba(52, 211, 153, 0.14)",
    accent: "#fbbf24",
    accentHover: "#fcc947",
    accentSoft: "rgba(251, 191, 36, 0.14)",
    danger: "#ef4444",
    dangerHover: "#f56565",
    dangerSoft: "rgba(239, 68, 68, 0.14)",
    line: "rgba(255, 255, 255, 0.1)",
    lineStrong: "rgba(251, 113, 133, 0.3)",
    ring: "rgba(251, 113, 133, 0.4)",
  },
  shape: { ...sharedShape },
  density: { ...sharedDensity },
  font: { ...interFont },
}

export const amber: TokenSet = {
  name: "Amber",
  mode: "dark",
  colors: {
    surface: "#0f0b06",
    surfaceRaised: "#1a130a",
    surfaceSoft: "#241a0e",
    ink: "#fdf3e6",
    inkInverse: "#1a1206",
    muted: "#a3927a",
    mutedStrong: "#d6c6ad",
    brand: "#f59e0b",
    brandHover: "#fbb024",
    brandSoft: "rgba(245, 158, 11, 0.14)",
    action: "#4ade80",
    actionHover: "#5cea90",
    actionSoft: "rgba(74, 222, 128, 0.14)",
    accent: "#38bdf8",
    accentHover: "#58c8f9",
    accentSoft: "rgba(56, 189, 248, 0.14)",
    danger: "#f87171",
    dangerHover: "#fa8a8a",
    dangerSoft: "rgba(248, 113, 113, 0.14)",
    line: "rgba(255, 255, 255, 0.1)",
    lineStrong: "rgba(245, 158, 11, 0.3)",
    ring: "rgba(245, 158, 11, 0.4)",
  },
  shape: { ...sharedShape },
  density: { ...sharedDensity },
  font: { ...interFont },
}

export const violet: TokenSet = {
  name: "Violet",
  mode: "dark",
  colors: {
    surface: "#0c0a14",
    surfaceRaised: "#15111f",
    surfaceSoft: "#1d1729",
    ink: "#f1eefb",
    inkInverse: "#100b1a",
    muted: "#948aa9",
    mutedStrong: "#c6bedb",
    brand: "#a78bfa",
    brandHover: "#b69dfc",
    brandSoft: "rgba(167, 139, 250, 0.14)",
    action: "#34d399",
    actionHover: "#4adeaa",
    actionSoft: "rgba(52, 211, 153, 0.14)",
    accent: "#fbbf24",
    accentHover: "#fcc947",
    accentSoft: "rgba(251, 191, 36, 0.14)",
    danger: "#f87171",
    dangerHover: "#fa8a8a",
    dangerSoft: "rgba(248, 113, 113, 0.14)",
    line: "rgba(255, 255, 255, 0.1)",
    lineStrong: "rgba(167, 139, 250, 0.3)",
    ring: "rgba(167, 139, 250, 0.4)",
  },
  shape: { ...sharedShape },
  density: { ...sharedDensity },
  font: { ...interFont },
}

export const nord: TokenSet = {
  name: "Nord",
  mode: "dark",
  colors: {
    surface: "#2e3440",
    surfaceRaised: "#3b4252",
    surfaceSoft: "#434c5e",
    ink: "#eceff4",
    inkInverse: "#2e3440",
    muted: "#9aa4b8",
    mutedStrong: "#d8dee9",
    brand: "#88c0d0",
    brandHover: "#9bccd9",
    brandSoft: "rgba(136, 192, 208, 0.16)",
    action: "#a3be8c",
    actionHover: "#b3cb9f",
    actionSoft: "rgba(163, 190, 140, 0.16)",
    accent: "#ebcb8b",
    accentHover: "#eed39e",
    accentSoft: "rgba(235, 203, 139, 0.16)",
    danger: "#bf616a",
    dangerHover: "#cb727b",
    dangerSoft: "rgba(191, 97, 106, 0.16)",
    line: "rgba(236, 239, 244, 0.1)",
    lineStrong: "rgba(136, 192, 208, 0.35)",
    ring: "rgba(136, 192, 208, 0.45)",
  },
  shape: { ...sharedShape },
  density: { ...sharedDensity },
  font: { ...interFont },
}

/*
 * Paper: warm paper greys, near-black ink and a monochrome brand (black pills
 * on light, white on dark), a blue focus ring and larger corners. Drawn for
 * the soft look (look-soft.ts), usable under any look.
 */
export const paper: TokenSet = {
  ...light,
  name: "Paper",
  colors: {
    ...light.colors,
    surface: "#fafaf9",
    surfaceRaised: "#ffffff",
    surfaceSoft: "#f1f1f0",
    ink: "#17181a",
    inkInverse: "#ffffff",
    muted: "#6f6e68",
    mutedStrong: "#3c3b37",
    brand: "#17181a",
    brandHover: "#2b2c2f",
    brandSoft: "rgba(23, 24, 26, 0.06)",
    action: "#15803d",
    actionHover: "#16a34a",
    actionSoft: "rgba(21, 128, 61, 0.1)",
    accent: "#b8641c",
    accentHover: "#c97526",
    accentSoft: "rgba(184, 100, 28, 0.1)",
    danger: "#d92d3b",
    dangerHover: "#e23e4b",
    dangerSoft: "rgba(217, 45, 59, 0.1)",
    line: "rgba(23, 24, 26, 0.08)",
    lineStrong: "rgba(23, 24, 26, 0.16)",
    ring: "rgba(13, 153, 255, 0.45)",
  },
  shape: { ...sharedShape, radiusControl: 12, radiusCard: 22 },
}

export const paperDark: TokenSet = {
  ...dark,
  name: "Paper Dark",
  colors: {
    ...dark.colors,
    surface: "#0e0f11",
    surfaceRaised: "#17181a",
    surfaceSoft: "#1f2023",
    ink: "#f4f3f1",
    inkInverse: "#0e0f11",
    muted: "#9a9893",
    mutedStrong: "#c9c7c1",
    brand: "#f4f3f1",
    brandHover: "#ffffff",
    brandSoft: "rgba(244, 243, 241, 0.08)",
    line: "rgba(255, 255, 255, 0.08)",
    lineStrong: "rgba(255, 255, 255, 0.16)",
    ring: "rgba(13, 153, 255, 0.5)",
  },
  shape: { ...sharedShape, radiusControl: 12, radiusCard: 22 },
}

/*
 * Graphite: a calm graphite for working tools, drawn for the graphite look
 * (look-graphite.ts). Depth comes from fill, not from borders: the page is
 * near black, a card one step lighter, a tile inside it one step more
 * (`--color-surface-inset`), and the lines are all but invisible. The one
 * blue is for the primary action; a selected tab or row is a lighter fill
 * (`--color-selected`), not the brand. Large corners: 20px cards, 12px tiles
 * and controls, pills for buttons under the look.
 */
const graphiteSurface = {
  borderWidth: "1px",
  panelBlur: "0px",
  panelSaturate: "100%",
  panelOverlay: "none",
  panelShadow: "0 0 0 0 transparent",
  panelInset: "0 0 0 0 transparent",
}

export const graphite: TokenSet = {
  name: "Graphite",
  mode: "dark",
  colors: {
    surface: "#111113",
    surfaceRaised: "#1a1a1d",
    surfaceSoft: "#222226",
    ink: "#ececee",
    inkInverse: "#111113",
    muted: "#8d8d95",
    mutedStrong: "#c3c3c9",
    brand: "#5b9cff",
    brandHover: "#76acff",
    brandSoft: "rgba(91, 156, 255, 0.14)",
    action: "#3fcf8e",
    actionHover: "#55dc9d",
    actionSoft: "rgba(63, 207, 142, 0.13)",
    accent: "#f0b44c",
    accentHover: "#f4c26a",
    accentSoft: "rgba(240, 180, 76, 0.13)",
    danger: "#ff6b6b",
    dangerHover: "#ff8282",
    dangerSoft: "rgba(255, 107, 107, 0.13)",
    line: "rgba(255, 255, 255, 0.06)",
    lineStrong: "rgba(255, 255, 255, 0.14)",
    ring: "rgba(91, 156, 255, 0.5)",
  },
  shape: { ...sharedShape, radiusControl: 12, radiusCard: 20 },
  density: { ...sharedDensity },
  font: { ...interFont },
  surface: { ...graphiteSurface },
}

export const graphiteLight: TokenSet = {
  name: "Graphite Light",
  mode: "light",
  colors: {
    surface: "#f3f3f4",
    surfaceRaised: "#ffffff",
    surfaceSoft: "#eaeaec",
    ink: "#18181b",
    inkInverse: "#ffffff",
    muted: "#6b6b74",
    mutedStrong: "#3d3d43",
    brand: "#2f6fe4",
    brandHover: "#3b7bf0",
    brandSoft: "rgba(47, 111, 228, 0.1)",
    action: "#16a065",
    actionHover: "#18b06f",
    actionSoft: "rgba(22, 160, 101, 0.1)",
    accent: "#b7741a",
    accentHover: "#c98424",
    accentSoft: "rgba(183, 116, 26, 0.1)",
    danger: "#d43a45",
    dangerHover: "#e04853",
    dangerSoft: "rgba(212, 58, 69, 0.1)",
    line: "rgba(24, 24, 27, 0.06)",
    lineStrong: "rgba(24, 24, 27, 0.16)",
    ring: "rgba(47, 111, 228, 0.4)",
  },
  shape: { ...sharedShape, radiusControl: 12, radiusCard: 20 },
  density: { ...sharedDensity },
  font: { ...interFont },
  surface: { ...graphiteSurface },
}

export const presets = { dark, light, lime, rose, amber, violet, nord, paper, paperDark, graphite, graphiteLight } as const
export type PresetName = keyof typeof presets
