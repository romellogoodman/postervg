import DOMPurify from "dompurify";

import { TEXT_LINE_HEIGHT } from "../constants.js";

// Sanitise a fragment of SVG markup with DOMPurify's SVG profile. Strips
// event handlers (onload/onerror/onbegin), <script>, javascript: URLs and
// other active content while keeping presentational SVG elements/attributes.
export function sanitizeSvgMarkup(markup) {
  return DOMPurify.sanitize(String(markup ?? ""), {
    USE_PROFILES: { svg: true, svgFilters: true },
  });
}

// The same for the inside of an <svg>. It has to be cleaned within one, or its
// shapes parse as unknown HTML elements and are thrown away.
export function sanitizeSvgFragment(markup) {
  const tpl = document.createElement("template");
  tpl.innerHTML = sanitizeSvgMarkup(`<svg>${markup ?? ""}</svg>`);
  return tpl.content.querySelector("svg")?.innerHTML ?? "";
}

// Drop event-handler ("on*") and other unsafe entries from a root-attribute
// map round-tripped from imported/pasted SVG or restored drafts, along with
// the placement attributes the editor writes itself.
const PLACEMENT_ATTRS = new Set([
  "x",
  "y",
  "width",
  "height",
  "viewbox",
  "xmlns",
  "xmlns:xlink",
  "preserveaspectratio",
]);

export function sanitizeRootAttrs(attrs) {
  const safe = {};
  for (const [k, v] of Object.entries(attrs || {})) {
    const name = k.toLowerCase();
    if (name.startsWith("on") || PLACEMENT_ATTRS.has(name)) continue;
    const value = String(v);
    if (/^\s*(javascript|data):/i.test(value)) continue;
    safe[k] = v;
  }
  return safe;
}

// Re-sanitise an `svg`-type layer whose markup may originate from an
// untrusted source (clipboard JSON, a restored localStorage draft). Other
// layer types carry no raw markup and pass through unchanged.
export function sanitizeImportedLayer(layer) {
  if (!layer || layer.type !== "svg") return layer;
  return {
    ...layer,
    svgContent: sanitizeSvgFragment(layer.svgContent),
    rootAttrs: sanitizeRootAttrs(layer.rootAttrs),
  };
}
import { bboxCenter, lineEnds, polygonPoints } from "./geometry.js";
import {
  fillPaintValue,
  layerBlend,
  layerCap,
  layerDashArray,
  layerJoin,
  layerOpacity,
} from "./layers.js";
import { scopedLayer } from "./svgScope.js";
import { textAnchorX } from "./text.js";

// Parse a user-supplied SVG file (or clipboard string) into the minimal
// descriptor needed to place it as an `svg`-type layer.
export function parseSvgFile(text) {
  // Sanitise before parsing so event handlers / <script> / javascript: URLs
  // never reach the descriptor we persist and inject back into the DOM.
  const clean = sanitizeSvgMarkup(text);
  const doc = new DOMParser().parseFromString(clean, "image/svg+xml");
  const root = doc.querySelector("svg");
  if (!root) return null;
  const vb = root.getAttribute("viewBox");
  let [vx, vy, vw, vh] = [0, 0, 0, 0];
  if (vb) {
    const parts = vb
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4) [vx, vy, vw, vh] = parts;
  }
  const attrW = parseFloat(root.getAttribute("width")) || vw || 200;
  const attrH = parseFloat(root.getAttribute("height")) || vh || 200;
  if (!vw || !vh) {
    vw = attrW;
    vh = attrH;
  }
  // Preserve root-level presentation attributes (fill, stroke, class, style,
  // etc.) so paths that rely on inherited styling from the root render
  // correctly.
  const rootAttrs = {};
  for (const a of root.attributes) {
    rootAttrs[a.name] = a.value;
  }
  return {
    viewBox: `${vx} ${vy} ${vw} ${vh}`,
    innerHtml: root.innerHTML,
    rootAttrs: sanitizeRootAttrs(rootAttrs),
    naturalW: attrW,
    naturalH: attrH,
  };
}

export function serializeAttrs(attrs) {
  return Object.entries(attrs || {})
    .map(
      ([k, v]) =>
        `${k}="${String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")}"`
    )
    .join(" ");
}

