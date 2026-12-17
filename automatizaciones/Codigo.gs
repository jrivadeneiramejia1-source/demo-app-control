/* automatizaciones/Codigo.gs — Apps Script de automatizaciones de la app Control.
   Corre gratis en Google (aunque el PC esté apagado) con la cuenta robot propia:
     robot.automatizaciones@example.com  (UID guardado a mano en ajustes/automatizaciones).

   Funciones principales y sus activadores (todo en hora de Colombia, America/Bogota):
     - enviarCorreos()        cada 5 minutos: lee la cola «correos» (máx. 30 por vuelta), valida el destinatario
                              contra los perfiles activos (o personas de prueba si están activas), envía correo HTML
                              con botón «Revisar en la app» y marca enviado o error (reintenta 3 veces).
     - recordatoriosDiarios() 7 a. m. lunes a sábado: un solo correo por persona con lo atrasado que le toca.
     - resumenSemanal()       martes 3 p. m.: semana miércoles–martes (igual que los informes de la app) a Jefe,
                              Gerentes y cada coordinador de proyecto (solo sus proyectos).
     - alertaPresupuesto()    diario (8 a. m.): avisa al cruzar 80 % y 100 % del presupuesto sin repetir (colección «alertas»).
     - copiarASheets()        cada hora: 11 pestañas sin cédulas, firmas, fotos ni tokens + pestaña «Registro» +
                              copia diaria «Historial AAAA-MM-DD» en Drive (guarda los últimos 30).
     - probarTodo()           comprueba las Propiedades del script, la entrada del robot y el acceso a Sheets.
     - instalar() / desinstalar() crean o borran todos los activadores.

   Propiedades del script (Configuración del proyecto > Propiedades del script; nunca en el código):
     CLAVE_ROBOT, CORREO_ROBOT, API_KEY_FIREBASE, PROYECTO, URL_APP, SHEET_ID,
     DESTINO_PRUEBA (opcional; en la demo desvía todo correo aquí con «Para: <original>» en el asunto),
     REMITENTE_NOMBRE (opcional; por defecto «Control»),
     CARPETA_HISTORIAL_ID (opcional; carpeta de Drive para los archivos «Historial AAAA-MM-DD»).
   Pasos completos: ver automatizaciones/LEEME.md. */

const COL_MS = 5 * 3600000;
const MAX_CORREOS_VUELTA = 30;
const MAX_INTENTOS = 3;
const MAX_HISTORIAL_DRIVE = 30;
const CARPETA_HISTORIAL_NOMBRE = 'Control - Historial';
const REGEX_PRUEBA = /^(gerente|jefe|admin|equipos|soporte|compras|coordcompras|coordproyecto|asistente|carros|conductor|logistica|profesional|administrativo|colaborador|financiero|consulta)\.[a-z.]+@example\.com$/;
const DEMO_ROLES = {
  jefe: ['jefe.carolina.castillo@example.com'],
  gerenteGeneral: ['gerente.oscar.munoz@example.com'],
  gerentes: ['gerente.oscar.munoz@example.com', 'gerente.santiago.valencia@example.com', 'gerente.alejandro.giraldo@example.com'],
  coordcompras: ['coordcompras.mauricio.giraldo@example.com'],
  compras: ['compras.fredy.torres@example.com'],
  bodega: ['asistente.andres.beltran@example.com']
};
const HECHAS_COMPRA = ['comprado', 'recibido', 'sin-autorizar'];
const ABIERTAS_COMPRA = ['pedido', 'por-proyecto', 'por-gerente', 'autorizado', 'comprado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/* ---------- configuración ---------- */

function leerConfig(requeridas) {
  const props = PropertiesService.getScriptProperties();
  const cfg = {
    CLAVE_ROBOT: String(props.getProperty('CLAVE_ROBOT') || '').trim(),
    CORREO_ROBOT: String(props.getProperty('CORREO_ROBOT') || '').trim(),
    API_KEY_FIREBASE: String(props.getProperty('API_KEY_FIREBASE') || '').trim(),
    PROYECTO: String(props.getProperty('PROYECTO') || '').trim(),
    URL_APP: String(props.getProperty('URL_APP') || '').trim(),
    SHEET_ID: String(props.getProperty('SHEET_ID') || '').trim(),
    DESTINO_PRUEBA: String(props.getProperty('DESTINO_PRUEBA') || '').trim(),
    REMITENTE_NOMBRE: String(props.getProperty('REMITENTE_NOMBRE') || 'Control').trim() || 'Control',
    CARPETA_HISTORIAL_ID: String(props.getProperty('CARPETA_HISTORIAL_ID') || '').trim()
  };
  const faltan = (requeridas || []).filter(k => !cfg[k]);
  if (faltan.length) {
    throw new Error('Faltan propiedades del script: ' + faltan.join(', ') + ' (Configuración del proyecto > Propiedades del script).');
  }
  return cfg;
}

function normalizarUrl(base, enlace) {
  const b = String(base || '').trim().replace(/#.*$/, '');
  const e = String(enlace || '').trim();
  if (!b) return e || '#/';
  const sep = b.endsWith('/') || !e || e.startsWith('#') ? '' : '/';
  return b + sep + (e || '#/inicio');
}

/* ---------- fechas en hora de Colombia (America/Bogota, UTC-5) ---------- */

function dos(n) {
  return String(n).padStart(2, '0');
}

function ahoraDe(fechaRef) {
  if (fechaRef instanceof Date && !isNaN(fechaRef.getTime())) return fechaRef;
  if (typeof fechaRef === 'string' && fechaRef) {
    const t = Date.parse(fechaRef);
    if (isFinite(t)) return new Date(t);
  }
  return new Date();
}

function fechaCol(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'string') {
    const s = v.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const t = Date.parse(s);
    if (!isFinite(t)) return '';
    const c = new Date(t - COL_MS);
    return c.getUTCFullYear() + '-' + dos(c.getUTCMonth() + 1) + '-' + dos(c.getUTCDate());
  }
  const ms = v instanceof Date ? v.getTime() : (typeof v === 'number' ? v : NaN);
  if (!isFinite(ms)) return '';
  const c = new Date(ms - COL_MS);
  return c.getUTCFullYear() + '-' + dos(c.getUTCMonth() + 1) + '-' + dos(c.getUTCDate());
}

function fechaHoraCol(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim())) {
    const p = v.trim().split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  const ms = v instanceof Date ? v.getTime() : (typeof v === 'number' ? v : Date.parse(String(v)));
  if (!isFinite(ms)) return '';
  const c = new Date(ms - COL_MS);
  const h = c.getUTCHours();
  const ampm = h < 12 ? 'a. m.' : 'p. m.';
  return dos(c.getUTCDate()) + '/' + dos(c.getUTCMonth() + 1) + '/' + c.getUTCFullYear()
    + ' ' + dos(h % 12 || 12) + ':' + dos(c.getUTCMinutes()) + ' ' + ampm;
}

function utcDe(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}

function isoUtc(d) {
  return d.getUTCFullYear() + '-' + dos(d.getUTCMonth() + 1) + '-' + dos(d.getUTCDate());
}

function sumarDias(iso, n) {
  const d = utcDe(iso);
  if (!d) return '';
  d.setUTCDate(d.getUTCDate() + n);
  return isoUtc(d);
}

function diaSemanaCol(iso) {
  const d = utcDe(iso);
  return d ? d.getUTCDay() : 0;
}

