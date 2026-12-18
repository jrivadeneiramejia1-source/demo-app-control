/* automatizaciones/n8n/logica.js — Lógica pura compartida para las automatizaciones en n8n local.
   Se carga directamente en Node para pruebas y se incrusta en los nodos Code mediante armar.mjs.
   Mismas reglas de negocio que automatizaciones/Codigo.gs (plan B). */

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
const ENCABEZADOS_REGISTRO = ['Fecha (Colombia)', 'Función', 'Estado', 'Filas copiadas', 'Detalle'];

/* ---------- configuración y texto ---------- */

function esPlaceholder(v) {
  return /^PEGA_AQUI/i.test(String(v || '').trim());
}

function normalizarConfig(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const limpiar = v => {
    const s = String(v == null ? '' : v).trim();
    return esPlaceholder(s) ? '' : s;
  };
  return {
    urlApp: limpiar(r.urlApp || r.URL_APP),
    proyecto: limpiar(r.proyecto || r.PROYECTO),
    apiKeyPublica: limpiar(r.apiKeyPublica || r.API_KEY_FIREBASE),
    sheetId: limpiar(r.sheetId || r.SHEET_ID),
    destinoPrueba: limpiar(r.destinoPrueba || r.DESTINO_PRUEBA),
    remitente: limpiar(r.remitente || r.REMITENTE_NOMBRE) || 'Control',
    carpetaHistorialId: limpiar(r.carpetaHistorialId || r.CARPETA_HISTORIAL_ID)
  };
}

