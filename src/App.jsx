import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.scss";

import {
  DRAFT_STORAGE_KEY,
  PALETTE,
  PALETTES,
  SNAP_THRESHOLD,
  TOOLS,
} from "./constants.js";
import {
  bboxCenter,
  constrainPoint,
  lineFromPoints,
  polygonPoints,
  resizeBox,
  screenToLocal,
  snapAxis,
} from "./lib/geometry.js";
import { measureTextLayer } from "./lib/text.js";
import {
  defaultLayerForShape,
  defaultTextLayer,
  placedLayer,
} from "./lib/layers.js";
import { parseSvgFile } from "./lib/svgIO.js";
import { buildPrintHtml, buildSvg, mmToUnits } from "./lib/exportSvg.js";
import { embeddedFontCss, fontImports } from "./lib/fonts.js";
import {
  downloadBlob,
  printHtml,
  rasterize,
  readImageFile,
} from "./lib/files.js";
import {
  applyMask,
  cloneLayers,
  expandToGroups,
  groupLayers,
  maskIdsOf,
  planMask,
  releaseMask,
  removeLayers,
  reorderLayers,
  repeatGrid,
  repeatRing,
  transformUnit,
  ungroupLayers,
  unionBox,
  withMasks,
} from "./lib/groups.js";
import { createHistory } from "./lib/history.js";
import { mapLayerColors, remapColor } from "./lib/palette.js";
import {
  emptyDoc,
  normalizeLayers,
  normalizeProject,
  parseProject,
  serializeProject,
} from "./lib/project.js";
import { ArrangeSection } from "./components/ArrangeSection.jsx";
import { CanvasSection } from "./components/CanvasSection.jsx";
import { ExportFooter, FileSection } from "./components/FileSection.jsx";
import { GenerativeSection } from "./components/GenerativeSection.jsx";
import { GradientSection } from "./components/GradientSection.jsx";
import { InlineTextEditor } from "./components/InlineTextEditor.jsx";
import { LayerNode } from "./components/LayerNode.jsx";
import { LayersPanel } from "./components/LayersPanel.jsx";
import { PaintSection } from "./components/PaintSection.jsx";
import { PolygonSection } from "./components/PolygonSection.jsx";
import { PropertiesSection } from "./components/PropertiesSection.jsx";
import { RepeatSection } from "./components/RepeatSection.jsx";
import {
  MultiSelectionOutline,
  SelectionOverlay,
} from "./components/SelectionOverlay.jsx";
import { TextSection } from "./components/TextSection.jsx";
import { VariationsDialog } from "./components/VariationsDialog.jsx";

const NON_TEXT_INPUTS = ["range", "color", "checkbox", "button", "file"];

// Where typing belongs to the field, not the editor's shortcuts.
const isTextField = (t) =>
  (t instanceof HTMLInputElement && !NON_TEXT_INPUTS.includes(t.type)) ||
  t instanceof HTMLTextAreaElement ||
  (t instanceof HTMLElement && t.isContentEditable);

// The autosaved draft, or an empty document if there's none or it's corrupt.
function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) return normalizeProject(JSON.parse(raw));
  } catch {
    // fall through
  }
  return { doc: emptyDoc(), gridSize: 0 };
}

