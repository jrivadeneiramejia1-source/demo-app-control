/* avisos-demo: Worker de Cloudflare que envía los avisos al teléfono (Web Push) de la demo.
   Guarda los teléfonos con avisos activados en Cloudflare KV (no en Firestore): así nadie lee los teléfonos de los demás.
   Todo pedido lleva el token de Firebase de quien lo hace: el Worker revisa la firma (RS256 de Google, proyecto, vencimiento)
   y saca el ROL de la persona de la base (cuenta propia: su perfil activo y con correo confirmado; persona de prueba: su correo y
   el interruptor de la Jefe). El rol no se acepta de la app. Además hay un límite de avisos por cuenta.
   Rutas (todas con «Authorization: Bearer <token>» menos GET /):
     POST   /suscribir   { sub: { endpoint, keys }, navegador }    guarda el teléfono de quien lo pide (hasta 5 por cuenta)
     DELETE /suscribir   { endpoint }                             borra ese teléfono
     POST   /avisar      { para o paraCorreo, titulo, texto, url, etiqueta, exige, sede }   le avisa a los teléfonos de un rol («yo» = los de quien pide);
                         exige = solo a quien tenga ese permiso extra («actas», «compra», «encargada», «todasSedes»);
                         sede = opcional ('Bogotá', 'Riohacha' o 'Guamal'): filtra conductor, carros, equipos y asistente (salvo «todasSedes»)
   El Worker cifra el mensaje (RFC 8291, aes128gcm) y lo firma (VAPID, RFC 8292) para el servicio de notificaciones del
   teléfono (Google, Apple, Mozilla o Microsoft).

   Hay que crear en Cloudflare:
     Un KV namespace (Storage & databases > KV > Create) y enlazarlo al Worker con el nombre de variable AVISOS
       (Worker > Settings > Bindings > Add > KV namespace). Gratis: el plan gratis alcanza de sobra para la demo.
     Secretos (Settings > Variables and Secrets, tipo Secret):
       VAPID_D    la llave privada (d, en base64url). Sale de generar-llaves.html. No se comparte con nadie.
       VAPID_PUB  la llave pública sin comprimir (65 bytes, base64url). Es la misma que va en config.js.
     Opcionales (tipo Text):
       VAPID_SUB  contacto para el servicio de notificaciones. Por defecto 'mailto:demo@example.com'.
       PROYECTO   ID del proyecto de Firebase. Por defecto 'fir-app-control-d8494'.
       ORIGENES   páginas que pueden pedir avisos desde el navegador, separadas por coma y sin ruta (ejemplo: https://control.ejemplo.com).
                  Si no existe, se usa la de la demo (GitHub Pages) y también «localhost». Con ORIGENES puesta, «localhost» ya no pasa,
                  salvo que también pongas MODO_PRUEBAS = 1. También decide a qué páginas puede apuntar la url de un aviso.
       MODO_PRUEBAS  con valor 1 deja pasar «localhost» (solo para probar en un computador; en la app real no se pone).
     Enlace opcional (Settings > Bindings > Add > Rate Limiting, con el nombre LIMITE): límite por minuto más estable que la memoria
       del Worker. Si no existe, se usa el conteo en memoria de siempre. El conteo por día sigue en memoria (aproximado). */

