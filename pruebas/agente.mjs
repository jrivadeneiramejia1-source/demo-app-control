// Prueba del Worker agente-demo, sin red: token de Firebase firmado aquí con una llave de prueba y Gemini falso.
// Uso: node pruebas/agente.mjs   -> imprime "OK ..." / "FALLA ..." y sale con 1 si algo falla.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = (await import(pathToFileURL(path.join(RAIZ, 'agente', 'worker.js')).href)).default;
let ok = 0, mal = 0;
const t = (nombre, cond, extra) => { cond ? ok++ : mal++; console.log((cond ? 'OK   ' : 'FALLA') + ' ' + nombre + (cond || extra == null ? '' : '\n      ' + extra)); };

const PROY = 'fir-app-control-d8494';
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const otra = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = Object.assign(publicKey.export({ format: 'jwk' }), { kid: 'k1', alg: 'RS256', use: 'sig' });
const b64u = x => Buffer.from(x).toString('base64url');
let numero = 0;
function token(cambios = {}, llave = privateKey, kid = 'k1') {
  const ahora = Math.floor(Date.now() / 1000);
  // Por defecto es la Jefe de prueba, con un uid distinto cada vez (para no gastar el límite por cuenta).
  cambios = Object.assign({ email: 'jefe.carolina.castillo@example.com', sub: 'uid-ana-' + (++numero) }, cambios);
  const cab = b64u(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const cuerpo = b64u(JSON.stringify(Object.assign({ aud: PROY, iss: 'https://securetoken.google.com/' + PROY, sub: 'uid-prueba', iat: ahora - 10, exp: ahora + 3600 }, cambios)));
  const firma = crypto.sign('sha256', Buffer.from(cab + '.' + cuerpo), llave).toString('base64url');
  return `${cab}.${cuerpo}.${firma}`;
}

// fetch falso: llaves de Google y Gemini. modoGemini decide qué contesta Gemini.
let llamadas = [], llamadasFS = [], modoGemini = 'bien', respuesta = null, personasPrueba = null;
const RESP_BIEN = { tipo: 'nueva', reunionId: '', comunidad: 'Comunidad Ejemplo Oriente', fecha: '2026-11-27', hora: '08:30', lugar: '', asistentes: 40, refrigerios: true, almuerzo: true, carros: 2, logistica: ['Sonido y micrófono', 'Sillas'], faltan: ['lugar'], motivo: '', resumen: 'Reunión nueva.' };
globalThis.fetch = async (url, op = {}) => {
  url = String(url);
  if (url.includes('securetoken@system.gserviceaccount.com')) return new Response(JSON.stringify({ keys: [jwk] }), { status: 200, headers: { 'cache-control': 'public, max-age=3600' } });
  if (url.startsWith('https://firestore.googleapis.com/')) {
    llamadasFS.push({ url, auth: (op.headers || {}).Authorization });
    if (url.endsWith('/ajustesApp/seguridad')) return personasPrueba === null ? new Response('{}', { status: 404 }) : new Response(JSON.stringify({ fields: { personasPrueba: { booleanValue: personasPrueba } } }), { status: 200 });
    const uid = decodeURIComponent(url.split('/usuarios/')[1] || '');
    const perfiles = {
      'uid-jefa-real': { rol: 'jefe', activo: true },
      'uid-jefa-pausada': { rol: 'jefe', activo: false },
      'uid-logistica': { rol: 'logistica', activo: true },
      'uid-coord-real': { rol: 'coordproyecto', activo: true },
      'uid-coord-pausado': { rol: 'coordproyecto', activo: false },
      'uid-consulta-real': { rol: 'consulta', activo: true },
      'uid-admin-real': { rol: 'admin', activo: true },
      'uid-override-no': { rol: 'colaborador', activo: true, permisos: { inventario: 'no' } },
      'uid-override-pide': { rol: 'consulta', activo: true, permisos: { inventario: 'pide' } }
    };
    const f = perfiles[uid];
    if (!f) return new Response('{}', { status: 403 });
    const fields = { rol: { stringValue: f.rol }, activo: { booleanValue: f.activo } };
    if (f.permisos) {
      const pf = {};
      for (const [k, v] of Object.entries(f.permisos)) pf[k] = { stringValue: v };
      fields.permisos = { mapValue: { fields: pf } };
    }
    return new Response(JSON.stringify({ fields }), { status: 200 });
  }
  if (url.startsWith('https://generativelanguage.googleapis.com/')) {
    const cuerpo = JSON.parse(op.body);
    llamadas.push({ url, cuerpo, clave: (op.headers || {})['x-goog-api-key'] });
    const conEsquema = !!cuerpo.generationConfig.responseSchema;
    if (modoGemini === 'sin-modelo' && url.includes('gemini-3.1-flash-lite')) return new Response('{}', { status: 404 });
    if (modoGemini === 'sin-esquema' && conEsquema) return new Response('{}', { status: 400 });
    if (modoGemini === 'sin-pensar' && cuerpo.generationConfig.thinkingConfig) return new Response(JSON.stringify({ error: { code: 400, message: 'Thinking level is not supported for this model.' } }), { status: 400 });
    if (modoGemini === 'roto') return new Response(JSON.stringify({ error: { code: 500, message: 'Internal error' } }), { status: 500 });
    if (modoGemini === 'cupo') return new Response('{}', { status: 429 });
    if (modoGemini === 'cupo-primero' && llamadas.length === 1) return new Response(JSON.stringify({ error: { code: 429, message: 'Quota exceeded for this model' } }), { status: 429 });
    if (modoGemini === 'clave-mala') return new Response(JSON.stringify({ error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' } }), { status: 400 });
    if (modoGemini === 'prohibido') return new Response(JSON.stringify({ error: { code: 403, status: 'PERMISSION_DENIED', message: 'Requests from this project are blocked.' } }), { status: 403 });
    const texto = modoGemini === 'cercado' ? '```json\n' + JSON.stringify(respuesta || RESP_BIEN) + '\n```' : JSON.stringify(respuesta || RESP_BIEN);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: texto }] } }] }), { status: 200 });
  }
  throw new Error('salió a internet: ' + url);
};

