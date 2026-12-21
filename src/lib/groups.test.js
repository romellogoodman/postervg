import { describe, expect, it } from "vitest";
import {
  applyMask,
  cloneLayers,
  expandToGroups,
  groupLayers,
  releaseMask,
  removeLayers,
  reorderLayers,
  repeatRing,
  transformUnit,
  ungroupLayers,
} from "./groups.js";

const box = (id, extra = {}) => ({
  id,
  type: "rect",
  name: id,
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  rotation: 0,
  ...extra,
});
const ids = (ls) => ls.map((l) => l.id).join("");
const stack = () => [box("a"), box("b"), box("c"), box("d")];

describe("groups", () => {
  it("gathers members at the topmost one and expands selections", () => {
    const g = groupLayers(stack(), new Set(["a", "c"]));
    expect(ids(g)).toBe("bacd");
    expect([...expandToGroups(g, ["a"])].sort()).toEqual(["a", "c"]);
    const u = ungroupLayers(g, new Set(["a", "c"]));
    expect(u.some((l) => l.groupId)).toBe(false);
  });
  it("skips locked layers", () => {
    const ls = [box("a", { locked: true }), box("b")];
    expect(groupLayers(ls, new Set(["a", "b"]))).toBe(ls);
    expect(ids(removeLayers(ls, new Set(["a", "b"])))).toBe("a");
  });
});

describe("masks", () => {
  const ls = [box("i", { type: "image" }), box("s"), box("x")];
  it("clips to the topmost shape and releases", () => {
    const m = applyMask(ls, new Set(["i", "s"]));
    expect(m.find((l) => l.id === "i").maskId).toBe("s");
    const r = releaseMask(m, new Set(["s"]));
    expect(r.some((l) => l.maskId || l.groupId)).toBe(false);
  });
  it("needs a shape above some content", () => {
    expect(applyMask(ls, new Set(["i"]))).toBe(ls);
  });
  it("drops the link when the mask is deleted", () => {
    const m = applyMask(ls, new Set(["i", "s"]));
    expect(removeLayers(m, new Set(["s"]))[0].maskId).toBeUndefined();
  });
  it("points copies at their own mask and group", () => {
    const m = applyMask(ls, new Set(["i", "s"]));
    const [i, s] = cloneLayers(m.filter((l) => l.id !== "x"));
    expect(i.maskId).toBe(s.id);
    expect(i.groupId).toBe(s.groupId);
    expect(i.groupId).not.toBe(m[0].groupId);
  });
});

describe("transformUnit", () => {
  it("scales about an origin and turns members with the unit", () => {
    const [a] = transformUnit([box("a")], { scale: 2, origin: { x: 0, y: 0 } });
    expect([a.x, a.y, a.width]).toEqual([0, 0, 20]);
    const [l, r] = transformUnit([box("a"), box("b", { x: 20 })], {
      rotate: 90,
    });
    expect(l.x).toBeCloseTo(10);
    expect(l.y).toBeCloseTo(-10);
    expect(r.y).toBeCloseTo(10);
    expect(r.rotation).toBe(90);
  });
});

describe("repeatRing", () => {
  it("places copies around a centre one radius to the left", () => {
    const [half] = repeatRing([box("a")], { count: 2, radius: 50 });
    expect(half.x).toBeCloseTo(-100);
    expect(half.y).toBeCloseTo(0);
  });
});

describe("reorderLayers", () => {
  it("moves layers above or below a target", () => {
    const ls = stack();
    expect(ids(reorderLayers(ls, new Set(["a"]), "c", true))).toBe("bcad");
    expect(ids(reorderLayers(ls, new Set(["c", "d"]), "a", false))).toBe(
      "cdab"
    );
    expect(reorderLayers(ls, new Set(["a"]), "a", true)).toBe(ls);
  });
});
