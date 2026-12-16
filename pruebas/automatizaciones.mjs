// Pruebas sin Google de automatizaciones/Codigo.gs en vm de Node (Firestore, Gmail, Sheets y Drive falsos).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const codigo = fs.readFileSync(path.join(RAIZ, 'automatizaciones', 'Codigo.gs'), 'utf8');

let ok = 0, mal = 0;
const log = (t, bien, extra) => {
  if (bien) ok++; else mal++;
  console.log(`${bien ? 'OK   ' : 'FALLA'} ${t}${!bien && extra != null ? '\n      ' + extra : ''}`);
};

function codificarValor(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(codificarValor) } };
  if (typeof v === 'object') return { mapValue: { fields: codificarMapa(v) } };
  return { stringValue: String(v) };
}
function codificarMapa(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v !== undefined) fields[k] = codificarValor(v);
  }
  return fields;
}
function decodificarValor(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodificarValor);
  if ('mapValue' in v) return decodificarMapa(v.mapValue.fields || {});
  return null;
}
function decodificarMapa(fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields || {})) out[k] = decodificarValor(v);
  return out;
}

function crearEscenario({ props = {}, db = {}, fallarGmail = 0, archivosHistorial = [] } = {}) {
  const base = structuredClone(db);
  const enviados = [];
  const hojas = new Map();
  const carpetas = new Map();
  const archivos = archivosHistorial.map(nombre => ({ nombre, trashed: false }));
  const carpetaDef = {
    id: 'folder-hist',
    nombre: 'Control - Historial',
    getFiles() {
      const vivos = archivos.filter(a => !a.trashed).map(a => ({
        getName: () => a.nombre,
        setTrashed: v => { a.trashed = Boolean(v); }
      }));
      let i = 0;
      return { hasNext: () => i < vivos.length, next: () => vivos[i++] };
    }
  };
  carpetas.set(carpetaDef.nombre, carpetaDef);

  const triggers = [];
  const logs = [];
  let fallosRestantes = fallarGmail;

  const crearHoja = nombre => {
    const h = {
      nombre,
      filas: [],
      clearContents() { this.filas = []; },
      getRange(r, c, nr, nc) {
        return {
          setValues: matriz => {
            if (r === 1 && c === 1) h.filas = matriz.map(row => row.slice());
            else {
              for (let i = 0; i < nr; i++) {
                h.filas[r - 1 + i] = h.filas[r - 1 + i] || [];
                for (let j = 0; j < nc; j++) h.filas[r - 1 + i][c - 1 + j] = matriz[i][j];
              }
            }
          }
        };
      },
      appendRow(fila) { this.filas.push(fila.slice()); }
    };
    hojas.set(nombre, h);
    return h;
  };

  const libro = {
    getName: () => 'Control - Demo Sheets',
    getSheetByName: n => hojas.get(n) || null,
    insertSheet: n => crearHoja(n)
  };

  const PROY = props.PROYECTO || 'fir-app-control-d8494';
  const prefijoDoc = `projects/${PROY}/databases/(default)/documents/`;

  const UrlFetchApp = {
    fetch(url, opts = {}) {
      if (url.includes('signInWithPassword')) {
        const body = JSON.parse(opts.payload || '{}');
        const bien = body.email === (props.CORREO_ROBOT || 'robot.automatizaciones@example.com')
          && body.password === (props.CLAVE_ROBOT || 'clave-robot-demo');
        return {
          getResponseCode: () => (bien ? 200 : 400),
          getContentText: () => JSON.stringify(bien ? { idToken: 'tok-robot-f4' } : { error: { message: 'INVALID_PASSWORD' } })
        };
      }
      const u = new URL(url);
      const idx = u.pathname.indexOf('/documents/');
      const rel = decodeURIComponent(u.pathname.slice(idx + '/documents/'.length));
      const partes = rel.split('/').filter(Boolean);
      const metodo = String(opts.method || 'get').toLowerCase();

      if (metodo === 'get' && partes.length === 1) {
        const col = partes[0];
        const docs = Object.entries(base[col] || {}).map(([id, data]) => ({
          name: `${prefijoDoc}${col}/${id}`,
          fields: codificarMapa(data)
        }));
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ documents: docs }) };
      }
      if (metodo === 'get' && partes.length === 2) {
        const [col, id] = partes;
        const data = (base[col] || {})[id];
        if (!data) return { getResponseCode: () => 404, getContentText: () => JSON.stringify({ error: { code: 404 } }) };
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ name: `${prefijoDoc}${col}/${id}`, fields: codificarMapa(data) }) };
      }
      if (metodo === 'patch' && partes.length === 2) {
        const [col, id] = partes;
        const body = JSON.parse(opts.payload || '{}');
        const nuevos = decodificarMapa(body.fields || {});
        const mask = u.searchParams.getAll('updateMask.fieldPaths');
        base[col] = base[col] || {};
        if (mask.length && base[col][id]) {
          const cur = Object.assign({}, base[col][id]);
          mask.forEach(k => { cur[k] = nuevos[k]; });
          base[col][id] = cur;
        } else {
          base[col][id] = nuevos;
        }
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ name: `${prefijoDoc}${col}/${id}`, fields: codificarMapa(base[col][id]) }) };
      }
      return { getResponseCode: () => 400, getContentText: () => '{}' };
    }
  };

  const enviarCorreoFake = (to, subject, body, opts) => {
    if (fallosRestantes > 0) {
      fallosRestantes--;
      throw new Error('Cuota temporal de Gmail');
    }
    enviados.push({ to, subject, body, htmlBody: opts && opts.htmlBody || '', name: opts && opts.name || '' });
  };

  const ScriptApp = {
    WeekDay: { SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 },
    getProjectTriggers: () => triggers.slice(),
    deleteTrigger: t => { const i = triggers.indexOf(t); if (i >= 0) triggers.splice(i, 1); },
    newTrigger: fn => {
      const rec = { fn, cfg: {}, getHandlerFunction: () => fn };
      const tb = {
        everyMinutes: n => { rec.cfg.everyMinutes = n; return tb; },
        everyHours: n => { rec.cfg.everyHours = n; return tb; },
        everyDays: n => { rec.cfg.everyDays = n; return tb; },
        onWeekDay: d => { rec.cfg.onWeekDay = d; return tb; },
        atHour: h => { rec.cfg.atHour = h; return tb; },
        inTimezone: tz => { rec.cfg.tz = tz; return tb; },
        create: () => { triggers.push(rec); return rec; }
      };
      return { timeBased: () => tb };
    }
  };

  const ctx = {
    console: { log: m => logs.push(String(m)) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null) }) },
    UrlFetchApp,
    ScriptApp,
    GmailApp: { sendEmail: enviarCorreoFake },
    MailApp: { sendEmail: enviarCorreoFake },
    SpreadsheetApp: {
      openById: id => {
        if (id !== (props.SHEET_ID || 'sheet-demo')) throw new Error('No se encontró la hoja ' + id);
        return libro;
      }
    },
    DriveApp: {
      getFolderById: () => carpetaDef,
      getFoldersByName: n => {
        const hit = carpetas.get(n);
        let usado = false;
        return { hasNext: () => !!hit && !usado, next: () => { usado = true; return hit; } };
      },
      createFolder: n => { carpetas.set(n, carpetaDef); return carpetaDef; },
      getFileById: () => ({
        makeCopy: (nombre) => {
          const item = { nombre, trashed: false };
          archivos.push(item);
          return { getName: () => item.nombre, setTrashed: v => { item.trashed = Boolean(v); } };
        }
      })
    },
    Utilities: { formatDate: (d) => d.toISOString() },
    Session: { getScriptTimeZone: () => 'America/Bogota' },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) }
  };
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx);
  return { ctx, base, enviados, hojas, archivos, triggers, logs };
}

