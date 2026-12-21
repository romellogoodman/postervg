import { CANVAS_PRESETS, UNITS_PER_INCH } from "../constants.js";
import { maskIdsOf } from "./groups.js";
import { serializeGradientDef } from "./layers.js";
import { serializeLayerToSvg, serializeMaskedLayer } from "./svgIO.js";

const MM_PER_INCH = 25.4;
const MARK_MM = 6; // room around the bleed for crop marks

export const mmToUnits = (mm) => (mm * UNITS_PER_INCH) / MM_PER_INCH;

// Physical trim size in mm: exact for paper presets in either orientation,
// otherwise derived from the canvas scale.
export function trimSizeMm(w, h) {
  for (const p of CANVAS_PRESETS) {
    if (!p.mm) continue;
    if (p.w === w && p.h === h) return { w: p.mm[0], h: p.mm[1] };
    if (p.w === h && p.h === w) return { w: p.mm[1], h: p.mm[0] };
  }
  const mm = (u) => (u / UNITS_PER_INCH) * MM_PER_INCH;
  return { w: mm(w), h: mm(h) };
}

export function pageSizeMm(doc, marks = false) {
  const trim = trimSizeMm(doc.canvasW, doc.canvasH);
  const edge = 2 * ((doc.bleed ?? 0) + (marks ? MARK_MM : 0));
  return { w: trim.w + edge, h: trim.h + edge };
}

function cropMarks(w, h, bleed) {
  const near = bleed + mmToUnits(1);
  const far = bleed + mmToUnits(MARK_MM - 0.5);
  const d = [];
  for (const x of [0, w])
    d.push(`M${x} ${-near}V${-far}`, `M${x} ${h + near}V${h + far}`);
  for (const y of [0, h])
    d.push(`M${-near} ${y}H${-far}`, `M${w + near} ${y}H${w + far}`);
  return `<path d="${d.join("")}" fill="none" stroke="#000000" stroke-width="${mmToUnits(0.1).toFixed(3)}"/>`;
}

// The composition as one standalone SVG string. Every output (SVG file, PNG,
// print, variation thumbnails) goes through here. `fontCss` lands in a <style>;
// `width`/`height` override the root size.
export function buildSvg(
  doc,
  { fontCss = "", marks = false, width, height } = {}
) {
  const { layers, canvasW: w, canvasH: h, canvasBg } = doc;
  const bleed = mmToUnits(doc.bleed ?? 0);
  const masks = maskIdsOf(layers);
  const byId = new Map(layers.map((l) => [l.id, l]));
  const drawn = layers.filter((l) => l.visible && !masks.has(l.id));
  const body = drawn
    .map((l) => {
      const mask = l.maskId && byId.get(l.maskId);
      return mask ? serializeMaskedLayer(l, mask) : serializeLayerToSvg(l);
    })
    .join("\n");
  // CDATA because font URLs contain `&`, which XML reads as an entity.
  const defs =
    (fontCss ? `<style><![CDATA[${fontCss}]]></style>` : "") +
    drawn.map(serializeGradientDef).join("");
  const box = (edge) => `${-edge} ${-edge} ${w + 2 * edge} ${h + 2 * edge}`;
  const art = `<rect x="${-bleed}" y="${-bleed}" width="${w + 2 * bleed}" height="${h + 2 * bleed}" fill="${canvasBg}"/>\n${body}`;
  const edge = bleed + (marks ? mmToUnits(MARK_MM) : 0);
  const inner = marks
    ? `<svg x="${-bleed}" y="${-bleed}" width="${w + 2 * bleed}" height="${h + 2 * bleed}" viewBox="${box(bleed)}">\n${art}\n</svg>\n${cropMarks(w, h, bleed)}`
    : art;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box(edge)}" width="${width ?? w + 2 * edge}" height="${height ?? h + 2 * edge}">
${defs ? `<defs>${defs}</defs>\n` : ""}${inner}
</svg>`;
}

// A one-page document for the browser's print dialog, which keeps the artwork
// as vectors when saved as PDF.
export function buildPrintHtml(doc, { fontCss, marks, title }) {
  const page = pageSizeMm(doc, marks);
  const size = `${page.w.toFixed(3)}mm ${page.h.toFixed(3)}mm`;
  const svg = buildSvg(doc, { fontCss, marks }).replace(/^<\?xml.*\?>\n/, "");
  // Inlined in HTML, CDATA markers would be read as CSS.
  const markup = svg.replace("<![CDATA[", "").replace("]]>", "");
  const safeTitle = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>
@page { size: ${size}; margin: 0; }
html, body { margin: 0; padding: 0; }
body { height: ${(page.h - 0.1).toFixed(3)}mm; overflow: hidden; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
body > svg { display: block; width: ${page.w.toFixed(3)}mm; height: ${page.h.toFixed(3)}mm; }
</style></head><body>${markup}</body></html>`;
}
