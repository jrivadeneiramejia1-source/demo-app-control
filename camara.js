/* camara.js — Fotos con sello: primero la cámara normal del teléfono (se ve mejor) y, como segunda opción, la cámara de la app.
   A la foto le pone un sello en los píxeles con la fecha, la hora (Colombia), el lugar (coordenadas GPS y su precisión) y el contexto (placa, tipo de reporte…).
   El sello queda dibujado en la imagen: no se puede quitar sin dañar la foto.
   No usa internet ni busca el nombre del lugar: solo coordenadas.
   Uso:
      const r = await Camara.tomar({ titulo: 'Foto de la novedad', contexto: 'ABC 123 · Novedad', lado: 1600, maximo: 350000, respaldo: inputFile });
         → { foto: 'data:image/jpeg;base64,…', info } o null si se cancela.
      const r = await Camara.tomar({ titulo, contexto, serie: [['frente', 'Frente'], ['atras', 'Atrás'], …] });
         → { fotos: { frente: 'data:…', atras: 'data:…' }, info } o null si se cancela. Pantalla guía «Foto 2 de 5: Atrás» con miniaturas (se puede repetir una);
           el GPS se busca una sola vez para toda la serie.
   info = { tomadaEn: texto ISO, lat, lon, precision (metros), gps: 'ok' | 'negado' | 'sin-senal' | 'no-hay',
            origen: 'telefono' | 'camara' | 'archivo', sello: [líneas de texto que se dibujaron] }   (en una serie, además info.tomadas = { clave: ISO }).
   origen 'telefono': foto de la cámara del teléfono hecha hace menos de 3 minutos (se sabe por la fecha EXIF de la foto o la del archivo).
   origen 'camara': foto de la cámara en vivo de la app. origen 'archivo': foto más vieja (galería): el sello dice «Foto de la galería, no se tomó en el momento».
   El GPS nunca bloquea la foto: si no hay permiso, no hay señal o tarda, la foto sale igual y el sello dice por qué.
   Mientras la cámara está abierta, el aviso «change» del campo de archivo lo atiende solo la cámara. */
