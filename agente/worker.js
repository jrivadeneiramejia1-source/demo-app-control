/* agente-demo: Worker de Cloudflare que usa Gemini para:
     POST /         lee un correo de reunión (solo la Jefe) y devuelve en JSON lo que entendió.
     POST /pedido   lee un texto de pedido de materiales (cualquier cuenta activa que puede pedir en Inventario)
                    y devuelve en JSON las líneas emparejadas con el catálogo de la bodega.
   El Worker NO escribe en la base de datos: la persona siempre revisa y confirma en la app.

   Revisa el token de Firebase (firma RS256 de Google, proyecto, vencimiento), el permiso de la cuenta y un límite
   de llamadas por minuto y por día por cuenta. Así nadie de afuera gasta el cupo gratis de Gemini.
   La clave de Gemini debe ser de un proyecto de Google AI Studio SIN facturación: si se acaba el cupo, no cobra.

   Secreto que hay que crear en Cloudflare (Settings > Variables and Secrets, tipo Secret):
     GEMINI_API_KEY   la clave de Google AI Studio. No se comparte con nadie.
   Variables opcionales (tipo Text):
     MODELO           modelo de Gemini. Por defecto prueba 'gemini-3.1-flash-lite' y, si no existe, otros de la lista.
     PROYECTO         ID del proyecto de Firebase. Por defecto 'fir-app-control-d8494'.
     ORIGENES         páginas que pueden usar el agente desde el navegador, separadas por coma y sin ruta
                      (ejemplo: https://control.ejemplo.com). Si no existe, se usa la de la demo (GitHub Pages) y también «localhost».
                      Con ORIGENES puesta, «localhost» ya no pasa, salvo que también pongas MODO_PRUEBAS = 1.
     MODO_PRUEBAS     con valor 1 deja pasar «localhost» (solo para probar en un computador; en la app real no se pone).
   Enlace opcional (Settings > Bindings > Add > Rate Limiting, con el nombre LIMITE): límite por minuto más estable que la memoria
     del Worker. Si no existe, se usa el conteo en memoria de siempre. El conteo por día sigue en memoria (aproximado).
   Solo datos inventados: en el plan gratis, Google puede usar lo que se le manda para mejorar sus productos. */

const PROYECTO_POR_DEFECTO = 'fir-app-control-d8494';
// Cada modelo tiene su propio cupo gratis: si uno se agota, se prueba el siguiente. (Quitados los que ya no existen: gemini-3.5-flash y gemini-2.5-flash.)
const MODELOS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-3.6-flash'];
const JEFE_DE_PRUEBA = 'jefe.carolina.castillo@example.com';
const MAX_POR_MINUTO = 8, MAX_POR_DIA = 150;
const ORIGENES_FIJOS = ['https://jrivadeneiramejia1-source.github.io'];
const ORIGEN_LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/;
const LLAVES_GOOGLE = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MAX_CUERPO = 24 * 1024, MAX_CORREO = 8000, MAX_REUNIONES = 40;
const MAX_CUERPO_PEDIDO = 160 * 1024, MAX_TEXTO_PEDIDO = 12000, MAX_ARTICULOS_PEDIDO = 600, MAX_LINEAS_PEDIDO = 120;
const TIPOS = ['nueva', 'faltantes', 'reprograma', 'cancela', 'otro'];
const ITEMS = ['Sonido y micrófono', 'Sillas', 'Mesas', 'Refrigerios recibidos'];
// Niveles base de Inventario por rol (debe coincidir con personas.js y firestore.rules).
const INV_BASE = {
  admin: 'ver', gerente: 'gerente', jefe: 'jefe',
  equipos: 'pide', soporte: 'pide', compras: 'compra',
  coordcompras: 'coordina', coordproyecto: 'proyecto', asistente: 'bodega',
  carros: 'pide', conductor: 'pide', logistica: 'pide',
  profesional: 'pide', administrativo: 'pide', colaborador: 'pide',
  financiero: 'finanzas', consulta: 'ver'
};
const NIVELES_PIDEN = ['proyecto', 'pide', 'finanzas', 'coordina', 'compra', 'bodega', 'gerente', 'jefe'];
const PRUEBA = /^(gerente|jefe|admin|equipos|soporte|compras|coordcompras|coordproyecto|asistente|carros|conductor|logistica|profesional|administrativo|colaborador|financiero|consulta)[.][a-z.]+@example[.]com$/;

