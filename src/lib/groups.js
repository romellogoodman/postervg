import { nextId } from "./id.js";

// Groups and masks live on the flat `layers` array: members share a `groupId`,
// and a clipped layer points at the shape that clips it with `maskId`.

export const MASK_TYPES = ["rect", "ellipse", "polygon", "text"];

export function unionBox(layers) {
  const x = Math.min(...layers.map((l) => l.x));
  const y = Math.min(...layers.map((l) => l.y));
  return {
    x,
    y,
    width: Math.max(...layers.map((l) => l.x + l.width)) - x,
    height: Math.max(...layers.map((l) => l.y + l.height)) - y,
  };
}

// Grow a set of ids to every member of the groups it touches.
export function expandToGroups(layers, ids) {
  const wanted = new Set(ids);
  const groups = new Set(
    layers.filter((l) => l.groupId && wanted.has(l.id)).map((l) => l.groupId)
  );
  for (const l of layers) if (groups.has(l.groupId)) wanted.add(l.id);
  return wanted;
}

// Pull `ids` together at the position of their topmost member.
function gather(layers, ids) {
  const top = layers.findLastIndex((l) => ids.has(l.id));
  const rest = layers.filter((l, i) => !ids.has(l.id) || i > top);
  const at = layers.slice(0, top).filter((l) => !ids.has(l.id)).length;
  return [
    ...rest.slice(0, at),
    ...layers.filter((l) => ids.has(l.id)),
    ...rest.slice(at),
  ];
}

export function groupLayers(layers, ids) {
  const set = new Set(
    layers.filter((l) => ids.has(l.id) && !l.locked).map((l) => l.id)
  );
  if (set.size < 2) return layers;
  const groupId = nextId();
  return gather(layers, set).map((l) =>
    set.has(l.id) ? { ...l, groupId } : l
  );
}

const omit = (layer, ...keys) => {
  const next = { ...layer };
  for (const k of keys) delete next[k];
  return next;
};

export function ungroupLayers(layers, ids) {
  if (!layers.some((l) => ids.has(l.id) && l.groupId && !l.locked))
    return layers;
  return layers.map((l) =>
    ids.has(l.id) && l.groupId && !l.locked ? omit(l, "groupId") : l
  );
}

export const maskIdsOf = (layers) =>
  new Set(layers.map((l) => l.maskId).filter(Boolean));

// The topmost shape or text in the selection clips everything else in it.
export function planMask(layers, ids) {
  const masks = maskIdsOf(layers);
  const sel = layers.filter((l) => ids.has(l.id) && !l.locked);
  const mask = sel.findLast((l) => MASK_TYPES.includes(l.type));
  if (!mask || masks.has(mask.id)) return null;
  const content = sel.filter((l) => l !== mask && !masks.has(l.id));
  return content.length ? { mask, content } : null;
}

export function applyMask(layers, ids) {
  const plan = planMask(layers, ids);
  if (!plan) return layers;
  const content = new Set(plan.content.map((l) => l.id));
  const all = new Set([...content, plan.mask.id]);
  const groupId = nextId();
  return gather(layers, all).map((l) => {
    if (content.has(l.id)) return { ...l, groupId, maskId: plan.mask.id };
    if (l.id === plan.mask.id) return { ...omit(l, "maskId"), groupId };
    return l;
  });
}

export function releaseMask(layers, ids) {
  const hit = (l) =>
    l.maskId && !l.locked && (ids.has(l.id) || ids.has(l.maskId));
  const freed = new Set(layers.filter(hit).flatMap((l) => [l.id, l.maskId]));
  if (!freed.size) return layers;
  return layers.map((l) =>
    freed.has(l.id) ? omit(l, "maskId", "groupId") : l
  );
}

// Remove unlocked layers; anything they were clipping becomes whole again.
export function removeLayers(layers, ids) {
  const gone = new Set(
    layers.filter((l) => ids.has(l.id) && !l.locked).map((l) => l.id)
  );
  if (!gone.size) return layers;
  return layers
    .filter((l) => !gone.has(l.id))
    .map((l) => (gone.has(l.maskId) ? omit(l, "maskId") : l));
}

