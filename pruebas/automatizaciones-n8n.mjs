// Pruebas sin n8n ni Google de automatizaciones/n8n/logica.js y los flujos de esta copia.
import { execFileSync, spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import * as L from '../automatizaciones/n8n/logica.js';
import { obtenerMarca } from '../automatizaciones/n8n/marca.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR_N8N = path.join(RAIZ, 'automatizaciones', 'n8n');
const CONFIG_TXT = fs.readFileSync(path.join(RAIZ, 'config.js'), 'utf8');
// Proveedor de correo de los flujos guardados (la demo usa gmail; la real puede usar outlook).
const PROVEEDOR_CONFIG = (/^\s*window\.N8N_CORREO\s*=\s*['"](gmail|outlook)['"]/m.exec(CONFIG_TXT) || [])[1] || 'gmail';
const MARCA_CONFIG = obtenerMarca(CONFIG_TXT, '');
const MARCA = obtenerMarca(CONFIG_TXT);
const SALIDA = process.env.SALIDA_N8N ? path.resolve(process.env.SALIDA_N8N) : DIR_N8N;

let ok = 0;
let mal = 0;
const log = (t, bien, extra) => {
  if (bien) ok++; else mal++;
  console.log(`${bien ? 'OK   ' : 'FALLA'} ${t}${!bien && extra != null ? '\n      ' + extra : ''}`);
};

const API_KEY_PUBLICA = (() => {
  const m = /["']?apiKey["']?\s*:\s*["']([^"']+)["']/.exec(CONFIG_TXT);   // con o sin comillas en la llave (la real usa "apiKey")
  return m ? m[1] : '';
})();

const CFG_BASE = {
  urlApp: 'https://demo.example.com/control/',
  proyecto: 'fir-app-control-d8494',
  apiKeyPublica: API_KEY_PUBLICA,
  sheetId: 'sheet-demo',
  destinoPrueba: '',
  remitente: 'Control Demo'
};

const USUARIOS_BASE = {
  uJefe: { correo: 'jefe.real@empresa.test', rol: 'jefe', activo: true, extras: [], permisos: {} },
  uGerGen: { correo: 'gerente.general@empresa.test', rol: 'gerente', activo: true, extras: ['general'], permisos: {} },
  uGer2: { correo: 'gerente.dos@empresa.test', rol: 'gerente', activo: true, extras: [], permisos: {} },
  uCoordCom: { correo: 'coord.compras@empresa.test', rol: 'coordcompras', activo: true, extras: [], permisos: {} },
  uCompras: { correo: 'compras@empresa.test', rol: 'compras', activo: true, extras: [], permisos: {} },
  uBodega: { correo: 'bodega@empresa.test', rol: 'asistente', activo: true, extras: ['compra'], permisos: {} },
  uProy1: { correo: 'sara.proy@empresa.test', rol: 'coordproyecto', activo: true, extras: [], permisos: {} },
  uProy2: { correo: 'nico.proy@empresa.test', rol: 'coordproyecto', activo: true, extras: [], permisos: {} },
  uInactivo: { correo: 'pausado@empresa.test', rol: 'colaborador', activo: false, extras: [], permisos: {} }
};

/* ---------- Firestore REST en memoria para simular this.helpers.httpRequest ---------- */

function crearFirestoreFalso(dbInicial = {}, proyecto = 'fir-app-control-d8494') {
  const base = structuredClone(dbInicial);
  const versiones = new Map();
  const prefijoDoc = `projects/${proyecto}/databases/(default)/documents/`;

  async function httpRequest(opts = {}) {
    const url = String(opts.url || '');
    const metodo = String(opts.method || 'GET').toUpperCase();
    const u = new URL(url);
    const idx = u.pathname.indexOf('/documents/');
    if (idx < 0) return { statusCode: 400, body: { error: { message: 'Ruta inválida' } } };
    const rel = decodeURIComponent(u.pathname.slice(idx + '/documents/'.length));
    const partes = rel.split('/').filter(Boolean);

    if (metodo === 'GET' && partes.length === 1) {
      const col = partes[0];
      const docs = Object.entries(base[col] || {}).map(([id, data]) => ({
        name: `${prefijoDoc}${col}/${id}`,
        fields: L.codificarMapa(data)
      }));
      return { statusCode: 200, body: { documents: docs } };
    }
    if (metodo === 'GET' && partes.length === 2) {
      const [col, id] = partes;
      const data = (base[col] || {})[id];
      if (!data) return { statusCode: 404, body: { error: { code: 404, message: 'NOT_FOUND' } } };
      return { statusCode: 200, body: { name: `${prefijoDoc}${col}/${id}`, fields: L.codificarMapa(data), updateTime: String(versiones.get(rel) || 0) } };
    }
    if (metodo === 'PATCH' && partes.length === 2) {
      const [col, id] = partes;
      const cuerpo = typeof opts.body === 'string' ? JSON.parse(opts.body || '{}') : (opts.body || {});
      const nuevos = L.decodificarMapa(cuerpo.fields || {});
      const mask = u.searchParams.getAll('updateMask.fieldPaths');
      base[col] = base[col] || {};
      const existe = base[col][id] !== undefined;
      const version = versiones.get(rel) || 0;
      const condicion = u.searchParams.get('currentDocument.updateTime');
      if ((condicion !== null && (!existe || condicion !== String(version)))
        || (u.searchParams.get('currentDocument.exists') === 'false' && existe)) {
        return { statusCode: 412, body: { error: { status: 'FAILED_PRECONDITION' } } };
      }
      if (mask.length) {
        const cur = base[col][id] || {};
        for (const campo of mask) {
          const partes = campo.split('.');
          const clave = partes.pop();
          let actual = cur, siguiente = nuevos;
          for (const parte of partes) {
            actual = actual[parte] ||= {};
            siguiente = siguiente[parte];
          }
          actual[clave] = siguiente[clave];
        }
        base[col][id] = cur;
      } else {
        base[col][id] = nuevos;
      }
      versiones.set(rel, version + 1);
      return { statusCode: 200, body: { name: `${prefijoDoc}${col}/${id}`, fields: L.codificarMapa(base[col][id]), updateTime: String(version + 1) } };
    }
    return { statusCode: 400, body: { error: { message: 'Método no soportado' } } };
  }

  return { base, httpRequest };
}

async function ejecutarNodoCode(flujo, nombreNodo, { httpRequest, helpers = {}, nodos = {}, input = [] } = {}) {
  const nodo = flujo.nodes.find(n => n.name === nombreNodo);
  if (!nodo) throw new Error('No existe el nodo: ' + nombreNodo);
  const normalizarItems = arr => (Array.isArray(arr) ? arr : [arr]).map(x => (x && 'json' in x ? x : { json: x }));
  const entrada = normalizarItems(input);
  const mapaNodos = {};
  for (const [k, v] of Object.entries(nodos)) mapaNodos[k] = normalizarItems(v);

  const $ = nombre => {
    if (!(nombre in mapaNodos)) {
      throw new Error(`El nodo "${nombre}" no se ejecutó en esta corrida.`);
    }
    const items = mapaNodos[nombre];
    return {
      all: () => items,
      first: () => items[0],
      item: items[0]
    };
  };
  const $input = {
    all: () => entrada,
    first: () => entrada[0],
    item: entrada[0]
  };
  const $json = entrada[0] ? entrada[0].json : {};

  const ctx = {
    $,
    $input,
    $json,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    RegExp,
    Error,
    Promise,
    encodeURIComponent,
    decodeURIComponent,
    isFinite,
    isNaN,
    Buffer,
    console
  };
  const contextoThis = {
    helpers: {
      ...helpers,
      httpRequest: httpRequest || (async () => { throw new Error('httpRequest no configurado'); })
    }
  };
  vm.createContext(ctx);
  const fn = vm.runInContext(`(async function () {\n${nodo.parameters.jsCode}\n})`, ctx);
  return await fn.call(contextoThis);
}

/* ============================================================
   PARTE A: Pruebas puras contra automatizaciones/n8n/logica.js
   ============================================================ */

// A1. Firestore REST codificar/decodificar.
{
  const original = {
    texto: 'Botas talla 40',
    entero: 400000,
    decimal: 85.5,
    activo: true,
    nulo: null,
    lista: ['a', 2, { k: 'v' }],
    mapa: { anidado: { ok: true } }
  };
  const cod = L.codificarMapa(original);
  const dec = L.decodificarDoc({ name: 'projects/p/databases/(default)/documents/test/doc1', fields: cod });
  log('logica.js codifica y decodifica documentos Firestore REST sin pérdida',
    dec.id === 'doc1'
    && dec.texto === original.texto
    && dec.entero === 400000 && cod.entero.integerValue === '400000'
    && dec.decimal === 85.5 && cod.decimal.doubleValue === 85.5
    && dec.activo === true && dec.nulo === null
    && dec.lista[2].k === 'v' && dec.mapa.anidado.ok === true,
    JSON.stringify(dec));
}

// A2. Cola de correos: válidos, rol:coordcompras, inválidos, HTML sin botón aprobar y destinoPrueba.
{
  const perfiles = L.armarPerfiles(Object.values(USUARIOS_BASE), { personasPrueba: false });
  const todos = [
    {
      id: 'cr1', tipo: 'compra-por-confirmar', paraCorreo: 'sara.proy@empresa.test',
      asunto: 'Cotización por confirmar · Botas', resumen: 'Fredy cotizó 4 pares de botas por $ 400.000.',
      filas: [{ articulo: 'Botas talla 40', cantidad: '4 pares', valor: 400000 }], total: 400000,
      proyecto: 'PCN-01 · Campo Norte', enlace: '#/inventario/compras/co-101',
      estado: 'pendiente', en: '2026-12-15T15:00:00.000Z', por: 'Fredy Torres'
    },
    {
      id: 'cr2', tipo: 'compra-por-autorizar', paraCorreo: 'rol:coordcompras',
      asunto: 'Compra por autorizar · Cascos', resumen: 'Sara confirmó cascos.',
      filas: [{ articulo: 'Cascos', cantidad: '2 unidades', valor: 120000 }], total: 120000,
      proyecto: 'PCN-01 · Campo Norte', enlace: '#/inventario/compras/co-102',
      estado: 'pendiente', en: '2026-12-15T15:05:00.000Z', por: 'Sara'
    },
    {
      id: 'crMal1', tipo: 'compra-rechazada', paraCorreo: 'intruso@afuera.test',
      asunto: 'No debería salir', resumen: 'Destinatario inventado.', filas: [], total: 0,
      proyecto: '', enlace: '#/inventario/compras/co-103', estado: 'pendiente', en: '2026-12-15T15:06:00.000Z'
    },
    {
      id: 'crMal2', tipo: 'compra-rechazada', paraCorreo: 'pausado@empresa.test',
      asunto: 'Usuario pausado', resumen: 'No activo.', filas: [], total: 0,
      proyecto: '', enlace: '#/inventario/compras/co-104', estado: 'pendiente', en: '2026-12-15T15:07:00.000Z'
    }
  ];
  const operaciones = new Map([
    ['cr1', {
      doc: { id: 'co-101', estado: 'por-proyecto', que: 'Botas', valorAprox: 400000, proyecto: 'PCN-01 · Campo Norte',
        lineas: [{ que: 'Botas talla 40', cantidad: 4, unidad: 'pares', valor: 400000 }] },
      proyecto: { coordinadorCorreo: 'sara.proy@empresa.test' }
    }],
    ['cr2', { doc: { id: 'co-102', estado: 'pedido', que: 'Cascos', cantidad: 2, unidad: 'unidades', valorAprox: 120000 } }]
  ]);
  const lote = L.prepararLoteCorreos(CFG_BASE, perfiles, todos, '2026-12-15T15:10:00.000Z', operaciones);
  log('prepararLoteCorreos separa pendientes válidos e inválidos y resuelve rol:coordcompras',
    lote.paraEnviar.length === 3 && lote.invalidos.length === 2
    && lote.paraEnviar[0].para === 'sara.proy@empresa.test'
    && lote.paraEnviar[1].para === 'coord.compras@empresa.test'
    && /perfil activo/i.test(lote.invalidos[0].error),
    JSON.stringify({ env: lote.paraEnviar.map(x => x.para), inv: lote.invalidos.map(x => x.correoId) }));

  const varios = L.armarPerfiles(Object.values({ ...USUARIOS_BASE, uGer2: { ...USUARIOS_BASE.uGer2, extras: ['general'] } }), { personasPrueba: false });
  const simular = (tipo, estado, paraCorreo, extra = {}, datos = {}) => {
    const aviso = { ...todos[1], tipo, paraCorreo, ...extra };
    const doc = { ...operaciones.get('cr2').doc, estado, autoriza: 'Jefatura', ...datos };
    return L.prepararLoteCorreos(CFG_BASE, varios, [aviso], aviso.en,
      new Map([['cr2', { doc, proyecto: { coordinadorCorreo: 'sara.proy@empresa.test' } }]])).paraEnviar;
  };
  const gerentes = simular('compra-por-gerente', 'por-gerente', 'rol:gerente-general');
  log('Todos los generales reciben envíos distintos', gerentes.length === 2 && new Set(gerentes.map(x => x.envioId)).size === 2);
  const decision = simular('compra-gerente-decidio', 'recibido', 'rol:gerente-general',
    { por: USUARIOS_BASE.uGerGen.correo, resumen: 'autorizado' }, { valorAprox: 1 });
  log('Solo el otro gerente recibe la decisión original en hora colombiana', decision.length === 1 &&
    decision[0].para === USUARIOS_BASE.uGer2.correo && /gerente.general@empresa.test autorizó.*10:05/.test(decision[0].texto));
  const cotizar = simular('compra-para-cotizar', 'pedido', 'rol:compras');
  log('Compras y Bodega cotizan antes de autorizar', cotizar.length === 2 &&
    !simular('compra-por-autorizar', 'pedido', 'rol:coordcompras').length);
  const autorizada = simular('compra-autorizada', 'autorizado', 'rol:compras');
  log('Correo autorizado con referencia, cantidad, valor y firma', autorizada.length === 2 &&
    autorizada.every(x => ['Cascos', '2 unidades', '120.000', 'Jefatura'].every(t => x.html.includes(t))));
  log('El reintento omite los envíos exitosos', simular('compra-autorizada', 'autorizado', 'rol:compras',
    { destinosEnviados: [USUARIOS_BASE.uCompras.correo] }).length === 1);
  log('Coordinación y Jefe reciben el primer aviso', lote.paraEnviar[2]?.para === USUARIOS_BASE.uJefe.correo);
  log('Un aviso personal nunca se reparte al grupo aunque lo haya pedido su primer miembro',
    !simular('compra-rechazada', 'rechazado', 'rol:compras', {}, { pideCorreo: USUARIOS_BASE.uCompras.correo }).length);
  const sinCoordinacion = L.armarPerfiles(Object.values(USUARIOS_BASE).filter(u => u.rol !== 'coordcompras'), { personasPrueba: false });
  const propia = { pideRol: 'jefe', pideCorreo: USUARIOS_BASE.uJefe.correo };
  log('Lo que pide la Jefe llega a Coordinación o en su ausencia a Gerencia',
    L.resolverParaCorreo('rol:coordcompras', varios, propia).join() === USUARIOS_BASE.uCoordCom.correo &&
    L.resolverParaCorreo('rol:coordcompras', sinCoordinacion, propia).join() === USUARIOS_BASE.uGerGen.correo);
  const rechazo = simular('compra-gerente-decidio', 'rechazado', 'rol:gerente-general',
    { por: USUARIOS_BASE.uGer2.correo, resumen: 'rechazado' });
  log('El rechazo se comunica al otro general', rechazo.length === 1 && rechazo[0].para === USUARIOS_BASE.uGerGen.correo
    && rechazo[0].texto.includes('rechazó'));

  const html0 = lote.paraEnviar[0].html;
  log('HTML del correo trae tabla, total, botón «Revisar en la app» y pie sin botón Aprobar',
    html0.includes('Botas talla 40')
    && html0.includes('$ 400.000')
    && html0.includes('https://demo.example.com/control/#/inventario/compras/co-101')
    && html0.includes('Revisar en la app')
    && html0.includes('Aprueba dentro de la app; este correo no aprueba nada.')
    && !/>Aprobar</i.test(html0));

  const loteDesvio = L.prepararLoteCorreos(
    { ...CFG_BASE, destinoPrueba: 'pruebas.jeiler@example.com' },
    L.armarPerfiles(Object.values(USUARIOS_BASE), { personasPrueba: true }),
    [{
      id: 'crP', tipo: 'compra-por-gerente', paraCorreo: 'rol:gerente-general', asunto: 'Falta el Gerente · Planta',
      resumen: 'Supera el monto.', filas: [], total: 8000000, enlace: '#/inventario/compras/co-201',
      estado: 'pendiente', en: '2026-12-15T16:00:00.000Z'
    }],
    '2026-12-15T16:05:00.000Z',
    new Map([['crP', { doc: { id: 'co-201', estado: 'por-gerente', que: 'Planta', valorAprox: 8000000 } }]])
  );
  log('destinoPrueba desvía el envío y agrega «(Para: <original>)» al asunto',
    loteDesvio.paraEnviar.length === 1
    && loteDesvio.paraEnviar[0].para === 'pruebas.jeiler@example.com'
    && loteDesvio.paraEnviar[0].asunto.includes('(Para: gerente.general@empresa.test)'),
    JSON.stringify(loteDesvio.paraEnviar[0]));

  // Hallazgo 10 (revisión del 17-dic-2026): un correo con datos raros no puede detener a los demás de la vuelta.
  const buenos = n => ({
    id: 'crB' + n, paraCorreo: 'sara.proy@empresa.test', asunto: 'Bueno ' + n, resumen: 'Correo normal.',
    filas: [{ articulo: 'Botas', cantidad: '2 pares', valor: 100000 }], total: 100000,
    enlace: '#/inventario/compras/co-30' + n, estado: 'pendiente', en: '2026-12-15T17:0' + n + ':00.000Z'
  });
  const rarasFilas = { ...buenos(2), id: 'crRaro', asunto: 'Filas raras', filas: [null, 5, 'texto', {}, [1, 2], { articulo: 'Casco', cantidad: 1, valor: 1 }] };
  const queFalla = { ...buenos(3), id: 'crFalla', asunto: { toString() { throw new Error('asunto roto'); } } };
  const lote10 = L.prepararLoteCorreos(CFG_BASE, L.armarPerfiles(Object.values(USUARIOS_BASE), { personasPrueba: false }),
    [buenos(1), rarasFilas, queFalla, buenos(4)], '2026-12-15T17:10:00.000Z');
  const htmlRaro = (lote10.paraEnviar.find(x => x.correoId === 'crRaro') || {}).html || '';
  log('un correo con filas raras sale igual (se ignoran las filas que no son datos)',
    lote10.paraEnviar.some(x => x.correoId === 'crRaro') && htmlRaro.includes('Casco') && !htmlRaro.includes('texto'));
  log('un correo que no se puede armar queda en error y los demás de la vuelta siguen saliendo',
    lote10.paraEnviar.map(x => x.correoId).join() === 'crB1,crRaro,crB4'
    && lote10.invalidos.length === 1 && lote10.invalidos[0].correoId === 'crFalla'
    && lote10.invalidos[0].patch.datos.estado === 'error' && /No se pudo armar/.test(lote10.invalidos[0].error),
    JSON.stringify({ env: lote10.paraEnviar.map(x => x.correoId), inv: lote10.invalidos.map(x => x.correoId + ':' + x.error) }));
}

{
  const correo = USUARIOS_BASE.uProy1.correo;
  const perfiles = L.armarPerfiles(Object.values(USUARIOS_BASE), { personasPrueba: false });
  const base = { estado: 'pendiente', paraCorreo: correo, total: 0 };
  const correos = [
    { ...base, id: 'devuelta', tipo: 'compra-devuelta', total: 50, enlace: '#/inventario/compras/co-dev' },
    { ...base, id: 'sinStock', tipo: 'pedido-no-entregado', enlace: '#/inventario/pedidos/so-falta' },
    { ...base, id: 'lectura', tipo: 'pedido-entregado', enlace: '#/inventario/pedidos/so-temporal' }
  ];
  const docs = {
    'compras/co-dev': { id: 'co-dev', estado: 'pedido', pideCorreo: correo, valorAprox: 50, motivoDevolucion: 'Verificar la talla', que: 'Botas' },
    'solicitudes/so-falta': {
      id: 'so-falta', estado: 'parcial', pideCorreo: correo, articulo: 'Botas', fechaEntrega: '2026-12-15',
      lineas: [{ articulo: 'Botas', cantidad: 4, unidad: 'pares' }],
      entregas: [{ estado: 'parcial', entregado: 2, motivo: 'No hay más existencias' }]
    }
  };
  const operaciones = await L.leerOperacionesCorreos({
    async leerDoc(ruta) {
      if (ruta === 'solicitudes/so-temporal') throw new Error('Lectura temporalmente indisponible');
      return docs[ruta] || null;
    }
  }, correos);
  const lote = L.prepararLoteCorreos(CFG_BASE, perfiles, correos, '2026-12-15T15:00:00Z', operaciones);
  log('valida una cotización devuelta y un pedido que quedó sin stock tras una entrega parcial anterior',
    lote.paraEnviar[0]?.texto.includes('Verificar la talla')
    && lote.paraEnviar[1]?.asunto.includes('Pedido sin stock') && lote.paraEnviar[1]?.html.includes('2 pares de 4 pares'));
  log('una lectura fallida se reintenta y no frena otras operaciones del mismo lote',
    lote.invalidos[0]?.patch.datos.estado === 'pendiente' && lote.invalidos[0]?.error.includes('Lectura temporalmente indisponible')
    && lote.paraEnviar.length === 2);
}

// Un proyecto solo envía información económica a su coordinador vigente.
{
  const correo = 'coordproyecto.actual@example.com';
  const perfil = { correo, rol: 'coordproyecto', activo: true };
  const proyectos = [{ id: 'P-01', coordinadorCorreo: correo, presupuesto: 100 }];
  const compras = [{ estado: 'comprado', proyectoId: 'P-01', valorReal: 90 }];
  const fecha = '2026-12-15T22:00:00Z';
  for (const [nombre, u, recibe] of [
    ['vigente', perfil, true],
    ['rol cambiado', { ...perfil, rol: 'colaborador' }, false],
    ['cuenta pausada', { ...perfil, activo: false }, false],
    ['sin perfil aun en modo demo', null, false],
    ['correo sin confirmar', { ...perfil, correoConfirmado: false }, false],
    ['permiso específico', { ...perfil, rol: 'colaborador', permisos: { inventario: 'proyecto' } }, true],
    ['permiso retirado', { ...perfil, permisos: { inventario: 'no' } }, false]
  ]) {
    const perfiles = L.armarPerfiles(u ? [u] : [], { personasPrueba: true });
    const resultados = [
      L.construirCorreosResumenSemanal(CFG_BASE, perfiles, { proyectos, compras }, fecha),
      L.construirAlertasPresupuesto(CFG_BASE, perfiles, { proyectos, compras }, fecha)
    ];
    log('permisos actuales en resumen y presupuesto: ' + nombre, resultados.every(r =>
      r.correos.some(c => c.paraOriginal === correo) === recibe
      && (recibe ? r.omitidos.length === 0
        : r.omitidos.some(o => o.correo === correo && o.proyectoId === 'P-01' && o.motivo === 'destinatario sin permiso'))));
  }
}

// A3. Reintento hasta 3 veces en patchCorreoFallo.
{
  const p1 = L.patchCorreoFallo(1, 'Cuota temporal', '2026-12-15T16:05:00.000Z');
  const p2 = L.patchCorreoFallo(2, 'Cuota temporal', '2026-12-15T16:10:00.000Z');
  const p3 = L.patchCorreoFallo(3, 'Cuota temporal', '2026-12-15T16:15:00.000Z');
  log('patchCorreoFallo deja pendiente en intentos 1 y 2 y marca error en el intento 3',
    p1.estadoNuevo === 'pendiente' && p2.estadoNuevo === 'pendiente'
    && p3.estadoNuevo === 'error' && p3.datos.intentos === 3 && /Cuota temporal/.test(p3.datos.error));
}

// A4. Recordatorios diarios.
{
  const perfiles = L.armarPerfiles(Object.values(USUARIOS_BASE), { personasPrueba: false });
  const datosRec = {
    proyectos: [
      { id: 'PCN-01', codigo: 'PCN-01', nombre: 'Campo Norte', coordinadorCorreo: 'sara.proy@empresa.test', estado: 'activo' },
      { id: 'PRA-02', codigo: 'PRA-02', nombre: 'Proyecto Sur', coordinadorCorreo: 'nico.proy@empresa.test', estado: 'activo' }
    ],
    compras: [
      { id: 'co1', estado: 'por-proyecto', proyectoId: 'PCN-01', que: 'Botas', valorAprox: 200000, fechaPedido: '2026-12-10', historial: [{ fecha: '2026-12-12T12:00:00Z' }] },
      { id: 'co2', estado: 'por-proyecto', proyectoId: 'PCN-01', que: 'Cascos', valorAprox: 150000, fechaPedido: '2026-12-10', historial: [{ fecha: '2026-12-13T12:00:00Z' }] },
      { id: 'co3', estado: 'pedido', proyectoId: '', que: 'Resmas', valorAprox: 90000, fechaPedido: '2026-12-12', pideRol: 'asistente', historial: [{ fecha: '2026-12-12T12:00:00Z' }] },
      { id: 'co4', estado: 'por-gerente', proyectoId: '', que: 'Planta eléctrica', valorAprox: 7000000, fechaPedido: '2026-12-12', historial: [{ fecha: '2026-12-12T12:00:00Z' }] },
      { id: 'co5', estado: 'autorizado', proyectoId: '', que: 'Taladro', valorAprox: 500000, fechaPedido: '2026-12-10', historial: [{ fecha: '2026-12-10T12:00:00Z' }] },
      { id: 'coRec', estado: 'por-proyecto', proyectoId: 'PRA-02', que: 'Reciente', valorAprox: 50000, fechaPedido: '2026-12-15', historial: [{ fecha: '2026-12-15T12:00:00Z' }] }
    ],
    solicitudes: [
      { id: 'so1', estado: 'pendiente', articulo: 'Guantes', pide: 'Sara', fecha: '2026-12-12T14:00:00Z' },
      { id: 'soRec', estado: 'pendiente', articulo: 'Lápiz', pide: 'Nico', fecha: '2026-12-15T14:00:00Z' }
    ],
    articulos: [{ id: 'ar1', nombre: 'Chalecos', bodega: 'Riohacha', cantidad: 1, minimo: 3 }]
  };
  const bajaT9 = { id: 't9', retirado: true, activo: false, correo: 'baja@example.test', nombre: 'Persona retirada #9' };
  const conBaja = L.armarPerfiles([...Object.values(USUARIOS_BASE), bajaT9], { personasPrueba: false });
  const recordatorio = JSON.stringify(L.construirCorreosRecordatorios(CFG_BASE, conBaja, {
    solicitudes: [{ ...datosRec.solicitudes[0], pide: 'Nombre reservado', pideCorreo: bajaT9.correo }]
  }, '2026-12-15T12:00:00Z'));
  log('T9 el recordatorio solo muestra el alias', recordatorio.includes(bajaT9.nombre) && !recordatorio.includes('Nombre reservado') && !recordatorio.includes(bajaT9.correo));
  const dom = L.construirCorreosRecordatorios(CFG_BASE, perfiles, datosRec, '2026-12-13T12:00:00Z');
  log('construirCorreosRecordatorios omite el domingo', dom.omitido === 'domingo' && dom.correos.length === 0);

  const mar = L.construirCorreosRecordatorios(CFG_BASE, perfiles, datosRec, '2026-12-15T12:00:00Z');
  const porPara = Object.fromEntries(mar.correos.map(e => [e.para, e]));
  const vecesChaleco = ((porPara['bodega@empresa.test']?.html || '').match(/Chalecos/g) || []).length;
  log('construirCorreosRecordatorios agrupa 1 correo por persona, no duplica a Bodega y respeta plurales',
    mar.correos.length === 5
    && /2 pendientes/.test(porPara['sara.proy@empresa.test'].asunto)
    && /1 pendiente\b/.test(porPara['coord.compras@empresa.test'].asunto)
    && !porPara['nico.proy@empresa.test']
    && !porPara['jefe.real@empresa.test']
    && vecesChaleco === 1,
    JSON.stringify({ n: mar.correos.length, vecesChaleco, asuntos: mar.correos.map(e => [e.para, e.asunto]) }));
}

// A5. Resumen semanal (miércoles-martes).
{
  const perfiles = L.armarPerfiles(Object.values(USUARIOS_BASE), { personasPrueba: false });
  const datosSem = {
    proyectos: [
      { id: 'PCN-01', codigo: 'PCN-01', nombre: 'Campo Norte', coordinadorCorreo: 'sara.proy@empresa.test', estado: 'activo', presupuesto: 1000000 },
      { id: 'PRA-02', codigo: 'PRA-02', nombre: 'Proyecto Sur', coordinadorCorreo: 'nico.proy@empresa.test', estado: 'campo', presupuesto: 2000000 }
    ],
    compras: [
      { id: 'cEnSem', estado: 'comprado', proyectoId: 'PCN-01', valorReal: 300000, fechaPedido: '2026-12-10', fechaCompra: '2026-12-11' },
      { id: 'cFuera', estado: 'comprado', proyectoId: 'PCN-01', valorReal: 500000, fechaPedido: '2026-12-01', fechaCompra: '2026-12-05' },
      { id: 'cSur', estado: 'recibido', proyectoId: 'PRA-02', valorReal: 450000, fechaPedido: '2026-12-14', fechaCompra: '2026-12-15' }
    ],
    solicitudes: [{ id: 's1', estado: 'entregada', proyectoId: 'PCN-01', fecha: '2026-12-10T15:00:00Z', fechaEntrega: '2026-12-12T15:00:00Z' }],
    movimientos: [{ id: 'm1', tipo: 'salida', motivo: 'entrega', proyectoId: 'PCN-01', fecha: '2026-12-12T15:00:00Z', cantidad: 2, costoUnit: 10000, valor: 20000 }],
    articulos: [{ id: 'a1', nombre: 'Guantes', cantidad: 0, minimo: 5 }]
  };
  const r = L.construirCorreosResumenSemanal(CFG_BASE, perfiles, datosSem, '2026-12-15T20:00:00Z');
  const semMier = L.semanaReunion('2026-12-16');
  const correoJefe = r.correos.find(e => e.para === 'jefe.real@empresa.test');
  const correoSara = r.correos.find(e => e.para === 'sara.proy@empresa.test');
  const correoNico = r.correos.find(e => e.para === 'nico.proy@empresa.test');
  log('construirCorreosResumenSemanal usa semana miércoles–martes y separa Dirección vs coordinadores',
    r.desde === '2026-12-09' && r.hasta === '2026-12-15'
    && semMier.desde === '2026-12-09' && semMier.hasta === '2026-12-15'
    && r.correos.length === 5
    && correoJefe.html.includes('PCN-01') && correoJefe.html.includes('PRA-02') && correoJefe.html.includes('$ 750.000')
    && correoSara.html.includes('PCN-01') && !correoSara.html.includes('PRA-02') && correoSara.html.includes('$ 300.000')
    && correoNico.html.includes('PRA-02') && !correoNico.html.includes('PCN-01'));
}

// A6. Alerta de presupuesto 80% y 100%.
{
  const perfiles = L.armarPerfiles(Object.values(USUARIOS_BASE), { personasPrueba: false });
  const proyectos = [
    { id: 'PCN-01', codigo: 'PCN-01', nombre: 'Campo Norte', coordinadorCorreo: 'sara.proy@empresa.test', estado: 'activo', presupuesto: 1000000 },
    { id: 'CER-03', codigo: 'CER-03', nombre: 'Cerrado', coordinadorCorreo: 'nico.proy@empresa.test', estado: 'cerrado', presupuesto: 100000 }
  ];
  const compras = [
    { id: 'c1', estado: 'comprado', proyectoId: 'PCN-01', valorReal: 850000 },
    { id: 'cCer', estado: 'comprado', proyectoId: 'CER-03', valorReal: 95000 }
  ];
  const a1 = L.construirAlertasPresupuesto(CFG_BASE, perfiles, { proyectos, compras, movimientos: [], alertas: [] }, '2026-12-15T13:00:00Z');
  const a2 = L.construirAlertasPresupuesto(CFG_BASE, perfiles, { proyectos, compras, movimientos: [], alertas: [{ id: 'presupuesto_PCN-01_80' }] }, '2026-12-16T13:00:00Z');
  const a3 = L.construirAlertasPresupuesto(
    CFG_BASE, perfiles,
    { proyectos, compras: compras.concat([{ id: 'c2', estado: 'autorizado', proyectoId: 'PCN-01', valorAprox: 200000 }]), movimientos: [], alertas: [{ id: 'presupuesto_PCN-01_80' }] },
    '2026-12-17T13:00:00Z'
  );
  log('construirAlertasPresupuesto dispara 80 % y 100 % sin repetir y omite proyectos cerrados',
    a1.disparadas === 1 && a1.correos.length === 3 && a1.alertasNuevas[0].alertaId === 'presupuesto_PCN-01_80'
    && a2.disparadas === 0 && a2.correos.length === 0
    && a3.disparadas === 1 && a3.alertasNuevas[0].alertaId === 'presupuesto_PCN-01_100');
}

// A7. Tablas de Sheets sin datos sensibles + rotación 30 historiales en Drive.
const COLECCIONES_SHEETS = {
  proyectos: [{ id: 'PCN-01', codigo: 'PCN-01', nombre: 'Campo Norte', estado: 'activo', sede: 'Riohacha', coordinadorNombre: 'Sara', inicio: '2026-01-01', fin: '2026-12-31', presupuesto: 5000000, cliente: 'Comunidad' }],
  articulos: [{ id: 'ar1', codigo: 'BOT01', nombre: 'Botas', categoria: 'EPP', bodega: 'Riohacha', unidad: 'pares', cantidad: 10, minimo: 2, maximo: 20, costo: 80000, ubicacion: 'A1', proveedor: 'Faro', ultimoConteo: '2026-12-10' }],
  movimientos: [{ id: 'mo1', fecha: '2026-12-15T15:30:00Z', bodega: 'Riohacha', tipo: 'entrada', motivo: 'compra', articulo: 'Botas', cantidad: 5, costoUnit: 80000, valor: 400000, saldo: 10, persona: 'Faro', proyecto: 'PCN-01', por: 'Andrés', nota: 'Ok' }],
  solicitudes: [{ id: 'so1', fecha: '2026-12-15T16:00:00Z', bodega: 'Riohacha', estado: 'pendiente', pide: 'Sara', proyecto: 'PCN-01', paraQue: 'Campo', lineas: [{ articulo: 'Botas', cantidad: 2, unidad: 'pares', entregado: 0, estado: 'pendiente' }] }],
  compras: [{ id: 'co1', fechaPedido: '2026-12-14', fechaCompra: '2026-12-15', estado: 'comprado', proyectoId: 'PCN-01', proyecto: 'PCN-01 · Campo Norte', pide: 'Sara', autoriza: 'Mauricio', proveedor: 'Faro', valorAprox: 160000, valorReal: 160000, factura: 'data:image/jpeg;base64,/9j/SECRETO', lineas: [{ que: 'Botas', cantidad: 2, unidad: 'pares', valor: 160000 }] }],
  equipos: [{ id: 'eq1', serial: 'SN-001', tipo: 'Portátil', marca: 'Lenovo', modelo: 'T14', sede: 'Bogotá', estado: 'asignado', asignadoA: 'Carlos', asignadoCedula: '1010999888', proyecto: 'PCN-01', ultimoMtto: '2026-10-01', ultimoBackup: '2026-11-01', obs: 'Bien' }],
  hojas: [{ id: 'ac1', numero: 1, sede: 'Bogotá', en: '2026-12-01T14:00:00Z', persona: 'Carlos', cedula: '1010999888', proyecto: 'PCN-01', equipos: [{ serial: 'SN-001' }], firmaPersona: 'data:image/png;base64,FIRMA_SECRETA', devoluciones: [{ firma: 'data:image/png;base64,DEV_SECRETA' }], revision: 'ok', revisadaPor: 'Ángel' }],
  vehiculos: [{ id: 've1', placa: 'ABC123', sede: 'Bogotá', marca: 'Toyota', modelo: 'Hilux', anio: 2024, color: 'Blanco', estado: 'disponible', conductor: 'Oscar', km: 15000, soat: '2027-01-01', tecno: '2027-01-01' }],
  novedades: [{ id: 'no1', fecha: '2026-12-14T18:00:00Z', placa: 'ABC123', sede: 'Bogotá', tipo: 'rayon', km: 15000, descripcion: 'Rayón puerta', reporta: 'Oscar', costo: 0, revisada: false, foto: 'data:image/jpeg;base64,FOTO_NOV' }],
  tanqueos: [{ id: 'tq1', fecha: '2026-12-14T19:00:00Z', placa: 'ABC123', sede: 'Bogotá', km: 15050, galones: 10, valor: 160000, lleno: true, por: 'Oscar', foto: 'data:image/jpeg;base64,FOTO_TQ' }],
  reuniones: [{ id: 're1', fecha: '2026-12-20', hora: '09:00', comunidad: 'Comunidad Norte', lugar: 'Salón', proyecto: 'PCN-01', asistentes: 30, estado: 'programada', por: 'Carolina' }]
};

{
  const tablas = L.construirTablasSheets(COLECCIONES_SHEETS, '2026-12-15T20:00:00Z');
  const txt = JSON.stringify(tablas.pestanas);
  const mov = tablas.pestanas.find(p => p.nombre === 'Movimientos');
  const viejos = Array.from({ length: 32 }, (_, i) => ({ id: 'f-' + (i + 1), name: `Historial 2026-11-${String(i + 1).padStart(2, '0')}` }));
  const plan1 = L.planificarHistorialDrive(viejos, '2026-12-15', 'carp-1', 30);
  const plan2 = L.planificarHistorialDrive(viejos.concat([{ id: 'f-hoy', name: 'Historial 2026-12-15' }]), '2026-12-15', 'carp-1', 30);
  log('construirTablasSheets arma 11 pestañas con fechas en Colombia y sin cédulas, firmas ni fotos',
    tablas.pestanas.length === 11 && tablas.totalFilas === 11
    && mov.filas[0][1] === '15/12/2026 10:30 a. m.'
    && !txt.includes('1010999888') && !txt.includes('FIRMA_SECRETA') && !txt.includes('DEV_SECRETA') && !txt.includes('data:image/'));
  log('planificarHistorialDrive crea copia diaria sin duplicar y marca exceso sobre 30 para papelera',
    plan1.crearCopia === true && plan1.nombreHoy === 'Historial 2026-12-15' && plan1.paraBorrar.length === 3
    && plan2.crearCopia === false);

  // Pedidos con lista paralela «entregas» (hallazgo 3) y pedidos viejos sin «entregas».
  const tablasEnt = L.construirTablasSheets({
    solicitudes: [
      {
        id: 'so-nuevo', fecha: '2026-12-17T15:00:00Z', bodega: 'Riohacha', estado: 'parcial', pide: 'Sara', proyecto: 'PCN-01', paraQue: 'Campo',
        lineas: [{ articulo: 'Botas', cantidad: 4, unidad: 'pares' }, { articulo: 'Cascos', cantidad: 2, unidad: 'unidades' }],
        entregas: [{ entregado: 2, estado: 'parcial', bodegaSurte: 'Bogotá', motivo: 'Faltan 2' }, { entregado: 2, estado: 'entregada', bodegaSurte: 'Riohacha', motivo: '' }]
      },
      {
        id: 'so-viejo', fecha: '2026-12-10T15:00:00Z', bodega: 'Guamal', estado: 'entregada', pide: 'Oscar', proyecto: 'PCN-01', paraQue: 'Viaje',
        lineas: [{ articulo: 'Guantes', cantidad: 3, unidad: 'pares', entregado: 3, estado: 'entregada', bodegaSurte: 'Guamal', motivo: '' }]
      }
    ]
  }, '2026-12-17T20:00:00Z');
  const pedRows = tablasEnt.pestanas.find(p => p.nombre === 'Pedidos por línea').filas;
  log('Pedidos por línea lee entregas paralelas y mantiene formato viejo',
    pedRows.length === 3
    && pedRows[0][8] === 'Botas' && pedRows[0][9] === 4 && pedRows[0][11] === 2 && pedRows[0][12] === 'parcial' && pedRows[0][13] === 'Bogotá' && pedRows[0][14] === 'Faltan 2'
    && pedRows[1][8] === 'Cascos' && pedRows[1][11] === 2 && pedRows[1][12] === 'entregada'
    && pedRows[2][8] === 'Guantes' && pedRows[2][11] === 3 && pedRows[2][12] === 'entregada',
    JSON.stringify(pedRows));
}

// A8. Recuperación si el PC estuvo apagado (debeCorrerProgramado).
{
  const antesHora = L.debeCorrerProgramado('recordatoriosDiarios', null, '2026-12-15T11:30:00Z', { horaMin: 7, diasPermitidos: [1, 2, 3, 4, 5, 6] }); // 6:30 a. m. Col
  const tardeSinCorrer = L.debeCorrerProgramado('recordatoriosDiarios', null, '2026-12-15T15:30:00Z', { horaMin: 7, diasPermitidos: [1, 2, 3, 4, 5, 6] }); // 10:30 a. m. Col
  const yaCorrio = L.debeCorrerProgramado(
    'recordatoriosDiarios',
    { corridas: { recordatoriosDiarios: { en: '2026-12-15T15:30:00Z', estado: 'ok', dia: '2026-12-15' } } },
    '2026-12-15T19:00:00Z',
    { horaMin: 7, diasPermitidos: [1, 2, 3, 4, 5, 6] }
  );
  const otroDiaSem = L.debeCorrerProgramado('resumenSemanal', null, '2026-12-16T21:00:00Z', { horaMin: 15, diasPermitidos: [2] }); // miércoles
  const manualSem = L.debeCorrerProgramado('resumenSemanal', null, '2026-12-16T21:00:00Z', { horaMin: 15, diasPermitidos: [2], esManual: true });
  log('debeCorrerProgramado recupera corridas atrasadas del mismo día sin repetirlas y respeta manual',
    antesHora.correr === false && antesHora.motivo === 'antes-de-hora'
    && tardeSinCorrer.correr === true
    && yaCorrio.correr === false && yaCorrio.motivo === 'ya-corrio-hoy'
    && otroDiaSem.correr === false && otroDiaSem.motivo === 'dia-no-toca'
    && manualSem.correr === true);
}

/* ============================================================
   PARTE B: Validación estructural y seguridad de los JSON
   ============================================================ */

const ESPERADOS = [
  { sufijo: 'correos', titulo: 'Correos de la app', cron: '*/2 * * * *', arranque: false },
  { sufijo: 'recordatorios', titulo: 'Recordatorios diarios', cron: '0 7 * * 1-6', arranque: true },
  { sufijo: 'resumen-semanal', titulo: 'Resumen semanal', cron: '0 15 * * 2', arranque: true },
  { sufijo: 'alerta-presupuesto', titulo: 'Alerta de presupuesto', cron: '0 8 * * *', arranque: true },
  { sufijo: 'archivar-fotos', titulo: 'Archivar fotos', cron: '0 2 * * *', arranque: false },
  { sufijo: 'copiar-sheets', titulo: 'Copia a Google Sheets', cron: '0 * * * *', arranque: false },
  { sufijo: 'alerta-fallas', titulo: 'Alerta de fallas', arranque: false }
];

const CREDS_VALIDAS = {
  microsoftOneDriveOAuth2Api: 'Microsoft OneDrive',
  httpCustomAuth: 'Robot de Firebase',
  gmailOAuth2: 'Gmail',
  microsoftOutlookOAuth2Api: 'Microsoft Outlook',
  googleSheetsOAuth2Api: 'Google Sheets',
  googleDriveOAuth2Api: 'Google Drive'
};

function leerFlujo(carpeta, esp, marca) {
  const archivo = `${marca.prefijoArchivo}${esp.sufijo}.json`;
  const texto = fs.readFileSync(path.join(carpeta, archivo), 'utf8');
  return { archivo, texto, flujo: JSON.parse(texto) };
}

function validarMarca({ archivo, texto, flujo }, esp, marca, verificarOrigen, proveedor = 'gmail') {
  const nombreOk = flujo.name === `${marca.nombre} · ${esp.titulo}`;
  const esSheets = esp.sufijo === 'copiar-sheets';
  const esFallas = esp.sufijo === 'alerta-fallas';
  const credsEsperadas = esp.sufijo === 'archivar-fotos' ? ['httpCustomAuth', 'microsoftOneDriveOAuth2Api'] : esSheets
    ? ['httpCustomAuth', 'googleSheetsOAuth2Api', 'googleDriveOAuth2Api']
    : ['httpCustomAuth', proveedor === 'outlook' ? 'microsoftOutlookOAuth2Api' : 'gmailOAuth2'];
  const credenciales = flujo.nodes.flatMap(n => Object.entries(n.credentials || {}));
  const credsOk = credenciales.every(([tipo, valor]) => credsEsperadas.includes(tipo)
    && valor.name === `${marca.nombre} · ${CREDS_VALIDAS[tipo]}` && !('id' in valor))
    && credsEsperadas.every(tipo => credenciales.some(([presente]) => presente === tipo));

  const prohibidos = marca.esReal
    ? ['Control · ', 'PEGA_AQUI_EL_ID_DEL_GOOGLE_SHEETS']
    : ['Control REAL'];
  if (marca.esReal && verificarOrigen) prohibidos.push('fir-app-control-d8494', 'github.io/demo-app-control');
  const encontrados = prohibidos.filter(fragmento => texto.includes(fragmento));

  const ajustes = flujo.nodes.find(n => n.id === 'ajustes')?.parameters?.assignments?.assignments || [];
  const sheetId = !marca.esReal && esSheets ? 'PEGA_AQUI_EL_ID_DEL_GOOGLE_SHEETS' : '';
  const ajustesOk = esFallas
    ? ajustes.find(a => a.name === 'correoAlertas')?.value === ''
      && ajustes.every(a => ['correoAlertas', 'proyecto', 'apiKeyPublica', 'remitente'].includes(a.name))
    : ajustes.find(a => a.name === 'destinoPrueba')?.value === ''
    && ajustes.find(a => a.name === 'sheetId')?.value === sheetId
    && ajustes.find(a => a.name === 'teamsWebhook')?.value === (esp.sufijo === 'correos' ? '' : undefined);
  const notas = flujo.nodes.filter(n => n.type === 'n8n-nodes-base.stickyNote');
  const notasOk = notas.length > 0 && notas.every(n => n.parameters.content.includes(flujo.name)
    && (!marca.esReal || esFallas || esp.sufijo === 'archivar-fotos' || n.parameters.content.includes('primero pon tu correo en `destinoPrueba`')));

  log(`Marca y ajustes: ${archivo}`, nombreOk && credsOk && encontrados.length === 0 && ajustesOk && notasOk,
    JSON.stringify({ nombreOk, credsOk, encontrados, ajustesOk, notasOk }));
}

const flujosCargados = {};

for (const esp of ESPERADOS) {
  const datos = leerFlujo(SALIDA, esp, MARCA);
  const { archivo, texto, flujo } = datos;
  flujosCargados[esp.sufijo] = flujo;
  validarMarca(datos, esp, MARCA, MARCA_CONFIG.esReal, PROVEEDOR_CONFIG);

  const nombres = new Set(flujo.nodes.map(n => n.name));
  const ids = new Set(flujo.nodes.map(n => n.id));
  const nodosUnicos = nombres.size === flujo.nodes.length && ids.size === flujo.nodes.length;

  let conOk = true;
  for (const [src, cfgCon] of Object.entries(flujo.connections || {})) {
    if (!nombres.has(src)) conOk = false;
    for (const rama of (cfgCon.main || [])) {
      for (const edge of (rama || [])) {
        if (!nombres.has(edge.node)) conOk = false;
      }
    }
  }

  let errorWireOk = true;
  for (const n of flujo.nodes) {
    if (n.onError === 'continueErrorOutput') {
      const errTargets = flujo.connections?.[n.name]?.main?.[1] || [];
      if (!errTargets.length) errorWireOk = false;
    }
  }

  const trigSched = flujo.nodes.find(n => n.type === 'n8n-nodes-base.scheduleTrigger');
  const exprs = (trigSched?.parameters?.rule?.interval || []).map(x => x.expression);
  const tieneManual = flujo.nodes.some(n => n.type === 'n8n-nodes-base.manualTrigger');
  const disparadorError = flujo.nodes.find(n => n.type === 'n8n-nodes-base.errorTrigger');
  const tieneArranque = flujo.nodes.some(n => n.type === 'n8n-nodes-base.n8nTrigger' && (n.parameters?.events || []).includes('init'));

  const ajNode = flujo.nodes.find(n => n.name === 'Ajustes (pon tus datos aquí)');
  const ajNombres = (ajNode?.parameters?.assignments?.assignments || []).map(a => a.name);
  const ajOk = (esp.cron ? ['urlApp', 'proyecto', 'apiKeyPublica', 'sheetId', 'destinoPrueba', 'remitente']
    : ['proyecto', 'apiKeyPublica', 'remitente', 'correoAlertas']).every(k => ajNombres.includes(k));

  const entrar = flujo.nodes.find(n => n.name === 'Entrar como robot');
  const entrarOk = entrar?.parameters?.authentication === 'genericCredentialType'
    && entrar?.parameters?.genericAuthType === 'httpCustomAuth'
    && entrar?.credentials?.httpCustomAuth?.name === `${MARCA.nombre} · Robot de Firebase`;

  const codes = flujo.nodes.filter(n => n.type === 'n8n-nodes-base.code');
  const codesOk = codes.length > 0 && codes.every(n => typeof n.notes === 'string' && n.notes.startsWith('Why Code:'));

  const gmails = flujo.nodes.filter(n => n.type === 'n8n-nodes-base.gmail');
  const outlooks = flujo.nodes.filter(n => n.type === 'n8n-nodes-base.microsoftOutlook');
  const unoSiCorreo = ['archivar-fotos', 'copiar-sheets'].includes(esp.sufijo) ? 0 : 1;
  const gmailsOk = PROVEEDOR_CONFIG === 'outlook'
    ? gmails.length === 0 && outlooks.length === unoSiCorreo && outlooks.every(n => n.typeVersion === 2
      && n.parameters.authentication === 'microsoftOutlookOAuth2Api' && n.parameters.toRecipients === '={{ $json.para }}')
    : outlooks.length === 0 && gmails.length === unoSiCorreo && gmails.every(n =>
    n.typeVersion === 2.1 && isDeepStrictEqual(n.parameters, {
      resource: 'message', operation: 'send', sendTo: '={{ $json.para }}',
      subject: '={{ $json.asunto }}', emailType: 'html', message: '={{ $json.html }}',
      options: { appendAttribution: false, senderName: "={{ $json.remitente || 'Control' }}" }
    }));

  // Sin secretos ni contraseñas (la apiKeyPublica de Firebase de config.js es pública y permitida).
  const textoSinApiPub = API_KEY_PUBLICA ? texto.split(API_KEY_PUBLICA).join('') : texto;
  const sinSecretos = !/password"\s*:\s*"[^"]+/i.test(textoSinApiPub)
    && !/GOCSPX-|ya29\.|-----BEGIN|AIza[0-9A-Za-z_-]{20,}/.test(textoSinApiPub)
    && !/Bearer\s+[A-Za-z0-9._-]{20,}/.test(textoSinApiPub);

  log(`JSON válido y seguro: ${archivo}`,
    flujo.settings?.timezone === 'America/Bogota'
    && flujo.settings?.executionOrder === 'v1'
    && flujo.active === false
    && nodosUnicos && conOk && errorWireOk
    && (esp.cron ? exprs.includes(esp.cron) && tieneManual && tieneArranque === esp.arranque && !disparadorError
      : !trigSched && !tieneManual && !tieneArranque && disparadorError?.typeVersion === 1
        && flujo.connections[disparadorError.name]?.main[0][0]?.node === ajNode.name)
    && ajOk && entrarOk && codesOk && gmailsOk && sinSecretos,
    JSON.stringify({
      nodosUnicos, conOk, errorWireOk, exprs, tieneManual, tieneArranque,
      ajOk, entrarOk, codesOk, gmailsOk, sinSecretos
    }));
}

// Al forzar la marca en la demo, el proyecto y la URL siguen saliendo del config.js de la demo.
const dirRevision = path.join(RAIZ, '_revisar');
fs.mkdirSync(dirRevision, { recursive: true });
const salidaReal = fs.mkdtempSync(path.join(dirRevision, 'prueba-marca-n8n-'));
execFileSync(process.execPath, [path.join(DIR_N8N, 'armar.mjs')], {
  env: { ...process.env, MARCA_N8N: 'real', CORREO_N8N: 'gmail', SALIDA_N8N: salidaReal },
  stdio: 'inherit'
});
const marcaReal = { nombre: 'Control REAL', prefijoArchivo: 'control-real-', esReal: true };
for (const esp of ESPERADOS) {
  validarMarca(leerFlujo(salidaReal, esp, marcaReal), esp, marcaReal, false);
}

const aliasT9 = { id: 'u9', correo: 'baja@example.test', alias: 'Persona retirada #9' };
const salidaT9 = JSON.stringify(L.construirTablasSheets({
  aliasRetiros: [aliasT9],
  compras: [{ id: 'c', pideUid: 'u9', pide: 'Nombre privado', autorizaCorreo: 'BAJA@example.test', autoriza: 'Nombre privado' }],
  solicitudes: [{ id: 's', pide: 'Texto manual' }],
  vehiculos: [{ id: 'v', conductor: 'Nombre privado', conductorCorreo: aliasT9.correo }]
}));
log('T9 Sheets usa UID y correo, conserva texto manual', salidaT9.includes(aliasT9.alias) && !salidaT9.includes('Nombre privado') && salidaT9.includes('Texto manual'));

const copiaConfig = fs.mkdtempSync(path.join(dirRevision, 'prueba-correo-n8n-'));
const n8nCopia = path.join(copiaConfig, 'automatizaciones', 'n8n');
fs.mkdirSync(n8nCopia, { recursive: true });
fs.copyFileSync(path.join(RAIZ, 'retiros.js'), path.join(copiaConfig, 'retiros.js'));
for (const archivo of ['armar.mjs', 'marca.mjs', 'logica.js']) {
  fs.copyFileSync(path.join(DIR_N8N, archivo), path.join(n8nCopia, archivo));
}
const configCopia = path.join(copiaConfig, 'config.js');
const sinAjustesCorreo = CONFIG_TXT.replace(/^\s*window\.N8N_(CORREO|REMITENTE)\s*=.*$/gm, '');
const envCopia = { ...process.env, MARCA_N8N: MARCA.esReal ? 'real' : 'demo' };
delete envCopia.CORREO_N8N;
delete envCopia.SALIDA_N8N;
const generarCopia = env => spawnSync(process.execPath, [path.join(n8nCopia, 'armar.mjs')], {
  env: { ...envCopia, ...env }, encoding: 'utf8'
});

fs.writeFileSync(configCopia, sinAjustesCorreo);
const sinConfig = generarCopia();
// Referencia con Gmail (sin ajustes de correo): contra ella se comparan los demás casos, use la app guardada Gmail u Outlook.
const flujosGmail = {};
if (sinConfig.status === 0) for (const esp of ESPERADOS) flujosGmail[esp.sufijo] = leerFlujo(n8nCopia, esp, MARCA).flujo;
const correoDe = flujo => flujo.nodes.find(n => ['n8n-nodes-base.gmail', 'n8n-nodes-base.microsoftOutlook'].includes(n.type));
const remitenteDe = flujo => flujo.nodes.find(n => n.id === 'ajustes').parameters.assignments.assignments.find(a => a.name === 'remitente').value;
log('Sin ajustes nuevos usa Gmail y remitente Control',
  sinConfig.status === 0 && ESPERADOS.every(esp => {
    const { flujo } = leerFlujo(n8nCopia, esp, MARCA);
    return remitenteDe(flujo) === 'Control'
      && (['archivar-fotos', 'copiar-sheets'].includes(esp.sufijo) ? !correoDe(flujo) : correoDe(flujo)?.type === 'n8n-nodes-base.gmail');
  }), sinConfig.stderr);

fs.writeFileSync(configCopia, sinAjustesCorreo + "\nwindow.N8N_CORREO = 'outlook';\nwindow.N8N_REMITENTE = 'Compras de prueba';\n");
const enConfig = generarCopia();
const [espCorreos] = ESPERADOS;
log('Lee Outlook desde config.js',
  enConfig.status === 0 && correoDe(leerFlujo(n8nCopia, espCorreos, MARCA).flujo)?.type === 'n8n-nodes-base.microsoftOutlook',
  enConfig.stderr);
const ganaEntorno = generarCopia({ CORREO_N8N: 'gmail' });
log('El entorno gana sobre config.js y el remitente llega a Ajustes',
  ganaEntorno.status === 0 && ESPERADOS.every(esp => {
    const { flujo } = leerFlujo(n8nCopia, esp, MARCA);
    return remitenteDe(flujo) === 'Compras de prueba'
      && isDeepStrictEqual(correoDe(flujo), correoDe(flujosGmail[esp.sufijo]));
  }), ganaEntorno.stderr);

fs.writeFileSync(configCopia, sinAjustesCorreo + "\nwindow.N8N_CORREO = 'gmail';\n");
const conOutlook = generarCopia({ CORREO_N8N: 'outlook' });
log('El generador termina con Outlook en el entorno', conOutlook.status === 0, conOutlook.stderr);
const flujosOutlook = {};
for (const esp of ESPERADOS) {
  const datos = leerFlujo(n8nCopia, esp, MARCA);
  const { flujo } = datos;
  flujosOutlook[esp.sufijo] = flujo;
  validarMarca(datos, esp, MARCA, false, 'outlook');
  const anterior = flujosGmail[esp.sufijo];
  const gmail = correoDe(anterior);
  const outlook = correoDe(flujo);
  log(`Proveedor Outlook y mismas salidas: ${esp.sufijo}`,
    !flujo.nodes.some(n => n.type === 'n8n-nodes-base.gmail')
    && (['archivar-fotos', 'copiar-sheets'].includes(esp.sufijo)
      ? !outlook && isDeepStrictEqual(flujo, anterior)
      : flujo.nodes.filter(n => n.type === 'n8n-nodes-base.microsoftOutlook').length === 1
        && outlook?.typeVersion === 2
        && isDeepStrictEqual(outlook.parameters, {
          authentication: 'microsoftOutlookOAuth2Api', resource: 'message', operation: 'send',
          toRecipients: '={{ $json.para }}', subject: '={{ $json.asunto }}', bodyContent: '={{ $json.html }}',
          additionalFields: { bodyContentType: 'html' }
        })
        && outlook.onError === gmail.onError && outlook.retryOnFail === gmail.retryOnFail
        && outlook.maxTries === gmail.maxTries && outlook.waitBetweenTries === gmail.waitBetweenTries
        && isDeepStrictEqual(flujo.connections, anterior.connections)));
}
const invalido = generarCopia({ CORREO_N8N: 'otro' });
log('Proveedor inválido falla con mensaje en español',
  invalido.status !== 0 && invalido.stderr.includes('debe ser gmail u outlook'));

/* ============================================================
   PARTE C: Ejecución en vm de los nodos Code de los flujos
   ============================================================ */

// C1. Flujo 1: control-correos.json (enviar, marcar enviado, reintento 3x y error).
{
  const flujo = flujosCargados.correos;
  const fsFalso = crearFirestoreFalso({
    ajustesApp: { seguridad: { personasPrueba: false } },
    usuarios: USUARIOS_BASE,
    proyectos: { 'PCN-01': { coordinadorCorreo: 'sara.proy@empresa.test' } },
    compras: {
      'co-101': { estado: 'por-proyecto', que: 'Botas originales', cantidad: 4, unidad: 'pares', valorAprox: 400000, proyectoId: 'PCN-01' },
      'co-102': { estado: 'pedido', que: 'Cascos', cantidad: 2, unidad: 'unidades', valorAprox: 120000 }
    },
    solicitudes: {
      'so-1': {
        estado: 'parcial', articulo: 'Guantes', pideCorreo: 'sara.proy@empresa.test',
        lineas: [{ articulo: 'Guantes', cantidad: 4, unidad: 'pares' }],
        entregas: [{ estado: 'parcial', entregado: 2 }]
      }
    },
    correos: {
      cr1: {
        tipo: 'compra-por-confirmar', paraCorreo: 'sara.proy@empresa.test',
        asunto: 'Asunto inventado', resumen: 'Resumen inventado.',
        filas: [{ articulo: 'Fila inventada', cantidad: '4 pares', valor: 400000 }], total: 400000,
        proyecto: 'Proyecto inventado', enlace: '#/inventario/compras/co-101',
        estado: 'pendiente', en: '2026-12-15T15:00:00.000Z', por: 'Fredy'
      },
      cr2: {
        tipo: 'compra-por-autorizar', paraCorreo: 'rol:coordcompras',
        asunto: 'Compra por autorizar · Cascos', resumen: 'Sara confirmó cascos.',
        filas: [], total: 120000, proyecto: 'PCN-01', enlace: '#/inventario/compras/co-102',
        estado: 'pendiente', en: '2026-12-15T15:05:00.000Z', por: 'Sara'
      },
      crMal: {
        tipo: 'compra-rechazada', paraCorreo: 'intruso@afuera.test',
        asunto: 'No sale', resumen: 'Inválido.', filas: [], total: 0,
        proyecto: '', enlace: '#/inventario/compras/co-103',
        estado: 'pendiente', en: '2026-12-15T15:06:00.000Z', por: 'Mauricio'
      }
    }
  });
  const original = fsFalso.base.correos.cr1;
  Object.assign(fsFalso.base.correos, {
    crTotal: { ...original, total: 1 },
    crEstado: { ...original, enlace: '#/inventario/compras/co-102', total: 120000 },
    crNoExiste: { ...original, enlace: '#/inventario/compras/co-faltante' },
    crEnlace: { ...original, enlace: '#/inventario/compras/../so-1' },
    crAjeno: { ...original, paraCorreo: 'nico.proy@empresa.test' }
  });
  const aj = { ...CFG_BASE, teamsWebhook: 'https://teams.example.test/webhook',
    _fechaPrueba: '2026-12-15T15:10:00.000Z' };
  const tok = { idToken: 'tok-robot-n8n' };

  const paraGmail = await ejecutarNodoCode(flujo, 'Leer cola y preparar correos', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok] }
  });
  const erroneos = ['crTotal', 'crEstado', 'crNoExiste', 'crEnlace', 'crAjeno'];
  log('VM descarta operaciones inválidas y reconstruye el contenido sin usar texto ni filas de la cola',
    erroneos.every(id => fsFalso.base.correos[id].estado === 'error' && fsFalso.base.correos[id].error === 'No coincide con la operación')
    && paraGmail[0]?.json.asunto.includes('Botas originales')
    && paraGmail[0]?.json.html.includes('4 pares')
    && ![paraGmail[0]?.json.asunto, paraGmail[0]?.json.texto, paraGmail[0]?.json.html].some(s => /inventad/i.test(s)));
  const inicial = paraGmail[1].json;
  const parcial = await ejecutarNodoCode(flujo, 'Marcar enviado en Firebase', {
    httpRequest: fsFalso.httpRequest,
    nodos: {
      'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok],
      'Leer cola y preparar correos': paraGmail
    },
    input: [{ json: { id: 'gm-parcial' }, pairedItem: { item: 1 } }]
  });
  const reanudar = await ejecutarNodoCode(flujo, 'Leer cola y preparar correos', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok] }
  });
  log('VM un envío parcial deja pendiente solo al destinatario que falta',
    fsFalso.base.correos.cr2.estado === 'pendiente' && reanudar.length === 2 &&
    !reanudar.some(it => it.json.envioId === inicial.envioId) && reanudar.some(it => it.json.para === USUARIOS_BASE.uJefe.correo));
  const marcados = await ejecutarNodoCode(flujo, 'Marcar enviado en Firebase', {
    httpRequest: fsFalso.httpRequest,
    nodos: {
      'Ajustes (pon tus datos aquí)': [aj],
      'Entrar como robot': [tok],
      'Leer cola y preparar correos': reanudar
    },
    input: [
      { json: { id: 'gm-1' }, pairedItem: { item: 0 } },
      { json: { id: 'gm-2' }, pairedItem: { item: 1 } }
    ]
  });
  log('VM control-correos: prepara ítems para Gmail, marca inválidos y luego marca enviados + estado',
    paraGmail.length === 3
    && paraGmail[0].json.para === 'sara.proy@empresa.test'
    && paraGmail[1].json.para === 'coord.compras@empresa.test'
    && fsFalso.base.correos.crMal.estado === 'error'
    && fsFalso.base.correos.cr1.estado === 'enviado' && fsFalso.base.correos.cr1.intentos === 1
    && fsFalso.base.correos.cr2.estado === 'enviado'
    && marcados[0].json.enviados === 2
    && fsFalso.base.estado.automatizaciones.correosEnviadosHoy === 2
    && fsFalso.base.estado.automatizaciones.correosError === 1 + erroneos.length,
    JSON.stringify({ n: paraGmail.length, cr1: fsFalso.base.correos.cr1, est: fsFalso.base.estado.automatizaciones }));
  log('VM el reintento parcial espera al último destinatario antes de avisar a Teams',
    parcial[0].json.comprasTeams.length === 0 && marcados[0].json.comprasTeams.length === 1);
  const trasReinicio = await ejecutarNodoCode(flujo, 'Leer cola y preparar correos', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [{ ...aj, _fechaPrueba: '2026-12-15T17:10:00.000Z' }], 'Entrar como robot': [tok] }
  });
  log('T11 · al volver tras dos horas, la cola no reenvía correos ya registrados',
    trasReinicio.length === 0 && fsFalso.base.correos.cr2.destinosEnviados?.length === 2);

  // Reintento 3 veces si Gmail falla.
  fsFalso.base.correos.crRetry = {
    tipo: 'pedido-entregado', paraCorreo: 'sara.proy@empresa.test',
    asunto: 'Pedido entregado', resumen: 'Guantes.', filas: [], total: 0,
    proyecto: 'PCN-01', enlace: '#/inventario/pedidos/so-1',
    estado: 'pendiente', en: '2026-12-15T16:00:00.000Z', por: 'Andrés'
  };
  const estadosRetry = [];
  for (let i = 1; i <= 3; i++) {
    const ajR = { ...CFG_BASE, _fechaPrueba: `2026-12-15T16:0${i * 2}:00.000Z` };
    const prepR = await ejecutarNodoCode(flujo, 'Leer cola y preparar correos', {
      httpRequest: fsFalso.httpRequest,
      nodos: { 'Ajustes (pon tus datos aquí)': [ajR], 'Entrar como robot': [tok] }
    });
    if (i === 1) log('VM reconstruye entrega parcial con la cantidad del pedido y el avance confirmado',
      prepR[0]?.json.asunto.includes('Entrega parcial') && prepR[0]?.json.html.includes('2 pares de 4 pares'));
    await ejecutarNodoCode(flujo, 'Marcar fallo de correo en Firebase', {
      httpRequest: fsFalso.httpRequest,
      nodos: {
        'Ajustes (pon tus datos aquí)': [ajR],
        'Entrar como robot': [tok],
        'Leer cola y preparar correos': prepR
      },
      input: [{ json: { error: { message: 'Cuota Gmail agotada' } }, pairedItem: { item: 0 } }]
    });
    estadosRetry.push(fsFalso.base.correos.crRetry.estado + ':' + fsFalso.base.correos.crRetry.intentos);
  }
  await ejecutarNodoCode(flujo, 'Registrar error en Firebase', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok] },
    input: [{ json: { error: { message: 'Fallo simulado de red' } } }]
  });
  log('VM control-correos: reintenta 3 veces en fallo de Gmail y Registrar error actualiza estado',
    estadosRetry.join(',') === 'pendiente:1,pendiente:2,error:3'
    && fsFalso.base.estado.automatizaciones.ultimoError === 'Fallo simulado de red',
    JSON.stringify({ estadosRetry, ult: fsFalso.base.estado.automatizaciones.ultimoError }));

  // Cola vacía -> devuelve [] y actualiza estado/automatizaciones.
  const fsVacio = crearFirestoreFalso({
    ajustesApp: { seguridad: { personasPrueba: false } },
    usuarios: USUARIOS_BASE,
    correos: {}
  });
  const vac = await ejecutarNodoCode(flujo, 'Leer cola y preparar correos', {
    httpRequest: fsVacio.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok] }
  });
  log('VM control-correos: con cola vacía devuelve [] y deja estado ok en Firestore',
    vac.length === 0 && fsVacio.base.estado?.automatizaciones?.corridas?.enviarCorreos?.estado === 'ok');
}