/** Páginas permitidas: las de la variable ORIGENES (separadas por coma) o, si no existe, las de la demo. «localhost» pasa si no hay
    ORIGENES (como siempre) o si se pone MODO_PRUEBAS = 1. */
const listaOrigenes = env => {
  const v = env && typeof env.ORIGENES === 'string' ? env.ORIGENES.split(',').map(x => x.trim().replace(/\/+$/, '')).filter(Boolean) : [];
  return v.length ? v : ORIGENES_FIJOS;
};
const origenPermitido = (o, env) => {
  if (typeof o !== 'string' || !o || o === 'null') return false;
  if (listaOrigenes(env).includes(o)) return true;
  const sinLista = !(env && typeof env.ORIGENES === 'string' && env.ORIGENES.trim());
  return ORIGEN_LOCAL.test(o) && (sinLista || (env && String(env.MODO_PRUEBAS) === '1'));
};
// X-Firebase-AppCheck: para cuando se active App Check (todavía no se exige: solo se deja pasar el encabezado).
function cors(origen) {
  return { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Firebase-AppCheck', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}
const json = (datos, estado, cab) => new Response(JSON.stringify(datos), { status: estado || 200, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, cab || {}) });

/* ---------- token de Firebase ---------- */
const deB64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)), c => c.charCodeAt(0));
const texto64 = s => new TextDecoder().decode(deB64u(s));
let cacheLlaves = { hasta: 0, llaves: null };
async function llavesGoogle() {
  if (cacheLlaves.llaves && Date.now() < cacheLlaves.hasta) return cacheLlaves.llaves;
  const r = await fetch(LLAVES_GOOGLE);
  if (!r.ok) throw new Error('llaves');
  const j = await r.json();
  const edad = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
  cacheLlaves = { llaves: Array.isArray(j.keys) ? j.keys : [], hasta: Date.now() + Math.min(6 * 3600, edad ? Number(edad[1]) : 3600) * 1000 };
  return cacheLlaves.llaves;
}
/** Devuelve los datos del token si es de una sesión válida de este proyecto; si no, null. */
async function revisarToken(token, proyecto) {
  try {
    const partes = String(token || '').split('.');
    if (partes.length !== 3) return null;
    const cab = JSON.parse(texto64(partes[0])), cuerpo = JSON.parse(texto64(partes[1]));
    if (cab.alg !== 'RS256' || !cab.kid) return null;
    const ahora = Math.floor(Date.now() / 1000);
    if (cuerpo.aud !== proyecto || cuerpo.iss !== 'https://securetoken.google.com/' + proyecto) return null;
    if (!(cuerpo.exp > ahora) || !(cuerpo.iat <= ahora + 300) || typeof cuerpo.sub !== 'string' || !cuerpo.sub) return null;
    const jwk = (await llavesGoogle()).find(k => k.kid === cab.kid);
    if (!jwk) return null;   // llave desconocida (Google las cambia cada tantas horas; la caché dura lo que Google indica)
    const llave = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', llave, deB64u(partes[2]), new TextEncoder().encode(partes[0] + '.' + partes[1]));
    return ok ? cuerpo : null;
  } catch (e) { return null; }
}