function diasEntre(desdeIso, hastaIso) {
  const a = utcDe(desdeIso);
  const b = utcDe(hastaIso);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/** Semana de la reunión (miércoles a martes) igual que informes.js.
    Un martes devuelve del miércoles pasado (hoy - 6) hasta hoy martes (7 días completos).
    Un miércoles devuelve la semana cerrada anterior (miércoles -7 a martes -1). */
function semanaReunion(hoyIso) {
  const dow = diaSemanaCol(hoyIso);
  let desde, hasta;
  if (dow === 3) {
    desde = sumarDias(hoyIso, -7);
    hasta = sumarDias(hoyIso, -1);
  } else {
    const desdeMier = (dow - 3 + 7) % 7;
    desde = sumarDias(hoyIso, -desdeMier);
    hasta = hoyIso;
  }
  const a = utcDe(desde);
  const b = utcDe(hasta);
  const dA = DIAS_SEM[a.getUTCDay()] + ' ' + a.getUTCDate();
  const dB = DIAS_SEM[b.getUTCDay()] + ' ' + b.getUTCDate();
  const mA = MESES[a.getUTCMonth()];
  const mB = MESES[b.getUTCMonth()];
  const yA = a.getUTCFullYear();
  const yB = b.getUTCFullYear();
  let etiqueta;
  if (yA === yB && a.getUTCMonth() === b.getUTCMonth()) {
    etiqueta = 'Del ' + dA + ' al ' + dB + ' de ' + mB + ' de ' + yB;
  } else if (yA === yB) {
    etiqueta = 'Del ' + dA + ' de ' + mA + ' al ' + dB + ' de ' + mB + ' de ' + yB;
  } else {
    etiqueta = 'Del ' + dA + ' de ' + mA + ' de ' + yA + ' al ' + dB + ' de ' + mB + ' de ' + yB;
  }
  return { desde, hasta, etiqueta };
}

/* ---------- formato ---------- */

function num(v) {
  const n = Number(v);
  return isFinite(n) ? n : 0;
}

function cop(n) {
  const v = Math.round(num(n));
  const signo = v < 0 ? '-' : '';
  const abs = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return signo + '$ ' + abs;
}

function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function recorta(t, max) {
  const s = String(t == null ? '' : t).trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/* ---------- Firebase Auth y API REST de Firestore ---------- */

function entrar(cfg) {
  const url = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(cfg.API_KEY_FIREBASE);
  const r = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({ email: cfg.CORREO_ROBOT, password: cfg.CLAVE_ROBOT, returnSecureToken: true })
  });
  const j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200 || !j.idToken) {
    throw new Error('No pudo entrar la cuenta robot: ' + ((j.error && j.error.message) || r.getResponseCode()));
  }
  return j.idToken;
}

function sesionRobot(cfg) {
  return { cfg, token: entrar(cfg) };
}

function decodificarValor(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) {
    return Array.isArray(v.arrayValue.values) ? v.arrayValue.values.map(decodificarValor) : [];
  }
  if ('mapValue' in v) {
    return decodificarMapa(v.mapValue.fields || {});
  }
  return null;
}

function decodificarMapa(fields) {
  const out = {};
  Object.keys(fields || {}).forEach(k => { out[k] = decodificarValor(fields[k]); });
  return out;
}

function decodificarDoc(d) {
  if (!d || !d.name) return null;
  const partes = String(d.name).split('/');
  const obj = decodificarMapa(d.fields || {});
  obj.id = partes[partes.length - 1];
  return obj;
}

function codificarValor(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    if (!isFinite(v)) return { integerValue: '0' };
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) {
    return { arrayValue: { values: v.map(codificarValor) } };
  }
  if (typeof v === 'object') {
    return { mapValue: { fields: codificarMapa(v) } };
  }
  return { stringValue: String(v) };
}

function codificarMapa(obj) {
  const fields = {};
  Object.keys(obj || {}).forEach(k => {
    if (obj[k] !== undefined) fields[k] = codificarValor(obj[k]);
  });
  return fields;
}

function pedirFirestore(ses, metodo, ruta, payload) {
  const base = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(ses.cfg.PROYECTO) + '/databases/(default)/documents/';
  const hacer = () => {
    const opts = {
      method: metodo,
      contentType: 'application/json',
      muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ses.token }
    };
    if (payload !== undefined) opts.payload = JSON.stringify(payload);
    return UrlFetchApp.fetch(base + ruta, opts);
  };
  let r = hacer();
  if (r.getResponseCode() === 401) {
    ses.token = entrar(ses.cfg);
    r = hacer();
  }
  return r;
}

function listarColeccion(ses, col) {
  const out = [];
  let pageToken = '';
  for (let p = 0; p < 50; p++) {
    const q = '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    const r = pedirFirestore(ses, 'get', encodeURIComponent(col) + q);
    const code = r.getResponseCode();
    if (code === 404) break;
    if (code !== 200) {
      throw new Error('Error al leer ' + col + ' (' + code + '): ' + r.getContentText().slice(0, 200));
    }
    const j = JSON.parse(r.getContentText() || '{}');
    (j.documents || []).forEach(d => {
      const dec = decodificarDoc(d);
      if (dec) out.push(dec);
    });
    if (!j.nextPageToken) break;
    pageToken = j.nextPageToken;
  }
  return out;
}

function leerDoc(ses, ruta) {
  const r = pedirFirestore(ses, 'get', ruta);
  const code = r.getResponseCode();
  if (code === 404) return null;
  if (code !== 200) {
    throw new Error('Error al leer ' + ruta + ' (' + code + '): ' + r.getContentText().slice(0, 200));
  }
  return decodificarDoc(JSON.parse(r.getContentText() || '{}'));
}

function guardarDoc(ses, ruta, datos, camposPatch) {
  let query = '';
  if (Array.isArray(camposPatch) && camposPatch.length) {
    query = '?' + camposPatch.map(c => 'updateMask.fieldPaths=' + encodeURIComponent(c)).join('&');
  }
  const r = pedirFirestore(ses, 'patch', ruta + query, { fields: codificarMapa(datos) });
  const code = r.getResponseCode();
  if (code !== 200) {
    throw new Error('Error al guardar ' + ruta + ' (' + code + '): ' + r.getContentText().slice(0, 200));
  }
  return decodificarDoc(JSON.parse(r.getContentText() || '{}'));
}

/* ---------- perfiles y destinatarios ---------- */

function cargarPerfiles(ses) {
  const usuarios = listarColeccion(ses, 'usuarios');
  const seg = leerDoc(ses, 'ajustesApp/seguridad');
  const pruebasActivas = !seg || seg.personasPrueba !== false;
  const activos = {};
  const todos = {};
  usuarios.forEach(u => {
    const c = String(u.correo || '').trim().toLowerCase();
    if (!c) return;
    todos[c] = u;
    if (u.activo === true) activos[c] = u;
  });
  return { usuarios, activos, todos, pruebasActivas };
}

function esDestinatarioValido(correo, perfiles) {
  const c = String(correo || '').trim().toLowerCase();
  if (!c || c.indexOf('@') < 1) return false;
  if (perfiles.activos[c]) return true;
  if (perfiles.todos[c]) return false;
  return Boolean(perfiles.pruebasActivas && REGEX_PRUEBA.test(c));
}

function correosDeRol(rol, perfiles, extra) {
  const encontrados = [];
  Object.keys(perfiles.activos).forEach(c => {
    const u = perfiles.activos[c];
    const extras = Array.isArray(u.extras) ? u.extras : [];
    const perms = (u.permisos && typeof u.permisos === 'object') ? u.permisos : {};
    const coincideRol = rol === 'bodega'
      ? (perms.inventario === 'bodega' || (!perms.inventario && u.rol === 'asistente'))
      : rol === 'compras'
        ? (perms.inventario === 'compra' || (!perms.inventario && u.rol === 'compras') || (u.rol === 'asistente' && extras.indexOf('compra') >= 0))
        : rol === 'coordcompras'
          ? (perms.inventario === 'coordina' || (!perms.inventario && u.rol === 'coordcompras'))
          : u.rol === rol;
    if (!coincideRol) return;
    if (extra && extras.indexOf(extra) < 0) return;
    encontrados.push(c);
  });
  if (encontrados.length || !perfiles.pruebasActivas) return encontrados;
  if (rol === 'gerente' && extra === 'general') return DEMO_ROLES.gerenteGeneral.slice();
  if (rol === 'gerente') return DEMO_ROLES.gerentes.slice();
  if (DEMO_ROLES[rol]) return DEMO_ROLES[rol].slice();
  return [];
}