// Teams usa los datos verificados de la compra. Outlook identifica la entrada sin devolver un id de correo.
for (const activo of [false, true]) {
  const flujo = flujosOutlook.correos;
  const datos = crearFirestoreFalso({
    ajustesApp: { seguridad: { personasPrueba: false } },
    usuarios: USUARIOS_BASE,
    compras: {
      'co-10': { estado: 'pedido', que: 'Cascos', pide: 'Sara', valorAprox: 120000 },
      'co-20': { estado: 'por-gerente', que: 'Botas', pide: 'Ana', valorAprox: 200000 }
    },
    correos: {
      cr1: {
        tipo: 'compra-por-autorizar', paraCorreo: 'rol:coordcompras', enlace: '#/inventario/compras/co-10',
        total: 120000, estado: 'pendiente', en: '2026-12-15T15:00:00Z'
      },
      cr2: {
        tipo: 'compra-por-gerente', paraCorreo: 'rol:gerente-general', enlace: '#/inventario/compras/co-20',
        total: 200000, estado: 'pendiente', en: '2026-12-15T15:01:00Z'
      },
      cr3: {
        tipo: 'aviso-general', paraCorreo: USUARIOS_BASE.uJefe.correo,
        asunto: 'Aviso de prueba', estado: 'pendiente', en: '2026-12-15T15:02:00Z'
      }
    }
  });
  const aj = { ...CFG_BASE, teamsWebhook: activo ? ' https://teams.example.test/webhook ' : '',
    _fechaPrueba: '2026-12-15T15:10:00Z' };
  const nodos = { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [{ idToken: 'prueba' }] };
  const preparados = await ejecutarNodoCode(flujo, 'Leer cola y preparar correos', {
    httpRequest: datos.httpRequest, nodos
  });
  const correo = correoDe(flujo);
  const marcarOk = flujo.connections[correo.name].main[0][0].node;
  const marcados = await ejecutarNodoCode(flujo, marcarOk, {
    httpRequest: datos.httpRequest,
    nodos: { ...nodos, 'Leer cola y preparar correos': preparados },
    input: preparados.map((_, item) => ({ json: { success: true }, pairedItem: { item } }))
  });
  const prepararTeams = flujo.connections[marcarOk].main[0][0].node;
  const enviarTeams = flujo.connections[prepararTeams].main[0][0].node;
  const http = flujo.nodes.find(n => n.name === enviarTeams);
  const tarjetas = await ejecutarNodoCode(flujo, prepararTeams, { input: marcados });
  const llamadas = tarjetas.map(tarjeta => ({
    method: http.parameters.method,
    url: vm.runInNewContext(http.parameters.url.slice(3, -2), {
      $: nombre => ({ first: () => ({ json: nodos[nombre][0] }) })
    }),
    json: vm.runInNewContext(http.parameters.jsonBody.slice(3, -2), { $json: tarjeta.json })
  }));

  log(activo ? 'Teams hace un POST por compra elegible, aunque haya varios destinatarios' : 'Teams vacío no hace llamadas',
    preparados.length === 4 && Object.values(datos.base.correos).every(c => c.estado === 'enviado')
    && (activo
      ? llamadas.length === 2 && llamadas.every(({ method, url, json }, i) => {
        const { contentType, contentUrl, content } = json.attachments[0];
        const valores = content.body[0].facts.map(f => f.value).join(' ');
        const [producto, total, solicitante, id] = i === 0
          ? ['Cascos', '120.000', 'Sara', 'co-10']
          : ['Botas', '200.000', 'Ana', 'co-20'];
        return method === 'POST' && url === aj.teamsWebhook.trim() && json.type === 'message'
          && contentType === 'application/vnd.microsoft.card.adaptive' && contentUrl === null
          && [producto, total, solicitante].every(v => valores.includes(v))
          && content.actions.length === 1 && content.actions[0].type === 'Action.OpenUrl'
          && content.actions[0].title === 'Revisar en la app'
          && content.actions[0].url === L.normalizarUrl(aj.urlApp, '#/inventario/compras/' + id);
      })
      : llamadas.length === 0));

  if (activo) {
    const errorTargets = flujo.connections[enviarTeams].main[1];
    const antes = JSON.stringify(datos.base);
    const registrado = await ejecutarNodoCode(flujo, errorTargets[0].node, {
      httpRequest: datos.httpRequest,
      input: [{ json: { error: 'El webhook respondió 500' } }]
    });
    log('Un fallo de Teams se registra en n8n sin alterar Firebase ni marcar el correo como fallido',
      http.onError === 'continueErrorOutput' && errorTargets.length === 1
      && !flujo.connections[errorTargets[0].node] && JSON.stringify(datos.base) === antes
      && registrado[0].json.fallos === 1 && registrado[0].json.error.includes('Teams'));
  }
}

