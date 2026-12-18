// automatizaciones/n8n/armar.mjs — Genera los 5 flujos JSON de n8n incrustando logica.js en los nodos Code.
// Uso: node automatizaciones/n8n/armar.mjs
// MARCA_N8N=real|demo fuerza la marca; CORREO_N8N=gmail|outlook fuerza el proveedor.
// SALIDA_N8N indica la carpeta para los JSON.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { obtenerMarca } from './marca.mjs';
import '../../retiros.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(DIR, '..', '..');

// El proyecto, la clave pública y la dirección salen de config.js de ESTA copia (demo o real), con o sin comillas en las llaves.
const CONFIG_TXT = fs.readFileSync(path.join(RAIZ, 'config.js'), 'utf8');
const leerAjuste = campo => new RegExp(`^\\s*window\\.${campo}[ \\t]*=[ \\t]*(["'])(.*?)\\1[ \\t]*;`, 'm').exec(CONFIG_TXT)?.[2];
const PROVEEDOR_CORREO = process.env.CORREO_N8N ?? leerAjuste('N8N_CORREO') ?? 'gmail';
if (!['gmail', 'outlook'].includes(PROVEEDOR_CORREO)) {
  throw new Error('CORREO_N8N o window.N8N_CORREO debe ser gmail u outlook.');
}
const REMITENTE = leerAjuste('N8N_REMITENTE')?.trim() || 'Control';
const { nombre: MARCA, prefijoArchivo, esReal } = obtenerMarca(CONFIG_TXT);
const CRED_ROBOT = `${MARCA} · Robot de Firebase`;
const CRED_CORREO = `${MARCA} · ${PROVEEDOR_CORREO === 'outlook' ? 'Microsoft Outlook' : 'Gmail'}`;
const CRED_SHEETS = `${MARCA} · Google Sheets`;
const CRED_DRIVE = `${MARCA} · Google Drive`;
const PRUEBA_REAL = 'En **Ajustes (pon tus datos aquí)** primero pon tu correo en `destinoPrueba`.';
const deConfig = campo => { const m = new RegExp(`["']?${campo}["']?\\s*:\\s*["']([^"']+)["']`).exec(CONFIG_TXT); return m ? m[1] : ''; };
const PROYECTO_CONFIG = deConfig('projectId');
if (esReal && !PROYECTO_CONFIG) throw new Error('No se encontró projectId en config.js.');
const PROYECTO_DEFECTO = PROYECTO_CONFIG || 'fir-app-control-d8494';
// La demo vive en GitHub Pages; cualquier otro proyecto, en su Firebase Hosting.
const URL_APP_DEFECTO = PROYECTO_DEFECTO === 'fir-app-control-d8494'
  ? 'https://jrivadeneiramejia1-source.github.io/demo-app-control/'
  : `https://${PROYECTO_DEFECTO}.web.app/`;

function leerApiKeyPublica() {
  const k = deConfig('apiKey');
  if (!k) throw new Error('No se encontró apiKey pública en config.js');
  return k;
}

function leerLogicaEmbebible() {
  const src = fs.readFileSync(path.join(DIR, 'logica.js'), 'utf8');
  const marca = '// --- fin-logica-n8n ---';
  const idx = src.indexOf(marca);
  if (idx < 0) throw new Error('Falta la marca "' + marca + '" en automatizaciones/n8n/logica.js');
  return globalThis.mapaRetiros.toString() + '\n' + src.slice(0, idx).trim();
}

const API_KEY_PUBLICA = leerApiKeyPublica();
const LOGICA_SRC = leerLogicaEmbebible();

function envolverCodigo(cuerpo) {
  return LOGICA_SRC + '\n\n/* ---------- paso del flujo ---------- */\n' + cuerpo.trim() + '\n';
}

/* ---------- constructores de nodos ---------- */

function nodoNota(id, name, position, width, height, content) {
  return {
    id,
    name,
    type: 'n8n-nodes-base.stickyNote',
    typeVersion: 1,
    position,
    parameters: { width, height, content }
  };
}

function nodoHorario(id, name, position, expresiones) {
  const lista = Array.isArray(expresiones) ? expresiones : [expresiones];
  return {
    id,
    name,
    type: 'n8n-nodes-base.scheduleTrigger',
    typeVersion: 1.2,
    position,
    parameters: {
      rule: {
        interval: lista.map(expression => ({ field: 'cronExpression', expression }))
      }
    }
  };
}

function nodoArranqueN8n(id, name, position) {
  return {
    id,
    name,
    type: 'n8n-nodes-base.n8nTrigger',
    typeVersion: 1,
    position,
    parameters: {
      events: ['init']
    }
  };
}

function nodoManual(id, name, position) {
  return {
    id,
    name,
    type: 'n8n-nodes-base.manualTrigger',
    typeVersion: 1,
    position,
    parameters: {}
  };
}

function nodoAjustes(position, { conSheetPlaceholder = false, conCarpetaHistorial = false, conTeams = false } = {}) {
  const campos = [
    { id: 'aj-url', name: 'urlApp', value: URL_APP_DEFECTO, type: 'string' },
    { id: 'aj-proy', name: 'proyecto', value: PROYECTO_DEFECTO, type: 'string' },
    { id: 'aj-key', name: 'apiKeyPublica', value: API_KEY_PUBLICA, type: 'string' },
    { id: 'aj-sheet', name: 'sheetId', value: conSheetPlaceholder && !esReal ? 'PEGA_AQUI_EL_ID_DEL_GOOGLE_SHEETS' : '', type: 'string' },
    { id: 'aj-dest', name: 'destinoPrueba', value: '', type: 'string' },
    { id: 'aj-rem', name: 'remitente', value: REMITENTE, type: 'string' }
  ];
  if (conCarpetaHistorial) {
    campos.push({ id: 'aj-carp', name: 'carpetaHistorialId', value: '', type: 'string' });
  }
  if (conTeams) {
    campos.push({ id: 'aj-teams', name: 'teamsWebhook', value: '', type: 'string' });
  }
  return {
    id: 'ajustes',
    name: 'Ajustes (pon tus datos aquí)',
    type: 'n8n-nodes-base.set',
    typeVersion: 3.4,
    position,
    parameters: {
      mode: 'manual',
      assignments: { assignments: campos },
      options: {}
    }
  };
}

function nodoEntrarRobot(position) {
  return {
    id: 'entrar-robot',
    name: 'Entrar como robot',
    type: 'n8n-nodes-base.httpRequest',
    typeVersion: 4.2,
    position,
    parameters: {
      method: 'POST',
      url: "=https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={{ $('Ajustes (pon tus datos aquí)').first().json.apiKeyPublica }}",
      authentication: 'genericCredentialType',
      genericAuthType: 'httpCustomAuth',
      options: { timeout: 15000 }
    },
    credentials: {
      httpCustomAuth: { name: CRED_ROBOT }
    },
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 5000
  };
}

function nodoCode(id, name, position, cuerpo, notes, { conError = true } = {}) {
  const n = {
    id,
    name,
    type: 'n8n-nodes-base.code',
    typeVersion: 2,
    position,
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: envolverCodigo(cuerpo)
    },
    notes
  };
  if (conError) n.onError = 'continueErrorOutput';
  return n;
}

function nodoCorreo(name, position) {
  const { type, typeVersion, parameters, credentials } = PROVEEDOR_CORREO === 'outlook' ? {
    type: 'n8n-nodes-base.microsoftOutlook',
    typeVersion: 2,
    parameters: {
      authentication: 'microsoftOutlookOAuth2Api',
      resource: 'message',
      operation: 'send',
      toRecipients: '={{ $json.para }}',
      subject: '={{ $json.asunto }}',
      bodyContent: '={{ $json.html }}',
      additionalFields: { bodyContentType: 'html' }
    },
    credentials: { microsoftOutlookOAuth2Api: { name: CRED_CORREO } }
  } : {
    type: 'n8n-nodes-base.gmail',
    typeVersion: 2.1,
    parameters: {
      resource: 'message',
      operation: 'send',
      sendTo: '={{ $json.para }}',
      subject: '={{ $json.asunto }}',
      emailType: 'html',
      message: '={{ $json.html }}',
      options: {
        appendAttribution: false,
        senderName: "={{ $json.remitente || 'Control' }}"
      }
    },
    credentials: {
      gmailOAuth2: { name: CRED_CORREO }
    }
  };
  return {
    id: PROVEEDOR_CORREO === 'outlook' ? 'enviar-outlook' : 'enviar-gmail',
    name,
    type,
    typeVersion,
    position,
    parameters,
    credentials,
    onError: 'continueErrorOutput',
    retryOnFail: true,
    maxTries: 2,
    waitBetweenTries: 3000
  };
}