function resolverParaCorreo(raw, perfiles) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'rol:coordcompras') return correosDeRol('coordcompras', perfiles)[0] || '';
  if (s === 'rol:gerente-general') return correosDeRol('gerente', perfiles, 'general')[0] || '';
  return esDestinatarioValido(s, perfiles) ? s : '';
}

function unicos(lista) {
  const vistos = {};
  const out = [];
  (lista || []).forEach(x => {
    const c = String(x || '').trim().toLowerCase();
    if (c && !vistos[c]) { vistos[c] = true; out.push(c); }
  });
  return out;
}

/* ---------- plantilla HTML sobria y envío de correo ---------- */

function armarCorreoHtml(cfg, o) {
  const filas = Array.isArray(o.filas) ? o.filas.slice(0, 100) : [];
  const total = num(o.total);
  const url = normalizarUrl(cfg.URL_APP, o.enlace || '#/inicio');
  const titulo = escHtml(o.titulo || o.asunto || 'Aviso de Control');
  const resumen = escHtml(o.resumen || '');
  const proyecto = o.proyecto ? '<p style="margin:0 0 12px;font-size:13px;color:#4A5965;"><b>Proyecto:</b> ' + escHtml(o.proyecto) + '</p>' : '';
  const cuerpoExtra = o.htmlExtra || '';
  let tabla = '';
  if (filas.length) {
    const conValor = total > 0 || filas.some(f => num(f.valor) > 0);
    const trs = filas.map(f => {
      const art = escHtml(f.articulo || f.que || '');
      const cant = escHtml(f.cantidad != null ? String(f.cantidad) : '');
      const val = conValor ? '<td style="padding:8px 10px;border-bottom:1px solid #E4DFD5;text-align:right;white-space:nowrap;">' + escHtml(cop(f.valor)) + '</td>' : '';
      return '<tr><td style="padding:8px 10px;border-bottom:1px solid #E4DFD5;">' + art + '</td>'
        + '<td style="padding:8px 10px;border-bottom:1px solid #E4DFD5;white-space:nowrap;">' + cant + '</td>' + val + '</tr>';
    }).join('');
    const tfoot = total > 0
      ? '<tfoot><tr><td colspan="' + (conValor ? 2 : 1) + '" style="padding:10px;font-weight:700;text-align:right;border-top:2px solid #0B5A8A;">Total</td>'
        + '<td style="padding:10px;font-weight:700;text-align:right;border-top:2px solid #0B5A8A;white-space:nowrap;">' + escHtml(cop(total)) + '</td></tr></tfoot>'
      : '';
    tabla = '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;margin:16px 0;font-size:13px;color:#1C252C;">'
      + '<thead><tr style="background:#F2EFE8;">'
      + '<th style="padding:8px 10px;text-align:left;border-bottom:1px solid #D8D1C4;">Artículo</th>'
      + '<th style="padding:8px 10px;text-align:left;border-bottom:1px solid #D8D1C4;">Cantidad</th>'
      + (conValor ? '<th style="padding:8px 10px;text-align:right;border-bottom:1px solid #D8D1C4;">Valor</th>' : '')
      + '</tr></thead><tbody>' + trs + '</tbody>' + tfoot + '</table>';
  }
  const boton = '<p style="margin:20px 0 8px;">'
    + '<a href="' + escHtml(url) + '" style="display:inline-block;background:#0B5A8A;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:6px;">Revisar en la app</a>'
    + '</p>';
  return '<!doctype html><html lang="es"><body style="margin:0;padding:24px 12px;background:#F7F5F0;font-family:Arial,Helvetica,sans-serif;color:#1C252C;">'
    + '<div style="max-width:620px;margin:0 auto;background:#FFFFFF;border:1px solid #E4DFD5;border-radius:8px;overflow:hidden;">'
    + '<div style="background:#0B5A8A;color:#FFFFFF;padding:16px 22px;">'
    + '<div style="font-size:15px;font-weight:700;letter-spacing:0.4px;">' + escHtml(cfg.REMITENTE_NOMBRE) + '</div>'
    + '<div style="font-size:12px;opacity:0.88;">Aviso automático de la app</div>'
    + '</div>'
    + '<div style="padding:22px;">'
    + '<h2 style="margin:0 0 10px;font-size:18px;color:#1C252C;">' + titulo + '</h2>'
    + proyecto
    + (resumen ? '<p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#2E3B44;">' + resumen + '</p>' : '')
    + tabla
    + cuerpoExtra
    + boton
    + '</div>'
    + '<div style="background:#F7F5F0;padding:14px 22px;border-top:1px solid #E4DFD5;font-size:12px;color:#5B6975;">'
    + 'Aprueba dentro de la app; este correo no aprueba nada.'
    + '</div></div></body></html>';
}

function enviarEmail(cfg, paraOriginal, asunto, textoPlano, htmlBody) {
  const destino = cfg.DESTINO_PRUEBA || paraOriginal;
  const asuntoFinal = cfg.DESTINO_PRUEBA ? (asunto + ' (Para: ' + paraOriginal + ')') : asunto;
  GmailApp.sendEmail(destino, asuntoFinal, textoPlano, {
    htmlBody: htmlBody,
    name: cfg.REMITENTE_NOMBRE || 'Control'
  });
}

/* ---------- estado para la tarjeta de Inicio (estado/automatizaciones) ---------- */

function registrarEstado(ses, funcionNombre, estadoRun, detalle, extras, ahora) {
  const actual = leerDoc(ses, 'estado/automatizaciones') || {};
  const corridas = (actual.corridas && typeof actual.corridas === 'object') ? Object.assign({}, actual.corridas) : {};
  const ahoraIso = ahora.toISOString();
  corridas[funcionNombre] = { en: ahoraIso, estado: estadoRun, detalle: recorta(detalle || '', 160) };
  const doc = {
    correosPendientes: num(extras && extras.correosPendientes != null ? extras.correosPendientes : actual.correosPendientes),
    correosEnviadosHoy: num(extras && extras.correosEnviadosHoy != null ? extras.correosEnviadosHoy : actual.correosEnviadosHoy),
    correosError: num(extras && extras.correosError != null ? extras.correosError : actual.correosError),
    fechaHoy: String((extras && extras.fechaHoy) || actual.fechaHoy || fechaCol(ahora)),
    corridas: corridas,
    ultimoError: recorta(extras && extras.ultimoError !== undefined ? extras.ultimoError : (estadoRun === 'error' ? detalle : (actual.ultimoError || '')), 300),
    actualizadoEn: ahoraIso
  };
  guardarDoc(ses, 'estado/automatizaciones', doc);
}

/* ---------- 1. enviarCorreos() — cada 5 minutos ---------- */

