import { PALETTES } from "../constants.js";
import { transformUnit, unionBox } from "./groups.js";
import { mapLayerColors } from "./palette.js";

// Seeded PRNG (mulberry32), so a seed always gives the same variation.
export function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const covers = (box, doc) =>
  box.width >= doc.canvasW * 0.85 && box.height >= doc.canvasH * 0.85;

function varyColors(doc, rng) {
  const paletteIndex = Math.floor(rng() * PALETTES.length);
  const { colors } = PALETTES[paletteIndex];
  const canvasBg = colors[Math.floor(rng() * colors.length)];
  const open = doc.layers.filter((l) => !l.locked);
  const map = new Map();
  const surfaces = [canvasBg];
  const assign = (color, min) => {
    const key = color?.toLowerCase();
    if (!key || key === "none" || map.has(key)) return;
    const options = shuffled(colors, rng).filter((c) =>
      surfaces.every((s) => contrast(c, s) >= min)
    );
    const taken = new Set(map.values());
    const pick =
      options.find((c) => !taken.has(c)) ??
      options[0] ??
      // Nothing clears the bar: take whichever reads best.
      [...colors].sort(
        (a, b) =>
          Math.min(...surfaces.map((s) => contrast(b, s))) -
          Math.min(...surfaces.map((s) => contrast(a, s)))
      )[0];
    map.set(key, pick);
  };
  // Full-page shapes act as background, so settle those first and keep
  // everything else, text above all, legible on them.
  for (const l of open)
    if (l.type !== "text" && covers(l, doc) && l.fill && l.fill !== "none") {
      assign(l.fill, 1);
      surfaces.push(map.get(l.fill.toLowerCase()));
    }
  const colorsOf = (l) => [
    l.fill,
    l.stroke,
    l.fillGradient?.from,
    l.fillGradient?.to,
  ];
  for (const l of open)
    if (l.type === "text") colorsOf(l).forEach((c) => assign(c, 3));
  for (const l of open) colorsOf(l).forEach((c) => assign(c, 1.4));
  return {
    ...doc,
    paletteIndex,
    canvasBg,
    layers: doc.layers.map((l) =>
      l.locked ? l : mapLayerColors(l, (c) => map.get(c.toLowerCase()) ?? c)
    ),
  };
}

// Layers that must travel together: groups, and masks with what they clip.
function unitsOf(layers) {
  const byId = new Map(layers.map((l) => [l.id, l]));
  const units = new Map();
  for (const l of layers) {
    const lead = byId.get(l.maskId) ?? l;
    const key = lead.groupId ?? lead.id;
    if (!units.has(key)) units.set(key, []);
    units.get(key).push(l);
  }
  return [...units.values()];
}

const LAYOUTS = {
  jitter: (n, rng) =>
    Array.from({ length: n }, (_, i) => ({
      from: i,
      jx: (rng() - 0.5) * 0.3,
      jy: (rng() - 0.5) * 0.3,
      scale: 0.7 + rng() * 0.8,
      rotate: [0, 0, 0, -8, 8, -15, 90][Math.floor(rng() * 7)],
    })),
  swap: (n, rng) =>
    shuffled([...Array(n).keys()], rng).map((from) => ({
      from,
      scale: 0.8 + rng() * 0.5,
    })),
  mirror: (n, rng) => {
    const both = rng();
    return Array.from({ length: n }, (_, i) => ({
      from: i,
      mirrorX: both < 0.66,
      mirrorY: both > 0.33,
    }));
  },
  grid: (n, rng) => {
    const cols = Math.max(1, Math.round(Math.sqrt(n) + (rng() - 0.5)));
    const rows = Math.ceil(n / cols);
    return shuffled([...Array(n).keys()], rng).map((slot) => ({
      u: ((slot % cols) + 0.5) / cols,
      v: (Math.floor(slot / cols) + 0.5) / rows,
      fit: [0.75 / cols, 0.75 / rows],
    }));
  },
  diagonal: (n, rng) => {
    const down = rng() < 0.5;
    return shuffled([...Array(n).keys()], rng).map((slot) => {
      const t = (slot + 1) / (n + 1);
      return { u: t, v: down ? t : 1 - t, scale: 0.8 + rng() * 0.6 };
    });
  },
  hero: (n, rng) => {
    const lead = Math.floor(rng() * n);
    return Array.from({ length: n }, (_, i) =>
      i === lead
        ? { u: 0.35 + rng() * 0.3, v: 0.35 + rng() * 0.3, fit: [0.8, 0.8] }
        : { from: i, scale: 0.6 + rng() * 0.3 }
    );
  },
};

function varyLayout(doc, rng) {
  const { canvasW: W, canvasH: H } = doc;
  // Locked layers and full-page backdrops hold still.
  const units = unitsOf(doc.layers).filter(
    (u) => !u.some((l) => l.locked) && !covers(unionBox(u), doc)
  );
  if (!units.length) return doc;
  const names = Object.keys(LAYOUTS);
  const plan = LAYOUTS[names[Math.floor(rng() * names.length)]](
    units.length,
    rng
  );
  const boxes = units.map(unionBox);
  const centre = (b) => [(b.x + b.width / 2) / W, (b.y + b.height / 2) / H];
  const moved = new Map();
  units.forEach((unit, i) => {
    const p = plan[i];
    const box = boxes[i];
    const [cu, cv] = centre(box);
    let [u, v] = p.u == null ? centre(boxes[p.from]) : [p.u, p.v];
    if (p.mirrorX) u = 1 - u;
    if (p.mirrorY) v = 1 - v;
    u += p.jx ?? 0;
    v += p.jy ?? 0;
    const w = Math.max(1, box.width);
    const h = Math.max(1, box.height);
    let scale = p.fit
      ? Math.min((p.fit[0] * W) / w, (p.fit[1] * H) / h)
      : (p.scale ?? 1);
    // Keep the whole unit on the page.
    scale = Math.min(scale, (0.95 * W) / w, (0.95 * H) / h);
    const halfU = (w * scale) / W / 2;
    const halfV = (h * scale) / H / 2;
    u = Math.min(1 - halfU, Math.max(halfU, u));
    v = Math.min(1 - halfV, Math.max(halfV, v));
    for (const l of transformUnit(unit, {
      scale,
      rotate: p.rotate ?? 0,
      dx: (u - cu) * W,
      dy: (v - cv) * H,
    }))
      moved.set(l.id, l);
  });
  return { ...doc, layers: doc.layers.map((l) => moved.get(l.id) ?? l) };
}

// `mode`: "both" | "color" | "layout".
export function makeVariation(doc, seed, mode = "both") {
  const rng = createRng(seed);
  let next = doc;
  if (mode !== "layout") next = varyColors(next, rng);
  if (mode !== "color") next = varyLayout(next, rng);
  return next;
}