function nodoHttpGoogle(id, name, position, { method = 'GET', url, credType, credName, jsonBody, timeout = 30000 }) {
  const parameters = {
    method,
    url,
    authentication: 'predefinedCredentialType',
    nodeCredentialType: credType,
    options: { timeout }
  };
  if (jsonBody !== undefined) {
    parameters.sendBody = true;
    parameters.contentType = 'json';
    parameters.specifyBody = 'json';
    parameters.jsonBody = jsonBody;
  }
  return {
    id,
    name,
    type: 'n8n-nodes-base.httpRequest',
    typeVersion: 4.2,
    position,
    parameters,
    credentials: {
      [credType]: { name: credName }
    },
    onError: 'continueErrorOutput',
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 5000
  };
}

function nodoIfBool(id, name, position, expr) {
  return {
    id,
    name,
    type: 'n8n-nodes-base.if',
    typeVersion: 2,
    position,
    parameters: {
      conditions: {
        options: {
          caseSensitive: true,
          leftValue: '',
          typeValidation: 'strict'
        },
        conditions: [
          {
            id: id + '-cond',
            leftValue: expr,
            rightValue: true,
            operator: {
              type: 'boolean',
              operation: 'true',
              singleValue: true
            }
          }
        ],
        combinator: 'and'
      },
      options: {}
    }
  };
}

function nodoRegistrarError(funcionNombre, position) {
  const cuerpo = `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const motivo = extraerMensajeError($input.all());
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);
await registrarEstadoFs(fsClient, '${funcionNombre}', 'error', motivo, { ultimoError: motivo }, ahora);
return [{ json: { ok: false, funcion: '${funcionNombre}', error: motivo } }];
`;
  return nodoCode(
    'registrar-error',
    'Registrar error en Firebase',
    position,
    cuerpo,
    'Why Code: arma el documento estado/automatizaciones respetando las 7 claves que exige firestore.rules y guarda el motivo del fallo en Firestore REST.',
    { conError: false }
  );
}

function conectar(mapa, origen, destino, salida = 0, entrada = 0) {
  if (!mapa[origen]) mapa[origen] = { main: [] };
  while (mapa[origen].main.length <= salida) mapa[origen].main.push([]);
  mapa[origen].main[salida].push({ node: destino, type: 'main', index: entrada });
}

function envolverFlujo(name, nodes, connections) {
  return {
    name,
    nodes,
    connections,
    settings: {
      executionOrder: 'v1',
      timezone: 'America/Bogota'
    },
    active: false
  };
}

function nodoMarcarFalla(position, mensaje) {
  return {
    id: 'marcar-falla', name: 'Marcar ejecución fallida', position,
    type: 'n8n-nodes-base.stopAndError', typeVersion: 1,
    parameters: { errorType: 'errorMessage', errorMessage: mensaje }
  };
}

/* ============================================================
   1. Correos de la app (cada 2 minutos)
   ============================================================ */

function construirFlujoCorreos() {
  const nota = nodoNota(
    'nota-correos',
    'Cómo configurar este flujo',
    [120, 40],
    600,
    210,
    `## ${MARCA} · Correos de la app (cada 2 minutos)\n`
    + (esReal
      ? `1. ${PRUEBA_REAL} Revisa también \`urlApp\`.\n`
      : '1. En **Ajustes (pon tus datos aquí)** revisa `urlApp` y, en la demo, pon tu correo en `destinoPrueba` para desviar todo a tu buzón.\n')
    + `2. Conecta las credenciales **«${CRED_ROBOT}»** (Custom Auth) y **«${CRED_CORREO}»** (OAuth2).\n`
    + '3. Toca **Test workflow** para probar ahora; luego activa el flujo.\n'
    + 'Si el PC estuvo apagado, al primer turno de 2 minutos salen los correos pendientes.'
  );

  const trigCron = nodoHorario('trig-correos', 'Cada 2 minutos (Colombia)', [140, 340], '*/2 * * * *');
  const trigMan = nodoManual('trig-manual', 'Probar manualmente', [140, 520]);
  const ajustes = nodoAjustes([380, 420], { conTeams: true });
  const entrar = nodoEntrarRobot([620, 420]);

  const preparar = nodoCode(
    'preparar-correos',
    'Leer cola y preparar correos',
    [860, 420],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);

const perfiles = await cargarPerfilesFs(fsClient);
const todos = await fsClient.listarColeccion('correos');
const operaciones = await leerOperacionesCorreos(fsClient, todos);
const { lote: candidatos } = seleccionarLoteCorreos(todos);
const lote = prepararLoteCorreos(cfg, perfiles, todos, ahora, operaciones);

let ultimoErrorInvalidos = '';
for (const inv of lote.sinEnvio.concat(lote.invalidos)) {
  await fsClient.guardarDoc('correos/' + encodeURIComponent(inv.correoId), inv.patch.datos, inv.patch.campos);
  const docLocal = todos.find(c => c.id === inv.correoId);
  if (docLocal) docLocal.estado = inv.patch.datos.estado;
  ultimoErrorInvalidos = inv.error;
}

if (!lote.paraEnviar.length) {
  const conteos = resumirConteosCorreos(todos, lote.hoy);
  const detalle = detalleCorridaCorreos(0, conteos.correosPendientes, lote.invalidos.length);
  await registrarEstadoFs(
    fsClient,
    'enviarCorreos',
    lote.invalidos.length ? 'error' : 'ok',
    detalle,
    Object.assign({}, conteos, { ultimoError: ultimoErrorInvalidos }),
    ahora
  );
  return [];
}

const avisosTeams = new Map();
if (String(rawAj.teamsWebhook || '').trim()) {
  for (const c of candidatos) {
    if (!['compra-por-autorizar', 'compra-por-gerente'].includes(c.tipo)) continue;
    const compra = operaciones.get(c.id)?.doc;
    if (!compra) continue;
    avisosTeams.set(c.id, {
      compra: recorta(compra.que || compra.id, 120),
      valor: cop(compra.valorAprox),
      solicitante: recorta(compra.pide || perfiles.todos[compra.pideCorreo]?.nombre || 'Sin nombre registrado', 120),
      enlace: normalizarUrl(cfg.urlApp, c.enlace)
    });
  }
}
return lote.paraEnviar.map(item => ({
  json: {
    ...item,
    invalidosCount: lote.invalidos.length,
    ultimoErrorInvalidos,
    avisoTeams: avisosTeams.get(item.correoId) || null
  }
}));
`,
    'Why Code: lee usuarios, seguridad y cola por REST. Consulta la operación de cada correo del lote para revisar sus datos antes de armar el HTML.'
  );

  const correo = nodoCorreo('Enviar correo', [1120, 420]);

  const marcarOk = nodoCode(
    'marcar-enviado',
    'Marcar enviado en Firebase',
    [1380, 320],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const ahoraIso = ahora.toISOString();
const hoy = fechaCol(ahora);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);

const preparados = $('Leer cola y preparar correos').all();
const entrantes = $input.all();
const idxDe = (it, fb) => {
  const p = it && it.pairedItem;
  if (typeof p === 'number') return p;
  if (Array.isArray(p) && p[0] && typeof p[0].item === 'number') return p[0].item;
  if (p && typeof p.item === 'number') return p.item;
  return fb;
};

const recibidos = new Map();
const comprasTeams = new Map();
let enviados = 0;
let invalidosCount = 0;
let ultimoErrorInvalidos = '';
let corridaIso = ahoraIso;

for (let i = 0; i < entrantes.length; i++) {
  const it = entrantes[i];
  const orig = (it && it.json && it.json.correoId)
    ? it.json
    : (preparados[idxDe(it, i)] && preparados[idxDe(it, i)].json);
  if (!orig || !orig.correoId) continue;
  invalidosCount = num(orig.invalidosCount);
  ultimoErrorInvalidos = orig.ultimoErrorInvalidos || ultimoErrorInvalidos;
  corridaIso = orig.ahoraIso || corridaIso;
  const lista = recibidos.get(orig.correoId) || [...(orig.anteriores || [])];
  if (orig.destino) lista.push(orig.destino);
  recibidos.set(orig.correoId, lista);
  const completo = (orig.pendientes || []).every(d => lista.includes(d));
  const p = completo ? patchCorreoEnviado(orig.intentos, ahoraIso) : { datos: {}, campos: [] };
  p.datos.destinosEnviados = unicos(lista);
  p.campos.push('destinosEnviados');
  await fsClient.guardarDoc('correos/' + encodeURIComponent(orig.correoId), p.datos, p.campos);
  if (completo && orig.avisoTeams) comprasTeams.set(orig.correoId, orig.avisoTeams);
  enviados++;
}

const todos = await fsClient.listarColeccion('correos');
const conteos = resumirConteosCorreos(todos, hoy);
const estPrev = await fsClient.leerDoc('estado/automatizaciones');
const mismaCorridaConErr = estPrev && estPrev.corridas && estPrev.corridas.enviarCorreos
  && estPrev.corridas.enviarCorreos.en === corridaIso
  && estPrev.corridas.enviarCorreos.estado === 'error';
const estadoRun = (mismaCorridaConErr || invalidosCount > 0) ? 'error' : 'ok';
const ultimoErr = mismaCorridaConErr ? (estPrev.ultimoError || ultimoErrorInvalidos) : ultimoErrorInvalidos;
const detalle = detalleCorridaCorreos(enviados, conteos.correosPendientes, invalidosCount);
await registrarEstadoFs(fsClient, 'enviarCorreos', estadoRun, detalle, Object.assign({}, conteos, { ultimoError: ultimoErr }), corridaIso);

return [{ json: {
  ok: true, enviados, pendientes: conteos.correosPendientes, errores: conteos.correosError,
  comprasTeams: [...comprasTeams.values()]
} }];
`,
    'Why Code: empareja cada respuesta del proveedor con su documento original en correos, aplica updateMask.fieldPaths exigido por firestore.rules y recalcula el resumen en estado/automatizaciones.'
  );

  const marcarFallo = nodoCode(
    'marcar-fallo',
    'Marcar fallo de correo en Firebase',
    [1380, 560],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const ahoraIso = ahora.toISOString();
const hoy = fechaCol(ahora);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);