// C2. Flujo 2: control-recordatorios.json (PC apagado a las 7 a. m. -> corre a las 10:15 a. m. y no repite).
{
  const flujo = flujosCargados.recordatorios;
  const fsFalso = crearFirestoreFalso({
    ajustesApp: { seguridad: { personasPrueba: false } },
    usuarios: USUARIOS_BASE,
    proyectos: { 'PCN-01': { codigo: 'PCN-01', nombre: 'Campo Norte', coordinadorCorreo: 'sara.proy@empresa.test', estado: 'activo' } },
    compras: {
      co1: { estado: 'por-proyecto', proyectoId: 'PCN-01', que: 'Botas', valorAprox: 200000, fechaPedido: '2026-12-10', historial: [{ fecha: '2026-12-12T12:00:00Z' }] }
    },
    solicitudes: { so1: { estado: 'pendiente', articulo: 'Guantes', pide: 'Sara', fecha: '2026-12-12T14:00:00Z' } },
    articulos: { ar1: { nombre: 'Chalecos', bodega: 'Riohacha', cantidad: 1, minimo: 3 } }
  });
  const tok = { idToken: 'tok-robot-n8n' };
  const antes = await ejecutarNodoCode(flujo, 'Preparar recordatorios diarios', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [{ ...CFG_BASE, _fechaPrueba: '2026-12-15T11:30:00.000Z' }], 'Entrar como robot': [tok] }
  });
  const aj1015 = { ...CFG_BASE, _fechaPrueba: '2026-12-15T15:15:00.000Z' }; // 10:15 a. m. Col
  const salida = await ejecutarNodoCode(flujo, 'Preparar recordatorios diarios', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj1015], 'Entrar como robot': [tok] }
  });
  await ejecutarNodoCode(flujo, 'Registrar estado de recordatorios', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj1015], 'Entrar como robot': [tok] },
    input: salida.map((_, i) => ({ json: { id: 'gm-' + i } }))
  });
  const repetido = await ejecutarNodoCode(flujo, 'Preparar recordatorios diarios', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [{ ...CFG_BASE, _fechaPrueba: '2026-12-15T19:00:00.000Z' }], 'Entrar como robot': [tok] }
  });
  log('VM control-recordatorios: recupera si el PC estuvo apagado y no repite el mismo día',
    antes.length === 0
    && salida.length === 3
    && fsFalso.base.estado.automatizaciones.corridas.recordatoriosDiarios.dia === '2026-12-15'
    && repetido.length === 0,
    JSON.stringify({ antes: antes.length, salida: salida.length, repetido: repetido.length }));
}

