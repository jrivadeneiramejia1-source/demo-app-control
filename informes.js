/* informes.js — Motor común de informes para la reunión semanal de los miércoles (y períodos mensual, trimestral o fechas).
   Cada módulo arma sus datos y reglas y llama a Informes.abrir({ modulo, titulo, sedes, construir }).
   Expone window.Informes (congelado):
   - periodo(clave, hoy, desde, hasta): calcula { clave, desde, hasta, etiqueta, enCurso, anterior: { desde, hasta } } en hora de Colombia (America/Bogota, UTC-5).
   - abrir({ modulo, titulo, sedes, construir }): abre la hoja #shInforme con período, sede y botones Ver informe / Descargar PDF / Descargar Excel.
   - html(informe, meta): arma las 10 secciones del informe con gráficas SVG accesibles (sin librerías).
   - imprimir(informe, meta): monta el informe en #impresion en formato A4 con colores y llama window.print().
   - excel(informe, meta): descarga el .xlsx con hojas «Resumen», «Alertas y recomendaciones» y detalle (usa Excel.descargar).
   Solo lee datos en memoria: nunca escribe en Firebase. */
(function () {
  'use strict';
  const A = () => window.App;
  const $ = id => document.getElementById(id);
  const esH = v => (A() ? A().esH(v) : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const ico = n => (window.ico ? window.ico(n) : '');

  /* ---------- fechas en hora de Colombia (America/Bogota, UTC-5 todo el año) ---------- */
  const COL_MS = 5 * 3600000;
  const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const dos = n => String(n).padStart(2, '0');

  /** Convierte un Date, timestamp o texto ISO en fecha calendario de Colombia (AAAA-MM-DD).
      Un texto solo-fecha «AAAA-MM-DD» se respeta tal cual (ya es fecha local de Colombia). */
  function fechaCol(v) {
    if (v == null || v === '') return hoyCol();
    if (typeof v === 'string') {
      const s = v.trim();
      const solo = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
      if (solo) return s;
      const t = Date.parse(s);
      if (!Number.isFinite(t)) return '';
      const c = new Date(t - COL_MS);
      return `${c.getUTCFullYear()}-${dos(c.getUTCMonth() + 1)}-${dos(c.getUTCDate())}`;
    }
    const ms = v instanceof Date ? v.getTime() : typeof v === 'number' ? v : NaN;
    if (!Number.isFinite(ms)) return '';
    const c = new Date(ms - COL_MS);
    return `${c.getUTCFullYear()}-${dos(c.getUTCMonth() + 1)}-${dos(c.getUTCDate())}`;
  }
  const hoyCol = () => fechaCol(new Date());

  /** Hora de Colombia legible: «8 de diciembre de 2026, 11:45 p. m.». */
  function fechaHoraCol(v) {
    const ms = v instanceof Date ? v.getTime() : typeof v === 'number' ? v : Date.parse(v || new Date().toISOString());
    if (!Number.isFinite(ms)) return '';
    const c = new Date(ms - COL_MS);
    const h = c.getUTCHours(), min = dos(c.getUTCMinutes());
    return `${c.getUTCDate()} de ${MESES_LARGO[c.getUTCMonth()]} de ${c.getUTCFullYear()}, ${h % 12 || 12}:${min} ${h < 12 ? 'a. m.' : 'p. m.'}`;
  }

  /** Date UTC al mediodía para operar días calendario sin depender de la zona horaria del PC. */
  function utcDe(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  }
  function isoUtc(d) {
    return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}`;
  }
  function sumarDias(iso, n) {
    const d = utcDe(iso); if (!d) return '';
    d.setUTCDate(d.getUTCDate() + n);
    return isoUtc(d);
  }
  function diaSemana(iso) {
    const d = utcDe(iso);
    return d ? d.getUTCDay() : 0;
  }
  function diasEn(desde, hasta) {
    const a = utcDe(desde), b = utcDe(hasta);
    if (!a || !b) return 0;
    return Math.max(1, Math.round((b - a) / 86400000) + 1);
  }
  function finMes(anio, mes0) {
    return isoUtc(new Date(Date.UTC(anio, mes0 + 1, 0)));
  }
  function restarMeses(iso, meses) {
    const d = utcDe(iso); if (!d) return '';
    const y = d.getUTCFullYear(), m = d.getUTCMonth() - meses, dia = d.getUTCDate();
    const base = new Date(Date.UTC(y, m, 1));
    const ult = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
    return isoUtc(new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), Math.min(dia, ult))));
  }
  function etiquetaRango(desde, hasta, enCurso) {
    const a = utcDe(desde), b = utcDe(hasta);
    if (!a || !b) return '';
    const dA = `${DIAS_SEM[a.getUTCDay()]} ${a.getUTCDate()}`, dB = `${DIAS_SEM[b.getUTCDay()]} ${b.getUTCDate()}`;
    const mA = MESES_LARGO[a.getUTCMonth()], mB = MESES_LARGO[b.getUTCMonth()];
    const yA = a.getUTCFullYear(), yB = b.getUTCFullYear();
    let txt;
    if (desde === hasta) txt = `${dA[0].toUpperCase() + dA.slice(1)} de ${mA} de ${yA}`;
    else if (yA === yB && a.getUTCMonth() === b.getUTCMonth()) txt = `Del ${dA} al ${dB} de ${mB} de ${yB}`;
    else if (yA === yB) txt = `Del ${dA} de ${mA} al ${dB} de ${mB} de ${yB}`;
    else txt = `Del ${dA} de ${mA} de ${yA} al ${dB} de ${mB} de ${yB}`;
    return enCurso ? `${txt} (semana en curso, hasta hoy)` : txt;
  }

  const PERIODOS = [
    ['semana', 'Semana de la reunión'],
    ['semanaAnt', 'Semana anterior'],
    ['mes', 'Este mes'],
    ['mesAnt', 'Mes anterior'],
    ['tres', 'Últimos 3 meses'],
    ['fechas', 'Escoger fechas']
  ];

  /** Calcula el período del informe y su período anterior (misma duración, justo antes), en hora de Colombia.
      claves: 'semana' | 'semanaAnt' | 'mes' | 'mesAnt' | 'tres' | 'fechas'. */
  function periodo(clave, hoy, desdeArg, hastaArg) {
    const k = PERIODOS.some(([c]) => c === clave) ? clave : 'semana';
    const hoyIso = fechaCol(hoy) || hoyCol();
    const dow = diaSemana(hoyIso);   // 0=dom .. 3=mié .. 6=sáb
    const dHoy = utcDe(hoyIso);
    const y = dHoy.getUTCFullYear(), m = dHoy.getUTCMonth();
    let desde, hasta, enCurso;

    if (k === 'semana') {
      if (dow === 3) {
        // Hoy es miércoles: del miércoles anterior al martes de ayer (semana cerrada de la reunión).
        desde = sumarDias(hoyIso, -7);
        hasta = sumarDias(hoyIso, -1);
        enCurso = false;
      } else {
        // Otro día: desde el último miércoles hasta hoy.
        const desdeMier = (dow - 3 + 7) % 7;
        desde = sumarDias(hoyIso, -desdeMier);
        hasta = hoyIso;
        enCurso = true;
      }
    } else if (k === 'semanaAnt') {
      // Semana completa miércoles a martes anterior a la «Semana de la reunión».
      const baseMier = dow === 3 ? sumarDias(hoyIso, -7) : sumarDias(hoyIso, -((dow - 3 + 7) % 7));
      desde = sumarDias(baseMier, -7);
      hasta = sumarDias(baseMier, -1);
      enCurso = false;
    } else if (k === 'mes') {
      desde = `${y}-${dos(m + 1)}-01`;
      hasta = hoyIso;
      enCurso = hoyIso < finMes(y, m);
    } else if (k === 'mesAnt') {
      const ant = new Date(Date.UTC(y, m - 1, 1));
      desde = isoUtc(ant);
      hasta = finMes(ant.getUTCFullYear(), ant.getUTCMonth());
      enCurso = false;
    } else if (k === 'tres') {
      desde = restarMeses(hoyIso, 3);
      hasta = hoyIso;
      enCurso = false;
    } else {
      const d1 = fechaCol(desdeArg), d2 = fechaCol(hastaArg);
      const def = periodo('semana', hoyIso);
      desde = /^\d{4}-\d{2}-\d{2}$/.test(d1) ? d1 : def.desde;
      hasta = /^\d{4}-\d{2}-\d{2}$/.test(d2) ? d2 : def.hasta;
      if (desde > hasta) { const tmp = desde; desde = hasta; hasta = tmp; }
      enCurso = false;
    }

    const dur = diasEn(desde, hasta);
    const anterior = { desde: sumarDias(desde, -dur), hasta: sumarDias(desde, -1) };
    const etiqueta = etiquetaRango(desde, hasta, k === 'semana' && enCurso);
    return { clave: k, desde, hasta, etiqueta, enCurso, anterior };
  }

  /* ---------- formato de cifras, semáforo y comparación ---------- */
  const SEM_TXT = { verde: 'Bien', naranja: 'Ojo', rojo: 'Atención' };
  function formatoValor(valor, formato) {
    if (valor == null || !Number.isFinite(Number(valor))) return 'Sin dato';
    const n = Number(valor);
    if (formato === 'dinero') return A() ? A().cop(n) : '$ ' + Math.round(n).toLocaleString('es-CO');
    if (formato === 'km') return `${Math.round(n).toLocaleString('es-CO')} km`;
    if (formato === 'porcentaje') return `${Math.round(n)} %`;
    if (formato === 'galones') return `${n.toLocaleString('es-CO', { maximumFractionDigits: 1 })} gal`;
    if (formato === 'dias') return `${n.toLocaleString('es-CO', { maximumFractionDigits: 1 })} ${Math.abs(n) === 1 ? 'día' : 'días'}`;
    if (formato === 'decimal') return n.toLocaleString('es-CO', { maximumFractionDigits: 1 });
    return Math.round(n).toLocaleString('es-CO');
  }
  function cambioCifra(c) {
    if (c.antes == null || !Number.isFinite(Number(c.antes)) || c.valor == null || !Number.isFinite(Number(c.valor))) {
      return { flecha: '', texto: 'Sin comparación', clase: 'neutro', excel: 'Sin comparación' };
    }
    const v = Number(c.valor), a = Number(c.antes), dif = v - a;
    if (Math.abs(dif) < 0.005) {
      return { flecha: '=', texto: `Sin cambio (antes ${formatoValor(a, c.formato)})`, clase: 'neutro', excel: `= 0 (antes ${formatoValor(a, c.formato)})` };
    }
    const sube = dif > 0, absFmt = formatoValor(Math.abs(dif), c.formato);
    const flecha = sube ? '▲' : '▼', signo = sube ? '+' : '-';
    const bueno = c.subirEsMalo ? !sube : sube;
    return {
      flecha,
      texto: `${signo}${absFmt} frente al anterior (${formatoValor(a, c.formato)})`,
      clase: bueno ? 'bien' : 'mal',
      excel: `${flecha} ${signo}${absFmt}`
    };
  }
  function tituloDeInforme(meta) {
    const k = meta && meta.periodo ? meta.periodo.clave : 'semana';
    const freq = k === 'semana' || k === 'semanaAnt' ? 'semanal' : k === 'mes' || k === 'mesAnt' ? 'mensual' : k === 'tres' ? 'trimestral' : '';
    const base = meta && meta.tituloCompleto ? meta.tituloCompleto : `Informe${freq ? ' ' + freq : ''} de ${(meta && meta.titulo) || 'Área'}`;
    if (meta && meta.sinSede) return base;
    const lbl = (meta && meta.sedeLabel) || 'Sede';
    const plTodas = lbl === 'Bodega' ? 'Todas las bodegas' : 'Todas las sedes';
    const sede = meta && meta.sede ? (meta.sede === 'Todas' ? plTodas : `${lbl} ${meta.sede}`) : '';
    return sede ? `${base} · ${sede}` : base;
  }

  /* ---------- gráficas SVG de barras horizontales (sin librerías, accesibles y listas para imprimir) ---------- */
  function svgBarras(g) {
    const datos = Array.isArray(g.datos) ? g.datos : [];
    const fmt = n => formatoValor(n, g.formato || 'entero');
    if (!datos.length) return `<p class="meta">Sin datos para esta gráfica en el período.</p>`;
    const max = Math.max(1, ...datos.map(d => Math.max(0, Number(d.n) || 0)));
    const filaH = 30, padTop = 8, padBot = 8, lblW = 132, valW = 86, barW = 290, W = lblW + barW + valW + 12;
    const H = padTop + datos.length * filaH + padBot;
    const aria = `${g.titulo}: ${datos.map(d => `${d.t} ${fmt(d.n)}`).join(', ')}`;
    const barras = datos.map((d, i) => {
      const v = Math.max(0, Number(d.n) || 0);
      const y = padTop + i * filaH;
      const w = v > 0 ? Math.max(4, Math.round((v / max) * barW)) : 0;
      const tono = ['verde', 'naranja', 'rojo', 'azul'].includes(d.tono) ? ` inf-bar-${d.tono}` : '';
      const lbl = String(d.t || '').length > 19 ? String(d.t).slice(0, 18) + '…' : String(d.t || '');
      return `<g class="inf-svg-fila">
        <text class="inf-svg-lbl" x="${lblW - 8}" y="${y + 18}" text-anchor="end">${esH(lbl)}</text>
        <rect class="inf-svg-track" x="${lblW}" y="${y + 5}" width="${barW}" height="18" rx="6" />
        ${w ? `<rect class="inf-svg-bar${tono}" x="${lblW}" y="${y + 5}" width="${w}" height="18" rx="6" />` : ''}
        <text class="inf-svg-val" x="${lblW + barW + 8}" y="${y + 18}">${esH(fmt(v))}</text>
      </g>`;
    }).join('');
    const tablaAlt = `<details class="inf-graf-alt"><summary>Ver datos en tabla</summary><table class="inf-tabla inf-tabla-mini"><thead><tr><th>Concepto</th><th class="num">Valor</th></tr></thead><tbody>${datos.map(d => `<tr><td>${esH(d.t)}</td><td class="num">${esH(fmt(d.n))}</td></tr>`).join('')}</tbody></table></details>`;
    return `<figure class="inf-graf">
      <figcaption class="inf-graf-t">${esH(g.titulo)}</figcaption>
      <svg class="inf-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esH(aria)}" focusable="false">
        <title>${esH(g.titulo)}</title>
        <desc>${esH(aria)}</desc>
        ${barras}
      </svg>
      ${tablaAlt}
    </figure>`;
  }

  /* ---------- 10 partes del informe (HTML para pantalla e impresión A4) ---------- */
  const MAX_ANEXO_PDF = 40;
  let seqHtml = 0;
  function htmlCifras(cifras) {
    return `<div class="inf-cifras">${cifras.map(c => {
      const sem = ['verde', 'naranja', 'rojo'].includes(c.semaforo) ? c.semaforo : 'verde';
      const cam = cambioCifra(c);
      return `<article class="inf-cifra sem-${sem}" data-cifra="${esH(c.k || '')}">
        <div class="inf-cifra-cab">
          <span class="inf-cifra-t">${esH(c.t)}</span>
          <span class="inf-sem sem-${sem}"><i aria-hidden="true"></i>${esH(SEM_TXT[sem])}</span>
        </div>
        <div class="inf-cifra-v num">${esH(formatoValor(c.valor, c.formato))}</div>
        <div class="inf-cifra-c cam-${cam.clase}">${cam.flecha ? `<span class="inf-flecha" aria-hidden="true">${esH(cam.flecha)}</span> ` : ''}${esH(cam.texto)}</div>
        ${c.detalle ? `<div class="inf-cifra-d">${esH(c.detalle)}</div>` : ''}
      </article>`;
    }).join('')}</div>`;
  }
  function htmlAlertasLista(alertas) {
    return alertas.length ? `<ul class="inf-alertas">${alertas.map(a => {
      const nv = a.nivel === 'rojo' ? 'rojo' : 'naranja';
      return `<li class="inf-alerta nv-${nv}"><span class="inf-alerta-etq">${ico('aviso')}${nv === 'rojo' ? 'Urgente' : 'Atención'}</span><span>${esH(a.txt)}</span></li>`;
    }).join('')}</ul>` : `<div class="inf-ok">${ico('checkCirculo')}<span>Sin alertas pendientes en este período.</span></div>`;
  }
  function htmlRecsLista(recs) {
    return recs.length ? `<ol class="inf-recs">${recs.map(r => `<li><b>${esH(r.txt)}</b>${r.porque ? `<span class="inf-rec-por">Por qué: ${esH(r.porque)}</span>` : ''}</li>`).join('')}</ol>` : '<p class="meta">No hay acciones pendientes sugeridas por las reglas automáticas en este período.</p>';
  }
  function htmlAcuerdos() {
    return `<div class="inf-acuerdos">
      <h4>Acuerdos de la reunión</h4>
      <div class="tabla-scroll"><table class="inf-tabla inf-acuerdos-tabla">
        <thead><tr><th>Acuerdo / compromiso</th><th class="col-resp">Responsable</th><th class="col-fec">Fecha</th></tr></thead>
        <tbody>${Array.from({ length: 5 }, () => '<tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr>').join('')}</tbody>
      </table></div>
    </div>`;
  }
  function htmlGeneral(inf, m, idP, per, quien, genEn, tit) {
    const areas = Array.isArray(inf.areas) ? inf.areas : [];
    const cab = `<header class="inf-cab">
      <div class="inf-cab-izq">
        <img class="inf-logo" src="iconos/logo-empresa.png?v=6" alt="Geocol Consultores S.A." width="110" height="100">
        <div class="inf-cab-t">
          <h2 class="inf-titulo">${esH(tit)}</h2>
          <p class="inf-periodo">${esH(per.etiqueta)}</p>
          <p class="inf-meta">Preparado por: <b>${esH(quien)}</b> · Generado el ${esH(genEn)}</p>
        </div>
      </div>
      <span class="pill s-pend inf-demo">Datos de ejemplo</span>
    </header>`;
    const frases = Array.isArray(inf.resumen) ? inf.resumen.filter(Boolean) : [];
    const resGen = frases.length ? `<section class="inf-sec inf-resumen" aria-labelledby="${idP}res">
      <h3 id="${idP}res">Resumen general</h3>
      <ul class="inf-res-lista">${frases.map(f => `<li>${esH(f)}</li>`).join('')}</ul>
    </section>` : '';
    const idxItems = areas.map((ar, k) => {
      const aInf = ar.informe || {};
      const nAl = (aInf.alertas || []).length, nUrg = (aInf.alertas || []).filter(x => x.nivel === 'rojo').length;
      const nRec = (aInf.recomendaciones || []).length;
      const sem = nUrg ? 'rojo' : nAl ? 'naranja' : 'verde';
      const nota = nUrg ? `${nUrg} ${nUrg === 1 ? 'alerta urgente' : 'alertas urgentes'}` : nAl ? `${nAl} ${nAl === 1 ? 'alerta' : 'alertas'}` : 'Sin alertas';
      return `<li><a class="inf-indice-link" href="#${idP}a${k}"><span class="inf-indice-n">${k + 1}. ${esH(ar.titulo)}</span><span class="inf-indice-d">${esH(nota)} · ${nRec} ${nRec === 1 ? 'recomendación' : 'recomendaciones'}</span><span class="inf-sem sem-${sem}"><i aria-hidden="true"></i>${esH(SEM_TXT[sem])}</span></a></li>`;
    }).join('') + `<li><a class="inf-indice-link" href="#${idP}temas"><span class="inf-indice-n">${areas.length + 1}. Temas y acuerdos de la reunión</span><span class="inf-indice-d">${(inf.temas || []).length} temas para decidir</span></a></li>`;
    const portada = `<div class="inf-portada">${cab}${resGen}<nav class="inf-sec inf-indice" aria-labelledby="${idP}idx"><h3 id="${idP}idx">Índice</h3><ol class="inf-indice-lista">${idxItems}</ol></nav></div>`;

    const secAreas = areas.map((ar, k) => {
      const aInf = ar.informe || {};
      const aRes = Array.isArray(aInf.resumen) ? aInf.resumen.filter(Boolean) : [];
      const aCif = Array.isArray(aInf.cifras) ? aInf.cifras : [];
      const aAl = Array.isArray(aInf.alertas) ? aInf.alertas.slice(0, 3) : [];
      const aRec = Array.isArray(aInf.recomendaciones) ? aInf.recomendaciones : [];
      const alcance = ar.sedeAplica === false ? 'Todas las sedes (módulo general)' : (m.sede && m.sede !== 'Todas' ? `${ar.sedeLabel || 'Sede'} ${m.sede}` : 'Todas las sedes');
      return `<section class="inf-area inf-area-salto" id="${idP}a${k}" data-area="${esH(ar.k || '')}" aria-labelledby="${idP}at${k}">
        <header class="inf-area-cab"><h3 id="${idP}at${k}">${k + 1}. ${esH(ar.titulo)}</h3><span class="meta">${esH(alcance)} · ${esH(per.etiqueta)}</span></header>
        ${aRes.length ? `<div class="inf-sec inf-resumen"><ul class="inf-res-lista">${aRes.slice(0, 4).map(f => `<li>${esH(f)}</li>`).join('')}</ul></div>` : ''}
        <div class="inf-sec"><h4>Cifras clave</h4>${htmlCifras(aCif)}</div>
        <div class="inf-sec"><h4>Alertas principales${aInf.alertas && aInf.alertas.length > 3 ? ` (3 de ${aInf.alertas.length})` : ''}</h4>${htmlAlertasLista(aAl)}</div>
        <div class="inf-sec"><h4>Recomendaciones</h4>${htmlRecsLista(aRec)}</div>
      </section>`;
    }).join('');

    const temas = Array.isArray(inf.temas) ? inf.temas.filter(Boolean) : [];
    const secFin = `<section class="inf-area inf-area-salto inf-reunion" id="${idP}temas" aria-labelledby="${idP}tfin">
      <header class="inf-area-cab"><h3 id="${idP}tfin">${areas.length + 1}. Temas y acuerdos de la reunión</h3><span class="meta">${esH(per.etiqueta)}</span></header>
      <div class="inf-sec">${temas.length ? `<div class="inf-temas"><h4>Temas para la reunión</h4><ol>${temas.map(t => `<li>${esH(t)}</li>`).join('')}</ol></div>` : '<p class="meta">Sin temas urgentes para decidir en esta reunión.</p>'}${htmlAcuerdos()}</div>
    </section>`;
    const pie = `<footer class="inf-pie">Generado con Control · datos de ejemplo · ${esH(genEn)}</footer>`;
    return `<article class="inf-doc inf-doc-general">${portada}${secAreas}${secFin}${pie}</article>`;
  }

  function html(informe, meta) {
    const inf = informe || {};
    const m = meta || {};
    const idP = 'inf-' + (++seqHtml) + '-';
    const per = m.periodo || periodo('semana');
    const p = m.persona || (A() && A().S && A().S.persona) || { nombre: 'Sin nombre', cargo: '' };
    const quien = p.cargo && p.cargo !== p.rolTxt ? `${p.nombre} (${p.cargo})` : `${p.nombre}${p.rolTxt ? ' (' + p.rolTxt + ')' : ''}`;
    const genEn = fechaHoraCol(m.generadoEn || new Date());
    const tit = tituloDeInforme(m);
    if (Array.isArray(inf.areas)) return htmlGeneral(inf, m, idP, per, quien, genEn, tit);

    // 1. Encabezado
    const s1 = `<header class="inf-cab">
      <div class="inf-cab-izq">
        <img class="inf-logo" src="iconos/logo-empresa.png?v=6" alt="Geocol Consultores S.A." width="110" height="100">
        <div class="inf-cab-t">
          <h2 class="inf-titulo">${esH(tit)}</h2>
          <p class="inf-periodo">${esH(per.etiqueta)}</p>
          <p class="inf-meta">Preparado por: <b>${esH(quien)}</b> · Generado el ${esH(genEn)}</p>
        </div>
      </div>
      <span class="pill s-pend inf-demo">Datos de ejemplo</span>
    </header>`;

    // 2. Resumen ejecutivo (3 a 5 frases)
    const frases = Array.isArray(inf.resumen) ? inf.resumen.filter(Boolean) : [];
    const s2 = `<section class="inf-sec inf-resumen" aria-labelledby="${idP}s2">
      <h3 id="${idP}s2">Resumen ejecutivo</h3>
      ${frases.length ? `<ul class="inf-res-lista">${frases.map(f => `<li>${esH(f)}</li>`).join('')}</ul>` : '<p class="meta">Sin novedades destacadas en este período.</p>'}
    </section>`;

    // 3. Cifras clave (4 a 8 tarjetas con flecha y semáforo)
    const cifras = Array.isArray(inf.cifras) ? inf.cifras : [];
    const s3 = `<section class="inf-sec" aria-labelledby="${idP}s3">
      <h3 id="${idP}s3">Cifras clave</h3>
      ${htmlCifras(cifras)}
    </section>`;

    // 4. Gráficas SVG
    const grafs = Array.isArray(inf.graficas) ? inf.graficas : [];
    const s4 = grafs.length ? `<section class="inf-sec" aria-labelledby="${idP}s4">
      <h3 id="${idP}s4">Gráficas del período</h3>
      <div class="inf-graficas">${grafs.map(svgBarras).join('')}</div>
    </section>` : '';

    // 5. Lo que se hizo
    const hecho = Array.isArray(inf.hecho) ? inf.hecho.filter(Boolean) : [];
    const s5 = `<section class="inf-sec" aria-labelledby="${idP}s5">
      <h3 id="${idP}s5">Lo que se hizo</h3>
      ${hecho.length ? `<ul class="inf-lista">${hecho.map(x => `<li>${esH(x)}</li>`).join('')}</ul>` : '<p class="meta">No se registraron movimientos en este período.</p>'}
    </section>`;

    // 6. Pendiente y alertas
    const alertas = Array.isArray(inf.alertas) ? inf.alertas : [];
    const s6 = `<section class="inf-sec" aria-labelledby="${idP}s6">
      <h3 id="${idP}s6">Pendiente y alertas</h3>
      ${htmlAlertasLista(alertas)}
    </section>`;

    // 7. Recomendaciones automáticas
    const recs = Array.isArray(inf.recomendaciones) ? inf.recomendaciones : [];
    const s7 = `<section class="inf-sec" aria-labelledby="${idP}s7">
      <h3 id="${idP}s7">Recomendaciones</h3>
      ${htmlRecsLista(recs)}
    </section>`;

    // 8. Para la reunión (temas + cuadro Acuerdos de la reunión)
    const temas = Array.isArray(inf.temas) ? inf.temas.filter(Boolean) : [];
    const s8 = `<section class="inf-sec inf-reunion" aria-labelledby="${idP}s8">
      <h3 id="${idP}s8">Para la reunión</h3>
      ${temas.length ? `<div class="inf-temas"><h4>Temas para decidir</h4><ol>${temas.map(t => `<li>${esH(t)}</li>`).join('')}</ol></div>` : '<p class="meta">Sin temas urgentes para decidir en esta reunión.</p>'}
      ${htmlAcuerdos()}
    </section>`;

    // 9. Anexo (máximo 40 filas en HTML/PDF; Excel lleva todo)
    const an = inf.anexo && Array.isArray(inf.anexo.columnas) ? inf.anexo : null;
    const filasAn = an && Array.isArray(an.filas) ? an.filas : [];
    const cortado = filasAn.length > MAX_ANEXO_PDF;
    const filasVer = filasAn.slice(0, MAX_ANEXO_PDF);
    const s9 = an ? `<section class="inf-sec inf-anexo" aria-labelledby="${idP}s9">
      <h3 id="${idP}s9">Anexo: ${esH(an.titulo || 'Detalle del período')}</h3>
      ${filasVer.length ? `<div class="tabla-scroll"><table class="inf-tabla">
        <thead><tr>${an.columnas.map(c => `<th>${esH(c)}</th>`).join('')}</tr></thead>
        <tbody>${filasVer.map(f => `<tr>${f.map(v => `<td>${esH(v == null ? '' : v)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>` : '<p class="meta">Sin registros en este período.</p>'}
      ${cortado ? `<p class="meta inf-nota-corte">Se muestran las primeras ${MAX_ANEXO_PDF} de ${filasAn.length} filas. El archivo Excel incluye el detalle completo.</p>` : ''}
    </section>` : '';

    // 10. Pie
    const s10 = `<footer class="inf-pie">Generado con Control · datos de ejemplo · ${esH(genEn)}</footer>`;

    return `<article class="inf-doc${m.saltoPagina ? ' inf-area-salto' : ''}">${s1}${s2}${s3}${s4}${s5}${s6}${s7}${s8}${s9}${s10}</article>`;
  }

  /* ---------- impresión A4 (PDF) ---------- */
  function imprimir(informe, meta) {
    const previo = $('impresion'); if (previo) previo.remove();
    const cont = document.createElement('div');
    cont.id = 'impresion';
    cont.className = 'inf-impresion';
    cont.innerHTML = html(informe, meta);
    if (window.llenarIconos) window.llenarIconos(cont);
    document.body.appendChild(cont);
    document.body.classList.add('imprimiendo', 'imprimiendo-informe');
    const fin = () => {
      document.body.classList.remove('imprimiendo', 'imprimiendo-informe');
      cont.remove();
      window.removeEventListener('afterprint', fin);
    };
    window.addEventListener('afterprint', fin);
    try { window.print(); } catch (e) {}
    setTimeout(fin, 60000);
    return cont;
  }

  /* ---------- Excel ---------- */
  const RESALTAR_SEM = [
    { texto: 'Bien', fondo: 'FFD8EFE1', letra: 'FF136A42' },
    { texto: 'Ojo', fondo: 'FFFBEBD0', letra: 'FF8F5200' },
    { texto: 'Atención', fondo: 'FFFBE4E1', letra: 'FFB0281F' }
  ];
  const RESALTAR_TIPO = [
    { texto: 'Alerta urgente', fondo: 'FFFBE4E1', letra: 'FFB0281F' },
    { texto: 'Alerta', fondo: 'FFFBEBD0', letra: 'FF8F5200' },
    { texto: 'Recomendación', fondo: 'FFDCEBF2', letra: 'FF084A63' }
  ];
  function nombreHojaUnico(usados, base, pref) {
    const limpio = String(base || 'Detalle').replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim() || 'Detalle';
    let cand = limpio.slice(0, 31);
    if (usados.has(cand.toLowerCase()) && pref) cand = `${pref} ${limpio}`.slice(0, 31);
    let i = 2;
    while (usados.has(cand.toLowerCase())) {
      const suf = ' ' + i++;
      cand = cand.slice(0, 31 - suf.length) + suf;
    }
    usados.add(cand.toLowerCase());
    return cand;
  }
  async function excel(informe, meta) {
    const inf = informe || {};
    const m = meta || {};
    const per = m.periodo || periodo('semana');
    const p = m.persona || (A() && A().S && A().S.persona) || { nombre: '' };
    const tit = tituloDeInforme(m);
    const sub = `${per.etiqueta} · Preparado por ${p.nombre}${p.cargo ? ' (' + p.cargo + ')' : ''} · Generado el ${fechaHoraCol(m.generadoEn || new Date())} · Datos de ejemplo.`;

    if (Array.isArray(inf.areas)) {
      const usados = new Set();
      const filasGen = [], filasAl = [];
      inf.areas.forEach(ar => {
        const aInf = ar.informe || {};
        (aInf.cifras || []).forEach(c => {
          const sem = ['verde', 'naranja', 'rojo'].includes(c.semaforo) ? c.semaforo : 'verde';
          const cam = cambioCifra(c);
          filasGen.push([ar.titulo, c.t, formatoValor(c.valor, c.formato), c.antes != null ? formatoValor(c.antes, c.formato) : 'Sin comparación', cam.excel, SEM_TXT[sem], c.detalle || '']);
        });
        (aInf.alertas || []).forEach(a => filasAl.push([ar.titulo, a.nivel === 'rojo' ? 'Alerta urgente' : 'Alerta', a.txt, '']));
        (aInf.recomendaciones || []).forEach(r => filasAl.push([ar.titulo, 'Recomendación', r.txt, r.porque || '']));
      });
      (inf.temas || []).forEach(t => filasAl.push(['Reunión', 'Tema para la reunión', t, '']));
      if (!filasGen.length) filasGen.push(['General', 'Sin cifras en este período', '', '', '', '', '']);
      if (!filasAl.length) filasAl.push(['General', 'Sin alertas', 'No hubo alertas ni recomendaciones pendientes en este período.', '']);
      const hojas = [
        {
          nombre: nombreHojaUnico(usados, 'Resumen general'),
          titulo: tit,
          subtitulo: `${sub}${Array.isArray(inf.resumen) && inf.resumen.length ? ' ' + inf.resumen.join(' ') : ''}`,
          columnas: [
            { t: 'Área', ancho: 16 }, { t: 'Indicador', ancho: 32 }, { t: 'Valor', ancho: 18 },
            { t: 'Período anterior', ancho: 18 }, { t: 'Cambio', ancho: 22 },
            { t: 'Semáforo', ancho: 14, resaltar: RESALTAR_SEM }, { t: 'Detalle', ancho: 40 }
          ],
          filas: filasGen
        },
        {
          nombre: nombreHojaUnico(usados, 'Alertas y recomendaciones'),
          titulo: `Alertas y recomendaciones · ${tit}`,
          subtitulo: sub,
          columnas: [
            { t: 'Área', ancho: 16 },
            { t: 'Tipo', ancho: 22, resaltar: RESALTAR_TIPO },
            { t: 'Descripción', ancho: 56 },
            { t: 'Por qué / nota', ancho: 48 }
          ],
          filas: filasAl
        }
      ];
      inf.areas.forEach(ar => {
        const aInf = ar.informe || {}, pref = String(ar.titulo || '').slice(0, 3);
        const dets = Array.isArray(aInf.hojasExcel) && aInf.hojasExcel.length ? aInf.hojasExcel
          : (aInf.anexo && Array.isArray(aInf.anexo.columnas) ? [{ nombre: aInf.anexo.titulo || ar.titulo, titulo: aInf.anexo.titulo || ar.titulo, subtitulo: sub, columnas: aInf.anexo.columnas.map(t => ({ t })), filas: aInf.anexo.filas || [] }] : []);
        dets.forEach(h => {
          if (h) hojas.push(Object.assign({}, h, { nombre: nombreHojaUnico(usados, h.nombre, pref) }));
        });
      });
      const archivo = `Informe General ${per.desde} a ${per.hasta}`;
      return window.Excel.descargar({ archivo, hojas });
    }

    const cifras = Array.isArray(inf.cifras) ? inf.cifras : [];
    const hojaResumen = {
      nombre: 'Resumen',
      titulo: tit,
      subtitulo: `${sub}${Array.isArray(inf.resumen) && inf.resumen.length ? ' ' + inf.resumen.join(' ') : ''}`,
      columnas: [
        { t: 'Indicador', ancho: 32 },
        { t: 'Valor', ancho: 18 },
        { t: 'Período anterior', ancho: 18 },
        { t: 'Cambio', ancho: 22 },
        { t: 'Semáforo', ancho: 14, resaltar: RESALTAR_SEM },
        { t: 'Detalle', ancho: 40 }
      ],
      filas: cifras.length ? cifras.map(c => {
        const sem = ['verde', 'naranja', 'rojo'].includes(c.semaforo) ? c.semaforo : 'verde';
        const cam = cambioCifra(c);
        return [c.t, formatoValor(c.valor, c.formato), c.antes != null ? formatoValor(c.antes, c.formato) : 'Sin comparación', cam.excel, SEM_TXT[sem], c.detalle || ''];
      }) : [['Sin cifras en este período', '', '', '', '', '']]
    };

    const filasAl = [];
    (inf.alertas || []).forEach(a => filasAl.push([a.nivel === 'rojo' ? 'Alerta urgente' : 'Alerta', a.txt, '']));
    (inf.recomendaciones || []).forEach(r => filasAl.push(['Recomendación', r.txt, r.porque || '']));
    (inf.temas || []).forEach(t => filasAl.push(['Tema para la reunión', t, '']));
    if (!filasAl.length) filasAl.push(['Sin alertas', 'No hubo alertas ni recomendaciones pendientes en este período.', '']);
    const hojaAlertas = {
      nombre: 'Alertas y recomendaciones',
      titulo: `Alertas y recomendaciones · ${m.titulo || ''}`,
      subtitulo: sub,
      columnas: [
        { t: 'Tipo', ancho: 22, resaltar: RESALTAR_TIPO },
        { t: 'Descripción', ancho: 56 },
        { t: 'Por qué / nota', ancho: 48 }
      ],
      filas: filasAl
    };

    const usados = new Set(['resumen', 'alertas y recomendaciones']);
    const hojas = [hojaResumen, hojaAlertas];
    if (Array.isArray(inf.hojasExcel) && inf.hojasExcel.length) {
      inf.hojasExcel.forEach(h => { if (h) hojas.push(Object.assign({}, h, { nombre: nombreHojaUnico(usados, h.nombre) })); });
    } else if (inf.anexo && Array.isArray(inf.anexo.columnas)) {
      hojas.push({
        nombre: nombreHojaUnico(usados, inf.anexo.titulo || 'Detalle'),
        titulo: inf.anexo.titulo || 'Detalle',
        subtitulo: sub,
        columnas: inf.anexo.columnas.map(t => ({ t })),
        filas: inf.anexo.filas || []
      });
    }

    const archivo = `Informe ${m.titulo || m.modulo || 'Control'} ${per.desde} a ${per.hasta}`;
    return window.Excel.descargar({ archivo, hojas });
  }

  /* ---------- ventana «Informe» (#shInforme) ---------- */
  let estado = null;   // { cfg, clave, desde, hasta, sede, vista: 'config'|'ver', informe, meta }

  function sedesValidas(cfg) {
    if (cfg.sinSede) return [];
    if (Array.isArray(cfg.sedes) && cfg.sedes.length) return cfg.sedes.slice();
    if (typeof cfg.sedes === 'string' && cfg.sedes) return [cfg.sedes];
    return ['Todas'];
  }
  function periodoActual() {
    return periodo(estado.clave, hoyCol(), estado.desde, estado.hasta);
  }
  function construirActual() {
    const per = periodoActual();
    const meta = {
      modulo: estado.cfg.modulo || '',
      titulo: estado.cfg.titulo || 'Área',
      tituloCompleto: estado.cfg.tituloCompleto || '',
      sinSede: !!estado.cfg.sinSede,
      sedeLabel: estado.cfg.sedeLabel || 'Sede',
      sede: estado.sede,
      periodo: per,
      persona: A() && A().S ? A().S.persona : null,
      generadoEn: new Date().toISOString()
    };
    const inf = estado.cfg.construir({ periodo: per, sede: estado.sede });
    estado.informe = inf;
    estado.meta = meta;
    return { inf, meta };
  }
  function pintarVentana() {
    const bd = $('shInforme'), cont = $('infCuerpo'), sh = bd && bd.querySelector('.sheet');
    if (!bd || !cont || !estado) return;
    const per = periodoActual(), sedes = sedesValidas(estado.cfg), variasSedes = sedes.length > 1;
    const lblSede = estado.cfg.sedeLabel || 'Sede';
    const plTodas = lblSede === 'Bodega' ? 'Todas las bodegas' : 'Todas las sedes';
    $('shInformeT').textContent = estado.vista === 'ver' ? 'Vista previa del informe' : `Informe: ${estado.cfg.titulo}`;
    $('shInformeSub').textContent = estado.vista === 'ver' ? '' : 'Escoge el período' + (variasSedes ? ` y la ${lblSede.toLowerCase()}` : '') + ' para ver el informe, guardarlo en PDF o bajarlo en Excel.';
    $('shInformeSub').hidden = estado.vista === 'ver';
    bd.classList.toggle('con-vista', estado.vista === 'ver');
    if (sh) sh.classList.toggle('sheet-informe', estado.vista === 'ver');

    if (estado.vista === 'config') {
      const chipsPer = `<div class="chips sub" role="group" aria-label="Período del informe">${PERIODOS.map(([k, t]) =>
        `<button type="button" class="chip" data-inf-per="${k}" aria-pressed="${estado.clave === k}">${esH(t)}</button>`).join('')}</div>`;
      const fechas = estado.clave === 'fechas'
        ? `<div class="inf-fechas"><div class="field"><label for="infDesde">Desde</label><input id="infDesde" type="date" value="${esH(estado.desde)}"></div><div class="field"><label for="infHasta">Hasta</label><input id="infHasta" type="date" value="${esH(estado.hasta)}"></div></div>`
        : '';
      const bloqueSede = estado.cfg.sinSede
        ? ''
        : variasSedes
          ? `<div class="section-label">${esH(lblSede)}</div><div class="chips sub" role="group" aria-label="${esH(lblSede)} del informe">${sedes.map(s =>
              `<button type="button" class="chip" data-inf-sede="${esH(s)}" aria-pressed="${estado.sede === s}">${esH(s === 'Todas' ? plTodas : s)}</button>`).join('')}</div>`
          : `<div class="solo-sede">${A().pill(`Solo tu ${lblSede.toLowerCase()}: ` + estado.sede, 's-disco')}</div>`;
      cont.innerHTML = `<div class="section-label">Período</div>${chipsPer}${fechas}
        <p class="meta inf-rango-prev" role="status">${esH(per.etiqueta)}</p>
        ${bloqueSede}
        <div class="inf-acciones">
          <button type="button" class="btn primary" data-inf="ver">${ico('ojo')}Ver informe</button>
          <button type="button" class="btn" data-inf="pdf">${ico('pdf')}Descargar PDF</button>
          <button type="button" class="btn" data-inf="excel">${ico('excel')}Descargar Excel</button>
        </div>
        <p class="meta inf-nota-tel">En el teléfono: Compartir o Imprimir → Guardar como PDF.</p>`;
    } else {
      cont.innerHTML = `<div class="inf-barra">
          <button type="button" class="btn small ghost" data-inf="volver">${ico('atras')}Cambiar período</button>
          <div class="row">
            <button type="button" class="btn small" data-inf="pdf">${ico('pdf')}Descargar PDF</button>
            <button type="button" class="btn small" data-inf="excel">${ico('excel')}Descargar Excel</button>
          </div>
        </div>
        <p class="meta inf-nota-tel inf-nota-vista">En el teléfono: Compartir o Imprimir → Guardar como PDF.</p>
        ${html(estado.informe, estado.meta)}`;
    }
    if (window.llenarIconos) window.llenarIconos(cont);
    if (sh) sh.scrollTop = 0;
  }

  function abrir(cfg) {
    if (!cfg || typeof cfg.construir !== 'function') return;
    const def = periodo('semana'), sedes = sedesValidas(cfg);
    const sedeDef = cfg.sedeDefecto && sedes.includes(cfg.sedeDefecto) ? cfg.sedeDefecto : (sedes[0] || 'Todas');
    estado = {
      cfg,
      clave: 'semana',
      desde: def.desde,
      hasta: def.hasta,
      sede: sedeDef,
      vista: 'config',
      informe: null,
      meta: null
    };
    pintarVentana();
    A().abrirHoja('shInforme');
  }

  /* ---------- eventos de la ventana #shInforme ---------- */
  function conectar() {
    const cont = $('infCuerpo'); if (!cont || cont._infConectado) return;
    cont._infConectado = true;
    cont.addEventListener('click', async e => {
      if (!estado) return;
      const bp = e.target.closest('[data-inf-per]');
      if (bp) {
        estado.clave = bp.dataset.infPer;
        if (estado.clave === 'fechas' && (!estado.desde || !estado.hasta)) {
          const def = periodo('semana'); estado.desde = def.desde; estado.hasta = def.hasta;
        }
        pintarVentana(); return;
      }
      const bs = e.target.closest('[data-inf-sede]');
      if (bs) { estado.sede = bs.dataset.infSede; pintarVentana(); return; }
      const ba = e.target.closest('[data-inf]');
      if (!ba) return;
      const acc = ba.dataset.inf;
      if (acc === 'volver') { estado.vista = 'config'; pintarVentana(); return; }
      if (acc === 'ver') { construirActual(); estado.vista = 'ver'; pintarVentana(); return; }
      if (acc === 'pdf') {
        const { inf, meta } = estado.vista === 'ver' && estado.informe ? { inf: estado.informe, meta: estado.meta } : construirActual();
        imprimir(inf, meta); return;
      }
      if (acc === 'excel') {
        ba.disabled = true;
        try {
          const { inf, meta } = estado.vista === 'ver' && estado.informe ? { inf: estado.informe, meta: estado.meta } : construirActual();
          await excel(inf, meta);
          A().toast('Listo: Excel del informe descargado');
        } catch (er) {
          A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.');
        } finally { ba.disabled = false; }
      }
    });
    cont.addEventListener('change', e => {
      if (!estado) return;
      if (e.target.id === 'infDesde') { estado.desde = e.target.value; pintarVentana(); }
      if (e.target.id === 'infHasta') { estado.hasta = e.target.value; pintarVentana(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar); else conectar();
  window.addEventListener('app:persona-cambio', () => { estado = null; });

  window.Informes = Object.freeze({
    periodo, abrir, html, imprimir, excel,
    fechaCol, hoyCol, fechaHoraCol, diasEn, formatoValor,
    PERIODOS: Object.freeze(PERIODOS.map(x => Object.freeze(x)))
  });
})();
