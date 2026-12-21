// Imported SVGs share one document with the editor and with each other, so a
// `.st0` or `#a` in one file would restyle or repaint another. This rewrites a
// fragment so its classes, ids and stylesheet rules only reach itself.
// Applied at render/export time with the layer id as prefix, which also keeps
// duplicates apart and covers drafts saved before scoping existed.

const IDENT = "(?:\\\\[0-9a-fA-F]{1,6}\\s?|\\\\.|[-\\w\\u0080-\\uffff])+";
const URL_REF = /url\(\s*(["']?)#([^"')]+)\1\s*\)/g;

const scopeUrls = (s, prefix) =>
  s.replace(URL_REF, (_, q, id) => `url(${q}#${prefix}-${id.trim()}${q})`);

const scopeWords = (s, prefix) =>
  s
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${prefix}-${w}`)
    .join(" ");

// Index of the matching `}` for the `{` at `open`, ignoring strings.
function blockEnd(css, open) {
  let depth = 0;
  let quote = null;
  for (let i = open; i < css.length; i++) {
    const c = css[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  return css.length;
}

// Next `{` or `;` at the top level, ignoring strings and parentheses.
function preludeEnd(css, from) {
  let quote = null;
  let parens = 0;
  for (let i = from; i < css.length; i++) {
    const c = css[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "(") parens++;
    else if (c === ")") parens--;
    else if (parens <= 0 && (c === "{" || c === ";")) return i;
  }
  return css.length;
}

function splitSelectors(list) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    if ("([".includes(list[i])) depth++;
    else if (")]".includes(list[i])) depth--;
    else if (list[i] === "," && depth === 0) {
      out.push(list.slice(start, i));
      start = i + 1;
    }
  }
  out.push(list.slice(start));
  return out;
}

function scopeSelector(selector, prefix) {
  const sel = selector.trim();
  if (!sel) return sel;
  let named = false;
  const token = new RegExp(`\\[[^\\]]*\\]|([.#])(${IDENT})`, "g");
  const out = sel.replace(token, (m, sigil, name) => {
    if (sigil) {
      named = true;
      return `${sigil}${prefix}-${name}`;
    }
    return m.replace(
      /^\[\s*(id|class)\s*(=|\^=|\|=)\s*(["']?)([^"'\]]*)\3/,
      (_, attr, op, q, v) => `[${attr}${op}${q}${prefix}-${v}${q}`
    );
  });
  if (named) return out;
  // Type, universal and attribute selectors have no name to prefix, so pin
  // them under the layer's root instead.
  const root = out.match(/^(svg|:root)(?![-\w])(.*)$/s);
  if (root) {
    const pinned = `.${prefix}${root[2]}`;
    return root[2].trim() || root[1] === ":root"
      ? pinned
      : `${pinned}, .${prefix} svg`;
  }
  return `.${prefix} ${out}`;
}

export function scopeCss(css, prefix) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--|-->/g, "");
  const frames = [
    ...src.matchAll(new RegExp(`@(?:-\\w+-)?keyframes\\s+(${IDENT})`, "g")),
  ].map((m) => m[1]);
  const scopeDecls = (body) => {
    let out = scopeUrls(body, prefix);
    if (frames.length)
      out = out.replace(
        /((?:-\w+-)?animation(?:-name)?\s*:)([^;}]*)/g,
        (_, prop, value) =>
          prop +
          value.replace(new RegExp(IDENT, "g"), (w) =>
            frames.includes(w) ? `${prefix}-${w}` : w
          )
      );
    return out;
  };
  const walk = (text) => {
    let out = "";
    let i = 0;
    while (i < text.length) {
      const end = preludeEnd(text, i);
      const prelude = text.slice(i, end);
      if (end >= text.length || text[end] === ";") {
        out += prelude + (text[end] ?? "");
        i = end + 1;
        continue;
      }
      const close = blockEnd(text, end);
      const body = text.slice(end + 1, close);
      const at = prelude.trim().match(/^@(?:-\w+-)?([\w-]+)/)?.[1];
      if (at === "keyframes") {
        out += `${prelude.replace(/(keyframes\s+)/, `$1${prefix}-`)}{${body}}`;
      } else if (["media", "supports", "layer", "container"].includes(at)) {
        out += `${prelude}{${walk(body)}}`;
      } else if (at) {
        out += `${prelude}{${scopeDecls(body)}}`;
      } else {
        const lead = prelude.match(/^\s*/)[0];
        const selectors = splitSelectors(prelude)
          .map((s) => scopeSelector(s, prefix))
          .join(", ");
        out += `${lead}${selectors}{${scopeDecls(body)}}`;
      }
      i = close + 1;
    }
    return out;
  };
  return walk(src);
}

function scopeAttr(name, value, prefix) {
  const n = name.toLowerCase();
  if (n === "id") return `${prefix}-${value}`;
  if (n === "class") return scopeWords(value, prefix);
  if (n === "href" || n === "xlink:href")
    return value.startsWith("#") ? `#${prefix}-${value.slice(1)}` : value;
  if (/^aria-(labelledby|describedby|controls|owns|details)$/.test(n))
    return scopeWords(value, prefix);
  return value.includes("url(") ? scopeUrls(value, prefix) : value;
}

// Scope a fragment plus the attributes of the <svg> it came from. The result
// is well-formed XML, so it can go into an exported file as is.
export function scopeSvg(innerHtml, rootAttrs, prefix) {
  const tpl = document.createElement("template");
  tpl.innerHTML = `<svg xmlns:xlink="http://www.w3.org/1999/xlink">${innerHtml ?? ""}</svg>`;
  const root = tpl.content.querySelector("svg");
  let hasStyle = false;
  for (const el of root.querySelectorAll("*")) {
    for (const a of [...el.attributes]) {
      const v = scopeAttr(a.name, a.value, prefix);
      if (v !== a.value) a.value = v;
    }
    if (el.localName === "style") {
      hasStyle = true;
      el.textContent = scopeCss(el.textContent, prefix);
    }
  }
  const attrs = {};
  for (const [k, v] of Object.entries(rootAttrs ?? {}))
    attrs[k] = scopeAttr(k, String(v), prefix);
  if (hasStyle) attrs.class = [prefix, attrs.class].filter(Boolean).join(" ");
  const xml = new XMLSerializer();
  const content = [...root.childNodes]
    .map((n) => xml.serializeToString(n))
    .join("")
    .replaceAll(' xmlns="http://www.w3.org/2000/svg"', "");
  return { content, attrs };
}

// Dragging re-renders a layer every frame; its markup rarely changes.
const cache = new Map();
export function scopedLayer(layer) {
  const hit = cache.get(layer.id);
  if (
    hit &&
    hit.source === layer.svgContent &&
    hit.rootAttrs === layer.rootAttrs
  )
    return hit.result;
  const result = scopeSvg(layer.svgContent, layer.rootAttrs, layer.id);
  cache.set(layer.id, {
    source: layer.svgContent,
    rootAttrs: layer.rootAttrs,
    result,
  });
  return result;
}