const preparados = $('Leer cola y preparar correos').all();
const entrantes = $input.all();
const idxDe = (it, fb) => {
  const p = it && it.pairedItem;
  if (typeof p === 'number') return p;
  if (Array.isArray(p) && p[0] && typeof p[0].item === 'number') return p[0].item;
  if (p && typeof p.item === 'number') return p.item;
  return fb;
};

let fallos = 0;
let ultimoMotivo = '';
let corridaIso = ahoraIso;

for (let i = 0; i < entrantes.length; i++) {
  const it = entrantes[i];
  const orig = (it && it.json && it.json.correoId)
    ? it.json
    : (preparados[idxDe(it, i)] && preparados[idxDe(it, i)].json);
  const motivo = extraerMensajeError([it]);
  ultimoMotivo = motivo;
  if (!orig || !orig.correoId) continue;
  corridaIso = orig.ahoraIso || corridaIso;
  const p = patchCorreoFallo(orig.intentos, motivo, ahoraIso);
  await fsClient.guardarDoc('correos/' + encodeURIComponent(orig.correoId), p.datos, p.campos);
  fallos++;
}

const todos = await fsClient.listarColeccion('correos');
const conteos = resumirConteosCorreos(todos, hoy);
const detalle = detalleCorridaCorreos(0, conteos.correosPendientes, fallos);
await registrarEstadoFs(fsClient, 'enviarCorreos', 'error', detalle, Object.assign({}, conteos, { ultimoError: ultimoMotivo }), corridaIso);

return [{ json: { ok: false, fallos, ultimoError: ultimoMotivo } }];
`,
    'Why Code: incrementa intentos de cada correo fallido (reintenta hasta 3 veces antes de marcar error), guarda con updateMask.fieldPaths y deja el motivo en estado/automatizaciones.',
    { conError: false }
  );

  const regError = nodoRegistrarError('enviarCorreos', [1120, 680]);

  const prepararTeams = {
    id: 'preparar-teams',
    name: 'Preparar avisos para Teams',
    type: 'n8n-nodes-base.code',
    typeVersion: 2,
    position: [1640, 240],
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `const compras = $input.first().json.comprasTeams;
return compras.map(aviso => ({
  json: {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      contentUrl: null,
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard',
        version: '1.2',
        body: [{
          type: 'FactSet',
          facts: [
            { title: 'Compra', value: aviso.compra },
            { title: 'Valor', value: aviso.valor },
            { title: 'Solicitó', value: aviso.solicitante }
          ]
        }],
        actions: [{ type: 'Action.OpenUrl', title: 'Revisar en la app', url: aviso.enlace }]
      }
    }]
  }
}));`
    },
    notes: 'Why Code: genera una tarjeta por compra con el enlace de revisión y omite el envío si la lista está vacía.'
  };
  const enviarTeams = {
    id: 'enviar-teams',
    name: 'Avisar a Teams',
    type: 'n8n-nodes-base.httpRequest',
    typeVersion: 4.2,
    position: [1900, 240],
    parameters: {
      method: 'POST',
      url: "={{ $('Ajustes (pon tus datos aquí)').first().json.teamsWebhook.trim() }}",
      authentication: 'none',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: '={{ $json }}',
      options: { timeout: 10000 }
    },
    onError: 'continueErrorOutput'
  };
  const errorTeams = {
    id: 'error-teams',
    name: 'Registrar fallo de Teams',
    type: 'n8n-nodes-base.code',
    typeVersion: 2,
    position: [2160, 320],
    parameters: {
      mode: 'runOnceForAllItems',
      jsCode: `return [{ json: { error: 'No se pudo avisar a Teams', fallos: $input.all().length } }];`
    },
    notes: 'Why Code: registra el número de fallos en la ejecución sin copiar la URL del webhook a Firebase.'
  };

  const connections = {};
  conectar(connections, trigCron.name, ajustes.name);
  conectar(connections, trigMan.name, ajustes.name);
  conectar(connections, ajustes.name, entrar.name);
  conectar(connections, entrar.name, preparar.name);
  conectar(connections, preparar.name, correo.name, 0, 0);
  conectar(connections, preparar.name, regError.name, 1, 0);
  conectar(connections, correo.name, marcarOk.name, 0, 0);
  conectar(connections, correo.name, marcarFallo.name, 1, 0);
  conectar(connections, marcarOk.name, regError.name, 1, 0);
  conectar(connections, marcarOk.name, prepararTeams.name);
  conectar(connections, prepararTeams.name, enviarTeams.name);
  conectar(connections, enviarTeams.name, errorTeams.name, 1, 0);

  return envolverFlujo(
    `${MARCA} · Correos de la app`,
    [nota, trigCron, trigMan, ajustes, entrar, preparar, correo, marcarOk, marcarFallo, regError,
      prepararTeams, enviarTeams, errorTeams],
    connections
  );
}

/* ============================================================
   2. Recordatorios diarios (7:00 a. m. lunes a sábado)
   ============================================================ */

function construirFlujoRecordatorios() {
  const nota = nodoNota(
    'nota-recordatorios',
    'Cómo configurar este flujo',
    [120, 40],
    620,
    220,
    `## ${MARCA} · Recordatorios diarios (7:00 a. m. lunes a sábado)\n`
    + (esReal ? `1. ${PRUEBA_REAL}\n` : '1. Revisa **Ajustes (pon tus datos aquí)** (en la demo pon tu correo en `destinoPrueba`).\n')
    + `2. Conecta **«${CRED_ROBOT}»** y **«${CRED_CORREO}»**.\n`
    + '3. Si el PC estuvo apagado a las 7:00 a. m., al arrancar n8n (o en el repaso horario) revisa `estado/automatizaciones` y corre una sola vez sin repetirse. En domingo nunca envía.'
  );

  const trigCron = nodoHorario('trig-recordatorios', '7:00 a. m. lunes a sábado (Colombia)', [140, 300], ['0 7 * * 1-6', '15 7-23 * * 1-6']);
  const trigInit = nodoArranqueN8n('trig-arranque', 'Al arrancar n8n', [140, 460]);
  const trigMan = nodoManual('trig-manual', 'Probar manualmente', [140, 620]);
  const ajustes = nodoAjustes([380, 460]);
  const entrar = nodoEntrarRobot([620, 460]);

  const preparar = nodoCode(
    'preparar-recordatorios',
    'Preparar recordatorios diarios',
    [860, 460],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);

let esManual = Boolean(rawAj._manualPrueba);
if (!esManual) {
  try { esManual = $('Probar manualmente').all().length > 0; } catch (e) {}
}

const estadoActual = await fsClient.leerDoc('estado/automatizaciones');
const decision = debeCorrerProgramado('recordatoriosDiarios', estadoActual, ahora, {
  horaMin: 7,
  diasPermitidos: [1, 2, 3, 4, 5, 6],
  esManual
});
if (!decision.correr) return [];

const perfiles = await cargarPerfilesFs(fsClient);
const [proyectos, compras, solicitudes, articulos] = await Promise.all([
  fsClient.listarColeccion('proyectos'),
  fsClient.listarColeccion('compras'),
  fsClient.listarColeccion('solicitudes'),
  fsClient.listarColeccion('articulos')
]);

const res = construirCorreosRecordatorios(cfg, perfiles, { proyectos, compras, solicitudes, articulos }, ahora);
if (res.omitido) return [];

