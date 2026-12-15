/* detalle.js — Hoja común «Detalle» y ayudas para los resúmenes tocables (Inventario, Vehículos, Equipos).
   Expone window.Detalle (congelado):
   - abrir({ titulo, sub, columnas, filas, total, abrir, excel }): abre la hoja #shDetalle con resumen arriba,
     tarjetas compactas de 2 líneas paginadas (de 50 en 50), total abajo, «Descargar este detalle» y «Cerrar».
   - periodosHtml(actual, attr): chips de período (Este mes, Mes anterior, Semana de la reunión, Últimos 3 meses).
   - rango(clave): calcula el rango usando Informes.periodo(clave) y agrega los textos amigables (`sufijo`, `deSufijo`).
   - registro(): crea un mapa limpio de manejadores por id para los botones del resumen.
   - tarjetaHtml(o): arma una tarjeta de cifra tocable (<button class="card card-cifra clic">).
   - barrasHtml(filas, o): arma barras horizontales donde cada barra es un <button> con aria-label que abre su detalle.
   - grafica(cfg): gráfica con chips de tipo (opcional) y «Ver por», top 5 + «Ver todos (n)» y línea de lectura.
   Solo lee datos en memoria: nunca escribe en Firebase. */
(function () {
  'use strict';
  const A = () => window.App;
  const $ = id => document.getElementById(id);
  const esH = v => (A() ? A().esH(v) : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const ico = n => (window.ico ? window.ico(n) : '');

  const POR_PAGINA = 50;
  const PERIODOS_RES = [
    ['mes', 'Este mes'],
    ['mesAnt', 'Mes anterior'],
    ['semana', 'Semana de la reunión'],
    ['tres', 'Últimos 3 meses'],
    ['dia', 'Un día'],
    ['fechas', 'Escoger fechas']
  ];
  const SUFIJOS = {
    mes: { sufijo: 'este mes', deSufijo: 'de este mes' },
    mesAnt: { sufijo: 'el mes anterior', deSufijo: 'del mes anterior' },
    semana: { sufijo: 'en la semana de la reunión', deSufijo: 'de la semana' },
    tres: { sufijo: 'en los últimos 3 meses', deSufijo: 'de los últimos 3 meses' },
    dia: { sufijo: 'del día escogido', deSufijo: 'del día escogido' },
    fechas: { sufijo: 'del período', deSufijo: 'del período' }
  };
  const ES_ISO = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const hoyCol = () => (window.Informes ? window.Informes.hoyCol() : (A() ? A().hoyISO() : new Date().toISOString().slice(0, 10)));

  function rango(clave, opts) {
    const k = PERIODOS_RES.some(([c]) => c === clave) ? clave : 'mes';
    const o = opts || {};
    const hoy = hoyCol();
    let per;
    if (k === 'dia') {
      const d = ES_ISO(o.dia) ? o.dia : hoy;
      per = window.Informes ? Object.assign({}, window.Informes.periodo('fechas', null, d, d), { clave: 'dia' }) : { clave: 'dia', desde: d, hasta: d, etiqueta: d };
    } else if (k === 'fechas') {
      let d = ES_ISO(o.desde) ? o.desde : (hoy.slice(0, 7) + '-01');
      let h = ES_ISO(o.hasta) ? o.hasta : hoy;
      if (d > h) { const tmp = d; d = h; h = tmp; }
      per = window.Informes ? window.Informes.periodo('fechas', null, d, h) : { clave: 'fechas', desde: d, hasta: h, etiqueta: `${d} a ${h}` };
    } else {
      per = window.Informes ? window.Informes.periodo(k) : { clave: k, desde: '', hasta: '', etiqueta: '' };
    }
    const s = SUFIJOS[k] || SUFIJOS.mes;
    return Object.assign({}, per, s);
  }

  function periodosHtml(actual, attr, opts) {
    const o = opts || {};
    const a = attr || 'data-res-per';
    if (o.soloMes) {
      const km = actual === 'mesAnt' ? 'mesAnt' : 'mes';
      const opsMes = [['mes', 'Este mes'], ['mesAnt', 'Mes anterior']];
      return `<div class="res-per-fila"><div class="chips sub" role="group" aria-label="Período">${opsMes.map(([c, t]) => `<button type="button" class="chip" ${a}="${c}" aria-pressed="${km === c}">${esH(t)}</button>`).join('')}</div></div>`;
    }
    const k = PERIODOS_RES.some(([c]) => c === actual) ? actual : 'mes';
    void a;   // el período ahora es una lista desplegable (select data-res-persel): se atiende con el evento «change»
    const fAttr = o.fechaAttr || 'data-res-fecha';
    const hoy = hoyCol();
    const chips = window.UI.selectDesp({ etiqueta: 'Período', id: 'resPerSel', ops: PERIODOS_RES.map(([c, t]) => ({ k: c, t })), actual: k, attrs: 'data-res-persel', clase: 'res-per-sel' });
    const btnFil = o.filtrarAttr ? `<button type="button" class="btn small ghost res-btn-filtrar" ${o.filtrarAttr} aria-label="Abrir Consultar con estos filtros">${ico('filtro')}Filtrar</button>` : '';
    let fechasHtml = '';
    if (k === 'dia') {
      const d = ES_ISO(o.dia) ? o.dia : hoy;
      fechasHtml = `<div class="res-fechas una" role="group" aria-label="Escoger un día"><div class="res-fecha-campo"><label>Día<input type="date" ${fAttr}="dia" value="${esH(d)}"></label></div></div>`;
    } else if (k === 'fechas') {
      const d = ES_ISO(o.desde) ? o.desde : (hoy.slice(0, 7) + '-01');
      const h = ES_ISO(o.hasta) ? o.hasta : hoy;
      fechasHtml = `<div class="res-fechas" role="group" aria-label="Escoger rango de fechas">
        <div class="res-fecha-campo"><label>Desde<input type="date" ${fAttr}="desde" value="${esH(d)}"></label></div>
        <div class="res-fecha-campo"><label>Hasta<input type="date" ${fAttr}="hasta" value="${esH(h)}"></label></div>
      </div>`;
    }
    return `<div class="res-per-fila">${chips}${btnFil}</div>${fechasHtml}`;
  }

  function registro() {
    const mapa = new Map();
    let seq = 0;
    return {
      poner(fn) {
        const id = 'det-' + (++seq);
        mapa.set(id, fn);
        return id;
      },
      abrir(id) {
        const fn = mapa.get(id);
        if (typeof fn === 'function') { fn(); return true; }
        return false;
      }
    };
  }

  function tarjetaHtml(o) {
    const metas = Array.isArray(o.metas) ? o.metas.filter(Boolean) : (o.meta ? [o.meta] : []);
    if (o.sinDetalle || (!o.detId && !o.attrs)) {
      const clase = 'card card-cifra' + (o.clase ? ' ' + o.clase : '');
      return `<div class="${clase}"><span class="cifra-cab"><span class="meta">${esH(o.titulo)}</span></span><span class="rm-n${o.valorMono === false ? '' : ' valor'}">${esH(o.valor)}</span>${metas.map(m => `<span class="meta">${esH(m)}</span>`).join('')}${o.extraHtml || ''}</div>`;
    }
    const det = o.detId ? ` data-det="${esH(o.detId)}"` : '';
    const extraAttr = o.attrs ? ' ' + o.attrs : '';
    const aria = o.aria || `Ver detalle: ${o.titulo}, ${o.valor}`;
    const clase = 'card card-cifra clic' + (o.clase ? ' ' + o.clase : '');
    return `<button type="button" class="${clase}"${det}${extraAttr} aria-label="${esH(aria)}"><span class="cifra-cab"><span class="meta">${esH(o.titulo)}</span><span class="cifra-ir" aria-hidden="true">${ico('flecha')}</span></span><span class="rm-n${o.valorMono === false ? '' : ' valor'}">${esH(o.valor)}</span>${metas.map(m => `<span class="meta">${esH(m)}</span>`).join('')}${o.extraHtml || ''}</button>`;
  }

  /** Barras horizontales tocables.
      Cada fila: { etiqueta, valor, cantidad, valorTxt, cantTxt, subTxt, tono, detId, aria }
      o: { fmt, unidad, vacio }. */
  function barrasHtml(filas, o) {
    const opts = o || {};
    const lista = Array.isArray(filas) ? filas : [];
    if (!lista.length) return `<p class="meta">${esH(opts.vacio || 'Sin datos en este período.')}</p>`;
    const fmt = typeof opts.fmt === 'function' ? opts.fmt : v => String(v);
    const max = opts.max != null ? Math.max(1, Number(opts.max) || 1) : Math.max(1, ...lista.map(f => Math.max(0, Number(f.valor) || 0)));
    return `<div class="barras">${lista.map(f => {
      const v = Math.max(0, Number(f.valor) || 0);
      const w = v > 0 ? Math.max(3, Math.round((v / max) * 100)) : 0;
      const vTxt = f.valorTxt != null ? String(f.valorTxt) : fmt(v);
      const n = f.cantidad != null ? Number(f.cantidad) : null;
      const derTxt = f.cantTxt != null ? `${vTxt} · ${f.cantTxt}` : (n != null && opts.sinCantidad !== true ? `${vTxt} · ${n}` : vTxt);
      const unid = opts.unidad ? (n === 1 ? opts.unidad[0] : opts.unidad[1]) : (n === 1 ? 'registro' : 'registros');
      const aria = f.aria || `Ver detalle: ${f.etiqueta}, ${vTxt}${n != null ? `, ${n} ${unid}` : ''}`;
      const tono = ['disco', 'org', 'peligro', 'listo'].includes(f.tono) ? ` t-${f.tono}` : '';
      const det = f.detId ? ` data-det="${esH(f.detId)}"` : '';
      const bar = `<span class="bf-b"><i class="${tono.trim()}" style="width:${w}%"></i></span>`;
      if (!f.detId) {
        return `<div class="bf"><span class="bf-n">${esH(f.etiqueta)}</span><span class="bf-der"><span class="bf-v">${esH(derTxt)}</span></span>${bar}${f.subTxt ? `<span class="bf-sub meta">${esH(f.subTxt)}</span>` : ''}</div>`;
      }
      return `<button type="button" class="bf bf-btn"${det} aria-label="${esH(aria)}">
        <span class="bf-n">${esH(f.etiqueta)}</span>
        <span class="bf-der"><span class="bf-v">${esH(derTxt)}</span><span class="bf-ir" aria-hidden="true">${ico('flecha')}</span></span>
        ${bar}
        ${f.subTxt ? `<span class="bf-sub meta">${esH(f.subTxt)}</span>` : ''}
      </button>`;
    }).join('')}</div>`;
  }

  /* ---------- Gráfica con selector de chips (tipo + «Ver por» + top N) ---------- */
  const grafDefs = new Map();
  const grafEstado = new Map();
  const GRAF_SS_PREF = 'det_graf_';

  function leerEstadoGraf(id, grupos) {
    let st = grafEstado.get(id);
    if (!st) {
      let guardado = null;
      try {
        const raw = sessionStorage.getItem(GRAF_SS_PREF + id);
        if (raw) guardado = JSON.parse(raw);
      } catch (e) {}
      st = {
        grupo: guardado && typeof guardado.grupo === 'string' ? guardado.grupo : grupos[0].k,
        opcion: guardado && typeof guardado.opcion === 'string' ? guardado.opcion : '',
        verTodos: false
      };
      grafEstado.set(id, st);
    }
    const g = grupos.find(x => x.k === st.grupo) || grupos[0];
    st.grupo = g.k;
    const ops = Array.isArray(g.opciones) && g.opciones.length ? g.opciones : [{ k: 'unico', t: '', filas: [] }];
    const op = ops.find(x => x.k === st.opcion) || ops[0];
    st.opcion = op.k;
    return { st, g, op };
  }

  function guardarEstadoGraf(id, st) {
    try {
      sessionStorage.setItem(GRAF_SS_PREF + id, JSON.stringify({ grupo: st.grupo, opcion: st.opcion }));
    } catch (e) {}
  }

  function lecturaDeOpcion(op) {
    if (!op || !Array.isArray(op.filas) || !op.filas.length) return '';
    if (typeof op.lectura === 'function') return String(op.lectura(op.filas, op) || '').trim();
    if (typeof op.lectura === 'string') return op.lectura.trim();
    if (!op.lecturaEn) return '';
    const suma = op.filas.reduce((s, f) => s + Math.max(0, Number(f.valor) || 0), 0);
    if (suma <= 0) return '';
    const top1 = op.filas.reduce((m, f) => (Math.max(0, Number(f.valor) || 0) > Math.max(0, Number(m.valor) || 0) ? f : m), op.filas[0]);
    const pct = Math.round((Math.max(0, Number(top1.valor) || 0) / suma) * 100);
    if (op.filas.length === 1) return `${top1.etiqueta} concentra el 100 % ${op.lecturaEn}.`;
    return `${top1.etiqueta} suma el ${pct} % ${op.lecturaEn}.`;
  }

  function htmlOpsGraf(cfg, g, opActual) {
    const ops = Array.isArray(g.opciones) ? g.opciones : [];
    if (ops.length <= 1) return '';
    const lbl = cfg.opcionLabel || 'Ver por';
    const ariaLbl = `${cfg.titulo || 'Gráfica'}: ${lbl}`;
    // 5 opciones o más: lista desplegable; con 4 o menos, botones.
    if (ops.length >= 5) {
      return `<div class="graf-fila">${window.UI.selectDesp({ etiqueta: lbl, ops: ops.map(o => ({ k: o.k, t: o.t })), actual: opActual.k, attrs: `data-graf-opsel aria-label="${esH(ariaLbl)}"`, clase: 'desp-bloque' })}</div>`;
    }
    return `<div class="graf-fila"><span class="graf-lbl">${esH(lbl)}</span><div class="chips sub graf-chips" role="group" aria-label="${esH(ariaLbl)}">${ops.map(o =>
      `<button type="button" class="chip" data-graf-op="${esH(o.k)}" aria-pressed="${opActual.k === o.k}">${esH(o.t)}</button>`).join('')}</div></div>`;
  }

  function htmlCuerpoGraf(cfg, st, op) {
    const todas = Array.isArray(op.filas) ? op.filas : [];
    const top = Math.max(1, Number(cfg.top) || 5);
    const vis = st.verTodos || todas.length <= top ? todas : todas.slice(0, top);
    const maxTodos = Math.max(1, ...todas.map(f => Math.max(0, Number(f.valor) || 0)));
    const bOpts = Object.assign({}, op.barraOpts || {}, { max: maxTodos });
    const barras = barrasHtml(vis, bOpts);
    const btnMas = todas.length > top
      ? `<button type="button" class="btn ghost small graf-mas" data-graf-mas aria-expanded="${st.verTodos ? 'true' : 'false'}">${st.verTodos ? 'Ver menos' : `Ver todos (${todas.length})`}</button>`
      : '';
    const lect = lecturaDeOpcion(op);
    return `${barras}${btnMas}${lect ? `<p class="meta graf-lectura">${esH(lect)}</p>` : ''}`;
  }

  /** Gráfica con selector de chips (tipo opcional + «Ver por»), top N y botón «Ver todos (n)».
      cfg: { id, titulo, grupos: [{ k, t, opciones: [{ k, t, filas, barraOpts, lectura, lecturaEn }] }], opciones, grupoLabel, opcionLabel, top }. */
  function grafica(cfg) {
    if (!cfg || !cfg.id) return '';
    const grupos = Array.isArray(cfg.grupos) && cfg.grupos.length
      ? cfg.grupos
      : [{ k: 'unico', t: '', opciones: Array.isArray(cfg.opciones) ? cfg.opciones : [] }];
    const def = Object.assign({}, cfg, { grupos, top: Math.max(1, Number(cfg.top) || 5) });
    grafDefs.set(def.id, def);
    const { st, g, op } = leerEstadoGraf(def.id, grupos);
    const filaGrupos = grupos.length > 4
      ? `<div class="graf-fila graf-fila-tipo">${window.UI.selectDesp({ etiqueta: def.grupoLabel || 'Tipo', ops: grupos.map(gr => ({ k: gr.k, t: gr.t })), actual: g.k, attrs: `data-graf-gruposel aria-label="${esH(`${def.titulo || 'Gráfica'}: ${def.grupoLabel || 'Tipo'}`)}"`, clase: 'desp-bloque' })}</div>`
      : grupos.length > 1
      ? `<div class="graf-fila graf-fila-tipo"><span class="graf-lbl">${esH(def.grupoLabel || 'Tipo')}</span><div class="chips sub graf-chips" role="group" aria-label="${esH(`${def.titulo || 'Gráfica'}: ${def.grupoLabel || 'Tipo'}`)}">${grupos.map(gr =>
        `<button type="button" class="chip" data-graf-grupo="${esH(gr.k)}" aria-pressed="${g.k === gr.k}">${esH(gr.t)}</button>`).join('')}</div></div>`
      : '';
    return `<section class="graf-box" data-graf="${esH(def.id)}" aria-label="${esH(def.titulo || 'Gráfica')}">
      ${def.titulo ? `<div class="section-label">${esH(def.titulo)}</div>` : ''}
      <div class="card graf-card">
        ${filaGrupos}
        <div class="graf-ops-wrap">${htmlOpsGraf(def, g, op)}</div>
        <div class="graf-cuerpo" aria-live="polite">${htmlCuerpoGraf(def, st, op)}</div>
      </div>
    </section>`;
  }

  function manejarGraf(e) {
    // Clic en un botón (4 opciones o menos) o cambio en una lista desplegable (5 opciones o más): hacen lo mismo.
    const esCambio = e.type === 'change';
    const selG = esCambio ? e.target.closest('[data-graf-gruposel]') : null;
    const selO = esCambio && !selG ? e.target.closest('[data-graf-opsel]') : null;
    const btnGrupo = !esCambio ? e.target.closest('[data-graf-grupo]') : null;
    const btnOp = !esCambio && !btnGrupo ? e.target.closest('[data-graf-op]') : null;
    const btnMas = !esCambio && !btnGrupo && !btnOp ? e.target.closest('[data-graf-mas]') : null;
    const trigger = selG || selO || btnGrupo || btnOp || btnMas;
    if (!trigger) return;
    const box = trigger.closest('[data-graf]');
    if (!box) return;
    const id = box.dataset.graf;
    const def = grafDefs.get(id);
    if (!def) return;
    const { st } = leerEstadoGraf(id, def.grupos);

    if (btnGrupo || selG) {
      const nk = selG ? selG.value : btnGrupo.dataset.grafGrupo;
      if (nk === st.grupo) return;
      st.grupo = nk;
      st.verTodos = false;
      const g = def.grupos.find(x => x.k === st.grupo) || def.grupos[0];
      const ops = Array.isArray(g.opciones) && g.opciones.length ? g.opciones : [{ k: 'unico', t: '', filas: [] }];
      const op = ops.find(x => x.k === st.opcion) || ops[0];
      st.opcion = op.k;
      guardarEstadoGraf(id, st);
      box.querySelectorAll('[data-graf-grupo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.grafGrupo === g.k)));
      const opsWrap = box.querySelector('.graf-ops-wrap');
      if (opsWrap) opsWrap.innerHTML = htmlOpsGraf(def, g, op);
      const cuerpo = box.querySelector('.graf-cuerpo');
      if (cuerpo) {
        cuerpo.innerHTML = htmlCuerpoGraf(def, st, op);
        if (window.llenarIconos) window.llenarIconos(cuerpo);
      }
      return;
    }

    if (btnOp || selO) {
      const nk = selO ? selO.value : btnOp.dataset.grafOp;
      if (nk === st.opcion) return;
      st.opcion = nk;
      st.verTodos = false;
      guardarEstadoGraf(id, st);
      const g = def.grupos.find(x => x.k === st.grupo) || def.grupos[0];
      const op = (g.opciones || []).find(x => x.k === st.opcion) || (g.opciones || [])[0];
      if (!op) return;
      box.querySelectorAll('[data-graf-op]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.grafOp === op.k)));
      const cuerpo = box.querySelector('.graf-cuerpo');
      if (cuerpo) {
        cuerpo.innerHTML = htmlCuerpoGraf(def, st, op);
        if (window.llenarIconos) window.llenarIconos(cuerpo);
      }
      return;
    }

    if (btnMas) {
      st.verTodos = !st.verTodos;
      const g = def.grupos.find(x => x.k === st.grupo) || def.grupos[0];
      const op = (g.opciones || []).find(x => x.k === st.opcion) || (g.opciones || [])[0];
      if (!op) return;
      const cuerpo = box.querySelector('.graf-cuerpo');
      if (cuerpo) {
        cuerpo.innerHTML = htmlCuerpoGraf(def, st, op);
        if (window.llenarIconos) window.llenarIconos(cuerpo);
        const nuevoMas = cuerpo.querySelector('[data-graf-mas]');
        if (nuevoMas) nuevoMas.focus({ preventScroll: true });
      }
    }
  }

  /* ---------- hoja #shDetalle ---------- */
  let actual = null;   // { titulo, sub, columnas, filas, mostradas, total, abrir, excel }

  function htmlTarjetaFila(fila, idx, puedeAbrir) {
    const tono = ['disco', 'org', 'peligro', 'listo', 'pend'].includes(fila.tono) ? ` st-${fila.tono}` : '';
    const partesMeta = [];
    if (fila.quien) partesMeta.push(fila.quien);
    if (fila.fecha) partesMeta.push(fila.fecha);
    if (fila.sede) partesMeta.push(fila.sede);
    if (fila.sub) partesMeta.push(fila.sub);
    if (fila.meta) partesMeta.push(fila.meta);
    const metaTxt = partesMeta.filter(Boolean).join(' · ');
    const pillEstado = fila.estado
      ? `<span class="pill det-pill ${esH(fila.estadoClase || 's-pend')}">${esH(fila.estado)}</span>`
      : '';
    const abrirFila = puedeAbrir && !fila.sinAbrir;
    const cuerpo = `<span class="det-l1">
        <span class="card-title">${esH(fila.titulo || '')}</span>
        ${fila.valor ? `<span class="valor det-val">${esH(fila.valor)}</span>` : ''}
      </span>
      ${metaTxt || pillEstado ? `<span class="det-l2">${metaTxt ? `<span class="det-meta">${esH(metaTxt)}</span>` : ''}${pillEstado}</span>` : ''}`;
    if (abrirFila) {
      return `<button type="button" class="card det-card clic${tono}" data-det-fila="${idx}" aria-label="${esH('Abrir: ' + (fila.titulo || 'registro'))}">
        <span class="det-card-in">${cuerpo}</span>
        <span class="det-ir" aria-hidden="true">${ico('flecha')}</span>
      </button>`;
    }
    return `<div class="card det-card${tono}"><div class="det-card-in">${cuerpo}</div></div>`;
  }

  function htmlFilasRango(filas, desde, hasta, puedeAbrir, agrupar, grupoPrev) {
    let ultGrupo = grupoPrev || '';
    const conteos = agrupar ? new Map() : null;
    if (agrupar) {
      filas.forEach(f => {
        const g = f.grupo || '';
        conteos.set(g, (conteos.get(g) || 0) + 1);
      });
    }
    const partes = [];
    for (let i = desde; i < hasta; i++) {
      const f = filas[i];
      if (agrupar && f.grupo && f.grupo !== ultGrupo) {
        ultGrupo = f.grupo;
        const badge = f.grupoBadge ? `<span class="pill ${esH(f.grupoClase || 's-pend')}">${esH(f.grupoBadge)}</span>` : '';
        partes.push(`<div class="det-grupo-cab"><b>${esH(f.grupo)}</b><span class="det-grupo-der">${badge}<span class="meta">${conteos.get(f.grupo) || 1}</span></span></div>`);
      }
      partes.push(htmlTarjetaFila(f, i, puedeAbrir || typeof f.abrir === 'function'));
    }
    return { html: partes.join(''), ultGrupo };
  }

  function pintarHoja() {
    const cont = $('detCuerpo');
    if (!cont || !actual) return;
    $('shDetalleT').textContent = actual.titulo || 'Detalle';
    $('shDetalleSub').textContent = actual.sub || '';
    $('shDetalleSub').hidden = !actual.sub;

    const btnEx = $('detExcel');
    if (btnEx) {
      btnEx.hidden = !actual.filas.length;
      btnEx.disabled = false;
      const txtEx = $('detExcelTxt');
      if (txtEx) txtEx.textContent = (actual.excel && actual.excel.boton) || 'Descargar este detalle';
    }
    const btnCon = $('detConsultar');
    if (btnCon) btnCon.hidden = !actual.consultar;
    const btnExt = $('detExtra');
    if (btnExt) {
      if (actual.accionExtra && actual.accionExtra.texto) {
        btnExt.hidden = false;
        btnExt.innerHTML = `${actual.accionExtra.icono ? ico(actual.accionExtra.icono) : ''}${esH(actual.accionExtra.texto)}`;
      } else {
        btnExt.hidden = true;
      }
    }

    if (!actual.filas.length) {
      const v = actual.vacio || { icono: 'vacio', titulo: 'Sin registros en este detalle', sub: 'Prueba cambiando el período o el filtro de bodega/sede.' };
      cont.innerHTML = window.UI ? window.UI.vacio(v.icono || 'vacio', v.titulo || 'Sin registros', v.sub || '') : `<p class="meta">${esH(v.titulo || 'Sin registros.')}</p>`;
      if (window.llenarIconos) window.llenarIconos(cont);
      return;
    }

    const puedeAbrir = typeof actual.abrir === 'function';
    const quedan = actual.filas.length - actual.mostradas;
    const tot = actual.total;
    const nRegs = actual.filas.length;
    const regTxt = `${nRegs} ${nRegs === 1 ? 'registro' : 'registros'}`;
    const totVal = tot ? (typeof tot === 'string' ? tot : (tot.valor || '')) : '';
    const resumenHtml = `<p class="det-resumen" role="status"><b>${esH(regTxt)}</b>${totVal ? ` · Total <span class="valor">${esH(totVal)}</span>` : ''}</p>`;
    const totHtml = tot
      ? `<div class="det-total" role="status"><span>${esH(typeof tot === 'string' ? 'Total' : (tot.etiqueta || 'Total'))}</span><span class="valor">${esH(totVal)}</span></div>`
      : '';
    const bloque = htmlFilasRango(actual.filas, 0, actual.mostradas, puedeAbrir, actual.agrupar, '');
    actual.ultGrupo = bloque.ultGrupo;
    cont.innerHTML = `${resumenHtml}<div class="list det-lista" id="detLista">${bloque.html}</div>
      ${quedan > 0 ? `<button type="button" class="btn ghost small ver-mas det-mas" data-det-mas>Ver más (${quedan} más)</button>` : ''}
      ${totHtml}`;
    if (window.llenarIconos) window.llenarIconos(cont);
  }

  async function descargarExcelActual(btn) {
    if (!actual || !actual.filas.length || !window.Excel) return;
    if (btn) btn.disabled = true;
    try {
      const cols = Array.isArray(actual.columnas) && actual.columnas.length ? actual.columnas : null;
      const totTxt = actual.total
        ? (typeof actual.total === 'string' ? ` · Total: ${actual.total}` : ` · ${actual.total.etiqueta || 'Total'}: ${actual.total.valor || ''}`)
        : '';
      const subHoja = `${actual.sub || ''}${totTxt}`.replace(/^ · /, '').trim() || `Generado el ${A() ? A().hoyISO() : ''}.`;
      let hoja;
      if (cols) {
        hoja = {
          nombre: 'Detalle',
          titulo: actual.titulo || 'Detalle',
          subtitulo: subHoja,
          columnas: cols.map(c => ({ t: c.t, tipo: c.tipo || 'texto', ancho: c.ancho })),
          filas: actual.filas.map(f => cols.map(c => {
            const v = f.datos && c.k in f.datos ? f.datos[c.k] : (c.k in f ? f[c.k] : '');
            return v == null ? '' : v;
          }))
        };
      } else {
        const objs = actual.filas.map(f => f.datos || {
          Concepto: f.titulo || '',
          Detalle: [f.sub, f.meta].filter(Boolean).join(' · '),
          Quién: f.quien || '',
          Fecha: f.fecha || '',
          Valor: f.valorNum != null ? f.valorNum : (f.valor || ''),
          Estado: f.estado || '',
          'Bodega / Sede': f.sede || ''
        });
        hoja = window.Excel.deObjetos('Detalle', actual.titulo || 'Detalle', subHoja, objs);
      }
      const archBase = (actual.excel && actual.excel.archivo) || actual.titulo || 'Detalle';
      await window.Excel.descargar({ archivo: `${archBase} ${A() ? A().hoyISO() : ''}`.trim(), hojas: [hoja] });
      if (A()) A().toast('Listo: Excel del detalle descargado');
    } catch (e) {
      if (A()) A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function abrir(o) {
    if (!o) return;
    const filas = Array.isArray(o.filas) ? o.filas : [];
    actual = {
      titulo: o.titulo || 'Detalle',
      sub: o.sub || '',
      columnas: o.columnas || null,
      filas,
      mostradas: Math.min(POR_PAGINA, filas.length),
      total: o.total || null,
      abrir: typeof o.abrir === 'function' ? o.abrir : null,
      consultar: typeof o.consultar === 'function' ? o.consultar : null,
      accionExtra: o.accionExtra || null,
      vacio: o.vacio || null,
      agrupar: !!o.agrupar,
      ultGrupo: '',
      excel: o.excel || null
    };
    pintarHoja();
    if (A()) A().abrirHoja('shDetalle');
    const sh = $('shDetalle') && $('shDetalle').querySelector('.sheet');
    if (sh) sh.scrollTop = 0;
  }

  function conectar() {
    const cont = $('detCuerpo');
    if (!cont || cont._detConectado) return;
    cont._detConectado = true;
    cont.addEventListener('click', e => {
      if (!actual) return;
      const mas = e.target.closest('[data-det-mas]');
      if (mas) {
        const desde = actual.mostradas;
        actual.mostradas = Math.min(actual.filas.length, desde + POR_PAGINA);
        const lista = $('detLista');
        if (lista) {
          const puedeAbrir = typeof actual.abrir === 'function';
          const bloque = htmlFilasRango(actual.filas, desde, actual.mostradas, puedeAbrir, actual.agrupar, actual.ultGrupo);
          actual.ultGrupo = bloque.ultGrupo;
          lista.insertAdjacentHTML('beforeend', bloque.html);
          if (window.llenarIconos) window.llenarIconos(lista);
        }
        const quedan = actual.filas.length - actual.mostradas;
        if (quedan <= 0) mas.remove(); else mas.textContent = `Ver más (${quedan} más)`;
        return;
      }
      const b = e.target.closest('[data-det-fila]');
      if (!b) return;
      const idx = Number(b.dataset.detFila);
      const fila = actual.filas[idx];
      if (!fila) return;
      if (typeof fila.abrir === 'function') fila.abrir(fila.raw !== undefined ? fila.raw : fila);
      else if (typeof actual.abrir === 'function') actual.abrir(fila.raw !== undefined ? fila.raw : fila);
    });
    const btnEx = $('detExcel');
    if (btnEx) btnEx.addEventListener('click', () => descargarExcelActual(btnEx));
    const btnExt = $('detExtra');
    if (btnExt) {
      btnExt.addEventListener('click', () => {
        if (actual && actual.accionExtra && typeof actual.accionExtra.alTocar === 'function') actual.accionExtra.alTocar();
      });
    }
    const btnCon = $('detConsultar');
    if (btnCon) {
      btnCon.addEventListener('click', () => {
        if (!actual || typeof actual.consultar !== 'function') return;
        const fn = actual.consultar;
        if (A()) A().cerrarHoja('shDetalle');
        fn();
      });
    }
    if (!document._detGrafConectado) {
      document._detGrafConectado = true;
      document.addEventListener('click', manejarGraf);
      document.addEventListener('change', manejarGraf);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar); else conectar();
  window.addEventListener('app:persona-cambio', () => {
    actual = null;
    grafDefs.clear();
    grafEstado.clear();
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(GRAF_SS_PREF)) sessionStorage.removeItem(k);
      }
    } catch (e) {}
  });

  window.Detalle = Object.freeze({
    abrir,
    rango,
    periodosHtml,
    registro,
    tarjetaHtml,
    barrasHtml,
    grafica,
    PERIODOS: Object.freeze(PERIODOS_RES.map(x => Object.freeze(x)))
  });
})();
