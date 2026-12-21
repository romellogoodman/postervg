import { BLEED_OPTIONS, CANVAS_PRESETS, GRID_PRESETS } from "../constants.js";
import { trimSizeMm } from "../lib/exportSvg.js";
import { NumField } from "./NumField.jsx";

const BLEED_LABELS = { 0: "NONE", 3.175: "1/8 IN" };

// Canvas size, background, bleed and grid. `onChange(patch, key)` edits the
// undoable document; the grid is a view setting and isn't undoable.
export function CanvasSection({ doc, onChange, gridSize, setGridSize }) {
  const { canvasW: w, canvasH: h, canvasBg, bleed } = doc;
  const matches = (p) =>
    (p.w === w && p.h === h) || (p.mm && p.w === h && p.h === w);
  const mm = trimSizeMm(w, h);
  return (
    <div className="sidebar__section">
      <div className="sidebar__label">Canvas</div>
      <label className="sidebar__field sidebar__field--wide">
        <span className="sidebar__field-label">SIZE</span>
        <select
          className="sidebar__select"
          value={CANVAS_PRESETS.find(matches)?.id ?? "custom"}
          onChange={(e) => {
            const p = CANVAS_PRESETS.find((x) => x.id === e.target.value);
            if (p) onChange({ canvasW: p.w, canvasH: p.h });
          }}
        >
          {CANVAS_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} · {p.w}×{p.h}
            </option>
          ))}
          <option value="custom">CUSTOM</option>
        </select>
      </label>
      <div className="sidebar__fields" style={{ marginTop: 6 }}>
        <NumField
          label="W"
          value={w}
          onChange={(v) => onChange({ canvasW: clampSide(v) }, "canvas-w")}
        />
        <NumField
          label="H"
          value={h}
          onChange={(v) => onChange({ canvasH: clampSide(v) }, "canvas-h")}
        />
      </div>
      <div className="sidebar__print-size">
        <span>
          Prints {Math.round(mm.w)}×{Math.round(mm.h)} mm
        </span>
        <button
          className="sidebar__text-btn"
          onClick={() => onChange({ canvasW: h, canvasH: w })}
          title="Swap width and height"
        >
          TURN
        </button>
      </div>
      <label
        className="sidebar__field sidebar__field--wide"
        style={{ marginTop: 6 }}
        title="Extra artwork past the trim edge, included in every export"
      >
        <span className="sidebar__field-label">BLEED</span>
        <select
          className="sidebar__select"
          value={bleed}
          onChange={(e) => onChange({ bleed: Number(e.target.value) })}
        >
          {BLEED_OPTIONS.map((b) => (
            <option key={b} value={b}>
              {BLEED_LABELS[b] ?? `${b} MM`}
            </option>
          ))}
        </select>
      </label>
      <label
        className="sidebar__slider-row sidebar__bg-row"
        title="Canvas background color"
      >
        <span className="sidebar__field-label">BG</span>
        <span className="sidebar__bg-swatch" style={{ background: canvasBg }} />
        <span className="sidebar__slider-value">{canvasBg.toUpperCase()}</span>
        <input
          type="color"
          value={canvasBg}
          onChange={(e) => onChange({ canvasBg: e.target.value }, "canvas-bg")}
        />
      </label>
      <label
        className="sidebar__field sidebar__field--wide"
        style={{ marginTop: 6 }}
      >
        <span className="sidebar__field-label">GRID</span>
        <select
          className="sidebar__select"
          value={gridSize}
          onChange={(e) => setGridSize(Number(e.target.value))}
        >
          {GRID_PRESETS.map((g) => (
            <option key={g} value={g}>
              {g === 0 ? "OFF" : `${g}PX`}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

const clampSide = (v) => Math.min(20000, Math.max(16, Math.round(v)));