const ORIGEN = 'https://jrivadeneiramejia1-source.github.io';
const env = { GEMINI_API_KEY: 'clave-de-prueba' };
const pedir = async ({ metodo = 'POST', origen = ORIGEN, tok = token(), cuerpo, entorno = env } = {}) => {
  const h = { 'Content-Type': 'application/json' };
  if (origen) h.Origin = origen;
  if (tok) h.Authorization = 'Bearer ' + tok;
  const c = cuerpo === undefined ? JSON.stringify({ correo: 'Buenos días, reunión con la Comunidad Ejemplo Oriente el jueves.', asunto: 'Convocatoria', hoy: '2026-11-19', reuniones: [{ id: 're-001', comunidad: 'Comunidad Ejemplo Norte', fecha: '2026-11-25', hora: '08:00', lugar: 'Salón', estado: 'programada' }] }) : cuerpo;
  const r = await W.fetch(new Request('https://agente-demo.ejemplo.workers.dev/', { method: metodo, headers: h, body: metodo === 'POST' ? c : undefined }), entorno);
  let j = null; try { j = await r.json(); } catch (e) {}
  return { r, j };
};

console.log('1. Estado y permisos');
{ const { r, j } = await pedir({ metodo: 'GET' }); t('GET dice que está listo con la clave puesta', r.status === 200 && j.listo === true && j.servicio === 'agente-demo'); }
{ const { j } = await pedir({ metodo: 'GET', entorno: {} }); t('GET dice listo:false si falta la clave', j.listo === false); }
{ const r = await W.fetch(new Request('https://x/', { method: 'OPTIONS', headers: { Origin: ORIGEN } }), env); t('OPTIONS desde la app publicada: 204 con permiso para Authorization', r.status === 204 && /Authorization/.test(r.headers.get('Access-Control-Allow-Headers'))); }
{ const r = await W.fetch(new Request('https://x/', { method: 'OPTIONS', headers: { Origin: 'https://otro.sitio' } }), env); t('OPTIONS desde otro sitio: 403', r.status === 403); }
{ const { r } = await pedir({ origen: 'https://otro.sitio' }); t('POST desde otro sitio: 403', r.status === 403); }
{ const { r, j } = await pedir({ entorno: {} }); t('sin GEMINI_API_KEY: 500 con explicación', r.status === 500 && j.error === 'sin-clave'); }

