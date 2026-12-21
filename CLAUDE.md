# CLAUDE.md

postervg is a browser-based layer editor for composing SVG files and primitive shapes, exported as a single `.svg` (or `.png`). Aesthetic reference: [brush.romellogoodman.com](https://brush.romellogoodman.com/).

## Commands

```bash
npm run dev            # Vite on port 8080, auto-opens
npm run build
npm test               # vitest (src/lib/*.test.js)
npm run lint           # lint:fix to autofix
npm run format:check   # format to write
```

Verify UI changes in a browser before reporting done, because tests and linters don't catch interaction regressions in an editor like this.

## Invariants

- Use `commit(updater)` in `App` for any discrete layer mutation; it pushes the previous `layers` onto the undo stack. Raw `setLayers` is only for per-frame drag updates, which push one history entry on pointerup via `dragSnapshotRef`.
- Read layer style through `layerOpacity` / `layerBlend` / `layerDashArray` / `layerCap` / `layerJoin` (`src/lib/layers.js`) in both render and export, because layers created before those fields existed (including autosaved drafts) don't have them.
- Use `fillPaintValue(layer)` at every fill site; a fill can be a color string or a gradient reference (`fillGradient` → `url(#gr-<layerId>)`).
- Text bboxes come from `measureTextLayer`, so any new text field must flow through it or the bbox stops tracking content.
- Export embeds each used font as `@import` in a CDATA `<style>` so viewers without the font installed still render it; PNG export awaits `document.fonts.ready` before rasterising for the same reason.
- Autosave keeps only `layers` and canvas size/bg/grid in `localStorage`. Selection, history and `editingId` are deliberately not saved.

## Structure rules

- `src/lib/` is pure (no React); `src/components/` is React. Imports go one way: `App.jsx` → `components/` and `lib/`; `components/` → `lib/` and `constants.js`; `lib/` → `constants.js` only.
- Extract a subsystem when it outgrows its home; don't pre-split.
- SCSS is BEM in `src/App.scss`, with color and spacing tokens as custom properties at the top; use the tokens instead of hard-coded values.

## Non-goals

- No backend, auth or remote sync. One device-only `localStorage` autosave slot is fine; anything that talks to a server is out.
- SVG DOM is the contract: the `.svg` export must stay hand-readable, real SVG. PNG export is a convenience that rasterises the same SVG via an offscreen `<canvas>`; no new render engine or WebGL path.
- No design-system abstraction layer; sub-components live next to their usage in `src/components/`.