(function () {
  'use strict';
  const icono = n => (window.ico ? window.ico(n) : '');
  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const dos = n => String(n).padStart(2, '0');
  // Colombia no tiene horario de verano: siempre es UTC-5. Se calcula a mano (sin Intl) para que salga igual en cualquier teléfono.
  const fechaColombia = ms => {
    const d = new Date(ms - 5 * 3600000);
    const h = d.getUTCHours();   // hora de 12 con «a. m.» / «p. m.», como en el resto de la app
    return `${dos(d.getUTCDate())}/${dos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${h % 12 || 12}:${dos(d.getUTCMinutes())}:${dos(d.getUTCSeconds())} ${h < 12 ? 'a. m.' : 'p. m.'}`;
  };

  const ESPERA_BOTON_SIN_GPS = 8000;   // si todavía no hay ubicación, aparece «Tomar sin GPS»
  const ESPERA_SIN_SENAL = 20000;      // sin ubicación en este tiempo: «sin señal» (si llega después, se usa igual)
  const RECIENTE = 3 * 60000;          // una foto de menos de 3 minutos se tomó «en el momento»

  /* ---------------- estilos (propios; no tocan los .css de la app) ---------------- */
  const css = `
  body.con-cam { overflow: hidden; }
  .cam { position: fixed; inset: 0; z-index: 98; background: #0b100f; color: #f1f5f4; display: flex; flex-direction: column; font-family: var(--f-body, system-ui, sans-serif); }
  .cam [hidden] { display: none !important; }
  .cam-barra { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px; padding: 8px 12px; padding-top: max(8px, env(safe-area-inset-top)); }
  .cam-barra h2 { margin: 0; text-align: center; font-size: 1rem; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cam-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; min-width: 44px; border: 1px solid rgba(255,255,255,.3); background: rgba(255,255,255,.08); color: #fff; border-radius: 12px; padding: 8px 14px; font: inherit; font-weight: 700; font-size: .95rem; cursor: pointer; }
  .cam-btn .ph { width: 20px; height: 20px; flex: none; }
  .cam-btn.si { background: #46c2a6; border-color: #46c2a6; color: #062019; }
  .cam-btn[aria-pressed="true"] { background: #ffd27a; border-color: #ffd27a; color: #2b1d00; }
  .cam-btn:disabled { opacity: .5; cursor: default; }
  .cam button:focus-visible { outline: 3px solid #ffd27a; outline-offset: 2px; }
  .cam-escena { position: relative; flex: 1; min-height: 0; overflow: hidden; display: grid; place-items: center; background: #000; }
  .cam-escena video, .cam-prev { width: 100%; height: 100%; object-fit: contain; }
  .cam-escena.flash::after { content: ""; position: absolute; inset: 0; background: #fff; pointer-events: none; animation: cam-flash .28s ease-out forwards; }
  @keyframes cam-flash { from { opacity: .85; } to { opacity: 0; } }
  .cam-sin, .cam-tel { padding: 24px; max-width: 440px; text-align: center; line-height: 1.5; display: flex; flex-direction: column; gap: 14px; align-items: center; }
  .cam-tel { width: 100%; max-height: 100%; overflow: auto; }
  .cam-sin p, .cam-tel p { margin: 0; }
  .cam-sin .cam-pasos { text-align: left; font-size: .9rem; color: #d5ebe5; margin: 0; padding-left: 1.2em; }
  .cam-sin .cam-btn { min-width: 220px; }
  .cam-tel .cam-btn { width: 100%; max-width: 320px; }
  .cam-tel .cam-btn.grande { min-height: 64px; font-size: 1.1rem; }
  .cam-minis { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
  .cam-mini { display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 56px; max-width: 76px; min-height: 44px; padding: 4px; border: 2px solid rgba(255,255,255,.25); border-radius: 10px; background: rgba(255,255,255,.06); color: #f1f5f4; font: inherit; font-size: .72rem; line-height: 1.2; }
  .cam-mini img { width: 56px; height: 42px; object-fit: cover; border-radius: 6px; display: block; }
  .cam-mini span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cam-mini.vacio { opacity: .75; justify-content: center; min-height: 62px; }
  .cam-mini.actual { border-color: #ffd27a; opacity: 1; }
  button.cam-mini { cursor: pointer; }
  .cam-info { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; padding: 8px 12px 0; }
  .cam-paso { font-weight: 700; font-size: .95rem; }
  .cam-pildora { display: inline-flex; align-items: center; min-height: 32px; padding: 4px 12px; border-radius: 999px; font-size: .88rem; font-weight: 700; background: rgba(255,255,255,.12); color: #f1f5f4; }
  .cam-pildora.ok { background: #46c2a6; color: #062019; }
  .cam-pildora.aviso { background: #ffd27a; color: #2b1d00; }
  .cam-pildora.mal { background: #ff8a7a; color: #2b0a05; }
  .cam-estado { text-align: center; font-size: .9rem; padding: 6px 14px; min-height: 1.6em; color: #d5ebe5; }
  .cam-pie { display: flex; flex-wrap: wrap; gap: 8px; padding: 6px 12px; padding-bottom: max(12px, env(safe-area-inset-bottom)); }
  .cam-pie .cam-btn { flex: 1 1 0; min-width: 0; }
  .cam-oculto { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; }
  @media (prefers-reduced-motion: reduce) { .cam-escena.flash::after { animation: none; opacity: 0; } }`;
  let estiloPuesto = false;
  function ponerEstilo() {
    if (estiloPuesto) return;
    const st = document.createElement('style'); st.id = 'camara-estilos'; st.textContent = css; document.head.appendChild(st); estiloPuesto = true;
  }

  /* ---------------- sello dibujado en la imagen ---------------- */
  /** Copia la foto y le dibuja abajo una franja oscura con las líneas de texto (blanco, grande en proporción al ancho). */
  function estampar(origen, lineas) {
    const w = origen.width, h = origen.height;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d'); x.drawImage(origen, 0, 0);
    const fuente = p => `700 ${p}px "Nunito", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    let fs = Math.max(10, Math.round(w * 0.032));
    x.font = fuente(fs);
    const ancho = Math.max(...lineas.map(t => x.measureText(t).width)), cabe = w * 0.94;
    if (ancho > cabe) { fs = Math.max(8, Math.floor(fs * cabe / ancho)); x.font = fuente(fs); }
    const pad = Math.round(fs * 0.55), lh = Math.round(fs * 1.35), alto = Math.min(h, pad * 2 + lh * lineas.length);
    x.fillStyle = 'rgba(0, 0, 0, 0.8)'; x.fillRect(0, h - alto, w, alto);
    x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'left';
    lineas.forEach((t, i) => x.fillText(t, Math.round(w * 0.03), h - alto + pad + lh * (i + 0.5)));
    return cv;
  }

  /* ---------------- fecha de la foto (EXIF) y dibujo derecho ---------------- */
  /** Lee la fecha «DateTimeOriginal» (o «DateTime») del EXIF de un JPEG. `buf`: los primeros bytes del archivo. Devuelve milisegundos, o NaN si no hay. */
  function fechaExif(buf) {
    try {
      const v = new DataView(buf), n = v.byteLength;
      if (n < 12 || v.getUint16(0) !== 0xFFD8) return NaN;
      let p = 2;
      while (p + 4 <= n) {
        const m = v.getUint16(p);
        if ((m & 0xFF00) !== 0xFF00 || m === 0xFFDA) return NaN;
        const len = v.getUint16(p + 2);
        if (m === 0xFFE1 && p + 10 <= n && v.getUint32(p + 4) === 0x45786966) return leerTiff(v, p + 10, Math.min(n, p + 2 + len));
        p += 2 + len;
      }
    } catch (e) { /* EXIF dañado: se usa la fecha del archivo */ }
    return NaN;
  }
  function leerTiff(v, t, fin) {
    if (t + 8 > fin) return NaN;
    const bo = v.getUint16(t);
    if (bo !== 0x4949 && bo !== 0x4D4D) return NaN;
    const le = bo === 0x4949;
    const u16 = o => v.getUint16(o, le), u32 = o => v.getUint32(o, le);
    if (u16(t + 2) !== 42) return NaN;
    const texto = e => { const c = u32(e + 4), o = c > 4 ? t + u32(e + 8) : e + 8; if (c < 1 || o < t || o + c > fin) return ''; let s = ''; for (let i = 0; i < c; i++) { const b = v.getUint8(o + i); if (!b) break; s += String.fromCharCode(b); } return s; };
    const recorrer = (o, ids) => {
      const r = {}; if (o + 2 > fin) return r;
      const c = u16(o);
      for (let i = 0; i < c; i++) { const e = o + 2 + 12 * i; if (e + 12 > fin) break; const tag = u16(e); if (ids.includes(tag)) r[tag] = tag === 0x8769 ? u32(e + 8) : texto(e); }
      return r;
    };
    const i0 = recorrer(t + u32(t + 4), [0x8769, 0x0132]);
    const ex = i0[0x8769] ? recorrer(t + i0[0x8769], [0x9003]) : {};
    const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(ex[0x9003] || i0[0x0132] || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : NaN;
  }
  /** Cuándo se tomó una foto de archivo: la fecha del EXIF (si es JPEG y la trae) o la fecha del archivo. NaN si no se sabe. */
  async function fechaDeFoto(f) {
    let t = NaN;
    if (/jpe?g/i.test(f.type) || /\.jpe?g$/i.test(f.name || '')) { try { t = fechaExif(await f.slice(0, 262144).arrayBuffer()); } catch (e) { /* sin EXIF */ } }
    if (!isFinite(t) && f.lastModified > 0) t = f.lastModified;
    return t;
  }
  /** Pone la imagen derecha (respeta la orientación de la foto) y la achica a `L` de largo antes de sellarla: una foto de 12 MP gasta mucha memoria. */
  async function decodificar(origen, L) {
    let src = null, w = 0, h = 0;
    if (window.createImageBitmap) { try { src = await createImageBitmap(origen, { imageOrientation: 'from-image' }); w = src.width; h = src.height; } catch (e) { src = null; } }
    if (!src) {
      const url = URL.createObjectURL(origen);
      try { src = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('imagen')); i.src = url; }); w = src.naturalWidth || src.width; h = src.naturalHeight || src.height; }
      finally { URL.revokeObjectURL(url); }
    }
    const k = Math.min(1, L / Math.max(w, h));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
    if (src.close) src.close();
    return cv;
  }

  /* ---------------- explicaciones cuando no abre la cámara (mismo patrón de codigos.js) ---------------- */
  const ua = navigator.userAgent || '';
  const enOtraApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|; wv\)/i.test(ua);
  const esIphone = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const esAndroid = /Android/.test(ua);
  function explicar(e) {
    const n = (e && e.name) || '';
    if (!window.isSecureContext) return { t: 'La cámara solo funciona si la app se abre con https. Ábrela desde su enlace https.' };
    if (enOtraApp) return { t: 'Estás viendo la app dentro de otra aplicación (WhatsApp, Facebook…), que no deja usar la cámara.', pasos: [esIphone ? 'Toca los tres puntos o el botón de compartir y escoge «Abrir en Safari».' : 'Toca el menú de tres puntos y escoge «Abrir en Chrome».', 'O instala la app y ábrela desde su ícono.'] };
    if (n === 'NotAllowedError' || n === 'PermissionDeniedError' || n === 'SecurityError') {
      return { t: 'La cámara está bloqueada para esta app.', pasos: esIphone
        ? ['Abre Ajustes → Safari → Cámara y escoge «Preguntar» o «Permitir».', 'Si instalaste la app: Ajustes → la app → Cámara.', 'Vuelve aquí y toca Reintentar.']
        : esAndroid
          ? ['Toca el candado o el ícono junto a la dirección → Permisos → Cámara → Permitir.', 'Si instalaste la app: mantén presionado su ícono → Información de la app → Permisos → Cámara → Permitir.', 'Vuelve aquí y toca Reintentar.']
          : ['Haz clic en el candado junto a la dirección y permite la cámara.', 'Vuelve aquí y toca Reintentar.'] };
    }
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError') return { t: 'No encontré una cámara que se pueda usar en este dispositivo.' };
    if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return { t: 'Otra app está usando la cámara (la cámara del teléfono, WhatsApp, una videollamada…).', pasos: ['Cierra esa app.', 'Vuelve aquí y toca Reintentar.'] };
    if (n === 'Tiempo' || n === 'SinImagen') return { t: 'La cámara no respondió.', pasos: ['Cierra otras apps que usen la cámara.', 'Toca Reintentar. Si sigue igual, reinicia el navegador.'] };
    return { t: 'No se pudo abrir la cámara' + (n ? ` (${n})` : '') + '.', pasos: ['Toca Reintentar.'] };
  }

  // Cada intento de abrir la cámara tiene un tiempo máximo (hay teléfonos que se quedan pegados sin contestar).
  const conTiempo = (p, ms) => new Promise((ok, mal) => {
    const t = setTimeout(() => { const e = new Error('La cámara no respondió'); e.name = 'Tiempo'; mal(e); p.then(f => f && f.getTracks().forEach(x => x.stop()), () => {}); }, ms);
    p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); mal(e); });
  });
  // De lo más completo (cámara trasera en la mayor resolución) a lo más simple. Sin audio y sin pedir zoom (en Android eso abre un segundo permiso).
  const intentos = () => [
    { facingMode: { ideal: 'environment' }, width: { ideal: 4096 }, height: { ideal: 2160 } },
    { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    { facingMode: { ideal: 'environment' } },
    true
  ];

  let abierta = false;

  /* ---------------- la cámara ---------------- */
  function tomar(opc) {
    opc = opc || {};
    if (abierta) return Promise.resolve(null);
    abierta = true;
    ponerEstilo();
    const L = Number(opc.lado) || 1600, M = Number(opc.maximo) || 450000;
    const serie = Array.isArray(opc.serie) ? opc.serie.filter(p => Array.isArray(p) && p[0] != null) : [];
    const esSerie = serie.length > 0;

    const promesa = new Promise(resolver => {
      const antes = document.activeElement;
      const caja = document.createElement('div');
      caja.className = 'cam'; caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true'); caja.setAttribute('aria-labelledby', 'camTit');
      caja.innerHTML = `<div class="cam-barra"><button class="cam-btn" type="button" data-a="cancelar">${icono('x')}<span>Cancelar</span></button><h2 id="camTit">${esc(opc.titulo || 'Tomar foto')}</h2><button class="cam-btn" type="button" data-a="linterna" aria-pressed="false" aria-label="Linterna" hidden>${icono('linterna')}</button></div>
        <div class="cam-escena"><video playsinline muted aria-hidden="true" hidden></video><canvas class="cam-prev" role="img" aria-label="Foto tomada, con el sello de fecha y ubicación" hidden></canvas><div class="cam-sin" role="alert" hidden></div><div class="cam-tel"></div></div>
        <div class="cam-info"><span class="cam-paso" hidden></span><span class="cam-pildora">GPS buscando…</span></div>
        <div class="cam-estado" role="status" aria-live="polite"></div>
        <div class="cam-pie">
          <button class="cam-btn si" type="button" data-a="tomar" disabled hidden>${icono('camara')}<span>Tomar foto</span></button>
          <button class="cam-btn" type="button" data-a="singps" hidden>${icono('gps')}<span>Tomar sin GPS</span></button>
          <button class="cam-btn" type="button" data-a="atel" hidden>${icono('camara')}<span>Usar la cámara del teléfono</span></button>
          <button class="cam-btn" type="button" data-a="otra" hidden>${icono('reintentar')}<span>Otra vez</span></button>
          <button class="cam-btn si" type="button" data-a="usar" hidden>${icono('check')}<span>Usar foto</span></button>
        </div>`;
      document.body.appendChild(caja); document.body.classList.add('con-cam');
      const $ = s => caja.querySelector(s);
      const video = $('video'), prev = $('.cam-prev'), sin = $('.cam-sin'), tel = $('.cam-tel'), estado = $('.cam-estado'), pildora = $('.cam-pildora'), paso = $('.cam-paso'), escena = $('.cam-escena');
      const btn = a => $(`[data-a=${a}]`);
      // Campo de archivo: el que pasó la app o, si no hay, uno propio. En el teléfono abre la cámara normal.
      let inFoto = opc.respaldo && opc.respaldo.tagName === 'INPUT' ? opc.respaldo : null;
      if (!inFoto) {
        inFoto = document.createElement('input'); inFoto.type = 'file'; inFoto.accept = 'image/*'; inFoto.setAttribute('capture', 'environment');
        inFoto.className = 'cam-oculto'; inFoto.tabIndex = -1; inFoto.setAttribute('aria-hidden', 'true'); caja.appendChild(inFoto);
      }

      let flujo = null, fin = false, listo = false, modo = 'telefono';   // modo: 'telefono' | 'vivo' | 'revision' | 'sin'
      let linterna = false, pausada = false, empujado = false, ocupado = false, descartar = false, tDescartar = 0, tFlash = 0;
      let cur = null, ultimoSello = '', pasoActual = 0, tieneLinterna = false;
      const hechas = [];   // una por paso de la serie (o una sola)
      const nHechas = () => hechas.filter(Boolean).length;
      const ponerEstado = t => { estado.textContent = t; };

      /* ---- GPS: se enciende al abrir y nunca frena la foto ---- */
      const g = { id: null, estado: 'buscando', fix: null, desde: 0, tarda: false, rendido: false, hecho: false, tBoton: 0, tSenal: 0, tCorte: 0 };
      function detenerGps() {
        clearTimeout(g.tBoton); clearTimeout(g.tSenal); clearTimeout(g.tCorte);
        if (g.id != null) { try { navigator.geolocation.clearWatch(g.id); } catch (e) {} g.id = null; }
      }
      function alFix(pos) {
        if (fin) return;
        const c = pos && pos.coords; if (!c || !isFinite(c.latitude) || !isFinite(c.longitude)) return;
        const prec = isFinite(c.accuracy) ? Math.round(c.accuracy) : null, ahora = Date.now();
        // Se queda con la lectura más precisa, salvo que la guardada ya tenga más de 15 s.
        if (!g.fix || prec == null || g.fix.precision == null || prec <= g.fix.precision || ahora - g.fix.en > 15000) {
          g.fix = { lat: Number(c.latitude.toFixed(5)), lon: Number(c.longitude.toFixed(5)), precision: prec, en: ahora };
        }
        const primera = g.estado !== 'ok';
        g.estado = 'ok'; g.tarda = false;
        if (primera && modo === 'vivo') ponerEstado(`Ubicación lista (${g.fix.precision != null ? '±' + g.fix.precision + ' m' : 'sin precisión'}).`);
        // En una serie el GPS se busca una sola vez: se corta cuando la lectura ya es buena o a los 10 s de la primera.
        if (esSerie) {
          if (g.fix.precision != null && g.fix.precision <= 30) { g.hecho = true; detenerGps(); }
          else if (!g.tCorte) g.tCorte = setTimeout(() => { g.hecho = true; detenerGps(); }, 10000);
        }
        pintarGps();
      }
      function alErrorGps(e) {
        if (fin) return;
        if (e && e.code === 1) {   // permiso negado: no se insiste
          g.estado = 'negado'; g.tarda = false; detenerGps();
          if (!g.fix && modo === 'vivo') ponerEstado('No diste permiso de ubicación: la foto saldrá sin ubicación.');
        } else if (!g.fix) g.estado = 'sin-senal';
        pintarGps();
      }
      function iniciarGps() {
        if (g.id != null || g.hecho || g.rendido) return;
        if (!('geolocation' in navigator) || !navigator.geolocation) { g.estado = 'no-hay'; pintarGps(); return; }
        if (!g.fix) g.estado = 'buscando';
        g.desde = Date.now();
        try { g.id = navigator.geolocation.watchPosition(alFix, alErrorGps, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }); }
        catch (e) { g.estado = 'no-hay'; }
        clearTimeout(g.tBoton); clearTimeout(g.tSenal);
        g.tBoton = setTimeout(() => { if (!g.fix) { g.tarda = true; vista(); } }, ESPERA_BOTON_SIN_GPS);
        g.tSenal = setTimeout(() => { if (!g.fix && g.estado === 'buscando') { g.estado = 'sin-senal'; pintarGps(); } }, ESPERA_SIN_SENAL);
        pintarGps();
      }
      function pintarGps() {
        let t, c = '';
        if (g.fix) { t = g.fix.precision != null ? `GPS ±${g.fix.precision} m` : 'GPS listo'; c = g.fix.precision != null && g.fix.precision > 50 ? 'aviso' : 'ok'; }
        else if (g.estado === 'negado') { t = 'GPS sin permiso'; c = 'mal'; }
        else if (g.estado === 'no-hay') { t = 'Sin GPS en este equipo'; c = 'aviso'; }
        else if (g.estado === 'sin-senal') { t = 'GPS sin señal'; c = 'aviso'; }
        else t = 'GPS buscando…';
        if (pildora.textContent !== t) pildora.textContent = t;
        pildora.className = 'cam-pildora ' + c;
        if (modo === 'revision') pintarRevision();
        vista();
      }
      // Lo que se sabe del lugar en este momento (lo que quedará en info y en el sello).
      function datosGps(cap) {
        if (cap.origen === 'archivo') return { gps: 'no-hay', lat: null, lon: null, precision: null };
        if (g.fix) return { gps: 'ok', lat: g.fix.lat, lon: g.fix.lon, precision: g.fix.precision };
        return { gps: g.estado === 'negado' ? 'negado' : g.estado === 'no-hay' ? 'no-hay' : 'sin-senal', lat: null, lon: null, precision: null };
      }
      const nombrePaso = () => (esSerie ? String(serie[pasoActual][1] || serie[pasoActual][0]) : '');
      function lineasSello(cap, d, enVista) {
        const l = [fechaColombia(cap.t) + ' (Colombia)'];
        if (cap.origen === 'archivo') l.push('Foto de la galería, no se tomó en el momento');
        else if (cap.origen === 'telefono') l.push('Tomada con la cámara del teléfono');
        const gpsLinea = () => {
          if (d.gps === 'ok') return `Lat ${d.lat.toFixed(5)}  Lon ${d.lon.toFixed(5)}` + (d.precision != null ? `  ±${d.precision} m` : '');
          if (enVista && g.estado === 'buscando') return 'Buscando ubicación…';
          return 'Sin ubicación: ' + (d.gps === 'negado' ? 'permiso negado' : d.gps === 'no-hay' ? 'este equipo no tiene GPS' : 'sin señal');
        };
        if (cap.origen !== 'archivo') l.push(gpsLinea());
        const ctx = [opc.contexto, nombrePaso()].filter(Boolean).join(' · ');
        if (ctx) l.push(ctx);
        return l;
      }

      /* ---- pantalla según el modo ---- */
      function pintarTel() {
        const minis = esSerie ? '<div class="cam-minis">' + serie.map((p, i) => {
          const n = String(p[1] || p[0]);
          return hechas[i]
            ? `<button type="button" class="cam-mini${i === pasoActual ? ' actual' : ''}" data-a="rehacer" data-i="${i}" aria-label="Repetir la foto: ${esc(n)}"><img src="${esc(hechas[i].dato)}" alt=""><span>${esc(n)}</span></button>`
            : `<span class="cam-mini vacio${i === pasoActual ? ' actual' : ''}"><span>${i + 1}</span><span>${esc(n)}</span></span>`;
        }).join('') + '</div>' : '';
        tel.innerHTML = `${minis}<p>${esSerie ? 'Toca «Tomar foto»: se abre la cámara de tu teléfono para esta foto.' : 'Toca «Tomar foto»: se abre la cámara de tu teléfono.'} Al volver, la foto queda con el sello de fecha y ubicación.</p>`
          + `<button class="cam-btn si grande" type="button" data-a="archivo">${icono('camara')}<span>Tomar foto</span></button>`
          + `<button class="cam-btn" type="button" data-a="vivo">${icono('camara')}<span>Usar la cámara de la app</span></button>`;
      }
      function irTelefono(msg, enfocar) {
        cur = null; ultimoSello = ''; modo = 'telefono';
        pintarTel(); ponerEstado(msg || 'Toca «Tomar foto» para abrir la cámara del teléfono.'); vista();
        if (enfocar) { const b = tel.querySelector('[data-a=archivo]'); if (b) b.focus(); }
      }
      function vista() {
        if (fin) return;
        video.hidden = modo !== 'vivo'; prev.hidden = modo !== 'revision'; sin.hidden = modo !== 'sin'; tel.hidden = modo !== 'telefono';
        btn('tomar').hidden = modo !== 'vivo'; btn('tomar').disabled = !listo || ocupado;
        btn('atel').hidden = modo !== 'vivo';
        btn('singps').hidden = !(modo === 'vivo' && g.tarda && !g.fix && !g.rendido && g.estado !== 'negado' && g.estado !== 'no-hay');
        btn('otra').hidden = btn('usar').hidden = modo !== 'revision';
        btn('usar').disabled = ocupado;
        paso.hidden = !esSerie || modo === 'sin'; if (esSerie) paso.textContent = `Foto ${pasoActual + 1} de ${serie.length}: ${nombrePaso()}`;
        // Una foto de la galería no tiene GPS que mostrar.
        pildora.hidden = modo === 'sin' || (modo === 'revision' && !!cur && cur.origen === 'archivo');
        $('.cam-info').hidden = pildora.hidden && paso.hidden;
        btn('linterna').hidden = !(modo === 'vivo' && flujo && tieneLinterna);
        const cancelar = btn('cancelar').querySelector('span'), n = nHechas();
        cancelar.textContent = descartar ? `Descartar ${n} foto${n === 1 ? '' : 's'}` : 'Cancelar';
      }
      function pintarRevision() {
        if (!cur) return;
        const l = lineasSello(cur, datosGps(cur), true), clave = l.join('\n');
        if (clave === ultimoSello) return;
        ultimoSello = clave;
        const cv = estampar(cur.frame, l);
        prev.width = cv.width; prev.height = cv.height; prev.getContext('2d').drawImage(cv, 0, 0);
      }

      /* ---- cerrar (siempre suelta la cámara y el GPS) ---- */
      function soltarCamara() { if (flujo) { flujo.getTracks().forEach(t => t.stop()); flujo = null; } video.srcObject = null; listo = false; }
      function cerrar(v) {
        if (fin) return; fin = true;
        clearTimeout(tDescartar); clearTimeout(tFlash);
        soltarCamara(); detenerGps();
        window.removeEventListener('popstate', alAtras);
        document.removeEventListener('visibilitychange', alVisibilidad);
        document.removeEventListener('keydown', alEscape, true);
        document.removeEventListener('change', alArchivo, true);
        caja.remove(); document.body.classList.remove('con-cam');
        if (empujado) { empujado = false; try { history.back(); } catch (e) {} }
        if (antes && antes.isConnected) try { antes.focus({ preventScroll: true }); } catch (e) {}
        abierta = false;
        resolver(v);
      }
      // En una serie con fotos ya tomadas, salir pide un segundo toque (así no se pierden 4 fotos por un toque sin querer).
      function pedirCancelar() {
        if (esSerie && nHechas() && !descartar) {
          descartar = true; vista();
          ponerEstado('Si sales ahora se pierden las fotos ya tomadas. Toca otra vez para descartarlas.');
          clearTimeout(tDescartar); tDescartar = setTimeout(() => { descartar = false; vista(); }, 5000);
          return false;
        }
        cerrar(null); return true;
      }
      const alAtras = () => {
        empujado = false;
        if (!pedirCancelar() && !fin) { try { history.pushState({ camara: 1 }, ''); empujado = true; } catch (e) {} }
      };
      // Escape se atrapa en todo el documento: cierra solo la cámara y no llega a la hoja que hay detrás.
      function alEscape(ev) { if (ev.key === 'Escape' && !fin) { ev.preventDefault(); ev.stopPropagation(); pedirCancelar(); } }
      // Al salir de la app la cámara en vivo se apaga (el iPhone la corta igual) y al volver se abre otra vez.
      const alVisibilidad = () => {
        if (fin) return;
        if (document.hidden && flujo) { pausada = true; soltarCamara(); vista(); }
        else if (!document.hidden && pausada) { pausada = false; arrancar(); }
      };
      document.addEventListener('visibilitychange', alVisibilidad);
      document.addEventListener('keydown', alEscape, true);
      try { history.pushState({ camara: 1 }, ''); empujado = true; window.addEventListener('popstate', alAtras); } catch (e) {}

      /* ---- cámara en vivo de la app (segunda opción) ---- */
      const reproducir = () => { try { const p = video.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
      async function pedirCamara() {
        let ultimo = null, ocupada = false;
        for (const v of intentos()) {
          if (fin) return null;
          try { return await conTiempo(navigator.mediaDevices.getUserMedia({ video: v, audio: false }), window.__camaraEspera || 12000); }
          catch (e) {
            ultimo = e;
            // Cámara ocupada (a veces es la misma app que la soltó hace un instante): se espera medio segundo y se repite una vez.
            if (e && e.name === 'NotReadableError' && !ocupada) {
              ocupada = true; await new Promise(r => setTimeout(r, 500));
              try { return await conTiempo(navigator.mediaDevices.getUserMedia({ video: v, audio: false }), window.__camaraEspera || 12000); } catch (e2) { ultimo = e2; }
            }
            // Sin permiso, sin https o cámara pegada: otro intento no cambia nada (y haría esperar más).
            if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'PermissionDeniedError' || e.name === 'Tiempo')) throw e;
          }
        }
        throw ultimo || new Error('No se pudo abrir la cámara');
      }
      // Espera a que lleguen imágenes de verdad (hay cámaras que «abren» pero no mandan nada).
      const conImagen = () => new Promise((ok, mal) => {
        if (video.readyState >= 2 && video.videoWidth) return ok();
        const t = setTimeout(() => { video.removeEventListener('loadeddata', listoImg); const e = new Error('La cámara no manda imagen'); e.name = 'SinImagen'; mal(e); }, window.__camaraEspera || 8000);
        function listoImg() { clearTimeout(t); ok(); }
        video.addEventListener('loadeddata', listoImg, { once: true });
      });
      function mostrarSin(info, reintentar) {
        modo = 'sin'; listo = false;
        sin.innerHTML = `<p>${esc(info.t)}</p>${info.pasos ? `<ol class="cam-pasos">${info.pasos.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}`
          + (reintentar ? `<button class="cam-btn" type="button" data-a="reintentar">${icono('girar')}<span>Reintentar</span></button>` : '')
          + `<button class="cam-btn si" type="button" data-a="archivo">${icono('camara')}<span>Usar la cámara del teléfono</span></button>`
          + `<p class="cam-ayuda">La foto se guarda igual, con su sello de fecha y ubicación.</p>`;
        ponerEstado(''); vista();
        const b = sin.querySelector('[data-a=archivo]'); if (b) b.focus();
      }
      async function arrancar() {
        if (modo === 'sin' || modo === 'telefono') modo = 'vivo';
        listo = false; vista();
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          return mostrarSin(enOtraApp || !window.isSecureContext ? explicar(null) : { t: 'Este navegador no deja usar la cámara en vivo.' }, false);
        }
        iniciarGps();
        if (modo === 'vivo') ponerEstado('Abriendo la cámara…');
        try {
          const nuevo = await pedirCamara();
          if (!nuevo) return;
          if (fin) { nuevo.getTracks().forEach(t => t.stop()); return; }
          soltarCamara(); flujo = nuevo; video.srcObject = flujo;
          try {
            try { await video.play(); } catch (e) {}
            await conImagen();
          } catch (e) { soltarCamara(); throw e; }   // una cámara que «abre» pero no manda imagen se apaga (si no, su luz queda prendida)
        } catch (e) {
          if (fin) return;
          if (modo === 'revision') return;   // la foto que se está revisando no se pierde; al tocar «Otra vez» se reintenta
          const n = e && e.name;
          if (n !== 'NotAllowedError' && n !== 'PermissionDeniedError' && window.nube && window.nube.reportarError) window.nube.reportarError(e, 'camara.abrir');
          return mostrarSin(explicar(e), true);
        }
        if (fin) return;
        // Linterna y enfoque continuo: solo si esta cámara los tiene.
        const pista = flujo.getVideoTracks()[0], cap = pista && pista.getCapabilities ? pista.getCapabilities() || {} : {};
        if (pista && Array.isArray(cap.focusMode) && cap.focusMode.includes('continuous')) { try { await pista.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) { /* sin enfoque continuo */ } }
        // Si otra app se lleva la cámara mientras se encuadra, se avisa en vez de dejar la imagen congelada.
        if (pista) pista.addEventListener('ended', () => { if (!fin && flujo && flujo.getVideoTracks()[0] === pista && modo === 'vivo') { soltarCamara(); mostrarSin(explicar({ name: 'NotReadableError' }), true); } });
        tieneLinterna = !!cap.torch; linterna = false; btn('linterna').setAttribute('aria-pressed', 'false');
        listo = true;
        if (modo === 'vivo') ponerEstado('Apunta y toca Tomar foto.');
        vista();
        if (modo === 'vivo' && caja.contains(document.activeElement) && document.activeElement === btn('cancelar') && !descartar) btn('tomar').focus();
      }

      /* ---- tomar, revisar y usar ---- */
      function aRevision(frame, t, origen) {
        cur = { frame, t, origen }; ultimoSello = ''; modo = 'revision';
        ponerEstado('Revisa que se vea bien y que el texto de abajo se lea.');
        pintarRevision(); vista();
        btn('usar').focus();
      }
      async function capturar(sinGps) {
        if (!flujo || !video.videoWidth || video.readyState < 2 || modo !== 'vivo' || ocupado) return;
        ocupado = true; vista();
        const t = Date.now(), w = video.videoWidth, h = video.videoHeight, k = Math.min(1, L / Math.max(w, h));
        let frame = document.createElement('canvas'); frame.width = Math.max(1, Math.round(w * k)); frame.height = Math.max(1, Math.round(h * k));
        frame.getContext('2d').drawImage(video, 0, 0, frame.width, frame.height);
        if (sinGps) { g.rendido = true; detenerGps(); if (!g.fix) g.estado = 'sin-senal'; pintarGps(); }
        try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) {}
        escena.classList.remove('flash'); void escena.offsetWidth; escena.classList.add('flash');
        clearTimeout(tFlash); tFlash = setTimeout(() => escena.classList.remove('flash'), 400);
        // Foto de verdad (no un cuadro del video) cuando el navegador la sabe tomar; si no, se queda el cuadro del video.
        const pista = flujo.getVideoTracks()[0];
        if (window.ImageCapture && pista) {
          try {
            const blob = await Promise.race([new window.ImageCapture(pista).takePhoto(), new Promise((_, no) => setTimeout(() => no(new Error('tarda')), 5000))]);
            const c = await decodificar(blob, L); if (c && c.width >= 100 && c.height >= 100) frame = c;
          } catch (e) { /* se usa el cuadro del video */ }
        }
        ocupado = false;
        if (fin || modo !== 'vivo') { vista(); return; }
        try { video.pause(); } catch (e) {}
        aRevision(frame, t, 'camara');
      }
      function otraVez() {
        cur = null; ultimoSello = ''; modo = 'vivo';
        if (flujo) { reproducir(); listo = true; ponerEstado('Apunta y toca Tomar foto.'); vista(); btn('tomar').focus(); }
        else { vista(); arrancar(); }
      }
      function terminar() {
        const lista = hechas.filter(Boolean), primera = lista[0], conCamara = lista.find(h => h.origen !== 'archivo') || primera;
        const info = { tomadaEn: new Date(primera.t).toISOString(), lat: conCamara.d.lat, lon: conCamara.d.lon, precision: conCamara.d.precision, gps: conCamara.d.gps,
          origen: lista.some(h => h.origen === 'archivo') ? 'archivo' : lista.some(h => h.origen === 'telefono') ? 'telefono' : 'camara', sello: primera.lineas };
        if (!esSerie) return cerrar({ foto: primera.dato, info });
        info.tomadas = {}; const fotos = {};
        serie.forEach((p, i) => { if (hechas[i]) { fotos[p[0]] = hechas[i].dato; info.tomadas[p[0]] = new Date(hechas[i].t).toISOString(); } });
        cerrar({ fotos, info });
      }
      function usar() {
        if (!cur || ocupado) return;
        ocupado = true; vista();
        const via = cur.via;
        try {
          const d = datosGps(cur), lineas = lineasSello(cur, d, false);
          const dato = window.UI.comprimir(estampar(cur.frame, lineas), M, L);
          hechas[esSerie ? pasoActual : 0] = { dato, t: cur.t, origen: cur.origen, d, lineas };
        } catch (e) {
          ocupado = false; vista();
          ponerEstado(e && e.message === 'grande' ? 'La foto pesa demasiado. Toca Otra vez e intenta de nuevo.' : 'No se pudo preparar la foto. Toca Otra vez.');
          return;
        }
        ocupado = false; cur = null; ultimoSello = '';
        const falta = esSerie ? serie.findIndex((p, i) => !hechas[i]) : -1;
        if (falta >= 0) {
          pasoActual = falta; descartar = false;
          const msg = `Foto guardada. Sigue: ${nombrePaso()}.`;
          if (flujo && via !== 'archivo') { otraVez(); ponerEstado(msg); } else irTelefono(msg, true);
          return;
        }
        terminar();
      }

      /* ---- foto de la cámara del teléfono o de la galería ---- */
      async function desdeArchivo(f) {
        if (!f || !/^image\//.test(f.type) || /svg/i.test(f.type)) { ponerEstado('Ese archivo no es una foto. Toca «Tomar foto» e intenta otra vez.'); return; }
        ponerEstado('Preparando la foto…');
        let frame, t;
        try { [frame, t] = await Promise.all([decodificar(f, L), fechaDeFoto(f)]); }
        catch (e) { if (!fin) ponerEstado('No se pudo leer la foto. Intenta otra vez.'); return; }
        if (fin) return;
        // Menos de 3 minutos: se tomó con la cámara del teléfono ahora mismo. Más vieja (o sin fecha): es de la galería.
        const conocida = isFinite(t), ahora = Date.now(), reciente = conocida && Math.abs(ahora - t) < RECIENTE;
        aRevision(frame, conocida ? t : ahora, reciente ? 'telefono' : 'archivo');
        cur.via = 'archivo';
      }
      // Mientras la cámara está abierta, el «change» del campo de archivo es solo de la cámara (no llega al que tenga la app).
      function alArchivo(ev) {
        if (ev.target !== inFoto) return;
        ev.stopImmediatePropagation(); ev.stopPropagation();
        const f = inFoto.files && inFoto.files[0]; inFoto.value = '';
        if (f) desdeArchivo(f);
      }
      document.addEventListener('change', alArchivo, true);

      /* ---- toques y teclado ---- */
      caja.addEventListener('click', async ev => {
        const a = ev.target.closest('[data-a]'); if (!a || a.disabled) return;
        const q = a.dataset.a;
        if (q === 'cancelar') pedirCancelar();
        else if (q === 'tomar') capturar(false);
        else if (q === 'singps') capturar(true);
        else if (q === 'usar') usar();
        else if (q === 'otra') { if (cur && cur.via === 'archivo') irTelefono('', true); else otraVez(); }
        else if (q === 'vivo') { modo = 'vivo'; cur = null; arrancar(); }
        else if (q === 'atel') { soltarCamara(); irTelefono('', true); }
        else if (q === 'rehacer') { const i = Number(a.dataset.i); if (hechas[i]) { pasoActual = i; descartar = false; irTelefono(`Repite la foto: ${nombrePaso()}.`, true); } }
        else if (q === 'reintentar') arrancar();
        else if (q === 'archivo') { inFoto.value = ''; try { inFoto.click(); } catch (e) {} }
        else if (q === 'linterna' && flujo) {
          const quiero = !linterna;
          try { await flujo.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: quiero }] }); linterna = quiero; a.setAttribute('aria-pressed', String(quiero)); }
          catch (e) { linterna = false; a.setAttribute('aria-pressed', 'false'); ponerEstado('Esta cámara no dejó prender la linterna.'); }
        }
      });
      caja.addEventListener('keydown', ev => {
        if (ev.key !== 'Tab') return;
        ev.stopPropagation();
        const f = [...caja.querySelectorAll('button')].filter(b => !b.hidden && !b.disabled && b.offsetParent !== null);
        if (!f.length) { ev.preventDefault(); return; }
        if (ev.shiftKey && (document.activeElement === f[0] || !caja.contains(document.activeElement))) { ev.preventDefault(); f[f.length - 1].focus(); }
        else if (!ev.shiftKey && (document.activeElement === f[f.length - 1] || !caja.contains(document.activeElement))) { ev.preventDefault(); f[0].focus(); }
      });
      // Primero la cámara del teléfono: el GPS se busca desde ya y la cámara en vivo solo se abre si la persona la pide.
      iniciarGps();
      pintarGps();
      irTelefono();
      const bt = tel.querySelector('[data-a=archivo]'); if (bt) bt.focus();
    });
    // Pase lo que pase (incluso un error inesperado), se puede volver a abrir la cámara.
    promesa.then(() => { abierta = false; }, () => { abierta = false; });
    return promesa;
  }

  window.Camara = Object.freeze({ tomar, fechaColombia, fechaExif });
})();