const PROPS_BASE = {
  CORREO_ROBOT: 'robot.automatizaciones@example.com',
  CLAVE_ROBOT: 'clave-robot-demo',
  API_KEY_FIREBASE: 'api-key-publica',
  PROYECTO: 'fir-app-control-d8494',
  URL_APP: 'https://demo.example.com/control/',
  SHEET_ID: 'sheet-demo',
  REMITENTE_NOMBRE: 'Control Demo'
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

// 1. Pendiente -> enviado y marcado, destinatario no perfil -> error, estado/automatizaciones actualizado.
{
  const esc = crearEscenario({
    props: PROPS_BASE,
    db: {
      ajustesApp: { seguridad: { personasPrueba: false } },
      usuarios: USUARIOS_BASE,
      correos: {
        cr1: {
          tipo: 'compra-por-confirmar',
          paraCorreo: 'sara.proy@empresa.test',
          asunto: 'Cotización por confirmar · Botas',
          resumen: 'Fredy cotizó 4 pares de botas por $ 400.000.',
          filas: [{ articulo: 'Botas talla 40', cantidad: '4 pares', valor: 400000 }],
          total: 400000,
          proyecto: 'PCN-01 · Campo Norte',
          enlace: '#/inventario/compras/co-101',
          estado: 'pendiente',
          en: '2026-12-15T15:00:00.000Z',
          por: 'Fredy Torres'
        },
        cr2: {
          tipo: 'compra-por-autorizar',
          paraCorreo: 'rol:coordcompras',
          asunto: 'Compra por autorizar · Cascos',
          resumen: 'Sara confirmó cascos.',
          filas: [{ articulo: 'Cascos', cantidad: '2 unidades', valor: 120000 }],
          total: 120000,
          proyecto: 'PCN-01 · Campo Norte',
          enlace: '#/inventario/compras/co-102',
          estado: 'pendiente',
          en: '2026-12-15T15:05:00.000Z',
          por: 'Sara'
        },
        crMal1: {
          tipo: 'compra-rechazada',
          paraCorreo: 'intruso@afuera.test',
          asunto: 'No debería salir',
          resumen: 'Destinatario inventado.',
          filas: [],
          total: 0,
          proyecto: '',
          enlace: '#/inventario/compras/co-103',
          estado: 'pendiente',
          en: '2026-12-15T15:06:00.000Z',
          por: 'Mauricio'
        },
        crMal2: {
          tipo: 'compra-rechazada',
          paraCorreo: 'pausado@empresa.test',
          asunto: 'Usuario pausado',
          resumen: 'No activo.',
          filas: [],
          total: 0,
          proyecto: '',
          enlace: '#/inventario/compras/co-104',
          estado: 'pendiente',
          en: '2026-12-15T15:07:00.000Z',
          por: 'Mauricio'
        }
      }
    }
  });
  const r = esc.ctx.enviarCorreos('2026-12-15T15:10:00.000Z');
  log('enviarCorreos envía pendientes válidos y marca enviado en Firestore',
    r.enviados === 2 && r.errores === 2
    && esc.base.correos.cr1.estado === 'enviado' && esc.base.correos.cr1.intentos === 1 && !!esc.base.correos.cr1.enviadoEn
    && esc.base.correos.cr2.estado === 'enviado' && esc.enviados[1].to === 'coord.compras@empresa.test',
    JSON.stringify({ r, cr1: esc.base.correos.cr1, env: esc.enviados.map(x => x.to) }));
  log('HTML del correo trae tabla, total, botón «Revisar en la app» con enlace y pie sin aprobar',
    esc.enviados[0].htmlBody.includes('Botas talla 40')
    && esc.enviados[0].htmlBody.includes('$ 400.000')
    && esc.enviados[0].htmlBody.includes('https://demo.example.com/control/#/inventario/compras/co-101')
    && esc.enviados[0].htmlBody.includes('Revisar en la app')
    && esc.enviados[0].htmlBody.includes('Aprueba dentro de la app; este correo no aprueba nada.'));
  log('destinatario fuera de perfiles o inactivo queda en error y no se envía correo',
    esc.base.correos.crMal1.estado === 'error' && /perfil activo/i.test(esc.base.correos.crMal1.error)
    && esc.base.correos.crMal2.estado === 'error'
    && esc.enviados.every(e => e.to !== 'intruso@afuera.test' && e.to !== 'pausado@empresa.test'));
  log('actualiza estado/automatizaciones con conteos y corrida enviarCorreos',
    esc.base.estado?.automatizaciones?.correosEnviadosHoy === 2
    && esc.base.estado?.automatizaciones?.correosError === 2
    && esc.base.estado?.automatizaciones?.correosPendientes === 0
    && !!esc.base.estado?.automatizaciones?.corridas?.enviarCorreos);
}

// 2. DESTINO_PRUEBA desvía y pone «Para: …» en el asunto.
{
  const esc = crearEscenario({
    props: { ...PROPS_BASE, DESTINO_PRUEBA: 'pruebas.jeiler@example.com' },
    db: {
      ajustesApp: { seguridad: { personasPrueba: true } },
      usuarios: USUARIOS_BASE,
      correos: {
        crP: {
          tipo: 'compra-por-gerente',
          paraCorreo: 'rol:gerente-general',
          asunto: 'Falta el Gerente · Planta',
          resumen: 'Supera el monto.',
          filas: [],
          total: 8000000,
          proyecto: '',
          enlace: '#/inventario/compras/co-201',
          estado: 'pendiente',
          en: '2026-12-15T16:00:00.000Z',
          por: 'Mauricio'
        }
      }
    }
  });
  esc.ctx.enviarCorreos('2026-12-15T16:05:00.000Z');
  log('DESTINO_PRUEBA desvía todo correo y agrega «Para: <original>» en el asunto',
    esc.enviados.length === 1
    && esc.enviados[0].to === 'pruebas.jeiler@example.com'
    && esc.enviados[0].subject.includes('Para: gerente.general@empresa.test'),
    JSON.stringify(esc.enviados[0]));
}

// 3. Reintento hasta 3 veces si falla Gmail.
{
  const esc = crearEscenario({
    props: PROPS_BASE,
    fallarGmail: 3,
    db: {
      ajustesApp: { seguridad: { personasPrueba: false } },
      usuarios: USUARIOS_BASE,
      correos: {
        crR: {
          tipo: 'pedido-entregado',
          paraCorreo: 'sara.proy@empresa.test',
          asunto: 'Pedido entregado · Guantes',
          resumen: 'Andrés entregó tus guantes.',
          filas: [],
          total: 0,
          proyecto: 'PCN-01',
          enlace: '#/inventario/pedidos/so-301',
          estado: 'pendiente',
          en: '2026-12-15T16:00:00.000Z',
          por: 'Andrés'
        }
      }
    }
  });
  esc.ctx.enviarCorreos('2026-12-15T16:05:00.000Z');
  const e1 = { estado: esc.base.correos.crR.estado, intentos: esc.base.correos.crR.intentos };
  esc.ctx.enviarCorreos('2026-12-15T16:10:00.000Z');
  const e2 = { estado: esc.base.correos.crR.estado, intentos: esc.base.correos.crR.intentos };
  esc.ctx.enviarCorreos('2026-12-15T16:15:00.000Z');
  const e3 = { estado: esc.base.correos.crR.estado, intentos: esc.base.correos.crR.intentos, error: esc.base.correos.crR.error };
  log('reintenta hasta 3 veces y en el 3er fallo marca error con el motivo',
    e1.estado === 'pendiente' && e1.intentos === 1
    && e2.estado === 'pendiente' && e2.intentos === 2
    && e3.estado === 'error' && e3.intentos === 3 && /Cuota temporal/.test(e3.error),
    JSON.stringify({ e1, e2, e3 }));
}

// 4. Recordatorios diarios: agrupa por persona, no escribe a quien no tiene nada, sin duplicar y omite domingo.
{
  const esc = crearEscenario({
    props: PROPS_BASE,
    db: {
      ajustesApp: { seguridad: { personasPrueba: false } },
      usuarios: USUARIOS_BASE,
      proyectos: {
        'PCN-01': { codigo: 'PCN-01', nombre: 'Campo Norte', coordinadorCorreo: 'sara.proy@empresa.test', estado: 'activo' },
        'PRA-02': { codigo: 'PRA-02', nombre: 'Proyecto Sur', coordinadorCorreo: 'nico.proy@empresa.test', estado: 'activo' }
      },
      compras: {
        co1: { estado: 'por-proyecto', proyectoId: 'PCN-01', que: 'Botas', valorAprox: 200000, fechaPedido: '2026-12-10', historial: [{ fecha: '2026-12-12T12:00:00Z' }] },
        co2: { estado: 'por-proyecto', proyectoId: 'PCN-01', que: 'Cascos', valorAprox: 150000, fechaPedido: '2026-12-10', historial: [{ fecha: '2026-12-13T12:00:00Z' }] },
        co3: { estado: 'pedido', proyectoId: '', que: 'Resmas', valorAprox: 90000, fechaPedido: '2026-12-12', pideRol: 'asistente', historial: [{ fecha: '2026-12-12T12:00:00Z' }] },
        co4: { estado: 'por-gerente', proyectoId: '', que: 'Planta eléctrica', valorAprox: 7000000, fechaPedido: '2026-12-12', historial: [{ fecha: '2026-12-12T12:00:00Z' }] },
        co5: { estado: 'autorizado', proyectoId: '', que: 'Taladro', valorAprox: 500000, fechaPedido: '2026-12-10', historial: [{ fecha: '2026-12-10T12:00:00Z' }] },
        coReciente: { estado: 'por-proyecto', proyectoId: 'PRA-02', que: 'Reciente', valorAprox: 50000, fechaPedido: '2026-12-15', historial: [{ fecha: '2026-12-15T12:00:00Z' }] }
      },
      solicitudes: {
        so1: { estado: 'pendiente', articulo: 'Guantes', pide: 'Sara', fecha: '2026-12-12T14:00:00Z' },
        soReciente: { estado: 'pendiente', articulo: 'Lápiz', pide: 'Nico', fecha: '2026-12-15T14:00:00Z' }
      },
      articulos: {
        ar1: { nombre: 'Chalecos', bodega: 'Riohacha', cantidad: 1, minimo: 3 }
      }
    }
  });
  // Domingo 2026-12-13 en Colombia -> se omite.
  const dom = esc.ctx.recordatoriosDiarios('2026-12-13T12:00:00Z');
  log('recordatoriosDiarios se omite en domingo', dom.enviados === 0 && dom.omitido === 'domingo');
  // Martes 2026-12-15 7 a. m. Colombia (12:00 UTC).
  const res = esc.ctx.recordatoriosDiarios('2026-12-15T12:00:00Z');
  const porPara = Object.fromEntries(esc.enviados.map(e => [e.to, e]));
  log('recordatoriosDiarios agrupa en UN correo por persona y no escribe a quien no tiene nada',
    res.enviados === 5
    && porPara['sara.proy@empresa.test'] && /2 pendientes/.test(porPara['sara.proy@empresa.test'].subject)
    && !porPara['nico.proy@empresa.test']
    && !porPara['jefe.real@empresa.test']
    && porPara['coord.compras@empresa.test']
    && porPara['gerente.general@empresa.test']
    && porPara['compras@empresa.test']
    && porPara['bodega@empresa.test'],
    JSON.stringify(esc.enviados.map(e => [e.to, e.subject])));
  const bodHtml = porPara['bodega@empresa.test']?.htmlBody || '';
  const vecesChaleco = (bodHtml.match(/Chalecos/g) || []).length;
  log('Bodega con extra compra no recibe artículos bajos duplicados en su recordatorio',
    vecesChaleco === 1, 'vecesChaleco=' + vecesChaleco);
}

// 5. Resumen semanal del martes: semana miércoles-martes correcta y cada coordinador solo lo suyo.
{
  const esc = crearEscenario({
    props: PROPS_BASE,
    db: {
      ajustesApp: { seguridad: { personasPrueba: false } },
      usuarios: USUARIOS_BASE,
      proyectos: {
        'PCN-01': { codigo: 'PCN-01', nombre: 'Campo Norte', coordinadorCorreo: 'sara.proy@empresa.test', estado: 'activo', presupuesto: 1000000 },
        'PRA-02': { codigo: 'PRA-02', nombre: 'Proyecto Sur', coordinadorCorreo: 'nico.proy@empresa.test', estado: 'campo', presupuesto: 2000000 }
      },
      compras: {
        cEnSem: { estado: 'comprado', proyectoId: 'PCN-01', valorReal: 300000, fechaPedido: '2026-12-10', fechaCompra: '2026-12-11' },
        cFuera: { estado: 'comprado', proyectoId: 'PCN-01', valorReal: 500000, fechaPedido: '2026-12-01', fechaCompra: '2026-12-05' },
        cSur: { estado: 'recibido', proyectoId: 'PRA-02', valorReal: 450000, fechaPedido: '2026-12-14', fechaCompra: '2026-12-15' }
      },
      solicitudes: {
        s1: { estado: 'entregada', proyectoId: 'PCN-01', fecha: '2026-12-10T15:00:00Z', fechaEntrega: '2026-12-12T15:00:00Z' }
      },
      movimientos: {
        m1: { tipo: 'salida', motivo: 'entrega', proyectoId: 'PCN-01', fecha: '2026-12-12T15:00:00Z', cantidad: 2, costoUnit: 10000, valor: 20000 }
      },
      articulos: {
        a1: { nombre: 'Guantes', cantidad: 0, minimo: 5 }
      }
    }
  });
  // Martes 2026-12-15 3 p. m. Colombia (20:00 UTC) -> miércoles 2026-12-09 al martes 2026-12-15.
  const r = esc.ctx.resumenSemanal('2026-12-15T20:00:00Z');
  const semMier = esc.ctx.semanaReunion('2026-12-16');
  const correoSara = esc.enviados.find(e => e.to === 'sara.proy@empresa.test');
  const correoNico = esc.enviados.find(e => e.to === 'nico.proy@empresa.test');
  const correoJefe = esc.enviados.find(e => e.to === 'jefe.real@empresa.test');
  log('resumenSemanal en martes toma la semana miércoles 9 a martes 15 (y en miércoles la cerrada anterior)',
    r.desde === '2026-12-09' && r.hasta === '2026-12-15'
    && semMier.desde === '2026-12-09' && semMier.hasta === '2026-12-15',
    JSON.stringify({ r, semMier }));
  log('resumenSemanal manda general a Jefe y Gerentes, y a cada coordinador SOLO sus proyectos',
    r.enviados === 5
    && correoJefe && correoJefe.htmlBody.includes('PCN-01') && correoJefe.htmlBody.includes('PRA-02') && correoJefe.htmlBody.includes('$ 750.000')
    && correoSara && correoSara.htmlBody.includes('PCN-01') && !correoSara.htmlBody.includes('PRA-02') && correoSara.htmlBody.includes('$ 300.000')
    && correoNico && correoNico.htmlBody.includes('PRA-02') && !correoNico.htmlBody.includes('PCN-01'),
    JSON.stringify({ enviados: esc.enviados.map(e => e.to) }));
}

// 6. Alerta de presupuesto 80 % y 100 %: no se repite y respeta proyectos cerrados.
{
  const esc = crearEscenario({
    props: PROPS_BASE,
    db: {
      ajustesApp: { seguridad: { personasPrueba: false } },
      usuarios: USUARIOS_BASE,
      proyectos: {
        'PCN-01': { codigo: 'PCN-01', nombre: 'Campo Norte', coordinadorCorreo: 'sara.proy@empresa.test', estado: 'activo', presupuesto: 1000000 },
        'CER-03': { codigo: 'CER-03', nombre: 'Cerrado', coordinadorCorreo: 'nico.proy@empresa.test', estado: 'cerrado', presupuesto: 100000 }
      },
      compras: {
        c1: { estado: 'comprado', proyectoId: 'PCN-01', valorReal: 850000 },
        cCer: { estado: 'comprado', proyectoId: 'CER-03', valorReal: 95000 }
      },
      movimientos: {},
      alertas: {}
    }
  });
  const a1 = esc.ctx.alertaPresupuesto('2026-12-15T13:00:00Z');
  const enviados1 = esc.enviados.length;
  const a2 = esc.ctx.alertaPresupuesto('2026-12-16T13:00:00Z');
  log('alertaPresupuesto avisa al cruzar 80 % a coordinador, Jefe y Gerente general y NO repite',
    a1.disparadas === 1 && enviados1 === 3 && a2.disparadas === 0 && esc.enviados.length === 3
    && !!esc.base.alertas['presupuesto_PCN-01_80']
    && !esc.base.alertas['presupuesto_CER-03_80'],
    JSON.stringify({ a1, a2, alertas: Object.keys(esc.base.alertas || {}), to: esc.enviados.map(e => e.to) }));

  // Al subir a 105 % avisa una sola vez el 100 %.
  esc.base.compras.c2 = { estado: 'autorizado', proyectoId: 'PCN-01', valorAprox: 200000 };
  const a3 = esc.ctx.alertaPresupuesto('2026-12-17T13:00:00Z');
  const a4 = esc.ctx.alertaPresupuesto('2026-12-18T13:00:00Z');
  log('alertaPresupuesto dispara una sola vez al cruzar 100 %',
    a3.disparadas === 1 && a4.disparadas === 0 && esc.enviados.length === 6
    && !!esc.base.alertas['presupuesto_PCN-01_100']);
}

// 7. copiarASheets: 11 pestañas + Registro, sin cédulas, firmas ni fotos, y rotación de 30 historiales en Drive.
{
  const viejos = Array.from({ length: 32 }, (_, i) => `Historial 2026-11-${String(i + 1).padStart(2, '0')}`);
  const esc = crearEscenario({
    props: PROPS_BASE,
    archivosHistorial: viejos,
    db: {
      proyectos: { 'PCN-01': { codigo: 'PCN-01', nombre: 'Campo Norte', estado: 'activo', sede: 'Riohacha', coordinadorNombre: 'Sara', inicio: '2026-01-01', fin: '2026-12-31', presupuesto: 5000000, cliente: 'Comunidad' } },
      articulos: { ar1: { codigo: 'BOT01', nombre: 'Botas', categoria: 'EPP', bodega: 'Riohacha', unidad: 'pares', cantidad: 10, minimo: 2, maximo: 20, costo: 80000, ubicacion: 'A1', proveedor: 'Faro', ultimoConteo: '2026-12-10' } },
      movimientos: { mo1: { fecha: '2026-12-15T15:30:00Z', bodega: 'Riohacha', tipo: 'entrada', motivo: 'compra', articulo: 'Botas', cantidad: 5, costoUnit: 80000, valor: 400000, saldo: 10, persona: 'Faro', proyecto: 'PCN-01', por: 'Andrés', nota: 'Ok' } },
      solicitudes: { so1: { fecha: '2026-12-15T16:00:00Z', bodega: 'Riohacha', estado: 'pendiente', pide: 'Sara', proyecto: 'PCN-01', paraQue: 'Campo', lineas: [{ articulo: 'Botas', cantidad: 2, unidad: 'pares', entregado: 0, estado: 'pendiente' }] } },
      compras: { co1: { fechaPedido: '2026-12-14', fechaCompra: '2026-12-15', estado: 'comprado', proyectoId: 'PCN-01', proyecto: 'PCN-01 · Campo Norte', pide: 'Sara', autoriza: 'Mauricio', proveedor: 'Faro', valorAprox: 160000, valorReal: 160000, factura: 'data:image/jpeg;base64,/9j/SECRETO', lineas: [{ que: 'Botas', cantidad: 2, unidad: 'pares', valor: 160000 }] } },
      equipos: { eq1: { serial: 'SN-001', tipo: 'Portátil', marca: 'Lenovo', modelo: 'T14', sede: 'Bogotá', estado: 'asignado', asignadoA: 'Carlos', asignadoCedula: '1010999888', proyecto: 'PCN-01', ultimoMtto: '2026-10-01', ultimoBackup: '2026-11-01', obs: 'Bien' } },
      hojas: { ac1: { numero: 1, sede: 'Bogotá', en: '2026-12-01T14:00:00Z', persona: 'Carlos', cedula: '1010999888', proyecto: 'PCN-01', equipos: [{ serial: 'SN-001' }], firmaPersona: 'data:image/png;base64,FIRMA_SECRETA', devoluciones: [{ firma: 'data:image/png;base64,DEV_SECRETA' }], revision: 'ok', revisadaPor: 'Ángel' } },
      vehiculos: { ve1: { placa: 'ABC123', sede: 'Bogotá', marca: 'Toyota', modelo: 'Hilux', anio: 2024, color: 'Blanco', estado: 'disponible', conductor: 'Oscar', km: 15000, soat: '2027-01-01', tecno: '2027-01-01' } },
      novedades: { no1: { fecha: '2026-12-14T18:00:00Z', placa: 'ABC123', sede: 'Bogotá', tipo: 'rayon', km: 15000, descripcion: 'Rayón puerta', reporta: 'Oscar', costo: 0, revisada: false, foto: 'data:image/jpeg;base64,FOTO_NOV' } },
      tanqueos: { tq1: { fecha: '2026-12-14T19:00:00Z', placa: 'ABC123', sede: 'Bogotá', km: 15050, galones: 10, valor: 160000, lleno: true, por: 'Oscar', foto: 'data:image/jpeg;base64,FOTO_TQ' } },
      reuniones: { re1: { fecha: '2026-12-20', hora: '09:00', comunidad: 'Comunidad Norte', lugar: 'Salón', proyecto: 'PCN-01', asistentes: 30, estado: 'programada', por: 'Carolina' } }
    }
  });
  const r = esc.ctx.copiarASheets('2026-12-15T20:00:00Z');
  const todoSheets = JSON.stringify(Object.fromEntries([...esc.hojas.entries()].map(([k, h]) => [k, h.filas])));
  const esperadas = ['Proyectos', 'Artículos', 'Movimientos', 'Pedidos por línea', 'Compras por línea', 'Equipos', 'Actas', 'Carros', 'Novedades', 'Tanqueos', 'Reuniones', 'Registro'];
  log('copiarASheets crea las 11 pestañas + Registro con fechas en Colombia',
    esperadas.every(n => esc.hojas.has(n))
    && r.totalFilas === 11
    && esc.hojas.get('Movimientos').filas[1][1] === '15/12/2026 10:30 a. m.',
    JSON.stringify({ hojas: [...esc.hojas.keys()], fechaMov: esc.hojas.get('Movimientos')?.filas?.[1]?.[1] }));
  log('copiarASheets no incluye cédulas, firmas ni fotos base64',
    !todoSheets.includes('1010999888')
    && !todoSheets.includes('FIRMA_SECRETA')
    && !todoSheets.includes('DEV_SECRETA')
    && !todoSheets.includes('data:image/'));
  const vivos = esc.archivos.filter(a => !a.trashed);
  log('copiarASheets crea el historial del día y conserva solo los últimos 30 en Drive',
    r.historial.creado === true && r.historial.nombre === 'Historial 2026-12-15'
    && vivos.length === 30 && r.historial.borrados === 3,
    JSON.stringify({ hist: r.historial, vivos: vivos.length }));
  // Segunda corrida el mismo día no crea duplicado.
  const r2 = esc.ctx.copiarASheets('2026-12-15T21:00:00Z');
  log('segunda corrida de copiarASheets el mismo día no duplica el archivo de historial',
    r2.historial.creado === false && esc.archivos.filter(a => !a.trashed).length === 30);
}

// 8. probarTodo, instalar y desinstalar.
{
  const escFalta = crearEscenario({ props: { CORREO_ROBOT: 'robot.automatizaciones@example.com' } });
  const rFalta = escFalta.ctx.probarTodo();
  log('probarTodo dice en español qué propiedades faltan',
    rFalta.ok === false
    && rFalta.faltan.includes('CLAVE_ROBOT')
    && rFalta.faltan.includes('SHEET_ID')
    && /Faltan estas propiedades obligatorias/.test(rFalta.mensaje),
    rFalta.mensaje);

  const escOk = crearEscenario({ props: PROPS_BASE, db: { proyectos: {}, correos: {} } });
  const rOk = escOk.ctx.probarTodo();
  log('probarTodo devuelve ok: true cuando propiedades, Firebase y Sheets están bien',
    rOk.ok === true && rOk.firebaseOk === true && rOk.sheetsOk === true,
    rOk.mensaje);

  escOk.ctx.instalar();
  const nInst = escOk.triggers.length;
  const conBogota = escOk.triggers.filter(t => t.cfg.tz === 'America/Bogota').length;
  escOk.ctx.desinstalar();
  log('instalar() crea los 5 activadores (con America/Bogota) y desinstalar() los apaga',
    nInst === 5 && conBogota === 3 && escOk.triggers.length === 0,
    JSON.stringify({ nInst, conBogota, trasDes: escOk.triggers.length }));
}

console.log(`\n${ok} bien, ${mal} mal.`);
process.exit(mal ? 1 : 0);
