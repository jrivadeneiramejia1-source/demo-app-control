// F1 · Proyectos con código. Chrome local y Firebase falso.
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
const hasta = (page, fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const chromeDef = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chromeExe = process.env.CHROME || (fs.existsSync(chromeDef) ? chromeDef : '');
const b = await chromium.launch(chromeExe ? { executablePath: chromeExe } : {});

async function telefono({ ancho = 412, alto = 860, oscuro = false } = {}) {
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
  await page.click(`#entradaLista [data-rol="${rol}"]`);
  return hasta(page, r => !document.getElementById('vInicio').hidden && document.getElementById('avatarTop').classList.contains('av-' + r), rol, 15000);
}
async function cambiar(page, rol) {
  await page.click('#btnPersona'); await page.waitForSelector('#shPersona:not([hidden])');
  await page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
  await page.click(`#personaLista [data-rol="${rol}"]`);
  return hasta(page, r => document.getElementById('avatarTop').classList.contains('av-' + r) && document.getElementById('shPersona').hidden, rol);
}

const abrir = async page => {
  await page.goto(URL);
  if (!await entrar(page, 'jefe')) throw Error('No se pudo entrar como Jefe.');
  await page.goto(URL + '#/inventario/proyectos');
  await page.waitForSelector('.proy-tarjeta');
  await page.waitForSelector('#toast', { state: 'hidden' });
};
async function verComo(page, rol) {
  if (!await cambiar(page, rol)) throw Error('No se pudo entrar como ' + rol);
  await page.goto(URL + '#/inventario/proyectos');
  await page.waitForSelector('.proy-tarjeta');
  await page.waitForSelector('#toast', { state: 'hidden' });
}
const foto = (page, nombre, fullPage = false) => page.screenshot({ path: path.join(CAPTURAS, nombre + '.png'), fullPage });
const tarjeta = codigo => `.proy-tarjeta[data-id="${codigo}"]`;
const nuevo = '[data-accion="nuevoproy"]';
const sinDesborde = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
  [...document.querySelectorAll('.proy-tarjeta, .proy-ficha, .proy-linea, #acForm')].every(x => !x.clientWidth || x.scrollWidth <= x.clientWidth + 1));