// Everything needed to copy `ids` faithfully, masks included, in stack order.
export function withMasks(layers, ids) {
  const all = new Set(ids);
  for (const l of layers) if (ids.has(l.id) && l.maskId) all.add(l.maskId);
  return layers.filter((l) => all.has(l.id));
}

// Fresh, unlocked copies whose group and mask links point at each other.
export function cloneLayers(sources, patch = () => ({})) {
  const ids = new Map(sources.map((l) => [l.id, nextId()]));
  const groups = new Map();
  for (const l of sources)
    if (l.groupId && !groups.has(l.groupId)) groups.set(l.groupId, nextId());
  return sources.map((l) => {
    const next = { ...l, ...patch(l), id: ids.get(l.id), locked: false };
    if (l.groupId) next.groupId = groups.get(l.groupId);
    if (l.maskId) {
      if (ids.has(l.maskId)) next.maskId = ids.get(l.maskId);
      else delete next.maskId;
    }
    return next;
  });
}

// Scale, turn and move layers as one rigid unit about `origin` (default: the
// centre of their union box). Scaling is uniform, so rotated members and text
// keep their proportions.
export function transformUnit(
  layers,
  { scale = 1, rotate = 0, dx = 0, dy = 0, origin } = {}
) {
  const box = unionBox(layers);
  const ox = origin?.x ?? box.x + box.width / 2;
  const oy = origin?.y ?? box.y + box.height / 2;
  const rad = (rotate * Math.PI) / 180;
  return layers.map((l) => {
    const rx = (l.x + l.width / 2 - ox) * scale;
    const ry = (l.y + l.height / 2 - oy) * scale;
    const cx = ox + rx * Math.cos(rad) - ry * Math.sin(rad) + dx;
    const cy = oy + rx * Math.sin(rad) + ry * Math.cos(rad) + dy;
    const width = l.width * scale;
    const height = l.height * scale;
    const next = {
      ...l,
      x: cx - width / 2,
      y: cy - height / 2,
      width,
      height,
      rotation: (l.rotation ?? 0) + rotate,
    };
    if (l.type === "text") {
      next.fontSize = l.fontSize * scale;
      next.letterSpacing = (l.letterSpacing ?? 0) * scale;
    }
    return next;
  });
}

export function repeatGrid(sources, { cols, rows, gapX, gapY }) {
  const box = unionBox(sources);
  const out = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (!r && !c) continue;
      out.push(
        ...cloneLayers(sources, (l) => ({
          x: l.x + c * (box.width + gapX),
          y: l.y + r * (box.height + gapY),
          name: `${l.name} ${r * cols + c + 1}`,
        }))
      );
    }
  return out;
}

// The original stays put on the ring, whose centre is `radius` to its left.
export function repeatRing(sources, { count, radius, rotateCopies }) {
  const out = [];
  for (let i = 1; i < count; i++) {
    const a = (i * 2 * Math.PI) / count;
    const placed = transformUnit(sources, {
      dx: radius * (Math.cos(a) - 1),
      dy: radius * Math.sin(a),
      rotate: rotateCopies ? (a * 180) / Math.PI : 0,
    });
    out.push(...cloneLayers(placed, (l) => ({ name: `${l.name} r${i}` })));
  }
  return out;
}

// Move `ids` directly above or below `targetId` in the stack.
export function reorderLayers(layers, ids, targetId, above) {
  if (ids.has(targetId)) return layers;
  const moving = layers.filter((l) => ids.has(l.id));
  const rest = layers.filter((l) => !ids.has(l.id));
  const i = rest.findIndex((l) => l.id === targetId);
  if (!moving.length || i < 0) return layers;
  const at = above ? i + 1 : i;
  const next = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
  return next.every((l, j) => l === layers[j]) ? layers : next;
}