if (!res.correos.length) {
  await registrarEstadoFs(fsClient, 'recordatoriosDiarios', 'ok', '0 correos de recordatorio enviados', {}, ahora);
  return [];
}

return res.correos.map(c => ({ json: c }));
`,
    'Why Code: verifica si ya corrió hoy en estado/automatizaciones (recuperación si el PC estuvo apagado), cruza 4 colecciones de Firestore y agrupa un solo correo sin duplicados por persona.'
  );

  const correo = nodoCorreo('Enviar recordatorio', [1120, 460]);

  const regOk = nodoCode(
    'registrar-estado',
    'Registrar estado de recordatorios',
    [1380, 360],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);
const enviados = $input.all().length;
const detalle = enviados === 1 ? '1 correo de recordatorio enviado' : enviados + ' correos de recordatorio enviados';
await registrarEstadoFs(fsClient, 'recordatoriosDiarios', 'ok', detalle, {}, ahora);
return [{ json: { ok: true, enviados, detalle } }];
`,
    'Why Code: deja la marca del día y el conteo en estado/automatizaciones para la tarjeta de Inicio y para evitar repeticiones al reiniciar el PC.'
  );

  const regError = nodoRegistrarError('recordatoriosDiarios', [1380, 620]);

  const connections = {};
  conectar(connections, trigCron.name, ajustes.name);
  conectar(connections, trigInit.name, ajustes.name);
  conectar(connections, trigMan.name, ajustes.name);
  conectar(connections, ajustes.name, entrar.name);
  conectar(connections, entrar.name, preparar.name);
  conectar(connections, preparar.name, correo.name, 0, 0);
  conectar(connections, preparar.name, regError.name, 1, 0);
  conectar(connections, correo.name, regOk.name, 0, 0);
  conectar(connections, correo.name, regError.name, 1, 0);
  conectar(connections, regOk.name, regError.name, 1, 0);

  return envolverFlujo(
    `${MARCA} · Recordatorios diarios`,
    [nota, trigCron, trigInit, trigMan, ajustes, entrar, preparar, correo, regOk, regError],
    connections
  );
}

/* ============================================================
   3. Resumen semanal (martes 3:00 p. m.)
   ============================================================ */

function construirFlujoResumenSemanal() {
  const nota = nodoNota(
    'nota-resumen',
    'Cómo configurar este flujo',
    [120, 40],
    620,
    220,
    `## ${MARCA} · Resumen semanal (martes 3:00 p. m., miércoles–martes)\n`
    + (esReal ? `1. ${PRUEBA_REAL}\n` : '1. Revisa **Ajustes (pon tus datos aquí)** (en la demo pon tu correo en `destinoPrueba`).\n')
    + `2. Conecta **«${CRED_ROBOT}»** y **«${CRED_CORREO}»**.\n`
    + '3. Envía el general a Jefe y Gerentes, y a cada coordinador de proyecto **solo sus proyectos**. Si el PC estuvo apagado el martes a las 3:00 p. m., corre una sola vez al prenderse ese día.'
  );

  const trigCron = nodoHorario('trig-semanal', 'Martes 3:00 p. m. (Colombia)', [140, 300], ['0 15 * * 2', '15 15-23 * * 2']);
  const trigInit = nodoArranqueN8n('trig-arranque', 'Al arrancar n8n', [140, 460]);
  const trigMan = nodoManual('trig-manual', 'Probar manualmente', [140, 620]);
  const ajustes = nodoAjustes([380, 460]);
  const entrar = nodoEntrarRobot([620, 460]);

  const preparar = nodoCode(
    'preparar-resumen',
    'Preparar resumen semanal',
    [860, 460],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);

let esManual = Boolean(rawAj._manualPrueba);
if (!esManual) {
  try { esManual = $('Probar manualmente').all().length > 0; } catch (e) {}
}

const estadoActual = await fsClient.leerDoc('estado/automatizaciones');
const decision = debeCorrerProgramado('resumenSemanal', estadoActual, ahora, {
  horaMin: 15,
  diasPermitidos: [2],
  esManual
});
if (!decision.correr) return [];

const perfiles = await cargarPerfilesFs(fsClient);
const [proyectos, compras, solicitudes, movimientos, articulos] = await Promise.all([
  fsClient.listarColeccion('proyectos'),
  fsClient.listarColeccion('compras'),
  fsClient.listarColeccion('solicitudes'),
  fsClient.listarColeccion('movimientos'),
  fsClient.listarColeccion('articulos')
]);

const res = construirCorreosResumenSemanal(cfg, perfiles, { proyectos, compras, solicitudes, movimientos, articulos }, ahora);
if (!res.correos.length) {
  const detalle = '0 resúmenes enviados (' + res.desde + ' a ' + res.hasta + ')' + detalleDestinatariosOmitidos(res.omitidos);
  await registrarEstadoFs(fsClient, 'resumenSemanal', 'ok', detalle, {}, ahora);
  return [];
}

return res.correos.map(c => ({ json: { ...c, omitidos: res.omitidos } }));
`,
    'Why Code: calcula la semana miércoles–martes en hora de Colombia, cruza 5 colecciones de Firestore para calcular el balance de cada proyecto y arma correos separados para Dirección y cada coordinador.'
  );

  const correo = nodoCorreo('Enviar resumen', [1120, 460]);

  const regOk = nodoCode(
    'registrar-estado',
    'Registrar estado del resumen',
    [1380, 360],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);
const preparados = $('Preparar resumen semanal').all();
const primero = preparados[0] && preparados[0].json ? preparados[0].json : {};
const sem = semanaReunion(fechaCol(ahora));
const desde = primero.desde || sem.desde;
const hasta = primero.hasta || sem.hasta;
const enviados = $input.all().length;
const omitidos = primero.omitidos || [];
const detalle = (enviados === 1 ? '1 resumen enviado' : enviados + ' resúmenes enviados') + ' (' + desde + ' a ' + hasta + ')' + detalleDestinatariosOmitidos(omitidos);
await registrarEstadoFs(fsClient, 'resumenSemanal', 'ok', detalle, {}, ahora);
return [{ json: { ok: true, enviados, desde, hasta, detalle, omitidos } }];
`,
    'Why Code: registra en estado/automatizaciones la semana enviada y marca el día para no repetir si el PC se reinicia el mismo martes.'
  );

  const regError = nodoRegistrarError('resumenSemanal', [1380, 620]);

  const connections = {};
  conectar(connections, trigCron.name, ajustes.name);
  conectar(connections, trigInit.name, ajustes.name);
  conectar(connections, trigMan.name, ajustes.name);
  conectar(connections, ajustes.name, entrar.name);
  conectar(connections, entrar.name, preparar.name);
  conectar(connections, preparar.name, correo.name, 0, 0);
  conectar(connections, preparar.name, regError.name, 1, 0);
  conectar(connections, correo.name, regOk.name, 0, 0);
  conectar(connections, correo.name, regError.name, 1, 0);
  conectar(connections, regOk.name, regError.name, 1, 0);

  return envolverFlujo(
    `${MARCA} · Resumen semanal`,
    [nota, trigCron, trigInit, trigMan, ajustes, entrar, preparar, correo, regOk, regError],
    connections
  );
}

/* ============================================================
   4. Alerta de presupuesto (8:00 a. m. diario)
   ============================================================ */

