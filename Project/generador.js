const $ = id => document.getElementById(id);
let items = []; // { name, url, img }
let gifUrl = null;

/* ---------- Lista de imágenes ---------- */
function render() {
  const lista = $('list');
  lista.innerHTML = '';
  items.forEach((it, i) => {
    const fila = document.createElement('div');
    fila.className = 'it';
    const im = document.createElement('img');
    im.src = it.url;
    const nombre = document.createElement('span');
    nombre.textContent = (i + 1) + '. ' + it.name;
    fila.append(im, nombre);
    [
      ['↑', () => mover(i, -1), i === 0],
      ['↓', () => mover(i, 1), i === items.length - 1],
      ['✕', () => { items.splice(i, 1); render(); }, false]
    ].forEach(([txt, fn, off]) => {
      const b = document.createElement('button');
      b.textContent = txt; b.disabled = off; b.onclick = fn;
      fila.append(b);
    });
    lista.append(fila);
  });
  $('go').disabled = items.length < 1;
}

function mover(i, dir) {
  const j = i + dir;
  [items[i], items[j]] = [items[j], items[i]];
  render();
}

function agregar(files) {
  [...files].filter(f => f.type.startsWith('image/')).forEach(f => {
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => { items.push({ name: f.name, url, img }); render(); };
    img.src = url;
  });
}

const drop = $('drop');
drop.onclick = () => $('file').click();
$('file').onchange = e => { agregar(e.target.files); e.target.value = ''; };
['dragenter', 'dragover'].forEach(ev =>
  drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('on'); }));
['dragleave', 'drop'].forEach(ev =>
  drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('on'); }));
drop.addEventListener('drop', e => agregar(e.dataTransfer.files));
$('d').oninput = e => $('dv').textContent = (+e.target.value).toFixed(1);

/* ---------- Paleta de colores (median cut) ---------- */
function crearPaleta(frames) {
  const px = [];
  let total = 0;
  frames.forEach(f => total += f.length / 4);
  const salto = Math.max(1, Math.floor(total / 50000));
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

/* ---------- Codificador GIF (LZW) ---------- */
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

function codificarGif(w, h, pal, frames, delayCs, loop) {
  const b = [];
  const w16 = v => b.push(v & 255, (v >> 8) & 255);
  [..."GIF89a"].forEach(c => b.push(c.charCodeAt(0)));
  w16(w); w16(h); b.push(0xF7, 0, 0);
  for (let i = 0; i < 768; i++) b.push(pal[i]);
  if (loop) {
    b.push(0x21, 0xFF, 11);
    [..."NETSCAPE2.0"].forEach(c => b.push(c.charCodeAt(0)));
    b.push(3, 1, 0, 0, 0);
  }
  frames.forEach(f => {
    b.push(0x21, 0xF9, 4, 0x04); w16(delayCs); b.push(0, 0);
    b.push(0x2C); w16(0); w16(0); w16(w); w16(h); b.push(0, 8);
    const data = lzw(f);
    for (let i = 0; i < data.length; i += 255) {
      const trozo = data.slice(i, i + 255);
      b.push(trozo.length);
      for (const x of trozo) b.push(x);
    }
    b.push(0);
  });
  b.push(0x3B);
  return new Blob([new Uint8Array(b)], { type: 'image/gif' });
}

/* ---------- Generar ---------- */
const pausa = () => new Promise(r => setTimeout(r, 0));

$('go').onclick = async () => {
  if (!items.length) return;
  const btn = $('go'), st = $('st');
  btn.disabled = true;
  $('out').hidden = true;
  try {
    const W = +$('w').value, primera = items[0].img;
    const H = Math.round(W * primera.naturalHeight / primera.naturalWidth / 2) * 2;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const cx = cv.getContext('2d', { willReadFrequently: true });

    const crudos = [];
    for (let i = 0; i < items.length; i++) {
      st.textContent = `Preparando imagen ${i + 1} de ${items.length}…`;
      await pausa();
      const im = items[i].img;
      const s = Math.min(W / im.naturalWidth, H / im.naturalHeight);
      const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
      cx.fillStyle = '#000';
      cx.fillRect(0, 0, W, H);
      cx.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
      crudos.push(cx.getImageData(0, 0, W, H).data);
    }

    st.textContent = 'Calculando colores…';
    await pausa();
    const { pal, count } = crearPaleta(crudos);
    const cache = new Int16Array(32768).fill(-1);
    const indexados = [];
    for (let i = 0; i < crudos.length; i++) {
      st.textContent = `Convirtiendo cuadro ${i + 1} de ${crudos.length}…`;
      await pausa();
      indexados.push(indexar(crudos[i], pal, count, cache));
    }

    st.textContent = 'Armando el GIF…';
    await pausa();
    const blob = codificarGif(W, H, pal, indexados, Math.round(+$('d').value * 100), $('loop').checked);

    if (gifUrl) URL.revokeObjectURL(gifUrl);
    gifUrl = URL.createObjectURL(blob);
    $('res').src = gifUrl;
    $('dl').href = gifUrl;
    $('out').hidden = false;
    st.textContent = `Listo: ${items.length} imágenes, ${(blob.size / 1024).toFixed(0)} KB.`;
  } catch (e) {
    st.textContent = 'Algo falló: ' + e.message;
  }
  btn.disabled = false;
};