/** ¿Es la Jefe? La de prueba por su correo (si no se apagaron las personas de prueba); una cuenta propia, correo confirmado y perfil activo en Firestore. */
async function esJefe(token, datos, proyecto) {
  const leer = ruta => fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(proyecto)}/databases/(default)/documents/${ruta}`, { headers: { Authorization: 'Bearer ' + token } });
  try {
    if (datos.email === JEFE_DE_PRUEBA) {
      const r = await leer('ajustesApp/seguridad');
      if (r.status !== 404) {
        if (!r.ok) return false;
        const f = ((await r.json()) || {}).fields || {};
        if (f.personasPrueba && f.personasPrueba.booleanValue === false) return false;
      }
      return true;
    }
    if (datos.email_verified !== true) return false;
    const r = await leer('usuarios/' + encodeURIComponent(datos.sub));
    if (!r.ok) return false;
    const f = ((await r.json()) || {}).fields || {};
    return !!(f.rol && f.rol.stringValue === 'jefe' && f.activo && f.activo.booleanValue === true);
  } catch (e) { return false; }
}
/** ¿Puede pedir en Inventario? Persona de prueba cuyo rol pide (si no están apagadas) o cuenta propia activa con correo confirmado y nivel de Inventario que pide. */
async function puedePedir(token, datos, proyecto) {
  const leer = ruta => fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(proyecto)}/databases/(default)/documents/${ruta}`, { headers: { Authorization: 'Bearer ' + token } });
  try {
    const correo = typeof datos.email === 'string' ? datos.email.toLowerCase() : '';
    if (PRUEBA.test(correo)) {
      const rol = correo.split('.')[0];
      if (!NIVELES_PIDEN.includes(INV_BASE[rol])) return false;
      const r = await leer('ajustesApp/seguridad');
      if (r.status !== 404) {
        if (!r.ok) return false;
        const f = ((await r.json()) || {}).fields || {};
        if (f.personasPrueba && f.personasPrueba.booleanValue === false) return false;
      }
      return true;
    }
    if (datos.email_verified !== true) return false;
    const r = await leer('usuarios/' + encodeURIComponent(datos.sub));
    if (!r.ok) return false;
    const f = ((await r.json()) || {}).fields || {};
    if (!(f.activo && f.activo.booleanValue === true)) return false;
    const rol = f.rol && f.rol.stringValue;
    if (!rol || !Object.hasOwn(INV_BASE, rol)) return false;
    const permInv = f.permisos && f.permisos.mapValue && f.permisos.mapValue.fields && f.permisos.mapValue.fields.inventario && f.permisos.mapValue.fields.inventario.stringValue;
    const nivel = permInv || INV_BASE[rol];
    return NIVELES_PIDEN.includes(nivel);
  } catch (e) { return false; }
}
/** Límite de llamadas por cuenta. Por minuto: el enlace LIMITE de Cloudflare (Rate Limiting) si existe; si no, la memoria de este Worker.
    Por día: siempre en memoria (Cloudflare puede tener varias copias del Worker, así que es aproximado). */
const usos = new Map();
async function pasaLimite(uid, env) {
  let porEnlace = false;
  if (env && env.LIMITE && typeof env.LIMITE.limit === 'function') {
    try { const r = await env.LIMITE.limit({ key: String(uid) }); if (r && r.success === false) return false; porEnlace = true; }
    catch (e) { /* si el servicio de límites falla, por minuto se usa la memoria del Worker para no dejar a nadie sin límite */ }
  }
  const t = Date.now(), lista = (usos.get(uid) || []).filter(x => t - x < 86400000);
  if ((!porEnlace && lista.filter(x => t - x < 60000).length >= MAX_POR_MINUTO) || lista.length >= MAX_POR_DIA) { usos.set(uid, lista); return false; }
  lista.push(t); usos.set(uid, lista);
  if (usos.size > 500) usos.delete(usos.keys().next().value);
  return true;
}