const PROYECTO_POR_DEFECTO = 'fir-app-control-d8494';
const SUJETO_POR_DEFECTO = 'mailto:demo@example.com';
// Páginas que pueden pedir avisos: la demo publicada y las pruebas locales (cualquier puerto).
const ORIGENES_FIJOS = ['https://jrivadeneiramejia1-source.github.io'];
const ORIGEN_LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/;
// Servicios de notificaciones conocidos (Chrome/Android, Firefox, Safari/iPhone, Edge). Evita que el Worker sirva para llamar a cualquier sitio.
const SERVICIOS_PUSH = /^https:\/\/(fcm\.googleapis\.com|android\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)\//;
const LLAVES_GOOGLE = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const ROLES = ['gerente', 'jefe', 'equipos', 'soporte', 'compras', 'coordcompras', 'coordproyecto', 'asistente', 'carros', 'conductor', 'logistica', 'profesional', 'administrativo', 'colaborador', 'financiero', 'consulta'];
// Igual que las reglas de Firebase: «rol.nombre.apellido@example.com» es una persona de prueba y el rol es lo primero.
const PRUEBA = /^(gerente|jefe|equipos|soporte|compras|coordcompras|coordproyecto|asistente|carros|conductor|logistica|profesional|administrativo|colaborador|financiero|consulta)[.][a-z.]+@example[.]com$/;
const SEDES = ['Bogotá', 'Riohacha', 'Guamal'];
const EXTRAS = ['compra', 'actas', 'encargada', 'todasSedes'];
const sedeValida = s => (typeof s === 'string' && SEDES.includes(s) ? s : '');
function sedeCorreo(correo) {
  const p = String(correo || '').split('.')[1];
  return p === 'riohacha' ? 'Riohacha' : p === 'guamal' ? 'Guamal' : 'Bogotá';
}
const MAX_DESTINOS = 25, MAX_TELEFONOS = 5, MAX_CUERPO = 16 * 1024, MAX_TITULO = 80, MAX_TEXTO = 300, MAX_URL = 300, MAX_ETIQUETA = 80;
// Cada suscripción o renovación actualiza los permisos y da 14 días de vigencia.
const SEGUNDOS_VIGENCIA = 14 * 86400;
const MAX_POR_MINUTO = 20, MAX_POR_DIA = 300;

const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)), c => c.charCodeAt(0));
const unir = (...partes) => { const t = new Uint8Array(partes.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of partes) { t.set(p, i); i += p.length; } return t; };
const texto64 = s => new TextDecoder().decode(deB64u(s));

async function hkdf(salt, ikm, info, largo) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, largo * 8));
}

// Cifrado aes128gcm para Web Push (RFC 8291).
async function cifrar(texto, p256dh, auth) {
  const uaPub = deB64u(p256dh), secreto = deB64u(auth);
  if (uaPub.length !== 65 || secreto.length !== 16) throw new Error('suscripción inválida');
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const compartido = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(secreto, compartido, unir(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sal, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const llave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const claro = unir(enc.encode(texto), new Uint8Array([2]));   // 2 = último registro, sin relleno
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, llave, claro));
  const rs = new Uint8Array([0, 0, 16, 0]);   // tamaño de registro: 4096
  return unir(sal, rs, new Uint8Array([65]), asPub, cifrado);
}

// Firma VAPID (JWT ES256) para el servicio de notificaciones. pub: 65 bytes (04 + x + y).
async function vapid(endpoint, d, pub, sujeto) {
  const x = b64u(pub.slice(1, 33)), y = b64u(pub.slice(33, 65));
  const llave = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const cab = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const cuerpo = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: sujeto })));
  const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, llave, enc.encode(cab + '.' + cuerpo));
  return `vapid t=${cab}.${cuerpo}.${b64u(firma)}, k=${b64u(pub)}`;
}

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
  return { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Firebase-AppCheck', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}
const json = (datos, estado, h) => new Response(JSON.stringify(datos), { status: estado, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, h) });

// Quita caracteres de control y recorta por letras (no corta a la mitad un emoji ni una letra con tilde).
const corto = (v, n) => Array.from(String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ')).slice(0, n).join('');
// La url del aviso solo puede ser relativa o de un origen permitido. Cualquier otra cosa se cambia por './'.
function urlSegura(v, env) {
  const u = String(v == null ? '' : v).trim();
  if (!u) return './';
  if (u.length > MAX_URL || /[\u0000-\u001f\\]/.test(u) || u.startsWith('//')) return './';
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) {   // tiene esquema: solo vale si es de un origen permitido
    try { const o = new URL(u); return (o.protocol === 'https:' || o.protocol === 'http:') && origenPermitido(o.origin, env) ? u : './'; } catch (e) { return './'; }
  }
  return u;
}

/* ---------- token de Firebase y rol de quien pide ---------- */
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
    if (!jwk) return null;
    const llave = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', llave, deB64u(partes[2]), enc.encode(partes[0] + '.' + partes[1]));
    return ok ? cuerpo : null;
  } catch (e) { return null; }
}
const EXTRAS_PRUEBA = {
  'soporte.angel.ortiz@example.com': ['actas'],
  'administrativo.solanyi.surquira@example.com': ['encargada'],
  'gerente.oscar.munoz@example.com': ['general'],
  'carros.wilson.munoz@example.com': ['todasSedes']
};
const MODS = ['equipos', 'inventario', 'vehiculos', 'reuniones'];