// C3. Flujo 3: control-resumen-semanal.json.
{
  const flujo = flujosCargados['resumen-semanal'];
  const fsFalso = crearFirestoreFalso({
    ajustesApp: { seguridad: { personasPrueba: false } },
    usuarios: USUARIOS_BASE,
    proyectos: {
      'PCN-01': { codigo: 'PCN-01', nombre: 'Campo Norte', coordinadorCorreo: 'sara.proy@empresa.test', estado: 'activo', presupuesto: 1000000 },
      'PRA-02': { codigo: 'PRA-02', nombre: 'Proyecto Sur', coordinadorCorreo: 'nico.proy@empresa.test', estado: 'campo', presupuesto: 2000000 },
      'PSN-03': { codigo: 'PSN-03', nombre: 'Proyecto sin perfil', coordinadorCorreo: 'sin.perfil@empresa.test', estado: 'activo' }
    },
    compras: { c1: { estado: 'comprado', proyectoId: 'PCN-01', valorReal: 300000, fechaPedido: '2026-12-10', fechaCompra: '2026-12-11' } },
    solicitudes: {},
    movimientos: {},
    articulos: {}
  });
  const tok = { idToken: 'tok-robot-n8n' };
  const ajMar = { ...CFG_BASE, _fechaPrueba: '2026-12-15T22:00:00.000Z' }; // Martes 5:00 p. m. Col
  const salida = await ejecutarNodoCode(flujo, 'Preparar resumen semanal', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [ajMar], 'Entrar como robot': [tok] }
  });
  await ejecutarNodoCode(flujo, 'Registrar estado del resumen', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [ajMar], 'Entrar como robot': [tok], 'Preparar resumen semanal': salida },
    input: salida.map((_, i) => ({ json: { id: 'gm-' + i } }))
  });
  const repetido = await ejecutarNodoCode(flujo, 'Preparar resumen semanal', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [{ ...CFG_BASE, _fechaPrueba: '2026-12-15T23:00:00.000Z' }], 'Entrar como robot': [tok] }
  });
  log('VM control-resumen-semanal: arma 5 correos en martes, actualiza estado y no repite',
    salida.length === 5
    && fsFalso.base.estado.automatizaciones.corridas.resumenSemanal.estado === 'ok'
    && /destinatario sin permiso.*PSN-03/.test(fsFalso.base.estado.automatizaciones.corridas.resumenSemanal.detalle)
    && repetido.length === 0,
    JSON.stringify({ n: salida.length, repetido: repetido.length }));
}