function enviarCorreos(fechaRef) {
  const ahora = ahoraDe(fechaRef);
  const hoy = fechaCol(ahora);
  const cfg = leerConfig(['CLAVE_ROBOT', 'CORREO_ROBOT', 'API_KEY_FIREBASE', 'PROYECTO', 'URL_APP']);
  const ses = sesionRobot(cfg);
  const perfiles = cargarPerfiles(ses);
  const todos = listarColeccion(ses, 'correos');
  const pendientes = todos.filter(c => c.estado === 'pendiente').sort((a, b) => String(a.en || '').localeCompare(String(b.en || '')));
  const lote = pendientes.slice(0, MAX_CORREOS_VUELTA);
  let enviados = 0;
  let errores = 0;
  let ultimoError = '';

  lote.forEach(c => {
    const intentos = num(c.intentos) + 1;
    const destino = resolverParaCorreo(c.paraCorreo, perfiles);
    if (!destino) {
      const msg = 'Destinatario no es un perfil activo: ' + String(c.paraCorreo || '');
      guardarDoc(ses, 'correos/' + encodeURIComponent(c.id), {
        estado: 'error', intentos: intentos, error: recorta(msg, 300), ultimoIntento: ahora.toISOString()
      }, ['estado', 'intentos', 'error', 'ultimoIntento']);
      c.estado = 'error';
      errores++;
      ultimoError = msg;
      return;
    }
    try {
      const html = armarCorreoHtml(cfg, {
        titulo: c.asunto,
        asunto: c.asunto,
        resumen: c.resumen,
        proyecto: c.proyecto,
        filas: c.filas,
        total: c.total,
        enlace: c.enlace
      });
      const textoPlano = [
        c.asunto,
        c.proyecto ? 'Proyecto: ' + c.proyecto : '',
        c.resumen || '',
        num(c.total) > 0 ? 'Total: ' + cop(c.total) : '',
        'Revisar en la app: ' + normalizarUrl(cfg.URL_APP, c.enlace),
        'Aprueba dentro de la app; este correo no aprueba nada.'
      ].filter(Boolean).join('\n\n');
      enviarEmail(cfg, destino, c.asunto || 'Aviso de Control', textoPlano, html);
      const enviadoEn = ahora.toISOString();
      guardarDoc(ses, 'correos/' + encodeURIComponent(c.id), {
        estado: 'enviado', enviadoEn: enviadoEn, intentos: intentos, error: '', ultimoIntento: enviadoEn
      }, ['estado', 'enviadoEn', 'intentos', 'error', 'ultimoIntento']);
      c.estado = 'enviado';
      c.enviadoEn = enviadoEn;
      enviados++;
    } catch (e) {
      const motivo = recorta(e && e.message ? e.message : String(e), 300);
      const estadoNuevo = intentos >= MAX_INTENTOS ? 'error' : 'pendiente';
      guardarDoc(ses, 'correos/' + encodeURIComponent(c.id), {
        estado: estadoNuevo, intentos: intentos, error: motivo, ultimoIntento: ahora.toISOString()
      }, ['estado', 'intentos', 'error', 'ultimoIntento']);
      c.estado = estadoNuevo;
      errores++;
      ultimoError = motivo;
    }
  });

  const pendRest = todos.filter(c => c.estado === 'pendiente').length;
  const envHoy = todos.filter(c => c.estado === 'enviado' && fechaCol(c.enviadoEn) === hoy).length;
  const conErr = todos.filter(c => c.estado === 'error').length;
  const detalle = enviados + ' enviados, ' + pendRest + ' pendientes' + (errores ? ', ' + errores + ' con fallo' : '');
  registrarEstado(ses, 'enviarCorreos', errores ? 'error' : 'ok', detalle, {
    correosPendientes: pendRest,
    correosEnviadosHoy: envHoy,
    correosError: conErr,
    fechaHoy: hoy,
    ultimoError: ultimoError
  }, ahora);
  return { enviados, errores, pendientes: pendRest };
}

/* ---------- 2. recordatoriosDiarios() — 7 a. m. Colombia, lunes a sábado ---------- */

function recordatoriosDiarios(fechaRef) {
  const ahora = ahoraDe(fechaRef);
  const hoy = fechaCol(ahora);
  const dow = diaSemanaCol(hoy);
  if (dow === 0) return { enviados: 0, omitido: 'domingo' }; // lunes a sábado

  const cfg = leerConfig(['CLAVE_ROBOT', 'CORREO_ROBOT', 'API_KEY_FIREBASE', 'PROYECTO', 'URL_APP']);
  const ses = sesionRobot(cfg);
  const perfiles = cargarPerfiles(ses);
  const proyectos = listarColeccion(ses, 'proyectos');
  const compras = listarColeccion(ses, 'compras');
  const solicitudes = listarColeccion(ses, 'solicitudes');
  const articulos = listarColeccion(ses, 'articulos');

  const proyPorId = {};
  proyectos.forEach(p => { proyPorId[p.codigo || p.id] = p; });

  const porPersona = {};
  const agregar = (correo, seccion, texto, enlace) => {
    const dest = esDestinatarioValido(correo, perfiles) ? String(correo).trim().toLowerCase() : '';
    if (!dest) return;
    if (!porPersona[dest]) porPersona[dest] = [];
    if (porPersona[dest].some(x => x.seccion === seccion && x.texto === texto)) return;
    porPersona[dest].push({ seccion: seccion, texto: texto, enlace: enlace || '#/inventario/hacer' });
  };
  const agregarRol = (rol, seccion, texto, enlace, extra) => {
    correosDeRol(rol, perfiles, extra).forEach(c => agregar(c, seccion, texto, enlace));
  };

  const fechaUltPaso = c => {
    const h = Array.isArray(c.historial) ? c.historial : [];
    const ult = h.length ? h[h.length - 1] : null;
    return fechaCol((ult && ult.fecha) || c.fechaPedido || '');
  };

  compras.forEach(c => {
    const enlace = '#/inventario/compras/' + c.id;
    const dias = diasEntre(fechaUltPaso(c) || fechaCol(c.fechaPedido), hoy);
    const p = c.proyectoId ? proyPorId[c.proyectoId] : null;
    const coord = p ? String(p.coordinadorCorreo || '').trim().toLowerCase() : '';
    if (c.estado === 'por-proyecto' && dias > 1 && coord) {
      agregar(coord, 'Compras por confirmar del proyecto', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · hace ' + dias + ' días)', enlace);
    } else if (c.estado === 'pedido' && dias > 1) {
      const faltaCot = coord && String(c.confirmaCorreo || '').toLowerCase() !== coord;
      if (!faltaCot) {
        if (c.pideRol === 'coordcompras') {
          agregarRol('gerente', 'Compras por autorizar', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · hace ' + dias + ' días)', enlace, 'general');
        } else {
          agregarRol('coordcompras', 'Compras por autorizar', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · hace ' + dias + ' días)', enlace);
        }
      }
    } else if (c.estado === 'por-gerente' && dias > 1) {
      agregarRol('gerente', 'Compras pendientes del Gerente general', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · hace ' + dias + ' días)', enlace, 'general');
    } else if (c.estado === 'autorizado' && dias > 3) {
      agregarRol('compras', 'Compras autorizadas sin comprar', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · hace ' + dias + ' días)', enlace);
    }
  });

  solicitudes.forEach(s => {
    if (s.estado !== 'pendiente' && s.estado !== 'parcial') return;
    const dias = diasEntre(fechaCol(s.fecha), hoy);
    if (dias > 2) {
      agregarRol('bodega', 'Pedidos de material sin entregar', (s.articulo || 'Pedido') + ' · pidió ' + (s.pide || 'sin nombre') + ' (hace ' + dias + ' días)', '#/inventario/pedidos/' + s.id);
    }
  });

  const bajos = articulos.filter(a => num(a.cantidad) <= num(a.minimo));
  bajos.forEach(a => {
    const txt = (a.nombre || 'Artículo') + ' (' + (a.bodega || 'Riohacha') + '): ' + num(a.cantidad) + ' de ' + num(a.minimo) + ' mín.';
    agregarRol('bodega', 'Artículos bajos del mínimo', txt, '#/inventario/existencias');
    agregarRol('compras', 'Artículos bajos del mínimo', txt, '#/inventario/existencias');
  });

  let enviados = 0;
  Object.keys(porPersona).forEach(correo => {
    const items = porPersona[correo];
    if (!items.length) return;
    const grupos = {};
    items.forEach(it => {
      if (!grupos[it.seccion]) grupos[it.seccion] = [];
      grupos[it.seccion].push(it);
    });
    const htmlExtra = Object.keys(grupos).map(sec => {
      const lis = grupos[sec].map(it => '<li style="margin:4px 0;"><a href="' + escHtml(normalizarUrl(cfg.URL_APP, it.enlace)) + '" style="color:#0B5A8A;text-decoration:none;">' + escHtml(it.texto) + '</a></li>').join('');
      return '<h3 style="margin:16px 0 6px;font-size:14px;color:#0B5A8A;">' + escHtml(sec) + ' (' + grupos[sec].length + ')</h3><ul style="margin:0;padding-left:18px;font-size:13px;">' + lis + '</ul>';
    }).join('');
    const asunto = 'Recordatorio diario: tienes ' + items.length + (items.length === 1 ? ' pendiente' : ' pendientes');
    const html = armarCorreoHtml(cfg, {
      titulo: 'Lo que tienes esperando hoy',
      asunto: asunto,
      resumen: 'Este es el resumen de pendientes acumulados al ' + fechaHoraCol(ahora) + '.',
      htmlExtra: htmlExtra,
      enlace: '#/inventario/hacer'
    });
    const texto = asunto + '\n\n' + items.map(it => '- [' + it.seccion + '] ' + it.texto).join('\n')
      + '\n\nRevisar en la app: ' + normalizarUrl(cfg.URL_APP, '#/inventario/hacer')
      + '\nAprueba dentro de la app; este correo no aprueba nada.';
    enviarEmail(cfg, correo, asunto, texto, html);
    enviados++;
  });

  registrarEstado(ses, 'recordatoriosDiarios', 'ok', (enviados === 1 ? '1 correo de recordatorio enviado' : enviados + ' correos de recordatorio enviados'), {}, ahora);
  return { enviados };
}

