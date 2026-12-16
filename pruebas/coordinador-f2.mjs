// F2 · Confirmación de compras. Chrome local y Firebase falso.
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
  await page.locator(`#personaLista [data-rol="${rol}"]`).first().click();
  return hasta(page, r => document.getElementById('avatarTop').classList.contains('av-' + r) && document.getElementById('shPersona').hidden, rol);
}

const t = await telefono({ ancho: 360, alto: 860, oscuro: true }), p = t.page;
p.setDefaultTimeout(12000);
const foto = async nombre => {
  await p.waitForSelector('#toast', { state: 'hidden' });
  await p.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
  log('Sin desborde · ' + nombre, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('acForm').scrollWidth <= innerWidth));
};
const ir = async (rol, seccion = 'hacer') => {
  if (!await cambiar(p, rol)) throw Error('No se pudo entrar como ' + rol);
  await p.goto(URL + '#/inventario/' + seccion);
  await p.waitForSelector('#invContenido .card');
};
const enviar = async () => {
  await p.click('#acPrimario');
  await p.waitForSelector('#shAccion', { state: 'hidden' });
};
const compra = () => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).compras).find(x => x.que === 'Lonetas de campo'));
const abrir = () => p.locator('#invContenido [data-accion="vercompra"]').filter({ hasText: 'Lonetas de campo' }).first().click();
try {
  await p.addInitScript(() => {
    const guardar = Storage.prototype.setItem;
    window.existenciasFueraDeLote = [];
    Storage.prototype.setItem = function (clave, valor) {
      if (clave === '__fb_datos') {
        const { articulos = {}, existenciasProyecto: copias = {} } = JSON.parse(valor);
        const ids = new Set([...Object.keys(articulos), ...Object.keys(copias)]);
        for (const id of ids) {
          const a = articulos[id], c = copias[id];
          if (!a || !c || c.cantidad !== a.cantidad || c.hay !== (a.cantidad > 0)
              || Object.keys(c).length !== 7
              || ['nombre', 'bodega', 'categoria', 'unidad', 'codigo'].some(k => c[k] !== (a[k] || ''))) {
            window.existenciasFueraDeLote.push(id);
          }
        }
      }
      return guardar.call(this, clave, valor);
    };
  });
  await p.goto(URL);
  await entrar(p, 'jefe');
  await ir('coordproyecto');
  await p.waitForSelector('.proy-tarjeta');
  log('Sara solo recibe sus dos proyectos, sus registros y cantidades sin costos', await p.evaluate(() => {
    const d = window.App.S.datos;
    return d.proyectos.length === 2 && d.proyectos.every(x => x.coordinadorCorreo === 'coordproyecto.sara@example.com')
      && d.articulos.some(x => x.cantidad > 1) && d.articulos.every(x => !('costo' in x))
      && [d.compras, d.solicitudes, d.movimientos].every(xs => xs.length && xs.every(x => x.proyectoId === 'PCN-01'));
  }));
  await foto('200-coordinadora-oscuro');
  await p.click('#btnPedirMaterial');
  await p.selectOption('#acArt', 'ar-018');
  await p.fill('#acCant', '1');
  await p.fill('#acPara', 'Trabajo de campo');
  await p.selectOption('#acProy', 'CPV-03');
  await enviar();
  log('Pide material para su segundo proyecto', await hasta(p, () => window.App.S.datos.solicitudes.some(s => s.proyectoId === 'CPV-03' && s.pideRol === 'coordproyecto')));
  await p.click('#btnPedirCompra');
  log('Solo se ofrecen PCN y CPV', await p.evaluate(() => Array.from(document.querySelectorAll('#acProy option'), o => o.value).filter(Boolean).sort().join() === 'CPV-03,PCN-01'));
  await p.fill('#acQue', 'Lonetas de campo');
  await p.fill('#acValor', '30000');
  await p.fill('#acPara', 'Proteger las mesas');
  await p.click('#acPrimario');
  log('Proyecto obligatorio', await p.isVisible('#acErr'));
  await p.selectOption('#acProy', 'PCN-01');
  await enviar();
  log('Nace pedida', (await compra()).estado === 'pedido');
  await ir('compras');
  await p.locator('#invContenido .tarea').filter({ hasText: 'Lonetas de campo' }).locator('[data-accion="cotizar"]').click();
  await p.fill('#cotProv', 'Textiles del Norte');
  await p.fill('#cotValor0', '35000');
  await foto('201-cotizar');
  await enviar();
  log('Cotizada con aviso para Sara', (await compra()).estado === 'por-proyecto' && await p.evaluate(() =>
    Object.values(JSON.parse(localStorage.getItem('__fb_datos')).avisos).some(a => a.paraCorreo === 'coordproyecto.sara@example.com' && a.texto.includes('Lonetas'))));
  await ir('coordproyecto');
  await abrir();
  log('Muestra total, presupuesto y saldo', /35.000[\s\S]*Gasto vs presupuesto[\s\S]*quedarían/i.test(await p.innerText('#acCampos')));
  await foto('202-confirmar');
  await enviar();
  const c = await compra();
  log('Confirma su propio pedido', c.totalConfirmado === 35000 && c.confirmaCorreo === 'coordproyecto.sara@example.com' && !!c.fechaConfirmacion);
  await ir('gerente', 'resumen');
  log('Gerente general espera la decisión de Compras en una compra de proyecto', !await p.locator('#invContenido .tarea').filter({ hasText: 'Lonetas de campo' }).count());
  await ir('coordcompras');
  await p.locator('#invContenido .tarea').filter({ hasText: 'Lonetas de campo' }).locator('[data-accion="autorizar"]').click();
  await foto('203-autorizar');
  await enviar();
  log('Autoriza el Coordinador de compras', (await compra()).estado === 'autorizado');
  await ir('compras', 'compras');
  await abrir();
  await p.click('#acCampos [data-accion="cotizar"]');
  await p.fill('#cotValor0', '39000');
  await enviar();
  log('Al superar 10 % pierde la autorización', (await compra()).estado === 'por-proyecto' && !(await compra()).autorizaCorreo);
  await ir('coordproyecto');
  await abrir();
  await p.click('#acSecundario');
  await p.click('#acPrimario');
  log('Devolver exige motivo', await p.isVisible('#acErr'));
  await p.fill('#cotMotivo', 'Cotiza otra tela');
  await foto('204-devolver');
  await enviar();
  log('Vuelve a Compras con motivo', (await compra()).motivoDevolucion === 'Cotiza otra tela' && (await compra()).estado === 'pedido');
  await ir('compras');
  log('Compras ve el motivo y puede volver a cotizar', await hasta(p, () => document.querySelector('#invContenido').textContent.includes('Cotiza otra tela') && !!document.querySelector('[data-accion="cotizar"]')));
  await p.goto(URL + '#/inventario/compras');
  await p.click('#invContenido [data-accion="vercompra"][data-id="co-003"]');
  await p.click('#acCampos [data-accion="cotizar"]');
  await p.fill('#cotValor0', '225000');
  await enviar();
  log('La primera recotización de una compra vieja guarda líneas y vuelve al proyecto', await p.evaluate(() => {
    const c = JSON.parse(localStorage.getItem('__fb_datos')).compras['co-003'];
    return c.estado === 'por-proyecto' && c.lineas.length === 1 && c.lineas[0].valor === 225000;
  }));
  await ir('asistente', 'conteo');
  await p.click('#invContenido [data-accion="conteo"]');
  await p.selectOption('#acBod', 'Riohacha');
  await p.click('#acPrimario');
  await p.waitForSelector('#acCampos input[data-art]');
  const contados = await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('__fb_datos'));
    return [...document.querySelectorAll('#acCampos input[data-art]')].slice(0, 6)
      .map(i => [i.id, d.articulos[i.dataset.art].cantidad + 1]);
  });
  for (const [id, cantidad] of contados) await p.fill('#' + id, String(cantidad));
  await p.click('#acPrimario');
  await p.fill('#acMotivo', 'Conteo de prueba en dos lotes');
  const lotesAntes = await p.evaluate(() => window.__fbEscrituras);
  await enviar();
  log('Conteo ajusta seis artículos en dos lotes', contados.length === 6 && await p.evaluate(({ contados, lotesAntes }) => {
    const d = JSON.parse(localStorage.getItem('__fb_datos'));
    return window.__fbEscrituras - lotesAntes === 2 && contados.every(([id, cantidad]) => d.articulos[id.slice(3)].cantidad === cantidad);
  }, { contados, lotesAntes }));
  await ir('jefe', 'proyectos');
  await p.evaluate(() => window.nube.sembrar(true, 'jefe'));
  log('La copia sin precios coincide en cada escritura de carga, conteo y reinicio', await p.evaluate(() => !window.existenciasFueraDeLote.length),
    await p.evaluate(() => window.existenciasFueraDeLote.join(', ')));
  log('Sin errores ni llamadas externas', !t.errores.length, t.errores.join(', '));
} catch (e) {
  console.error(await p.innerText('body'), t.errores);
  throw e;
} finally {
  await b.close();
  srv.close();
}
console.log(ok + ' bien, ' + mal + ' mal');
if (mal) process.exitCode = 1;
