import { fontPresetForLayer } from "./text.js";

// Fonts used by the text in a composition: Google CSS URL → weights + glyphs.
function fontsUsed(layers) {
  const used = new Map();
  for (const l of layers) {
    if (l.type !== "text") continue;
    const url = fontPresetForLayer(l)?.google;
    if (!url) continue;
    if (!used.has(url)) used.set(url, { weights: new Set(), chars: new Set() });
    const u = used.get(url);
    u.weights.add(l.fontWeight === "bold" ? "700" : "400");
    for (const c of String(l.text ?? "")) u.chars.add(c.codePointAt(0));
  }
  return used;
}

export const fontImports = (layers) =>
  [...fontsUsed(layers).keys()].map((u) => `@import url('${u}');`).join("");

export function rangeCovers(range, chars) {
  if (!range) return true;
  return range.split(",").some((part) => {
    const m = part.trim().match(/^U\+([0-9a-f?]+)(?:-([0-9a-f]+))?$/i);
    if (!m) return true;
    const lo = parseInt(m[1].replaceAll("?", "0"), 16);
    const hi = parseInt(m[2] ?? m[1].replaceAll("?", "F"), 16);
    return [...chars].some((c) => c >= lo && c <= hi);
  });
}

const responses = new Map();
function cached(url, read) {
  if (!responses.has(url)) {
    const p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      return read(r);
    });
    p.catch(() => responses.delete(url));
    responses.set(url, p);
  }
  return responses.get(url);
}

const toDataUrl = async (r) => {
  const bytes = new Uint8Array(await r.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:font/woff2;base64,${btoa(bin)}`;
};

// @font-face rules with the font files inlined. An SVG drawn as an image can't
// load anything external, so raster and print output need this. Only the
// weights and character ranges in use are fetched. Rejects if any file fails.
export async function embeddedFontCss(layers) {
  const faces = [];
  for (const [url, { weights, chars }] of fontsUsed(layers)) {
    const css = await cached(url, (r) => r.text());
    for (const face of css.match(/@font-face\s*{[^}]*}/g) ?? []) {
      const weight = face.match(/font-weight:\s*([^;]+)/)?.[1].trim();
      const range = face.match(/unicode-range:\s*([^;}]+)/)?.[1];
      if (!weights.has(weight) || !rangeCovers(range, chars)) continue;
      const src = face.match(/url\(([^)]+)\)/)?.[1].replace(/["']/g, "");
      if (src) faces.push(face.replace(src, await cached(src, toDataUrl)));
    }
  }
  return faces.join("\n");
}