function construirFlujoAlertaPresupuesto() {
  const nota = nodoNota(
    'nota-alerta',
    'Cómo configurar este flujo',
    [120, 40],
    620,
    220,
    `## ${MARCA} · Alerta de presupuesto (8:00 a. m. diario)\n`
    + (esReal ? `1. ${PRUEBA_REAL}\n` : '1. Revisa **Ajustes (pon tus datos aquí)** (en la demo pon tu correo en `destinoPrueba`).\n')
    + `2. Conecta **«${CRED_ROBOT}»** y **«${CRED_CORREO}»**.\n`
    + '3. Avisa una sola vez al cruzar **80 %** o **100 %** (guarda la marca en la colección `alertas`) al coordinador, la Jefe y el Gerente general. Si el PC estuvo apagado a las 8:00 a. m., corre al prenderse.'
  );

  const trigCron = nodoHorario('trig-alerta', '8:00 a. m. diario (Colombia)', [140, 300], ['0 8 * * *', '15 8-23 * * *']);
  const trigInit = nodoArranqueN8n('trig-arranque', 'Al arrancar n8n', [140, 460]);
  const trigMan = nodoManual('trig-manual', 'Probar manualmente', [140, 620]);
  const ajustes = nodoAjustes([380, 460]);
  const entrar = nodoEntrarRobot([620, 460]);

  const preparar = nodoCode(
    'evaluar-alertas',
    'Evaluar alertas de presupuesto',
    [860, 460],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);

let esManual = Boolean(rawAj._manualPrueba);
if (!esManual) {
  try { esManual = $('Probar manualmente').all().length > 0; } catch (e) {}
}

const estadoActual = await fsClient.leerDoc('estado/automatizaciones');
const decision = debeCorrerProgramado('alertaPresupuesto', estadoActual, ahora, {
  horaMin: 8,
  diasPermitidos: [0, 1, 2, 3, 4, 5, 6],
  esManual
});
if (!decision.correr) return [];

const perfiles = await cargarPerfilesFs(fsClient);
const [proyectos, compras, movimientos, alertas] = await Promise.all([
  fsClient.listarColeccion('proyectos'),
  fsClient.listarColeccion('compras'),
  fsClient.listarColeccion('movimientos'),
  fsClient.listarColeccion('alertas')
]);

const res = construirAlertasPresupuesto(cfg, perfiles, { proyectos, compras, movimientos, alertas }, ahora);
if (!res.correos.length) {
  await registrarEstadoFs(fsClient, 'alertaPresupuesto', 'ok', '0 alertas de presupuesto enviadas' + detalleDestinatariosOmitidos(res.omitidos), {}, ahora);
  return [];
}

return res.correos.map(c => ({ json: { ...c, omitidos: res.omitidos } }));
`,
    'Why Code: cruza proyectos, compras, movimientos y la colección alertas en Firestore para calcular el porcentaje gastado sin repetir alertas ya enviadas.'
  );

  const correo = nodoCorreo('Enviar alerta', [1120, 460]);

  const guardar = nodoCode(
    'guardar-alertas',
    'Guardar alertas y estado',
    [1380, 360],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);

const preparados = $('Evaluar alertas de presupuesto').all();
const entrantes = $input.all();
const idxDe = (it, fb) => {
  const p = it && it.pairedItem;
  if (typeof p === 'number') return p;
  if (Array.isArray(p) && p[0] && typeof p[0].item === 'number') return p[0].item;
  if (p && typeof p.item === 'number') return p.item;
  return fb;
};

const guardadas = {};
let disparadas = 0;

for (let i = 0; i < entrantes.length; i++) {
  const it = entrantes[i];
  const orig = (it && it.json && it.json.alertaId)
    ? it.json
    : (preparados[idxDe(it, i)] && preparados[idxDe(it, i)].json);
  if (!orig || !orig.alertaId || guardadas[orig.alertaId]) continue;
  await fsClient.guardarDoc('alertas/' + encodeURIComponent(orig.alertaId), orig.registro);
  guardadas[orig.alertaId] = true;
  if (orig.guardarTambien80 && orig.id80 && orig.registro80 && !guardadas[orig.id80]) {
    await fsClient.guardarDoc('alertas/' + encodeURIComponent(orig.id80), orig.registro80);
    guardadas[orig.id80] = true;
  }
  disparadas++;
}

const omitidos = preparados[0]?.json.omitidos || [];
const detalle = (disparadas === 1 ? '1 alerta de presupuesto enviada' : disparadas + ' alertas de presupuesto enviadas') + detalleDestinatariosOmitidos(omitidos);
await registrarEstadoFs(fsClient, 'alertaPresupuesto', 'ok', detalle, {}, ahora);
return [{ json: { ok: true, disparadas, detalle, omitidos } }];
`,
    'Why Code: guarda los documentos alertas/presupuesto_<cod>_<umbral> (y el de 80 % si saltó directo a 100 %) solo después de enviar el correo y actualiza estado/automatizaciones.'
  );

  const regError = nodoRegistrarError('alertaPresupuesto', [1380, 620]);

  const connections = {};
  conectar(connections, trigCron.name, ajustes.name);
  conectar(connections, trigInit.name, ajustes.name);
  conectar(connections, trigMan.name, ajustes.name);
  conectar(connections, ajustes.name, entrar.name);
  conectar(connections, entrar.name, preparar.name);
  conectar(connections, preparar.name, correo.name, 0, 0);
  conectar(connections, preparar.name, regError.name, 1, 0);
  conectar(connections, correo.name, guardar.name, 0, 0);
  conectar(connections, correo.name, regError.name, 1, 0);
  conectar(connections, guardar.name, regError.name, 1, 0);

  return envolverFlujo(
    `${MARCA} · Alerta de presupuesto`,
    [nota, trigCron, trigInit, trigMan, ajustes, entrar, preparar, correo, guardar, regError],
    connections
  );
}

/* ============================================================
   5. Copia a Google Sheets (cada hora + historial diario)
   ============================================================ */

