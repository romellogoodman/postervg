import { describe, expect, it } from "vitest";
import { buildPrintHtml, buildSvg, pageSizeMm } from "./exportSvg.js";
import { fontImports, rangeCovers } from "./fonts.js";
import { applyMask } from "./groups.js";
import { emptyDoc, normalizeLayers } from "./project.js";

const parse = (s) => new DOMParser().parseFromString(s, "image/svg+xml");
const imported = (id, fill) => ({
  id,
  type: "svg",
  width: 10,
  height: 10,
  viewBox: "0 0 10 10",
  svgContent: `<style>.st0{fill:${fill}}</style><path id="a" class="st0"/>`,
});

describe("buildSvg", () => {
  it("keeps two imports with the same class and id apart", () => {
    const doc = {
      ...emptyDoc(),
      layers: normalizeLayers([imported("r", "red"), imported("b", "blue")]),
    };
    const svg = buildSvg(doc);
    expect(parse(svg).querySelector("parsererror")).toBeNull();
    expect(svg).toContain(".r-st0{fill:red}");
    expect(svg).toContain(".b-st0{fill:blue}");
    expect(svg).toContain('id="r-a"');
    expect(svg).toContain('id="b-a"');
  });
  it("draws a mask only as a clip", () => {
    const layers = applyMask(
      normalizeLayers([
        {
          id: "i",
          type: "image",
          width: 9,
          height: 9,
          src: "data:image/png;base64,AAAA",
        },
        { id: "e", type: "ellipse", width: 5, height: 5, fill: "#123456" },
      ]),
      new Set(["i", "e"])
    );
    const out = parse(buildSvg({ ...emptyDoc(), layers }));
    expect(out.querySelectorAll("ellipse")).toHaveLength(1);
    expect(out.querySelector("clipPath > ellipse")).not.toBeNull();
    expect(out.querySelector("g[clip-path] > image")).not.toBeNull();
  });
});

describe("page size", () => {
  const a4 = { ...emptyDoc(), canvasW: 1754, canvasH: 1240, bleed: 3 };
  it("is exact for paper presets, turned or not, plus bleed and marks", () => {
    expect(pageSizeMm(a4)).toEqual({ w: 303, h: 216 });
    expect(pageSizeMm(a4, true)).toEqual({ w: 315, h: 228 });
  });
  it("sets the print page", () => {
    const html = buildPrintHtml(a4, {
      fontCss: "",
      marks: false,
      title: "a<b",
    });
    expect(html).toContain("@page { size: 303.000mm 216.000mm; margin: 0; }");
    expect(html).toContain("<title>a&lt;b</title>");
  });
});

describe("fonts", () => {
  it("imports every family in use, Inter included", () => {
    const text = (fontFamilyId) => ({ type: "text", text: "a", fontFamilyId });
    const css = fontImports([text("inter"), text("inter"), text("playfair")]);
    expect(css.match(/@import/g)).toHaveLength(2);
    expect(css).toContain("family=Inter");
  });
  it("matches unicode ranges against the characters used", () => {
    const chars = new Set([0x41]);
    expect(rangeCovers("U+0000-00FF, U+0131", chars)).toBe(true);
    expect(rangeCovers("U+0400-045F", chars)).toBe(false);
    expect(rangeCovers("U+4?", chars)).toBe(true);
  });
});