/** Quién es y qué rol tiene, sacado de la base (leída con el token de la propia persona): { uid, rol, extras, sede, permisos? } o null. */
async function identidad(token, datos, proyecto) {
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(proyecto)}/databases/(default)/documents/`;
  const leer = ruta => fetch(base + ruta, { headers: { Authorization: 'Bearer ' + token } });
  try {
    const correo = typeof datos.email === 'string' ? datos.email : '';
    if (PRUEBA.test(correo)) {   // persona de prueba: el rol, sus extras y su sede salen del correo, mientras la Jefe no las haya apagado
      const r = await leer('ajustesApp/seguridad');
      if (r.status !== 404) {
        if (!r.ok) return null;
        const f = ((await r.json()) || {}).fields || {};
        if (f.personasPrueba && f.personasPrueba.booleanValue === false) return null;
      }
      return { correo, uid: datos.sub, rol: correo.split('.')[0], extras: EXTRAS_PRUEBA[correo] || [], sede: sedeCorreo(correo) };
    }
    if (datos.email_verified !== true) return null;   // cuenta propia: correo confirmado y perfil activo
    const r = await leer('usuarios/' + encodeURIComponent(datos.sub));
    if (!r.ok) return null;
    const f = ((await r.json()) || {}).fields || {};
    if (!(f.rol && ROLES.includes(f.rol.stringValue) && f.activo && f.activo.booleanValue === true)) return null;
    const valores = (f.extras && f.extras.arrayValue && f.extras.arrayValue.values) || [];
    const pf = (f.permisos && f.permisos.mapValue && f.permisos.mapValue.fields) || {};
    const permisos = {};
    for (const k of MODS) if (pf[k] && typeof pf[k].stringValue === 'string') permisos[k] = pf[k].stringValue;
    const sede = sedeValida(f.sede && f.sede.stringValue) || 'Bogotá';
    const res = { correo, uid: datos.sub, rol: f.rol.stringValue, extras: valores.map(v => v.stringValue).filter(x => typeof x === 'string').slice(0, 5), sede };
    if (Object.keys(permisos).length) res.permisos = permisos;
    return res;
  } catch (e) { return null; }
}
/** Límite de avisos por cuenta. Por minuto: el enlace LIMITE de Cloudflare (Rate Limiting) si existe; si no, la memoria de este Worker.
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

/* ---------- teléfonos guardados (KV): clave «u:<uid>:<id del teléfono>», metadatos { uid, rol, extras, sede } ---------- */
async function idTelefono(endpoint) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(endpoint));
  return Array.from(new Uint8Array(h)).map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
async function claves(env, prefijo) {
  const out = []; let cursor;
  for (let i = 0; i < 5; i++) {
    const r = await env.AVISOS.list({ prefix: prefijo, cursor });
    out.push(...r.keys);
    if (r.list_complete) break;
    cursor = r.cursor;
  }
  return out;
}
function subValida(s) {
  try {
    return !!s && typeof s.endpoint === 'string' && SERVICIOS_PUSH.test(s.endpoint) && s.endpoint.length < 600 && !!s.keys
      && deB64u(s.keys.p256dh).length === 65 && deB64u(s.keys.auth).length === 16;
  } catch (e) { return false; }
}
async function suscribir(env, quien, p) {
  if (!subValida(p && p.sub)) return { estado: 400, cuerpo: { error: 'suscripción inválida' } };
  const { endpoint, keys } = p.sub, id = await idTelefono(endpoint), clave = `u:${quien.uid}:${id}`;
  const propias = await claves(env, `u:${quien.uid}:`);
  if (propias.length >= MAX_TELEFONOS && !propias.some(k => k.name === clave)) return { estado: 429, cuerpo: { error: `Ya hay ${MAX_TELEFONOS} teléfonos con avisos en esta cuenta. Apaga alguno.` } };
  // Un teléfono es de una sola persona: si estaba guardado con otra cuenta, se quita (así no le llegan los avisos de la anterior).
  for (const k of await claves(env, 'u:')) if (k.name.endsWith(':' + id) && k.name !== clave) await env.AVISOS.delete(k.name);
  const meta = { correo: quien.correo, uid: quien.uid, rol: quien.rol, extras: quien.extras, sede: sedeValida(quien.sede) || 'Bogotá' };
  if (quien.permisos) meta.permisos = quien.permisos;
  await env.AVISOS.put(clave, JSON.stringify({ sub: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }, navegador: corto(p.navegador, 60), en: new Date().toISOString() }),
    { expirationTtl: SEGUNDOS_VIGENCIA, metadata: meta });
  return { estado: 200, cuerpo: { ok: true } };
}
async function quitar(env, uid, p) {
  const endpoint = p && typeof p.endpoint === 'string' ? p.endpoint : '';
  if (!endpoint) return { estado: 400, cuerpo: { error: 'falta el teléfono' } };
  await env.AVISOS.delete(`u:${uid}:${await idTelefono(endpoint)}`);
  return { estado: 200, cuerpo: { ok: true } };
}
const ROL_EXTRA = { compra: ['asistente'], actas: ['soporte'], encargada: ['administrativo'], general: ['gerente'], todasSedes: ['carros', 'equipos'] };
const POR_MOD = {
  coordcompras: ['inventario', 'coordina'], compras: ['inventario', 'compra'], asistente: ['inventario', 'bodega'],
  equipos: ['equipos', 'encargado'], soporte: ['equipos', 'soporte'], carros: ['vehiculos', 'autoriza'], conductor: ['vehiculos', 'reporta']
};
const SEDE_ROLES = ['conductor', 'carros', 'equipos', 'asistente'];
function corresponde(m, para, tiene) {
  const pm = m.permisos && typeof m.permisos === 'object' ? m.permisos : null;
  const reg = POR_MOD[para];
  if (reg && pm && typeof pm[reg[0]] === 'string') {
    const nv = pm[reg[0]];
    if (para === 'compras') return nv === 'compra' || (nv === 'bodega' && tiene(m, 'compra'));
    return nv === reg[1];
  }
  if (pm && ['logistica', 'profesional', 'administrativo'].includes(para) && pm.reuniones === 'no') return false;
  return m.rol === para || (para === 'compras' && m.rol === 'asistente' && tiene(m, 'compra'));
}
async function avisar(env, quien, p, pub, sujeto) {
  const para = p && typeof p.para === 'string' ? p.para : '';
  const personal = 'paraCorreo' in p;
  if (personal) {
    if (para || typeof p.paraCorreo !== 'string' || p.paraCorreo.length > 120 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.paraCorreo))
      return { estado: 400, cuerpo: { error: 'destino inválido' } };
    const nivel = quien.permisos?.inventario || POR_MOD[quien.rol]?.[1] || quien.rol;
    if (!['compra', 'bodega', 'coordina', 'gerente', 'jefe'].includes(nivel))
      return { estado: 403, cuerpo: { error: 'sin permiso para avisar a una persona' } };
  } else if (para !== 'yo' && !ROLES.includes(para)) return { estado: 400, cuerpo: { error: 'no hay a quién avisar' } };
  const aviso = { titulo: corto(p.titulo, MAX_TITULO) || 'Control (demo)', texto: corto(p.texto, MAX_TEXTO), url: urlSegura(p.url, env), etiqueta: corto(p.etiqueta, MAX_ETIQUETA) };
  // exige: solo a quien tenga ese permiso extra EN SU ROL (igual que firestore.rules y personas.js).
  const exige = typeof p.exige === 'string' && EXTRAS.includes(p.exige) ? p.exige : '';
  const sede = sedeValida(p.sede), filtraSede = !!sede && SEDE_ROLES.includes(para);
  const sedeDe = m => sedeValida(m.sede) || 'Bogotá';
  const tiene = (m, x) => Array.isArray(m.extras) && m.extras.includes(x) && (!ROL_EXTRA[x] || ROL_EXTRA[x].includes(m.rol));
  const destino = (await claves(env, 'u:')).filter(k => {
    const m = k.metadata || {};
    if (personal) return m.correo === p.paraCorreo;
    if (para === 'yo') return m.uid === quien.uid;
    if (!corresponde(m, para, tiene)) return false;
    if (exige && !tiene(m, exige)) return false;
    if (filtraSede && sedeDe(m) !== sede && !(para !== 'asistente' && tiene(m, 'todasSedes'))) return false;
    return true;
  }).slice(0, MAX_DESTINOS);
  const texto = JSON.stringify(aviso);
  const resultados = await Promise.all(destino.map(async k => {
    try {
      const guardado = JSON.parse(await env.AVISOS.get(k.name));
      // Las altas anteriores conservan su TTL en KV, pero dejan de recibir avisos al cumplir 14 días.
      if (!guardado || !(Date.parse(guardado.en) + SEGUNDOS_VIGENCIA * 1000 > Date.now())) return null;
      if (!subValida(guardado.sub)) throw new Error('suscripción inválida');
      const endpoint = guardado.sub.endpoint;
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: await vapid(endpoint, env.VAPID_D, pub, sujeto), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
        body: await cifrar(texto, guardado.sub.keys.p256dh, guardado.sub.keys.auth)
      });
      return { clave: k.name, estado: r.status };
    } catch (e) { return { clave: k.name, estado: 0 }; }
  }));
  const vigentes = resultados.filter(Boolean);
  const bien = r => r.estado >= 200 && r.estado < 300, vencido = r => r.estado === 404 || r.estado === 410;
  for (const r of vigentes.filter(vencido)) await env.AVISOS.delete(r.clave);
  return { estado: 200, cuerpo: { enviados: vigentes.filter(bien).length, vencidos: vigentes.filter(vencido).length, fallidos: vigentes.filter(r => !bien(r) && !vencido(r)).length, destinatarios: vigentes.length } };
}

export default {
  async fetch(req, env) {
    const origen = req.headers.get('Origin') || '';
    const permitido = origenPermitido(origen, env);
    const h = permitido ? cors(origen) : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: permitido ? 204 : 403, headers: h });
    if (req.method === 'GET') return json({ ok: true, servicio: 'avisos-demo', listo: !!(env.VAPID_D && env.VAPID_PUB && env.AVISOS) }, 200, h);
    if (req.method !== 'POST' && req.method !== 'DELETE') return json({ error: 'método no permitido' }, 405, h);
    if (!permitido) return json({ error: 'origen no permitido' }, 403, h);
    const ruta = new URL(req.url).pathname.replace(/\/+$/, '');
    if (!['/suscribir', '/avisar'].includes(ruta) || (ruta === '/avisar' && req.method !== 'POST') || (ruta === '/suscribir' && req.method === 'GET')) return json({ error: 'ruta no encontrada' }, 404, h);
    if (!env.VAPID_D || !env.VAPID_PUB) return json({ error: 'faltan los secretos VAPID_D y VAPID_PUB en el Worker' }, 500, h);
    if (!env.AVISOS) return json({ error: 'falta enlazar el KV namespace con el nombre AVISOS en el Worker' }, 500, h);
    let pub;
    try { pub = deB64u(env.VAPID_PUB); } catch (e) { pub = new Uint8Array(0); }
    if (pub.length !== 65 || pub[0] !== 4) return json({ error: 'VAPID_PUB no es una llave pública válida (65 bytes, base64url)' }, 500, h);
    // Quién pide: sin sesión válida de la app no se hace nada.
    const proyecto = env.PROYECTO || PROYECTO_POR_DEFECTO;
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get('Authorization') || '');
    const datos = m ? await revisarToken(m[1], proyecto) : null;
    if (!datos) return json({ error: 'Entra a la app otra vez' }, 401, h);
    // El límite de /avisar va antes de leer la base: quien ya se pasó no cuesta lecturas de Firestore.
    if (ruta === '/avisar' && !(await pasaLimite(datos.sub, env))) return json({ error: 'Muchos avisos seguidos: espera un minuto' }, 429, h);
    // Se puede dar de baja incluso con la cuenta pausada. Solo se toca la clave del UID firmado.
    const baja = req.method === 'DELETE';
    const quien = baja ? null : await identidad(m[1], datos, proyecto);
    if (!baja && !quien) return json({ error: 'Tu cuenta no tiene permiso para los avisos' }, 403, h);
    const largo = Number(req.headers.get('Content-Length'));
    if (largo > MAX_CUERPO) return json({ error: 'cuerpo demasiado grande' }, 413, h);
    const bruto = await req.text();
    if (enc.encode(bruto).length > MAX_CUERPO) return json({ error: 'cuerpo demasiado grande' }, 413, h);
    let p;
    try { p = JSON.parse(bruto); } catch (e) { return json({ error: 'JSON inválido' }, 400, h); }
    if (!p || typeof p !== 'object') return json({ error: 'JSON inválido' }, 400, h);
    const sujeto = env.VAPID_SUB || SUJETO_POR_DEFECTO;
    const res = baja ? await quitar(env, datos.sub, p) : ruta === '/avisar' ? await avisar(env, quien, p, pub, sujeto) : await suscribir(env, quien, p);
    return json(res.cuerpo, res.estado, h);
  }
};
