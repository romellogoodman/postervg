// Browser file plumbing: reading pictures in, sending files and prints out.

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("the image couldn't be read"));
    img.src = src;
  });
}

const DATA_TYPES = /^image\/(png|jpeg|gif|webp|avif|bmp)$/;

// A raster file as { src: data URL, width, height }. Rejects anything the
// browser can't display.
export async function readImageFile(file) {
  if (!DATA_TYPES.test(file.type)) throw new Error("unsupported image type");
  const src = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
  const img = await loadImage(src);
  return { src, width: img.naturalWidth, height: img.naturalHeight };
}

// Canvas limits in Chrome and Firefox are close to these; past them a canvas
// silently comes out blank.
const MAX_SIDE = 16384;
const MAX_AREA = 16384 * 16384;

export async function rasterize(svg, width, height) {
  if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_AREA)
    throw new Error(
      `${width}×${height} pixels is more than the browser can draw. Pick a smaller scale`
    );
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = await loadImage(url);
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("the browser couldn't make a canvas that size");
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("the browser ran out of room for the image");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Open the print dialog on a standalone page held in a hidden iframe.
export async function printHtml(html) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:800px;height:600px;border:0";
  await new Promise((resolve) => {
    frame.onload = resolve;
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
  await frame.contentDocument.fonts.ready;
  frame.contentWindow.addEventListener("afterprint", () =>
    setTimeout(() => frame.remove())
  );
  frame.contentWindow.focus();
  frame.contentWindow.print();
}
