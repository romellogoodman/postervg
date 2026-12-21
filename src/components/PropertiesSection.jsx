import { BLEND_OPTIONS } from "../constants.js";
import { layerOpacity } from "../lib/layers.js";
import { unionBox } from "../lib/groups.js";
import { sizePatch } from "../lib/text.js";
import { NumField } from "./NumField.jsx";

// Position, size, rotation, opacity and blend. Edits reach every unlocked
// layer in the selection: X/Y move it as a block, the rest set each layer.
export function PropertiesSection({ selected, editable, edit }) {
  const { x, y } = unionBox(editable.length ? editable : [selected]);
  const opacity = Math.round(layerOpacity(selected) * 100);
  return (
    <div className="sidebar__section">
      <div className="sidebar__label">Properties</div>
      <div className="sidebar__fields">
        <NumField
          label="X"
          value={Math.round(x)}
          onChange={(v) => edit((l) => ({ x: l.x + v - x }), "x")}
        />
        <NumField
          label="Y"
          value={Math.round(y)}
          onChange={(v) => edit((l) => ({ y: l.y + v - y }), "y")}
        />
        <NumField
          label="W"
          value={Math.round(selected.width)}
          onChange={(v) => edit((l) => sizePatch(l, "width", v), "width")}
        />
        <NumField
          label="H"
          value={Math.round(selected.height)}
          onChange={(v) => edit((l) => sizePatch(l, "height", v), "height")}
        />
        <NumField
          label="Rot"
          value={Math.round(selected.rotation || 0)}
          onChange={(v) => edit({ rotation: v }, "rotation")}
        />
      </div>
      <div className="sidebar__slider-row">
        <span className="sidebar__field-label">Opacity</span>
        <input
          className="sidebar__slider"
          type="range"
          min="0"
          max="100"
          value={opacity}
          onChange={(e) =>
            edit({ opacity: Number(e.target.value) / 100 }, "opacity")
          }
        />
        <span className="sidebar__slider-value">{opacity}</span>
      </div>
      <label className="sidebar__field sidebar__field--wide">
        <span className="sidebar__field-label">Blend</span>
        <select
          className="sidebar__select"
          value={selected.blendMode ?? "normal"}
          onChange={(e) => edit({ blendMode: e.target.value })}
        >
          {BLEND_OPTIONS.map((b) => (
            <option key={b} value={b}>
              {b.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
