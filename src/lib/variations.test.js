import { describe, expect, it } from "vitest";
import { PALETTES } from "../constants.js";
import { groupLayers } from "./groups.js";
import { emptyDoc, normalizeLayers } from "./project.js";
import { contrast, makeVariation } from "./variations.js";

const doc = {
  ...emptyDoc(),
  layers: normalizeLayers([
    {
      id: "a",
      type: "rect",
      x: 10,
      y: 10,
      width: 200,
      height: 90,
      fill: "#cc4722",
    },
    {
      id: "b",
      type: "ellipse",
      x: 500,
      y: 300,
      width: 90,
      height: 90,
      fill: "#94dbff",
    },
    {
      id: "t",
      type: "text",
      x: 300,
      y: 600,
      width: 200,
      height: 50,
      fill: "#1b1b1b",
      text: "Hi",
    },
    {
      id: "k",
      type: "rect",
      x: 900,
      y: 700,
      width: 50,
      height: 50,
      fill: "#cc4722",
      locked: true,
    },
  ]),
};
const seeds = Array.from({ length: 60 }, (_, i) => i);

describe("makeVariation", () => {
  it("is reproducible and differs between seeds", () => {
    expect(makeVariation(doc, 7)).toEqual(makeVariation(doc, 7));
    const all = new Set(
      seeds.map((s) => JSON.stringify(makeVariation(doc, s)))
    );
    expect(all.size).toBeGreaterThan(55);
  });
  it("leaves locked layers alone and keeps the rest on the page", () => {
    for (const s of seeds) {
      const v = makeVariation(doc, s);
      expect(v.layers[3]).toBe(doc.layers[3]);
      for (const l of v.layers) {
        expect(l.x).toBeGreaterThan(-1);
        expect(l.x + l.width).toBeLessThan(doc.canvasW + 1);
      }
    }
  });
  it("only touches what the mode names, and keeps text legible", () => {
    for (const s of seeds) {
      const layout = makeVariation(doc, s, "layout");
      expect(layout.canvasBg).toBe(doc.canvasBg);
      expect(layout.layers.map((l) => l.fill)).toEqual(
        doc.layers.map((l) => l.fill)
      );
      const color = makeVariation(doc, s, "color");
      expect(color.layers.map((l) => l.x)).toEqual(doc.layers.map((l) => l.x));
      expect(PALETTES[color.paletteIndex].colors).toContain(
        color.layers[2].fill
      );
      expect(contrast(color.layers[2].fill, color.canvasBg)).toBeGreaterThan(2);
    }
  });
  it("moves a group as one", () => {
    const grouped = {
      ...doc,
      layers: groupLayers(doc.layers, new Set(["a", "b"])),
    };
    const gap = (d) => {
      const [a, b] = ["a", "b"].map((id) => d.layers.find((l) => l.id === id));
      return (
        Math.hypot(
          a.x + a.width / 2 - b.x - b.width / 2,
          a.y + a.height / 2 - b.y - b.height / 2
        ) / a.width
      );
    };
    for (const s of seeds)
      expect(gap(makeVariation(grouped, s, "layout"))).toBeCloseTo(
        gap(grouped)
      );
  });
});