function normalizarUrl(base, enlace) {
  const b = String(base || '').trim().replace(/#.*$/, '');
  const e = String(enlace || '').trim();
  if (!b) return e || '#/';
  const sep = b.endsWith('/') || !e || e.startsWith('#') ? '' : '/';
  return b + sep + (e || '#/inicio');
}

function plural(n, singular, pluralForma) {
  const v = num(n);
  return v + ' ' + (v === 1 ? singular : pluralForma);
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

function horaCol(v) {
  const d = ahoraDe(v);
  const c = new Date(d.getTime() - COL_MS);
  return c.getUTCHours();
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

/* ---------- Firestore REST: decodificar, codificar y cliente HTTP ---------- */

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

function parsearCuerpoResp(body) {
  if (body == null) return {};
  if (typeof body === 'string') {
    try { return JSON.parse(body || '{}'); } catch (e) { return { raw: body }; }
  }
  return body;
}

function crearClienteFirestore(httpRequest, proyecto, idToken) {
  const proy = String(proyecto || '').trim();
  const tok = String(idToken || '').trim();
  if (!proy) throw new Error('Falta el ID del proyecto de Firebase en el nodo «Ajustes (pon tus datos aquí)».');
  if (!tok) throw new Error('No se recibió el token de la cuenta robot de Firebase.');
  const base = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(proy) + '/databases/(default)/documents/';

  async function pedir(metodo, ruta, payload) {
    const opts = {
      method: metodo,
      url: base + ruta,
      headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      json: true,
      returnFullResponse: true,
      ignoreHttpStatusErrors: true
    };
    if (payload !== undefined) opts.body = payload;
    const r = await httpRequest(opts);
    const status = r && typeof r.statusCode === 'number' ? r.statusCode : (r && typeof r.status === 'number' ? r.status : 200);
    const body = r && 'body' in r ? parsearCuerpoResp(r.body) : parsearCuerpoResp(r);
    return { status, body };
  }

  async function listarColeccion(col) {
    const out = [];
    let pageToken = '';
    for (let p = 0; p < 50; p++) {
      const q = '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
      const { status, body } = await pedir('GET', encodeURIComponent(col) + q);
      if (status === 404) break;
      if (status !== 200) {
        const msg = (body && body.error && body.error.message) || JSON.stringify(body).slice(0, 200);
        throw new Error('Error al leer ' + col + ' (' + status + '): ' + msg);
      }
      (body.documents || []).forEach(d => {
        const dec = decodificarDoc(d);
        if (dec) out.push(dec);
      });
      if (!body.nextPageToken) break;
      pageToken = body.nextPageToken;
    }
    return out;
  }

  async function leerDoc(ruta) {
    const { status, body } = await pedir('GET', ruta);
    if (status === 404) return null;
    if (status !== 200) {
      const msg = (body && body.error && body.error.message) || JSON.stringify(body).slice(0, 200);
      throw new Error('Error al leer ' + ruta + ' (' + status + '): ' + msg);
    }
    return decodificarDoc(body);
  }

  async function guardarDoc(ruta, datos, camposPatch) {
    let query = '';
    if (Array.isArray(camposPatch) && camposPatch.length) {
      query = '?' + camposPatch.map(c => 'updateMask.fieldPaths=' + encodeURIComponent(c)).join('&');
    }
    const { status, body } = await pedir('PATCH', ruta + query, { fields: codificarMapa(datos) });
    if (status !== 200) {
      const msg = (body && body.error && body.error.message) || JSON.stringify(body).slice(0, 200);
      throw new Error('Error al guardar ' + ruta + ' (' + status + '): ' + msg);
    }
    return decodificarDoc(body);
  }

  async function reservarAlertaFalla(flujoId, ahora) {
    const ruta = 'estado/automatizaciones';
    const clave = 'flujo_' + flujoId;
    for (let intento = 0; intento < 5; intento++) {
      const lectura = await pedir('GET', ruta);
      if (lectura.status !== 404 && (lectura.status !== 200 || !lectura.body?.updateTime)) {
        throw new Error('No se pudo leer el límite de alertas en Firebase');
      }
      const alertas = decodificarDoc(lectura.body)?.corridas?.alertasFallas || {};
      if (ahora.getTime() - Date.parse(alertas[clave]) < 3600000) return false;
      // Conserva solo las reservas vigentes. La versión evita que dos ejecuciones ganen a la vez.
      const vigentes = Object.fromEntries(Object.entries(alertas)
        .filter(([, en]) => ahora.getTime() - Date.parse(en) < 3600000));
      vigentes[clave] = ahora.toISOString();
      const precondicion = lectura.status === 404 ? 'exists=false'
        : 'updateTime=' + encodeURIComponent(lectura.body.updateTime);
      const escritura = await pedir('PATCH', ruta + '?updateMask.fieldPaths=corridas.alertasFallas&currentDocument.' + precondicion,
        { fields: codificarMapa({ corridas: { alertasFallas: vigentes } }) });
      if (escritura.status === 200) return true;
      if (![409, 412].includes(escritura.status) && escritura.body?.error?.status !== 'FAILED_PRECONDITION') {
        throw new Error('No se pudo reservar el límite de alertas en Firebase');
      }
    }
    throw new Error('No se pudo reservar la alerta por cambios simultáneos en Firebase');
  }

  return { listarColeccion, leerDoc, guardarDoc, reservarAlertaFalla };
}

/* ---------- perfiles y destinatarios ---------- */

function armarPerfiles(usuarios, docSeguridad) {
  const lista = Array.isArray(usuarios) ? usuarios : [];
  const pruebasActivas = !docSeguridad || docSeguridad.personasPrueba !== false;
  const activos = {};
  const todos = {};
  lista.forEach(u => {
    const c = String((u && u.correo) || '').trim().toLowerCase();
    if (!c) return;
    todos[c] = u;
    if (u.activo === true && !u.retirado) activos[c] = u;
  });
  const retiros = mapaRetiros(lista.filter(u => u.retirado).map(u => ({ ...u, alias: u.nombre })));
  return { usuarios: lista, activos, todos, pruebasActivas, retiros };
}

async function cargarPerfilesFs(fsClient) {
  const usuarios = await fsClient.listarColeccion('usuarios');
  const seg = await fsClient.leerDoc('ajustesApp/seguridad');
  const perfiles = armarPerfiles(usuarios, seg);
  const alias = await fsClient.listarColeccion('aliasRetiros');
  perfiles.retiros = mapaRetiros(alias);
  for (const r of alias) delete perfiles.activos[r.correo];
  return perfiles;
}

function esDestinatarioValido(correo, perfiles) {
  const c = String(correo || '').trim().toLowerCase();
  if (perfiles.retiros?.email(c) || !c || c.indexOf('@') < 1) return false;
  if (perfiles.activos[c]) return true;
  if (perfiles.todos[c]) return false;
  return Boolean(perfiles.pruebasActivas && REGEX_PRUEBA.test(c));
}

function esCoordinadorActual(correo, perfiles) {
  const u = perfiles.todos[correo];
  if (!u || u.activo !== true) return false;
  if ([u.correoConfirmado, u.emailVerified, u.email_verified].some(v => v !== undefined && v !== true)) return false;
  // Niveles de Inventario según personas.js. Un permiso explícito prevalece sobre el rol.
  const deRol = { coordproyecto: 'proyecto', coordcompras: 'coordina', financiero: 'finanzas', gerente: 'gerente', jefe: 'jefe' };
  return ['proyecto', 'coordina', 'finanzas', 'gerente', 'jefe'].includes(u.permisos?.inventario ?? deRol[u.rol]);
}

function coordinadorConPermiso(correo, proyectoId, perfiles, omitidos) {
  if (!correo) return false;
  if (esCoordinadorActual(correo, perfiles)) return true;
  omitidos.push({ correo, proyectoId, motivo: 'destinatario sin permiso' });
  return false;
}

function detalleDestinatariosOmitidos(omitidos) {
  return omitidos.length ? ' · destinatario sin permiso en ' + omitidos.length + ' proyecto(s): ' + omitidos.map(o => o.proyectoId).join(', ') : '';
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
        ? (perms.inventario === 'compra' || (!perms.inventario && u.rol === 'compras') || ((perms.inventario === 'bodega' || (!perms.inventario && u.rol === 'asistente')) && extras.indexOf('compra') >= 0))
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

function resolverParaCorreo(raw, perfiles, doc = {}, aviso = {}) {
  const s = String(raw || '').trim().toLowerCase();
  // Una dirección de grupo solo es válida para los avisos destinados a todo ese grupo.
  if (aviso.tipo && s.startsWith('rol:') && !['compra-por-autorizar', 'compra-por-gerente',
    'compra-gerente-decidio', 'compra-para-cotizar', 'compra-autorizada'].includes(aviso.tipo)) return [];
  const solicitante = String(doc.pideCorreo || '').toLowerCase();
  const generales = () => unicos(correosDeRol('gerente', perfiles, 'general'));
  if (s === 'rol:compras') return unicos(correosDeRol('compras', perfiles));
  if (s === 'rol:gerente-general') return generales().filter(c => c !==
    (aviso.tipo === 'compra-gerente-decidio' ? String(aviso.por).toLowerCase() : solicitante));
  if (s === 'rol:coordcompras') {
    const jefes = doc.pideRol === 'jefe' ? [] : Object.keys(perfiles.activos).filter(c => {
      const u = perfiles.activos[c];
      return u.rol === 'jefe' || u.permisos?.inventario === 'jefe';
    });
    const lista = unicos(correosDeRol('coordcompras', perfiles).concat(jefes)).filter(c => c !== solicitante);
    return lista.length ? lista : generales().filter(c => c !== solicitante);
  }
  return esDestinatarioValido(s, perfiles) ? [s] : [];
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

/* ---------- plantilla HTML sobria y destino de prueba ---------- */

function armarCorreoHtml(cfgRaw, o) {
  const cfg = normalizarConfig(cfgRaw);
  // Solo filas que son objetos: una fila vacía, un número o un texto no debe tumbar el correo (hallazgo 10 de la revisión del 17-dic-2026).
  const filas = Array.isArray(o.filas) ? o.filas.filter(f => f && typeof f === 'object' && !Array.isArray(f)).slice(0, 100) : [];
  const total = num(o.total);
  const url = normalizarUrl(cfg.urlApp, o.enlace || '#/inicio');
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
    + '<div style="font-size:15px;font-weight:700;letter-spacing:0.4px;">' + escHtml(cfg.remitente) + '</div>'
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

function prepararEnvioCorreo(cfgRaw, paraOriginal, asunto, textoPlano, htmlBody) {
  const cfg = normalizarConfig(cfgRaw);
  const para = cfg.destinoPrueba || paraOriginal;
  const asuntoFinal = cfg.destinoPrueba ? (asunto + ' (Para: ' + paraOriginal + ')') : asunto;
  return {
    para,
    paraOriginal,
    asunto: asuntoFinal,
    asuntoOriginal: asunto,
    texto: textoPlano,
    html: htmlBody,
    remitente: cfg.remitente
  };
}

/* ---------- estado/automatizaciones y recuperación si el PC estuvo apagado ---------- */

function construirDocEstado(actual, funcionNombre, estadoRun, detalle, extras, fechaRef) {
  const ahora = ahoraDe(fechaRef);
  const hoy = fechaCol(ahora);
  const base = actual && typeof actual === 'object' ? actual : {};
  const corridas = (base.corridas && typeof base.corridas === 'object') ? Object.assign({}, base.corridas) : {};
  const ahoraIso = ahora.toISOString();
  corridas[funcionNombre] = {
    en: ahoraIso,
    estado: estadoRun,
    detalle: recorta(detalle || '', 160),
    dia: hoy
  };
  const ex = extras && typeof extras === 'object' ? extras : {};
  const entero = v => Math.max(0, Math.round(num(v)));
  const errTxt = ex.ultimoError !== undefined
    ? ex.ultimoError
    : (estadoRun === 'error' ? detalle : (base.ultimoError || ''));
  return {
    correosPendientes: entero(ex.correosPendientes != null ? ex.correosPendientes : base.correosPendientes),
    correosEnviadosHoy: entero(ex.correosEnviadosHoy != null ? ex.correosEnviadosHoy : base.correosEnviadosHoy),
    correosError: entero(ex.correosError != null ? ex.correosError : base.correosError),
    fechaHoy: String(ex.fechaHoy || base.fechaHoy || hoy),
    corridas,
    ultimoError: recorta(errTxt || '', 300),
    actualizadoEn: ahoraIso
  };
}

async function registrarEstadoFs(fsClient, funcionNombre, estadoRun, detalle, extras, fechaRef) {
  const actual = await fsClient.leerDoc('estado/automatizaciones');
  const doc = construirDocEstado(actual, funcionNombre, estadoRun, detalle, extras, fechaRef);
  const campos = Object.keys(doc).filter(k => k !== 'corridas');
  await fsClient.guardarDoc('estado/automatizaciones', doc, [...campos, 'corridas.' + funcionNombre]);
  return doc;
}

function yaCorrioHoy(estadoActual, funcionNombre, hoy) {
  const c = estadoActual && estadoActual.corridas && estadoActual.corridas[funcionNombre];
  if (!c || typeof c !== 'object' || c.estado !== 'ok') return false;
  return c.dia === hoy || fechaCol(c.en) === hoy;
}

function debeCorrerProgramado(funcionNombre, estadoActual, fechaRef, opts) {
  const ahora = ahoraDe(fechaRef);
  const hoy = fechaCol(ahora);
  const dow = diaSemanaCol(hoy);
  const hora = horaCol(ahora);
  const o = opts || {};
  if (funcionNombre === 'recordatoriosDiarios' && dow === 0) {
    return { correr: false, motivo: 'domingo', hoy };
  }
  if (o.esManual) {
    return { correr: true, motivo: 'manual', hoy };
  }
  if (Array.isArray(o.diasPermitidos) && o.diasPermitidos.indexOf(dow) < 0) {
    return { correr: false, motivo: 'dia-no-toca', hoy };
  }
  if (typeof o.horaMin === 'number' && hora < o.horaMin) {
    return { correr: false, motivo: 'antes-de-hora', hoy };
  }
  if (yaCorrioHoy(estadoActual, funcionNombre, hoy)) {
    return { correr: false, motivo: 'ya-corrio-hoy', hoy };
  }
  return { correr: true, motivo: 'pendiente-hoy', hoy };
}

function extraerMensajeError(items) {
  const arr = Array.isArray(items) ? items : [items];
  for (const it of arr) {
    const j = it && it.json ? it.json : it;
    if (!j || typeof j !== 'object') continue;
    const msg = (j.error && (j.error.message || j.error.description || (typeof j.error === 'string' ? j.error : '')))
      || j.message
      || j.description;
    if (msg) return recorta(String(msg), 300);
  }
  return 'Error inesperado al ejecutar la automatización';
}

/* ---------- 1. Cola de correos ---------- */

function seleccionarLoteCorreos(todos) {
  const pendientes = (Array.isArray(todos) ? todos : [])
    .filter(c => c && c.estado === 'pendiente')
    .sort((a, b) => String(a.en || '').localeCompare(String(b.en || '')));
  return { lote: pendientes.slice(0, MAX_CORREOS_VUELTA), totalPendientesAntes: pendientes.length };
}

const AVISOS_OPERACION = {
  'compra-gerente-decidio': ['compras', '', 'Decisión de Gerencia'],
  'compra-para-cotizar': ['compras', 'pedido', 'Compra por cotizar'],
  'compra-autorizada': ['compras', 'autorizado', 'Compra autorizada'],
  'compra-por-confirmar': ['compras', 'por-proyecto', 'Cotización por confirmar'],
  'compra-por-autorizar': ['compras', 'pedido', 'Compra por autorizar'],
  'compra-por-gerente': ['compras', 'por-gerente', 'Falta el Gerente'],
  'compra-devuelta': ['compras', 'pedido', 'Cotización devuelta'],
  'compra-rechazada': ['compras', 'rechazado', 'Compra rechazada'],
  'pedido-entregado': ['pedidos', 'entregada', 'Pedido entregado'],
  'pedido-no-entregado': ['pedidos', 'rechazada', 'Pedido no entregado']
};
const ERROR_OPERACION = 'No coincide con la operación';

function enlaceOperacion(c) {
  if (typeof c.enlace !== 'string' || typeof c.tipo !== 'string') return null;
  const m = /^#\/inventario\/(compras|pedidos)\/([A-Za-z0-9_-]{2,80})$/.exec(c.enlace);
  return m && AVISOS_OPERACION[c.tipo]?.[0] === m[1] ? { coleccion: m[1] === 'compras' ? 'compras' : 'solicitudes', id: m[2] } : null;
}

async function leerOperacionesCorreos(fsClient, todos) {
  const { lote } = seleccionarLoteCorreos(todos);
  return new Map(await Promise.all(lote.map(async c => {
    const enlace = enlaceOperacion(c);
    if (!enlace) return [c.id, {}];
    try {
      const doc = await fsClient.leerDoc(enlace.coleccion + '/' + encodeURIComponent(enlace.id));
      const proyecto = doc && ['compra-por-confirmar','compra-para-cotizar','compra-por-autorizar'].includes(c.tipo) && doc.proyectoId
        ? await fsClient.leerDoc('proyectos/' + encodeURIComponent(doc.proyectoId)) : null;
      return [c.id, { doc, proyecto }];
    } catch (e) {
      return [c.id, { errorLectura: 'No se pudo consultar la operación: ' + extraerMensajeError(e) }];
    }
  })));
}

function contenidoOperacion(c, lectura, destino, perfiles) {
  const enlace = enlaceOperacion(c);
  const d = lectura?.doc;
  if (!enlace || !d || enlace.id !== d.id) return null;
  const [familia, estado, titulo] = AVISOS_OPERACION[c.tipo];
  const compra = familia === 'compras';
  if (c.tipo === 'compra-gerente-decidio') {
    if (c.paraCorreo !== 'rol:gerente-general' || !['autorizado', 'rechazado'].includes(c.resumen) || !fechaHoraCol(c.en)) return null;
    const quien = perfiles.retiros?.email(c.por) || perfiles.todos[c.por]?.nombre || c.por;
    const accion = c.resumen === 'autorizado' ? 'autorizó' : 'rechazó';
    return { asunto: titulo + ' · ' + enlace.id, resumen: quien + ' ' + accion + ' la compra el ' + fechaHoraCol(c.en) + ' (hora de Colombia).',
      proyecto: c.proyecto, filas: [], total: c.total, enlace: c.enlace };
  }
  const coord = lectura.proyecto?.coordinadorCorreo;
  const faltaCotizar = coord && (d.confirmaCorreo !== coord || !(d.totalConfirmado > 0));
  const total = compra ? d.valorAprox : 0; // Los pedidos de material no llevan valor en el correo.
  if (!Number.isSafeInteger(total) || total < 0 || c.total !== total) return null;

  const ls = compra ? lineasCompra(d) : lineasPedido(d);
  const parcial = !compra && d.estado === 'parcial';
  const sinStock = !compra && c.tipo === 'pedido-no-entregado' && ['pendiente', 'parcial'].includes(d.estado)
    && d.fechaEntrega && ls.some(l => l.estado === 'no' || (l.estado === 'parcial' && l.motivo));
  if (d.estado !== estado && !(c.tipo === 'pedido-entregado' && parcial) && !sinStock) return null;

  const correoRegistrado = String(d.pideCorreo || '').trim().toLowerCase();
  if (c.tipo === 'compra-por-confirmar') {
    if (destino !== String(lectura.proyecto?.coordinadorCorreo || '').trim().toLowerCase()) return null;
    // Las personas de prueba pueden confirmar compras de sus proyectos en la demo.
    if (!esCoordinadorActual(destino, perfiles)
      && !(perfiles.pruebasActivas && !perfiles.todos[destino] && /^coordproyecto\./.test(destino) && REGEX_PRUEBA.test(destino))) return null;
  } else if (c.tipo === 'compra-para-cotizar' || c.tipo === 'compra-autorizada') {
    if (c.paraCorreo !== 'rol:compras' || (c.tipo === 'compra-para-cotizar' && !faltaCotizar)) return null;
  } else if (c.tipo === 'compra-por-gerente') {
    if (c.paraCorreo !== 'rol:gerente-general') return null;
  } else if (c.tipo === 'compra-por-autorizar') {
    if (faltaCotizar || c.paraCorreo !== (d.pideRol === 'coordcompras' ? 'rol:gerente-general' : 'rol:coordcompras') || d.motivoDevolucion) return null;
  } else if (destino !== correoRegistrado) return null;

  const motivo = c.tipo === 'compra-devuelta' ? d.motivoDevolucion
    : c.tipo === 'compra-rechazada' ? d.motivoRechazo
      : !compra ? d.motivo : '';
  if (c.tipo === 'compra-devuelta' && !motivo) return null;
  const nombre = compra ? d.que : d.articulo;
  const asunto = (c.tipo === 'pedido-entregado' && parcial ? 'Entrega parcial de tu pedido' : sinStock ? 'Pedido sin stock' : titulo) + ' · ' + (nombre || d.id);
  const resumen = asunto + (compra ? ' por ' + cop(total) : '') + '.' + (c.tipo === 'compra-autorizada' ? ' Autorizó ' + (perfiles.retiros?.email(d.autorizaCorreo) || perfiles.retiros?.visible(d, familia).autoriza || d.autoriza || d.autorizaCorreo) + '.' : '') + (motivo ? ' ' + motivo : '');
  const cantidadTxt = (cantidad, unidad) => (num(cantidad) + ' ' + (unidad || '')).trim();
  const parcialAnterior = !compra && !d.lineas?.length && /^Se entregaron (\d+) de (\d+)/.exec(d.motivo || '');
  const filas = ls.filter(l => l && typeof l === 'object' && !Array.isArray(l)).slice(0, 100).map(l => {
    const pedido = cantidadTxt(l.cantidad, l.unidad);
    const entregado = cantidadTxt(parcialAnterior ? parcialAnterior[1] : l.entregado, l.unidad);
    return {
      articulo: recorta(compra ? l.que : l.articulo, 120),
      cantidad: compra ? pedido : (entregado + ' de ' + pedido),
      valor: compra ? num(l.valor) : 0
    };
  });
  return { asunto, resumen, proyecto: d.proyecto || d.proyectoId, filas, total, enlace: c.enlace };
}

function prepararLoteCorreos(cfgRaw, perfiles, todos, fechaRef, operaciones = new Map()) {
  const cfg = normalizarConfig(cfgRaw);
  const ahora = ahoraDe(fechaRef);
  const ahoraIso = ahora.toISOString();
  const hoy = fechaCol(ahora);
  const { lote, totalPendientesAntes } = seleccionarLoteCorreos(todos);
  const paraEnviar = [];
  const invalidos = [];
  const sinEnvio = [];

  lote.forEach(c => {
    const intentos = num(c.intentos) + 1;
    const destinos = resolverParaCorreo(c.paraCorreo, perfiles, operaciones.get(c.id)?.doc || {}, c);
    const marcarInvalido = (msg, patch) => {
      const error = recorta(msg, 300);
      (msg ? invalidos : sinEnvio).push({
        correoId: c.id,
        intentos,
        error,
        patch: patch || {
          datos: { estado: 'error', intentos, error, ultimoIntento: ahoraIso },
          campos: ['estado', 'intentos', 'error', 'ultimoIntento']
        }
      });
    };
    if (!destinos.length) {
      if (c.tipo === 'compra-gerente-decidio' && c.paraCorreo === 'rol:gerente-general') {
        marcarInvalido('', patchCorreoEnviado(intentos, ahoraIso));
        return;
      }
      marcarInvalido('Destinatario no es un perfil activo: ' + String(c.paraCorreo || ''));
      return;
    }
    // Un correo con datos raros se marca con error y NO detiene a los demás de la misma vuelta.
    try {
      const operacion = /^(compra|pedido)-/.test(c.tipo);
      const lectura = operaciones.get(c.id);
      if (operacion && lectura?.errorLectura) {
        marcarInvalido(lectura.errorLectura, patchCorreoFallo(intentos, lectura.errorLectura, ahoraIso));
        return;
      }
      const contenido = operacion ? contenidoOperacion(c, lectura, destinos[0], perfiles) : c;
      if (!contenido) { marcarInvalido(ERROR_OPERACION); return; }
      const html = armarCorreoHtml(cfg, {
        titulo: contenido.asunto,
        resumen: contenido.resumen,
        proyecto: contenido.proyecto,
        filas: contenido.filas,
        total: contenido.total,
        enlace: contenido.enlace
      });
      const textoPlano = [
        contenido.asunto,
        contenido.proyecto ? 'Proyecto: ' + contenido.proyecto : '',
        contenido.resumen || '',
        c.tipo === 'compra-autorizada' ? contenido.filas.map(f => f.articulo + ' · ' + f.cantidad).join('\n') : '',
        num(contenido.total) > 0 ? 'Total: ' + cop(contenido.total) : '',
        'Revisar en la app: ' + normalizarUrl(cfg.urlApp, contenido.enlace),
        'Aprueba dentro de la app; este correo no aprueba nada.'
      ].filter(Boolean).join('\n\n');
      const anteriores = c.destinosEnviados || [];
      const pendientes = destinos.filter(d => !anteriores.includes(d));
      if (!pendientes.length) { marcarInvalido('', patchCorreoEnviado(intentos, ahoraIso)); return; }
      for (const destino of pendientes) {
        const envio = prepararEnvioCorreo(cfg, destino, contenido.asunto || 'Aviso de Control', textoPlano, html);
        paraEnviar.push(Object.assign({
          correoId: c.id, envioId: c.id + ':' + destino, destino, anteriores, pendientes, intentos, ahoraIso, hoy
        }, envio));
      }
    } catch (e) {
      marcarInvalido('No se pudo armar el correo: ' + extraerMensajeError(e));
    }
  });

  return { paraEnviar, invalidos, sinEnvio, totalPendientesAntes, ahoraIso, hoy };
}

function patchCorreoEnviado(intentos, ahoraIso) {
  return {
    datos: {
      estado: 'enviado',
      enviadoEn: ahoraIso,
      intentos: Math.max(1, Math.round(num(intentos))),
      error: '',
      ultimoIntento: ahoraIso
    },
    campos: ['estado', 'enviadoEn', 'intentos', 'error', 'ultimoIntento']
  };
}

function patchCorreoFallo(intentos, motivo, ahoraIso) {
  const n = Math.max(1, Math.round(num(intentos)));
  const estadoNuevo = n >= MAX_INTENTOS ? 'error' : 'pendiente';
  return {
    estadoNuevo,
    datos: {
      estado: estadoNuevo,
      intentos: n,
      error: recorta(motivo || 'Error al enviar el correo', 300),
      ultimoIntento: ahoraIso
    },
    campos: ['estado', 'intentos', 'error', 'ultimoIntento']
  };
}

function resumirConteosCorreos(todos, hoy) {
  const lista = Array.isArray(todos) ? todos : [];
  return {
    correosPendientes: lista.filter(c => c && c.estado === 'pendiente').length,
    correosEnviadosHoy: lista.filter(c => c && c.estado === 'enviado' && fechaCol(c.enviadoEn) === hoy).length,
    correosError: lista.filter(c => c && c.estado === 'error').length,
    fechaHoy: hoy
  };
}

function detalleCorridaCorreos(enviados, pendientes, errores) {
  const partes = [
    plural(enviados, 'enviado', 'enviados'),
    plural(pendientes, 'pendiente', 'pendientes')
  ];
  if (errores > 0) partes.push(plural(errores, 'con fallo', 'con fallo'));
  return partes.join(', ');
}

/* ---------- 2. Recordatorios diarios ---------- */

function construirCorreosRecordatorios(cfgRaw, perfiles, datos, fechaRef) {
  const cfg = normalizarConfig(cfgRaw);
  const ahora = ahoraDe(fechaRef);
  const hoy = fechaCol(ahora);
  const dow = diaSemanaCol(hoy);
  if (dow === 0) return { omitido: 'domingo', hoy, correos: [] };

  const proyectos = (datos && datos.proyectos) || [];
  const compras = (datos && datos.compras) || [];
  const solicitudes = (datos && datos.solicitudes) || [];
  const articulos = (datos && datos.articulos) || [];

  const proyPorId = {};
  proyectos.forEach(p => { proyPorId[p.codigo || p.id] = p; });

  const porPersona = {};
  const agregar = (correo, seccion, texto, enlace) => {
    const dest = esDestinatarioValido(correo, perfiles) ? String(correo).trim().toLowerCase() : '';
    if (!dest) return;
    if (!porPersona[dest]) porPersona[dest] = [];
    if (porPersona[dest].some(x => x.seccion === seccion && x.texto === texto)) return;
    porPersona[dest].push({ seccion, texto, enlace: enlace || '#/inventario/hacer' });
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
    const haceTxt = 'hace ' + plural(dias, 'día', 'días');
    if (c.estado === 'por-proyecto' && dias > 1 && coord) {
      agregar(coord, 'Compras por confirmar del proyecto', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · ' + haceTxt + ')', enlace);
    } else if (c.estado === 'pedido' && dias > 1) {
      const faltaCot = coord && String(c.confirmaCorreo || '').toLowerCase() !== coord;
      if (!faltaCot) {
        if (c.pideRol === 'coordcompras') {
          agregarRol('gerente', 'Compras por autorizar', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · ' + haceTxt + ')', enlace, 'general');
        } else {
          agregarRol('coordcompras', 'Compras por autorizar', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · ' + haceTxt + ')', enlace);
        }
      }
    } else if (c.estado === 'por-gerente' && dias > 1) {
      agregarRol('gerente', 'Compras pendientes del Gerente general', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · ' + haceTxt + ')', enlace, 'general');
    } else if (c.estado === 'autorizado' && dias > 3) {
      agregarRol('compras', 'Compras autorizadas sin comprar', (c.que || 'Compra') + ' (' + cop(c.valorAprox) + ' · ' + haceTxt + ')', enlace);
    }
  });

  solicitudes.forEach(s => {
    if (s.estado !== 'pendiente' && s.estado !== 'parcial') return;
    const dias = diasEntre(fechaCol(s.fecha), hoy);
    if (dias > 2) {
      agregarRol('bodega', 'Pedidos de material sin entregar', (s.articulo || 'Pedido') + ' · pidió ' + (perfiles.retiros?.visible(s, 'solicitudes').pide || s.pide || 'sin nombre') + ' (hace ' + plural(dias, 'día', 'días') + ')', '#/inventario/pedidos/' + s.id);
    }
  });

  const bajos = articulos.filter(a => num(a.cantidad) <= num(a.minimo));
  bajos.forEach(a => {
    const txt = (a.nombre || 'Artículo') + ' (' + (a.bodega || 'Riohacha') + '): ' + num(a.cantidad) + ' de ' + num(a.minimo) + ' mín.';
    agregarRol('bodega', 'Artículos bajos del mínimo', txt, '#/inventario/existencias');
    agregarRol('compras', 'Artículos bajos del mínimo', txt, '#/inventario/existencias');
  });

  const correos = [];
  Object.keys(porPersona).forEach(correo => {
    const items = porPersona[correo];
    if (!items.length) return;
    const grupos = {};
    items.forEach(it => {
      if (!grupos[it.seccion]) grupos[it.seccion] = [];
      grupos[it.seccion].push(it);
    });
    const htmlExtra = Object.keys(grupos).map(sec => {
      const lis = grupos[sec].map(it => '<li style="margin:4px 0;"><a href="' + escHtml(normalizarUrl(cfg.urlApp, it.enlace)) + '" style="color:#0B5A8A;text-decoration:none;">' + escHtml(it.texto) + '</a></li>').join('');
      return '<h3 style="margin:16px 0 6px;font-size:14px;color:#0B5A8A;">' + escHtml(sec) + ' (' + grupos[sec].length + ')</h3><ul style="margin:0;padding-left:18px;font-size:13px;">' + lis + '</ul>';
    }).join('');
    const asunto = 'Recordatorio diario: tienes ' + plural(items.length, 'pendiente', 'pendientes');
    const html = armarCorreoHtml(cfg, {
      titulo: 'Lo que tienes esperando hoy',
      asunto,
      resumen: 'Este es el resumen de pendientes acumulados al ' + fechaHoraCol(ahora) + '.',
      htmlExtra,
      enlace: '#/inventario/hacer'
    });
    const texto = asunto + '\n\n' + items.map(it => '- [' + it.seccion + '] ' + it.texto).join('\n')
      + '\n\nRevisar en la app: ' + normalizarUrl(cfg.urlApp, '#/inventario/hacer')
      + '\nAprueba dentro de la app; este correo no aprueba nada.';
    correos.push(Object.assign({
      totalPendientes: items.length,
      hoy,
      ahoraIso: ahora.toISOString()
    }, prepararEnvioCorreo(cfg, correo, asunto, texto, html)));
  });

  return { omitido: '', hoy, correos };
}

/* ---------- 3. Balance de proyecto y resumen semanal ---------- */

function balanceDeProyecto(p, compras, movimientos, solicitudes) {
  const cod = p.codigo || p.id;
  const comps = (compras || []).filter(c => c.proyectoId === cod);
  const sols = (solicitudes || []).filter(s => s.proyectoId === cod);
  const sals = (movimientos || []).filter(m => m.proyectoId === cod && m.tipo === 'salida' && m.motivo !== 'traslado');
  const pagado = comps.filter(c => HECHAS_COMPRA.indexOf(c.estado) >= 0).reduce((s, c) => s + num(c.valorReal), 0);
  const autorizado = comps.filter(c => c.estado === 'autorizado').reduce((s, c) => s + num(c.valorAprox), 0);
  const entregado = sals.reduce((s, m) => s + (m.valor != null ? num(m.valor) : Math.abs(num(m.cantidad)) * num(m.costoUnit)), 0);
  const gasto = pagado + autorizado + entregado;
  const pendientes = sols.filter(s => s.estado === 'pendiente' || s.estado === 'parcial').length
    + comps.filter(c => ABIERTAS_COMPRA.indexOf(c.estado) >= 0 || (c.estado === 'sin-autorizar' && !c.revisada)).length;
  return { comps, sols, sals, pagado, autorizado, entregado, gasto, pendientes };
}

function construirCorreosResumenSemanal(cfgRaw, perfiles, datos, fechaRef) {
  const cfg = normalizarConfig(cfgRaw);
  const ahora = ahoraDe(fechaRef);
  const hoy = fechaCol(ahora);
  const sem = semanaReunion(hoy);
  const enSem = f => { const d = fechaCol(f); return Boolean(d && d >= sem.desde && d <= sem.hasta); };

  const proyectos = (datos && datos.proyectos) || [];
  const compras = (datos && datos.compras) || [];
  const solicitudes = (datos && datos.solicitudes) || [];
  const movimientos = (datos && datos.movimientos) || [];
  const articulos = (datos && datos.articulos) || [];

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
    + '<li><b>Compras de la semana:</b> ' + plural(pedidasSem, 'pedida', 'pedidas') + ', ' + plural(compsSem.length, 'ejecutada', 'ejecutadas') + ' por ' + escHtml(cop(totalCompSem)) + '.</li>'
    + '<li><b>Pedidos de material:</b> ' + plural(solsSem, 'llegado', 'llegados') + ', ' + plural(solsEntSem, 'entregado', 'entregados') + '.</li>'
    + '<li><b>Movimientos de bodega:</b> ' + plural(movsEntSem, 'entrada', 'entradas') + ' y ' + plural(movsSalSem, 'salida', 'salidas') + '.</li>'
    + '<li><b>Estado de existencias hoy:</b> ' + plural(agotados, 'agotado', 'agotados') + ' y ' + plural(bajos, 'bajo del mínimo', 'bajos del mínimo') + '.</li>'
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

  const correos = [];
  const ahoraIso = ahora.toISOString();
  const omitidos = [];
  const porCoord = new Map();
  resumenProyectos.forEach(x => {
    if (!coordinadorConPermiso(x.coordinadorCorreo, x.codigo, perfiles, omitidos)) return;
    if (!porCoord.has(x.coordinadorCorreo)) porCoord.set(x.coordinadorCorreo, []);
    porCoord.get(x.coordinadorCorreo).push(x);
  });
  const rechazados = new Set(omitidos.map(o => o.correo));
  const direccion = unicos(correosDeRol('jefe', perfiles).concat(correosDeRol('gerente', perfiles))).filter(c => !rechazados.has(c));
  direccion.forEach(c => {
    correos.push(Object.assign({
      tipoDestinatario: 'direccion',
      desde: sem.desde,
      hasta: sem.hasta,
      ahoraIso
    }, prepararEnvioCorreo(cfg, c, asuntoGen, textoDir, htmlDir)));
  });

  porCoord.forEach((suyos, coord) => {
    const asuntoC = 'Resumen semanal de tus proyectos · ' + sem.etiqueta;
    const htmlC = armarCorreoHtml(cfg, {
      titulo: 'Resumen semanal de tus proyectos',
      asunto: asuntoC,
      resumen: 'Corte miércoles a martes: ' + sem.etiqueta + '.',
      htmlExtra: htmlTablaProy(suyos),
      enlace: '#/inventario/proyectos'
    });
    const textoC = asuntoC + '\n' + suyos.map(x => '- ' + x.codigo + ': comprado semana ' + cop(x.compradoSem) + ', gasto ' + cop(x.gasto) + ', pendientes ' + x.pendientes).join('\n');
    correos.push(Object.assign({
      tipoDestinatario: 'coordinador',
      desde: sem.desde,
      hasta: sem.hasta,
      ahoraIso
    }, prepararEnvioCorreo(cfg, coord, asuntoC, textoC, htmlC)));
  });

  return { desde: sem.desde, hasta: sem.hasta, etiqueta: sem.etiqueta, correos, omitidos };
}

/* ---------- 4. Alerta de presupuesto (80 % y 100 %) ---------- */

function construirAlertasPresupuesto(cfgRaw, perfiles, datos, fechaRef) {
  const cfg = normalizarConfig(cfgRaw);
  const ahora = ahoraDe(fechaRef);
  const ahoraIso = ahora.toISOString();
  const proyectos = (datos && datos.proyectos) || [];
  const compras = (datos && datos.compras) || [];
  const movimientos = (datos && datos.movimientos) || [];
  const alertas = (datos && datos.alertas) || [];

  const yaAvisadas = {};
  alertas.forEach(a => { if (a && a.id) yaAvisadas[a.id] = true; });

  const jefeYGerente = unicos(correosDeRol('jefe', perfiles).concat(correosDeRol('gerente', perfiles, 'general')));
  const alertasNuevas = [];
  const correos = [];
  const omitidos = [];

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
    const coordValido = coordinadorConPermiso(coord, cod, perfiles, omitidos);
    const destinos = unicos(coordValido ? jefeYGerente.concat(coord) : jefeYGerente.filter(c => c !== coord));
    const asunto = 'Alerta de presupuesto (' + umbral + ' %) · ' + cod + ' ' + (p.nombre || '');
    const resumen = 'El proyecto ' + cod + ' (' + (p.nombre || '') + ') llegó al ' + String(pct).replace('.', ',')
      + ' % de su presupuesto: gasto acumulado ' + cop(b.gasto) + ' de ' + cop(pres) + '.';
    const html = armarCorreoHtml(cfg, {
      titulo: 'Alerta de presupuesto: ' + umbral + ' %',
      asunto,
      proyecto: cod + ' · ' + (p.nombre || ''),
      resumen,
      enlace: '#/inventario/proyectos'
    });
    const texto = asunto + '\n\n' + resumen + '\n\nRevisar en la app: ' + normalizarUrl(cfg.urlApp, '#/inventario/proyectos')
      + '\nAprueba dentro de la app; este correo no aprueba nada.';

    const alertaId = umbral === 100 ? id100 : id80;
    const registro = {
      tipo: 'presupuesto',
      proyectoId: cod,
      umbral,
      pct,
      gasto: b.gasto,
      presupuesto: pres,
      en: ahoraIso,
      avisados: destinos
    };
    const guardarTambien80 = umbral === 100 && !yaAvisadas[id80];
    const registro80 = guardarTambien80 ? Object.assign({}, registro, { umbral: 80 }) : null;

    alertasNuevas.push({
      alertaId,
      id80,
      guardarTambien80,
      registro,
      registro80
    });
    yaAvisadas[alertaId] = true;
    if (guardarTambien80) yaAvisadas[id80] = true;

    destinos.forEach(d => {
      correos.push(Object.assign({
        alertaId,
        id80,
        guardarTambien80,
        registro,
        registro80,
        ahoraIso
      }, prepararEnvioCorreo(cfg, d, asunto, texto, html)));
    });
  });

  return { disparadas: alertasNuevas.length, alertasNuevas, correos, omitidos };
}

/* ---------- 5. Copia a Google Sheets y rotación de historial en Drive ---------- */

function lineasCompra(c) {
  return Array.isArray(c.lineas) && c.lineas.length ? c.lineas
    : [{ que: c.que || '', cantidad: num(c.cantidad), unidad: c.unidad || '', valor: num(c.valorAprox) }];
}

function lineasPedido(s) {
  if (!Array.isArray(s.lineas) || !s.lineas.length) {
    const entregado = s.estado === 'entregada' ? num(s.cantidad) : 0;
    return [{ articulo: s.articulo || '', cantidad: num(s.cantidad), unidad: s.unidad || '', entregado, estado: s.estado || '', bodegaSurte: s.bodegaSurte || '', motivo: s.motivo || '' }];
  }
  const ents = Array.isArray(s.entregas) ? s.entregas : null;
  return s.lineas.map((l, i) => {
    const base = l && typeof l === 'object' ? l : {};
    if (!ents) return base;
    const e = ents[i] && typeof ents[i] === 'object' ? ents[i] : {};
    return Object.assign({}, base, {
      entregado: num(e.entregado),
      estado: e.estado || 'pendiente',
      bodegaSurte: e.bodegaSurte || '',
      motivo: e.motivo || ''
    });
  });
}

function limpiarCelda(v) {
  if (v == null) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const s = String(v);
  if (/^data:image\//i.test(s.trim())) return '';
  return s;
}

function armarPestana(nombre, encabezados, filas) {
  const limpias = (filas || []).map(f => f.map(limpiarCelda));
  return { nombre, encabezados, filas: limpias };
}

function construirTablasSheets(col, fechaRef) {
  const ahora = ahoraDe(fechaRef);
  const hoy = fechaCol(ahora);
  const retiros = mapaRetiros(col?.aliasRetiros || []);
  const d = {};
  for (const [k, filas] of Object.entries(col || {})) {
    if (Array.isArray(filas)) d[k] = filas.map(x => retiros.visible(x, k));
  }
  const proyectos = d.proyectos || [];
  const articulos = d.articulos || [];
  const movimientos = d.movimientos || [];
  const solicitudes = d.solicitudes || [];
  const compras = d.compras || [];
  const equipos = d.equipos || [];
  const hojas = d.hojas || [];
  const vehiculos = d.vehiculos || [];
  const novedades = d.novedades || [];
  const tanqueos = d.tanqueos || [];
  const reuniones = d.reuniones || [];

  const pestanas = [];

  pestanas.push(armarPestana('Proyectos',
    ['Código', 'Nombre', 'Estado', 'Sede', 'Coordinador', 'Inicio', 'Fin', 'Presupuesto', 'Cliente'],
    proyectos.map(p => [p.codigo || p.id, p.nombre || '', p.estado || '', p.sede || '', p.coordinadorNombre || '',
      fechaHoraCol(p.inicio), fechaHoraCol(p.fin), num(p.presupuesto), p.cliente || ''])));

  pestanas.push(armarPestana('Artículos',
    ['ID', 'Código', 'Nombre', 'Categoría', 'Bodega', 'Unidad', 'Cantidad', 'Mínimo', 'Máximo', 'Costo unitario', 'Valor total', 'Ubicación', 'Proveedor', 'Último conteo'],
    articulos.map(a => [a.id, a.codigo || '', a.nombre || '', a.categoria || '', a.bodega || 'Riohacha', a.unidad || '',
      num(a.cantidad), num(a.minimo), num(a.maximo), num(a.costo), num(a.cantidad) * num(a.costo),
      a.ubicacion || '', a.proveedor || '', fechaHoraCol(a.ultimoConteo)])));

  pestanas.push(armarPestana('Movimientos',
    ['ID', 'Fecha', 'Bodega', 'Tipo', 'Motivo', 'Artículo', 'Cantidad', 'Costo unitario', 'Valor', 'Saldo', 'Persona', 'Proyecto', 'Registró', 'Nota'],
    movimientos.map(m => [m.id, fechaHoraCol(m.fecha), m.bodega || '', m.tipo || '', m.motivo || '', m.articulo || '',
      num(m.cantidad), num(m.costoUnit), num(m.valor), num(m.saldo), m.persona || '', m.proyecto || '', m.por || '', m.nota || ''])));

  const filasPedidos = [];
  solicitudes.forEach(s => {
    lineasPedido(s).forEach((l, i) => {
      filasPedidos.push([s.id, fechaHoraCol(s.fecha), s.bodega || '', s.estado || '', s.pide || '', s.proyecto || '', s.paraQue || '',
        i + 1, l.articulo || '', num(l.cantidad), l.unidad || '', num(l.entregado), l.estado || '', l.bodegaSurte || '', l.motivo || '']);
    });
  });
  pestanas.push(armarPestana('Pedidos por línea',
    ['ID pedido', 'Fecha', 'Bodega', 'Estado pedido', 'Pidió', 'Proyecto', 'Para qué', 'Línea', 'Artículo', 'Cantidad', 'Unidad', 'Entregado', 'Estado línea', 'Bodega surte', 'Motivo'],
    filasPedidos));

  const filasCompras = [];
  compras.forEach(c => {
    lineasCompra(c).forEach((l, i) => {
      filasCompras.push([c.id, fechaHoraCol(c.fechaPedido), fechaHoraCol(c.fechaCompra), c.estado || '', c.proyectoId || '', c.proyecto || '',
        c.pide || '', c.autoriza || '', c.proveedor || c.proveedorSug || '', i + 1, l.que || '', num(l.cantidad), l.unidad || '',
        num(l.valor), num(c.valorAprox), num(c.valorReal)]);
    });
  });
  pestanas.push(armarPestana('Compras por línea',
    ['ID compra', 'Fecha pedido', 'Fecha compra', 'Estado', 'Código proyecto', 'Proyecto', 'Pidió', 'Autorizó', 'Proveedor', 'Línea', 'Artículo', 'Cantidad', 'Unidad', 'Valor línea', 'Total aprox.', 'Total pagado'],
    filasCompras));

  // Sin cédulas (asignadoCedula excluida).
  pestanas.push(armarPestana('Equipos',
    ['ID', 'Serial', 'Tipo', 'Marca', 'Modelo', 'Sede', 'Estado', 'Asignado a', 'Proyecto', 'Último mtto', 'Último backup', 'Observaciones'],
    equipos.map(e => [e.id, e.serial || '', e.tipo || '', e.marca || '', e.modelo || '', e.sede || 'Bogotá', e.estado || '',
      e.asignadoA || '', e.proyecto || '', fechaHoraCol(e.ultimoMtto), fechaHoraCol(e.ultimoBackup), e.obs || ''])));

  // Actas: sin cédula, sin firmas ni fotos.
  pestanas.push(armarPestana('Actas',
    ['ID', 'Número', 'Sede', 'Fecha', 'Persona', 'Proyecto', 'Equipos', 'Revisión', 'Revisada por', 'Devoluciones'],
    hojas.map(h => {
      const seriales = (Array.isArray(h.equipos) ? h.equipos : []).map(x => (x && x.serial) || '').filter(Boolean).join(', ');
      const devs = Array.isArray(h.devoluciones) ? h.devoluciones.length : 0;
      return [h.id, num(h.numero), h.sede || 'Bogotá', fechaHoraCol(h.en || h.fecha), h.persona || '', h.proyecto || '',
        seriales, h.revision || '', h.revisadaPor || '', devs];
    })));

  pestanas.push(armarPestana('Carros',
    ['ID', 'Placa', 'Sede', 'Marca', 'Modelo', 'Año', 'Color', 'Estado', 'Conductor', 'Kilometraje', 'SOAT', 'Técnico-mecánica'],
    vehiculos.map(v => [v.id, v.placa || '', v.sede || 'Bogotá', v.marca || '', v.modelo || '', v.anio || '', v.color || '',
      v.estado || '', v.conductor || '', num(v.km), fechaHoraCol(v.soat), fechaHoraCol(v.tecno)])));

  // Novedades: sin foto ni fotoInfo.
  pestanas.push(armarPestana('Novedades',
    ['ID', 'Fecha', 'Placa', 'Sede', 'Tipo', 'Kilometraje', 'Descripción', 'Reportó', 'Costo', 'Revisada', 'Revisada por', 'Nota'],
    novedades.map(n => [n.id, fechaHoraCol(n.fecha), n.placa || '', n.sede || 'Bogotá', n.tipo || '', num(n.km),
      n.descripcion || '', n.reporta || '', num(n.costo), n.revisada ? 'Sí' : 'No', n.revisadaPor || '', n.nota || ''])));

  // Tanqueos: sin foto ni fotoInfo.
  pestanas.push(armarPestana('Tanqueos',
    ['ID', 'Fecha', 'Placa', 'Sede', 'Kilometraje', 'Galones', 'Valor', 'Tanque lleno', 'Registró'],
    tanqueos.map(t => [t.id, fechaHoraCol(t.fecha), t.placa || '', t.sede || 'Bogotá', num(t.km),
      num(t.galones), num(t.valor), t.lleno ? 'Sí' : 'No', t.por || ''])));

  pestanas.push(armarPestana('Reuniones',
    ['ID', 'Fecha', 'Hora', 'Comunidad', 'Lugar', 'Proyecto', 'Asistentes', 'Estado', 'Creada por'],
    reuniones.map(r => [r.id, fechaHoraCol(r.fecha), r.hora || '', r.comunidad || '', r.lugar || '', r.proyecto || '',
      num(r.asistentes), r.estado || '', r.por || ''])));

  const totalFilas = pestanas.reduce((s, p) => s + p.filas.length, 0);
  return {
    pestanas,
    totalFilas,
    hoy,
    ahoraIso: ahora.toISOString(),
    fechaHoraTexto: fechaHoraCol(ahora),
    carpetaHistorialNombre: CARPETA_HISTORIAL_NOMBRE,
    nombreHistorialHoy: 'Historial ' + hoy,
    encabezadosRegistro: ENCABEZADOS_REGISTRO.slice()
  };
}

function prepararPeticionesSheets(tablasRes, titulosExistentes) {
  const existentes = {};
  (titulosExistentes || []).forEach(t => { if (t) existentes[String(t)] = true; });
  const pestanas = (tablasRes && tablasRes.pestanas) || [];
  const necesarias = pestanas.map(p => p.nombre).concat(['Registro']);
  const faltantes = necesarias.filter(n => !existentes[n]);
  const registroEsNuevo = !existentes.Registro;

  return {
    faltantes,
    hayFaltantes: faltantes.length > 0,
    registroEsNuevo,
    batchUpdateBody: {
      requests: faltantes.map(title => ({ addSheet: { properties: { title } } }))
    },
    batchClearBody: {
      ranges: pestanas.map(p => "'" + p.nombre + "'!A:Z")
    },
    batchUpdateValuesBody: {
      valueInputOption: 'RAW',
      data: pestanas.map(p => ({
        range: "'" + p.nombre + "'!A1",
        values: [p.encabezados].concat(p.filas)
      }))
    }
  };
}

function planificarHistorialDrive(archivos, hoy, carpetaId, maxHistorial) {
  const limite = typeof maxHistorial === 'number' && maxHistorial > 0 ? maxHistorial : MAX_HISTORIAL_DRIVE;
  const nombreHoy = 'Historial ' + hoy;
  const lista = Array.isArray(archivos) ? archivos : [];
  let yaExiste = false;
  const existentes = [];

  lista.forEach(f => {
    const nom = String((f && (f.name || f.nombre)) || '');
    if (nom === nombreHoy) yaExiste = true;
    if (/^Historial \d{4}-\d{2}-\d{2}$/.test(nom)) {
      existentes.push({ id: f.id || '', name: nom });
    }
  });

  if (!yaExiste) {
    existentes.push({ id: '', name: nombreHoy, esNuevo: true });
  }
  existentes.sort((a, b) => b.name.localeCompare(a.name));
  const paraBorrar = existentes.slice(limite).filter(x => x.id);

  return {
    carpetaId: String(carpetaId || ''),
    nombreHoy,
    crearCopia: !yaExiste,
    cuerpoCopia: {
      name: nombreHoy,
      parents: carpetaId ? [String(carpetaId)] : []
    },
    paraBorrar,
    hayParaBorrar: paraBorrar.length > 0,
    borradosCount: paraBorrar.length
  };
}

function construirRegistroSheets(tablasRes, planHist, registroEsNuevo) {
  const total = num(tablasRes && tablasRes.totalFilas);
  const creado = Boolean(planHist && planHist.crearCopia);
  const nombreHoy = (planHist && planHist.nombreHoy) || ('Historial ' + (tablasRes && tablasRes.hoy || ''));
  const detalle = plural(total, 'fila', 'filas') + ' en 11 pestañas' + (creado ? ' · creado ' + nombreHoy : '');
  const fila = [
    (tablasRes && tablasRes.fechaHoraTexto) || '',
    'copiarASheets',
    'OK',
    total,
    detalle
  ];
  const values = registroEsNuevo ? [ENCABEZADOS_REGISTRO.slice(), fila] : [fila];
  return {
    detalle,
    fila,
    appendBody: { values }
  };
}

// --- fin-logica-n8n ---

// --- archivo-fotos ---
const LADOS_ARCHIVO = ['frente', 'atras', 'izquierda', 'derecha', 'llantas'];

function fechaArchivo(d) {
  const fecha = Object.prototype.hasOwnProperty.call(d, 'servidorEn') ? d.servidorEn : d.fecha;
  if (typeof fecha !== 'string' || !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?$/.test(fecha)) return NaN;
  const local = fecha.length === 10 ? fecha + 'T00:00:00' : fecha;
  return Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(local) ? local : local + '-05:00');
}

async function buscarFotos(http, aj, token, ahora) {
  const raiz = aj.raizFotos;
  const dias = Number(aj.diasFotos);
  const prueba = aj.registroPrueba;
  if (!raiz || raiz.length > 150 || !raiz.split('/').every(x => /^[A-Za-z0-9_-][A-Za-z0-9 _-]*$/.test(x) && x === x.trim())
    || !Number.isInteger(dias) || dias < 60 || (prueba && !/^(novedades|tanqueos)\/[A-Za-z0-9_-]{1,100}$/.test(prueba))) {
    throw new Error('Revisa la raíz, los días y el registro de prueba.');
  }
  const cliente = crearClienteFirestore(http, aj.proyecto, token);
  const anterior = await cliente.leerDoc('estado/automatizaciones');
  const cursores = anterior?.corridas?.archivarFotos?.cursores || {};
  const base = 'projects/' + encodeURIComponent(aj.proyecto) + '/databases/(default)/documents';
  const resumen = { pendientesBytes: 0, errores: 0, parcial: !!prueba, cursores: { ...cursores }, registros: [] };
  const fotos = [];
  for (const col of ['entregas', 'novedades', 'tanqueos']) {
    if (prueba && !prueba.startsWith(col + '/')) continue;
    let cursor = '';
    let cupo = col === 'entregas' ? 25 : 8;
    // En cada página se retienen solo los originales seleccionados. El recorrido termina al llegar al tope.
    try {
      for (let pagina = 0; pagina < 375; pagina++) {
        // idNuevo incluye la hora en base 36. Repasar siempre los 1.800 IDs mayores
        // y dedicar las otras 150 páginas al historial anterior, sin saltar días de trabajo.
        if (pagina === 225 && cursores[col] && cursores[col] < cursor) cursor = cursores[col];
        const campos = ['placa', 'tipo', 'fecha', 'servidorEn', col === 'entregas' ? 'fotos' : 'foto'];
        const query = { from: [{ collectionId: col }], select: { fields: campos.map(fieldPath => ({ fieldPath })) },
          orderBy: [{ field: { fieldPath: '__name__' }, direction: 'DESCENDING' }], limit: 8 };
        if (cursor) query.startAt = { values: [{ referenceValue: cursor }], before: false };
        if (prueba) query.where = { fieldFilter: { field: { fieldPath: '__name__' }, op: 'EQUAL', value: { referenceValue: base + '/' + prueba } } };
        const rows = await http({ method: 'POST', url: 'https://firestore.googleapis.com/v1/' + base + ':runQuery',
          headers: { Authorization: 'Bearer ' + token }, json: true, body: { structuredQuery: query } });
        if (!Array.isArray(rows) || rows.some(x => x.error)) throw new Error('Consulta incompleta');
        const docs = rows.map(x => x.document).filter(Boolean);
        for (const doc of docs) {
          cursor = doc.name;
          const d = decodificarDoc(doc);
          const serie = col === 'entregas';
          const lados = serie ? LADOS_ARCHIVO : ['foto-1'];
          const originales = serie ? d.fotos : { 'foto-1': d.foto };
          const peso = Object.values(originales || {}).reduce((s, v) => s + (typeof v === 'string' ? v.length : 0), 0);
          resumen.pendientesBytes += peso;
          if (!peso) continue;
          const ms = fechaArchivo(d);
          if (ms >= ahora.getTime() - dias * 86400000) continue;
          const tipo = serie ? d.tipo : col === 'tanqueos' ? 'tanqueo' : 'novedad';
          if (!Number.isFinite(ms) || !doc.updateTime || !/^[A-Za-z0-9][A-Za-z0-9 -]{0,29}$/.test(d.placa || '')
            || !/^[A-Za-z0-9_-]{1,100}$/.test(d.id) || (serie && !['salida', 'llegada'].includes(tipo))
            || Object.keys(originales).length !== lados.length
            || lados.some(k => !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(originales[k]))) {
            resumen.errores++;
            continue;
          }
          if (cupo <= 0) continue;
          cupo--;
          const registro = col + '/' + d.id;
          const carpeta = fechaCol(ms) + '_' + tipo + '_' + d.id;
          resumen.registros.push({ registro, lados, peso, version: doc.updateTime });
          for (const lado of lados) {
            const nombre = lado + '.jpg';
            const ruta = [raiz, d.placa, carpeta, nombre].join('/');
            fotos.push({ registro, lado, nombre, ruta, base64: originales[lado].split(',')[1],
              path: ruta.split('/').map(encodeURIComponent).join('/'), placa: d.placa, carpeta });
          }
        }
        if (docs.length < 8) { cursor = ''; break; }
      }
      if (!prueba) resumen.cursores[col] = cursor;
      if (cursor || cursores[col]) resumen.parcial = true;
    } catch {
      resumen.parcial = true;
      resumen.errores++;
    }
  }
  if (prueba && !fotos.length) resumen.errores++;
  return { resumen, fotos };
}

function verificarFoto(foto, meta, binario) {
  if (!meta?.id || !meta.file || meta.name !== foto.nombre || !/^https:\/\/[a-z0-9-]+\.sharepoint\.com\/\S+$/i.test(meta.webUrl)
    || !binario?.length || meta.size !== binario.length || binario.toString('base64') !== foto.base64) {
    throw new Error('Copia ausente o distinta del original');
  }
  return { registro: foto.registro, lado: foto.lado, ruta: foto.ruta, enlace: meta.webUrl, bytes: binario.length };
}

async function guardarFotos(http, aj, token, resumen, comprobadas, ahora) {
  const { registros, ...c } = resumen;
  const base = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(aj.proyecto) + '/databases/(default)/documents/';
  const en = ahora.toISOString();
  Object.assign(c, { en, dia: fechaCol(ahora), fotos: 0, bytesLiberados: 0, bytesJPEG: 0 });
  for (const { registro, lados, peso, version } of registros) {
    const refs = {};
    for (const lado of lados) {
      const ok = comprobadas.find(x => x.registro === registro && x.lado === lado);
      if (ok) refs[lado] = { archivada: true, ruta: ok.ruta, enlace: ok.enlace, bytes: ok.bytes, archivadaEn: en };
    }
    if (Object.keys(refs).length !== lados.length) { c.errores++; continue; }
    const campo = lados.length === 1 ? 'foto' : 'fotos';
    const datos = { [campo]: campo === 'foto' ? refs['foto-1'] : refs };
    try {
      const resp = await http({ method: 'PATCH', url: base + registro + '?updateMask.fieldPaths=' + campo + '&currentDocument.updateTime=' + encodeURIComponent(version),
        headers: { Authorization: 'Bearer ' + token }, json: true, body: { fields: codificarMapa(datos) } });
      if (!resp?.updateTime) throw new Error('Escritura sin confirmar');
      c.fotos += lados.length;
      c.pendientesBytes -= peso;
      c.bytesLiberados += Math.max(0, peso - JSON.stringify(datos).length);
      c.bytesJPEG += Object.values(refs).reduce((total, ref) => total + ref.bytes, 0);
    } catch { c.errores++; }
  }
  c.estado = c.errores ? 'error' : 'ok';
  c.detalle = c.fotos + ' fotos · ≈ ' + c.bytesLiberados + ' bytes liberados · ' + c.errores + ' errores';
  const cliente = crearClienteFirestore(http, aj.proyecto, token);
  await cliente.guardarDoc('estado/automatizaciones', { corridas: { archivarFotos: c }, actualizadoEn: en }, ['corridas.archivarFotos', 'actualizadoEn']);
  return c;
}
// --- fin-archivo-fotos ---
import '../../retiros.js';
const mapaRetiros = globalThis.mapaRetiros;
export {
  buscarFotos, verificarFoto, guardarFotos,
  COL_MS,
  MAX_CORREOS_VUELTA,
  MAX_INTENTOS,
  MAX_HISTORIAL_DRIVE,
  CARPETA_HISTORIAL_NOMBRE,
  REGEX_PRUEBA,
  DEMO_ROLES,
  HECHAS_COMPRA,
  ABIERTAS_COMPRA,
  MESES,
  DIAS_SEM,
  ENCABEZADOS_REGISTRO,
  esPlaceholder,
  normalizarConfig,
  normalizarUrl,
  plural,
  dos,
  ahoraDe,
  fechaCol,
  horaCol,
  fechaHoraCol,
  utcDe,
  isoUtc,
  sumarDias,
  diaSemanaCol,
  diasEntre,
  semanaReunion,
  num,
  cop,
  escHtml,
  recorta,
  decodificarValor,
  decodificarMapa,
  decodificarDoc,
  codificarValor,
  codificarMapa,
  parsearCuerpoResp,
  crearClienteFirestore,
  armarPerfiles,
  cargarPerfilesFs,
  esDestinatarioValido,
  correosDeRol,
  resolverParaCorreo,
  unicos,
  armarCorreoHtml,
  prepararEnvioCorreo,
  construirDocEstado,
  registrarEstadoFs,
  yaCorrioHoy,
  debeCorrerProgramado,
  extraerMensajeError,
  leerOperacionesCorreos,
  prepararLoteCorreos,
  patchCorreoEnviado,
  patchCorreoFallo,
  resumirConteosCorreos,
  detalleCorridaCorreos,
  construirCorreosRecordatorios,
  balanceDeProyecto,
  construirCorreosResumenSemanal,
  construirAlertasPresupuesto,
  detalleDestinatariosOmitidos,
  limpiarCelda,
  armarPestana,
  construirTablasSheets,
  prepararPeticionesSheets,
  planificarHistorialDrive,
  construirRegistroSheets
};
