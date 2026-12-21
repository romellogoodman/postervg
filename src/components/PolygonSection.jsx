import { NumField } from "./NumField.jsx";

export function PolygonSection({ selected, edit }) {
  const star = Math.round((selected.starRatio ?? 1) * 100);
  const update = (patch, key) =>
    edit((l) => (l.type === "polygon" ? patch : null), key);
  return (
    <div className="sidebar__section">
      <div className="sidebar__label">Polygon</div>
      <div className="sidebar__fields">
        <NumField
          label="Sides"
          value={selected.sides ?? 5}
          onChange={(v) =>
            update({ sides: Math.max(3, Math.min(24, Math.round(v))) }, "sides")
          }
        />
      </div>
      <div className="sidebar__slider-row">
        <span className="sidebar__field-label">Star</span>
        <input
          className="sidebar__slider"
          type="range"
          min="10"
          max="100"
          value={star}
          onChange={(e) =>
            update({ starRatio: Number(e.target.value) / 100 }, "star")
          }
        />
        <span className="sidebar__slider-value">{star}</span>
      </div>
    </div>
  );
}
