// F5 · Pedido desde texto con Gemini (solo demo). Chrome local, Firebase falso y Worker falso.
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
const WORKER_URL = 'https://agente-demo.prueba.local';

const configDe = iaPedidos => `
window.FIREBASE_CONFIG = { apiKey: "clave-de-prueba", authDomain: "demo.firebaseapp.com", projectId: "demo-app-control", appId: "1:1:web:1" };
window.AGENTE_DEMO = { url: "${WORKER_URL}" };
window.IA_PEDIDOS = ${iaPedidos ? 'true' : 'false'};
`;

let ok = 0, mal = 0;
const log = (n, t, x) => { t ? ok++ : mal++; console.log((t ? 'OK   ' : 'FALLA') + ' ' + n + (t || x == null ? '' : '\n      ' + x)); };
const hasta = (page, fn, arg, ms = 10000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const chromeDef = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chromeExe = process.env.CHROME || (fs.existsSync(chromeDef) ? chromeDef : '');
const b = await chromium.launch(chromeExe ? { executablePath: chromeExe } : {});

async function abrirCtx({ ancho = 412, alto = 860, oscuro = false, iaPedidos = true, responderWorker } = {}) {
  const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO' });
  const errores = [], peticiones = [];
  await ctx.route(/\/config\.js/, r => r.fulfill({ body: configDe(iaPedidos), contentType: 'text/javascript' }));
  await ctx.route(/gstatic\.com\/firebasejs\//, r => r.fulfill({ body: fs.readFileSync(path.join(RAIZ, 'pruebas', r.request().url().split('/').pop())), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(u => u.href.startsWith(WORKER_URL), async r => {
    const req = r.request();
    const cuerpo = req.postData() ? JSON.parse(req.postData()) : null;
    peticiones.push({ url: req.url(), metodo: req.method(), auth: req.headers().authorization || '', cuerpo });
    if (!responderWorker) return r.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'gemini', detalle: 'Sin respuesta configurada' }) });
    const resp = await responderWorker({ url: req.url(), cuerpo, auth: req.headers().authorization || '' });
    return r.fulfill({ status: resp.status || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(resp.body) });
  });
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1/.test(u.href) && !/gstatic\.com\/firebasejs/.test(u.href) && !u.href.startsWith(WORKER_URL), r => {
    if (/kaspersky-labs\.com/i.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    errores.push('salió a internet: ' + r.request().url());
    return r.abort();
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errores.push('error: ' + e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    if (modoWorker === 'error' && /status of 502/i.test(m.text())) return;
    errores.push('consola: ' + m.text());
  });
  return { ctx, page, errores, peticiones };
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
  return hasta(page, r => document.getElementById('avatarTop').classList.contains('av-' + r) && document.getElementById('shPersona').hidden, rol);
}

let modoWorker = 'ok';
let soltarWorker = null;
const responderWorker = async ({ cuerpo }) => {
  if (modoWorker === 'esperar') {
    await new Promise(res => { soltarWorker = res; });
  }
  if (modoWorker === 'error') {
    return { status: 502, body: { ok: false, error: 'cupo', detalle: 'Sin cupo gratis' } };
  }
  const arts = cuerpo.articulos || [];
  const lap = arts.find(a => /lapicero/i.test(a.nombre)) || arts[0];
  const gua = arts.find(a => /guante|libreta|marcador/i.test(a.nombre) && a.id !== lap?.id) || arts[1] || arts[0];
  return {
    status: 200,
    body: {
      ok: true,
      modelo: 'gemini-3.1-flash-lite',
      lineas: [
        { texto: 'diez lapiceros azules para taller', articuloId: lap.id, nombre: lap.nombre, cantidad: 10, unidad: lap.unidad || 'unidades', confianza: 0.96, nota: '' },
        { texto: 'cinco del equipo de campo', articuloId: gua.id, nombre: gua.nombre, cantidad: 5, unidad: gua.unidad || 'unidades', confianza: 0.55, nota: 'Confirmar referencia exacta' },
        { texto: '3 carpas impermeables grandes', articuloId: null, nombre: 'Carpa impermeable grande', cantidad: 3, unidad: 'unidades', confianza: 0.4, nota: 'No aparece en esta bodega' }
      ]
    }
  };
};

const t1 = await abrirCtx({ ancho: 412, alto: 860, oscuro: false, iaPedidos: true, responderWorker });
const p = t1.page;
p.setDefaultTimeout(12000);
const foto = async (page, nombre) => {
  await page.waitForSelector('#toast', { state: 'hidden' });
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && (!document.getElementById('acForm') || document.getElementById('acForm').scrollWidth <= innerWidth));
  log('Sin desborde · ' + nombre, ancho);
  await page.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
};