console.log('2. Token de Firebase');
{ const { r } = await pedir({ tok: '' }); t('sin token: 401', r.status === 401); }
{ const { r } = await pedir({ tok: 'basura.que.no' }); t('token dañado: 401', r.status === 401); }
{ const { r } = await pedir({ tok: token({ exp: Math.floor(Date.now() / 1000) - 5 }) }); t('token vencido: 401', r.status === 401); }
{ const { r } = await pedir({ tok: token({ aud: 'otro-proyecto', iss: 'https://securetoken.google.com/otro-proyecto' }) }); t('token de otro proyecto: 401', r.status === 401); }
{ const { r } = await pedir({ tok: token({}, otra.privateKey) }); t('token firmado con otra llave: 401', r.status === 401); }
{ const { r } = await pedir({ tok: token({}, privateKey, 'k-desconocida') }); t('token con llave desconocida: 401', r.status === 401); }
{ const { r } = await pedir({ tok: token({ sub: '' }) }); t('token sin usuario: 401', r.status === 401); }
{ const { r } = await pedir({ tok: token({ alg: 'none' }).split('.').slice(0, 2).join('.') + '.' }); t('token sin firma: 401', r.status === 401); }

t('ninguna de esas llamó a Gemini', llamadas.length === 0, llamadas.length);

console.log('2b. Solo la Jefe y con límite');
{ const { r, j } = await pedir({ tok: token({ email: 'pedro.castillo@example.com' }) }); t('otra persona de prueba (Logística): 403', r.status === 403 && j.error === 'permiso'); }
{ const { r } = await pedir({ tok: token({ email: 'logistica@ejemplo.test', sub: 'uid-logistica', email_verified: true }) }); t('cuenta propia de Logística: 403', r.status === 403); }
{ const { r } = await pedir({ tok: token({ email: 'jefa.pausada@ejemplo.test', sub: 'uid-jefa-pausada', email_verified: true }) }); t('cuenta propia de Jefe pausada: 403', r.status === 403); }
{ const { r } = await pedir({ tok: token({ email: 'sin.perfil@ejemplo.test', sub: 'uid-sin-perfil', email_verified: true }) }); t('cuenta sin perfil: 403', r.status === 403); }
{ const { r } = await pedir({ tok: token({ email: 'jefa.real@ejemplo.test', sub: 'uid-jefa-real', email_verified: false }) }); t('cuenta propia de Jefe sin correo confirmado: 403', r.status === 403); }
personasPrueba = false;
{ const { r } = await pedir(); t('si las personas de prueba están apagadas, la Jefe de prueba recibe 403', r.status === 403); }
personasPrueba = true;
{ const { r } = await pedir(); t('con personas de prueba encendidas, la Jefe de prueba sí entra (200)', r.status === 200); }
personasPrueba = null;
llamadasFS = [];
{ const tk = token({ email: 'jefa.real@ejemplo.test', sub: 'uid-jefa-real', email_verified: true }); const { r } = await pedir({ tok: tk }); t('cuenta propia de Jefe activa: 200 (lee su perfil con su propio token)', r.status === 200 && llamadasFS.length === 1 && llamadasFS[0].auth === 'Bearer ' + tk && /usuarios\/uid-jefa-real$/.test(llamadasFS[0].url)); }
{
  const tk = token({ sub: 'uid-limite' }); let estados = [];
  for (let k = 0; k < 9; k++) estados.push((await pedir({ tok: tk })).r.status);
  t('más de 8 lecturas en un minuto con la misma cuenta: 429', estados.slice(0, 8).every(x => x === 200) && estados[8] === 429, estados.join(','));
}