async function recorrido() {
  const t = await telefono({ alto: 1550 }), p = t.page;
  p.setDefaultTimeout(12000);
  const cerrar = async () => { await p.click('#acCerrar'); await p.waitForSelector('#shAccion', { state: 'hidden' }); };
  await abrir(p);
  log('Lista de cuatro proyectos con acceso de Jefe', await p.locator('.proy-tarjeta').count() === 4 && await p.isVisible(nuevo));
  log('Proyectos ordenados por estado y código', await p.locator('.proy-tarjeta').evaluateAll(tarjetas => tarjetas.map(x => x.dataset.id).join()) === 'PCN-01,CPV-03,OFI-00,PRA-02');
  log('El menú lateral incluye Proyectos', await p.locator('#navLateral [data-mod="inventario"][data-sec="proyectos"]').count() === 1);
  await foto(p, '190-proyectos-lista', true);
  await p.fill('#qInventario', 'nicolas');
  log('Encuentra al coordinador sin escribir la tilde', await hasta(p, () => document.querySelectorAll('.proy-tarjeta').length === 1 && !!document.querySelector('[data-id="PRA-02"]')));
  await p.fill('#qInventario', '');
  await p.waitForSelector(tarjeta('PCN-01'));
  await p.click(tarjeta('PRA-02'));
  await p.waitForSelector('.proy-ficha .proy-barra');
  const detalles = p.locator('.proy-bloque');
  log('Los cinco plegables tienen la flecha de Equipos', await detalles.count() === 5 && await detalles.evaluateAll(ds => ds.every(d => {
    const flecha = getComputedStyle(d.querySelector('summary'), '::before');
    return flecha.backgroundImage !== 'none' && flecha.transform !== 'none';
  })));
  await detalles.first().locator('summary').click();
  log('La flecha gira al abrir', await hasta(p, () => {
    const s = document.querySelector('.proy-bloque[open] > summary');
    return !!s && getComputedStyle(s, '::before').transform === 'none';
  }));
  const ficha = await p.textContent('.proy-ficha');
  log('Suma salidas, pagos y autorizaciones sin pagar', /88 %/.test(ficha) && /80 %/.test(ficha) && /132.000/.test(ficha) && /396.000/.test(ficha) && /1.674.000/.test(ficha), ficha);
  await foto(p, '191-proyecto-presupuesto');
  await cerrar();
  await p.click(nuevo);
  await p.fill('#prCodigo', 'pcn-01');
  await p.fill('#prNombre', 'Brigada del Río');
  await p.fill('#prFin', (new Date().getFullYear() + 1) + '-12-31');
  await p.fill('#prPresupuesto', '1200000');
  await p.click('#acPrimario');
  log('Rechaza el código repetido en minúsculas', await hasta(p, () => /Ya existe/.test(document.getElementById('acErr').textContent)));
  await p.fill('#prCodigo', 'rio-04');
  await p.selectOption('#prCoord', 'coordproyecto.sara@example.com');
  await p.selectOption('#prSede', 'Guamal');
  await foto(p, '192-proyecto-crear');
  await p.click('#acPrimario');
  await p.waitForSelector(tarjeta('RIO-04'));
  log('Crea con código en mayúsculas y guarda coordinador', await p.evaluate(() => {
    const x = JSON.parse(localStorage.getItem('__fb_datos')).proyectos['RIO-04'];
    return x.codigo === 'RIO-04' && x.coordinadorNombre === 'Sara Arenas' && x.historial.length === 1;
  }));
  await verComo(p, 'compras');
  await p.click('#btnPedirMaterial');
  await p.selectOption('#acBod', 'Bogotá');
  await p.selectOption('#acArt', 'ar-018');
  await p.fill('#acPara', 'Verificar la ruta del río');
  await p.click('#acProy-combo');
  await p.fill('.combo-busc:visible', 'rio-04');
  await p.click('.combo-op:visible:has-text("RIO-04")');
  await foto(p, '193-pedir-con-proyecto');
  await p.click('#acPrimario');
  log('Guarda id y texto del pedido', await hasta(p, () => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).solicitudes).some(s => s.proyectoId === 'RIO-04' && s.proyecto === 'RIO-04 · Brigada del Río')));
  await p.click(tarjeta('RIO-04'));
  await p.click('.proy-bloque summary:has-text("Pedido")');
  log('Aparece en Pedido y en Pendientes', /Verificar la ruta del río/.test(await p.innerText('.proy-ficha')) && /Pendientes \(1\)/.test(await p.textContent('.proy-ficha')));
  await p.waitForSelector('#toast', { state: 'hidden' });
  await foto(p, '194-proyecto-pedido');
  await cerrar();
  await cambiar(p, 'asistente');
  await p.goto(URL + '#/inventario/solicitudes');
  await p.click('#invContenido .card:has-text("Verificar la ruta del río") [data-accion="entregar"]');
  log('Bodega recibe el proyecto del pedido', await p.inputValue('#acProy') === 'RIO-04');
  await p.click('#acPrimario');
  log('La salida deja el costo de la linterna en el proyecto', await hasta(p, () => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).movimientos)
    .some(m => m.proyectoId === 'RIO-04' && m.tipo === 'salida' && m.valor === 38000 && m.solicitudId)));
  await verComo(p, 'jefe');
  await p.click(tarjeta('RIO-04'));
  await p.click('[data-accion="editarproy"]');
  await p.fill('#prNombre', 'Brigada Río Sur');
  await p.click('#acPrimario');
  log('Edita sin perder el vínculo', await hasta(p, () => /Río Sur/.test(document.getElementById('invContenido').textContent)));
  await p.click(tarjeta('RIO-04'));
  const renombrado = await p.textContent('.proy-ficha');
  log('Pedido y salida siguen en la ficha tras cambiar el nombre', /Pedido \(1\)/.test(renombrado) && /Entregado \(1\)/.test(renombrado) && /38.000/.test(renombrado));
  await p.click('[data-accion="cerrarproy"]');
  await p.click('#cfSi');
  log('Cierra y conserva el historial', await hasta(p, () => {
    const x = JSON.parse(localStorage.getItem('__fb_datos')).proyectos['RIO-04'];
    return x.estado === 'cerrado' && x.historial.length === 3;
  }));
  await verComo(p, 'compras');
  await p.click('#btnPedirCompra');
  await p.waitForSelector('#acProy-combo');
  log('Comprar solo ofrece proyectos abiertos y la opción sin proyecto', await p.evaluate(() => {
    const valores = Array.from(document.querySelectorAll('#acProy option'), o => o.value);
    return valores.includes('') && valores.includes('PCN-01') && !valores.includes('RIO-04');
  }));
  await p.selectOption('#acProy', 'PRA-02');
  await p.fill('#acQue', 'Mapa de rutas');
  await p.fill('#acValor', '30000');
  await p.fill('#acPara', 'Preparar el recorrido');
  await p.click('#acPrimario');
  log('La compra guarda proyecto y queda pendiente de autorización', await hasta(p, () => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).compras)
    .some(c => c.que === 'Mapa de rutas' && c.proyecto === 'PRA-02 · Ruta Alta' && c.proyectoId === 'PRA-02' && c.estado === 'pedido')));
  await verComo(p, 'financiero');
  log('Finanzas ve proyectos sin Nuevo proyecto', !await p.isVisible(nuevo));
  await foto(p, '195-proyectos-finanzas', true);
  await p.click(tarjeta('PRA-02'));
  log('Finanzas tampoco edita ni cierra', !await p.isVisible('[data-accion="editarproy"]') && !await p.isVisible('[data-accion="cerrarproy"]'));
  await cerrar();
  await verComo(p, 'admin');
  await p.click(tarjeta('PRA-02'));
  await p.click('[data-accion="editarproy"]');
  await p.fill('#prPresupuesto', '2202000');
  await p.click('#acPrimario');
  log('El Administrador edita y aparece la alerta del 100 % sin sumar lo que falta autorizar',
    await hasta(p, () => /Alcanzaste el 100 %/.test(document.querySelector('.proy-tarjeta[data-id="PRA-02"] .s-peligro')?.textContent)));
  await p.waitForSelector('#toast', { state: 'hidden' });
  await p.click(tarjeta('PRA-02'));
  await foto(p, '198-proyecto-limite');
  await cerrar();
  await cambiar(p, 'equipos');
  await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('__fb_datos'));
    delete d.hojas.ac3.proyectoId;
    d.hojas.ac3.proyecto = 'Visita antigua';
    return window.nube.lote([['set', 'hojas', 'ac3', d.hojas.ac3]]);
  });
  await p.goto(URL + '#/equipos/hacer');
  await p.waitForFunction(() => window.App.S.datos.hojas.some(h => h.id === 'ac3' && h.proyecto === 'Visita antigua'));
  await p.click('#eqContenido [data-accion="corregir"][data-id="ac3"]');
  log('El acta anterior sin id conserva su proyecto', await p.textContent('#ehProy option:checked') === 'Visita antigua');
  await p.selectOption('#ehProy', 'PRA-02');
  await p.click('#eqPrimario');
  log('Al corregir el acta se enlazan el acta y el equipo', await hasta(p, () => {
    const d = JSON.parse(localStorage.getItem('__fb_datos'));
    return d.hojas.ac3.proyectoId === 'PRA-02' && d.hojas.ac3.codigoProyecto === 'PRA-02' && d.equipos['eq-005'].proyectoId === 'PRA-02';
  }));
  const o = await telefono({ ancho: 360, alto: 1550, oscuro: true });
  await abrir(o.page);
  log('Lista oscura sin desbordes a 360 px', await sinDesborde(o.page));
  await foto(o.page, '196-proyectos-oscuro-360', true);
  await o.page.setViewportSize({ width: 360, height: 800 });
  await o.page.click(tarjeta('PRA-02'));
  await o.page.waitForSelector('.proy-ficha');
  log('Ficha oscura sin desbordes a 360 px', await sinDesborde(o.page));
  await foto(o.page, '197-proyecto-oscuro-360');
  const errores = [...t.errores, ...o.errores];
  log('Sin errores ni salidas a internet', !errores.length, errores.join('\n'));
}
try { await recorrido(); }
finally { await b.close(); srv.close(); }
console.log(`${ok} bien, ${mal} mal`);
process.exitCode = mal ? 1 : 0;
