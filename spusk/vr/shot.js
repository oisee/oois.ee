// A screenshot from inside the headset, for any WebGL 2 page; nothing here knows the page.
//   takeShot(gl, { x, y, w, h }, tag[, { url, type, quality }]) -> Promise<{ ok, name, ... }> | null
//     Call it right after an eye was drawn, with that framebuffer still bound: only the readPixels happens in the frame; the flip, the
//     JPEG (OffscreenCanvas.convertToBlob, quality 0.92) and the POST to `shots?tag=` (relative, next to `runs`) come after it.
//     Returns null, and does nothing, while the previous shot is still being sent.  The answer also carries w, h, bytes and the mean
//     brightness (0..255) of the picture.
//   shotPressed(session[, button = 4]) -> true once per press of A or X (edge-triggered, either hand).
//   shotBusy() -> true while a shot is being sent.
let sending = null;
const held = new WeakMap();
export const shotBusy = () => !!sending;
export const cleanTag = t => String(t || 'shot').replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 80) || 'shot';

export function takeShot(gl, rect, tag, opt = {}) {
  if (sending) return null;
  const { x = 0, y = 0, w, h } = rect, px = new Uint8Array(w * h * 4);
  gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  sending = (async () => {
    try {
      await new Promise(r => setTimeout(r, 0));                 // out of the frame
      const img = new ImageData(w, h), row = w * 4; let sum = 0;
      for (let j = 0; j < h; j++) { const src = (h - 1 - j) * row; img.data.set(px.subarray(src, src + row), j * row); }
      for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;   // GL alpha means nothing in a picture
      const type = opt.type || 'image/jpeg';
      let blob;
      if (typeof OffscreenCanvas !== 'undefined') { const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(img, 0, 0); blob = await c.convertToBlob({ type, quality: opt.quality ?? 0.92 }); }
      else { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(img, 0, 0); blob = await new Promise(r => c.toBlob(r, type, opt.quality ?? 0.92)); }
      const res = await fetch(`${opt.url || 'shots'}?tag=${encodeURIComponent(cleanTag(tag))}`, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type } });
      const o = await res.json().catch(() => ({ ok: false, error: 'answer was not JSON' }));
      return { ...o, ok: res.ok && o.ok !== false, w, h, bytes: blob.size, mean: +(sum / (w * h * 3)).toFixed(1) };
    } catch (e) { return { ok: false, error: String(e?.message || e) }; }
    finally { sending = null; }
  })();
  return sending;
}

// A or X on Quest Touch controllers (gamepad.buttons[4]); B/Y is 5, the stick click 3.  Hands without a gamepad are skipped.
export function shotPressed(session, button = 4) {
  let now = false;
  for (const src of session.inputSources || []) {
    const b = src.gamepad?.buttons?.[button], down = !!b?.pressed, was = held.get(src) || false;
    held.set(src, down); if (down && !was) now = true;
  }
  return now;
}