console.log('3. Lectura del correo');
llamadas = []; modoGemini = 'bien';
{
  const { r, j } = await pedir();
  t('con token válido responde 200 con la reunión entendida', r.status === 200 && j.ok && j.reunion.comunidad === 'Comunidad Ejemplo Oriente' && j.reunion.carros === 2 && j.reunion.faltan[0] === 'lugar', JSON.stringify(j));
  const c = llamadas[0];
  t('manda la clave solo en el encabezado x-goog-api-key', c && c.clave === 'clave-de-prueba' && !c.url.includes('clave-de-prueba'));
  t('le pide JSON con el esquema y, con Gemini 3, que piense poco (sin tocar la temperatura)', c.url.includes('gemini-3.1-flash-lite') && c.cuerpo.generationConfig.responseMimeType === 'application/json' && c.cuerpo.generationConfig.responseSchema.required.includes('tipo') && c.cuerpo.generationConfig.thinkingConfig.thinkingLevel === 'low' && c.cuerpo.generationConfig.temperature === undefined);
  t('las instrucciones llevan la fecha de hoy y las reuniones activas', /Hoy es 2026-11-19/.test(c.cuerpo.systemInstruction.parts[0].text) && /re-001/.test(c.cuerpo.systemInstruction.parts[0].text));
  t('el correo va con su asunto', /Asunto: Convocatoria/.test(c.cuerpo.contents[0].parts[0].text));
}
llamadas = []; modoGemini = 'sin-modelo';
{ const { r, j } = await pedir(); t('si el modelo no existe, prueba el siguiente', r.status === 200 && j.modelo === 'gemini-3.5-flash-lite' && llamadas.length === 2, llamadas.map(x => x.url.split('/models/')[1]).join(' ')); }
llamadas = [];
{ const { r } = await pedir(); t('la siguiente lectura va directo al modelo que sí respondió (más rápido)', r.status === 200 && llamadas.length === 1 && llamadas[0].url.includes('gemini-3.5-flash-lite'), llamadas.map(x => x.url.split('/models/')[1]).join(' ')); }
llamadas = []; modoGemini = 'bien';
{ const { r } = await pedir({ entorno: { GEMINI_API_KEY: 'x', MODELO: 'gemini-2.5-flash' } }); t('con un modelo Gemini 2 usa temperatura 0', r.status === 200 && llamadas[0].url.includes('gemini-2.5-flash') && llamadas[0].cuerpo.generationConfig.temperature === 0 && !llamadas[0].cuerpo.generationConfig.thinkingConfig); }
llamadas = []; modoGemini = 'sin-esquema';
{ const { r } = await pedir(); t('si no acepta el esquema, lo pide solo como JSON', r.status === 200 && llamadas.length === 3 && !llamadas[2].cuerpo.generationConfig.responseSchema); }
llamadas = []; modoGemini = 'sin-pensar';
{ const { r } = await pedir(); t('si el modelo no acepta «pensar poco», lo pide sin eso pero con el esquema', r.status === 200 && llamadas.length === 2 && llamadas[1].cuerpo.generationConfig.responseSchema && !llamadas[1].cuerpo.generationConfig.thinkingConfig); }
llamadas = []; modoGemini = 'roto';
{ const { r, j } = await pedir(); t('si Gemini falla en todos los modelos, dice el motivo (sin la clave)', r.status === 502 && /Gemini respondió 500: Internal error/.test(j.detalle) && llamadas.length === 4 && !/clave-de-prueba/.test(j.detalle), j && j.detalle); }
llamadas = []; modoGemini = 'cercado';
{ const { r, j } = await pedir(); t('entiende el JSON aunque venga entre ```', r.status === 200 && j.reunion.tipo === 'nueva'); }
llamadas = []; modoGemini = 'bien'; respuesta = { tipo: 'borrar-todo', reunionId: 're-999', comunidad: 'X'.repeat(300), fecha: 'mañana', hora: '25:99', asistentes: -4, carros: 999, logistica: ['Sillas', 'Cohetes'], faltan: 'lugar', refrigerios: 'si', resumen: 'a\u0000b' };
{ const { j } = await pedir(); const x = j.reunion; t('si el modelo devuelve cosas raras, quedan limpias', x.tipo === 'otro' && x.reunionId === '' && x.comunidad.length === 80 && x.fecha === '' && x.hora === '' && x.asistentes === 0 && x.carros === 20 && x.logistica.join() === 'Sillas' && Array.isArray(x.faltan) && x.faltan.length === 0 && x.refrigerios === false && x.resumen === 'a b', JSON.stringify(x)); }
respuesta = Object.assign({}, RESP_BIEN, { tipo: 'faltantes', reunionId: 're-001' });
{ const { j } = await pedir(); t('el id de reunión se acepta solo si está en la lista que mandó la app', j.reunion.reunionId === 're-001'); }
respuesta = null; modoGemini = 'cupo';
{ const { r, j } = await pedir(); t('si Gemini llega al límite gratis: 502 «cupo» (la app usa el respaldo)', r.status === 502 && j.error === 'cupo'); }
llamadas = []; modoGemini = 'cupo';
{ const { r, j } = await pedir(); t('si a todos los modelos se les acabó el cupo, prueba uno por uno y dice «cupo»', r.status === 502 && j.error === 'cupo' && llamadas.length === 4, llamadas.length + ' llamadas'); }
llamadas = []; modoGemini = 'cupo-primero';
{ const { r, j } = await pedir(); t('si al primer modelo se le acabó el cupo (429), prueba el siguiente en vez de rendirse', r.status === 200 && j.ok && llamadas.length === 2 && llamadas[0].url !== llamadas[1].url && j.modelo === llamadas[1].url.split('/models/')[1].split(':')[0], llamadas.map(x => x.url.split('/models/')[1]).join(' ')); }
llamadas = []; modoGemini = 'clave-mala';
{ const { r, j } = await pedir(); t('si la clave de Gemini no sirve (400 «API key»), para en seguida con error «clave» y el motivo, sin gastar los otros modelos', r.status === 502 && j.error === 'clave' && /API key not valid/.test(j.detalle) && llamadas.length === 1 && !JSON.stringify(j).includes('clave-de-prueba'), JSON.stringify(j) + ' ' + llamadas.length); }
llamadas = []; modoGemini = 'prohibido';
{ const { r, j } = await pedir(); t('si Gemini dice «prohibido» (403) en todos los modelos, el error es «clave» (la app no reintenta)', r.status === 502 && j.error === 'clave' && /PERMISSION_DENIED|blocked/.test(j.detalle) && llamadas.length === 4, JSON.stringify(j) + ' ' + llamadas.length); }
modoGemini = 'bien';
{ const { r } = await pedir({ cuerpo: JSON.stringify({ correo: 'x'.repeat(30 * 1024) }) }); t('cuerpo muy grande: 413', r.status === 413); }
{ const { r } = await pedir({ cuerpo: '{no es json' }); t('cuerpo que no es JSON: 400', r.status === 400); }
{ const { r } = await pedir({ cuerpo: JSON.stringify({ correo: 'hola' }) }); t('correo vacío o muy corto: 400', r.status === 400); }

