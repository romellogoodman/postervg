# CLAUDE.md

postervg is a browser-based layer editor for composing SVG files and primitive shapes, exported as a single `.svg` (or `.png`). Aesthetic reference: [brushwork.romellogoodman.com](https://brushwork.romellogoodman.com/).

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

- Everything undoable is one `doc` object in `App` (layers, canvas size/bg, palette, bleed). Change layers with `commit(updater, key)`, other fields with `commitDoc`, and the selection with `edit(patch, key)`, which skips locked layers. Pass a `key` for sliders and typing so a burst is one undo step. Raw `setLayers` is only for per-frame drag updates, which record one entry on pointerup via `dragSnapshotRef`.
- Read layer style through `layerOpacity` / `layerBlend` / `layerDashArray` / `layerCap` / `layerJoin` (`src/lib/layers.js`) in both render and export, because layers created before those fields existed (including autosaved drafts) don't have them.
- Use `fillPaintValue(layer)` at every fill site; a fill can be a color string or a gradient reference (`fillGradient` → `url(#gr-<layerId>)`).
- Text bboxes come from `measureTextLayer`, so any new text field must flow through it or the bbox stops tracking content.
- All output goes through `buildSvg` (`src/lib/exportSvg.js`). The `.svg` export references fonts with `@import` to stay readable. PNG, print and thumbnails inline the font files (`src/lib/fonts.js`), because an SVG drawn as an image can't load anything external. If fonts can't be fetched, the export fails with a message; don't fall back silently.
- Imported SVG markup is stored as is and scoped with the layer id at render and export (`src/lib/svgScope.js`), so copies never collide. Render and export must both use `scopedLayer`.
- Layers from outside (project file, draft, clipboard) go through `normalizeLayers` (`src/lib/project.js`), because their values end up inside markup strings. A new layer field has to be added there or it's lost on reload.
- Groups and masks are `groupId` / `maskId` on the flat layer list. Copy with `cloneLayers` and delete with `removeLayers` so those links stay right.
- Lines keep a positive width and height; `flip` holds the direction. Use `lineEnds`.
- Autosave keeps `doc` and the grid in `localStorage`. Selection, history and `editingId` are deliberately not saved.

## Structure rules

- `src/lib/` is pure (no React); `src/components/` is React. Imports go one way: `App.jsx` → `components/` and `lib/`; `components/` → `lib/` and `constants.js`; `lib/` → `constants.js` only.
- Extract a subsystem when it outgrows its home; don't pre-split.
- The look (tokens, boxed fields, pinned footer, ruler scrollbar) matches Undertext and Brushwork on purpose, but by copying: each repo owns its styles and there is no shared package. When changing one of those pieces, mention that the other two may want the same change.
- SCSS is BEM in `src/App.scss`, with color and spacing tokens as custom properties at the top; use the tokens instead of hard-coded values.

## Non-goals

- No backend, auth or remote sync. One device-only `localStorage` autosave slot and downloaded project files are fine; anything that talks to a server is out.
- SVG DOM is the contract: the `.svg` export must stay hand-readable, real SVG. PNG export rasterises the same SVG via an offscreen `<canvas>`, and PDF is the browser's print dialog; no new render engine or WebGL path.
- No design-system abstraction layer; sub-components live next to their usage in `src/components/`.
