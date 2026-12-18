// F4 · Automatizaciones: cola correos en cada transición, enlace directo y tarjeta de Inicio. Chrome local y Firebase falso.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPTURAS = path.join(RAIZ, 'capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, path.normalize(p));
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const URL = `http://127.0.0.1:${srv.address().port}/`;
const CONFIG = 'window.FIREBASE_CONFIG = { apiKey: "clave-de-prueba", authDomain: "demo.firebaseapp.com", projectId: "demo-app-control", appId: "1:1:web:1" };';

let ok = 0, mal = 0;
const log = (n, t, x) => { t ? ok++ : mal++; console.log((t ? 'OK   ' : 'FALLA') + ' ' + n + (t || x == null ? '' : '\n      ' + x)); };
const hasta = (page, fn, arg, ms = 10000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const chromeDef = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chromeExe = process.env.CHROME || (fs.existsSync(chromeDef) ? chromeDef : '');
const b = await chromium.launch(chromeExe ? { executablePath: chromeExe } : {});

async function abrirCtx({ ancho = 412, alto = 860, oscuro = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO' });
  const errores = [];
  await ctx.route(/\/config\.js/, r => r.fulfill({ body: CONFIG, contentType: 'text/javascript' }));
  await ctx.route(/gstatic\.com\/firebasejs\//, r => r.fulfill({ body: fs.readFileSync(path.join(RAIZ, 'pruebas', r.request().url().split('/').pop())), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1/.test(u.href) && !/gstatic\.com\/firebasejs/.test(u.href), r => {
    if (/kaspersky-labs\.com/i.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    errores.push('salió a internet: ' + r.request().url());
    return r.abort();
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errores.push('error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push('consola: ' + m.text()); });
  return { ctx, page, errores };
}

async function entrar(page, rol) {
  await page.waitForSelector('#btnEjemplo');
  if (await page.evaluate(() => document.getElementById('panelEjemplo').hidden)) await page.click('#btnEjemplo');
  await page.evaluate(() => { const d = document.getElementById('ejTodas'); if (d) d.open = true; });
  await page.locator(`#entradaLista [data-rol="${rol}"]`).first().click();
  return hasta(page, r => document.body.classList.contains('en-app') && document.getElementById('avatarTop').classList.contains('av-' + r), rol, 15000);
}
async function cambiar(page, rol) {
  await page.click('#btnPersona');
  await page.waitForSelector('#shPersona:not([hidden])');
  await page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
  await page.locator(`#personaLista [data-rol="${rol}"]`).first().click();
  const ok = await hasta(page, r => document.getElementById('avatarTop').classList.contains('av-' + r) && document.getElementById('shPersona').hidden, rol);
  // Que termine de cargar la persona nueva (sus permisos y sus datos) antes de abrir un enlace: así lo hace alguien de verdad.
  await hasta(page, () => !document.querySelector('.esq') && !!window.App && !!window.App.S.persona, null);
  await page.waitForTimeout(600);
  return ok;
}
async function enviarHoja(page) {
  await page.click('#acPrimario');
  await page.waitForSelector('#shAccion', { state: 'hidden' });
}

const CLAVES_CORREO = ['asunto', 'en', 'enlace', 'estado', 'filas', 'paraCorreo', 'por', 'proyecto', 'resumen', 'tipo', 'total'];
const correoValido = c => !!c
  && Object.keys(c).sort().join(',') === CLAVES_CORREO.join(',')
  && c.estado === 'pendiente'
  && Array.isArray(c.filas) && c.filas.length <= 100
  && typeof c.total === 'number' && c.total >= 0
  && /^#\/inventario\/(compras|pedidos)\/[A-Za-z0-9_-]{2,80}$/.test(c.enlace);

const t = await abrirCtx({ ancho: 412, alto: 860, oscuro: false });
const p = t.page;
p.setDefaultTimeout(12000);

const datos = () => p.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos') || '{}'));
const correos = async () => Object.values((await datos()).correos || {});
const foto = async nombre => {
  await p.waitForSelector('#toast', { state: 'hidden' });
  const okAncho = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  log('Sin desborde · ' + nombre, okAncho);
  await p.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
};

try {
  // 1. Tarjeta Automatizaciones en Inicio (Jefe y Admin) sin estado/automatizaciones y con estado/automatizaciones.
  await p.goto(URL);
  log('Entra como Jefe y siembra datos', await entrar(p, 'jefe') && await hasta(p, () => !document.getElementById('inicioAuto').hidden));
  const txtSin = await p.textContent('#inicioAuto');
  log('Tarjeta Automatizaciones sin conectar dice el mensaje esperado',
    txtSin.includes('Todavía no se ha conectado el robot de correos (ver la guía)'), txtSin);
  await p.locator('#inicioAuto').scrollIntoViewIfNeeded();
  await foto('220-inicio-auto-sin-conectar');

  // Inyectar estado/automatizaciones como lo deja el robot y comprobar actualización en vivo.
  await p.evaluate(async () => {
    const d = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
    d.estado = d.estado || {};
    d.estado.automatizaciones = {
      correosPendientes: 2,
      correosEnviadosHoy: 9,
      correosError: 1,
      fechaHoy: '2026-12-16',
      corridas: {
        enviarCorreos: { en: new Date().toISOString(), estado: 'ok', detalle: '9 enviados, 2 pendientes' },
        recordatoriosDiarios: { en: new Date().toISOString(), estado: 'ok', detalle: '4 correos de recordatorio enviados' },
        resumenSemanal: { en: new Date().toISOString(), estado: 'ok', detalle: '5 resúmenes enviados' },
        alertaPresupuesto: { en: new Date().toISOString(), estado: 'ok', detalle: '1 alerta de presupuesto enviada' },
        archivarFotos: { en: new Date().toISOString(), estado: 'ok', pendientesBytes: 1048576 },
        copiarASheets: { en: new Date().toISOString(), estado: 'ok', detalle: '84 filas en 11 pestañas' }
      },
      ultimoError: 'Destinatario inactivo en 1 correo',
      actualizadoEn: new Date().toISOString()
    };
    d.novedades['no-001'].foto = { archivada: true, enlace: 'https://demo.sharepoint.com/novedad.jpg', ruta: 'Control/Vehiculos/ABC 123/2026-01-01_novedad_no-001/foto-1.jpg', bytes: 100, archivadaEn: new Date().toISOString() };
    localStorage.setItem('__fb_datos', JSON.stringify(d));
  });
  await p.reload();
  await hasta(p, () => (document.getElementById('inicioAuto')?.textContent || '').includes('Enviados hoy'));
  const txtCon = await p.textContent('#inicioAuto');
  log('Tarjeta Automatizaciones conectada muestra pendientes, enviados hoy, errores y corridas',
    txtCon.includes('Enviados hoy') && txtCon.includes('9') && txtCon.includes('Envío de correos')
    && txtCon.includes('Fotos en Firestore ≈ 1.00 MiB')
    && txtCon.includes('Copia a Google Sheets') && txtCon.includes('Destinatario inactivo'),
    txtCon);
  await p.locator('#inicioAuto').scrollIntoViewIfNeeded();
  await foto('221-inicio-auto-conectado');

  // T11: reloj fijo en otro contexto, para no cambiar las fechas del resto de F4.
  const vigia = await abrirCtx();
  try {
    const reloj = vigia.page;
    await reloj.clock.setFixedTime(new Date('2026-12-19T15:20:00Z'));
    await reloj.goto(URL);
    await entrar(reloj, 'jefe');
    await reloj.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
      d.estado = { automatizaciones: { corridas: {
        enviarCorreos: { en: '2026-12-19T15:15:00Z', estado: 'ok' }
      } } };
      localStorage.setItem('__fb_datos', JSON.stringify(d));
    });
    const caso = async (nombre, en, rojo) => {
      await reloj.clock.setFixedTime(new Date(en));
      await reloj.reload();
      const mensaje = 'Los avisos no salen desde las 10:15. Revisa que el PC y n8n estén prendidos.';
      log('T11 · ' + nombre, await hasta(reloj, ({ rojo, mensaje }) => {
        const card = document.querySelector('#inicioAuto .auto-card');
        return card?.textContent.includes('Enviados hoy')
          && card.classList.contains('st-peligro') === rojo && card.textContent.includes(mensaje) === rojo;
      }, { rojo, mensaje }));
      await reloj.click('#btnAvisos');
      log('T11 · campana ' + nombre, (await reloj.textContent('#avisosLista')).includes(mensaje) === rojo);
      if (rojo) {
        const bd = JSON.parse(await reloj.evaluate(() => localStorage.getItem('__fb_datos')));
        log('T11 · leer alerta de estado no escribe en la colección de avisos',
          !Object.keys(bd.avisos || {}).some(id => id.includes('automatizaciones')));
      }
    };
    await caso('reciente', '2026-12-19T15:20:00Z', false);
    await caso('dos horas, sábado laborable', '2026-12-19T17:15:00Z', true);
    await reloj.locator('#shAvisos [data-cerrar]').click();
    await cambiar(reloj, 'admin');
    log('T11 · Administrador ve el atraso', await hasta(reloj, () => !!document.querySelector('#inicioAuto .st-peligro')));
    await reloj.click('#btnAvisos');
    log('T11 · Administrador también recibe la alerta en la campana',
      (await reloj.textContent('#avisosLista')).includes('Correos de la app detenidos'));
    await reloj.locator('#shAvisos [data-cerrar]').click();
    await cambiar(reloj, 'colaborador');
    await reloj.click('#btnAvisos');
    log('T11 · Colaborador queda fuera de la alerta',
      !(await reloj.textContent('#avisosLista')).includes('Correos de la app detenidos'));
    await reloj.locator('#shAvisos [data-cerrar]').click();
    await cambiar(reloj, 'jefe');
    await caso('noche', '2026-12-20T01:00:00Z', false);
    await caso('domingo', '2026-12-20T17:15:00Z', false);
    log('T11 · sin errores de pantalla', !vigia.errores.length, vigia.errores.join('\n'));
  } finally { await vigia.ctx.close(); }

  await p.click('.tab[data-vista="vehiculos"]');
  await p.evaluate(() => document.querySelector('#vehSecciones [data-sec="novedades"]').click());
  log('T10 · enlace corporativo de foto archivada sin descargarla', await hasta(p, () => {
    const a = document.querySelector('#vehContenido a[href="https://demo.sharepoint.com/novedad.jpg"]');
    return a?.getClientRects().length && a.textContent === 'Abrir en SharePoint' && a.parentElement.textContent.includes('Foto archivada') && a.target === '_blank';
  }));
  await p.evaluate(() => document.querySelector('.tab[data-vista="inicio"]').click());

  // Admin también la ve; Colaborador y Gerente NO la ven.
  await cambiar(p, 'admin');
  log('Administrador también ve la tarjeta Automatizaciones en Inicio',
    await hasta(p, () => !document.getElementById('inicioAuto').hidden && document.getElementById('inicioAuto').textContent.includes('Copia a Google Sheets')));
  await cambiar(p, 'colaborador');
  log('Colaborador NO ve la tarjeta Automatizaciones en Inicio',
    await hasta(p, () => document.getElementById('inicioAuto').hidden));

  // 2. Cada transición deja su correo válido en la cola «correos».
  // 2a. Compra sin proyecto (Bodega pide -> compra-por-autorizar para rol:coordcompras).
  await cambiar(p, 'asistente');
  await p.goto(URL + '#/inventario/compras');
  await p.waitForSelector('#btnPedirCompra');
  await p.click('#btnPedirCompra');
  await p.fill('#acQue', 'Compra F4 Sin Proyecto');
  await p.fill('#acCant', '2');
  await p.fill('#acValor', '6500000');
  await p.fill('#acPara', 'Prueba F4 monto alto');
  await enviarHoja(p);
  const compSinProy = Object.entries((await datos()).compras).find(([, c]) => c.que === 'Compra F4 Sin Proyecto');
  const crPed1 = (await correos()).find(c => c.tipo === 'compra-por-autorizar' && c.enlace === '#/inventario/compras/' + compSinProy?.[0]);
  log('Pedir compra sin proyecto encola compra-por-autorizar para rol:coordcompras',
    correoValido(crPed1) && crPed1.paraCorreo === 'rol:coordcompras' && crPed1.total === 6500000,
    JSON.stringify(crPed1));

  // 2b. Compra pedida por Coordinadora -> compra-por-autorizar para rol:gerente-general.
  await cambiar(p, 'coordcompras');
  await p.goto(URL + '#/inventario/compras');
  await p.waitForSelector('#btnPedirCompra');
  await p.click('#btnPedirCompra');
  await p.fill('#acQue', 'Compra F4 De Coord');
  await p.fill('#acCant', '1');
  await p.fill('#acValor', '250000');
  await p.fill('#acPara', 'Prueba F4 coord');
  await enviarHoja(p);
  const compCoord = Object.entries((await datos()).compras).find(([, c]) => c.que === 'Compra F4 De Coord');
  const crPedCoord = (await correos()).find(c => c.tipo === 'compra-por-autorizar' && c.enlace === '#/inventario/compras/' + compCoord?.[0]);
  log('Compra pedida por Coordinadora encola compra-por-autorizar para rol:gerente-general',
    correoValido(crPedCoord) && crPedCoord.paraCorreo === 'rol:gerente-general',
    JSON.stringify(crPedCoord));

  // 2c. Autorizar compra > montoGerente -> compra-por-gerente para rol:gerente-general.
  await p.goto(URL + '#/inventario/compras/' + compSinProy[0]);
  await hasta(p, () => !document.getElementById('shAccion').hidden && document.getElementById('acT').textContent.includes('Compra F4 Sin Proyecto'));
  await p.locator('#acCampos [data-accion="autorizar"]').click();
  await enviarHoja(p);
  const crGer = (await correos()).find(c => c.tipo === 'compra-por-gerente' && c.enlace === '#/inventario/compras/' + compSinProy[0]);
  log('Autorizar compra mayor al monto pasa a Falta el Gerente y encola compra-por-gerente',
    correoValido(crGer) && crGer.paraCorreo === 'rol:gerente-general',
    JSON.stringify(crGer));

  // 2d. Gerente general rechaza compra -> compra-rechazada a quien pidió (Bodega).
  await cambiar(p, 'gerente');
  await p.goto(URL + '#/inventario/compras/' + compSinProy[0]);
  await hasta(p, () => !document.getElementById('shAccion').hidden && document.getElementById('acT').textContent.includes('Compra F4 Sin Proyecto'));
  await p.locator('#acCampos [data-accion="rechazar"]').click();
  await p.fill('#acMotivo', 'Presupuesto ajustado F4');
  await enviarHoja(p);
  const crRech = (await correos()).find(c => c.tipo === 'compra-rechazada' && c.enlace === '#/inventario/compras/' + compSinProy[0]);
  log('Rechazar compra encola compra-rechazada al correo de quien pidió',
    correoValido(crRech) && crRech.paraCorreo === 'asistente.andres.beltran@example.com',
    JSON.stringify(crRech));
  const decision = (await correos()).find(c => c.tipo === 'compra-gerente-decidio' && c.enlace === crRech?.enlace);
  const rechazada = (await datos()).compras[compSinProy[0]];
  log('La decisión para los otros generales conserva autor, resultado y fecha',
    correoValido(decision) && decision.paraCorreo === 'rol:gerente-general' && decision.por === rechazada.autorizaCorreo
    && decision.resumen === 'rechazado' && decision.en === rechazada.historial.at(-1).fecha);

  // 2e. Compra de proyecto: pedir -> Compras cotiza (compra-por-confirmar) -> Coord devuelve (compra-devuelta) -> Compras recotiza -> Coord confirma (compra-por-autorizar).
  await cambiar(p, 'coordproyecto');
  await p.goto(URL + '#/inventario/compras');
  await p.click('#btnPedirCompra');
  await p.selectOption('#acProy', 'PCN-01');
  await p.fill('#acQue', 'Compra F4 Proyecto');
  await p.fill('#acCant', '3');
  await p.fill('#acValor', '300000');
  await p.fill('#acPara', 'Brigada F4');
  await enviarHoja(p);
  const compProy = Object.entries((await datos()).compras).find(([, c]) => c.que === 'Compra F4 Proyecto');
  const ruta = '#/inventario/compras/' + compProy[0];
  const avisosDe = async tipo => (await correos()).filter(c => c.tipo === tipo && c.enlace === ruta);
  const porCotizar = (await avisosDe('compra-para-cotizar'))[0];
  log('La compra se envía a cotizar antes de pedir una firma', correoValido(porCotizar)
    && porCotizar.paraCorreo === 'rol:compras' && !(await avisosDe('compra-por-autorizar')).length);

  await cambiar(p, 'compras');
  await p.goto(URL + '#/inventario/compras/' + compProy[0]);
  await hasta(p, () => !document.getElementById('shAccion').hidden && document.getElementById('acT').textContent.includes('Compra F4 Proyecto'));
  await p.locator('#acCampos [data-accion="cotizar"]').click();
  await p.fill('#cotProv', 'Ferretería El Faro');
  await p.fill('#cotValor0', '310000');
  await enviarHoja(p);
  const crConf = (await correos()).find(c => c.tipo === 'compra-por-confirmar' && c.enlace === '#/inventario/compras/' + compProy[0]);
  log('Cotizar compra de proyecto encola compra-por-confirmar para el coordinador',
    correoValido(crConf) && crConf.paraCorreo === 'coordproyecto.sara@example.com',
    JSON.stringify(crConf));

  // Enlace directo como coordinador abre la hoja de confirmación y devuelve la cotización.
  await cambiar(p, 'coordproyecto');
  await p.goto(URL + '#/inventario/compras/' + compProy[0]);
  await hasta(p, () => !document.getElementById('shAccion').hidden && document.getElementById('acT').textContent.includes('Por confirmar del proyecto'));
  await p.click('#acSecundario');
  await p.fill('#cotMotivo', 'Revisar valor F4');
  await enviarHoja(p);
  const crDev = (await correos()).find(c => c.tipo === 'compra-devuelta' && c.enlace === '#/inventario/compras/' + compProy[0]);
  log('Devolver cotización encola compra-devuelta para quien pidió',
    correoValido(crDev) && crDev.paraCorreo === 'coordproyecto.sara@example.com',
    JSON.stringify(crDev));

  // Compras vuelve a cotizar y el coordinador confirma -> compra-por-autorizar para rol:coordcompras.
  await cambiar(p, 'compras');
  await p.goto(URL + '#/inventario/compras/' + compProy[0]);
  await hasta(p, () => !document.getElementById('shAccion').hidden);
  await p.locator('#acCampos [data-accion="cotizar"]').click();
  await p.fill('#cotValor0', '295000');
  await enviarHoja(p);

  await cambiar(p, 'coordproyecto');
  await p.goto(URL + '#/inventario/compras/' + compProy[0]);
  await hasta(p, () => !document.getElementById('shAccion').hidden && document.getElementById('acT').textContent.includes('Por confirmar del proyecto'));
  await enviarHoja(p);
  const crPostConf = (await correos()).find(c => c.tipo === 'compra-por-autorizar' && c.enlace === '#/inventario/compras/' + compProy[0]);
  log('Confirmar cotización encola compra-por-autorizar para rol:coordcompras',
    correoValido(crPostConf) && crPostConf.paraCorreo === 'rol:coordcompras',
    JSON.stringify(crPostConf));
  log('La devolución vuelve a avisar a Compras', (await avisosDe('compra-para-cotizar')).length === 2);
  await cambiar(p, 'coordcompras');
  await p.goto(URL + ruta);
  await p.locator('#acCampos [data-accion="autorizar"]').click();
  await enviarHoja(p);
  const autorizada = (await avisosDe('compra-autorizada'))[0];
  log('La firma avisa el precio a Compras', correoValido(autorizada) && autorizada.total === 295000 && autorizada.paraCorreo === 'rol:compras');
  await cambiar(p, 'compras');
  await p.goto(URL + ruta);
  await p.locator('#acCampos [data-accion="comprar"]').click();
  await p.fill('#acProv', 'Proveedor F4');
  await p.fill('#acValor', '295001');
  await enviarHoja(p);
  const alza = (await datos()).compras[compProy[0]];
  log('Un peso más devuelve a autorización, sin registrar el pago ni perder la confirmación',
    alza.estado === 'pedido' && !alza.autorizaCorreo && alza.totalConfirmado === 295000 && alza.valorAprox === 295001
    && !alza.valorReal && (await avisosDe('compra-por-autorizar')).length === 2);

  // 2f. Pedidos de material: entregado y no entregado.
  await cambiar(p, 'colaborador');
  await p.goto(URL + '#/inventario/solicitudes');
  await p.click('#btnPedirMaterial');
  await p.fill('#acPara', 'Entrega F4 OK');
  await enviarHoja(p);
  await p.click('#btnPedirMaterial');
  await p.fill('#acPara', 'Entrega F4 NO');
  await enviarHoja(p);
  const sols = Object.entries((await datos()).solicitudes);
  const solOk = sols.find(([, s]) => s.paraQue === 'Entrega F4 OK');
  const solNo = sols.find(([, s]) => s.paraQue === 'Entrega F4 NO');

  await cambiar(p, 'asistente');
  await p.goto(URL + '#/inventario/pedidos/' + solOk[0]);
  await hasta(p, () => !document.getElementById('shAccion').hidden && document.getElementById('acCampos').textContent.includes('Entrega F4 OK'));
  await foto('223-enlace-directo-pedido');
  await p.click('#acCerrar');
  await p.waitForSelector('#shAccion', { state: 'hidden' });

  // Entregar solOk
  await p.locator('.card', { hasText: 'Entrega F4 OK' }).locator('[data-accion="entregar"]').click();
  await enviarHoja(p);
  const crEnt = (await correos()).find(c => c.tipo === 'pedido-entregado' && c.enlace === '#/inventario/pedidos/' + solOk[0]);
  log('Entregar pedido de material encola pedido-entregado al correo de quien pidió',
    correoValido(crEnt) && crEnt.paraCorreo === 'colaborador.yuliana.murcia@example.com',
    JSON.stringify(crEnt));

  // Marcar solNo sin existencias (pedido-no-entregado)
  await p.locator('.card', { hasText: 'Entrega F4 NO' }).locator('[data-accion="entregar"]').click();
  await p.locator('.f3-entrega input[type="number"]').first().fill('0');
  await p.locator('.f3-entrega input[type="checkbox"]').first().check();
  await p.locator('.f3-entrega input[type="text"]:visible').first().fill('Agotado en bodega F4');
  await enviarHoja(p);
  const crNoEnt = (await correos()).find(c => c.tipo === 'pedido-no-entregado' && c.enlace === '#/inventario/pedidos/' + solNo[0]);
  log('Marcar pedido sin entrega encola pedido-no-entregado al correo de quien pidió',
    correoValido(crNoEnt) && crNoEnt.paraCorreo === 'colaborador.yuliana.murcia@example.com',
    JSON.stringify(crNoEnt));

  // 3. Enlace directo después de iniciar sesión (pantalla de entrada -> entra con hash #/inventario/compras/<id>).
  await p.click('#btnPersona');
  await p.waitForSelector('#shPersona:not([hidden])');
  await p.click('#btnSalir');
  await hasta(p, () => !document.getElementById('vEntrada').hidden);
  await p.goto(URL + '#/inventario/compras/' + compProy[0]);
  await p.waitForSelector('#btnEjemplo');
  log('Inicia sesión desde enlace directo #/inventario/compras/<id> y abre la compra',
    await entrar(p, 'coordcompras')
    && await hasta(p, () => !document.getElementById('shAccion').hidden && document.getElementById('acT').textContent.includes('Compra F4 Proyecto')));
  await foto('222-enlace-directo-compra');
  await p.click('#acCerrar');
  await p.waitForSelector('#shAccion', { state: 'hidden' });

  // 4. «Ya no existe» y «No tienes permiso para ver esto».
  await p.goto(URL + '#/inventario/compras/co-no-existe-f4');
  log('Enlace a compra inexistente muestra «Ya no existe»',
    await hasta(p, () => !document.getElementById('shAccion').hidden && document.getElementById('acT').textContent.trim() === 'Ya no existe'));
  await p.click('#acCerrar');
  await p.waitForSelector('#shAccion', { state: 'hidden' });

  // Colaborador intentando abrir compra ajena -> «No tienes permiso para ver esto».
  await cambiar(p, 'colaborador');
  await p.goto(URL + '#/inventario/compras/' + compProy[0]);
  log('Colaborador abriendo enlace de compra ajena ve «No tienes permiso para ver esto»',
    await hasta(p, () => !document.getElementById('shAccion').hidden && document.getElementById('acT').textContent.trim() === 'No tienes permiso para ver esto'));
  await foto('224-enlace-sin-permiso');

  // Perfil propio en Firebase falso. La persona de ejemplo conserva sus permisos de demostración.
  await p.click('#acCerrar');
  await p.click('#btnPersona');
  await p.click('#btnSalir');
  await p.waitForSelector('#vEntrada:not([hidden])');
  const correo = 'jefatura@ejemplo.test';
  const claveTemporal = await p.evaluate(correo => {
    const clave = crypto.randomUUID();
    const d = JSON.parse(localStorage.getItem('__fb_datos'));
    d.usuarios ||= {};
    d.usuarios.jefatura = { nombre: 'Jefatura', correo, rol: 'jefe', activo: true, codigo: 'invitacion', en: new Date().toISOString() };
    localStorage.setItem('__fb_datos', JSON.stringify(d));
    const cuentas = JSON.parse(localStorage.getItem('__fb_usuarios') || '{}');
    cuentas[correo] = { uid: 'jefatura', correo, clave, verificado: true };
    localStorage.setItem('__fb_usuarios', JSON.stringify(cuentas));
    return clave;
  }, correo);
  await p.goto(URL);
  await p.click('#ctPestanas [data-modo="entrar"]');
  await p.fill('#ctCorreo', correo);
  await p.fill('#ctClave', claveTemporal);
  await p.click('#ctBoton');
  log('Jefe con cuenta propia ve su contador de autorizaciones',
    await hasta(p, () => /Compras que te toca autorizar/.test(document.getElementById('sumInicio').textContent)));
  await p.goto(URL + ruta);
  await p.locator('#acCampos [data-accion="autorizar"]').click();
  await enviarHoja(p);
  const aprobada = (await datos()).compras[compProy[0]];
  log('La Jefe vuelve a autorizar el nuevo precio y avisa a Compras', aprobada.estado === 'autorizado'
    && aprobada.autorizaCorreo === correo && (await avisosDe('compra-autorizada')).some(c => c.total === 295001));

  log('Sin errores de página ni conexiones externas', t.errores.length === 0, t.errores.join('\n'));
} finally {
  await b.close();
  await new Promise(r => srv.close(r));
}
console.log(`${ok} bien, ${mal} mal.`);
process.exitCode = mal ? 1 : 0;
