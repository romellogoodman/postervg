import { bboxCenter } from "../lib/geometry.js";
import { unionBox } from "../lib/groups.js";

// Single-layer selection overlay: union bbox outline + 8 resize handles and
// a rotate handle on a tether line. The whole overlay rotates with the
// layer so the handles stay on the visible corners. `unit` is canvas units per
// screen-ish pixel, so handles keep their size on big canvases and when zoomed.
// Locked layers get the outline only.
export function SelectionOverlay({ layer, unit, onHandle, onRotate }) {
  const { cx, cy } = bboxCenter(layer);
  const handles = [
    { id: "nw", x: layer.x, y: layer.y, cursor: "nwse-resize" },
    { id: "n", x: cx, y: layer.y, cursor: "ns-resize" },
    { id: "ne", x: layer.x + layer.width, y: layer.y, cursor: "nesw-resize" },
    { id: "e", x: layer.x + layer.width, y: cy, cursor: "ew-resize" },
    {
      id: "se",
      x: layer.x + layer.width,
      y: layer.y + layer.height,
      cursor: "nwse-resize",
    },
    { id: "s", x: cx, y: layer.y + layer.height, cursor: "ns-resize" },
    { id: "sw", x: layer.x, y: layer.y + layer.height, cursor: "nesw-resize" },
    { id: "w", x: layer.x, y: cy, cursor: "ew-resize" },
  ];
  const rotateHandle = { x: cx, y: layer.y - 30 * unit };
  const transform = layer.rotation
    ? `rotate(${layer.rotation} ${cx} ${cy})`
    : undefined;
  const HS = 7 * unit; // handle size
  return (
    <g transform={transform} className="overlay" pointerEvents="none">
      <rect
        x={layer.x}
        y={layer.y}
        width={layer.width}
        height={layer.height}
        fill="none"
        stroke="#1b1b1b"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      {!layer.locked && (
        <>
          <line
            x1={cx}
            y1={layer.y}
            x2={rotateHandle.x}
            y2={rotateHandle.y}
            stroke="#1b1b1b"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <circle
            cx={rotateHandle.x}
            cy={rotateHandle.y}
            r={6 * unit}
            fill="#ffffff"
            stroke="#1b1b1b"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
            pointerEvents="auto"
            style={{ cursor: "grab" }}
            onPointerDown={onRotate}
          />
          {handles.map((h) => (
            <rect
              key={h.id}
              x={h.x - HS / 2}
              y={h.y - HS / 2}
              width={HS}
              height={HS}
              fill="#ffffff"
              stroke="#1b1b1b"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              pointerEvents="auto"
              style={{ cursor: h.cursor }}
              onPointerDown={onHandle(h.id)}
            />
          ))}
        </>
      )}
    </g>
  );
}

// Shown when multiple layers are selected: a union outline whose corners scale
// the whole selection. The outline is axis-aligned, so for rotated layers it
// follows their unrotated boxes.
export function MultiSelectionOutline({ layers, unit, onHandle }) {
  if (!layers.length) return null;
  const { x, y, width, height } = unionBox(layers);
  const HS = 7 * unit;
  const corners = [
    { id: "nw", x, y },
    { id: "ne", x: x + width, y },
    { id: "se", x: x + width, y: y + height },
    { id: "sw", x, y: y + height },
  ];
  return (
    <g className="overlay" pointerEvents="none">
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill="none"
        stroke="#1b1b1b"
        strokeWidth="1"
        strokeDasharray="4 3"
        vectorEffect="non-scaling-stroke"
      />
      {layers.some((l) => !l.locked) &&
        corners.map((c) => (
          <rect
            key={c.id}
            x={c.x - HS / 2}
            y={c.y - HS / 2}
            width={HS}
            height={HS}
            fill="#ffffff"
            stroke="#1b1b1b"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
            pointerEvents="auto"
            style={{
              cursor:
                c.id === "nw" || c.id === "se" ? "nwse-resize" : "nesw-resize",
            }}
            onPointerDown={onHandle(c.id)}
          />
        ))}
    </g>
  );
}