console.log('4. Páginas permitidas (ORIGENES), límite por enlace y orden del límite');
const CTRL = 'https://control.ejemplo.com';
{ const { r } = await pedir({ origen: 'http://localhost:5173' }); t('sin ORIGENES (como la demo): localhost pasa', r.status === 200); }
{ const { r } = await pedir({ origen: CTRL, entorno: { GEMINI_API_KEY: 'x', ORIGENES: CTRL } }); t('con ORIGENES: la página de la lista pasa (200)', r.status === 200); }
{ const { r } = await pedir({ origen: ORIGEN, entorno: { GEMINI_API_KEY: 'x', ORIGENES: CTRL } }); t('con ORIGENES: la página de la demo (GitHub Pages) ya no pasa: 403', r.status === 403); }
{ const { r } = await pedir({ origen: 'http://localhost:5173', entorno: { GEMINI_API_KEY: 'x', ORIGENES: CTRL } }); t('con ORIGENES: localhost ya no pasa: 403', r.status === 403); }
{ const { r } = await pedir({ origen: 'http://localhost:5173', entorno: { GEMINI_API_KEY: 'x', ORIGENES: CTRL, MODO_PRUEBAS: '1' } }); t('con ORIGENES y MODO_PRUEBAS = 1: localhost pasa otra vez', r.status === 200); }
{ const { r } = await pedir({ origen: CTRL, entorno: { GEMINI_API_KEY: 'x', ORIGENES: ' ' + CTRL + '/ , https://otra.ejemplo.com' } }); t('la lista tolera espacios, barra final y varias páginas', r.status === 200); }
{ const { r } = await pedir({ origen: 'null' }); t('el origen «null» (archivo local o sandbox) no pasa: 403', r.status === 403); }
{ const r = await W.fetch(new Request('https://x/', { method: 'OPTIONS', headers: { Origin: CTRL, 'Access-Control-Request-Headers': 'authorization, x-firebase-appcheck' } }), { GEMINI_API_KEY: 'x', ORIGENES: CTRL });
  t('OPTIONS: deja pasar el encabezado de App Check y devuelve la página exacta (no «*»)', r.status === 204 && /X-Firebase-AppCheck/i.test(r.headers.get('Access-Control-Allow-Headers')) && r.headers.get('Access-Control-Allow-Origin') === CTRL && r.headers.get('Vary') === 'Origin'); }
{ const { r } = await pedir({ origen: CTRL, entorno: { GEMINI_API_KEY: 'x', ORIGENES: CTRL }, metodo: 'GET' }); t('GET desde una página no permitida no trae permiso CORS', r.headers.get('Access-Control-Allow-Origin') === CTRL);
  const { r: r2 } = await pedir({ origen: 'https://malo.ejemplo.com', entorno: { GEMINI_API_KEY: 'x', ORIGENES: CTRL }, metodo: 'GET' }); t('…y desde otra página sí se niega el permiso CORS', r2.headers.get('Access-Control-Allow-Origin') === null); }
{
  // Enlace de Rate Limiting de Cloudflare (falso): por minuto manda el enlace, no la memoria.
  let n = 0; const LIMITE = { limit: async ({ key }) => ({ success: ++n <= 12 && key === 'uid-enlace' }) };
  const tk = token({ sub: 'uid-enlace' }); const estados = [];
  for (let k = 0; k < 13; k++) estados.push((await pedir({ tok: tk, entorno: { GEMINI_API_KEY: 'x', LIMITE } })).r.status);
  t('con el enlace LIMITE: no vale el tope de 8 de la memoria (12 seguidas pasan) y la 13 da 429', estados.slice(0, 12).every(x => x === 200) && estados[12] === 429, estados.join(','));
}
{
  // Si el enlace falla (cae el servicio), se vuelve al conteo en memoria.
  const LIMITE = { limit: async () => { throw new Error('servicio caído'); } }; const tk = token({ sub: 'uid-enlace-roto' }); const estados = [];
  for (let k = 0; k < 9; k++) estados.push((await pedir({ tok: tk, entorno: { GEMINI_API_KEY: 'x', LIMITE } })).r.status);
  t('si el enlace falla: sigue el límite en memoria (la 9 da 429)', estados.slice(0, 8).every(x => x === 200) && estados[8] === 429, estados.join(','));
}
{
  // El límite va antes de leer la base: la que ya se pasó no cuesta lecturas de Firestore.
  const tk = token({ email: 'jefa.real@ejemplo.test', sub: 'uid-jefa-real-limite', email_verified: true });
  for (let k = 0; k < 8; k++) await pedir({ tok: tk });
  const antes = llamadasFS.length; const { r } = await pedir({ tok: tk });
  t('la llamada que se pasa del límite (429) no hace ninguna lectura de Firestore', r.status === 429 && llamadasFS.length === antes, `${r.status} ${llamadasFS.length - antes} lecturas`);
}