/* ---------- cálculo de gasto por proyecto (igual que balanceProyecto en inventario.js) ---------- */

function balanceDeProyecto(p, compras, movimientos, solicitudes) {
  const cod = p.codigo || p.id;
  const comps = compras.filter(c => c.proyectoId === cod);
  const sols = solicitudes.filter(s => s.proyectoId === cod);
  const sals = movimientos.filter(m => m.proyectoId === cod && m.tipo === 'salida' && m.motivo !== 'traslado');
  const pagado = comps.filter(c => HECHAS_COMPRA.indexOf(c.estado) >= 0).reduce((s, c) => s + num(c.valorReal), 0);
  const autorizado = comps.filter(c => c.estado === 'autorizado').reduce((s, c) => s + num(c.valorAprox), 0);
  const entregado = sals.reduce((s, m) => s + (m.valor != null ? num(m.valor) : Math.abs(num(m.cantidad)) * num(m.costoUnit)), 0);
  const gasto = pagado + autorizado + entregado;
  const pendientes = sols.filter(s => s.estado === 'pendiente' || s.estado === 'parcial').length
    + comps.filter(c => ABIERTAS_COMPRA.indexOf(c.estado) >= 0 || (c.estado === 'sin-autorizar' && !c.revisada)).length;
  return { comps, sols, sals, pagado, autorizado, entregado, gasto, pendientes };
}

/* ---------- 3. resumenSemanal() — martes 3 p. m. hora de Colombia ---------- */

function resumenSemanal(fechaRef) {
  const ahora = ahoraDe(fechaRef);
  const hoy = fechaCol(ahora);
  const sem = semanaReunion(hoy);
  const enSem = f => { const d = fechaCol(f); return Boolean(d && d >= sem.desde && d <= sem.hasta); };

  const cfg = leerConfig(['CLAVE_ROBOT', 'CORREO_ROBOT', 'API_KEY_FIREBASE', 'PROYECTO', 'URL_APP']);
  const ses = sesionRobot(cfg);
  const perfiles = cargarPerfiles(ses);
  const proyectos = listarColeccion(ses, 'proyectos');
  const compras = listarColeccion(ses, 'compras');
  const solicitudes = listarColeccion(ses, 'solicitudes');
  const movimientos = listarColeccion(ses, 'movimientos');
  const articulos = listarColeccion(ses, 'articulos');

  const resumenProyectos = proyectos.map(p => {
    const b = balanceDeProyecto(p, compras, movimientos, solicitudes);
    const pedidosSem = b.sols.filter(s => enSem(s.fecha)).length;
    const entregadosSem = b.sols.filter(s => s.estado === 'entregada' && enSem(s.fechaEntrega)).length;
    const compradoSem = b.comps.filter(c => HECHAS_COMPRA.indexOf(c.estado) >= 0 && enSem(c.fechaCompra || c.fechaPedido)).reduce((s, c) => s + num(c.valorReal), 0);
    const presupuesto = num(p.presupuesto);
    const pct = presupuesto > 0 ? Math.floor(1000 * b.gasto / presupuesto) / 10 : null;
    return {
      codigo: p.codigo || p.id,
      nombre: p.nombre || '',
      coordinadorCorreo: String(p.coordinadorCorreo || '').trim().toLowerCase(),
      pedidosSem,
      compradoSem,
      entregadosSem,
      gasto: b.gasto,
      presupuesto,
      pct,
      pendientes: b.pendientes
    };
  });

  const compsSem = compras.filter(c => HECHAS_COMPRA.indexOf(c.estado) >= 0 && enSem(c.fechaCompra || c.fechaPedido));
  const totalCompSem = compsSem.reduce((s, c) => s + num(c.valorReal), 0);
  const pedidasSem = compras.filter(c => enSem(c.fechaPedido)).length;
  const solsSem = solicitudes.filter(s => enSem(s.fecha)).length;
  const solsEntSem = solicitudes.filter(s => s.estado === 'entregada' && enSem(s.fechaEntrega)).length;
  const movsEntSem = movimientos.filter(m => m.tipo === 'entrada' && enSem(m.fecha)).length;
  const movsSalSem = movimientos.filter(m => m.tipo === 'salida' && enSem(m.fecha)).length;
  const agotados = articulos.filter(a => num(a.cantidad) <= 0).length;
  const bajos = articulos.filter(a => num(a.cantidad) > 0 && num(a.cantidad) <= num(a.minimo)).length;

  const htmlTablaProy = lista => {
    if (!lista.length) return '<p style="font-size:13px;color:#5B6975;">Sin proyectos asignados.</p>';
    const trs = lista.map(x => {
      const pres = x.presupuesto > 0 ? (cop(x.gasto) + ' / ' + cop(x.presupuesto) + ' (' + String(x.pct).replace('.', ',') + ' %)') : (cop(x.gasto) + ' (sin presupuesto)');
      return '<tr>'
        + '<td style="padding:7px 8px;border-bottom:1px solid #E4DFD5;"><b>' + escHtml(x.codigo) + '</b> · ' + escHtml(x.nombre) + '</td>'
        + '<td style="padding:7px 8px;border-bottom:1px solid #E4DFD5;text-align:center;">' + x.pedidosSem + ' / ' + x.entregadosSem + '</td>'
        + '<td style="padding:7px 8px;border-bottom:1px solid #E4DFD5;text-align:right;white-space:nowrap;">' + escHtml(cop(x.compradoSem)) + '</td>'
        + '<td style="padding:7px 8px;border-bottom:1px solid #E4DFD5;">' + escHtml(pres) + '</td>'
        + '<td style="padding:7px 8px;border-bottom:1px solid #E4DFD5;text-align:center;">' + x.pendientes + '</td>'
        + '</tr>';
    }).join('');
    return '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;margin:14px 0;font-size:12px;">'
      + '<thead><tr style="background:#F2EFE8;">'
      + '<th style="padding:7px 8px;text-align:left;border-bottom:1px solid #D8D1C4;">Proyecto</th>'
      + '<th style="padding:7px 8px;text-align:center;border-bottom:1px solid #D8D1C4;">Ped. / Ent.</th>'
      + '<th style="padding:7px 8px;text-align:right;border-bottom:1px solid #D8D1C4;">Comprado sem.</th>'
      + '<th style="padding:7px 8px;text-align:left;border-bottom:1px solid #D8D1C4;">Gasto vs presupuesto</th>'
      + '<th style="padding:7px 8px;text-align:center;border-bottom:1px solid #D8D1C4;">Pend.</th>'
      + '</tr></thead><tbody>' + trs + '</tbody></table>';
  };

  const htmlGeneral = '<h3 style="margin:16px 0 6px;font-size:14px;color:#0B5A8A;">Bodega y compras (' + escHtml(sem.etiqueta) + ')</h3>'
    + '<ul style="margin:0 0 14px;padding-left:18px;font-size:13px;line-height:1.5;">'
    + '<li><b>Compras de la semana:</b> ' + pedidasSem + ' pedidas, ' + compsSem.length + ' ejecutadas por ' + escHtml(cop(totalCompSem)) + '.</li>'
    + '<li><b>Pedidos de material:</b> ' + solsSem + ' llegados, ' + solsEntSem + ' entregados.</li>'
    + '<li><b>Movimientos de bodega:</b> ' + movsEntSem + ' entradas y ' + movsSalSem + ' salidas.</li>'
    + '<li><b>Estado de existencias hoy:</b> ' + agotados + ' agotados y ' + bajos + ' bajos del mínimo.</li>'
    + '</ul>'
    + '<h3 style="margin:16px 0 6px;font-size:14px;color:#0B5A8A;">Resumen por proyecto</h3>'
    + htmlTablaProy(resumenProyectos);

  const asuntoGen = 'Resumen semanal · ' + sem.etiqueta;
  const htmlDir = armarCorreoHtml(cfg, {
    titulo: 'Resumen semanal de inventario y proyectos',
    asunto: asuntoGen,
    resumen: 'Corte miércoles a martes: ' + sem.etiqueta + '.',
    htmlExtra: htmlGeneral,
    enlace: '#/inventario/proyectos'
  });
  const textoDir = asuntoGen + '\nCompras ejecutadas: ' + cop(totalCompSem) + ' (' + compsSem.length + ')\nPedidos: ' + solsSem + ' llegados, ' + solsEntSem + ' entregados\n'
    + resumenProyectos.map(x => '- ' + x.codigo + ': gasto ' + cop(x.gasto) + ', pendientes ' + x.pendientes).join('\n');

  let enviados = 0;
  const direccion = unicos(correosDeRol('jefe', perfiles).concat(correosDeRol('gerente', perfiles)));
  direccion.forEach(c => {
    enviarEmail(cfg, c, asuntoGen, textoDir, htmlDir);
    enviados++;
  });

  // A cada coordinador de proyecto, SOLO sus proyectos.
  const porCoord = {};
  resumenProyectos.forEach(x => {
    if (!x.coordinadorCorreo || !esDestinatarioValido(x.coordinadorCorreo, perfiles)) return;
    if (!porCoord[x.coordinadorCorreo]) porCoord[x.coordinadorCorreo] = [];
    porCoord[x.coordinadorCorreo].push(x);
  });
  Object.keys(porCoord).forEach(coord => {
    const suyos = porCoord[coord];
    const asuntoC = 'Resumen semanal de tus proyectos · ' + sem.etiqueta;
    const htmlC = armarCorreoHtml(cfg, {
      titulo: 'Resumen semanal de tus proyectos',
      asunto: asuntoC,
      resumen: 'Corte miércoles a martes: ' + sem.etiqueta + '.',
      htmlExtra: htmlTablaProy(suyos),
      enlace: '#/inventario/proyectos'
    });
    const textoC = asuntoC + '\n' + suyos.map(x => '- ' + x.codigo + ': comprado semana ' + cop(x.compradoSem) + ', gasto ' + cop(x.gasto) + ', pendientes ' + x.pendientes).join('\n');
    enviarEmail(cfg, coord, asuntoC, textoC, htmlC);
    enviados++;
  });

  registrarEstado(ses, 'resumenSemanal', 'ok', (enviados === 1 ? '1 resumen enviado' : enviados + ' resúmenes enviados') + ' (' + sem.desde + ' a ' + sem.hasta + ')', {}, ahora);
  return { enviados, desde: sem.desde, hasta: sem.hasta };
}