// C4. Flujo 4: control-alerta-presupuesto.json.
{
  const flujo = flujosCargados['alerta-presupuesto'];
  const fsFalso = crearFirestoreFalso({
    ajustesApp: { seguridad: { personasPrueba: false } },
    usuarios: USUARIOS_BASE,
    proyectos: {
      'PCN-01': { codigo: 'PCN-01', nombre: 'Campo Norte', coordinadorCorreo: 'sara.proy@empresa.test', estado: 'activo', presupuesto: 1000000 }
    },
    compras: { c1: { estado: 'comprado', proyectoId: 'PCN-01', valorReal: 850000 } },
    movimientos: {},
    alertas: {}
  });
  const tok = { idToken: 'tok-robot-n8n' };
  const aj = { ...CFG_BASE, _fechaPrueba: '2026-12-15T14:00:00.000Z' }; // 9:00 a. m. Col
  const salida1 = await ejecutarNodoCode(flujo, 'Evaluar alertas de presupuesto', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok] }
  });
  await ejecutarNodoCode(flujo, 'Guardar alertas y estado', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok], 'Evaluar alertas de presupuesto': salida1 },
    input: salida1.map((_, i) => ({ json: { id: 'gm-' + i }, pairedItem: { item: i } }))
  });
  const salida2 = await ejecutarNodoCode(flujo, 'Evaluar alertas de presupuesto', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [{ ...CFG_BASE, _fechaPrueba: '2026-12-16T14:00:00.000Z' }], 'Entrar como robot': [tok] }
  });
  log('VM control-alerta-presupuesto: avisa 80 %, guarda en colección alertas y no repite al día siguiente',
    salida1.length === 3
    && !!fsFalso.base.alertas['presupuesto_PCN-01_80']
    && salida2.length === 0
    && fsFalso.base.estado.automatizaciones.corridas.alertaPresupuesto.estado === 'ok');

  // Salto directo a 105 % sin alerta 80 % previa -> guarda 100 % y 80 %.
  const fsSalto = crearFirestoreFalso({
    ajustesApp: { seguridad: { personasPrueba: false } },
    usuarios: USUARIOS_BASE,
    proyectos: {
      'PRA-02': { codigo: 'PRA-02', nombre: 'Proyecto Sur', coordinadorCorreo: 'nico.proy@empresa.test', estado: 'activo', presupuesto: 500000 }
    },
    compras: { c1: { estado: 'comprado', proyectoId: 'PRA-02', valorReal: 550000 } },
    movimientos: {},
    alertas: {}
  });
  const sal100 = await ejecutarNodoCode(flujo, 'Evaluar alertas de presupuesto', {
    httpRequest: fsSalto.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok] }
  });
  await ejecutarNodoCode(flujo, 'Guardar alertas y estado', {
    httpRequest: fsSalto.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok], 'Evaluar alertas de presupuesto': sal100 },
    input: sal100.map((_, i) => ({ json: { id: 'gm-' + i }, pairedItem: { item: i } }))
  });
  log('VM control-alerta-presupuesto: al saltar directo a >= 100 % guarda alertas 100 y 80',
    sal100.length === 3
    && !!fsSalto.base.alertas['presupuesto_PRA-02_100']
    && !!fsSalto.base.alertas['presupuesto_PRA-02_80']);

  const fsSinPermiso = crearFirestoreFalso({
    ajustesApp: { seguridad: { personasPrueba: false } },
    usuarios: { uProy1: { ...USUARIOS_BASE.uProy1, activo: false } },
    proyectos: { 'PCN-01': { coordinadorCorreo: 'sara.proy@empresa.test', presupuesto: 100 } },
    compras: { c1: { estado: 'comprado', proyectoId: 'PCN-01', valorReal: 85 } }
  });
  const sinPermiso = await ejecutarNodoCode(flujo, 'Evaluar alertas de presupuesto', {
    httpRequest: fsSinPermiso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok] }
  });
  log('VM control-alerta-presupuesto: registra la omisión aun cuando no sale ningún correo',
    sinPermiso.length === 0 && /destinatario sin permiso.*PCN-01/.test(fsSinPermiso.base.estado.automatizaciones.corridas.alertaPresupuesto.detalle));
}

