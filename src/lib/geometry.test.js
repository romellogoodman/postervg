import { describe, expect, it } from "vitest";

import {
  constrainPoint,
  lineEnds,
  lineFromPoints,
  polygonPoints,
  resizeBox,
  snapAxis,
} from "./geometry.js";

describe("snapAxis", () => {
  it("snaps to a candidate within the threshold", () => {
    const r = snapAxis(98, 0, [100], 6);
    expect(r.guide).toBe(100);
    expect(r.delta).toBe(2);
  });

  it("returns no snap when every candidate is outside the threshold", () => {
    const r = snapAxis(0, 0, [100], 6);
    expect(r.guide).toBeNull();
    expect(r.delta).toBe(0);
  });

  it("matches the center edge of the box", () => {
    // box left=90, width=20 -> center=100 aligns to candidate 100
    const r = snapAxis(90, 20, [100], 6);
    expect(r.guide).toBe(100);
    expect(r.delta).toBe(0);
  });

  it("picks the nearest candidate", () => {
    const r = snapAxis(100, 0, [104, 101], 6);
    expect(r.guide).toBe(101);
  });
});

describe("polygonPoints", () => {
  it("produces one point per side for a regular polygon", () => {
    const pts = polygonPoints({
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      sides: 5,
    });
    expect(pts.split(" ")).toHaveLength(5);
  });

  it("doubles the vertex count for a star (starRatio < 1)", () => {
    const pts = polygonPoints({
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      sides: 5,
      starRatio: 0.5,
    });
    expect(pts.split(" ")).toHaveLength(10);
  });

  it("places the first vertex at the top center", () => {
    const pts = polygonPoints({
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      sides: 4,
    });
    const [x, y] = pts.split(" ")[0].split(",").map(Number);
    expect(x).toBeCloseTo(50, 1);
    expect(y).toBeCloseTo(0, 1);
  });

  it("clamps sides to a minimum of 3", () => {
    const pts = polygonPoints({ x: 0, y: 0, width: 10, height: 10, sides: 1 });
    expect(pts.split(" ")).toHaveLength(3);
  });
});

describe("lines", () => {
  it("keep a positive box whichever way they're drawn", () => {
    const l = lineFromPoints({ x: 80, y: 10 }, { x: 20, y: 50 });
    expect(l).toEqual({ x: 20, y: 10, width: 60, height: 40, flip: true });
    expect(lineEnds(l)).toEqual({ x1: 20, y1: 50, x2: 80, y2: 10 });
    const back = lineFromPoints({ x: 80, y: 50 }, { x: 20, y: 10 });
    expect(back.flip).toBe(false);
  });
});

describe("constraints", () => {
  it("squares boxes and snaps lines to 45°", () => {
    const o = { x: 0, y: 0 };
    expect(constrainPoint("rect", o, { x: -30, y: 10 })).toEqual({
      x: -30,
      y: 30,
    });
    expect(constrainPoint("line", o, { x: 50, y: 4 }).y).toBeCloseTo(0);
  });
  it("keeps proportions and the opposite corner when resizing", () => {
    const b = { x: 10, y: 10, width: 100, height: 50 };
    expect(resizeBox(b, "nw", -90, 0, true)).toEqual({
      x: -90,
      y: -40,
      width: 200,
      height: 100,
    });
    expect(resizeBox(b, "e", 60, 0, true)).toEqual({
      x: 10,
      y: 22.5,
      width: 50,
      height: 25,
    });
    expect(resizeBox(b, "e", 60, 0, false).height).toBe(50);
  });
});
