import {
  BLEED_OPTIONS,
  BLEND_OPTIONS,
  CAP_OPTIONS,
  DASH_PRESETS,
  DEFAULT_CANVAS_BG,
  DEFAULT_CANVAS_H,
  DEFAULT_CANVAS_W,
  FONT_FAMILY_BY_ID,
  FONT_FAMILY_BY_STACK,
  GRID_PRESETS,
  JOIN_OPTIONS,
  PALETTES,
  TEXT_LINE_HEIGHT,
} from "../constants.js";
import { lineFromPoints } from "./geometry.js";
import { MASK_TYPES } from "./groups.js";
import { nextId } from "./id.js";
import { sanitizeImportedLayer } from "./svgIO.js";

// Reading layers back in (project files, the autosaved draft, the clipboard).
// Values end up inside SVG markup strings, so nothing is trusted: every field
// is checked against what the editor itself can produce.

const TYPES = ["rect", "ellipse", "line", "polygon", "text", "svg", "image"];
const ID = /^[A-Za-z][\w-]{0,63}$/;
const COLOR = /^(#[0-9a-f]{3,8}|[a-z]{1,30}|rgba?\([\d\s.,%/]+\))$/i;
const IMAGE_DATA =
  /^data:image\/(png|jpeg|gif|webp|avif|bmp);base64,[A-Za-z0-9+/=]+$/;

export const isImageDataUrl = (s) =>
  typeof s === "string" && IMAGE_DATA.test(s);

const num = (v, fallback, min = -1e6, max = 1e6) =>
  typeof v === "number" && Number.isFinite(v)
    ? Math.min(max, Math.max(min, v))
    : fallback;
const color = (v, fallback) =>
  typeof v === "string" && COLOR.test(v) ? v : fallback;
const oneOf = (v, options, fallback) => (options.includes(v) ? v : fallback);

export function normalizeLayer(raw) {
  if (!raw || typeof raw !== "object" || !TYPES.includes(raw.type)) return null;
  const { type } = raw;
  const layer = {
    id: ID.test(raw.id) ? raw.id : nextId(),
    type,
    name: String(raw.name ?? type).slice(0, 200),
    visible: raw.visible !== false,
    locked: raw.locked === true,
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    width: num(raw.width, 100),
    height: num(raw.height, 100),
    rotation: num(raw.rotation, 0),
    opacity: num(raw.opacity, 1, 0, 1),
    blendMode: oneOf(raw.blendMode, BLEND_OPTIONS, "normal"),
  };
  if (ID.test(raw.groupId)) layer.groupId = raw.groupId;
  if (ID.test(raw.maskId)) layer.maskId = raw.maskId;
  if (type === "line") {
    // Older drafts stored leftward/upward lines with negative sizes.
    const flipped = raw.flip === true;
    const box = lineFromPoints(
      { x: layer.x, y: flipped ? layer.y + layer.height : layer.y },
      {
        x: layer.x + layer.width,
        y: flipped ? layer.y : layer.y + layer.height,
      }
    );
    Object.assign(layer, box);
  } else {
    layer.width = Math.max(1, layer.width);
    layer.height = Math.max(1, layer.height);
  }
  if (type === "svg") {
    const viewBox = String(raw.viewBox ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (viewBox.length !== 4 || !viewBox.every(Number.isFinite)) return null;
    const attrs = Object.entries(raw.rootAttrs ?? {}).filter(([k]) =>
      /^[A-Za-z_][\w:.-]*$/.test(k)
    );
    return sanitizeImportedLayer({
      ...layer,
      viewBox: viewBox.join(" "),
      svgContent: String(raw.svgContent ?? ""),
      rootAttrs: Object.fromEntries(attrs),
    });
  }
  if (type === "image") {
    return isImageDataUrl(raw.src) ? { ...layer, src: raw.src } : null;
  }
  Object.assign(layer, {
    fill: color(raw.fill, "none"),
    stroke: color(raw.stroke, "none"),
    strokeWidth: num(raw.strokeWidth, 0, 0),
    strokeDash: oneOf(raw.strokeDash, Object.keys(DASH_PRESETS), "solid"),
    strokeCap: oneOf(raw.strokeCap, CAP_OPTIONS, "butt"),
    strokeJoin: oneOf(raw.strokeJoin, JOIN_OPTIONS, "miter"),
  });
  if (raw.fillGradient && typeof raw.fillGradient === "object") {
    layer.fillGradient = {
      from: color(raw.fillGradient.from, "#1b1b1b"),
      to: color(raw.fillGradient.to, "#ffffff"),
      angle: num(raw.fillGradient.angle, 90, 0, 360),
    };
  }
  if (type === "polygon") {
    layer.sides = Math.round(num(raw.sides, 5, 3, 24));
    layer.starRatio = num(raw.starRatio, 1, 0.05, 1);
  }
  if (type === "text") {
    const font =
      FONT_FAMILY_BY_ID[raw.fontFamilyId] ??
      FONT_FAMILY_BY_STACK[raw.fontFamily] ??
      FONT_FAMILY_BY_ID.inter;
    Object.assign(layer, {
      text: String(raw.text ?? ""),
      fontSize: num(raw.fontSize, 48, 1),
      fontFamily: font.stack,
      fontFamilyId: font.id,
      fontWeight: oneOf(raw.fontWeight, ["normal", "bold"], "normal"),
      fontStyle: oneOf(raw.fontStyle, ["normal", "italic"], "normal"),
      letterSpacing: num(raw.letterSpacing, 0),
      lineHeight: num(raw.lineHeight, TEXT_LINE_HEIGHT, 0.1, 10),
      textAlign: oneOf(raw.textAlign, ["start", "middle", "end"], "start"),
    });
  }
  return layer;
}

export function normalizeLayers(list) {
  const seen = new Set();
  const layers = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const l = normalizeLayer(raw);
    if (!l) continue;
    if (seen.has(l.id)) l.id = nextId();
    seen.add(l.id);
    layers.push(l);
  }
  // Drop mask links that don't lead to a usable, unclipped shape.
  const byId = new Map(layers.map((l) => [l.id, l]));
  for (const l of layers) {
    const mask = byId.get(l.maskId);
    if (l.maskId && (!mask || mask === l || !MASK_TYPES.includes(mask.type)))
      delete l.maskId;
  }
  for (const l of layers) if (l.maskId) delete byId.get(l.maskId).maskId;
  return layers;
}

export const emptyDoc = () => ({
  layers: [],
  canvasW: DEFAULT_CANVAS_W,
  canvasH: DEFAULT_CANVAS_H,
  canvasBg: DEFAULT_CANVAS_BG,
  paletteIndex: 0,
  bleed: 0,
});

// Returns { doc, gridSize }: `doc` is the undoable part.
export function normalizeProject(raw) {
  return {
    doc: {
      layers: normalizeLayers(raw?.layers),
      canvasW: Math.round(num(raw?.canvasW, DEFAULT_CANVAS_W, 16, 20000)),
      canvasH: Math.round(num(raw?.canvasH, DEFAULT_CANVAS_H, 16, 20000)),
      canvasBg: color(raw?.canvasBg, DEFAULT_CANVAS_BG),
      paletteIndex: PALETTES[raw?.paletteIndex] ? raw.paletteIndex : 0,
      bleed: oneOf(raw?.bleed, BLEED_OPTIONS, 0),
    },
    gridSize: oneOf(raw?.gridSize, GRID_PRESETS, 0),
  };
}

export const serializeProject = (doc, gridSize) =>
  JSON.stringify({ app: "postervg", version: 1, ...doc, gridSize }, null, 1);

export function parseProject(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("it isn't valid JSON");
  }
  if (raw?.app !== "postervg" || !Array.isArray(raw.layers))
    throw new Error("it isn't a Postervg project");
  if (raw.version > 1)
    throw new Error("it was saved by a newer version of Postervg");
  const project = normalizeProject(raw);
  return { ...project, skipped: raw.layers.length - project.doc.layers.length };
}
