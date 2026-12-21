import {
  FONT_FAMILIES,
  FONT_FAMILY_BY_ID,
  TEXT_LINE_HEIGHT,
} from "../constants.js";
import { textPatch } from "../lib/text.js";
import { NumField } from "./NumField.jsx";

const ALIGNMENTS = [
  { id: "start", label: "L", title: "Align left" },
  { id: "middle", label: "C", title: "Align center" },
  { id: "end", label: "R", title: "Align right" },
];

// Typography controls, applied to every selected text layer. Edits go through
// `textPatch` so the bbox keeps tracking the content.
export function TextSection({ selected, edit }) {
  const update = (patch, key) =>
    edit((l) => (l.type === "text" ? textPatch(l, patch) : null), key);
  const lead = Math.round((selected.lineHeight ?? TEXT_LINE_HEIGHT) * 100);
  const bold = selected.fontWeight === "bold";
  const italic = (selected.fontStyle ?? "normal") === "italic";
  const btn = (active, extra = "") =>
    `sidebar__align-btn${extra}${active ? " sidebar__align-btn--active" : ""}`;
  return (
    <div className="sidebar__section">
      <div className="sidebar__label">Text</div>
      <textarea
        className="sidebar__textarea"
        aria-label="Text content"
        value={selected.text}
        rows={3}
        onChange={(e) => {
          // Wording is per layer; only the first selected text is shown.
          const text = e.target.value;
          edit(
            (l) => (l.id === selected.id ? textPatch(l, { text }) : null),
            "text"
          );
        }}
      />
      <label
        className="sidebar__field sidebar__field--wide"
        style={{ marginTop: 8 }}
      >
        <span className="sidebar__field-label">FONT</span>
        <select
          className="sidebar__select"
          value={selected.fontFamilyId ?? "inter"}
          onChange={(e) => {
            const preset = FONT_FAMILY_BY_ID[e.target.value];
            if (preset)
              update({ fontFamilyId: preset.id, fontFamily: preset.stack });
          }}
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <div className="sidebar__fields" style={{ marginTop: 6 }}>
        <NumField
          label="Size"
          value={Math.round(selected.fontSize)}
          onChange={(v) => update({ fontSize: Math.max(4, v) }, "font-size")}
        />
        <NumField
          label="Track"
          value={Math.round(selected.letterSpacing ?? 0)}
          onChange={(v) => update({ letterSpacing: v }, "tracking")}
        />
      </div>
      <div className="sidebar__slider-row">
        <span className="sidebar__field-label">Lead</span>
        <input
          className="sidebar__slider"
          type="range"
          min="80"
          max="200"
          value={lead}
          onChange={(e) =>
            update({ lineHeight: Number(e.target.value) / 100 }, "leading")
          }
        />
        <span className="sidebar__slider-value">{lead}</span>
      </div>
      <div className="sidebar__align-group" style={{ marginTop: 8 }}>
        {ALIGNMENTS.map((a) => (
          <button
            key={a.id}
            className={btn(selected.textAlign === a.id)}
            onClick={() => update({ textAlign: a.id })}
            title={a.title}
          >
            {a.label}
          </button>
        ))}
        <button
          className={btn(bold, " sidebar__align-btn--bold")}
          onClick={() => update({ fontWeight: bold ? "normal" : "bold" })}
          title="Toggle bold"
        >
          B
        </button>
        <button
          className={btn(italic, " sidebar__align-btn--italic")}
          onClick={() => update({ fontStyle: italic ? "normal" : "italic" })}
          title="Toggle italic"
        >
          I
        </button>
      </div>
    </div>
  );
}