// Serialise one layer as a string of SVG markup. Emits common style attrs
// (opacity, mix-blend-mode, stroke dash/cap/join) only when they differ
// from SVG defaults, to keep the exported file tidy.
export function serializeLayerToSvg(l) {
  if (!l.visible) return "";
  const { cx, cy } = bboxCenter(l);
  const rot = l.rotation
    ? ` transform="rotate(${l.rotation} ${cx} ${cy})"`
    : "";
  const opacity = layerOpacity(l);
  const blend = layerBlend(l);
  const opacityPart = opacity < 1 ? ` opacity="${opacity}"` : "";
  const stylePart = blend ? ` style="mix-blend-mode:${blend}"` : "";
  const dash = layerDashArray(l);
  const cap = layerCap(l);
  const join = layerJoin(l);
  const dashPart = dash ? ` stroke-dasharray="${dash}"` : "";
  const capPart = cap !== "butt" ? ` stroke-linecap="${cap}"` : "";
  const joinPart = join !== "miter" ? ` stroke-linejoin="${join}"` : "";
  const strokeExtras = `${dashPart}${capPart}${joinPart}`;
  const fillAttr = fillPaintValue(l);
  if (l.type === "rect") {
    return `<rect x="${l.x}" y="${l.y}" width="${l.width}" height="${l.height}" fill="${fillAttr}"${l.strokeWidth ? ` stroke="${l.stroke}" stroke-width="${l.strokeWidth}"${strokeExtras}` : ""}${opacityPart}${stylePart}${rot}/>`;
  }
  if (l.type === "ellipse") {
    const rx = l.width / 2;
    const ry = l.height / 2;
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fillAttr}"${l.strokeWidth ? ` stroke="${l.stroke}" stroke-width="${l.strokeWidth}"${strokeExtras}` : ""}${opacityPart}${stylePart}${rot}/>`;
  }
  if (l.type === "line") {
    const e = lineEnds(l);
    return `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="${l.stroke}" stroke-width="${l.strokeWidth}"${strokeExtras}${opacityPart}${stylePart}${rot}/>`;
  }
  if (l.type === "polygon") {
    return `<polygon points="${polygonPoints(l)}" fill="${fillAttr}"${l.strokeWidth ? ` stroke="${l.stroke}" stroke-width="${l.strokeWidth}"${strokeExtras}` : ""}${opacityPart}${stylePart}${rot}/>`;
  }
  if (l.type === "svg") {
    const { content, attrs } = scopedLayer(l);
    const extra = " " + serializeAttrs(attrs);
    // Opacity + blend go on the wrapping <g> so they apply to the whole
    // imported subtree.
    return `<g${opacityPart}${stylePart}${rot}><svg x="${l.x}" y="${l.y}" width="${l.width}" height="${l.height}" viewBox="${l.viewBox}" preserveAspectRatio="xMidYMid meet"${extra}>${content}</svg></g>`;
  }
  if (l.type === "image") {
    return `<image href="${l.src}" x="${l.x}" y="${l.y}" width="${l.width}" height="${l.height}" preserveAspectRatio="xMidYMid slice"${opacityPart}${stylePart}${rot}/>`;
  }
  if (l.type === "text") {
    const escape = (s) =>
      String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const tx = textAnchorX(l);
    const lines = String(l.text ?? "").split("\n");
    const lineHeight = l.lineHeight ?? TEXT_LINE_HEIGHT;
    const tspans = lines
      .map(
        (line, i) =>
          `<tspan x="${tx}"${i > 0 ? ` dy="${lineHeight}em"` : ""}>${escape(line.length ? line : " ")}</tspan>`
      )
      .join("");
    const strokePart = l.strokeWidth
      ? ` stroke="${l.stroke}" stroke-width="${l.strokeWidth}"${strokeExtras}`
      : "";
    const styleParts = [];
    if ((l.fontStyle ?? "normal") !== "normal")
      styleParts.push(` font-style="${l.fontStyle}"`);
    if ((l.letterSpacing ?? 0) !== 0)
      styleParts.push(` letter-spacing="${l.letterSpacing}"`);
    const extras = styleParts.join("");
    return `<text x="${tx}" y="${l.y}" font-size="${l.fontSize}" font-family="${escape(l.fontFamily)}" font-weight="${l.fontWeight}"${extras} text-anchor="${l.textAlign}" dominant-baseline="hanging" fill="${fillAttr}"${strokePart}${opacityPart}${stylePart}${rot}>${tspans}</text>`;
  }
  return "";
}

export const clipId = (layer) => `clip-${layer.id}`;

// <clipPath> holding just the outline of `mask`, for clipping `layer`.
export function clipPathMarkup(layer, mask) {
  const outline = serializeLayerToSvg({
    ...mask,
    visible: true,
    opacity: 1,
    blendMode: "normal",
    fill: "#000000",
    fillGradient: null,
    strokeWidth: 0,
  });
  return `<clipPath id="${clipId(layer)}">${outline}</clipPath>`;
}

// The clip goes on a wrapper so the layer's own rotation doesn't turn it, and
// the blend mode moves up with it because a clipped group blends as a whole.
export function serializeMaskedLayer(l, mask) {
  const blend = layerBlend(l);
  const style = blend ? ` style="mix-blend-mode:${blend}"` : "";
  return `${clipPathMarkup(l, mask)}<g clip-path="url(#${clipId(l)})"${style}>${serializeLayerToSvg({ ...l, blendMode: "normal" })}</g>`;
}
