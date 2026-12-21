const ALIGN = [
  { id: "left", label: "⊢", title: "Align left" },
  { id: "hcenter", label: "⊣⊢", title: "Align horizontal center" },
  { id: "right", label: "⊣", title: "Align right" },
  { id: "top", label: "⊤", title: "Align top" },
  { id: "vcenter", label: "⊥⊤", title: "Align vertical center" },
  { id: "bottom", label: "⊥", title: "Align bottom" },
];

// Everything that needs more than one layer: align, distribute, group, mask.
export function ArrangeSection({
  count,
  canGroup,
  canUngroup,
  canMask,
  canRelease,
  onAlign,
  onDistribute,
  onGroup,
  onUngroup,
  onMask,
  onRelease,
}) {
  const button = (label, onClick, enabled, title) => (
    <button
      className="sidebar__arrange-btn sidebar__arrange-btn--text"
      onClick={onClick}
      disabled={!enabled}
      title={title}
    >
      {label}
    </button>
  );
  return (
    <div className="sidebar__section">
      <div className="sidebar__label">
        Arrange
        <span className="sidebar__label-meta">
          · {count} layer{count === 1 ? "" : "s"}
        </span>
      </div>
      {count >= 2 && (
        <div className="sidebar__arrange" style={{ marginBottom: 6 }}>
          {ALIGN.map((b) => (
            <button
              key={b.id}
              className="sidebar__arrange-btn"
              onClick={() => onAlign(b.id)}
              title={b.title}
            >
              {b.label}
            </button>
          ))}
        </div>
      )}
      <div className="sidebar__arrange sidebar__arrange--two">
        {count >= 2 && (
          <>
            {button(
              "DIST H",
              () => onDistribute("x"),
              count >= 3,
              "Distribute horizontally (needs 3+)"
            )}
            {button(
              "DIST V",
              () => onDistribute("y"),
              count >= 3,
              "Distribute vertically (needs 3+)"
            )}
          </>
        )}
        {button("GROUP", onGroup, canGroup, "Group (⌘G)")}
        {button("UNGROUP", onUngroup, canUngroup, "Ungroup (⌘⇧G)")}
        {button(
          "MASK",
          onMask,
          canMask,
          "Clip the selection to its topmost shape or text"
        )}
        {button("RELEASE", onRelease, canRelease, "Release the mask")}
      </div>
    </div>
  );
}