// C5. Flujo 5: control-copiar-sheets.json (todos los nodos Code en cadena).
{
  const flujo = flujosCargados['copiar-sheets'];
  const dbSheets = {};
  for (const [col, arr] of Object.entries(COLECCIONES_SHEETS)) {
    dbSheets[col] = Object.fromEntries(arr.map(x => [x.id, x]));
  }
  const fsFalso = crearFirestoreFalso(dbSheets);
  const tok = { idToken: 'tok-robot-n8n' };
  const aj = { ...CFG_BASE, _fechaPrueba: '2026-12-15T20:00:00.000Z' };

  const outTablas = await ejecutarNodoCode(flujo, 'Leer Firebase y armar tablas', {
    httpRequest: fsFalso.httpRequest,
    nodos: { 'Ajustes (pon tus datos aquí)': [aj], 'Entrar como robot': [tok] }
  });
  const outPrep = await ejecutarNodoCode(flujo, 'Preparar pestañas y valores', {
    nodos: { 'Leer Firebase y armar tablas': outTablas },
    input: [{ json: { sheets: [{ properties: { title: 'Proyectos' } }] } }]
  });
  const outCarp = await ejecutarNodoCode(flujo, 'Resolver carpeta de historial', {
    nodos: { 'Ajustes (pon tus datos aquí)': [aj] },
    input: [{ json: { files: [{ id: 'carp-hist-1', name: 'Control - Historial' }] } }]
  });
  const viejos = Array.from({ length: 32 }, (_, i) => ({ id: 'h-' + (i + 1), name: `Historial 2026-11-${String(i + 1).padStart(2, '0')}` }));
  const outEval = await ejecutarNodoCode(flujo, 'Evaluar historial diario', {
    nodos: { 'Leer Firebase y armar tablas': outTablas, 'Resolver carpeta de historial': outCarp },
    input: [{ json: { files: viejos } }]
  });
  const outReg = await ejecutarNodoCode(flujo, 'Preparar limpieza y registro', {
    nodos: {
      'Leer Firebase y armar tablas': outTablas,
      'Preparar pestañas y valores': outPrep,
      'Evaluar historial diario': outEval
    }
  });
  const outBorrar = await ejecutarNodoCode(flujo, 'Listar historiales a borrar', {
    nodos: { 'Preparar limpieza y registro': outReg }
  });
  const outEst = await ejecutarNodoCode(flujo, 'Registrar estado de Sheets', {
    httpRequest: fsFalso.httpRequest,
    nodos: {
      'Ajustes (pon tus datos aquí)': [aj],
      'Entrar como robot': [tok],
      'Preparar limpieza y registro': outReg
    }
  });

  log('VM control-copiar-sheets: arma 11 pestañas, detecta 11 faltantes, rota 30 historiales y guarda estado',
    outTablas[0].json.totalFilas === 11
    && outPrep[0].json.hayFaltantes === true && outPrep[0].json.faltantes.length === 11
    && outPrep[0].json.registroEsNuevo === true
    && outCarp[0].json.carpetaId === 'carp-hist-1' && outCarp[0].json.necesitaCrear === false
    && outEval[0].json.crearCopia === true && outBorrar.length === 3
    && outReg[0].json.appendBody.values.length === 2
    && outEst[0].json.ok === true
    && fsFalso.base.estado.automatizaciones.corridas.copiarASheets.estado === 'ok',
    JSON.stringify({
      faltantes: outPrep[0].json.faltantes.length,
      borrar: outBorrar.length,
      est: fsFalso.base.estado.automatizaciones.corridas.copiarASheets
    }));

  // Rama de carpeta nueva (Drive sin carpeta) + validación de sheetId faltante.
  const outCarpNueva = await ejecutarNodoCode(flujo, 'Resolver carpeta de historial', {
    nodos: { 'Ajustes (pon tus datos aquí)': [aj] },
    input: [{ json: { files: [] } }]
  });
  const outEvalNueva = await ejecutarNodoCode(flujo, 'Evaluar historial diario', {
    nodos: {
      'Leer Firebase y armar tablas': outTablas,
      'Resolver carpeta de historial': outCarpNueva,
      'Crear carpeta de historial': [{ json: { id: 'carp-creada-99', name: 'Control - Historial' } }]
    },
    input: [{ json: { files: [] } }]
  });
  let errSinSheet = '';
  const sheetId = flujo.nodes.find(n => n.id === 'ajustes').parameters.assignments.assignments
    .find(a => a.name === 'sheetId').value;
  try {
    await ejecutarNodoCode(flujo, 'Leer Firebase y armar tablas', {
      httpRequest: fsFalso.httpRequest,
      nodos: { 'Ajustes (pon tus datos aquí)': [{ ...aj, sheetId }], 'Entrar como robot': [tok] }
    });
  } catch (e) {
    errSinSheet = e.message;
  }
  log('VM control-copiar-sheets: maneja carpeta nueva en Drive y avisa si falta sheetId',
    outCarpNueva[0].json.necesitaCrear === true
    && outEvalNueva[0].json.carpetaId === 'carp-creada-99'
    && outEvalNueva[0].json.cuerpoCopia.parents[0] === 'carp-creada-99'
    && /sheetId/i.test(errSinSheet));
}