/* ---------- 4. alertaPresupuesto() — diario ---------- */

function alertaPresupuesto(fechaRef) {
  const ahora = ahoraDe(fechaRef);
  const cfg = leerConfig(['CLAVE_ROBOT', 'CORREO_ROBOT', 'API_KEY_FIREBASE', 'PROYECTO', 'URL_APP']);
  const ses = sesionRobot(cfg);
  const perfiles = cargarPerfiles(ses);
  const proyectos = listarColeccion(ses, 'proyectos');
  const compras = listarColeccion(ses, 'compras');
  const movimientos = listarColeccion(ses, 'movimientos');
  const alertas = listarColeccion(ses, 'alertas');
  const yaAvisadas = {};
  alertas.forEach(a => { yaAvisadas[a.id] = true; });

  const jefeYGerente = unicos(correosDeRol('jefe', perfiles).concat(correosDeRol('gerente', perfiles, 'general')));
  let disparadas = 0;

  proyectos.forEach(p => {
    const pres = num(p.presupuesto);
    if (pres <= 0 || p.estado === 'cerrado') return;
    const cod = p.codigo || p.id;
    const b = balanceDeProyecto(p, compras, movimientos, []);
    const pct = Math.floor(1000 * b.gasto / pres) / 10;
    const id80 = 'presupuesto_' + cod + '_80';
    const id100 = 'presupuesto_' + cod + '_100';
    let umbral = 0;
    if (pct >= 100 && !yaAvisadas[id100]) umbral = 100;
    else if (pct >= 80 && pct < 100 && !yaAvisadas[id80]) umbral = 80;
    if (!umbral) return;

    const coord = String(p.coordinadorCorreo || '').trim().toLowerCase();
    const destinos = unicos(jefeYGerente.concat(esDestinatarioValido(coord, perfiles) ? [coord] : []));
    const asunto = 'Alerta de presupuesto (' + umbral + ' %) · ' + cod + ' ' + (p.nombre || '');
    const resumen = 'El proyecto ' + cod + ' (' + (p.nombre || '') + ') llegó al ' + String(pct).replace('.', ',')
      + ' % de su presupuesto: gasto acumulado ' + cop(b.gasto) + ' de ' + cop(pres) + '.';
    const html = armarCorreoHtml(cfg, {
      titulo: 'Alerta de presupuesto: ' + umbral + ' %',
      asunto: asunto,
      proyecto: cod + ' · ' + (p.nombre || ''),
      resumen: resumen,
      enlace: '#/inventario/proyectos'
    });
    const texto = asunto + '\n\n' + resumen + '\n\nRevisar en la app: ' + normalizarUrl(cfg.URL_APP, '#/inventario/proyectos')
      + '\nAprueba dentro de la app; este correo no aprueba nada.';
    destinos.forEach(d => enviarEmail(cfg, d, asunto, texto, html));

    const registro = {
      tipo: 'presupuesto',
      proyectoId: cod,
      umbral: umbral,
      pct: pct,
      gasto: b.gasto,
      presupuesto: pres,
      en: ahora.toISOString(),
      avisados: destinos
    };
    guardarDoc(ses, 'alertas/' + encodeURIComponent(umbral === 100 ? id100 : id80), registro);
    yaAvisadas[umbral === 100 ? id100 : id80] = true;
    if (umbral === 100 && !yaAvisadas[id80]) {
      guardarDoc(ses, 'alertas/' + encodeURIComponent(id80), Object.assign({}, registro, { umbral: 80 }));
      yaAvisadas[id80] = true;
    }
    disparadas++;
  });

  registrarEstado(ses, 'alertaPresupuesto', 'ok', (disparadas === 1 ? '1 alerta de presupuesto enviada' : disparadas + ' alertas de presupuesto enviadas'), {}, ahora);
  return { disparadas };
}

