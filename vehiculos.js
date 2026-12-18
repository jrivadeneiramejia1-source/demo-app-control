/* vehiculos.js — Módulo Vehículos de la demo.
   Hoja de vida de cada carro (placa, modelo, conductor, kilometraje, SOAT y técnico-mecánica, estado).
   Novedades (llanta, choque, rayón, mantenimiento u otro) con foto obligatoria: las reporta el Conductor (o Transporte,
   o la Jefe) y las revisan Transporte o la Jefe (costo, nota, si va al taller).
   Salida y llegada del carro: kilometraje, combustible, fotos de los 4 lados y las llantas, y revisión de luces, llantas,
   documentos y herramienta. Si el carro va a una reunión, la salida queda unida a ese viaje.
   Avisos dentro de la app cuando el SOAT o la técnico-mecánica están por vencer (30 días) o vencidos.
   Tanqueos con la foto del recibo: de un tanque lleno al siguiente se saca cuántos km rinde el carro y cuánto cuesta el combustible por km;
   si un tanqueo rinde más de 25 % menos que lo normal del carro, se avisa a Transporte y la Jefe. El costo total de cada carro suma
   novedades, mantenimientos del plan y combustible.
   Pedir un carro (viajes que no son reuniones): quien tiene nivel de trabajo en Vehículos pide fecha, hora, destino y motivo; Transporte o la Jefe
   (nunca quien lo pidió) lo aprueban escogiendo un carro libre ese día (libresPara, que también mira las reuniones) y el conductor, o lo rechazan.
   El conductor ve su viaje en «Lo que me toca» y la salida queda ligada a la reserva.
   La Jefe puede todo; el Gerente ve el resumen y la hoja de vida sin botones. */