try {
  await p.goto(URL);
  log('Entra como Jefe y siembra datos de ejemplo', await entrar(p, 'jefe') && await hasta(p, () => (window.App?.S?.datos?.articulos || []).length > 5));
  log('Cambia a Coordinador de proyecto', await cambiar(p, 'coordproyecto'));
  await p.goto(URL + '#/inventario/solicitudes');
  await p.waitForSelector('#btnPedirMaterial');
  await p.click('#btnPedirMaterial');
  await p.waitForSelector('#acBod');
  await p.selectOption('#acProy', 'PCN-01');
  await p.selectOption('#acBod', 'Riohacha');
  await p.locator('.f3-panel summary').filter({ hasText: 'Pegar una lista' }).click();

  const btnIaVisible = await p.locator('#f3LeerIa').isVisible();
  const altoBtnIa = await p.locator('#f3LeerIa').evaluate(el => el.getBoundingClientRect().height);
  log('Con IA_PEDIDOS=true muestra el botón «Leer con IA (prueba)» (>= 44 px)',
    btnIaVisible && await p.textContent('#f3LeerIa') === 'Leer con IA (prueba)' && altoBtnIa >= 44,
    `visible=${btnIaVisible}, alto=${altoBtnIa}`);

  await p.fill('#f3Texto', 'Hola equipo,\nNecesitamos diez lapiceros azules para taller, cinco del equipo de campo y 3 carpas impermeables grandes.\nGracias.');
  modoWorker = 'esperar';
  await p.click('#f3LeerIa');
  log('Mientras lee muestra «Leyendo con Gemini…» y deshabilita botones',
    await hasta(p, () => document.getElementById('f3Aviso')?.textContent === 'Leyendo con Gemini…' && document.getElementById('f3LeerIa')?.disabled === true));
  await foto(p, '230-leyendo-gemini');

  modoWorker = 'ok';
  if (soltarWorker) soltarWorker();
  await p.waitForSelector('#f3Previa .f3-previa');

  const pet = t1.peticiones[0];
  log('Envía POST /pedido con token Bearer, texto y catálogo de la bodega',
    !!pet && pet.url === WORKER_URL + '/pedido' && pet.metodo === 'POST'
    && /^Bearer token-falso-/.test(pet.auth)
    && pet.cuerpo.texto.includes('diez lapiceros azules')
    && Array.isArray(pet.cuerpo.articulos) && pet.cuerpo.articulos.length > 0
    && pet.cuerpo.articulos.every(a => a.id && a.nombre && 'unidad' in a && 'categoria' in a),
    JSON.stringify(pet && { url: pet.url, auth: pet.auth, nArt: pet.cuerpo?.articulos?.length }));

  const rev = await p.evaluate(() => {
    const filas = [...document.querySelectorAll('#f3Previa .f3-previa')];
    return {
      total: filas.length,
      aviso: document.getElementById('f3Aviso')?.textContent || '',
      f0Checked: document.getElementById('f3Elegir0')?.checked,
      f0Duda: filas[0]?.classList.contains('f3-previa-duda'),
      f1Checked: document.getElementById('f3Elegir1')?.checked,
      f1Duda: filas[1]?.classList.contains('f3-previa-duda'),
      f1Txt: filas[1]?.textContent || '',
      f1Sel: document.getElementById('f3Corregir1')?.value || '',
      f2Duda: filas[2]?.classList.contains('f3-previa-duda'),
      f2Sel: document.getElementById('f3Corregir2')?.value || ''
    };
  });
  log('Tabla de revisión marca baja confianza (55 % y ausente) y preselecciona la coincidencia segura',
    rev.total === 3 && rev.f0Checked === true && rev.f0Duda === false
    && rev.f1Checked === false && rev.f1Duda === true && /Baja confianza \(55 %\)/.test(rev.f1Txt) && rev.f1Txt.includes('Confirmar referencia exacta') && rev.f1Sel !== ''
    && rev.f2Duda === true && rev.f2Sel === '',
    JSON.stringify(rev));

  await p.evaluate(() => { document.getElementById('f3Aviso')?.scrollIntoView({ block: 'start' }); });
  await foto(p, '231-gemini-revision-claro');

  // Probar modo oscuro a 360 px sin desborde
  await p.setViewportSize({ width: 360, height: 860 });
  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await p.waitForTimeout(250);
  await p.evaluate(() => { document.getElementById('f3Aviso')?.scrollIntoView({ block: 'start' }); });
  await foto(p, '232-gemini-revision-oscuro');
  await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await p.waitForTimeout(250);
  await p.setViewportSize({ width: 412, height: 860 });

  // Marcar la línea dudosa ya preseleccionada y agregar selección al pedido
  await p.check('#f3Elegir1');
  await p.click('#f3UsarLista');
  const agregadas = await p.evaluate(() => [...document.querySelectorAll('#f3Lineas .f3-fila')].map(f => ({
    id: f.querySelector('select')?.value,
    cant: f.querySelector('input[type="number"]')?.value
  })));
  log('Agrega al pedido las líneas aprobadas con sus cantidades (10 y 5)',
    agregadas.length === 2 && agregadas.some(x => x.cant === '10') && agregadas.some(x => x.cant === '5'),
    JSON.stringify(agregadas));

  // Fallo de Gemini → respaldo con el lector normal
  await p.locator('.f3-panel summary').filter({ hasText: 'Pegar una lista' }).click();
  modoWorker = 'error';
  await p.fill('#f3Texto', '3 lapiceros\n2 cuadernos');
  await p.click('#f3LeerIa');
  await hasta(p, () => (document.getElementById('f3Aviso')?.textContent || '').includes('No se pudo leer con IA. Usé el lector normal.'));
  const respaldo = await p.evaluate(() => ({
    aviso: document.getElementById('f3Aviso')?.textContent || '',
    filas: document.querySelectorAll('#f3Previa .f3-previa').length,
    btnUsar: !document.getElementById('f3UsarLista')?.hidden
  }));
  log('Si falla Gemini muestra aviso exacto y usa el lector normal sin IA',
    respaldo.aviso.includes('No se pudo leer con IA. Usé el lector normal.') && respaldo.filas === 2 && respaldo.btnUsar,
    JSON.stringify(respaldo));
  await p.locator('#f3Aviso').scrollIntoViewIfNeeded();
  await foto(p, '233-gemini-respaldo-local');

  // También funciona en Pedir una compra (incluye comprar por nombre cuando articuloId es null)
  await p.click('#acCerrar');
  const confirmar = p.locator('#shConfirmar:not([hidden]) #cfSi');
  if (await confirmar.count()) await confirmar.click();
  await p.waitForSelector('#shAccion', { state: 'hidden' });

  await p.click('#btnPedirCompra');
  await p.waitForSelector('#f3BodCompra');
  await p.selectOption('#f3BodCompra', 'Riohacha');
  await p.locator('.f3-panel summary').filter({ hasText: 'Pegar una lista' }).click();
  modoWorker = 'ok';
  await p.fill('#f3Texto', 'Necesito 3 carpas impermeables grandes');
  await p.click('#f3LeerIa');
  await p.waitForSelector('#f3Previa .f3-previa');
  await p.check('#f3Elegir2');
  await p.click('#f3UsarLista');
  const compraOk = await p.evaluate(() => {
    const nombres = [...document.querySelectorAll('#acQue, [data-lx="que"]')].map(i => i.value);
    return nombres.some(n => /Carpa impermeable grande/i.test(n));
  });
  log('En Pedir compra permite agregar artículo sin id del catálogo por nombre', compraOk);

  log('Sin errores de página ni salidas inesperadas (IA_PEDIDOS=true)', t1.errores.length === 0, t1.errores.join('\n'));

  // 2. Contexto con IA_PEDIDOS = false (como en control-real): botón oculto
  const t2 = await abrirCtx({ ancho: 412, alto: 860, oscuro: false, iaPedidos: false, responderWorker });
  const p2 = t2.page;
  p2.setDefaultTimeout(12000);
  await p2.goto(URL);
  await entrar(p2, 'jefe');
  await hasta(p2, () => (window.App?.S?.datos?.articulos || []).length > 5);
  await cambiar(p2, 'coordproyecto');
  await p2.goto(URL + '#/inventario/solicitudes');
  await p2.waitForSelector('#btnPedirMaterial');
  await p2.click('#btnPedirMaterial');
  await p2.waitForSelector('#acBod');
  await p2.locator('.f3-panel summary').filter({ hasText: 'Pegar una lista' }).click();
  log('Con IA_PEDIDOS=false el botón «Leer con IA (prueba)» NO existe en Pedir material',
    await p2.locator('#f3LeerIa').count() === 0 && await p2.locator('#f3Leer').isVisible());
  await foto(p2, '234-sin-ia-real');
  await p2.fill('#f3Texto', '2 lapiceros');
  await p2.click('#f3Leer');
  await p2.waitForSelector('#f3Previa .f3-previa');
  log('Con IA_PEDIDOS=false el lector normal funciona y nunca llama al Worker',
    await p2.locator('#f3Previa .f3-previa').count() === 1 && t2.peticiones.length === 0);

  await p2.click('#acCerrar');
  await p2.waitForSelector('#shAccion', { state: 'hidden' });
  await p2.click('#btnPedirCompra');
  await p2.waitForSelector('#f3BodCompra');
  await p2.locator('.f3-panel summary').filter({ hasText: 'Pegar una lista' }).click();
  log('Con IA_PEDIDOS=false el botón «Leer con IA (prueba)» tampoco existe en Pedir compra',
    await p2.locator('#f3LeerIa').count() === 0 && await p2.locator('#f3Leer').isVisible());
  log('Sin errores de página ni salidas inesperadas (IA_PEDIDOS=false)', t2.errores.length === 0, t2.errores.join('\n'));
  await t2.ctx.close();
  await t1.ctx.close();
} finally {
  await b.close();
  await new Promise(r => srv.close(r));
}
console.log(ok + ' bien, ' + mal + ' mal');
process.exitCode = mal ? 1 : 0;