function App() {
  // Export options: PNG scale, and crop marks when printing.
  const [scale, setScale] = useState(1);
  const [marks, setMarks] = useState(false);
  // Everything undo covers: { layers, canvasW, canvasH, canvasBg,
  // paletteIndex, bleed }. `docRef` holds the latest value synchronously so
  // handlers never read a stale closure.
  const [draft] = useState(loadDraft);
  const [doc, setDoc] = useState(draft.doc);
  const docRef = useRef(draft.doc);
  const historyRef = useRef(createHistory());
  const { layers, canvasW, canvasH, canvasBg, paletteIndex } = doc;
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [tool, setTool] = useState("select");
  const [fillColor, setFillColor] = useState("#1b1b1b");
  const [strokeColor, setStrokeColor] = useState("none");
  const [strokeWidth, setStrokeWidth] = useState(2);
  const [activeTarget, setActiveTarget] = useState("fill"); // 'fill' | 'stroke'
  const [drawing, setDrawing] = useState(null); // { type, start, current }
  const [drag, setDrag] = useState(null); // { mode, layerId, layerIds?, startPointer, startLayer, startLayers?, handle? }
  const [marquee, setMarquee] = useState(null); // { start, current, additive }
  const [editingId, setEditingId] = useState(null); // text layer currently being inline-edited
  const [dropping, setDropping] = useState(false);
  const [gridSize, setGridSize] = useState(draft.gridSize);
  // Viewport pan/zoom over the canvas. `null` means "fit to canvas" (the
  // viewBox tracks the canvas dimensions); once the user zooms or pans we
  // store an explicit { x, y, w, h } viewBox. Press "0" to reset to fit.
  const [view, setView] = useState(null);
  // True while the spacebar is held, which turns a canvas drag into a pan.
  const [spaceHeld, setSpaceHeld] = useState(false);
  // Transient smart-guide lines shown while dragging a layer. Cleared on
  // pointerup. Each entry is { axis: 'x' | 'y', value: number }.
  const [activeGuides, setActiveGuides] = useState([]);
  // A message shown over the canvas: { id, text }. `id` names its source so a
  // source can clear its own message.
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  // Base name for saved and exported files; follows the last opened project.
  const [fileName, setFileName] = useState("postervg");
  const [variationSeed, setVariationSeed] = useState(1);
  const [variationsOpen, setVariationsOpen] = useState(false);
  const svgRef = useRef(null);
  // Document as it was when a canvas drag began, so the whole gesture becomes
  // one history entry on pointerup.
  const dragSnapshotRef = useRef(null);
  const pointerHeldRef = useRef(false);

  const selectedLayers = useMemo(
    () => layers.filter((l) => selectedIds.has(l.id)),
    [layers, selectedIds]
  );
  // Locked layers can be selected (to unlock them) but never edited.
  const editable = useMemo(
    () => selectedLayers.filter((l) => !l.locked),
    [selectedLayers]
  );
  // The layer whose values the sidebar shows.
  const selected = editable[0] ?? selectedLayers[0] ?? null;
  const maskIds = useMemo(() => maskIdsOf(layers), [layers]);
  const layerById = useMemo(
    () => new Map(layers.map((l) => [l.id, l])),
    [layers]
  );

  // What "fit" shows: the page plus its bleed.
  const bleed = mmToUnits(doc.bleed);
  const fit = useMemo(
    () => ({
      x: -bleed,
      y: -bleed,
      w: canvasW + 2 * bleed,
      h: canvasH + 2 * bleed,
    }),
    [canvasW, canvasH, bleed]
  );
  const viewport = view ?? fit;
  // Canvas units per rough screen pixel, for handles and snapping.
  const unit = Math.max(viewport.w, viewport.h) / 1200;

  // Selection helpers.
  const selectOnly = useCallback((id) => {
    setSelectedIds(id == null ? new Set() : new Set([id]));
  }, []);
  const selectToggle = useCallback((id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const selectMany = useCallback((ids) => {
    setSelectedIds(new Set(ids));
  }, []);
  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);

  const applyDoc = useCallback((next) => {
    const prev = docRef.current;
    docRef.current = next;
    setDoc(next);
    if (prev.paletteIndex !== next.paletteIndex) {
      // The paint for new shapes follows the palette, undo included, so what
      // gets drawn next can still be cycled.
      const from = PALETTES[prev.paletteIndex].colors;
      const to = PALETTES[next.paletteIndex].colors;
      setFillColor((c) => remapColor(c, from, to));
      setStrokeColor((c) => remapColor(c, from, to));
    }
  }, []);

  // Change the document and record the previous state for undo. Edits sharing
  // a `key` in one slider drag or typing burst become a single step.
  const commitDoc = useCallback(
    (updater, key) => {
      const prev = docRef.current;
      const next = updater(prev);
      if (next === prev) return;
      historyRef.current.record(prev, key, Date.now(), pointerHeldRef.current);
      applyDoc(next);
    },
    [applyDoc]
  );

  // `commitDoc` for just the layers; the usual way to make a discrete edit.
  const commit = useCallback(
    (updater, key) =>
      commitDoc((d) => {
        const next = updater(d.layers);
        return next === d.layers ? d : { ...d, layers: next };
      }, key),
    [commitDoc]
  );

  // Per-frame layer updates during a canvas drag; nothing is recorded.
  const setLayers = useCallback(
    (updater) => {
      const d = docRef.current;
      applyDoc({ ...d, layers: updater(d.layers) });
    },
    [applyDoc]
  );

  // Patch every unlocked selected layer. `patch` is an object or a function of
  // the layer; returning null leaves that layer alone.
  const edit = useCallback(
    (patch, key) =>
      commit(
        (prev) => {
          let changed = false;
          const next = prev.map((l) => {
            if (!selectedIds.has(l.id) || l.locked) return l;
            const p = typeof patch === "function" ? patch(l) : patch;
            if (!p) return l;
            changed = true;
            return { ...l, ...p };
          });
          return changed ? next : prev;
        },
        key && `${key}:${[...selectedIds].join()}`
      ),
    [commit, selectedIds]
  );
  // Pictures and imported SVGs carry their own colors.
  const editPaint = useCallback(
    (patch, key) =>
      edit((l) => {
        if (l.type === "svg" || l.type === "image") return null;
        return typeof patch === "function" ? patch(l) : patch;
      }, key),
    [edit]
  );

  const undo = useCallback(() => {
    const prev = historyRef.current.undo(docRef.current);
    if (prev) applyDoc(prev);
  }, [applyDoc]);

  const redo = useCallback(() => {
    const next = historyRef.current.redo(docRef.current);
    if (next) applyDoc(next);
  }, [applyDoc]);

  // A press or release ends the current burst, so two slider drags undo
  // separately; holding the pointer keeps one open.
  useEffect(() => {
    const press = () => {
      pointerHeldRef.current = true;
      historyRef.current.breakBurst();
    };
    const release = () => {
      pointerHeldRef.current = false;
      historyRef.current.breakBurst();
    };
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
    };
  }, []);

  // Text placed or restyled before its web font arrives is measured in the
  // fallback, so measure again once fonts load.
  useEffect(() => {
    const remeasure = () =>
      setLayers((prev) => {
        let changed = false;
        const next = prev.map((l) => {
          if (l.type !== "text") return l;
          const m = measureTextLayer(l);
          if (
            Math.abs(m.width - l.width) < 0.5 &&
            Math.abs(m.height - l.height) < 0.5
          )
            return l;
          changed = true;
          return { ...l, ...m };
        });
        return changed ? next : prev;
      });
    document.fonts?.addEventListener("loadingdone", remeasure);
    return () => document.fonts?.removeEventListener("loadingdone", remeasure);
  }, [setLayers]);

  // Convert a client (mouse) coordinate to SVG user-space coordinate.
  const clientToSvg = useCallback((clientX, clientY) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const inv = ctm.inverse();
    const p = pt.matrixTransform(inv);
    return { x: p.x, y: p.y };
  }, []);

  // Wheel-to-zoom, anchored on the cursor. Bound as a non-passive native
  // listener so we can preventDefault the page scroll. `clientToSvg` reads
  // the live CTM, so the point under the cursor stays fixed across zoom.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e) => {
      e.preventDefault();
      const cur = view ?? fit;
      const p = clientToSvg(e.clientX, e.clientY);
      const minW = Math.min(canvasW, canvasH) / 50; // ~50x max zoom-in
      const maxW = canvasW * 8; // 8x max zoom-out
      const next = Math.max(
        minW,
        Math.min(maxW, cur.w * Math.exp(e.deltaY * 0.0015))
      );
      const scale = next / cur.w;
      setView({
        x: p.x - (p.x - cur.x) * scale,
        y: p.y - (p.y - cur.y) * scale,
        w: next,
        h: cur.h * scale,
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [view, fit, canvasW, canvasH, clientToSvg]);

  // Track the spacebar (held = pan mode) without stealing it from text inputs.
  useEffect(() => {
    const down = (e) => {
      if (e.code === "Space" && !e.repeat && !isTextField(e.target)) {
        e.preventDefault();
        setSpaceHeld(true);
      }
    };
    const up = (e) => {
      if (e.code === "Space") setSpaceHeld(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Add layers on top and select them.
  const addLayers = useCallback(
    (added) => {
      if (!added.length) return;
      commit((prev) => [...prev, ...added]);
      selectMany(added.map((l) => l.id));
    },
    [commit, selectMany]
  );

  // Turn dropped, picked or pasted files into layers centred on `at`.
  const placeFiles = useCallback(
    async (files, at) => {
      const { canvasW: W, canvasH: H } = docRef.current;
      const { x: cx, y: cy } = at ?? { x: W / 2, y: H / 2 };
      const added = [];
      const failed = [];
      for (const f of files) {
        const name = f.name.replace(/\.[^.]+$/, "") || "Image";
        try {
          if (/\.svg$/i.test(f.name) || f.type === "image/svg+xml") {
            const parsed = parseSvgFile(await f.text());
            if (!parsed) throw new Error("not an SVG");
            added.push(
              placedLayer(
                {
                  type: "svg",
                  name,
                  viewBox: parsed.viewBox,
                  svgContent: parsed.innerHtml,
                  rootAttrs: parsed.rootAttrs,
                },
                parsed.naturalW,
                parsed.naturalH,
                { cx, cy, maxW: 400, maxH: 400 }
              )
            );
          } else {
            const img = await readImageFile(f);
            added.push(
              placedLayer(
                { type: "image", name, src: img.src },
                img.width,
                img.height,
                { cx, cy, maxW: W * 0.6, maxH: H * 0.6 }
              )
            );
          }
        } catch {
          failed.push(f.name);
        }
      }
      addLayers(added);
      if (failed.length)
        setNotice({
          id: "place",
          text: `Couldn't place ${failed.join(", ")}.`,
        });
    },
    [addLayers]
  );

  const openProject = useCallback(
    async (file) => {
      try {
        const project = parseProject(await file.text());
        commitDoc(() => project.doc);
        setGridSize(project.gridSize);
        setFileName(
          file.name.replace(/(\.postervg)?\.json$/i, "") || "postervg"
        );
        clearSelection();
        setEditingId(null);
        setView(null);
        setNotice(
          project.skipped
            ? {
                id: "open",
                text: `Opened ${file.name}, but ${project.skipped} layer${project.skipped === 1 ? "" : "s"} couldn't be read and ${project.skipped === 1 ? "was" : "were"} left out.`,
              }
            : null
        );
      } catch (err) {
        setNotice({
          id: "open",
          text: `Couldn't open ${file.name}: ${err.message}.`,
        });
      }
    },
    [commitDoc, clearSelection]
  );

  const saveProject = useCallback(() => {
    downloadBlob(
      new Blob([serializeProject(docRef.current, gridSize)], {
        type: "application/json",
      }),
      `${fileName}.postervg.json`
    );
  }, [gridSize, fileName]);

  const copySelection = useCallback(() => {
    const payload = JSON.stringify({
      _postervg: 1,
      layers: withMasks(docRef.current.layers, selectedIds),
    });
    navigator.clipboard?.writeText(payload).catch(() => {
      setNotice({ id: "clipboard", text: "The browser blocked copying." });
    });
  }, [selectedIds]);

  const deleteSelection = useCallback(() => {
    commit((prev) => removeLayers(prev, selectedIds));
    // Locked layers survive, and stay selected.
    selectMany(selectedLayers.filter((l) => l.locked).map((l) => l.id));
  }, [commit, selectedIds, selectedLayers, selectMany]);

  const duplicateSelection = useCallback(() => {
    const copies = cloneLayers(
      withMasks(docRef.current.layers, selectedIds),
      (l) => ({ x: l.x + 16, y: l.y + 16, name: `${l.name} copy` })
    );
    addLayers(copies);
  }, [selectedIds, addLayers]);

  const pasteClipboard = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim().startsWith("<")) {
        await placeFiles([
          new File([text], "Pasted SVG.svg", { type: "image/svg+xml" }),
        ]);
        return;
      }
      if (text) {
        let parsed = null;
        try {
          parsed = JSON.parse(text);
        } catch {
          // not ours
        }
        // Clipboard contents are untrusted, so they're normalised like files.
        if (parsed?._postervg)
          addLayers(
            cloneLayers(normalizeLayers(parsed.layers), (l) => ({
              x: l.x + 20,
              y: l.y + 20,
            }))
          );
        return;
      }
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) {
          const blob = await item.getType(type);
          await placeFiles([new File([blob], "Pasted image", { type })]);
        }
      }
    } catch {
      // Clipboard read may be blocked — silent no-op.
    }
  }, [placeFiles, addLayers]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      // While inline-editing a text layer the editor swallows its own keys,
      // and the variations dialog is modal.
      if (editingId || variationsOpen) return;
      const k = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && k === "s") {
        e.preventDefault();
        saveProject();
        return;
      }
      if (isTextField(e.target)) return;
      if (mod) {
        const run = {
          z: e.shiftKey ? redo : undo,
          y: redo,
          v: pasteClipboard,
          g: () =>
            commit((prev) =>
              (e.shiftKey ? ungroupLayers : groupLayers)(prev, selectedIds)
            ),
          ...(selectedIds.size && {
            c: copySelection,
            x: () => {
              // Only what can be deleted is cut.
              if (!editable.length) return;
              copySelection();
              deleteSelection();
            },
            d: duplicateSelection,
          }),
        }[k];
        if (run) {
          e.preventDefault();
          run();
        }
        return;
      }
      // Sliders and selects use plain keys themselves.
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      const toolKey = TOOLS.find((t) => t.key.toLowerCase() === k);
      if (toolKey) setTool(toolKey.id);
      else if (k === "0") setView(null);
      else if (k === "escape") clearSelection();
      else if (k === "backspace" || k === "delete") {
        if (selectedIds.size) deleteSelection();
      } else if (k.startsWith("arrow")) {
        if (!editable.length) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = { arrowleft: -step, arrowright: step }[k] ?? 0;
        const dy = { arrowup: -step, arrowdown: step }[k] ?? 0;
        edit((l) => ({ x: l.x + dx, y: l.y + dy }), "nudge");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    selectedIds,
    editable,
    editingId,
    variationsOpen,
    commit,
    edit,
    clearSelection,
    undo,
    redo,
    saveProject,
    copySelection,
    deleteSelection,
    duplicateSelection,
    pasteClipboard,
  ]);

  // Pointer handling on the SVG canvas
  const handleCanvasPointerDown = (e) => {
    if (e.button !== 0) return;
    // Spacebar held: pan the viewport instead of interacting with layers.
    if (spaceHeld) {
      const cur = view ?? fit;
      setDrag({
        mode: "pan",
        startClient: { x: e.clientX, y: e.clientY },
        startView: cur,
      });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const pt = clientToSvg(e.clientX, e.clientY);
    const hitLayerId = e.target.closest("[data-layer-id]")?.dataset?.layerId;

    if (tool === "select") {
      if (hitLayerId) {
        const l = layers.find((x) => x.id === hitLayerId);
        if (!l || l.locked) return;
        // Shift-click toggles membership; plain click on a non-selected
        // layer replaces the selection. Clicking an already-selected layer
        // keeps the whole set so the user can drag it. Groups act as one here;
        // the layers panel picks single members.
        const hitIds = expandToGroups(layers, [hitLayerId]);
        let ids = selectedIds;
        if (e.shiftKey) {
          const removing = selectedIds.has(hitLayerId);
          ids = removing
            ? new Set([...selectedIds].filter((id) => !hitIds.has(id)))
            : new Set([...selectedIds, ...hitIds]);
        } else if (!selectedIds.has(hitLayerId)) {
          ids = hitIds;
        }
        setSelectedIds(ids);
        const startLayers = layers.filter((x) => ids.has(x.id) && !x.locked);
        if (!startLayers.length) return;
        dragSnapshotRef.current = docRef.current;
        setDrag({ mode: "move", startPointer: pt, startLayers });
        e.currentTarget.setPointerCapture(e.pointerId);
      } else {
        // Empty-canvas click: start a marquee. Shift extends the current
        // selection; otherwise the marquee replaces it on pointerup.
        if (!e.shiftKey) clearSelection();
        setMarquee({ start: pt, current: pt, additive: e.shiftKey });
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }

    // Text is click-to-place, not drag-to-size: drop a default text layer at
    // the cursor, select it, and fall back to the select tool so the user
    // edits via the sidebar rather than drawing another.
    if (tool === "text") {
      const paint = { fill: fillColor, stroke: strokeColor, strokeWidth };
      const layer = defaultTextLayer(pt.x, pt.y, paint);
      commit((prev) => [...prev, layer]);
      selectOnly(layer.id);
      setTool("select");
      return;
    }

    // Drawing tool
    clearSelection();
    setDrawing({ type: tool, start: pt, current: pt });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e) => {
    if (drag && drag.mode === "pan") {
      const svg = svgRef.current;
      const rect = svg.getBoundingClientRect();
      const sx = drag.startView.w / rect.width;
      const sy = drag.startView.h / rect.height;
      setView({
        x: drag.startView.x - (e.clientX - drag.startClient.x) * sx,
        y: drag.startView.y - (e.clientY - drag.startClient.y) * sy,
        w: drag.startView.w,
        h: drag.startView.h,
      });
      return;
    }
    const pt = clientToSvg(e.clientX, e.clientY);
    if (drawing) {
      const current = e.shiftKey
        ? constrainPoint(drawing.type, drawing.start, pt)
        : pt;
      setDrawing((d) => (d ? { ...d, current } : d));
      return;
    }
    if (marquee) {
      setMarquee((m) => (m ? { ...m, current: pt } : m));
      return;
    }
    if (drag) {
      if (drag.mode === "move") {
        let dx = pt.x - drag.startPointer.x;
        let dy = pt.y - drag.startPointer.y;
        // Snap the dragged block to a smart guide (another layer's edge or
        // center, or a canvas edge or midline) or else to the grid.
        const box = unionBox(drag.startLayers);
        const startById = new Map(drag.startLayers.map((l) => [l.id, l]));
        const others = layers.filter((l) => !startById.has(l.id));
        const snap = (pos, size, page, axis, side) =>
          snapAxis(
            pos,
            size,
            [
              0,
              page / 2,
              page,
              ...others.flatMap((l) => [
                l[axis],
                l[axis] + l[side] / 2,
                l[axis] + l[side],
              ]),
            ],
            SNAP_THRESHOLD * unit
          );
        const xSnap = snap(box.x + dx, box.width, canvasW, "x", "width");
        const ySnap = snap(box.y + dy, box.height, canvasH, "y", "height");
        dx += xSnap.delta;
        dy += ySnap.delta;
        if (gridSize > 0) {
          const toGrid = (v) => Math.round(v / gridSize) * gridSize;
          if (xSnap.guide == null) dx = toGrid(box.x + dx) - box.x;
          if (ySnap.guide == null) dy = toGrid(box.y + dy) - box.y;
        }
        const guides = [];
        if (xSnap.guide != null) guides.push({ axis: "x", value: xSnap.guide });
        if (ySnap.guide != null) guides.push({ axis: "y", value: ySnap.guide });
        setActiveGuides(guides);
        setLayers((prev) =>
          prev.map((l) => {
            const s = startById.get(l.id);
            return s ? { ...l, x: s.x + dx, y: s.y + dy } : l;
          })
        );
      } else if (drag.mode === "scale") {
        // Several layers scale together, about the corner opposite the handle.
        const { box, handle } = drag;
        const to = resizeBox(box, handle, pt.x, pt.y, true);
        const scale = box.width ? to.width / box.width : to.height / box.height;
        const scaled = new Map(
          transformUnit(drag.startLayers, {
            scale,
            origin: {
              x: handle.includes("w") ? box.x + box.width : box.x,
              y: handle.includes("n") ? box.y + box.height : box.y,
            },
          }).map((l) => [l.id, l])
        );
        setLayers((prev) => prev.map((l) => scaled.get(l.id) ?? l));
      } else if (drag.mode === "resize") {
        const sl = drag.startLayer;
        const { lx, ly } = screenToLocal(sl, pt.x, pt.y);
        const h = drag.handle; // 'n','s','e','w','ne','nw','se','sw'
        let {
          x: nx,
          y: ny,
          width: nw,
          height: nh,
        } = resizeBox(sl, h, lx, ly, e.shiftKey);
        // For text layers, resize handles scale font-size uniformly instead
        // of stretching the bbox independently. We derive the scale from
        // whichever axis the active handle drives, then re-measure to snap
        // the bbox to the new content extent.
        let nextFontSize = null;
        if (sl.type === "text") {
          const affectsX = h.includes("e") || h.includes("w");
          const affectsY = h.includes("n") || h.includes("s");
          let scale = 1;
          if (affectsX && affectsY) {
            scale = Math.max(nw / sl.width, nh / sl.height);
          } else if (affectsX) {
            scale = nw / sl.width;
          } else if (affectsY) {
            scale = nh / sl.height;
          }
          nextFontSize = Math.max(4, sl.fontSize * scale);
          const m = measureTextLayer(sl, { fontSize: nextFontSize });
          nw = m.width;
          nh = m.height;
          // Anchor to the opposite edge from the handle so the grabbed
          // corner tracks the pointer.
          nx = h.includes("w") ? sl.x + sl.width - nw : sl.x;
          ny = h.includes("n") ? sl.y + sl.height - nh : sl.y;
        }
        // Keep center stable under rotation when top-left changes. Recompute
        // the original center and new center; shift so rotated center stays
        // put.
        if (sl.rotation) {
          const oldCx = sl.x + sl.width / 2;
          const oldCy = sl.y + sl.height / 2;
          const newCxLocal = nx + nw / 2;
          const newCyLocal = ny + nh / 2;
          const rad = (sl.rotation * Math.PI) / 180;
          const ddx = newCxLocal - oldCx;
          const ddy = newCyLocal - oldCy;
          const sdx = ddx * Math.cos(rad) - ddy * Math.sin(rad);
          const sdy = ddx * Math.sin(rad) + ddy * Math.cos(rad);
          nx += sdx - ddx;
          ny += sdy - ddy;
        }
        setLayers((prev) =>
          prev.map((l) => {
            if (l.id !== drag.layerId) return l;
            const next = { ...l, x: nx, y: ny, width: nw, height: nh };
            if (nextFontSize != null) next.fontSize = nextFontSize;
            return next;
          })
        );
      } else if (drag.mode === "rotate") {
        const sl = drag.startLayer;
        const cx = sl.x + sl.width / 2;
        const cy = sl.y + sl.height / 2;
        const a0 = Math.atan2(
          drag.startPointer.y - cy,
          drag.startPointer.x - cx
        );
        const a1 = Math.atan2(pt.y - cy, pt.x - cx);
        let deg = sl.rotation + ((a1 - a0) * 180) / Math.PI;
        if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        setLayers((prev) =>
          prev.map((l) => (l.id === drag.layerId ? { ...l, rotation: deg } : l))
        );
      }
    }
  };

  const handleCanvasPointerUp = (e) => {
    if (drawing) {
      const { type, start, current } = drawing;
      const x = Math.min(start.x, current.x);
      const y = Math.min(start.y, current.y);
      const w = Math.abs(current.x - start.x);
      const h = Math.abs(current.y - start.y);
      if (w > 2 || h > 2) {
        const paint = { fill: fillColor, stroke: strokeColor, strokeWidth };
        let layer;
        if (type === "line") {
          const { flip, ...box } = lineFromPoints(start, current);
          layer = {
            ...defaultLayerForShape(
              "line",
              box.x,
              box.y,
              box.width,
              box.height,
              paint
            ),
            flip,
          };
        } else {
          layer = defaultLayerForShape(
            type,
            x,
            y,
            Math.max(w, 2),
            Math.max(h, 2),
            paint
          );
        }
        commit((prev) => [...prev, layer]);
        selectOnly(layer.id);
        setTool("select");
      }
      setDrawing(null);
    }
    if (marquee) {
      // Commit the marquee: pick every unlocked layer whose bbox intersects.
      const x1 = Math.min(marquee.start.x, marquee.current.x);
      const y1 = Math.min(marquee.start.y, marquee.current.y);
      const x2 = Math.max(marquee.start.x, marquee.current.x);
      const y2 = Math.max(marquee.start.y, marquee.current.y);
      // Treat a tiny marquee as a deliberate empty click (already cleared).
      if (x2 - x1 > 2 || y2 - y1 > 2) {
        const hit = layers
          .filter(
            (l) =>
              !l.locked &&
              l.x < x2 &&
              l.x + l.width > x1 &&
              l.y < y2 &&
              l.y + l.height > y1
          )
          .map((l) => l.id);
        const ids = expandToGroups(layers, hit);
        if (marquee.additive) for (const id of selectedIds) ids.add(id);
        setSelectedIds(ids);
      }
      setMarquee(null);
    }
    if (drag && dragSnapshotRef.current) {
      // One history entry per drag gesture, regardless of move frame count.
      const snap = dragSnapshotRef.current;
      if (snap !== docRef.current) historyRef.current.record(snap);
      dragSnapshotRef.current = null;
    }
    setDrag(null);
    if (activeGuides.length) setActiveGuides([]);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const startHandleDrag = (handle) => (e) => {
    e.stopPropagation();
    if (!selected || selected.locked) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    dragSnapshotRef.current = docRef.current;
    setDrag({
      mode: "resize",
      layerId: selected.id,
      handle,
      startPointer: pt,
      startLayer: { ...selected },
    });
    svgRef.current.setPointerCapture(e.pointerId);
  };

  const startScaleDrag = (handle) => (e) => {
    e.stopPropagation();
    if (!editable.length) return;
    dragSnapshotRef.current = docRef.current;
    setDrag({
      mode: "scale",
      handle,
      box: unionBox(selectedLayers),
      startLayers: editable,
    });
    svgRef.current.setPointerCapture(e.pointerId);
  };

  const startRotateDrag = (e) => {
    e.stopPropagation();
    if (!selected || selected.locked) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    dragSnapshotRef.current = docRef.current;
    setDrag({
      mode: "rotate",
      layerId: selected.id,
      startPointer: pt,
      startLayer: { ...selected },
    });
    svgRef.current.setPointerCapture(e.pointerId);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDropping(false);
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return;
    const project = files.find((f) => /\.json$/i.test(f.name));
    if (project) openProject(project);
    else placeFiles(files, clientToSvg(e.clientX, e.clientY));
  };

  // Layers panel ops
  const toggleLayer = (id, field) =>
    commit((prev) =>
      prev.map((l) => (l.id === id ? { ...l, [field]: !l[field] } : l))
    );
  const renameLayer = (id, name) =>
    commit(
      (prev) =>
        prev.map((l) => (l.id === id && !l.locked ? { ...l, name } : l)),
      `name-${id}`
    );
  const removeLayer = (id) =>
    commit((prev) => removeLayers(prev, new Set([id])));
  const moveLayer = (id, dir) =>
    commit((prev) => {
      const i = prev.findIndex((l) => l.id === id);
      const j = dir === "up" ? i + 1 : i - 1;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      return reorderLayers(prev, new Set([id]), prev[j].id, dir === "up");
    });
  // Dragging a selected row brings the whole selection along.
  const dropLayer = (id, targetId, above) =>
    commit((prev) =>
      reorderLayers(
        prev,
        selectedIds.has(id) ? selectedIds : new Set([id]),
        targetId,
        above
      )
    );

  // Align unlocked layers to a shared edge of the selection's union bbox;
  // locked ones stay put but still count towards that edge.
  const alignSelected = (edge) => {
    if (selectedLayers.length < 2) return;
    const { x, y, width, height } = unionBox(selectedLayers);
    edit(
      {
        left: () => ({ x }),
        hcenter: (l) => ({ x: x + (width - l.width) / 2 }),
        right: (l) => ({ x: x + width - l.width }),
        top: () => ({ y }),
        vcenter: (l) => ({ y: y + (height - l.height) / 2 }),
        bottom: (l) => ({ y: y + height - l.height }),
      }[edge]
    );
  };

  // Evenly redistribute the selection on one axis: keep the outer two fixed
  // and slot every layer in between at equal center-to-center spacing.
  const distributeSelected = (axis) => {
    if (selectedLayers.length < 3) return;
    const side = axis === "x" ? "width" : "height";
    const center = (l) => l[axis] + l[side] / 2;
    const sorted = selectedLayers.toSorted((a, b) => center(a) - center(b));
    const first = center(sorted[0]);
    const step = (center(sorted.at(-1)) - first) / (sorted.length - 1);
    const slot = new Map(sorted.map((l, i) => [l.id, first + i * step]));
    edit((l) => ({ [axis]: slot.get(l.id) - l[side] / 2 }));
  };

  // Add copies of the selection in a grid or ring; originals and copies end up
  // selected.
  const repeatSelected = (make, options) => {
    if (!editable.length) return;
    const ids = new Set(editable.map((l) => l.id));
    const copies = make(withMasks(layers, ids), options);
    if (!copies.length) return;
    commit((prev) => [...prev, ...copies]);
    selectMany([...ids, ...copies.map((l) => l.id)]);
  };

  // Generative: cycle to the next palette and remap every color that matches
  // the current palette slot-for-slot into the new one.
  const cyclePalette = () =>
    commitDoc((d) => {
      const next = (d.paletteIndex + 1) % PALETTES.length;
      const from = PALETTES[d.paletteIndex].colors;
      const to = PALETTES[next].colors;
      return {
        ...d,
        paletteIndex: next,
        layers: d.layers.map((l) =>
          l.locked ? l : mapLayerColors(l, (c) => remapColor(c, from, to))
        ),
      };
    });

  // Generative: assign a random palette color to each selected layer's fill
  // (or to every layer if nothing is selected). Skips the current fill so
  // the result visibly changes.
  const randomizeColors = () => {
    const palette = PALETTES[paletteIndex].colors;
    commit((prev) =>
      prev.map((l) => {
        if (l.locked || (selectedIds.size && !selectedIds.has(l.id))) return l;
        const options = palette.filter((c) => c !== l.fill);
        return {
          ...l,
          fill: options[Math.floor(Math.random() * options.length)],
        };
      })
    );
  };

  const doExportSvg = () => {
    const svg = buildSvg(doc, {
      fontCss: fontImports(layers.filter((l) => l.visible)),
    });
    downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `${fileName}.svg`);
  };

  // PNG and print need the font files themselves. If they can't be fetched the
  // export stops and says so instead of quietly using a fallback font.
  const withFonts = async (id, what, run) => {
    setBusy(true);
    setNotice(null);
    try {
      let fontCss;
      try {
        fontCss = await embeddedFontCss(layers.filter((l) => l.visible));
      } catch {
        throw new Error(
          "the fonts couldn't be downloaded. Check your connection and try again"
        );
      }
      await run(fontCss);
    } catch (err) {
      setNotice({ id, text: `Couldn't ${what}: ${err.message}.` });
    } finally {
      setBusy(false);
    }
  };

  const doExportPng = (scale) =>
    withFonts("png", "export the PNG", async (fontCss) => {
      const width = Math.round(fit.w * scale);
      const height = Math.round(fit.h * scale);
      const svg = buildSvg(doc, { fontCss, width, height });
      const blob = await rasterize(svg, width, height);
      downloadBlob(blob, `${fileName}${scale > 1 ? `@${scale}x` : ""}.png`);
    });

  const doPrint = (marks) =>
    withFonts("print", "print", (fontCss) =>
      printHtml(buildPrintHtml(doc, { fontCss, marks, title: fileName }))
    );

  const doClear = () => {
    if (!layers.length) return;
    if (window.confirm("Clear all layers?")) {
      commit(() => []);
      clearSelection();
    }
  };

  // Autosave after quiet for 400ms so rapid edits don't hammer localStorage.
  // Leaves out transient UI (selection, editingId, history).
  useEffect(() => {
    const h = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ ...doc, gridSize })
        );
        setNotice((n) => (n?.id === "autosave" ? null : n));
      } catch {
        setNotice({
          id: "autosave",
          text: "This composition is too big to autosave, so a reload would lose recent changes. Use Save to keep it as a project file.",
        });
      }
    }, 400);
    return () => clearTimeout(h);
  }, [doc, gridSize]);

  // In-progress shape preview
  const preview = useMemo(() => {
    if (!drawing) return null;
    const { type, start, current } = drawing;
    const previewFill = fillColor === "none" ? "transparent" : fillColor;
    const previewStroke = strokeColor === "none" ? "#1b1b1b" : strokeColor;
    const lineStroke = strokeColor !== "none" ? strokeColor : fillColor;
    if (type === "line") {
      return (
        <line
          x1={start.x}
          y1={start.y}
          x2={current.x}
          y2={current.y}
          stroke={lineStroke === "none" ? "#1b1b1b" : lineStroke}
          strokeWidth={Math.max(1, strokeWidth || 2)}
          strokeDasharray="4 3"
        />
      );
    }
    const x = Math.min(start.x, current.x);
    const y = Math.min(start.y, current.y);
    const w = Math.abs(current.x - start.x);
    const h = Math.abs(current.y - start.y);
    if (type === "rect")
      return (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill={previewFill}
          opacity="0.6"
          stroke={previewStroke}
          strokeDasharray="4 3"
        />
      );
    if (type === "ellipse")
      return (
        <ellipse
          cx={x + w / 2}
          cy={y + h / 2}
          rx={w / 2}
          ry={h / 2}
          fill={previewFill}
          opacity="0.6"
          stroke={previewStroke}
          strokeDasharray="4 3"
        />
      );
    if (type === "polygon") {
      // Preview uses the default polygon shape (pentagon) inscribed in the
      // in-progress bbox so the user can see what they're about to commit.
      const points = polygonPoints({
        x,
        y,
        width: w,
        height: h,
        sides: 5,
        starRatio: 1,
      });
      return (
        <polygon
          points={points}
          fill={previewFill}
          opacity="0.6"
          stroke={previewStroke}
          strokeDasharray="4 3"
        />
      );
    }
    return null;
  }, [drawing, fillColor, strokeColor, strokeWidth]);

  return (
    <div className="editor">
      <aside className="editor__sidebar sidebar">
        <div className="sidebar__scroll">
          <h1 className="sidebar__title">Postervg</h1>
          <div className="sidebar__section">
            <div className="sidebar__label">Tool</div>
            <div className="sidebar__tools">
              {TOOLS.map((t) => (
                <button
                  key={t.id}
                  className={`sidebar__tool${tool === t.id ? " sidebar__tool--active" : ""}`}
                  onClick={() => setTool(t.id)}
                  title={`${t.label} (${t.key})`}
                >
                  <span className="sidebar__tool-label">{t.label}</span>
                  <span className="sidebar__tool-key">{t.key}</span>
                </button>
              ))}
            </div>
          </div>

          <fieldset
            className="sidebar__fieldset"
            disabled={selectedLayers.length > 0 && !editable.length}
          >
            {selectedLayers.length > 1 && (
              <div className="sidebar__note">
                Editing {editable.length} layers
              </div>
            )}
            {selectedLayers.length > 0 && !editable.length && (
              <div className="sidebar__note">Locked</div>
            )}
            <PaintSection
              selected={selected}
              edit={editPaint}
              fillColor={fillColor}
              setFillColor={setFillColor}
              strokeColor={strokeColor}
              setStrokeColor={setStrokeColor}
              strokeWidth={strokeWidth}
              setStrokeWidth={setStrokeWidth}
              activeTarget={activeTarget}
              setActiveTarget={setActiveTarget}
              palette={PALETTES[paletteIndex].colors.map((value, i) => ({
                name: PALETTE[i]?.name ?? `slot${i}`,
                value,
              }))}
            />

            {selected && (
              <PropertiesSection
                selected={selected}
                editable={editable}
                edit={edit}
              />
            )}
            {selected?.fillGradient && (
              <GradientSection gradient={selected.fillGradient} edit={edit} />
            )}
            {selected?.type === "polygon" && (
              <PolygonSection selected={selected} edit={edit} />
            )}
            {selected?.type === "text" && (
              <TextSection selected={selected} edit={edit} />
            )}
            {(selectedLayers.length > 1 ||
              selected?.groupId ||
              selected?.maskId) && (
              <ArrangeSection
                count={selectedLayers.length}
                canGroup={editable.length > 1}
                canUngroup={editable.some((l) => l.groupId)}
                canMask={!!planMask(layers, selectedIds)}
                canRelease={editable.some((l) => l.maskId || maskIds.has(l.id))}
                onAlign={alignSelected}
                onDistribute={distributeSelected}
                onGroup={() => commit((prev) => groupLayers(prev, selectedIds))}
                onUngroup={() =>
                  commit((prev) => ungroupLayers(prev, selectedIds))
                }
                onMask={() => commit((prev) => applyMask(prev, selectedIds))}
                onRelease={() =>
                  commit((prev) => releaseMask(prev, selectedIds))
                }
              />
            )}
            {selected && (
              <RepeatSection
                onArray={(o) => repeatSelected(repeatGrid, o)}
                onRadial={(o) => repeatSelected(repeatRing, o)}
              />
            )}
          </fieldset>

          <div className="sidebar__spacer" />

          <GenerativeSection
            paletteIndex={paletteIndex}
            selectedCount={selectedLayers.length}
            onCyclePalette={cyclePalette}
            onRandomizeColors={randomizeColors}
            onVariations={() => setVariationsOpen(true)}
            canVary={layers.length > 0}
          />

          <CanvasSection
            doc={doc}
            onChange={(patch, key) =>
              commitDoc((d) => ({ ...d, ...patch }), key)
            }
            gridSize={gridSize}
            setGridSize={setGridSize}
          />

          <FileSection
            onPlace={(files) => placeFiles(files)}
            onSave={saveProject}
            onOpen={openProject}
            onClear={doClear}
            scale={scale}
            setScale={setScale}
            marks={marks}
            setMarks={setMarks}
          />
        </div>
        <ExportFooter
          busy={busy}
          onSvg={doExportSvg}
          onPng={() => doExportPng(scale)}
          onPrint={() => doPrint(marks)}
        />
      </aside>

      <main
        className={`editor__canvas-wrap${dropping ? " editor__canvas-wrap--dropping" : ""}`}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDropping(true);
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={handleDrop}
      >
        <svg
          ref={svgRef}
          className="canvas"
          viewBox={`${viewport.x} ${viewport.y} ${viewport.w} ${viewport.h}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onDoubleClick={(e) => {
            const hit = e.target.closest("[data-layer-id]")?.dataset?.layerId;
            if (!hit) return;
            const l = layers.find((x) => x.id === hit);
            if (l && l.type === "text" && !l.locked) {
              setEditingId(hit);
              selectOnly(hit);
            }
          }}
          style={{
            cursor: spaceHeld
              ? drag?.mode === "pan"
                ? "grabbing"
                : "grab"
              : tool === "select"
                ? "default"
                : "crosshair",
          }}
        >
          <rect
            {...{ x: fit.x, y: fit.y, width: fit.w, height: fit.h }}
            fill={canvasBg}
            stroke="#1b1b1b"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          {gridSize > 0 && (
            <>
              <defs>
                <pattern
                  id="pvg-grid"
                  width={gridSize}
                  height={gridSize}
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="0" cy="0" r="0.9" fill="rgba(27,27,27,0.35)" />
                </pattern>
              </defs>
              <rect
                x="0"
                y="0"
                width={canvasW}
                height={canvasH}
                fill="url(#pvg-grid)"
                pointerEvents="none"
              />
            </>
          )}
          {layers.map((l) =>
            // While inline-editing a text layer the editor replaces its glyphs.
            // A mask shows only through what it clips.
            l.id === editingId || maskIds.has(l.id) ? null : (
              <LayerNode key={l.id} layer={l} mask={layerById.get(l.maskId)} />
            )
          )}
          {bleed > 0 && (
            <rect
              width={canvasW}
              height={canvasH}
              fill="none"
              stroke="#cc4722"
              strokeWidth="1"
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}
          {editingId &&
            (() => {
              const l = layerById.get(editingId);
              if (!l || l.type !== "text") return null;
              const { cx, cy } = bboxCenter(l);
              return (
                <foreignObject
                  x={l.x}
                  y={l.y}
                  // Give the editor some slack so the caret + growing text
                  // aren't clipped by the layer's current bbox.
                  width={Math.max(l.width + 200, 200)}
                  height={Math.max(l.height + 80, 80)}
                  transform={
                    l.rotation ? `rotate(${l.rotation} ${cx} ${cy})` : undefined
                  }
                  style={{ overflow: "visible" }}
                >
                  <InlineTextEditor
                    layer={l}
                    commit={commit}
                    onExit={() => setEditingId(null)}
                  />
                </foreignObject>
              );
            })()}
          {preview}
          {activeGuides.map((g, i) =>
            g.axis === "x" ? (
              <line
                key={`gx${i}`}
                x1={g.value}
                y1={0}
                x2={g.value}
                y2={canvasH}
                stroke="#cc4722"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            ) : (
              <line
                key={`gy${i}`}
                x1={0}
                y1={g.value}
                x2={canvasW}
                y2={g.value}
                stroke="#cc4722"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            )
          )}
          {selectedLayers.length === 1 && (
            <SelectionOverlay
              layer={selected}
              unit={unit}
              onHandle={startHandleDrag}
              onRotate={startRotateDrag}
            />
          )}
          {selectedLayers.length > 1 && (
            <MultiSelectionOutline
              layers={selectedLayers}
              unit={unit}
              onHandle={startScaleDrag}
            />
          )}
          {marquee &&
            (() => {
              const x = Math.min(marquee.start.x, marquee.current.x);
              const y = Math.min(marquee.start.y, marquee.current.y);
              const w = Math.abs(marquee.current.x - marquee.start.x);
              const h = Math.abs(marquee.current.y - marquee.start.y);
              return (
                <rect
                  className="marquee"
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  fill="rgba(148, 219, 255, 0.18)"
                  stroke="#1b1b1b"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
              );
            })()}
        </svg>
        {dropping && (
          <div className="editor__drop-overlay">
            DROP IMAGES, SVGS OR A PROJECT
          </div>
        )}
        {notice && (
          <div className="editor__notice" role="alert">
            <span>{notice.text}</span>
            <button
              className="panel__icon"
              onClick={() => setNotice(null)}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}
      </main>

      <LayersPanel
        layers={layers}
        selectedIds={selectedIds}
        maskIds={maskIds}
        onSelect={(id, extend) => (extend ? selectToggle(id) : selectOnly(id))}
        onToggle={toggleLayer}
        onRename={renameLayer}
        onRemove={removeLayer}
        onMove={moveLayer}
        onReorder={dropLayer}
      />

      {variationsOpen && (
        <VariationsDialog
          doc={doc}
          seed={variationSeed}
          setSeed={setVariationSeed}
          onPick={(next) => {
            commitDoc(() => next);
            setVariationsOpen(false);
          }}
          onClose={() => setVariationsOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
