import { useEffect, useMemo, useRef, useState } from "react";
import { buildSvg } from "../lib/exportSvg.js";
import { embeddedFontCss } from "../lib/fonts.js";
import { makeVariation } from "../lib/variations.js";
import { NumField } from "./NumField.jsx";

const COUNT = 9;
const MODES = [
  { id: "both", label: "BOTH" },
  { id: "layout", label: "LAYOUT" },
  { id: "color", label: "COLOR" },
];

// Nine seeded takes on the current composition. Thumbnails are <img>s so their
// ids and styles can't touch the canvas.
export function VariationsDialog({ doc, seed, setSeed, onPick, onClose }) {
  const ref = useRef(null);
  const [mode, setMode] = useState("both");
  const [urls, setUrls] = useState([]);
  const options = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        seed: seed + i,
        doc: makeVariation(doc, seed + i, mode),
      })),
    [doc, seed, mode]
  );

  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    let live = true;
    let made = [];
    // A preview in a fallback font beats no preview, so font errors are fine
    // here; exports report them.
    embeddedFontCss(doc.layers)
      .catch(() => "")
      .then((fontCss) => {
        if (!live) return;
        made = options.map((o) =>
          URL.createObjectURL(
            new Blob([buildSvg({ ...o.doc, bleed: 0 }, { fontCss })], {
              type: "image/svg+xml",
            })
          )
        );
        setUrls(made);
      });
    return () => {
      live = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [options, doc.layers]);

  return (
    <dialog
      ref={ref}
      className="variations"
      aria-label="Variations"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="variations__bar">
        <div className="variations__title">Variations</div>
        <div className="sidebar__segmented-group">
          {MODES.map((m) => (
            <button
              key={m.id}
              className={`sidebar__segmented-btn variations__mode${mode === m.id ? " sidebar__segmented-btn--active" : ""}`}
              aria-pressed={mode === m.id}
              onClick={() => setMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <NumField
          label="Seed"
          value={seed}
          onChange={(v) => setSeed(Math.max(0, Math.round(v)))}
        />
        <button
          className="sidebar__button"
          onClick={() => setSeed(Math.max(0, seed - COUNT))}
        >
          PREV
        </button>
        <button
          className="sidebar__button"
          onClick={() => setSeed(seed + COUNT)}
        >
          NEXT
        </button>
        <button className="sidebar__button" onClick={onClose}>
          CLOSE
        </button>
      </div>
      <div className="variations__grid">
        {options.map((o, i) => (
          <button
            key={o.seed}
            className="variations__item"
            onClick={() => onPick(o.doc)}
            title={`Use seed ${o.seed}`}
          >
            {urls[i] && <img src={urls[i]} alt={`Seed ${o.seed}`} />}
            <span>{o.seed}</span>
          </button>
        ))}
      </div>
    </dialog>
  );
}
