// Prueba App Check en Chrome con Firebase falso y sin conexión externa.
// Uso: node pruebas/appcheck.mjs (CHROME puede indicar un ejecutable de Chrome).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const CONFIG = `window.FIREBASE_CONFIG = { apiKey: 'clave-de-prueba', authDomain: 'demo.firebaseapp.com',
  projectId: 'demo-app-control', appId: '1:1:web:1' };
  window.PERSONAS_PRUEBA = true;`;
const MODULO = 'firebase-app-check.js';

const srv = http.createServer((req, res) => {
  const ruta = new URL(req.url, 'http://127.0.0.1').pathname;
  const archivo = path.join(RAIZ, ruta === '/' ? 'index.html' : ruta);
  if (!archivo.startsWith(RAIZ) || !fs.statSync(archivo, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(archivo)] || 'application/octet-stream' });
  fs.createReadStream(archivo).pipe(res);
});
await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
const origen = `http://127.0.0.1:${srv.address().port}`;

async function probar(navegador, { titulo, llave, falla = false }) {
  const ctx = await navegador.newContext({ serviceWorkers: 'block' });
  const pedidos = [];
  const errores = [];
  const avisos = [];
  try {
    await ctx.route(u => u.origin !== origen || u.pathname === '/config.js', r => {
      const url = new URL(r.request().url());
      if (url.origin === origen) {
        return r.fulfill({ body: `${CONFIG}\nwindow.APPCHECK_SITE_KEY = ${JSON.stringify(llave)};`, contentType: 'text/javascript' });
      }
      if (url.hostname === 'www.gstatic.com' && /^\/firebasejs\/[^/]+\/firebase-(app|app-check|auth|firestore)\.js$/.test(url.pathname)) {
        const archivo = path.basename(url.pathname);
        if (archivo === MODULO) {
          pedidos.push(url.pathname);
          if (falla) return r.abort('failed');
        }
        return r.fulfill({ path: path.join(RAIZ, 'pruebas', archivo), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
      }
      if (/kaspersky-labs\.com/i.test(url.hostname)) return r.fulfill({ body: '', contentType: 'text/javascript' });
      errores.push('salida a internet: ' + url.href);
      return r.abort();
    });

    const page = await ctx.newPage();
    page.on('pageerror', e => errores.push(e.message));
    page.on('console', m => { if (m.type() === 'warning') avisos.push(m.text()); });
    await page.goto(origen);
    await page.waitForSelector('#vEntrada:not([hidden])', { timeout: 8000 });
    assert.equal(await page.locator('#avisoError').isVisible(), false, 'La entrada debe abrir sin aviso de error');

    await page.click('#btnEjemplo');
    await page.evaluate(() => { document.getElementById('ejTodas').open = true; });
    await page.click('#entradaLista [data-rol="jefe"]');
    await page.waitForSelector('#vInicio:not([hidden]) #sumInicio .sum', { timeout: 12000 });
    assert.equal(await page.locator('#avisoError').isVisible(), false, 'Inicio debe abrir sin aviso de error');
    assert.deepEqual(errores, []);
    assert.deepEqual(pedidos, llave ? [`/firebasejs/10.12.2/${MODULO}`] : []);
    assert.deepEqual(await page.evaluate(() => window.__fbAppCheck), llave && !falla ? {
      app: '[DEFAULT]', llave, isTokenAutoRefreshEnabled: true
    } : undefined);
    const avisosAppCheck = avisos.filter(aviso => aviso.includes('App Check'));
    assert.equal(avisosAppCheck.length, falla ? 1 : 0);
    if (falla) assert.ok(!avisosAppCheck[0].includes(llave), 'El aviso debe omitir la llave');
    console.log('OK   ' + titulo);
  } finally {
    await ctx.close();
  }
}

const chromeDef = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const executablePath = process.env.CHROME || (fs.existsSync(chromeDef) ? chromeDef : undefined);
let navegador;
try {
  navegador = await chromium.launch({ executablePath });
  await probar(navegador, { titulo: 'Llave vacía: la app abre sin pedir App Check', llave: '' });
  await probar(navegador, { titulo: 'Con llave: App Check se inicia con renovación automática y la app abre', llave: 'llave-de-prueba' });
  await probar(navegador, { titulo: 'Si falla el módulo, la app abre sin mostrar errores', llave: 'llave-de-prueba', falla: true });
} finally {
  await navegador?.close();
  await new Promise(resolve => srv.close(resolve));
}