console.log('5. Ruta POST /pedido (leer pedido con Gemini)');
const ARTS_PEDIDO = [
  { id: 'ar-lap', nombre: 'Lapicero azul', unidad: 'unidades', categoria: 'Papelería' },
  { id: 'ar-res', nombre: 'Resma carta', unidad: 'resmas', categoria: 'Papelería' },
  { id: 'ar-gua', nombre: 'Guantes de carnaza', unidad: 'pares', categoria: 'Seguridad' }
];
const RESP_PEDIDO_BIEN = {
  lineas: [
    { texto: '10 lapiceros azules', articuloId: 'ar-lap', nombre: 'Lapicero azul', cantidad: 10, unidad: 'unidades', confianza: 0.96, nota: '' },
    { texto: '3 cajas de resma', articuloId: 'ar-res', nombre: 'Resma carta', cantidad: 3, unidad: 'resmas', confianza: 0.65, nota: 'Revisar si son cajas o resmas' }
  ]
};
const pedirPedido = async ({ metodo = 'POST', origen = ORIGEN, tok = token({ email: 'coordproyecto.sara@example.com' }), cuerpo, entorno = env, ruta = '/pedido' } = {}) => {
  const h = { 'Content-Type': 'application/json' };
  if (origen) h.Origin = origen;
  if (tok) h.Authorization = 'Bearer ' + tok;
  const c = cuerpo === undefined ? JSON.stringify({ texto: 'Hola, necesito 10 lapiceros azules y 3 cajas de resma.', articulos: ARTS_PEDIDO }) : cuerpo;
  const r = await W.fetch(new Request('https://agente-demo.ejemplo.workers.dev' + ruta, { method: metodo, headers: h, body: metodo === 'POST' ? c : undefined }), entorno);
  let j = null; try { j = await r.json(); } catch (e) {}
  return { r, j };
};