/* ---------- Gemini ---------- */
const ESQUEMA = {
  type: 'object',
  properties: {
    tipo: { type: 'string', enum: TIPOS, description: 'nueva = convocan una reunión que no está en la lista; faltantes = llegan datos que faltaban (lugar, número de personas) de una reunión de la lista; reprograma = cambia la fecha u hora; cancela = se cancela; otro = no es de una reunión.' },
    reunionId: { type: 'string', description: 'id de la reunión de la lista a la que se refiere el correo; vacío si es nueva u otro.' },
    comunidad: { type: 'string' },
    fecha: { type: 'string', description: 'Fecha nueva o de la reunión en formato AAAA-MM-DD; vacío si el correo no la dice.' },
    hora: { type: 'string', description: 'Hora en formato 24 h HH:MM; vacío si el correo no la dice.' },
    lugar: { type: 'string', description: 'Lugar exacto; vacío si no lo dice o si dice que está por confirmar.' },
    asistentes: { type: 'integer', description: 'Número de personas esperadas; 0 si no lo dice.' },
    refrigerios: { type: 'boolean' },
    almuerzo: { type: 'boolean' },
    carros: { type: 'integer', description: 'Número de carros o camionetas que piden; 0 si no piden.' },
    logistica: { type: 'array', items: { type: 'string', enum: ITEMS } },
    faltan: { type: 'array', items: { type: 'string' }, description: 'Datos que faltan para la reunión nueva: lugar, hora, fecha o personas.' },
    motivo: { type: 'string', description: 'Motivo del cambio o de la cancelación; vacío si no hay.' },
    resumen: { type: 'string', description: 'Una o dos frases en español sencillo con lo que pide el correo.' }
  },
  required: ['tipo', 'reunionId', 'comunidad', 'fecha', 'hora', 'lugar', 'asistentes', 'refrigerios', 'almuerzo', 'carros', 'logistica', 'faltan', 'motivo', 'resumen']
};
function instrucciones(hoy, reuniones) {
  return 'Eres el asistente de una empresa colombiana que organiza reuniones con comunidades. Lees un correo y devuelves solo JSON con el esquema dado.\n' +
    `Hoy es ${hoy}. Convierte fechas como "jueves 27 de noviembre" a AAAA-MM-DD (el año es el de la próxima fecha que cumpla). Horas a 24 h ("8:30 a. m." = "08:30").\n` +
    'Reuniones activas (para saber si el correo habla de una que ya existe):\n' + JSON.stringify(reuniones) + '\n' +
    'Reglas: no inventes datos; lo que el correo no diga va vacío o en 0. "Por confirmar" = vacío. ' +
    'Sonido o micrófono -> "Sonido y micrófono"; sillas -> "Sillas"; mesas -> "Mesas"; si piden comida agrega "Refrigerios recibidos" en logística solo cuando es una reunión nueva.';
}
const limpiarTexto = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const limpiarLista = v => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim();
const ESQUEMA_PEDIDO = {
  type: 'object',
  properties: {
    lineas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          texto: { type: 'string', description: 'Fragmento original del texto para esta línea.' },
          articuloId: { type: 'string', nullable: true, description: 'id exacto del artículo del catálogo si coincide; null si no existe en el catálogo o no estás seguro.' },
          nombre: { type: 'string', description: 'Nombre limpio del artículo pedido.' },
          cantidad: { type: 'number', description: 'Cantidad entera positiva pedida.' },
          unidad: { type: 'string', description: 'Unidad en español (unidades, pares, cajas, resmas, rollos, paquetes…); vacío si no se dice.' },
          confianza: { type: 'number', description: 'Seguridad del emparejamiento entre 0 y 1 (1 = exacto, < 0.75 = dudoso).' },
          nota: { type: 'string', description: 'Observación breve si hay duda, talla o equivalencia; vacío si todo está claro.' }
        },
        required: ['texto', 'articuloId', 'nombre', 'cantidad', 'unidad', 'confianza', 'nota']
      }
    }
  },
  required: ['lineas']
};
function instruccionesPedido(articulos) {
  return 'Eres el asistente de bodega e inventario de una empresa colombiana. Lees un texto libre (correo, chat o lista pegada) con un pedido de materiales y devuelves SOLO JSON con el esquema dado.\n' +
    'Catálogo de artículos disponibles en esta bodega (id, nombre, unidad, categoria):\n' + JSON.stringify(articulos) + '\n' +
    'Reglas:\n' +
    '- Extrae cada artículo pedido como una entrada en "lineas" (máximo 120 líneas). Ignora saludos, firmas y despedidas.\n' +
    '- Empareja cada artículo con un "articuloId" EXACTO del catálogo anterior solo si corresponde al mismo artículo (respetando tallas, medidas o números). Nunca inventes un id; si no está en el catálogo, pon articuloId en null.\n' +
    '- "cantidad": número entero positivo entre 1 y 100000. Si piden un artículo sin cantidad, pon 1, baja la confianza (< 0.6) e indícalo en "nota".\n' +
    '- "unidad": unidad pedida o la del catálogo; vacío si no aplica.\n' +
    '- "confianza": número entre 0 y 1 (0.9 a 1 si la coincidencia y cantidad son claras; menor a 0.75 si es aproximada, dudosa o sin coincidencia en el catálogo).\n' +
    '- "texto": frase corta original; "nombre": nombre limpio del artículo; "nota": aclaración breve si hay duda, o vacío.';
}
/** Valida y limpia las líneas del pedido devueltas por Gemini: cantidades > 0 y <= 100000, ids solo del catálogo enviado, máx. 120 líneas. */
function normalizarPedido(x, ids) {
  const permitidos = new Set(ids);
  const crudas = x && Array.isArray(x.lineas) ? x.lineas : [];
  const out = [];
  for (const raw of crudas) {
    if (out.length >= MAX_LINEAS_PEDIDO) break;
    const o = raw && typeof raw === 'object' ? raw : null;
    if (!o) continue;
    const nombre = limpiarTexto(o.nombre, 120);
    const texto = limpiarTexto(o.texto, 160) || nombre;
    if (!texto && !nombre) continue;
    const n = Number(o.cantidad);
    const cantidad = Number.isFinite(n) ? Math.round(n) : 0;
    if (!(cantidad > 0 && cantidad <= 100000)) continue;
    const idCrudo = typeof o.articuloId === 'string' ? o.articuloId.trim() : '';
    const idValido = !!idCrudo && permitidos.has(idCrudo);
    const idInventado = !!idCrudo && !idValido;
    const cf = Number(o.confianza);
    let confianza = Number.isFinite(cf) ? Math.max(0, Math.min(1, Math.round(cf * 100) / 100)) : 0;
    if (idInventado) confianza = Math.min(confianza, 0.4);
    out.push({
      texto,
      articuloId: idValido ? idCrudo : null,
      nombre: nombre || texto,
      cantidad,
      unidad: limpiarTexto(o.unidad, 30),
      confianza,
      nota: limpiarTexto(o.nota, 160)
    });
  }
  return out;
}
/** Deja la respuesta dentro de lo esperado, aunque el modelo se equivoque. */
function normalizar(x, ids) {
  const o = x && typeof x === 'object' ? x : {};
  const n = v => Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0;
  return {
    tipo: TIPOS.includes(o.tipo) ? o.tipo : 'otro',
    reunionId: ids.includes(o.reunionId) ? o.reunionId : '',
    comunidad: limpiarTexto(o.comunidad, 80),
    fecha: /^\d{4}-\d{2}-\d{2}$/.test(o.fecha) ? o.fecha : '',
    hora: /^([01]\d|2[0-3]):[0-5]\d$/.test(o.hora) ? o.hora : '',
    lugar: limpiarTexto(o.lugar, 120),
    asistentes: Math.max(0, Math.min(5000, n(o.asistentes))),
    refrigerios: o.refrigerios === true, almuerzo: o.almuerzo === true,
    carros: Math.max(0, Math.min(20, n(o.carros))),
    logistica: Array.isArray(o.logistica) ? ITEMS.filter(i => o.logistica.includes(i)) : [],
    faltan: Array.isArray(o.faltan) ? o.faltan.map(f => limpiarTexto(f, 30)).filter(Boolean).slice(0, 6) : [],
    motivo: limpiarTexto(o.motivo, 200),
    resumen: limpiarTexto(o.resumen, 400)
  };
}
function sacarJSON(t) {
  const s = String(t || '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(s); } catch (e) { const m = /\{[\s\S]*\}/.exec(s); if (m) { try { return JSON.parse(m[0]); } catch (e2) {} } }
  return null;
}
/** Mensaje corto del error de Gemini (sin la clave), para saber qué pasó. */
async function motivoGemini(r) {
  const j = await r.json().catch(() => null);
  const m = j && j.error && (j.error.message || j.error.status);
  return `Gemini respondió ${r.status}${m ? ': ' + String(m).replace(/key=[^&\s]+/gi, 'key=…').slice(0, 160) : ''}`;
}
/** Llama a Gemini. Por cada modelo prueba tres formas, de la más completa a la más simple, por si el modelo no acepta
    alguna opción (error 400). Si el modelo no existe, no está disponible (404/403), se le acabó el cupo (429) o falla el servidor (5xx),
    prueba el siguiente. Si la clave no sirve (400 «API key», 401), se para en seguida: con otro modelo tampoco servirá.
    Al final dice por qué falló: «clave» (la clave no sirve o no tiene permiso), «cupo» (se acabó el cupo gratis de todos los modelos),
    «lento» o «gemini» (otro error). */
// El último modelo que respondió bien: la próxima vez se prueba primero (así no se pierde tiempo con los que no existen).
let modeloBueno = '';
const ESPERA_POR_LLAMADA = 15000, ESPERA_TOTAL = 24000;
async function preguntarGemini(env, prompt, textoUsuario, esquema = ESQUEMA, prefijo = 'Correo:\n') {
  const base = env.MODELO ? [env.MODELO].concat(MODELOS.filter(m => m !== env.MODELO)) : MODELOS;
  const lista = !env.MODELO && modeloBueno ? [modeloBueno].concat(base.filter(m => m !== modeloBueno)) : base;
  const inicio = Date.now();
  let ultimo = 'sin respuesta', cupo = false, clave = false;
  for (const modelo of lista) {
    // Gemini 3 pide dejar la temperatura por defecto y pensar poco para responder rápido; Gemini 2 va con temperatura 0.
    const g3 = !/^gemini-2/.test(modelo);
    const formas = [
      Object.assign({ responseMimeType: 'application/json', responseSchema: esquema }, g3 ? { thinkingConfig: { thinkingLevel: 'low' } } : { temperature: 0 }),
      { responseMimeType: 'application/json', responseSchema: esquema },
      { responseMimeType: 'application/json' }
    ];
    for (const generationConfig of formas) {
      // Si ya se fue mucho tiempo, se para: la app usa el respaldo en vez de dejar a la persona esperando.
      if (Date.now() - inicio > ESPERA_TOTAL) return { error: 'lento', detalle: `${ultimo}; Gemini tardó demasiado` };
      const cuerpo = { systemInstruction: { parts: [{ text: prompt }] }, contents: [{ role: 'user', parts: [{ text: prefijo + textoUsuario }] }], generationConfig };
      let r;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(Math.min(ESPERA_POR_LLAMADA, ESPERA_TOTAL + 2000 - (Date.now() - inicio))) });
      } catch (e) { ultimo = `${modelo}: no respondió a tiempo`; break; }
      if (r.status === 429) { cupo = true; ultimo = `${modelo}: ${await motivoGemini(r)}`; break; }
      if (r.status === 400) {
        ultimo = `${modelo}: ${await motivoGemini(r)}`;
        if (/api[ _]key/i.test(ultimo)) return { error: 'clave', detalle: ultimo };
        continue;
      }
      if (r.status === 401 || r.status === 403) { clave = true; ultimo = `${modelo}: ${await motivoGemini(r)}`; if (r.status === 401) return { error: 'clave', detalle: ultimo }; break; }
      if (!r.ok) { ultimo = `${modelo}: ${await motivoGemini(r)}`; break; }
      const j = await r.json().catch(() => null);
      const texto = j && j.candidates && j.candidates[0] && j.candidates[0].content && (j.candidates[0].content.parts || []).map(p => p.text || '').join('');
      const datos = sacarJSON(texto);
      if (datos) { if (!env.MODELO) modeloBueno = modelo; return { datos, modelo }; }
      ultimo = `${modelo}: respuesta sin JSON`;
    }
  }
  return { error: cupo ? 'cupo' : clave ? 'clave' : 'gemini', detalle: ultimo };
}

