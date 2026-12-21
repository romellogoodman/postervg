import { describe, expect, it } from "vitest";
import {
  emptyDoc,
  normalizeLayer,
  normalizeLayers,
  normalizeProject,
  parseProject,
  serializeProject,
} from "./project.js";

const rect = { id: "l1", type: "rect", x: 1, y: 2, width: 3, height: 4 };

describe("project files", () => {
  it("round-trips a document", () => {
    const doc = {
      ...emptyDoc(),
      canvasW: 1240,
      bleed: 3,
      paletteIndex: 2,
      layers: normalizeLayers([
        { ...rect, fill: "#ff0000", groupId: "g1" },
        { ...rect, id: "l2", type: "text", text: "Hi <b>", fontWeight: "bold" },
        { ...rect, id: "l3", type: "line", stroke: "#000000", flip: true },
      ]),
    };
    const back = parseProject(serializeProject(doc, 16));
    expect(back.doc).toEqual(doc);
    expect(back.gridSize).toBe(16);
    expect(back.skipped).toBe(0);
  });
  it("explains files it can't open", () => {
    expect(() => parseProject("nope")).toThrow("valid JSON");
    expect(() => parseProject('{"layers":[]}')).toThrow("Postervg project");
    expect(() =>
      parseProject('{"app":"postervg","version":9,"layers":[]}')
    ).toThrow("newer version");
  });
  it("loads drafts saved before bleed, flip and groups existed", () => {
    const { doc } = normalizeProject({
      layers: [{ ...rect, type: "line", x: 100, width: -80, height: 40 }],
      canvasW: 800,
    });
    expect(doc.bleed).toBe(0);
    expect(doc.canvasW).toBe(800);
    expect(doc.layers[0]).toMatchObject({ x: 20, y: 2, width: 80, flip: true });
  });
});

describe("normalizeLayer", () => {
  it("rejects unknown types and unsafe pictures", () => {
    expect(normalizeLayer({ type: "script" })).toBeNull();
    expect(
      normalizeLayer({ ...rect, type: "image", src: "https://x.com/a.png" })
    ).toBeNull();
    expect(
      normalizeLayer({
        ...rect,
        type: "image",
        src: 'data:image/png;base64,AA"/><script>',
      })
    ).toBeNull();
  });
  it("replaces values that could break out of markup", () => {
    const bad = '"/><img src=x onerror=alert(1)>';
    const l = normalizeLayer({
      ...rect,
      id: bad,
      x: bad,
      fill: bad,
      fillGradient: { from: bad },
      strokeDash: bad,
    });
    expect(JSON.stringify({ ...l, name: "" })).not.toContain("onerror");
    expect(
      normalizeLayer({ ...rect, type: "svg", viewBox: `0 0 1 1${bad}` })
    ).toBeNull();
    const svg = normalizeLayer({
      ...rect,
      type: "svg",
      viewBox: "0 0 1 1",
      svgContent: '<g onclick="x()"/>',
      rootAttrs: { [bad]: "1", onload: "x()", fill: "red" },
    });
    expect(svg.rootAttrs).toEqual({ fill: "red" });
    expect(svg.svgContent).not.toContain("onclick");
  });
});

describe("normalizeLayers", () => {
  it("fixes duplicate ids and dangling masks", () => {
    const ls = normalizeLayers([
      { ...rect, maskId: "gone" },
      rect,
      { ...rect, id: "l5", maskId: "l1" },
    ]);
    expect(new Set(ls.map((l) => l.id)).size).toBe(3);
    expect(ls[0].maskId).toBeUndefined();
    expect(ls[2].maskId).toBe("l1");
  });
});