function construirFlujoCopiarSheets() {
  const nota = nodoNota(
    'nota-sheets',
    'Cómo configurar este flujo',
    [120, 40],
    680,
    220,
    `## ${MARCA} · Copia a Google Sheets (cada hora + historial diario)\n`
    + (esReal ? `${PRUEBA_REAL}\n\n` : '')
    + '1. En **Ajustes (pon tus datos aquí)** pega el `sheetId` de tu Google Sheets (opcional: `carpetaHistorialId` de Drive; si lo dejas vacío crea sola «Control - Historial»).\n'
    + `2. Conecta las credenciales **«${CRED_ROBOT}»**, **«${CRED_SHEETS}»** y **«${CRED_DRIVE}»**.\n`
    + '3. Copia 11 pestañas sin cédulas, firmas, fotos ni tokens, agrega fila a **Registro** y guarda una copia diaria **«Historial AAAA-MM-DD»** conservando las últimas 30.'
  );

  const trigCron = nodoHorario('trig-sheets', 'Cada hora (Colombia)', [140, 340], '0 * * * *');
  const trigMan = nodoManual('trig-manual', 'Probar manualmente', [140, 520]);
  const ajustes = nodoAjustes([380, 420], { conSheetPlaceholder: true, conCarpetaHistorial: true });
  const entrar = nodoEntrarRobot([620, 420]);

  const leerFb = nodoCode(
    'leer-fb-tablas',
    'Leer Firebase y armar tablas',
    [860, 420],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
if (!cfg.sheetId) {
  throw new Error('Falta poner el sheetId en el nodo «Ajustes (pon tus datos aquí)».');
}
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);

const [

  proyectos, articulos, movimientos, solicitudes, compras,
  equipos, hojas, vehiculos, novedades, tanqueos, reuniones
] = await Promise.all([
  fsClient.listarColeccion('proyectos'),
  fsClient.listarColeccion('articulos'),
  fsClient.listarColeccion('movimientos'),
  fsClient.listarColeccion('solicitudes'),
  fsClient.listarColeccion('compras'),
  fsClient.listarColeccion('equipos'),
  fsClient.listarColeccion('hojas'),
  fsClient.listarColeccion('vehiculos'),
  fsClient.listarColeccion('novedades'),
  fsClient.listarColeccion('tanqueos'),
  fsClient.listarColeccion('reuniones')
]);

const tablas = construirTablasSheets({
  aliasRetiros: await fsClient.listarColeccion('aliasRetiros'),
  proyectos, articulos, movimientos, solicitudes, compras,
  equipos, hojas, vehiculos, novedades, tanqueos, reuniones
}, ahora);

return [{ json: tablas }];
`,
    'Why Code: lee 11 colecciones de Firestore REST en paralelo, desdobla pedidos y compras por línea, formatea fechas en hora de Colombia y elimina cédulas, firmas y fotos base64.'
  );

  const leerPestanas = nodoHttpGoogle('leer-pestanas', 'Leer pestañas del libro', [1100, 420], {
    method: 'GET',
    url: "=https://sheets.googleapis.com/v4/spreadsheets/{{ $('Ajustes (pon tus datos aquí)').first().json.sheetId }}?fields=properties.title,sheets.properties.title",
    credType: 'googleSheetsOAuth2Api',
    credName: CRED_SHEETS
  });

  const prepSheets = nodoCode(
    'preparar-sheets',
    'Preparar pestañas y valores',
    [1340, 420],
    `
const tablas = $('Leer Firebase y armar tablas').first().json;
const meta = $input.first().json || {};
const titulos = (Array.isArray(meta.sheets) ? meta.sheets : [])
  .map(s => s && s.properties && s.properties.title)
  .filter(Boolean);
const prep = prepararPeticionesSheets(tablas, titulos);
return [{ json: prep }];
`,
    'Why Code: detecta qué pestañas faltan en el Google Sheets y arma en una sola estructura los cuerpos de addSheet, values:batchClear y values:batchUpdate para las 11 pestañas.'
  );

  const ifFaltan = nodoIfBool('if-faltan-pestanas', '¿Faltan pestañas?', [1580, 420], '={{ $json.hayFaltantes }}');

  const crearPestanas = nodoHttpGoogle('crear-pestanas', 'Crear pestañas faltantes', [1820, 320], {
    method: 'POST',
    url: "=https://sheets.googleapis.com/v4/spreadsheets/{{ $('Ajustes (pon tus datos aquí)').first().json.sheetId }}:batchUpdate",
    credType: 'googleSheetsOAuth2Api',
    credName: CRED_SHEETS,
    jsonBody: "={{ $('Preparar pestañas y valores').first().json.batchUpdateBody }}"
  });

  const limpiarPestanas = nodoHttpGoogle('limpiar-pestanas', 'Limpiar 11 pestañas', [2060, 420], {
    method: 'POST',
    url: "=https://sheets.googleapis.com/v4/spreadsheets/{{ $('Ajustes (pon tus datos aquí)').first().json.sheetId }}/values:batchClear",
    credType: 'googleSheetsOAuth2Api',
    credName: CRED_SHEETS,
    jsonBody: "={{ $('Preparar pestañas y valores').first().json.batchClearBody }}"
  });

  const escribirPestanas = nodoHttpGoogle('escribir-pestanas', 'Escribir 11 pestañas', [2300, 420], {
    method: 'POST',
    url: "=https://sheets.googleapis.com/v4/spreadsheets/{{ $('Ajustes (pon tus datos aquí)').first().json.sheetId }}/values:batchUpdate",
    credType: 'googleSheetsOAuth2Api',
    credName: CRED_SHEETS,
    jsonBody: "={{ $('Preparar pestañas y valores').first().json.batchUpdateValuesBody }}"
  });

  const buscarCarpeta = nodoHttpGoogle('buscar-carpeta', 'Buscar carpeta de historial', [2540, 420], {
    method: 'GET',
    url: "=https://www.googleapis.com/drive/v3/files?q={{ encodeURIComponent(\"name = 'Control - Historial' and mimeType = 'application/vnd.google-apps.folder' and trashed = false\") }}&fields=files(id,name)&pageSize=5",
    credType: 'googleDriveOAuth2Api',
    credName: CRED_DRIVE
  });

  const resolverCarpeta = nodoCode(
    'resolver-carpeta',
    'Resolver carpeta de historial',
    [2780, 420],
    `
const cfg = normalizarConfig($('Ajustes (pon tus datos aquí)').first().json);
const resp = $input.first().json || {};
const files = Array.isArray(resp.files) ? resp.files : [];
const carpetaId = cfg.carpetaHistorialId || (files[0] && files[0].id) || '';
return [{
  json: {
    carpetaId,
    necesitaCrear: !carpetaId,
    cuerpoCrear: {
      name: CARPETA_HISTORIAL_NOMBRE,
      mimeType: 'application/vnd.google-apps.folder'
    }
  }
}];
`,
    'Why Code: usa carpetaHistorialId si se configuró en Ajustes, o la carpeta encontrada en Drive, o prepara la creación de «Control - Historial» si aún no existe.'
  );

  const ifCrearCarp = nodoIfBool('if-crear-carpeta', '¿Crear carpeta historial?', [3020, 420], '={{ $json.necesitaCrear }}');

  const crearCarpeta = nodoHttpGoogle('crear-carpeta', 'Crear carpeta de historial', [3260, 320], {
    method: 'POST',
    url: 'https://www.googleapis.com/drive/v3/files?fields=id,name',
    credType: 'googleDriveOAuth2Api',
    credName: CRED_DRIVE,
    jsonBody: "={{ $('Resolver carpeta de historial').first().json.cuerpoCrear }}"
  });

  const listarHist = nodoHttpGoogle('listar-historial', 'Listar historiales en Drive', [3500, 420], {
    method: 'GET',
    url: "=https://www.googleapis.com/drive/v3/files?q={{ encodeURIComponent(\"'\" + ($json.carpetaId || $json.id) + \"' in parents and trashed = false\") }}&fields=files(id,name)&pageSize=200",
    credType: 'googleDriveOAuth2Api',
    credName: CRED_DRIVE
  });

  const evalHist = nodoCode(
    'evaluar-historial',
    'Evaluar historial diario',
    [3740, 420],
    `
const tablas = $('Leer Firebase y armar tablas').first().json;
let carpetaId = String($('Resolver carpeta de historial').first().json.carpetaId || '').trim();
if (!carpetaId) {
  try { carpetaId = String($('Crear carpeta de historial').first().json.id || '').trim(); } catch (e) {}
}
const resp = $input.first().json || {};
const archivos = Array.isArray(resp.files) ? resp.files : [];
const plan = planificarHistorialDrive(archivos, tablas.hoy, carpetaId, MAX_HISTORIAL_DRIVE);
return [{ json: plan }];
`,
    'Why Code: comprueba si ya existe «Historial AAAA-MM-DD» hoy en Drive y calcula qué copias sobran al pasar de 30 días ordenadas por fecha.'
  );

  const ifCrearCopia = nodoIfBool('if-crear-copia', '¿Crear copia de hoy?', [3980, 420], '={{ $json.crearCopia }}');

  const copiarArchivo = nodoHttpGoogle('copiar-archivo', 'Copiar archivo a Drive', [4220, 320], {
    method: 'POST',
    url: "=https://www.googleapis.com/drive/v3/files/{{ $('Ajustes (pon tus datos aquí)').first().json.sheetId }}/copy?fields=id,name",
    credType: 'googleDriveOAuth2Api',
    credName: CRED_DRIVE,
    jsonBody: "={{ $('Evaluar historial diario').first().json.cuerpoCopia }}"
  });

  const prepRegistro = nodoCode(
    'preparar-registro',
    'Preparar limpieza y registro',
    [4460, 420],
    `
const tablas = $('Leer Firebase y armar tablas').first().json;
const prepSheets = $('Preparar pestañas y valores').first().json;
const planHist = $('Evaluar historial diario').first().json;
const reg = construirRegistroSheets(tablas, planHist, prepSheets.registroEsNuevo);
return [{
  json: {
    detalle: reg.detalle,
    appendBody: reg.appendBody,
    paraBorrar: planHist.paraBorrar || [],
    totalFilas: tablas.totalFilas,
    historial: {
      creado: planHist.crearCopia,
      nombre: planHist.nombreHoy,
      borrados: planHist.borradosCount
    }
  }
}];
`,
    'Why Code: arma la fila de auditoría para la pestaña Registro (con encabezados si es nueva) y pasa la lista de historiales viejos a mover a la papelera.'
  );

  const agregarRegistro = nodoHttpGoogle('agregar-registro', 'Agregar fila a Registro', [4720, 320], {
    method: 'POST',
    url: "=https://sheets.googleapis.com/v4/spreadsheets/{{ $('Ajustes (pon tus datos aquí)').first().json.sheetId }}/values/Registro!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
    credType: 'googleSheetsOAuth2Api',
    credName: CRED_SHEETS,
    jsonBody: "={{ $('Preparar limpieza y registro').first().json.appendBody }}"
  });

  const regEstado = nodoCode(
    'registrar-estado',
    'Registrar estado de Sheets',
    [4960, 320],
    `
const rawAj = $('Ajustes (pon tus datos aquí)').first().json;
const cfg = normalizarConfig(rawAj);
const token = $('Entrar como robot').first().json.idToken;
const ahora = ahoraDe(rawAj._fechaPrueba);
const resumen = $('Preparar limpieza y registro').first().json;
const fsClient = crearClienteFirestore(this.helpers.httpRequest.bind(this), cfg.proyecto, token);
await registrarEstadoFs(fsClient, 'copiarASheets', 'ok', resumen.detalle, {}, ahora);
return [{ json: { ok: true, totalFilas: resumen.totalFilas, historial: resumen.historial, detalle: resumen.detalle } }];
`,
    'Why Code: actualiza estado/automatizaciones en Firestore REST con la cantidad de filas copiadas y si se creó el historial del día.'
  );

  const listarBorrar = nodoCode(
    'listar-borrar',
    'Listar historiales a borrar',
    [4720, 560],
    `
const lista = $('Preparar limpieza y registro').first().json.paraBorrar || [];
return lista.map(f => ({ json: { id: f.id, name: f.name, cuerpoPapelera: { trashed: true } } }));
`,
    'Why Code: expande la lista de copias antiguas en ítems individuales para enviarlas a la papelera de Drive (devuelve vacío si hay 30 o menos).'
  );

  const borrarViejo = nodoHttpGoogle('borrar-viejo', 'Enviar historial viejo a papelera', [4960, 560], {
    method: 'PATCH',
    url: '=https://www.googleapis.com/drive/v3/files/{{ $json.id }}',
    credType: 'googleDriveOAuth2Api',
    credName: CRED_DRIVE,
    jsonBody: '={{ $json.cuerpoPapelera }}'
  });

  const regError = nodoRegistrarError('copiarASheets', [2780, 780]);

  const connections = {};
  conectar(connections, trigCron.name, ajustes.name);
  conectar(connections, trigMan.name, ajustes.name);
  conectar(connections, ajustes.name, entrar.name);
  conectar(connections, entrar.name, leerFb.name);
  conectar(connections, leerFb.name, leerPestanas.name, 0, 0);
  conectar(connections, leerPestanas.name, prepSheets.name, 0, 0);
  conectar(connections, prepSheets.name, ifFaltan.name, 0, 0);
  conectar(connections, ifFaltan.name, crearPestanas.name, 0, 0);
  conectar(connections, ifFaltan.name, limpiarPestanas.name, 1, 0);
  conectar(connections, crearPestanas.name, limpiarPestanas.name, 0, 0);
  conectar(connections, limpiarPestanas.name, escribirPestanas.name, 0, 0);
  conectar(connections, escribirPestanas.name, buscarCarpeta.name, 0, 0);
  conectar(connections, buscarCarpeta.name, resolverCarpeta.name, 0, 0);
  conectar(connections, resolverCarpeta.name, ifCrearCarp.name, 0, 0);
  conectar(connections, ifCrearCarp.name, crearCarpeta.name, 0, 0);
  conectar(connections, ifCrearCarp.name, listarHist.name, 1, 0);
  conectar(connections, crearCarpeta.name, listarHist.name, 0, 0);
  conectar(connections, listarHist.name, evalHist.name, 0, 0);
  conectar(connections, evalHist.name, ifCrearCopia.name, 0, 0);
  conectar(connections, ifCrearCopia.name, copiarArchivo.name, 0, 0);
  conectar(connections, ifCrearCopia.name, prepRegistro.name, 1, 0);
  conectar(connections, copiarArchivo.name, prepRegistro.name, 0, 0);
  conectar(connections, prepRegistro.name, agregarRegistro.name, 0, 0);
  conectar(connections, prepRegistro.name, listarBorrar.name, 0, 0);
  conectar(connections, agregarRegistro.name, regEstado.name, 0, 0);
  conectar(connections, listarBorrar.name, borrarViejo.name, 0, 0);

  // Salidas de error conectadas a Registrar error en Firebase.
  const nodosConError = [
    leerFb, leerPestanas, prepSheets, crearPestanas, limpiarPestanas, escribirPestanas,
    buscarCarpeta, resolverCarpeta, crearCarpeta, listarHist, evalHist, copiarArchivo,
    prepRegistro, agregarRegistro, regEstado, listarBorrar, borrarViejo
  ];
  nodosConError.forEach(n => conectar(connections, n.name, regError.name, 1, 0));

  return envolverFlujo(
    `${MARCA} · Copia a Google Sheets`,
    [
      nota, trigCron, trigMan, ajustes, entrar,
      leerFb, leerPestanas, prepSheets, ifFaltan, crearPestanas, limpiarPestanas, escribirPestanas,
      buscarCarpeta, resolverCarpeta, ifCrearCarp, crearCarpeta, listarHist, evalHist, ifCrearCopia, copiarArchivo,
      prepRegistro, agregarRegistro, regEstado, listarBorrar, borrarViejo, regError
    ],
    connections
  );
}

/* ---------- escritura de los 5 JSON ---------- */

function construirArchivoFotos() {
  const nombre = MARCA + ' · Archivar fotos';
  const ajustes = nodoAjustes([260, 0]);
  for (const [name, value] of Object.entries({ raizFotos: '', diasFotos: 60, registroPrueba: '', activarArchivo: false })) {
    ajustes.parameters.assignments.assignments.push({ id: 'aj-' + name, name, value, type: typeof value });
  }
  const src = fs.readFileSync(path.join(DIR, 'logica.js'), 'utf8').split('// --- archivo-fotos ---')[1].split('// --- fin-archivo-fotos ---')[0];
  const inicio = `const aj = $('Ajustes (pon tus datos aquí)').first().json;
const token = $('Entrar como robot').first().json.idToken;
const http = this.helpers.httpRequest.bind(this);
const ahora = ahoraDe(aj._fechaPrueba);\n`;
  const code = (id, name, x, y, js, compartido = false) => ({
    id, name, position: [x, y], type: 'n8n-nodes-base.code', typeVersion: 2,
    notes: 'Why Code: ' + name + ' con la estructura de fotos de Control.',
    parameters: { mode: 'runOnceForAllItems', jsCode: compartido ? envolverCodigo(src + inicio + js) : js }
  });
  const auth = 'microsoftOneDriveOAuth2Api';
  const credentials = { [auth]: { name: MARCA + ' · Microsoft OneDrive' } };
  const actual = "$('Foto actual').item.json";
  const graph = (id, name, x, nivel, crear = '') => {
    const path = actual + '.path' + (nivel ? '.split("/").slice(0,-' + nivel + ').join("/")' : '');
    const parameters = {
      method: crear ? 'POST' : 'GET',
      url: '=https://graph.microsoft.com/v1.0/me/drive/root:/{{ ' + path + ' }}' + (crear ? ':/children' : ''),
      authentication: 'predefinedCredentialType', nodeCredentialType: auth,
      options: { timeout: 30000, response: { response: { fullResponse: true, neverError: !crear, responseFormat: 'json' } } }
    };
    if (crear) Object.assign(parameters, { sendBody: true, specifyBody: 'json',
      jsonBody: '={{ { name: ' + actual + '.' + crear + ', folder: {}, "@microsoft.graph.conflictBehavior": "fail" } }}' });
    return { id, name, position: [x, crear ? 440 : 200], type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, credentials, parameters };
  };
  const drive = (id, name, position, options) => ({
    id, name, position, type: 'n8n-nodes-base.microsoftOneDrive', typeVersion: 1.1, credentials,
    parameters: { authentication: auth, resource: 'file', binaryPropertyName: 'data', ...options }
  });
  const falta = (id, name, x) => nodoIfBool(id, name, [x, 200], "={{ $json.statusCode === 404 && $json.body?.error?.code === 'itemNotFound' }}");
  const nodes = [
    nodoNota('nota', nombre, [0, -430], 700, 230, '## ' + nombre + '\nConfigura la raíz existente de OneDrive y registroPrueba (tanqueos/id o novedades/id). Activa el interruptor para probar manualmente. Consulta LEEME antes de programar.'),
    nodoManual('manual', 'Prueba manual', [0, 100]),
    nodoHorario('horario', 'Cada madrugada', [0, -100], '0 2 * * *'),
    ajustes,
    nodoIfBool('activo', '¿Configurado?', [490, 0], '={{ $json.activarArchivo === true && !!$json.raizFotos }}'),
    nodoEntrarRobot([720, 0]),
    code('buscar', 'Seleccionar fotos', 950, 0, `const { fotos, resumen } = await buscarFotos(http, aj, token, ahora);
if (!fotos.length) {
  await guardarFotos(http, aj, token, resumen, [], ahora);
  return [];
}
return fotos.map((foto, i) => ({ json: i ? foto : { ...foto, resumen } }));`, true),
    { id: 'turno', name: 'Una por una', type: 'n8n-nodes-base.splitInBatches', typeVersion: 3, position: [1180, 0], parameters: { batchSize: 1, options: {} } },
    code('actual', 'Foto actual', 1400, 200, 'return $input.all();'),
    graph('placa', 'Buscar placa', 1620, 2),
    falta('faltaPlaca', '¿Falta placa?', 1840),
    graph('crearPlaca', 'Crear placa', 2060, 3, 'placa'),
    graph('carpeta', 'Buscar inspección', 2280, 1),
    falta('faltaCarpeta', '¿Falta inspección?', 2500),
    graph('crearCarpeta', 'Crear inspección', 2720, 2, 'carpeta'),
    code('padre', 'Identificar carpeta', 2940, 200, `const padre = $input.first().json.body;
if (!padre?.folder || !padre.id || padre.name !== $('Foto actual').item.json.carpeta) throw new Error('Falta la carpeta');
return [{json: { padre: padre.id }}];`),
    graph('archivo', 'Buscar archivo', 3160, 0),
    falta('faltaArchivo', '¿Falta archivo?', 3380),
    code('binario', 'Preparar JPEG', 3600, 440, `const f = $('Foto actual').item.json;
const data = await this.helpers.prepareBinaryData(Buffer.from(f.base64, 'base64'), f.nombre, 'image/jpeg');
return [{ json: { nombre: f.nombre, padre: $('Identificar carpeta').item.json.padre }, binary: { data } }];`),
    drive('subir', 'Subir JPEG', [3820, 440], { operation: 'upload', binaryData: true, fileName: '={{ $json.nombre }}', parentId: '={{ $json.padre }}' }),
    code('meta', 'Identificar archivo', 4040, 200, `const respuesta = $input.first().json;
const meta = respuesta.body || respuesta;
if (!meta.id || !meta.file || meta.parentReference?.id !== $('Identificar carpeta').item.json.padre) throw new Error('Archivo no confirmado');
return [{ json: { id: meta.id, name: meta.name, file: true, webUrl: meta.webUrl, size: meta.size } }];`),
    drive('bajar', 'Descargar copia', [4260, 200], { operation: 'download', fileId: '={{ $json.id }}' }),
    code('comparar', 'Comparar bytes', 4480, 200, src + `
const copia = await this.helpers.getBinaryDataBuffer(0, 'data');
return [{ json: verificarFoto($('Foto actual').item.json, $('Identificar archivo').item.json, copia) }];`),
    code('fallo', 'Conservar original', 4480, 690, 'return [{ json: { fallo: true } }];'),
    code('guardar', 'Guardar registros completos', 1450, -150, `const resumen = $('Seleccionar fotos').first().json.resumen;
return [{ json: await guardarFotos(http, aj, token, resumen, $input.all().map(x => x.json), ahora) }];`, true)
  ];
  const con = {};
  const unir = (a, b, salida = 0) => conectar(con, nodes.find(n => n.id === a).name, nodes.find(n => n.id === b).name, salida);
  const cadena = (...ids) => ids.slice(1).forEach((id, i) => unir(ids[i], id));
  unir('manual', 'ajustes');
  cadena('horario', 'ajustes', 'activo', 'entrar-robot', 'buscar', 'turno', 'guardar');
  unir('turno', 'actual', 1);
  cadena('actual', 'placa', 'faltaPlaca', 'crearPlaca', 'carpeta', 'faltaCarpeta', 'crearCarpeta', 'padre', 'archivo', 'faltaArchivo', 'binario', 'subir', 'meta', 'bajar', 'comparar', 'turno');
  unir('faltaPlaca', 'carpeta', 1);
  unir('faltaCarpeta', 'padre', 1);
  unir('faltaArchivo', 'meta', 1);
  for (const n of nodes.slice(9, -2)) {
    if (n.type.endsWith('.if')) continue;
    n.onError = 'continueErrorOutput';
    unir(n.id, 'fallo', 1);
  }
  unir('fallo', 'turno');
  const revisar = nodoIfBool('hubo-fallas', '¿Hubo fallas de archivo?', [1690, -150], '={{ $json.errores > 0 }}');
  const marcar = nodoMarcarFalla([1930, -150], 'No se pudieron verificar o guardar algunas fotos.');
  nodes.push(revisar, marcar);
  cadena('guardar', revisar.id, marcar.id);
  const flujo = envolverFlujo(nombre, nodes, con);
  Object.assign(flujo.settings, { saveDataSuccessExecution: 'none', saveDataErrorExecution: 'none', saveManualExecutions: false });
  return flujo;
}

function conectarFallasRegistradas(flujo) {
  const manejadores = flujo.nodes.filter(n => ['registrar-error', 'marcar-fallo'].includes(n.id));
  if (!manejadores.length) return;
  const marcar = nodoMarcarFalla([Math.max(...flujo.nodes.map(n => n.position[0])) + 260, 820],
    '={{ $json.error || $json.ultimoError }}');
  flujo.nodes.push(marcar);
  manejadores.forEach(n => conectar(flujo.connections, n.name, marcar.name));
}

function construirAlertaFallas(vigilados) {
  const nombre = MARCA + ' · Alerta de fallas';
  const nota = nodoNota('nota-fallas', 'Cómo activar esta alerta', [0, 0], 560, 175,
    '## ' + nombre + '\nEn Ajustes, escribe el correo técnico en `correoAlertas` o déjalo vacío para apagar. '
    + 'Vincula este flujo en **Settings → Error workflow** de los flujos de Control.');
  const error = {
    id: 'trig-error', name: 'Error Trigger', type: 'n8n-nodes-base.errorTrigger', typeVersion: 1,
    position: [0, 300], parameters: {}
  };
  const ajustes = nodoAjustes([240, 300]);
  ajustes.parameters.assignments.assignments = ajustes.parameters.assignments.assignments
    .filter(a => ['proyecto', 'apiKeyPublica', 'remitente'].includes(a.name));
  ajustes.parameters.assignments.assignments.push({ id: 'aj-alertas', name: 'correoAlertas', value: '', type: 'string' });
  const preparar = nodoCode('preparar-alerta', 'Preparar alerta', [480, 300], `
const aj = $input.first().json;
const para = String(aj.correoAlertas || '').trim();
const evento = $('Error Trigger').first().json;
const flujo = evento.workflow?.name;
const flujoId = String(evento.workflow?.id || '');
if (!/^[^\\s@,;<>]+@[^\\s@,;<>]+\\.[^\\s@,;<>]+$/.test(para)
  || !${JSON.stringify(vigilados)}.includes(flujo) || !/^[A-Za-z0-9_-]{1,80}$/.test(flujoId)) return [];
const error = evento.execution?.error || evento.trigger?.error;
const mensaje = typeof error === 'string' ? error : String(error?.message || '');
// Solo frases técnicas conocidas del mensaje. El resto puede contener datos de la operación o credenciales.
const tecnico = mensaje.match(/\\b(?:ETIMEDOUT|ECONNREFUSED|ECONNRESET|ENOTFOUND|timeout|unauthorized|forbidden|invalid_grant|no se pudo avisar a Teams|no se pudieron verificar o guardar algunas fotos)\\b/i)?.[0];
const codigo = mensaje.match(/\\b(?:HTTP|status(?: code)?)[: ]+([45]\\d{2})\\b/i)?.[1];
const detalle = [tecnico, codigo && 'código ' + codigo].filter(Boolean).join(' · ')
  || 'Error durante la ejecución. Revisa el detalle en n8n.';
const fecha = fechaHoraCol(evento.execution?.stoppedAt) || fechaHoraCol(new Date());
return [{ json: { flujoId, para, remitente: aj.remitente, asunto: 'Falló ' + flujo,
  html: '<p>Flujo: ' + escHtml(flujo) + '</p><p>Cuándo: ' + escHtml(fecha) + ' (Colombia)</p><p>' + escHtml(detalle) + '</p>' } }];
`, 'Why Code: filtra el mensaje técnico y omite datos de la operación.', { conError: false });
  const entrar = nodoEntrarRobot([720, 300]);
  const reservar = nodoCode('reservar-alerta', 'Reservar alerta por una hora', [960, 300], `
const alerta = $('Preparar alerta').first().json;
const aj = $('Ajustes (pon tus datos aquí)').first().json;
const fs = crearClienteFirestore(this.helpers.httpRequest.bind(this), aj.proyecto, $input.first().json.idToken);
return await fs.reservarAlertaFalla(alerta.flujoId, new Date()) ? [{ json: alerta }] : [];
`, 'Why Code: reserva el envío por flujo en Firebase aunque lleguen varios fallos juntos.', { conError: false });
  const correo = {
    ...nodoCorreo('Enviar alerta', [1200, 300]),
    onError: 'stopWorkflow', retryOnFail: false
  };
  const nodes = [nota, error, ajustes, preparar, entrar, reservar, correo];
  const connections = {};
  const cadena = nodes.slice(1);
  cadena.slice(1).forEach((n, i) => conectar(connections, cadena[i].name, n.name));
  return envolverFlujo(nombre, nodes, connections);
}

const FLUJOS = [
  ['correos', construirFlujoCorreos()],
  ['recordatorios', construirFlujoRecordatorios()],
  ['resumen-semanal', construirFlujoResumenSemanal()],
  ['alerta-presupuesto', construirFlujoAlertaPresupuesto()],
  ['copiar-sheets', construirFlujoCopiarSheets()],
  ['archivar-fotos', construirArchivoFotos()]
];
FLUJOS.forEach(([, flujo]) => conectarFallasRegistradas(flujo));
const vigilados = FLUJOS.map(([, flujo]) => flujo.name);
if (!esReal) vigilados.push('Control · Resumen a Telegram (laboratorio)');
FLUJOS.push(['alerta-fallas', construirAlertaFallas(vigilados)]);

const SALIDA = process.env.SALIDA_N8N ? path.resolve(process.env.SALIDA_N8N) : DIR;
fs.mkdirSync(SALIDA, { recursive: true });
for (const [sufijo, flujo] of FLUJOS) {
  const destino = path.join(SALIDA, `${prefijoArchivo}${sufijo}.json`);
  fs.writeFileSync(destino, JSON.stringify(flujo, null, 2) + '\n', 'utf8');
  console.log('Generado:', path.relative(RAIZ, destino), '(' + flujo.nodes.length + ' nodos)');
}
