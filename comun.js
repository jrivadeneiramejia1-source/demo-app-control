/* comun.js — Ayudas de interfaz compartidas por Equipos y Entregas.
   - Hojas (.backdrop) y visor como diálogos accesibles: foco al abrir, foco atrapado y devuelto al cerrar, sin desplazar el fondo.
   - vacio(), esqueleto() y foto() para estados vacíos, cargas y cambios sin guardar.
   - antes() para que las tarjetas se deslicen a su nuevo puesto, celebrar() (confeti) y vibrar(). */
(function () {
  'use strict';
  const BASE = document.currentScript && document.currentScript.src ? new URL('.', document.currentScript.src) : new URL('../', location.href);
  const FOCO = 'a[href], summary, button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]):not([tabindex="-1"]):not(.combo-nativo), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const esH = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ico = n => (window.ico ? window.ico(n) : '');
  const abiertos = [];   // pila de diálogos abiertos: { el, volver }
  const visible = el => !el.hidden && el.isConnected;
  const googleActivo = () => window.ENTRAR_CON_GOOGLE !== false;
  const PAGINAS = new Map();   // listas largas por partes: clave → { filas (HTML), mostradas }
  // «Ver más»: agrega las siguientes filas al final de la lista que está justo antes del botón.
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-mas]'); if (!b) return;
    let lista = b.previousElementSibling;
    if (lista && lista.classList.contains('tabla-scroll')) lista = lista.querySelector('table') || lista;   // la tabla puede ir dentro de su contenedor de desplazamiento
    const p = PAGINAS.get(b.dataset.mas);
    if (!p || !lista) { b.remove(); return; }
    const cont = lista.tagName === 'TABLE' ? lista.tBodies[0] : lista, n = Number(b.dataset.n) || 50, desde = cont.children.length;
    p.mostradas = Math.min(p.filas.length, desde + n);
    cont.insertAdjacentHTML('beforeend', p.filas.slice(desde, p.mostradas).join(''));
    if (window.llenarIconos) window.llenarIconos(cont);
    if (p.mostradas >= p.filas.length) b.remove(); else b.textContent = `Ver más (${p.filas.length - p.mostradas} más)`;
  });

  function preparar(el) {
    if (el.dataset.dialogo) return;
    el.dataset.dialogo = '1';
    const caja = el.classList.contains('backdrop') ? el.querySelector('.sheet') : el;
    if (!caja) return;
    if (!caja.hasAttribute('tabindex')) caja.setAttribute('tabindex', '-1');
    // Si la caja ya es un diálogo (o un formulario, que no admite ese papel), el papel lo lleva el fondo.
    const quien = caja.getAttribute('role') ? caja : (caja.tagName === 'FORM' ? el : caja);
    if (!quien.getAttribute('role')) quien.setAttribute('role', 'dialog');
    quien.setAttribute('aria-modal', 'true');
    if (caja !== quien) caja.removeAttribute('aria-labelledby');
    if (!quien.getAttribute('aria-labelledby') && !quien.getAttribute('aria-label')) {
      const t = caja.querySelector('h2, h3, [data-titulo]');
      if (t) { if (!t.id) t.id = 'dlg-t-' + Math.random().toString(36).slice(2, 7); quien.setAttribute('aria-labelledby', t.id); }
    }
  }
  function cajaDe(el) { return el.classList.contains('backdrop') ? el.querySelector('.sheet') : el; }
  /** Con una hoja abierta, el fondo (encabezado, contenido, pestañas) y las hojas de abajo quedan «inertes»: no reciben foco ni toques
      y el lector de pantalla no los lee. Solo la hoja de arriba se toca. */
  function fondoInerte() {
    const arriba = abiertos.length ? abiertos[abiertos.length - 1].el : null;
    document.querySelectorAll('a.saltar, header.top, main, nav.tabs, #navLateral').forEach(x => { if (arriba) x.setAttribute('inert', ''); else x.removeAttribute('inert'); });
    abiertos.forEach(a => { if (a.el === arriba) a.el.removeAttribute('inert'); else a.el.setAttribute('inert', ''); });
  }
  function alAbrir(el) {
    if (abiertos.some(a => a.el === el)) return;
    abiertos.push({ el, volver: document.activeElement });
    document.body.classList.add('con-hoja');
    fondoInerte();
    // El foco va a la hoja (no a un campo) para que el teclado del teléfono no tape el contenido.
    requestAnimationFrame(() => {
      if (!visible(el)) return;
      const caja = cajaDe(el), activo = document.activeElement;
      if (caja && !caja.contains(activo)) { caja.focus({ preventScroll: true }); caja.scrollTop = 0; }
    });
  }
  function alCerrar(el) {
    const i = abiertos.findIndex(a => a.el === el); if (i < 0) return;
    const [a] = abiertos.splice(i, 1);
    el.removeAttribute('inert');
    if (!abiertos.length) document.body.classList.remove('con-hoja');
    fondoInerte();   // antes de devolver el foco: un elemento inerte no lo recibe
    const destino = a.volver && a.volver.isConnected && !a.volver.closest('[hidden]') ? a.volver : null;
    if (destino && (!document.activeElement || document.activeElement === document.body || el.contains(document.activeElement))) {
      try { destino.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  function vigilar(el) {
    preparar(el);
    new MutationObserver(() => { visible(el) ? alAbrir(el) : alCerrar(el); }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
    if (visible(el)) alAbrir(el);
  }
  // Tab y Mayús+Tab no salen del diálogo de arriba.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || !abiertos.length || document.querySelector('.cod')) return;
    const top = abiertos[abiertos.length - 1].el; if (!visible(top)) return;
    const f = [...top.querySelectorAll(FOCO)].filter(x => x.offsetParent !== null || x === document.activeElement);
    if (!f.length) { e.preventDefault(); return; }
    const primero = f[0], ultimo = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === primero || !top.contains(document.activeElement))) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && (document.activeElement === ultimo || !top.contains(document.activeElement))) { e.preventDefault(); primero.focus(); }
  });
  function iniciar() {
    document.querySelectorAll('.backdrop, .visor').forEach(vigilar);
    // Las hojas que se crean después (por ejemplo, las de nube.js) también se vigilan.
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
      if (n.nodeType === 1 && (n.matches('.backdrop, .visor'))) vigilar(n);
    }))).observe(document.body, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();

  /* ---------- tema: automático (el del teléfono), claro u oscuro ---------- */
  // Se guarda en el teléfono y lo comparten Equipos y Entregas. En <head> hay una línea que lo aplica antes de pintar.
  const TEMAS = [
    { k: 'auto', n: 'automático, igual que el teléfono', ico: 'temaAuto' },
    { k: 'light', n: 'claro', ico: 'temaSol' },
    { k: 'dark', n: 'oscuro', ico: 'temaLuna' }
  ];
  const HERO = { light: '#0B5A8A', dark: '#12405F' };
  const leerTema = () => { try { const t = localStorage.getItem('cp_tema'); return t === 'light' || t === 'dark' ? t : 'auto'; } catch (e) { return 'auto'; } };
  function ponerTema(t, avisar) {
    const raiz = document.documentElement;
    if (t === 'auto') raiz.removeAttribute('data-theme'); else raiz.dataset.theme = t;
    try { t === 'auto' ? localStorage.removeItem('cp_tema') : localStorage.setItem('cp_tema', t); } catch (e) {}
    // La barra del teléfono toma el color del encabezado del tema que se ve.
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
      const media = (m.getAttribute('media') || '').includes('dark') ? 'dark' : 'light';
      m.setAttribute('content', HERO[t === 'auto' ? media : t]);
    });
    const b = document.getElementById('btnTema'), d = TEMAS.find(x => x.k === t);
    if (b) {
      const sig = TEMAS[(TEMAS.indexOf(d) + 1) % TEMAS.length];
      b.innerHTML = ico(d.ico);
      b.setAttribute('aria-label', `Tema ${d.n}. Toca para cambiar a ${sig.k === 'auto' ? 'automático' : sig.n}`);
      b.title = `Tema ${d.k === 'auto' ? 'automático' : d.n}`;
    }
    if (avisar && typeof window.toast === 'function') window.toast(`Tema ${d.n}`);
    window.dispatchEvent(new CustomEvent('app:tema-cambio', { detail: { tema: t } }));
  }
  function cambiarTema() {
    const i = TEMAS.findIndex(x => x.k === leerTema());
    ponerTema(TEMAS[(i + 1) % TEMAS.length].k, true);
  }
  function iniciarTema() {
    ponerTema(leerTema(), false);
    const b = document.getElementById('btnTema');
    if (b) b.onclick = cambiarTema;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarTema); else iniciarTema();

  const quieto = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const previos = new Map();
  // Las cifras del tablero suben o bajan contando hasta su valor nuevo.
  function contar(raiz) {
    if (!raiz) return;
    raiz.querySelectorAll('.num[data-k]').forEach(el => {
      const k = el.dataset.k, fin = Number(el.textContent) || 0, ini = previos.has(k) ? previos.get(k) : 0;
      previos.set(k, fin);
      if (ini === fin || quieto() || !Number.isFinite(fin)) return;
      const t0 = performance.now(), dur = Math.min(650, 250 + Math.abs(fin - ini) * 40);
      el.textContent = ini;
      const paso = t => {
        if (!el.isConnected) return;
        const x = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - x, 3);
        el.textContent = Math.round(ini + (fin - ini) * e);
        if (x < 1) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    });
  }
  /* ---------- movimiento ---------- */
  // Vibración corta (solo después de que la persona tocó la pantalla; en iPhone no existe y no pasa nada).
  const vibrar = p => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch (e) {} };
  // Tarjetas que se deslizan (FLIP): se mide dónde estaba cada tarjeta antes de pintar la lista y después se anima
  // desde ahí hasta su puesto nuevo. Las que aparecen entran suave. Uso: const mover = UI.antes(lista); lista.innerHTML = …; mover();
  const CLAVES = ['data-key', 'data-rec', 'data-eq', 'data-en', 'data-t', 'data-eq-abrir'];
  const SEL_CLAVE = CLAVES.map(c => `[${c}]`).join(',');
  function claveDe(el) {
    const d = CLAVES.some(c => el.hasAttribute(c)) ? el : el.querySelector(SEL_CLAVE);
    if (d) { const c = CLAVES.find(x => d.hasAttribute(x)); return c + '=' + d.getAttribute(c); }
    if (el.matches('.grupo, .month')) return 'txt=' + ((el.querySelector('.cab') || el).textContent || '').trim();
    return '';
  }
  function antes(cont) {
    const nada = () => {};
    if (!cont || quieto() || document.hidden || !cont.children.length || typeof cont.animate !== 'function' || !cont.getClientRects().length) return nada;
    const r0 = new Map();
    for (const el of cont.children) { const k = claveDe(el); if (k && !r0.has(k)) { const r = el.getBoundingClientRect(); if (r.width) r0.set(k, r); } }
    if (!r0.size) return nada;
    return () => {
      const alto = innerHeight; let nuevos = 0;
      for (const el of cont.children) {
        const k = claveDe(el); if (!k) continue;
        const r1 = el.getBoundingClientRect();
        if (r1.bottom < -40 || r1.top > alto + 40) continue;   // fuera de la pantalla: no se anima
        const p = r0.get(k), dx = p ? p.left - r1.left : 0, dy = p ? p.top - r1.top : 0;
        if (!p || Math.abs(dy) > alto) {
          if (++nuevos <= 6) el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: (nuevos - 1) * 30, easing: 'ease-out', fill: 'backwards' });
          continue;
        }
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: Math.round(Math.min(420, 230 + Math.abs(dy) * 0.2)), easing: 'cubic-bezier(.2, .9, .3, 1)' });
      }
    };
  }
  // Confeti al terminar algo importante. La librería (lib/confetti.js, 11 KB) se carga solo la primera vez.
  let confeti = null, toque = null;
  document.addEventListener('pointerdown', e => { toque = { x: e.clientX, y: e.clientY, t: Date.now() }; }, { capture: true, passive: true });
  const cargarConfeti = () => confeti || (confeti = new Promise((ok, mal) => {
    if (typeof window.confetti === 'function') return ok(window.confetti);
    const s = document.createElement('script'); s.src = new URL('lib/confetti.js', BASE).href; s.async = true;
    s.onload = () => (typeof window.confetti === 'function' ? ok(window.confetti) : mal(new Error('confeti')));
    s.onerror = () => { confeti = null; mal(new Error('No se pudo cargar el confeti')); };
    document.head.append(s);
  }));
  function celebrar() {
    vibrar([14, 60, 22]);
    if (quieto()) return Promise.resolve(false);
    const t = toque && Date.now() - toque.t < 15000 ? toque : null;
    const origen = { x: t ? t.x / innerWidth : 0.5, y: t ? Math.min(0.9, t.y / innerHeight) : 0.65 };
    const css = getComputedStyle(document.documentElement), colores = ['--accent', '--disco', '--warn', '--org', '--accent-soft'].map(v => css.getPropertyValue(v).trim()).filter(c => /^#[0-9a-f]{3,8}$/i.test(c));
    return cargarConfeti().then(c => {
      // Lienzo propio, oculto para los lectores de pantalla, que se quita al terminar.
      const lienzo = document.createElement('canvas');
      lienzo.className = 'confeti'; lienzo.setAttribute('aria-hidden', 'true');
      document.body.append(lienzo);
      const disparar = c.create(lienzo, { resize: true, disableForReducedMotion: true });
      const fin = disparar({ particleCount: 70, spread: 75, startVelocity: 34, gravity: 1.05, ticks: 170, scalar: 0.9, origin: origen, colors: colores.length ? colores : undefined });
      Promise.resolve(fin).catch(() => {}).then(() => { try { disparar.reset(); } catch (e) {} lienzo.remove(); });
      return true;
    }).catch(() => false);
  }

  const MAL = /^(no |sin conexi|la base de datos|solo lectura|ya hay|falta|ese |esa |todav[ií]a no|el escáner|hay una versi|primero|la fecha|tu cuenta|se cort|el nombre no)/i;
  const BIEN = /(guardad|marcad|registrad|agregad|eliminad|listo|conectada|descargad|importad|recortad|escanead|archivo listo|^equipos:|actualizad)/i;
  /* Índices en memoria: buscar por id (o agrupar por un campo) sin recorrer toda la lista cada vez. Se rehacen solos cuando llega una lista nueva. */
  const indices = new WeakMap();
  function indiceDe(lista, campo, agrupa) {
    const llave = (agrupa ? 'g:' : 'i:') + campo, guardado = indices.get(lista) || {};
    let m = guardado[llave];
    if (!m || m.n !== lista.length) {
      const mapa = new Map();
      lista.forEach(x => { const k = x[campo]; if (agrupa) { const l = mapa.get(k); if (l) l.push(x); else mapa.set(k, [x]); } else if (!mapa.has(k)) mapa.set(k, x); });
      m = guardado[llave] = { n: lista.length, mapa };
      indices.set(lista, guardado);
    }
    return m.mapa;
  }
  const indice = (lista, campo) => indiceDe(lista, campo || 'id', false);
  const agrupar = (lista, campo) => indiceDe(lista, campo, true);
  /** Marca un campo con error para los lectores de pantalla (aria-invalid y aria-describedby al mensaje) y lo desmarca en cuanto se corrige.
      Si el campo es un <select> mejorado por Combo, marca el botón visible (-combo) en su lugar. */
  function marcarInvalido(campo, idMensaje) {
    const destino = campo && window.Combo && typeof window.Combo.controlVisible === 'function' ? window.Combo.controlVisible(campo) : campo;
    document.querySelectorAll('[aria-invalid="true"][data-err-marcado]').forEach(x => { if (x !== destino) { x.removeAttribute('aria-invalid'); x.removeAttribute('data-err-marcado'); if (x.dataset.errDesc) { x.removeAttribute('aria-describedby'); delete x.dataset.errDesc; } } });
    if (!destino || !destino.setAttribute) return;
    destino.setAttribute('aria-invalid', 'true'); destino.setAttribute('data-err-marcado', '1');
    if (idMensaje && !destino.getAttribute('aria-describedby')) { destino.setAttribute('aria-describedby', idMensaje); destino.dataset.errDesc = '1'; }
    const quitar = () => {
      destino.removeAttribute('aria-invalid'); destino.removeAttribute('data-err-marcado');
      if (destino.dataset.errDesc) { destino.removeAttribute('aria-describedby'); delete destino.dataset.errDesc; }
      destino.removeEventListener('input', quitar); destino.removeEventListener('change', quitar);
      if (campo && campo !== destino) { campo.removeEventListener('input', quitar); campo.removeEventListener('change', quitar); }
    };
    destino.addEventListener('input', quitar); destino.addEventListener('change', quitar);
    if (campo && campo !== destino) { campo.addEventListener('input', quitar); campo.addEventListener('change', quitar); }
  }
  /* ---- datos de las fotos hechas con la cámara de la app (camara.js): qué se guarda y cómo se muestra ---- */
  const GPS_OK = ['ok', 'negado', 'sin-senal', 'no-hay'];
  const numONulo = v => (typeof v === 'number' && isFinite(v) ? v : null);
  // Una hora guardada puede venir como Timestamp de Firebase, como texto ISO o como número (milisegundos).
  const enMs = v => (v && typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) : NaN);
  const duracion = ms => {
    const m = Math.round(ms / 60000);
    if (m < 60) return m + (m === 1 ? ' minuto' : ' minutos');
    const h = Math.round(m / 60);
    if (h < 48) return h + (h === 1 ? ' hora' : ' horas');
    const d = Math.round(h / 24); return d + ' días';
  };
  /** Deja de `info` (lo que entrega Camara.tomar) solo lo que se guarda: cuándo, dónde, por qué no hay GPS y si se tomó en la app (sin el texto del sello). */
  const infoFoto = info => (info && typeof info === 'object' ? {
    tomadaEn: String(info.tomadaEn || new Date().toISOString()).slice(0, 40), lat: numONulo(info.lat), lon: numONulo(info.lon), precision: numONulo(info.precision),
    gps: GPS_OK.includes(info.gps) ? info.gps : 'no-hay', origen: ['archivo', 'telefono'].includes(info.origen) ? info.origen : 'camara' } : null);
  /** Info de una foto que NO se tomó en la app (un archivo de la galería o del respaldo): sin lugar y marcada como «archivo». */
  const infoArchivo = f => infoFoto({ tomadaEn: new Date(f && f.lastModified > 0 ? f.lastModified : Date.now()).toISOString(), lat: null, lon: null, precision: null, gps: 'no-hay', origen: 'archivo' });
  /** Campos para guardar junto a la foto: `fotoInfo` y `servidorEn` (la hora del servidor, que nadie puede inventar). Sin info, no agrega nada.
      Se usa como `{ ...otrosCampos, ...UI.datosFoto(info) }`; el serverTimestamp va como campo suelto del documento, nunca dentro de una lista. */
  const datosFoto = info => {
    const i = infoFoto(info); if (!i) return {};
    const out = { fotoInfo: i };
    if (window.nube && window.nube.ahoraServidor) out.servidorEn = window.nube.ahoraServidor();
    return out;
  };
  /** Lo que se ve bajo una foto guardada: píldora del GPS («GPS ±12 m» o «Sin GPS»), «No se tomó en la app», enlace al mapa y aviso si se guardó mucho después.
      Una foto vieja (sin fotoInfo) no muestra nada. El enlace solo abre el mapa cuando alguien lo toca. */
  const notaFoto = (info, servidorEn) => {
    if (!info || typeof info !== 'object') return '';
    const pildora = (t, c) => `<span class="pill ${c}">${esH(t)}</span>`, partes = [];
    const lat = numONulo(info.lat), lon = numONulo(info.lon), prec = numONulo(info.precision);
    if (info.origen === 'archivo') partes.push(pildora('Foto de la galería: no se tomó en el momento', 's-warn'));
    else if (info.gps === 'ok' && lat != null && lon != null) partes.push(pildora(prec != null ? `GPS ±${Math.round(prec)} m` : 'GPS', 's-disco'));
    else partes.push(pildora('Sin GPS', 's-warn'));
    if (info.origen === 'telefono') partes.unshift(pildora('Cámara del teléfono', 's-pend'));
    if (info.origen !== 'archivo' && info.gps === 'ok' && lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      const a = lat.toFixed(5), o = lon.toFixed(5);
      partes.push(`<a class="foto-mapa" href="https://www.openstreetmap.org/?mlat=${a}&amp;mlon=${o}#map=18/${a}/${o}" target="_blank" rel="noopener">Ver en el mapa</a>`);
    }
    const t = enMs(info.tomadaEn), g = enMs(servidorEn), dif = g - t;
    if (isFinite(dif) && Math.abs(dif) > 10 * 60000) {
      partes.push(dif > 0
        ? `<span class="foto-aviso">Se guardó ${esH(duracion(dif))} después de tomada (sin señal o la hora del teléfono estaba mal)</span>`
        : `<span class="foto-aviso">La hora de la foto va ${esH(duracion(-dif))} adelantada a la del servidor (la hora del teléfono estaba mal)</span>`);
    }
    return `<div class="foto-nota">${partes.join('')}</div>`;
  };
  /** Lista desplegable (<select>, mejorada automáticamente con buscador por combo.js) con etiqueta visible arriba.
      `ops`: [{ k, t, n, disabled }]; `attrs`: atributos del <select> (string); `varios`: true para <select multiple>;
      `min`: mínimo de opciones marcadas (para varios); `minMsg`: aviso si intenta desmarcar la última. */
  let seqDesp = 0;
  const selectDesp = ({ etiqueta, ops, actual, attrs, id, clase, aria, varios, min, minMsg, todasTxt, ningunaTxt }) => {
    const i = id || ('desp-' + (++seqDesp));
    const lista = Array.isArray(ops) ? ops : [];
    const esMulti = !!varios;
    const marcadas = esMulti ? new Set(Array.isArray(actual) ? actual.map(String) : []) : null;
    const esc = esMulti ? null : lista.find(o => String(o.k) === String(actual));
    const tit = esc ? `${esc.t}${esc.n != null ? ` (${esc.n})` : ''}` : '';
    const extraMulti = esMulti
      ? ` multiple${min ? ` data-min="${Number(min)}"` : ''}${minMsg ? ` data-min-msg="${esH(minMsg)}"` : ''}${todasTxt ? ` data-todas-txt="${esH(todasTxt)}"` : ''}${ningunaTxt ? ` data-ninguna-txt="${esH(ningunaTxt)}"` : ''}`
      : '';
    const ariaAttr = aria && !String(attrs || '').includes('aria-label=') ? ` aria-label="${esH(aria)}"` : '';
    return `<div class="desp-sel${clase ? ' ' + clase : ''}"><label for="${esH(i)}">${esH(etiqueta)}</label><select id="${esH(i)}"${tit ? ` title="${esH(tit)}"` : ''}${extraMulti}${ariaAttr} ${attrs || ''}>${lista.map(o => {
      const sel = esMulti ? marcadas.has(String(o.k)) : String(o.k) === String(actual);
      return `<option value="${esH(o.k)}"${sel ? ' selected' : ''}${o.disabled ? ' disabled' : ''} title="${esH(`${o.t}${o.n != null ? ` (${o.n})` : ''}`)}">${esH(o.t)}${o.n != null ? ` (${o.n})` : ''}</option>`;
    }).join('')}</select></div>`;
  };
  /** Filtro desplegable unificado (R2/R3): siempre devuelve un <select> (único o múltiple) con etiqueta visible. */
  const filtroDesp = opts => selectDesp(opts || {});
  document.addEventListener('change', e => {
    const s = e.target && e.target.closest && e.target.closest('.desp-sel > select');
    if (!s) return;
    const op = s.options[s.selectedIndex];
    s.title = op ? op.textContent : '';
  });
  // Desplegables de filtros y menús «Más»: se cierran al escoger una opción, al tocar fuera y con Escape. Los de varias marcas (.multi) se quedan abiertos al marcar.
  document.addEventListener('click', e => {
    document.querySelectorAll('details.filtro-desp:not(.multi)[open], details.menu-mas[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.chip, .menu-mas-lista button')) d.open = false; });
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || document.querySelector('.cam, .visor')) return;
    const d = [...document.querySelectorAll('details.filtro-desp[open], details.menu-mas[open]')].find(x => x.offsetParent !== null);
    if (!d) return;
    e.stopPropagation(); d.open = false;
    const s = d.querySelector('summary'); if (s) s.focus();
  }, true);
  const PREFIJOS_BORRADORES = ['["inv.borrador",', '["inv.borrador.ultimo",', 'conteo.', 'equipos.verificacion'];
  function limpiarBorradores() {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const clave = localStorage.key(i);
        if (clave && PREFIJOS_BORRADORES.some(prefijo => clave.startsWith(prefijo))) localStorage.removeItem(clave);
      }
    } catch { /* almacenamiento no disponible */ }
  }

  window.UI = Object.freeze({
    limpiarBorradores,
    googleActivo,
    filtroDesp, selectDesp, contar, marcarInvalido, indice, agrupar, infoFoto, infoArchivo, datosFoto, notaFoto, tema: leerTema, cambiarTema,
    /** Una cifra del tablero. Con filtro, es un botón que filtra la lista al tocarlo. */
    cifra: ({ k, n, lbl, icono, tono, filtro, activo }) => {
      const dentro = `<span class="sum-ico" aria-hidden="true">${ico(icono)}</span><span class="num" data-k="${esH(k)}">${Number(n) || 0}</span><span class="sum-lbl">${esH(lbl)}</span>`;
      const cls = `sum ${tono ? 't-' + tono : ''} ${Number(n) ? '' : 'cero'}`;
      return filtro != null
        ? `<button type="button" class="${cls}" data-filtro="${esH(filtro)}" aria-pressed="${!!activo}">${dentro}</button>`
        : `<div class="${cls}">${dentro}</div>`;
    },
    /** Aviso corto con icono según sea bueno, malo o informativo. */
    tostada: (el, msg) => {
      const m = String(msg || ''), tipo = MAL.test(m) ? 'mal' : BIEN.test(m) ? 'bien' : 'info';
      el.className = 'toast ' + tipo;
      el.innerHTML = ico(tipo === 'mal' ? 'aviso' : tipo === 'bien' ? 'checkCirculo' : 'info') + `<span>${esH(m)}</span>`;
      el.hidden = false;
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      if (tipo === 'bien') vibrar(12); else if (tipo === 'mal') vibrar([30, 60, 30]);
    },
    antes,
    celebrar,
    vibrar,
    /** Animación de entrada al cambiar de sección. */
    entrar: vista => {
      if (!vista || quieto()) return;
      vista.classList.remove('entrando'); void vista.offsetWidth; vista.classList.add('entrando');
      clearTimeout(vista._tEntrar); vista._tEntrar = setTimeout(() => vista.classList.remove('entrando'), 700);
    },
    /** Número en una insignia; salta un poco cuando cambia. */
    insignia: (el, n) => {
      if (!el) return;
      const antes = el.textContent; el.hidden = !n; el.textContent = n;
      if (n && antes !== String(n)) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    },
    /** ¿Cuál es el diálogo abierto de más arriba? */
    arriba: () => { const a = abiertos.filter(x => visible(x.el)); return a.length ? a[a.length - 1].el : null; },
    /** Estado vacío con icono, título y texto (el texto puede traer <b> ya escapado). */
    vacio: (icono, titulo, textoHtml, clase) => `<div class="empty-state ${clase || ''}"><span class="vacio-ico">${ico(icono)}</span><span class="vacio-t">${esH(titulo)}</span>${textoHtml ? `<p>${textoHtml}</p>` : ''}</div>`,
    /** Tarjetas fantasma con la forma de la lista mientras carga la base de datos. */
    esqueleto: (n, conIcono, forma) => `<p class="sr" role="status">Cargando la base de datos…</p>` + (forma === 'fila'
      // «fila»: renglones delgados (movimientos, kárdex, existencias). Por defecto: tarjetas con ícono.
      ? `<div class="list">${Array.from({ length: n || 3 }, (_, i) => `<div class="card esq esq-fila" aria-hidden="true"><i style="width:${40 + (i * 19) % 30}%"></i><i style="width:${14 + (i * 7) % 12}%"></i></div>`).join('')}</div>`
      : Array.from({ length: n || 3 }, (_, i) => `<div class="card esq" aria-hidden="true">
        <div class="esq-cab">${conIcono === false ? '' : '<b></b>'}<span><i style="width:${46 + (i * 17) % 30}%"></i><i style="width:${62 + (i * 11) % 25}%"></i></span></div>
        <i style="width:${34 + (i * 23) % 40}%"></i></div>`).join('')),
    /** Pone el HTML en un elemento solo si cambió desde la última vez (así no se rehace la pantalla, ni se pierde el desplazamiento, por un dato que llegó igual).
        Devuelve true si lo cambió. */
    poner: (el, html) => { if (el._html === html && el.firstChild) return false; el.innerHTML = html; el._html = html; return true; },
    /** Lista larga por partes: muestra las primeras `n` filas (ya en HTML) y un botón «Ver más» que agrega las siguientes sin rehacer la lista.
        `clave` identifica la lista (si se vuelve a pintar con la misma clave, sigue mostrando lo que ya se había abierto; con `reiniciar` vuelve a empezar).
        El botón va justo después de la lista (<ol>, <div> o <table>). Devuelve { html: las filas, mas: el botón }. */
    pagina: (clave, filas, o) => {
      const n = (o && o.n) || 50, p = PAGINAS.get(clave) || { mostradas: n };
      if (o && o.reiniciar) p.mostradas = n;
      p.filas = filas; PAGINAS.delete(clave); PAGINAS.set(clave, p);
      if (PAGINAS.size > 60) PAGINAS.delete(PAGINAS.keys().next().value);
      const hasta = Math.min(filas.length, Math.max(p.mostradas, n));
      return { html: filas.slice(0, hasta).join(''), mas: hasta < filas.length ? `<button type="button" class="btn ghost small ver-mas" data-mas="${esH(clave)}" data-n="${n}">Ver más (${filas.length - hasta} más)</button>` : '' };
    },
    /** Carga un script propio la primera vez que hace falta (una sola vez, aunque se pida varias). Devuelve una promesa. */
    cargarScript: (() => { const hechos = {}; return src => hechos[src] || (hechos[src] = new Promise((ok, mal) => {
      const s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = () => { delete hechos[src]; s.remove(); mal(new Error('No se pudo cargar ' + src)); };
      document.head.appendChild(s);
    })); })(),
    /** Deja pasar solo la última llamada si no hay otra en `ms` milisegundos (buscadores: no repintar en cada tecla). */
    retardar: (fn, ms) => { let id = 0; const f = (...a) => { clearTimeout(id); id = setTimeout(() => { id = 0; fn(...a); }, ms == null ? 300 : ms); }; f.cancelar = () => { clearTimeout(id); id = 0; }; return f; },
    /** Cuadritos fantasma del tablero de cifras mientras cargan los datos (así no se ve un «0» falso). */
    esqueletoCifras: n => Array.from({ length: n || 3 }, () => `<div class="sum esq esq-cifra" aria-hidden="true"><b></b><i></i><i></i></div>`).join(''),
    /** Huella de lo escrito en un formulario, para saber si hay cambios sin guardar.
        Ignora campos auxiliares marcados con data-no-cambio (ej. buscador del combo) y lee todas las opciones de select[multiple]. */
    foto: raiz => raiz ? JSON.stringify([...raiz.querySelectorAll('input, select, textarea, [aria-pressed]')].filter(x => !x.hasAttribute('data-no-cambio') && !x.closest('[data-combo-panel]')).map(x =>
      x.matches('[aria-pressed]') && !x.matches('input, select, textarea')
        ? x.getAttribute('aria-pressed')
        : x.tagName === 'SELECT' && x.multiple
          ? [...x.selectedOptions].map(o => o.value)
          : x.type === 'checkbox' || x.type === 'radio' ? x.checked : x.value)) : '',
    /** Fecha y hora del teléfono (no la hora universal en que se guardan). */
    fechaLocal: (iso, conHora) => {
      const d = new Date(iso); if (isNaN(d)) return '';
      const dos = n => String(n).padStart(2, '0');
      const f = `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
      return conHora ? `${f} ${dos(d.getHours())}:${dos(d.getMinutes())}` : f;
    },
    /** Convierte un dibujo (canvas) en JPEG (texto base64) que quepa en `maximo` caracteres: baja la calidad y, si hace falta, el tamaño.
        `lado` es el largo máximo en puntos (por omisión 1280). Devuelve el texto de la foto o lanza Error('grande') si no cabe. */
    comprimir: (canvas, maximo, lado) => {
      const L = lado || 1280, M = maximo || 450000;
      let esc = Math.min(1, L / Math.max(canvas.width, canvas.height)), dato = '';
      // Primero baja la calidad (0,85 → 0,5) con el mismo tamaño; solo si aun así no cabe, achica la foto y repite.
      for (let vuelta = 0; vuelta < 9; vuelta++) {
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(canvas.width * esc)); cv.height = Math.max(1, Math.round(canvas.height * esc));
        cv.getContext('2d').drawImage(canvas, 0, 0, cv.width, cv.height);
        for (const q of [0.85, 0.78, 0.71, 0.64, 0.57, 0.5]) { dato = cv.toDataURL('image/jpeg', q); if (dato.length <= M) break; }
        if (dato.length <= M) break;
        esc *= 0.75;
      }
      if (dato.length > M) throw new Error('grande');
      return dato;
    },
    /** Achica una foto en el teléfono (JPEG) hasta que quepa en `maximo` caracteres base64. */
    leerFoto: (archivo, lado, maximo) => {
      return new Promise((res, rej) => {
        if (!archivo || !/^image\//.test(archivo.type) || /svg/i.test(archivo.type)) { rej(new Error('tipo')); return; }
        const url = URL.createObjectURL(archivo), img = new Image();
        img.onload = () => {
          try {
            const dato = UI.comprimir(img, maximo, lado);
            URL.revokeObjectURL(url); res(dato);
          } catch (e) { URL.revokeObjectURL(url); rej(new Error(e && e.message === 'grande' ? 'grande' : 'tipo')); }
        };
        img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('tipo')); };
        img.src = url;
      });
    }
  });
})();
