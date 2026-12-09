/* detalle.js — Hoja común «Detalle» y ayudas para los resúmenes tocables (Inventario, Vehículos, Equipos).
   Expone window.Detalle (congelado):
   - abrir({ titulo, sub, columnas, filas, total, abrir, excel }): abre la hoja #shDetalle con lista paginada (de 50 en 50),
     total abajo, botón «Descargar este detalle» (Excel.descargar) y «Cerrar». Tocar una tarjeta abre el registro si hay `abrir`.
   - periodosHtml(actual, attr): chips de período (Este mes, Mes anterior, Semana de la reunión, Últimos 3 meses).
   - rango(clave): calcula el rango usando Informes.periodo(clave) y agrega los textos amigables (`sufijo`, `deSufijo`).
   - registro(): crea un mapa limpio de manejadores por id para los botones del resumen.
   - tarjetaHtml(o): arma una tarjeta de cifra tocable (<button class="card card-cifra clic">).
   - barrasHtml(filas, o): arma barras horizontales donde cada barra es un <button> con aria-label que abre su detalle.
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
    ['tres', 'Últimos 3 meses']
  ];
  const SUFIJOS = {
    mes: { sufijo: 'este mes', deSufijo: 'de este mes' },
    mesAnt: { sufijo: 'el mes anterior', deSufijo: 'del mes anterior' },
    semana: { sufijo: 'en la semana de la reunión', deSufijo: 'de la semana' },
    tres: { sufijo: 'en los últimos 3 meses', deSufijo: 'de los últimos 3 meses' }
  };

  function rango(clave) {
    const k = PERIODOS_RES.some(([c]) => c === clave) ? clave : 'mes';
    const per = window.Informes ? window.Informes.periodo(k) : { clave: k, desde: '', hasta: '', etiqueta: '' };
    const s = SUFIJOS[k] || SUFIJOS.mes;
    return Object.assign({}, per, s);
  }

  function periodosHtml(actual, attr) {
    const k = PERIODOS_RES.some(([c]) => c === actual) ? actual : 'mes';
    const a = attr || 'data-res-per';
    return `<div class="chips sub" role="group" aria-label="Período del resumen">${PERIODOS_RES.map(([c, t]) =>
      `<button type="button" class="chip" ${a}="${c}" aria-pressed="${k === c}">${esH(t)}</button>`).join('')}</div>`;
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
    const det = o.detId ? ` data-det="${esH(o.detId)}"` : '';
    const extraAttr = o.attrs ? ' ' + o.attrs : '';
    const aria = o.aria || `Ver detalle: ${o.titulo}, ${o.valor}`;
    const clase = 'card card-cifra clic' + (o.clase ? ' ' + o.clase : '');
    const metas = Array.isArray(o.metas) ? o.metas.filter(Boolean) : (o.meta ? [o.meta] : []);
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
    const max = Math.max(1, ...lista.map(f => Math.max(0, Number(f.valor) || 0)));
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

  /* ---------- hoja #shDetalle ---------- */
  let actual = null;   // { titulo, sub, columnas, filas, mostradas, total, abrir, excel }

  function htmlTarjetaFila(fila, idx, puedeAbrir) {
    const tono = ['disco', 'org', 'peligro', 'listo', 'pend'].includes(fila.tono) ? ` st-${fila.tono}` : '';
    const metas = [];
    if (fila.quien) metas.push(fila.quien);
    if (fila.fecha) metas.push(fila.fecha);
    if (fila.meta) metas.push(fila.meta);
    const metaTxt = metas.filter(Boolean).join(' · ');
    const pills = [];
    if (fila.estado) pills.push(A() ? A().pill(fila.estado, fila.estadoClase || 's-pend') : `<span class="pill s-pend">${esH(fila.estado)}</span>`);
    if (fila.sede) pills.push(A() ? A().pill(fila.sede, 's-pend') : `<span class="pill s-pend">${esH(fila.sede)}</span>`);
    const extraPills = Array.isArray(fila.etiquetas) ? fila.etiquetas.map(([t, c]) => (A() ? A().pill(t, c || 's-pend') : '')).join('') : '';
    const abrirFila = puedeAbrir && !fila.sinAbrir;
    const cuerpo = `<span class="card-head">
        <span class="card-title">${esH(fila.titulo || '')}</span>
        ${fila.valor ? `<span class="valor det-val">${esH(fila.valor)}</span>` : ''}
      </span>
      ${fila.sub ? `<span class="meta">${esH(fila.sub)}</span>` : ''}
      ${metaTxt ? `<span class="meta">${esH(metaTxt)}</span>` : ''}
      ${pills.length || extraPills ? `<span class="docs">${pills.join('')}${extraPills}</span>` : ''}`;
    if (abrirFila) {
      return `<button type="button" class="card det-card clic${tono}" data-det-fila="${idx}" aria-label="${esH('Abrir: ' + (fila.titulo || 'registro'))}">
        <span class="det-card-in">${cuerpo}</span>
        <span class="det-ir" aria-hidden="true">${ico('flecha')}</span>
      </button>`;
    }
    return `<div class="card det-card${tono}"><div class="det-card-in">${cuerpo}</div></div>`;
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
    }

    if (!actual.filas.length) {
      cont.innerHTML = window.UI ? window.UI.vacio('vacio', 'Sin registros en este detalle', 'Prueba cambiando el período o el filtro de bodega/sede.') : '<p class="meta">Sin registros.</p>';
      return;
    }

    const puedeAbrir = typeof actual.abrir === 'function';
    const vis = actual.filas.slice(0, actual.mostradas);
    const quedan = actual.filas.length - vis.length;
    const tot = actual.total;
    const totHtml = tot
      ? `<div class="det-total" role="status"><span>${esH(typeof tot === 'string' ? 'Total' : (tot.etiqueta || 'Total'))}</span><span class="valor">${esH(typeof tot === 'string' ? tot : (tot.valor || ''))}</span></div>`
      : '';
    cont.innerHTML = `<div class="list det-lista" id="detLista">${vis.map((f, i) => htmlTarjetaFila(f, i, puedeAbrir || typeof f.abrir === 'function')).join('')}</div>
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
          lista.insertAdjacentHTML('beforeend', actual.filas.slice(desde, actual.mostradas).map((f, k) => htmlTarjetaFila(f, desde + k, puedeAbrir || typeof f.abrir === 'function')).join(''));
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
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar); else conectar();
  window.addEventListener('app:persona-cambio', () => { actual = null; });

  window.Detalle = Object.freeze({
    abrir,
    rango,
    periodosHtml,
    registro,
    tarjetaHtml,
    barrasHtml,
    PERIODOS: Object.freeze(PERIODOS_RES.map(x => Object.freeze(x)))
  });
})();
