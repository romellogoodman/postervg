// Map a color slot-for-slot from one palette's color array to another's.
// Colors outside `from` come back untouched, so custom hues survive.
export function remapColor(color, from, to) {
  if (typeof color !== "string") return color;
  const key = color.toLowerCase();
  const i = from.findIndex((c) => c.toLowerCase() === key);
  return i >= 0 ? to[i] : color;
}

// Apply `map(color)` to every color a layer carries.
export function mapLayerColors(layer, map) {
  const next = { ...layer };
  if (layer.fill && layer.fill !== "none") next.fill = map(layer.fill);
  if (layer.stroke && layer.stroke !== "none") next.stroke = map(layer.stroke);
  if (layer.fillGradient) {
    next.fillGradient = {
      ...layer.fillGradient,
      from: map(layer.fillGradient.from),
      to: map(layer.fillGradient.to),
    };
  }
  return next;
}