/* ---------- 5. copiarASheets() — cada hora + historial diario en Drive ---------- */

function limpiarCelda(v) {
  if (v == null) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const s = String(v);
  if (/^data:image\//i.test(s.trim())) return '';
  return s;
}

function escribirHoja(libro, nombre, encabezados, filas) {
  let hoja = libro.getSheetByName(nombre);
  if (!hoja) hoja = libro.insertSheet(nombre);
  hoja.clearContents();
  const matriz = [encabezados].concat(filas.map(f => f.map(limpiarCelda)));
  hoja.getRange(1, 1, matriz.length, encabezados.length).setValues(matriz);
  return filas.length;
}

function obtenerOCrearCarpetaHistorial(cfg) {
  if (cfg.CARPETA_HISTORIAL_ID) {
    return DriveApp.getFolderById(cfg.CARPETA_HISTORIAL_ID);
  }
  const it = DriveApp.getFoldersByName(CARPETA_HISTORIAL_NOMBRE);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_HISTORIAL_NOMBRE);
}

function respaldarHistorialDiario(cfg, hoy) {
  const carpeta = obtenerOCrearCarpetaHistorial(cfg);
  const nombreHoy = 'Historial ' + hoy;
  const existentes = [];
  const it = carpeta.getFiles();
  let yaExiste = false;
  while (it.hasNext()) {
    const f = it.next();
    const nom = f.getName();
    if (nom === nombreHoy) yaExiste = true;
    if (/^Historial \d{4}-\d{2}-\d{2}$/.test(nom)) existentes.push({ nombre: nom, archivo: f });
  }
  let creado = false;
  if (!yaExiste) {
    const copia = DriveApp.getFileById(cfg.SHEET_ID).makeCopy(nombreHoy, carpeta);
    existentes.push({ nombre: nombreHoy, archivo: copia });
    creado = true;
  }
  existentes.sort((a, b) => b.nombre.localeCompare(a.nombre));
  const borrados = [];
  existentes.slice(MAX_HISTORIAL_DRIVE).forEach(x => {
    x.archivo.setTrashed(true);
    borrados.push(x.nombre);
  });
  return { creado, nombre: nombreHoy, borrados: borrados.length };
}

function copiarASheets(fechaRef) {
  const ahora = ahoraDe(fechaRef);
  const hoy = fechaCol(ahora);
  const cfg = leerConfig(['CLAVE_ROBOT', 'CORREO_ROBOT', 'API_KEY_FIREBASE', 'PROYECTO', 'SHEET_ID']);
  const ses = sesionRobot(cfg);
  const libro = SpreadsheetApp.openById(cfg.SHEET_ID);

  const proyectos = listarColeccion(ses, 'proyectos');
  const articulos = listarColeccion(ses, 'articulos');
  const movimientos = listarColeccion(ses, 'movimientos');
  const solicitudes = listarColeccion(ses, 'solicitudes');
  const compras = listarColeccion(ses, 'compras');
  const equipos = listarColeccion(ses, 'equipos');
  const hojas = listarColeccion(ses, 'hojas');
  const vehiculos = listarColeccion(ses, 'vehiculos');
  const novedades = listarColeccion(ses, 'novedades');
  const tanqueos = listarColeccion(ses, 'tanqueos');
  const reuniones = listarColeccion(ses, 'reuniones');

  let totalFilas = 0;

  totalFilas += escribirHoja(libro, 'Proyectos',
    ['Código', 'Nombre', 'Estado', 'Sede', 'Coordinador', 'Inicio', 'Fin', 'Presupuesto', 'Cliente'],
    proyectos.map(p => [p.codigo || p.id, p.nombre || '', p.estado || '', p.sede || '', p.coordinadorNombre || '',
      fechaHoraCol(p.inicio), fechaHoraCol(p.fin), num(p.presupuesto), p.cliente || '']));

  totalFilas += escribirHoja(libro, 'Artículos',
    ['ID', 'Código', 'Nombre', 'Categoría', 'Bodega', 'Unidad', 'Cantidad', 'Mínimo', 'Máximo', 'Costo unitario', 'Valor total', 'Ubicación', 'Proveedor', 'Último conteo'],
    articulos.map(a => [a.id, a.codigo || '', a.nombre || '', a.categoria || '', a.bodega || 'Riohacha', a.unidad || '',
      num(a.cantidad), num(a.minimo), num(a.maximo), num(a.costo), num(a.cantidad) * num(a.costo),
      a.ubicacion || '', a.proveedor || '', fechaHoraCol(a.ultimoConteo)]));

  totalFilas += escribirHoja(libro, 'Movimientos',
    ['ID', 'Fecha', 'Bodega', 'Tipo', 'Motivo', 'Artículo', 'Cantidad', 'Costo unitario', 'Valor', 'Saldo', 'Persona', 'Proyecto', 'Registró', 'Nota'],
    movimientos.map(m => [m.id, fechaHoraCol(m.fecha), m.bodega || '', m.tipo || '', m.motivo || '', m.articulo || '',
      num(m.cantidad), num(m.costoUnit), num(m.valor), num(m.saldo), m.persona || '', m.proyecto || '', m.por || '', m.nota || '']));

  const filasPedidos = [];
  solicitudes.forEach(s => {
    const ents = Array.isArray(s.entregas) ? s.entregas : null;
    const ls = Array.isArray(s.lineas) && s.lineas.length
      ? s.lineas.map((l, i) => {
          const base = l && typeof l === 'object' ? l : {};
          if (!ents) return base;
          const e = ents[i] && typeof ents[i] === 'object' ? ents[i] : {};
          return Object.assign({}, base, {
            entregado: num(e.entregado),
            estado: e.estado || 'pendiente',
            bodegaSurte: e.bodegaSurte || '',
            motivo: e.motivo || ''
          });
        })
      : [{ articulo: s.articulo || '', cantidad: num(s.cantidad), unidad: s.unidad || '', entregado: s.estado === 'entregada' ? num(s.cantidad) : 0, estado: s.estado || '', bodegaSurte: s.bodegaSurte || '', motivo: s.motivo || '' }];
    ls.forEach((l, i) => {
      filasPedidos.push([s.id, fechaHoraCol(s.fecha), s.bodega || '', s.estado || '', s.pide || '', s.proyecto || '', s.paraQue || '',
        i + 1, l.articulo || '', num(l.cantidad), l.unidad || '', num(l.entregado), l.estado || '', l.bodegaSurte || '', l.motivo || '']);
    });
  });
  totalFilas += escribirHoja(libro, 'Pedidos por línea',
    ['ID pedido', 'Fecha', 'Bodega', 'Estado pedido', 'Pidió', 'Proyecto', 'Para qué', 'Línea', 'Artículo', 'Cantidad', 'Unidad', 'Entregado', 'Estado línea', 'Bodega surte', 'Motivo'],
    filasPedidos);

  const filasCompras = [];
  compras.forEach(c => {
    const ls = Array.isArray(c.lineas) && c.lineas.length
      ? c.lineas
      : [{ que: c.que || '', cantidad: num(c.cantidad), unidad: c.unidad || '', valor: num(c.valorAprox) }];
    ls.forEach((l, i) => {
      filasCompras.push([c.id, fechaHoraCol(c.fechaPedido), fechaHoraCol(c.fechaCompra), c.estado || '', c.proyectoId || '', c.proyecto || '',
        c.pide || '', c.autoriza || '', c.proveedor || c.proveedorSug || '', i + 1, l.que || '', num(l.cantidad), l.unidad || '',
        num(l.valor), num(c.valorAprox), num(c.valorReal)]);
    });
  });
  totalFilas += escribirHoja(libro, 'Compras por línea',
    ['ID compra', 'Fecha pedido', 'Fecha compra', 'Estado', 'Código proyecto', 'Proyecto', 'Pidió', 'Autorizó', 'Proveedor', 'Línea', 'Artículo', 'Cantidad', 'Unidad', 'Valor línea', 'Total aprox.', 'Total pagado'],
    filasCompras);

  // Sin cédulas (asignadoCedula excluida).
  totalFilas += escribirHoja(libro, 'Equipos',
    ['ID', 'Serial', 'Tipo', 'Marca', 'Modelo', 'Sede', 'Estado', 'Asignado a', 'Proyecto', 'Último mtto', 'Último backup', 'Observaciones'],
    equipos.map(e => [e.id, e.serial || '', e.tipo || '', e.marca || '', e.modelo || '', e.sede || 'Bogotá', e.estado || '',
      e.asignadoA || '', e.proyecto || '', fechaHoraCol(e.ultimoMtto), fechaHoraCol(e.ultimoBackup), e.obs || '']));

  // Actas: sin cédula, sin firmas ni fotos.
  totalFilas += escribirHoja(libro, 'Actas',
    ['ID', 'Número', 'Sede', 'Fecha', 'Persona', 'Proyecto', 'Equipos', 'Revisión', 'Revisada por', 'Devoluciones'],
    hojas.map(h => {
      const seriales = (Array.isArray(h.equipos) ? h.equipos : []).map(x => (x && x.serial) || '').filter(Boolean).join(', ');
      const devs = Array.isArray(h.devoluciones) ? h.devoluciones.length : 0;
      return [h.id, num(h.numero), h.sede || 'Bogotá', fechaHoraCol(h.en || h.fecha), h.persona || '', h.proyecto || '',
        seriales, h.revision || '', h.revisadaPor || '', devs];
    }));

  totalFilas += escribirHoja(libro, 'Carros',
    ['ID', 'Placa', 'Sede', 'Marca', 'Modelo', 'Año', 'Color', 'Estado', 'Conductor', 'Kilometraje', 'SOAT', 'Técnico-mecánica'],
    vehiculos.map(v => [v.id, v.placa || '', v.sede || 'Bogotá', v.marca || '', v.modelo || '', v.anio || '', v.color || '',
      v.estado || '', v.conductor || '', num(v.km), fechaHoraCol(v.soat), fechaHoraCol(v.tecno)]));

  // Novedades: sin foto ni fotoInfo.
  totalFilas += escribirHoja(libro, 'Novedades',
    ['ID', 'Fecha', 'Placa', 'Sede', 'Tipo', 'Kilometraje', 'Descripción', 'Reportó', 'Costo', 'Revisada', 'Revisada por', 'Nota'],
    novedades.map(n => [n.id, fechaHoraCol(n.fecha), n.placa || '', n.sede || 'Bogotá', n.tipo || '', num(n.km),
      n.descripcion || '', n.reporta || '', num(n.costo), n.revisada ? 'Sí' : 'No', n.revisadaPor || '', n.nota || '']));

  // Tanqueos: sin foto ni fotoInfo.
  totalFilas += escribirHoja(libro, 'Tanqueos',
    ['ID', 'Fecha', 'Placa', 'Sede', 'Kilometraje', 'Galones', 'Valor', 'Tanque lleno', 'Registró'],
    tanqueos.map(t => [t.id, fechaHoraCol(t.fecha), t.placa || '', t.sede || 'Bogotá', num(t.km),
      num(t.galones), num(t.valor), t.lleno ? 'Sí' : 'No', t.por || '']));

  totalFilas += escribirHoja(libro, 'Reuniones',
    ['ID', 'Fecha', 'Hora', 'Comunidad', 'Lugar', 'Proyecto', 'Asistentes', 'Estado', 'Creada por'],
    reuniones.map(r => [r.id, fechaHoraCol(r.fecha), r.hora || '', r.comunidad || '', r.lugar || '', r.proyecto || '',
      num(r.asistentes), r.estado || '', r.por || '']));

  const hist = respaldarHistorialDiario(cfg, hoy);

  // Registro de cada corrida.
  let reg = libro.getSheetByName('Registro');
  if (!reg) {
    reg = libro.insertSheet('Registro');
    reg.appendRow(['Fecha (Colombia)', 'Función', 'Estado', 'Filas copiadas', 'Detalle']);
  }
  const det = totalFilas + ' filas en 11 pestañas' + (hist.creado ? ' · creado ' + hist.nombre : '');
  reg.appendRow([fechaHoraCol(ahora), 'copiarASheets', 'OK', totalFilas, det]);

  registrarEstado(ses, 'copiarASheets', 'ok', det, {}, ahora);
  return { totalFilas, historial: hist };
}