// T10. Datos sintéticos y Graph simulado, incluidos dos JPEG de igual tamaño y distinto contenido.
{
  const flujo = flujosCargados['archivar-fotos'];
  const campos = flujo.nodes.find(n => n.id === 'ajustes').parameters.assignments.assignments;
  const valor = k => campos.find(v => v.name === k)?.value;
  log('Archivo apagado, sin destino, usa binario y descarga', valor('raizFotos') === '' && valor('registroPrueba') === ''
    && valor('activarArchivo') === false && valor('diasFotos') === 60
    && flujo.nodes.find(n => n.id === 'subir').parameters.binaryData && flujo.nodes.find(n => n.id === 'bajar').parameters.operation === 'download');
  const aj = { proyecto: 'demo', raizFotos: 'Control/Vehiculos', diasFotos: 60, _fechaPrueba: '2026-12-18T01:00:00Z' };
  const nodos = { 'Ajustes (pon tus datos aquí)': aj, 'Entrar como robot': { idToken: 'simulado' } };
  const foto = 'data:image/jpeg;base64,/9j/4AAQ';
  const fotos = Object.fromEntries(['frente','atras','izquierda','derecha','llantas'].map(k => [k, foto]));
  const fecha = '2026-01-02T01:00:00Z';
  const docs = { entregas: [{ tipo: 'salida', fotos }], novedades: [{ foto }, { foto, servidorEn: '2026-10-19T01:00:00Z' }],
    tanqueos: [{ foto: { archivada: true } }, { foto, servidorEn: '2026-12-17T00:00:00Z' }] };
  const escrituras = [];
  const httpRequest = async o => {
    if (o.method === 'GET') return { statusCode: 404 };
    if (o.method === 'PATCH') {
      if (!o.url.includes('estado/')) escrituras.push(o);
      return { updateTime: fecha };
    }
    const col = o.body.structuredQuery.from[0].collectionId;
    return docs[col].map((d, i) => ({ document: { name: col + '/id' + i, fields: L.codificarMapa({ placa: 'ABC 123', fecha, ...d }), updateTime: fecha } }));
  };
  const run = (nombre, input = [], helpers = {}) => ejecutarNodoCode(flujo, nombre, { httpRequest, nodos, input, helpers });
  const lista = nodos['Seleccionar fotos'] = await run('Seleccionar fotos');
  log('VM respeta servidorEn, límite estricto, fecha local y referencias', lista.length === 6
    && lista[0].json.ruta === 'Control/Vehiculos/ABC 123/2026-01-01_salida_id0/frente.jpg' && !escrituras.length);
  const okFotos = [];
  for (const item of lista) {
    nodos['Foto actual'] = await run('Foto actual', [item]);
    nodos['Identificar carpeta'] = await run('Identificar carpeta', [{ body: { id: 'p', folder: {}, name: item.json.carpeta } }]);
    const bin = await run('Preparar JPEG', [], { prepareBinaryData: b => b });
    nodos['Identificar archivo'] = await run('Identificar archivo', [{ id: 'a', parentReference: { id: 'p' }, name: item.json.nombre,
      file: {}, size: 6, webUrl: 'https://demo.sharepoint.com/foto.jpg' }]);
    okFotos.push(...await run('Comparar bytes', [], { getBinaryDataBuffer: () => bin[0].binary.data }));
  }
  let rechazo = false;
  try { await run('Comparar bytes', [], { getBinaryDataBuffer: () => Buffer.alloc(6) }); } catch (e) { rechazo = /distinta/.test(e.message); }
  const fallo = await run('Conservar original');
  const [parcial] = await run('Guardar registros completos', [...okFotos.slice(0, 4), ...fallo]);
  log('VM copia distinta o incompleta conserva todo', rechazo && !escrituras.length && parcial.json.errores === 2);
  const [total] = await run('Guardar registros completos', okFotos);
  log('VM solo actualiza fotos verificadas juntas y en la versión leída', escrituras.length === 2 && total.json.fotos === 6
    && total.json.pendientesBytes === 2 * foto.length && total.json.bytesJPEG === 36
    && escrituras.every(o => o.url.includes('currentDocument.updateTime=') && Object.keys(o.body.fields).length === 1)
    && L.decodificarMapa(escrituras[0].body.fields).fotos.llantas.archivada === true);
  const conflicto = await ejecutarNodoCode(flujo, 'Guardar registros completos', {
    nodos, input: okFotos, httpRequest: async o => {
      if (o.url.includes('entregas/')) throw new Error('412');
      return { updateTime: fecha };
    }
  });
  log('VM versión cambiada deja la entrega y cuenta solo la novedad', conflicto[0].json.errores === 1
    && conflicto[0].json.fotos === 1 && conflicto[0].json.pendientesBytes === 7 * foto.length);
  let paginas = 0;
  const lecturas = async o => {
    if (o.method === 'GET') return { statusCode: 404 };
    const q = o.body.structuredQuery;
    if (q.from[0].collectionId !== 'entregas') return [];
    const inicio = paginas * 8;
    if (q.limit !== 8 || q.orderBy[0].direction !== 'DESCENDING'
      || (paginas && q.startAt.values[0].referenceValue !== 'entregas/id' + (4001 - inicio))) throw new Error('Cursor incorrecto');
    paginas++;
    return Array.from({ length: 8 }, (_, i) => ({ document: { name: 'entregas/id' + (4000 - inicio - i), fields: {} } }));
  };
  const lote = await L.buscarFotos(lecturas, aj, 'simulado', new Date());
  log('Archivo limita el recorrido y conserva el punto de continuación', paginas === 375 && lote.resumen.parcial
    && !lote.resumen.errores && lote.resumen.cursores.entregas === 'entregas/id1001');
  const unico = await L.buscarFotos(async o => {
    if (o.method === 'GET') return { statusCode: 404 };
    const q = o.body.structuredQuery;
    if (q.where.fieldFilter.value.referenceValue.endsWith('/novedades/id0')) return (await httpRequest(o)).slice(0, 1);
    throw new Error('Sin filtro');
  }, { ...aj, registroPrueba: 'novedades/id0' }, 'simulado', new Date(aj._fechaPrueba));
  log('Prueba individual consulta solo el ID elegido', unico.fotos.length === 1 && unico.resumen.parcial
    && unico.fotos[0].registro === 'novedades/id0' && !unico.resumen.errores);
}

