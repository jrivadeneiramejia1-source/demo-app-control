/* consultar.js — Vista común «Consultar» (filtros, fechas específicas, totales calculados, lista e historia).
   Se usa en Inventario, Vehículos y Equipos. Expone window.Consultar (congelado).
   Cada módulo le pasa su configuración:
     { clave, titulo, registros(estado), fecha(r), filtros, totales(lista, estado, rango),
       fila(r, estado), elementoUnico(estado, lista, todos), historiaDe(id, opts), excel }
   Solo lee datos en memoria: nunca escribe en Firebase. */
(function () {
  'use strict';
  const A = () => window.App;
  const esH = v => (A() ? A().esH(v) : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const ico = n => (window.ico ? window.ico(n) : '');
  const norm = v => String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const POR_PAGINA = 50;
  const SS_PREF = 'consultar.v1.';
  const ES_ISO = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

  const PERIODOS = [
    ['hoy', 'Hoy'],
    ['ayer', 'Ayer'],
    ['semanaCal', 'Esta semana'],
    ['semana', 'Semana de la reunión'],
    ['mes', 'Este mes'],
    ['mesAnt', 'Mes anterior'],
    ['tres', 'Últimos 3 meses'],
    ['todo', 'Todo'],
    ['dia', 'Un día'],
    ['fechas', 'Desde / Hasta']
  ];

  const cfgs = new Map();       // clave -> última cfg pasada al render
  const estados = new Map();    // clave -> estado en memoria
  const ultimos = new Map();    // clave -> { totales, filas, filtrados, rango, cfg } para clicks y Excel
  const cuadres = new Map();    // clave -> último resultado de Cuadre ({ res, alcance, abrirProblema })
  const timers = new Map();     // clave -> timeout de búsqueda
  // Cuadros de filtro con lista (Sede, Conductor, Proyecto, Carro, Artículo…): se escribe para buscar y la flecha ▾ muestra todas las opciones.
  let comboAbierto = null;      // { clave, k } del cuadro con la lista completa abierta (solo uno a la vez)
  const textoCombo = new Map(); // `clave|k` -> lo que la persona está escribiendo en un filtro de lista (aún sin escoger)
  const comboEstaAbierto = (clave, k) => !!comboAbierto && comboAbierto.clave === clave && comboAbierto.k === k;

  /* ---------- fechas en hora de Colombia ---------- */
  const hoyCol = () => (window.Informes ? window.Informes.hoyCol() : (A() ? A().hoyISO() : new Date().toISOString().slice(0, 10)));
  const fCol = f => (window.Informes ? window.Informes.fechaCol(f) : String(f || '').slice(0, 10));

  function sumarDias(iso, delta) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return hoyCol();
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + delta, 12));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }

  function rangoDe(st) {
    const hoy = hoyCol();
    const k = PERIODOS.some(([c]) => c === (st && st.per)) ? st.per : 'mes';
    const Inf = window.Informes;
    const etiq = (d, h) => (Inf ? Inf.periodo('fechas', null, d, h).etiqueta : (d === h ? d : `${d} a ${h}`));
    if (k === 'todo') {
      return { clave: 'todo', desde: '', hasta: '', etiqueta: 'Todas las fechas', sinLimite: true };
    }
    if (k === 'hoy') {
      return { clave: 'hoy', desde: hoy, hasta: hoy, etiqueta: etiq(hoy, hoy), sinLimite: false };
    }
    if (k === 'ayer') {
      const ay = sumarDias(hoy, -1);
      return { clave: 'ayer', desde: ay, hasta: ay, etiqueta: etiq(ay, ay), sinLimite: false };
    }
    if (k === 'semanaCal') {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hoy);
      const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12));
      const diffLun = (dt.getUTCDay() + 6) % 7;
      const lun = sumarDias(hoy, -diffLun);
      const dom = sumarDias(lun, 6);
      return { clave: 'semanaCal', desde: lun, hasta: dom, etiqueta: etiq(lun, dom), sinLimite: false };
    }
    if (k === 'dia') {
      const d = ES_ISO(st && st.dia) ? st.dia : hoy;
      return { clave: 'dia', desde: d, hasta: d, etiqueta: etiq(d, d), sinLimite: false };
    }
    if (k === 'fechas') {
      let d = ES_ISO(st && st.desde) ? st.desde : (hoy.slice(0, 7) + '-01');
      let h = ES_ISO(st && st.hasta) ? st.hasta : hoy;
      if (d > h) { const tmp = d; d = h; h = tmp; }
      return { clave: 'fechas', desde: d, hasta: h, etiqueta: etiq(d, h), sinLimite: false };
    }
    const per = Inf ? Inf.periodo(k) : { clave: k, desde: '', hasta: '', etiqueta: '' };
    return { clave: k, desde: per.desde, hasta: per.hasta, etiqueta: per.etiqueta || etiq(per.desde, per.hasta), sinLimite: false };
  }

  /* ---------- estado y sessionStorage ---------- */
  const defectoFiltro = f => (f.defecto !== undefined ? f.defecto : (f.tipo === 'chips' ? 'todo' : ''));

  function estadoBase(cfg) {
    const hoy = hoyCol();
    const valores = {};
    (cfg && Array.isArray(cfg.filtros) ? cfg.filtros : []).forEach(f => {
      valores[f.k] = defectoFiltro(f);
    });
    return {
      per: 'mes',
      dia: hoy,
      desde: hoy.slice(0, 7) + '-01',
      hasta: hoy,
      valores,
      selId: {},          // para filtros 'buscar' cuando se escoge una sugerencia exacta
      orden: 'nuevo',
      mostradas: POR_PAGINA,
      historiaToda: false,
      panelAbierto: false
    };
  }

  function guardarEstado(clave, st) {
    try {
      sessionStorage.setItem(SS_PREF + clave, JSON.stringify({
        per: st.per, dia: st.dia, desde: st.desde, hasta: st.hasta,
        valores: st.valores, selId: st.selId, orden: st.orden, historiaToda: !!st.historiaToda
      }));
    } catch (e) {}
  }

  function obtenerEstado(cfg) {
    const clave = cfg.clave;
    let st = estados.get(clave);
    if (!st) {
      st = estadoBase(cfg);
      try {
        const raw = sessionStorage.getItem(SS_PREF + clave);
        if (raw) {
          const g = JSON.parse(raw);
          if (g && typeof g === 'object') {
            if (PERIODOS.some(([c]) => c === g.per)) st.per = g.per;
            if (ES_ISO(g.dia)) st.dia = g.dia;
            if (ES_ISO(g.desde)) st.desde = g.desde;
            if (ES_ISO(g.hasta)) st.hasta = g.hasta;
            if (g.valores && typeof g.valores === 'object') Object.assign(st.valores, g.valores);
            if (g.selId && typeof g.selId === 'object') Object.assign(st.selId, g.selId);
            if (g.orden === 'viejo' || g.orden === 'nuevo') st.orden = g.orden;
            st.historiaToda = !!g.historiaToda;
          }
        }
      } catch (e) {}
      estados.set(clave, st);
    }
    // Asegurar llaves y respetar filtros fijos (por ejemplo, una sede fija según permisos)
    (cfg.filtros || []).forEach(f => {
      if (f.fijo) {
        st.valores[f.k] = defectoFiltro(f);
      } else if (!(f.k in st.valores)) {
        st.valores[f.k] = defectoFiltro(f);
      }
    });
    return st;
  }

  function fijar(clave, preset) {
    const p = preset || {};
    const cfg = cfgs.get(clave) || null;
    const st = cfg ? obtenerEstado(cfg) : (estados.get(clave) || estadoBase(null));
    if (p.limpiar) {
      const base = estadoBase(cfg);
      Object.assign(st, base);
    }
    if (p.per && PERIODOS.some(([c]) => c === p.per)) st.per = p.per;
    if (ES_ISO(p.dia)) st.dia = p.dia;
    if (ES_ISO(p.desde)) st.desde = p.desde;
    if (ES_ISO(p.hasta)) st.hasta = p.hasta;
    if (p.valores && typeof p.valores === 'object') {
      st.valores = Object.assign({}, st.valores, p.valores);
    }
    if (p.selId && typeof p.selId === 'object') {
      st.selId = Object.assign({}, st.selId, p.selId);
    }
    if (p.orden === 'nuevo' || p.orden === 'viejo') st.orden = p.orden;
    st.mostradas = POR_PAGINA;
    st.historiaToda = !!p.historiaToda;
    st.panelAbierto = false;
    estados.set(clave, st);
    guardarEstado(clave, st);
  }

  function limpiar(clave) {
    const cfg = cfgs.get(clave);
    const st = estadoBase(cfg);
    estados.set(clave, st);
    guardarEstado(clave, st);
  }

  function estadoDe(clave) {
    const st = estados.get(clave);
    return st ? Object.assign({}, st, { valores: Object.assign({}, st.valores), selId: Object.assign({}, st.selId) }) : null;
  }

  /* ---------- normalización de opciones y conteo de filtros activos ---------- */
  function opcionesDe(f, st) {
    const raw = typeof f.opciones === 'function' ? f.opciones(st) : (Array.isArray(f.opciones) ? f.opciones : []);
    return (Array.isArray(raw) ? raw : []).map(o => {
      if (typeof o === 'string') return { k: o, t: o };
      return { k: String(o.k ?? ''), t: String(o.t ?? o.k ?? ''), sub: o.sub || '', texto: o.texto || '' };
    });
  }

  function filtroVisible(f, st) {
    return typeof f.visible === 'function' ? !!f.visible(st) : true;
  }

  function filtrosActivos(cfg, st) {
    const activos = [];
    if (st.per !== 'mes') {
      const p = PERIODOS.find(([c]) => c === st.per);
      activos.push(p ? p[1] : st.per);
    }
    (cfg.filtros || []).forEach(f => {
      if (f.fijo || !filtroVisible(f, st)) return;
      const v = st.valores[f.k];
      const def = defectoFiltro(f);
      if (v != null && String(v).trim() !== '' && v !== def) {
        if (typeof f.etiquetaVal === 'function') {
          const et = f.etiquetaVal(v, st);
          if (et) activos.push(et);
          return;
        }
        const ops = opcionesDe(f, st);
        const m = ops.find(o => o.k === v);
        activos.push(m ? `${f.t}: ${m.t}` : `${f.t}: ${v}`);
      }
    });
    return activos;
  }

  /* ---------- cálculo de registros filtrados, totales e historia ---------- */
  function calcular(cfg, st) {
    const rango = rangoDe(st);
    const todos = (typeof cfg.registros === 'function' ? cfg.registros(st) : []) || [];
    const filtrosVis = (cfg.filtros || []).filter(f => filtroVisible(f, st));

    // Aplicar filtros de datos (sin fechas primero, útil para saber qué existe y para historia completa)
    const filtradosSinFecha = todos.filter(r => {
      for (let i = 0; i < filtrosVis.length; i++) {
        const f = filtrosVis[i];
        const v = st.valores[f.k];
        if (v == null || v === '' || (f.tipo === 'chips' && v === 'todo')) continue;
        if (typeof f.coincide === 'function' && !f.coincide(r, v, st)) return false;
      }
      return true;
    });

    // Aplicar rango de fechas (hora de Colombia)
    const filtrados = rango.sinLimite ? filtradosSinFecha.slice() : filtradosSinFecha.filter(r => {
      const f = fCol(cfg.fecha(r));
      return !!f && f >= rango.desde && f <= rango.hasta;
    });

    // Ordenar por fecha
    filtrados.sort((a, b) => {
      const fa = String(cfg.fecha(a) || '');
      const fb = String(cfg.fecha(b) || '');
      return st.orden === 'viejo' ? fa.localeCompare(fb) : fb.localeCompare(fa);
    });

    const totales = (typeof cfg.totales === 'function' ? cfg.totales(filtrados, st, rango) : []) || [];
    const filas = filtrados.map(r => Object.assign({ raw: r }, cfg.fila(r, st)));

    let historia = null;
    if (typeof cfg.historiaDe === 'function') {
      const elem = typeof cfg.elementoUnico === 'function' ? cfg.elementoUnico(st, filtrados, todos) : null;
      if (elem && elem.id) {
        historia = cfg.historiaDe(elem.id, { rango, sinLimite: rango.sinLimite || !!st.historiaToda, estado: st, elem });
      }
    }

    return { rango, todos, filtrados, totales, filas, historia };
  }

  /* ---------- HTML ---------- */
  function htmlPanel(cfg, st, rango, nFiltrados) {
    const activos = filtrosActivos(cfg, st);
    const bloques = [];

    // 1. Fechas (primer filtro siempre)
    const fechasInputs = st.per === 'dia'
      ? `<div class="cons-fechas-box"><div class="res-fecha-campo"><label>Día<input type="date" data-cons-fecha="dia" value="${esH(st.dia)}"></label></div></div>`
      : st.per === 'fechas'
        ? `<div class="cons-fechas-box">
            <div class="res-fecha-campo"><label>Desde<input type="date" data-cons-fecha="desde" value="${esH(st.desde)}"></label></div>
            <div class="res-fecha-campo"><label>Hasta<input type="date" data-cons-fecha="hasta" value="${esH(st.hasta)}"></label></div>
          </div>`
        : '';

    bloques.push(`<div class="cons-grupo" role="group" aria-label="Fechas">
      <span class="cons-grupo-lbl">Fechas</span>
      <div class="cons-chips" role="group" aria-label="Período rápido">${PERIODOS.map(([k, t]) =>
        `<button type="button" class="chip" data-cons-per="${k}" aria-pressed="${st.per === k}">${esH(t)}</button>`).join('')}</div>
      ${fechasInputs}
      <p class="cons-fecha-rango" data-cons-rango>${esH(rango.etiqueta)}</p>
    </div>`);

    // 2. Filtros del módulo
    (cfg.filtros || []).forEach(f => {
      if (!filtroVisible(f, st)) return;
      const val = st.valores[f.k] ?? '';
      if (f.fijo) {
        const ops = opcionesDe(f, st);
        const m = ops.find(o => o.k === val);
        bloques.push(`<div class="cons-grupo" role="group" aria-label="${esH(f.t)}">
          <span class="cons-grupo-lbl">${esH(f.t)}</span>
          <span class="cons-fijo">${ico('candado')}${esH(m ? m.t : val)}</span>
        </div>`);
        return;
      }
      if (f.tipo === 'chips') {
        const ops = opcionesDe(f, st);
        bloques.push(`<div class="cons-grupo" role="group" aria-label="${esH(f.t)}">
          <span class="cons-grupo-lbl">${esH(f.t)}</span>
          <div class="cons-chips">${ops.map(o =>
            `<button type="button" class="chip" data-cons-chip="${esH(f.k)}" data-val="${esH(o.k)}" aria-pressed="${val === o.k}">${esH(o.t)}</button>`).join('')}</div>
        </div>`);
      } else if (f.tipo === 'lista' || f.tipo === 'buscar') {
        bloques.push(htmlCombo(cfg, f, st));
      }
    });

    const limBtn = `<button type="button" class="btn small ghost" data-cons-limpiar${activos.length ? '' : ' disabled'}>Limpiar filtros</button>`;
    return `<div class="cons-fondo" data-cons-cerrar-panel aria-hidden="true"></div>
      <div class="cons-panel-cuerpo" role="dialog" aria-label="Filtros de consulta">
        <div class="cons-panel-cab">
          <b>${ico('filtro')}Filtros</b>
          <div class="row">
            ${limBtn}
            <button type="button" class="btn small ghost cons-cerrar-movil" data-cons-cerrar-panel aria-label="Cerrar filtros">${ico('x')}</button>
          </div>
        </div>
        ${bloques.join('')}
        <div class="cons-panel-pie">
          ${limBtn}
          <button type="button" class="btn primary small" data-cons-cerrar-panel data-cons-pie-btn>Ver resultados (${nFiltrados})</button>
        </div>
      </div>`;
  }

  /** Cuadro de filtro: se escribe para buscar (salen las que coinciden) y la flecha ▾ abre la lista completa. Sirve para filtros de lista y de búsqueda. */
  function htmlCombo(cfg, f, st) {
    const id = `cons-${cfg.clave}-${f.k}`, idLista = id + '-ops';
    const val = st.valores[f.k] ?? '';
    const abierto = comboEstaAbierto(cfg.clave, f.k);
    let mostrar = val;
    if (f.tipo === 'lista') {
      const escrito = textoCombo.get(`${cfg.clave}|${f.k}`);
      const m = opcionesDe(f, st).find(o => o.k === val);
      mostrar = escrito != null ? escrito : (m ? m.t : '');
    }
    const ph = f.tipo === 'lista' ? (f.todoTxt || 'Todos') : (f.placeholder || 'Escribe para buscar');   // corto para que no se corte; la flecha ▾ dice que hay lista
    return `<div class="cons-grupo cons-combo" role="group" aria-label="${esH(f.t)}">
      <label class="cons-grupo-lbl" for="${esH(id)}">${esH(f.t)}</label>
      <div class="cons-combo-caja">
        <input id="${esH(id)}" type="search" autocomplete="off" role="combobox" aria-autocomplete="list" aria-controls="${esH(idLista)}" aria-expanded="${abierto}" data-cons-combo="${esH(f.k)}" data-modo="${f.tipo}" data-valor="${esH(val)}"${f.tipo === 'buscar' ? ` data-cons-buscar="${esH(f.k)}"` : ''} value="${esH(mostrar)}" placeholder="${esH(ph)}">
        <button type="button" class="cons-combo-flecha" data-cons-flecha="${esH(f.k)}" aria-controls="${esH(idLista)}" aria-expanded="${abierto}" aria-label="${esH(`${abierto ? 'Cerrar' : 'Ver todas'} las opciones de ${f.t}`)}"><span class="cons-combo-ico" aria-hidden="true"></span></button>
      </div>
      <div class="cons-sugerencias${abierto ? ' cons-opciones' : ''}" id="${esH(idLista)}" data-cons-sugs="${esH(f.k)}">${htmlSugerencias(f, st, cfg.clave)}</div>
    </div>`;
  }
  function htmlSugerencias(f, st, clave) {
    const ops = opcionesDe(f, st);
    const abierto = comboEstaAbierto(clave, f.k);
    const boton = (k, t, sub, marcado) => `<button type="button" class="cons-sug" data-cons-sug="${esH(f.k)}" data-id="${esH(k)}" data-lbl="${esH(t)}" aria-pressed="${marcado}">${esH(t)}${sub ? ` · ${esH(sub)}` : ''}</button>`;
    if (f.tipo === 'lista') {
      const val = st.valores[f.k] ?? '';
      if (abierto) return boton('', f.todoTxt || 'Todos', '', val === '') + ops.map(o => boton(o.k, o.t, o.sub, val === o.k)).join('');
      const q = norm(textoCombo.get(`${clave}|${f.k}`) || '');
      if (!q) return '';
      const vis = ops.filter(o => norm(o.t + ' ' + (o.sub || '') + ' ' + (o.texto || '')).includes(q)).slice(0, 8);
      return vis.length ? vis.map(o => boton(o.k, o.t, o.sub, val === o.k)).join('') : '<p class="meta cons-sin-op">No hay opciones con ese texto.</p>';
    }
    if (!ops.length) return '';
    const q = norm(st.valores[f.k]);
    const sel = st.selId[f.k] || '';
    let vis;
    if (abierto) {
      vis = ops;
    } else if (q) {
      vis = ops.filter(o => norm(o.t + ' ' + o.sub + ' ' + o.texto).includes(q)).slice(0, 6);
    } else if (sel) {
      vis = ops.filter(o => o.k === sel).slice(0, 1);
    } else {
      return '';
    }
    return vis.map(o => boton(o.k, o.t, o.sub, sel === o.k)).join('');
  }
  /** Vuelve a pintar solo las opciones de los cuadros (y su flecha), sin tocar lo que se está escribiendo. */
  function repintarCombos(root, cfg, st) {
    (cfg.filtros || []).forEach(f => {
      if (f.tipo !== 'lista' && f.tipo !== 'buscar') return;
      const sugs = root.querySelector(`[data-cons-sugs="${f.k}"]`);
      if (!sugs) return;
      const abierto = comboEstaAbierto(cfg.clave, f.k);
      sugs.innerHTML = htmlSugerencias(f, st, cfg.clave);
      sugs.classList.toggle('cons-opciones', abierto);
      root.querySelectorAll(`[data-cons-combo="${f.k}"], [data-cons-flecha="${f.k}"]`).forEach(x => x.setAttribute('aria-expanded', String(abierto)));
      const fl = root.querySelector(`[data-cons-flecha="${f.k}"]`);
      if (fl) fl.setAttribute('aria-label', `${abierto ? 'Cerrar' : 'Ver todas'} las opciones de ${f.t}`);
    });
  }

  function htmlFila(f, idx) {
    const App = A();
    const tono = ['peligro', 'org', 'listo', 'disco', 'pend'].includes(f.tono) ? ` st-${f.tono}` : '';
    const puedeAbrir = typeof f.abrir === 'function' && !f.sinAbrir;
    const izq = [f.sub, f.quien, f.fecha, f.sede, f.meta].filter(Boolean).join(' · ');
    const pillHtml = f.estado
      ? (App ? App.pill(f.estado, f.estadoClase || 's-pend') : `<span class="pill">${esH(f.estado)}</span>`).replace('class="pill', 'class="pill det-pill')
      : '';
    const cuerpo = `<div class="det-l1">
        <span class="card-title">${esH(f.titulo || '')}</span>
        ${f.valor ? `<span class="det-val num">${esH(f.valor)}</span>` : ''}
      </div>
      ${izq || pillHtml ? `<div class="det-l2"><span class="det-meta">${esH(izq)}</span>${pillHtml}</div>` : ''}`;
    if (puedeAbrir) {
      const aria = [f.titulo, f.valor, f.estado, f.fecha].filter(Boolean).join(', ');
      return `<button type="button" class="card det-card clic${tono}" data-cons-fila="${idx}" aria-label="${esH(aria)}">
        <div class="det-card-in">${cuerpo}</div>
        <span class="det-ir" aria-hidden="true">${ico('flecha')}</span>
      </button>`;
    }
    return `<div class="card det-card${tono}"><div class="det-card-in">${cuerpo}</div></div>`;
  }

  function htmlHistoria(hist, rango, st) {
    if (!hist) return '';
    const pasos = Array.isArray(hist.pasos) ? hist.pasos : [];
    const btnTodo = !rango.sinLimite
      ? `<button type="button" class="btn small ghost" data-cons-hist-todo>${st.historiaToda ? 'Ver solo del rango' : 'Ver toda la historia'}</button>`
      : '';
    const rangoNota = rango.sinLimite || st.historiaToda ? 'Toda la historia registrada' : rango.etiqueta;
    return `<section class="cons-historia" aria-label="${esH(hist.titulo || 'Historia')}">
      <div class="cons-hist-cab">
        <div class="cons-hist-tit">
          <b>${esH(hist.titulo || 'Historia')}</b>
          <span class="meta">${esH([hist.sub, rangoNota].filter(Boolean).join(' · '))}</span>
        </div>
        ${btnTodo}
      </div>
      ${hist.saldoTxt ? `<div class="cons-hist-saldo" role="status">${esH(hist.saldoLbl || 'Estado actual')}: <b>${esH(hist.saldoTxt)}</b></div>` : ''}
      ${pasos.length
        ? `<ol class="linea cons-linea">${pasos.map(p => `<li>
            <div class="cons-paso-top">
              <b>${esH(p.titulo || '')}</b>
              ${p.valor ? `<span class="cons-paso-val">${esH(p.valor)}</span>` : ''}
            </div>
            <span class="meta">${esH([p.fecha, p.quien, p.detalle, p.saldo].filter(Boolean).join(' · '))}</span>
          </li>`).join('')}</ol>`
        : `<p class="meta">Sin eventos en este rango. ${!rango.sinLimite && !st.historiaToda ? 'Toca «Ver toda la historia» para ver todo.' : ''}</p>`}
    </section>`;
  }

  function calcularCuadre(cfg, st, forzar) {
    if (!cfg || typeof cfg.cuadre !== 'function' || !window.Cuadre) return null;
    if (!forzar && cuadres.has(cfg.clave)) return cuadres.get(cfg.clave);
    const c = cfg.cuadre(st);
    if (c && c.res) cuadres.set(cfg.clave, c);
    return c || null;
  }

  function recalcularCuadre(clave, root) {
    const cfg = cfgs.get(clave);
    if (!cfg || typeof cfg.cuadre !== 'function' || !window.Cuadre) return null;
    const st = obtenerEstado(cfg);
    const c = calcularCuadre(cfg, st, true);
    if (root && c && c.res) {
      const slot = root.querySelector('[data-cons-cuadre]');
      if (slot) {
        slot.innerHTML = window.Cuadre.tarjetaHtml(c.res, { alcance: c.alcance });
        if (window.llenarIconos) window.llenarIconos(slot);
      }
    }
    return c ? c.res : null;
  }

  function htmlResultados(cfg, st, calc, cuadreDato) {
    const Det = window.Detalle;
    const { rango, totales, filas, historia } = calc;

    // 0. Tarjeta «Cuadre» (arriba de los totales)
    const cuadreHtml = cuadreDato && cuadreDato.res && window.Cuadre
      ? `<div data-cons-cuadre>${window.Cuadre.tarjetaHtml(cuadreDato.res, { alcance: cuadreDato.alcance })}</div>`
      : '';

    // 1. Totales
    let totHtml = '';
    if (totales.length && Det) {
      totHtml = `<div class="resumen-grid cons-totales" role="region" aria-label="Totales calculados">${totales.map((t, idx) => {
        const metas = [];
        if (t.cantidad != null && !t.sinCantidad) {
          const u = Array.isArray(t.unidad) ? (t.cantidad === 1 ? t.unidad[0] : t.unidad[1]) : (t.cantidad === 1 ? 'registro' : 'registros');
          metas.push(`${t.cantidad} ${u}`);
        }
        if (t.nota) metas.push(t.nota);
        const val = t.valor != null ? String(t.valor) : String(t.cantidad ?? 0);
        return Det.tarjetaHtml({
          titulo: t.t,
          valor: val,
          valorMono: t.valorMono !== false,
          metas,
          extraHtml: t.extraHtml || '',
          attrs: `data-cons-total="${idx}"`,
          aria: `Ver detalle: ${t.t}, ${val}`
        });
      }).join('')}</div>`;
    }

    // 2. Historia (si aplica)
    const histHtml = htmlHistoria(historia, rango, st);

    // 3. Lista
    const n = filas.length;
    const vis = filas.slice(0, st.mostradas);
    const quedan = n - vis.length;
    const listaCab = `<div class="cons-lista-cab">
      <div class="cons-lista-izq">
        <span class="cons-cuenta">${n} ${n === 1 ? 'registro' : 'registros'}</span>
      </div>
      <div class="cons-lista-der">
        <div class="cons-orden" role="group" aria-label="Orden de la lista">
          <button type="button" data-cons-orden="nuevo" aria-pressed="${st.orden === 'nuevo'}">Más nuevo arriba</button>
          <button type="button" data-cons-orden="viejo" aria-pressed="${st.orden === 'viejo'}">Más viejo arriba</button>
        </div>
        ${cfg.excel ? `<button type="button" class="btn small" data-cons-excel${n ? '' : ' disabled'}>${ico('excel')}Descargar Excel</button>` : ''}
      </div>
    </div>`;

    const listaBody = n
      ? `<div class="cons-lista">${vis.map((f, i) => htmlFila(f, i)).join('')}</div>
         ${quedan > 0 ? `<button type="button" class="btn ghost small ver-mas cons-mas" data-cons-mas>Ver más (${quedan} más)</button>` : ''}`
      : (window.UI ? window.UI.vacio('vacio', 'No hay registros con esos filtros', 'Prueba con otras fechas o toca «Limpiar filtros».') : '<p class="meta">Sin registros.</p>');

    return `${cuadreHtml}${totHtml}${histHtml}${listaCab}${listaBody}`;
  }

  function textoResumen(cfg, st, rango) {
    const activos = filtrosActivos(cfg, st);
    // Quitar el nombre del período si ya mostramos el rango exacto en palabras
    const extras = st.per !== 'mes' ? activos.slice(1) : activos;
    return [rango.etiqueta].concat(extras).join(' · ');
  }

  function render(cfg) {
    if (!cfg || !cfg.clave) return '';
    cfgs.set(cfg.clave, cfg);
    const st = obtenerEstado(cfg);
    const calc = calcular(cfg, st);
    const cuadreDato = calcularCuadre(cfg, st, true);
    ultimos.set(cfg.clave, Object.assign({ cfg }, calc));
    const nAct = filtrosActivos(cfg, st).length;
    const resTxt = textoResumen(cfg, st, calc.rango);
    return `<div class="cons-wrap" data-cons-root="${esH(cfg.clave)}">
      <div class="cons-barra">
        <div class="cons-barra-txt">
          <h3>${esH(cfg.titulo || 'Consultar')}</h3>
          <p class="cons-resumen" data-cons-resumen>${esH(resTxt)}</p>
        </div>
        <button type="button" class="btn small${nAct ? ' primary' : ''} cons-btn-filtros" data-cons-abrir-panel aria-expanded="${st.panelAbierto ? 'true' : 'false'}" aria-controls="cons-panel-${esH(cfg.clave)}">
          ${ico('filtro')}Filtros${nAct ? ` <span class="cons-badge">${nAct}</span>` : ''}
        </button>
      </div>
      <div class="cons-grid">
        <aside class="cons-panel${st.panelAbierto ? ' abierto' : ''}" id="cons-panel-${esH(cfg.clave)}" data-cons-panel aria-label="Panel de filtros">
          ${htmlPanel(cfg, st, calc.rango, calc.filas.length)}
        </aside>
        <div class="cons-resultados" data-cons-resultados aria-live="polite">
          ${htmlResultados(cfg, st, calc, cuadreDato)}
        </div>
      </div>
    </div>`;
  }

  /* ---------- actualización en sitio (rápida y sin perder el foco) ---------- */
  function actualizarDom(root, soloResultados) {
    const clave = root.dataset.consRoot;
    const cfg = cfgs.get(clave);
    if (!cfg) return;
    const st = obtenerEstado(cfg);
    const calc = calcular(cfg, st);
    const cuadreDato = calcularCuadre(cfg, st, !soloResultados);
    ultimos.set(clave, Object.assign({ cfg }, calc));

    const nAct = filtrosActivos(cfg, st).length;
    const resEl = root.querySelector('[data-cons-resumen]');
    if (resEl) resEl.textContent = textoResumen(cfg, st, calc.rango);
    const btnFil = root.querySelector('[data-cons-abrir-panel]');
    if (btnFil) {
      btnFil.classList.toggle('primary', nAct > 0);
      btnFil.setAttribute('aria-expanded', st.panelAbierto ? 'true' : 'false');
      btnFil.innerHTML = `${ico('filtro')}Filtros${nAct ? ` <span class="cons-badge">${nAct}</span>` : ''}`;
    }

    const panel = root.querySelector('[data-cons-panel]');
    if (panel) {
      panel.classList.toggle('abierto', !!st.panelAbierto);
      if (!soloResultados) {
        panel.innerHTML = htmlPanel(cfg, st, calc.rango, calc.filas.length);
      } else {
        const rangoEl = panel.querySelector('[data-cons-rango]');
        if (rangoEl) rangoEl.textContent = calc.rango.etiqueta;
        const pieBtn = panel.querySelector('[data-cons-pie-btn]');
        if (pieBtn) pieBtn.textContent = `Ver resultados (${calc.filas.length})`;
        panel.querySelectorAll('[data-cons-limpiar]').forEach(b => { b.disabled = !nAct; });
        repintarCombos(panel, cfg, st);
      }
    }

    const resCont = root.querySelector('[data-cons-resultados]');
    if (resCont) {
      resCont.innerHTML = htmlResultados(cfg, st, calc, cuadreDato);
      if (window.llenarIconos) window.llenarIconos(resCont);
    }
  }

  /* ---------- abrir detalle al tocar una tarjeta de total ---------- */
  function abrirTotal(clave, idx) {
    const u = ultimos.get(clave);
    if (!u || !window.Detalle) return;
    const t = u.totales[idx];
    if (!t) return;
    const st = obtenerEstado(u.cfg);
    const regs = Array.isArray(t.registros) ? t.registros : u.filtrados;
    const filas = regs.map(r => Object.assign({ raw: r }, u.cfg.fila(r, st)));
    const cols = u.cfg.excel ? (typeof u.cfg.excel.columnas === 'function' ? u.cfg.excel.columnas(st) : u.cfg.excel.columnas) : null;
    window.Detalle.abrir({
      titulo: t.detalleTitulo || t.t,
      sub: `${u.rango.etiqueta} · ${filas.length} ${filas.length === 1 ? 'registro' : 'registros'}${t.nota ? ' · ' + t.nota : ''}`,
      columnas: cols,
      filas,
      total: t.totalValor != null ? { etiqueta: t.totalEtiqueta || t.t, valor: t.totalValor } : (t.valor != null ? { etiqueta: t.t, valor: String(t.valor) } : null),
      excel: { archivo: `${(u.cfg.excel && u.cfg.excel.archivo) || 'Consultar'} ${t.t}` }
    });
  }

  /* ---------- descarga de Excel con filas filtradas + fila final de totales ---------- */
  async function descargarExcel(clave, btn) {
    const u = ultimos.get(clave);
    if (!u || !u.cfg.excel || !u.filas.length || !window.Excel) return;
    if (btn) btn.disabled = true;
    try {
      const st = obtenerEstado(u.cfg);
      const ex = u.cfg.excel;
      const cols = (typeof ex.columnas === 'function' ? ex.columnas(st) : ex.columnas) || [];
      const sub = `${textoResumen(u.cfg, st, u.rango)} · ${u.filas.length} ${u.filas.length === 1 ? 'registro' : 'registros'}. Generado el ${A() ? A().hoyISO() : hoyCol()}.`;
      const filasExcel = u.filas.map(f => {
        const d = f.datos || {};
        return cols.map(c => (d[c.k] !== undefined && d[c.k] !== null ? d[c.k] : ''));
      });

      // Fila final de totales
      let filaTot = null;
      if (typeof ex.filaTotal === 'function') {
        const custom = ex.filaTotal(u.filtrados, st, u.filas);
        if (Array.isArray(custom)) filaTot = custom;
        else if (custom && typeof custom === 'object') filaTot = cols.map(c => (custom[c.k] !== undefined ? custom[c.k] : ''));
      } else {
        filaTot = cols.map((c, i) => {
          if (i === 0) return `TOTAL (${u.filas.length})`;
          if (c.tipo === 'dinero' || c.tipo === 'numero') {
            if (c.sinTotal) return '';
            const suma = u.filas.reduce((s, f) => {
              const v = Number((f.datos || {})[c.k]);
              return s + (Number.isFinite(v) ? v : 0);
            }, 0);
            return c.tipo === 'dinero' ? Math.round(suma) : Math.round(suma * 100) / 100;
          }
          return '';
        });
      }
      if (filaTot) filasExcel.push({ estilo: 'paso', celdas: filaTot });

      const hoja = {
        nombre: 'Consultar',
        titulo: u.cfg.titulo || 'Consultar',
        subtitulo: sub,
        columnas: cols.map(c => ({ t: c.t, ancho: c.ancho, tipo: c.tipo })),
        filas: filasExcel
      };
      await window.Excel.descargar({ archivo: `${ex.archivo || 'Consultar'} ${A() ? A().hoyISO() : hoyCol()}`.trim(), hojas: [hoja] });
      if (A()) A().toast('Listo: Excel descargado');
    } catch (e) {
      if (A()) A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ---------- eventos delegados (una sola vez) ---------- */
  function abrirPanel(root) {
    const clave = root.dataset.consRoot;
    const cfg = cfgs.get(clave); if (!cfg) return;
    const st = obtenerEstado(cfg);
    st.panelAbierto = true;
    const panel = root.querySelector('[data-cons-panel]');
    const btn = root.querySelector('[data-cons-abrir-panel]');
    if (panel) panel.classList.add('abierto');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    const foco = panel && (panel.querySelector('[data-cons-cerrar-panel].cons-cerrar-movil') || panel.querySelector('button, select, input'));
    if (foco) foco.focus();
  }

  function cerrarPanel(root, devolverFoco) {
    const clave = root.dataset.consRoot;
    const cfg = cfgs.get(clave); if (!cfg) return;
    const st = obtenerEstado(cfg);
    if (!st.panelAbierto) return;
    st.panelAbierto = false;
    const panel = root.querySelector('[data-cons-panel]');
    const btn = root.querySelector('[data-cons-abrir-panel]');
    if (panel) panel.classList.remove('abierto');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (devolverFoco) btn.focus();
    }
  }

  function conectar() {
    if (document._consConectado) return;
    document._consConectado = true;

    document.addEventListener('click', e => {
      // Tocar fuera del cuadro cierra la lista completa que estaba abierta.
      if (comboAbierto && !e.target.closest('.cons-combo')) {
        const ab = comboAbierto; comboAbierto = null;
        const r = document.querySelector(`[data-cons-root="${ab.clave}"]`), c = cfgs.get(ab.clave);
        if (r && c) repintarCombos(r, c, obtenerEstado(c));
      }
      const root = e.target.closest('[data-cons-root]');
      if (!root) return;
      const clave = root.dataset.consRoot;
      const cfg = cfgs.get(clave);
      if (!cfg) return;
      const st = obtenerEstado(cfg);

      const flecha = e.target.closest('[data-cons-flecha]');
      if (flecha) {
        const k = flecha.dataset.consFlecha;
        comboAbierto = comboEstaAbierto(clave, k) ? null : { clave, k };
        textoCombo.delete(`${clave}|${k}`);
        const inp = root.querySelector(`[data-cons-combo="${k}"]`);
        const fdef = (cfg.filtros || []).find(x => x.k === k);
        if (inp && fdef && fdef.tipo === 'lista') { const m = opcionesDe(fdef, st).find(o => o.k === (st.valores[k] ?? '')); inp.value = m ? m.t : ''; }
        repintarCombos(root, cfg, st);
        if (inp) inp.focus();
        return;
      }

      if (e.target.closest('[data-cons-abrir-panel]')) {
        if (st.panelAbierto) cerrarPanel(root, true); else abrirPanel(root);
        return;
      }
      if (e.target.closest('[data-cons-cerrar-panel]')) {
        cerrarPanel(root, true);
        return;
      }
      const perBtn = e.target.closest('[data-cons-per]');
      if (perBtn) {
        st.per = perBtn.dataset.consPer;
        st.mostradas = POR_PAGINA;
        guardarEstado(clave, st);
        actualizarDom(root, false);
        return;
      }
      const chipBtn = e.target.closest('[data-cons-chip]');
      if (chipBtn) {
        const k = chipBtn.dataset.consChip;
        st.valores[k] = chipBtn.dataset.val;
        st.mostradas = POR_PAGINA;
        guardarEstado(clave, st);
        actualizarDom(root, false);
        return;
      }
      const sugBtn = e.target.closest('[data-cons-sug]');
      if (sugBtn) {
        const k = sugBtn.dataset.consSug;
        const id = sugBtn.dataset.id;
        const lbl = sugBtn.dataset.lbl;
        const fdef = (cfg.filtros || []).find(x => x.k === k);
        comboAbierto = null;
        if (fdef && fdef.tipo === 'lista') {
          // Filtro de lista: escoger una opción (o «Todos») cambia el filtro y vuelve a pintar el panel.
          st.valores[k] = id;
          textoCombo.delete(`${clave}|${k}`);
          st.mostradas = POR_PAGINA;
          guardarEstado(clave, st);
          actualizarDom(root, false);
          const inp = root.querySelector(`[data-cons-combo="${k}"]`); if (inp) inp.focus();
          return;
        }
        if (st.selId[k] === id) {
          delete st.selId[k];
          st.valores[k] = '';
        } else {
          st.selId[k] = id;
          st.valores[k] = lbl;
        }
        st.mostradas = POR_PAGINA;
        guardarEstado(clave, st);
        const inp = root.querySelector(`[data-cons-buscar="${k}"]`);
        if (inp) inp.value = st.valores[k];
        actualizarDom(root, true);
        return;
      }
      if (e.target.closest('[data-cons-limpiar]')) {
        const abierto = st.panelAbierto;
        limpiar(clave);
        const nuevo = obtenerEstado(cfg);
        nuevo.panelAbierto = abierto;
        actualizarDom(root, false);
        return;
      }
      const ordBtn = e.target.closest('[data-cons-orden]');
      if (ordBtn) {
        st.orden = ordBtn.dataset.consOrden === 'viejo' ? 'viejo' : 'nuevo';
        guardarEstado(clave, st);
        actualizarDom(root, true);
        return;
      }
      if (e.target.closest('[data-cons-mas]')) {
        st.mostradas += POR_PAGINA;
        actualizarDom(root, true);
        return;
      }
      if (e.target.closest('[data-cons-hist-todo]')) {
        st.historiaToda = !st.historiaToda;
        guardarEstado(clave, st);
        actualizarDom(root, true);
        return;
      }
      if (e.target.closest('[data-cuadre-revisar]')) {
        recalcularCuadre(clave, root);
        const btnR = root.querySelector('[data-cuadre-revisar]');
        if (btnR) btnR.focus({ preventScroll: true });
        return;
      }
      if (e.target.closest('[data-cuadre-ver]')) {
        const c = calcularCuadre(cfg, st, false);
        if (c && c.res && window.Cuadre) {
          window.Cuadre.abrirDetalle(c.res, {
            alcance: c.alcance,
            abrirProblema: c.abrirProblema,
            revisarOtraVez: () => recalcularCuadre(clave, root)
          });
        }
        return;
      }
      const totBtn = e.target.closest('[data-cons-total]');
      if (totBtn) {
        abrirTotal(clave, Number(totBtn.dataset.consTotal));
        return;
      }
      const filaBtn = e.target.closest('[data-cons-fila]');
      if (filaBtn) {
        const u = ultimos.get(clave);
        const f = u && u.filas[Number(filaBtn.dataset.consFila)];
        if (f && typeof f.abrir === 'function') f.abrir(f.raw);
        return;
      }
      const exBtn = e.target.closest('[data-cons-excel]');
      if (exBtn) {
        descargarExcel(clave, exBtn);
      }
    });

    document.addEventListener('change', e => {
      const root = e.target.closest('[data-cons-root]');
      if (!root) return;
      const clave = root.dataset.consRoot;
      const cfg = cfgs.get(clave);
      if (!cfg) return;
      const st = obtenerEstado(cfg);

      const fecInp = e.target.closest('[data-cons-fecha]');
      if (fecInp) {
        const cual = fecInp.dataset.consFecha;
        if (ES_ISO(fecInp.value)) {
          st[cual] = fecInp.value;
          st.mostradas = POR_PAGINA;
          guardarEstado(clave, st);
          actualizarDom(root, true);
        }
        return;
      }
      const sel = e.target.closest('[data-cons-sel]');
      if (sel) {
        st.valores[sel.dataset.consSel] = sel.value;
        st.mostradas = POR_PAGINA;
        guardarEstado(clave, st);
        actualizarDom(root, false);
      }
    });

    document.addEventListener('input', e => {
      const comboLista = e.target.closest('[data-cons-combo][data-modo="lista"]');
      if (comboLista) {
        const rootL = comboLista.closest('[data-cons-root]');
        const cfgL = rootL && cfgs.get(rootL.dataset.consRoot);
        if (!cfgL) return;
        const stL = obtenerEstado(cfgL), kL = comboLista.dataset.consCombo, claveL = cfgL.clave;
        comboAbierto = null;
        if (!comboLista.value.trim()) {
          // Borrar lo escrito vuelve a «Todos».
          textoCombo.delete(`${claveL}|${kL}`);
          comboLista.dataset.valor = '';
          if ((stL.valores[kL] ?? '') !== '') { stL.valores[kL] = ''; stL.mostradas = POR_PAGINA; guardarEstado(claveL, stL); actualizarDom(rootL, true); return; }
        } else {
          textoCombo.set(`${claveL}|${kL}`, comboLista.value);
        }
        repintarCombos(rootL, cfgL, stL);
        return;
      }
      const inp = e.target.closest('[data-cons-buscar]');
      if (!inp) return;
      const root = inp.closest('[data-cons-root]');
      if (!root) return;
      const clave = root.dataset.consRoot;
      const cfg = cfgs.get(clave);
      if (!cfg) return;
      const st = obtenerEstado(cfg);
      const k = inp.dataset.consBuscar;
      if (comboEstaAbierto(clave, k)) comboAbierto = null;
      st.valores[k] = inp.value;
      delete st.selId[k];
      st.mostradas = POR_PAGINA;
      guardarEstado(clave, st);
      clearTimeout(timers.get(clave));
      timers.set(clave, setTimeout(() => actualizarDom(root, true), 150));
    });

    document.addEventListener('keydown', e => {
      const combo = e.target && e.target.closest && e.target.closest('[data-cons-combo]');
      if (combo && (e.key === 'Enter' || e.key === 'ArrowDown' || (e.key === 'Escape' && comboAbierto))) {
        const root = combo.closest('[data-cons-root]'), cfg = root && cfgs.get(root.dataset.consRoot);
        if (!cfg) return;
        const k = combo.dataset.consCombo;
        if (e.key === 'Enter') {
          const primera = root.querySelector(`[data-cons-sugs="${k}"] [data-cons-sug]`);
          if (primera) { e.preventDefault(); primera.click(); }
          return;
        }
        e.preventDefault();
        if (e.key === 'ArrowDown') {
          if (!comboEstaAbierto(cfg.clave, k)) { comboAbierto = { clave: cfg.clave, k }; repintarCombos(root, cfg, obtenerEstado(cfg)); }
          const op = root.querySelector(`[data-cons-sugs="${k}"] [data-cons-sug]`); if (op) op.focus();
          return;
        }
        comboAbierto = null; repintarCombos(root, cfg, obtenerEstado(cfg));
        return;
      }
      if (e.key !== 'Escape') return;
      const abierto = document.querySelector('[data-cons-panel].abierto');
      if (!abierto) return;
      const root = abierto.closest('[data-cons-root]');
      if (root) {
        e.preventDefault();
        cerrarPanel(root, true);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar); else conectar();

  window.addEventListener('app:persona-cambio', () => {
    estados.clear();
    ultimos.clear();
    cuadres.clear();
    timers.forEach(t => clearTimeout(t));
    timers.clear();
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(SS_PREF)) sessionStorage.removeItem(k);
      }
    } catch (e) {}
  });

  window.Consultar = Object.freeze({
    render,
    fijar,
    limpiar,
    estadoDe,
    rangoDe,
    PERIODOS: Object.freeze(PERIODOS.map(x => Object.freeze(x)))
  });
})();
