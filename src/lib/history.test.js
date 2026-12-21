import { describe, expect, it } from "vitest";
import { createHistory } from "./history.js";

describe("createHistory", () => {
  it("collapses a burst with one key into one step", () => {
    const h = createHistory();
    for (let i = 0; i < 20; i++) h.record(i, "opacity", i * 50);
    expect(h.undo(20)).toBe(0);
    expect(h.undo(0)).toBeNull();
    expect(h.redo(0)).toBe(20);
  });
  it("splits on a new key, a pause, or a broken burst", () => {
    const h = createHistory();
    h.record("a", "x", 0);
    h.record("b", "y", 10);
    h.record("c", "y", 5000);
    h.breakBurst();
    h.record("d", "y", 5010);
    expect(["e", "d", "c", "b"].map((s) => h.undo(s))).toEqual([
      "d",
      "c",
      "b",
      "a",
    ]);
  });
  it("keeps a burst open while the pointer is held", () => {
    const h = createHistory();
    h.record("a", "x", 0, true);
    h.record("b", "x", 9000, true);
    expect(h.undo("c")).toBe("a");
  });
  it("never merges unkeyed edits", () => {
    const h = createHistory();
    h.record("a", null, 0);
    h.record("b", null, 1);
    expect(h.undo("c")).toBe("b");
  });
});