{
  const flujo = flujosCargados['alerta-fallas'];
  log('T11 · los flujos vigilados registran el resultado antes de marcar la ejecución fallida',
    Object.entries(flujosCargados).filter(([k]) => k !== 'alerta-fallas').every(([k, vigilado]) => {
      const marcar = vigilado.nodes.find(n => n.id === 'marcar-falla');
      const origen = vigilado.nodes.find(n => n.id === (k === 'archivar-fotos' ? 'hubo-fallas' : 'registrar-error'));
      return marcar?.type === 'n8n-nodes-base.stopAndError'
        && vigilado.connections[origen?.name]?.main[0].some(n => n.node === marcar.name);
    }));
  const evento = {
    workflow: { id: 'flujo-1', name: flujosCargados.correos.name },
    execution: { stoppedAt: '2026-12-15T15:15:00Z', error: {
      message: 'HTTP 503: Compra Cascos para ana@example.test', stack: 'Detalles privados'
    } }
  };
  const aj = { ...CFG_BASE, correoAlertas: 'soporte@example.test' };
  const preparar = (correoAlertas, origen = evento) => ejecutarNodoCode(flujo, 'Preparar alerta', {
    input: [{ ...aj, correoAlertas }], nodos: { 'Error Trigger': origen }
  });
  const [alerta] = await preparar(aj.correoAlertas);
  log('T11 · ajuste vacío apaga la alerta y el mensaje conserva solo datos técnicos',
    !(await preparar(' ')).length && !(await preparar(aj.correoAlertas, { ...evento, workflow: { id: 'otro', name: 'Otro' } })).length
    && alerta?.json.para === aj.correoAlertas && alerta.json.asunto.includes(flujosCargados.correos.name)
    && /10:15.*código 503/.test(alerta.json.html) && !/Cascos|ana@example|privados/.test(alerta.json.html));
  log('T11 · la alerta se excluye a sí misma y acepta Telegram solo en la demo',
    !(await preparar(aj.correoAlertas, { ...evento, workflow: { id: 'alerta', name: flujo.name } })).length
    && !!(await preparar(aj.correoAlertas, { ...evento,
      workflow: { id: 'telegram', name: 'Control · Resumen a Telegram (laboratorio)' } })).length === !MARCA.esReal);
  const falso = crearFirestoreFalso();
  const reservar = () => ejecutarNodoCode(flujo, 'Reservar alerta por una hora', {
    httpRequest: falso.httpRequest, input: [{ idToken: 'simulado' }],
    nodos: { 'Ajustes (pon tus datos aquí)': aj, 'Preparar alerta': [alerta] }
  });
  const resultados = await Promise.all([reservar(), reservar()]);
  const cliente = L.crearClienteFirestore(falso.httpRequest, aj.proyecto, 'simulado');
  await L.registrarEstadoFs(cliente, 'enviarCorreos', 'ok', '', {}, new Date());
  log('T11 · dos fallos simultáneos reservan un solo correo y una corrida normal conserva la reserva',
    resultados.flat().length === 1 && !(await reservar()).length && !!falso.base.estado.automatizaciones.corridas.enviarCorreos);
  const despues = new Date(Date.now() + 3600000);
  log('T11 · otro flujo tiene su propio límite y el primero vuelve a poder avisar al pasar una hora',
    await cliente.reservarAlertaFalla('otro-flujo', new Date()) && await cliente.reservarAlertaFalla('flujo-1', despues));
}

console.log(`\n${ok} bien, ${mal} mal.`);
process.exit(mal ? 1 : 0);
