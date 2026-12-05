/* Codificador GIF sin dependencias. Basado en el generador.js original del
   proyecto (paleta median-cut + LZW), adaptado para: retraso por cuadro y
   reporte de progreso. Uso:
     const blob = await GifEncoder.encode(framesRGBA, w, h, delaysCs, { loop, onProgress }) */
(function () {
  const pausa = () => new Promise(r => setTimeout(r, 0));

  function crearPaleta(frames) {
    const px = [];
    let total = 0;
    frames.forEach(f => total += f.length / 4);
    const salto = Math.max(1, Math.floor(total / 60000));
    frames.forEach(f => {
      for (let i = 0; i < f.length; i += 4 * salto)
        px.push((f[i] << 16) | (f[i + 1] << 8) | f[i + 2]);
    });
    const arr = Uint32Array.from(px);
    const cajas = [[0, arr.length]];
    const canal = (v, c) => (v >> (16 - 8 * c)) & 255;
    const rango = ([s, e]) => {
      const min = [255, 255, 255], max = [0, 0, 0];
      for (let i = s; i < e; i++)
        for (let c = 0; c < 3; c++) {
          const v = canal(arr[i], c);
          if (v < min[c]) min[c] = v;
          if (v > max[c]) max[c] = v;
        }
      let mejor = 0;
      for (let c = 1; c < 3; c++)
        if (max[c] - min[c] > max[mejor] - min[mejor]) mejor = c;
      return [mejor, max[mejor] - min[mejor]];
    };
    while (cajas.length < 256) {
      let bi = -1, bs = 0, bc = 0;
      cajas.forEach((b, i) => {
        const n = b[1] - b[0];
        if (n < 2) return;
        const [c, rg] = rango(b);
        const score = rg * Math.sqrt(n);
        if (rg > 0 && score > bs) { bs = score; bi = i; bc = c; }
      });
      if (bi < 0) break;
      const [s, e] = cajas[bi];
      arr.subarray(s, e).sort((a, b) => canal(a, bc) - canal(b, bc));
      const m = (s + e) >> 1;
      cajas.splice(bi, 1, [s, m], [m, e]);
    }
    const pal = new Uint8Array(768);
    cajas.forEach((b, i) => {
      let r = 0, g = 0, bl = 0;
      const n = b[1] - b[0] || 1;
      for (let k = b[0]; k < b[1]; k++) {
        r += (arr[k] >> 16) & 255; g += (arr[k] >> 8) & 255; bl += arr[k] & 255;
      }
      pal[i * 3] = r / n; pal[i * 3 + 1] = g / n; pal[i * 3 + 2] = bl / n;
    });
    return { pal, count: cajas.length };
  }

  function indexar(data, pal, count, cache) {
    const out = new Uint8Array(data.length / 4);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      let v = cache[key];
      if (v < 0) {
        const r = (data[i] & 248) | 4, g = (data[i + 1] & 248) | 4, b = (data[i + 2] & 248) | 4;
        let mejor = 0, md = 1e9;
        for (let c = 0; c < count; c++) {
          const dr = r - pal[c * 3], dg = g - pal[c * 3 + 1], db = b - pal[c * 3 + 2];
          const d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
          if (d < md) { md = d; mejor = c; }
        }
        cache[key] = v = mejor;
      }
      out[p] = v;
    }
    return out;
  }

  function lzw(px) {
    const clear = 256, eoi = 257;
    const out = [];
    let cur = 0, bits = 0, size = 9, next = 258, dict = new Map();
    const put = c => {
      cur |= c << bits; bits += size;
      while (bits >= 8) { out.push(cur & 255); cur >>= 8; bits -= 8; }
    };
    put(clear);
    let pre = px[0];
    for (let i = 1; i < px.length; i++) {
      const k = px[i], key = (pre << 8) | k, v = dict.get(key);
      if (v !== undefined) { pre = v; continue; }
      put(pre);
      if (next === 4096) { put(clear); dict = new Map(); size = 9; next = 258; }
      else { if (next >= (1 << size)) size++; dict.set(key, next++); }
      pre = k;
    }
    put(pre); put(eoi);
    if (bits > 0) out.push(cur & 255);
    return out;
  }

  async function encode(frames, w, h, delaysCs, opts = {}) {
    const loop = opts.loop !== false;
    const prog = opts.onProgress || (() => {});
    const total = frames.length * 2 + 1;
    let hecho = 0;
    const avanza = async () => { prog(++hecho / total); await pausa(); };

    const { pal, count } = crearPaleta(frames);
    await avanza();
    const cache = new Int16Array(32768).fill(-1);
    const idx = [];
    for (const f of frames) { idx.push(indexar(f, pal, count, cache)); await avanza(); }

    const partes = [];
    const b = [];
    const w16 = v => b.push(v & 255, (v >> 8) & 255);
    [...'GIF89a'].forEach(c => b.push(c.charCodeAt(0)));
    w16(w); w16(h); b.push(0xF7, 0, 0);
    for (let i = 0; i < 768; i++) b.push(pal[i]);
    if (loop) {
      b.push(0x21, 0xFF, 11);
      [...'NETSCAPE2.0'].forEach(c => b.push(c.charCodeAt(0)));
      b.push(3, 1, 0, 0, 0);
    }
    partes.push(new Uint8Array(b));
    for (let n = 0; n < idx.length; n++) {
      const c = [];
      const c16 = v => c.push(v & 255, (v >> 8) & 255);
      c.push(0x21, 0xF9, 4, 0x04); c16(delaysCs[n] || 200); c.push(0, 0);
      c.push(0x2C); c16(0); c16(0); c16(w); c16(h); c.push(0, 8);
      const data = lzw(idx[n]);
      for (let i = 0; i < data.length; i += 255) {
        const trozo = data.slice(i, i + 255);
        c.push(trozo.length);
        for (const x of trozo) c.push(x);
      }
      c.push(0);
      partes.push(new Uint8Array(c));
      await avanza();
    }
    partes.push(new Uint8Array([0x3B]));
    return new Blob(partes, { type: 'image/gif' });
  }

  window.GifEncoder = { encode };
})();
