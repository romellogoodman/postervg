import { useState } from "react";

const DRAG_TYPE = "application/x-postervg-layer";

// The stack, topmost first. Rows select single layers even inside a group, so
// this is where a group member or a mask gets edited on its own.
export function LayersPanel({
  layers,
  selectedIds,
  maskIds,
  onSelect,
  onToggle,
  onRename,
  onRemove,
  onMove,
  onReorder,
}) {
  // Row being hovered during a drag: { id, above }.
  const [target, setTarget] = useState(null);
  const over = (e, id) => {
    if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const above = e.clientY < r.top + r.height / 2;
    if (target?.id !== id || target.above !== above) setTarget({ id, above });
  };
  const drop = (e, id) => {
    const dragged = e.dataTransfer.getData(DRAG_TYPE);
    if (!dragged) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    onReorder(dragged, id, e.clientY < r.top + r.height / 2);
    setTarget(null);
  };
  const rowClass = (l) =>
    [
      "panel__item",
      selectedIds.has(l.id) && "panel__item--active",
      l.groupId && "panel__item--grouped",
      target?.id === l.id &&
        (target.above ? "panel__item--drop-above" : "panel__item--drop-below"),
    ]
      .filter(Boolean)
      .join(" ");
  const icon = (glyph, title, onClick, disabled = false, extra = "") => (
    <button
      className={`panel__icon${extra}`}
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {glyph}
    </button>
  );
  return (
    <aside className="editor__panel panel">
      <div className="panel__header">
        <div className="panel__label">Layers</div>
        <div className="panel__count">{layers.length}</div>
      </div>
      <ul className="panel__list" onDragEnd={() => setTarget(null)}>
        {layers.toReversed().map((l) => (
          <li
            key={l.id}
            className={rowClass(l)}
            onClick={(e) => onSelect(l.id, e.shiftKey)}
            onDragOver={(e) => over(e, l.id)}
            onDrop={(e) => drop(e, l.id)}
          >
            <span
              className="panel__grip"
              title="Drag to reorder"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_TYPE, l.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setDragImage(e.currentTarget.parentNode, 8, 8);
              }}
            >
              ⠿
            </span>
            {icon(l.visible ? "●" : "○", l.visible ? "Hide" : "Show", () =>
              onToggle(l.id, "visible")
            )}
            {icon(l.locked ? "■" : "□", l.locked ? "Unlock" : "Lock", () =>
              onToggle(l.id, "locked")
            )}
            <input
              className="panel__name"
              aria-label="Layer name"
              value={l.name}
              readOnly={l.locked}
              onChange={(e) => onRename(l.id, e.target.value)}
              onClick={(e) => e.stopPropagation()}
            />
            <span className="panel__type">
              {maskIds.has(l.id) ? "mask" : l.maskId ? "clipped" : l.type}
            </span>
            {icon("↑", "Bring forward", () => onMove(l.id, "up"))}
            {icon("↓", "Send back", () => onMove(l.id, "down"))}
            {icon(
              "×",
              "Delete",
              () => onRemove(l.id),
              l.locked,
              " panel__icon--danger"
            )}
          </li>
        ))}
        {!layers.length && (
          <li className="panel__empty">
            No layers yet. Drop an SVG or image, or draw a shape.
          </li>
        )}
      </ul>
    </aside>
  );
}