llamadas = []; modoGemini = 'bien'; respuesta = RESP_PEDIDO_BIEN; personasPrueba = null;
{
  const { r, j } = await pedirPedido();
  t('/pedido entrada válida (coordinador de proyecto de prueba): 200 con líneas limpias',
    r.status === 200 && j.ok && Array.isArray(j.lineas) && j.lineas.length === 2
    && j.lineas[0].articuloId === 'ar-lap' && j.lineas[0].cantidad === 10 && j.lineas[0].confianza === 0.96
    && j.lineas[1].articuloId === 'ar-res' && j.lineas[1].nota === 'Revisar si son cajas o resmas',
    JSON.stringify(j));
  const c = llamadas[0];
  t('/pedido pide JSON con esquema de líneas y manda catálogo y texto',
    c && c.cuerpo.generationConfig.responseMimeType === 'application/json'
    && c.cuerpo.generationConfig.responseSchema.required.includes('lineas')
    && /ar-lap/.test(c.cuerpo.systemInstruction.parts[0].text)
    && /10 lapiceros azules/.test(c.cuerpo.contents[0].parts[0].text));
}
{ const { r } = await pedirPedido({ tok: token({ email: 'colaborador.iveth.pardo@example.com' }) }); t('/pedido permite a cualquier persona de prueba que pide (Colaborador): 200', r.status === 200); }
{ const { r } = await pedirPedido({ tok: token({ email: 'asistente.andres.beltran@example.com' }) }); t('/pedido permite a Bodega: 200', r.status === 200); }
{ const { r } = await pedirPedido({ tok: token({ email: 'coord.real@ejemplo.test', sub: 'uid-coord-real', email_verified: true }) }); t('/pedido permite cuenta propia activa que pide (coordproyecto): 200', r.status === 200); }
{ const { r } = await pedirPedido({ tok: token({ email: 'consulta.pide@ejemplo.test', sub: 'uid-override-pide', email_verified: true }) }); t('/pedido respeta permiso de inventario subido a «pide»: 200', r.status === 200); }

{ const { r, j } = await pedirPedido({ tok: token({ email: 'consulta.revisor.fiscal@example.com' }) }); t('/pedido bloquea persona de prueba Consulta (solo ver): 403', r.status === 403 && j.error === 'permiso'); }
{ const { r, j } = await pedirPedido({ tok: token({ email: 'admin.andrea.rincon@example.com' }) }); t('/pedido bloquea persona de prueba Administrador (solo ver): 403', r.status === 403 && j.error === 'permiso'); }
{ const { r } = await pedirPedido({ tok: token({ email: 'consulta.real@ejemplo.test', sub: 'uid-consulta-real', email_verified: true }) }); t('/pedido bloquea cuenta propia Consulta: 403', r.status === 403); }
{ const { r } = await pedirPedido({ tok: token({ email: 'admin.real@ejemplo.test', sub: 'uid-admin-real', email_verified: true }) }); t('/pedido bloquea cuenta propia Administrador: 403', r.status === 403); }
{ const { r } = await pedirPedido({ tok: token({ email: 'col.sin.inv@ejemplo.test', sub: 'uid-override-no', email_verified: true }) }); t('/pedido bloquea cuenta con permiso de inventario bajado a «no»: 403', r.status === 403); }
{ const { r } = await pedirPedido({ tok: token({ email: 'coord.pausado@ejemplo.test', sub: 'uid-coord-pausado', email_verified: true }) }); t('/pedido bloquea cuenta pausada: 403', r.status === 403); }
{ const { r } = await pedirPedido({ tok: token({ email: 'coord.real@ejemplo.test', sub: 'uid-coord-real', email_verified: false }) }); t('/pedido bloquea cuenta sin correo confirmado: 403', r.status === 403); }
personasPrueba = false;
{ const { r } = await pedirPedido(); t('/pedido bloquea persona de prueba si personasPrueba está en false: 403', r.status === 403); }
personasPrueba = null;
{ const { r } = await pedirPedido({ tok: '' }); t('/pedido sin token: 401', r.status === 401); }
{ const { r } = await pedirPedido({ origen: 'https://otro.sitio' }); t('/pedido desde otro origen: 403', r.status === 403); }
{ const { r, j } = await pedirPedido({ entorno: {} }); t('/pedido sin GEMINI_API_KEY: 500 sin-clave', r.status === 500 && j.error === 'sin-clave'); }
{ const { r, j } = await pedirPedido({ ruta: '/desconocida' }); t('ruta desconocida: 404', r.status === 404 && j.error === 'ruta'); }