export default {
  async fetch(req, env) {
    const origen = req.headers.get('Origin') || '';
    const permitido = origenPermitido(origen, env);
    const cab = permitido ? cors(origen) : {};
    if (req.method === 'OPTIONS') return permitido ? new Response(null, { status: 204, headers: cab }) : new Response(null, { status: 403 });
    if (req.method === 'GET') return json({ ok: true, servicio: 'agente-demo', listo: !!env.GEMINI_API_KEY }, 200, cab);
    if (req.method !== 'POST') return json({ ok: false, error: 'metodo' }, 405, cab);
    if (!permitido) return json({ ok: false, error: 'origen' }, 403);
    const ruta = new URL(req.url).pathname.replace(/\/+$/, '') || '/';
    if (ruta !== '/' && ruta !== '/pedido') return json({ ok: false, error: 'ruta' }, 404, cab);
    if (!env.GEMINI_API_KEY) return json({ ok: false, error: 'sin-clave', detalle: 'Falta el secreto GEMINI_API_KEY en Cloudflare' }, 500, cab);
    const token = /^Bearer\s+(.+)$/i.exec(req.headers.get('Authorization') || '');
    const proyecto = env.PROYECTO || PROYECTO_POR_DEFECTO;
    const datos = token ? await revisarToken(token[1], proyecto) : null;
    if (!datos) return json({ ok: false, error: 'sesion', detalle: 'Entra a la app otra vez' }, 401, cab);
    // El límite va antes de leer la base: quien ya se pasó no cuesta lecturas de Firestore.
    if (!(await pasaLimite(datos.sub, env))) return json({ ok: false, error: 'cupo', detalle: 'Muchas lecturas seguidas: espera un minuto' }, 429, cab);
    if (ruta === '/pedido') {
      if (!(await puedePedir(token[1], datos, proyecto))) return json({ ok: false, error: 'permiso', detalle: 'Tu cuenta no puede hacer pedidos en Inventario' }, 403, cab);
      const largo = Number(req.headers.get('Content-Length') || 0);
      if (largo > MAX_CUERPO_PEDIDO) return json({ ok: false, error: 'grande' }, 413, cab);
      const crudo = await req.text();
      if (crudo.length > MAX_CUERPO_PEDIDO) return json({ ok: false, error: 'grande' }, 413, cab);
      let p; try { p = JSON.parse(crudo); } catch (e) { return json({ ok: false, error: 'json' }, 400, cab); }
      const texto = limpiarLista(p && typeof p.texto === 'string' ? p.texto : '');
      if (texto.length < 2) return json({ ok: false, error: 'texto', detalle: 'Pega el texto del pedido' }, 400, cab);
      if (texto.length > MAX_TEXTO_PEDIDO) return json({ ok: false, error: 'texto-largo', detalle: 'El texto pasa de 12.000 caracteres' }, 413, cab);
      const articulos = (Array.isArray(p.articulos) ? p.articulos : []).slice(0, MAX_ARTICULOS_PEDIDO).map(a => ({
        id: limpiarTexto(a && a.id, 80), nombre: limpiarTexto(a && a.nombre, 120),
        unidad: limpiarTexto(a && a.unidad, 30), categoria: limpiarTexto(a && a.categoria, 50)
      })).filter(a => a.id && a.nombre);
      try {
        const res = await preguntarGemini(env, instruccionesPedido(articulos), texto, ESQUEMA_PEDIDO, 'Pedido:\n');
        if (res.error) { console.error('agente-demo/pedido: Gemini no sirvió (' + res.error + '): ' + String(res.detalle).slice(0, 300)); return json({ ok: false, error: res.error, detalle: res.detalle }, 502, cab); }
        return json({ ok: true, modelo: res.modelo, lineas: normalizarPedido(res.datos, articulos.map(a => a.id)) }, 200, cab);
      } catch (e) { return json({ ok: false, error: 'red', detalle: 'No se pudo hablar con Gemini' }, 502, cab); }
    }
    if (!(await esJefe(token[1], datos, proyecto))) return json({ ok: false, error: 'permiso', detalle: 'Solo la Jefe usa el agente' }, 403, cab);
    const largo = Number(req.headers.get('Content-Length') || 0);
    if (largo > MAX_CUERPO) return json({ ok: false, error: 'grande' }, 413, cab);
    const crudo = await req.text();
    if (crudo.length > MAX_CUERPO) return json({ ok: false, error: 'grande' }, 413, cab);
    let p; try { p = JSON.parse(crudo); } catch (e) { return json({ ok: false, error: 'json' }, 400, cab); }
    const correo = limpiarTexto(p && p.asunto ? 'Asunto: ' + p.asunto + '\n\n' + p.correo : p && p.correo, MAX_CORREO);
    if (correo.length < 10) return json({ ok: false, error: 'correo' }, 400, cab);
    const hoy = /^\d{4}-\d{2}-\d{2}$/.test(p.hoy) ? p.hoy : new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);   // hora de Colombia
    const reuniones = (Array.isArray(p.reuniones) ? p.reuniones : []).slice(0, MAX_REUNIONES).map(r => ({
      id: limpiarTexto(r && r.id, 40), comunidad: limpiarTexto(r && r.comunidad, 80), fecha: limpiarTexto(r && r.fecha, 10), hora: limpiarTexto(r && r.hora, 5), lugar: limpiarTexto(r && r.lugar, 120), estado: limpiarTexto(r && r.estado, 20)
    })).filter(r => r.id);
    try {
      const res = await preguntarGemini(env, instrucciones(hoy, reuniones), correo);
      // El motivo queda en el registro del Worker (Cloudflare > Workers > agente-demo > Logs); la clave nunca se escribe.
      if (res.error) { console.error('agente-demo: Gemini no sirvió (' + res.error + '): ' + String(res.detalle).slice(0, 300)); return json({ ok: false, error: res.error, detalle: res.detalle }, 502, cab); }
      return json({ ok: true, modelo: res.modelo, reunion: normalizar(res.datos, reuniones.map(r => r.id)) }, 200, cab);
    } catch (e) { return json({ ok: false, error: 'red', detalle: 'No se pudo hablar con Gemini' }, 502, cab); }
  }
};
