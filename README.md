# postervg

A browser tool for composing SVGs in layers.

Drop SVG files onto the canvas, draw primitives alongside them, arrange
everything in a layer stack, and export the result as a single SVG.

## Features

- **SVGs and images**: drag files onto the canvas, paste them, or use `PLACE`. Each imported SVG's classes, ids and styles are scoped to its own layer. Images crop to fill their box.
- **Shape Tools**: rectangle, ellipse, line, polygon/star — click-drag to draw, hold Shift for squares and 45° lines. Polygons take a sides count (3–24) and a star ratio slider.
- **Gradient Fill**: toggle any solid fill into a linear gradient, pick from/to colors, rotate the angle (0–359°).
- **Text Tool**: click to place; double-click to edit inline. Sidebar controls cover font family (Inter / Serif / Mono / Grotesk), size, letter-spacing, line-height, weight, italic, and alignment. Exported SVG embeds used Google Fonts so viewers see the intended typography. Resize handles scale the font-size uniformly.
- **Undo / Redo**: `⌘Z` / `⌘⇧Z` over layers, canvas and palette; a slider drag or a burst of typing is one step
- **Select & Transform**: click, shift-click, or drag a marquee; move, resize (Shift keeps proportions), rotate (Shift snaps). Several layers scale together from the corners, and sidebar edits apply to the whole selection.
- **Groups**: `⌘G` / `⌘⇧G`. A group selects and moves as one on the canvas; pick single members in the layers panel.
- **Masks**: select layers with a shape or text on top and press `MASK` to clip them to it
- **Nudge**: arrow keys move the selection 1px; Shift+arrow moves 10px.
- **Fill / Stroke**: paired fill and stroke swatches with swap, none, and a custom color picker; dash pattern (solid / dash / dot / dash-dot), line cap (butt / round / square), and line join (miter / round / bevel)
- **Opacity / Blend**: per-layer opacity slider and CSS blend mode (multiply / screen / overlay / darken / lighten / difference), both preserved in exported SVG
- **Layers Panel**: drag to reorder, hide, lock, rename, delete. Locked layers can't be changed until unlocked.
- **Canvas**: screen sizes, paper sizes (A4–A1, Letter, Tabloid, 18×24, 24×36 in) or custom W×H; bleed; background color; optional grid (off / 8 / 16 / 24 / 32 / 64 px) that both displays dots and snaps drags
- **Smart Guides**: dragging a layer shows red alignment guides when its edges or center line up with another layer or a canvas midline, snapping it there
- **Arrange**: with two or more layers selected, align left/center/right or top/middle/bottom; with three or more, distribute horizontally or vertically
- **Repeat**: turn the selection into a grid (cols × rows + gaps) or a radial ring (count + radius, with optional rotate-to-face-outward)
- **Generative**: cycle through curated palettes (default / warm / cool / mono) and every color in the composition remaps slot-for-slot; or randomize fills (on the selection, or on every layer when nothing is selected)
- **Variations**: compare nine seeded takes on layout, color or both, and pick one. The same composition and seed always give the same result.
- **Clipboard**: `⌘C` copies the selection, `⌘V` pastes either your own layers (offset) or any raw SVG string
- **Project files**: `SAVE` / `OPEN` a `.postervg.json` with everything in it
- **Autosave**: your composition is kept in `localStorage` and restored on reload. Large images can exceed the browser's limit; the editor says so, and a project file is the safe copy.
- **Export**: `.svg`, `.png` at 1×, 2× or 4×, or `PRINT / SAVE PDF`, which opens the browser's print dialog at the exact page size (vector, with optional crop marks). Bleed is included in all of them.

## Quick Start

```bash
npm install
npm run dev
```

## Keyboard

| key | action |
| --- | --- |
| `V` | select tool |
| `R` | rectangle |
| `O` | ellipse |
| `L` | line |
| `P` | polygon |
| `T` | text |
| `⌘Z` / `Ctrl+Z` | undo |
| `⌘⇧Z` / `Ctrl+Y` | redo |
| `←` `→` `↑` `↓` | nudge 1px (hold Shift for 10px) |
| `⌫` / `Del` | delete selected |
| `⌘D` / `Ctrl+D` | duplicate selected |
| `⌘G` / `⌘⇧G` | group / ungroup |
| `⌘S` / `Ctrl+S` | save project file |
| `⌘C` / `⌘X` | copy / cut selection |
| `⌘V` / `Ctrl+V` | paste (layers, raw SVG or an image) |
| `Shift`+click | add/remove layer from selection |
| scroll / trackpad | zoom in/out (anchored on cursor) |
| `Space`+drag | pan the canvas |
| `0` | reset zoom & pan to fit |
| `Esc` | deselect |

## Tech Stack

- React 19 + Vite
- SVG DOM rendering (no canvas library)
- SCSS with BEM conventions

## Available Scripts

```bash
npm run dev          # Start dev server (port 8080)
npm run build        # Build for production
npm test             # Run unit tests (vitest)
npm run lint         # Check for errors
npm run lint:fix     # Fix linting errors
npm run format       # Format code with Prettier
npm run preview      # Preview production build
npm run clean        # Remove build artifacts
```

## Project Guidelines

See [CLAUDE.md](CLAUDE.md) for development conventions.
