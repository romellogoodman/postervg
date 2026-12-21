import { useRef } from "react";
import { PNG_SCALES } from "../constants.js";

// Place, save and open, then the export options. The export buttons are
// pinned below in ExportFooter.
export function FileSection({
  onPlace,
  onSave,
  onOpen,
  onClear,
  scale,
  setScale,
  marks,
  setMarks,
}) {
  const placeRef = useRef(null);
  const openRef = useRef(null);
  const pick = (handler) => (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (files.length) handler(files);
  };
  return (
    <>
      <div className="sidebar__section">
        <div className="sidebar__label">Project</div>
        <button
          className="sidebar__button"
          onClick={() => placeRef.current.click()}
        >
          PLACE IMAGE OR SVG
        </button>
        <div className="sidebar__file-row">
          <button className="sidebar__button" onClick={onSave} title="⌘S">
            SAVE
          </button>
          <button
            className="sidebar__button"
            onClick={() => openRef.current.click()}
          >
            OPEN
          </button>
        </div>
        <button className="sidebar__button" onClick={onClear}>
          CLEAR
        </button>
        <input
          ref={placeRef}
          type="file"
          hidden
          multiple
          data-testid="place-input"
          accept=".svg,image/png,image/jpeg,image/webp,image/gif,image/avif"
          onChange={pick(onPlace)}
        />
        <input
          ref={openRef}
          type="file"
          hidden
          data-testid="open-input"
          accept=".json,application/json"
          onChange={pick((files) => onOpen(files[0]))}
        />
      </div>
      <div className="sidebar__section">
        <div className="sidebar__label">Export</div>
        <div className="sidebar__segmented sidebar__export-option">
          <span className="sidebar__field-label">PNG SCALE</span>
          <div className="sidebar__segmented-group">
            {PNG_SCALES.map((s) => (
              <button
                key={s}
                className={`sidebar__segmented-btn${scale === s ? " sidebar__segmented-btn--active" : ""}`}
                aria-pressed={scale === s}
                onClick={() => setScale(s)}
              >
                {s}×
              </button>
            ))}
          </div>
        </div>
        <label className="sidebar__toggle">
          <input
            type="checkbox"
            checked={marks}
            onChange={(e) => setMarks(e.target.checked)}
          />
          <span>Crop marks when printing</span>
        </label>
      </div>
    </>
  );
}

export function ExportFooter({ busy, onSvg, onPng, onPrint }) {
  return (
    <div className="sidebar__footer">
      <button
        className="sidebar__button sidebar__button--primary"
        onClick={onSvg}
      >
        EXPORT SVG
      </button>
      <button className="sidebar__button" disabled={busy} onClick={onPng}>
        EXPORT PNG
      </button>
      <button
        className="sidebar__button"
        disabled={busy}
        onClick={onPrint}
        title="Opens the print dialog at the exact page size. Choose “Save as PDF” there for a vector PDF."
      >
        PRINT / SAVE PDF
      </button>
    </div>
  );
}
