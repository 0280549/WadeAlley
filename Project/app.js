/* Storytelling Game · app principal (sin dependencias ni servidor).
   Pantallas (según Figma "Prueba00"):
     #/            INICIO      → Play / Create
     #/play        MENU        → historias para jugar
     #/create      MENU_CREADOR→ mis historias (crear / editar / compartir)
     #/edit/<id>   MENU editor → escenas, decisiones, guardar / descartar
     #/s/<datos>   PARTIDA     → historia comprimida dentro del enlace
   La historia sigue historia.schema.json y viaja comprimida (deflate + base64url) en la URL. */
(() => {
  'use strict';
  const C = window.CATALOG;
  const EX = window.EXAMPLES || [];
  const app = document.getElementById('app');

  /* ---------------- utilidades ---------------- */
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'style') Object.assign(e.style, v);
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k in e && typeof v !== 'string') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  }
  const clon = o => JSON.parse(JSON.stringify(o));
  const slug = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  let toastT;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
  }
  const ir = h => { if (location.hash === h) ruta(); else location.hash = h; };

  /* ---------------- assets ---------------- */
  const src = k => (window.ASSET_DATA && window.ASSET_DATA[k]) || `assets/${k}.webp`;
  const bgSrc = id => src('backgrounds/' + id);
  const bodySrc = ch => src(`characters/${ch}_body`);
  const headSrc = (ch, ex) => src(`characters/${ch}_${ex}`);
  const personaje = id => C.characters.find(c => c.id === id);
  const fondo = id => C.backgrounds.find(b => b.id === id);
  const prop = id => C.props.find(p => p.id === id);

  /* ---------------- almacenamiento local (solo para el Creador) ---------------- */
  const KEY = 'storytelling.mis-historias';
  const leerMias = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const guardarMias = o => localStorage.setItem(KEY, JSON.stringify(o));
  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------------- formato del enlace ---------------- */
  function limpiar(st) {
    const out = { v: 1, title: (st.title || '').trim(), lang: 'en', start: st.start, scenes: {} };
    for (const [id, s] of Object.entries(st.scenes)) {
      const n = { bg: s.bg, ch: s.ch, ex: s.ex, tx: (s.tx || '').trim() };
      if (s.props && s.props.length) n.props = [...new Set(s.props)];
      if (s.ending) n.ending = { id: (s.ending.id || slug(s.ending.label) || 'end').slice(0, 40), label: (s.ending.label || '').trim() };
      else n.choices = (s.choices || []).map(c => ({ tx: (c.tx || '').trim(), to: c.to }));
      out.scenes[id] = n;
    }
    return out;
  }
  const b64u = bytes => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const unb64u = t => {
    t = t.replace(/-/g, '+').replace(/_/g, '/');
    while (t.length % 4) t += '=';
    return Uint8Array.from(atob(t), c => c.charCodeAt(0));
  };
  async function empacar(st) {
    const datos = new TextEncoder().encode(JSON.stringify(limpiar(st)));
    const flujo = new Blob([datos]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return b64u(new Uint8Array(await new Response(flujo).arrayBuffer()));
  }
  async function desempacar(txt) {
    const flujo = new Blob([unb64u(txt)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return JSON.parse(await new Response(flujo).text());
  }
  const baseUrl = () => location.href.split('#')[0];
  const enlaceDe = datos => `${baseUrl()}#/s/${datos}`;
  function datosDeEnlace(txt) {
    const m = String(txt || '').trim().match(/#\/s\/([A-Za-z0-9_-]+)/);
    return m ? m[1] : (/^[A-Za-z0-9_-]{20,}$/.test(String(txt).trim()) ? String(txt).trim() : null);
  }

  /* ---------------- validación (reglas de historia.schema.json + catálogo) ---------------- */
  function validar(st) {
    const r = [];
    const E = (sc, msg) => r.push({ lvl: 'e', sc, msg }), W = (sc, msg) => r.push({ lvl: 'w', sc, msg });
    if (!st || typeof st !== 'object' || typeof st.scenes !== 'object' || !st.scenes) return [{ lvl: 'e', sc: null, msg: 'La historia no tiene un formato válido.' }];
    if (st.v !== 1) W(null, 'Versión de formato desconocida.');
    if (!(st.title || '').trim()) E(null, 'Falta el título de la historia.');
    else if (st.title.length > 80) E(null, 'El título pasa de 80 caracteres.');
    const sc = st.scenes, ids = Object.keys(sc);
    if (!ids.length) E(null, 'La historia no tiene escenas.');
    if (!sc[st.start]) E(null, 'La escena inicial no existe.');
    for (const id of ids) {
      const s = sc[id];
      if (!fondo(s.bg)) E(id, 'Elige un escenario.');
      const ch = personaje(s.ch);
      if (!ch) E(id, 'Elige un personaje.');
      else if (!ch.expressions.includes(s.ex)) E(id, 'Esa expresión no existe para el personaje.');
      if (!(s.tx || '').trim()) E(id, 'Falta el texto de la escena.');
      else if (s.tx.length > 400) E(id, 'El texto pasa de 400 caracteres.');
      (s.props || []).forEach(p => { if (!prop(p)) W(id, `Prop desconocido: ${p}`); });
      if (s.ending && s.choices) E(id, 'Una escena no puede tener decisiones y final a la vez.');
      else if (s.ending) {
        if (!(s.ending.label || '').trim()) E(id, 'Ponle nombre al final.');
        else if (s.ending.label.length > 60) E(id, 'El nombre del final pasa de 60 caracteres.');
      } else if (Array.isArray(s.choices) && s.choices.length === 2) {
        s.choices.forEach((c, i) => {
          const L = 'AB'[i];
          if (!(c.tx || '').trim()) E(id, `Falta el texto de la decisión ${L}.`);
          else if (c.tx.length > 120) E(id, `La decisión ${L} pasa de 120 caracteres.`);
          if (!c.to) E(id, `La decisión ${L} no tiene escena destino.`);
          else if (!sc[c.to]) E(id, `La decisión ${L} lleva a una escena que no existe.`);
          else if (c.to === id) W(id, `La decisión ${L} regresa a la misma escena.`);
        });
      } else E(id, 'Necesita exactamente dos decisiones o ser un final.');
    }
    if (sc[st.start]) {
      const vis = new Set([st.start]), cola = [st.start];
      while (cola.length) (sc[cola.shift()].choices || []).forEach(c => { if (sc[c.to] && !vis.has(c.to)) { vis.add(c.to); cola.push(c.to); } });
      ids.filter(i => !vis.has(i)).forEach(i => W(i, 'Ninguna decisión lleva a esta escena.'));
      const finales = new Set([...vis].filter(i => sc[i].ending).map(i => sc[i].ending.label || i));
      if (!finales.size) E(null, 'La historia necesita al menos un final.');
      else if (finales.size < 2) W(null, 'Se recomiendan dos finales distintos; por ahora hay uno.');
      const llega = new Set(ids.filter(i => sc[i].ending));
      let cambio = true;
      while (cambio) {
        cambio = false;
        for (const i of ids) if (!llega.has(i) && (sc[i].choices || []).some(c => llega.has(c.to))) { llega.add(i); cambio = true; }
      }
      [...vis].filter(i => !llega.has(i)).forEach(i => W(i, 'Desde aquí no se puede llegar a ningún final.'));
    }
    return r;
  }

  /* ---------------- piezas comunes ---------------- */
  function barra(titulo, alVolver, ...acciones) {
    return el('header', { class: 'topbar' },
      el('button', { class: 'back', 'aria-label': 'Volver', title: 'Volver', onclick: alVolver }, '←'),
      el('h1', { text: titulo }),
      acciones.length ? el('div', { class: 'acciones' }, acciones) : null);
  }
  const poner = (nodo, ...hijos) => nodo.replaceChildren(...hijos.flat(Infinity).filter(h => h != null && h !== false));
  function pantalla(...hijos) { poner(app, ...hijos); window.scrollTo(0, 0); }

  /* Escenario (fondo + personaje + props + diálogo). Se usa en la partida y en la vista previa del editor. */
  function escenario(s, extra) {
    const ch = personaje(s.ch);
    const ex = ch && ch.expressions.includes(s.ex) ? s.ex : 'neutral';
    const st = el('div', { class: 'stage', style: { backgroundImage: fondo(s.bg) ? `url("${bgSrc(s.bg)}")` : 'none' } },
      ch ? el('img', { class: 'personaje', src: bodySrc(ch.id), alt: ch.name, draggable: false }) : null,
      s.props && s.props.length ? el('div', { class: 'props', 'aria-hidden': 'true' }, s.props.map(p => prop(p) ? el('span', { title: prop(p).name }, prop(p).icon) : null)) : null,
      s.ending ? el('div', { class: 'fin-badge' }, 'THE END') : null,
      el('div', { class: 'dialogo' },
        ch ? el('div', { class: 'retrato' }, el('img', { src: headSrc(ch.id, ex), alt: '' })) : null,
        el('div', { class: 'nombre', text: ch ? ch.name : '' }),
        el('div', { class: 'texto' + ((s.tx || '').trim() ? '' : ' vacio'), text: (s.tx || '').trim() || 'Write the scene in English…' })),
      extra || null);
    return st;
  }

  function tarjeta(st, pie) {
    const s = st.scenes[st.start] || Object.values(st.scenes)[0] || {};
    return el('div', { class: 'tarjeta' },
      el('div', { class: 'cover', style: { backgroundImage: fondo(s.bg) ? `url("${bgSrc(s.bg)}")` : 'none' } },
        personaje(s.ch) ? el('img', { class: 'ch', src: bodySrc(s.ch), alt: '' }) : null),
      el('div', { class: 'pie' }, el('div', { class: 'tit', text: st.title || 'Sin título' }), pie));
  }

  function modal(titulo, ...contenido) {
    const fondoM = el('div', { class: 'modal-fondo', onclick: e => { if (e.target === fondoM) cerrar(); } });
    const cerrar = () => { fondoM.remove(); document.removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', esc);
    fondoM.append(el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, el('h3', { text: titulo }), contenido.map(c => typeof c === 'function' ? c(cerrar) : c)));
    document.body.append(fondoM);
    return cerrar;
  }

  /* ---------------- INICIO ---------------- */
  function inicio() {
    pantalla(el('div', { class: 'inicio' },
      el('div', { class: 'logo-up' }, el('b', {}, 'UP'), el('span', {}, 'Universidad', el('br'), 'Panamericana')),
      el('div', { class: 'centro' },
        el('h2', {}, 'Storytelling'),
        el('p', { class: 'subt' }, 'make your choice'),
        el('div', { class: 'btns' },
          el('button', { class: 'btn', onclick: () => ir('#/play') }, 'Play'),
          el('button', { class: 'btn', onclick: () => ir('#/create') }, 'Create')),
        el('p', { class: 'nota' }, 'Create a visual novel scene by scene, share it with a link, and download a GIF of your journey when you finish.'))));
  }

  /* ---------------- MENU (jugar) ---------------- */
  function menuJugar() {
    const mias = Object.entries(leerMias()).sort((a, b) => b[1].updated - a[1].updated);
    const abrir = () => {
      const t = prompt('Paste the story link:');
      if (t == null) return;
      const d = datosDeEnlace(t);
      if (!d) return toast('That does not look like a story link.');
      ir('#/s/' + d);
    };
    pantalla(
      barra('Choose a story', () => ir('#/'), el('button', { class: 'btn', onclick: abrir }, 'Open a link')),
      el('main', { class: 'pagina' },
        el('h2', { class: 'seccion-tit' }, 'Stories'),
        el('div', { class: 'grid' }, EX.map((st, i) =>
          tarjeta(st, el('button', { class: 'pill-mini', onclick: () => ir(`#/jugar/ej/${i}`) }, 'PLAY')))),
        mias.length ? [
          el('h2', { class: 'seccion-tit' }, 'My stories'),
          el('div', { class: 'grid' }, mias.map(([id, m]) =>
            tarjeta(m.story, el('button', { class: 'pill-mini', onclick: () => ir(`#/jugar/mia/${id}`) }, 'PLAY'))))
        ] : null));
  }

  /* ---------------- MENU_CREADOR ---------------- */
  function menuCreador() {
    const mias = leerMias();
    const lista = Object.entries(mias).sort((a, b) => b[1].updated - a[1].updated);
    const crearDesde = st => {
      const id = nuevoId();
      mias[id] = { story: clon(st), updated: Date.now() };
      guardarMias(mias);
      ir('#/edit/' + id);
    };
    const importar = async () => {
      const t = prompt('Pega el enlace de la historia que quieres editar:');
      if (t == null) return;
      const d = datosDeEnlace(t);
      if (!d) return toast('Ese texto no parece un enlace de historia.');
      try { crearDesde(await desempacar(d)); } catch { toast('No se pudo leer la historia de ese enlace.'); }
    };
    const fecha = t => new Date(t).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
    pantalla(
      barra('Mis historias', () => ir('#/')),
      el('main', { class: 'pagina' },
        el('div', { class: 'barra-herr' },
          el('button', { class: 'btn sec sm', onclick: importar }, 'Importar desde enlace'),
          EX.map(st => el('button', { class: 'btn sec sm', onclick: () => crearDesde(st) }, `Copiar ejemplo «${st.title}»`))),
        el('div', { class: 'grid' },
          el('button', { class: 'tarjeta nueva', onclick: () => ir('#/edit/nueva') },
            el('div', { class: 'mas' }, '+'), el('div', { class: 'tit' }, 'Nueva historia')),
          lista.map(([id, m]) => tarjeta(m.story, [
            el('div', { class: 'meta', text: `${Object.keys(m.story.scenes).length} escenas · ${fecha(m.updated)}` }),
            el('div', { class: 'fila' },
              el('button', { class: 'pill-mini', onclick: () => ir('#/edit/' + id) }, 'EDITAR'),
              el('button', { class: 'pill-mini', onclick: () => ir(`#/jugar/mia/${id}`) }, 'PLAY'),
              el('button', { class: 'pill-mini', onclick: () => compartir(m.story) }, 'COMPARTIR'),
              el('button', {
                class: 'pill-mini', title: 'Borrar', onclick: () => {
                  if (!confirm(`¿Borrar «${m.story.title || 'Sin título'}» de este navegador? No se puede deshacer.`)) return;
                  delete mias[id]; guardarMias(mias); menuCreador();
                }
              }, '✕'))
          ]))),
        el('p', { class: 'vacio', style: { marginTop: '24px', fontSize: '.85rem' } },
          'Tus historias se guardan solo en este navegador. Para pasarlas a otra computadora o a tus alumnos, usa «Compartir»: la historia completa viaja dentro del enlace.')));
  }

  /* ---------------- Compartir ---------------- */
  async function compartir(st) {
    const errores = validar(st).filter(x => x.lvl === 'e');
    if (errores.length) {
      modal('Antes de compartir',
        el('p', {}, 'La historia todavía tiene pendientes:'),
        el('ul', {}, errores.slice(0, 8).map(x => el('li', { text: (x.sc ? `Escena ${x.sc}: ` : '') + x.msg }))),
        cerrar => el('div', { class: 'fila' }, el('button', { class: 'btn', onclick: cerrar }, 'Entendido')));
      return;
    }
    let datos;
    try { datos = await empacar(st); } catch (e) { toast('Tu navegador no soporta la compresión del enlace.'); return; }
    const url = enlaceDe(datos);
    const ta = el('textarea', { readonly: true }, url);
    modal('Compartir historia',
      el('p', {}, 'Cualquiera que abra este enlace podrá jugar la historia. No se necesita cuenta ni servidor: la historia va dentro del enlace.'),
      ta,
      el('p', { text: `${url.length} caracteres.` }),
      location.protocol === 'file:' ? el('div', { class: 'aviso' },
        'Estás abriendo la app desde un archivo de tu computadora, así que este enlace solo funciona aquí. Para que tus alumnos lo abran, publica la carpeta del proyecto (por ejemplo en GitHub Pages o Netlify) y comparte el enlace desde esa página.') : null,
      url.length > 2000 ? el('div', { class: 'aviso' }, 'El enlace es largo; algunos chats lo pueden cortar. Si pasa, acorta los textos o comparte menos escenas.') : null,
      cerrar => el('div', { class: 'fila' },
        el('button', { class: 'btn sec', onclick: () => window.open(url, '_blank') }, 'Abrir'),
        el('button', {
          class: 'btn', onclick: async () => {
            try { await navigator.clipboard.writeText(url); } catch { ta.select(); document.execCommand('copy'); }
            toast('Enlace copiado'); cerrar();
          }
        }, 'Copiar enlace')));
    ta.focus(); ta.select();
  }

  /* ---------------- PARTIDA ---------------- */
  function partida(st, alVolver) {
    const errores = validar(st).filter(x => x.lvl === 'e');
    if (errores.length) {
      pantalla(barra(st.title || 'Story', alVolver), el('main', { class: 'pagina' },
        el('h2', { class: 'seccion-tit' }, 'This story is not ready yet'),
        el('ul', {}, errores.slice(0, 10).map(x => el('li', { text: (x.sc ? `Scene ${x.sc}: ` : '') + x.msg })))));
      return;
    }
    let actual = st.start;
    const camino = [];
    let teclas;
    const quitarTeclas = () => document.removeEventListener('keydown', teclas);

    function dibujar() {
      const s = st.scenes[actual];
      const panel = s.choices ? el('div', { class: 'decisiones', hidden: true },
        el('h3', {}, 'What do you do?'),
        s.choices.map((c, i) => el('button', { class: 'op', onclick: () => elegir(i) },
          el('span', { class: 'dot' }), el('span', { class: 'txt', text: c.tx }), el('span', { class: 'flecha' }, '→')))) : null;
      const stage = escenario(s);
      const boton = s.choices
        ? el('button', { class: 'btn pill', onclick: e => { e.stopPropagation(); panel.hidden = !panel.hidden; if (!panel.hidden) { panel.querySelector('.op').focus({ preventScroll: true }); panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } } }, 'Answers')
        : el('button', { class: 'btn pill', onclick: terminar }, 'Finish & get GIF');
      pantalla(
        barra(st.title, () => { quitarTeclas(); alVolver(); }),
        el('main', { class: 'partida' }, stage,
          el('div', { class: 'bajo' }, boton,
            el('span', { class: 'paso', text: s.ending ? `Ending: ${s.ending.label}` : `Scene ${camino.length + 1}` })),
          panel,
          camino.length ? el('details', { class: 'historial' },
            el('summary', {}, 'History'),
            el('ol', {}, camino.map(p => el('li', {}, st.scenes[p.id].tx.slice(0, 80) + (st.scenes[p.id].tx.length > 80 ? '… ' : ' '),
              el('b', { text: '→ ' + st.scenes[p.id].choices[p.eleccion].tx }))))) : null));
      quitarTeclas();
      teclas = e => {
        if (document.querySelector('.modal-fondo')) return;
        if (panel && !panel.hidden && (e.key === '1' || e.key === '2')) elegir(+e.key - 1);
        else if (panel && e.key === 'Escape') panel.hidden = true;
        else if (panel && panel.hidden && (e.key === 'Enter' || e.key === ' ') && e.target === document.body) { e.preventDefault(); boton.click(); }
      };
      document.addEventListener('keydown', teclas);
    }
    function elegir(i) {
      camino.push({ id: actual, eleccion: i });
      actual = st.scenes[actual].choices[i].to;
      dibujar();
    }
    function terminar() {
      quitarTeclas();
      camino.push({ id: actual, eleccion: null });
      pantallaFinal(st, camino, () => partida(st, alVolver), alVolver);
    }
    dibujar();
  }

  /* ---------------- FINAL + GIF ---------------- */
  const GW = 640, GH = 360;
  const cacheImg = new Map();
  function cargar(url) {
    if (!cacheImg.has(url)) cacheImg.set(url, new Promise((ok, mal) => {
      const im = new Image();
      im.onload = () => ok(im); im.onerror = () => mal(new Error('No se pudo cargar ' + url.slice(0, 60)));
      im.src = url;
    }));
    return cacheImg.get(url);
  }
  function redondo(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function lineas(ctx, txt, ancho) {
    const out = [];
    for (const parrafo of txt.split('\n')) {
      let l = '';
      for (const p of parrafo.split(/\s+/)) {
        const prueba = l ? l + ' ' + p : p;
        if (ctx.measureText(prueba).width > ancho && l) { out.push(l); l = p; } else l = prueba;
      }
      out.push(l);
    }
    return out;
  }
  const GUINDA = '#7b1c3a';
  async function cuadroEscena(ctx, st, paso, n, total) {
    const s = st.scenes[paso.id];
    const ch = personaje(s.ch);
    const ex = ch.expressions.includes(s.ex) ? s.ex : 'neutral';
    const [bg, body, head] = await Promise.all([cargar(bgSrc(s.bg)), cargar(bodySrc(ch.id)), cargar(headSrc(ch.id, ex))]);
    // fondo (cover)
    const k = Math.max(GW / bg.width, GH / bg.height);
    ctx.drawImage(bg, (GW - bg.width * k) / 2, (GH - bg.height * k) / 2, bg.width * k, bg.height * k);
    // personaje
    let bh = GH * 0.88, bw = body.width * bh / body.height;
    if (bw > GW * 0.5) { bw = GW * 0.5; bh = body.height * bw / body.width; }
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
    ctx.drawImage(body, GW * 0.91 - bw, GH - bh, bw, bh); ctx.restore();
    // props
    if (s.props) { ctx.font = '28px sans-serif'; ctx.textBaseline = 'top'; s.props.forEach((p, i) => prop(p) && ctx.fillText(prop(p).icon, 18 + i * 36, 44)); }
    // número de escena
    ctx.font = '600 13px "Noto Sans", sans-serif'; ctx.textBaseline = 'middle';
    const etq = s.ending ? 'THE END' : `${n} / ${total}`;
    const ew = ctx.measureText(etq).width + 22;
    ctx.fillStyle = GUINDA; redondo(ctx, GW - ew - 14, 12, ew, 24, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(etq, GW - ew - 3, 24.5);
    // título
    ctx.font = '600 15px "Noto Sans", sans-serif';
    const tw = Math.min(ctx.measureText(st.title).width + 22, GW * 0.6);
    ctx.fillStyle = 'rgba(255,255,255,.92)'; redondo(ctx, 14, 12, tw, 24, 12); ctx.fill();
    ctx.fillStyle = GUINDA; ctx.fillText(st.title, 25, 24.5, tw - 22);
    // caja de diálogo
    const bx = GW * 0.03, bwid = GW * 0.6, pad = 12, ret = 62;
    let fs = 14, ls;
    ctx.font = `${fs}px "Noto Sans", sans-serif`;
    ls = lineas(ctx, s.tx, bwid - ret - pad * 3);
    while (ls.length > 6 && fs > 10) { fs--; ctx.font = `${fs}px "Noto Sans", sans-serif`; ls = lineas(ctx, s.tx, bwid - ret - pad * 3); }
    const lh = fs * 1.4;
    const bhgt = Math.max(GH * 0.26, pad * 2 + 20 + ls.length * lh);
    const by = GH - GH * 0.04 - bhgt;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#fff'; redondo(ctx, bx, by, bwid, bhgt, 10); ctx.fill(); ctx.restore();
    // retrato
    const rx = bx + pad, ry = by + pad;
    ctx.save(); ctx.beginPath(); ctx.arc(rx + ret / 2, ry + ret / 2, ret / 2, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = '#f3e6ea'; ctx.fill(); ctx.clip();
    const hk = Math.max(ret / head.width, ret / head.height);
    ctx.drawImage(head, rx + (ret - head.width * hk) / 2, ry - (head.height * hk - ret) * 0.7, head.width * hk, head.height * hk);
    ctx.restore();
    ctx.lineWidth = 2.5; ctx.strokeStyle = GUINDA; ctx.beginPath(); ctx.arc(rx + ret / 2, ry + ret / 2, ret / 2, 0, Math.PI * 2); ctx.stroke();
    const tx = rx + ret + pad;
    ctx.textBaseline = 'top'; ctx.fillStyle = GUINDA; ctx.font = '600 15px "Noto Sans", sans-serif';
    ctx.fillText(ch.name, tx, by + pad);
    ctx.fillStyle = '#1d1d1b'; ctx.font = `${fs}px "Noto Sans", sans-serif`;
    ls.forEach((l, i) => ctx.fillText(l, tx, by + pad + 22 + i * lh));
    // decisión tomada (panel guinda arriba de la caja)
    if (paso.eleccion != null) {
      const c = s.choices[paso.eleccion].tx;
      ctx.font = '600 14px "Noto Sans", sans-serif';
      const cl = lineas(ctx, '→ ' + c, bwid - 28).slice(0, 2);
      const chh = 14 + cl.length * 19;
      const cy = by - chh - 8;
      ctx.fillStyle = GUINDA; redondo(ctx, bx, cy, bwid, chh, 10); ctx.fill();
      ctx.fillStyle = '#fff'; cl.forEach((l, i) => ctx.fillText(l, bx + 14, cy + 8 + i * 19));
    }
  }
  async function cuadroFinal(ctx, st, ultima) {
    const s = st.scenes[ultima.id], ch = personaje(s.ch);
    ctx.fillStyle = GUINDA; ctx.fillRect(0, 0, GW, GH);
    const head = await cargar(headSrc(ch.id, ch.expressions.includes(s.ex) ? s.ex : 'neutral'));
    const r = 62, cx = GW / 2, cy = 92;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#f3e6ea'; ctx.fill(); ctx.clip();
    const hk = Math.max(2 * r / head.width, 2 * r / head.height);
    ctx.drawImage(head, cx - head.width * hk / 2, cy - r - (head.height * hk - 2 * r) * 0.7, head.width * hk, head.height * hk);
    ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 58px "Abhaya Libre", Georgia, serif'; ctx.fillText('The End', cx, 222);
    ctx.font = '600 30px "Abhaya Libre", Georgia, serif'; ctx.fillText(s.ending.label, cx, 262, GW - 60);
    ctx.globalAlpha = .8; ctx.font = '400 15px "Noto Sans", sans-serif'; ctx.fillText(st.title, cx, 300, GW - 60);
    ctx.font = '400 12px "Noto Sans", sans-serif'; ctx.fillText('Universidad Panamericana · Storytelling', cx, 336);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }

  function pantallaFinal(st, camino, otraVez, alVolver) {
    const ultima = camino[camino.length - 1];
    const fin = st.scenes[ultima.id].ending;
    const relleno = el('div', { class: 'relleno' }), pct = el('span', { class: 'pct' }, '0%');
    const minis = el('div', { class: 'miniaturas' });
    const titulo = el('h3', {}, 'Generating your GIF…');
    const sub = el('p', { class: 'sub' }, "We're turning your story into a GIF.");
    const resultado = el('div', { class: 'resultado' });
    const descargar = el('a', { class: 'btn', hidden: true }, 'Download GIF');
    pantalla(
      barra(st.title, alVolver),
      el('main', { class: 'final' },
        el('p', { class: 'fin' }, 'The End'),
        el('p', { class: 'lbl', text: fin.label }),
        el('div', { class: 'gifbox' }, titulo, sub,
          el('div', { class: 'barra' }, el('div', { class: 'riel' }, relleno), pct),
          minis, resultado),
        el('div', { class: 'acc' }, descargar,
          el('button', { class: 'btn sec', onclick: otraVez }, 'Play again'),
          el('button', { class: 'btn sec', onclick: alVolver }, 'Back to menu'))));
    const avance = p => { const v = Math.round(p * 100); relleno.style.width = v + '%'; pct.textContent = v + '%'; };

    (async () => {
      try {
        try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]); } catch { }
        const cv = el('canvas', { width: GW, height: GH });
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        const frames = [], delays = [];
        const total = camino.length;
        for (let i = 0; i < total; i++) {
          ctx.clearRect(0, 0, GW, GH);
          await cuadroEscena(ctx, st, camino[i], i + 1, total);
          frames.push(ctx.getImageData(0, 0, GW, GH).data);
          const len = st.scenes[camino[i].id].tx.length;
          delays.push(Math.round(Math.min(600, 200 + len * 2.5)));
          if (i) minis.append(el('span', { class: 'fl' }, '→'));
          minis.append(el('img', { src: cv.toDataURL('image/jpeg', .6), alt: `Scene ${i + 1}` }));
          avance((i + 1) / (total + 1) * 0.3);
          await new Promise(r => setTimeout(r, 0));
        }
        ctx.clearRect(0, 0, GW, GH);
        await cuadroFinal(ctx, st, ultima);
        frames.push(ctx.getImageData(0, 0, GW, GH).data);
        delays.push(300);
        minis.append(el('span', { class: 'fl' }, '→'), el('img', { src: cv.toDataURL('image/jpeg', .6), alt: 'The End' }));
        avance(0.3);
        const blob = await window.GifEncoder.encode(frames, GW, GH, delays, { loop: true, onProgress: p => avance(0.3 + p * 0.7) });
        const url = URL.createObjectURL(blob);
        const nombre = `${slug(st.title) || 'story'}-${slug(fin.label) || 'ending'}.gif`;
        descargar.href = url; descargar.download = nombre; descargar.hidden = false;
        titulo.textContent = 'Your GIF is ready!';
        sub.textContent = `${camino.length} scenes · ${(blob.size / 1024).toFixed(0)} KB · your download will start automatically.`;
        resultado.append(el('img', { src: url, alt: 'GIF of your story' }));
        avance(1);
        descargar.click();
      } catch (e) {
        console.error(e);
        titulo.textContent = 'The GIF could not be created';
        sub.textContent = (e && e.name === 'SecurityError')
          ? 'Your browser blocked reading the images. Run "python tools/build_assets.py" in the project folder so the images are embedded, or open the app from a web server.'
          : 'Something went wrong: ' + (e && e.message);
      }
    })();
  }

  /* ---------------- EDITOR (frame MENU) ---------------- */
  let ed = null; // { id, draft, guardado, sel }

  const historiaVacia = () => ({
    v: 1, title: '', lang: 'en', start: 's1',
    scenes: { s1: { bg: C.backgrounds[0].id, ch: C.characters[0].id, ex: 'neutral', tx: '', choices: [{ tx: '', to: '' }, { tx: '', to: '' }] } }
  });
  const sucio = () => !!ed && JSON.stringify(ed.draft) !== ed.guardado;
  window.addEventListener('beforeunload', e => { if (sucio() && location.hash.startsWith('#/edit/')) { e.preventDefault(); e.returnValue = ''; } });

  function editor(id) {
    if (!ed || ed.id !== id) {
      if (id === 'nueva') {
        const nid = nuevoId();
        ed = { id: nid, draft: historiaVacia(), guardado: null, sel: 's1', nueva: true };
        history.replaceState(null, '', '#/edit/' + nid);
      } else {
        const m = leerMias()[id];
        if (!m) { toast('No encontré esa historia.'); return ir('#/create'); }
        ed = { id, draft: clon(m.story), guardado: JSON.stringify(m.story), sel: m.story.start };
      }
    }
    if (!ed.draft.scenes[ed.sel]) ed.sel = ed.draft.start;
    dibujarEditor();
  }

  function salirEditor() {
    if (sucio() && !confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) return;
    ed = null;
    ir('#/create');
  }
  function guardar(silencioso) {
    const mias = leerMias();
    mias[ed.id] = { story: clon(ed.draft), updated: Date.now() };
    guardarMias(mias);
    ed.guardado = JSON.stringify(ed.draft);
    ed.nueva = false;
    if (!silencioso) toast('Cambios guardados');
    refrescar();
  }
  function descartar() {
    if (!sucio()) return toast('No hay cambios que descartar.');
    if (!confirm('¿Descartar los cambios desde la última vez que guardaste?')) return;
    if (ed.guardado == null) { ed = null; return ir('#/create'); }
    ed.draft = JSON.parse(ed.guardado);
    if (!ed.draft.scenes[ed.sel]) ed.sel = ed.draft.start;
    dibujarEditor();
  }
  function idLibre() { let n = 1; while (ed.draft.scenes['s' + n]) n++; return 's' + n; }
  function nuevaEscena(base) {
    const id = idLibre();
    const b = base || ed.draft.scenes[ed.sel] || {};
    ed.draft.scenes[id] = { bg: b.bg || C.backgrounds[0].id, ch: b.ch || C.characters[0].id, ex: 'neutral', tx: '', choices: [{ tx: '', to: '' }, { tx: '', to: '' }] };
    return id;
  }

  // referencias a las zonas que se refrescan sin perder el foco de los campos
  const zonas = {};

  function dibujarEditor() {
    zonas.thumb = el('div', { class: 'thumb' });
    zonas.estado = el('div', { class: 'estado' });
    zonas.config = el('section', { class: 'panel' });
    zonas.vista = el('section', { class: 'vista' });
    zonas.mapa = el('div', { class: 'arbol' });
    zonas.lista = el('div', { class: 'escenas' });
    zonas.acc = el('div', { class: 'acc-esc' });
    zonas.rev = el('div', { class: 'revision' });
    const titulo = el('input', {
      type: 'text', maxlength: '80', placeholder: 'Title of the story (in English)', value: ed.draft.title,
      oninput: e => { ed.draft.title = e.target.value; refrescar(); }
    });
    pantalla(
      barra('Editor de historia', salirEditor,
        el('button', { class: 'btn', onclick: () => partida(clon(ed.draft), () => dibujarEditor()) }, '▶ Probar'),
        el('button', { class: 'btn', onclick: () => { if (!validar(ed.draft).some(x => x.lvl === 'e')) guardar(true); compartir(ed.draft); } }, 'Compartir enlace')),
      el('main', { class: 'editor' },
        el('div', { class: 'meta-panel' }, zonas.thumb, el('label', {}, 'Título', titulo), zonas.estado),
        el('div', { class: 'cols' },
          zonas.config,
          el('div', {}, zonas.vista, el('section', { class: 'panel mapa' }, el('h2', {}, 'Mapa de la historia'), zonas.mapa)),
          el('section', { class: 'panel' }, el('h2', {}, 'Escenas'), zonas.lista, zonas.acc, zonas.rev)),
        el('div', { class: 'pie-editor' },
          el('button', { class: 'btn', onclick: () => guardar() }, 'Guardar cambios'),
          el('button', { class: 'btn', onclick: descartar }, 'Descartar'))));
    dibujarConfig();
    refrescar();
  }

  function dibujarConfig() {
    const s = ed.draft.scenes[ed.sel];
    const ch = personaje(s.ch);
    const re = () => { dibujarConfig(); refrescar(); };
    const contador = el('div', { class: 'contador' });
    const cuenta = () => { contador.textContent = `${s.tx.length} / 400`; contador.classList.toggle('mal', s.tx.length > 400); };
    const texto = el('textarea', { maxlength: '400', placeholder: 'Describe the situation or write the dialogue in English…', oninput: e => { s.tx = e.target.value; cuenta(); refrescar(); } });
    texto.value = s.tx; cuenta();
    const esFinal = !!s.ending;
    const opcionesDestino = (valor) => [
      el('option', { value: '' }, '— elige la escena —'),
      Object.entries(ed.draft.scenes).filter(([id]) => id !== ed.sel).map(([id, x]) =>
        el('option', { value: id, selected: id === valor }, `${id}${x.ending ? ' (final)' : ''} · ${(x.tx || 'sin texto').slice(0, 28)}`)),
      el('option', { value: '__nueva' }, '+ Crear escena nueva')];

    poner(zonas.config, 
      el('h2', {}, `Configurar escena ${ed.sel}`),
      el('div', { class: 'campo' }, el('span', { class: 'et' }, '1. Escenario'),
        el('div', { class: 'opciones' }, C.backgrounds.map(b => el('button', { class: 'opt bg', 'aria-pressed': String(s.bg === b.id), onclick: () => { s.bg = b.id; re(); } },
          el('div', { class: 'im', style: { backgroundImage: `url("${bgSrc(b.id)}")` } }), el('span', {}, b.name))))),
      el('div', { class: 'campo' }, el('span', { class: 'et' }, '2. Personaje'),
        el('div', { class: 'opciones' }, C.characters.map(c => el('button', {
          class: 'opt ch', 'aria-pressed': String(s.ch === c.id),
          onclick: () => { s.ch = c.id; if (!c.expressions.includes(s.ex)) s.ex = 'neutral'; re(); }
        }, el('div', { class: 'im', style: { backgroundImage: `url("${headSrc(c.id, 'neutral')}")` } }), el('span', {}, c.name))))),
      el('div', { class: 'campo' }, el('span', { class: 'et' }, '3. Expresión'),
        el('div', { class: 'opciones' }, (ch ? ch.expressions : []).map(x => el('button', { class: 'opt ex', 'aria-pressed': String(s.ex === x), onclick: () => { s.ex = x; re(); } },
          el('div', { class: 'im', style: { backgroundImage: `url("${headSrc(ch.id, x)}")` } }), el('span', {}, C.expressionNames[x] || x))))),
      el('div', { class: 'campo' }, el('span', { class: 'et' }, '4. Narrativa (en inglés)'), texto, contador),
      el('div', { class: 'campo' }, el('span', { class: 'et' }, 'Props (opcional)'),
        el('div', { class: 'opciones' }, C.props.map(p => {
          const on = (s.props || []).includes(p.id);
          return el('button', {
            class: 'opt prop', 'aria-pressed': String(on), onclick: () => {
              s.props = on ? s.props.filter(x => x !== p.id) : [...(s.props || []), p.id];
              if (!s.props.length) delete s.props;
              re();
            }
          }, p.icon, ' ', p.name);
        }))),
      el('div', { class: 'campo' }, el('span', { class: 'et' }, '5. ¿Qué pasa después?'),
        el('div', { class: 'tipo' },
          el('button', {
            'aria-pressed': String(!esFinal), onclick: () => {
              if (!s.ending) return;
              s.choices = s._choices || [{ tx: '', to: '' }, { tx: '', to: '' }];
              s._ending = s.ending; delete s.ending; delete s._choices; re();
            }
          }, 'Dos decisiones'),
          el('button', {
            'aria-pressed': String(esFinal), onclick: () => {
              if (s.ending) return;
              s.ending = s._ending || { id: '', label: '' };
              s._choices = s.choices; delete s.choices; delete s._ending; re();
            }
          }, 'Es un final')),
        esFinal
          ? el('div', { class: 'decision' }, el('div', { class: 'et2' }, 'Nombre del final (aparece en el GIF)'),
            el('input', {
              type: 'text', maxlength: '60', placeholder: 'e.g. New Friends', value: s.ending.label,
              oninput: e => { s.ending.label = e.target.value; s.ending.id = slug(e.target.value).slice(0, 40) || 'end'; refrescar(); }
            }))
          : s.choices.map((c, i) => el('div', { class: 'decision' },
            el('div', { class: 'et2' }, `Decisión ${'AB'[i]}`),
            el('input', { type: 'text', maxlength: '120', placeholder: i ? 'e.g. Look down and find a seat.' : 'e.g. Smile and wave.', value: c.tx, oninput: e => { c.tx = e.target.value; refrescar(); } }),
            el('div', { class: 'ir' }, 'lleva a',
              el('select', {
                onchange: e => {
                  if (e.target.value === '__nueva') { c.to = nuevaEscena(); toast(`Escena ${c.to} creada`); }
                  else c.to = e.target.value;
                  re();
                }
              }, opcionesDestino(c.to)),
              c.to && ed.draft.scenes[c.to] ? el('button', { title: 'Ir a esa escena', onclick: () => { ed.sel = c.to; re(); } }, 'Ir →') : null))))
    );
  }

  function refrescar() {
    if (!ed || !zonas.vista) return;
    const st = ed.draft, s = st.scenes[ed.sel];
    const prob = validar(st);
    const startS = st.scenes[st.start];
    zonas.thumb.style.backgroundImage = startS && fondo(startS.bg) ? `url("${bgSrc(startS.bg)}")` : '';
    zonas.estado.textContent = ed.guardado == null ? 'Sin guardar todavía' : sucio() ? 'Cambios sin guardar' : 'Todo guardado';

    // vista previa
    poner(zonas.vista, 
      el('div', { class: 'titvista' }, el('b', {}, 'Vista previa'), el('span', {}, `Escena ${ed.sel}${ed.sel === st.start ? ' · inicio' : ''}`)),
      escenario(s),
      s.choices ? el('div', { class: 'decis-prev' }, s.choices.map((c, i) =>
        el('div', { title: c.tx }, `${'AB'[i]}: ${c.tx || '…'} `, el('small', {}, c.to ? `→ ${c.to}` : '→ ?')))) : null);

    // lista de escenas
    const conError = new Set(prob.filter(p => p.lvl === 'e' && p.sc).map(p => p.sc));
    poner(zonas.lista, ...Object.entries(st.scenes).map(([id, x]) =>
      el('button', { class: 'esc', 'aria-current': String(id === ed.sel), onclick: () => { ed.sel = id; dibujarConfig(); refrescar(); } },
        el('div', { class: 'im', style: { backgroundImage: fondo(x.bg) ? `url("${bgSrc(x.bg)}")` : '' } }),
        el('div', { class: 'inf' },
          el('b', {}, id,
            id === st.start ? el('span', { class: 'tag ini' }, 'INICIO') : null,
            x.ending ? el('span', { class: 'tag fin' }, 'FINAL') : null,
            conError.has(id) ? el('span', { class: 'tag err', title: 'Tiene pendientes' }, '!') : null),
          el('small', { text: x.tx || 'sin texto' })))));
    poner(zonas.acc, 
      el('button', { class: 'btn sm', onclick: () => { ed.sel = nuevaEscena(); dibujarConfig(); refrescar(); } }, '+ Escena'),
      el('button', {
        class: 'btn sec sm', onclick: () => {
          const id = idLibre(); ed.draft.scenes[id] = clon(s); ed.sel = id; dibujarConfig(); refrescar();
        }
      }, 'Duplicar'),
      ed.sel !== st.start ? el('button', { class: 'btn sec sm', onclick: () => { st.start = ed.sel; refrescar(); } }, 'Hacer inicio') : null,
      Object.keys(st.scenes).length > 1 ? el('button', {
        class: 'btn sec sm', onclick: () => {
          if (!confirm(`¿Eliminar la escena ${ed.sel}?`)) return;
          const borrada = ed.sel;
          delete st.scenes[borrada];
          for (const x of Object.values(st.scenes)) (x.choices || []).forEach(c => { if (c.to === borrada) c.to = ''; });
          if (st.start === borrada) st.start = Object.keys(st.scenes)[0];
          ed.sel = st.start; dibujarConfig(); refrescar();
        }
      }, 'Eliminar') : null);

    // revisión
    const ir2 = sc => sc && st.scenes[sc] ? el('a', { onclick: () => { ed.sel = sc; dibujarConfig(); refrescar(); } }, `Escena ${sc}`) : null;
    poner(zonas.rev, el('h2', {}, 'Revisión'),
      prob.length
        ? el('ul', {}, prob.slice(0, 14).map(p => el('li', { class: p.lvl }, ir2(p.sc), p.sc ? ': ' : '', p.msg)),
          prob.length > 14 ? el('li', {}, `…y ${prob.length - 14} más`) : null)
        : el('div', { class: 'bien' }, '✓ Lista para compartir'));

    // mapa (árbol desde la escena inicial)
    const vistos = new Set();
    const nodo = (id, via) => {
      const x = st.scenes[id];
      const etiqueta = el('span', { class: 'nodo' + (id === ed.sel ? ' sel' : ''), onclick: () => { ed.sel = id; dibujarConfig(); refrescar(); } },
        `${id}${x.ending ? ' ★ ' + (x.ending.label || 'final') : ''}`);
      const li = el('li', {}, via ? el('span', { class: 'via' }, `${via} → `) : null, etiqueta);
      if (vistos.has(id)) { li.append(el('span', { class: 'rep' }, ' (arriba)')); return li; }
      vistos.add(id);
      if (x.choices) li.append(el('ul', {}, x.choices.map((c, i) => {
        const v = `${'AB'[i]}: ${(c.tx || '…').slice(0, 26)}`;
        return st.scenes[c.to] ? nodo(c.to, v) : el('li', {}, el('span', { class: 'via' }, `${v} → `), el('span', { class: 'rep' }, '(sin destino)'));
      })));
      return li;
    };
    poner(zonas.mapa, st.scenes[st.start] ? el('ul', {}, nodo(st.start)) : el('p', {}, 'Sin escena inicial'));
    const sueltas = Object.keys(st.scenes).filter(i => !vistos.has(i));
    if (sueltas.length) zonas.mapa.append(el('p', { class: 'rep', style: { margin: '8px 0 0' } }, 'Sin conectar: ',
      sueltas.map((i, k) => [k ? ', ' : '', el('span', { class: 'nodo', onclick: () => { ed.sel = i; dibujarConfig(); refrescar(); } }, i)])));
  }

  /* ---------------- rutas ---------------- */
  async function ruta() {
    const partes = (location.hash.replace(/^#\/?/, '') || '').split('/').filter(Boolean);
    const [p0, p1, p2] = partes;
    if (p0 !== 'edit' && ed && !sucio()) ed = null;
    if (!p0) return inicio();
    if (p0 === 'play') return menuJugar();
    if (p0 === 'create') return menuCreador();
    if (p0 === 'edit' && p1) return editor(p1);
    if (p0 === 'jugar' && p1 === 'ej' && EX[+p2]) return partida(clon(EX[+p2]), () => ir('#/play'));
    if (p0 === 'jugar' && p1 === 'mia') {
      const m = leerMias()[p2];
      if (m) return partida(clon(m.story), () => history.length > 1 ? history.back() : ir('#/play'));
    }
    if (p0 === 's' && p1) {
      try { return partida(await desempacar(p1), () => ir('#/play')); }
      catch (e) {
        return pantalla(barra('Story', () => ir('#/')), el('main', { class: 'pagina' },
          el('h2', { class: 'seccion-tit' }, 'This link could not be opened'),
          el('p', {}, 'The link may be incomplete. Ask for it again and make sure you copy the whole link.')));
      }
    }
    ir('#/');
  }
  window.addEventListener('hashchange', ruta);
  ruta();

  // expuesto para pruebas en la consola
  window.Storytelling = { validar, empacar, desempacar, limpiar };
})();