/* ---------- 6. probarTodo(), instalar() y desinstalar() ---------- */

function probarTodo() {
  const cfg = leerConfig([]);
  const obligatorias = ['CLAVE_ROBOT', 'CORREO_ROBOT', 'API_KEY_FIREBASE', 'PROYECTO', 'URL_APP', 'SHEET_ID'];
  const faltan = obligatorias.filter(k => !cfg[k]);
  const salida = [];
  if (faltan.length) {
    salida.push('Faltan estas propiedades obligatorias: ' + faltan.join(', ') + '.');
  } else {
    salida.push('Propiedades obligatorias: completas.');
  }
  salida.push(cfg.DESTINO_PRUEBA
    ? 'Modo prueba activo: todos los correos irán a ' + cfg.DESTINO_PRUEBA + '.'
    : 'DESTINO_PRUEBA vacío: los correos irán al correo real de cada destinatario.');

  let firebaseOk = false;
  let sheetsOk = false;
  if (cfg.CLAVE_ROBOT && cfg.CORREO_ROBOT && cfg.API_KEY_FIREBASE && cfg.PROYECTO) {
    try {
      const ses = sesionRobot(cfg);
      const proys = listarColeccion(ses, 'proyectos');
      const cols = listarColeccion(ses, 'correos');
      firebaseOk = true;
      salida.push('Firebase: conexión correcta (' + proys.length + ' proyectos, ' + cols.length + ' documentos en correos).');
    } catch (e) {
      salida.push('Firebase falló: ' + (e && e.message ? e.message : String(e)));
    }
  }
  if (cfg.SHEET_ID) {
    try {
      const libro = SpreadsheetApp.openById(cfg.SHEET_ID);
      sheetsOk = true;
      salida.push('Google Sheets: acceso correcto al archivo «' + libro.getName() + '».');
    } catch (e) {
      salida.push('Google Sheets falló: ' + (e && e.message ? e.message : String(e)));
    }
  }
  const texto = salida.join('\n');
  console.log(texto);
  return { ok: !faltan.length && firebaseOk && sheetsOk, faltan, firebaseOk, sheetsOk, mensaje: texto };
}

const FUNCIONES_ACTIVADOR = ['enviarCorreos', 'recordatoriosDiarios', 'resumenSemanal', 'alertaPresupuesto', 'copiarASheets'];

function instalar() {
  desinstalar();
  ScriptApp.newTrigger('enviarCorreos').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('recordatoriosDiarios').timeBased().everyDays(1).atHour(7).inTimezone('America/Bogota').create();
  ScriptApp.newTrigger('resumenSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.TUESDAY).atHour(15).inTimezone('America/Bogota').create();
  ScriptApp.newTrigger('alertaPresupuesto').timeBased().everyDays(1).atHour(8).inTimezone('America/Bogota').create();
  ScriptApp.newTrigger('copiarASheets').timeBased().everyHours(1).create();
  console.log('Listo: se crearon los 5 activadores en hora de Colombia (America/Bogota).');
}

function desinstalar() {
  ScriptApp.getProjectTriggers()
    .filter(t => FUNCIONES_ACTIVADOR.indexOf(t.getHandlerFunction()) >= 0)
    .forEach(t => ScriptApp.deleteTrigger(t));
  console.log('Listo: se apagaron los activadores de automatizaciones.');
}