(function () {
  'use strict';
  const A = () => window.App;
  const $ = id => document.getElementById(id);
  const esH = v => A().esH(v);
  const D = () => A().S.datos;
  const persona = () => A().S.persona;
  const miRol = () => (persona() ? persona().rol : '');
  const perm = () => A().permiso('vehiculos');
  const esJefe = () => perm() === 'jefe';
  const esGerente = () => miRol() === 'gerente';
  const esAdminRol = () => miRol() === 'admin';
  const soloVer = () => perm() === 'ver';                            // Gerente, Administrador y Consulta: ven todo sin botones de trabajo
  const esTransporte = () => perm() === 'autoriza';                  // Transporte: opera carros, documentos, taller, plan de mantenimiento, novedades y tanqueos
  const esAdmin = () => esJefe() || esTransporte();                  // Jefe y Transporte: aprueban reservas y revisan novedades
  const puedeInforme = () => esAdmin() || ((esGerente() || esAdminRol()) && perm() !== 'no');
  const btnInforme = () => (puedeInforme() ? `<button class="btn small" type="button" data-accion="informe"><span data-ico="hojas"></span>Informe</button>` : '');
  const esConductor = () => perm() === 'reporta';
  const puedeReportar = () => esTransporte() || esConductor();
  // Pedir un carro: Transporte y Conductor, más quien tenga la función «Puede pedir un carro» (la Jefe no opera).
  const puedePedirCarro = () => perm() !== 'no' && !esJefe() && window.DEMO.funcionDe(persona(), 'pideCarro');
  // Salida y llegada: el Conductor (solo su carro) y quien tenga la función «Registra salidas y llegadas de cualquier carro» (la Jefe no opera).
  const sacaCualquiera = () => ['autoriza', 'reporta'].includes(perm()) && window.DEMO.funcionDe(persona(), 'registraSalidas');
  const puedeSacar = v => sacaCualquiera() || (esConductor() && esMiCarro(v));
  // Quien solo reporta ve solo su carro, salvo que la Jefe le haya dado la función «Ve todos los carros» (o se la haya quitado a quien mira).
  const verTodos = () => window.DEMO.funcionDe(persona(), 'veTodosCarros');
  const soloSuyo = () => !verTodos();
  const miCarroSolo = () => esConductor() && soloSuyo();   // el Conductor con su vista de «Mi carro»
  const verPesos = () => !esConductor();                            // el Conductor ve su carro sin costos en pesos
  const SEDES = window.DEMO.SEDES;
  const sedeDe = x => window.DEMO.sedeDe(x);
  const veTodasSedes = () => window.DEMO.veSede(persona(), 'vehiculos') === 'todas';
  const pillSede = x => A().pill('Sede ' + sedeDe(x), 's-pend');
  const ahora = () => new Date().toISOString();
  const num = v => Number(v) || 0;
  const km = v => `${num(v).toLocaleString('es-CO')} km`;
  /** «3 dic, 8:30 p. m. · hace 2 días». Si el registro es viejo y solo trae el día, queda «3 dic · ...»; si no hay fecha, queda vacío. */
  const cuandoFue = f => [A().fechaHora(f), A().hace(f)].filter(Boolean).join(' · ');
  /** Para el Excel: «2026-12-03 20:30» en hora de Colombia (5 h menos que la hora universal); si solo trae el día, queda el día. */
  const fechaExcel = f => {
    const s = f instanceof Date ? f.toISOString() : String(f == null ? '' : f).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const t = s ? Date.parse(s) : NaN; if (!Number.isFinite(t)) return '';
    const c = new Date(t - 5 * 3600000).toISOString();
    return c.slice(0, 10) + ' ' + c.slice(11, 16);
  };
  const ACTIVA = ['programada', 'reprogramada'];
  const RES_EST = { pedida: ['Por aprobar', 's-org', 'org'], aprobada: ['Aprobada', 's-listo', 'listo'], rechazada: ['Rechazada', 's-peligro', 'peligro'], cancelada: ['Cancelada', 'none', 'pend'] };
  const RES_MAX_DIAS = 90;
  const EST = { disponible: ['Disponible', 's-disco', 'disco'], 'en-uso': ['En uso', 's-listo', 'listo'], 'en-taller': ['En taller', 's-org', 'org'] };
  const TIPO_NOV = { llanta: 'Llanta', choque: 'Choque', rayon: 'Rayón', mantenimiento: 'Mantenimiento', otro: 'Otro' };
  const COMBUSTIBLE = [['vacio', 'Vacío'], ['1/4', '1/4'], ['1/2', '1/2'], ['3/4', '3/4'], ['lleno', 'Lleno']];
  const LADOS = [['frente', 'Frente'], ['atras', 'Atrás'], ['izquierda', 'Lado izquierdo'], ['derecha', 'Lado derecho'], ['llantas', 'Llantas']];
  // Revisión antes de salir (preoperacional). Los «críticos» impiden salir si alguno está mal; el resto pide contar el problema.
  // La lista es la del plan (no hay formato oficial único: cada empresa arma el suyo); si Transporte da el suyo, se cambia aquí.
  const REV_CRITICOS = [['frenos', 'Frenos'], ['llantas', 'Llantas'], ['luces', 'Luces'], ['direccion', 'Dirección']];
  const REV_OTROS = [['aceite', 'Nivel de aceite'], ['agua', 'Nivel de agua (refrigerante)'], ['liquidoFrenos', 'Líquido de frenos'], ['cinturones', 'Cinturones'], ['pito', 'Pito'], ['espejos', 'Espejos'],
    ['limpiabrisas', 'Limpiabrisas'], ['extintor', 'Extintor (vigente)'], ['botiquin', 'Botiquín'], ['kit', 'Kit de carretera'], ['repuesto', 'Llanta de repuesto']];
  const REVISION = REV_CRITICOS.concat(REV_OTROS);
  // Las salidas guardadas antes de esta lista traían 4 casillas (luces, llantas, documentos, herramienta): se siguen leyendo.
  const NOMBRE_REV = Object.assign(Object.fromEntries(REVISION), { documentos: 'Documentos', herramienta: 'Herramienta y kit' });
  const esCritico = k => REV_CRITICOS.some(([x]) => x === k);
  /** Resumen de una revisión guardada: «bien», «2 mal (pito, botiquín)» o «sin revisar», por grupo. */
  function textoRevision(rev) {
    rev = rev && typeof rev === 'object' ? rev : {};
    const grupo = pred => { const ks = Object.keys(rev).filter(pred); if (!ks.length) return 'sin revisar'; const mal = ks.filter(k => !rev[k]); return mal.length ? `${mal.length} mal (${mal.map(k => (NOMBRE_REV[k] || k).toLowerCase()).join(', ')})` : 'bien'; };
    return { criticos: grupo(esCritico), otros: grupo(k => !esCritico(k)) };
  }
  /** Los conductores con su correo y su sede: cuentas de prueba de personas.js, cuentas activas de rol Conductor y los ya asignados a carros o reservas.
      Si se pasa `sede`, devuelve solo los conductores de esa sede. Una persona sale una sola vez (por su correo o por el nombre en datos viejos). */
  const conductoresConCorreo = sede => {
    const porNombre = new Map(), sumar = (nombre, correo, s) => {
      nombre = String(nombre || '').trim(); correo = String(correo || '').trim().toLowerCase(); if (!nombre) return;
      const k = nombre.toLowerCase(), ya = porNombre.get(k), sd = sedeDe(s);
      if (!ya || (!ya.correo && correo)) porNombre.set(k, { nombre, correo, sede: sd });
    };
    if (persona() && persona().prueba) window.DEMO.PERSONAS.filter(p => p.rol === 'conductor').forEach(c => sumar(c.nombre, c.correo, c.sede));
    (D().usuarios || []).filter(u => u && u.rol === 'conductor' && u.activo !== false).forEach(u => sumar(u.nombre, u.correo, u.sede));
    (D().vehiculos || []).forEach(v => v && sumar(v.conductor, v.conductorCorreo, v.sede));
    (D().reservas || []).forEach(r => r && sumar(r.conductor, r.conductorCorreo, r.sede));
    const todos = Array.from(porNombre.values());
    return sede ? todos.filter(c => c.sede === sedeDe(sede)) : todos;
  };
  /** Solo los nombres de los conductores (opcionalmente filtrados por sede). */
  const listaConductores = sede => conductoresConCorreo(sede).map(c => c.nombre);
  const QUIEN_ENTREGA = ['Wilson Muñoz'];   // Transporte entrega las llaves; el Conductor registra la salida de su carro
  let seccion = '', rolPintado = '', guardando = false, accion = null, pushPendientes = [], fotos = {}, fotoInfos = {}, fotoNov = '', fotoTan = '', periodo = 'mes', perRes = 'mes', diaRes = '', desdeRes = '', hastaRes = '', detReg = null, buscar = '', filtroSede = 'todas';
  // Historial completo de la hoja de vida: filtro, orden y el carro al que pertenecen (se reinician al abrir otro carro).
  let lineaFiltro = 'todo', lineaOrden = 'nuevo', lineaVeh = '';
  const pasaSede = x => !veTodasSedes() || filtroSede === 'todas' || sedeDe(x) === filtroSede;
  const vehsVis = () => D().vehiculos.filter(pasaSede);
  const novsVis = () => D().novedades.filter(pasaSede);
  const tansVis = () => D().tanqueos.filter(pasaSede);
  const resVis = () => reservas().filter(pasaSede);

  /* ---------- datos derivados ---------- */
  const vehPorId = id => window.UI.indice(D().vehiculos).get(id) || null;
  const novDe = id => D().novedades.filter(n => n.vehiculoId === id).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  const entDe = id => D().entregas.filter(e => e.vehiculoId === id).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  const tanDe = id => D().tanqueos.filter(t => t.vehiculoId === id).sort((a, b) => num(a.km) - num(b.km) || String(a.fecha).localeCompare(String(b.fecha)));
  const sinRevisar = () => D().novedades.filter(n => !n.revisada);
  const dias = f => A().diasHasta(f);
  /** Estado de un documento: vencido, por vencer (30 días) o al día. */
  const estDoc = f => { const d = dias(f); return d == null ? 'sin' : d < 0 ? 'vencido' : d <= 30 ? 'pronto' : 'ok'; };
  const docsMal = v => ['soat', 'tecno'].filter(k => estDoc(v[k]) !== 'ok');
  /* ---------- plan de mantenimiento: tareas por kilómetros y/o por días ---------- */
  const MTTO_PRONTO_KM = 500, MTTO_PRONTO_DIAS = 15;
  const masDias = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const mttosDe = v => (Array.isArray(v.mttos) ? v.mttos.filter(x => x && typeof x === 'object' && x.id) : []);
  /** Cuánto falta para una tarea del plan: por km (último km + cada cuántos km − km de hoy) y por días; manda lo que llegue primero. */
  function estMtto(m, v) {
    const kmFalta = num(m.cadaKm) > 0 ? num(m.ultimoKm) + num(m.cadaKm) - num(v.km) : null;
    const venceEl = num(m.cadaDias) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(m.ultimaFecha || '') ? masDias(m.ultimaFecha, num(m.cadaDias)) : '';
    const diasFalta = venceEl ? dias(venceEl) : null;
    const vencido = (kmFalta != null && kmFalta <= 0) || (diasFalta != null && diasFalta <= 0);   // el día que vence ya «toca»
    const pronto = !vencido && ((kmFalta != null && kmFalta <= MTTO_PRONTO_KM) || (diasFalta != null && diasFalta <= MTTO_PRONTO_DIAS));
    // Se dice lo que hizo que toque: si ya tocaba, lo que ya se pasó; si falta poco, lo que está cerca; si está al día, las dos cuentas.
    const kmMal = kmFalta != null && kmFalta <= 0, diasMal = diasFalta != null && diasFalta <= 0;
    const kmCerca = kmFalta != null && kmFalta <= MTTO_PRONTO_KM, diasCerca = diasFalta != null && diasFalta <= MTTO_PRONTO_DIAS;
    const faltan = [], pasado = [];
    if (kmFalta != null && (vencido ? kmMal : pronto ? kmCerca : true)) { if (kmFalta > 0) faltan.push(km(kmFalta)); else pasado.push(kmFalta < 0 ? `se pasó ${km(-kmFalta)}` : 'ya llegó a los km'); }
    if (diasFalta != null && (vencido ? diasMal : pronto ? diasCerca : true)) { if (diasFalta > 0) faltan.push(`${diasFalta} días`); else pasado.push(diasFalta < 0 ? `se pasó hace ${-diasFalta} días` : 'toca hoy'); }
    return { est: vencido ? 'vencido' : pronto ? 'pronto' : 'ok', kmFalta, diasFalta, texto: pasado.concat(faltan.length ? ['faltan ' + faltan.join(' o ')] : []).join(' y ') || (kmFalta == null && diasFalta == null ? 'falta anotar la fecha de la última vez' : '') };
  }
  const conMtto = v => mttosDe(v).some(m => estMtto(m, v).est !== 'ok');
  /** Tareas del plan de todos los carros que ya tocan o están por tocar (las vencidas primero). */
  const mttosPend = () => D().vehiculos.flatMap(v => mttosDe(v).map(m => ({ v, m, e: estMtto(m, v) }))).filter(x => x.e.est !== 'ok')
    .sort((a, b) => (a.e.est === b.e.est ? String(a.v.placa).localeCompare(String(b.v.placa)) : a.e.est === 'vencido' ? -1 : 1));
  /* ---------- combustible: tanqueos, rendimiento y costo ---------- */
  const TAN_RARO = 0.75, TAN_MUY_ALTO = 1.6, TAN_MIN_TRAMOS = 2, TAN_PRECIO_MIN = 5000, TAN_PRECIO_MAX = 40000;
  const nGal = v => Number(v || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 });
  const nKmGal = v => Number(v || 0).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  /** Tramos de rendimiento (los tanqueos van ordenados por km): de un tanque lleno al siguiente, los km recorridos entre los galones echados
      desde el primero (los tanqueos que no llenan el tanque suman sus galones al siguiente lleno). Un tramo es «raro» si rindió más de 25 %
      menos que el promedio de los tramos anteriores (hacen falta al menos 2 para tener un promedio). */
  function tramosDe(ts) {
    const out = []; let ancla = null, g = 0, val = 0, sumKm = 0, sumGal = 0;
    ts.forEach(t => {
      if (ancla) { g += num(t.galones); val += num(t.valor); }
      if (t.lleno === false) return;
      if (ancla && !(num(t.km) > num(ancla.km))) return;   // otro tanque lleno con el mismo km: no cierra tramo y sus galones se suman al siguiente
      if (ancla && g > 0) {
        const k = num(t.km) - num(ancla.km), prom = out.length >= TAN_MIN_TRAMOS ? sumKm / sumGal : 0;
        // «Muy alto»: rindió muchísimo más que lo normal, casi seguro porque falta anotar un tanqueo (los galones de ese tramo quedaron cortos).
        const raro = prom > 0 && k / g < prom * TAN_RARO, muyAlto = prom > 0 && k / g > prom * TAN_MUY_ALTO;
        out.push({ t, km: k, galones: g, valor: val, kmGal: k / g, costoKm: val / k, prom, raro, muyAlto });
        // Un tramo atípico no se suma al promedio base: si no, un solo error estropea lo «normal» de ese carro para siempre.
        if (!raro && !muyAlto) { sumKm += k; sumGal += g; }
      }
      ancla = t; g = 0; val = 0;
    });
    return out;
  }
  const tramosVeh = id => tramosDe(tanDe(id));
  /** Promedio de varios tramos: km por galón y pesos de combustible por km. */
  function rendimiento(trs) {
    const k = trs.reduce((s, x) => s + x.km, 0), g = trs.reduce((s, x) => s + x.galones, 0), v = trs.reduce((s, x) => s + x.valor, 0);
    return { tramos: trs.length, km: k, kmGal: g ? k / g : 0, costoKm: k ? v / k : 0 };
  }
  /** Lo que costó cada mantenimiento «Hecho» del plan (los planes anteriores solo guardaban el último). */
  const gastosMtto = v => mttosDe(v).flatMap(m => (Array.isArray(m.hechos) ? m.hechos.filter(h => h && typeof h === 'object')
    : num(m.ultimoCosto) > 0 && m.ultimaFecha ? [{ fecha: m.ultimaFecha, costo: m.ultimoCosto }] : []));
  /** Último día (AAAA-MM-DD) de un mes (AAAA-MM). */
  const finDeMes = mes => { const [y, m] = mes.split('-').map(Number); return `${mes}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };
  /** Día calendario en hora de Colombia (AAAA-MM-DD). Evita que registros después de las 7 p. m. cambien de día en UTC. */
  const diaCol = f => (window.Informes ? window.Informes.fechaCol(f) : String(f || '').slice(0, 10));
  /** ¿La fecha cae entre `ini` y `fin` (AAAA-MM-DD, los dos incluidos; vacío = sin tope)? Una sola cuenta para todos los totales: nada de otro mes entra. */
  const enRango = (f, ini, fin) => { const d = diaCol(f); return !!d && (!ini || d >= ini) && (!fin || d <= fin); };
  /** Cuánto costó un carro entre `ini` y `fin` (AAAA-MM-DD; vacío = sin tope): novedades, mantenimientos del plan y combustible. */
  function costosDe(v, ini, fin) {
    const en = f => enRango(f, ini, fin);
    const nov = novDe(v.id).filter(n => en(n.fecha)).reduce((s, n) => s + num(n.costo), 0);
    const mtt = gastosMtto(v).filter(h => en(h.fecha)).reduce((s, h) => s + num(h.costo), 0);
    const comb = tanDe(v.id).filter(t => en(t.fecha)).reduce((s, t) => s + num(t.valor), 0);
    return { nov, mtt, comb, total: nov + mtt + comb };
  }
  /** Combustible y novedades de cada CONDUCTOR entre `ini` y `fin`, repartidos por el conductor que lleva cada registro (su correo, copiado del carro cuando se anotó), no por el de hoy.
      Los mantenimientos NO van aquí (son del carro, no del conductor). Un registro nuevo sin conductor (carro sin asignar) va a «Sin conductor asignado»; uno viejo, que no trae el campo, a «Sin conductor anotado». */
  function gastosConductor(ini, fin, listaVehs) {
    const mapa = mapaNombres(), nom = nombrePorClave(), g = new Map();
    const reg = (x, vId, campo, valor) => {
      const k = x.conductorCorreo === undefined ? '?' : claveConductor(x.conductorCorreo, '', mapa);
      const e = g.get(k) || { k, nombre: k === '?' ? 'Sin conductor anotado' : k === '' ? 'Sin conductor asignado' : (nom.get(k) || k.replace(/^n:/, '')), carros: new Map() };
      const c = e.carros.get(vId) || { nov: 0, comb: 0, nNov: 0, nTan: 0 };
      c[campo] += valor; c[campo === 'nov' ? 'nNov' : 'nTan']++;
      e.carros.set(vId, c); g.set(k, e);
    };
    (listaVehs || D().vehiculos).forEach(v => {
      novDe(v.id).filter(n => enRango(n.fecha, ini, fin)).forEach(n => reg(n, v.id, 'nov', num(n.costo)));
      tanDe(v.id).filter(t => enRango(t.fecha, ini, fin)).forEach(t => reg(t, v.id, 'comb', num(t.valor)));
    });
    return Array.from(g.values()).map(e => { const cs = Array.from(e.carros.values()); return Object.assign(e, { nov: cs.reduce((s, c) => s + c.nov, 0), comb: cs.reduce((s, c) => s + c.comb, 0) }); })
      .map(e => Object.assign(e, { total: e.nov + e.comb })).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
  }
  /** Un reporte de «Revisión antes de salir» que nadie ha revisado todavía: mientras tanto el carro no sale otra vez. */
  const PREFIJO_REV = 'Revisión antes de salir:';
  const reporteSinRevisar = v => D().novedades.find(n => n.vehiculoId === v.id && !n.revisada && String(n.descripcion || '').startsWith(PREFIJO_REV)) || null;
  const ultimaSalida = v => entDe(v.id).find(e => e.tipo === 'salida') || null;
  const reunionPorId = id => window.UI.indice(D().reuniones).get(id) || null;
  /** Viajes de reunión con carro asignado que todavía no terminan (para el conductor). */
  function viajes() {
    return D().necesidades.filter(n => n.tipo === 'viaje' && n.vehiculoId && ['pendiente', 'listo'].includes(n.estado)).filter(n => {
      const r = reunionPorId(n.reunionId); if (!r || !ACTIVA.includes(r.estado)) return false;
      const llegada = D().entregas.some(e => e.reunionId === n.reunionId && e.vehiculoId === n.vehiculoId && e.tipo === 'llegada');
      if (llegada) return false;
      return String(r.fecha) >= A().hoyISO() || salioEn(n);
    }).sort((a, b) => String(a.fechaReunion).localeCompare(String(b.fechaReunion)));
  }
  const salioEn = n => D().entregas.some(e => e.reunionId === n.reunionId && e.vehiculoId === n.vehiculoId && e.tipo === 'salida');
  // Cada conductor ve solo SUS viajes: por su correo o, si el viaje no lo trae, por su nombre (también con las personas de prueba).
  const misViajes = () => viajes().filter(n => !esConductor() || (n.responsableCorreo ? String(n.responsableCorreo).toLowerCase() === miCorreo().toLowerCase() : (!n.conductor || n.conductor === persona().nombre)));
  /* ---------- reservas de carro (viajes que no son reuniones) ---------- */
  const reservas = () => D().reservas || [];
  const resPorId = id => reservas().find(r => r.id === id) || null;
  const miCorreo = () => (window.nube && window.nube.correo ? window.nube.correo() : '');
  /** El carro es mío: es el que tengo asignado (por mi correo). */
  const esMiCarro = v => !!v && !!v.conductorCorreo && String(v.conductorCorreo).toLowerCase() === miCorreo().toLowerCase();
  // «Mía»: la que pedí yo (por mi correo; las de datos viejos, por mi nombre).
  const esMiaRes = r => (r.pideCorreo ? r.pideCorreo === miCorreo() : r.por === persona().nombre);
  const salioRes = r => D().entregas.some(e => e.reservaId === r.id && e.tipo === 'salida');
  const llegoRes = r => D().entregas.some(e => e.reservaId === r.id && e.tipo === 'llegada');
  const porFecha = (a, b) => String(a.fecha + a.hora).localeCompare(String(b.fecha + b.hora));
  /** Pedidos que esperan respuesta de Transporte o la Jefe (los de fechas que ya pasaron y los propios no cuentan: nadie decide lo suyo). */
  const porAprobar = () => reservas().filter(r => r.estado === 'pedida' && r.fecha >= A().hoyISO() && !esMiaRes(r)).sort(porFecha);
  /** Reservas aprobadas que todavía no terminan (sin llegada): todas para Transporte y la Jefe; para el Conductor, las suyas. */
  // «Soy el conductor de esa reserva»: por el correo del carro (las reservas viejas, sin correo, por el nombre).
  const esMiConduccion = r => (r.conductorCorreo ? String(r.conductorCorreo).toLowerCase() === miCorreo().toLowerCase() : r.conductor === persona().nombre);
  const verReservada = r => esAdmin() || (esConductor() && esMiConduccion(r));
  const reservadas = () => reservas().filter(r => r.estado === 'aprobada' && !llegoRes(r) && verReservada(r)).sort(porFecha);
  /** Mis pedidos: los que esperan respuesta, los que rechazaron hace poco y las aprobadas que no veo en «reservados» (las pidió uno y las maneja otro). */
  function misPedidos() {
    const corte = masDias(A().hoyISO(), -7);
    return reservas().filter(esMiaRes).filter(r => r.estado === 'pedida' || (r.estado === 'rechazada' && String(r.decideEn) >= corte) || (r.estado === 'aprobada' && !llegoRes(r) && !verReservada(r))).sort(porFecha);
  }
  const cancelable = r => !salioRes(r) && ((esAdmin() && ['pedida', 'aprobada'].includes(r.estado)) || (r.estado === 'pedida' && esMiaRes(r) && puedePedirCarro()));
  function resumen() {
    const vs = D().vehiculos;
    return {
      disponibles: vs.filter(v => v.estado === 'disponible').length,
      enUso: vs.filter(v => v.estado === 'en-uso').length,
      novedades: sinRevisar().length,
      docs: vs.reduce((n, v) => n + docsMal(v).length, 0),
      mttos: mttosPend().length,
      mias: esTransporte() ? sinRevisar().length + vs.filter(v => docsMal(v).length).length + mttosPend().length + porAprobar().length : esJefe() ? sinRevisar().length + porAprobar().length : esConductor() ? misViajes().length + reservadas().length : 0
    };
  }
  /** Carros que se pueden asignar a una reunión o a una reserva en esa fecha (no en taller, papeles al día ese día, sin otro viaje ese día). Si se pasa `sede`, solo carros de esa sede. */
  function libresPara(fecha, reunionId, reservaId, sede) {
    const ocupados = new Set(D().necesidades.filter(n => n.tipo === 'carros' && n.estado === 'autorizado' && n.reunionId !== reunionId && n.fechaReunion === fecha)
      .flatMap(n => (Array.isArray(n.vehiculos) ? n.vehiculos : []).map(x => x && x.vehiculoId)));
    // Un carro con una reserva aprobada ese día tampoco está libre (menos para la misma reserva, que lo cambia).
    reservas().filter(r => r.estado === 'aprobada' && r.fecha === fecha && r.id !== reservaId).forEach(r => ocupados.add(r.vehiculoId));
    // Tampoco está libre un carro con un problema grave reportado en la revisión que nadie ha revisado.
    return D().vehiculos.filter(v => (!sede || sedeDe(v) === sedeDe(sede)) && v.estado !== 'en-taller' && !ocupados.has(v.id) && !reporteSinRevisar(v) && String(v.soat) >= fecha && String(v.tecno) >= fecha)
      .sort((a, b) => String(a.placa).localeCompare(String(b.placa)));
  }

  /* ---------- reservas «zombi»: pedidas cuya fecha ya pasó y nadie respondió ---------- */
  let zombisFirma = '';
  function limpiarZombis() {
    if (!esAdmin() || A().cargando('reservas')) return;
    const vencidas = reservas().filter(r => r.estado === 'pedida' && String(r.fecha) < A().hoyISO());
    const firma = vencidas.map(r => r.id).join('|'); if (!firma || firma === zombisFirma) return;
    zombisFirma = firma;
    window.nube.lote(vencidas.map(r => ['mezclar', 'reservas', r.id, { estado: 'cancelada', canceladaPor: 'La app (la fecha ya pasó sin respuesta)', canceladaEn: new Date().toISOString() }])).catch(() => { zombisFirma = ''; });
  }

  /* ---------- avisos de vencimiento (dentro de la app) ---------- */
  // Al entrar Transporte o la Jefe, se crea un aviso por cada documento por vencer o vencido (una sola vez por fecha).
  let revisados = '';
  function avisarVencimientos() {
    if (!esTransporte() || A().cargando('vehiculos') || A().cargando('avisos')) return;
    const firma = D().vehiculos.map(v => v.id + v.soat + v.tecno).join('|') + miRol();
    if (firma === revisados) return;
    revisados = firma;
    const ops = [];
    D().vehiculos.forEach(v => docsMal(v).forEach(k => {
      const nombre = k === 'soat' ? 'SOAT' : 'técnico-mecánica', d = dias(v[k]);
      const id = `doc-${v.id}-${k}-${v[k]}`.replace(/[^A-Za-z0-9-]/g, '');
      if (D().avisos.some(a => a.id === id)) return;
      const txt = d == null ? `El ${v.placa} no tiene anotada la fecha de la ${nombre}. Anótala en «Documentos».` : d < 0 ? `La ${nombre} del ${v.placa} venció hace ${-d} días. Ese carro no debe salir.` : d === 0 ? `La ${nombre} del ${v.placa} vence hoy.` : `La ${nombre} del ${v.placa} vence en ${d} días.`;
      ['jefe', 'carros'].forEach(rol => ops.push(['set', 'avisos', `${id}-${rol}`, { para: rol, titulo: d == null ? `${nombre} sin fecha` : d < 0 ? `${nombre} vencido` : `${nombre} por vencer`, texto: txt, en: ahora(), modulo: 'vehiculos', leido: {}, deUid: window.nube.uid(), sede: sedeDe(v) }]));
    }));
    const nuevos = ops.filter(o => !D().avisos.some(a => a.id === o[2]));
    if (nuevos.length) window.nube.lote(nuevos).catch(() => {});
  }

  /* ---------- agrupar: todo junto, por carro (placa) o por conductor ---------- */
  // Carro y placa son lo mismo (una placa = un carro). Quien ve todos los carros escoge cómo verlos; se recuerda en el teléfono. El Conductor no ve este control (solo tiene su carro).
  const LS_AGRUPAR = 'veh.agrupar', AGRUPAR = [['todo', 'Todo junto'], ['carro', 'Por carro'], ['conductor', 'Por conductor']];
  const leerAgrupar = () => { try { const v = localStorage.getItem(LS_AGRUPAR); return AGRUPAR.some(([k]) => k === v) ? v : 'carro'; } catch (e) { return 'carro'; } };
  const guardarAgrupar = v => { try { localStorage.setItem(LS_AGRUPAR, v); } catch (e) { /* sin guardar: igual se ve */ } };
  let agrupar = leerAgrupar();
  const verAgrupar = () => !soloSuyo();
  const htmlAgrupar = () => (verAgrupar() ? window.UI.selectDesp({ etiqueta: 'Ver', id: 'vehAgruparSel', aria: 'Cómo ver: todo junto, por carro o por conductor', ops: AGRUPAR.map(([k, t]) => ({ k, t })), actual: agrupar, attrs: 'data-agrupar-sel' }) : '');
  /** La clave de un conductor: su correo; en los registros viejos (sin correo) el correo que tiene ese nombre, y si no hay, el nombre. Vacía si no hay conductor. */
  const claveConductor = (correo, nombre, mapa) => {
    correo = String(correo || '').trim().toLowerCase(); if (correo) return correo;
    nombre = String(nombre || '').trim(); return nombre ? (mapa.get(nombre.toLowerCase()) || 'n:' + nombre.toLowerCase()) : '';
  };
  const mapaNombres = () => { const m = new Map(); conductoresConCorreo().forEach(c => { if (c.correo) m.set(c.nombre.toLowerCase(), c.correo); }); return m; };
  const nombrePorClave = () => {
    const m = new Map();
    conductoresConCorreo().forEach(c => { if (c.correo) m.set(c.correo, c.nombre); });
    return { get: k => window.Retiros?.email(k) || m.get(k) };
  };
  /** Reparte `items` en grupos. `de(x)` da { clave, html, orden }. Cada grupo trae su cuenta y, si se pide, un subtotal. Se puede plegar. */
  function htmlGrupos(items, de, pintarItem, subtotal, vacio) {
    if (!items.length) return vacio || '';
    if (agrupar === 'todo' || !verAgrupar()) return `<div class="list">${items.map(pintarItem).join('')}</div>`;
    const m = new Map();
    items.forEach(x => { const g = de(x); const e = m.get(g.clave) || { html: g.html, orden: g.orden, items: [] }; e.items.push(x); m.set(g.clave, e); });
    return Array.from(m.values()).sort((a, b) => String(a.orden).localeCompare(String(b.orden), 'es')).map(g => `<details class="grupo-veh" open><summary>${g.html}<span class="n">${g.items.length}</span>${subtotal ? `<span class="meta">${esH(subtotal(g.items))}</span>` : ''}</summary><div class="list">${g.items.map(pintarItem).join('')}</div></details>`).join('');
  }
  /** Cómo agrupa cada cosa: por el carro de la cosa (vehiculoId) o por el conductor de ese carro (el correo que lleva el registro). */
  const grupoCarro = x => { const v = vehPorId(x.vehiculoId); const placa = (v && v.placa) || x.placa || 'Sin placa'; return { clave: x.vehiculoId || placa, orden: placa, html: `<span class="placa">${esH(placa)}</span> <b>${esH(v ? v.marca + ' ' + v.modelo : '')}</b>` }; };
  const grupoConductor = (x, nombreAlt) => {
    // Un registro nuevo con el correo vacío es de un carro sin conductor; solo los registros viejos (sin ese campo) se agrupan por el nombre.
    const mapa = mapaNombres(), nom = nombrePorClave(), c = claveConductor(x.conductorCorreo, x.conductorCorreo === undefined ? nombreAlt : '', mapa);
    if (!c) return { clave: '', orden: '~', html: '<b>Sin conductor asignado</b>' };
    return { clave: c, orden: nom.get(c) || nombreAlt || c, html: `<b>${esH(nom.get(c) || nombreAlt || c)}</b>` };
  };
  const cabeAgrupar = () => (agrupar === 'conductor' ? grupoConductor : grupoCarro);

  /* ---------- pintar ---------- */
  function secciones() {
    if (!persona() || perm() === 'no') return [];
    if (esGerente()) return [['resumen', 'Resumen']];
    if (soloVer()) return (puedePedirCarro() ? [['hacer', 'Lo que me toca']] : []).concat([['resumen', 'Resumen'], ['consultar', 'Consultar'], ['reportes', 'Reportes'], ['carros', 'Carros'], ['novedades', 'Novedades'], ['tanqueos', 'Tanqueos']]);
    // El Conductor: solo su carro (lo que lee de Firebase ya viene filtrado), con un Resumen de su carro sin pesos y sin Reportes.
    if (miCarroSolo()) return [['hacer', 'Lo que me toca'], ['carros', 'Mi carro'], ['novedades', 'Novedades'], ['tanqueos', 'Tanqueos'], ['resumen', 'Resumen']];
    const s = [['hacer', 'Lo que me toca'], ['carros', 'Carros'], ['novedades', 'Novedades'], ['tanqueos', 'Tanqueos']];
    if (esAdmin()) s.push(['resumen', 'Resumen'], ['consultar', 'Consultar'], ['reportes', 'Reportes']);
    return s;
  }
  window.addEventListener('app:persona-cambio', () => { seccion = ''; buscar = ''; periodo = 'mes'; perRes = 'mes'; diaRes = ''; desdeRes = ''; hastaRes = ''; detReg = null; filtroSede = 'todas'; lineaFiltro = 'todo'; lineaOrden = 'nuevo'; lineaVeh = ''; rolPintado = ''; });
  /** Filtro de sede (para quien ve las 3 sedes) o etiqueta «Solo tu sede» (para Transporte de una sola sede). */
  function htmlFiltroSede() {
    if (soloSuyo()) return '';
    if (!veTodasSedes()) return `<div class="solo-sede">${A().pill('Solo tu sede: ' + sedeDe(persona()), 's-disco')}</div>`;
    const vs = D().vehiculos;
    const ops = [['todas', 'Todas las sedes', vs.length]].concat(SEDES.map(s => [s, s, vs.filter(v => sedeDe(v) === s).length]));
    return window.UI.selectDesp({ etiqueta: 'Sede', id: 'vehSedeSel', aria: 'Filtrar por sede', ops: ops.map(([k, t, n]) => ({ k, t, n })), actual: filtroSede, attrs: 'data-sede-sel' });
  }
  /** Tarjetas «Cómo está cada sede» (para quien ve las 3 sedes): tocar una abre los carros de esa sede. */
  function tarjetasSede() {
    if (!veTodasSedes()) return '';
    const vs = D().vehiculos;
    return `<div class="section-label">Cómo está cada sede</div><div class="resumen-grid">${SEDES.map(s => {
      const ls = vs.filter(v => sedeDe(v) === s);
      const disp = ls.filter(v => v.estado === 'disponible').length, uso = ls.filter(v => v.estado === 'en-uso').length, tal = ls.filter(v => v.estado === 'en-taller').length;
      const nov = sinRevisar().filter(n => sedeDe(n) === s).length, doc = ls.reduce((c, v) => c + docsMal(v).length, 0);
      return `<div class="card card-sede clic" data-sede-ir="${esH(s)}" role="button" tabindex="0" aria-label="Ver los carros de ${esH(s)}"><b>${esH(s)}</b><span class="rm-n">${ls.length}</span>
        <span class="meta">${disp} ${disp === 1 ? 'disponible' : 'disponibles'} · ${uso} en uso · ${tal} en taller</span>
        <span class="meta">${nov} ${nov === 1 ? 'novedad sin revisar' : 'novedades sin revisar'} · ${doc} ${doc === 1 ? 'documento mal' : 'documentos mal'}</span></div>`;
    }).join('')}</div>`;
  }
  function iniciarRol() {
    const p = persona(); if (!p) return;
    const claveP = p.rol + '/' + p.correo;
    if (rolPintado === claveP) return;
    rolPintado = claveP;
    const s = secciones();
    seccion = (s[0] && s[0][0]) || '';
    buscar = ''; periodo = 'mes'; perRes = 'mes'; diaRes = ''; desdeRes = ''; hastaRes = ''; detReg = null; filtroSede = 'todas'; lineaFiltro = 'todo'; lineaOrden = 'nuevo'; lineaVeh = '';
  }
  const seccionActual = () => {
    const s = secciones();
    if (!s.length) return '';
    iniciarRol();
    return s.some(x => x[0] === seccion) ? seccion : s[0][0];
  };
  function irSeccion(k) {
    if (!persona() || !secciones().some(x => x[0] === k)) return false;
    iniciarRol();
    seccion = k;
    A().S.filtro.vehiculos = '';
    A().pintarTodo();
    return true;
  }
  function pintar() {
    const App = A(), S = App.S;
    if (!S.persona) return;
    iniciarRol();
    const f = S.filtro.vehiculos;
    if (['disponible', 'docs', 'uso', 'taller'].includes(f)) seccion = 'carros';
    if (f === 'novedad') seccion = 'novedades';
    if (!secciones().some(x => x[0] === seccion)) seccion = (secciones()[0] && secciones()[0][0]) || '';
    const n = resumen();
    App.tablero('vehiculos', [
      { k: 'v-disp', n: n.disponibles, lbl: 'Disponibles', icono: 'carro', tono: 'disco', filtro: 'disponible' },
      { k: 'v-uso', n: n.enUso, lbl: 'En uso', icono: 'persona', tono: 'listo', filtro: 'uso' },
      { k: 'v-nov', n: n.novedades, lbl: 'Novedades sin revisar', icono: 'aviso', tono: 'org', filtro: 'novedad' },
      { k: 'v-doc', n: n.docs + n.mttos, lbl: 'Documentos y mantenimientos', icono: 'calendario', tono: 'peligro', filtro: 'docs' }
    ]);
    $('vehSecciones').innerHTML = secciones().map(([k, t]) => `<button type="button" class="chip" data-sec="${k}" aria-pressed="${seccion === k}">${esH(t)}${k === 'hacer' && n.mias ? ` <span class="n">${n.mias}</span>` : ''}</button>`).join('');
    const c = $('vehContenido');
    if (['vehiculos', 'novedades', 'entregas', 'tanqueos', 'reservas'].some(App.cargando)) { UI.poner(c, UI.esqueleto(3)); return; }
    const sinCarro = soloSuyo() && !D().vehiculos.length ? '<div class="note">Todavía no tienes un carro asignado. Pídeselo a Transporte.</div>' : '';
    const controlSede = (seccion === 'consultar' || esGerente()) ? '' : htmlFiltroSede();
    const controlAgrupar = (!esGerente() && ['carros', 'novedades', 'tanqueos', 'resumen', 'reportes'].includes(seccion)) ? htmlAgrupar() : '';
    const barraSup = controlSede && controlAgrupar && !controlSede.includes('solo-sede')
      ? `<div class="filtros-barra">${controlSede}${controlAgrupar}</div>`
      : controlSede + controlAgrupar;
    $('vVehiculos').classList.toggle('ancha', seccion === 'consultar');
    if (UI.poner(c, sinCarro + barraSup + ({ hacer: htmlHacer, carros: miCarroSolo() ? htmlMiCarro : () => htmlCarros(f), novedades: () => htmlNovedades(f), tanqueos: htmlTanqueos, resumen: miCarroSolo() ? htmlResumenMiCarro : htmlResumen, consultar: htmlConsultar, reportes: htmlReportes })[seccion]())) window.llenarIconos(c);
    avisarVencimientos(); limpiarZombis();
  }
  const boton = (acc, txt, icono, id, clase, extra) => `<button class="btn ${clase || 'small'}" type="button" data-accion="${acc}" data-id="${esH(id)}"${extra || ''}>${icono ? `<span data-ico="${icono}"></span>` : ''}${esH(txt)}</button>`;
  const docPill = (nombre, f) => { const e = estDoc(f), d = dias(f); return A().pill(`${nombre}: ${e === 'vencido' ? `venció hace ${-d} días` : e === 'pronto' ? `vence en ${d} días` : e === 'sin' ? 'sin fecha' : A().fechaCorta(f)}`, e === 'vencido' ? 's-peligro' : e === 'pronto' ? 's-org' : 's-disco', e === 'ok' ? 'check' : 'aviso'); };
  const foto = s => (typeof s === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s) ? s : '');
  function archivada(ref, lado = '') {
    if (ref?.archivada !== true) return '';
    const enlace = /^https:\/\/[a-z0-9-]+\.sharepoint\.com\/[^\s]+$/i.test(ref.enlace)
      ? `<a class="btn ghost small" target="_blank" rel="noopener noreferrer" href="${esH(ref.enlace)}">Abrir en SharePoint</a>` : '';
    return `<span class="meta">${lado ? esH(lado) + ' · ' : ''}Foto archivada ${enlace}</span>`;
  }

  /* --- Lo que me toca --- */
  function htmlHacer() {
    let h = '';
    if (puedeReportar() || puedePedirCarro()) h += `<div class="barra-botones">${puedeReportar() ? boton('novedad', 'Reportar una novedad', 'aviso', '', 'primary') : ''}${puedePedirCarro() ? boton('pedircarro', 'Pedir un carro', 'carro', '', puedeReportar() ? 'small' : 'primary') : ''}${puedeReportar() ? boton('tanqueo', 'Registrar tanqueo', 'gasolina', '', 'small') : ''}</div>`;
    if (esAdmin()) {
      const pa = porAprobar().filter(pasaSede);
      h += `<div class="section-label">Carros por aprobar (${pa.length})</div>`;
      h += pa.length ? `<div class="list">${pa.map(r => tarjetaReserva(r, 'decidir')).join('')}</div>` : '<p class="meta">No hay pedidos de carro por aprobar.</p>';
    }
    if (esAdmin() || esConductor()) {
      const rs = reservadas().filter(pasaSede);
      h += `<div class="section-label">${esConductor() ? 'Mis viajes con carro reservado' : 'Carros reservados'} (${rs.length})</div>`;
      h += rs.length ? `<div class="list">${rs.map(r => tarjetaReserva(r, 'reservada')).join('')}</div>` : `<p class="meta">${esConductor() ? 'Cuando te aprueben un carro para un viaje, aparece aquí para registrar la salida y la llegada.' : 'No hay carros reservados.'}</p>`;
    }
    if (puedeReportar() || puedePedirCarro()) {
      const mp = misPedidos();
      if (mp.length) h += `<div class="section-label">Mis pedidos de carro (${mp.length})</div><div class="list">${mp.map(r => tarjetaReserva(r, 'mia')).join('')}</div>`;
    }
    if (esConductor() || sacaCualquiera()) {
      const vs = (sacaCualquiera() ? viajes() : misViajes()).filter(n => { const v = vehPorId(n.vehiculoId); return !v || pasaSede(v); });
      h += `<div class="section-label">Viajes de reuniones (${vs.length})</div>`;
      h += vs.length ? `<div class="list">${vs.map(tarjetaViaje).join('')}</div>` : UI.vacio('carro', 'No tienes viajes pendientes', 'Cuando la Jefe te asigne un carro para una reunión, aparece aquí para registrar la salida y la llegada.');
      if (esConductor()) {
        const enUso = D().vehiculos.filter(v => v.estado === 'en-uso' && esMiCarro(v) && !vs.some(x => x.vehiculoId === v.id && salioEn(x)));
        if (enUso.length) h += `<div class="section-label">Carros que tienes</div><div class="list">${enUso.map(v => `<div class="card tarea st-listo"><div class="tarea-t"><b><span class="placa">${esH(v.placa)}</span> ${esH(v.marca)} ${esH(v.modelo)}</b><span class="meta">Salió ${esH(A().hace((ultimaSalida(v) || {}).fecha))}</span></div><div class="tarea-pie">${boton('llegada', 'Registrar llegada', 'llave', v.id, 'primary small')}${boton('ver', 'Hoja de vida', '', v.id, 'ghost small')}</div></div>`).join('')}</div>`;
      }
    }
    if (esAdmin()) {
      const ns = sinRevisar().filter(pasaSede).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
      h += `<div class="section-label">Novedades por revisar (${ns.length})</div>`;
      h += ns.length ? `<div class="list">${ns.map(tarjetaNovedad).join('')}</div>` : '<p class="meta">No hay novedades por revisar.</p>';
    }
    if (esTransporte()) {
      const docs = vehsVis().filter(v => docsMal(v).length);
      h += `<div class="section-label">Documentos por vencer o vencidos (${docs.length})</div>`;
      h += docs.length ? `<div class="list">${docs.map(v => `<div class="card tarea st-${docsMal(v).some(k => estDoc(v[k]) === 'vencido') ? 'peligro' : 'org'}"><div class="tarea-t"><b><span class="placa">${esH(v.placa)}</span> ${esH(v.marca)} ${esH(v.modelo)}</b></div><span class="docs">${pillSede(v)}${docPill('SOAT', v.soat)}${docPill('Técnico-mecánica', v.tecno)}</span><div class="tarea-pie">${boton('docs', 'Actualizar fechas', 'calendario', v.id, 'primary small')}${boton('ver', 'Hoja de vida', '', v.id, 'ghost small')}</div></div>`).join('')}</div>` : '<p class="meta">Todos los documentos están al día.</p>';
      const mp = mttosPend().filter(x => pasaSede(x.v));
      h += `<div class="section-label">Mantenimientos por hacer (${mp.length})</div>`;
      h += mp.length ? `<div class="list">${mp.map(x => tarjetaMtto(x, true)).join('')}</div>` : '<p class="meta">No hay mantenimientos por vencer.</p>';
    }
    return h;
  }
  /** Una tarea del plan de un carro: qué es, cada cuánto, cuándo se hizo por última vez y cuánto falta. */
  function tarjetaMtto({ v, m, e }, conPlaca = true) {
    const cada = [num(m.cadaKm) > 0 ? `cada ${km(m.cadaKm)}` : '', num(m.cadaDias) > 0 ? `cada ${num(m.cadaDias)} días` : ''].filter(Boolean).join(' o ');
    const tono = e.est === 'vencido' ? 'peligro' : e.est === 'pronto' ? 'org' : 'disco';
    return `<div class="card tarea st-${tono}"><div class="tarea-t"><b>${conPlaca ? `<span class="placa">${esH(v.placa)}</span> ` : ''}${esH(m.tarea)}</b>
      <span class="meta">${esH(cada)}. Último: ${esH(km(m.ultimoKm))}${m.ultimaFecha ? ' · ' + esH(A().fechaCorta(m.ultimaFecha)) : ''}${verPesos() && num(m.ultimoCosto) ? ' · costó ' + esH(A().cop(m.ultimoCosto)) : ''}</span></div>
      <span class="docs">${A().pill(e.est === 'vencido' ? `Toca ya: ${e.texto}` : e.est === 'pronto' ? `Pronto: ${e.texto}` : `Al día: ${e.texto}`, e.est === 'vencido' ? 's-peligro' : e.est === 'pronto' ? 's-org' : 's-disco', e.est === 'ok' ? 'check' : 'mantenimiento')}</span>
      ${esTransporte() ? `<div class="tarea-pie">${boton('mttohecho', 'Hecho', 'check', v.id, e.est === 'ok' ? 'small' : 'primary small', ` data-mtto="${esH(m.id)}"`)}${conPlaca ? boton('ver', 'Hoja de vida', '', v.id, 'ghost small') : boton('mttoeditar', 'Editar tarea', 'lapiz', v.id, 'ghost small', ` data-mtto="${esH(m.id)}"`) + boton('mttoquitar', 'Quitar del plan', '', v.id, 'ghost small', ` data-mtto="${esH(m.id)}"`)}</div>` : ''}</div>`;
  }
  /** Un pedido de carro. modo: «decidir» (Transporte o la Jefe aprueban o rechazan), «reservada» (con la salida y la llegada) o «mia» (lo que yo pedí). */
  function tarjetaReserva(r, modo) {
    const App = A(), e = RES_EST[r.estado] || ['Sin estado', 'none', 'pend'], v = r.vehiculoId ? vehPorId(r.vehiculoId) : null, hoy = App.hoyISO();
    const salio = salioRes(r), pasoDia = r.fecha < hoy && !salio && ['pedida', 'aprobada'].includes(r.estado);
    const bts = [];
    if (modo === 'decidir') bts.push(boton('aprobares', 'Aprobar y escoger carro', 'check', r.id, 'primary small'), boton('rechazares', 'Rechazar', '', r.id, 'ghost small'));
    if (modo === 'reservada' && v) {
      const puede = sacaCualquiera() || (esConductor() && esMiConduccion(r));
      if (salio) { if (puede && v.estado === 'en-uso') bts.push(boton('llegada', 'Registrar llegada', 'llave', v.id, 'primary small', ` data-reserva="${esH(r.id)}"`)); }
      else if (r.fecha <= hoy) bts.push(puede && v.estado === 'disponible' ? boton('salida', 'Registrar salida', 'llave', v.id, 'primary small', ` data-reserva="${esH(r.id)}"`) : App.pill(v.estado === 'en-uso' ? 'El carro está en uso: espera la llegada' : v.estado === 'en-taller' ? 'El carro está en taller' : 'Aún no puedes sacarlo', 's-org', 'aviso'));
    }
    if (cancelable(r) && (modo === 'reservada' || modo === 'mia')) bts.push(boton('cancelares', modo === 'mia' ? 'Cancelar el pedido' : 'Cancelar la reserva', 'x', r.id, 'ghost small'));
    const libres = modo === 'decidir' ? libresPara(r.fecha, '', r.id, sedeDe(r)).length : null;
    return `<div class="card tarea st-${pasoDia ? 'peligro' : e[2]}" data-reserva-card="${esH(r.id)}">
      <div class="tarea-t"><b>${r.estado === 'aprobada' ? `<span class="placa">${esH(r.placa)}</span> → ` : ''}${esH(r.destino)}</b>
        <span class="meta">${esH(App.fechaCorta(r.fecha))}, ${esH(r.hora)} · pidió ${esH(r.por)}${esMiaRes(r) && modo !== 'mia' ? ' (tú)' : ''}</span>
        <span class="meta">${esH(r.motivo)}</span>
        ${r.estado === 'aprobada' ? `<span class="meta">Conductor: ${esH(r.conductor)} · aprobó ${esH(r.decidePor)}${salio ? ' · ya salió: falta la llegada' : ''}</span>` : ''}
        ${r.estado === 'rechazada' ? `<span class="meta">Rechazó ${esH(r.decidePor)}: ${esH(r.motivoRechazo)}</span>` : ''}</div>
      <span class="docs">${App.pill(e[0], e[1])}${veTodasSedes() ? pillSede(r) : ''}${pasoDia ? App.pill('Ya pasó el día', 's-peligro', 'aviso') : ''}${libres != null ? App.pill(libres ? `Carros libres ese día: ${libres}` : 'No hay carros libres ese día', libres ? 's-disco' : 's-peligro', libres ? 'carro' : 'aviso') : ''}</span>
      ${bts.length ? `<div class="tarea-pie">${bts.join('')}</div>` : ''}
    </div>`;
  }
  function tarjetaViaje(n) {
    const v = vehPorId(n.vehiculoId), r = reunionPorId(n.reunionId);
    const salio = salioEn(n);
    const puede = puedeSacar(v);
    const bt = !puede ? '' : salio ? boton('llegada', 'Registrar llegada', 'llave', n.vehiculoId, 'primary small', ` data-viaje="${esH(n.id)}"`) : (v && v.estado !== 'disponible' ? A().pill(v.estado === 'en-uso' ? 'El carro está en uso: espera la llegada' : 'El carro está en taller', 's-org', 'aviso') : boton('salida', 'Registrar salida', 'llave', n.vehiculoId, 'primary small', ` data-viaje="${esH(n.id)}"`));
    return `<div class="card tarea st-${salio ? 'listo' : 'org'}">
      <div class="tarea-t"><b><span class="placa">${esH(n.placa || (v && v.placa) || '')}</span> → ${esH(n.comunidad)}</b><span class="meta">${esH(r ? `${A().fechaCorta(r.fecha)}, ${r.hora}${r.lugar ? ' · ' + r.lugar : ''}` : A().fechaCorta(n.fechaReunion))} · conductor: ${esH(n.conductor || 'sin asignar')}</span>
      ${n.estado === 'pendiente' ? '<span class="meta">Falta confirmar el viaje en Reuniones.</span>' : ''}${salio ? '<span class="meta">Ya salió: falta registrar la llegada.</span>' : ''}</div>
      <div class="tarea-pie">${bt}${boton('ver', 'Hoja de vida', '', n.vehiculoId, 'ghost small')}</div>
    </div>`;
  }
  function tarjetaNovedad(n) {
    const f = foto(n.foto);
    return `<div class="card tarea st-${n.revisada ? 'disco' : 'org'}">
      <div class="nov-fila">${f ? `<img class="nov-foto" src="${esH(f)}" alt="Foto de la novedad del ${esH(n.placa)}">` : archivada(n.foto)}
        <div class="tarea-t"><b>${esH(TIPO_NOV[n.tipo] || 'Novedad')}: <span class="placa">${esH(n.placa)}</span></b><span class="meta">${esH(n.descripcion)}</span>
        <span class="meta">${esH(n.reporta)} · ${esH(cuandoFue(n.fecha))} · ${esH(km(n.km))}${n.revisada ? ` · revisó ${esH(n.revisadaPor)}${verPesos() && num(n.costo) ? ' · ' + esH(A().cop(n.costo)) : ''}` : ''}</span>${n.nota ? `<span class="meta">Nota: ${esH(n.nota)}</span>` : ''}${window.UI.notaFoto(n.fotoInfo, n.servidorEn)}</div></div>
      <div class="tarea-pie">${!n.revisada && esAdmin() ? boton('revisar', 'Revisar', 'check', n.id, 'primary small') : n.revisada ? A().pill('Revisada', 's-disco', 'check') : A().pill('Sin revisar', 's-org')}${boton('ver', 'Hoja de vida', '', n.vehiculoId, 'ghost small')}</div>
    </div>`;
  }

  /* --- Mi carro y Resumen del Conductor: solo su carro, sin pesos --- */
  function htmlMiCarro() {
    const App = A();
    return D().vehiculos.filter(esMiCarro).map(v => {
      const st = EST[v.estado] || ['Sin estado', 'none', 'pend'], pend = novDe(v.id).filter(n => !n.revisada).length;
      const bts = [boton('ver', 'Hoja de vida completa', '', v.id, 'primary small'), boton('novedad', 'Reportar novedad', 'aviso', v.id, 'small'), boton('tanqueo', 'Registrar tanqueo', 'gasolina', v.id, 'small')];
      if (v.estado === 'disponible') bts.push(boton('salida', 'Registrar salida', 'llave', v.id, 'small'));
      if (v.estado === 'en-uso') bts.push(boton('llegada', 'Registrar llegada', 'llave', v.id, 'small'));
      return `<div class="card st-${pend ? 'org' : st[2]}">
        <span class="card-head"><span class="card-title"><span class="placa">${esH(v.placa)}</span></span>${App.pill(st[0], st[1])}</span>
        <span class="card-sub">${esH(v.marca)} ${esH(v.modelo)} ${esH(v.anio)}${v.color ? ' · ' + esH(v.color) : ''}</span>
        <span class="facts"><span>${window.ico('persona')} <b>Asignado a ${esH(v.conductor || persona().nombre)}</b></span><span class="valor">${esH(km(v.km))}</span></span>
        <span class="docs">${pillSede(v)}${docPill('SOAT', v.soat)}${docPill('Técnico-mecánica', v.tecno)}${pend ? App.pill(`${pend} ${pend === 1 ? 'novedad' : 'novedades'} sin revisar`, 's-org', 'aviso') : ''}</span>
        <div class="tarea-pie">${bts.join('')}</div></div>
        <div class="section-label">Plan de mantenimiento (${mttosDe(v).length})</div>${mttosDe(v).length ? `<div class="list">${mttosDe(v).map(m => tarjetaMtto({ v, m, e: estMtto(m, v) }, false)).join('')}</div>` : '<p class="meta">Este carro todavía no tiene plan de mantenimiento.</p>'}`;
    }).join('');
  }
  /** Resumen del carro del Conductor: kilómetros del mes, tanqueos, rendimiento, papeles y mantenimientos. Sin costos en pesos. */
  function htmlResumenMiCarro() {
    const ini = A().hoyISO().slice(0, 8) + '01', fin = finDeMes(A().hoyISO().slice(0, 7)), viajes = viajesHechos();
    return D().vehiculos.filter(esMiCarro).map(v => {
      const kmMes = viajes.filter(x => x.v.id === v.id && enRango(x.salida.fecha, ini, fin)).reduce((t, x) => t + x.km, 0);
      const tans = tanDe(v.id).filter(t => enRango(t.fecha, ini, fin)), gal = tans.reduce((t, x) => t + num(x.galones), 0);
      const trs = tramosVeh(v.id), rd = rendimiento(trs), mp = mttosDe(v).map(m => ({ m, e: estMtto(m, v) })).filter(x => x.e.est !== 'ok');
      return `<div class="section-label"><span class="placa">${esH(v.placa)}</span> ${esH(v.marca)} ${esH(v.modelo)}</div><div class="resumen-grid">
        <div class="card"><span class="meta">Kilómetros recorridos este mes</span><span class="rm-n">${esH(kmMes.toLocaleString('es-CO'))}</span><span class="meta">El carro va en ${esH(km(v.km))}</span></div>
        <div class="card"><span class="meta">Tanqueos este mes</span><span class="rm-n">${tans.length}</span><span class="meta">${esH(nGal(gal))} galones</span></div>
        <div class="card"><span class="meta">Rendimiento</span><span class="rm-n">${trs.length ? esH(nKmGal(rd.kmGal)) : '—'}</span><span class="meta">${trs.length ? 'km por galón' : 'Con dos tanques llenos seguidos se calcula'}</span></div>
        <div class="card"><span class="meta">Papeles</span><span class="docs">${docPill('SOAT', v.soat)}${docPill('Técnico-mecánica', v.tecno)}</span></div>
      </div>
      <div class="section-label">Mantenimientos por hacer (${mp.length})</div>${mp.length ? `<div class="list">${mp.map(x => tarjetaMtto({ v, m: x.m, e: x.e }, false)).join('')}</div>` : '<p class="meta">Los mantenimientos del plan están al día.</p>'}`;
    }).join('');
  }

  /* --- Carros --- */
  function htmlCarros(f) {
    const App = A();
    const q = buscar.trim().toLowerCase();
    const base = vehsVis().slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa)))
      .filter(v => !q || [v.placa, v.marca, v.modelo, v.conductor, v.color, sedeDe(v)].join(' ').toLowerCase().includes(q));
    const FILTROS = { disponible: v => v.estado === 'disponible', uso: v => v.estado === 'en-uso', taller: v => v.estado === 'en-taller', docs: v => docsMal(v).length > 0 || conMtto(v) };
    const vs = FILTROS[f] ? base.filter(FILTROS[f]) : base;
    const xbd = window.ExcelBD.html(cfgVehiculos());
    const barraBD = xbd
      ? (puedeInforme() ? xbd.replace('</div>', `${btnInforme()}</div>`) : xbd)
      : (puedeInforme() ? `<div class="row acciones-inv">${btnInforme()}</div>` : '');
    const bd = `<input class="search" id="qVeh" type="search" placeholder="Buscar placa, marca, modelo o conductor" autocomplete="off" aria-label="Buscar carro" value="${esH(buscar)}">`
      + barraBD
      + window.UI.selectDesp({
        etiqueta: 'Estado',
        id: 'vehEstadoSel',
        aria: 'Filtrar carros',
        actual: f || '',
        attrs: 'data-filtroveh-sel',
        ops: [
          { k: '', t: 'Todos los carros', n: base.length },
          { k: 'disponible', t: 'Disponible', n: base.filter(FILTROS.disponible).length },
          { k: 'uso', t: 'En uso', n: base.filter(FILTROS.uso).length },
          { k: 'taller', t: 'En taller', n: base.filter(FILTROS.taller).length },
          { k: 'docs', t: 'Documentos y mantenimientos', n: base.filter(FILTROS.docs).length }
        ]
      });
    if (!vs.length) return bd + UI.vacio('carro', 'No hay carros con ese filtro', '') + (f || q || filtroSede !== 'todas' ? `<div class="barra-botones">${boton('filtroveh', 'Quitar filtro', 'x', '', 'primary', ' data-modo="todo"')}</div>` : '');
    // «Por conductor» junta los carros de cada conductor; «Por carro» y «Todo junto» muestran un carro por tarjeta.
    const tarjetaCarro = v => {
      const st = EST[v.estado] || ['Sin estado', 'none', 'pend'], pend = novDe(v.id).filter(n => !n.revisada).length;
      return `<button type="button" class="card st-${pend ? 'org' : st[2]}" data-accion="ver" data-id="${esH(v.id)}">
        <span class="card-head"><span class="card-title"><span class="placa">${esH(v.placa)}</span></span>${App.pill(st[0], st[1])}</span>
        <span class="card-sub">${esH(v.marca)} ${esH(v.modelo)} ${esH(v.anio)}${v.color ? ' · ' + esH(v.color) : ''}</span>
        <span class="facts"><span>${window.ico('persona')} <b>${v.conductor ? 'Asignado a ' + esH(v.conductor) : 'Sin conductor asignado'}</b></span><span class="valor">${esH(km(v.km))}</span></span>
        <span class="docs">${pillSede(v)}${docPill('SOAT', v.soat)}${docPill('Técnico-mecánica', v.tecno)}${pend ? App.pill(`${pend} ${pend === 1 ? 'novedad' : 'novedades'} sin revisar`, 's-org', 'aviso') : ''}${mttosDe(v).map(m => ({ m, e: estMtto(m, v) })).filter(x => x.e.est !== 'ok').slice(0, 2).map(x => App.pill(`${x.m.tarea}: ${x.e.texto}`, x.e.est === 'vencido' ? 's-peligro' : 's-org', 'mantenimiento')).join('')}</span>
      </button>`;
    };
    const resSede = !f && !q && filtroSede === 'todas' ? tarjetasSede() : '';
    if (agrupar === 'conductor' && verAgrupar()) return bd + resSede + htmlGrupos(vs, v => grupoConductor(v, v.conductor), tarjetaCarro);
    return bd + resSede + `<div class="list">${vs.map(tarjetaCarro).join('')}</div>`;
  }
  function htmlNovedades() {
    const ns = novsVis().slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    let h = puedeReportar() ? `<div class="barra-botones">${boton('novedad', 'Reportar una novedad', 'aviso', '', 'primary')}</div>` : '';
    const sub = g => (verPesos() ? `${A().cop(g.reduce((t, n) => t + num(n.costo), 0))} en costos` : '');
    return h + htmlGrupos(ns, n => cabeAgrupar()(n, n.reporta), tarjetaNovedad, verPesos() ? sub : null, UI.vacio('checkCirculo', 'No hay novedades', ''));
  }
  /** Un tanqueo: cuánto echó, cuánto pagó, la foto del recibo y, si cerró un tramo entre dos tanques llenos, lo que rindió. */
  function tarjetaTanqueo(t, x) {
    const f = foto(t.foto);
    return `<div class="card tarea st-${x && x.raro ? 'peligro' : 'disco'}">
      <div class="nov-fila">${f ? `<img class="nov-foto" src="${esH(f)}" alt="Recibo del tanqueo del ${esH(t.placa)}">` : archivada(t.foto)}
        <div class="tarea-t"><b><span class="placa">${esH(t.placa)}</span> ${verPesos() ? esH(A().cop(t.valor)) : esH(nGal(t.galones)) + ' galones'}</b>
        <span class="meta">${esH(nGal(t.galones))} galones${t.lleno === false ? ' (no llenó el tanque)' : ''} · ${esH(km(t.km))} · ${esH(t.por)} · ${esH(cuandoFue(t.fecha))}</span>
        ${x ? `<span class="meta">Rindió ${esH(nKmGal(x.kmGal))} km por galón${x.raro ? ` (lo normal: ${esH(nKmGal(x.prom))})` : ''}${verPesos() ? ` · el combustible costó ${esH(A().cop(Math.round(x.costoKm)))} por km` : ''}</span>` : ''}${window.UI.notaFoto(t.fotoInfo, t.servidorEn)}</div></div>
      ${x && x.raro ? `<span class="docs">${A().pill(`Consumo raro: ${Math.round((1 - x.kmGal / x.prom) * 100)} % menos de lo normal`, 's-peligro', 'aviso')}</span>` : ''}
      ${x && x.muyAlto ? `<span class="docs">${A().pill('Rindió demasiado: ¿falta anotar un tanqueo?', 's-org', 'aviso')}</span>` : ''}
    </div>`;
  }
  function htmlTanqueos() {
    const ts = tansVis().slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const tramos = new Map(); vehsVis().forEach(v => tramosVeh(v.id).forEach(x => tramos.set(x.t.id, x)));
    const h = puedeReportar() ? `<div class="barra-botones">${boton('tanqueo', 'Registrar tanqueo', 'gasolina', '', 'primary')}</div>` : '';
    if (!ts.length) return h + UI.vacio('gasolina', 'Todavía no hay tanqueos', puedeReportar() ? 'Cuando un carro eche combustible, registra el tanqueo con la foto del recibo.' : '');
    const raros = ts.filter(t => tramos.get(t.id) && tramos.get(t.id).raro).length;
    return h + (raros ? `<div class="aviso peligro" role="status"><span><b>${raros} ${raros === 1 ? 'tanqueo con consumo raro' : 'tanqueos con consumo raro'}:</b> el carro rindió mucho menos de lo normal. Revisa el recibo y pregunta qué pasó.</span></div>` : '')
      + htmlGrupos(ts.slice(0, 40), t => cabeAgrupar()(t, t.por), t => tarjetaTanqueo(t, tramos.get(t.id)), g => `${nGal(g.reduce((x, t) => x + num(t.galones), 0))} galones${verPesos() ? ' · ' + A().cop(g.reduce((x, t) => x + num(t.valor), 0)) : ''}`)
      + (ts.length > 40 ? `<p class="meta">Se muestran los últimos 40 de ${ts.length}. Todos van en el Excel de Reportes.</p>` : '');
  }
  function abrirDetSalidasVeh(titulo, lista, perTxt, sedeTxt, archivo) {
    const App = A();
    const ord = lista.slice().sort((a, b) => String(b.salida.fecha).localeCompare(String(a.salida.fecha)));
    const totKm = ord.reduce((s, x) => s + x.km, 0);
    window.Detalle.abrir({
      titulo,
      sub: `${perTxt} · ${sedeTxt} · ${ord.length} ${ord.length === 1 ? 'salida' : 'salidas'} · ${km(totKm)}`,
      columnas: [
        { t: 'Placa', k: 'placa' }, { t: 'Sede', k: 'sede' }, { t: 'Conductor', k: 'conductor' },
        { t: 'Salió', k: 'salio' }, { t: 'Llegó', k: 'llego' }, { t: 'Km recorridos', k: 'km', tipo: 'numero' },
        { t: 'Reunión / destino', k: 'destino' }, { t: 'Revisión', k: 'rev' }
      ],
      filas: ord.map(x => {
        const dest = x.reunion || (x.salida.reservaId ? ((resPorId(x.salida.reservaId) || {}).destino || '') : '');
        return {
          titulo: `${x.v.placa} · ${x.v.marca} ${x.v.modelo}`,
          sub: [dest ? `Destino: ${dest}` : '', `Salió ${km(x.salida.km)}${x.llegada ? ` → llegó ${km(x.llegada.km)}` : ' (sin llegada todavía)'}`].filter(Boolean).join(' · '),
          quien: x.salida.conductor || 'Sin conductor',
          fecha: App.fechaHora(x.salida.fecha),
          valor: x.llegada ? km(x.km) : 'En ruta',
          estado: x.problemas ? 'Con problemas' : 'Revisión bien',
          estadoClase: x.problemas ? 's-peligro' : 's-disco',
          tono: x.problemas ? 'peligro' : 'disco',
          sede: 'Sede ' + sedeDe(x.v),
          raw: x.v,
          datos: { placa: x.v.placa, sede: sedeDe(x.v), conductor: x.salida.conductor || '', salio: fechaExcel(x.salida.fecha), llego: x.llegada ? fechaExcel(x.llegada.fecha) : 'Todavía no', km: x.km, destino: dest, rev: x.problemas ? 'Con problemas' : 'Bien' }
        };
      }),
      total: { etiqueta: 'Total recorrido', valor: `${ord.length} ${ord.length === 1 ? 'salida' : 'salidas'} · ${km(totKm)}` },
      abrir: v => { if (v) ver(v); },
      consultar: typeof archivo === 'object' ? archivo.consultar : null,
      excel: { archivo: typeof archivo === 'object' ? archivo.archivo : archivo }
    });
  }
  function abrirDetNovedadesVeh(titulo, lista, perTxt, sedeTxt, archivo, consultarFn) {
    const App = A();
    const ord = lista.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const totCosto = ord.reduce((s, n) => s + num(n.costo), 0);
    window.Detalle.abrir({
      titulo,
      sub: `${perTxt} · ${sedeTxt} · ${ord.length} ${ord.length === 1 ? 'novedad' : 'novedades'} · ${App.cop(totCosto)}`,
      columnas: [
        { t: 'Fecha', k: 'fecha' }, { t: 'Placa', k: 'placa' }, { t: 'Sede', k: 'sede' },
        { t: 'Tipo', k: 'tipo' }, { t: 'Qué pasó', k: 'desc' }, { t: 'Reportó', k: 'reporta' },
        { t: 'Costo', k: 'costo', tipo: 'dinero' }, { t: 'Estado', k: 'estado' }
      ],
      filas: ord.map(n => {
        const v = vehPorId(n.vehiculoId);
        return {
          titulo: `${n.placa || 'Sin placa'} · ${TIPO_NOV[n.tipo] || n.tipo}`,
          sub: n.descripcion || '',
          quien: `Reportó ${n.reporta || 'Sin dato'}`,
          fecha: App.fechaHora(n.fecha),
          valor: App.cop(n.costo),
          estado: n.revisada ? 'Revisada' : 'Sin revisar',
          estadoClase: n.revisada ? 's-disco' : 's-org',
          tono: n.revisada ? 'disco' : 'org',
          sede: 'Sede ' + sedeDe(n),
          raw: v,
          sinAbrir: !v,
          datos: { fecha: fechaExcel(n.fecha), placa: n.placa || '', sede: sedeDe(n), tipo: TIPO_NOV[n.tipo] || n.tipo, desc: n.descripcion || '', reporta: n.reporta || '', costo: num(n.costo), estado: n.revisada ? 'Revisada' : 'Sin revisar' }
        };
      }),
      total: { etiqueta: 'Costo total de novedades', valor: App.cop(totCosto) },
      abrir: v => { if (v) ver(v); },
      consultar: consultarFn || null,
      excel: { archivo }
    });
  }
  function abrirDetTanqueosVeh(titulo, lista, perTxt, sedeTxt, archivo, consultarFn) {
    const App = A();
    const ord = lista.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const totVal = ord.reduce((s, t) => s + num(t.valor), 0);
    const totGal = ord.reduce((s, t) => s + num(t.galones), 0);
    window.Detalle.abrir({
      titulo,
      sub: `${perTxt} · ${sedeTxt} · ${ord.length} ${ord.length === 1 ? 'tanqueo' : 'tanqueos'} · ${nGal(totGal)} gal · ${App.cop(totVal)}`,
      columnas: [
        { t: 'Fecha', k: 'fecha' }, { t: 'Placa', k: 'placa' }, { t: 'Sede', k: 'sede' },
        { t: 'Km', k: 'km', tipo: 'numero' }, { t: 'Galones', k: 'galones', tipo: 'numero' },
        { t: 'Valor', k: 'valor', tipo: 'dinero' }, { t: 'Tanque lleno', k: 'lleno' }, { t: 'Registró', k: 'por' }
      ],
      filas: ord.map(t => {
        const v = vehPorId(t.vehiculoId);
        return {
          titulo: `${t.placa || (v && v.placa) || ''} · ${nGal(t.galones)} gal`,
          sub: `${km(t.km)}${t.lleno === false ? ' · no llenó el tanque' : ' · tanque lleno'}`,
          quien: t.por || '',
          fecha: App.fechaHora(t.fecha),
          valor: App.cop(t.valor),
          estado: t.lleno === false ? 'Parcial' : 'Lleno',
          estadoClase: 's-disco',
          tono: 'disco',
          sede: 'Sede ' + sedeDe(t),
          raw: v,
          sinAbrir: !v,
          datos: { fecha: fechaExcel(t.fecha), placa: t.placa || '', sede: sedeDe(t), km: num(t.km), galones: num(t.galones), valor: num(t.valor), lleno: t.lleno === false ? 'No' : 'Sí', por: t.por || '' }
        };
      }),
      total: { etiqueta: `Total (${nGal(totGal)} gal)`, valor: App.cop(totVal) },
      abrir: v => { if (v) ver(v); },
      consultar: consultarFn || null,
      excel: { archivo }
    });
  }
  function gastosDeCarroEn(v, ini, fin) {
    const out = [];
    tanDe(v.id).filter(t => enRango(t.fecha, ini, fin)).forEach(t => out.push({ fecha: t.fecha, tipo: 'Combustible', desc: `${nGal(t.galones)} galones · ${km(t.km)}`, quien: t.por || '', valor: num(t.valor), tono: 'disco', estadoClase: 's-disco', v }));
    novDe(v.id).filter(n => enRango(n.fecha, ini, fin) && num(n.costo) > 0).forEach(n => out.push({ fecha: n.fecha, tipo: 'Novedad', desc: `${TIPO_NOV[n.tipo] || n.tipo}: ${n.descripcion || ''}`, quien: n.reporta || '', valor: num(n.costo), tono: 'org', estadoClase: 's-org', v }));
    mttosDe(v).forEach(m => {
      const hs = Array.isArray(m.hechos) ? m.hechos.filter(h => h && typeof h === 'object') : (num(m.ultimoCosto) > 0 && m.ultimaFecha ? [{ fecha: m.ultimaFecha, costo: m.ultimoCosto }] : []);
      hs.filter(h => enRango(h.fecha, ini, fin) && num(h.costo) > 0).forEach(h => out.push({ fecha: h.fecha, tipo: 'Mantenimiento', desc: `${m.tarea}${h.nota ? ' · ' + h.nota : ''}`, quien: h.por || '', valor: num(h.costo), tono: 'listo', estadoClase: 's-listo', v }));
    });
    return out.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  }
  function abrirConsultarCon(preset) {
    if (!window.Consultar || !secciones().some(x => x[0] === 'consultar')) return;
    window.Consultar.fijar('vehiculos', Object.assign({ limpiar: true }, preset || {}));
    seccion = 'consultar';
    A().S.filtro.vehiculos = '';
    A().pintarTodo();
  }
  function htmlResumen() {
    const App = A(), Det = window.Detalle, vs = vehsVis();
    detReg = Det.registro();
    const per = Det.rango(perRes, { dia: diaRes, desde: desdeRes, hasta: hastaRes });
    const ini = per.desde, fin = per.hasta;
    const sedeCons = veTodasSedes() ? (filtroSede === 'todas' ? '' : filtroSede) : sedeDe(persona());
    const irCons = (extra, selExtra) => () => abrirConsultarCon({
      per: perRes, dia: diaRes, desde: desdeRes, hasta: hastaRes,
      valores: Object.assign({ sede: sedeCons }, extra || {}),
      selId: selExtra || {}
    });
    const sedeTxt = !veTodasSedes() ? 'Sede ' + sedeDe(persona()) : filtroSede === 'todas' ? 'Todas las sedes' : 'Sede ' + filtroSede;
    const idsVeh = new Set(vs.map(v => v.id));

    // Una sola cuenta: todo sale de la misma lista de carros y del mismo rango de fechas. Las novedades sin carro se muestran aparte y no entran en el total.
    const delPer = novsVis().filter(n => enRango(n.fecha, ini, fin));
    const sinCarro = delPer.filter(n => !vehPorId(n.vehiculoId));
    const novCarros = delPer.filter(n => idsVeh.has(n.vehiculoId));
    const salPer = viajesHechos().filter(x => idsVeh.has(x.v.id) && enRango(x.salida.fecha, ini, fin));
    const tanPer = tansVis().filter(t => idsVeh.has(t.vehiculoId) && enRango(t.fecha, ini, fin));
    const proximos = viajes().filter(n => { const v = vehPorId(n.vehiculoId); return !v || pasaSede(v); });
    const cs = vs.slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa))).map(v => ({ v, c: costosDe(v, ini, fin) }));
    const tot = cs.reduce((t, x) => ({ nov: t.nov + x.c.nov, mtt: t.mtt + x.c.mtt, comb: t.comb + x.c.comb, total: t.total + x.c.total }), { nov: 0, mtt: 0, comb: 0, total: 0 });
    const nNov = novCarros.length;
    const nDisp = vs.filter(v => v.estado === 'disponible').length, nUso = vs.filter(v => v.estado === 'en-uso').length, nTaller = vs.filter(v => v.estado === 'en-taller').length;
    const kmPer = salPer.reduce((s, x) => s + x.km, 0), sinLleg = salPer.filter(x => !x.llegada).length;

    const docsLista = [];
    vs.forEach(v => [['soat', 'SOAT'], ['tecno', 'Técnico-mecánica']].forEach(([k, nombre]) => {
      const e = estDoc(v[k]), d = dias(v[k]);
      if (e !== 'ok') docsLista.push({ v, nombre, e, d, fecha: v[k] || '' });
    }));
    docsLista.sort((a, b) => (a.d == null ? -9999 : a.d) - (b.d == null ? -9999 : b.d));

    if (esGerente()) {
      const kMes = perRes === 'mesAnt' ? 'mesAnt' : 'mes';
      const perM = Det.rango(kMes, {});
      const vsM = D().vehiculos;
      const idsM = new Set(vsM.map(v => v.id));
      const csM = vsM.slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa))).map(v => ({ v, c: costosDe(v, perM.desde, perM.hasta) }));
      const totM = csM.reduce((t, x) => ({ nov: t.nov + x.c.nov, mtt: t.mtt + x.c.mtt, comb: t.comb + x.c.comb, total: t.total + x.c.total }), { nov: 0, mtt: 0, comb: 0, total: 0 });
      const salM = viajesHechos().filter(x => idsM.has(x.v.id) && enRango(x.salida.fecha, perM.desde, perM.hasta));
      const kmM = salM.reduce((s, x) => s + x.km, 0);
      const dispM = vsM.filter(v => v.estado === 'disponible').length, usoM = vsM.filter(v => v.estado === 'en-uso').length, talM = vsM.filter(v => v.estado === 'en-taller').length;
      const docsM = vsM.reduce((acc, v) => acc + docsMal(v).length, 0);
      const filasCosto = csM.filter(x => x.c.total > 0).sort((a, b) => b.c.total - a.c.total).slice(0, 6).map(x => ({ etiqueta: x.v.placa, valor: x.c.total, valorTxt: App.cop(x.c.total) }));
      let hg = puedeInforme() ? `<div class="row acciones-inv">${btnInforme()}</div>` : '';
      hg += `<div class="section-label">Resumen del mes</div>` + Det.periodosHtml(kMes, 'data-res-per', { soloMes: true })
        + `<p class="meta res-rango">${esH(perM.etiqueta)}</p>`;
      hg += `<div class="resumen-grid">
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: `Costo total ${perM.sufijo}`, valor: App.cop(totM.total), valorMono: false, metas: [`Combustible ${App.cop(totM.comb)} · novedades ${App.cop(totM.nov)} · mantenimientos ${App.cop(totM.mtt)}`] })}
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: `Salidas ${perM.sufijo}`, valor: String(salM.length), valorMono: false, metas: [`${km(kmM)} recorridos`] })}
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: 'Carros hoy', valor: String(vsM.length), valorMono: false, metas: [`${dispM} disponibles · ${usoM} en uso · ${talM} en taller`] })}
        ${Det.tarjetaHtml({ sinDetalle: true, titulo: 'Documentos por atender', valor: String(docsM), valorMono: false, extraHtml: docsM ? App.pill('Revisar fechas', 's-peligro', 'aviso') : App.pill('Al día', 's-disco', 'check') })}
      </div>`;
      hg += `<div class="section-label">Costo por carro ${perM.sufijo}</div><div class="card">${Det.barrasHtml(filasCosto, { fmt: v => App.cop(v), sinCantidad: true, vacio: 'Sin costos registrados en este mes.' })}</div>`;
      return hg;
    }
    const idCostoTot = detReg.poner(() => {
      const ord = cs.slice().sort((a, b) => b.c.total - a.c.total || String(a.v.placa).localeCompare(String(b.v.placa)));
      Det.abrir({
        titulo: `Costo total de los carros ${per.sufijo}`,
        sub: `${per.etiqueta} · ${sedeTxt} · ${ord.length} carros · ${App.cop(tot.total)}`,
        columnas: [
          { t: 'Placa', k: 'placa' }, { t: 'Carro', k: 'carro' }, { t: 'Sede', k: 'sede' },
          { t: 'Combustible', k: 'comb', tipo: 'dinero' }, { t: 'Novedades', k: 'nov', tipo: 'dinero' },
          { t: 'Mantenimientos', k: 'mtt', tipo: 'dinero' }, { t: 'Total', k: 'total', tipo: 'dinero' }
        ],
        filas: ord.map(({ v, c }) => ({
          titulo: `${v.placa} · ${v.marca} ${v.modelo}`,
          sub: `Combustible ${App.cop(c.comb)} · novedades ${App.cop(c.nov)} · mantenimientos ${App.cop(c.mtt)}`,
          quien: v.conductor || 'Sin conductor asignado',
          valor: App.cop(c.total),
          estado: (EST[v.estado] || [v.estado])[0], estadoClase: (EST[v.estado] || ['', 'none'])[1], tono: (EST[v.estado] || ['', '', 'pend'])[2],
          sede: 'Sede ' + sedeDe(v),
          raw: v,
          datos: { placa: v.placa, carro: `${v.marca} ${v.modelo} ${v.anio}`, sede: sedeDe(v), comb: c.comb, nov: c.nov, mtt: c.mtt, total: c.total }
        })),
        total: { etiqueta: 'Costo total', valor: App.cop(tot.total) },
        abrir: v => ver(v),
        consultar: irCons({ tipo: 'todo' }),
        excel: { archivo: `Costo carros ${per.clave}` }
      });
    });
    const idNovCard = detReg.poner(() => abrirDetNovedadesVeh(`Novedades ${per.deSufijo}`, novCarros, per.etiqueta, sedeTxt, `Novedades ${per.clave}`, irCons({ tipo: 'novedades' })));
    const idCarrosCard = detReg.poner(() => Det.abrir({
      titulo: 'Carros (hoy)',
      sub: `Foto de hoy · ${sedeTxt} · ${vs.length} carros`,
      columnas: [
        { t: 'Placa', k: 'placa' }, { t: 'Carro', k: 'carro' }, { t: 'Sede', k: 'sede' },
        { t: 'Conductor', k: 'conductor' }, { t: 'Kilometraje', k: 'km', tipo: 'numero' }, { t: 'Estado', k: 'estado' }
      ],
      filas: vs.slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa))).map(v => {
        const st = EST[v.estado] || [v.estado, 'none', 'pend'];
        return {
          titulo: `${v.placa} · ${v.marca} ${v.modelo} ${v.anio}`,
          sub: km(v.km),
          quien: v.conductor || 'Sin conductor asignado',
          estado: st[0], estadoClase: st[1], tono: st[2],
          sede: 'Sede ' + sedeDe(v),
          raw: v,
          datos: { placa: v.placa, carro: `${v.marca} ${v.modelo} ${v.anio}`, sede: sedeDe(v), conductor: v.conductor || 'Sin asignar', km: num(v.km), estado: st[0] }
        };
      }),
      total: { etiqueta: 'Total carros', valor: `${vs.length} (${nDisp} disp. · ${nUso} en uso · ${nTaller} en taller)` },
      abrir: v => ver(v),
      excel: { archivo: 'Carros hoy' }
    }));
    const idDocsCard = detReg.poner(() => Det.abrir({
      titulo: 'Documentos por vencer o vencidos (hoy)',
      sub: `Foto de hoy · ${sedeTxt} · ${docsLista.length} ${docsLista.length === 1 ? 'documento' : 'documentos'}`,
      columnas: [
        { t: 'Placa', k: 'placa' }, { t: 'Sede', k: 'sede' }, { t: 'Documento', k: 'doc' },
        { t: 'Vence', k: 'fecha', tipo: 'fecha' }, { t: 'Estado', k: 'estado' }
      ],
      filas: docsLista.map(x => {
        const txt = x.e === 'sin' ? 'Sin fecha' : x.e === 'vencido' ? `Venció hace ${-x.d} días` : x.d === 0 ? 'Vence hoy' : `Vence en ${x.d} días`;
        return {
          titulo: `${x.v.placa} · ${x.nombre}`,
          sub: `${x.v.marca} ${x.v.modelo}${x.v.conductor ? ' · ' + x.v.conductor : ''}`,
          fecha: x.fecha ? App.fechaCorta(x.fecha) : 'Sin fecha',
          estado: txt, estadoClase: x.e === 'pronto' ? 's-org' : 's-peligro', tono: x.e === 'pronto' ? 'org' : 'peligro',
          sede: 'Sede ' + sedeDe(x.v),
          raw: x.v,
          datos: { placa: x.v.placa, sede: sedeDe(x.v), doc: x.nombre, fecha: x.fecha || 'Sin fecha', estado: txt }
        };
      }),
      total: { etiqueta: 'Documentos por atender', valor: String(docsLista.length) },
      abrir: v => ver(v),
      excel: { archivo: 'Documentos carros' }
    }));
    const idSalCard = detReg.poner(() => abrirDetSalidasVeh(`Salidas ${per.deSufijo}`, salPer, per.etiqueta, sedeTxt, { archivo: `Salidas ${per.clave}`, consultar: irCons({ tipo: 'salidas' }) }));

    let h = `<div class="section-label">Período</div>` + Det.periodosHtml(perRes, 'data-res-per', { dia: diaRes, desde: desdeRes, hasta: hastaRes, filtrarAttr: secciones().some(x => x[0] === 'consultar') ? 'data-res-filtrar="1"' : '' })
      + `<p class="meta res-rango">${esH(per.etiqueta)}</p>`;
    if ((esJefe() || esAdminRol()) && window.Cuadre && secciones().some(x => x[0] === 'consultar')) {
      const resC = window.Cuadre.revisarVehiculos({ vehiculos: D().vehiculos, entregas: D().entregas, tanqueos: D().tanqueos, novedades: D().novedades }, { sede: sedeCons });
      h += window.Cuadre.lineaResumenHtml(resC, { alcance: sedeTxt });
    }
    h += `<div class="resumen-grid">
      ${Det.tarjetaHtml({ detId: idCostoTot, titulo: `Costo total de los carros ${per.sufijo}`, valor: App.cop(tot.total), valorMono: false, metas: [`Novedades ${App.cop(tot.nov)} · mantenimientos ${App.cop(tot.mtt)} · combustible ${App.cop(tot.comb)}`] })}
      ${Det.tarjetaHtml({ detId: idNovCard, titulo: `Costo de novedades ${per.sufijo}`, valor: App.cop(tot.nov), valorMono: false, metas: [`${nNov} ${nNov === 1 ? 'novedad' : 'novedades'} de carros${sinCarro.length ? ` · aparte, sin carro: ${sinCarro.length} (${App.cop(sinCarro.reduce((s, n) => s + num(n.costo), 0))}), fuera del total` : ''}`] })}
      ${Det.tarjetaHtml({ detId: idCarrosCard, titulo: 'Carros (hoy)', valor: String(vs.length), valorMono: false, metas: [`${nDisp} disponibles · ${nUso} en uso · ${nTaller} en taller`] })}
      ${Det.tarjetaHtml({ detId: idDocsCard, titulo: 'Documentos por vencer o vencidos (hoy)', valor: String(docsLista.length), valorMono: false, extraHtml: docsLista.length ? App.pill('Revisar fechas', 's-peligro', 'aviso') : App.pill('Al día', 's-disco', 'check') })}
      ${Det.tarjetaHtml({ detId: idSalCard, titulo: `Salidas ${per.sufijo}`, valor: String(salPer.length), valorMono: false, metas: [`${km(kmPer)} recorridos${sinLleg ? ` · ${sinLleg} sin llegada` : ''}`] })}
    </div>`;
    h += tarjetasSede();

    // Barras tocables del período agrupadas en 2 gráficas con selector (Uso y Costos)
    // 1. Uso: Km por carro | Km por conductor | Salidas por sede
    const kmPorCarro = vs.map(v => {
      const xs = salPer.filter(x => x.v.id === v.id);
      return { v, km: xs.reduce((s, x) => s + x.km, 0), items: xs };
    }).filter(x => x.items.length > 0).sort((a, b) => b.km - a.km || b.items.length - a.items.length || String(a.v.placa).localeCompare(String(b.v.placa)));

    const mapaN = mapaNombres(), nomK = nombrePorClave(), condMap = new Map();
    salPer.forEach(x => {
      const k = claveConductor(x.salida.conductorCorreo, x.salida.conductor, mapaN) || 'sin';
      const nombre = k === 'sin' ? 'Sin conductor anotado' : (nomK.get(k) || String(x.salida.conductor || '').trim() || k);
      let g = condMap.get(k);
      if (!g) { g = { nombre, km: 0, items: [] }; condMap.set(k, g); }
      g.km += x.km; g.items.push(x);
    });
    const kmPorCond = Array.from(condMap.values()).sort((a, b) => b.km - a.km || b.items.length - a.items.length || a.nombre.localeCompare(b.nombre, 'es'));

    const salPorSede = SEDES.map(s => {
      const items = salPer.filter(x => sedeDe(x.v) === s);
      return { sede: s, items, km: items.reduce((q, x) => q + x.km, 0) };
    }).filter(g => g.items.length > 0).sort((a, b) => b.items.length - a.items.length || b.km - a.km);

    h += Det.grafica({
      id: 'veh-uso',
      titulo: `Uso (${per.sufijo})`,
      opcionLabel: 'Ver por',
      top: 5,
      opciones: [
        {
          k: 'km-carro', t: 'Km por carro', lecturaEn: 'de los kilómetros',
          filas: kmPorCarro.map(x => ({
            etiqueta: `${x.v.placa} (${x.v.marca} ${x.v.modelo})`, valor: x.km, cantidad: x.items.length,
            detId: detReg.poner(() => abrirDetSalidasVeh(`Salidas ${per.deSufijo} · ${x.v.placa}`, x.items, per.etiqueta, sedeTxt, { archivo: `Km ${x.v.placa}`, consultar: irCons({ tipo: 'salidas', carro: x.v.placa }, { carro: x.v.id }) }))
          })),
          barraOpts: { fmt: km, unidad: ['salida', 'salidas'], vacio: 'Sin salidas en este período.' }
        },
        {
          k: 'km-conductor', t: 'Km por conductor', lecturaEn: 'de los kilómetros',
          filas: kmPorCond.map(g => ({
            etiqueta: g.nombre, valor: g.km, cantidad: g.items.length,
            detId: detReg.poner(() => abrirDetSalidasVeh(`Salidas ${per.deSufijo} · ${g.nombre}`, g.items, per.etiqueta, sedeTxt, { archivo: `Km ${g.nombre}`, consultar: irCons({ tipo: 'salidas', conductor: g.nombre === 'Sin conductor anotado' ? '' : g.nombre }) }))
          })),
          barraOpts: { fmt: km, unidad: ['salida', 'salidas'], vacio: 'Sin salidas en este período.' }
        },
        {
          k: 'salidas-sede', t: 'Salidas por sede', lecturaEn: 'de las salidas',
          filas: salPorSede.map(g => ({
            etiqueta: g.sede, valor: g.items.length, cantidad: g.items.length,
            valorTxt: `${g.items.length} ${g.items.length === 1 ? 'salida' : 'salidas'}`, cantTxt: km(g.km),
            detId: detReg.poner(() => abrirDetSalidasVeh(`Salidas ${per.deSufijo} · ${g.sede}`, g.items, per.etiqueta, 'Sede ' + g.sede, { archivo: `Salidas ${g.sede}`, consultar: irCons({ tipo: 'salidas', sede: g.sede }) }))
          })),
          barraOpts: { unidad: ['salida', 'salidas'], vacio: 'Sin salidas en este período.' }
        }
      ]
    });

    // 2. Costos: Costo por carro | Tanqueos por carro | Novedades por tipo
    const costoBarras = cs.slice().sort((a, b) => b.c.total - a.c.total || String(a.v.placa).localeCompare(String(b.v.placa)));
    const tanPorCarro = vs.map(v => {
      const items = tanPer.filter(t => t.vehiculoId === v.id);
      return { v, items, val: items.reduce((s, t) => s + num(t.valor), 0), gal: items.reduce((s, t) => s + num(t.galones), 0) };
    }).filter(x => x.items.length > 0).sort((a, b) => b.val - a.val || b.gal - a.gal);
    const novPorTipo = Object.keys(TIPO_NOV).map(k => ({
      k, nombre: TIPO_NOV[k], items: novCarros.filter(n => n.tipo === k)
    })).filter(g => g.items.length > 0).sort((a, b) => b.items.length - a.items.length);

    h += Det.grafica({
      id: 'veh-costos',
      titulo: `Costos (${per.sufijo})`,
      opcionLabel: 'Ver por',
      top: 5,
      opciones: [
        {
          k: 'costo-carro', t: 'Costo por carro', lecturaEn: 'del costo total',
          filas: costoBarras.map(({ v, c }) => {
            const gastos = gastosDeCarroEn(v, ini, fin);
            return {
              etiqueta: `${v.placa} (${v.marca} ${v.modelo})`, valor: c.total, cantidad: gastos.length,
              subTxt: `Novedades ${App.cop(c.nov)} · Mantenimientos ${App.cop(c.mtt)} · Combustible ${App.cop(c.comb)}`,
              detId: detReg.poner(() => Det.abrir({
                titulo: `Costos ${per.deSufijo} · ${v.placa}`,
                sub: `${per.etiqueta} · Sede ${sedeDe(v)} · ${gastos.length} ${gastos.length === 1 ? 'registro' : 'registros'} · ${App.cop(c.total)}`,
                columnas: [
                  { t: 'Fecha', k: 'fecha' }, { t: 'Tipo', k: 'tipo' }, { t: 'Detalle', k: 'desc' },
                  { t: 'Quién', k: 'quien' }, { t: 'Valor', k: 'valor', tipo: 'dinero' }
                ],
                filas: gastos.map(g => ({
                  titulo: `${g.tipo} · ${v.placa}`,
                  sub: g.desc,
                  quien: g.quien,
                  fecha: App.fechaHora(g.fecha),
                  valor: App.cop(g.valor),
                  estado: g.tipo, estadoClase: g.estadoClase, tono: g.tono,
                  sede: 'Sede ' + sedeDe(v),
                  raw: v,
                  datos: { fecha: fechaExcel(g.fecha), tipo: g.tipo, desc: g.desc, quien: g.quien, valor: g.valor }
                })),
                total: { etiqueta: 'Costo total del carro', valor: App.cop(c.total) },
                abrir: vh => ver(vh),
                consultar: irCons({ tipo: 'todo', carro: v.placa }, { carro: v.id }),
                excel: { archivo: `Costos ${v.placa}` }
              }))
            };
          }),
          barraOpts: { fmt: App.cop, unidad: ['registro', 'registros'], vacio: 'Sin costos registrados en este período.' }
        },
        {
          k: 'tanqueos', t: 'Tanqueos por carro', lecturaEn: 'del combustible',
          filas: tanPorCarro.map(x => ({
            etiqueta: `${x.v.placa} (${x.v.marca} ${x.v.modelo})`, valor: x.val, cantidad: x.items.length,
            valorTxt: `${App.cop(x.val)}${x.gal > 0 ? ` · ${nGal(x.gal)} gal` : ''}`,
            detId: detReg.poner(() => abrirDetTanqueosVeh(`Tanqueos ${per.deSufijo} · ${x.v.placa}`, x.items, per.etiqueta, sedeTxt, `Tanqueos ${x.v.placa}`, irCons({ tipo: 'tanqueos', carro: x.v.placa }, { carro: x.v.id })))
          })),
          barraOpts: { fmt: App.cop, unidad: ['tanqueo', 'tanqueos'], vacio: 'Sin tanqueos en este período.' }
        },
        {
          k: 'novedades', t: 'Novedades por tipo', lecturaEn: 'de las novedades',
          filas: novPorTipo.map(g => {
            const cTot = g.items.reduce((s, n) => s + num(n.costo), 0);
            return {
              etiqueta: g.nombre, valor: g.items.length, cantidad: g.items.length,
              valorTxt: `${g.items.length} ${g.items.length === 1 ? 'novedad' : 'novedades'}`,
              cantTxt: cTot > 0 ? App.cop(cTot) : null,
              detId: detReg.poner(() => abrirDetNovedadesVeh(`Novedades ${per.deSufijo} · ${g.nombre}`, g.items, per.etiqueta, sedeTxt, `Novedades ${g.nombre}`, irCons({ tipo: 'novedades' })))
            };
          }),
          barraOpts: { sinCantidad: true, unidad: ['novedad', 'novedades'], vacio: 'Sin novedades en este período.' }
        }
      ]
    });

    // «Por conductor»: combustible y novedades repartidos por el conductor que llevaba cada registro; mantenimientos aparte.
    if (agrupar === 'conductor') {
      const gc = gastosConductor(ini, fin, vs), conMtt = cs.filter(x => x.c.mtt > 0);
      h += `<div class="section-label">Costo por conductor ${esH(per.sufijo)} (combustible y novedades)</div>`;
      h += gc.length ? gc.map(e => `<details class="grupo-veh" open><summary><b>${esH(e.nombre)}</b><span class="n">${e.carros.size}</span><span class="meta">${esH(App.cop(e.total))}</span></summary><div class="list">${Array.from(e.carros.entries()).map(([vId, c]) => { const v = vehPorId(vId) || {};
        return `<div class="card"><span class="card-head"><span class="card-title"><span class="placa">${esH(v.placa || '')}</span> ${esH(v.marca || '')} ${esH(v.modelo || '')}</span><b class="valor">${esH(App.cop(c.nov + c.comb))}</b></span>
          <span class="facts"><span>Novedades ${esH(App.cop(c.nov))}</span><span>Combustible ${esH(App.cop(c.comb))}</span></span></div>`; }).join('')}</div></details>`).join('') : '<p class="meta">En este período no hay combustible ni novedades.</p>';
      h += `<div class="section-label">Mantenimientos de los carros ${esH(per.sufijo)} (no son del conductor): ${esH(App.cop(tot.mtt))}</div>`;
      h += conMtt.length ? `<div class="list">${conMtt.map(x => `<button type="button" class="card" data-accion="ver" data-id="${esH(x.v.id)}"><span class="card-head"><span class="card-title"><span class="placa">${esH(x.v.placa)}</span> ${esH(x.v.marca)} ${esH(x.v.modelo)}</span><b class="valor">${esH(App.cop(x.c.mtt))}</b></span><span class="facts"><span>Mantenimientos del carro</span></span></button>`).join('')}</div>` : '<p class="meta">En este período no hubo mantenimientos con costo.</p>';
      h += `<p class="meta">Los conductores (${esH(App.cop(gc.reduce((t, e) => t + e.total, 0)))}) más los mantenimientos (${esH(App.cop(tot.mtt))}) suman el costo total (${esH(App.cop(tot.total))}).</p>`;
    }
    h += `<div class="section-label">Carros para las próximas reuniones (${proximos.length})</div>` + (proximos.length ? `<div class="list">${proximos.map(n => `<div class="card"><b><span class="placa">${esH(n.placa)}</span> → ${esH(n.comunidad)}</b><span class="meta">${esH(App.fechaCorta(n.fechaReunion))} · ${esH(n.conductor)}</span></div>`).join('')}</div>` : '<p class="meta">Ninguna reunión tiene carro asignado todavía.</p>');
    return h;
  }

  /* --- Consultar (filtros, fechas, totales calculados e historia de un carro) --- */
  function htmlConsultar() {
    if (!window.Consultar) return '';
    const App = A(), cop = App.cop;
    const todasSedes = veTodasSedes(), miSede = sedeDe(persona());
    const vsAll = D().vehiculos.filter(v => todasSedes || sedeDe(v) === miSede);
    const idsAll = new Set(vsAll.map(v => v.id));
    const normV = v => String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const normPlaca = v => String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, '');

    const construirRegistros = () => {
      const out = [];
      // 1. Salidas (con km recorridos)
      viajesHechos().filter(x => idsAll.has(x.v.id)).forEach(x => {
        const dest = x.reunion || (x.salida.reservaId ? ((resPorId(x.salida.reservaId) || {}).destino || '') : '');
        out.push({
          _tipo: 'salidas', fecha: x.salida.fecha, sede: sedeDe(x.v), vehiculoId: x.v.id, placa: x.v.placa,
          conductor: x.salida.conductor || '', km: x.km, kmReg: num(x.salida.km), galones: 0, valor: 0,
          titulo: `${x.v.placa} · Salida${dest ? ' · ' + dest : ''}`,
          sub: `Salió ${km(x.salida.km)}${x.llegada ? ` → llegó ${km(x.llegada.km)}` : ' (sin llegada todavía)'}`,
          estado: x.problemas ? 'Con problemas' : (x.llegada ? 'Llegó' : 'En ruta'),
          estadoClase: x.problemas ? 's-peligro' : (x.llegada ? 's-disco' : 's-listo'),
          tono: x.problemas ? 'peligro' : (x.llegada ? 'disco' : 'listo'),
          v: x.v, raw: x
        });
      });
      // 2. Tanqueos
      D().tanqueos.filter(t => idsAll.has(t.vehiculoId)).forEach(t => {
        const v = vehPorId(t.vehiculoId);
        const cond = (v && v.conductor) || t.por || '';
        out.push({
          _tipo: 'tanqueos', fecha: t.fecha, sede: sedeDe(v || t), vehiculoId: t.vehiculoId, placa: (v && v.placa) || t.placa || '',
          conductor: t.por || cond, km: 0, kmReg: num(t.km), galones: num(t.galones), valor: Math.round(num(t.valor)),
          titulo: `${(v && v.placa) || t.placa || ''} · Tanqueo (${nGal(t.galones)} gal)`,
          sub: `${km(t.km)}${t.lleno === false ? ' · tanque parcial' : ' · tanque lleno'}`,
          estado: t.lleno === false ? 'Parcial' : 'Lleno', estadoClase: 's-disco', tono: 'disco',
          v, raw: t
        });
      });
      // 3. Novedades de carros visibles
      D().novedades.filter(n => idsAll.has(n.vehiculoId)).forEach(n => {
        const v = vehPorId(n.vehiculoId);
        out.push({
          _tipo: 'novedades', fecha: n.fecha, sede: sedeDe(v || n), vehiculoId: n.vehiculoId, placa: (v && v.placa) || n.placa || '',
          conductor: n.reporta || (v && v.conductor) || '', estadoNov: n.revisada ? 'revisada' : 'abierta',
          km: 0, kmReg: num(n.km), galones: 0, valor: Math.round(num(n.costo)),
          titulo: `${(v && v.placa) || n.placa || ''} · ${TIPO_NOV[n.tipo] || n.tipo}`,
          sub: [n.descripcion, n.km ? km(n.km) : ''].filter(Boolean).join(' · '),
          estado: n.revisada ? 'Revisada' : 'Abierta', estadoClase: n.revisada ? 's-disco' : 's-org', tono: n.revisada ? 'disco' : 'org',
          v, raw: n
        });
      });
      // 4. Mantenimientos del plan hechos (misma regla que costosDe)
      vsAll.forEach(v => {
        mttosDe(v).forEach(m => {
          const hs = Array.isArray(m.hechos) ? m.hechos.filter(h => h && typeof h === 'object')
            : (num(m.ultimoCosto) > 0 && m.ultimaFecha ? [{ fecha: m.ultimaFecha, costo: m.ultimoCosto, km: m.ultimoKm }] : []);
          hs.forEach(h => {
            if (!h.fecha) return;
            out.push({
              _tipo: 'mantenimientos', fecha: h.fecha, sede: sedeDe(v), vehiculoId: v.id, placa: v.placa,
              conductor: h.por || v.conductor || '', km: 0, kmReg: num(h.km || m.ultimoKm), galones: 0, valor: Math.round(num(h.costo)),
              titulo: `${v.placa} · ${m.tarea || 'Mantenimiento'}`,
              sub: [h.km ? km(h.km) : '', h.nota].filter(Boolean).join(' · '),
              estado: 'Mantenimiento', estadoClase: 's-listo', tono: 'listo',
              v, raw: { v, m, h }
            });
          });
        });
      });
      // 5. Reservas
      reservas().filter(r => todasSedes || sedeDe(r) === miSede).forEach(r => {
        const v = r.vehiculoId ? vehPorId(r.vehiculoId) : null;
        const st = RES_EST[r.estado] || [r.estado, 'none', 'pend'];
        out.push({
          _tipo: 'reservas', fecha: r.fecha, sede: sedeDe(r), vehiculoId: r.vehiculoId || '', placa: (v && v.placa) || r.placa || '',
          conductor: r.conductor || r.por || '', km: 0, kmReg: 0, galones: 0, valor: 0,
          titulo: `${(v && v.placa) || r.placa || 'Sin carro aún'} · Reserva: ${r.destino || ''}`,
          sub: [`${r.hora || ''}`, r.por ? `Pidió ${r.por}` : '', r.motivo].filter(Boolean).join(' · '),
          estado: st[0], estadoClase: st[1], tono: st[2],
          v, raw: r
        });
      });
      return out;
    };

    const listaOrd = arr => Array.from(new Set(arr.filter(Boolean))).sort((a, b) => String(a).localeCompare(String(b), 'es'));

    return window.Consultar.render({
      clave: 'vehiculos',
      titulo: 'Consultar vehículos',
      cuadre: st => {
        if (!window.Cuadre) return null;
        const sd = !todasSedes ? miSede : (st && st.valores && SEDES.includes(st.valores.sede) ? st.valores.sede : '');
        const res = window.Cuadre.revisarVehiculos({ vehiculos: D().vehiculos, entregas: D().entregas, tanqueos: D().tanqueos, novedades: D().novedades }, { sede: sd });
        return {
          res,
          alcance: sd ? `Sede ${sd}` : 'Todas las sedes',
          abrirProblema: p => {
            if (!p || !p.abrir) return;
            if (p.abrir.tipo === 'carro') {
              const v = vehPorId(p.abrir.id);
              if (v) ver(v);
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
            { k: 'salidas', t: 'Salidas' },
            { k: 'tanqueos', t: 'Tanqueos' },
            { k: 'novedades', t: 'Novedades' },
            { k: 'mantenimientos', t: 'Mantenimientos' },
            { k: 'reservas', t: 'Reservas' }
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
          k: 'carro', t: 'Carro (placa)', tipo: 'buscar', placeholder: 'Placa, marca o modelo',
          opciones: st => vsAll
            .filter(v => !st.valores.sede || sedeDe(v) === st.valores.sede)
            .slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa)))
            .map(v => ({ k: v.id, t: v.placa, grupo: sedeDe(v), sub: `${v.marca} ${v.modelo} · ${sedeDe(v)} · ${(EST[v.estado] || [v.estado || ''])[0]}${v.conductor ? ' · ' + v.conductor : ''}`, texto: `${v.placa} ${v.marca} ${v.modelo} ${v.conductor || ''} ${(EST[v.estado] || [''])[0]}` })),
          coincide: (r, val, st) => {
            const selId = st.selId && st.selId.carro;
            if (selId) return r.vehiculoId === selId;
            const np = normPlaca(val), q = normV(val);
            const v = r.v;
            return (np && normPlaca(r.placa).includes(np)) || (v && normV(`${v.placa} ${v.marca} ${v.modelo}`).includes(q));
          }
        },
        {
          k: 'conductor', t: 'Conductor', tipo: 'lista', todoTxt: 'Todos los conductores',
          opciones: st => {
            const sed = st.valores.sede || (todasSedes ? '' : miSede);
            return listaOrd(listaConductores(sed).concat(vsAll.filter(v => !sed || sedeDe(v) === sed).map(v => v.conductor),
              D().entregas.filter(e => !sed || sedeDe(e) === sed).map(e => e.conductor)));
          },
          coincide: (r, val) => normV(r.conductor) === normV(val)
        },
        {
          k: 'estadoNov', t: 'Estado de la novedad', tipo: 'chips', defecto: 'todo',
          visible: st => !st.valores.tipo || st.valores.tipo === 'todo' || st.valores.tipo === 'novedades',
          opciones: [
            { k: 'todo', t: 'Todas' },
            { k: 'abierta', t: 'Abierta' },
            { k: 'revisada', t: 'Revisada' }
          ],
          coincide: (r, val) => r._tipo === 'novedades' && r.estadoNov === val
        }
      ],
      totales: lista => {
        const sals = lista.filter(r => r._tipo === 'salidas');
        const tans = lista.filter(r => r._tipo === 'tanqueos');
        const novs = lista.filter(r => r._tipo === 'novedades');
        const mtts = lista.filter(r => r._tipo === 'mantenimientos');
        const kmTot = sals.reduce((s, r) => s + num(r.km), 0);
        const galTot = tans.reduce((s, r) => s + num(r.galones), 0);
        const valTan = tans.reduce((s, r) => s + Math.round(num(r.valor)), 0);
        const valNov = novs.reduce((s, r) => s + Math.round(num(r.valor)), 0);
        const valMtt = mtts.reduce((s, r) => s + Math.round(num(r.valor)), 0);
        const costoTotal = valTan + valNov + valMtt;
        const costoRegs = tans.concat(novs, mtts);
        return [
          { t: 'Salidas', cantidad: sals.length, unidad: ['salida', 'salidas'], valor: km(kmTot), nota: 'Kilómetros recorridos', registros: sals },
          { t: 'Tanqueos', cantidad: tans.length, unidad: ['tanqueo', 'tanqueos'], valor: cop(valTan), nota: `${nGal(galTot)} galones`, registros: tans },
          { t: 'Novedades', cantidad: novs.length, unidad: ['novedad', 'novedades'], valor: cop(valNov), registros: novs },
          { t: 'Mantenimientos', cantidad: mtts.length, unidad: ['mantenimiento', 'mantenimientos'], valor: cop(valMtt), registros: mtts },
          { t: 'Costo total', cantidad: costoRegs.length, unidad: ['registro', 'registros'], valor: cop(costoTotal), nota: 'Combustible + novedades + mantenimientos', registros: costoRegs }
        ];
      },
      fila: r => {
        const TIPO_ET = { salidas: 'Salida', tanqueos: 'Tanqueo', novedades: 'Novedad', mantenimientos: 'Mantenimiento', reservas: 'Reserva' };
        const valTxt = r._tipo === 'salidas' ? (r.km > 0 ? km(r.km) : 'En ruta') : (r.valor > 0 ? cop(r.valor) : '');
        return {
          titulo: r.titulo,
          sub: r.sub,
          quien: r.conductor || '',
          fecha: App.fechaHora(r.fecha),
          valor: valTxt,
          estado: r.estado, estadoClase: r.estadoClase, tono: r.tono,
          sede: 'Sede ' + r.sede,
          sinAbrir: !r.v,
          abrir: x => { if (x.v) ver(x.v); },
          datos: {
            fecha: fechaExcel(r.fecha), tipo: TIPO_ET[r._tipo] || r._tipo, sede: r.sede,
            placa: r.placa, conductor: r.conductor || '', detalle: r.sub || r.titulo,
            km: r._tipo === 'salidas' ? num(r.km) : num(r.kmReg), galones: num(r.galones),
            valor: Math.round(num(r.valor)), estado: r.estado
          }
        };
      },
      elementoUnico: st => {
        if (st.selId && st.selId.carro) {
          const v = vehPorId(st.selId.carro);
          return v && idsAll.has(v.id) ? { id: v.id, nombre: v.placa } : null;
        }
        const q = String(st.valores.carro || '').trim();
        if (!q) return null;
        const np = normPlaca(q), nq = normV(q);
        const base = vsAll.filter(v => !st.valores.sede || sedeDe(v) === st.valores.sede);
        const exactos = base.filter(v => np && normPlaca(v.placa) === np);
        if (exactos.length === 1) return { id: exactos[0].id, nombre: exactos[0].placa };
        const parciales = base.filter(v => (np && normPlaca(v.placa).includes(np)) || normV(`${v.placa} ${v.marca} ${v.modelo}`).includes(nq));
        return parciales.length === 1 ? { id: parciales[0].id, nombre: parciales[0].placa } : null;
      },
      historiaDe: (id, { rango, sinLimite }) => {
        const v = vehPorId(id); if (!v || !idsAll.has(v.id)) return null;
        const pasos = pasosDe(v).slice();
        // Asegurar que mantenimientos registrados en el plan también aparezcan con su km y costo aunque no estén en historial
        mttosDe(v).forEach(m => {
          const hs = Array.isArray(m.hechos) ? m.hechos.filter(h => h && typeof h === 'object') : [];
          hs.forEach(h => {
            if (!h.fecha) return;
            const dH = diaCol(h.fecha);
            const ya = pasos.some(p => p.tipos && p.tipos.includes('mtto') && diaCol(p.fecha) === dH && normV(p.titulo).includes(normV(m.tarea || '')));
            if (!ya) {
              pasos.push({
                fecha: h.fecha, titulo: `Mantenimiento: ${m.tarea || 'Plan'}`, quien: h.por || '',
                detalle: [h.km ? km(h.km) : '', num(h.costo) > 0 ? cop(h.costo) : '', h.nota].filter(Boolean).join(' · ')
              });
            }
          });
        });
        pasos.sort((a, b) => msFecha(a.fecha) - msFecha(b.fecha));
        const vis = sinLimite ? pasos : pasos.filter(p => enRango(p.fecha, rango.desde, rango.hasta));
        return {
          titulo: `Historia del ${v.placa}`,
          sub: `${v.marca} ${v.modelo} ${v.anio} · Sede ${sedeDe(v)}`,
          saldoLbl: 'Estado actual',
          saldoTxt: `${km(v.km)} · ${v.conductor || 'Sin conductor'} · ${(EST[v.estado] || [v.estado])[0]}`,
          pasos: vis.map(p => ({
            titulo: p.titulo,
            fecha: App.fechaHora(p.fecha),
            quien: p.quien || '',
            detalle: p.detalle || ''
          }))
        };
      },
      excel: {
        archivo: 'Consultar Vehículos',
        columnas: [
          { t: 'Fecha', k: 'fecha' }, { t: 'Tipo', k: 'tipo' }, { t: 'Sede', k: 'sede' },
          { t: 'Placa', k: 'placa' }, { t: 'Conductor', k: 'conductor' }, { t: 'Detalle', k: 'detalle', ancho: 32 },
          { t: 'Km', k: 'km', tipo: 'numero', sinTotal: true }, { t: 'Galones', k: 'galones', tipo: 'numero' },
          { t: 'Valor', k: 'valor', tipo: 'dinero' }, { t: 'Estado', k: 'estado' }
        ]
      }
    });
  }

  /* --- Reportes (Gerente, Consulta, Jefe y Transporte) --- */
  const PERIODOS = [['mes', 'Este mes'], ['3m', 'Últimos 3 meses'], ['todo', 'Todo']];
  function desde() {
    const hoy = A().hoyISO();
    if (periodo === 'mes') return hoy.slice(0, 8) + '01';
    if (periodo === '3m') {
      const [y, m, d] = hoy.split('-').map(Number);
      const base = new Date(y, m - 4, 1);
      const ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
      return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
    }
    return '';
  }
  /** Hasta cuándo llega el periodo: el último día del mes («Este mes»), hoy (3 meses) o sin tope («Todo»). */
  function hasta() { const hoy = A().hoyISO(); return periodo === 'mes' ? finDeMes(hoy.slice(0, 7)) : periodo === '3m' ? hoy : ''; }
  const enPeriodo = f => enRango(f, desde(), hasta());
  /** Cada viaje: una salida con su llegada (si ya llegó), con los km recorridos y las horas fuera. */
  function viajesHechos() {
    const out = [];
    D().vehiculos.forEach(v => {
      const es = D().entregas.filter(e => e.vehiculoId === v.id).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
      es.forEach((e, k) => {
        if (e.tipo !== 'salida') return;
        const sig = es.slice(k + 1).find(x => x.tipo === 'llegada' || x.tipo === 'salida');
        const lleg = sig && sig.tipo === 'llegada' ? sig : null;
        const r = reunionPorId(e.reunionId || (lleg && lleg.reunionId));
        out.push({ v, salida: e, llegada: lleg, km: lleg ? Math.max(0, num(lleg.km) - num(e.km)) : 0,
          horas: lleg ? Math.max(0, Math.round((new Date(lleg.fecha) - new Date(e.fecha)) / 360000) / 10) : 0,
          problemas: [e, lleg].filter(Boolean).some(x => !Object.values(x.revision || {}).every(Boolean)), reunion: r ? r.comunidad : '' });
      });
    });
    return out.sort((a, b) => String(b.salida.fecha).localeCompare(String(a.salida.fecha)));
  }
  function datosReporte() {
    const listaV = vehsVis();
    const vs = viajesHechos().filter(x => pasaSede(x.v) && enPeriodo(x.salida.fecha)), ns = novsVis().filter(n => enPeriodo(n.fecha));
    const porCarro = listaV.slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa))).map(v => {
      const mv = vs.filter(x => x.v.id === v.id), mn = ns.filter(n => n.vehiculoId === v.id);
      const c = costosDe(v, desde(), hasta()), rd = rendimiento(tramosVeh(v.id).filter(x => enPeriodo(x.t.fecha)));
      return { v, salidas: mv.length, km: mv.reduce((s, x) => s + x.km, 0), problemas: mv.filter(x => x.problemas).length, novedades: mn.length, costo: c.nov, sinRevisar: mn.filter(n => !n.revisada).length,
        mtt: c.mtt, comb: c.comb, total: c.nov + c.mtt + c.comb, kmGal: rd.kmGal, costoKm: rd.costoKm };
    });
    // Por conductor: se agrupa por su correo (en los registros viejos, por el nombre) y se muestra el nombre.
    const mapa = mapaNombres(), nom = nombrePorClave(), claves = new Map();
    const reg = (correo, nombre) => { const k = claveConductor(correo, nombre, mapa); if (k && !claves.has(k)) claves.set(k, nom.get(k) || String(nombre || '').trim() || k); return k; };
    const kSalida = x => reg(x.salida.conductorCorreo, x.salida.conductor), kNov = n => (n.reportaRol === 'conductor' ? reg(n.conductorCorreo, n.reporta) : '');
    vs.forEach(kSalida); ns.forEach(kNov);
    const porConductor = Array.from(claves.keys()).map(k => {
      const mv = vs.filter(x => kSalida(x) === k);
      return { k, c: claves.get(k), salidas: mv.length, km: mv.reduce((t, x) => t + x.km, 0), problemas: mv.filter(x => x.problemas).length, novedades: ns.filter(n => kNov(n) === k).length };
    }).sort((a, b) => a.c.localeCompare(b.c, 'es'));
    const ts = tansVis().filter(t => enPeriodo(t.fecha)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    return { vs, ns, ts, porCarro, porConductor, sinCarro: ns.filter(n => !vehPorId(n.vehiculoId)) };
  }
  function htmlReportes() {
    const App = A(), r = datosReporte(), kmTotal = r.vs.reduce((s, x) => s + x.km, 0), costo = r.porCarro.reduce((t, x) => t + x.costo, 0);   // el costo sale de la misma lista de carros que el total; lo «sin carro» va aparte
    let h = window.UI.selectDesp({ etiqueta: 'Período', id: 'vehRepPerSel', aria: 'Período', ops: PERIODOS.map(([k, t]) => ({ k, t })), actual: periodo, attrs: 'data-periodo-sel' });
    h += `<div class="resumen-grid">
      <div class="card"><span class="meta">Salidas</span><span class="rm-n">${r.vs.length}</span><span class="meta">${r.vs.filter(x => !x.llegada).length} sin llegada todavía</span></div>
      <div class="card"><span class="meta">Kilómetros recorridos</span><span class="rm-n">${esH(kmTotal.toLocaleString('es-CO'))}</span><span class="meta">${r.vs.filter(x => x.problemas).length} salidas con problemas en la revisión</span></div>
      <div class="card"><span class="meta">Novedades</span><span class="rm-n">${r.ns.length}</span><span class="meta">${esH(App.cop(costo))} en costos de carros · ${r.ns.filter(n => !n.revisada).length} sin revisar${r.sinCarro.length ? ` · ${r.sinCarro.length} sin carro (${esH(App.cop(r.sinCarro.reduce((t, n) => t + num(n.costo), 0)))}), aparte` : ''}</span></div>
      <div class="card"><span class="meta">Costo total de los carros</span><span class="rm-n">${esH(App.cop(r.porCarro.reduce((t, x) => t + x.total, 0)))}</span><span class="meta">Novedades ${esH(App.cop(costo))} · mantenimientos ${esH(App.cop(r.porCarro.reduce((t, x) => t + x.mtt, 0)))} · combustible ${esH(App.cop(r.porCarro.reduce((t, x) => t + x.comb, 0)))}</span></div>
    </div>`;
    h += `<div class="barra-botones">${boton('excelveh', 'Descargar Excel', 'excel', '', 'small')}${btnInforme()}</div>`;
    if (agrupar !== 'conductor') h += `<div class="section-label">Por carro</div><div class="list">${r.porCarro.map(x => `<button type="button" class="card" data-accion="ver" data-id="${esH(x.v.id)}">
      <span class="card-head"><span class="card-title"><span class="placa">${esH(x.v.placa)}</span> ${esH(x.v.marca)} ${esH(x.v.modelo)}</span>${App.pill((EST[x.v.estado] || ['Sin estado'])[0], (EST[x.v.estado] || ['', 'none'])[1])}</span>
      <span class="facts"><span>${x.salidas} ${x.salidas === 1 ? 'salida' : 'salidas'}</span><span>${esH(km(x.km))} recorridos</span><span>${x.novedades} ${x.novedades === 1 ? 'novedad' : 'novedades'}${x.costo ? ' · ' + esH(App.cop(x.costo)) : ''}</span></span>
      <span class="facts"><span>Combustible ${esH(App.cop(x.comb))}</span><span>${x.kmGal ? esH(nKmGal(x.kmGal)) + ' km por galón' : 'sin rendimiento todavía'}</span><span><b>Total ${esH(App.cop(x.total))}</b></span></span>
      <span class="docs">${docPill('SOAT', x.v.soat)}${docPill('Técnico-mecánica', x.v.tecno)}${x.problemas ? App.pill(`${x.problemas} con problemas en la revisión`, 's-peligro', 'aviso') : ''}${x.sinRevisar ? App.pill(`${x.sinRevisar} sin revisar`, 's-org', 'aviso') : ''}</span>
    </button>`).join('')}</div>`;
    if (agrupar !== 'carro') h += `<div class="section-label">Por conductor</div>` + (r.porConductor.length ? `<div class="list">${r.porConductor.map(x => `<div class="card"><span class="card-head"><span class="card-title">${esH(x.c)}</span>${x.problemas ? App.pill(`${x.problemas} con problemas`, 's-peligro', 'aviso') : ''}</span>
      <span class="facts"><span>${x.salidas} ${x.salidas === 1 ? 'salida' : 'salidas'}</span><span>${esH(km(x.km))} recorridos</span><span>${x.novedades} ${x.novedades === 1 ? 'novedad reportada' : 'novedades reportadas'}</span></span></div>`).join('')}</div>` : '<p class="meta">Sin salidas en este periodo.</p>');
    h += `<div class="section-label">Salidas y llegadas (${r.vs.length})</div>` + (r.vs.length ? `<ul class="necesidades-l">${r.vs.slice(0, 40).map(x => `<li><span class="nf-cab"><span class="nf-t"><b><span class="placa">${esH(x.v.placa)}</span> ${esH(x.salida.conductor)}${x.reunion ? ' → ' + esH(x.reunion) : ''}</b>
      <span class="meta">Salió ${esH(App.hace(x.salida.fecha))} (${esH(km(x.salida.km))}, combustible ${esH(x.salida.combustible)})${x.llegada ? ` · llegó con ${esH(km(x.llegada.km))}, combustible ${esH(x.llegada.combustible)} · ${esH(km(x.km))} en ${esH(String(x.horas).replace('.', ','))} h` : ' · todavía no llega'}</span>
      ${[x.salida.observaciones, x.llegada && x.llegada.observaciones].filter(Boolean).map(o => `<span class="meta">${esH(o)}</span>`).join('')}
      <span class="docs">${x.problemas ? App.pill('Revisión con problemas', 's-peligro', 'aviso') : App.pill('Revisión bien', 's-disco', 'check')}</span></span></span></li>`).join('')}</ul>` : '<p class="meta">Sin salidas en este periodo.</p>');
    return h;
  }
  async function excelVehiculos(b) {
    if (b) b.disabled = true;
    try {
      const f = window.UI.fechaLocal, r = datosReporte(), hojas = [], gen = `Generado el ${A().hoyISO()}.`;
      const TIT = { Carros: ['Carros', 'Estado, kilometraje y salidas de cada carro.'], 'Salidas y llegadas': ['Salidas y llegadas', 'Cada salida con su llegada, kilómetros y revisión.'],
        Novedades: ['Novedades', 'Lo que reportaron los conductores, con su costo y si ya se revisó.'], 'Por conductor': ['Por conductor', 'Resumen de cada conductor.'],
        Tanqueos: ['Tanqueos', 'Cada vez que un carro echó combustible, con lo que rindió entre un tanque lleno y el siguiente.'],
        Reservas: ['Reservas de carros', 'Los carros pedidos para viajes que no son reuniones: quién los pidió, para dónde, el carro, el conductor y cómo terminó.'] };
      const hoja = (nombre, filas) => hojas.push(window.Excel.deObjetos(nombre, TIT[nombre][0], `${TIT[nombre][1]} ${gen}`, filas));
      hoja('Carros', r.porCarro.map(x => ({ Placa: x.v.placa, Sede: sedeDe(x.v), Carro: `${x.v.marca} ${x.v.modelo} ${x.v.anio}`, Estado: (EST[x.v.estado] || [x.v.estado])[0], Conductor: x.v.conductor, Kilometraje: num(x.v.km), Salidas: x.salidas, 'Km recorridos': x.km, 'Con problemas': x.problemas, Novedades: x.novedades, 'Costo novedades': x.costo, 'Costo mantenimientos': x.mtt, 'Costo combustible': x.comb, 'Costo total': x.total, 'Km por galón': x.kmGal ? Math.round(x.kmGal * 10) / 10 : '', 'Costo combustible por km': x.costoKm ? Math.round(x.costoKm) : '', 'SOAT vence': x.v.soat, 'Técnico-mecánica vence': x.v.tecno })));
      hoja('Salidas y llegadas', r.vs.map(x => ({ Placa: x.v.placa, Sede: sedeDe(x.v), Conductor: x.salida.conductor, Reunión: x.reunion, 'Destino de la reserva': x.salida.reservaId ? ((resPorId(x.salida.reservaId) || {}).destino || '') : '', Salió: f(x.salida.fecha, true), 'Km salida': num(x.salida.km), 'Combustible salida': x.salida.combustible, Entregó: x.salida.con, Llegó: x.llegada ? f(x.llegada.fecha, true) : 'Todavía no', 'Km llegada': x.llegada ? num(x.llegada.km) : '', 'Combustible llegada': x.llegada ? x.llegada.combustible : '', Recibió: x.llegada ? x.llegada.con : '', 'Km recorridos': x.km, Horas: x.horas, Revisión: x.problemas ? 'Con problemas' : 'Bien', 'Críticos (salida)': textoRevision(x.salida.revision).criticos, 'Otros (salida)': textoRevision(x.salida.revision).otros, 'Críticos (llegada)': x.llegada ? textoRevision(x.llegada.revision).criticos : '', 'Otros (llegada)': x.llegada ? textoRevision(x.llegada.revision).otros : '', Observaciones: [x.salida.observaciones, x.llegada && x.llegada.observaciones].filter(Boolean).join(' · ') })));
      hoja('Novedades', r.ns.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map(n => ({ Fecha: f(n.fecha, true), Placa: n.placa, Sede: sedeDe(n), Tipo: TIPO_NOV[n.tipo] || n.tipo, Qué: n.descripcion, Km: num(n.km), Reportó: n.reporta, Costo: num(n.costo), Revisada: n.revisada ? 'Sí' : 'No', 'Revisó': n.revisadaPor, Nota: n.nota })));
      const tramos = new Map(); vehsVis().forEach(v => tramosVeh(v.id).forEach(x => tramos.set(x.t.id, x)));
      hoja('Tanqueos', r.ts.map(t => { const x = tramos.get(t.id); return { Fecha: f(t.fecha, true), Placa: t.placa, Sede: sedeDe(t), Km: num(t.km), Galones: num(t.galones), Valor: num(t.valor), 'Tanque lleno': t.lleno === false ? 'No' : 'Sí',
        'Km por galón': x ? Math.round(x.kmGal * 10) / 10 : '', 'Costo combustible por km': x ? Math.round(x.costoKm) : '', 'Consumo raro': x ? (x.raro ? 'Sí' : 'No') : '', Registró: t.por }; }));
      hoja('Reservas', resVis().filter(x => enPeriodo(x.fecha)).slice().sort((a, b) => porFecha(b, a)).map(x => ({ Fecha: x.fecha, Hora: x.hora, Sede: sedeDe(x), Destino: x.destino, Motivo: x.motivo, Pidió: x.por, Estado: ({ pedida: 'Por aprobar', aprobada: 'Aprobada', rechazada: 'Rechazada', cancelada: 'Cancelada' })[x.estado] || x.estado, Placa: x.placa || '', Conductor: x.conductor || '', 'Decidió': x.decidePor || '', 'Motivo del rechazo': x.motivoRechazo || '', Salió: salioRes(x) ? 'Sí' : 'No', Llegó: llegoRes(x) ? 'Sí' : 'No' })));
      hoja('Por conductor', r.porConductor.map(x => ({ Conductor: x.c, Salidas: x.salidas, 'Km recorridos': x.km, 'Con problemas': x.problemas, 'Novedades reportadas': x.novedades })));
      await window.Excel.descargar({ archivo: `Vehiculos ${A().hoyISO()}`, hojas });
      A().toast('Listo: Excel descargado');
    } catch (e) { A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.'); }
    finally { if (b) b.disabled = false; }
  }

  /* ---------- hoja de acción ---------- */
  const campoTxt = (id, lbl, v, ph, max, tipo) => `<div class="field"><label for="${id}">${lbl}</label><input id="${id}" type="${tipo || 'text'}" maxlength="${max || 120}" autocomplete="off" value="${esH(v == null ? '' : v)}" placeholder="${esH(ph || '')}"></div>`;
  const campoNum = (id, lbl, v, min, max) => `<div class="field"><label for="${id}">${lbl}</label><input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${esH(v)}"></div>`;
  const campoSel = (id, lbl, ops, v) => `<div class="field"><label for="${id}">${lbl}</label><select id="${id}">${ops.map(([val, t]) => `<option value="${esH(val)}"${val === v ? ' selected' : ''}>${esH(t)}</option>`).join('')}</select></div>`;
  const marca = (id, lbl, ok) => `<label class="marca-fila"><input type="checkbox" id="${id}"${ok ? ' checked' : ''}><span>${esH(lbl)}</span></label>`;
  // Cada punto de la revisión se marca «Bien» o «Mal» (dos botones). Empiezan sin marcar para que nadie pase de largo sin mirar.
  const filaRev = ([k, t]) => `<div class="rev-fila"><span class="rev-t" id="vrt_${k}">${esH(t)}</span><div class="seg" role="radiogroup" aria-labelledby="vrt_${k}"><label><input type="radio" name="vr_${k}" value="bien"><span>Bien</span></label><label><input type="radio" name="vr_${k}" value="mal"><span>Mal</span></label></div></div>`;
  const revisionMarcada = () => { const r = {}; REVISION.forEach(([k]) => { const x = document.querySelector(`#veCampos input[name="vr_${k}"]:checked`); if (x) r[k] = x.value === 'bien'; }); return r; };
  /** En una salida, si un punto crítico está mal: aviso «no debe salir» y el botón pasa a «Reportar y no salir». */
  /** «Faltan N de 15 puntos»: cuántos puntos de la revisión faltan por marcar, con un botón que lleva al primero. */
  function pintarFalta() {
    const c = $('vsFalta'); if (!c) return;
    const hechos = revisionMarcada(), faltan = REVISION.filter(([k]) => !(k in hechos));
    const opc = accion && !accion.esSalida ? ' (al llegar son opcionales)' : '';
    c.innerHTML = faltan.length ? `<div class="aviso"><span><b>Faltan ${faltan.length} de ${REVISION.length} puntos</b> por marcar en la revisión${opc}.</span> ${boton('irpunto', 'Ir al primero', 'flecha', '', 'small')}</div>` : `<p class="meta">Los ${REVISION.length} puntos de la revisión están marcados.</p>`;
    window.llenarIconos(c);
  }
  function alCambiarRevision() {
    if (!accion || accion.esSalida === undefined) return;
    if (!accion.esSalida) { pintarFalta(); return; }   // al llegar solo cuenta cuántos puntos van marcados (no hay aviso de «no debe salir»)
    const mal = REV_CRITICOS.filter(([k]) => revisionMarcada()[k] === false).map(([, t]) => t.toLowerCase());
    const al = $('vsAlerta'), pri = $('vePrimario');
    if ($('vsFotoProbBox')) $('vsFotoProbBox').hidden = !mal.length;
    pintarFalta();
    if (al) al.innerHTML = mal.length ? `<div class="aviso peligro" role="alert"><span><b>Este carro no debe salir:</b> ${esH(mal.join(', '))} ${mal.length === 1 ? 'está mal' : 'están mal'}. Cuenta qué falla en observaciones y toma una foto del problema: se le avisa a Transporte y la Jefe.</span></div>` : '';
    pri.innerHTML = mal.length ? window.ico('aviso') + 'Reportar y no salir' : (accion.icono ? window.ico(accion.icono) : '') + esH(accion.primario);
  }
  // Cada foto se toma con la cámara de la app (sello de fecha, hora y GPS). El campo de archivo queda oculto: solo es el respaldo si la cámara no abre.
  const campoFoto = (id, lbl) => `<div class="field foto-campo"><span class="lbl">${esH(lbl)}</span><button type="button" class="btn foto-btn" data-tomar="${id}"><span data-ico="camara"></span><span id="${id}Txt">Tomar foto</span></button><input id="${id}" class="archivo-oculto" type="file" accept="image/*" capture="environment" data-foto="${id}" tabindex="-1" aria-hidden="true"><img id="${id}Ver" class="nov-foto" alt="${esH(lbl)}" hidden></div>`;
  const valor = id => ($(id) ? $(id).value.trim() : '');
  const entero = id => { const v = valor(id); return /^\d+$/.test(v) ? Number(v) : NaN; };
  /** Pesos escritos por una persona: vacío = 0; acepta «150000», «150.000» o «$ 150.000»; cualquier otra cosa da NaN (no se guarda en silencio como $ 0). */
  const pesos = id => {
    const el = $(id); if (!el) return 0;
    const v = el.value.trim().replace(/^\$\s*/, '');
    if (v === '') return el.validity && el.validity.badInput ? NaN : 0;
    if (/^\d+$/.test(v)) return Number(v);
    if (/^\d{1,3}(\.\d{3})+$/.test(v)) return Number(v.replace(/\./g, ''));
    return NaN;
  };
  // Decimal con coma o punto y hasta 2 decimales (los galones: 12,5).
  const decimal = id => { const v = valor(id).replace(',', '.'); return /^\d{1,3}(\.\d{1,2})?$/.test(v) ? Number(v) : NaN; };
  function fallar(msg, id) { const e = $('veErr'); e.textContent = msg; e.hidden = false; window.UI.marcarInvalido(id ? $(id) : null, 'veErr'); if (id && $(id)) $(id).focus(); return false; }
  function abrir(o) {
    accion = o;
    $('veT').textContent = o.titulo; $('veSub').textContent = o.sub || '';
    $('veCampos').innerHTML = o.campos || '';
    window.llenarIconos($('veCampos'));
    const pri = $('vePrimario'); pri.hidden = !o.primario; pri.disabled = false;
    pri.innerHTML = o.primario ? (o.icono ? window.ico(o.icono) : '') + esH(o.primario) : '';
    $('veCerrar').textContent = o.primario ? 'Cancelar' : 'Cerrar';
    $('veErr').hidden = true;
    A().abrirHoja('shVeh');
    A().vigilar('shVeh', () => $('veForm'), () => JSON.stringify([fotoNov.length, fotoTan.length, Object.entries(fotos).map(([k, f]) => [k, f.length])]));
    const sh = $('shVeh').querySelector('.sheet'); if (sh) sh.scrollTop = 0;
  }
  function aviso(para, titulo, txt, sede) {
    if (!para || para === miRol()) return null;
    const s = SEDES.includes(sede) ? sede : '';
    pushPendientes.push(s ? { para, titulo, texto: txt, sede: s } : { para, titulo, texto: txt });
    const doc = { para, titulo, texto: txt, en: ahora(), modulo: 'vehiculos', leido: {}, deUid: window.nube.uid() };
    if (s) doc.sede = s;
    return ['set', 'avisos', window.nube.idNuevo('av'), doc];
  }
  const historial = v => (Array.isArray(v.historial) ? v.historial : []).filter(x => x && typeof x === 'object');
  const paso = (v, texto) => historial(v).concat([{ fecha: ahora(), texto, por: persona().nombre }]);
  async function guardar() {
    if (guardando || !accion || !accion.ops) return;
    $('veErr').hidden = true;
    if (preparando) return fallar('Espera un momento: todavía se está preparando una foto.');
    pushPendientes = [];
    const ops = accion.ops(); if (!ops) return;
    const lista = ops.filter(Boolean), envios = pushPendientes.slice();
    if (accion.base && lista.some(o => o[1] === 'vehiculos' && o[2] === accion.base.id)) {
      const act = vehPorId(accion.base.id);
      if (!act || act.estado !== accion.base.estado || num(act.km) !== num(accion.base.km) || historial(act).length !== historial(accion.base).length) return fallar('El carro cambió mientras tenías esto abierto. Ciérralo y ábrelo otra vez.');
    }
    guardando = true; $('vePrimario').disabled = true;
    try {
      if (lista.length) await window.nube.lote(lista);
      A().cerrarHoja('shVeh');
      try { $('vehContenido').focus({ preventScroll: true }); } catch (e) {}
      A().toast(accion.listo);
      const volver = accion.volver;
      accion = null;
      notificar(envios);
      if (volver) setTimeout(() => { const v = vehPorId(volver); if (v && $('shVeh').hidden) ver(v); }, 350);
    } catch (e) { fallar(window.nube.explicar(e)); }
    finally { guardando = false; $('vePrimario').disabled = false; }
  }
  function notificar(envios) {
    if (!window.Push || !envios.length) return;
    envios.forEach(e => Promise.resolve(window.Push.enviar(e.para, { titulo: e.titulo, texto: e.texto, url: './#vehiculos', etiqueta: window.Push.etiqueta('vehiculos', e.titulo, e.texto), sede: e.sede })).catch(() => {}));
  }
  // Fotos: la cámara (o, si no abre, el campo de archivo de respaldo) deja la foto en «fotos» (en fotoNov la de la novedad, en fotoTan la del recibo)
  // y sus datos (fotoInfos) para guardarlos con el registro.
  let preparando = 0;   // fotos que todavía se están achicando: mientras tanto no se guarda (si no, se guardaría sin la foto)
  const esGrande = id => id === 'vnFoto' || id === 'vqFoto' || id === 'vf_problema';   // las fotos sueltas (novedad, recibo, problema): lado 1600 y hasta 350.000 caracteres (la regla deja 400.000); las 5 de la salida: lado 1280 y cada una menos de 170.000
  const placaForm = idSel => { const v = vehPorId(valor(idSel)); return v ? v.placa : ''; };
  const contextoFoto = id => {
    const placa = id === 'vnFoto' ? placaForm('vnVeh') : id === 'vqFoto' ? placaForm('vqVeh') : accion && accion.placa || '';
    const que = id === 'vnFoto' ? 'Novedad' : id === 'vqFoto' ? 'Recibo de tanqueo' : id === 'vf_problema' ? 'Problema' : accion && accion.esSalida ? 'Salida' : 'Llegada';
    return [placa, que].filter(Boolean).join(' · ');
  };
  function ponerFoto(id, dato, info) {
    if (id === 'vnFoto') fotoNov = dato; else if (id === 'vqFoto') fotoTan = dato; else fotos[id] = dato;
    fotoInfos[id] = window.UI.infoFoto(info);
    const ver = $(id + 'Ver'), txt = $(id + 'Txt');
    if (ver) { ver.src = dato; ver.hidden = false; }
    if (txt) txt.textContent = 'Cambiar';
    $('veErr').hidden = true;
  }
  /** Abre la cámara de la app: una foto, o las 5 de la salida o llegada una tras otra (id = 'serie'). */
  async function tomarFoto(id) {
    if (preparando) return;
    const serie = id === 'serie';
    const primero = serie ? 'vf_' + LADOS[0][0] : id;
    if (!$(primero)) return;
    const opc = serie
      ? { titulo: `Fotos de la ${accion && accion.esSalida ? 'salida' : 'llegada'}`, contexto: contextoFoto(primero), serie: LADOS.map(([k, t]) => ['vf_' + k, t]), lado: 1280, maximo: 165000, respaldo: $(primero) }
      : { titulo: id === 'vnFoto' ? 'Foto de la novedad' : id === 'vqFoto' ? 'Foto del recibo' : (LADOS.find(([k]) => 'vf_' + k === id) || [0, 'Foto del problema'])[1], contexto: contextoFoto(id),
        lado: esGrande(id) ? 1600 : 1280, maximo: esGrande(id) ? 350000 : 165000, respaldo: $(id) };
    let r;
    try { r = await window.Camara.tomar(opc); }
    catch (er) { return fallar('No se pudo abrir la cámara. Intenta otra vez.'); }
    if (!r || !$('veCampos').isConnected || !accion) return;   // canceló, o la hoja ya se cerró
    if (serie) LADOS.forEach(([k]) => { const c = 'vf_' + k; if (r.fotos && r.fotos[c]) ponerFoto(c, r.fotos[c], Object.assign({}, r.info, { tomadaEn: (r.info.tomadas && r.info.tomadas[c]) || r.info.tomadaEn })); });
    else ponerFoto(id, r.foto, r.info);
  }
  // Salida o llegada: una sola info para el registro. Se toma la de la primera foto; si alguna no se tomó en la app, todo el registro queda marcado así.
  function infoEntrega() {
    const l = LADOS.map(([k]) => fotoInfos['vf_' + k]).filter(Boolean);
    if (!l.length) return null;
    const base = l.slice().sort((a, b) => String(a.tomadaEn).localeCompare(String(b.tomadaEn)))[0];
    return l.some(x => x.origen === 'archivo') ? Object.assign({}, base, { origen: 'archivo', gps: 'no-hay', lat: null, lon: null, precision: null }) : base;
  }
  // Respaldo: una foto que llega por el campo de archivo sin que la cámara esté abierta (queda marcada «No se tomó en la app»).
  async function alEscogerFoto(e) {
    const inp = e.target.closest('input[data-foto]'); if (!inp) return;
    const f = inp.files && inp.files[0], id = inp.dataset.foto; inp.value = ''; if (!f) return;
    const txt = $(id + 'Txt');
    txt.textContent = 'Preparando…';
    preparando++; if ($('vePrimario')) $('vePrimario').disabled = true;
    try {
      const dato = await window.UI.leerFoto(f, esGrande(id) ? 1600 : 1280, esGrande(id) ? 350000 : 165000);
      ponerFoto(id, dato, window.UI.infoArchivo(f));
    } catch (er) { txt.textContent = (id === 'vnFoto' ? fotoNov : id === 'vqFoto' ? fotoTan : fotos[id]) ? 'Cambiar' : 'Tomar foto'; fallar(er.message === 'grande' ? 'La foto es muy pesada. Toma otra más de cerca.' : 'Ese archivo no es una foto.'); }
    finally { preparando = Math.max(0, preparando - 1); if (!preparando && $('vePrimario') && !guardando) $('vePrimario').disabled = false; }
  }

  /* ---------- acciones ---------- */
  function novedad(v) {
    fotoNov = ''; fotoInfos = {};
    const opciones = D().vehiculos.slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa))).map(x => [x.id, `${x.placa} · ${x.marca} ${x.modelo}`]);
    abrir({ titulo: 'Reportar una novedad', sub: 'La foto es obligatoria. Transporte y la Jefe reciben el aviso.',
      campos: campoSel('vnVeh', 'Carro', opciones, v ? v.id : (D().vehiculos.find(esMiCarro) || D().vehiculos[0] || {}).id) +
        campoSel('vnTipo', 'Tipo', Object.keys(TIPO_NOV).map(k => [k, TIPO_NOV[k]]), 'rayon') +
        campoNum('vnKm', 'Kilometraje', '', 0, 2000000) +
        `<div class="field"><label for="vnDesc">Qué pasó</label><textarea id="vnDesc" rows="3" maxlength="300" placeholder="Ej: rayón en la puerta derecha, cerca de la manija"></textarea></div>` +
        campoFoto('vnFoto', 'Foto de la novedad (obligatoria)') +
        (esAdmin() ? campoNum('vnCosto', 'Costo (si ya se sabe)', '', 0, 100000000) : ''),
      primario: 'Reportar', icono: 'enviar', listo: 'Listo: novedad reportada. Ya les llegó el aviso.',
      ops: () => {
        const veh = vehPorId(valor('vnVeh')), kmv = entero('vnKm'), desc = valor('vnDesc'), costo = esAdmin() ? pesos('vnCosto') : 0;
        if (!veh) return fallar('Escoge el carro.', 'vnVeh');
        if (!(kmv >= 0)) return fallar('Escribe el kilometraje.', 'vnKm');
        if (kmv + 5000 < num(veh.km)) return fallar(`El kilometraje parece bajo: el carro va en ${km(veh.km)}.`, 'vnKm');
        if (desc.length < 5) return fallar('Cuenta qué pasó.', 'vnDesc');
        if (!(costo >= 0)) return fallar('Escribe el costo en pesos, solo números (ejemplo: 150000).', 'vnCosto');
        if (!fotoNov) return fallar('Falta la foto de la novedad.');
        const tipo = valor('vnTipo');
        return [['set', 'novedades', window.nube.idNuevo('no'), { vehiculoId: veh.id, placa: veh.placa, sede: sedeDe(veh), tipo, fecha: ahora(), km: kmv, descripcion: desc, foto: fotoNov,
          reporta: persona().nombre, reportaRol: miRol(), costo, revisada: false, revisadaPor: '', revisadaEn: '', nota: '', conductorCorreo: veh.conductorCorreo || '', ...window.UI.datosFoto(fotoInfos.vnFoto) }]]
          .concat(['jefe', 'carros', 'gerente'].map(rol => aviso(rol, 'Novedad en un carro', `${persona().nombre} reportó ${(TIPO_NOV[tipo] || 'una novedad').toLowerCase()} en el ${veh.placa}: ${desc.slice(0, 100)}`, sedeDe(veh))));
      } });
  }
  /** Un tanqueo: kilometraje, galones, lo pagado y la foto del recibo. Si rinde mucho menos de lo normal del carro, avisa a Transporte y la Jefe. */
  function tanqueo(v) {
    fotoTan = ''; fotoInfos = {};
    const opciones = D().vehiculos.slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa))).map(x => [x.id, `${x.placa} · ${x.marca} ${x.modelo}`]);
    abrir({ titulo: 'Registrar un tanqueo', sub: 'La foto del recibo es obligatoria. Con dos tanques llenos seguidos se calcula cuántos km rinde el carro.',
      campos: campoSel('vqVeh', 'Carro', opciones, v ? v.id : (D().vehiculos.find(esMiCarro) || D().vehiculos[0] || {}).id) +
        `<div class="fields cols">${campoNum('vqKm', 'Kilometraje', '', 0, 2000000)}<div class="field"><label for="vqGal">Galones</label><input id="vqGal" type="text" inputmode="decimal" maxlength="6" autocomplete="off" placeholder="Ej: 12,5"></div></div>` +
        campoNum('vqValor', 'Lo que se pagó, en pesos', '', 0, 5000000) +
        marca('vqLleno', 'Llené el tanque hasta arriba', true) + '<p class="meta">Quita la marca si fue solo un poco de combustible: así el cálculo de km por galón sale bien.</p>' +
        campoFoto('vqFoto', 'Foto del recibo (obligatoria)'),
      primario: 'Guardar tanqueo', icono: 'check', listo: 'Listo: tanqueo guardado.',
      ops: () => {
        const veh = vehPorId(valor('vqVeh')), kmv = entero('vqKm'), g = decimal('vqGal'), pagado = entero('vqValor'), lleno = $('vqLleno').checked;
        if (!veh) return fallar('Escoge el carro.', 'vqVeh');
        if (!(kmv >= 0)) return fallar('Escribe el kilometraje (solo números).', 'vqKm');
        const ult = tanDe(veh.id).slice(-1)[0];
        if (ult && kmv < num(ult.km)) return fallar(`El kilometraje no puede ser menor que el del último tanqueo (${km(ult.km)}).`, 'vqKm');
        if (kmv + 5000 < num(veh.km)) return fallar(`El kilometraje parece bajo: el carro va en ${km(veh.km)}.`, 'vqKm');
        if (kmv > num(veh.km) + 3000) return fallar('El kilometraje parece muy alto. Revísalo.', 'vqKm');
        if (!(g >= 0.5 && g <= 100)) return fallar('Escribe los galones (de 0,5 a 100), por ejemplo 12,5.', 'vqGal');
        if (!(pagado > 0 && pagado <= 5000000)) return fallar('Escribe lo que se pagó en pesos, sin puntos ni comas.', 'vqValor');
        const precio = pagado / g;
        if (precio < TAN_PRECIO_MIN || precio > TAN_PRECIO_MAX) return fallar(`Eso da ${A().cop(Math.round(precio))} por galón. Revisa los galones y lo que se pagó.`, 'vqValor');
        if (!fotoTan) return fallar('Falta la foto del recibo.');
        const id = window.nube.idNuevo('ta');
        const nuevo = { vehiculoId: veh.id, placa: veh.placa, sede: sedeDe(veh), fecha: ahora(), km: kmv, galones: g, valor: pagado, lleno, foto: fotoTan, por: persona().nombre, porRol: miRol(), conductorCorreo: veh.conductorCorreo || '', ...window.UI.datosFoto(fotoInfos.vqFoto) };
        const x = tramosDe(tanDe(veh.id).concat([Object.assign({ id }, nuevo)])).find(y => y.t.id === id);
        const ops = [['set', 'tanqueos', id, nuevo]];
        if (x && x.muyAlto) A().toast(`Ojo: el ${veh.placa} rindió ${nKmGal(x.kmGal)} km por galón, mucho más de lo normal (${nKmGal(x.prom)}). Puede que falte anotar un tanqueo.`);
        if (x && x.raro) {
          const txt = `El ${veh.placa} rindió ${nKmGal(x.kmGal)} km por galón; lo normal es ${nKmGal(x.prom)}. Tanqueó ${persona().nombre}.`;
          accion.listo = 'Listo: tanqueo guardado. El consumo salió raro y ya les llegó el aviso.';
          ['carros', 'jefe'].forEach(rol => ops.push(aviso(rol, 'Consumo raro en un carro', txt, sedeDe(veh))));
        }
        return ops;
      } });
  }
  function revisar(n) {
    const v = vehPorId(n.vehiculoId), f = foto(n.foto);
    abrir({ titulo: `Revisar: ${TIPO_NOV[n.tipo] || 'novedad'} del ${n.placa}`, sub: `${n.reporta}, ${A().hace(n.fecha)} · ${km(n.km)}`,
      campos: `<p>${esH(n.descripcion)}</p>${f ? `<img class="factura" src="${esH(f)}" alt="Foto de la novedad">` : archivada(n.foto)}` +
        campoNum('vrCosto', 'Costo', num(n.costo) || '', 0, 100000000) + campoTxt('vrNota', 'Nota', '', 'Ej: se llevó al taller del convenio', 160) +
        (esTransporte() && v && v.estado === 'disponible' ? marca('vrTaller', 'Mandar el carro al taller', n.tipo === 'choque') : esTransporte() && v && v.estado === 'en-uso' ? '<p class="meta">El carro está en uso. Si hay que llevarlo al taller, hazlo después de que llegue.</p>' : ''),
      primario: 'Marcar como revisada', icono: 'check', listo: 'Listo: novedad revisada.', base: v ? Object.assign({}, v) : null,
      ops: () => {
        const costo = pesos('vrCosto'), nota = valor('vrNota');
        if (!(costo >= 0)) return fallar('Escribe el costo en pesos, solo números (ejemplo: 150000).', 'vrCosto');
        const ops = [['mezclar', 'novedades', n.id, { costo, nota, revisada: true, revisadaPor: persona().nombre, revisadaEn: ahora() }]];
        if (esTransporte() && v && $('vrTaller') && $('vrTaller').checked) ops.push(['mezclar', 'vehiculos', v.id, { estado: 'en-taller', historial: paso(v, `Entró al taller: ${TIPO_NOV[n.tipo] || 'novedad'}`) }]);
        if (n.reportaRol && n.reportaRol !== miRol()) ops.push(aviso(n.reportaRol, 'Revisaron tu novedad', `${persona().nombre} revisó ${(TIPO_NOV[n.tipo] || 'la novedad').toLowerCase()} del ${n.placa}${nota ? ': ' + nota : '.'}`, sedeDe(v || n)));
        return ops;
      } });
  }
  function docs(v) {
    abrir({ titulo: `Documentos del ${v.placa}`, sub: 'Escribe las fechas nuevas de vencimiento.',
      campos: `<div class="fields cols">${campoTxt('vdSoat', 'SOAT vence', v.soat, '', 10, 'date')}${campoTxt('vdTecno', 'Técnico-mecánica vence', v.tecno, '', 10, 'date')}</div>`,
      primario: 'Guardar fechas', icono: 'check', listo: 'Listo: fechas actualizadas.', base: Object.assign({}, v),
      ops: () => {
        const soat = valor('vdSoat'), tecno = valor('vdTecno');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(soat) || !/^\d{4}-\d{2}-\d{2}$/.test(tecno)) return fallar('Escribe las dos fechas.');
        return [['mezclar', 'vehiculos', v.id, { soat, tecno, historial: paso(v, `Actualizó los documentos (SOAT ${A().fechaCorta(soat)}, técnico-mecánica ${A().fechaCorta(tecno)})`) }]];
      } });
  }
  /** El mantenimiento ya se hizo: se anota con qué kilometraje, qué día y cuánto costó, y el plan se pone al día. */
  function mttoHecho(v, mid) {
    const m = mttosDe(v).find(x => x.id === mid); if (!m) return null;
    abrir({ titulo: `Mantenimiento hecho: ${m.tarea}`, sub: `${v.placa} · ${v.marca} ${v.modelo}. Va en ${km(v.km)}.`,
      campos: `<div class="fields cols">${campoNum('vmKm', 'Kilometraje al hacerlo', v.km, 0, 2000000)}${campoTxt('vmFecha', 'Fecha', A().hoyISO(), '', 10, 'date')}</div>` +
        campoNum('vmCosto', 'Costo en pesos (0 si no se sabe)', 0, 0, 100000000) + campoTxt('vmNota', 'Nota (opcional)', '', 'Ej: también se cambió el filtro', 120),
      primario: 'Guardar', icono: 'check', listo: 'Listo: mantenimiento anotado. El plan quedó al día.', base: Object.assign({}, v),
      ops: () => {
        const kmv = entero('vmKm'), fecha = valor('vmFecha'), costo = valor('vmCosto') === '' ? 0 : entero('vmCosto'), nota = valor('vmNota');
        if (!(kmv >= 0)) return fallar('Escribe el kilometraje (solo números).', 'vmKm');
        if (kmv > num(v.km) + 3000) return fallar('El kilometraje parece muy alto. Revísalo.', 'vmKm');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > A().hoyISO()) return fallar('Revisa la fecha: no puede ser de mañana.', 'vmFecha');
        if (!(costo >= 0)) return fallar('Escribe el costo en pesos, sin puntos ni comas.', 'vmCosto');
        if (/^\d{4}-\d{2}-\d{2}$/.test(m.ultimaFecha || '') && fecha < m.ultimaFecha) return fallar(`La fecha no puede ser anterior a la última vez que se hizo (${A().fechaCorta(m.ultimaFecha)}).`, 'vmFecha');
        if (num(m.ultimoKm) > kmv) return fallar(`El kilometraje no puede ser menor que el de la última vez (${km(m.ultimoKm)}).`, 'vmKm');
        const act = vehPorId(v.id) || v;
        // Cada «Hecho» con costo se guarda (hasta 12 por tarea) para sumar lo gastado en cualquier periodo; los planes anteriores traían solo el último.
        const previos = Array.isArray(m.hechos) ? m.hechos : num(m.ultimoCosto) > 0 && m.ultimaFecha ? [{ fecha: m.ultimaFecha, km: m.ultimoKm, costo: m.ultimoCosto }] : [];
        const hechos = costo > 0 ? previos.concat([{ fecha, km: kmv, costo }]).slice(-12) : previos;
        const campos = { mttos: mttosDe(act).map(x => (x.id === mid ? Object.assign({}, x, { ultimoKm: kmv, ultimaFecha: fecha, ultimoCosto: costo, hechos }) : x)),
          historial: paso(act, `Mantenimiento hecho: ${m.tarea} (${km(kmv)}, ${A().fechaCorta(fecha)}${costo ? ', costó ' + A().cop(costo) : ''})${nota ? '. ' + nota : ''}`) };
        if (kmv > num(act.km)) campos.km = kmv;
        return [['mezclar', 'vehiculos', v.id, campos]];
      } });
  }
  /** Una tarea nueva del plan: qué se hace, cada cuántos km y/o días, y cuándo se hizo por última vez. */
  function mttoNuevo(v) {
    abrir({ titulo: `Agregar tarea al plan del ${v.placa}`, sub: 'Escribe cada cuánto se hace: por kilómetros, por días o por las dos (lo que llegue primero).',
      campos: campoTxt('vtTarea', 'Qué se hace', '', 'Ej: cambio de aceite', 60) +
        `<div class="fields cols">${campoNum('vtCadaKm', 'Cada cuántos km (0 = no aplica)', 5000, 0, 200000)}${campoNum('vtCadaDias', 'Cada cuántos días (0 = no aplica)', 180, 0, 3650)}</div>` +
        `<div class="fields cols">${campoNum('vtUltKm', 'La última vez: kilometraje', v.km, 0, 2000000)}${campoTxt('vtUltFecha', 'La última vez: fecha', A().hoyISO(), '', 10, 'date')}</div>`,
      primario: 'Agregar al plan', icono: 'check', listo: 'Listo: tarea agregada al plan.', base: Object.assign({}, v),
      ops: () => {
        const act = vehPorId(v.id) || v, tarea = valor('vtTarea'), cadaKm = entero('vtCadaKm'), cadaDias = entero('vtCadaDias'), ultKm = entero('vtUltKm'), fecha = valor('vtUltFecha');
        if (mttosDe(act).length >= 10) return fallar('Un carro lleva hasta 10 tareas en su plan.');
        if (tarea.length < 3) return fallar('Escribe qué se hace (por ejemplo, cambio de aceite).', 'vtTarea');
        if (!(cadaKm >= 0) || !(cadaDias >= 0)) return fallar('Escribe cada cuánto: solo números (0 si no aplica).', 'vtCadaKm');
        if (cadaKm === 0 && cadaDias === 0) return fallar('Escribe cada cuántos km o cada cuántos días (al menos uno).', 'vtCadaKm');
        if (!(ultKm >= 0) || ultKm > num(act.km)) return fallar(`El kilometraje de la última vez no puede ser mayor que el de hoy (${km(act.km)}).`, 'vtUltKm');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > A().hoyISO()) return fallar('Revisa la fecha de la última vez: no puede ser de mañana.', 'vtUltFecha');
        const nueva = { id: 'mt' + Date.now().toString(36), tarea, cadaKm, cadaDias, ultimoKm: ultKm, ultimaFecha: fecha, ultimoCosto: 0 };
        const cada = [cadaKm > 0 ? `cada ${km(cadaKm)}` : '', cadaDias > 0 ? `cada ${cadaDias} días` : ''].filter(Boolean).join(' o ');
        return [['mezclar', 'vehiculos', v.id, { mttos: mttosDe(act).concat([nueva]), historial: paso(act, `Plan de mantenimiento: agregó «${tarea}» (${cada})`) }]];
      } });
  }
  /** Cambiar cada cuánto se hace una tarea (o su nombre) sin perder lo ya hecho: la última vez y los costos de antes se quedan. */
  function mttoEditar(v, mid) {
    const m = mttosDe(v).find(x => x.id === mid); if (!m) return null;
    abrir({ titulo: `Editar «${m.tarea}»`, sub: `${v.placa}. Cambia el nombre o cada cuánto se hace. La última vez que se hizo y lo que costó antes se quedan como están.`,
      campos: campoTxt('vtTarea', 'Qué se hace', m.tarea, '', 60) + `<div class="fields cols">${campoNum('vtCadaKm', 'Cada cuántos km (0 = no aplica)', num(m.cadaKm), 0, 200000)}${campoNum('vtCadaDias', 'Cada cuántos días (0 = no aplica)', num(m.cadaDias), 0, 3650)}</div>`,
      primario: 'Guardar cambios', icono: 'check', listo: 'Listo: tarea cambiada.', base: Object.assign({}, v),
      ops: () => {
        const act = vehPorId(v.id) || v, tarea = valor('vtTarea'), cadaKm = entero('vtCadaKm'), cadaDias = entero('vtCadaDias');
        if (tarea.length < 3) return fallar('Escribe qué se hace (por ejemplo, cambio de aceite).', 'vtTarea');
        if (!(cadaKm >= 0) || !(cadaDias >= 0)) return fallar('Escribe cada cuánto: solo números (0 si no aplica).', 'vtCadaKm');
        if (cadaKm === 0 && cadaDias === 0) return fallar('Escribe cada cuántos km o cada cuántos días (al menos uno).', 'vtCadaKm');
        if (!mttosDe(act).some(x => x.id === mid)) return fallar('Esa tarea ya no está en el plan.');
        return [['mezclar', 'vehiculos', v.id, { mttos: mttosDe(act).map(x => (x.id === mid ? Object.assign({}, x, { tarea, cadaKm, cadaDias }) : x)), historial: paso(act, `Plan de mantenimiento: cambió «${m.tarea}» (${cadaKm > 0 ? 'cada ' + km(cadaKm) : ''}${cadaKm > 0 && cadaDias > 0 ? ' o ' : ''}${cadaDias > 0 ? 'cada ' + cadaDias + ' días' : ''})`) }]];
      } });
  }
  function mttoQuitar(v, mid) {
    const m = mttosDe(v).find(x => x.id === mid); if (!m) return null;
    abrir({ titulo: `Quitar «${m.tarea}» del plan`, sub: `${v.placa}. Se quita del plan; el historial del carro guarda que se quitó.`, campos: '<p class="meta">Si solo cambió cada cuánto se hace, quítala y agrégala otra vez con los datos nuevos.</p>',
      primario: 'Quitar del plan', icono: 'borrar', listo: 'Listo: tarea quitada del plan.', base: Object.assign({}, v),
      ops: () => { const act = vehPorId(v.id) || v; return [['mezclar', 'vehiculos', v.id, { mttos: mttosDe(act).filter(x => x.id !== mid), historial: paso(act, `Plan de mantenimiento: quitó «${m.tarea}»`) }]]; } });
  }
  function estado(v) {
    const aTaller = v.estado !== 'en-taller';
    abrir({ titulo: aTaller ? `Mandar el ${v.placa} al taller` : `El ${v.placa} salió del taller`, sub: aTaller ? 'Mientras esté en el taller no se puede asignar a reuniones.' : 'Queda disponible para salir.',
      campos: campoTxt('veMotivo', aTaller ? 'Motivo' : 'Qué se le hizo', '', aTaller ? 'Ej: revisión de frenos' : 'Ej: cambio de pastillas', 160),
      primario: aTaller ? 'Mandar al taller' : 'Marcar disponible', icono: 'check', listo: aTaller ? 'Listo: el carro está en el taller.' : 'Listo: el carro está disponible.', base: Object.assign({}, v),
      ops: () => {
        const m = valor('veMotivo');
        if (aTaller && v.estado === 'en-uso') return fallar('El carro está en uso. Primero registra la llegada.');
        return [['mezclar', 'vehiculos', v.id, { estado: aTaller ? 'en-taller' : 'disponible', historial: paso(v, (aTaller ? 'Entró al taller' : 'Salió del taller') + (m ? ': ' + m : '')) }]];
      } });
  }
  /* ---------- pedir un carro: pedir, aprobar, rechazar y cancelar ---------- */
  const fechaValida = f => /^\d{4}-\d{2}-\d{2}$/.test(f) && !isNaN(new Date(f + 'T12:00:00')) && masDias(f, 0) === f;
  function pedirCarro() {
    const hoy = A().hoyISO(), max = masDias(hoy, RES_MAX_DIAS);
    abrir({ titulo: 'Pedir un carro', sub: 'Para un viaje que no es una reunión. Transporte o la Jefe lo aprueban y escogen el carro.',
      campos: `<div class="fields cols"><div class="field"><label for="vpFecha">Qué día</label><input id="vpFecha" type="date" min="${hoy}" max="${max}" value="${masDias(hoy, 1)}"></div>
        <div class="field"><label for="vpHora">A qué hora</label><input id="vpHora" type="time" value="08:00"></div></div><p class="meta" id="vpLibres" aria-live="polite"></p>` +
        campoTxt('vpDestino', 'A dónde va', '', 'Ej: Maicao, oficina del cliente', 80) + campoTxt('vpMotivo', 'Para qué', '', 'Ej: entregar los contratos firmados', 140),
      primario: 'Pedir el carro', icono: 'enviar', listo: 'Listo: pedido enviado. Transporte y la Jefe ya recibieron el aviso.',
      ops: () => {
        const f = valor('vpFecha'), h = valor('vpHora'), dest = valor('vpDestino'), mot = valor('vpMotivo');
        if (!fechaValida(f) || f < hoy || f > max) return fallar(`Escoge el día: desde hoy hasta dentro de ${RES_MAX_DIAS} días.`, 'vpFecha');
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(h)) return fallar('Escribe la hora, por ejemplo 08:30.', 'vpHora');
        if (dest.length < 3) return fallar('Escribe a dónde va.', 'vpDestino');
        if (mot.length < 3) return fallar('Cuenta para qué es el viaje.', 'vpMotivo');
        const cuando = `${A().fechaCorta(f)} a las ${h}`, miSede = sedeDe(persona());
        return [['set', 'reservas', window.nube.idNuevo('rs'), { fecha: f, hora: h, destino: dest, motivo: mot, estado: 'pedida', sede: miSede, por: persona().nombre, porRol: miRol(), pideCorreo: miCorreo(), en: hoy }]]
          .concat(['jefe', 'carros'].map(rol => aviso(rol, 'Piden un carro', `${persona().nombre} (${miSede}) pide un carro para el ${cuando}: ${dest}. Entra a Vehículos para aprobarlo.`, miSede)));
      } });
    // El Conductor solo ve su carro: no puede saber cuántos hay libres. Transporte o la Jefe escogen el carro.
    const libresHoy = () => { const f = valor('vpFecha'), el = $('vpLibres'); if (!el) return; if (miCarroSolo()) { el.textContent = 'Transporte o la Jefe escogen el carro libre ese día.'; return; } el.textContent = fechaValida(f) ? (() => { const n = libresPara(f, '', '', sedeDe(persona())).length; return n ? `Ese día hay ${n} ${n === 1 ? 'carro libre' : 'carros libres'} en ${sedeDe(persona())} con los papeles al día.` : `Ese día no hay carros libres en ${sedeDe(persona())} con los papeles al día. Igual puedes pedirlo: Transporte lo revisa.`; })() : ''; };
    $('veCampos').oninput = $('veCampos').onchange = e => { if (e.target && e.target.id === 'vpFecha') libresHoy(); };
    libresHoy();
  }
  function aprobarCarro(r) {
    // El conductor sale del carro: cada carro tiene UN conductor asignado y solo sale con él (se cambia en la hoja de vida del carro). Solo se ofrecen carros de la misma sede de la reserva.
    const sedeRes = sedeDe(r), libres = libresPara(r.fecha, '', r.id, sedeRes);
    const condDe = id => { const x = vehPorId(id); return x && x.conductor ? x.conductor : ''; };
    const opCond = id => (condDe(id) ? [[condDe(id), condDe(id)]] : [['', 'Este carro no tiene conductor asignado']]);
    abrir({ titulo: 'Aprobar el carro', sub: `${r.destino} (${sedeRes}): ${A().fechaCorta(r.fecha)}, ${r.hora}. Pidió ${r.por} (${r.motivo}).`,
      campos: libres.length ? campoSel('vrVeh', `Carro libre ese día (${sedeRes})`, libres.map(v => [v.id, `${v.placa} · ${v.marca} ${v.modelo}${v.estado === 'en-uso' ? ' (ahora en uso)' : ''}`]), libres[0].id) + campoSel('vrCond', 'Conductor (el asignado a ese carro)', opCond(libres[0].id), condDe(libres[0].id))
        + '<p class="meta">Solo salen carros de la misma sede que no están en el taller, con el SOAT y la técnico-mecánica al día ese día, y sin otra reserva ni reunión. El conductor es el que tiene asignado el carro.</p>'
        : `<div class="note">No hay carros libres en ${esH(sedeRes)} con los papeles al día para esa fecha. Puedes rechazar el pedido y decir por qué.</div>`,
      primario: libres.length ? 'Aprobar' : '', icono: 'check', listo: 'Listo: carro aprobado. Ya le llegó el aviso a quien lo pidió y al conductor.',
      ops: () => {
        const act = resPorId(r.id);
        if (!act || act.estado !== 'pedida') return fallar('Este pedido ya cambió. Ciérralo y revisa la lista.');
        if (act.fecha < A().hoyISO()) return fallar('La fecha de este pedido ya pasó. Recházalo y dile a la persona que pida otro.');
        if (esMiaRes(act)) return fallar('Nadie aprueba lo suyo: lo decide otra persona.');
        const veh = libresPara(act.fecha, '', act.id, sedeDe(act)).find(x => x.id === valor('vrVeh'));
        if (!veh) return fallar('Ese carro ya no está libre ese día. Cierra esto y vuelve a abrirlo.', 'vrVeh');
        if (!veh.conductor || !veh.conductorCorreo) return fallar(`El ${veh.placa} no tiene conductor asignado. Asígnaselo primero en su hoja de vida («Cambiar conductor») y vuelve a aprobar.`, 'vrVeh');
        const cond = veh.conductor;
        const otro = reservas().find(x => x.id !== act.id && x.estado === 'aprobada' && x.fecha === act.fecha && x.conductor === cond)
          || D().necesidades.find(n => n.tipo === 'viaje' && n.conductor === cond && n.fechaReunion === act.fecha && ['pendiente', 'listo'].includes(n.estado) && n.vehiculoId);
        if (otro) return fallar(`${cond} ya tiene otro viaje ese día${otro.destino ? ' (' + otro.destino + ')' : otro.comunidad ? ' (a la ' + otro.comunidad + ')' : ''}. Escoge otro carro (con otro conductor).`, 'vrVeh');
        const txt = `${veh.placa} para el ${A().fechaCorta(act.fecha)} a las ${act.hora} (${act.destino}). Conductor: ${cond}.`;
        return [['mezclar', 'reservas', act.id, { estado: 'aprobada', vehiculoId: veh.id, placa: veh.placa, conductor: cond, conductorCorreo: veh.conductorCorreo, decidePor: persona().nombre, decideCorreo: miCorreo(), decideEn: new Date().toISOString() }]]
          .concat(Array.from(new Set([act.porRol, 'conductor'])).map(rol => aviso(rol, rol === 'conductor' && act.porRol !== 'conductor' ? 'Te tocó un viaje' : 'Te aprobaron el carro', txt, sedeDe(act))));
      } });
    // Al cambiar de carro, el conductor cambia solo (es el que tiene asignado ese carro).
    $('veCampos').onchange = e => { if (e.target && e.target.id === 'vrVeh' && $('vrCond')) { const o = opCond(e.target.value); $('vrCond').innerHTML = o.map(([val, t]) => `<option value="${esH(val)}">${esH(t)}</option>`).join(''); } };
  }
  function rechazarCarro(r) {
    abrir({ titulo: 'Rechazar el pedido', sub: `${r.destino}: ${A().fechaCorta(r.fecha)}, ${r.hora}. Pidió ${r.por}.`,
      campos: campoTxt('vrMotivo', 'Por qué no', '', 'Ej: ese día todos los carros están en la reunión', 140),
      primario: 'Rechazar', icono: 'x', listo: 'Listo: pedido rechazado. Ya le llegó el aviso a quien lo pidió.',
      ops: () => {
        const act = resPorId(r.id), mot = valor('vrMotivo');
        if (!act || act.estado !== 'pedida') return fallar('Este pedido ya cambió. Ciérralo y revisa la lista.');
        if (esMiaRes(act)) return fallar('Nadie rechaza lo suyo: si ya no lo necesitas, cancélalo.');
        if (mot.length < 3) return fallar('Cuenta por qué no se puede.', 'vrMotivo');
        return [['mezclar', 'reservas', act.id, { estado: 'rechazada', motivoRechazo: mot, decidePor: persona().nombre, decideCorreo: miCorreo(), decideEn: new Date().toISOString() }],
          aviso(act.porRol, 'Rechazaron tu pedido de carro', `${act.destino}, ${A().fechaCorta(act.fecha)}: ${mot}`, sedeDe(act))];
      } });
  }
  function cancelarReserva(r) {
    const aprobada = r.estado === 'aprobada';
    abrir({ titulo: aprobada ? 'Cancelar la reserva' : 'Cancelar el pedido', sub: `${r.destino}: ${A().fechaCorta(r.fecha)}, ${r.hora}${aprobada ? ` · ${r.placa}, conductor ${r.conductor}` : ''}.`,
      campos: `<div class="note">${aprobada ? 'El carro queda libre otra vez ese día.' : 'El pedido se cierra y ya no le llega a nadie.'} Esto no se puede deshacer: si hace falta, se pide de nuevo.</div>`,
      primario: aprobada ? 'Cancelar la reserva' : 'Cancelar el pedido', icono: 'x', listo: aprobada ? 'Listo: reserva cancelada. El carro quedó libre.' : 'Listo: pedido cancelado.',
      ops: () => {
        const act = resPorId(r.id);
        if (!act || !['pedida', 'aprobada'].includes(act.estado) || !cancelable(act)) return fallar('Esto ya cambió (por ejemplo, el carro ya salió). Ciérralo y revisa la lista.');
        const quien = esMiaRes(act) ? '' : `${persona().nombre} canceló ${act.estado === 'aprobada' ? 'la reserva' : 'el pedido'} de carro para el ${A().fechaCorta(act.fecha)} (${act.destino}).`;
        return [['mezclar', 'reservas', act.id, { estado: 'cancelada', canceladaPor: persona().nombre, canceladaEn: new Date().toISOString() }]]
          .concat(quien ? Array.from(new Set([act.porRol].concat(act.estado === 'aprobada' ? ['conductor'] : []))).map(rol => aviso(rol, 'Cancelaron un carro', quien, sedeDe(act))) : []);
      } });
  }
  /** Salida o llegada del carro (con las 5 fotos y la revisión). */
  function entrega(v, tipo, viajeId, reservaId) {
    fotos = {}; fotoInfos = {};
    const salida = tipo === 'salida';
    // Si sale desde la hoja de vida y el carro tiene un viaje hoy, la salida queda ligada a ese viaje.
    const viaje = viajeId ? D().necesidades.find(n => n.id === viajeId) : salida ? viajes().find(n => n.vehiculoId === v.id && n.fechaReunion === A().hoyISO() && !salioEn(n)) || null : null;
    const ultima = ultimaSalida(v);
    // Si no es un viaje de reunión, puede ser una reserva aprobada: la que se tocó o, al salir desde la hoja de vida, la de hoy de ese carro (la llegada sigue la de su salida).
    const reserva = viaje ? null : reservaId ? resPorId(reservaId) : salida ? reservas().find(r => r.estado === 'aprobada' && r.vehiculoId === v.id && r.fecha === A().hoyISO() && !salioRes(r)) || null : (ultima && ultima.reservaId ? resPorId(ultima.reservaId) : null);
    const ligada = reserva && reserva.estado === 'aprobada' && reserva.vehiculoId === v.id ? reserva : null;
    const condDefecto = viaje ? viaje.conductor : ligada && salida ? ligada.conductor : salida ? (esConductor() ? persona().nombre : (v.conductor || listaConductores(sedeDe(v))[0])) : ((ultima && ultima.conductor) || v.conductor || '');
    const conductores = Array.from(new Set([condDefecto, persona().nombre].concat(listaConductores(sedeDe(v))).filter(Boolean)));
    abrir({ titulo: `${salida ? 'Salida' : 'Llegada'} del ${v.placa}`, sub: viaje ? `Viaje a la ${viaje.comunidad}. Conductor: ${viaje.conductor || 'sin asignar'}.` : ligada ? `Viaje a ${ligada.destino}. Conductor: ${ligada.conductor}.` : `${v.marca} ${v.modelo}. Va en ${km(v.km)}.`,
      campos: (esConductor() && salida ? '' : campoSel('vsCond', 'Conductor', conductores.map(x => [x, x]), condDefecto)) +
        `<div class="fields cols">${campoNum('vsKm', 'Kilometraje', '', 0, 2000000)}${campoSel('vsComb', 'Combustible', COMBUSTIBLE, salida ? 'lleno' : '1/2')}</div>` +
        `<div class="field"><label for="vsCon">${salida ? 'Quién entrega el carro' : 'Quién recibe el carro'}</label><input id="vsCon" list="vsConLista" maxlength="60" autocomplete="off" value="${esH(miRol() === 'conductor' ? QUIEN_ENTREGA[0] : persona().nombre)}"><datalist id="vsConLista">${QUIEN_ENTREGA.map(x => `<option value="${esH(x)}">`).join('')}</datalist></div>` +
        `<div class="field"><span class="lbl">Fotos (todas obligatorias)</span><button type="button" class="btn foto-btn" data-tomar="serie"><span data-ico="camara"></span><span>Tomar las 5 fotos seguidas</span></button><p class="meta">O toca cada foto para tomar solo esa.</p><div class="fotos-grid">${LADOS.map(([k, t]) => campoFoto('vf_' + k, t)).join('')}</div></div>` +
        (salida ? '' : '<p class="meta">Revisión al llegar: marca solo lo que notes (los puntos que no marques no se cuentan).</p>') +
        `<div class="barra-botones rev-botones" role="group" aria-label="Marcar toda la revisión">${boton('revtodo', 'Todo bien', 'check', '', 'small')}${boton('revlimpiar', 'Limpiar', 'x', '', 'ghost small')}</div><div id="vsFalta" role="status"></div>` +
        `<div class="field"><span class="lbl">${salida ? 'Revisión antes de salir: lo más importante' : 'Revisión: lo más importante'}</span>${REV_CRITICOS.map(filaRev).join('')}</div>` +
        `<div class="field"><span class="lbl">${salida ? 'Revisión antes de salir: lo demás' : 'Revisión: lo demás'}</span>${REV_OTROS.map(filaRev).join('')}</div><div id="vsAlerta"></div>` +
        (salida ? `<div id="vsFotoProbBox" hidden>${campoFoto('vf_problema', 'Foto del problema (obligatoria si el carro no sale)')}</div>` : '') +
        `<div class="field"><label for="vsObs">Observaciones</label><textarea id="vsObs" rows="2" maxlength="300" placeholder="Ej: llegó con poco combustible"></textarea></div>`,
      primario: salida ? 'Registrar salida' : 'Registrar llegada', icono: 'llave', listo: salida ? 'Listo: salida registrada. Transporte ya sabe.' : 'Listo: llegada registrada. El carro quedó disponible.',
      base: Object.assign({}, v), esSalida: salida, placa: v.placa,
      ops: () => {
        // Salida con un punto crítico mal: no sale. Se reporta el problema (con una foto) y se avisa; no hacen falta el kilometraje ni las 5 fotos.
        if (salida) {
          const rev0 = revisionMarcada(), criticos = REV_CRITICOS.filter(([k]) => rev0[k] === false).map(([, t]) => t);
          if (criticos.length) {
            const obs0 = valor('vsObs'), f0 = fotos.vf_problema;   // la foto del problema es aparte de las 5 de la salida
            if (obs0.length < 5) return fallar(`Este carro no debe salir (${criticos.join(', ').toLowerCase()}). Cuenta qué falla en observaciones.`, 'vsObs');
            if (!f0) return fallar('Toma una foto del problema (botón «Foto del problema»).', 'vf_problema');
            const desc = `${PREFIJO_REV} ${criticos.join(', ').toLowerCase()} mal. ${obs0}`.slice(0, 300);
            accion.listo = 'Listo: problema reportado. El carro no salió y ya les llegó el aviso.';
            return [['set', 'novedades', window.nube.idNuevo('no'), { vehiculoId: v.id, placa: v.placa, sede: sedeDe(v), tipo: 'mantenimiento', fecha: ahora(), km: num(v.km), descripcion: desc, foto: f0,
              reporta: persona().nombre, reportaRol: miRol(), costo: 0, revisada: false, revisadaPor: '', revisadaEn: '', nota: '', conductorCorreo: v.conductorCorreo || '', ...window.UI.datosFoto(fotoInfos.vf_problema) }]]
              .concat(['jefe', 'carros', 'gerente'].map(rol => aviso(rol, 'Un carro no debe salir', `${persona().nombre} no sacó el ${v.placa}: ${desc.slice(0, 120)}`, sedeDe(v))));
          }
        }
        const sinPapel = salida ? ['soat', 'tecno'].filter(k => !['ok', 'pronto'].includes(estDoc(v[k]))).map(k => k === 'soat' ? 'el SOAT' : 'la técnico-mecánica') : [];
        if (sinPapel.length) return fallar(`Este carro tiene ${sinPapel.join(' y ')} vencido o sin fecha y no puede salir. Actualiza las fechas en «Documentos» (Transporte o la Jefe).`);
        if (salida && reporteSinRevisar(v)) return fallar('Este carro tiene un problema reportado en la revisión y nadie lo ha revisado. Transporte lo revisa primero (en Novedades).');
        const kmv = entero('vsKm'), cond = $('vsCond') ? valor('vsCond') : (viaje && viaje.conductor) || persona().nombre, con = valor('vsCon');
        if (!(kmv >= num(v.km))) return fallar(`El kilometraje no puede ser menor que el último registrado (${km(v.km)}).`, 'vsKm');
        if (!salida && ultima && kmv < num(ultima.km)) return fallar(`El kilometraje no puede ser menor que el de la salida (${km(ultima.km)}).`, 'vsKm');
        if (kmv > num(v.km) + 3000) return fallar('El kilometraje parece muy alto. Revísalo.', 'vsKm');
        if (!cond) return fallar('Escoge el conductor.', 'vsCond');
        if (con.length < 3) return fallar(salida ? 'Escribe quién entrega el carro.' : 'Escribe quién recibe el carro.', 'vsCon');
        const faltan = LADOS.filter(([k]) => !fotos['vf_' + k]).map(([, t]) => t.toLowerCase());
        if (faltan.length) return fallar(`Faltan fotos: ${faltan.join(', ')}.`);
        const revision = revisionMarcada();
        const sinMarcar = REVISION.filter(([k]) => !(k in revision)).map(([, t]) => t.toLowerCase());
        if (salida && sinMarcar.length) return fallar(`Falta marcar Bien o Mal en la revisión: ${sinMarcar.slice(0, 4).join(', ')}${sinMarcar.length > 4 ? ' y ' + (sinMarcar.length - 4) + ' más' : ''}.`);
        const malos = REVISION.filter(([k]) => revision[k] === false).map(([, t]) => t.toLowerCase());
        const obs = valor('vsObs');
        if (malos.length && obs.length < 5) return fallar(`Marcaste un problema (${malos.join(', ')}): cuéntalo en observaciones.`, 'vsObs');
        const ent = { vehiculoId: v.id, placa: v.placa, sede: sedeDe(v), tipo, fecha: ahora(), km: kmv, combustible: valor('vsComb'), conductor: cond, con,
          fotos: { frente: fotos.vf_frente, atras: fotos.vf_atras, izquierda: fotos.vf_izquierda, derecha: fotos.vf_derecha, llantas: fotos.vf_llantas },
          revision, observaciones: obs, por: persona().nombre, porRol: miRol(), reunionId: viaje ? viaje.reunionId : (!salida && ultima ? ultima.reunionId || '' : ''), reservaId: ligada ? ligada.id : '', conductorCorreo: v.conductorCorreo || '', ...window.UI.datosFoto(infoEntrega()) };
        const entId = window.nube.idNuevo('en');
        const ops = [['set', 'entregas', entId, ent],
          ['mezclar', 'vehiculos', v.id, { estado: salida ? 'en-uso' : 'disponible', km: kmv, ultimaEntrega: entId, historial: paso(v, `${salida ? 'Salió con' : 'Llegó con'} ${cond} (${km(kmv)})${viaje ? ' · viaje a la ' + viaje.comunidad : ligada ? ' · viaje a ' + ligada.destino : ''}`) }]];
        const txt = `${v.placa} ${salida ? 'salió' : 'llegó'} con ${cond} (${km(kmv)}, combustible ${valor('vsComb')}).${malos.length ? ' Problemas: ' + malos.join(', ') + '.' : ''}`;
        ['carros'].forEach(rol => ops.push(aviso(rol, salida ? 'Salió un carro' : 'Llegó un carro', txt, sedeDe(v))));
        if (malos.length) ['jefe', 'gerente'].forEach(rol => ops.push(aviso(rol, 'Un carro tiene problemas', `${txt} ${obs}`, sedeDe(v))));
        return ops;
      } });
    pintarFalta();
  }
  /** Asignar el conductor de un carro (nombre y correo juntos). Cada conductor tiene UN solo carro: si ese conductor ya tenía otro, ese otro carro queda sin conductor en
      la misma escritura. Un carro en uso no se reasigna (quien lo lleva perdería el permiso de registrar su llegada). */
  function asignar(v) {
    const sedeV = sedeDe(v), lista = conductoresConCorreo(sedeV).filter(c => c.correo), tiene = c => D().vehiculos.find(x => x.id !== v.id && x.conductorCorreo && x.conductorCorreo.toLowerCase() === c.correo);
    const opciones = [['', 'Sin conductor']].concat(lista.map(c => { const o = tiene(c); return [c.correo, c.nombre + (o ? ` (hoy tiene el ${o.placa})` : '')]; }));
    abrir({ titulo: `Conductor del ${v.placa}`, sub: `Conductores de ${sedeV}. El conductor solo ve lo de su carro; cada conductor tiene un solo carro.`, campos: campoSel('vaCond', 'Conductor', opciones, String(v.conductorCorreo || '').toLowerCase()),
      primario: 'Guardar', icono: 'check', listo: 'Listo: conductor guardado.', base: Object.assign({}, v),
      ops: () => {
        const c = lista.find(x => x.correo === valor('vaCond')) || null, act = vehPorId(v.id) || v;
        if (act.estado === 'en-uso') return fallar('El carro está en uso. Primero registra la llegada.');
        if (c && c.correo === String(act.conductorCorreo || '').toLowerCase()) return fallar(`${c.nombre} ya es el conductor de este carro.`, 'vaCond');
        const otro = c ? tiene(c) : null;
        if (otro && otro.estado === 'en-uso') return fallar(`${c.nombre} tiene el ${otro.placa} en uso y todavía no ha llegado. Primero registra esa llegada.`, 'vaCond');
        const ops = [['mezclar', 'vehiculos', act.id, { conductor: c ? c.nombre : '', conductorCorreo: c ? c.correo : '', historial: paso(act, c ? `Asignado a ${c.nombre}` : 'Quedó sin conductor') }]];
        if (otro) ops.push(['mezclar', 'vehiculos', otro.id, { conductor: '', conductorCorreo: '', historial: paso(otro, `Quedó sin conductor: ahora ${c.nombre} tiene el ${act.placa}`) }]);
        return ops;
      } });
  }

  /* ---------- historial completo del carro ---------- */
  // Se arma en pantalla con datos que ya existen (historial del carro, entregas, novedades, tanqueos y reservas); no escribe nada nuevo.
  const LINEA_FILTROS = [['todo', 'Todo'], ['viajes', 'Viajes'], ['mtto', 'Mantenimiento y llantas'], ['novedades', 'Novedades'], ['combustible', 'Combustible'], ['papeles', 'Papeles y taller'], ['reservas', 'Reservas']];
  const LINEA_TIPO = { viajes: 'Viajes', mtto: 'Mantenimiento y llantas', novedades: 'Novedades', combustible: 'Combustible', papeles: 'Papeles y taller', reservas: 'Reservas', otros: 'Otros' };
  const msFecha = f => { const s = String(f == null ? '' : f).trim(), d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s), t = d ? new Date(+d[1], +d[2] - 1, +d[3], 12).getTime() : Date.parse(s); return Number.isFinite(t) ? t : 0; };
  /** Todos los pasos de la vida del carro: [{ fecha, titulo, quien, detalle, tipos }]. Las líneas «Salió con…» y «Llegó con…» del historial se dejan: salen de las entregas, que traen más datos. */
  function pasosDe(v) {
    const pasos = [], trs = tramosVeh(v.id);
    historial(v).filter(x => !/^(Salió|Llegó) con /.test(String(x.texto || ''))).forEach(x => {
      const t = String(x.texto || '');
      pasos.push({ fecha: x.fecha, titulo: t, quien: x.por, tipos: [/^(Mantenimiento hecho|Plan de mantenimiento)/.test(t) ? 'mtto' : /^(Actualizó los documentos|Entró al taller|Salió del taller)/.test(t) ? 'papeles' : 'otros'] });
    });
    entDe(v.id).forEach(e => {
      const sal = e.tipo === 'salida', res = e.reservaId ? resPorId(e.reservaId) : null, reu = e.reunionId ? reunionPorId(e.reunionId) : null;
      pasos.push({ fecha: e.fecha, titulo: `${sal ? 'Salió con' : 'Llegó con'} ${e.conductor || 'sin nombre'}`, quien: e.por, tipos: ['viajes'],
        detalle: [km(e.km), res ? 'viaje a ' + res.destino : reu ? 'viaje a la ' + reu.comunidad : '', e.combustible ? 'combustible ' + e.combustible : '', e.con ? `${sal ? 'entregó' : 'recibió'} ${e.con}` : '', e.observaciones].filter(Boolean).join(' · ') });
    });
    novDe(v.id).forEach(n => {
      const tipo = TIPO_NOV[n.tipo] || 'Otro', tipos = ['novedades'].concat(['llanta', 'mantenimiento'].includes(n.tipo) ? ['mtto'] : []);
      pasos.push({ fecha: n.fecha, titulo: `Novedad: ${tipo}`, quien: n.reporta, tipos, detalle: [n.descripcion, km(n.km)].filter(Boolean).join(' · ') });
      if (n.revisada) pasos.push({ fecha: n.revisadaEn || n.fecha, titulo: `Novedad revisada: ${tipo}`, quien: n.revisadaPor, tipos, detalle: [num(n.costo) ? 'costó ' + A().cop(n.costo) : '', n.nota ? 'nota: ' + n.nota : ''].filter(Boolean).join(' · ') });
    });
    tanDe(v.id).forEach(t => {
      const x = trs.find(y => y.t.id === t.id);
      pasos.push({ fecha: t.fecha, titulo: `Tanqueo: ${A().cop(t.valor)}`, quien: t.por, tipos: ['combustible'],
        detalle: [`${nGal(t.galones)} galones${t.lleno === false ? ' (no llenó el tanque)' : ''}`, km(t.km), x ? `rindió ${nKmGal(x.kmGal)} km por galón${x.raro ? ' (consumo raro)' : ''}` : ''].filter(Boolean).join(' · ') });
    });
    // Reservas de este carro que se aprobaron (y las que luego se cancelaron). Quien solo conduce ve las suyas.
    reservas().filter(r => r.vehiculoId === v.id && ['aprobada', 'cancelada'].includes(r.estado) && (!esConductor() || esMiaRes(r) || r.conductor === persona().nombre)).forEach(r => {
      const det = [`para el ${A().fechaCorta(r.fecha)}${r.hora ? ', ' + r.hora : ''}`, r.conductor ? 'conductor ' + r.conductor : '', r.por ? 'pidió ' + r.por : ''].filter(Boolean).join(' · ');
      if (r.decideEn) pasos.push({ fecha: r.decideEn, titulo: `Reserva aprobada: ${r.destino}`, quien: r.decidePor, tipos: ['reservas'], detalle: det });
      if (r.estado === 'cancelada') pasos.push({ fecha: r.canceladaEn || r.decideEn || r.fecha, titulo: `Reserva cancelada: ${r.destino}`, quien: r.canceladaPor, tipos: ['reservas'], detalle: det });
    });
    return pasos;
  }
  /** Quién ha tenido el carro: cada salida con su llegada, por conductor (veces, km recorridos y última vez). */
  function quienLoHaTenido(v) {
    const es = entDe(v.id).slice().sort((a, b) => msFecha(a.fecha) - msFecha(b.fecha)), viajes = []; let abierto = null;
    es.forEach(e => {
      if (e.tipo === 'salida') { abierto = { sal: e, lle: null }; viajes.push(abierto); }
      else if (e.tipo === 'llegada' && abierto) { abierto.lle = e; abierto = null; }
    });
    const por = new Map(), ultimo = viajes[viajes.length - 1];
    viajes.forEach(x => {
      const c = x.sal.conductor || 'Sin nombre', p = por.get(c) || { c, veces: 0, km: 0, ultima: x.sal.fecha, ahora: false };
      p.veces++;
      if (x.lle && num(x.lle.km) > num(x.sal.km)) p.km += num(x.lle.km) - num(x.sal.km);
      if (msFecha(x.sal.fecha) >= msFecha(p.ultima)) p.ultima = x.sal.fecha;
      if (x === ultimo && !x.lle && v.estado === 'en-uso') p.ahora = true;
      por.set(c, p);
    });
    return Array.from(por.values()).sort((a, b) => msFecha(b.ultima) - msFecha(a.ultima));
  }
  /** Los dos apartados de la hoja de vida: «Quién lo ha tenido» y «Historial completo» (filtros, orden, línea de tiempo y Excel). */
  function htmlHistorialCarro(v) {
    const App = A(), pasos = pasosDe(v), quien = quienLoHaTenido(v);
    const sel = lineaFiltro === 'todo' ? pasos : pasos.filter(p => p.tipos.includes(lineaFiltro));
    const r = App.lineaTiempo(`veh-${v.id}-${lineaFiltro}`, sel, { orden: lineaOrden, reiniciar: true });
    const cuantos = k => k === 'todo' ? pasos.length : pasos.filter(p => p.tipos.includes(k)).length;
    return `<div class="section-label">Quién lo ha tenido</div>` + (quien.length ? `<div class="list">${quien.map(x => `<div class="card"><span class="card-head"><span class="card-title">${esH(x.c)}</span>${x.ahora ? App.pill('Lo tiene ahora', 's-listo', 'listo') : ''}</span>
        <span class="facts"><span>${x.veces} ${x.veces === 1 ? 'vez' : 'veces'}</span><span>${x.km ? esH(km(x.km)) + ' recorridos' : 'sin llegada todavía'}</span><span>última vez ${esH(cuandoFue(x.ultima))}</span></span></div>`).join('')}</div>` : '<p class="meta">Todavía nadie ha salido con este carro.</p>')
      + `<div class="section-label">Historial completo</div>
        <div class="filtros-barra">
          ${window.UI.filtroDesp({ etiqueta: 'Mostrar', id: 'vehHistMostrarSel', aria: 'Filtrar el historial', actual: lineaFiltro, attrs: `data-accion-sel="lineafiltro" data-veh="${esH(v.id)}"`, ops: LINEA_FILTROS.map(([k, t]) => ({ k, t, n: cuantos(k) })) })}
          ${window.UI.selectDesp({ etiqueta: 'Orden', id: 'vehHistOrdenSel', aria: 'Orden del historial', actual: lineaOrden, attrs: `data-accion-sel="lineaorden" data-veh="${esH(v.id)}"`, ops: [{ k: 'nuevo', t: 'Lo más nuevo primero' }, { k: 'viejo', t: 'Desde el comienzo' }] })}
        </div>
        <p class="meta" role="status">${r.total ? `${r.total} ${r.total === 1 ? 'registro' : 'registros'}${r.primera ? ' desde el ' + esH(r.primera) : ''}` : 'Sin registros en este filtro.'}</p>
        ${r.ol}`
      + (esAdmin() || soloVer() ? `<div class="barra-botones">${boton('excelhist', 'Bajar el historial en Excel', 'excel', v.id, 'small', ` data-veh="${esH(v.id)}"`)}</div>` : '');
  }
  /** Excel con todo el historial del carro (sin filtro) y quién lo ha tenido. Solo lee. */
  async function excelHistorial(v, b) {
    if (b) b.disabled = true;
    try {
      const gen = `Generado el ${A().hoyISO()}.`;
      const filas = pasosDe(v).sort((a, c) => msFecha(c.fecha) - msFecha(a.fecha))
        .map(p => ({ Fecha: fechaExcel(p.fecha), Tipo: p.tipos.map(k => LINEA_TIPO[k]).join(', '), Qué: p.titulo, Quién: p.quien || '', Detalle: p.detalle || '' }));
      const quien = quienLoHaTenido(v).map(x => ({ Conductor: x.c, Veces: x.veces, 'Km recorridos': x.km, 'Última vez': fechaExcel(x.ultima), 'Lo tiene ahora': x.ahora ? 'Sí' : 'No' }));
      await window.Excel.descargar({ archivo: `Historial ${v.placa} ${A().hoyISO()}`, hojas: [
        window.Excel.deObjetos('Historial', `Historial del ${v.placa}`, `Todo lo que ha pasado con el carro, de lo más nuevo a lo más viejo. ${gen}`, filas),
        window.Excel.deObjetos('Quién lo ha tenido', `Quién ha tenido el ${v.placa}`, `Cada conductor con sus salidas. ${gen}`, quien)] });
      A().toast('Listo: Excel descargado');
    } catch (e) { A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.'); }
    finally { if (b) b.disabled = false; }
  }
  /** Filtro, orden y Excel del historial: se repinta la hoja de vida en el mismo lugar. */
  function historialAccion(b, valorSel) {
    const v = vehPorId(b.dataset.veh); if (!v) return;
    const acc = b.dataset.accionSel || b.dataset.accion;
    const val = valorSel != null ? valorSel : b.dataset.id;
    if (acc === 'excelhist') { excelHistorial(v, b); return; }
    if (acc === 'lineafiltro' && LINEA_FILTROS.some(([k]) => k === val)) lineaFiltro = val;
    else if (acc === 'lineaorden') lineaOrden = val === 'viejo' ? 'viejo' : 'nuevo';
    const sh = $('shVeh').querySelector('.sheet'), arriba = sh ? sh.scrollTop : 0;
    ver(v);
    if (sh) sh.scrollTop = arriba;
    const igual = $('veCampos').querySelector(`select[data-accion-sel="${acc}"]`) || Array.from($('veCampos').querySelectorAll('[data-accion]')).find(x => x.dataset.accion === acc && x.dataset.id === val);
    if (igual) { try { igual.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* ---------- hoja de vida ---------- */
  function ver(v) {
    v = A().detallePersona(v);
    const App = A(), st = EST[v.estado] || ['Sin estado', 'none'];
    const tans = tanDe(v.id).slice().reverse(), trs = tramosVeh(v.id), rd = rendimiento(trs), cm = costosDe(v, A().hoyISO().slice(0, 8) + '01', finDeMes(A().hoyISO().slice(0, 7)));
    const ns = novDe(v.id), es = entDe(v.id).slice(0, 6).map(A().detallePersona);
    if (lineaVeh !== v.id) { lineaVeh = v.id; lineaFiltro = 'todo'; lineaOrden = 'nuevo'; }
    const bts = [];
    // Reservas que vienen (aprobadas, con el carro ya puesto) y el aviso de un problema grave sin revisar.
    const proximas = reservas().filter(r => r.vehiculoId === v.id && r.estado === 'aprobada' && String(r.fecha) >= A().hoyISO() && !llegoRes(r)).map(A().detallePersona).sort(porFecha).slice(0, 5);
    const pendRev = reporteSinRevisar(v);
    const htmlProx = (pendRev ? `<div class="aviso peligro" role="alert"><span><b>Este carro no debe salir:</b> tiene un problema reportado en la revisión que nadie ha revisado (${esH(String(pendRev.descripcion).slice(PREFIJO_REV.length).trim().slice(0, 120))}). Se revisa en Novedades.</span></div>` : '')
      + (proximas.length ? `<div class="section-label">Reservas próximas (${proximas.length})</div><ul class="necesidades-l">${proximas.map(r => `<li><span class="nf-t"><b>${esH(A().fechaCorta(r.fecha))}, ${esH(r.hora)} · ${esH(r.destino)}</b><span class="meta">Conductor: ${esH(r.conductor || 'sin asignar')} · pidió ${esH(r.por)}</span></span></li>`).join('')}</ul>` : '');
    if (puedeReportar()) { bts.push(boton('novedad', 'Reportar novedad', 'aviso', v.id, 'small')); bts.push(boton('tanqueo', 'Registrar tanqueo', 'gasolina', v.id, 'small')); }
    if (puedeSacar(v) && v.estado === 'disponible') bts.push(boton('salida', 'Registrar salida', 'llave', v.id, 'primary small'));
    if (v.estado === 'en-uso' && puedeSacar(v)) bts.push(boton('llegada', 'Registrar llegada', 'llave', v.id, 'primary small'));
    if (esTransporte()) {
      bts.push(boton('docs', 'Actualizar SOAT y técnico', 'calendario', v.id, 'small'));
      bts.push(boton('estado', v.estado === 'en-taller' ? 'Salió del taller' : 'Mandar al taller', '', v.id, 'ghost small'));
      if (v.estado !== 'en-uso') bts.push(boton('asignar', 'Cambiar conductor', 'persona', v.id, 'ghost small'));
    }
    const fotosDe = e => LADOS.map(([k, t]) => { const f = foto(e.fotos && e.fotos[k]); return f ? `<img class="ent-foto" src="${esH(f)}" alt="${esH(t)} (${esH(e.placa)})">` : archivada(e.fotos?.[k], t); }).join('');
    abrir({ titulo: `${v.placa} · ${v.marca} ${v.modelo}`, sub: `${v.anio}${v.color ? ' · ' + v.color : ''}`,
      campos: `<div class="row">${App.pill(st[0], st[1])}${pillSede(v)}</div>${htmlProx}
        <dl class="datos"><dt>Sede</dt><dd>${esH(sedeDe(v))}</dd><dt>Conductor asignado</dt><dd>${esH(v.conductor || 'Sin conductor')}</dd><dt>Kilometraje</dt><dd>${esH(km(v.km))}</dd></dl>
        <div class="docs">${docPill('SOAT', v.soat)}${docPill('Técnico-mecánica', v.tecno)}</div>
        ${bts.length ? `<div class="tarea-pie">${bts.join('')}</div>` : ''}
        <div class="section-label">Plan de mantenimiento (${mttosDe(v).length})</div>${mttosDe(v).length ? `<div class="list">${mttosDe(v).map(m => tarjetaMtto({ v, m, e: estMtto(m, v) }, false)).join('')}</div>` : '<p class="meta">Este carro todavía no tiene plan de mantenimiento.</p>'}${esTransporte() && mttosDe(v).length < 10 ? `<div class="tarea-pie">${boton('mttonuevo', 'Agregar tarea al plan', 'mas', v.id, 'small')}</div>` : ''}
        <div class="section-label">${verPesos() ? 'Combustible y costo' : 'Combustible'} (${tans.length} ${tans.length === 1 ? 'tanqueo' : 'tanqueos'})</div>
        <dl class="datos"><dt>Rinde</dt><dd>${trs.length ? esH(nKmGal(rd.kmGal)) + ' km por galón' : 'Falta calcularlo'}</dd>${verPesos() ? `<dt>Combustible</dt><dd>${trs.length ? esH(App.cop(Math.round(rd.costoKm))) + ' por km' : 'Con dos tanques llenos seguidos se calcula'}</dd><dt>Costo este mes</dt><dd>${esH(App.cop(cm.total))} <span class="meta">(novedades ${esH(App.cop(cm.nov))}, mantenimientos ${esH(App.cop(cm.mtt))}, combustible ${esH(App.cop(cm.comb))})</span></dd>` : ''}</dl>
        ${tans.length ? `<div class="list">${tans.slice(0, 4).map(t => tarjetaTanqueo(t, trs.find(x => x.t.id === t.id))).join('')}</div>${tans.length > 4 ? `<p class="meta">Los últimos 4 de ${tans.length}. Todos están en Tanqueos.</p>` : ''}` : '<p class="meta">Todavía no hay tanqueos de este carro.</p>'}
        <div class="section-label">Novedades (${ns.length})</div>${ns.length ? `<div class="list">${ns.map(tarjetaNovedad).join('')}</div>` : '<p class="meta">Sin novedades.</p>'}
        <div class="section-label">Salidas y llegadas</div>${es.length ? `<ul class="necesidades-l">${es.map(e => `<li><span class="nf-cab"><span class="nf-t"><b>${e.tipo === 'salida' ? 'Salida' : 'Llegada'} · ${esH(km(e.km))}</b><span class="meta">${esH(e.conductor)} · ${e.tipo === 'salida' ? 'entregó' : 'recibió'} ${esH(e.con)} · ${esH(cuandoFue(e.fecha))} · combustible ${esH(e.combustible)}</span>${e.observaciones ? `<span class="meta">${esH(e.observaciones)}</span>` : ''}</span>${Object.values(e.revision || {}).every(Boolean) ? App.pill('Revisión bien', 's-disco', 'check') : App.pill('Con problemas', 's-peligro', 'aviso')}</span><span class="meta rev-res">Críticos: ${esH(textoRevision(e.revision).criticos)} · Otros: ${esH(textoRevision(e.revision).otros)}</span><div class="fotos-fila">${fotosDe(e)}</div>${window.UI.notaFoto(e.fotoInfo, e.servidorEn)}</li>`).join('')}</ul>` : '<p class="meta">Todavía no hay salidas registradas.</p>'}
        ${htmlHistorialCarro(v)}` });
    accion.volverA = v.id;
  }

  /* ---------- eventos ---------- */
  $('vehSecciones').addEventListener('click', e => {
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
    const ci = e.target.closest('[data-cuadre-ir="vehiculos"]');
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
    if (si && SEDES.includes(si.dataset.sedeIr)) { seccion = 'carros'; filtroSede = si.dataset.sedeIr; A().S.filtro.vehiculos = ''; A().pintarTodo(); return; }
    const p = e.target.closest('[data-periodo]');
    if (p) { periodo = p.dataset.periodo; A().pintarTodo(); return; }
    const g = e.target.closest('[data-agrupar]');
    if (g) { if (AGRUPAR.some(([k]) => k === g.dataset.agrupar)) { agrupar = g.dataset.agrupar; guardarAgrupar(agrupar); } A().pintarTodo(); return; }
    const b = e.target.closest('[data-accion]'); if (!b) return;
    if (b.dataset.accion === 'excelveh') { excelVehiculos(b); return; }
    if (b.dataset.accion === 'informe') { abrirInforme(); return; }
    if (['lineafiltro', 'lineaorden', 'excelhist'].includes(b.dataset.accion)) { historialAccion(b); return; }
    const id = b.dataset.id, v = vehPorId(id), n = D().novedades.find(x => x.id === id), rs = resPorId(id);
    const desde = $('veCampos').contains(b) && accion ? accion.volverA : '';
    const mapa = {
      ver: () => v && ver(v),
      filtroveh: () => { const s = A().S; s.filtro.vehiculos = !id || s.filtro.vehiculos === id ? '' : id; if (b.dataset.modo === 'todo') { buscar = ''; filtroSede = 'todas'; } A().pintarTodo(); return true; },
      novedad: () => puedeReportar() ? novedad(v) : null,
      tanqueo: () => puedeReportar() ? tanqueo(v) : null,
      edtan: () => null,
      bortan: () => null,
      revisar: () => n && !n.revisada && esAdmin() ? revisar(n) : null,
      docs: () => v && esTransporte() ? docs(v) : null,
      estado: () => v && esTransporte() ? estado(v) : null,
      asignar: () => v && esTransporte() ? asignar(v) : null,
      mttohecho: () => v && esTransporte() ? mttoHecho(v, b.dataset.mtto) : null,
      mttonuevo: () => v && esTransporte() && mttosDe(v).length < 10 ? mttoNuevo(v) : null,
      mttoquitar: () => v && esTransporte() ? mttoQuitar(v, b.dataset.mtto) : null,
      mttoeditar: () => v && esTransporte() ? mttoEditar(v, b.dataset.mtto) : null,
      revtodo: () => accion && accion.esSalida !== undefined ? (document.querySelectorAll('#veCampos input[name^="vr_"][value="bien"]').forEach(r => { r.checked = true; }), alCambiarRevision(), true) : null,
      revlimpiar: () => accion && accion.esSalida !== undefined ? (document.querySelectorAll('#veCampos input[name^="vr_"]').forEach(r => { r.checked = false; }), alCambiarRevision(), true) : null,
      irpunto: () => {
        const hechos = revisionMarcada(), k = (REVISION.find(([x]) => !(x in hechos)) || [])[0], r = k && document.querySelector(`#veCampos input[name="vr_${k}"]`);
        if (!r) return true;
        try { r.closest('.rev-fila').scrollIntoView({ block: 'center' }); } catch (e) { /* sin desplazar */ }
        r.focus(); return true;
      },
      salida: () => v && v.estado === 'disponible' && puedeSacar(v) ? entrega(v, 'salida', b.dataset.viaje, b.dataset.reserva) : null,
      llegada: () => v && v.estado === 'en-uso' && puedeSacar(v) ? entrega(v, 'llegada', b.dataset.viaje, b.dataset.reserva) : null,
      pedircarro: () => puedePedirCarro() ? (pedirCarro(), true) : null,
      aprobares: () => rs && rs.estado === 'pedida' && rs.fecha >= A().hoyISO() && esAdmin() && !esMiaRes(rs) ? (aprobarCarro(rs), true) : null,
      rechazares: () => rs && rs.estado === 'pedida' && esAdmin() && !esMiaRes(rs) ? (rechazarCarro(rs), true) : null,
      cancelares: () => rs && cancelable(rs) ? (cancelarReserva(rs), true) : null
    };
    const fn = mapa[b.dataset.accion]; if (!fn) return;
    if (fn() === null) { A().toast('Eso ya cambió o no te toca. Revisa otra vez.'); return; }
    // Si se abrió desde la hoja de vida, al terminar se vuelve a ella.
    if (desde && accion) accion.volver = desde;
  }
  /* ---------- visor de fotos a pantalla completa (recibos, novedades y las 5 fotos de salida o llegada) ---------- */
  let visor = null;
  function cerrarVisor() {
    if (!visor) return;
    document.removeEventListener('keydown', visor.tecla, true);
    // Primero se oculta (así comun.js lo da por cerrado: quita el fondo inerte y la marca «con-hoja») y justo después se quita de la página.
    const el = visor.el; el.hidden = true; queueMicrotask(() => el.remove());
    const foco = visor.antes; visor = null; try { if (foco && foco.isConnected) foco.focus({ preventScroll: true }); } catch (e) { /* sin foco */ } }
  function abrirVisor(fotos, i) {
    cerrarVisor();
    const el = document.createElement('div'); el.className = 'visor'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Foto a pantalla completa');
    const varias = fotos.length > 1;
    el.innerHTML = `<button type="button" class="visor-x" data-v="x" aria-label="Cerrar la foto">${window.ico('x')}</button>${varias ? `<button type="button" class="visor-n visor-ant" data-v="ant" aria-label="Foto anterior">‹</button><button type="button" class="visor-n visor-sig" data-v="sig" aria-label="Foto siguiente">›</button>` : ''}<img class="visor-img" alt=""><p class="visor-pie" role="status"></p>`;
    document.body.appendChild(el);
    const img = el.querySelector('.visor-img'), pie = el.querySelector('.visor-pie');
    const poner = k => { visor.i = (k + fotos.length) % fotos.length; img.src = fotos[visor.i].src; img.alt = fotos[visor.i].alt; pie.textContent = `${fotos[visor.i].alt}${varias ? ` · ${visor.i + 1} de ${fotos.length}` : ''}`; };
    // Escape y las flechas son del visor: no cierran ni mueven lo que hay detrás.
    const tecla = ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrarVisor(); }
      else if (varias && ev.key === 'ArrowRight') { ev.preventDefault(); ev.stopPropagation(); poner(visor.i + 1); }
      else if (varias && ev.key === 'ArrowLeft') { ev.preventDefault(); ev.stopPropagation(); poner(visor.i - 1); }
    };
    visor = { el, tecla, i: i, antes: document.activeElement };
    document.addEventListener('keydown', tecla, true);
    el.addEventListener('click', ev => { const b = ev.target.closest('[data-v]'); if (b && b.dataset.v === 'ant') poner(visor.i - 1); else if (b && b.dataset.v === 'sig') poner(visor.i + 1); else if (!ev.target.closest('.visor-img')) cerrarVisor(); });
    poner(i); el.querySelector('.visor-x').focus();
  }
  // Tocar una foto de un recibo, de una novedad o de una salida o llegada la abre grande; las de una misma salida van una tras otra.
  const alTocarFoto = e => {
    const im = e.target.closest && e.target.closest('img.nov-foto, img.factura, img.ent-foto'); if (!im) return;
    const grupo = im.classList.contains('ent-foto') && im.parentElement ? Array.from(im.parentElement.querySelectorAll('img.ent-foto')) : [im];
    abrirVisor(grupo.map(x => ({ src: x.src, alt: x.alt })), Math.max(0, grupo.indexOf(im)));
  };
  $('vehContenido').addEventListener('click', alTocarFoto);
  $('veCampos').addEventListener('click', alTocarFoto);
  $('vehContenido').addEventListener('click', alTocar);
  $('vehContenido').addEventListener('keydown', e => { const t = e.target; if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('[role="button"][data-sede-ir]')) { e.preventDefault(); t.click(); } });
  $('veCampos').addEventListener('click', e => { if (e.target.closest('[data-accion]')) alTocar(e); });
  $('veCampos').addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-tomar]'); if (b) tomarFoto(b.dataset.tomar); });
  $('veCampos').addEventListener('change', alEscogerFoto);
  $('veCampos').addEventListener('change', e => {
    if (e.target.matches && e.target.matches('input[type="radio"][name^="vr_"]')) { alCambiarRevision(); return; }
    const hs = e.target.closest('select[data-accion-sel]');
    if (hs) historialAccion(hs, hs.value);
  });
  // El buscador repinta 300 ms después de la última tecla y deja el cursor donde estaba.
  const buscarLuego = UI.retardar(() => {
    const q = $('qVeh'), pos = q ? q.selectionStart : 0, seguia = !!q && document.activeElement === q;
    pintar();
    const n = $('qVeh'); if (n && seguia && $('shVeh').hidden) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} }
  }, 300);
  $('vehContenido').addEventListener('input', e => { if (e.target.id === 'qVeh') { buscar = e.target.value; buscarLuego(); } });
  $('vehContenido').addEventListener('change', e => {
    const ss = e.target.closest('select[data-sede-sel]');
    if (ss) {
      if (ss.value === 'todas' || SEDES.includes(ss.value)) { filtroSede = ss.value; A().pintarTodo(); }
      const n = $('vehContenido').querySelector('select[data-sede-sel]'); if (n) n.focus();
      return;
    }
    const ag = e.target.closest('select[data-agrupar-sel]');
    if (ag) {
      if (AGRUPAR.some(([k]) => k === ag.value)) { agrupar = ag.value; guardarAgrupar(agrupar); A().pintarTodo(); }
      const n = $('vehContenido').querySelector('select[data-agrupar-sel]'); if (n) n.focus();
      return;
    }
    const fv = e.target.closest('select[data-filtroveh-sel]');
    if (fv) {
      A().S.filtro.vehiculos = fv.value || ''; A().pintarTodo();
      const n = $('vehContenido').querySelector('select[data-filtroveh-sel]'); if (n) n.focus();
      return;
    }
    const rp = e.target.closest('select[data-periodo-sel]');
    if (rp) {
      periodo = rp.value; A().pintarTodo();
      const n = $('vehContenido').querySelector('select[data-periodo-sel]'); if (n) n.focus();
      return;
    }
    const ps = e.target.closest('select[data-res-persel]');
    if (ps) {
      // El período del Resumen es una lista desplegable: escoger una opción hace lo mismo que el botón de antes.
      perRes = ps.value; A().pintarTodo();
      const n = $('vehContenido').querySelector('select[data-res-persel]'); if (n) n.focus();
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
  $('veForm').addEventListener('submit', e => { e.preventDefault(); guardar(); });

  /* ---------- base de datos en Excel (excel-bd.js): Transporte agrega carros nuevos (de su sede, salvo «todasSedes») ---------- */
  const cfgVehiculos = () => ({
    clave: 'vehiculos', hoja: 'Carros', titulo: 'Base de datos: carros', sub: 'Una fila por carro', archivo: 'Base de datos Carros',
    acciones: ['Agregar'], puedeSubir: esTransporte, puedeBajar: puedeInforme, puedeEliminar: () => false,   // Transporte agrega carros nuevos de su sede; nadie los cambia ni elimina desde el Excel
    columnas: [
      { t: 'Placa', k: 'placa', clave: true, obligatoria: true, fija: true, unico: true, normaliza: v => String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, ''), mayus: true, max: 10, ancho: 12, ayuda: 'Placa del vehículo (ej. ABC 123). Obligatorio en una fila nueva; no cambia en carros ya registrados.' },
      { t: 'Sede', k: 'sede', lista: SEDES, ancho: 14, ayuda: 'Escoge de la lista (Bogotá, Riohacha o Guamal).' },
      { t: 'Marca', k: 'marca', obligatoria: true, max: 30, ancho: 16 }, { t: 'Modelo', k: 'modelo', obligatoria: true, max: 40, ancho: 18 },
      { t: 'Año', k: 'anio', tipo: 'entero', min: 1990, max: 2100, obligatoria: true, ayuda: 'Solo números enteros entre 1990 y 2100, sin puntos ni signos. Obligatorio en una fila nueva.' }, { t: 'Color', k: 'color', max: 20, ancho: 14 },
      { t: 'Kilometraje', k: 'km', tipo: 'entero', min: 0, obligatoria: true, ayuda: 'Solo números enteros, sin puntos ni signos (nunca menor al actual). Obligatorio en una fila nueva.' },
      { t: 'SOAT vence', k: 'soat', tipo: 'fecha', obligatoria: true, vence: true, ayuda: 'Fecha de vencimiento del SOAT: día/mes/año. Obligatorio en una fila nueva.' },
      { t: 'Técnico-mecánica vence', k: 'tecno', tipo: 'fecha', obligatoria: true, vence: true, ayuda: 'Fecha de vencimiento de la técnico-mecánica: día/mes/año. Obligatorio en una fila nueva.' },
      { t: 'Conductor', k: 'conductor', gris: true, ancho: 22 }, { t: 'Estado', k: 'estado', gris: true, ancho: 14 }],
    resumen: [
      { t: 'Por estado', col: 'estado', valores: Object.values(EST).map(x => x[0]) },
      { t: 'Por sede', col: 'sede', valores: SEDES }
    ],
    filas: () => D().vehiculos.slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa))).map(v => ({ id: v.id, v: { placa: v.placa, sede: sedeDe(v), marca: v.marca, modelo: v.modelo, anio: v.anio, color: v.color || '', km: num(v.km), soat: v.soat || '', tecno: v.tecno || '', conductor: v.conductor || '', estado: (EST[v.estado] || [v.estado])[0] } })),
    ejemplo: { placa: 'XYZ 789', sede: 'Bogotá', marca: 'Toyota', modelo: 'Hilux', anio: 2024, color: 'Blanco', km: 0, soat: '2027-06-30', tecno: '2027-06-30' },
    ayuda: [['Carro nuevo', 'Queda «Disponible». Obligatorios: Placa, Marca, Modelo, Año, Kilometraje y las fechas en que vencen el SOAT y la técnico-mecánica.'],
      ['Qué se puede cambiar', 'Marca, modelo, año, color, kilometraje (nunca hacia atrás) y las fechas de los documentos. La placa no cambia. El conductor y el estado se mueven con las salidas y llegadas, en la app.'],
      ['Eliminar', 'Solo si el carro no está en uso y no tiene salidas, llegadas ni novedades registradas.']],
    revisar: (x, { nuevo, ex }) => {
      if (nuevo && !/^[A-Z0-9][A-Z0-9 -]{3,8}[A-Z0-9]$/.test(String(x.v.placa))) x.errores.push('Placa: letras y números, por ejemplo «ABC 123».');
      if (nuevo && !veTodasSedes() && sedeDe(x.v) !== sedeDe(persona())) x.errores.push(`Sede: solo puedes agregar carros de ${sedeDe(persona())}.`);
      if (!nuevo && ex && x.v.km < num(ex.v.km)) x.errores.push(`Kilometraje: no puede bajar (hoy tiene ${num(ex.v.km)}).`);
    },
    bloqueaEliminar: id => {
      const v = D().vehiculos.find(z => z.id === id);
      if (!v) return 'Ese carro ya no existe.';
      if (v.estado === 'en-uso') return 'Está en uso: espera a que llegue.';
      if (D().entregas.some(e => e.vehiculoId === id) || D().novedades.some(n => n.vehiculoId === id)) return 'Tiene salidas, llegadas o novedades registradas: se guardan como rastro.';
      if (D().tanqueos.some(t => t.vehiculoId === id)) return 'Tiene tanqueos registrados (con sus recibos): se guardan como rastro.';
      if (reservas().some(r => r.vehiculoId === id)) return 'Tiene reservas de carro: se guardan como rastro.';
      if (D().necesidades.some(n => n.vehiculoId === id || (Array.isArray(n.vehiculos) && n.vehiculos.some(x => x && x.vehiculoId === id)))) return 'Está asignado a una reunión o a un viaje: se guarda como rastro.';
      return null;
    },
    opsAgregar: x => [['set', 'vehiculos', 've-' + String(x.v.placa).toLowerCase().replace(/[^a-z0-9]/g, ''), { placa: x.v.placa, sede: sedeDe(x.v), marca: x.v.marca, modelo: x.v.modelo, anio: x.v.anio, color: x.v.color, conductor: '', conductorCorreo: '', km: x.v.km, soat: x.v.soat, tecno: x.v.tecno, estado: 'disponible',
      historial: [{ fecha: ahora(), texto: 'Se registró desde el Excel', por: persona().nombre }] }]],
    opsCambiar: x => { const v = D().vehiculos.find(z => z.id === x.id); return v ? [['mezclar', 'vehiculos', v.id, Object.assign({}, x.datos, { historial: (Array.isArray(v.historial) ? v.historial : []).concat([{ fecha: ahora(), texto: 'Datos cambiados desde el Excel', por: persona().nombre }]) })]] : []; },
    opsEliminar: x => [['borrar', 'vehiculos', x.id]]
  });
  window.ExcelBD.conectar($('vehContenido'), { vehiculos: cfgVehiculos }, () => pintar());

  /* ---------- informe para la reunión (informes.js): solo Transporte (autoriza), Jefe y Gerente ---------- */
  function construirInforme({ periodo: per, sede }) {
    const App = A(), Inf = window.Informes;
    const sedeReal = veTodasSedes() ? (SEDES.includes(sede) ? sede : 'Todas') : sedeDe(persona());
    const enSede = x => sedeReal === 'Todas' || sedeDe(x) === sedeReal;
    const vehs = D().vehiculos.filter(enSede).slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa)));
    const idsVeh = new Set(vehs.map(v => v.id));
    const fCol = f => Inf.fechaCol(f);
    const enR = (f, r) => { const d = fCol(f); return !!d && d >= r.desde && d <= r.hasta; };
    const ant = per.anterior;
    const hoyC = Inf.hoyCol();

    const viajesTodos = viajesHechos().filter(x => idsVeh.has(x.v.id));
    const salPer = viajesTodos.filter(x => enR(x.salida.fecha, per));
    const salAnt = viajesTodos.filter(x => enR(x.salida.fecha, ant));
    const llegPer = D().entregas.filter(e => idsVeh.has(e.vehiculoId) && e.tipo === 'llegada' && enR(e.fecha, per));
    const sinLlegPer = salPer.filter(x => !x.llegada).length;
    const kmPer = salPer.reduce((s, x) => s + x.km, 0);
    const kmAnt = salAnt.reduce((s, x) => s + x.km, 0);

    const usoFlota = (lista, r) => {
      const ds = Inf.diasEn(r.desde, r.hasta);
      if (!vehs.length || !ds) return { pct: null, carroDias: 0, posibles: 0 };
      const pares = new Set();
      lista.forEach(x => { const d = fCol(x.salida.fecha); if (d) pares.add(x.v.id + '|' + d); });
      const posibles = vehs.length * ds;
      return { pct: Math.round((pares.size / posibles) * 100), carroDias: pares.size, posibles };
    };
    const usoPer = usoFlota(salPer, per), usoAnt = usoFlota(salAnt, ant);

    const nDisp = vehs.filter(v => v.estado === 'disponible').length;
    const nUso = vehs.filter(v => v.estado === 'en-uso').length;
    const nTaller = vehs.filter(v => v.estado === 'en-taller').length;

    const tansTodos = D().tanqueos.filter(t => idsVeh.has(t.vehiculoId));
    const tanPer = tansTodos.filter(t => enR(t.fecha, per)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const galPer = tanPer.reduce((s, t) => s + num(t.galones), 0);
    const combPer = tanPer.reduce((s, t) => s + num(t.valor), 0);
    const tramosMapa = new Map(), tramosPer = [];
    vehs.forEach(v => tramosVeh(v.id).forEach(x => { tramosMapa.set(x.t.id, x); if (enR(x.t.fecha, per)) tramosPer.push({ v, x }); }));
    const tramosRarosPer = tramosPer.filter(y => y.x.raro);

    // Novedades de carros de esta sede (igual que la pantalla Resumen: novedades sin carro van aparte).
    const novsCarros = D().novedades.filter(n => idsVeh.has(n.vehiculoId));
    const novsSinCarro = D().novedades.filter(n => !vehPorId(n.vehiculoId) && enSede(n));
    const novNuevas = novsCarros.filter(n => enR(n.fecha, per)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const novNuevasAnt = novsCarros.filter(n => enR(n.fecha, ant));
    const novSinCarroPer = novsSinCarro.filter(n => enR(n.fecha, per));
    const novResueltas = novsCarros.filter(n => n.revisada && enR(n.revisadaEn || n.fecha, per));
    const novAbiertas = novsCarros.filter(n => !n.revisada).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const tiemposRes = novResueltas.map(n => {
      const a = msFecha(n.fecha), b = msFecha(n.revisadaEn);
      return a && b && b >= a ? (b - a) / 86400000 : null;
    }).filter(x => x != null);
    const promResDias = tiemposRes.length ? Math.round((tiemposRes.reduce((s, x) => s + x, 0) / tiemposRes.length) * 10) / 10 : null;

    const resTodas = reservas().filter(enSede);
    const resPer = resTodas.filter(r => enR(r.en || r.fecha, per)).sort((a, b) => porFecha(b, a));
    const resAnt = resTodas.filter(r => enR(r.en || r.fecha, ant));
    const resAprob = resPer.filter(r => r.estado === 'aprobada').length;
    const resRech = resPer.filter(r => r.estado === 'rechazada').length;
    const resPend = resPer.filter(r => r.estado === 'pedida').length;

    // Fallas críticas del período (solo las ocurridas en el período; las abiertas de otros períodos van en Alertas).
    const revCritNovsPer = novsCarros.filter(n => String(n.descripcion || '').startsWith(PREFIJO_REV) && enR(n.fecha, per));
    const revCritNovsAbiertas = novsCarros.filter(n => String(n.descripcion || '').startsWith(PREFIJO_REV) && !n.revisada);
    const revCritEnts = D().entregas.filter(e => idsVeh.has(e.vehiculoId) && enR(e.fecha, per) && REV_CRITICOS.some(([k]) => e.revision && e.revision[k] === false));
    const revCritTotal = revCritNovsPer.length + revCritEnts.length;
    const revCritAnt = novsCarros.filter(n => String(n.descripcion || '').startsWith(PREFIJO_REV) && enR(n.fecha, ant)).length
      + D().entregas.filter(e => idsVeh.has(e.vehiculoId) && enR(e.fecha, ant) && REV_CRITICOS.some(([k]) => e.revision && e.revision[k] === false)).length;

    // Documentos vencidos o que vencen en los próximos 30 días (foto de hoy).
    const docsAlerta = [];
    vehs.forEach(v => [['soat', 'SOAT'], ['tecno', 'técnico-mecánica']].forEach(([k, nombre]) => {
      const e = estDoc(v[k]), d = dias(v[k]);
      if (e !== 'ok') docsAlerta.push({ v, k, nombre, e, d, fecha: v[k] || '' });
    }));
    docsAlerta.sort((a, b) => (a.d == null ? -9999 : a.d) - (b.d == null ? -9999 : b.d));

    // Mantenimientos del plan vencidos o próximos.
    const mttosAlerta = vehs.flatMap(v => mttosDe(v).map(m => ({ v, m, e: estMtto(m, v) }))).filter(x => x.e.est !== 'ok')
      .sort((a, b) => (a.e.est === b.e.est ? String(a.v.placa).localeCompare(String(b.v.placa)) : a.e.est === 'vencido' ? -1 : 1));

    // Km y salidas por conductor en el período.
    const mapaN = mapaNombres(), nomK = nombrePorClave(), condMap = new Map();
    salPer.forEach(x => {
      const k = claveConductor(x.salida.conductorCorreo, x.salida.conductor, mapaN) || 'sin';
      const nombre = k === 'sin' ? 'Sin conductor anotado' : (nomK.get(k) || String(x.salida.conductor || '').trim() || k);
      const e = condMap.get(k) || { nombre, sede: sedeDe(x.v), salidas: 0, km: 0, problemas: 0 };
      e.salidas++; e.km += x.km; if (x.problemas) e.problemas++;
      condMap.set(k, e);
    });
    const porConductor = Array.from(condMap.values()).sort((a, b) => b.km - a.km || b.salidas - a.salidas || a.nombre.localeCompare(b.nombre, 'es'));

    // Resumen y costo total por carro en el período (misma fórmula que la pantalla Resumen: combustible + novedades + mantenimientos).
    const porCarro = vehs.map(v => {
      const mv = salPer.filter(x => x.v.id === v.id);
      const mt = tanPer.filter(t => t.vehiculoId === v.id);
      const mn = novNuevas.filter(n => n.vehiculoId === v.id);
      const c = costosDe(v, per.desde, per.hasta);
      const rd = rendimiento(tramosVeh(v.id).filter(x => enR(x.t.fecha, per)));
      return { v, salidas: mv.length, km: mv.reduce((s, x) => s + x.km, 0), tanqueos: mt.length, galones: mt.reduce((s, t) => s + num(t.galones), 0),
        comb: c.comb, nov: c.nov, mtt: c.mtt, total: c.total, novedades: mn.length, abiertas: novAbiertas.filter(n => n.vehiculoId === v.id).length,
        kmGal: rd.kmGal, costoKm: rd.costoKm };
    });
    const costoTotalPer = porCarro.reduce((s, x) => s + x.total, 0);
    const costoCombPer = porCarro.reduce((s, x) => s + x.comb, 0);
    const costoNovPer = porCarro.reduce((s, x) => s + x.nov, 0);
    const costoMttPer = porCarro.reduce((s, x) => s + x.mtt, 0);
    const costoTotalAnt = vehs.reduce((s, v) => s + costosDe(v, ant.desde, ant.hasta).total, 0);
    const sinSalirDisp = porCarro.filter(x => x.salidas === 0 && x.v.estado !== 'en-taller');
    const enTallerLista = porCarro.filter(x => x.v.estado === 'en-taller');

    // 1. Lo más importante de la semana / período (3 a 5 frases concretas)
    const resumen = [];
    const difSal = salPer.length - salAnt.length;
    const cmpSal = salAnt.length === 0 && salPer.length > 0 ? 'sin salidas en el período anterior'
      : difSal === 0 ? 'igual que el período anterior' : `${Math.abs(difSal)} ${difSal > 0 ? 'más' : 'menos'} que el período anterior`;
    resumen.push(`Salieron ${salPer.length} ${salPer.length === 1 ? 'vez' : 'veces'} los carros (${cmpSal}), recorrieron ${km(kmPer)} y el uso de flota fue del ${usoPer.pct != null ? usoPer.pct + ' %' : '—'}.`);
    resumen.push(`El costo total de los carros fue ${App.cop(costoTotalPer)} (${App.cop(costoCombPer)} en combustible, ${App.cop(costoNovPer)} en novedades y ${App.cop(costoMttPer)} en mantenimientos)${tramosRarosPer.length ? `, con ${tramosRarosPer.length} tanqueo${tramosRarosPer.length === 1 ? '' : 's'} de consumo raro` : ''}.`);
    if (sinSalirDisp.length || enTallerLista.length) {
      const partes = [];
      if (sinSalirDisp.length) partes.push(`no salieron ${sinSalirDisp.map(x => x.v.placa).join(', ')}`);
      if (enTallerLista.length) partes.push(`sigue${enTallerLista.length === 1 ? '' : 'n'} en taller ${enTallerLista.map(x => x.v.placa).join(', ')} (fuera de servicio)`);
      resumen.push(`De los ${vehs.length} carros (${nDisp} disponibles, ${nUso} en uso y ${nTaller} en taller): ${partes.join(' y ')}.`);
    } else {
      resumen.push(`Todos los ${vehs.length} carros de la flota estuvieron en servicio (${nDisp} disponibles y ${nUso} en uso hoy).`);
    }
    if (novAbiertas.length || novNuevas.length) {
      resumen.push(`Se reportaron ${novNuevas.length} ${novNuevas.length === 1 ? 'novedad nueva' : 'novedades nuevas'}, se resolvieron ${novResueltas.length} y siguen ${novAbiertas.length} abiertas hoy${promResDias != null ? ` (cierre promedio: ${promResDias.toLocaleString('es-CO')} días)` : ''}.`);
    }
    if (docsAlerta.length) {
      const p0 = docsAlerta[0];
      const dTxt = p0.d == null ? 'no tiene fecha anotada' : p0.d < 0 ? `venció hace ${-p0.d} días y no debería salir` : p0.d === 0 ? 'vence hoy' : `vence en ${p0.d} días`;
      resumen.push(`Falta atender ${docsAlerta.length} ${docsAlerta.length === 1 ? 'documento' : 'documentos'}: el ${p0.v.placa} tiene ${p0.nombre} (${dTxt}).`);
    } else {
      resumen.push('Todos los carros tienen el SOAT y la técnico-mecánica al día hoy.');
    }

    // 2. Cifras clave (8 tarjetas: 7 del período + 1 foto de hoy, cada una con su explicación)
    const pl = (n, u, p) => `${n} ${n === 1 ? u : p}`;
    const nDocVenc = docsAlerta.filter(x => x.e === 'vencido').length;
    const nDocPronto = docsAlerta.filter(x => x.e === 'pronto').length;
    const cifras = [
      { k: 'salidas', t: 'Salidas de carros', tipo: 'periodo', valor: salPer.length, antes: salAnt.length, formato: 'entero', subirEsMalo: false,
        semaforo: salPer.length > 0 ? 'verde' : 'naranja',
        detalle: `${pl(llegPer.length, 'llegada', 'llegadas')}${sinLlegPer ? ` · ${sinLlegPer} sin llegada` : ''}`,
        explicacion: 'Cantidad de viajes iniciados en el período con salida registrada.' },
      { k: 'km', t: 'Kilómetros recorridos', tipo: 'periodo', valor: kmPer, antes: kmAnt, formato: 'km', subirEsMalo: false,
        semaforo: kmPer > 0 ? 'verde' : 'naranja',
        detalle: porConductor.length ? `Líder: ${porConductor[0].nombre} (${km(porConductor[0].km)})` : 'Sin recorridos cerrados',
        explicacion: 'Kilómetros sumados entre la salida y la llegada de los viajes del período.' },
      { k: 'uso', t: 'Uso de flota', tipo: 'periodo', valor: usoPer.pct, antes: usoAnt.pct, formato: 'porcentaje', subirEsMalo: false,
        semaforo: usoPer.pct == null ? 'naranja' : usoPer.pct >= 15 ? 'verde' : usoPer.pct > 0 ? 'naranja' : 'rojo',
        detalle: `${usoPer.carroDias} de ${usoPer.posibles} días-carro · ${nTaller} en taller hoy`,
        explicacion: usoPer.pct != null ? `De cada 100 días-carro disponibles del período, ${usoPer.pct} tuvieron al menos una salida.` : 'No hay carros en esta vista para calcular el uso.' },
      { k: 'costo', t: 'Costo total de los carros', tipo: 'periodo', valor: costoTotalPer, antes: costoTotalAnt, formato: 'dinero', subirEsMalo: true,
        semaforo: tramosRarosPer.length ? 'rojo' : (costoTotalAnt > 0 && costoTotalPer > costoTotalAnt * 1.25) ? 'naranja' : 'verde',
        detalle: `Combustible ${App.cop(costoCombPer)} (${pl(tanPer.length, 'tanq.', 'tanq.')}, ${nGal(galPer)} gal) · nov. ${App.cop(costoNovPer)} · mtto. ${App.cop(costoMttPer)}`,
        explicacion: 'Suma combustible, novedades con costo y mantenimientos hechos de los carros en el período.' },
      { k: 'novedades', t: 'Novedades del período', tipo: 'periodo', valor: novNuevas.length, antes: novNuevasAnt.length, formato: 'entero', subirEsMalo: true,
        semaforo: novAbiertas.length >= 3 ? 'rojo' : novAbiertas.length > 0 ? 'naranja' : 'verde',
        detalle: `${pl(novResueltas.length, 'resuelta', 'resueltas')} · ${pl(novAbiertas.length, 'abierta hoy', 'abiertas hoy')}${novSinCarroPer.length ? ` · +${novSinCarroPer.length} sin carro` : ''}${promResDias != null ? ` · prom. ${promResDias.toLocaleString('es-CO')} d` : ''}`,
        explicacion: 'Reportes de daños o novedades de los carros creados durante el período.' },
      { k: 'reservas', t: 'Reservas del período', tipo: 'periodo', valor: resPer.length, antes: resAnt.length, formato: 'entero', subirEsMalo: false,
        semaforo: resPend > 0 ? 'naranja' : 'verde',
        detalle: `${pl(resAprob, 'aprobada', 'aprobadas')} · ${pl(resRech, 'rechazada', 'rechazadas')} · ${resPend} por aprobar`,
        explicacion: 'Solicitudes de carro para viajes fuera de reuniones pedidas en el período.' },
      { k: 'criticas', t: 'Fallas críticas de revisión', tipo: 'periodo', valor: revCritTotal, antes: revCritAnt, formato: 'entero', subirEsMalo: true,
        semaforo: revCritTotal > 0 || revCritNovsAbiertas.length > 0 ? 'rojo' : 'verde',
        detalle: revCritTotal ? `${pl(revCritTotal, 'falla', 'fallas')} en el período${revCritNovsAbiertas.length ? ` · ${revCritNovsAbiertas.length} abierta${revCritNovsAbiertas.length === 1 ? '' : 's'} hoy` : ''}` : (revCritNovsAbiertas.length ? `0 en el período · ${revCritNovsAbiertas.length} abierta${revCritNovsAbiertas.length === 1 ? '' : 's'} de antes` : 'Sin fallas críticas en el período'),
        explicacion: 'Revisiones del período con daño en frenos, llantas, luces o dirección («no debía salir»).' },
      { k: 'documentos', t: 'Documentos por vencer o vencidos (hoy)', tipo: 'hoy', valor: docsAlerta.length, antes: null, formato: 'entero', subirEsMalo: true,
        semaforo: docsAlerta.some(x => x.e === 'vencido' || x.e === 'sin') ? 'rojo' : docsAlerta.length ? 'naranja' : 'verde',
        detalle: `${pl(nDocVenc, 'vencido', 'vencidos')} · ${nDocPronto} por vencer en ≤ 30 días`,
        explicacion: 'SOAT y técnico-mecánica vencidos, sin fecha o por vencer en los próximos 30 días a hoy.' }
    ];

    // 3. Gráficas SVG con frase de lectura debajo
    const ORDEN_DIAS = [[3, 'Miércoles'], [4, 'Jueves'], [5, 'Viernes'], [6, 'Sábado'], [0, 'Domingo'], [1, 'Lunes'], [2, 'Martes']];
    const cuentaDia = new Map(ORDEN_DIAS.map(([d]) => [d, 0]));
    const salidasDia = new Map(ORDEN_DIAS.map(([d]) => [d, []]));
    salPer.forEach(x => {
      const f = fCol(x.salida.fecha);
      if (!f) return;
      const [yy, mm, dd] = f.split('-').map(Number);
      const dw = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay();
      cuentaDia.set(dw, (cuentaDia.get(dw) || 0) + 1);
      salidasDia.get(dw).push(x);
    });
    const datosDia = ORDEN_DIAS.map(([d, t]) => ({ t, n: cuentaDia.get(d) || 0, items: salidasDia.get(d).slice().sort((a, b) => String(a.salida.fecha).localeCompare(String(b.salida.fecha))) }));
    // «Ver detalle» de cada barra: qué salidas o qué carros hay detrás (los mismos registros con que se contó la barra).
    const nomCond = x => {
      const k = claveConductor(x.salida.conductorCorreo, x.salida.conductor, mapaN) || 'sin';
      return k === 'sin' ? 'Sin conductor anotado' : (nomK.get(k) || String(x.salida.conductor || '').trim() || k);
    };
    const filaSalida = x => ({
      titulo: `${x.v.placa} · ${nomCond(x)}`,
      sub: [App.fechaHora(x.salida.fecha), x.reunion ? '→ ' + x.reunion : '', x.llegada ? '' : 'sin llegada registrada'].filter(Boolean).join(' · '),
      valor: x.llegada ? km(x.km) : '', n: 1
    });
    const filaSalidaKm = x => Object.assign(filaSalida(x), { n: x.km });
    const EST_TXT = { disponible: 'Disponible', 'en-uso': 'En uso', 'en-taller': 'En taller' };
    const filaCarro = v => ({ titulo: `${v.placa} · ${v.marca || ''} ${v.modelo || ''}`.trim(), sub: [`Sede ${sedeDe(v)}`, v.conductor || 'Sin conductor asignado'].join(' · '), valor: EST_TXT[v.estado] || '', n: 1 });
    const sedeCons = sedeReal === 'Todas' ? '' : sedeReal;
    const consPer = tipo => () => () => abrirConsultarCon({ per: 'fechas', desde: per.desde, hasta: per.hasta, valores: { sede: sedeCons, tipo } });
    const topDia = datosDia.slice().sort((a, b) => b.n - a.n)[0];
    const lecturaDia = salPer.length
      ? `El día con más salidas fue ${topDia.t.toLowerCase()} con ${pl(topDia.n, 'salida', 'salidas')} (${Math.round((topDia.n / salPer.length) * 100)} % del total de ${salPer.length}).`
      : 'No se registraron salidas de carros en este período.';
    const pctDisp = vehs.length ? Math.round((nDisp / vehs.length) * 100) : 0;
    const lecturaEst = vehs.length
      ? `Hoy ${nDisp} de ${pl(vehs.length, 'carro está', 'carros están')} disponibles (${pctDisp} %), ${nUso} en uso y ${nTaller} en taller${enTallerLista.length ? ` (${enTallerLista.map(x => x.v.placa).join(', ')})` : ''}.`
      : 'No hay carros registrados en esta vista.';
    const graficas = [
      { titulo: 'Salidas por día de la semana', tipo: 'barras', formato: 'entero', lectura: lecturaDia, datos: datosDia,
        unidad: ['salida', 'salidas'], fila: filaSalida, consultar: consPer('salidas'),
        resumen: items => `${pl(items.length, 'salida', 'salidas')} · ${km(items.reduce((t, x) => t + x.km, 0))}` },
      { titulo: 'Carros por estado actual (hoy)', tipo: 'barras', formato: 'entero', lectura: lecturaEst,
        unidad: ['carro', 'carros'], fila: filaCarro,
        datos: [
          { t: 'Disponible', n: nDisp, tono: 'verde', items: vehs.filter(v => v.estado === 'disponible') },
          { t: 'En uso', n: nUso, tono: 'azul', items: vehs.filter(v => v.estado === 'en-uso') },
          { t: 'En taller', n: nTaller, tono: 'naranja', items: vehs.filter(v => v.estado === 'en-taller') }
        ] }
    ];
    if (sedeReal === 'Todas') {
      const salSede = SEDES.map(s => { const items = salPer.filter(x => sedeDe(x.v) === s); return { t: s, n: items.length, items }; });
      const haySalSede = salSede.some(x => x.n > 0);
      const datosSede = haySalSede ? salSede : SEDES.map(s => { const items = vehs.filter(v => sedeDe(v) === s); return { t: s, n: items.length, items }; });
      const topS = datosSede.slice().sort((a, b) => b.n - a.n)[0];
      const totS = datosSede.reduce((s, x) => s + x.n, 0);
      const lectS = totS
        ? (haySalSede
          ? `La mayor actividad estuvo en ${topS.t} con ${pl(topS.n, 'salida', 'salidas')} (${Math.round((topS.n / totS) * 100)} % del total).`
          : `No hubo salidas en el período; la mayoría de carros están en ${topS.t} (${topS.n} de ${totS}).`)
        : 'Sin carros registrados en las sedes.';
      graficas.push({
        titulo: haySalSede ? 'Salidas por sede' : 'Carros por sede (hoy)',
        tipo: 'barras', formato: 'entero', lectura: lectS, datos: datosSede,
        unidad: haySalSede ? ['salida', 'salidas'] : ['carro', 'carros'], fila: haySalSede ? filaSalida : filaCarro,
        consultar: haySalSede ? (d => () => abrirConsultarCon({ per: 'fechas', desde: per.desde, hasta: per.hasta, valores: { sede: d.t, tipo: 'salidas' } })) : null,
        resumen: haySalSede ? (items => `${pl(items.length, 'salida', 'salidas')} · ${km(items.reduce((t, x) => t + x.km, 0))}`) : null
      });
    } else if (porConductor.length) {
      const topC = porConductor[0];
      const lectC = kmPer > 0
        ? `Quien más kilómetros recorrió fue ${topC.nombre}: ${km(topC.km)} (${Math.round((topC.km / kmPer) * 100)} % del total).`
        : `${topC.nombre} encabezó las salidas del período (${pl(topC.salidas, 'salida', 'salidas')}).`;
      graficas.push({
        titulo: 'Kilómetros por conductor', tipo: 'barras', formato: 'km', lectura: lectC,
        datos: porConductor.slice(0, 8).map(c => ({ t: c.nombre, n: c.km, items: salPer.filter(x => nomCond(x) === c.nombre) })),
        unidad: ['salida', 'salidas'], fila: filaSalidaKm, consultar: consPer('salidas'),
        resumen: items => `${pl(items.length, 'salida', 'salidas')} · ${km(items.reduce((t, x) => t + x.km, 0))}`
      });
    }

    // 4. Lo que se hizo
    const hecho = [];
    if (salPer.length) hecho.push(`Salidas y llegadas: ${salPer.length} salidas y ${llegPer.length} llegadas (${km(kmPer)} recorridos).`);
    if (porConductor.length) hecho.push(`Km por conductor: ${porConductor.slice(0, 6).map(c => `${c.nombre} (${km(c.km)}, ${c.salidas} ${c.salidas === 1 ? 'salida' : 'salidas'})`).join(' · ')}.`);
    if (tanPer.length) hecho.push(`Tanqueos: ${tanPer.length} registros, ${nGal(galPer)} galones por ${App.cop(combPer)}.`);
    if (costoMttPer) hecho.push(`Mantenimientos con costo en el período: ${App.cop(costoMttPer)}.`);
    if (novResueltas.length) hecho.push(`Novedades resueltas: ${novResueltas.length}${promResDias != null ? ` (en promedio ${promResDias.toLocaleString('es-CO')} días)` : ''}.`);
    if (resPer.length) hecho.push(`Reservas: ${pl(resPer.length, 'pedida', 'pedidas')} (${pl(resAprob, 'aprobada', 'aprobadas')}, ${pl(resRech, 'rechazada', 'rechazadas')}, ${resPend} por aprobar).`);
    if (sedeReal === 'Todas') {
      hecho.push(`Actividad por sede: ${SEDES.map(s => `${s} (${vehs.filter(v => sedeDe(v) === s).length} carros, ${salPer.filter(x => sedeDe(x.v) === s).length} salidas)`).join(' · ')}.`);
    }

    // 5. Pendiente y alertas (rojo = urgente, naranja = atención)
    const alertas = [];
    docsAlerta.forEach(x => {
      const rojo = x.e === 'vencido' || x.e === 'sin' || x.d <= 10;
      const dTxt = x.d == null ? 'sin fecha registrada' : x.d < 0 ? `venció hace ${-x.d} días (${App.fechaCorta(x.fecha)})` : x.d === 0 ? 'vence hoy' : `vence en ${x.d} días (${App.fechaCorta(x.fecha)})`;
      alertas.push({ nivel: rojo ? 'rojo' : 'naranja', txt: `${x.v.placa} (${sedeDe(x.v)}): ${x.nombre} ${dTxt}.` });
    });
    const revCritAlerta = Array.from(new Map(revCritNovsPer.concat(revCritNovsAbiertas).map(n => [n.id, n])).values());
    revCritAlerta.forEach(n => alertas.push({ nivel: 'rojo', txt: `${n.placa} (${sedeDe(n)}): falla crítica en revisión («no debía salir»): ${String(n.descripcion).slice(PREFIJO_REV.length).trim() || n.descripcion}.` }));
    revCritEnts.forEach(e => alertas.push({ nivel: 'rojo', txt: `${e.placa} (${sedeDe(e)}): salida o llegada del ${App.fechaCorta(e.fecha)} con falla crítica (${textoRevision(e.revision).criticos}).` }));
    novAbiertas.forEach(n => {
      const fN = fCol(n.fecha);
      const edad = fN ? Inf.diasEn(fN, hoyC) - 1 : 0;
      alertas.push({ nivel: edad > 7 ? 'rojo' : 'naranja', txt: `${n.placa} (${sedeDe(n)}): novedad abierta hace ${edad} ${edad === 1 ? 'día' : 'días'}: ${n.descripcion}.` });
    });
    tramosRarosPer.forEach(({ v, x }) => alertas.push({ nivel: 'rojo', txt: `${v.placa} (${sedeDe(v)}): consumo raro en tanqueo del ${App.fechaCorta(x.t.fecha)} (${nKmGal(x.kmGal)} km/gal frente a ${nKmGal(x.prom)} normal).` }));
    mttosAlerta.forEach(({ v, m, e }) => alertas.push({ nivel: e.est === 'vencido' ? 'rojo' : 'naranja', txt: `${v.placa} (${sedeDe(v)}): mantenimiento «${m.tarea}» (${e.texto}).` }));
    if (resPend) alertas.push({ nivel: 'naranja', txt: `Hay ${resPend} ${resPend === 1 ? 'reserva de carro' : 'reservas de carro'} por aprobar.` });

    // 6. Recomendaciones automáticas por reglas claras (3 a 6, con Quién y Por qué)
    const recomendaciones = [];
    const agregarRec = (txt, porque, quien) => { if (recomendaciones.length < 6) recomendaciones.push({ txt, porque, quien: quien || 'Transporte' }); };
    docsAlerta.slice(0, 2).forEach(x => {
      const dTxt = x.d == null ? 'no tiene fecha anotada' : x.d < 0 ? `venció hace ${-x.d} días (${App.fechaCorta(x.fecha)})` : `vence en ${x.d} días (${App.fechaCorta(x.fecha)})`;
      agregarRec(x.e === 'vencido' ? `Renovar de inmediato ${x.nombre} del ${x.v.placa} y mantenerlo sin salidas` : `Gestionar la renovación de ${x.nombre} del ${x.v.placa}`,
        `${x.nombre} de este carro (${sedeDe(x.v)}) ${dTxt}.`, 'Transporte');
    });
    if (revCritAlerta.length || revCritEnts.length) {
      const pCrit = revCritAlerta[0] ? revCritAlerta[0].placa : revCritEnts[0].placa;
      agregarRec(`Verificar la reparación del ${pCrit} antes de autorizar nuevas salidas`,
        'Presentó falla en puntos críticos de la revisión preoperacional («no debía salir»).', 'Transporte');
    }
    novAbiertas.forEach(n => {
      const fN = fCol(n.fecha);
      const edad = fN ? Inf.diasEn(fN, hoyC) - 1 : 0;
      if (edad > 7) agregarRec(`Revisar y cerrar la novedad abierta del ${n.placa}`, `Lleva ${edad} días sin revisar («${n.descripcion}»).`, 'Transporte');
    });
    if (tramosRarosPer.length) {
      const { v, x } = tramosRarosPer[0];
      agregarRec(`Revisar consumo de combustible y recibo del ${v.placa}`,
        `Rindió ${nKmGal(x.kmGal)} km/gal frente al promedio normal de ${nKmGal(x.prom)} km/gal (${App.cop(Math.round(x.costoKm))} por km).`, 'Transporte y Jefe');
    } else {
      const conCostoKm = porCarro.filter(x => x.costoKm > 0);
      if (conCostoKm.length >= 2) {
        const promCostoKm = conCostoKm.reduce((s, x) => s + x.costoKm, 0) / conCostoKm.length;
        const alto = conCostoKm.slice().sort((a, b) => b.costoKm - a.costoKm)[0];
        if (alto.costoKm > promCostoKm * 1.2) {
          agregarRec(`Auditar el consumo por km del ${alto.v.placa}`,
            `Su costo de combustible (${App.cop(Math.round(alto.costoKm))}/km) supera el promedio de la flota (${App.cop(Math.round(promCostoKm))}/km).`, 'Transporte y Jefe');
        }
      }
    }
    mttosAlerta.slice(0, 2).forEach(({ v, m, e }) => {
      agregarRec(`Programar ${m.tarea.toLowerCase()} del ${v.placa}`, `Según el plan de mantenimiento: ${e.texto}.`, 'Transporte');
    });
    if (sinSalirDisp.length) {
      agregarRec(`Revisar uso o asignación de ${sinSalirDisp.map(x => x.v.placa).join(', ')}`,
        `${sinSalirDisp.length === 1 ? 'No registró salidas' : 'No registraron salidas'} en todo el período (${per.etiqueta}).`, 'Transporte');
    }
    if (enTallerLista.length) {
      agregarRec(`Hacer seguimiento en taller a ${enTallerLista.map(x => x.v.placa).join(', ')}`,
        `${enTallerLista.length === 1 ? 'Sigue en taller' : 'Siguen en taller'} y fuera de servicio.`, 'Transporte');
    }

    // 7. Temas para decidir en la reunión (sacados de las alertas principales)
    const temas = alertas.slice(0, 5).map(a => a.txt);

    // 8. Anexo (resumen por carro con columna Sede; máximo 40 filas en PDF)
    const anexo = {
      titulo: 'Detalle de carros en el período',
      columnas: ['Placa', 'Sede', 'Estado', 'Conductor', 'Salidas', 'Km', 'Tanqueos', 'Combustible', 'Novedades', 'SOAT', 'Téc.-mec.'],
      filas: porCarro.map(x => [
        x.v.placa, sedeDe(x.v), (EST[x.v.estado] || [x.v.estado])[0], x.v.conductor || 'Sin asignar',
        x.salidas, x.km.toLocaleString('es-CO'), x.tanqueos, App.cop(x.comb), x.novedades,
        App.fechaCorta(x.v.soat) || 'Sin fecha', App.fechaCorta(x.v.tecno) || 'Sin fecha'
      ])
    };

    // 9. Hojas de detalle para el Excel (todo el período sin recorte)
    const subDet = `${per.etiqueta} · ${sedeReal === 'Todas' ? 'Todas las sedes' : 'Sede ' + sedeReal}. Datos de ejemplo.`;
    const hojasExcel = [
      window.Excel.deObjetos('Carros', 'Carros en el período', subDet, porCarro.map(x => ({
        Placa: x.v.placa, Sede: sedeDe(x.v), Carro: `${x.v.marca} ${x.v.modelo} ${x.v.anio}`, Estado: (EST[x.v.estado] || [x.v.estado])[0],
        Conductor: x.v.conductor || 'Sin asignar', Kilometraje: num(x.v.km), Salidas: x.salidas, 'Km recorridos': x.km,
        Tanqueos: x.tanqueos, Galones: Math.round(x.galones * 100) / 100, 'Costo combustible': x.comb,
        Novedades: x.novedades, 'Novedades abiertas': x.abiertas, 'Costo novedades': x.nov, 'Costo mantenimientos': x.mtt, 'Costo total': x.total,
        'Km por galón': x.kmGal ? Math.round(x.kmGal * 10) / 10 : '', 'SOAT vence': x.v.soat || '', 'Técnico-mecánica vence': x.v.tecno || ''
      }))),
      window.Excel.deObjetos('Salidas y llegadas', 'Salidas y llegadas del período', subDet, salPer.map(x => ({
        Placa: x.v.placa, Sede: sedeDe(x.v), Conductor: x.salida.conductor, Salió: fechaExcel(x.salida.fecha), 'Km salida': num(x.salida.km),
        Llegó: x.llegada ? fechaExcel(x.llegada.fecha) : 'Todavía no', 'Km llegada': x.llegada ? num(x.llegada.km) : '',
        'Km recorridos': x.km, Horas: x.horas, Revisión: x.problemas ? 'Con problemas' : 'Bien',
        'Críticos (salida)': textoRevision(x.salida.revision).criticos, Observaciones: [x.salida.observaciones, x.llegada && x.llegada.observaciones].filter(Boolean).join(' · ')
      }))),
      window.Excel.deObjetos('Tanqueos', 'Tanqueos del período', subDet, tanPer.map(t => {
        const x = tramosMapa.get(t.id);
        return { Fecha: fechaExcel(t.fecha), Placa: t.placa, Sede: sedeDe(t), Km: num(t.km), Galones: num(t.galones), Valor: num(t.valor),
          'Tanque lleno': t.lleno === false ? 'No' : 'Sí', 'Km por galón': x ? Math.round(x.kmGal * 10) / 10 : '',
          'Costo por km': x ? Math.round(x.costoKm) : '', 'Consumo raro': x ? (x.raro ? 'Sí' : 'No') : '', Registró: t.por };
      })),
      window.Excel.deObjetos('Novedades', 'Novedades del período', subDet, novNuevas.map(n => ({
        Fecha: fechaExcel(n.fecha), Placa: n.placa, Sede: sedeDe(n), Tipo: TIPO_NOV[n.tipo] || n.tipo, Descripción: n.descripcion,
        Km: num(n.km), Reportó: n.reporta, Costo: num(n.costo), Revisada: n.revisada ? 'Sí' : 'No', 'Revisó': n.revisadaPor || '', Nota: n.nota || ''
      }))),
      window.Excel.deObjetos('Reservas', 'Reservas del período', subDet, resPer.map(r => ({
        Fecha: r.fecha, Hora: r.hora, Sede: sedeDe(r), Destino: r.destino, Motivo: r.motivo, Pidió: r.por,
        Estado: ({ pedida: 'Por aprobar', aprobada: 'Aprobada', rechazada: 'Rechazada', cancelada: 'Cancelada' })[r.estado] || r.estado,
        Placa: r.placa || '', Conductor: r.conductor || '', 'Decidió': r.decidePor || ''
      }))),
      window.Excel.deObjetos('Por conductor', 'Km por conductor en el período', subDet, porConductor.map(c => ({
        Conductor: c.nombre, Sede: c.sede, Salidas: c.salidas, 'Km recorridos': c.km, 'Con problemas': c.problemas
      })))
    ];

    return { resumen, cifras, graficas, hecho, alertas, recomendaciones, temas, anexo, hojasExcel };
  }
  function abrirInforme() {
    if (!puedeInforme() || !window.Informes) return;
    const sedes = veTodasSedes() ? ['Todas'].concat(SEDES) : [sedeDe(persona())];
    window.Informes.abrir({ modulo: 'vehiculos', titulo: 'Vehículos', sedes, construir: construirInforme });
  }

  const normTxt = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const vehsPermitidos = () => {
    const vs = D().vehiculos;
    if (soloSuyo()) return vs.filter(esMiCarro);
    return veTodasSedes() ? vs : vs.filter(v => sedeDe(v) === sedeDe(persona()));
  };
  function escogerCarroEntrega(tipo, lista) {
    const sal = tipo === 'salida';
    abrir({
      titulo: sal ? 'Registrar salida' : 'Registrar llegada',
      sub: sal ? 'Escoge el carro disponible que va a salir.' : 'Escoge el carro que llegó.',
      campos: `<div class="list">${lista.map(v => `<button type="button" class="card" data-accion="${sal ? 'salida' : 'llegada'}" data-id="${esH(v.id)}"><span class="card-head"><span class="card-title"><span class="placa">${esH(v.placa)}</span> ${esH(v.marca)} ${esH(v.modelo)}</span>${A().pill((EST[v.estado] || [v.estado])[0], (EST[v.estado] || ['', 'none'])[1])}</span><span class="meta">${esH(v.conductor || 'Sin conductor')} · ${esH(km(v.km))}</span></button>`).join('')}</div>`
    });
  }
  function acciones() {
    if (!persona() || perm() === 'no') return [];
    const out = [];
    if (puedeReportar()) {
      out.push({ k: 'novedad', n: 'Reportar una novedad', ico: 'aviso', hacer: () => novedad() });
      out.push({ k: 'tanqueo', n: 'Registrar tanqueo', ico: 'gasolina', hacer: () => tanqueo() });
    }
    const sacables = (est) => vehsPermitidos().filter(v => v.estado === est && puedeSacar(v)).sort((a, b) => String(a.placa).localeCompare(String(b.placa)));
    const disp = sacables('disponible'), enUso = sacables('en-uso');
    if (disp.length) {
      out.push({ k: 'salida', n: 'Registrar salida', ico: 'llave', hacer: () => {
        const ls = sacables('disponible');
        if (!ls.length) { A().toast('No hay carros disponibles para salir.'); return; }
        if (ls.length === 1) entrega(ls[0], 'salida'); else escogerCarroEntrega('salida', ls);
      } });
    }
    if (enUso.length) {
      out.push({ k: 'llegada', n: 'Registrar llegada', ico: 'llave', hacer: () => {
        const ls = sacables('en-uso');
        if (!ls.length) { A().toast('No hay carros en uso para registrar llegada.'); return; }
        if (ls.length === 1) entrega(ls[0], 'llegada'); else escogerCarroEntrega('llegada', ls);
      } });
    }
    if (puedePedirCarro()) out.push({ k: 'pedircarro', n: 'Pedir un carro', ico: 'carro', hacer: () => pedirCarro() });
    return out;
  }
  function buscarGlobal(q) {
    if (!persona() || perm() === 'no' || esGerente()) return [];
    const qn = normTxt(q);
    if (!qn) return [];
    const qp = qn.replace(/[^a-z0-9]/g, ''), palabras = qn.split(' ');
    return vehsPermitidos()
      .filter(v => {
        const txt = normTxt([v.placa, v.conductor, v.marca, v.modelo].filter(Boolean).join(' '));
        const placaN = normTxt(v.placa).replace(/[^a-z0-9]/g, '');
        return palabras.every(w => txt.includes(w)) || (qp.length >= 2 && placaN.includes(qp));
      })
      .slice()
      .sort((a, b) => String(a.placa).localeCompare(String(b.placa)))
      .slice(0, 8)
      .map(v => ({
        titulo: `${v.placa} · ${v.marca} ${v.modelo}`.trim(),
        sub: [v.conductor || 'Sin conductor', (EST[v.estado] || [v.estado])[0], 'Sede ' + sedeDe(v)].filter(Boolean).join(' · '),
        ico: 'carro',
        abrir: () => {
          const act = vehPorId(v.id);
          if (A().irA) A().irA('vehiculos', 'carros');
          else irSeccion('carros');
          if (act) ver(act);
        }
      }));
  }

  window.Vehiculos = Object.freeze({ pintar, resumen, libresPara, tramosDe, informe: construirInforme, secciones, seccion: seccionActual, irSeccion, acciones, buscar: buscarGlobal });
})();
