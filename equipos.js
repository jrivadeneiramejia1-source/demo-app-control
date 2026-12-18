/* equipos.js — Módulo Equipos de la demo: Equipos y Entregas juntas, con el acta VIRTUAL (sin papel).
   El acta es igual a la hoja «Entrega de equipos y herramientas»: fecha, nombre, cédula, proyecto y código de proyecto;
   la tabla de equipos (serial, cantidad, observaciones) y la de «Otros»; la firma de quien recibe con su cédula;
   y abajo la fecha de devolución con su firma, en la misma acta.
   Encargado de equipos (Fabián): registra equipos, hace las actas (la persona firma en la pantalla), recibe las
     devoluciones, hace el mantenimiento y el backup de lo que llega a Recibidos y cumple la agenda.
   Soporte (Ángel): le llegan las actas; con el permiso extra «actas» las revisa (bien o con problema).
     También le programa mantenimientos y backups al Encargado.
   La Jefe puede hacer todo menos revisar sus propias actas; el Gerente ve todo a detalle sin botones.
   El acta se puede imprimir o guardar en PDF.
   Ciclo de vida: el Encargado anota la compra y la garantía; Soporte y la Jefe verifican los equipos con el escáner; el Encargado pide la
   baja (dañado, robado, perdido u obsoleto) y solo la Jefe la aprueba. Un equipo de baja sale de las cifras y su hoja de vida queda en «De baja». */
