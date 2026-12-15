/* informes.js — Motor común de informes para la reunión semanal de los miércoles (y períodos mensual, trimestral o fechas).
   Cada módulo arma sus datos y reglas y llama a Informes.abrir({ modulo, titulo, sedes, construir, areasOpciones, incluirOpciones }).
   Expone window.Informes (congelado):
   - periodo(clave, hoy, desde, hasta): calcula { clave, desde, hasta, etiqueta, enCurso, anterior: { desde, hasta } } en hora de Colombia (America/Bogota, UTC-5).
   - abrir(cfg): abre la hoja #shInforme con período, sede, áreas/qué incluir, partes y botones Ver informe / Descargar PDF / Descargar Excel.
   - html(informe, meta): arma las secciones del informe con explicaciones, gráficas SVG con lectura y glosario corto.
   - imprimir(informe, meta): monta el informe en #impresion en formato A4 con colores y llama window.print().
   - excel(informe, meta): descarga el .xlsx con hojas filtradas por las partes elegidas y columna «Qué significa» (usa Excel.descargar).
   Solo lee datos en memoria: nunca escribe en Firebase. */
(function () {
  'use strict';
  const A = () => window.App;
  const $ = id => document.getElementById(id);
  const esH = v => (A() ? A().esH(v) : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const ico = n => (window.ico ? window.ico(n) : '');
  const esGerente = () => !!(A() && A().S && A().S.persona && A().S.persona.rol === 'gerente');
  const partesPermitidas = () => (esGerente() ? PARTES.filter(([k]) => k !== 'detalle') : PARTES);

  /* ---------- fechas en hora de Colombia (America/Bogota, UTC-5 todo el año) ---------- */
  const COL_MS = 5 * 3600000;
  const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const dos = n => String(n).padStart(2, '0');

  /** Convierte un Date, timestamp o texto ISO en fecha calendario de Colombia (AAAA-MM-DD).
      Un texto solo-fecha «AAAA-MM-DD» se respeta tal cual (ya es fecha local de Colombia).
      Si el valor está vacío o es inválido devuelve '' (nunca inventa la fecha de hoy). */
  function fechaCol(v) {
    if (v == null || v === '') return '';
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
  const PARTES = [
    ['resumen', 'Resumen y cifras'],
    ['graficas', 'Gráficas'],
    ['alertas', 'Alertas y recomendaciones'],
    ['detalle', 'Detalle (anexo y tablas)']
  ];
  const TODAS_PARTES = PARTES.map(x => x[0]);

  /** Une nombres en español: «Vehículos e Inventario», «Vehículos, Equipos y Reuniones». */
  function unirListaEs(lista) {
    const ls = (Array.isArray(lista) ? lista : []).filter(Boolean);
    if (ls.length <= 1) return ls[0] || '';
    const ult = ls[ls.length - 1];
    const conj = /^(hi|i|í)/i.test(ult.trim()) ? ' e ' : ' y ';
    return ls.slice(0, -1).join(', ') + conj + ult;
  }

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
    if (valor == null || !Number.isFinite(Number(valor))) return '—';
    const n = Number(valor);
    if (formato === 'dinero') return A() ? A().cop(n) : '$ ' + Math.round(n).toLocaleString('es-CO');
    if (formato === 'km') return `${Math.round(n).toLocaleString('es-CO')} km`;
    if (formato === 'porcentaje') return `${Math.round(n)} %`;
    if (formato === 'galones') return `${n.toLocaleString('es-CO', { maximumFractionDigits: 1 })} gal`;
    if (formato === 'dias') return `${n.toLocaleString('es-CO', { maximumFractionDigits: 1 })} ${Math.abs(n) === 1 ? 'día' : 'días'}`;
    if (formato === 'decimal') return n.toLocaleString('es-CO', { maximumFractionDigits: 1 });
    return Math.round(n).toLocaleString('es-CO');
  }
  function esCifraHoy(c) {
    return c && (c.tipo === 'hoy' || (c.tipo !== 'periodo' && c.antes == null && /\(hoy\)/i.test(String(c.t || ''))));
  }
  function cambioCifra(c) {
    if (esCifraHoy(c)) {
      return { flecha: '', texto: 'Foto de hoy (no se compara)', clase: 'neutro', excel: 'Foto de hoy' };
    }
    if (c.valor == null || !Number.isFinite(Number(c.valor))) {
      return { flecha: '', texto: '— (sin datos en el período)', clase: 'neutro', excel: '—' };
    }
    if (c.antes == null || !Number.isFinite(Number(c.antes))) {
      return { flecha: '', texto: '— (no hubo datos en el período anterior)', clase: 'neutro', excel: '— (sin base)' };
    }
    const v = Number(c.valor), a = Number(c.antes), dif = v - a;
    if (Math.abs(dif) < 0.005) {
      return {
        flecha: '=',
        texto: Math.abs(a) < 0.005 ? 'Sin cambio (0 en ambos períodos)' : `Sin cambio (antes ${formatoValor(a, c.formato)})`,
        clase: 'neutro',
        excel: Math.abs(a) < 0.005 ? '= 0' : `= 0 (antes ${formatoValor(a, c.formato)})`
      };
    }
    const sube = dif > 0, absFmt = formatoValor(Math.abs(dif), c.formato);
    const flecha = sube ? '▲' : '▼', signo = sube ? '+' : '-';
    const bueno = c.subirEsMalo ? !sube : sube;
    if (Math.abs(a) < 0.005) {
      return {
        flecha,
        texto: `${signo}${absFmt} (no hubo datos en el período anterior)`,
        clase: bueno ? 'bien' : 'mal',
        excel: `${flecha} ${signo}${absFmt} (antes 0)`
      };
    }
    if (c.formato === 'porcentaje') {
      const pts = Math.round(Math.abs(dif));
      return {
        flecha,
        texto: `${signo}${pts} ${pts === 1 ? 'punto' : 'puntos'} frente al anterior (${formatoValor(a, c.formato)})`,
        clase: bueno ? 'bien' : 'mal',
        excel: `${flecha} ${signo}${pts} pts (antes ${formatoValor(a, c.formato)})`
      };
    }
    const pct = Math.round((Math.abs(dif) / Math.abs(a)) * 100);
    return {
      flecha,
      texto: `${signo}${absFmt} (${signo}${pct} % frente al anterior: ${formatoValor(a, c.formato)})`,
      clase: bueno ? 'bien' : 'mal',
      excel: `${flecha} ${signo}${absFmt} (${signo}${pct} %)`
    };
  }
  function partesActivas(meta) {
    const p = meta && Array.isArray(meta.partes) ? meta.partes.filter(k => TODAS_PARTES.includes(k)) : [];
    return p.length ? p : TODAS_PARTES.slice();
  }
  function tituloDeInforme(meta, inf) {
    const k = meta && meta.periodo ? meta.periodo.clave : 'semana';
    const freq = k === 'semana' || k === 'semanaAnt' ? 'semanal' : k === 'mes' || k === 'mesAnt' ? 'mensual' : k === 'tres' ? 'trimestral' : '';
    let base;
    if (inf && Array.isArray(inf.areas) && meta && meta.areasTodas === false) {
      base = `Informe para la reunión · ${unirListaEs(inf.areas.map(a => a.titulo))}`;
    } else if (meta && meta.tituloCompleto) {
      base = meta.tituloCompleto;
    } else {
      base = `Informe${freq ? ' ' + freq : ''} de ${(meta && meta.titulo) || 'Área'}`;
      if (meta && meta.incluirTodas === false && Array.isArray(meta.incluirTitulos) && meta.incluirTitulos.length) {
        base += ` (${unirListaEs(meta.incluirTitulos)})`;
      }
    }
    if (meta && meta.sinSede) return base;
    const lbl = (meta && meta.sedeLabel) || 'Sede';
    const plTodas = lbl === 'Bodega' ? 'Todas las bodegas' : 'Todas las sedes';
    const sede = meta && meta.sede ? (meta.sede === 'Todas' ? plTodas : `${lbl} ${meta.sede}`) : '';
    return sede ? `${base} · ${sede}` : base;
  }
  function nombreArchivo(inf, meta) {
    const per = (meta && meta.periodo) || periodo('semana');
    if (inf && Array.isArray(inf.areas)) {
      if (meta && meta.areasTodas === false) {
        return `Informe reunion ${per.hasta} ${unirListaEs(inf.areas.map(a => a.titulo))}`;
      }
      return `Informe General ${per.desde} a ${per.hasta}`;
    }
    if (meta && meta.incluirTodas === false && Array.isArray(meta.incluirTitulos) && meta.incluirTitulos.length) {
      return `Informe ${meta.titulo || meta.modulo || 'Control'} ${unirListaEs(meta.incluirTitulos)} ${per.hasta}`;
    }
    return `Informe ${(meta && (meta.titulo || meta.modulo)) || 'Control'} ${per.desde} a ${per.hasta}`;
  }

  /* ---------- glosario corto automático (solo los términos que aparecen en el informe) ---------- */
  const GLOSARIO_DEF = [
    { t: 'Foto de hoy', re: /foto de hoy|\(hoy\)/i, d: 'Cifra que muestra el estado actual al momento de sacar el informe. No lleva flecha de comparación porque no existe foto histórica del período anterior.' },
    { t: 'Uso de flota', re: /uso de (flota|los carros)/i, d: 'Porcentaje de días-carro disponibles del período en los que los carros tuvieron al menos una salida.' },
    { t: 'Días-carro', re: /d[ií]as-carro|carro-d[ií]as/i, d: 'Total de carros multiplicado por los días del período (por ejemplo, 7 carros en 7 días son 49 días-carro).' },
    { t: 'Falla crítica', re: /fallas? cr[ií]ticas?|no deb[ií]a salir/i, d: 'Daño en frenos, llantas, luces o dirección detectado antes de salir; impide autorizar la salida del carro.' },
    { t: 'Consumo raro', re: /consumo raro/i, d: 'Tanqueo cuyo rendimiento (km por galón) bajó más de 25 % frente al promedio normal del mismo carro.' },
    { t: 'Agotado', re: /\bagotad[oa]s?\b/i, d: 'Artículo con 0 unidades disponibles en bodega.' },
    { t: 'Bajo del mínimo', re: /bajos? del m[ií]nimo/i, d: 'Artículo que todavía tiene existencias, pero en o por debajo de la cantidad mínima fijada para pedir reposición.' },
    { t: 'Sin autorizar', re: /sin autoriza(r|ci[oó]n)/i, d: 'Compra pagada sin aprobación previa del Coordinador de compras o del Gerente general; requiere revisión.' },
    { t: 'Traslado', re: /\btraslados?\b/i, d: 'Movimiento de artículos de una bodega a otra; no se cuenta como consumo ni gasto del período.' },
    { t: 'Clase A', re: /clase A\b/i, d: 'Artículos que concentran el 80 % del valor consumido en los últimos 90 días; se recomienda contarlos cada 30 días.' },
    { t: 'Recibidos', re: /\bRecibidos\b/, d: 'Equipos devueltos por una persona que esperan mantenimiento y backup antes de volver a bodega.' },
    { t: 'De baja', re: /\bde baja\b/i, d: 'Equipo retirado definitivamente (dañado sin arreglo, robado, perdido u obsoleto); no entra en las cifras activas.' },
    { t: 'Acta', re: /\bactas?\b/i, d: 'Registro firmado de entrega o devolución de equipos, o soporte con asistentes y foto de lista firmada de una reunión.' },
    { t: 'Necesidad', re: /\bnecesidad(es)?\b/i, d: 'Cada tarea que requiere una reunión con comunidad (carros, refrigerios, almuerzo, logística, asistencia, viaje o acta).' }
  ];
  function glosarioDeTexto(txt) {
    const s = String(txt || '');
    return GLOSARIO_DEF.filter(item => item.re.test(s));
  }
  function htmlGlosario(items, idP) {
    if (!items.length) return '';
    return `<section class="inf-sec inf-glosario" aria-labelledby="${idP}glos">
      <h3 id="${idP}glos">Glosario</h3>
      <dl class="inf-glos-lista">${items.map(g => `<div class="inf-glos-item"><dt>${esH(g.t)}</dt><dd>${esH(g.d)}</dd></div>`).join('')}</dl>
    </section>`;
  }

  /* ---------- gráficas SVG de barras horizontales (sin librerías, accesibles y listas para imprimir) ---------- */
  function lecturaAutoGrafica(g, datos, fmt) {
    const total = datos.reduce((s, d) => s + Math.max(0, Number(d.n) || 0), 0);
    if (!total) return 'Sin movimiento registrado en este período.';
    const ord = datos.slice().sort((a, b) => (Number(b.n) || 0) - (Number(a.n) || 0));
    const top = ord[0], pct = Math.round((Math.max(0, Number(top.n) || 0) / total) * 100);
    return `El valor más alto corresponde a ${top.t}: ${fmt(top.n)} (${pct} % del total).`;
  }
  /* ---------- «Ver detalle» de cada barra: los registros que hay detrás (misma lista con la que se calculó la barra) ---------- */
  // g.fila(item) => { titulo, sub, valor, n }  (n = lo que ese registro aporta a la barra; si no se dice, 1)
  // g.datos[i].items = registros de esa barra · g.unidad = ['salida', 'salidas'] · g.resumen(items) = línea de total propia
  // g.consultar(dato) => función que abre Consultar (o null si ese grupo no tiene filtro ni se puede abrir)
  const MAX_FILAS_DETALLE = 10;
  const grafReg = new Map();   // uid -> { g, sel, todos }
  let seqGraf = 0;
  let modoImpresion = false;   // true solo mientras imprimir() arma el documento: ahí no va «Ver detalle» sino el anexo
  const tieneDetalle = g => !!g && typeof g.fila === 'function' && Array.isArray(g.datos) && g.datos.some(d => d && Array.isArray(d.items));
  function filaDetalle(g, it) {
    let r;
    try { r = g.fila(it); } catch (e) { r = null; }
    r = r || {};
    const n = Number(r.n);
    return { titulo: String(r.titulo == null ? '' : r.titulo), sub: String(r.sub == null ? '' : r.sub), valor: String(r.valor == null ? '' : r.valor), n: Number.isFinite(n) ? n : 1 };
  }
  function totalDetalle(g, d, fmt) {
    const items = Array.isArray(d.items) ? d.items : [];
    if (typeof g.resumen === 'function') { try { return String(g.resumen(items, d) || ''); } catch (e) { /* se arma la línea simple */ } }
    const u = Array.isArray(g.unidad) && g.unidad.length > 1 ? g.unidad : ['registro', 'registros'];
    let t = `${items.length} ${items.length === 1 ? u[0] : u[1]}`;
    if ((g.formato || 'entero') !== 'entero') t += ` · ${fmt(items.reduce((s, it) => s + filaDetalle(g, it).n, 0))}`;
    return t;
  }
  const primeraConDatos = datos => { const i = datos.findIndex(d => d && Array.isArray(d.items) && d.items.length); return i >= 0 ? i : 0; };
  function htmlListaDetalle(uid) {
    const r = grafReg.get(uid);
    if (!r) return '';
    const g = r.g, datos = g.datos, d = datos[r.sel] || datos[0];
    const fmt = n => formatoValor(n, g.formato || 'entero');
    const items = Array.isArray(d.items) ? d.items : [];
    const ver = r.todos ? items : items.slice(0, MAX_FILAS_DETALLE);
    let irCons = null;
    if (typeof g.consultar === 'function') { try { irCons = g.consultar(d); } catch (e) { irCons = null; } }
    r.irCons = typeof irCons === 'function' ? irCons : null;
    const filas = ver.map(it => {
      const f = filaDetalle(g, it);
      return `<li class="inf-det-fila" data-n="${esH(f.n)}"><span class="inf-det-txt"><b>${esH(f.titulo)}</b>${f.sub ? `<span class="meta">${esH(f.sub)}</span>` : ''}</span>${f.valor ? `<span class="inf-det-val">${esH(f.valor)}</span>` : ''}</li>`;
    }).join('');
    const mas = items.length > MAX_FILAS_DETALLE
      ? `<button type="button" class="btn small ghost inf-det-mas" data-gdet-mas="${esH(uid)}" aria-expanded="${r.todos ? 'true' : 'false'}">${r.todos ? 'Ver menos' : `Ver todos (${items.length})`}</button>`
      : '';
    const cons = r.irCons && !esGerente() ? `<button type="button" class="btn small ghost inf-det-cons" data-gdet-cons="${esH(uid)}">Ver en Consultar</button>` : '';
    return `<p class="meta inf-det-total">${esH(totalDetalle(g, d, fmt))}</p>
      ${items.length ? `<ul class="inf-det-lista">${filas}</ul>` : '<p class="meta">Esta barra no tiene registros en el período.</p>'}
      ${mas || cons ? `<div class="inf-det-acc">${mas}${cons}</div>` : ''}`;
  }
  function htmlDetalleGrafica(g, fmt) {
    const uid = 'gd' + (++seqGraf);
    grafReg.set(uid, { g, sel: primeraConDatos(g.datos), todos: false, irCons: null });
    const r = grafReg.get(uid);
    const ops = g.datos.map((d, i) => ({ k: String(i), t: `${d.t} (${fmt(d.n)})` }));
    const sel = window.UI && window.UI.selectDesp
      ? window.UI.selectDesp({ etiqueta: 'Ver', id: `${uid}-sel`, ops, actual: String(r.sel), attrs: `data-gdet-sel="${uid}"` })
      : '';
    return `<details class="inf-graf-alt inf-graf-det" data-gdet="${uid}"><summary>Ver detalle</summary>
      <div class="inf-det-cuerpo">${sel}<div class="inf-det-resultado" data-gdet-res="${uid}" aria-live="polite">${htmlListaDetalle(uid)}</div></div></details>`;
  }
  /** Anexo compacto para el PDF: por cada gráfica con detalle, sus grupos y hasta 10 registros por grupo («y 5 más»). */
  function htmlAnexoGraficas(grafs) {
    const lista = (Array.isArray(grafs) ? grafs : []).filter(tieneDetalle);
    if (!lista.length) return '';
    return `<div class="inf-sec inf-det-anexo"><h4>Detalle de las gráficas</h4>${lista.map(g => {
      const fmt = n => formatoValor(n, g.formato || 'entero');
      const grupos = g.datos.filter(d => d && Array.isArray(d.items) && d.items.length);
      if (!grupos.length) return `<div class="inf-anx-graf"><h5>${esH(g.titulo)}</h5><p class="meta">Sin registros en el período.</p></div>`;
      return `<div class="inf-anx-graf"><h5>${esH(g.titulo)}</h5>${grupos.map(d => {
        const filas = d.items.slice(0, MAX_FILAS_DETALLE).map(it => {
          const f = filaDetalle(g, it);
          return `<li>${esH(f.titulo)}${f.sub ? ` · ${esH(f.sub)}` : ''}${f.valor ? ` · ${esH(f.valor)}` : ''}</li>`;
        }).join('');
        const resto = d.items.length - MAX_FILAS_DETALLE;
        return `<div class="inf-anx-grupo"><p><b>${esH(d.t)} (${esH(fmt(d.n))})</b> <span class="meta">${esH(totalDetalle(g, d, fmt))}</span></p><ul>${filas}${resto > 0 ? `<li class="meta">y ${resto} más</li>` : ''}</ul></div>`;
      }).join('')}</div>`;
    }).join('')}</div>`;
  }
  function svgBarras(g) {
    const datos = Array.isArray(g.datos) ? g.datos : [];
    const fmt = n => formatoValor(n, g.formato || 'entero');
    if (!datos.length) return `<figure class="inf-graf"><figcaption class="inf-graf-t">${esH(g.titulo)}</figcaption><p class="meta">Sin datos para esta gráfica en el período.</p></figure>`;
    const max = Math.max(1, ...datos.map(d => Math.max(0, Number(d.n) || 0)));
    const filaH = 30, padTop = 8, padBot = 8, lblW = 132, valW = 86, barW = 290, W = lblW + barW + valW + 12;
    const H = padTop + datos.length * filaH + padBot;
    const aria = `${g.titulo}: ${datos.map(d => `${d.t} ${fmt(d.n)}`).join(', ')}`;
    const lectura = g.lectura || lecturaAutoGrafica(g, datos, fmt);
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
    // Con registros detrás de cada barra: «Ver detalle». Si la gráfica no los tiene, queda la tablita de siempre. Al imprimir o para el Gerente no va ninguna de las dos.
    const tablaAlt = (modoImpresion || esGerente()) ? '' : tieneDetalle(g)
      ? htmlDetalleGrafica(g, fmt)
      : `<details class="inf-graf-alt"><summary>Ver datos en tabla</summary><table class="inf-tabla inf-tabla-mini"><thead><tr><th>Concepto</th><th class="num">Valor</th></tr></thead><tbody>${datos.map(d => `<tr><td>${esH(d.t)}</td><td class="num">${esH(fmt(d.n))}</td></tr>`).join('')}</tbody></table></details>`;
    return `<figure class="inf-graf">
      <figcaption class="inf-graf-t">${esH(g.titulo)}</figcaption>
      <svg class="inf-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esH(aria)}" focusable="false">
        <title>${esH(g.titulo)}</title>
        <desc>${esH(aria)}</desc>
        ${barras}
      </svg>
      <p class="inf-graf-lect">${esH(lectura)}</p>
      ${tablaAlt}
    </figure>`;
  }

  /* ---------- partes del informe (HTML para pantalla e impresión A4) ---------- */
  const MAX_ANEXO_PDF = 40;
  let seqHtml = 0;
  function tituloResumenPeriodo(per) {
    const k = per && per.clave;
    return k === 'semana' || k === 'semanaAnt' ? 'Lo más importante de la semana' : 'Lo más importante del período';
  }
  function htmlCifras(cifras) {
    return `<div class="inf-cifras">${cifras.map(c => {
      const sem = ['verde', 'naranja', 'rojo'].includes(c.semaforo) ? c.semaforo : 'verde';
      const cam = cambioCifra(c);
      const tipo = esCifraHoy(c) ? 'hoy' : 'periodo';
      return `<article class="inf-cifra sem-${sem}" data-cifra="${esH(c.k || '')}" data-tipo="${tipo}">
        <div class="inf-cifra-cab">
          <span class="inf-cifra-t">${esH(c.t)}</span>
          <span class="inf-sem sem-${sem}"><i aria-hidden="true"></i>${esH(SEM_TXT[sem])}</span>
        </div>
        <div class="inf-cifra-v num">${esH(formatoValor(c.valor, c.formato))}</div>
        <div class="inf-cifra-c cam-${cam.clase}">${cam.flecha ? `<span class="inf-flecha" aria-hidden="true">${esH(cam.flecha)}</span> ` : ''}${esH(cam.texto)}</div>
        ${c.detalle ? `<div class="inf-cifra-d">${esH(c.detalle)}</div>` : ''}
        ${c.explicacion ? `<div class="inf-cifra-exp">${esH(c.explicacion)}</div>` : ''}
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
    return recs.length ? `<ol class="inf-recs">${recs.map(r => `<li><b>${esH(r.txt)}</b>${r.quien ? `<span class="inf-rec-quien">Quién: ${esH(r.quien)}</span>` : ''}${r.porque ? `<span class="inf-rec-por">Por qué: ${esH(r.porque)}</span>` : ''}</li>`).join('')}</ol>` : '<p class="meta">No hay acciones pendientes sugeridas por las reglas automáticas en este período.</p>';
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
  function textoParaGlosarioArea(aInf, partes) {
    const t = [];
    if (partes.includes('resumen')) {
      (aInf.resumen || []).forEach(x => t.push(x));
      (aInf.cifras || []).forEach(c => t.push(c.t, c.detalle, c.explicacion, esCifraHoy(c) ? 'Foto de hoy' : ''));
    }
    if (partes.includes('graficas')) (aInf.graficas || []).forEach(g => t.push(g.titulo, g.lectura));
    if (partes.includes('alertas')) {
      (aInf.alertas || []).forEach(a => t.push(a.txt));
      (aInf.recomendaciones || []).forEach(r => t.push(r.txt, r.porque));
    }
    if (partes.includes('detalle')) (aInf.hecho || []).forEach(x => t.push(x));
    return t.filter(Boolean).join(' ');
  }
  function htmlCoordinadoresArea(aInf, tiene) {
    let out = '';
    if (Array.isArray(aInf.coordinadores) && (tiene('resumen') || tiene('detalle'))) {
      const lista = aInf.coordinadores;
      const blq = (t, v) => v ? `<div class="inf-coord-blq"><b>${esH(t)}:</b> ${esH(v)}</div>` : '';
      out += `<div class="inf-sec inf-coord-sec"><h4>Informes enviados (${lista.length})</h4>` +
        (lista.length ? `<div class="inf-coord-lista">${lista.map(c => `<article class="inf-coord-card">
          <div class="inf-coord-cab"><b>${esH(c.nombre)}</b><span class="meta">${esH([c.cargo, c.area, c.enviado ? 'Enviado el ' + c.enviado : ''].filter(Boolean).join(' · '))}</span></div>
          ${Array.isArray(c.cifras) && c.cifras.length ? `<div class="inf-coord-cifras">${c.cifras.map(x => `<span class="pill s-disco">${esH(x.t)}: ${esH(x.v)}</span>`).join('')}</div>` : ''}
          ${blq('Qué se hizo', c.hecho)}
          ${blq('Qué quedó pendiente', c.pendiente)}
          ${blq('Problemas', c.problemas)}
          ${blq('Recomendaciones', c.recomendaciones)}
          ${blq('Temas para decidir', c.temas)}
        </article>`).join('')}</div>` : '<p class="meta">Ningún coordinador ha enviado su informe para este período.</p>') + '</div>';
    }
    if (Array.isArray(aInf.faltan)) {
      const fal = aInf.faltan;
      out += `<div class="inf-sec inf-faltan-sec"><h4>Falta por enviar (${fal.length})</h4>` +
        (fal.length ? `<ul class="inf-faltan-lista">${fal.map(f => `<li class="inf-faltan-it">
          <span><b>${esH(f.nombre)}</b>${f.cargo ? ` <span class="meta">· ${esH(f.cargo)}</span>` : ''}</span>
          <span class="pill ${f.estado === 'borrador' ? 's-org' : 's-pend'}">${f.estado === 'borrador' ? 'Tiene borrador' : 'Sin empezar'}</span>
        </li>`).join('')}</ul>` : '<p class="meta">Todos los coordinadores ya enviaron su informe.</p>') + '</div>';
    }
    return out;
  }
  function htmlGeneral(inf, m, idP, per, quien, genEn, tit) {
    const areas = Array.isArray(inf.areas) ? inf.areas : [];
    const partes = partesActivas(m);
    const tiene = k => partes.includes(k);
    const titRes = tituloResumenPeriodo(per);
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
    const resGen = tiene('resumen') && frases.length ? `<section class="inf-sec inf-resumen" aria-labelledby="${idP}res">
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
    }).join('') + (tiene('alertas') ? `<li><a class="inf-indice-link" href="#${idP}temas"><span class="inf-indice-n">${areas.length + 1}. Temas y acuerdos de la reunión</span><span class="inf-indice-d">${(inf.temas || []).length} temas para decidir</span></a></li>` : '');
    const portada = `<div class="inf-portada">${cab}${resGen}<nav class="inf-sec inf-indice" aria-labelledby="${idP}idx"><h3 id="${idP}idx">Índice</h3><ol class="inf-indice-lista">${idxItems}</ol></nav></div>`;

    const secAreas = areas.map((ar, k) => {
      const aInf = ar.informe || {};
      const aRes = Array.isArray(aInf.resumen) ? aInf.resumen.filter(Boolean) : [];
      const aCif = Array.isArray(aInf.cifras) ? aInf.cifras : [];
      const aGraf = Array.isArray(aInf.graficas) ? aInf.graficas.slice(0, 2) : [];
      const aHec = Array.isArray(aInf.hecho) ? aInf.hecho.filter(Boolean) : [];
      const aAl = Array.isArray(aInf.alertas) ? aInf.alertas.slice(0, 3) : [];
      const aRec = Array.isArray(aInf.recomendaciones) ? aInf.recomendaciones : [];
      const alcance = ar.sedeAplica === false ? 'Todas las sedes (módulo general)' : (m.sede && m.sede !== 'Todas' ? `${ar.sedeLabel || 'Sede'} ${m.sede}` : 'Todas las sedes');
      return `<section class="inf-area inf-area-salto" id="${idP}a${k}" data-area="${esH(ar.k || '')}" aria-labelledby="${idP}at${k}">
        <header class="inf-area-cab"><h3 id="${idP}at${k}">${k + 1}. ${esH(ar.titulo)}</h3><span class="meta">${esH(alcance)} · ${esH(per.etiqueta)}</span></header>
        ${tiene('resumen') && aRes.length ? `<div class="inf-sec inf-resumen"><h4>${esH(titRes)}</h4><ul class="inf-res-lista">${aRes.slice(0, 5).map(f => `<li>${esH(f)}</li>`).join('')}</ul></div>` : ''}
        ${tiene('resumen') && aCif.length ? `<div class="inf-sec"><h4>Cifras clave</h4>${htmlCifras(aCif)}</div>` : ''}
        ${tiene('graficas') && aGraf.length ? `<div class="inf-sec"><h4>Gráficas</h4><div class="inf-graficas">${aGraf.map(svgBarras).join('')}</div></div>` : ''}
        ${tiene('alertas') ? `<div class="inf-sec"><h4>Alertas principales${aInf.alertas && aInf.alertas.length > 3 ? ` (3 de ${aInf.alertas.length})` : ''}</h4>${htmlAlertasLista(aAl)}</div>` : ''}
        ${tiene('alertas') ? `<div class="inf-sec"><h4>Recomendaciones</h4>${htmlRecsLista(aRec)}</div>` : ''}
        ${htmlCoordinadoresArea(aInf, tiene)}
        ${tiene('detalle') && aHec.length && !Array.isArray(aInf.coordinadores) ? `<div class="inf-sec"><h4>Lo que se hizo</h4><ul class="inf-lista">${aHec.map(x => `<li>${esH(x)}</li>`).join('')}</ul></div>` : ''}
        ${tiene('detalle') ? htmlAnexoGraficas(aGraf) : ''}
      </section>`;
    }).join('');

    const temas = Array.isArray(inf.temas) ? inf.temas.filter(Boolean) : [];
    const secFin = tiene('alertas') ? `<section class="inf-area inf-area-salto inf-reunion" id="${idP}temas" aria-labelledby="${idP}tfin">
      <header class="inf-area-cab"><h3 id="${idP}tfin">${areas.length + 1}. Temas y acuerdos de la reunión</h3><span class="meta">${esH(per.etiqueta)}</span></header>
      <div class="inf-sec">${temas.length ? `<div class="inf-temas"><h4>Temas para la reunión</h4><ol>${temas.map(t => `<li>${esH(t)}</li>`).join('')}</ol></div>` : '<p class="meta">Sin temas urgentes para decidir en esta reunión.</p>'}${htmlAcuerdos()}</div>
    </section>` : '';
    const txtGlos = areas.map(ar => textoParaGlosarioArea(ar.informe || {}, partes)).join(' ');
    const sGlos = htmlGlosario(glosarioDeTexto(txtGlos), idP);
    const pie = `<footer class="inf-pie">Generado con Control · datos de ejemplo · ${esH(genEn)}</footer>`;
    return `<article class="inf-doc inf-doc-general">${portada}${secAreas}${secFin}${sGlos}${pie}</article>`;
  }

  function html(informe, meta) {
    if (!modoImpresion) grafReg.clear();
    const inf = informe || {};
    const m = meta || {};
    const idP = 'inf-' + (++seqHtml) + '-';
    const per = m.periodo || periodo('semana');
    const p = m.persona || (A() && A().S && A().S.persona) || { nombre: 'Sin nombre', cargo: '' };
    const quien = p.cargo && p.cargo !== p.rolTxt ? `${p.nombre} (${p.cargo})` : `${p.nombre}${p.rolTxt ? ' (' + p.rolTxt + ')' : ''}`;
    const genEn = fechaHoraCol(m.generadoEn || new Date());
    const tit = tituloDeInforme(m, inf);
    if (Array.isArray(inf.areas)) return htmlGeneral(inf, m, idP, per, quien, genEn, tit);

    const partes = partesActivas(m);
    const tiene = k => partes.includes(k);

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

    // 2. Lo más importante de la semana / del período (3 a 5 frases)
    const frases = Array.isArray(inf.resumen) ? inf.resumen.filter(Boolean) : [];
    const s2 = tiene('resumen') ? `<section class="inf-sec inf-resumen" aria-labelledby="${idP}s2">
      <h3 id="${idP}s2">${esH(tituloResumenPeriodo(per))}</h3>
      ${frases.length ? `<ul class="inf-res-lista">${frases.map(f => `<li>${esH(f)}</li>`).join('')}</ul>` : '<p class="meta">Sin novedades destacadas en este período.</p>'}
    </section>` : '';

    // 3. Cifras clave (tarjetas con explicación, flecha solo en cifras del período y semáforo)
    const cifras = Array.isArray(inf.cifras) ? inf.cifras : [];
    const s3 = tiene('resumen') ? `<section class="inf-sec" aria-labelledby="${idP}s3">
      <h3 id="${idP}s3">Cifras clave</h3>
      ${htmlCifras(cifras)}
    </section>` : '';

    // 4. Gráficas SVG con lectura debajo
    const grafs = Array.isArray(inf.graficas) ? inf.graficas : [];
    const s4 = tiene('graficas') && grafs.length ? `<section class="inf-sec" aria-labelledby="${idP}s4">
      <h3 id="${idP}s4">Gráficas del período</h3>
      <div class="inf-graficas">${grafs.map(svgBarras).join('')}</div>
    </section>` : '';

    // 5. Lo que se hizo
    const hecho = Array.isArray(inf.hecho) ? inf.hecho.filter(Boolean) : [];
    const s5 = tiene('resumen') || tiene('detalle') ? `<section class="inf-sec" aria-labelledby="${idP}s5">
      <h3 id="${idP}s5">Lo que se hizo</h3>
      ${hecho.length ? `<ul class="inf-lista">${hecho.map(x => `<li>${esH(x)}</li>`).join('')}</ul>` : '<p class="meta">No se registraron movimientos en este período.</p>'}
    </section>` : '';

    // 6. Pendiente y alertas
    const alertas = Array.isArray(inf.alertas) ? inf.alertas : [];
    const s6 = tiene('alertas') ? `<section class="inf-sec" aria-labelledby="${idP}s6">
      <h3 id="${idP}s6">Pendiente y alertas</h3>
      ${htmlAlertasLista(alertas)}
    </section>` : '';

    // 7. Recomendaciones automáticas (con Quién y Por qué)
    const recs = Array.isArray(inf.recomendaciones) ? inf.recomendaciones : [];
    const s7 = tiene('alertas') ? `<section class="inf-sec" aria-labelledby="${idP}s7">
      <h3 id="${idP}s7">Recomendaciones</h3>
      ${htmlRecsLista(recs)}
    </section>` : '';

    // 8. Para la reunión (temas + cuadro Acuerdos de la reunión)
    const temas = Array.isArray(inf.temas) ? inf.temas.filter(Boolean) : [];
    const s8 = tiene('alertas') ? `<section class="inf-sec inf-reunion" aria-labelledby="${idP}s8">
      <h3 id="${idP}s8">Para la reunión</h3>
      ${temas.length ? `<div class="inf-temas"><h4>Temas para decidir</h4><ol>${temas.map(t => `<li>${esH(t)}</li>`).join('')}</ol></div>` : '<p class="meta">Sin temas urgentes para decidir en esta reunión.</p>'}
      ${htmlAcuerdos()}
    </section>` : '';

    // 9. Anexo (máximo 40 filas en HTML/PDF; Excel lleva todo)
    const an = inf.anexo && Array.isArray(inf.anexo.columnas) ? inf.anexo : null;
    const filasAn = an && Array.isArray(an.filas) ? an.filas : [];
    const cortado = filasAn.length > MAX_ANEXO_PDF;
    const filasVer = filasAn.slice(0, MAX_ANEXO_PDF);
    const s9 = tiene('detalle') && an ? `<section class="inf-sec inf-anexo" aria-labelledby="${idP}s9">
      <h3 id="${idP}s9">Anexo: ${esH(an.titulo || 'Detalle del período')}</h3>
      ${filasVer.length ? `<div class="tabla-scroll"><table class="inf-tabla">
        <thead><tr>${an.columnas.map(c => `<th>${esH(c)}</th>`).join('')}</tr></thead>
        <tbody>${filasVer.map(f => `<tr>${f.map(v => `<td>${esH(v == null ? '' : v)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>` : '<p class="meta">Sin registros en este período.</p>'}
      ${cortado ? `<p class="meta inf-nota-corte">Se muestran las primeras ${MAX_ANEXO_PDF} de ${filasAn.length} filas. El archivo Excel incluye el detalle completo.</p>` : ''}
    </section>` : '';

    // 10. Glosario corto (solo términos usados en las partes visibles)
    const sGlos = htmlGlosario(glosarioDeTexto(textoParaGlosarioArea(inf, partes)), idP);

    // 11. Pie
    const s10 = `<footer class="inf-pie">Generado con Control · datos de ejemplo · ${esH(genEn)}</footer>`;

    // Anexo compacto del detalle de cada gráfica (solo se ve al imprimir o guardar en PDF)
    const s9b = tiene('detalle') ? htmlAnexoGraficas(grafs) : '';

    return `<article class="inf-doc${m.saltoPagina ? ' inf-area-salto' : ''}">${s1}${s2}${s3}${s4}${s5}${s6}${s7}${s8}${s9}${s9b}${sGlos}${s10}</article>`;
  }

  /* ---------- impresión A4 (PDF) ---------- */
  function imprimir(informe, meta) {
    const previo = $('impresion'); if (previo) previo.remove();
    const cont = document.createElement('div');
    cont.id = 'impresion';
    cont.className = 'inf-impresion';
    modoImpresion = true;
    try { cont.innerHTML = html(informe, meta); } finally { modoImpresion = false; }
    if (window.llenarIconos) window.llenarIconos(cont);
    document.body.appendChild(cont);
    document.body.classList.add('imprimiendo', 'imprimiendo-informe');
    const titPrev = document.title;
    try { document.title = nombreArchivo(informe, meta); } catch (e) {}
    const fin = () => {
      document.body.classList.remove('imprimiendo', 'imprimiendo-informe');
      cont.remove();
      try { document.title = titPrev; } catch (e) {}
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
    const tit = tituloDeInforme(m, inf);
    const sub = `${per.etiqueta} · Preparado por ${p.nombre}${p.cargo ? ' (' + p.cargo + ')' : ''} · Generado el ${fechaHoraCol(m.generadoEn || new Date())} · Datos de ejemplo.`;
    const partes = partesActivas(m);
    const tiene = k => partes.includes(k);
    const archivo = nombreArchivo(inf, m);

    if (Array.isArray(inf.areas)) {
      const usados = new Set();
      const filasGen = [], filasAl = [];
      inf.areas.forEach(ar => {
        const aInf = ar.informe || {};
        (aInf.cifras || []).forEach(c => {
          const sem = ['verde', 'naranja', 'rojo'].includes(c.semaforo) ? c.semaforo : 'verde';
          const cam = cambioCifra(c);
          const antTxt = esCifraHoy(c) ? 'Foto de hoy' : (c.antes != null ? formatoValor(c.antes, c.formato) : '—');
          filasGen.push([ar.titulo, c.t, formatoValor(c.valor, c.formato), antTxt, cam.excel, SEM_TXT[sem], c.explicacion || '', c.detalle || '']);
        });
        (aInf.alertas || []).forEach(a => filasAl.push([ar.titulo, a.nivel === 'rojo' ? 'Alerta urgente' : 'Alerta', a.txt, '', '']));
        (aInf.recomendaciones || []).forEach(r => filasAl.push([ar.titulo, 'Recomendación', r.txt, r.quien || '', r.porque || '']));
      });
      (inf.temas || []).forEach(t => filasAl.push(['Reunión', 'Tema para la reunión', t, '', '']));
      if (!filasGen.length) filasGen.push(['General', 'Sin cifras en este período', '', '', '', '', '', '']);
      if (!filasAl.length) filasAl.push(['General', 'Sin alertas', 'No hubo alertas ni recomendaciones pendientes en este período.', '', '']);

      const hojas = [];
      const crearHojaResGen = nota => ({
        nombre: nombreHojaUnico(usados, 'Resumen general'),
        titulo: tit,
        subtitulo: `${sub}${nota ? ' ' + nota : ''}${Array.isArray(inf.resumen) && inf.resumen.length ? ' ' + inf.resumen.join(' ') : ''}`,
        columnas: [
          { t: 'Área', ancho: 16 }, { t: 'Indicador', ancho: 32 }, { t: 'Valor', ancho: 18 },
          { t: 'Período anterior', ancho: 18 }, { t: 'Cambio', ancho: 24 },
          { t: 'Semáforo', ancho: 14, resaltar: RESALTAR_SEM }, { t: 'Qué significa', ancho: 46 }, { t: 'Detalle', ancho: 38 }
        ],
        filas: filasGen
      });
      if (tiene('resumen')) hojas.push(crearHojaResGen());
      if (tiene('alertas')) {
        hojas.push({
          nombre: nombreHojaUnico(usados, 'Alertas y recomendaciones'),
          titulo: `Alertas y recomendaciones · ${tit}`,
          subtitulo: sub,
          columnas: [
            { t: 'Área', ancho: 16 },
            { t: 'Tipo', ancho: 22, resaltar: RESALTAR_TIPO },
            { t: 'Descripción', ancho: 54 },
            { t: 'Quién', ancho: 24 },
            { t: 'Por qué / nota', ancho: 46 }
          ],
          filas: filasAl
        });
      }
      if (tiene('detalle')) {
        inf.areas.forEach(ar => {
          const aInf = ar.informe || {}, pref = String(ar.titulo || '').slice(0, 3);
          const dets = Array.isArray(aInf.hojasExcel) && aInf.hojasExcel.length ? aInf.hojasExcel
            : (aInf.anexo && Array.isArray(aInf.anexo.columnas) ? [{ nombre: aInf.anexo.titulo || ar.titulo, titulo: aInf.anexo.titulo || ar.titulo, subtitulo: sub, columnas: aInf.anexo.columnas.map(t => ({ t })), filas: aInf.anexo.filas || [] }] : []);
          dets.forEach(h => {
            if (h) hojas.push(Object.assign({}, h, { nombre: nombreHojaUnico(usados, h.nombre, pref) }));
          });
        });
      }
      if (!hojas.length) hojas.push(crearHojaResGen('Solo seleccionaste Gráficas; el Excel incluye el resumen de cifras.'));
      return window.Excel.descargar({ archivo, hojas });
    }

    const cifras = Array.isArray(inf.cifras) ? inf.cifras : [];
    const crearHojaResumen = nota => ({
      nombre: 'Resumen',
      titulo: tit,
      subtitulo: `${sub}${nota ? ' ' + nota : ''}${Array.isArray(inf.resumen) && inf.resumen.length ? ' ' + inf.resumen.join(' ') : ''}`,
      columnas: [
        { t: 'Indicador', ancho: 32 },
        { t: 'Valor', ancho: 18 },
        { t: 'Período anterior', ancho: 18 },
        { t: 'Cambio', ancho: 24 },
        { t: 'Semáforo', ancho: 14, resaltar: RESALTAR_SEM },
        { t: 'Qué significa', ancho: 46 },
        { t: 'Detalle', ancho: 38 }
      ],
      filas: cifras.length ? cifras.map(c => {
        const sem = ['verde', 'naranja', 'rojo'].includes(c.semaforo) ? c.semaforo : 'verde';
        const cam = cambioCifra(c);
        const antTxt = esCifraHoy(c) ? 'Foto de hoy' : (c.antes != null ? formatoValor(c.antes, c.formato) : '—');
        return [c.t, formatoValor(c.valor, c.formato), antTxt, cam.excel, SEM_TXT[sem], c.explicacion || '', c.detalle || ''];
      }) : [['Sin cifras en este período', '', '', '', '', '', '']]
    });

    const filasAl = [];
    (inf.alertas || []).forEach(a => filasAl.push([a.nivel === 'rojo' ? 'Alerta urgente' : 'Alerta', a.txt, '', '']));
    (inf.recomendaciones || []).forEach(r => filasAl.push(['Recomendación', r.txt, r.quien || '', r.porque || '']));
    (inf.temas || []).forEach(t => filasAl.push(['Tema para la reunión', t, '', '']));
    if (!filasAl.length) filasAl.push(['Sin alertas', 'No hubo alertas ni recomendaciones pendientes en este período.', '', '']);
    const hojaAlertas = {
      nombre: 'Alertas y recomendaciones',
      titulo: `Alertas y recomendaciones · ${m.titulo || ''}`,
      subtitulo: sub,
      columnas: [
        { t: 'Tipo', ancho: 22, resaltar: RESALTAR_TIPO },
        { t: 'Descripción', ancho: 54 },
        { t: 'Quién', ancho: 24 },
        { t: 'Por qué / nota', ancho: 46 }
      ],
      filas: filasAl
    };

    const usados = new Set();
    const hojas = [];
    if (tiene('resumen')) { hojas.push(crearHojaResumen()); usados.add('resumen'); }
    if (tiene('alertas')) { hojas.push(hojaAlertas); usados.add('alertas y recomendaciones'); }
    if (tiene('detalle')) {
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
    }
    if (!hojas.length) hojas.push(crearHojaResumen('Solo seleccionaste Gráficas; el Excel incluye el resumen de cifras.'));
    return window.Excel.descargar({ archivo, hojas });
  }

  /* ---------- memoria de selección por tipo de informe en sessionStorage ---------- */
  const SS_PREF = 'inf.sel.';
  function leerSel(modulo) {
    try {
      const raw = sessionStorage.getItem(SS_PREF + modulo);
      const o = raw ? JSON.parse(raw) : null;
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }
  function guardarSel(modulo, est) {
    try {
      sessionStorage.setItem(SS_PREF + modulo, JSON.stringify({
        areas: est.areas,
        incluir: est.incluir,
        partes: est.partes
      }));
    } catch (e) {}
  }
  function limpiarSel() {
    try {
      const ks = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(SS_PREF)) ks.push(k);
      }
      ks.forEach(k => sessionStorage.removeItem(k));
    } catch (e) {}
  }
  function filtrarOpciones(guardadas, opciones) {
    const validas = opciones.map(x => x[0]);
    if (!Array.isArray(guardadas)) return validas.slice();
    const ok = validas.filter(k => guardadas.includes(k));
    return ok.length ? ok : validas.slice();
  }

  /* ---------- ventana «Informe» (#shInforme) ---------- */
  let estado = null;   // { cfg, clave, desde, hasta, sede, areas, incluir, partes, avisoSel, abiertos, vista: 'config'|'ver', informe, meta }

  /** Cambia solo la lista de registros de una gráfica (el resto del informe no se mueve). */
  function repintarDetalle(uid) {
    const caja = document.querySelector(`[data-gdet-res="${uid}"]`);
    if (!caja) return;
    caja.innerHTML = htmlListaDetalle(uid);
  }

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
    const areasOp = Array.isArray(estado.cfg.areasOpciones) ? estado.cfg.areasOpciones : [];
    const incOp = Array.isArray(estado.cfg.incluirOpciones) ? estado.cfg.incluirOpciones : [];
    const incluirTitulos = incOp.filter(([k]) => estado.incluir.includes(k)).map(([, t, c]) => c || t);
    const meta = {
      modulo: estado.cfg.modulo || '',
      titulo: estado.cfg.titulo || 'Área',
      tituloCompleto: estado.cfg.tituloCompleto || '',
      sinSede: !!estado.cfg.sinSede,
      sedeLabel: estado.cfg.sedeLabel || 'Sede',
      sede: estado.sede,
      periodo: per,
      areas: estado.areas.slice(),
      areasTodas: !areasOp.length || estado.areas.length === areasOp.length,
      incluir: estado.incluir.slice(),
      incluirTodas: !incOp.length || estado.incluir.length === incOp.length,
      incluirTitulos,
      partes: estado.partes.slice(),
      persona: A() && A().S ? A().S.persona : null,
      generadoEn: new Date().toISOString()
    };
    const inf = estado.cfg.construir({
      periodo: per,
      sede: estado.sede,
      areas: estado.areas.slice(),
      incluir: estado.incluir.slice(),
      partes: estado.partes.slice()
    });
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
    const areasOp = Array.isArray(estado.cfg.areasOpciones) ? estado.cfg.areasOpciones : [];
    const incOp = Array.isArray(estado.cfg.incluirOpciones) ? estado.cfg.incluirOpciones : [];
    $('shInformeT').textContent = estado.vista === 'ver' ? 'Vista previa del informe' : `Informe: ${estado.cfg.titulo}`;
    $('shInformeSub').textContent = estado.vista === 'ver' ? '' : 'Escoge el período' + (variasSedes ? `, la ${lblSede.toLowerCase()}` : '') + ' y lo que quieres incluir para verlo, guardarlo en PDF o bajarlo en Excel.';
    $('shInformeSub').hidden = estado.vista === 'ver';
    bd.classList.toggle('con-vista', estado.vista === 'ver');
    if (sh) sh.classList.toggle('sheet-informe', estado.vista === 'ver');

    if (estado.vista === 'config') {
      // Período: 6 opciones -> lista desplegable (select). Con el mismo efecto que los botones de antes.
      const chipsPer = window.UI.selectDesp({ etiqueta: 'Período', id: 'infPerSel', ops: PERIODOS.map(([k, t]) => ({ k, t })), actual: estado.clave, attrs: 'data-inf-persel' });
      const fechas = estado.clave === 'fechas'
        ? `<div class="inf-fechas"><div class="field"><label for="infDesde">Desde</label><input id="infDesde" type="date" value="${esH(estado.desde)}"></div><div class="field"><label for="infHasta">Hasta</label><input id="infHasta" type="date" value="${esH(estado.hasta)}"></div></div>`
        : '';
      const bloqueSede = estado.cfg.sinSede
        ? ''
        : variasSedes
          ? `<div class="section-label">${esH(lblSede)}</div>` + (sedes.length >= 5
            ? window.UI.selectDesp({ etiqueta: lblSede, id: 'infSedeSel', ops: sedes.map(s => ({ k: s, t: s === 'Todas' ? plTodas : s })), actual: estado.sede, attrs: 'data-inf-sedesel' })
            : `<div class="chips sub" role="group" aria-label="${esH(lblSede)} del informe">${sedes.map(s =>
              `<button type="button" class="chip" data-inf-sede="${esH(s)}" aria-pressed="${estado.sede === s}">${esH(s === 'Todas' ? plTodas : s)}</button>`).join('')}</div>`)
          : `<div class="solo-sede">${A().pill(`Solo tu ${lblSede.toLowerCase()}: ` + estado.sede, 's-disco')}</div>`;
      // Varias marcas a la vez: con 5 opciones o más van en un desplegable que se queda abierto mientras se marca.
      const grupoMulti = (titulo, aria, ops, marcadas, attr, claveAb) => {
        const chip = ([k, t]) => `<button type="button" class="chip" ${attr}="${esH(k)}" aria-pressed="${marcadas.includes(k)}">${esH(t)}</button>`;
        if (ops.length < 5) return `<div class="section-label">${esH(titulo)}</div><div class="chips sub inf-multi" role="group" aria-label="${esH(aria)}">${ops.map(chip).join('')}</div>`;
        const txt = marcadas.length === ops.length ? `todas (${ops.length})` : `${marcadas.length} de ${ops.length}`;
        return `<details class="filtro-desp multi" data-inf-ab="${claveAb}"${estado.abiertos && estado.abiertos[claveAb] ? ' open' : ''}><summary>${esH(titulo)}: <b>${esH(txt)}</b></summary><div class="filtro-desp-lista inf-multi" role="group" aria-label="${esH(aria)}">${ops.map(chip).join('')}</div></details>`;
      };
      const bloqueAreas = areasOp.length
        ? grupoMulti('Áreas', 'Áreas del informe', areasOp, estado.areas, 'data-inf-area', 'areas')
        : '';
      const bloqueIncluir = incOp.length
        ? grupoMulti('Qué incluir', 'Qué incluir en el informe', incOp, estado.incluir, 'data-inf-inc', 'incluir')
        : '';
      const bloquePartes = `<div class="section-label">Partes</div><div class="chips sub inf-multi" role="group" aria-label="Partes del informe">${partesPermitidas().map(([k, t]) =>
        `<button type="button" class="chip" data-inf-parte="${esH(k)}" aria-pressed="${estado.partes.includes(k)}">${esH(t)}</button>`).join('')}</div>`;
      const avisoSel = `<p class="meta inf-aviso-sel" id="infAvisoSel" role="status"${estado.avisoSel ? '' : ' hidden'}>${esH(estado.avisoSel || '')}</p>`;
      cont.innerHTML = `${chipsPer}${fechas}
        <p class="meta inf-rango-prev" role="status">${esH(per.etiqueta)}</p>
        ${bloqueSede}${bloqueAreas}${bloqueIncluir}${bloquePartes}${avisoSel}
        <div class="inf-acciones">
          <button type="button" class="btn primary" data-inf="ver">${ico('ojo')}Ver informe</button>
          <button type="button" class="btn" data-inf="pdf">${ico('pdf')}Descargar PDF</button>
          <button type="button" class="btn" data-inf="excel">${ico('excel')}Descargar Excel</button>
        </div>
        <p class="meta inf-nota-tel">En el teléfono: Compartir o Imprimir → Guardar como PDF.</p>`;
    } else {
      cont.innerHTML = `<div class="inf-barra">
          <button type="button" class="btn small ghost" data-inf="volver">${ico('atras')}Cambiar opciones</button>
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
    const claveDef = esGerente() ? 'mes' : 'semana';
    const def = periodo(claveDef), sedes = sedesValidas(cfg);
    const sedeDef = cfg.sedeDefecto && sedes.includes(cfg.sedeDefecto) ? cfg.sedeDefecto : (sedes[0] || 'Todas');
    const mod = cfg.modulo || 'control';
    const guardado = leerSel(mod);
    const areasOp = Array.isArray(cfg.areasOpciones) ? cfg.areasOpciones : [];
    const incOp = Array.isArray(cfg.incluirOpciones) ? cfg.incluirOpciones : [];
    estado = {
      cfg,
      clave: claveDef,
      desde: def.desde,
      hasta: def.hasta,
      sede: sedeDef,
      areas: areasOp.length ? filtrarOpciones(guardado && guardado.areas, areasOp) : [],
      incluir: incOp.length ? filtrarOpciones(guardado && guardado.incluir, incOp) : [],
      partes: filtrarOpciones(guardado && guardado.partes, partesPermitidas()),
      avisoSel: '',
      vista: 'config',
      informe: null,
      meta: null
    };
    pintarVentana();
    A().abrirHoja('shInforme');
  }

  function alternarMulti(campo, valor, ordenValido, msgUltima) {
    const actual = estado[campo];
    if (actual.includes(valor)) {
      if (actual.length <= 1) {
        estado.avisoSel = msgUltima;
        if (A()) A().toast(msgUltima);
        pintarVentana();
        return;
      }
      estado[campo] = actual.filter(k => k !== valor);
    } else {
      const set = new Set(actual.concat([valor]));
      estado[campo] = ordenValido.filter(k => set.has(k));
    }
    estado.avisoSel = '';
    guardarSel(estado.cfg.modulo || 'control', estado);
    pintarVentana();
  }

  /* ---------- eventos de la ventana #shInforme ---------- */
  function conectar() {
    const cont = $('infCuerpo'); if (!cont || cont._infConectado) return;
    cont._infConectado = true;
    cont.addEventListener('click', async e => {
      if (!estado) return;
      const gMas = e.target.closest('[data-gdet-mas]');
      if (gMas) {
        const r = grafReg.get(gMas.dataset.gdetMas);
        if (r) { r.todos = !r.todos; repintarDetalle(gMas.dataset.gdetMas); }
        return;
      }
      const gCons = e.target.closest('[data-gdet-cons]');
      if (gCons) {
        const r = grafReg.get(gCons.dataset.gdetCons);
        if (r && typeof r.irCons === 'function') {
          const ir = r.irCons;
          if (A()) A().cerrarHoja('shInforme');
          ir();
        }
        return;
      }
      const bs = e.target.closest('[data-inf-sede]');
      if (bs) { estado.sede = bs.dataset.infSede; estado.avisoSel = ''; pintarVentana(); return; }
      const bAr = e.target.closest('[data-inf-area]');
      if (bAr) {
        const ord = (estado.cfg.areasOpciones || []).map(x => x[0]);
        alternarMulti('areas', bAr.dataset.infArea, ord, 'Deja al menos un área marcada.');
        return;
      }
      const bIn = e.target.closest('[data-inf-inc]');
      if (bIn) {
        const ord = (estado.cfg.incluirOpciones || []).map(x => x[0]);
        alternarMulti('incluir', bIn.dataset.infInc, ord, 'Deja al menos una sección marcada.');
        return;
      }
      const bPa = e.target.closest('[data-inf-parte]');
      if (bPa) {
        alternarMulti('partes', bPa.dataset.infParte, partesPermitidas().map(x => x[0]), 'Deja al menos una parte marcada.');
        return;
      }
      const ba = e.target.closest('[data-inf]');
      if (!ba) return;
      const acc = ba.dataset.inf;
      if (acc === 'volver') { estado.vista = 'config'; estado.avisoSel = ''; pintarVentana(); return; }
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
      const t = e.target;
      if (t.matches && t.matches('select[data-inf-persel]')) {
        // Lo mismo que hacía el botón de ese período.
        estado.clave = t.value;
        estado.avisoSel = '';
        if (estado.clave === 'fechas' && (!estado.desde || !estado.hasta)) {
          const def = periodo('semana'); estado.desde = def.desde; estado.hasta = def.hasta;
        }
        pintarVentana();
        const n = $('infPerSel'); if (n) n.focus();
        return;
      }
      if (t.matches && t.matches('select[data-inf-sedesel]')) {
        estado.sede = t.value; estado.avisoSel = ''; pintarVentana();
        const n = $('infSedeSel'); if (n) n.focus();
        return;
      }
      if (t.matches && t.matches('select[data-gdet-sel]')) {
        const r = grafReg.get(t.dataset.gdetSel);
        if (r) { r.sel = Number(t.value) || 0; r.todos = false; repintarDetalle(t.dataset.gdetSel); }
        return;
      }
      if (e.target.id === 'infDesde') { estado.desde = e.target.value; pintarVentana(); }
      if (e.target.id === 'infHasta') { estado.hasta = e.target.value; pintarVentana(); }
    });
    // Los desplegables de varias marcas (Áreas, Qué incluir) recuerdan si estaban abiertos al volver a pintar.
    cont.addEventListener('toggle', e => {
      const d = e.target;
      if (!estado || !d.matches || !d.matches('details[data-inf-ab]')) return;
      estado.abiertos = estado.abiertos || {};
      estado.abiertos[d.dataset.infAb] = d.open;
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar); else conectar();
  window.addEventListener('app:persona-cambio', () => { estado = null; limpiarSel(); });

  window.Informes = Object.freeze({
    periodo, abrir, html, imprimir, excel,
    fechaCol, hoyCol, fechaHoraCol, diasEn, formatoValor, unirListaEs,
    PERIODOS: Object.freeze(PERIODOS.map(x => Object.freeze(x))),
    PARTES: Object.freeze(PARTES.map(x => Object.freeze(x)))
  });
})();
