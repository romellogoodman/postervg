// Pure geometry helpers: bbox math, hit-test rotation, snap search, polygon
// vertex generation, and gradient-line computation. No React or DOM access.

export function bboxCenter(l) {
  return { cx: l.x + l.width / 2, cy: l.y + l.height / 2 };
}

// Convert a point from screen coords to the un-rotated local space of a
// layer. Rotation is about the bbox center.
export function screenToLocal(layer, px, py) {
  const { cx, cy } = bboxCenter(layer);
  const rad = (-(layer.rotation || 0) * Math.PI) / 180;
  const dx = px - cx;
  const dy = py - cy;
  const lx = cx + dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = cy + dx * Math.sin(rad) + dy * Math.cos(rad);
  return { lx, ly };
}

// For one axis: try snapping the left edge, right edge, and center of the
// dragged layer to any of `candidates`. Returns the smallest correction (0 if
// nothing is within threshold) and the candidate line that earned the snap.
// Ties prefer the probe tested first (left > center > right) and the
// candidate tested first, so the rendered guide is deterministic.
export function snapAxis(pos, size, candidates, threshold) {
  let bestDelta = 0;
  let bestGuide = null;
  let bestAbs = Infinity;
  // Probe the left edge first so it wins on perfect alignment to another
  // layer's left edge, which is the most intuitive result.
  const probes = [pos, pos + size / 2, pos + size];
  for (const p of probes) {
    for (const c of candidates) {
      const d = c - p;
      const abs = Math.abs(d);
      if (abs < threshold && abs < bestAbs) {
        bestAbs = abs;
        bestDelta = d;
        bestGuide = c;
      }
    }
  }
  return { delta: bestDelta, guide: bestGuide };
}

// Map a 0..359° angle to the linear-gradient vector in bounding-box units.
// angle=0 is left→right, 90 is top→bottom — the web convention (note that
// SVG y increases downward). The start/end line is centered on the bbox in
// objectBoundingBox units.
export function gradientLine(angle) {
  const rad = (angle * Math.PI) / 180;
  const dx = Math.cos(rad) / 2;
  const dy = Math.sin(rad) / 2;
  return { x1: 0.5 - dx, y1: 0.5 - dy, x2: 0.5 + dx, y2: 0.5 + dy };
}

// Compute `<polygon points="...">` coordinates for a regular polygon or star
// inscribed in the layer's bbox. `starRatio` < 1 alternates outer/inner
// radii to form a star; 1 is a regular polygon. First vertex points up.
export function polygonPoints(layer) {
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  const rx = layer.width / 2;
  const ry = layer.height / 2;
  const sides = Math.max(3, Math.round(layer.sides ?? 5));
  const ratio = Math.max(0.05, Math.min(1, layer.starRatio ?? 1));
  const isStar = ratio < 1;
  const n = isStar ? sides * 2 : sides;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const rScale = isStar && i % 2 === 1 ? ratio : 1;
    const x = cx + rx * rScale * Math.cos(t);
    const y = cy + ry * rScale * Math.sin(t);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(" ");
}

// Lines keep a positive bbox like every other layer; `flip` says the stroke
// runs from bottom-left to top-right instead of top-left to bottom-right.
export function lineFromPoints(a, b) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
    flip: b.x - a.x < 0 !== b.y - a.y < 0 && a.x !== b.x && a.y !== b.y,
  };
}

export function lineEnds(l) {
  const bottom = l.y + l.height;
  return {
    x1: l.x,
    y1: l.flip ? bottom : l.y,
    x2: l.x + l.width,
    y2: l.flip ? l.y : bottom,
  };
}

// Shift while drawing: lines lock to 45° steps, boxes become square.
export function constrainPoint(type, start, pt) {
  const dx = pt.x - start.x;
  const dy = pt.y - start.y;
  if (type === "line") {
    const len = Math.hypot(dx, dy);
    const a = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI) / 4;
    return { x: start.x + len * Math.cos(a), y: start.y + len * Math.sin(a) };
  }
  const size = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: start.x + (dx < 0 ? -size : size),
    y: start.y + (dy < 0 ? -size : size),
  };
}

// New box for dragging `handle` to local point (lx, ly). `keepRatio` holds the
// original proportions, growing edge handles about the opposite edge's middle.
export function resizeBox(box, handle, lx, ly, keepRatio) {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const west = handle.includes("w");
  const north = handle.includes("n");
  const movesX = west || handle.includes("e");
  const movesY = north || handle.includes("s");
  let w = box.width;
  let h = box.height;
  if (movesX) w = Math.max(2, west ? right - lx : lx - box.x);
  if (movesY) h = Math.max(2, north ? bottom - ly : ly - box.y);
  if (keepRatio && box.width > 0 && box.height > 0) {
    const sx = w / box.width;
    const sy = h / box.height;
    const s = movesX && movesY ? Math.max(sx, sy) : movesX ? sx : sy;
    w = box.width * s;
    h = box.height * s;
  }
  let x = west ? right - w : box.x;
  let y = north ? bottom - h : box.y;
  if (keepRatio && !movesX) x = box.x + (box.width - w) / 2;
  if (keepRatio && !movesY) y = box.y + (box.height - h) / 2;
  return { x, y, width: w, height: h };
}