(function () {
  'use strict';
  const A = () => window.App;
  const $ = id => document.getElementById(id);
  const esH = v => A().esH(v);
  const D = () => A().S.datos;
  const persona = () => A().S.persona;
  const miRol = () => (persona() ? persona().rol : '');
  const perm = () => A().permiso('equipos');
  const esJefe = () => perm() === 'jefe';
  const esGerente = () => miRol() === 'gerente';
  const esAdminRol = () => miRol() === 'admin';
  const soloVer = () => perm() === 'ver';
  const esEncargado = () => perm() === 'encargado';                        // actas, devoluciones, mantenimiento (la Jefe no opera)
  const apruebaBajas = () => esJefe() && miRol() === 'jefe';          // las reglas dejan aprobar bajas solo al ROL Jefe (no a quien tenga el permiso «jefe» con otro rol)
  const esSoporte = () => perm() === 'soporte';
  const revisaActas = () => esJefe() || (esSoporte() && A().tieneExtra('actas'));
  const puedeRevisar = h => revisaActas() && h.revision === 'pendiente' && h.porRol !== miRol();   // nadie revisa lo suyo
  const programa = () => esSoporte();                                      // programa tareas al Encargado y verifica equipos
  const puedeInforme = () => ['encargado', 'soporte', 'jefe'].includes(perm()) || ((esGerente() || esAdminRol()) && perm() !== 'no');
  const btnInforme = () => (puedeInforme() ? '<button class="btn small" type="button" data-accion="informe"><span data-ico="hojas"></span>Informe</button>' : '');
  const SEDES = window.DEMO.SEDES;
  const sedeDe = x => window.DEMO.sedeDe(x);
  const veTodasSedes = () => window.DEMO.veSede(persona(), 'equipos') === 'todas';
  const pillSede = x => A().pill('Sede ' + sedeDe(x), 's-pend');
  const ahora = () => new Date().toISOString();
  const hoy = () => A().hoyISO();
  const EST = { asignado: ['Asignado', 's-disco', 'disco'], bodega: ['En bodega', 's-pend', 'pend'], recibido: ['En Recibidos', 's-org', 'org'], baja: ['De baja', 'none', 'pend'] };
  const MOTIVO_BAJA = { danado: 'Dañado sin arreglo', robado: 'Robado', perdido: 'Perdido', obsoleto: 'Obsoleto' };
  const REV = { pendiente: ['Por revisar', 's-org', 'reloj'], ok: ['Revisada', 's-disco', 'check'], problema: ['Con problema', 's-peligro', 'aviso'] };
  const TIPO_TAREA = { mantenimiento: 'Mantenimiento', backup: 'Backup', revision: 'Revisión' };
  const TIPOS_EQ = ['Portátil', 'Computador de escritorio', 'Monitor', 'GPS', 'Tableta', 'Cámara semi', 'Cámara digital', 'Celular', 'Video beam', 'Impresora', 'Bafle', 'Radio', 'Disco duro externo', 'Otro'];
  // Filas fijas de la hoja de papel, y en cuál va cada tipo de equipo.
  const FILAS_EQ = ['COMPUTADORA PORTÁTIL', 'MONITOR', 'GPS', 'TABLET', 'CÁMARA SEMI', 'CÁMARA DIGITAL', 'CELULAR', 'VIDEO BEAM', 'IMPRESORA', 'BAFLE', 'RADIOS', 'DISCO DURO'];
  const FILA_DE = { 'Portátil': 'COMPUTADORA PORTÁTIL', 'Monitor': 'MONITOR', 'GPS': 'GPS', 'Tableta': 'TABLET', 'Cámara semi': 'CÁMARA SEMI', 'Cámara digital': 'CÁMARA DIGITAL', 'Cámara': 'CÁMARA DIGITAL',
    'Celular': 'CELULAR', 'Video beam': 'VIDEO BEAM', 'Impresora': 'IMPRESORA', 'Bafle': 'BAFLE', 'Radio': 'RADIOS', 'Disco duro externo': 'DISCO DURO' };
  const OTROS = ['Base portátil', 'Base monitor', 'Mouse', 'Teclado', 'Pad mouse', 'Pad teclado', 'Descansapiés', 'Morral', 'Diadema', 'Cargador'];
  const camposProyecto = (h = {}) => `<div class="fields cols">${window.Proyectos.elegir('ehProy', h)}<div class="field"><label for="ehCodigo">Código del proyecto</label><input id="ehCodigo" readonly value="${esH(h.proyectoId || h.codigoProyecto || '')}"></div></div>`;
  const MAX_FIRMA = 79000;
  let seccion = '', rolPintado = '', guardando = false, accion = null, pushPendientes = [], buscar = '', tipoEq = '', filtroSede = 'todas', perRes = 'mes', diaRes = '', desdeRes = '', hastaRes = '', detReg = null, buscarActa = '', buscarPers = '', hechasAbiertas = false, bajasAbiertas = false, verif = null;
  const pasaSede = x => !veTodasSedes() || filtroSede === 'todas' || sedeDe(x) === filtroSede;
  const normE = v => String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  /* ---------- c\u00f3mo se reconoce cada equipo (idea de la app de Equipos y Entregas) ----------
     Cada equipo lleva una placa con el icono de su tipo, en su color, y encima la insignia de la marca (marcas.js): el logo si lo
     tenemos, o las iniciales. As\u00ed un port\u00e1til Lenovo, un GPS Garmin o una impresora Epson se distinguen sin leer. */
  const claveTipo = t => {
    const x = normE(t);
    return /gps/.test(x) ? 'gps' : /celular|telefono|movil/.test(x) ? 'cel' : /tablet/.test(x) ? 'tablet' : /impresora/.test(x) ? 'imp'
      : /escaner|scanner/.test(x) ? 'esc' : /video ?beam|proyector/.test(x) ? 'vb' : /monitor|pantalla/.test(x) ? 'monitor' : /camara/.test(x) ? 'camaraEq'
        : /bafle|parlante|altavoz/.test(x) ? 'bafle' : /radio/.test(x) ? 'radio' : /disco/.test(x) ? 'disco' : /antena|starlink|router|modem/.test(x) ? 'ant'
          : /portatil|computador|laptop|escritorio|\bpc\b/.test(x) ? 'pc' : 'otro';
  };
  /** La placa del equipo. `marca` false = solo el tipo (para los t\u00edtulos de grupo). `clase` agrega tama\u00f1o (eq-mini). */
  const placaEq = (e, marca = true, clase = '') => {
    const k = claveTipo(e && e.tipo), m = marca && e && (e.marca || e.modelo) && window.marcaIco ? window.marcaIco(e.marca, e.modelo) : '';
    return `<span class="ico i-${k}${m ? ' con-marca' : ''}${clase ? ' ' + clase : ''}" aria-hidden="true">${window.ico(k)}${m}</span>`;
  };
  const descEq = e => [e.tipo, e.marca, e.modelo].filter(Boolean).join(' \u00b7 ');
  const normSer = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  /** B\u00fasqueda por palabras: \u00ablenovo jorge\u00bb encuentra el Lenovo de Jorge; \u00abdemo1\u00bb o \u00ab0001\u00bb encuentran DEMO-0001 (sin guiones ni tildes). */
  const coincideEq = (e, q) => {
    const palabras = normE(q).split(/\s+/).filter(Boolean);
    if (!palabras.length) return true;
    const txt = normE([e.serial, e.tipo, e.marca, e.modelo, e.asignadoA, e.proyecto, e.obs, sedeDe(e), (EST[e.estado] || [''])[0]].join(' ')), ser = normSer(e.serial);
    return palabras.every(w => txt.includes(w) || (normSer(w) && ser.includes(normSer(w))));
  };
  const MESES_MTTO = 6, DIAS_ESPERA = 3;   // mantenimiento viejo (como en la app de Equipos) y d\u00edas en Recibidos para marcarlo en rojo
  const mesesDesdeMtto = e => { const d = dias(e.ultimoMtto); return d == null ? null : Math.max(0, Math.floor(-d / 30.4)); };
  const haceMeses = n => (n === 0 ? 'este mes' : n === 1 ? 'hace 1 mes' : `hace ${n} meses`);
  /** L\u00ednea de mantenimiento de la tarjeta: fecha y hace cu\u00e1nto; en rojo si pasan 6 meses. */
  const lineaMtto = e => {
    const m = mesesDesdeMtto(e);
    if (m == null) return `<span class="eq-linea sin">${window.ico('mantenimiento')}Sin mantenimiento anotado</span>`;
    return `<span class="eq-linea${m >= MESES_MTTO ? ' viejo' : ''}">${window.ico('mantenimiento')}Mantenimiento: <span class="mono">${esH(A().fechaCorta(e.ultimoMtto))}</span> \u00b7 ${esH(haceMeses(m))}</span>`;
  };
  /** Desde cu\u00e1ndo est\u00e1 en Recibidos (la \u00faltima devoluci\u00f3n). En rojo desde 3 d\u00edas. */
  const lineaEspera = e => {
    const dv = historial(e).filter(x => x.tipo === 'devolucion').slice(-1)[0], d = dv ? dias(dv.fecha) : null;
    if (d == null) return '';
    const n = Math.max(0, -d);
    return `<span class="eq-linea${n >= DIAS_ESPERA ? ' viejo' : ''}">${window.ico('reloj')}${n === 0 ? 'Lleg\u00f3 hoy a Recibidos' : n === 1 ? 'Lleva 1 d\u00eda en Recibidos' : `Lleva ${n} d\u00edas en Recibidos`}</span>`;
  };
  /* \u00abMostrar\u00bb: adem\u00e1s de los tres estados del tablero, los filtros de mantenimiento, agenda, garant\u00eda y verificaci\u00f3n. */
  const MOSTRAR = [['', 'Todos'], ['asignado', 'Asignados a personas'], ['bodega', 'En bodega'], ['recibido', 'En Recibidos'],
    ['mttoviejo', `Mantenimiento de hace ${MESES_MTTO} meses o m\u00e1s`], ['sinmtto', 'Sin mantenimiento anotado'], ['agenda', 'Con tareas en la agenda'],
    ['garantia', 'Garant\u00eda que vence en 30 d\u00edas'], ['sinverif', 'Sin verificar en 6 meses'], ['bajapedida', 'Con baja pedida']];
  const ESTADOS_TABLERO = ['asignado', 'bodega', 'recibido'];
  const pasaMostrar = (e, v) => {
    if (!v) return true;
    if (ESTADOS_TABLERO.includes(v)) return e.estado === v;
    const m = mesesDesdeMtto(e);
    return v === 'mttoviejo' ? m != null && m >= MESES_MTTO : v === 'sinmtto' ? m == null : v === 'agenda' ? D().tareasEq.some(t => t.equipoId === e.id && t.estado === 'pendiente')
      : v === 'garantia' ? garantiaPronto(e) : v === 'sinverif' ? sinVerificar(e) : v === 'bajapedida' ? !!bajaDe(e) : true;
  };
  /* \u00abAgrupar por\u00bb: partes plegables con su cuenta, como en Veh\u00edculos. Se recuerda en el tel\u00e9fono. */
  const LS_AGR = 'eq.agrupar';
  const AGRUPAR_EQ = [['tipo', 'Tipo de equipo'], ['estado', 'D\u00f3nde est\u00e1'], ['persona', 'Persona'], ['marca', 'Marca'], ['mtto', '\u00daltimo mantenimiento'], ['sede', 'Sede'], ['todo', 'Todo junto']];
  const leerAgr = () => { try { const v = localStorage.getItem(LS_AGR); return AGRUPAR_EQ.some(([k]) => k === v) ? v : 'tipo'; } catch (x) { return 'tipo'; } };
  let modoAgr = leerAgr(), vistaEq = '';
  const gruposCerrados = new Set();
  const agrActual = () => (modoAgr === 'sede' && !veTodasSedes() ? 'tipo' : modoAgr);
  const ORDEN_EST = { asignado: 1, recibido: 2, bodega: 3, baja: 4 };
  const porEquipo = (a, b) => String(a.tipo || '~').localeCompare(String(b.tipo || '~'), 'es') || String(a.marca || '~').localeCompare(String(b.marca || '~'), 'es')
    || String(a.modelo || '').localeCompare(String(b.modelo || ''), 'es') || String(a.serial).localeCompare(String(b.serial), 'es', { numeric: true });
  /** A qu\u00e9 grupo va un equipo: { clave, orden, cab (html del t\u00edtulo) }. */
  function grupoDe(e) {
    const icoG = (n, tono) => `<span class="ico t-${tono}" aria-hidden="true">${window.ico(n)}</span>`;
    switch (agrActual()) {
      case 'tipo': return { clave: 't:' + normE(e.tipo), orden: normE(e.tipo) || '~', cab: placaEq(e, false) + `<b>${esH(e.tipo || 'Sin tipo')}</b>` };
      case 'marca': {
        const lg = e.marca && window.marcaIco ? window.marcaIco(e.marca) : '';
        return { clave: 'm:' + normE(e.marca), orden: normE(e.marca) || '~', cab: (lg ? `<span class="marca-sola" aria-hidden="true">${lg}</span>` : '') + `<b>${esH(e.marca || 'Sin marca')}</b>` };
      }
      case 'estado': {
        const x = { asignado: ['Asignados a personas', 'persona', 'disco'], recibido: ['En Recibidos', 'recibidos', 'org'], bodega: ['En bodega', 'bolsa', 'pend'] }[e.estado] || ['Otros', 'otro', 'pend'];
        return { clave: 'e:' + e.estado, orden: ORDEN_EST[e.estado] || 9, cab: icoG(x[1], x[2]) + `<b>${esH(x[0])}</b>` };
      }
      case 'persona':
        if (e.estado === 'asignado' && e.asignadoA) return { clave: 'p:' + normE(e.asignadoA), orden: normE(e.asignadoA), cab: icoG('persona', 'disco') + `<b>${esH(e.asignadoA)}</b>` };
        return e.estado === 'recibido' ? { clave: 'p:~rec', orden: '~1', cab: icoG('recibidos', 'org') + '<b>En Recibidos (nadie lo tiene)</b>' }
          : { clave: 'p:~bod', orden: '~2', cab: icoG('bolsa', 'pend') + '<b>En bodega (nadie lo tiene)</b>' };
      case 'mtto': {
        const m = mesesDesdeMtto(e);
        const g = m == null ? [0, 'Sin mantenimiento anotado', 'peligro'] : m >= MESES_MTTO ? [1, `Hace ${MESES_MTTO} meses o m\u00e1s`, 'peligro'] : m >= 3 ? [2, 'Entre 3 y 6 meses', 'org'] : [3, 'En los \u00faltimos 3 meses', 'disco'];
        return { clave: 'mt:' + g[0], orden: g[0], cab: icoG('mantenimiento', g[2]) + `<b>${esH(g[1])}</b>` };
      }
      case 'sede': return { clave: 's:' + sedeDe(e), orden: SEDES.indexOf(sedeDe(e)), cab: icoG('inicio', 'pend') + `<b>Sede ${esH(sedeDe(e))}</b>` };
      default: return { clave: '', orden: 0, cab: '' };
    }
  }
  /** Lo que se ve a la derecha del t\u00edtulo del grupo: c\u00f3mo est\u00e1n sus equipos (o de qu\u00e9 tipo son, si ya se agrup\u00f3 por estado). */
  function subGrupo(items) {
    const cuenta = (claves, nombre) => { const m = new Map(); items.forEach(e => { const k = claves(e); m.set(k, (m.get(k) || 0) + 1); }); return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${nombre(k, n)}`).join(' \u00b7 '); };
    if (agrActual() === 'estado' || agrActual() === 'persona') return cuenta(e => e.tipo || 'Otro', k => k.toLowerCase());
    return cuenta(e => e.estado, (k, n) => ({ asignado: n === 1 ? 'asignado' : 'asignados', bodega: 'en bodega', recibido: 'en Recibidos' }[k] || k));
  }
  function htmlGruposEq(vis, pintarCard) {
    const ag = agrActual();
    if (ag === 'todo') return `<div class="list">${vis.map(pintarCard).join('')}</div>`;
    const m = new Map();
    vis.slice().sort(ag === 'mtto' ? (a, b) => String(a.ultimoMtto || '').localeCompare(String(b.ultimoMtto || '')) || porEquipo(a, b) : porEquipo).forEach(e => {
      const g = grupoDe(e), x = m.get(g.clave) || Object.assign(g, { items: [] }); x.items.push(e); m.set(g.clave, x);
    });
    return Array.from(m.values()).sort((a, b) => (typeof a.orden === 'number' && typeof b.orden === 'number' ? a.orden - b.orden : String(a.orden).localeCompare(String(b.orden), 'es'))).map(g => {
      const k = ag + '|' + g.clave;
      return `<details class="grupo-veh grupo-eq" data-grupo="${esH(k)}"${gruposCerrados.has(k) ? '' : ' open'}><summary>${g.cab}<span class="n">${g.items.length}</span><span class="meta">${esH(subGrupo(g.items))}</span></summary><div class="list">${g.items.map(pintarCard).join('')}</div></details>`;
    }).join('');
  }

  /* ---------- datos derivados ---------- */
  const equipos = () => D().equipos.slice().sort((a, b) => String(a.serial).localeCompare(String(b.serial)));
  const eqPorId = id => window.UI.indice(D().equipos).get(id) || null;
  const hojaPorId = id => D().hojas.find(h => h.id === id) || null;
  const lista = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
  const devueltos = h => new Set(lista(h.devoluciones).flatMap(d => (Array.isArray(d.equipos) ? d.equipos : [])));
  const porDevolver = h => lista(h.equipos).filter(x => !devueltos(h).has(x.id));
  const estadoActa = h => (!lista(h.devoluciones).length ? 'entregada' : porDevolver(h).length ? 'parcial' : 'devuelta');
  const EST_ACTA = { entregada: ['Entregada', 's-disco'], parcial: ['Devolución parcial', 's-org'], devuelta: ['Devuelta', 's-pend'] };
  const hojasDe = id => D().hojas.filter(h => lista(h.equipos).some(x => x.id === id)).sort((a, b) => String(b.en).localeCompare(String(a.en)));
  const pend = e => (e && e.pendientes && typeof e.pendientes === 'object' ? e.pendientes : {});
  const historial = e => lista(e.historial);
  const conPaso = (e, paso) => historial(e).concat([Object.assign({ fecha: hoy(), por: persona().nombre }, paso)]);
  const porRevisar = () => D().hojas.filter(h => h.revision === 'pendiente').sort((a, b) => String(a.en).localeCompare(String(b.en)));
  const conProblema = () => D().hojas.filter(h => h.revision === 'problema');
  const tareasPend = () => D().tareasEq.filter(t => t.estado === 'pendiente').sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const recibidos = () => equipos().filter(e => e.estado === 'recibido');
  const dias = f => A().diasHasta(f);
  const viejoMtto = e => { const d = dias(e.ultimoMtto); return d == null || d < -180; };
  /* ciclo de vida: baja, verificación y garantía */
  const activos = () => equipos().filter(e => e.estado !== 'baja');
  const deBaja = () => equipos().filter(e => e.estado === 'baja');
  const bajaDe = e => (e && e.bajaPedida && typeof e.bajaPedida === 'object' ? e.bajaPedida : null);
  /** Bajas pedidas que esperan a la Jefe (solo cuentan los equipos que siguen en bodega o en Recibidos). */
  const bajasPend = () => equipos().filter(e => ['bodega', 'recibido'].includes(e.estado) && bajaDe(e)).sort((a, b) => String(bajaDe(a).en).localeCompare(String(bajaDe(b).en)));
  const sinVerificar = e => { const d = dias(e.verificadoEn); return d == null || d < -180; };
  const garantiaPronto = e => { const d = dias(e.garantiaHasta); return d != null && d >= 0 && d <= 30; };
  const textoGarantia = e => { const d = dias(e.garantiaHasta); return d == null ? '' : d < 0 ? `venció hace ${-d} días` : d === 0 ? 'vence hoy' : `vence en ${d} días`; };
  const numActa = h => 'AC-' + String(h.numero || 0).padStart(4, '0');
  /** Personas con equipos o actas. Se agrupan por cédula (dos personas pueden llamarse igual). */
  function personas() {
    const m = new Map();
    const de = (nombre, cedula) => {
      const n = String(nombre || '').trim(), c = String(cedula || '').replace(/\D/g, '');
      if (!n || /^bodega$/i.test(n)) return null;
      const k = c || 'n:' + n.toLowerCase();
      if (!m.has(k)) m.set(k, { clave: k, nombre: n, cedula: c, equipos: [], hojas: [] });
      return m.get(k);
    };
    D().hojas.forEach(h => { const p = de(h.persona, h.cedula); if (p) p.hojas.push(h); });
    D().equipos.forEach(e => { if (e.estado === 'asignado') { const p = de(e.asignadoA, e.asignadoCedula); if (p) p.equipos.push(e); } });
    return Array.from(m.values()).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }
  function resumen() {
    const es = D().equipos;
    const mias = (esEncargado() ? recibidos().length + tareasPend().length + conProblema().length : 0) + (apruebaBajas() ? bajasPend().length : 0) + (revisaActas() ? porRevisar().filter(h => h.porRol !== miRol()).length : 0);
    return {
      asignados: es.filter(e => e.estado === 'asignado').length, bodega: es.filter(e => e.estado === 'bodega').length,
      recibidos: es.filter(e => e.estado === 'recibido').length, actas: porRevisar().length,
      tareas: tareasPend().length, atrasadas: tareasPend().filter(t => String(t.fecha) < hoy()).length, mias
    };
  }

  /* ---------- pintar ---------- */
  function secciones() {
    if (esGerente()) return [['resumen', 'Resumen']];
    if (soloVer()) return [['resumen', 'Resumen'], ['consultar', 'Consultar'], ['equipos', 'Equipos'], ['actas', 'Actas'], ['agenda', 'Agenda'], ['personas', 'Personas']];
    const s = [['hacer', 'Lo que me toca'], ['equipos', 'Equipos'], ['actas', 'Actas'], ['agenda', 'Agenda'], ['personas', 'Personas']];
    if (esJefe()) s.push(['resumen', 'Resumen'], ['consultar', 'Consultar']);
    else if (esSoporte() || esEncargado()) s.push(['consultar', 'Consultar']);
    return s;
  }
  /** Excel de Equipos: la lista de equipos y las actas de entrega (sin cédulas ni firmas: esos datos se quedan en la app). */
  async function descargarExcel(b) {
    if (b) b.disabled = true;
    try {
      const gen = `Generado el ${A().hoyISO()}.`, f = window.UI.fechaLocal, E = window.Excel;
      const equipos = D().equipos.filter(pasaSede).slice().sort((x, y) => String(x.serial).localeCompare(String(y.serial))).map(e => ({ Serial: e.serial, Sede: sedeDe(e), Tipo: e.tipo, Marca: e.marca, Modelo: e.modelo, Estado: (EST[e.estado] || [e.estado])[0],
        'Asignado a': e.asignadoA || '', Proyecto: e.proyecto || '', 'Último mantenimiento': e.ultimoMtto || '', 'Último backup': e.ultimoBackup || '', 'Última verificación': e.verificadoEn || '',
        'Fecha de compra': e.fechaCompra || '', 'Garantía hasta': e.garantiaHasta || '', Proveedor: e.proveedor || '', Costo: Number(e.costo) || 0,
        'Motivo de la baja': e.estado === 'baja' && bajaDe(e) ? `${MOTIVO_BAJA[bajaDe(e).motivo] || bajaDe(e).motivo}: ${bajaDe(e).nota}` : '', Observaciones: e.obs || '' }));
      const actas = D().hojas.filter(pasaSede).slice().sort((x, y) => Number(y.numero) - Number(x.numero)).map(h => ({ 'Acta N.°': Number(h.numero) || 0, Sede: sedeDe(h), Fecha: f(h.en, false) || h.fecha || '', 'Recibió': h.persona, Proyecto: h.proyecto || '',
        'Equipos entregados': lista(h.equipos).map(x => `${x.serial} (${x.tipo})`).join(', '), 'Otros elementos': lista(h.otros).map(x => `${x.nombre} x${x.cantidad}`).join(', '), 'Devoluciones': lista(h.devoluciones).length,
        'Revisión': ({ pendiente: 'Por revisar', ok: 'Bien', problema: 'Con problema' })[h.revision] || h.revision, 'Nota de la revisión': h.notaRevision || '', Entregó: h.encargado || h.por || '' }));
      await E.descargar({ archivo: `Equipos ${A().hoyISO()}`, hojas: [
        E.deObjetos('Equipos', 'Equipos', `Cada equipo con su estado, a quién está asignado, su último mantenimiento, backup y verificación, su compra y garantía, y el motivo si está de baja. ${gen}`, equipos),
        E.deObjetos('Actas de entrega', 'Actas de entrega', `Cada acta con lo que se entregó y cómo salió la revisión. No trae cédulas ni firmas. ${gen}`, actas)] });
      A().toast('Listo: Excel descargado');
    } catch (e) { A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.'); }
    finally { if (b) b.disabled = false; }
  }
  $('btnExcelEq').addEventListener('click', e => descargarExcel(e.currentTarget));
  window.addEventListener('app:persona-cambio', () => { vistaEq = ''; buscar = tipoEq = buscarActa = buscarPers = ''; filtroSede = 'todas'; perRes = 'mes'; diaRes = ''; desdeRes = ''; hastaRes = ''; detReg = null; rolPintado = ''; });
  /** Filtro de sede (para quien ve las 3 sedes) o etiqueta «Solo tu sede» (para el Encargado de una sola sede). */
  function htmlFiltroSede() {
    if (!veTodasSedes()) return `<div class="solo-sede">${A().pill('Solo tu sede: ' + sedeDe(persona()), 's-disco')}</div>`;
    const as = activos();
    const ops = [['todas', 'Todas las sedes', as.length]].concat(SEDES.map(s => [s, s, as.filter(e => sedeDe(e) === s).length]));
    return window.UI.selectDesp({ etiqueta: 'Sede', id: 'eqSedeSel', aria: 'Filtrar por sede', ops: ops.map(([k, t, n]) => ({ k, t, n })), actual: filtroSede, attrs: 'data-sede-sel' });
  }
  /** Tarjetas «Cómo está cada sede» (para quien ve las 3 sedes): tocar una abre los equipos de esa sede. */
  function tarjetasSede() {
    if (!veTodasSedes()) return '';
    const todos = equipos();
    return `<div class="section-label">Cómo está cada sede</div><div class="resumen-grid">${SEDES.map(s => {
      const ls = todos.filter(e => sedeDe(e) === s);
      const bod = ls.filter(e => e.estado === 'bodega').length, asig = ls.filter(e => e.estado === 'asignado').length;
      const rec = ls.filter(e => e.estado === 'recibido').length, baj = ls.filter(e => e.estado === 'baja').length;
      return `<div class="card card-sede clic" data-sede-ir="${esH(s)}" role="button" tabindex="0" aria-label="Ver los equipos de ${esH(s)}"><b>${esH(s)}</b><span class="rm-n">${bod + asig + rec}</span>
        <span class="meta">${bod} en bodega · ${asig} ${asig === 1 ? 'asignado' : 'asignados'}</span>
        <span class="meta">${rec} en Recibidos · ${baj} de baja</span></div>`;
    }).join('')}</div>`;
  }
  function asegurarRol() {
    const p = persona();
    if (!p) return false;
    const claveP = p.rol + '/' + p.correo;
    if (rolPintado !== claveP) { rolPintado = claveP; seccion = secciones()[0][0]; buscar = tipoEq = buscarActa = buscarPers = vistaEq = ''; filtroSede = 'todas'; perRes = 'mes'; diaRes = ''; desdeRes = ''; hastaRes = ''; detReg = null; }
    return true;
  }
  function pintar() {
    const App = A(), S = App.S;
    if (!asegurarRol()) return;
    const f = S.filtro.equipos;
    if (['asignado', 'bodega', 'recibido'].includes(f)) seccion = 'equipos';
    if (f === 'actas') seccion = 'actas';
    if (!secciones().some(x => x[0] === seccion)) seccion = secciones()[0][0];
    const n = resumen();
    App.tablero('equipos', [
      { k: 'e-asig', n: n.asignados, lbl: 'Asignados', icono: 'persona', tono: 'disco', filtro: 'asignado' },
      { k: 'e-bod', n: n.bodega, lbl: 'En bodega', icono: 'bolsa', filtro: 'bodega' },
      { k: 'e-rec', n: n.recibidos, lbl: 'En Recibidos', icono: 'recibidos', tono: 'org', filtro: 'recibido' },
      { k: 'e-act', n: n.actas, lbl: 'Actas por revisar', icono: 'hojas', tono: 'peligro', filtro: 'actas' }
    ]);
    $('eqSecciones').innerHTML = secciones().map(([k, t]) => `<button type="button" class="chip" data-sec="${k}" aria-pressed="${seccion === k}">${esH(t)}${k === 'hacer' && n.mias ? ` <span class="n">${n.mias}</span>` : ''}</button>`).join('');
    $('eqBotones').hidden = !esEncargado();
    $('btnNuevoEq').hidden = !esEncargado();
    $('btnExcelEq').hidden = esGerente();
    const c = $('eqContenido');
    if (['equipos', 'hojas', 'tareasEq'].some(App.cargando)) { UI.poner(c, UI.esqueleto(3)); return; }
    $('vEquipos').classList.toggle('ancha', seccion === 'consultar');
    const controlSede = (seccion === 'consultar' || esGerente()) ? '' : htmlFiltroSede();
    if (UI.poner(c, controlSede + ({ hacer: htmlHacer, equipos: () => htmlEquipos(f), actas: () => htmlActas(f), agenda: htmlAgenda, personas: htmlPersonas, resumen: htmlResumen, consultar: htmlConsultar })[seccion]())) window.llenarIconos(c);
  }
  const boton = (acc, txt, icono, id, clase, extra) => `<button class="btn ${clase || 'small'}" type="button" data-accion="${acc}" data-id="${esH(id)}"${extra || ''}>${icono ? `<span data-ico="${icono}"></span>` : ''}${esH(txt)}</button>`;
  const firma = s => (typeof s === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(s) ? s : '');
  const seriales = h => lista(h.equipos).map(x => x.serial).join(', ');

  /* --- Lo que me toca --- */
  const botonVerificar = clase => boton('verificar', 'Verificar equipos', 'codigo', '', clase || 'small');
  /** Una baja pedida: la Jefe la aprueba o no; el Encargado ve que sigue esperando. */
  function tarjetaBaja(e) {
    const b = bajaDe(e);
    return `<div class="card tarea st-org">
      <div class="eq-fila">${placaEq(e)}<div class="tarea-t"><b><span class="serial-chip">${esH(e.serial)}</span> ${esH(e.tipo)} ${esH(e.marca)} ${esH(e.modelo)}</b>
        <span class="meta">${esH(MOTIVO_BAJA[b.motivo] || b.motivo)}: ${esH(b.nota)}</span><span class="meta">La pidió ${esH(b.por)} · ${esH(A().fechaCorta(b.en))} · ${esH(quienTiene(e))}</span></div></div>
      <div class="tarea-pie">${apruebaBajas() ? boton('aprobarbaja', 'Aprobar la baja', 'check', e.id, 'primary small') + boton('noaprobarbaja', 'No aprobar', 'x', e.id, 'small') : A().pill('Esperando a la Jefe', 's-org', 'reloj')}${boton('ver', 'Hoja de vida', '', e.id, 'ghost small')}</div>
    </div>`;
  }
  function htmlHacer() {
    let h = '';
    if (programa()) h += `<div class="barra-botones">${botonVerificar('small')}</div>`;
    if (esEncargado() || apruebaBajas()) {
      const bs = bajasPend().filter(pasaSede);
      if (bs.length) h += `<div class="section-label">${apruebaBajas() ? 'Bajas por aprobar' : 'Bajas que pediste (esperan a la Jefe)'} (${bs.length})</div><div class="list">${bs.map(tarjetaBaja).join('')}</div>`;
    }
    if (esEncargado()) {
      const rs = recibidos().filter(pasaSede), ts = tareasPend().filter(pasaSede), ps = conProblema().filter(pasaSede);
      h += `<div class="section-label">Recibidos: mantenimiento y backup (${rs.length})</div>`;
      h += rs.length ? `<div class="list">${rs.map(tarjetaRecibido).join('')}</div>` : '<p class="meta">No hay equipos en Recibidos.</p>';
      if (ps.length) h += `<div class="section-label">Actas con problema (${ps.length})</div><div class="list">${ps.map(tarjetaActa).join('')}</div>`;
      h += `<div class="section-label">Agenda (${ts.length})</div>`;
      h += ts.length ? `<div class="list">${ts.map(tarjetaTarea).join('')}</div>` : '<p class="meta">No hay tareas programadas.</p>';
    }
    if (revisaActas()) {
      const ps = porRevisar().filter(pasaSede);
      h += `<div class="section-label">Actas por revisar (${ps.length})</div>`;
      h += ps.length ? `<div class="list">${ps.map(tarjetaActa).join('')}</div>` : '<p class="meta">Todas las actas están revisadas.</p>';
    }
    if (esSoporte()) {
      h += `<div class="barra-botones">${boton('programar', 'Programar mantenimiento o backup', 'programar', '', 'primary')}</div>`;
      const mias = tareasPend().filter(t => t.pidio === persona().nombre && pasaSede(t));
      h += `<div class="section-label">Lo que le programaste al Encargado (${mias.length})</div>`;
      h += mias.length ? `<div class="list">${mias.map(tarjetaTarea).join('')}</div>` : '<p class="meta">No tienes tareas programadas pendientes.</p>';
      if (!revisaActas()) h += '<p class="meta">Las actas las revisa el Soporte encargado de actas.</p>';
    }
    return h || UI.vacio('checkCirculo', 'Nada pendiente', '');
  }
  function tarjetaRecibido(e) {
    const p = pend(e), listo = !p.mtto && !p.backup;
    const bts = esEncargado() ? (p.mtto ? boton('mtto', 'Mantenimiento hecho', 'mantenimiento', e.id, 'primary small') : '') + (p.backup ? boton('backup', 'Backup hecho', 'backup', e.id, p.mtto ? 'small' : 'primary small') : '') +
      (listo && !bajaDe(e) ? boton('abodega', 'Pasar a bodega', 'bolsa', e.id, 'primary small') + boton('entregar', 'Entregar', 'entrega', e.id, 'small') : '') : '';
    return `<div class="card tarea st-org">
      <div class="eq-fila">${placaEq(e)}<div class="tarea-t"><b><span class="serial-chip">${esH(e.serial)}</span> ${esH(e.tipo)} ${esH(e.marca)} ${esH(e.modelo)}</b>
        <span class="meta">Lo trajo ${esH(e.asignadoA || 'alguien')}${e.obs ? ' · ' + esH(e.obs) : ''}</span>${lineaEspera(e)}</div></div>
      <span class="docs">${pillSede(e)}${A().pill(p.mtto ? 'Falta mantenimiento' : 'Mantenimiento listo', p.mtto ? 's-org' : 's-disco', p.mtto ? 'mantenimiento' : 'check')}${A().pill(p.backup ? 'Falta backup' : 'Backup listo', p.backup ? 's-org' : 's-disco', p.backup ? 'backup' : 'check')}</span>
      <div class="tarea-pie">${bts}${boton('ver', 'Hoja de vida', '', e.id, 'ghost small')}</div>
    </div>`;
  }
  function tarjetaActa(h) {
    const r = REV[h.revision] || REV.pendiente, f = firma(h.firmaPersona), ea = EST_ACTA[estadoActa(h)];
    let bts = '';
    if (puedeRevisar(h)) bts += boton('revisar', 'Revisar el acta', 'check', h.id, 'primary small');
    if (h.revision === 'problema' && esEncargado()) bts += boton('corregir', 'Corregir', 'lapiz', h.id, 'primary small');
    const ultimaDev = lista(h.devoluciones).slice(-1)[0];
    return `<div class="card tarea st-${h.revision === 'problema' ? 'peligro' : h.revision === 'ok' ? 'disco' : 'org'}">
      <div class="nov-fila">${f ? `<img class="firma-mini" src="${esH(f)}" alt="Firma de ${esH(h.persona)}">` : ''}
        <div class="tarea-t"><b>Acta ${esH(numActa(h))}: ${esH(h.persona)}</b><span class="meta">${esH(seriales(h))} · entregado el ${esH(A().fechaCorta(h.fecha))}${h.cedula ? ' · C.C. ' + esH(h.cedula) : ''}</span>
        ${ultimaDev ? `<span class="meta">Devolución: ${esH(A().fechaCorta(ultimaDev.fecha))}</span>` : ''}${h.notaRevision ? `<span class="meta">Problema: ${esH(h.notaRevision)}</span>` : ''}</div></div>
      <span class="docs">${veTodasSedes() ? pillSede(h) : ''}${A().pill(ea[0], ea[1])}${bts ? '' : A().pill(r[0], r[1], r[2])}</span>
      <div class="tarea-pie">${bts}${boton('veracta', 'Ver acta', '', h.id, 'ghost small')}</div>
    </div>`;
  }
  function tarjetaTarea(t) {
    const e = eqPorId(t.equipoId), atrasada = t.estado === 'pendiente' && String(t.fecha) < hoy();
    return `<div class="card tarea st-${t.estado === 'hecha' ? 'disco' : atrasada ? 'peligro' : 'org'}">
      <div class="eq-fila">${e ? placaEq(e) : ''}<div class="tarea-t"><b>${esH(TIPO_TAREA[t.tipo] || 'Tarea')}: <span class="serial-chip">${esH(t.serial)}</span>${e ? ' ' + esH(e.tipo) + ' ' + esH(e.marca) : ''}</b>
        <span class="meta">${atrasada ? 'Era para el ' : 'Para el '}${esH(A().fechaCorta(t.fecha))} · la pidió ${esH(t.pidio)}</span>${t.nota ? `<span class="meta">${esH(t.nota)}</span>` : ''}
        ${t.estado === 'hecha' ? `<span class="meta">Hecha por ${esH(t.hechaPor)}${t.resultado ? ': ' + esH(t.resultado) : ''}</span>` : ''}</div></div>
      <div class="tarea-pie">${t.estado === 'pendiente' && esEncargado() ? boton('hecha', 'Marcar hecha', 'check', t.id, 'primary small') : A().pill(t.estado === 'hecha' ? 'Hecha' : atrasada ? 'Atrasada' : 'Pendiente', t.estado === 'hecha' ? 's-disco' : atrasada ? 's-peligro' : 's-org')}${e ? boton('ver', 'Hoja de vida', '', e.id, 'ghost small') : ''}</div>
    </div>`;
  }
  const quienTiene = e => (e.estado === 'baja' ? 'Retirado (de baja)' : e.estado === 'bodega' ? 'En bodega' : e.estado === 'recibido' ? `En Recibidos (lo trajo ${e.asignadoA || 'alguien'})` : e.asignadoA || 'Sin asignar');

  /* --- Equipos --- */
  const buscador = (id, valor, ph, aria) => `<input class="search" id="${id}" type="search" placeholder="${esH(ph)}" autocomplete="off" aria-label="${esH(aria)}" value="${esH(valor)}">`;
  const duenosPorEq = () => { const m = new Map(); personas().forEach(p => p.equipos.forEach(x => m.set(x.id, p))); return m; };
  const cardEquipo = (e, duenos) => {
    const App = A(), st = EST[e.estado] || ['Sin estado', 'none', 'pend'], b = bajaDe(e), enBaja = e.estado === 'baja';
    const dueno = e.estado === 'asignado' ? (duenos ? duenos.get(e.id) : personas().find(p => p.equipos.some(y => y.id === e.id))) : null;
    let principal = '';
    if (esEncargado() && !enBaja) {
      if (e.estado === 'bodega' && !b) principal = boton('entregar', 'Entregar', 'entrega', e.id, 'primary small');
      else if (e.estado === 'asignado' && dueno) principal = boton('devolver', 'Recibir', 'devolucion', '', 'primary small', ` data-clave="${esH(dueno.clave)}"`);
    }
    const mas = [boton('ver', 'Hoja de vida', '', e.id, 'ghost small')];
    if (esEncargado() && !enBaja) {
      if (e.estado === 'recibido' && pend(e).mtto) mas.push(boton('mtto', 'Mantenimiento hecho', 'mantenimiento', e.id, 'ghost small'));
      if (e.estado === 'recibido' && pend(e).backup) mas.push(boton('backup', 'Backup hecho', 'backup', e.id, 'ghost small'));
      if (e.estado === 'recibido' && !pend(e).mtto && !pend(e).backup && !b) mas.push(boton('abodega', 'Pasar a bodega', 'bolsa', e.id, 'ghost small'));
      mas.push(boton('datoscompra', 'Compra y garantía', 'lapiz', e.id, 'ghost small'));
      if (['bodega', 'recibido'].includes(e.estado) && !b) mas.push(boton('pedirbaja', apruebaBajas() ? 'Dar de baja' : 'Pedir la baja', 'borrar', e.id, 'ghost small'));
    }
    if (apruebaBajas() && !enBaja) mas.push(boton('cambiarsede', 'Cambiar de sede', 'flecha', e.id, 'ghost small'));
    if (apruebaBajas() && b && !enBaja) mas.push(boton('aprobarbaja', 'Aprobar la baja', 'check', e.id, 'ghost small'), boton('noaprobarbaja', 'No aprobar', 'x', e.id, 'ghost small'));
    if (programa() && !enBaja) mas.push(boton('programar', 'Programar tarea', 'programar', e.id, 'ghost small'));
    const menuMas = mas.length > 1
      ? `<details class="menu-mas"><summary class="btn ghost small">Más</summary><div class="menu-mas-lista">${mas.join('')}</div></details>`
      : mas[0];
    return `<div class="card eq-card st-${st[2]}" data-id="${esH(e.id)}">
        <div class="card-head"><button type="button" class="eq-ver" data-accion="ver" data-id="${esH(e.id)}"><span class="cab">${placaEq(e)}<span class="card-title"><small>${esH(e.serial)}</small><span class="eq-desc">${esH(descEq(e))}</span></span></span></button>${App.pill(st[0], st[1])}</div>
        <span class="facts"><span>${window.ico('persona')} <b>${esH(quienTiene(e))}</b></span>${e.proyecto ? `<span>${esH(e.proyecto)}</span>` : ''}</span>
        ${enBaja ? '' : `<span class="eq-lineas">${e.estado === 'recibido' ? lineaEspera(e) : ''}${lineaMtto(e)}</span>`}
        <span class="docs">${pillSede(e)}${e.estado === 'recibido' && pend(e).mtto ? App.pill('Falta mantenimiento', 's-org', 'mantenimiento') : ''}${e.estado === 'recibido' && pend(e).backup ? App.pill('Falta backup', 's-org', 'backup') : ''}${!enBaja && b ? App.pill('Baja pedida', 's-org', 'aviso') : ''}${!enBaja && garantiaPronto(e) ? App.pill('Garantía ' + textoGarantia(e), 's-warn', 'aviso') : ''}${enBaja && b ? App.pill(MOTIVO_BAJA[b.motivo] || 'De baja', 's-warn', 'aviso') : ''}</span>
        ${e.obs ? `<span class="meta">${esH(e.obs)}</span>` : ''}
        <div class="tarea-pie">${principal}${menuMas}</div>
      </div>`;
  };
  /** «De baja»: los equipos retirados quedan fuera de las cifras y de la lista; su hoja de vida se sigue pudiendo abrir. */
  function seccionBaja(f, q) {
    if (['asignado', 'bodega', 'recibido'].includes(f) || vistaEq) return '';
    const bs = deBaja().filter(e => pasaSede(e) && coincideEq(e, q));
    if (!bs.length) return '';
    const abierta = bajasAbiertas || !!q;
    return `<div class="section-label">De baja (${bs.length})</div>` + (abierta ? `<div class="list">${bs.map(e => cardEquipo(e)).join('')}</div>` : '') +
      (q ? '' : `<div class="barra-botones">${boton('verbaja', abierta ? 'Ocultar los de baja' : 'Ver los de baja', abierta ? 'arriba' : 'abajo', '', 'ghost small')}</div>`);
  }
  function htmlEquipos(f) {
    const q = buscar.trim();
    // El tablero (Asignados, En bodega, En Recibidos) y «Mostrar» son el mismo filtro: si se toca una cifra, manda la cifra.
    if (ESTADOS_TABLERO.includes(f)) vistaEq = '';
    const mostrar = ESTADOS_TABLERO.includes(f) ? f : vistaEq;
    const enSede = activos().filter(e => pasaSede(e) && coincideEq(e, q));
    const base = enSede.filter(e => pasaMostrar(e, mostrar));
    const vis = tipoEq ? base.filter(e => e.tipo === tipoEq) : base;
    const tipos = Array.from(new Set(base.map(e => e.tipo).concat(tipoEq ? [tipoEq] : []))).sort((a, b) => String(a).localeCompare(String(b)));
    const rotuloEstado = { asignado: 'Asignados', bodega: 'En bodega', recibido: 'En Recibidos' }[f] || (MOSTRAR.find(([k]) => k === vistaEq && k) || [])[1];
    const filtros = [veTodasSedes() && filtroSede !== 'todas' ? filtroSede : '', rotuloEstado, tipoEq].filter(Boolean);
    let h = `<div class="con-scan"><input class="search" id="qEq" type="search" placeholder="Buscar serial, persona o modelo" autocomplete="off" aria-label="Buscar equipo" value="${esH(buscar)}"><button type="button" class="btn-scan" data-accion="escanear" data-id="" aria-label="Escanear el serial con la cámara" title="Escanear el serial"><span data-ico="codigo"></span></button></div>`;
    const xbd = window.ExcelBD.html(cfgEquipos());
    h += xbd
      ? (puedeInforme() ? xbd.replace('</div>', `${btnInforme()}</div>`) : xbd)
      : (puedeInforme() ? `<div class="row acciones-inv">${btnInforme()}</div>` : '');
    if (programa()) h += `<div class="barra-botones">${botonVerificar('small')}</div>`;
    // Tres desplegables en una barra: qué tipo, qué mostrar y cómo agruparlos.
    const despTipo = (tipos.length > 1 || tipoEq) ? window.UI.filtroDesp({ etiqueta: 'Tipo', id: 'eqTipoSel', aria: 'Filtrar por tipo de equipo', actual: tipoEq, attrs: 'data-tipoeq-sel',
      ops: [{ k: '', t: 'Todos los tipos', n: base.length }].concat(tipos.map(t => ({ k: t, t, n: base.filter(e => e.tipo === t).length }))) }) : '';
    const despMostrar = window.UI.filtroDesp({ etiqueta: 'Mostrar', id: 'eqMostrarSel', aria: 'Mostrar según dónde está o su mantenimiento', actual: mostrar, attrs: 'data-mostrar-sel',
      ops: MOSTRAR.map(([k, t]) => ({ k, t, n: enSede.filter(e => pasaMostrar(e, k)).length })).filter(o => !o.k || o.n || o.k === mostrar) });
    const despAgr = window.UI.selectDesp({ etiqueta: 'Agrupar por', id: 'eqAgruparSel', aria: 'Agrupar los equipos', actual: agrActual(), attrs: 'data-agrupar-sel',
      ops: AGRUPAR_EQ.filter(([k]) => k !== 'sede' || veTodasSedes()).map(([k, t]) => ({ k, t })) });
    h += `<div class="filtros-barra eq-filtros">${despTipo}${despMostrar}${despAgr}</div>`;
    if (filtros.length) h += `<div class="filtro-activo"><span>Filtro: <b>${esH(filtros.join(' · '))}</b></span>${boton('quitarfiltro', 'Quitar', 'x', '', 'ghost small')}</div>`;
    if (veTodasSedes() && !f && !q && !tipoEq && filtroSede === 'todas') h += tarjetasSede();
    h += `<div class="count" aria-live="polite">${vis.length} de ${activos().length} equipos</div>`;
    if (!vis.length) return h + UI.vacio('equipos', 'No hay equipos con ese filtro', '') + (filtros.length || q ? `<div class="barra-botones">${boton('quitarfiltro', 'Quitar filtro', 'x', '', 'primary', ' data-modo="todo"')}</div>` : '') + seccionBaja(f, q);
    const duenos = duenosPorEq();
    return h + htmlGruposEq(vis, e => cardEquipo(e, duenos)) + seccionBaja(f, q);
  }
  /* --- Actas --- */
  function htmlActas(f) {
    const q = buscarActa.trim().toLowerCase();
    const hs = D().hojas.filter(pasaSede).slice().sort((a, b) => String(b.en).localeCompare(String(a.en))).filter(h => !q || [numActa(h), h.persona, h.cedula, seriales(h), h.proyecto, sedeDe(h)].join(' ').toLowerCase().includes(q));
    const ps = hs.filter(h => h.revision !== 'ok'), ok = hs.filter(h => h.revision === 'ok');
    let h = buscador('qAc', buscarActa, 'Buscar persona, serial o número de acta', 'Buscar acta');
    if (q && !hs.length) return h + UI.vacio('hojas', 'No hay actas con esa búsqueda', '') + `<div class="barra-botones">${boton('quitarfiltro', 'Quitar búsqueda', 'x', '', 'primary', ' data-modo="actas"')}</div>`;
    h += f === 'actas' ? '<p class="meta">Mostrando primero las actas por revisar.</p>' : '';
    h += `<div class="section-label">Por revisar o con problema (${ps.length})</div>` + (ps.length ? `<div class="list">${ps.map(tarjetaActa).join('')}</div>` : '<p class="meta">Ninguna.</p>');
    h += `<div class="section-label">Revisadas (${ok.length})</div>` + (ok.length ? `<div class="list">${ok.map(tarjetaActa).join('')}</div>` : '<p class="meta">Todavía no hay actas revisadas.</p>');
    return h;
  }
  /* --- Agenda --- */
  function htmlAgenda() {
    const h = programa() ? `<div class="barra-botones">${boton('programar', 'Programar mantenimiento o backup', 'programar', '', 'primary')}</div>` : '';
    const todasT = D().tareasEq.filter(pasaSede);
    if (!todasT.length) return h + UI.vacio('calendario', 'No hay tareas', 'Soporte o la Jefe le programan al Encargado los mantenimientos y backups.');
    // Pendientes en tres grupos: atrasadas, las de esta semana (hasta el domingo) y las de después. Las hechas, al final y plegadas.
    const ps = tareasPend().filter(pasaSede), hechas = todasT.filter(t => t.estado !== 'pendiente').sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const domingo = (7 - new Date().getDay()) % 7;
    const atras = ps.filter(t => String(t.fecha) < hoy()), semana = ps.filter(t => String(t.fecha) >= hoy() && dias(t.fecha) <= domingo);
    const despues = ps.filter(t => !atras.includes(t) && !semana.includes(t));
    const grupo = (rotulo, ts, vacio, clase) => `<div class="section-label${clase || ''}">${rotulo} (${ts.length})</div>` + (ts.length ? `<div class="list">${ts.map(tarjetaTarea).join('')}</div>` : `<p class="meta">${vacio}</p>`);
    return h + (atras.length ? grupo('Atrasadas', atras, '', ' atrasadas') : '') + grupo('Esta semana', semana, 'Nada para esta semana.') + grupo('Después', despues, 'Nada programado más adelante.')
      + (hechas.length ? `<div class="barra-botones">${boton('verhechas', hechasAbiertas ? 'Ocultar hechas' : `Ver hechas (${hechas.length})`, hechasAbiertas ? 'arriba' : 'abajo', '', 'ghost small')}</div>` + (hechasAbiertas ? `<div class="list">${hechas.map(tarjetaTarea).join('')}</div>` : '') : '');
  }
  /* --- Personas --- */
  function htmlPersonas() {
    const todas = personas().filter(p => !veTodasSedes() || filtroSede === 'todas' || p.equipos.some(pasaSede) || p.hojas.some(pasaSede)), q = buscarPers.trim().toLowerCase();
    if (!todas.length) return UI.vacio('persona', 'Nadie tiene equipos todavía', '');
    const ps = todas.filter(p => !q || [p.nombre, p.cedula, p.equipos.map(e => e.serial).join(' ')].join(' ').toLowerCase().includes(q));
    const caja = buscador('qPe', buscarPers, 'Buscar nombre, cédula o serial', 'Buscar persona');
    if (!ps.length) return caja + UI.vacio('persona', 'No hay nadie con esa búsqueda', '') + `<div class="barra-botones">${boton('quitarfiltro', 'Quitar búsqueda', 'x', '', 'primary', ' data-modo="personas"')}</div>`;
    return caja + `<div class="list">${ps.map(p => `<button type="button" class="card" data-accion="persona" data-clave="${esH(p.clave)}">
      <span class="card-head"><span class="card-title">${esH(p.nombre)}</span>${A().pill(`${p.equipos.length} ${p.equipos.length === 1 ? 'equipo' : 'equipos'}`, p.equipos.length ? 's-disco' : 'none', 'equipos')}</span>
      <span class="meta">${p.cedula ? 'C.C. ' + esH(p.cedula) + ' · ' : ''}${p.hojas.length} ${p.hojas.length === 1 ? 'acta' : 'actas'}${p.equipos.length ? ' · ' + esH(p.equipos.map(e => e.serial).join(', ')) : ''}</span>
      ${p.equipos.length ? `<span class="eq-minis">${p.equipos.map(e => `<span class="eq-mini-it" title="${esH(e.serial + ' · ' + descEq(e))}">${placaEq(e, true, 'eq-mini')}<span>${esH(e.tipo)}</span></span>`).join('')}</span>` : ''}
    </button>`).join('')}</div>`;
  }
  /* --- Resumen (Jefe y Gerente) --- */
  const fColEq = f => (window.Informes ? window.Informes.fechaCol(f) : String(f || '').slice(0, 10));
  const enPerEq = (f, r) => { const d = fColEq(f); return !!d && d >= r.desde && d <= r.hasta; };
  const garantia90 = e => { const d = dias(e.garantiaHasta); return d != null && d >= 0 && d <= 90; };
  function agruparEq(ls, claveFn) {
    const m = new Map();
    ls.forEach(e => {
      const k = claveFn(e) || 'Sin dato';
      let g = m.get(k);
      if (!g) { g = { etiqueta: k, items: [] }; m.set(k, g); }
      g.items.push(e);
    });
    return Array.from(m.values()).sort((a, b) => b.items.length - a.items.length || a.etiqueta.localeCompare(b.etiqueta, 'es'));
  }
  function abrirDetEquipos(titulo, ls, subExtra, sedeTxt, archivo, opts) {
    const o = opts || {};
    const ord = o.sinOrden ? ls.slice() : ls.slice().sort((a, b) => String(a.serial).localeCompare(String(b.serial)));
    window.Detalle.abrir({
      titulo,
      sub: `${subExtra} · ${sedeTxt} · ${ord.length} ${ord.length === 1 ? 'equipo' : 'equipos'}`,
      columnas: [
        { t: 'Serial', k: 'serial' }, { t: 'Tipo', k: 'tipo' }, { t: 'Marca y modelo', k: 'marca' },
        { t: 'Estado', k: 'estado' }, { t: 'Quién lo tiene', k: 'quien' }, { t: 'Proyecto', k: 'proyecto' },
        { t: 'Sede', k: 'sede' }, { t: 'Último mtto', k: 'mtto' }, { t: 'Garantía hasta', k: 'garantia' }
      ],
      filas: ord.map(e => {
        const st = EST[e.estado] || [e.estado, 'none', 'pend'];
        const extraSub = o.subFn ? o.subFn(e) : '';
        return {
          titulo: `${e.serial} · ${e.tipo} ${e.marca}${e.modelo ? ' ' + e.modelo : ''}`,
          sub: [extraSub, e.proyecto].filter(Boolean).join(' · '),
          quien: quienTiene(e),
          fecha: o.fechaFn ? o.fechaFn(e) : '',
          estado: st[0], estadoClase: st[1], tono: st[2],
          sede: 'Sede ' + sedeDe(e),
          raw: e,
          datos: { serial: e.serial, tipo: e.tipo, marca: `${e.marca || ''}${e.modelo ? ' ' + e.modelo : ''}`.trim(), estado: st[0], quien: quienTiene(e), proyecto: e.proyecto || '', sede: sedeDe(e), mtto: e.ultimoMtto || '', garantia: e.garantiaHasta || '' }
        };
      }),
      total: { etiqueta: 'Total equipos', valor: `${ord.length} ${ord.length === 1 ? 'equipo' : 'equipos'}` },
      abrir: e => ver(e),
      consultar: o.consultar || null,
      excel: { archivo }
    });
  }
  function abrirConsultarCon(preset) {
    if (!window.Consultar || !secciones().some(x => x[0] === 'consultar')) return;
    window.Consultar.fijar('equipos', Object.assign({ limpiar: true }, preset || {}));
    seccion = 'consultar';
    A().S.filtro.equipos = '';
    A().pintarTodo();
  }
  function htmlResumen() {
    const App = A(), Det = window.Detalle;
    detReg = Det.registro();
    const per = Det.rango(perRes, { dia: diaRes, desde: desdeRes, hasta: hastaRes });
    const sedeCons = veTodasSedes() ? (filtroSede === 'todas' ? '' : filtroSede) : sedeDe(persona());
    const irCons = extra => () => abrirConsultarCon({
      per: perRes, dia: diaRes, desde: desdeRes, hasta: hastaRes,
      valores: Object.assign({ sede: sedeCons }, extra || {})
    });
    const sedeTxt = !veTodasSedes() ? 'Sede ' + sedeDe(persona()) : filtroSede === 'todas' ? 'Todas las sedes' : 'Sede ' + filtroSede;
    const act = activos().filter(pasaSede), baj = deBaja().filter(pasaSede), hs = D().hojas.filter(pasaSede);
    const asigList = act.filter(e => e.estado === 'asignado'), bodList = act.filter(e => e.estado === 'bodega'), recList = act.filter(e => e.estado === 'recibido');
    const actasRev = hs.filter(h => h.revision === 'pendiente'), actasProb = hs.filter(h => h.revision === 'problema');
    const ts = tareasPend().filter(pasaSede), atr = ts.filter(t => String(t.fecha) < hoy()).length;

    const entPer = hs.filter(h => enPerEq(h.fecha || h.en, per)).map(h => ({ tipo: 'Entrega', fecha: h.fecha || fColEq(h.en), h, eqs: seriales(h) }));
    const devPer = hs.flatMap(h => lista(h.devoluciones).filter(d => enPerEq(d.fecha || d.en, per)).map(d => ({
      tipo: 'Devolución', fecha: d.fecha || fColEq(d.en), h,
      eqs: (Array.isArray(d.equipos) ? d.equipos : []).map(id => (eqPorId(id) || {}).serial || id).join(', ')
    })));
    const actasPerLista = entPer.concat(devPer).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

    const viejos = act.filter(viejoMtto);
    const sv = act.filter(sinVerificar);
    const g90 = act.filter(garantia90).sort((a, b) => String(a.garantiaHasta).localeCompare(String(b.garantiaHasta)));

    if (esGerente()) {
      const kMes = perRes === 'mesAnt' ? 'mesAnt' : 'mes';
      const perM = Det.rango(kMes, {});
      const actM = activos(), hsM = D().hojas;
      const asigM = actM.filter(e => e.estado === 'asignado'), bodM = actM.filter(e => e.estado === 'bodega');
      const revM = hsM.filter(h => h.revision === 'pendiente'), probM = hsM.filter(h => h.revision === 'problema');
      const entM = hsM.filter(h => enPerEq(h.fecha || h.en, perM));
      const devM = hsM.flatMap(h => lista(h.devoluciones).filter(d => enPerEq(d.fecha || d.en, perM)));
      const alDia = actM.length - actM.filter(viejoMtto).length;
      const pctMtto = actM.length ? Math.round((alDia / actM.length) * 100) : 100;
      const filasSede = SEDES.map(s => ({ etiqueta: s, valor: actM.filter(e => sedeDe(e) === s).length })).filter(f => f.valor > 0).sort((a, b) => b.valor - a.valor);
      let hg = puedeInforme() ? `<div class="row acciones-inv">${btnInforme()}</div>` : '';
      hg += `<div class="section-label">Resumen del mes</div>` + Det.periodosHtml(kMes, 'data-res-per', { soloMes: true })
        + `<p class="meta res-rango">${esH(perM.etiqueta)}</p>`;
      hg += `<div class="resumen-grid">
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: 'Equipos activos', valor: String(actM.length), valorMono: false, metas: [`${asigM.length} asignados · ${bodM.length} en bodega`] })}
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: `Actas ${perM.sufijo}`, valor: String(entM.length + devM.length), valorMono: false, metas: [`${entM.length} entregas · ${devM.length} devoluciones`] })}
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: 'Mantenimiento al día', valor: `${pctMtto}%`, valorMono: false, metas: [`${alDia} de ${actM.length} equipos`] })}
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: 'Actas por revisar', valor: String(revM.length), valorMono: false, extraHtml: probM.length ? App.pill(`${probM.length} con problema`, 's-peligro', 'aviso') : App.pill('Sin problemas', 's-disco', 'check') })}
      </div>`;
      hg += `<div class="section-label">Equipos activos por sede</div><div class="card">${Det.barrasHtml(filasSede, { fmt: v => `${v} ${v === 1 ? 'equipo' : 'equipos'}`, sinCantidad: true, vacio: 'Sin equipos registrados.' })}</div>`;
      return hg;
    }
    const idEqCard = detReg.poner(() => abrirDetEquipos('Equipos activos (hoy)', act, 'Foto de hoy', sedeTxt, 'Equipos activos'));
    const idActasPer = detReg.poner(() => Det.abrir({
      titulo: `Actas ${per.sufijo}`,
      sub: `${per.etiqueta} · ${sedeTxt} · ${actasPerLista.length} ${actasPerLista.length === 1 ? 'movimiento' : 'movimientos'} (${entPer.length} entregas · ${devPer.length} devoluciones)`,
      columnas: [
        { t: 'Acta', k: 'acta' }, { t: 'Tipo', k: 'tipo' }, { t: 'Fecha', k: 'fecha', tipo: 'fecha' },
        { t: 'Persona', k: 'persona' }, { t: 'Equipos', k: 'equipos' }, { t: 'Proyecto', k: 'proyecto' },
        { t: 'Revisión', k: 'rev' }, { t: 'Sede', k: 'sede' }
      ],
      filas: actasPerLista.map(x => {
        const rv = REV[x.h.revision] || [x.h.revision, 'none'];
        return {
          titulo: `${numActa(x.h)} · ${x.tipo}`,
          sub: [x.eqs, x.h.proyecto].filter(Boolean).join(' · '),
          quien: x.h.persona || 'Sin dato',
          fecha: App.fechaCorta(x.fecha),
          estado: rv[0], estadoClase: rv[1], tono: x.tipo === 'Entrega' ? 'disco' : 'listo',
          sede: 'Sede ' + sedeDe(x.h),
          raw: x.h,
          datos: { acta: numActa(x.h), tipo: x.tipo, fecha: x.fecha, persona: x.h.persona || '', equipos: x.eqs, proyecto: x.h.proyecto || '', rev: rv[0], sede: sedeDe(x.h) }
        };
      }),
      total: { etiqueta: 'Total del período', valor: `${actasPerLista.length} (${entPer.length} entregas · ${devPer.length} devoluciones)` },
      abrir: h => verActa(h),
      consultar: irCons({ tipo: 'entregas' }),
      excel: { archivo: `Actas ${per.clave}` }
    }));
    const idActasRev = detReg.poner(() => Det.abrir({
      titulo: 'Actas por revisar (hoy)',
      sub: `Foto de hoy · ${sedeTxt} · ${actasRev.length} por revisar${actasProb.length ? ` · ${actasProb.length} con problema aparte` : ''}`,
      columnas: [
        { t: 'Acta', k: 'acta' }, { t: 'Fecha', k: 'fecha', tipo: 'fecha' }, { t: 'Persona', k: 'persona' },
        { t: 'Equipos', k: 'equipos' }, { t: 'Proyecto', k: 'proyecto' }, { t: 'Revisión', k: 'rev' }, { t: 'Sede', k: 'sede' }
      ],
      filas: actasRev.map(h => {
        const rv = REV[h.revision] || ['Por revisar', 's-org'];
        return {
          titulo: `${numActa(h)} · ${h.persona}`,
          sub: [seriales(h), h.proyecto].filter(Boolean).join(' · '),
          quien: `Entregó ${h.encargado || h.por || 'Sin dato'}`,
          fecha: App.fechaCorta(h.fecha || h.en),
          estado: rv[0], estadoClase: rv[1], tono: 'org',
          sede: 'Sede ' + sedeDe(h),
          raw: h,
          datos: { acta: numActa(h), fecha: h.fecha || '', persona: h.persona || '', equipos: seriales(h), proyecto: h.proyecto || '', rev: rv[0], sede: sedeDe(h) }
        };
      }),
      total: { etiqueta: 'Por revisar', valor: `${actasRev.length} ${actasRev.length === 1 ? 'acta' : 'actas'}` },
      abrir: h => verActa(h),
      excel: { archivo: 'Actas por revisar' }
    }));
    const idAgenda = detReg.poner(() => Det.abrir({
      titulo: 'Agenda pendiente (hoy)',
      sub: `Foto de hoy · ${sedeTxt} · ${ts.length} ${ts.length === 1 ? 'tarea' : 'tareas'}${atr ? ` · ${atr} atrasadas` : ''}`,
      columnas: [
        { t: 'Fecha', k: 'fecha', tipo: 'fecha' }, { t: 'Serial', k: 'serial' }, { t: 'Tipo', k: 'tipo' },
        { t: 'Estado', k: 'estado' }, { t: 'Pidió', k: 'pidio' }, { t: 'Nota', k: 'nota' }, { t: 'Sede', k: 'sede' }
      ],
      filas: ts.map(t => {
        const e = eqPorId(t.equipoId), esAtr = String(t.fecha) < hoy();
        return {
          titulo: `${t.serial} · ${TIPO_TAREA[t.tipo] || t.tipo}`,
          sub: t.nota || '',
          quien: t.pidio ? `Pidió ${t.pidio}` : '',
          fecha: App.fechaCorta(t.fecha),
          estado: esAtr ? 'Atrasada' : 'Pendiente',
          estadoClase: esAtr ? 's-peligro' : 's-org',
          tono: esAtr ? 'peligro' : 'org',
          sede: 'Sede ' + sedeDe(t),
          raw: e,
          sinAbrir: !e,
          datos: { fecha: t.fecha || '', serial: t.serial, tipo: TIPO_TAREA[t.tipo] || t.tipo, estado: esAtr ? 'Atrasada' : 'Pendiente', pidio: t.pidio || '', nota: t.nota || '', sede: sedeDe(t) }
        };
      }),
      total: { etiqueta: 'Tareas pendientes', valor: `${ts.length}${atr ? ` (${atr} atrasadas)` : ''}` },
      abrir: e => { if (e) ver(e); },
      consultar: irCons({ tipo: 'tareas' }),
      excel: { archivo: 'Agenda equipos' }
    }));

    const opEq = (k, t, grupos, titBase, archBase, o) => {
      const op = o || {};
      return {
        k, t, lecturaEn: op.lecturaEn || 'de los equipos',
        filas: grupos.map(g => {
          const extra = {};
          if (k === 'tipo' && g.etiqueta) extra.tipoEq = g.etiqueta;
          else if (k === 'sede' && SEDES.includes(g.etiqueta)) extra.sede = g.etiqueta;
          else if (k === 'persona' && g.etiqueta && g.etiqueta !== 'Sin nombre') extra.persona = g.etiqueta;
          else if (k === 'proyecto' && g.etiqueta && g.etiqueta !== 'Sin proyecto') extra.proyecto = g.etiqueta;
          else if (k === 'estado' && /baja/i.test(g.etiqueta)) extra.tipo = 'bajas';
          return {
            etiqueta: g.etiqueta, valor: g.items.length, cantidad: g.items.length, tono: g.tono || op.tono,
            detId: detReg.poner(() => abrirDetEquipos(`${titBase} · ${g.etiqueta}`, g.items, op.subExtra || 'Foto de hoy', sedeTxt, `${archBase} ${g.etiqueta}`, Object.assign({}, op, { consultar: irCons(extra) })))
          };
        }),
        barraOpts: { fmt: v => `${v} ${v === 1 ? 'equipo' : 'equipos'}`, sinCantidad: true, unidad: ['equipo', 'equipos'], vacio: op.vacio || 'Sin equipos en esta categoría.' }
      };
    };

    let h = puedeInforme() ? `<div class="row acciones-inv">${btnInforme()}</div>` : '';
    h += `<div class="section-label">Período (para actas)</div>` + Det.periodosHtml(perRes, 'data-res-per', { dia: diaRes, desde: desdeRes, hasta: hastaRes, filtrarAttr: secciones().some(x => x[0] === 'consultar') ? 'data-res-filtrar="1"' : '' })
      + `<p class="meta res-rango">${esH(per.etiqueta)}</p>`;
    if ((esJefe() || esAdminRol()) && window.Cuadre && secciones().some(x => x[0] === 'consultar')) {
      const resC = window.Cuadre.revisarEquipos({ equipos: D().equipos, hojas: D().hojas }, { sede: sedeCons });
      h += window.Cuadre.lineaResumenHtml(resC, { alcance: sedeTxt });
    }
    h += `<div class="resumen-grid">
      ${Det.tarjetaHtml({ detId: idEqCard, titulo: 'Equipos (hoy)', valor: String(act.length), valorMono: false, metas: [`${asigList.length} asignados · ${bodList.length} en bodega · ${recList.length} en Recibidos${baj.length ? ` · ${baj.length} de baja (fuera de la cifra)` : ''}`] })}
      ${Det.tarjetaHtml({ detId: idActasPer, titulo: `Actas ${per.sufijo}`, valor: String(actasPerLista.length), valorMono: false, metas: [`${entPer.length} entregas · ${devPer.length} devoluciones`] })}
      ${Det.tarjetaHtml({ detId: idActasRev, titulo: 'Actas por revisar (hoy)', valor: String(actasRev.length), valorMono: false, extraHtml: actasProb.length ? App.pill(`${actasProb.length} con problema`, 's-peligro', 'aviso') : App.pill('Sin problemas', 's-disco', 'check') })}
      ${Det.tarjetaHtml({ detId: idAgenda, titulo: 'Agenda (hoy)', valor: String(ts.length), valorMono: false, extraHtml: atr ? App.pill(`${atr} atrasadas`, 's-peligro', 'aviso') : App.pill('Al día', 's-disco', 'check') })}
    </div>`;
    h += tarjetasSede();

    // 1. Equipos por: Tipo | Sede | Estado | Persona asignada | Proyecto
    const porSede = SEDES.map(s => ({ etiqueta: s, items: act.filter(e => sedeDe(e) === s) })).filter(g => g.items.length > 0).sort((a, b) => b.items.length - a.items.length);
    const porEst = [
      { etiqueta: 'Asignado', items: asigList, tono: 'disco' },
      { etiqueta: 'En bodega', items: bodList, tono: 'listo' },
      { etiqueta: 'En Recibidos', items: recList, tono: 'org' }
    ].concat(baj.length ? [{ etiqueta: 'De baja (fuera de activos)', items: baj, tono: 'peligro' }] : []).filter(g => g.items.length > 0);

    h += Det.grafica({
      id: 'eq-por',
      titulo: 'Equipos por (hoy)',
      opcionLabel: 'Ver por',
      top: 5,
      opciones: [
        opEq('tipo', 'Tipo', agruparEq(act, e => e.tipo || 'Otro'), 'Equipos por tipo', 'Equipos tipo', { lecturaEn: 'de los equipos activos' }),
        opEq('sede', 'Sede', porSede, 'Equipos por sede', 'Equipos sede', { lecturaEn: 'de los equipos activos' }),
        opEq('estado', 'Estado', porEst, 'Equipos por estado', 'Equipos estado', { lecturaEn: 'de los equipos' }),
        opEq('persona', 'Persona asignada', agruparEq(asigList, e => e.asignadoA || 'Sin nombre'), 'Asignados a', 'Equipos persona', { vacio: 'No hay equipos asignados.', lecturaEn: 'de los equipos asignados' }),
        opEq('proyecto', 'Proyecto', agruparEq(asigList, e => window.Proyectos.nombre(e) || 'Sin proyecto'), 'Asignados por proyecto', 'Equipos proyecto', { vacio: 'No hay equipos asignados.', lecturaEn: 'de los equipos asignados' })
      ]
    });

    // 2. Atención: Garantías que vencen en 90 días | Sin mantenimiento > 6 meses | Sin verificar > 6 meses
    const gp = act.filter(garantiaPronto).sort((a, b) => String(a.garantiaHasta).localeCompare(String(b.garantiaHasta)));
    const gTramos = [
      { etiqueta: 'Vencen en 30 días o menos', items: g90.filter(e => dias(e.garantiaHasta) <= 30), tono: 'peligro' },
      { etiqueta: 'Vencen entre 31 y 60 días', items: g90.filter(e => { const d = dias(e.garantiaHasta); return d > 30 && d <= 60; }), tono: 'org' },
      { etiqueta: 'Vencen entre 61 y 90 días', items: g90.filter(e => { const d = dias(e.garantiaHasta); return d > 60 && d <= 90; }), tono: 'listo' }
    ].filter(g => g.items.length > 0);

    h += Det.grafica({
      id: 'eq-atencion',
      titulo: 'Atención (hoy)',
      opcionLabel: 'Ver por',
      top: 5,
      opciones: [
        opEq('garantias', `Garantías que vencen en 90 días (${g90.length})`, gTramos, 'Garantías por vencer', 'Garantias 90d', {
          sinOrden: true,
          subFn: e => `Garantía ${textoGarantia(e)}`,
          fechaFn: e => (e.garantiaHasta ? `Vence ${App.fechaCorta(e.garantiaHasta)}` : ''),
          vacio: 'Ninguna garantía vence en los próximos 90 días.',
          lecturaEn: 'de las garantías que vencen en 90 días'
        }),
        opEq('mtto', `Sin mantenimiento > 6 meses (${viejos.length})`, agruparEq(viejos, e => e.tipo || 'Otro'), 'Sin mantenimiento > 6 meses', 'Sin mtto', {
          subFn: e => (e.ultimoMtto ? `Último mantenimiento: ${App.fechaCorta(e.ultimoMtto)}` : 'Nunca ha tenido mantenimiento'),
          vacio: 'Todos los equipos tienen mantenimiento reciente.',
          lecturaEn: 'de los equipos sin mantenimiento > 6 meses'
        }),
        opEq('verificar', `Sin verificar > 6 meses (${sv.length})`, agruparEq(sv, e => e.tipo || 'Otro'), 'Sin verificar > 6 meses', 'Sin verificar', {
          subFn: e => (e.verificadoEn ? `Verificado: ${App.fechaCorta(e.verificadoEn)}` : 'Nunca verificado'),
          vacio: 'Todos los equipos se verificaron en los últimos 6 meses.',
          lecturaEn: 'de los equipos sin verificar > 6 meses'
        })
      ]
    });

    const filaEq = (e, pill) => `<button type="button" class="card" data-accion="ver" data-id="${esH(e.id)}"><span class="card-head"><span class="card-title"><small>${esH(e.serial)}</small>${esH(e.tipo)} ${esH(e.marca)}</span>${pill}</span><span class="meta">${esH(quienTiene(e))}</span></button>`;
    h += `<div class="section-label">Garantías que vencen en 30 días (${gp.length})</div>` + (gp.length ? `<div class="list">${gp.map(e => filaEq(e, App.pill('Garantía ' + textoGarantia(e), 's-warn', 'aviso'))).join('')}</div>` : '<p class="meta">Ninguna garantía vence en los próximos 30 días.</p>');
    return h;
  }

  /* --- Consultar (filtros, fechas, totales calculados e historia de un equipo) --- */
  function htmlConsultar() {
    if (!window.Consultar) return '';
    const App = A(), cop = App.cop;
    const todasSedes = veTodasSedes(), miSede = sedeDe(persona());
    const eqsAll = equipos().filter(e => todasSedes || sedeDe(e) === miSede);
    const hsAll = D().hojas.filter(h => todasSedes || sedeDe(h) === miSede);
    const tsAll = D().tareasEq.filter(t => todasSedes || sedeDe(t) === miSede);
    const idsAll = new Set(eqsAll.map(e => e.id));
    const costoDeIds = ids => ids.reduce((s, id) => { const e = eqPorId(id); return s + (e ? Math.round(Number(e.costo) || 0) : 0); }, 0);
    const tiposDeIds = ids => Array.from(new Set(ids.map(id => (eqPorId(id) || {}).tipo).filter(Boolean)));
    const listaOrd = arr => Array.from(new Set(arr.filter(Boolean))).sort((a, b) => String(a).localeCompare(String(b), 'es'));

    const construirRegistros = () => {
      const out = [];
      // 1. Entregas (actas)
      hsAll.forEach(h => {
        const items = lista(h.equipos);
        const ids = items.map(x => x.id).filter(Boolean);
        const tipos = Array.from(new Set(items.map(x => x.tipo).concat(tiposDeIds(ids)).filter(Boolean)));
        const rv = REV[h.revision] || ['Por revisar', 's-org'];
        out.push({
          _tipo: 'entregas', fecha: h.fecha || fColEq(h.en), sede: sedeDe(h),
          equiposIds: ids, seriales: items.map(x => x.serial).filter(Boolean).join(', '),
          tiposEq: tipos, persona: h.persona || '', proyecto: window.Proyectos.nombre(h) || '',
          costo: costoDeIds(ids),
          titulo: `Entrega · ${numActa(h)} · ${h.persona || 'Sin nombre'}`,
          sub: [items.map(x => `${x.serial} (${x.tipo})`).join(', '), h.proyecto].filter(Boolean).join(' · '),
          quien: h.encargado || h.por ? `Entregó ${h.encargado || h.por}` : '',
          estado: rv[0], estadoClase: rv[1], tono: 'disco',
          hoja: h, eq: ids.length === 1 ? eqPorId(ids[0]) : null
        });
        // 2. Devoluciones dentro del acta
        lista(h.devoluciones).forEach(d => {
          const dIds = Array.isArray(d.equipos) && d.equipos.length ? d.equipos : ids;
          const dSers = dIds.map(id => (eqPorId(id) || items.find(x => x.id === id) || {}).serial || id).filter(Boolean);
          const dTipos = Array.from(new Set(dIds.map(id => (eqPorId(id) || items.find(x => x.id === id) || {}).tipo).filter(Boolean)));
          out.push({
            _tipo: 'devoluciones', fecha: d.fecha || fColEq(d.en), sede: sedeDe(h),
            equiposIds: dIds, seriales: dSers.join(', '),
            tiposEq: dTipos, persona: h.persona || '', proyecto: window.Proyectos.nombre(h) || '',
            costo: costoDeIds(dIds),
            titulo: `Devolución · ${numActa(h)} · ${h.persona || 'Sin nombre'}`,
            sub: [dSers.join(', '), d.obs].filter(Boolean).join(' · '),
            quien: d.recibio ? `Recibió ${d.recibio}` : '',
            estado: 'Devuelto', estadoClase: 's-listo', tono: 'listo',
            hoja: h, eq: dIds.length === 1 ? eqPorId(dIds[0]) : null
          });
        });
      });
      // 3 y 4. Mantenimientos y Backups (del historial de cada equipo, con respaldo de ultimoMtto / ultimoBackup)
      eqsAll.forEach(e => {
        const hs = historial(e);
        const fechasMtto = new Set();
        const fechasBak = new Set();
        hs.forEach(p => {
          if (p.tipo === 'mantenimiento') {
            fechasMtto.add(fColEq(p.fecha));
            out.push({
              _tipo: 'mantenimientos', fecha: p.fecha, sede: sedeDe(e),
              equiposIds: [e.id], seriales: e.serial, tiposEq: [e.tipo],
              persona: p.persona || e.asignadoA || p.por || '', proyecto: window.Proyectos.nombre(e) || '',
              costo: Math.round(Number(e.costo) || 0),
              titulo: `Mantenimiento · ${e.serial} (${e.tipo} ${e.marca})`,
              sub: p.nota || 'Mantenimiento registrado',
              quien: p.por ? `Hizo ${p.por}` : '',
              estado: 'Mantenimiento', estadoClase: 's-disco', tono: 'disco',
              eq: e
            });
          } else if (p.tipo === 'backup') {
            fechasBak.add(fColEq(p.fecha));
            out.push({
              _tipo: 'backups', fecha: p.fecha, sede: sedeDe(e),
              equiposIds: [e.id], seriales: e.serial, tiposEq: [e.tipo],
              persona: p.persona || e.asignadoA || p.por || '', proyecto: window.Proyectos.nombre(e) || '',
              costo: Math.round(Number(e.costo) || 0),
              titulo: `Backup · ${e.serial} (${e.tipo} ${e.marca})`,
              sub: p.nota || 'Backup registrado',
              quien: p.por ? `Hizo ${p.por}` : '',
              estado: 'Backup', estadoClase: 's-listo', tono: 'listo',
              eq: e
            });
          }
        });
        if (e.ultimoMtto && !fechasMtto.has(fColEq(e.ultimoMtto))) {
          out.push({
            _tipo: 'mantenimientos', fecha: e.ultimoMtto, sede: sedeDe(e),
            equiposIds: [e.id], seriales: e.serial, tiposEq: [e.tipo],
            persona: e.asignadoA || '', proyecto: window.Proyectos.nombre(e) || '',
            costo: Math.round(Number(e.costo) || 0),
            titulo: `Mantenimiento · ${e.serial} (${e.tipo} ${e.marca})`,
            sub: 'Último mantenimiento registrado',
            quien: '', estado: 'Mantenimiento', estadoClase: 's-disco', tono: 'disco', eq: e
          });
        }
        if (e.ultimoBackup && !fechasBak.has(fColEq(e.ultimoBackup))) {
          out.push({
            _tipo: 'backups', fecha: e.ultimoBackup, sede: sedeDe(e),
            equiposIds: [e.id], seriales: e.serial, tiposEq: [e.tipo],
            persona: e.asignadoA || '', proyecto: window.Proyectos.nombre(e) || '',
            costo: Math.round(Number(e.costo) || 0),
            titulo: `Backup · ${e.serial} (${e.tipo} ${e.marca})`,
            sub: 'Último backup registrado',
            quien: '', estado: 'Backup', estadoClase: 's-listo', tono: 'listo', eq: e
          });
        }
        // 6. Bajas (aprobadas o pedidas)
        const b = bajaDe(e);
        if (e.estado === 'baja' || b) {
          const fBaja = e.bajaEn || (b && b.en) || '';
          const mot = b ? (MOTIVO_BAJA[b.motivo] || b.motivo) : 'Baja';
          out.push({
            _tipo: 'bajas', fecha: fBaja, sede: sedeDe(e),
            equiposIds: [e.id], seriales: e.serial, tiposEq: [e.tipo],
            persona: (b && b.por) || e.bajaPor || '', proyecto: window.Proyectos.nombre(e) || '',
            costo: Math.round(Number(e.costo) || 0),
            titulo: `${e.estado === 'baja' ? 'Baja' : 'Baja pedida'} · ${e.serial} (${e.tipo} ${e.marca})`,
            sub: [mot, b && b.nota].filter(Boolean).join(': '),
            quien: e.bajaPor ? `Aprobó ${e.bajaPor}` : (b && b.por ? `Pidió ${b.por}` : ''),
            estado: e.estado === 'baja' ? 'De baja' : 'Baja pedida',
            estadoClase: e.estado === 'baja' ? 'none' : 's-org',
            tono: e.estado === 'baja' ? 'peligro' : 'org',
            eq: e
          });
        }
      });
      // 5. Tareas de agenda
      tsAll.forEach(t => {
        const e = eqPorId(t.equipoId);
        const hecha = t.estado === 'hecha';
        const atr = !hecha && String(t.fecha) < hoy();
        out.push({
          _tipo: 'tareas', fecha: t.fecha || fColEq(t.hechaEn), sede: sedeDe(e || t),
          equiposIds: t.equipoId ? [t.equipoId] : [], seriales: (e && e.serial) || t.serial || '',
          tiposEq: e && e.tipo ? [e.tipo] : [], persona: (e && e.asignadoA) || t.pidio || t.hechaPor || '',
          proyecto: (e && window.Proyectos.nombre(e)) || '', costo: e ? Math.round(Number(e.costo) || 0) : 0,
          hecha, atrasada: atr,
          titulo: `Tarea: ${TIPO_TAREA[t.tipo] || t.tipo} · ${(e && e.serial) || t.serial || ''}`,
          sub: [t.nota, hecha && t.resultado ? t.resultado : ''].filter(Boolean).join(' · '),
          quien: hecha && t.hechaPor ? `Hizo ${t.hechaPor}` : (t.pidio ? `Pidió ${t.pidio}` : ''),
          estado: hecha ? 'Hecha' : atr ? 'Atrasada' : 'Pendiente',
          estadoClase: hecha ? 's-disco' : atr ? 's-peligro' : 's-org',
          tono: hecha ? 'disco' : atr ? 'peligro' : 'org',
          eq: e
        });
      });
      return out;
    };

    return window.Consultar.render({
      clave: 'equipos',
      titulo: 'Consultar equipos',
      cuadre: st => {
        if (!window.Cuadre) return null;
        const sd = !todasSedes ? miSede : (st && st.valores && SEDES.includes(st.valores.sede) ? st.valores.sede : '');
        const res = window.Cuadre.revisarEquipos({ equipos: D().equipos, hojas: D().hojas }, { sede: sd });
        return {
          res,
          alcance: sd ? `Sede ${sd}` : 'Todas las sedes',
          abrirProblema: p => {
            if (!p || !p.abrir) return;
            if (p.abrir.tipo === 'acta') {
              const h = hojaPorId(p.abrir.id);
              if (h) verActa(h);
            } else if (p.abrir.tipo === 'equipo') {
              const e = eqPorId(p.abrir.id);
              if (e) ver(e);
            }
          }
        };
      },
      registros: construirRegistros,
      fecha: r => r.fecha,
      filtros: [
        {
          k: 'tipo', t: 'Tipo', tipo: 'chips', defecto: 'todo',
          opciones: [
            { k: 'todo', t: 'Todo' },
            { k: 'entregas', t: 'Entregas' },
            { k: 'devoluciones', t: 'Devoluciones' },
            { k: 'mantenimientos', t: 'Mantenimientos' },
            { k: 'backups', t: 'Backups' },
            { k: 'tareas', t: 'Tareas' },
            { k: 'bajas', t: 'Bajas' }
          ],
          coincide: (r, val) => r._tipo === val
        },
        {
          k: 'sede', t: 'Sede', tipo: 'lista', todoTxt: 'Todas las sedes',
          fijo: !todasSedes, defecto: todasSedes ? '' : miSede,
          opciones: () => (todasSedes ? SEDES : [miSede]).map(s => ({ k: s, t: s })),
          coincide: (r, val) => r.sede === val
        },
        {
          k: 'equipo', t: 'Equipo', tipo: 'buscar', placeholder: 'Serial, tipo o marca',
          opciones: st => eqsAll
            .filter(e => !st.valores.sede || sedeDe(e) === st.valores.sede)
            .map(e => ({ k: e.id, t: e.serial, grupo: e.tipo || 'Otro', sub: `${e.tipo} ${e.marca} · ${sedeDe(e)}`, texto: `${e.serial} ${e.tipo} ${e.marca} ${e.modelo || ''} ${e.asignadoA || ''}` })),
          coincide: (r, val, st) => {
            const selId = st.selId && st.selId.equipo;
            if (selId) return r.equiposIds.includes(selId);
            const ns = normSerial(val), q = normE(val);
            if (ns && normSerial(r.seriales).includes(ns)) return true;
            return r.equiposIds.some(id => {
              const e = eqPorId(id);
              return e && ((ns && normSerial(e.serial).includes(ns)) || normE(`${e.serial} ${e.tipo} ${e.marca} ${e.modelo || ''}`).includes(q));
            }) || normE(r.titulo).includes(q);
          }
        },
        {
          k: 'persona', t: 'Persona', tipo: 'lista', todoTxt: 'Todas las personas',
          opciones: () => listaOrd(hsAll.map(h => h.persona).concat(eqsAll.map(e => e.asignadoA), tsAll.map(t => t.pidio))),
          coincide: (r, val) => normE(r.persona) === normE(val)
        },
        {
          k: 'proyecto', t: 'Proyecto', tipo: 'lista', todoTxt: 'Todos los proyectos',
          opciones: () => listaOrd(window.Proyectos.opciones([...hsAll, ...eqsAll])),
          coincide: (r, val) => String(r.proyecto || '') === val
        },
        {
          k: 'tipoEq', t: 'Tipo de equipo', tipo: 'lista', todoTxt: 'Todos los tipos',
          opciones: () => listaOrd(TIPOS_EQ.concat(eqsAll.map(e => e.tipo))),
          coincide: (r, val) => r.tiposEq.includes(val)
        }
      ],
      totales: lista => {
        const ent = lista.filter(r => r._tipo === 'entregas');
        const dev = lista.filter(r => r._tipo === 'devoluciones');
        const mtt = lista.filter(r => r._tipo === 'mantenimientos');
        const bak = lista.filter(r => r._tipo === 'backups');
        const tar = lista.filter(r => r._tipo === 'tareas');
        const baj = lista.filter(r => r._tipo === 'bajas');
        const sumCosto = arr => arr.reduce((s, r) => s + Math.round(Number(r.costo) || 0), 0);
        const cEnt = sumCosto(ent), cDev = sumCosto(dev), cBaj = sumCosto(baj);
        const tarH = tar.filter(r => r.hecha).length, tarA = tar.filter(r => r.atrasada).length, tarP = tar.length - tarH;
        return [
          { t: 'Entregas', cantidad: ent.length, unidad: ['entrega', 'entregas'], valor: String(ent.length), valorMono: false, nota: cEnt > 0 ? `Equipos por ${cop(cEnt)}` : '', registros: ent },
          { t: 'Devoluciones', cantidad: dev.length, unidad: ['devolución', 'devoluciones'], valor: String(dev.length), valorMono: false, nota: cDev > 0 ? `Equipos por ${cop(cDev)}` : '', registros: dev },
          { t: 'Mantenimientos', cantidad: mtt.length, unidad: ['mantenimiento', 'mantenimientos'], valor: String(mtt.length), valorMono: false, registros: mtt },
          { t: 'Backups', cantidad: bak.length, unidad: ['backup', 'backups'], valor: String(bak.length), valorMono: false, registros: bak },
          { t: 'Tareas', cantidad: tar.length, unidad: ['tarea', 'tareas'], valor: String(tar.length), valorMono: false, nota: `${tarH} hechas · ${tarP} pendientes${tarA ? ` (${tarA} atrasadas)` : ''}`, registros: tar },
          { t: 'Bajas', cantidad: baj.length, unidad: ['baja', 'bajas'], valor: String(baj.length), valorMono: false, nota: cBaj > 0 ? `Valor compra: ${cop(cBaj)}` : '', registros: baj }
        ];
      },
      fila: r => {
        const TIPO_ET = { entregas: 'Entrega', devoluciones: 'Devolución', mantenimientos: 'Mantenimiento', backups: 'Backup', tareas: 'Tarea', bajas: 'Baja' };
        return {
          titulo: r.titulo,
          sub: r.sub,
          quien: r.quien || r.persona || '',
          fecha: r.fecha ? App.fechaCorta(r.fecha) : '',
          valor: r.costo > 0 && ['entregas', 'devoluciones', 'bajas'].includes(r._tipo) ? cop(r.costo) : '',
          estado: r.estado, estadoClase: r.estadoClase, tono: r.tono,
          sede: 'Sede ' + r.sede,
          sinAbrir: !r.hoja && !r.eq,
          abrir: x => { if (x.hoja) verActa(x.hoja); else if (x.eq) ver(x.eq); },
          datos: {
            fecha: fColEq(r.fecha), tipo: TIPO_ET[r._tipo] || r._tipo, sede: r.sede,
            serial: r.seriales, tipoEq: r.tiposEq.join(', '), persona: r.persona || '',
            proyecto: r.proyecto || '', valor: Math.round(Number(r.costo) || 0),
            estado: r.estado, detalle: r.sub || ''
          }
        };
      },
      elementoUnico: st => {
        if (st.selId && st.selId.equipo) {
          const e = eqPorId(st.selId.equipo);
          return e && idsAll.has(e.id) ? { id: e.id, nombre: e.serial } : null;
        }
        const q = String(st.valores.equipo || '').trim();
        if (!q) return null;
        const ns = normSerial(q), nq = normE(q);
        const base = eqsAll.filter(e => !st.valores.sede || sedeDe(e) === st.valores.sede);
        const exactos = base.filter(e => ns && normSerial(e.serial) === ns);
        if (exactos.length === 1) return { id: exactos[0].id, nombre: exactos[0].serial };
        const parciales = base.filter(e => (ns && normSerial(e.serial).includes(ns)) || normE(`${e.serial} ${e.tipo} ${e.marca} ${e.modelo || ''}`).includes(nq));
        return parciales.length === 1 ? { id: parciales[0].id, nombre: parciales[0].serial } : null;
      },
      historiaDe: (id, { rango, sinLimite }) => {
        const e = eqPorId(id); if (!e || !idsAll.has(e.id)) return null;
        const pasos = [];
        const hist = historial(e);
        if (e.fechaCompra && !hist.some(p => p.tipo === 'compra' && fColEq(p.fecha) === fColEq(e.fechaCompra))) {
          pasos.push({
            fecha: e.fechaCompra, ord: 0,
            titulo: 'Compra del equipo',
            quien: e.proveedor || '',
            detalle: [Number(e.costo) > 0 ? cop(e.costo) : '', e.garantiaHasta ? `Garantía hasta ${App.fechaCorta(e.garantiaHasta)}` : ''].filter(Boolean).join(' · ')
          });
        }
        hist.forEach((p, idx) => {
          pasos.push({
            fecha: p.fecha, ord: idx + 1,
            titulo: `${TIPO_PASO[p.tipo] || p.tipo}${p.persona ? ': ' + p.persona : ''}`,
            quien: p.por ? `Registró ${p.por}` : '',
            detalle: p.nota || ''
          });
        });
        // Asegurar actas de entrega y devolución en orden si alguna no estuviera en historial
        hojasDe(e.id).forEach(h => {
          const fEnt = fColEq(h.fecha || h.en);
          if (fEnt && !hist.some(p => p.tipo === 'entrega' && fColEq(p.fecha) === fEnt)) {
            pasos.push({ fecha: h.fecha || h.en, ord: 100, titulo: `Entrega: ${h.persona || ''}`, quien: h.encargado || h.por || '', detalle: [numActa(h), h.proyecto].filter(Boolean).join(' · ') });
          }
          lista(h.devoluciones).forEach(d => {
            const incl = !Array.isArray(d.equipos) || !d.equipos.length || d.equipos.includes(e.id);
            const fDev = fColEq(d.fecha || d.en);
            if (incl && fDev && !hist.some(p => p.tipo === 'devolucion' && fColEq(p.fecha) === fDev)) {
              pasos.push({ fecha: d.fecha || d.en, ord: 101, titulo: `Devolución: ${h.persona || ''}`, quien: d.recibio ? `Recibió ${d.recibio}` : '', detalle: [numActa(h), d.obs].filter(Boolean).join(' · ') });
            }
          });
        });
        pasos.sort((a, b) => String(fColEq(a.fecha)).localeCompare(String(fColEq(b.fecha))) || a.ord - b.ord);
        const vis = sinLimite ? pasos : pasos.filter(p => enPerEq(p.fecha, rango));
        return {
          titulo: `Historia del ${e.serial}`,
          sub: `${e.tipo} ${e.marca}${e.modelo ? ' ' + e.modelo : ''} · Sede ${sedeDe(e)}`,
          saldoLbl: 'Estado actual',
          saldoTxt: `${(EST[e.estado] || [e.estado])[0]} · ${quienTiene(e)}${Number(e.costo) > 0 ? ' · ' + cop(e.costo) : ''}`,
          pasos: vis.map(p => ({
            titulo: p.titulo,
            fecha: p.fecha ? App.fechaCorta(p.fecha) : '',
            quien: p.quien || '',
            detalle: p.detalle || ''
          }))
        };
      },
      excel: {
        archivo: 'Consultar Equipos',
        columnas: [
          { t: 'Fecha', k: 'fecha', tipo: 'fecha' }, { t: 'Tipo', k: 'tipo' }, { t: 'Sede', k: 'sede' },
          { t: 'Serial', k: 'serial' }, { t: 'Tipo de equipo', k: 'tipoEq' }, { t: 'Persona', k: 'persona' },
          { t: 'Proyecto', k: 'proyecto' }, { t: 'Valor compra', k: 'valor', tipo: 'dinero' },
          { t: 'Estado', k: 'estado' }, { t: 'Detalle', k: 'detalle', ancho: 32 }
        ]
      }
    });
  }

  /* ---------- hoja de acción ---------- */
  const campoTxt = (id, lbl, v, ph, max, tipo, lst) => `<div class="field"><label for="${esH(id)}">${lbl}</label><input id="${esH(id)}" type="${tipo || 'text'}" maxlength="${max || 120}" autocomplete="off" value="${esH(v == null ? '' : v)}" placeholder="${esH(ph || '')}"${lst ? ` list="${esH(lst)}"` : ''}></div>`;
  const campoSel = (id, lbl, ops, v) => `<div class="field"><label for="${esH(id)}">${lbl}</label><select id="${esH(id)}">${ops.map(([val, t]) => `<option value="${esH(val)}"${val === v ? ' selected' : ''}>${esH(t)}</option>`).join('')}</select></div>`;
  const marca = (id, lbl, ok, extra) => `<label class="marca-fila"><input type="checkbox" id="${esH(id)}"${ok ? ' checked' : ''}${extra || ''}><span>${lbl}</span></label>`;
  const valor = id => ($(id) ? $(id).value.trim() : '');
  function fallar(msg, id) { const e = $('eqErr'); e.textContent = msg; e.hidden = false; window.UI.marcarInvalido(id ? $(id) : null, 'eqErr'); if (id && $(id)) $(id).focus(); return false; }
  function abrir(o) {
    accion = o;
    $('eqT').textContent = o.titulo; $('eqSub').textContent = o.sub || '';
    $('eqCampos').innerHTML = o.campos || '';
    $('eqCampos').querySelectorAll('table').forEach(t => { if (!t.parentElement.classList.contains('tabla-scroll')) { const w = document.createElement('div'); w.className = 'tabla-scroll'; t.replaceWith(w); w.appendChild(t); } });
    window.llenarIconos($('eqCampos'));
    const pri = $('eqPrimario'); pri.hidden = !o.primario; pri.disabled = false;
    pri.innerHTML = o.primario ? (o.icono ? window.ico(o.icono) : '') + esH(o.primario) : '';
    $('eqCerrar').textContent = o.primario ? 'Cancelar' : 'Cerrar';
    $('eqErr').hidden = true;
    A().abrirHoja('shEq');
    A().vigilar('shEq', () => $('eqForm'), () => Object.keys(pads).filter(id => $(id) && $('eqCampos').contains($(id))).map(id => pads[id].puntos).join());
    const sh = $('shEq').querySelector('.sheet'); if (sh) sh.scrollTop = 0;
  }
  function aviso(para, titulo, txt, soloActas, sede) {
    if (!para || para === miRol()) return null;
    txt = String(txt || ''); if (txt.length > 780) txt = txt.slice(0, 777) + '…';   // las reglas no dejan avisos de más de 800 letras: un acta grande no debe fallar por esto
    const s = SEDES.includes(sede) ? sede : '';
    pushPendientes.push(s ? { para, titulo, texto: txt, soloActas: !!soloActas, sede: s } : { para, titulo, texto: txt, soloActas: !!soloActas });
    const doc = { para, titulo, texto: txt, en: ahora(), modulo: 'equipos', leido: {}, deUid: window.nube.uid() };
    if (s) doc.sede = s;
    return ['set', 'avisos', window.nube.idNuevo('av'), doc];
  }
  /** ¿Cambió alguno de estos equipos mientras la hoja estaba abierta? (otra persona actuó) */
  const cambiaron = ids => ids.some(id => { const e = eqPorId(id), b = (accion.base || {})[id]; return !e || !b || e.estado !== b.estado || historial(e).length !== historial(b).length; });
  const fotoBase = es => Object.fromEntries(es.map(e => [e.id, Object.assign({}, e)]));
  async function guardar() {
    if (guardando || !accion || !accion.ops) return;
    $('eqErr').hidden = true;
    if (accion.baseHoja) { const h = hojaPorId(accion.baseHoja.id); if (!h || h.revision !== accion.baseHoja.revision || lista(h.devoluciones).length !== lista(accion.baseHoja.devoluciones).length) return fallar('Esa acta cambió mientras la tenías abierta. Ciérrala y ábrela otra vez.'); }
    pushPendientes = [];
    const ops = accion.ops(); if (!ops) return;
    const lote = ops.filter(Boolean), envios = pushPendientes.slice();
    guardando = true; $('eqPrimario').disabled = true;
    try {
      // Hasta 400 escrituras por lote (el límite de Firebase es 500): una verificación de muchos equipos se parte sola.
      for (let i = 0; i < lote.length; i += 400) await window.nube.lote(lote.slice(i, i + 400));
      A().cerrarHoja('shEq');
      try { $('eqContenido').focus({ preventScroll: true }); } catch (e) {}
      A().toast(accion.listo);
      const volver = accion.volver, despues = accion.alGuardar;
      accion = null;
      if (despues) despues();
      notificar(envios);
      if (volver) setTimeout(() => { const e = eqPorId(volver); if (e && $('shEq').hidden) ver(e); }, 350);
    } catch (e) {
      // Dos actas con el mismo número a la vez: la segunda se rechaza; al volver a guardar toma el número siguiente.
      fallar(e && e.code === 'permission-denied' && accion && accion.numerada ? 'Otra persona guardó un acta al mismo tiempo. Toca guardar otra vez.' : window.nube.explicar(e));
    }
    finally { guardando = false; $('eqPrimario').disabled = false; }
  }
  function notificar(envios) {
    if (!window.Push || !envios.length) return;
    envios.forEach(e => Promise.resolve(window.Push.enviar(e.para, { titulo: e.titulo, texto: e.texto, url: './#equipos', etiqueta: window.Push.etiqueta('equipos', e.titulo, e.texto), exige: e.soloActas && e.para === 'soporte' ? 'actas' : undefined, sede: e.sede })).catch(() => {}));
  }

  /* ---------- firma en la pantalla ---------- */
  const campoFirma = (id, lbl, cc) => `<div class="field firma-campo"><span class="lbl">${esH(lbl)}</span>
      <canvas id="${esH(id)}" class="firma-pad" width="600" height="200" aria-label="${esH(lbl)}: firma con el dedo"></canvas>
      <div class="row"><span class="meta" id="${esH(id)}Txt">Firma con el dedo dentro del cuadro.</span>${boton('deshacerfirma', 'Deshacer', 'atras', id, 'ghost small')}${boton('borrarfirma', 'Borrar', 'borrar', id, 'ghost small')}</div>
      ${cc ? `<span class="meta">C.C. <b id="${esH(id)}CC">${esH(cc)}</b></span>` : ''}</div>`;
  const pads = {};
  const FIRMA_AYUDA = 'Firma con el dedo dentro del cuadro.';
  /** Prepara un cuadro de firma: se dibuja con el dedo o el mouse. Guarda cada trazo para poder deshacer el último. */
  function activarFirma(id) {
    const cv = $(id); if (!cv) return;
    const ctx = cv.getContext('2d'), pad = { puntos: 0, trazos: [] };
    const blanco = () => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#13212b'; };
    const rayar = (a, b) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
    const texto = () => { const t = $(id + 'Txt'); if (t) t.textContent = pad.puntos ? 'Firma lista.' : FIRMA_AYUDA; };
    blanco();
    pad.deshacer = () => { pad.trazos.pop(); blanco(); pad.puntos = 0; pad.trazos.forEach(tr => { for (let i = 1; i < tr.length; i++) { rayar(tr[i - 1], tr[i]); pad.puntos++; } }); texto(); };
    pad.borrar = () => { pad.trazos = []; pad.puntos = 0; blanco(); texto(); };
    let antes = null, trazo = null;
    const punto = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; };
    // Solo cuenta el primer dedo: la palma o un segundo dedo apoyados en la pantalla no dibujan.
    cv.onpointerdown = e => { if (e.isPrimary === false) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} antes = punto(e); trazo = [antes]; pad.trazos.push(trazo); };
    cv.onpointermove = e => { if (!antes || e.isPrimary === false) return; e.preventDefault(); const p = punto(e); rayar(antes, p); trazo.push(p); pad.puntos++; antes = p; texto(); };
    cv.onpointerup = cv.onpointercancel = e => { if (e && e.isPrimary === false) return; antes = null; trazo = null; };
    pads[id] = pad;
  }
  function borrarFirma(id) { if (pads[id]) pads[id].borrar(); }
  function deshacerFirma(id) { if (pads[id]) pads[id].deshacer(); }
  const firmada = id => !!(pads[id] && pads[id].puntos >= 8);
  /** La firma como imagen pequeña (PNG). */
  function leerFirma(id) {
    const c = document.createElement('canvas'); c.width = 360; c.height = 120;
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage($(id), 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }

  /* ---------- acta de entrega (igual a la hoja de papel) ---------- */
  const codSede = s => (s === 'Riohacha' ? 'rio' : s === 'Guamal' ? 'gua' : 'bog');
  const siguienteNumero = sede => D().hojas.filter(h => !sede || sedeDe(h) === sede).reduce((m, h) => Math.max(m, Number(h.numero) || 0), 0) + 1;
  const filaEq = (e, marcado) => `<div class="eq-acta" data-fila="${esH(e.id)}">${marca('ehEq_' + e.id, `${placaEq(e, true, 'eq-mini')}<b>${esH(e.serial)}</b> ${esH(e.tipo)} ${esH(e.marca)} ${esH(e.modelo)}${veTodasSedes() ? ' · ' + esH(sedeDe(e)) : ''}`, marcado, ` data-eq="${esH(e.id)}"`)}
      <div class="eq-acta-det"${marcado ? '' : ' hidden'}>${campoTxt('ehObs_' + e.id, 'Observaciones', '', 'Ej: con su funda; pantalla con un rayón', 120)}</div></div>`;
  const filaOtro = (nombre, k) => `<div class="otro-fila"><label for="ehOt_${k}">${esH(nombre)}</label><input type="number" inputmode="numeric" min="0" max="99" step="1" value="0" id="ehOt_${k}" data-otro="${esH(nombre)}"></div>`;
  const filaOtroLibre = k => `<div class="otro-fila libre"><input type="text" maxlength="40" id="ehOtN_${k}" placeholder="Otro (ej: grabadora de voz)" aria-label="Otro elemento ${k + 1}"><input type="number" inputmode="numeric" min="0" max="99" step="1" value="0" id="ehOtC_${k}" aria-label="Cantidad del otro elemento ${k + 1}"></div>`;
  function leerOtros() {
    const out = [];
    $('eqCampos').querySelectorAll('input[data-otro]').forEach(i => { const n = Math.round(Number(i.value) || 0); if (n > 0) out.push({ nombre: i.dataset.otro, cantidad: Math.min(99, n) }); });
    [0, 1].forEach(k => { const nom = valor('ehOtN_' + k), n = Math.round(Number(valor('ehOtC_' + k)) || 0); if (nom && n > 0) out.push({ nombre: nom.slice(0, 40), cantidad: Math.min(99, n) }); });
    return out;
  }
  function entrega(preId) {
    const libres = equipos().filter(e => !bajaDe(e) && (e.estado === 'bodega' || (e.estado === 'recibido' && !pend(e).mtto && !pend(e).backup)));
    const nombres = personas().map(p => p.nombre);
    abrir({ titulo: 'Entrega de equipos y herramientas', sub: 'El acta se llena y se firma aquí mismo, sin papel. Después Soporte la revisa.',
      campos: `<datalist id="ehNombres">${nombres.map(n => `<option value="${esH(n)}">`).join('')}</datalist>` +
        `<div class="fields cols">${campoTxt('ehFecha', 'Fecha', hoy(), '', 10, 'date')}${campoTxt('ehCedula', 'Cédula', '', 'Solo números', 12, 'text')}</div>` +
        campoTxt('ehPersona', 'Nombre', '', 'Nombre completo de quien recibe', 80, 'text', 'ehNombres') +
        camposProyecto() +
        `<div class="field"><span class="lbl">Equipos (serial, cantidad y observaciones)</span>${libres.length ? boton('escanear', 'Escanear un equipo', 'codigo', '', 'small', ' data-modo="entrega"') + libres.map(e => filaEq(e, e.id === preId)).join('') : '<p class="meta">No hay equipos en bodega para entregar.</p>'}</div>` +
        `<div class="field"><span class="lbl">Otros (cantidad)</span><div class="otros">${OTROS.map(filaOtro).join('')}${filaOtroLibre(0)}${filaOtroLibre(1)}</div></div>` +
        campoFirma('ehFirmaP', 'Firma de quien recibe', '—'),
      primario: 'Guardar el acta', icono: 'entrega', listo: 'Listo: acta guardada. Soporte ya la tiene para revisarla.', base: fotoBase(libres), numerada: true,
      ops: () => {
        const ids = Array.from($('eqCampos').querySelectorAll('input[data-eq]:checked')).map(x => x.dataset.eq);
        const p = valor('ehPersona'), ced = valor('ehCedula').replace(/\D/g, ''), fecha = valor('ehFecha'), proy = window.Proyectos.datos('ehProy');
        if (!proy) return fallar('Escoge un proyecto que siga abierto.', 'ehProy');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoy()) return fallar('Revisa la fecha.', 'ehFecha');
        if (p.length < 5) return fallar('Escribe el nombre completo de quien recibe.', 'ehPersona');
        if (ced.length < 5 || ced.length > 12) return fallar('Escribe la cédula (solo números).', 'ehCedula');
        if (!ids.length) return fallar('Escoge al menos un equipo.');
        if (ids.length > 20) return fallar(`Un acta lleva hasta 20 equipos y marcaste ${ids.length}. Haz otra acta con los demás.`);
        if (cambiaron(ids)) return fallar('Un equipo cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.');
        if (!firmada('ehFirmaP')) return fallar('Falta la firma de quien recibe.');
        const fp = leerFirma('ehFirmaP'); if (fp.length > MAX_FIRMA) return fallar('La firma quedó muy pesada. Bórrala y fírmala más sencilla.');
        const es = ids.map(eqPorId);
        if (new Set(es.map(sedeDe)).size > 1) return fallar('Un acta lleva equipos de una sola sede. Haz un acta aparte para cada sede.');
        const sedeActa = sedeDe(es[0]), numero = siguienteNumero(sedeActa), hid = 'ac-' + codSede(sedeActa) + '-' + numero;
        const ops = [['set', 'hojas', hid, { numero, sede: sedeActa, fecha, persona: p, cedula: ced, ...proy, codigoProyecto: proy.proyectoId,
          equipos: es.map(e => ({ id: e.id, serial: e.serial, tipo: e.tipo, marca: e.marca, modelo: e.modelo || '', cantidad: 1, obs: valor('ehObs_' + e.id) })), otros: leerOtros(),
          firmaPersona: fp, encargado: persona().nombre, por: persona().nombre, porRol: miRol(), en: ahora(), devoluciones: [], revision: 'pendiente', revisadaPor: '', revisadaEn: '', notaRevision: '' }]];
        es.forEach(e => ops.push(['mezclar', 'equipos', e.id, { estado: 'asignado', asignadoA: p, asignadoCedula: ced, ...proy, pendientes: { mtto: false, backup: false }, historial: conPaso(e, { fecha, tipo: 'entrega', persona: p, nota: `Acta ${numActa({ numero })} (${proy.proyecto})`, hojaId: hid }) }]));
        return ops.concat([aviso('soporte', 'Acta de entrega para revisar', `${persona().nombre} le entregó a ${p}: ${es.map(e => e.serial).join(', ')} (acta ${numActa({ numero })}).`, true, sedeActa)]);
      } });
    activarFirma('ehFirmaP');
  }
  /* ---------- devolución: se firma en la misma acta ---------- */
  function devolucion(clave) {
    const conEquipos = personas().filter(p => p.hojas.some(h => porDevolver(h).some(x => { const e = eqPorId(x.id); return e && e.estado === 'asignado'; })));
    if (!conEquipos.length) { A().toast('Nadie tiene equipos por devolver.'); return null; }
    // Si pidieron los equipos de una persona concreta y no tiene acta abierta, se avisa (no se abre la devolución de otra persona).
    const elegido = clave ? conEquipos.find(p => p.clave === clave) : conEquipos[0];
    if (!elegido) { A().toast('Esa persona tiene equipos asignados, pero ninguno con el acta de entrega abierta. Revisa sus actas o corrige el equipo desde su hoja de vida.'); return null; }
    abrir({ titulo: 'Devolución de equipos', sub: 'Se anota en la misma acta de la entrega, con la fecha de devolución y la firma. Lo que llega queda en Recibidos.',
      campos: campoSel('ehQuien', 'Quién devuelve', conEquipos.map(p => [p.clave, `${p.nombre}${p.cedula ? ' · C.C. ' + p.cedula : ''}`]), elegido.clave) +
        campoTxt('ehFecha', 'Fecha de devolución', hoy(), '', 10, 'date') + `<div class="acc-rap">${boton('escanear', 'Escanear un equipo', 'codigo', '', 'small', ' data-modo="devolucion"')}</div><div class="field" id="ehLista"></div>` +
        campoFirma('ehFirmaP', 'Firma de quien devuelve', elegido.cedula || '—'),
      primario: 'Guardar la devolución', icono: 'devolucion', listo: 'Listo: devolución anotada en el acta. Los equipos quedaron en Recibidos.',
      base: fotoBase(D().equipos.filter(e => e.estado === 'asignado')),
      ops: () => {
        const p = personas().find(x => x.clave === valor('ehQuien')), fecha = valor('ehFecha');
        const marcados = Array.from($('eqCampos').querySelectorAll('input[data-eq]:checked')).map(x => ({ id: x.dataset.eq, hoja: x.dataset.hoja }));
        if (!p) return fallar('Escoge quién devuelve.', 'ehQuien');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoy()) return fallar('Revisa la fecha de devolución.', 'ehFecha');
        if (!marcados.length) return fallar('Escoge al menos un equipo.');
        if (cambiaron(marcados.map(m => m.id))) return fallar('Un equipo cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.');
        if (!firmada('ehFirmaP')) return fallar('Falta la firma de quien devuelve.');
        const fp = leerFirma('ehFirmaP'); if (fp.length > MAX_FIRMA) return fallar('La firma quedó muy pesada. Bórrala y fírmala más sencilla.');
        const ops = [], porHoja = {};
        marcados.forEach(m => { (porHoja[m.hoja] = porHoja[m.hoja] || []).push(m.id); });
        for (const [hid, ids] of Object.entries(porHoja)) {
          const h = hojaPorId(hid); if (!h) return fallar('Un acta ya no existe. Cierra y abre otra vez.');
          const obs = ids.map(id => { const o = valor('ehObsD_' + id), e = eqPorId(id); return o ? `${e ? e.serial : id}: ${o}` : ''; }).filter(Boolean).join('; ');
          ops.push(['mezclar', 'hojas', hid, { devoluciones: lista(h.devoluciones).concat([{ fecha, equipos: ids, firma: fp, obs, recibio: persona().nombre, en: ahora() }]), revision: 'pendiente', revisadaPor: '', revisadaEn: '', notaRevision: '' }]);
          ids.forEach(id => { const e = eqPorId(id), o = valor('ehObsD_' + id); ops.push(['mezclar', 'equipos', id, { estado: 'recibido', obs: o || e.obs || '', pendientes: { mtto: true, backup: true }, historial: conPaso(e, { fecha, tipo: 'devolucion', persona: p.nombre, nota: o || `Devuelto (acta ${numActa(h)})`, hojaId: hid }) }]); });
        }
        const sedesDev = Array.from(new Set(Object.keys(porHoja).map(hid => sedeDe(hojaPorId(hid) || {}))));
        return ops.concat([aviso('soporte', 'Devolución para revisar', `${p.nombre} devolvió ${marcados.map(m => (eqPorId(m.id) || {}).serial).join(', ')}. Quedaron en Recibidos.`, true, sedesDev.length === 1 ? sedesDev[0] : '')]);
      } });
    pintarListaDevolucion();
    activarFirma('ehFirmaP');
    return true;
  }
  function pintarListaDevolucion() {
    const p = personas().find(x => x.clave === valor('ehQuien'));
    const abiertas = p ? p.hojas.filter(h => porDevolver(h).some(x => { const e = eqPorId(x.id); return e && e.estado === 'asignado'; })) : [];
    $('ehLista').innerHTML = '<span class="lbl">Equipos que devuelve</span>' + abiertas.map(h => `<div class="eq-acta"><span class="meta">Acta ${esH(numActa(h))} · entregado el ${esH(A().fechaCorta(h.fecha))}</span>
      ${porDevolver(h).filter(x => { const e = eqPorId(x.id); return e && e.estado === 'asignado'; }).map(x => `${marca('ehEqD_' + x.id, `<b>${esH(x.serial)}</b> ${esH(x.tipo)} ${esH(x.marca)} ${esH(x.modelo || '')}`, true, ` data-eq="${esH(x.id)}" data-hoja="${esH(h.id)}"`)}
        <div class="eq-acta-det">${campoTxt('ehObsD_' + x.id, 'Cómo llega', '', 'Ej: bisagra floja; sin el mouse', 120)}</div>`).join('')}
      ${lista(h.otros).length ? `<span class="meta">Otros de esa acta: ${esH(lista(h.otros).map(o => `${o.nombre} (${o.cantidad})`).join(', '))}</span>` : ''}</div>`).join('');
    const cc = $('ehFirmaPCC'); if (cc) cc.textContent = p && p.cedula ? p.cedula : '—';
  }
  function trabajo(e, tipo) {
    const mtto = tipo === 'mtto';
    abrir({ titulo: `${mtto ? 'Mantenimiento' : 'Backup'} del ${e.serial}`, sub: `${e.tipo} ${e.marca} ${e.modelo}`,
      campos: campoTxt('ehNota', mtto ? 'Qué se le hizo' : 'Qué se copió y dónde', '', mtto ? 'Ej: limpieza, cambio de pasta térmica, tecla arreglada' : 'Ej: carpetas de reuniones al disco de backup', 160),
      primario: 'Guardar', icono: 'check', listo: mtto ? 'Listo: mantenimiento guardado.' : 'Listo: backup guardado.', base: fotoBase([e]),
      ops: () => {
        const nota = valor('ehNota'); if (nota.length < 4) return fallar('Cuenta en pocas palabras qué se hizo.', 'ehNota');
        if (cambiaron([e.id])) return fallar('El equipo cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.');
        const p = Object.assign({ mtto: false, backup: false }, pend(e)); p[mtto ? 'mtto' : 'backup'] = false;
        const ops = [['mezclar', 'equipos', e.id, Object.assign({ pendientes: p, historial: conPaso(e, { tipo: mtto ? 'mantenimiento' : 'backup', persona: persona().nombre, nota }) }, mtto ? { ultimoMtto: hoy() } : { ultimoBackup: hoy() })]];
        // Si la agenda tenía esa misma tarea para el equipo, queda hecha también.
        tareasPend().filter(t => t.equipoId === e.id && t.tipo === (mtto ? 'mantenimiento' : 'backup')).forEach(t => {
          ops.push(['mezclar', 'tareasEq', t.id, { estado: 'hecha', hechaPor: persona().nombre, hechaEn: ahora(), resultado: nota }]);
          ops.push(aviso(t.pidioRol, `${TIPO_TAREA[t.tipo]} hecho`, `${persona().nombre} hizo ${TIPO_TAREA[t.tipo].toLowerCase()} del ${t.serial}: ${nota}`, false, sedeDe(e)));
        });
        return ops;
      } });
  }
  function aBodega(e) {
    abrir({ titulo: `Pasar el ${e.serial} a bodega`, sub: 'Ya tiene mantenimiento y backup. Queda listo para entregar.', primario: 'Pasar a bodega', icono: 'bolsa', listo: 'Listo: el equipo está en bodega.', base: fotoBase([e]),
      ops: () => (cambiaron([e.id]) ? fallar('El equipo cambió. Ciérralo y ábrelo otra vez.')
        : [['mezclar', 'equipos', e.id, { estado: 'bodega', asignadoA: '', asignadoCedula: '', proyecto: '', proyectoId: '', pendientes: { mtto: false, backup: false }, historial: conPaso(e, { tipo: 'bodega', persona: persona().nombre, nota: 'Listo y guardado en bodega' }) }]]) });
  }
  function revisar(h) {
    abrir({ titulo: `Revisar acta ${numActa(h)}`, sub: `${h.persona}${lista(h.devoluciones).length ? ' · con devolución' : ''}`,
      campos: htmlActa(h) + '<p class="meta">Revisa la fecha, el nombre, la cédula, el proyecto, los seriales, los otros elementos y las firmas.</p>' +
        '<div class="field"><span class="lbl">¿Cómo está el acta?</span><label class="marca-fila"><input type="radio" name="ehRev" value="ok" checked><span>Está bien</span></label><label class="marca-fila"><input type="radio" name="ehRev" value="problema"><span>Tiene un problema</span></label></div>' +
        campoTxt('ehNotaRev', 'Qué está mal (si tiene un problema)', '', 'Ej: la cédula no coincide', 160),
      primario: 'Guardar la revisión', icono: 'check', listo: 'Listo: acta revisada.', baseHoja: Object.assign({}, h),
      ops: () => {
        const r = ($('eqCampos').querySelector('input[name="ehRev"]:checked') || {}).value, nota = valor('ehNotaRev');
        if (r === 'problema' && nota.length < 5) return fallar('Cuenta qué está mal para que el Encargado lo corrija.', 'ehNotaRev');
        return [['mezclar', 'hojas', h.id, { revision: r === 'problema' ? 'problema' : 'ok', revisadaPor: persona().nombre, revisadaEn: ahora(), notaRevision: r === 'problema' ? nota : '' }],
          r === 'problema' ? aviso('equipos', 'Un acta tiene un problema', `${persona().nombre}: acta ${numActa(h)} de ${h.persona}. ${nota}`, false, sedeDe(h)) : null];
      } });
  }
  function corregir(h) {
    abrir({ titulo: `Corregir acta ${numActa(h)}`, sub: `Problema: ${h.notaRevision || 'sin nota'}`,
      campos: `<div class="fields cols">${campoTxt('ehPersona', 'Nombre', h.persona, '', 80)}${campoTxt('ehCedula', 'Cédula', h.cedula, '', 12)}</div>` +
        camposProyecto(h) +
        '<p class="meta">Si el problema es la firma de la entrega, que la persona firme otra vez (si no, déjalo en blanco):</p>' + campoFirma('ehFirmaP', 'Firma de quien recibe (otra vez)', ''),
      primario: 'Mandar otra vez a Soporte', icono: 'enviar', listo: 'Listo: el acta volvió a Soporte para revisarla.', baseHoja: Object.assign({}, h),
      ops: () => {
        const ced = valor('ehCedula').replace(/\D/g, ''), p = valor('ehPersona');
        if (p.length < 5 || ced.length < 5 || ced.length > 12) return fallar('Revisa el nombre y la cédula.');
        const proy = window.Proyectos.datos('ehProy', h);
        if (!proy) return fallar('Escoge un proyecto que siga abierto.', 'ehProy');
        const cambio = { persona: p, cedula: ced, ...proy, codigoProyecto: proy.proyectoId || (valor('ehProy') === 'anterior' ? h.codigoProyecto || '' : ''), revision: 'pendiente', revisadaPor: '', revisadaEn: '', notaRevision: '' };
        if (firmada('ehFirmaP')) { cambio.firmaPersona = leerFirma('ehFirmaP'); if (cambio.firmaPersona.length > MAX_FIRMA) return fallar('La firma quedó muy pesada. Bórrala y fírmala más sencilla.'); }
        const ops = [['mezclar', 'hojas', h.id, cambio]];
        // Si cambió el nombre o la cédula, los equipos que siguen con esa persona quedan con el dato corregido.
        porDevolver(h).forEach(x => { const e = eqPorId(x.id); if (e && e.estado === 'asignado' && (e.asignadoA !== p || e.asignadoCedula !== ced || (e.proyecto || '') !== proy.proyecto || e.proyectoId !== proy.proyectoId)) ops.push(['mezclar', 'equipos', e.id, { asignadoA: p, asignadoCedula: ced, ...proy, historial: conPaso(e, { tipo: 'correccion', persona: p, nota: `Se corrigió el acta ${numActa(h)}`, hojaId: h.id }) }]); });
        return ops.concat([aviso('soporte', 'Acta corregida para revisar', `${persona().nombre} corrigió el acta ${numActa(h)} de ${p}.`, true, sedeDe(h))]);
      } });
    activarFirma('ehFirmaP');
  }
  function programar(e) {
    if (!activos().length) { A().toast('No hay equipos para programarles tareas.'); return true; }
    const ops = activos().map(x => [x.id, `${x.serial} · ${x.tipo} ${x.marca} (${x.estado === 'bodega' ? 'bodega' : x.asignadoA || x.estado})`]);
    const manana = (() => { const d = new Date(hoy() + 'T12:00:00'); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })();
    abrir({ titulo: 'Programar mantenimiento o backup', sub: 'Le llega al Encargado de equipos con aviso.',
      campos: campoSel('ehEq', 'Equipo', ops, e ? e.id : ops[0][0]) + `<div class="fields cols">${campoSel('ehTipo', 'Qué hay que hacer', Object.keys(TIPO_TAREA).map(k => [k, TIPO_TAREA[k]]), 'mantenimiento')}${campoTxt('ehFecha', 'Para cuándo', manana, '', 10, 'date')}</div>` +
        campoTxt('ehNota', 'Detalle', '', 'Ej: la batería dura poco', 160),
      primario: 'Programar', icono: 'programar', listo: 'Listo: tarea programada. El Encargado ya tiene el aviso.',
      ops: () => {
        const eq = eqPorId(valor('ehEq')), tipo = valor('ehTipo'), fecha = valor('ehFecha'), nota = valor('ehNota');
        if (!eq) return fallar('Escoge el equipo.', 'ehEq');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < hoy()) return fallar('Escoge una fecha de hoy en adelante.', 'ehFecha');
        if (D().tareasEq.some(t => t.estado === 'pendiente' && t.equipoId === eq.id && t.tipo === tipo)) return fallar('Ese equipo ya tiene esa tarea pendiente.');
        return [['set', 'tareasEq', window.nube.idNuevo('ta'), { equipoId: eq.id, serial: eq.serial, sede: sedeDe(eq), tipo, fecha, nota, pidio: persona().nombre, pidioRol: miRol(), estado: 'pendiente', hechaPor: '', hechaEn: '', resultado: '', en: ahora() }],
          aviso('equipos', `${TIPO_TAREA[tipo]} programado`, `${persona().nombre}: ${TIPO_TAREA[tipo].toLowerCase()} del ${eq.serial} para el ${A().fechaCorta(fecha)}.${nota ? ' ' + nota : ''}`, false, sedeDe(eq))];
      } });
  }
  function hecha(t) {
    const e = eqPorId(t.equipoId);
    abrir({ titulo: `${TIPO_TAREA[t.tipo] || 'Tarea'} del ${t.serial}`, sub: t.nota || '',
      campos: campoTxt('ehNota', 'Qué se hizo', '', 'Ej: batería revisada, se limpió el equipo', 160),
      primario: 'Marcar hecha', icono: 'check', listo: 'Listo: tarea hecha. Ya le avisamos a quien la pidió.', base: e ? fotoBase([e]) : {},
      ops: () => {
        const nota = valor('ehNota'); if (nota.length < 4) return fallar('Cuenta en pocas palabras qué se hizo.', 'ehNota');
        if (e && cambiaron([e.id])) return fallar('El equipo cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.');
        const ops = [['mezclar', 'tareasEq', t.id, { estado: 'hecha', hechaPor: persona().nombre, hechaEn: ahora(), resultado: nota }]];
        if (e && e.estado !== 'baja') {
          const tipo = t.tipo === 'backup' ? 'backup' : t.tipo === 'mantenimiento' ? 'mantenimiento' : 'revision';
          const cambio = { historial: conPaso(e, { tipo, persona: persona().nombre, nota }) };
          if (tipo === 'mantenimiento') cambio.ultimoMtto = hoy();
          if (tipo === 'backup') cambio.ultimoBackup = hoy();
          // Si el equipo está en Recibidos, esa parte queda lista allá también.
          if (e.estado === 'recibido' && tipo !== 'revision') cambio.pendientes = Object.assign({ mtto: false, backup: false }, pend(e), { [tipo === 'backup' ? 'backup' : 'mtto']: false });
          ops.push(['mezclar', 'equipos', e.id, cambio]);
        }
        ops.push(aviso(t.pidioRol, `${TIPO_TAREA[t.tipo] || 'Tarea'} hecho`, `${persona().nombre} hizo ${(TIPO_TAREA[t.tipo] || 'la tarea').toLowerCase()} del ${t.serial}: ${nota}`, false, sedeDe(e || t)));
        return ops;
      } });
  }
  function nuevo() {
    const sedeDef = veTodasSedes() && filtroSede !== 'todas' ? filtroSede : sedeDe(persona());
    abrir({ titulo: 'Registrar equipo nuevo', sub: 'Queda en bodega, listo para entregar.',
      campos: `<div class="fields cols"><div class="field"><label for="ehSerial">Serial</label><div class="con-scan"><input id="ehSerial" type="text" maxlength="40" autocomplete="off" placeholder="Ej: DEMO-0013"><button type="button" class="btn small" data-accion="escanear" data-modo="nuevo">Escanear</button></div></div>${campoSel('ehTipo', 'Tipo', TIPOS_EQ.map(t => [t, t]), 'Portátil')}</div>` +
        (veTodasSedes() ? campoSel('ehSede', 'Sede', SEDES.map(s => [s, s]), sedeDef) : `<p class="meta">Sede: <b>${esH(sedeDef)}</b></p>`) +
        `<div class="fields cols">${campoTxt('ehMarca', 'Marca', '', 'Ej: Lenovo', 40)}${campoTxt('ehModelo', 'Modelo', '', 'Ej: ThinkPad E14', 60)}</div>` + campoTxt('ehObs', 'Observaciones', '', '', 160) + camposCompra({}),
      primario: 'Registrar', icono: 'mas', listo: 'Listo: equipo registrado en bodega.',
      ops: () => {
        const serial = valor('ehSerial').toUpperCase(), marcaV = valor('ehMarca'), modelo = valor('ehModelo');
        const sede = veTodasSedes() ? valor('ehSede') : sedeDef;
        if (!SEDES.includes(sede)) return fallar('Escoge la sede.', 'ehSede');
        if (!/^[A-Z0-9-]{4,30}$/.test(serial)) return fallar('Escribe el serial (letras, números y guiones, de 4 a 30 caracteres).', 'ehSerial');
        if (D().equipos.some(e => normSerial(e.serial) === normSerial(serial))) return fallar('Ya hay un equipo con ese serial (los guiones, los puntos y los espacios no cuentan).', 'ehSerial');
        if (!marcaV) return fallar('Escribe la marca.', 'ehMarca');
        const compra = leerCompra(); if (typeof compra === 'string') return false;
        return [['set', 'equipos', window.nube.idNuevo('eq'), { serial, sede, tipo: valor('ehTipo'), marca: marcaV, modelo, estado: 'bodega', asignadoA: '', asignadoCedula: '', proyecto: '', ultimoMtto: '', ultimoBackup: '', obs: valor('ehObs'), ...compra,
          pendientes: { mtto: false, backup: false }, historial: [{ fecha: hoy(), tipo: 'registro', persona: persona().nombre, nota: `Equipo registrado en bodega (${sede})`, por: persona().nombre }] }]];
      } });
  }
  /** Solo la Jefe traslada un equipo de una sede a otra (con una línea en el historial). */
  function cambiarSede(e) {
    const actual = sedeDe(e), otras = SEDES.filter(s => s !== actual);
    abrir({ titulo: `Cambiar de sede: ${e.serial}`, sub: `${e.tipo} ${e.marca} ${e.modelo} · hoy está en ${actual}.`,
      campos: campoSel('ehSede', 'Nueva sede', otras.map(s => [s, s]), otras[0]) + campoTxt('ehNota', 'Motivo o nota (opcional)', '', 'Ej: traslado a la sede regional', 160),
      primario: 'Cambiar de sede', icono: 'flecha', listo: 'Listo: sede cambiada.', base: fotoBase([e]),
      ops: () => {
        const nueva = valor('ehSede'), nota = valor('ehNota');
        if (!otras.includes(nueva)) return fallar('Escoge una sede distinta.', 'ehSede');
        if (cambiaron([e.id])) return fallar('El equipo cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.');
        return [['mezclar', 'equipos', e.id, { sede: nueva, historial: conPaso(e, { tipo: 'traslado', persona: persona().nombre, nota: `Traslado de ${actual} a ${nueva}${nota ? ': ' + nota : ''}` }) }]];
      } });
  }

  /* ---------- compra y garantía ---------- */
  /** Los 4 datos de compra (todos opcionales): fecha de compra, garantía hasta, proveedor y costo en pesos. */
  const camposCompra = e => `<div class="section-label">Compra y garantía (opcional)</div><div class="fields cols">${campoTxt('ehFCompra', 'Fecha de compra', e.fechaCompra || '', '', 10, 'date')}${campoTxt('ehGarantia', 'Garantía hasta', e.garantiaHasta || '', '', 10, 'date')}</div>` +
    campoTxt('ehProveedor', 'Proveedor', e.proveedor || '', 'Ej: Tecnoventas Ejemplo S. A. S.', 60) + campoTxt('ehCosto', 'Costo en pesos', Number(e.costo) > 0 ? e.costo : '', 'Solo números', 12, 'text');
  /** Lee y revisa esos 4 datos: devuelve el objeto o falla con un aviso (y devuelve un texto). */
  function leerCompra() {
    const fc = valor('ehFCompra'), gh = valor('ehGarantia'), pv = valor('ehProveedor'), cs = valor('ehCosto').replace(/[\s$.]/g, '');
    if (fc && (!/^\d{4}-\d{2}-\d{2}$/.test(fc) || fc > hoy())) return fallar('Revisa la fecha de compra: no puede ser de mañana.', 'ehFCompra') || 'x';
    if (gh && !/^\d{4}-\d{2}-\d{2}$/.test(gh)) return fallar('Revisa la fecha en que termina la garantía.', 'ehGarantia') || 'x';
    if (fc && gh && gh < fc) return fallar('La garantía no puede terminar antes de la compra.', 'ehGarantia') || 'x';
    if (cs && (!/^\d{1,10}$/.test(cs) || Number(cs) > 1000000000)) return fallar('Escribe el costo en pesos, solo números (hasta 1.000.000.000).', 'ehCosto') || 'x';
    return { fechaCompra: fc, garantiaHasta: gh, proveedor: pv, costo: cs ? Number(cs) : 0 };
  }
  function datosCompra(e) {
    abrir({ titulo: `Compra y garantía del ${e.serial}`, sub: `${e.tipo} ${e.marca} ${e.modelo}. Todo es opcional.`, campos: camposCompra(e),
      primario: 'Guardar', icono: 'check', listo: 'Listo: datos de compra y garantía guardados.', base: fotoBase([e]),
      ops: () => {
        const c = leerCompra(); if (typeof c === 'string') return false;
        if (cambiaron([e.id])) return fallar('El equipo cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.');
        return [['mezclar', 'equipos', e.id, Object.assign({}, c, { historial: conPaso(e, { tipo: 'compra', persona: persona().nombre, nota: [c.fechaCompra ? 'compra ' + A().fechaCorta(c.fechaCompra) : '', c.garantiaHasta ? 'garantía hasta ' + A().fechaCorta(c.garantiaHasta) : '', c.proveedor, c.costo ? A().cop(c.costo) : ''].filter(Boolean).join(' · ') || 'Se borraron los datos de compra' }) })]];
      } });
  }

  /* ---------- baja de un equipo ---------- */
  /** Pedir la baja (Encargado) o darla directamente (la Jefe): motivo y una nota obligatoria. */
  function baja(e) {
    const directa = apruebaBajas();
    abrir({ titulo: `${directa ? 'Dar de baja' : 'Pedir la baja del'} ${directa ? 'el ' : ''}${e.serial}`, sub: directa ? 'El equipo sale de las cifras y ya no se puede entregar. Su hoja de vida queda en «De baja».' : 'La Jefe decide. Mientras tanto el equipo sigue donde está.',
      campos: `<p class="meta">${esH(`${e.tipo} ${e.marca} ${e.modelo}`)} · ${esH(quienTiene(e))}</p>` + campoSel('ebMotivo', 'Por qué', Object.keys(MOTIVO_BAJA).map(k => [k, MOTIVO_BAJA[k]]), 'danado') +
        campoTxt('ebNota', 'Cuenta qué pasó (obligatorio)', '', 'Ej: no enciende y el arreglo cuesta más que uno nuevo', 200),
      primario: directa ? 'Dar de baja' : 'Pedir la baja', icono: 'borrar', listo: directa ? 'Listo: el equipo quedó de baja.' : 'Listo: la baja quedó pedida. La Jefe ya tiene el aviso.', base: fotoBase([e]),
      ops: () => {
        const motivo = valor('ebMotivo'), nota = valor('ebNota');
        if (nota.length < 5) return fallar('Cuenta qué pasó (al menos unas palabras).', 'ebNota');
        if (!['bodega', 'recibido'].includes(e.estado)) return fallar('Un equipo asignado primero se recibe (devolución) y después se da de baja.');
        if (cambiaron([e.id])) return fallar('El equipo cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.');
        const pedida = { motivo, nota, por: persona().nombre, porRol: miRol(), en: hoy() }, texto = `${MOTIVO_BAJA[motivo]}: ${nota}`;
        if (!directa) return [['mezclar', 'equipos', e.id, { bajaPedida: pedida, historial: conPaso(e, { tipo: 'baja-pedida', persona: persona().nombre, nota: texto }) }],
          aviso('jefe', 'Piden la baja de un equipo', `${persona().nombre} pide dar de baja el ${e.serial} (${e.tipo} ${e.marca}). ${texto}`, false, sedeDe(e))];
        return cerrarBaja(e, pedida, texto);
      } });
  }
  /** Lo que se escribe al dar de baja: el equipo pasa a «baja» y las tareas pendientes de la agenda se cierran. */
  function cerrarBaja(e, pedida, texto) {
    const ops = [['mezclar', 'equipos', e.id, { estado: 'baja', bajaPedida: pedida, bajaPor: persona().nombre, bajaEn: hoy(), historial: conPaso(e, { tipo: 'baja', persona: persona().nombre, nota: texto }) }]];
    tareasPend().filter(t => t.equipoId === e.id).forEach(t => ops.push(['mezclar', 'tareasEq', t.id, { estado: 'hecha', hechaPor: persona().nombre, hechaEn: ahora(), resultado: 'El equipo se dio de baja' }]));
    if (pedida.porRol && pedida.porRol !== miRol()) ops.push(aviso(pedida.porRol, 'Aprobaron la baja', `${persona().nombre} aprobó la baja del ${e.serial}. ${texto}`, false, sedeDe(e)));
    return ops;
  }
  function aprobarBaja(e) {
    const b = bajaDe(e);
    abrir({ titulo: `Aprobar la baja del ${e.serial}`, sub: `${e.tipo} ${e.marca} ${e.modelo}`,
      campos: `<p><b>${esH(MOTIVO_BAJA[b.motivo] || b.motivo)}:</b> ${esH(b.nota)}</p><p class="meta">La pidió ${esH(b.por)} el ${esH(A().fechaCorta(b.en))}. Al aprobarla, el equipo sale de las cifras, ya no se puede entregar y las tareas pendientes de la agenda se cierran. La hoja de vida queda en «De baja».</p>`,
      primario: 'Aprobar la baja', icono: 'check', listo: 'Listo: el equipo quedó de baja.', base: fotoBase([e]),
      ops: () => (cambiaron([e.id]) ? fallar('El equipo cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.') : cerrarBaja(e, b, `${MOTIVO_BAJA[b.motivo] || b.motivo}: ${b.nota}`)) });
  }
  function noAprobarBaja(e) {
    const b = bajaDe(e);
    abrir({ titulo: `No aprobar la baja del ${e.serial}`, sub: `${MOTIVO_BAJA[b.motivo] || b.motivo}: ${b.nota}`,
      campos: campoTxt('ebPorque', 'Por qué no (obligatorio)', '', 'Ej: todavía sirve, se arregla con una pieza', 160),
      primario: 'No aprobar', icono: 'x', listo: 'Listo: no se aprobó la baja. El equipo sigue igual.', base: fotoBase([e]),
      ops: () => {
        const por = valor('ebPorque'); if (por.length < 5) return fallar('Cuenta por qué no se aprueba.', 'ebPorque');
        if (cambiaron([e.id])) return fallar('El equipo cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.');
        return [['mezclar', 'equipos', e.id, { bajaPedida: null, historial: conPaso(e, { tipo: 'baja-no', persona: persona().nombre, nota: `No se aprobó la baja (${MOTIVO_BAJA[b.motivo] || b.motivo}): ${por}` }) }],
          b.porRol && b.porRol !== miRol() ? aviso(b.porRol, 'No aprobaron la baja', `${persona().nombre} no aprobó la baja del ${e.serial}: ${por}`, false, sedeDe(e)) : null];
      } });
  }

  /* ---------- verificar equipos (contar con el escáner) ---------- */
  const ALCANCES = [['bodega', 'Los que están en bodega y en Recibidos'], ['asignado', 'Los asignados a personas'], ['todos', 'Todos']];
  const esperados = () => activos().filter(e => verif.alcance === 'todos' || (verif.alcance === 'asignado' ? e.estado === 'asignado' : e.estado !== 'asignado'));
  const filaVerif = (e, conX) => `<li><span class="serial-chip">${esH(e.serial)}</span> <span class="meta">${esH(e.tipo)} ${esH(e.marca)} · ${esH(quienTiene(e))}${conX && !esperados().some(x => x.id === e.id) ? ' · fuera de lo que escogiste' : ''}</span>${conX ? `<button type="button" class="btn-x" data-accion="verquitar" data-id="${esH(e.id)}" aria-label="Quitar ${esH(e.serial)} de los verificados" title="Quitar">×</button>` : ''}</li>`;
  /* El avance de una verificación se guarda en el teléfono (un día): si se cierra la hoja o se acaba la batería, se sigue donde iba. */
  const LS_VERIF = 'equipos.verificacion';
  const correoVerif = () => String((persona() && persona().correo) || '').toLowerCase();
  const leerVerif = () => { try { const j = JSON.parse(localStorage.getItem(LS_VERIF) || 'null'); if (!j || !Array.isArray(j.ids) || Date.now() - Date.parse(j.en) > 864e5) { localStorage.removeItem(LS_VERIF); return null; } if (j.quien && j.quien !== correoVerif()) return null; return j; } catch (e) { return null; } };
  const guardarVerif = () => { try { if (verif && verif.hechos.size) localStorage.setItem(LS_VERIF, JSON.stringify({ alcance: verif.alcance, ids: Array.from(verif.hechos), en: new Date().toISOString(), quien: correoVerif() })); else localStorage.removeItem(LS_VERIF); } catch (e) { /* sin guardar: igual se puede seguir */ } };
  const borrarVerif = () => { try { localStorage.removeItem(LS_VERIF); } catch (e) { /* nada */ } };
  /** Lo que se ve debajo del escáner: el resumen en vivo («Verificados 18 · Sin encontrar 2») y las dos listas. */
  function pintarVerif() {
    const c = $('evLista'); if (!c || !verif) return;
    const hechos = Array.from(verif.hechos).map(eqPorId).filter(Boolean), faltan = esperados().filter(e => !verif.hechos.has(e.id));
    c.innerHTML = `<p class="ver-resumen" role="status"><b>Verificados ${hechos.length}</b> · <b>Sin encontrar ${faltan.length}</b></p>` +
      `<div class="section-label">Verificados (${hechos.length})</div>${hechos.length ? `<ul class="ver-lista">${hechos.slice().reverse().map(x => filaVerif(x, true)).join('')}</ul>` : '<p class="meta">Todavía no has escaneado ninguno.</p>'}` +
      `<div class="section-label">Sin encontrar todavía (${faltan.length})</div>${faltan.length ? `<ul class="ver-lista">${faltan.map(filaVerif).join('')}</ul>` : '<p class="meta">Ya está todo lo que esperabas.</p>'}`;
  }
  function verificar() {
    verif = { alcance: 'bodega', hechos: new Set() };
    const previo = leerVerif(), retomados = previo ? previo.ids.filter(id => { const e = eqPorId(id); return e && e.estado !== 'baja'; }) : [];
    if (retomados.length) { verif.alcance = ALCANCES.some(a => a[0] === previo.alcance) ? previo.alcance : 'bodega'; retomados.forEach(id => verif.hechos.add(id)); }
    const viejos = activos().filter(sinVerificar).length;
    abrir({ titulo: 'Verificar equipos', sub: viejos ? `${viejos} ${viejos === 1 ? 'equipo lleva' : 'equipos llevan'} más de 6 meses sin verificarse.` : 'Todos se verificaron en los últimos 6 meses.',
      campos: (retomados.length ? `<div class="note">Sigues donde ibas: ya llevas ${retomados.length} ${retomados.length === 1 ? 'verificado' : 'verificados'} (guardados en este teléfono). Tócalos con la × si alguno no va.</div>` : '') + campoSel('evAlcance', 'Qué vas a revisar', ALCANCES, verif.alcance) + `<div class="acc-rap">${boton('verescanear', 'Escanear equipos', 'codigo', '', 'primary small')}</div>` +
        `<div class="field"><label for="evSerial">O escribe el serial</label><div class="con-scan"><input id="evSerial" type="text" maxlength="40" autocomplete="off" placeholder="Ej: DEMO-0001"><button type="button" class="btn small" data-accion="veragregar" data-id="">Agregar</button></div></div><div id="evLista"></div>`,
      primario: 'Guardar la verificación', icono: 'check', listo: 'Listo: equipos verificados.', esVerif: true, alGuardar: borrarVerif,
      ops: () => {
        const ids = Array.from(verif.hechos).map(eqPorId).filter(e => e && e.estado !== 'baja');
        if (!ids.length) return fallar('Escanea o escribe al menos un equipo.');
        accion.listo = `Listo: Verificados ${ids.length} · Sin encontrar ${esperados().filter(e => !verif.hechos.has(e.id)).length}.`;
        return ids.map(e => ['mezclar', 'equipos', e.id, { verificadoEn: hoy(), verificadoPor: persona().nombre }]);
      } });
    A().vigilar('shEq', () => $('eqForm'), () => (verif ? verif.hechos.size : 0));
    pintarVerif();
  }
  /** Marca un equipo como verificado (por escáner o escrito a mano). */
  function agregarVerif(s, enCamara) {
    if (!verif || !accion || !accion.esVerif) return { estado: 'no', texto: 'La verificación ya se cerró' };
    const dec = (estado, texto) => { if (!enCamara) A().toast(texto); return { estado, texto }; };   // con la cámara abierta el aviso sale dentro de la cámara
    const e = porSerial(s);
    if (!e) return dec('no', `No hay un equipo con el serial ${s}`);
    if (e.estado === 'baja') return dec('no', `El ${e.serial} está de baja: no se verifica.`);
    if (verif.hechos.has(e.id)) return dec('repetido', `${e.serial} ya estaba verificado.`);
    // Fuera de lo que se iba a revisar (por ejemplo, uno asignado cuando se escogió «los de bodega»): se anota igual, pero se dice.
    const fuera = !esperados().some(x => x.id === e.id);
    verif.hechos.add(e.id); pintarVerif(); guardarVerif();
    return fuera ? dec('fuera', `${e.serial} no está en lo que escogiste revisar (${ALCANCES.find(a => a[0] === verif.alcance)[1].toLowerCase()}). Se anotó igual.`) : dec('ok', `Verificado: ${e.serial}`);
  }
  /** Escanea uno tras otro con la cámara abierta todo el rato (sin cerrarla ni reiniciarla): cuenta, avisa de cada lectura y se cierra con «Terminar». */
  async function escanearVerif() {
    while (accion && accion.esVerif && !$('shEq').hidden) {
      const r = await leerSerial('Verificar equipos', activos().map(e => e.serial), {
        continuo: true, alLeer: s => agregarVerif(s, true),
        resumen: () => { const n = verif ? verif.hechos.size : 0, falta = verif ? esperados().filter(e => !verif.hechos.has(e.id)).length : 0; return { linea: `Verificados ${n} · Faltan ${falta}`, n }; }
      });
      // Un lector sin modo continuo (o una prueba) entrega un solo serial: se anota y se sigue pidiendo.
      if (typeof r !== 'string' || !r || !accion || !accion.esVerif || $('shEq').hidden) break;
      agregarVerif(r);
    }
    return true;
  }

  /* ---------- hoja de vida, acta y persona ---------- */
  const TIPO_PASO = { entrega: 'Entrega', devolucion: 'Devolución', mantenimiento: 'Mantenimiento', backup: 'Backup', bodega: 'A bodega', registro: 'Registro', revision: 'Revisión', correccion: 'Corrección del acta', compra: 'Compra y garantía', 'baja-pedida': 'Baja pedida', baja: 'De baja', 'baja-no': 'Baja no aprobada', traslado: 'Cambio de sede' };
  function ver(e) {
    e = A().detallePersona(e);
    const App = A(), st = EST[e.estado] || ['Sin estado', 'none'], hs = hojasDe(e.id), ts = D().tareasEq.filter(t => t.equipoId === e.id && t.estado === 'pendiente');
    // Lo más nuevo primero; si dos cosas son del mismo día, va primero la que se anotó después.
    const pasos = historial(e).map((x, i) => ({ x, i })).sort((a, b) => String(b.x.fecha).localeCompare(String(a.x.fecha)) || b.i - a.i).map(o => o.x);
    // El historial de un equipo crece con cada mantenimiento y backup: se muestra de 30 en 30.
    const pgH = UI.pagina('hist-eq-' + e.id, pasos.map(x => `<li><b>${esH(TIPO_PASO[x.tipo] || x.tipo)}${x.persona ? ': ' + esH(x.persona) : ''}</b><span class="meta">${esH(App.fechaCorta(x.fecha))}${x.nota ? ' · ' + esH(x.nota) : ''}</span></li>`), { n: 30, reiniciar: true });
    const bts = [], b = bajaDe(e), enBaja = e.estado === 'baja', gd = dias(e.garantiaHasta);
    if (esEncargado() && !enBaja) {
      if (e.estado === 'bodega' && !b) bts.push(boton('entregar', 'Entregar', 'entrega', e.id, 'primary small'));
      if (e.estado === 'asignado') { const p = personas().find(x => x.equipos.some(y => y.id === e.id)); if (p) bts.push(boton('devolver', 'Recibir (devolución)', 'devolucion', '', 'small', ` data-clave="${esH(p.clave)}"`)); }
      if (e.estado === 'recibido' && pend(e).mtto) bts.push(boton('mtto', 'Mantenimiento hecho', 'mantenimiento', e.id, 'primary small'));
      if (e.estado === 'recibido' && pend(e).backup) bts.push(boton('backup', 'Backup hecho', 'backup', e.id, 'small'));
      if (e.estado === 'recibido' && !pend(e).mtto && !pend(e).backup && !b) bts.push(boton('abodega', 'Pasar a bodega', 'bolsa', e.id, 'primary small'));
      if (['bodega', 'recibido'].includes(e.estado) && !b) bts.push(boton('pedirbaja', apruebaBajas() ? 'Dar de baja' : 'Pedir la baja', 'borrar', e.id, 'ghost small'));
      bts.push(boton('datoscompra', 'Compra y garantía', 'lapiz', e.id, 'ghost small'));
    }
    if (apruebaBajas() && !enBaja) bts.push(boton('cambiarsede', 'Cambiar de sede', 'flecha', e.id, 'ghost small'));
    if (apruebaBajas() && b && !enBaja) bts.push(boton('aprobarbaja', 'Aprobar la baja', 'check', e.id, 'primary small'), boton('noaprobarbaja', 'No aprobar', 'x', e.id, 'small'));
    if (programa() && !enBaja) bts.push(boton('programar', 'Programar tarea', 'programar', e.id, 'ghost small'));
    abrir({ titulo: `${e.serial} · ${e.tipo} ${e.marca}`, sub: e.modelo,
      campos: `<div class="eq-ficha">${placaEq(e, true, 'eq-grande')}<div class="cab-t"><b class="eq-serial-g">${esH(e.serial)}</b><span class="meta">${esH(descEq(e))}</span><div class="row">${App.pill(st[0], st[1])}${pillSede(e)}</div></div></div>
        <dl class="datos"><dt>Sede</dt><dd>${esH(sedeDe(e))}</dd><dt>Dónde está</dt><dd>${esH(quienTiene(e))}</dd>${e.proyecto ? `<dt>Proyecto</dt><dd>${esH(e.proyecto)}</dd>` : ''}
        <dt>Último mantenimiento</dt><dd>${esH(e.ultimoMtto ? App.fechaCorta(e.ultimoMtto) : 'Nunca')}</dd><dt>Último backup</dt><dd>${esH(e.ultimoBackup ? App.fechaCorta(e.ultimoBackup) : 'Nunca')}</dd>
        <dt>Última verificación</dt><dd>${esH(e.verificadoEn ? `${App.fechaCorta(e.verificadoEn)}${e.verificadoPor ? ' (' + e.verificadoPor + ')' : ''}` : 'Nunca')}</dd>
        ${e.fechaCompra ? `<dt>Comprado</dt><dd>${esH(App.fechaCorta(e.fechaCompra))}</dd>` : ''}${e.garantiaHasta ? `<dt>Garantía</dt><dd>hasta ${esH(App.fechaCorta(e.garantiaHasta))} <span class="meta">(${esH(textoGarantia(e))})</span></dd>` : ''}
        ${e.proveedor ? `<dt>Proveedor</dt><dd>${esH(e.proveedor)}</dd>` : ''}${Number(e.costo) > 0 ? `<dt>Costo</dt><dd>${esH(App.cop(e.costo))}</dd>` : ''}</dl>
        ${enBaja && b ? `<div class="aviso peligro" role="status"><span><b>De baja desde el ${esH(App.fechaCorta(e.bajaEn))}</b> (${esH(MOTIVO_BAJA[b.motivo] || b.motivo)}): ${esH(b.nota)}. La pidió ${esH(b.por)} y la aprobó ${esH(e.bajaPor || 'la Jefe')}. Ya no se entrega ni se cambia.</span></div>` : ''}
        ${!enBaja && b ? `<div class="aviso" role="status"><span><b>Baja pedida:</b> ${esH(MOTIVO_BAJA[b.motivo] || b.motivo)}: ${esH(b.nota)}. La pidió ${esH(b.por)} el ${esH(App.fechaCorta(b.en))}. Espera a la Jefe.</span></div>` : ''}
        ${!enBaja && e.estado === 'asignado' && esEncargado() ? '<p class="meta">Para darlo de baja primero hay que recibirlo (devolución).</p>' : ''}${!enBaja && gd != null && gd >= 0 && gd <= 30 ? `<div>${App.pill('Garantía ' + textoGarantia(e), 's-warn', 'aviso')}</div>` : ''}
        ${e.obs ? `<p class="meta">${esH(e.obs)}</p>` : ''}${bts.length ? `<div class="tarea-pie">${bts.join('')}</div>` : ''}
        ${ts.length ? `<div class="section-label">Agenda (${ts.length})</div><div class="list">${ts.map(tarjetaTarea).join('')}</div>` : ''}
        <div class="section-label">Actas (${hs.length})</div>${hs.length ? `<div class="list">${hs.map(tarjetaActa).join('')}</div>` : '<p class="meta">Sin actas.</p>'}
        <div class="section-label">Historial</div><ol class="linea">${pgH.html || '<li><span class="meta">Sin historial.</span></li>'}</ol>${pgH.mas}` });
    accion.volverA = e.id;
  }
  /** El acta como la hoja de papel: encabezado, datos, tabla de equipos y de otros, firma y devolución. */
  function htmlActa(h) {
    const App = A(), fp = firma(h.firmaPersona), eqs = lista(h.equipos), otros = lista(h.otros);
    const porFila = {}; eqs.forEach(x => { const f = FILA_DE[x.tipo] || String(x.tipo || 'OTRO').toUpperCase(); (porFila[f] = porFila[f] || []).push(x); });
    const filas = FILAS_EQ.concat(Object.keys(porFila).filter(f => !FILAS_EQ.includes(f)));
    const celdaEq = f => { const xs = porFila[f] || []; return `<tr${xs.length ? ' class="llena"' : ''}><td>${esH(f)}</td><td>${esH(xs.map(x => x.serial).join(', '))}</td><td>${xs.length ? xs.reduce((c, x) => c + (Number(x.cantidad) || 1), 0) : ''}</td><td>${esH(xs.map(x => [x.marca, x.modelo, x.obs].filter(Boolean).join(' ')).join('; '))}</td></tr>`; };
    const otrosFijos = OTROS.filter(o => o !== 'Cargador'), extraOtros = otros.filter(o => !otrosFijos.includes(o.nombre));
    const celdaOtro = (nombre, cant) => `<tr${cant ? ' class="llena"' : ''}><td>${esH(String(nombre).toUpperCase())}</td><td></td><td>${esH(cant || '')}</td><td></td></tr>`;
    const devs = lista(h.devoluciones);
    return `<article class="acta-doc" id="actaDoc">
      <header class="acta-cab"><span class="acta-logo">Control<br><small>demo</small></span><b>ENTREGA DE EQUIPOS Y HERRAMIENTAS</b><span class="acta-cod">Código: FT-DEMO<br>Versión: 01<br>Acta ${esH(numActa(h))}</span></header>
      <dl class="acta-datos"><dt>FECHA:</dt><dd>${esH(App.fechaCorta(h.fecha))}</dd><dt>NOMBRE:</dt><dd>${esH(h.persona)}</dd><dt>CÉDULA:</dt><dd>${esH(h.cedula || '')}</dd>
        <dt>PROYECTO:</dt><dd>${esH(h.proyecto || '')}</dd><dt>CÓDIGO PROYECTO:</dt><dd>${esH(h.codigoProyecto || '')}</dd></dl>
      <table class="acta-tabla"><thead><tr><th>EQUIPO</th><th>SERIAL</th><th>CANTIDAD</th><th>OBSERVACIONES</th></tr></thead>
        <tbody>${filas.map(celdaEq).join('')}<tr class="sep"><td colspan="4">OTROS</td></tr>${otrosFijos.map(o => celdaOtro(o, (otros.find(x => x.nombre === o) || {}).cantidad)).join('')}${extraOtros.map(o => celdaOtro(o.nombre, o.cantidad)).join('')}</tbody></table>
      <div class="acta-firma"><span>Firma recibido:</span>${fp ? `<img src="${esH(fp)}" alt="Firma de ${esH(h.persona)}">` : '<i></i>'}<span>CC ${esH(h.cedula || '')}</span></div>
      <div class="acta-dev"><b>FECHA DE DEVOLUCIÓN</b><span>${esH(devs.map(d => App.fechaCorta(d.fecha)).join(' · '))}</span></div>
      ${devs.length ? devs.map(d => `<div class="acta-firma"><span>Firma recibido:</span>${firma(d.firma) ? `<img src="${esH(firma(d.firma))}" alt="Firma de la devolución">` : '<i></i>'}<span>CC ${esH(h.cedula || '')} · ${esH(App.fechaCorta(d.fecha))}${Array.isArray(d.equipos) && d.equipos.length < eqs.length ? ' · ' + esH(eqs.filter(x => d.equipos.includes(x.id)).map(x => x.serial).join(', ')) : ''}</span></div>${d.obs ? `<p class="acta-nota">${esH(d.obs)}</p>` : ''}`).join('')
        : '<div class="acta-firma"><span>Firma recibido:</span><i></i><span>CC</span></div>'}
      <p class="acta-pie">Entregó: ${esH(h.encargado || h.por)} (${esH(((window.DEMO.rolDe(h.porRol) || {}).rolTxt) || 'Encargado de equipos')})${devs.length ? ' · Recibió la devolución: ' + esH(devs.map(d => d.recibio).join(', ')) : ''} · Documento de prueba</p>
    </article>`;
  }
  function verActa(h) {
    h = A().detallePersona(h);
    const r = REV[h.revision] || REV.pendiente, ea = EST_ACTA[estadoActa(h)];
    const bts = (puedeRevisar(h) ? boton('revisar', 'Revisar el acta', 'check', h.id, 'primary small') : '') + (h.revision === 'problema' && esEncargado() ? boton('corregir', 'Corregir', 'lapiz', h.id, 'primary small') : '') + boton('imprimir', 'Imprimir o guardar PDF', 'pdf', h.id, 'small');
    abrir({ titulo: `Acta ${numActa(h)}`, sub: h.persona,
      campos: `<div class="row">${A().pill(ea[0], ea[1])}${A().pill(r[0], r[1], r[2])}${h.revisadaPor ? `<span class="meta">Revisó ${esH(h.revisadaPor)}</span>` : ''}</div>${h.notaRevision ? `<p class="meta">Problema: ${esH(h.notaRevision)}</p>` : ''}
        ${htmlActa(h)}<div class="tarea-pie">${bts}</div>` });
  }
  /** Imprime solo el acta (en el teléfono sale «Guardar como PDF»). */
  function imprimir() {
    const doc = $('actaDoc'); if (!doc) return;
    const cont = document.createElement('div'); cont.id = 'impresion'; cont.innerHTML = doc.outerHTML;
    document.body.appendChild(cont); document.body.classList.add('imprimiendo');
    const fin = () => { document.body.classList.remove('imprimiendo'); cont.remove(); window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    try { window.print(); } catch (e) {}
    setTimeout(fin, 60000);
  }
  function verPersona(clave) {
    const p = personas().find(x => x.clave === clave); if (!p) return null;
    abrir({ titulo: p.nombre, sub: p.cedula ? 'C.C. ' + p.cedula : '',
      campos: `${esEncargado() && p.equipos.length ? `<div class="tarea-pie">${boton('devolver', 'Recibir sus equipos', 'devolucion', '', 'primary small', ` data-clave="${esH(p.clave)}"`)}</div>` : ''}
        <div class="section-label">Equipos que tiene (${p.equipos.length})</div>${p.equipos.length ? `<div class="list">${p.equipos.map(e => `<button type="button" class="card" data-accion="ver" data-id="${esH(e.id)}"><span class="card-title"><small>${esH(e.serial)}</small>${esH(e.tipo)} ${esH(e.marca)} ${esH(e.modelo)}</span></button>`).join('')}</div>` : '<p class="meta">No tiene equipos.</p>'}
        <div class="section-label">Actas (${p.hojas.length})</div>${p.hojas.length ? `<div class="list">${p.hojas.slice().sort((a, b) => String(b.en).localeCompare(String(a.en))).map(tarjetaActa).join('')}</div>` : '<p class="meta">Sin actas.</p>'}` });
    return true;
  }

  /* ---------- escáner de seriales ----------
     codigos.js (lector con la cámara) se descarga solo cuando se toca «Escanear». Si la cámara no sirve, queda escribir a mano. */
  const normSerial = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const porSerial = s => equipos().find(e => normSerial(e.serial) === normSerial(s));
  async function leerSerial(titulo, conocidos, extra) {
    try { await UI.cargarScript('codigos.js?v=2'); }
    catch (e) { A().toast('No se pudo abrir el lector de códigos. Revisa la conexión o escribe el serial.'); return null; }
    return window.Codigos.leer(Object.assign({ titulo, conocidos }, extra || {}));
  }
  /** Quién tiene el equipo, para decirlo cuando no se puede entregar. */
  const dondeEsta = e => (e.estado === 'baja' ? 'está de baja' : bajaDe(e) ? 'tiene una baja pedida' : e.estado === 'asignado' ? `lo tiene ${e.asignadoA || 'alguien'}` : e.estado === 'recibido' ? 'está en Recibidos y falta su mantenimiento o backup' : 'no está en bodega');
  async function escanear(modo) {
    if (modo === 'entrega' || modo === 'devolucion') return escanearEnActa(modo);
    if (modo === 'nuevo') return escanearNuevo();
    const s = await leerSerial('Escanear el serial del equipo', equipos().map(e => e.serial));
    if (!s) return true;
    const e = porSerial(s);
    if (e) { ver(e); return true; }
    buscar = s; pintar();
    A().toast(`No hay un equipo con el serial ${s}`);
    return true;
  }
  /** En «Registrar equipo nuevo»: el serial leído se escribe en el campo (sin recortarlo; si es muy largo o ya existe, se avisa). */
  async function escanearNuevo() {
    const s = await leerSerial('Escanear el serial del equipo nuevo', []);
    if (!s || !accion || $('shEq').hidden || !$('ehSerial')) return true;
    $('ehSerial').value = s; $('ehSerial').dispatchEvent(new Event('input', { bubbles: true }));
    const ya = porSerial(s);
    if (ya) A().toast(`Ojo: ya hay un equipo con el serial ${ya.serial}.`);
    else if (s.length > 30 || !/^[A-Z0-9-]{4,30}$/.test(s.toUpperCase())) A().toast(`El serial leído es «${s}»: solo se aceptan letras, números y guiones, de 4 a 30. Corrígelo en el campo.`);
    else A().toast(`Serial leído: ${s}`);
    return true;
  }
  /** En el acta de entrega marca el equipo escaneado; en la de devolución marca el que llega (y cambia de persona si es de otra). */
  async function escanearEnActa(modo) {
    const cajas = () => Array.from($('eqCampos').querySelectorAll('input[data-eq]'));
    const deSerial = s => cajas().find(c => { const e = eqPorId(c.dataset.eq); return e && normSerial(e.serial) === normSerial(s); });
    const s = await leerSerial(modo === 'entrega' ? 'Escanear el equipo que se entrega' : 'Escanear el equipo que devuelve', cajas().map(c => (eqPorId(c.dataset.eq) || {}).serial));
    if (!s || !accion || $('shEq').hidden) return true;
    const marcar = c => {
      const e = eqPorId(c.dataset.eq);
      if (c.checked) { A().toast(`${e.serial} ya está marcado.`); return; }
      c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true }));
      try { c.closest('.eq-acta').scrollIntoView({ block: 'center' }); } catch (x) {}
      A().toast(`Marcado: ${e.serial}`);
    };
    let c = deSerial(s);
    if (c) { marcar(c); return true; }
    const e = porSerial(s);
    if (!e) { A().toast(`No hay un equipo con el serial ${s}`); return true; }
    if (modo === 'entrega') { A().toast(`El ${e.serial} no se puede entregar: ${dondeEsta(e)}.`); return true; }
    const dueno = e.estado === 'asignado' ? personas().find(p => p.equipos.some(x => x.id === e.id)) : null;
    const op = dueno && $('ehQuien') ? Array.from($('ehQuien').options).find(o => o.value === dueno.clave) : null;
    if (!op) { A().toast(`El ${e.serial} no está por devolver: ${e.estado === 'asignado' ? dondeEsta(e) : 'ya está en ' + (e.estado === 'bodega' ? 'bodega' : 'Recibidos')}.`); return true; }
    $('ehQuien').value = dueno.clave; $('ehQuien').dispatchEvent(new Event('change', { bubbles: true }));
    c = deSerial(s); if (c) { if (!c.checked) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } A().toast(`Es de ${dueno.nombre}: cambié la lista a su nombre y marqué el ${e.serial}.`); }
    return true;
  }

  /* ---------- eventos ---------- */
  $('eqSecciones').addEventListener('click', e => {
    const b = e.target.closest('[data-sec]'); if (!b) return;
    irSeccion(b.dataset.sec);
  });
  function alTocar(e) {
    const rp = e.target.closest('[data-res-per]');
    if (rp) { perRes = rp.dataset.resPer === 'mesAnt' ? 'mesAnt' : 'mes'; A().pintarTodo(); return; }
    const fl = e.target.closest('[data-res-filtrar]');
    if (fl) {
      abrirConsultarCon({
        per: perRes, dia: diaRes, desde: desdeRes, hasta: hastaRes,
        valores: { sede: veTodasSedes() ? (filtroSede === 'todas' ? '' : filtroSede) : sedeDe(persona()) }
      });
      return;
    }
    const ci = e.target.closest('[data-cuadre-ir="equipos"]');
    if (ci) {
      abrirConsultarCon({
        per: perRes, dia: diaRes, desde: desdeRes, hasta: hastaRes,
        valores: { sede: veTodasSedes() ? (filtroSede === 'todas' ? '' : filtroSede) : sedeDe(persona()) }
      });
      return;
    }
    const dt = e.target.closest('[data-det]');
    if (dt && detReg && detReg.abrir(dt.dataset.det)) return;
    const sd = e.target.closest('[data-sede]');
    if (sd && (sd.dataset.sede === 'todas' || SEDES.includes(sd.dataset.sede))) { filtroSede = sd.dataset.sede; A().pintarTodo(); return; }
    const si = e.target.closest('[data-sede-ir]');
    if (si && SEDES.includes(si.dataset.sedeIr)) { seccion = 'equipos'; filtroSede = si.dataset.sedeIr; A().S.filtro.equipos = ''; A().pintarTodo(); return; }
    const b = e.target.closest('[data-accion]');
    if (!b) {
      if (!e.target.closest('summary, details.menu-mas, .tarea-pie')) {
        const c = e.target.closest('.eq-card[data-id]');
        if (c) { const eq0 = eqPorId(c.dataset.id); if (eq0) ver(eq0); }
      }
      return;
    }
    if (b.disabled) return;
    const id = b.dataset.id, eq = eqPorId(id), h = hojaPorId(id), t = D().tareasEq.find(x => x.id === id);
    const desde = $('eqCampos').contains(b) && accion ? accion.volverA : '';
    const mapa = {
      ver: () => eq && ver(eq), veracta: () => h && verActa(h), persona: () => verPersona(b.dataset.clave),
      borrarfirma: () => (accion ? borrarFirma(id) : null), deshacerfirma: () => (accion ? deshacerFirma(id) : null), imprimir: () => imprimir(),
      entregar: () => (esEncargado() ? entrega(eq ? eq.id : '') : null), devolver: () => (esEncargado() ? devolucion(b.dataset.clave) : null),
      mtto: () => (eq && esEncargado() && pend(eq).mtto ? trabajo(eq, 'mtto') : null), backup: () => (eq && esEncargado() && pend(eq).backup ? trabajo(eq, 'backup') : null),
      abodega: () => (eq && esEncargado() && eq.estado === 'recibido' && !pend(eq).mtto && !pend(eq).backup ? aBodega(eq) : null),
      revisar: () => (h && puedeRevisar(h) ? revisar(h) : null), corregir: () => (h && h.revision === 'problema' && esEncargado() ? corregir(h) : null),
      escanear: () => escanear(b.dataset.modo || ''),
      tipoeq: () => { tipoEq = tipoEq === id ? '' : id; pintar(); return true; },
      verhechas: () => { hechasAbiertas = !hechasAbiertas; pintar(); return true; },
      quitarfiltro: () => {
        const m = b.dataset.modo;
        if (m === 'actas') buscarActa = ''; else if (m === 'personas') buscarPers = ''; else { tipoEq = ''; vistaEq = ''; filtroSede = 'todas'; A().S.filtro.equipos = ''; if (m === 'todo') buscar = ''; }
        A().pintarTodo(); return true;
      },
      pedirbaja: () => (eq && esEncargado() && ['bodega', 'recibido'].includes(eq.estado) && !bajaDe(eq) ? baja(eq) : null),
      aprobarbaja: () => (eq && apruebaBajas() && bajaDe(eq) && ['bodega', 'recibido'].includes(eq.estado) ? aprobarBaja(eq) : null),
      noaprobarbaja: () => (eq && apruebaBajas() && bajaDe(eq) && ['bodega', 'recibido'].includes(eq.estado) ? noAprobarBaja(eq) : null),
      cambiarsede: () => (eq && apruebaBajas() && eq.estado !== 'baja' ? (cambiarSede(eq), true) : null),
      datoscompra: () => (eq && esEncargado() && eq.estado !== 'baja' ? datosCompra(eq) : null),
      verbaja: () => { bajasAbiertas = !bajasAbiertas; pintar(); return true; },
      verquitar: () => { if (!accion || !accion.esVerif || !verif) return null; verif.hechos.delete(id); pintarVerif(); guardarVerif(); return true; },
      verificar: () => (programa() ? verificar() : null), verescanear: () => (accion && accion.esVerif ? escanearVerif() : null),
      veragregar: () => { if (!accion || !accion.esVerif) return null; agregarVerif(valor('evSerial')); if ($('evSerial')) { $('evSerial').value = ''; $('evSerial').focus(); } return true; },
      programar: () => (programa() ? programar(eq) : null), hecha: () => (t && t.estado === 'pendiente' && esEncargado() ? hecha(t) : null),
      informe: () => (puedeInforme() ? (abrirInforme(), true) : null)
    };
    const fn = mapa[b.dataset.accion]; if (!fn) return;
    const r = fn();
    if (r === null) { A().toast('Eso ya cambió o no te toca. Revisa otra vez.'); return; }
    if (desde && accion && !['borrarfirma', 'deshacerfirma', 'imprimir'].includes(b.dataset.accion)) accion.volver = desde;
  }
  const ponerCC = () => { const cc = $('ehFirmaPCC'); if (cc && $('ehCedula')) cc.textContent = $('ehCedula').value.replace(/\D/g, '') || '—'; };
  $('eqContenido').addEventListener('click', alTocar);
  // Un grupo plegado se queda plegado al repintar (mientras la app esté abierta).
  $('eqContenido').addEventListener('toggle', e => {
    const d = e.target; if (!d || !d.matches || !d.matches('details.grupo-eq[data-grupo]')) return;
    if (d.open) gruposCerrados.delete(d.dataset.grupo); else gruposCerrados.add(d.dataset.grupo);
  }, true);
  $('eqContenido').addEventListener('keydown', e => { const t = e.target; if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('[role="button"][data-sede-ir]')) { e.preventDefault(); t.click(); } });
  // Lo escrito se guarda al instante, pero la lista se repinta 300 ms después de la última tecla.
  let cajaBuscando = 'qEq';
  const buscarLuego = UI.retardar(() => {
    // Solo se le devuelve el foco al buscador si la persona sigue escribiendo ahí (si ya tocó un resultado y se abrió una hoja, no se le roba el foco).
    const q = $(cajaBuscando), pos = q ? q.selectionStart : 0, seguia = !!q && document.activeElement === q;
    pintar();
    const n = $(cajaBuscando); if (n && seguia && $('shEq').hidden) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} }
  }, 300);
  $('eqContenido').addEventListener('input', e => {
    const id = e.target.id;
    if (id === 'qEq') buscar = e.target.value; else if (id === 'qAc') buscarActa = e.target.value; else if (id === 'qPe') buscarPers = e.target.value; else return;
    cajaBuscando = id; buscarLuego();
  });
  $('eqContenido').addEventListener('change', e => {
    const ss = e.target.closest('select[data-sede-sel]');
    if (ss) {
      if (ss.value === 'todas' || SEDES.includes(ss.value)) { filtroSede = ss.value; A().pintarTodo(); }
      const n = $('eqContenido').querySelector('select[data-sede-sel]'); if (n) n.focus();
      return;
    }
    const ms = e.target.closest('select[data-mostrar-sel]');
    if (ms) {
      const v = MOSTRAR.some(([k]) => k === ms.value) ? ms.value : '';
      if (ESTADOS_TABLERO.includes(v)) { A().S.filtro.equipos = v; vistaEq = ''; } else { A().S.filtro.equipos = ''; vistaEq = v; }
      A().pintarTodo();
      const n = $('eqContenido').querySelector('select[data-mostrar-sel]'); if (n) n.focus();
      return;
    }
    const ag = e.target.closest('select[data-agrupar-sel]');
    if (ag) {
      if (AGRUPAR_EQ.some(([k]) => k === ag.value)) { modoAgr = ag.value; try { localStorage.setItem(LS_AGR, modoAgr); } catch (x) { /* sin guardar: igual se ve */ } }
      A().pintarTodo();
      const n = $('eqContenido').querySelector('select[data-agrupar-sel]'); if (n) n.focus();
      return;
    }
    const ts = e.target.closest('select[data-tipoeq-sel]');
    if (ts) {
      tipoEq = ts.value; A().pintarTodo();
      const n = $('eqContenido').querySelector('select[data-tipoeq-sel]'); if (n) n.focus();
      return;
    }
    const ps = e.target.closest('select[data-res-persel]');
    if (ps) {
      // El período del Resumen es una lista desplegable: escoger una opción hace lo mismo que el botón de antes.
      perRes = ps.value; A().pintarTodo();
      const n = $('eqContenido').querySelector('select[data-res-persel]'); if (n) n.focus();
      return;
    }
    const rf = e.target.closest('[data-res-fecha]');
    if (!rf) return;
    const c = rf.dataset.resFecha;
    if (c === 'dia') diaRes = rf.value;
    else if (c === 'desde') desdeRes = rf.value;
    else if (c === 'hasta') hastaRes = rf.value;
    A().pintarTodo();
  });
  $('eqCampos').addEventListener('click', e => { if (e.target.closest('[data-accion]')) alTocar(e); });
  // En «Verificar equipos», Enter agrega el serial escrito (no guarda la hoja); y cambiar lo que se revisa recalcula «Sin encontrar».
  $('eqCampos').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'evSerial') { e.preventDefault(); agregarVerif(e.target.value.trim()); e.target.value = ''; } });
  $('eqCampos').addEventListener('input', e => { if (e.target.id === 'ehCedula' && $('ehQuien') === null) ponerCC(); });
  $('eqCampos').addEventListener('change', e => {
    if (e.target.id === 'ehQuien') pintarListaDevolucion();
    if (e.target.id === 'evAlcance' && verif) { verif.alcance = e.target.value; pintarVerif(); guardarVerif(); }
    if (e.target.id === 'ehProy' && $('ehCodigo')) $('ehCodigo').value = e.target.value === 'anterior' ? $('ehCodigo').defaultValue : e.target.value;
    // Al marcar un equipo se abren sus observaciones; si es un portátil, se suma un cargador en «Otros».
    const c = e.target.closest('input[data-eq]');
    if (c) {
      const det = c.closest('.eq-acta').querySelector('.eq-acta-det'); if (det && !c.dataset.hoja) det.hidden = !c.checked;
      const eqx = eqPorId(c.dataset.eq), car = $('eqCampos').querySelector('input[data-otro="Cargador"]');
      if (c.checked && eqx && eqx.tipo === 'Portátil' && car && !(Number(car.value) > 0)) car.value = 1;
    }
  });
  $('eqForm').addEventListener('submit', e => { e.preventDefault(); guardar(); });
  $('btnEntregar').addEventListener('click', () => { if (esEncargado()) entrega(''); });
  $('btnDevolver').addEventListener('click', () => { if (esEncargado()) devolucion(''); });
  $('btnNuevoEq').addEventListener('click', () => { if (esEncargado()) nuevo(); });

  /* ---------- base de datos en Excel (excel-bd.js): agregar equipos y cambiar fechas y observaciones ---------- */
  const cfgEquipos = () => ({
    clave: 'equipos', hoja: 'Equipos', titulo: 'Base de datos: equipos', sub: 'Una fila por equipo', archivo: 'Base de datos Equipos',
    acciones: ['Agregar', 'Cambiar', 'Eliminar'], puedeSubir: esEncargado, puedeBajar: puedeInforme, puedeEliminar: () => false,
    columnas: [
      { t: 'Serial', k: 'serial', clave: true, obligatoria: true, fija: true, unico: true, mayus: true, max: 30, ancho: 18, ayuda: 'Letras, números y guiones (4 a 30 caracteres). Obligatorio en una fila nueva; no cambia después.',
        normaliza: normSerial, tambien: () => equipos().filter(e => e.estado === 'baja').map(e => e.serial) },   // «DEMO-0001» y «DEMO0001» son el mismo, y el serial de un equipo de baja no se vuelve a registrar
      { t: 'Sede', k: 'sede', fija: true, lista: SEDES, ancho: 14 },
      { t: 'Tipo', k: 'tipo', obligatoria: true, fija: true, lista: TIPOS_EQ, ancho: 24 },
      { t: 'Marca', k: 'marca', obligatoria: true, fija: true, max: 40, ancho: 18 },
      { t: 'Modelo', k: 'modelo', fija: true, max: 60, ancho: 22 },
      { t: 'Estado', k: 'estado', gris: true, ancho: 16 }, { t: 'Asignado a', k: 'asignadoA', gris: true, ancho: 24 }, { t: 'Proyecto', k: 'proyecto', gris: true, ancho: 22 },
      { t: 'Último mantenimiento', k: 'ultimoMtto', tipo: 'fecha' }, { t: 'Último backup', k: 'ultimoBackup', tipo: 'fecha' },
      { t: 'Fecha de compra', k: 'fechaCompra', tipo: 'fecha' }, { t: 'Garantía hasta', k: 'garantiaHasta', tipo: 'fecha', vence: true, ayuda: 'Fecha fin de garantía: día/mes/año (sale en rojo si ya venció).' }, { t: 'Proveedor', k: 'proveedor', max: 60, ancho: 26 }, { t: 'Costo', k: 'costo', tipo: 'dinero', min: 0, max: 1000000000 },
      { t: 'Observaciones', k: 'obs', max: 160, ancho: 40 }],
    resumen: [
      { t: 'Por estado', col: 'estado', valores: ['Asignado', 'En bodega', 'En Recibidos'] },
      { t: 'Por sede', col: 'sede', valores: SEDES }
    ],
    // Los equipos de baja no van en la base de datos: ya no se cambian.
    filas: () => activos().filter(pasaSede).map(e => ({ id: e.id, v: { serial: e.serial, sede: sedeDe(e), tipo: e.tipo, marca: e.marca, modelo: e.modelo || '', estado: (EST[e.estado] || [e.estado])[0], asignadoA: e.asignadoA || '', proyecto: e.proyecto || '', ultimoMtto: e.ultimoMtto || '', ultimoBackup: e.ultimoBackup || '',
      fechaCompra: e.fechaCompra || '', garantiaHasta: e.garantiaHasta || '', proveedor: e.proveedor || '', costo: Number(e.costo) || 0, obs: e.obs || '' } })),
    ejemplo: { serial: 'DEMO-0099', sede: 'Bogotá', tipo: 'Portátil', marca: 'Lenovo', modelo: 'ThinkPad E14', obs: 'Equipo de ejemplo' },
    ayuda: [['Equipo nuevo', 'Queda en bodega, listo para entregar. Obligatorios: Serial (letras, números y guiones), Tipo y Marca.'],
      ['Qué se puede cambiar', 'Solo la fecha del último mantenimiento, la del último backup, la compra y garantía (fecha de compra, garantía hasta, proveedor y costo) y las observaciones (queda una línea en su historial). El serial, la sede, el tipo, la marca y el modelo no cambian en un equipo ya registrado. Entregar o recibir equipos se hace con el acta, en la app.'],
      ['Eliminar', 'Desde el Excel no se eliminan equipos. Para sacar uno, pide la baja en la app.']],
    revisar: (x, { nuevo }) => {
      if (nuevo && !/^[A-Z0-9-]{4,30}$/.test(String(x.v.serial))) x.errores.push('Serial: usa letras, números y guiones (de 4 a 30).');
      if (nuevo && !veTodasSedes() && x.v.sede && x.v.sede !== sedeDe(persona())) x.errores.push(`Sede: solo puedes registrar equipos en tu sede (${sedeDe(persona())}).`);
      if (x.v.fechaCompra && x.v.fechaCompra > hoy()) x.errores.push('Fecha de compra: no puede ser de mañana.');
      if (x.v.fechaCompra && x.v.garantiaHasta && x.v.garantiaHasta < x.v.fechaCompra) x.errores.push('Garantía hasta: no puede ser antes de la compra.');
    },
    bloqueaEliminar: id => {
      const e = eqPorId(id);
      if (!e) return 'Ese equipo ya no existe.';
      if (e.estado === 'asignado') return 'Está asignado a una persona: recíbelo primero.';
      if (hojasDe(id).length) return 'Tiene actas de entrega: se guardan como rastro y no se puede eliminar.';
      if (D().tareasEq.some(t => t.equipoId === id && t.estado === 'pendiente')) return 'Tiene tareas de mantenimiento o backup pendientes.';
      return null;
    },
    opsAgregar: x => [['set', 'equipos', window.nube.idNuevo('eq'), { serial: x.v.serial, sede: veTodasSedes() && SEDES.includes(x.v.sede) ? x.v.sede : sedeDe(persona()), tipo: x.v.tipo, marca: x.v.marca, modelo: x.v.modelo, estado: 'bodega', asignadoA: '', asignadoCedula: '', proyecto: '', ultimoMtto: x.v.ultimoMtto, ultimoBackup: x.v.ultimoBackup, fechaCompra: x.v.fechaCompra || '', garantiaHasta: x.v.garantiaHasta || '', proveedor: x.v.proveedor || '', costo: Number(x.v.costo) || 0, obs: x.v.obs,
      pendientes: { mtto: false, backup: false }, historial: [{ fecha: hoy(), tipo: 'registro', persona: persona().nombre, nota: 'Equipo registrado en bodega (desde el Excel)', por: persona().nombre }] }]],
    opsCambiar: x => { const e = eqPorId(x.id); return e ? [['mezclar', 'equipos', e.id, Object.assign({}, x.datos, { historial: conPaso(e, { tipo: 'revision', persona: persona().nombre, nota: 'Datos cambiados desde el Excel' }) })]] : []; },
    opsEliminar: x => [['borrar', 'equipos', x.id]]
  });
  window.ExcelBD.conectar($('eqContenido'), { equipos: cfgEquipos }, () => pintar());

  /* ---------- informe para la reunión (informes.js): Encargado, Soporte, Jefe y Gerente ---------- */
  function construirInforme({ periodo: per, sede }) {
    const App = A(), Inf = window.Informes;
    const sedeReal = veTodasSedes() ? (SEDES.includes(sede) ? sede : 'Todas') : sedeDe(persona());
    const enSede = x => sedeReal === 'Todas' || sedeDe(x) === sedeReal;
    const fCol = f => Inf.fechaCol(f);
    const enR = (f, r) => { const d = fCol(f); return !!d && d >= r.desde && d <= r.hasta; };
    const ant = per.anterior;
    const hoyC = Inf.hoyCol();
    const pl = (n, u, p) => `${n} ${n === 1 ? u : p}`;

    const todosEq = equipos().filter(enSede);
    const act = todosEq.filter(e => e.estado !== 'baja');
    const baj = todosEq.filter(e => e.estado === 'baja');
    const nAsig = act.filter(e => e.estado === 'asignado').length;
    const nBod = act.filter(e => e.estado === 'bodega').length;
    const nRec = act.filter(e => e.estado === 'recibido').length;
    const enBodLibres = act.filter(e => e.estado === 'bodega' && !bajaDe(e));

    // Por tipo (equipos activos)
    const mapaTipo = new Map();
    act.forEach(e => { const t = e.tipo || 'Otro'; mapaTipo.set(t, (mapaTipo.get(t) || 0) + 1); });
    const porTipo = Array.from(mapaTipo.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));

    // Actas de entrega y devoluciones
    const hsTodas = D().hojas.filter(enSede);
    const entPer = hsTodas.filter(h => enR(h.fecha || h.en, per)).sort((a, b) => String(b.fecha || b.en).localeCompare(String(a.fecha || a.en)));
    const entAnt = hsTodas.filter(h => enR(h.fecha || h.en, ant));
    const devsTodas = hsTodas.flatMap(h => lista(h.devoluciones).map(d => ({ h, d })));
    const devPer = devsTodas.filter(x => enR(x.d.fecha || x.d.en, per));
    const devAnt = devsTodas.filter(x => enR(x.d.fecha || x.d.en, ant));
    const actasRev = hsTodas.filter(h => h.revision === 'pendiente');
    const actasProb = hsTodas.filter(h => h.revision === 'problema');

    // Mantenimientos y backups hechos en el período (del historial de los equipos) y pendientes
    const pasosTipo = (tipo, r) => todosEq.flatMap(e => historial(e).filter(p => p.tipo === tipo && enR(p.fecha, r)).map(p => ({ e, p })));
    const mttosPer = pasosTipo('mantenimiento', per), mttosAnt = pasosTipo('mantenimiento', ant);
    const backsPer = pasosTipo('backup', per), backsAnt = pasosTipo('backup', ant);
    const recLista = act.filter(e => e.estado === 'recibido');
    const pendMttoRec = recLista.filter(e => pend(e).mtto);
    const pendBackRec = recLista.filter(e => pend(e).backup);
    const diasEnRecibidos = e => {
      const devs = historial(e).filter(p => p.tipo === 'devolucion' && p.fecha).map(p => fCol(p.fecha)).filter(Boolean).sort();
      const f = devs.pop();
      return f ? Math.max(0, Inf.diasEn(f, hoyC) - 1) : 0;
    };
    const recViejosMtto = pendMttoRec.map(e => ({ e, d: diasEnRecibidos(e) })).filter(x => x.d > 7).sort((a, b) => b.d - a.d);

    // Tareas de agenda
    const tsTodas = D().tareasEq.filter(enSede);
    const tsHechasPer = tsTodas.filter(t => t.estado === 'hecha' && enR(t.hechaEn || t.fecha, per));
    const tsHechasAnt = tsTodas.filter(t => t.estado === 'hecha' && enR(t.hechaEn || t.fecha, ant));
    const tsPend = tsTodas.filter(t => t.estado === 'pendiente').sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const tsVenc = tsPend.filter(t => String(t.fecha) < hoyC);

    // Garantías (90 días y 30 días), equipos sin mantenimiento > 6 meses, sin backup reciente (> 90 días) y bajas
    const gar90 = act.filter(e => { const d = dias(e.garantiaHasta); return d != null && d >= 0 && d <= 90; }).sort((a, b) => String(a.garantiaHasta).localeCompare(String(b.garantiaHasta)));
    const gar30 = gar90.filter(e => dias(e.garantiaHasta) <= 30);
    const viejosMtto = act.filter(viejoMtto);
    const TIPOS_CON_BACKUP = ['Portátil', 'Computador de escritorio', 'Tableta', 'Celular', 'Disco duro externo'];
    const sinBackRec = act.filter(e => {
      if (!TIPOS_CON_BACKUP.includes(e.tipo)) return false;
      const d = dias(e.ultimoBackup);
      return d == null || d < -90;
    });
    const bajasPendSede = bajasPend().filter(enSede);
    const bajasPedPer = todosEq.filter(e => bajaDe(e) && enR(bajaDe(e).en, per));
    const bajasAprobPer = baj.filter(e => enR(e.bajaEn, per));

    // Resumen por sede
    const porSede = SEDES.map(s => {
      const ls = equipos().filter(e => sedeDe(e) === s);
      const a = ls.filter(e => e.estado !== 'baja');
      return {
        sede: s, activos: a.length, asignados: a.filter(e => e.estado === 'asignado').length,
        bodega: a.filter(e => e.estado === 'bodega').length, recibidos: a.filter(e => e.estado === 'recibido').length,
        baja: ls.filter(e => e.estado === 'baja').length,
        tareasVenc: D().tareasEq.filter(t => sedeDe(t) === s && t.estado === 'pendiente' && String(t.fecha) < hoyC).length
      };
    });

    // 1. Lo más importante de la semana / período (3 a 5 frases concretas)
    const resumen = [];
    resumen.push(`Hoy hay ${pl(act.length, 'equipo activo', 'equipos activos')}${sedeReal === 'Todas' ? ' en las 3 sedes' : ' en ' + sedeReal}: ${nAsig} asignados, ${nBod} en bodega y ${nRec} en Recibidos (${baj.length} de baja fuera de la cifra).`);
    const totActasPer = entPer.length + devPer.length, totActasAnt = entAnt.length + devAnt.length;
    const difAct = totActasPer - totActasAnt;
    const cmpAct = totActasAnt === 0 && totActasPer > 0 ? 'sin actas en el período anterior'
      : difAct === 0 ? 'igual que el período anterior' : `${Math.abs(difAct)} ${difAct > 0 ? 'más' : 'menos'} que el período anterior`;
    resumen.push(`En el período se registraron ${pl(entPer.length, 'entrega', 'entregas')} y ${pl(devPer.length, 'devolución', 'devoluciones')} (${cmpAct}); quedan ${pl(actasRev.length, 'acta por revisar', 'actas por revisar')}${actasProb.length ? ` y ${actasProb.length} con problema` : ''}.`);
    resumen.push(`Se completaron ${pl(mttosPer.length, 'mantenimiento', 'mantenimientos')}, ${pl(backsPer.length, 'backup', 'backups')} y ${pl(tsHechasPer.length, 'tarea de agenda', 'tareas de agenda')}; ${tsVenc.length ? `hay ${pl(tsVenc.length, 'tarea atrasada hoy', 'tareas atrasadas hoy')}` : 'la agenda está al día hoy'}.`);
    if (viejosMtto.length || sinBackRec.length) {
      resumen.push(`Hoy hay ${pl(viejosMtto.length, 'equipo sin mantenimiento', 'equipos sin mantenimiento')} hace más de 6 meses y ${pl(sinBackRec.length, 'equipo con datos sin backup reciente', 'equipos con datos sin backup reciente')} (más de 90 días o sin registro).`);
    }
    if (recViejosMtto.length) {
      resumen.push(`${pl(recViejosMtto.length, 'equipo lleva', 'equipos llevan')} más de 7 días en «Recibidos» sin mantenimiento (${recViejosMtto.map(x => `${x.e.serial}: ${x.d} días`).join(', ')}), por lo que no se pueden volver a entregar.`);
    } else if (gar90.length || bajasPendSede.length) {
      resumen.push(`Hoy ${pl(gar90.length, 'garantía vence', 'garantías vencen')} en los próximos 90 días (${gar30.length} en ≤ 30 días) y hay ${pl(bajasPendSede.length, 'baja pendiente', 'bajas pendientes')} de aprobación por la Jefe.`);
    }

    // 2. Cifras clave (8 tarjetas: 4 del período + 4 foto de hoy, cada una con su explicación)
    const cifras = [
      { k: 'actas', t: 'Actas del período', tipo: 'periodo', valor: totActasPer, antes: totActasAnt, formato: 'entero', subirEsMalo: false,
        semaforo: actasProb.length > 0 ? 'rojo' : actasRev.length > 0 ? 'naranja' : 'verde',
        detalle: `${entPer.length} entregas · ${devPer.length} devoluciones · ${actasRev.length} por revisar${actasProb.length ? ` · ${actasProb.length} con problema` : ''}`,
        explicacion: 'Entregas y devoluciones de equipos registradas con acta en el período, más las que hoy faltan por revisar.' },
      { k: 'mttos', t: 'Mantenimientos hechos', tipo: 'periodo', valor: mttosPer.length, antes: mttosAnt.length, formato: 'entero', subirEsMalo: false,
        semaforo: recViejosMtto.length > 0 ? 'rojo' : pendMttoRec.length > 0 ? 'naranja' : 'verde',
        detalle: `${pendMttoRec.length} pendientes en Recibidos · ${viejosMtto.length} > 6 meses`,
        explicacion: 'Mantenimientos preventivos o de alistamiento anotados en la hoja de vida en el período.' },
      { k: 'backups', t: 'Backups hechos', tipo: 'periodo', valor: backsPer.length, antes: backsAnt.length, formato: 'entero', subirEsMalo: false,
        semaforo: sinBackRec.length > 0 || pendBackRec.length > 0 ? 'naranja' : 'verde',
        detalle: `${pendBackRec.length} pendientes en Recibidos · ${sinBackRec.length} sin backup reciente (> 90 días)`,
        explicacion: 'Copias de respaldo registradas en el período y equipos con información (portátiles, tabletas, celulares y discos) sin copia reciente.' },
      { k: 'tareasHechas', t: 'Tareas de agenda hechas', tipo: 'periodo', valor: tsHechasPer.length, antes: tsHechasAnt.length, formato: 'entero', subirEsMalo: false,
        semaforo: tsHechasPer.length > 0 ? 'verde' : 'naranja',
        detalle: `${pl(tsPend.length, 'pendiente', 'pendientes')} hoy · ${tsVenc.length} atrasadas`,
        explicacion: 'Tareas programadas de mantenimiento, backup o revisión cerradas en el período.' },
      { k: 'recibidos', t: 'Equipos en Recibidos (hoy)', tipo: 'hoy', valor: nRec, antes: null, formato: 'entero', subirEsMalo: true,
        semaforo: recViejosMtto.length > 0 ? 'rojo' : nRec > 0 ? 'naranja' : 'verde',
        detalle: `${pendMttoRec.length} sin mtto · ${pendBackRec.length} sin backup · ${act.length} activos (${nAsig} asig., ${nBod} bod., ${baj.length} baja)`,
        explicacion: 'Equipos devueltos que hoy esperan mantenimiento y backup antes de volver a bodega (los de baja quedan fuera).' },
      { k: 'sinMtto', t: 'Sin mantenimiento > 6 meses (hoy)', tipo: 'hoy', valor: viejosMtto.length, antes: null, formato: 'entero', subirEsMalo: true,
        semaforo: viejosMtto.length > 3 ? 'rojo' : viejosMtto.length > 0 ? 'naranja' : 'verde',
        detalle: `${sinBackRec.length} sin backup > 90 días${viejosMtto.length ? ` · Ej: ${viejosMtto.slice(0, 3).map(e => e.serial).join(', ')}` : ' · Todos al día'}`,
        explicacion: 'Equipos activos que llevan más de 180 días (6 meses) sin mantenimiento registrado en su hoja de vida.' },
      { k: 'garantias', t: 'Garantías ≤ 90 días (hoy)', tipo: 'hoy', valor: gar90.length, antes: null, formato: 'entero', subirEsMalo: true,
        semaforo: gar30.some(e => dias(e.garantiaHasta) <= 10) ? 'rojo' : gar90.length > 0 ? 'naranja' : 'verde',
        detalle: gar90.length ? `${gar30.length} en ≤ 30 días · Próxima: ${gar90[0].serial} (${textoGarantia(gar90[0])})` : 'Sin vencimientos en 90 días',
        explicacion: 'Equipos activos cuya garantía de fábrica vence en los próximos 90 días desde hoy.' },
      { k: 'tareasVenc', t: 'Tareas atrasadas (hoy)', tipo: 'hoy', valor: tsVenc.length, antes: null, formato: 'entero', subirEsMalo: true,
        semaforo: tsVenc.length > 0 ? 'rojo' : bajasPendSede.length > 0 ? 'naranja' : 'verde',
        detalle: `${tsVenc.length ? `Más antigua: ${App.fechaCorta(tsVenc[0].fecha)}` : 'Agenda al día'} · ${pl(bajasPendSede.length, 'baja por aprobar', 'bajas por aprobar')}`,
        explicacion: 'Tareas programadas en agenda cuya fecha límite ya pasó y siguen pendientes hoy (y solicitudes de baja pendientes).' }
    ];

    // 3. Gráficas SVG con frase de lectura debajo
    const pctAsig = act.length ? Math.round((nAsig / act.length) * 100) : 0;
    // «Ver detalle» de cada barra: qué equipos hay detrás (los mismos con que se contó la barra).
    const ordSerial = l => l.slice().sort((a, b) => String(a.serial).localeCompare(String(b.serial), 'es'));
    const filaEqInf = e => ({ titulo: `${e.serial} · ${e.tipo || ''} ${e.marca || ''}${e.modelo ? ' ' + e.modelo : ''}`.trim(), sub: [quienTiene(e), e.proyecto || '', `Sede ${sedeDe(e)}`].filter(Boolean).join(' · '), valor: (EST[e.estado] || [e.estado])[0], n: 1 });
    const graficas = [
      { titulo: 'Equipos por estado (hoy)', tipo: 'barras', formato: 'entero',
        lectura: act.length
          ? `De ${pl(act.length, 'equipo activo', 'equipos activos')}, ${nAsig} están asignados (${pctAsig} %), ${nBod} en bodega y ${nRec} en Recibidos (${baj.length} de baja fuera de la cifra).`
          : 'No hay equipos activos registrados en esta vista.',
        unidad: ['equipo', 'equipos'], fila: filaEqInf,
        datos: [
          { t: 'Asignado', n: nAsig, tono: 'verde', items: ordSerial(act.filter(e => e.estado === 'asignado')) },
          { t: 'En bodega', n: nBod, tono: 'azul', items: ordSerial(act.filter(e => e.estado === 'bodega')) },
          { t: 'En Recibidos', n: nRec, tono: 'naranja', items: ordSerial(act.filter(e => e.estado === 'recibido')) },
          { t: 'De baja', n: baj.length, tono: 'rojo', items: ordSerial(baj) }
        ] },
      { titulo: 'Equipos activos por tipo (hoy)', tipo: 'barras', formato: 'entero',
        lectura: porTipo.length && act.length
          ? `El tipo más numeroso es ${porTipo[0][0]}: ${porTipo[0][1]} de ${act.length} equipos activos (${Math.round((porTipo[0][1] / act.length) * 100)} %).`
          : 'Sin equipos activos clasificados por tipo.',
        unidad: ['equipo', 'equipos'], fila: filaEqInf,
        datos: porTipo.slice(0, 8).map(([t, n]) => ({ t, n, items: ordSerial(act.filter(e => (e.tipo || 'Otro') === t)) })) }
    ];
    if (sedeReal === 'Todas') {
      const topS = porSede.slice().sort((a, b) => b.activos - a.activos)[0];
      const totS = porSede.reduce((s, x) => s + x.activos, 0);
      graficas.push({
        titulo: 'Equipos activos por sede (hoy)', tipo: 'barras', formato: 'entero',
        lectura: totS && topS ? `${topS.sede} concentra la mayoría de equipos activos: ${topS.activos} de ${totS} (${Math.round((topS.activos / totS) * 100)} %).` : 'Sin equipos activos en las sedes.',
        datos: porSede.map(x => ({ t: x.sede, n: x.activos, items: ordSerial(act.filter(e => sedeDe(e) === x.sede)) })),
        unidad: ['equipo', 'equipos'], fila: filaEqInf
      });
    }

    // 4. Lo que se hizo
    const hecho = [];
    if (entPer.length || devPer.length) hecho.push(`Actas: ${pl(entPer.length, 'entrega', 'entregas')} y ${pl(devPer.length, 'devolución', 'devoluciones')} registradas.`);
    if (mttosPer.length || backsPer.length) hecho.push(`Soporte técnico: ${pl(mttosPer.length, 'mantenimiento', 'mantenimientos')} y ${pl(backsPer.length, 'backup', 'backups')} completados.`);
    if (tsHechasPer.length) hecho.push(`Agenda: ${pl(tsHechasPer.length, 'tarea cumplida', 'tareas cumplidas')} (${tsHechasPer.slice(0, 4).map(t => `${t.serial} ${TIPO_TAREA[t.tipo] || t.tipo}`).join(', ')}).`);
    if (bajasPedPer.length || bajasAprobPer.length) hecho.push(`Bajas: ${bajasPedPer.length} pedidas y ${bajasAprobPer.length} aprobadas en el período.`);
    if (sedeReal === 'Todas') hecho.push(`Por sede: ${porSede.map(x => `${x.sede} (${x.activos} activos: ${x.asignados} asig., ${x.bodega} bod., ${x.recibidos} rec.)`).join(' · ')}.`);

    // 5. Pendiente y alertas
    const alertas = [];
    recViejosMtto.forEach(({ e, d }) => alertas.push({ nivel: 'rojo', txt: `${e.serial} (${sedeDe(e)}): lleva ${d} días en «Recibidos» sin mantenimiento.` }));
    tsVenc.forEach(t => alertas.push({ nivel: 'rojo', txt: `Tarea atrasada (${TIPO_TAREA[t.tipo] || t.tipo}) en ${t.serial} (${sedeDe(t)}): era para el ${App.fechaCorta(t.fecha)}.` }));
    actasProb.forEach(h => alertas.push({ nivel: 'rojo', txt: `Acta ${numActa(h)} (${h.persona}, ${sedeDe(h)}) con problema: ${h.notaRevision || 'revisar'}.` }));
    gar90.forEach(e => {
      const d = dias(e.garantiaHasta);
      alertas.push({ nivel: d <= 10 ? 'rojo' : 'naranja', txt: `${e.serial} (${e.tipo} ${e.marca}, ${sedeDe(e)}): garantía ${textoGarantia(e)} (${App.fechaCorta(e.garantiaHasta)}).` });
    });
    if (viejosMtto.length) alertas.push({ nivel: 'naranja', txt: `Hay ${pl(viejosMtto.length, 'equipo activo sin mantenimiento', 'equipos activos sin mantenimiento')} hace más de 6 meses (${viejosMtto.slice(0, 4).map(e => e.serial).join(', ')}${viejosMtto.length > 4 ? '…' : ''}).` });
    if (sinBackRec.length) alertas.push({ nivel: 'naranja', txt: `Hay ${pl(sinBackRec.length, 'equipo con información sin backup reciente', 'equipos con información sin backup reciente')} (> 90 días o sin registro: ${sinBackRec.slice(0, 4).map(e => e.serial).join(', ')}${sinBackRec.length > 4 ? '…' : ''}).` });
    bajasPendSede.forEach(e => alertas.push({ nivel: 'naranja', txt: `${e.serial} (${sedeDe(e)}): baja pedida por ${bajaDe(e).por} (${MOTIVO_BAJA[bajaDe(e).motivo] || bajaDe(e).motivo}), espera aprobación de la Jefe.` }));
    if (actasRev.length) alertas.push({ nivel: 'naranja', txt: `Hay ${pl(actasRev.length, 'acta pendiente', 'actas pendientes')} por revisar por Soporte.` });

    // 6. Recomendaciones automáticas (3 a 6, con Quién y Por qué)
    const recomendaciones = [];
    const agregarRec = (txt, porque, quien) => { if (recomendaciones.length < 6) recomendaciones.push({ txt, porque, quien }); };
    if (recViejosMtto.length) {
      agregarRec(`Priorizar el mantenimiento de ${recViejosMtto.map(x => x.e.serial).join(', ')} en Recibidos`,
        `${recViejosMtto.length === 1 ? 'Lleva más de 7 días' : 'Llevan más de 7 días'} en «Recibidos» sin mantenimiento (${recViejosMtto.map(x => `${x.e.serial}: ${x.d} días`).join(', ')}).`, 'Encargado de equipos');
    } else if (pendMttoRec.length) {
      agregarRec(`Completar mantenimiento y backup de ${pendMttoRec.slice(0, 3).map(e => e.serial).join(', ')}`,
        'Están en «Recibidos» y no pueden volver a bodega hasta terminar su alistamiento.', 'Encargado de equipos');
    }
    if (gar90.length) {
      agregarRec(`Revisar fallas de ${gar90.slice(0, 3).map(e => e.serial).join(', ')} antes de que venza la garantía`,
        `${pl(gar90.length, 'equipo tiene', 'equipos tienen')} garantía por vencer en los próximos 90 días (${gar90.slice(0, 3).map(e => `${e.serial}: ${textoGarantia(e)}`).join('; ')}).`, 'Encargado de equipos y Soporte');
    }
    if (tsVenc.length) {
      agregarRec(`Cerrar ${pl(tsVenc.length, 'tarea atrasada', 'tareas atrasadas')} en la agenda de equipos`,
        `Siguen pendientes después de su fecha programada (${tsVenc.slice(0, 3).map(t => `${t.serial} ${TIPO_TAREA[t.tipo] || t.tipo} del ${App.fechaCorta(t.fecha)}`).join('; ')}).`, 'Encargado de equipos');
    }
    if (viejosMtto.length) {
      agregarRec(`Programar mantenimiento preventivo a ${pl(viejosMtto.length, 'equipo', 'equipos')} sin revisión hace más de 6 meses`,
        `Llevan más de 180 días sin mantenimiento registrado (${viejosMtto.slice(0, 4).map(e => e.serial).join(', ')}${viejosMtto.length > 4 ? '…' : ''}).`, 'Soporte y Encargado de equipos');
    }
    if (sinBackRec.length) {
      agregarRec(`Hacer backup a ${pl(sinBackRec.length, 'equipo', 'equipos')} sin copia reciente`,
        `Tienen información de campo y llevan más de 90 días sin respaldo o nunca se respaldaron (${sinBackRec.slice(0, 4).map(e => e.serial).join(', ')}${sinBackRec.length > 4 ? '…' : ''}).`, 'Encargado de equipos');
    }
    if (enBodLibres.length) {
      agregarRec(`Reutilizar ${pl(enBodLibres.length, 'equipo disponible', 'equipos disponibles')} en bodega antes de comprar nuevos`,
        `Hay equipos listos para entregar (${enBodLibres.slice(0, 4).map(e => `${e.serial} ${e.tipo}`).join(', ')}${enBodLibres.length > 4 ? '…' : ''}).`, 'Encargado de equipos y Jefe');
    }
    if (actasProb.length || actasRev.length) {
      agregarRec(`Regularizar ${pl(actasProb.length + actasRev.length, 'acta pendiente o con problema', 'actas pendientes o con problema')}`,
        `${actasProb.length} con problema para corregir y ${actasRev.length} pendientes de revisión por Soporte.`, actasProb.length ? 'Encargado de equipos y Soporte' : 'Soporte');
    }
    if (bajasPendSede.length) {
      agregarRec(`Decidir ${pl(bajasPendSede.length, 'solicitud de baja pendiente', 'solicitudes de baja pendientes')} (${bajasPendSede.map(e => e.serial).join(', ')})`,
        'Esperan aprobación de la Jefe para retirarlas del inventario activo.', 'Jefe');
    }

    // 7. Temas para decidir en la reunión
    const temas = alertas.slice(0, 5).map(a => a.txt);

    // 8. Anexo (equipos activos; sin cédulas ni firmas)
    const anexo = {
      titulo: 'Detalle de equipos activos',
      columnas: ['Serial', 'Sede', 'Tipo', 'Marca y modelo', 'Estado', 'Quién lo tiene', 'Últ. mtto', 'Garantía'],
      filas: act.map(e => [
        e.serial, sedeDe(e), e.tipo, `${e.marca}${e.modelo ? ' ' + e.modelo : ''}`,
        (EST[e.estado] || [e.estado])[0], quienTiene(e),
        e.ultimoMtto ? App.fechaCorta(e.ultimoMtto) : 'Sin dato',
        e.garantiaHasta ? App.fechaCorta(e.garantiaHasta) : 'Sin dato'
      ])
    };

    // 9. Hojas de detalle para el Excel (sin cédulas ni firmas)
    const subDet = `${per.etiqueta} · ${sedeReal === 'Todas' ? 'Todas las sedes' : 'Sede ' + sedeReal}. Datos de ejemplo.`;
    const hojasExcel = [
      window.Excel.deObjetos('Equipos', 'Equipos activos y de baja', subDet, todosEq.map(e => ({
        Serial: e.serial, Sede: sedeDe(e), Tipo: e.tipo, Marca: e.marca, Modelo: e.modelo || '',
        Estado: (EST[e.estado] || [e.estado])[0], 'Asignado a': e.asignadoA || '', Proyecto: e.proyecto || '',
        'Último mantenimiento': e.ultimoMtto || '', 'Último backup': e.ultimoBackup || '',
        'Garantía hasta': e.garantiaHasta || '', Proveedor: e.proveedor || '', Costo: Number(e.costo) || 0
      }))),
      window.Excel.deObjetos('Actas del período', 'Actas de entrega y devolución del período', subDet, hsTodas.filter(h => enR(h.fecha || h.en, per) || lista(h.devoluciones).some(d => enR(d.fecha || d.en, per))).map(h => ({
        'Acta N.°': Number(h.numero) || 0, Sede: sedeDe(h), Fecha: h.fecha || '', Recibió: h.persona, Proyecto: h.proyecto || '',
        Equipos: seriales(h), Devoluciones: lista(h.devoluciones).length,
        Revisión: ({ pendiente: 'Por revisar', ok: 'Revisada', problema: 'Con problema' })[h.revision] || h.revision,
        Entregó: h.encargado || h.por || ''
      }))),
      window.Excel.deObjetos('Tareas de agenda', 'Mantenimientos y backups programados', subDet, tsTodas.map(t => ({
        Fecha: t.fecha || '', Sede: sedeDe(t), Serial: t.serial, Tipo: TIPO_TAREA[t.tipo] || t.tipo,
        Estado: t.estado === 'hecha' ? 'Hecha' : String(t.fecha) < hoyC ? 'Vencida' : 'Pendiente',
        Pidió: t.pidio || '', 'Hecha por': t.hechaPor || '', Nota: t.nota || '', Resultado: t.resultado || ''
      })))
    ];
    if (sedeReal === 'Todas') {
      hojasExcel.push(window.Excel.deObjetos('Equipos por sede', 'Resumen de equipos por sede', subDet, porSede.map(x => ({
        Sede: x.sede, Activos: x.activos, Asignados: x.asignados, 'En bodega': x.bodega,
        'En Recibidos': x.recibidos, 'De baja': x.baja, 'Tareas vencidas': x.tareasVenc
      }))));
    }

    return { resumen, cifras, graficas, hecho, alertas, recomendaciones, temas, anexo, hojasExcel };
  }
  function abrirInforme() {
    if (!puedeInforme() || !window.Informes) return;
    const sedes = veTodasSedes() ? ['Todas'].concat(SEDES) : [sedeDe(persona())];
    window.Informes.abrir({ modulo: 'equipos', titulo: 'Equipos', sedes, construir: construirInforme });
  }

  function seccionActual() {
    const ss = secciones(), p = persona();
    const claveP = p ? p.rol + '/' + p.correo : '';
    if (claveP && rolPintado === claveP && ss.some(x => x[0] === seccion)) return seccion;
    return ss[0] ? ss[0][0] : '';
  }
  function irSeccion(k) {
    if (!persona() || perm() === 'no') return false;
    if (!secciones().some(x => x[0] === k)) return false;
    asegurarRol();
    seccion = k;
    A().S.filtro.equipos = '';
    A().pintarTodo();
    return true;
  }
  function acciones() {
    if (!persona() || perm() === 'no') return [];
    const out = [];
    if (esEncargado()) {
      out.push(
        { k: 'entregar', n: 'Entregar', ico: 'entrega', hacer: () => { if (esEncargado()) entrega(''); } },
        { k: 'devolver', n: 'Recibir', ico: 'devolucion', hacer: () => { if (esEncargado()) devolucion(''); } },
        { k: 'nuevo', n: 'Registrar equipo nuevo', ico: 'mas', hacer: () => { if (esEncargado()) nuevo(); } }
      );
    }
    if (programa()) {
      out.push(
        { k: 'programar', n: 'Programar mantenimiento o backup', ico: 'programar', hacer: () => { if (programa()) programar(); } },
        { k: 'verificar', n: 'Verificar equipos', ico: 'codigo', hacer: () => { if (programa()) verificar(); } }
      );
    }
    return out;
  }
  function buscarItems(q) {
    if (!persona() || perm() === 'no' || esGerente()) return [];
    const nq = normE(q);
    if (!nq) return [];
    const ns = normSerial(q);
    const palabras = nq.split(/\s+/).filter(Boolean);
    const miSede = sedeDe(persona());
    const vis = equipos().filter(e => veTodasSedes() || sedeDe(e) === miSede);
    const exactos = [], otros = [];
    vis.forEach(e => {
      if (ns && normSerial(e.serial) === ns) { exactos.push(e); return; }
      const txt = normE([e.serial, e.tipo, e.marca, e.modelo, quienTiene(e), e.asignadoA, e.proyecto, sedeDe(e)].join(' '));
      const es = normSerial(e.serial);
      if (palabras.every(w => { const sw = normSerial(w); return txt.includes(w) || (sw && es.includes(sw)); })) otros.push(e);
    });
    return exactos.concat(otros).slice(0, 8).map(e => ({
      titulo: `${e.serial} · ${e.tipo}${e.marca ? ' ' + e.marca : ''}${e.modelo ? ' ' + e.modelo : ''}`,
      sub: [quienTiene(e), e.proyecto, veTodasSedes() ? 'Sede ' + sedeDe(e) : ''].filter(Boolean).join(' · '),
      ico: claveTipo(e.tipo),
      abrir: () => { if (A().S.vista !== 'equipos') A().irA('equipos'); ver(e); }
    }));
  }

  window.Equipos = Object.freeze({ pintar, resumen, informe: construirInforme, secciones, seccion: seccionActual, irSeccion, acciones, buscar: buscarItems });
})();
