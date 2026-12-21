// Undo/redo stacks for document snapshots. Entries recorded with the same
// `key` in quick succession (a slider drag, a typing burst) collapse into one
// step; `held` keeps a burst open while the pointer is still down.
const BURST_MS = 1000;
const MAX_ENTRIES = 200;

export function createHistory() {
  let past = [];
  let future = [];
  let lastKey = null;
  let lastAt = 0;
  return {
    record(prev, key = null, now = Date.now(), held = false) {
      const merge = key && key === lastKey && (held || now - lastAt < BURST_MS);
      if (!merge) past = [...past, prev].slice(-MAX_ENTRIES);
      future = [];
      lastKey = key;
      lastAt = now;
    },
    breakBurst() {
      lastKey = null;
    },
    undo(current) {
      lastKey = null;
      if (!past.length) return null;
      const prev = past[past.length - 1];
      past = past.slice(0, -1);
      future = [current, ...future];
      return prev;
    },
    redo(current) {
      lastKey = null;
      if (!future.length) return null;
      const next = future[0];
      future = future.slice(1);
      past = [...past, current];
      return next;
    },
  };
}