llamadas = [];
{ const { r, j } = await pedirPedido({ cuerpo: JSON.stringify({ texto: 'a'.repeat(12001), articulos: ARTS_PEDIDO }) }); t('/pedido texto muy largo (> 12000): 413 sin llamar a Gemini', r.status === 413 && j.error === 'texto-largo' && llamadas.length === 0, `${r.status} ${JSON.stringify(j)}`); }
{ const { r } = await pedirPedido({ cuerpo: JSON.stringify({ texto: 'a', articulos: ARTS_PEDIDO }) }); t('/pedido texto vacío o muy corto: 400', r.status === 400); }
{ const { r } = await pedirPedido({ cuerpo: '{mal json' }); t('/pedido JSON inválido: 400', r.status === 400); }
{ const { r } = await pedirPedido({ cuerpo: JSON.stringify({ texto: '5 lapiceros', articulos: Array.from({ length: 2000 }, (_, i) => ({ id: 'a' + i, nombre: 'Artículo muy largo de prueba ' + 'X'.repeat(60) + i, unidad: 'unidades', categoria: 'Otro' })) }) }); t('/pedido cuerpo > 160 KB: 413', r.status === 413); }

llamadas = [];
{
  const art650 = Array.from({ length: 650 }, (_, i) => ({ id: 'a-' + i, nombre: 'Art ' + i, unidad: 'u', categoria: 'Otro' }));
  const { r } = await pedirPedido({ cuerpo: JSON.stringify({ texto: '5 Art 1', articulos: art650 }) });
  const promptTxt = llamadas[0] ? llamadas[0].cuerpo.systemInstruction.parts[0].text : '';
  t('/pedido recorta el catálogo enviado a 600 artículos máximo', r.status === 200 && promptTxt.includes('"a-599"') && !promptTxt.includes('"a-600"'));
}

respuesta = {
  lineas: [
    { texto: '5 lapiceros', articuloId: 'ar-lap', nombre: 'Lapicero azul', cantidad: 5, unidad: 'unidades', confianza: 0.9, nota: '' },
    { texto: '4 cascos', articuloId: 'id-inventado-por-ia', nombre: 'Casco', cantidad: 4, unidad: 'unidades', confianza: 0.98, nota: 'ok\u0000' },
    { texto: '0 guantes', articuloId: 'ar-gua', nombre: 'Guantes', cantidad: 0, unidad: 'pares', confianza: 0.8, nota: '' },
    { texto: 'negativo', articuloId: 'ar-gua', nombre: 'Guantes', cantidad: -3, unidad: 'pares', confianza: 0.8, nota: '' },
    { texto: 'millón', articuloId: 'ar-gua', nombre: 'Guantes', cantidad: 100001, unidad: 'pares', confianza: 0.8, nota: '' },
    { texto: 'tope', articuloId: 'ar-gua', nombre: 'Guantes', cantidad: 100000, unidad: 'pares', confianza: 5, nota: '' }
  ]
};
{
  const { r, j } = await pedirPedido();
  const inv = j.lineas.find(l => l.nombre === 'Casco');
  const tope = j.lineas.find(l => l.texto === 'tope');
  t('/pedido descarta ids inventados (articuloId=null y confianza baja) y filtra cantidades fuera de 1..100000',
    r.status === 200 && j.lineas.length === 3
    && inv && inv.articuloId === null && inv.confianza <= 0.4 && inv.nota === 'ok'
    && tope && tope.cantidad === 100000 && tope.confianza === 1
    && j.lineas.every(l => l.cantidad > 0 && l.cantidad <= 100000),
    JSON.stringify(j && j.lineas));
}

respuesta = { lineas: Array.from({ length: 140 }, (_, i) => ({ texto: 'item ' + i, articuloId: 'ar-lap', nombre: 'Lapicero azul', cantidad: 1, unidad: 'unidades', confianza: 0.9, nota: '' })) };
{ const { r, j } = await pedirPedido(); t('/pedido limita la respuesta a 120 líneas máximo', r.status === 200 && j.lineas.length === 120, j && j.lineas && j.lineas.length); }

respuesta = null; modoGemini = 'cupo';
{ const { r, j } = await pedirPedido(); t('/pedido si Gemini se queda sin cupo: 502 «cupo» sin clave', r.status === 502 && j.error === 'cupo' && !JSON.stringify(j).includes('clave-de-prueba')); }

modoGemini = 'bien'; respuesta = RESP_PEDIDO_BIEN;
{
  const tk = token({ email: 'coordproyecto.sara@example.com', sub: 'uid-limite-pedido' });
  const estados = [];
  for (let k = 0; k < 9; k++) estados.push((await pedirPedido({ tok: tk })).r.status);
  t('/pedido respeta el límite de 8 por minuto por cuenta (la 9 da 429)',
    estados.slice(0, 8).every(x => x === 200) && estados[8] === 429, estados.join(','));
}

console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
