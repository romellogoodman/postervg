// Stops and angle for a gradient fill, applied to every selected layer that
// has one.
export function GradientSection({ gradient, edit }) {
  const update = (patch, key) =>
    edit((l) => {
      if (!l.fillGradient) return null;
      const p = typeof patch === "function" ? patch(l.fillGradient) : patch;
      return { fillGradient: { ...l.fillGradient, ...p } };
    }, key);
  const angle = gradient.angle ?? 90;
  const stop = (id, label, title) => (
    <label className="sidebar__gradient-stop" title={title}>
      <span
        className="sidebar__gradient-swatch"
        style={{ background: gradient[id] }}
      />
      <input
        type="color"
        value={gradient[id]}
        onChange={(e) => update({ [id]: e.target.value }, `gradient-${id}`)}
      />
      <span className="sidebar__gradient-label">{label}</span>
    </label>
  );
  return (
    <div className="sidebar__section">
      <div className="sidebar__label">Gradient</div>
      <div className="sidebar__gradient">
        {stop("from", "FROM", "Gradient start color")}
        <button
          className="sidebar__gradient-swap"
          onClick={() => update((g) => ({ from: g.to, to: g.from }))}
          title="Swap stops"
        >
          ⇄
        </button>
        {stop("to", "TO", "Gradient end color")}
      </div>
      <div className="sidebar__slider-row">
        <span className="sidebar__field-label">Angle</span>
        <input
          className="sidebar__slider"
          type="range"
          min="0"
          max="359"
          value={angle}
          onChange={(e) =>
            update({ angle: Number(e.target.value) }, "gradient-angle")
          }
        />
        <span className="sidebar__slider-value">{angle}°</span>
      </div>
    </div>
  );
}
