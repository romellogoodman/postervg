// Palette, canvas, typography, and tool constants shared across the editor.
// Extracted from App.jsx so components and lib helpers can import them
// without pulling in the whole App shell.

export const PALETTE = [
  { name: "black", value: "#1b1b1b" },
  { name: "red", value: "#cc4722" },
  { name: "yellow", value: "#ffbf35" },
  { name: "blue", value: "#94dbff" },
  { name: "lilac", value: "#b0afed" },
  { name: "pink", value: "#ff94c2" },
  { name: "white", value: "#ffffff" },
];

// Alternate palettes for the Generative cycle. Each entry is a 7-value
// color array indexed in the same order as `PALETTE`: cycling maps a
// composition's colors slot-for-slot onto the next palette, so palette
// swap feels like a recolour rather than a reshuffle.
export const PALETTES = [
  {
    id: "default",
    label: "DEFAULT",
    colors: PALETTE.map((c) => c.value),
  },
  {
    id: "warm",
    label: "WARM",
    colors: [
      "#241710", // black
      "#d0421f", // red
      "#f4a24b", // yellow
      "#ffd9a8", // blue → warm peach
      "#a87550", // lilac → tan
      "#f28a7a", // pink → coral
      "#fff4e6", // white → cream
    ],
  },
  {
    id: "cool",
    label: "COOL",
    colors: [
      "#0a1a2c", // black
      "#2d5fa3", // red → deep blue
      "#5fb9c7", // yellow → teal
      "#a8d8ff", // blue
      "#7a89b8", // lilac → slate
      "#c8a4e8", // pink → soft purple
      "#eef5fa", // white
    ],
  },
  {
    id: "mono",
    label: "MONO",
    colors: [
      "#000000",
      "#1f1f1f",
      "#4a4a4a",
      "#7a7a7a",
      "#a3a3a3",
      "#cfcfcf",
      "#ffffff",
    ],
  },
];

// Starting canvas dimensions and background; all become mutable state inside
// App so the user can switch between presets or pick a custom size.
export const DEFAULT_CANVAS_W = 1200;
export const DEFAULT_CANVAS_H = 900;
export const DEFAULT_CANVAS_BG = "#ffffff";

// Canvas units per printed inch. Paper presets are drawn at this scale, and it
// decides the printed size of any other canvas.
export const UNITS_PER_INCH = 150;

// Screen sizes, then real paper sizes (`mm` is the exact trim size).
// `custom` is handled by the size select itself.
export const CANVAS_PRESETS = [
  { id: "landscape", label: "LANDSCAPE", w: 1200, h: 900 },
  { id: "square", label: "SQUARE", w: 1080, h: 1080 },
  { id: "portrait", label: "PORTRAIT", w: 1080, h: 1350 },
  { id: "og", label: "BANNER", w: 1200, h: 630 },
  { id: "poster", label: "A4", w: 1240, h: 1754, mm: [210, 297] },
  { id: "a3", label: "A3", w: 1754, h: 2480, mm: [297, 420] },
  { id: "a2", label: "A2", w: 2480, h: 3508, mm: [420, 594] },
  { id: "a1", label: "A1", w: 3508, h: 4967, mm: [594, 841] },
  { id: "letter", label: "LETTER", w: 1275, h: 1650, mm: [215.9, 279.4] },
  { id: "tabloid", label: "TABLOID", w: 1650, h: 2550, mm: [279.4, 431.8] },
  { id: "18x24", label: "18×24 IN", w: 2700, h: 3600, mm: [457.2, 609.6] },
  { id: "24x36", label: "24×36 IN", w: 3600, h: 5400, mm: [609.6, 914.4] },
];

// Extra artwork past the trim edge, in mm (3.175 is 1/8 inch).
export const BLEED_OPTIONS = [0, 3, 3.175, 5];

export const PNG_SCALES = [1, 2, 4];

// Grid sizes (in SVG user units). 0 means "no grid, no snap"; any non-zero
// value both renders a dot pattern and snaps drag positions to multiples.
export const GRID_PRESETS = [0, 8, 16, 24, 32, 64];

// localStorage key for the one-slot autosaved draft. Bump the version suffix
// if the layer schema changes in a way that would break hydration.
export const DRAFT_STORAGE_KEY = "postervg:draft:v1";

// How close (in SVG units) the dragged edge/center must be to a candidate
// before it snaps. Generous enough that users feel it without having to aim.
export const SNAP_THRESHOLD = 6;

export const TOOLS = [
  { id: "select", label: "SELECT", key: "V" },
  { id: "rect", label: "RECT", key: "R" },
  { id: "ellipse", label: "ELLIPSE", key: "O" },
  { id: "line", label: "LINE", key: "L" },
  { id: "polygon", label: "POLYGON", key: "P" },
  { id: "text", label: "TEXT", key: "T" },
];

export const TEXT_FONT_FAMILY = "Inter, system-ui, sans-serif";
export const TEXT_LINE_HEIGHT = 1.2;

// Curated set of web fonts. Each entry pairs a display label with a rendering
// stack and an optional Google Fonts CSS URL used to embed the font into
// exported SVGs so viewers without the font installed still see the intended
// typography.
export const FONT_FAMILIES = [
  {
    id: "inter",
    label: "INTER",
    stack: "Inter, system-ui, sans-serif",
    google:
      "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap",
  },
  {
    id: "playfair",
    label: "SERIF",
    stack: '"Playfair Display", Georgia, serif',
    google:
      "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700&display=swap",
  },
  {
    id: "jetbrains",
    label: "MONO",
    stack: '"JetBrains Mono", "Courier New", monospace',
    google:
      "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&display=swap",
  },
  {
    id: "space-grotesk",
    label: "GROTESK",
    stack: '"Space Grotesk", Inter, sans-serif',
    google:
      "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;700&display=swap",
  },
];

export const FONT_FAMILY_BY_ID = Object.fromEntries(
  FONT_FAMILIES.map((f) => [f.id, f])
);
export const FONT_FAMILY_BY_STACK = Object.fromEntries(
  FONT_FAMILIES.map((f) => [f.stack, f])
);

// Curated subset of CSS blend modes — the ones users reach for on posters.
export const BLEND_OPTIONS = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "difference",
];

// Dash preset → SVG `stroke-dasharray` value. Solid is the absence of a
// dasharray and must be skipped on serialization.
export const DASH_PRESETS = {
  solid: null,
  dash: "8 4",
  dot: "2 4",
  "dash-dot": "8 4 2 4",
};

export const CAP_OPTIONS = ["butt", "round", "square"];
export const JOIN_OPTIONS = ["miter", "round", "bevel"];
