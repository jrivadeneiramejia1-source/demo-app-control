// Aviso de privacidad, con Firebase falso y sin salir a internet. Ejecutar con node pruebas/privacidad.mjs.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const raiz = fileURLToPath(new URL('../', import.meta.url));
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.json': 'application/json' };
const servidor = http.createServer((req, res) => {
  const ruta = new URL(req.url, 'http://localhost').pathname;
  const archivo = path.join(raiz, ruta === '/' ? 'index.html' : decodeURIComponent(ruta));
  if (!archivo.startsWith(raiz) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': tipos[path.extname(archivo)] || 'application/octet-stream' }).end(fs.readFileSync(archivo));
});
const chromeDef = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chrome = process.env.CHROME || (fs.existsSync(chromeDef) ? chromeDef : undefined);
const navegador = await chromium.launch({ executablePath: chrome });

const aviso = '#vPrivacidad:not([hidden])';
const ver = (page, selector) => page.locator(selector).waitFor({ state: 'visible' });
const correo = 'privacidad@ejemplo.test', uid = 'uid-privacidad', clave = 'Temporal-2026-AB';
const anterior = 'Cuenta-2026-AB';
const sesion = page => page.evaluate(() => localStorage.getItem('__fb_actual') || '');
const perfil = page => page.evaluate(uid => JSON.parse(localStorage.getItem('__fb_datos')).usuarios[uid], uid);

async function preparar({ activo, temporal = false, oscuro = false }) {
  const ctx = await navegador.newContext({ viewport: { width: 375, height: 667 }, colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO' });
  const errores = [];
  await ctx.addInitScript(activo => {
    if (activo) window.AVISO_PRIVACIDAD = true;
    window.oyentesPrivacidad = [];
  }, activo);
  await ctx.route(/\/config\.js/, r => r.fulfill({
    body: "window.FIREBASE_CONFIG = { apiKey: 'clave-de-prueba', authDomain: 'demo.firebaseapp.com', projectId: 'demo-app-control', appId: '1:1:web:1' }; window.AVISO_PRIVACIDAD ??= false;",
    contentType: 'text/javascript'
  }));
  await ctx.route(/gstatic\.com\/firebasejs\//, r => {
    const nombre = new URL(r.request().url()).pathname.split('/').pop();
    let body = fs.readFileSync(path.join(raiz, 'pruebas', nombre), 'utf8');
    if (nombre === 'firebase-firestore.js') {
      body = body.replace('export function onSnapshot(ref, a, b, c) {',
        'export function onSnapshot(ref, a, b, c) { window.oyentesPrivacidad.push(ref.path);');
      body = body.replace('export function updateDoc(ref, data) {',
        "export function updateDoc(ref, data) { if (data.privacidad && window.fallarPrivacidad) return Promise.reject({ code: 'unavailable' });");
    }
    return r.fulfill({ body, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
  });
  await ctx.route(u => u.hostname !== '127.0.0.1' && !/gstatic\.com\/firebasejs/.test(u.href), r => {
    if (/kaspersky-labs\.com/i.test(r.request().url())) return r.fulfill({ body: '', contentType: 'text/javascript' });
    errores.push('Salida a internet: ' + r.request().url());
    return r.abort();
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errores.push(e.message));
  await page.goto(`http://127.0.0.1:${servidor.address().port}/`);
  await ver(page, '#vEntrada');
  await page.evaluate(({ correo, uid, clave, temporal }) => {
    const datos = { usuarios: { [uid]: { nombre: 'Persona local', correo, rol: 'asistente', activo: true, debeCambiarClave: temporal } } };
    localStorage.setItem('__fb_datos', JSON.stringify(datos));
    localStorage.setItem('__fb_usuarios', JSON.stringify({ [correo]: { uid, correo, clave, verificado: true } }));
  }, { correo, uid, clave, temporal });
  return { ctx, page, errores };
}

async function entrar(page, password = clave) {
  await page.click('#ctPestanas [data-modo="entrar"]');
  await page.fill('#ctCorreo', correo);
  await page.fill('#ctClave', password);
  await page.click('#ctBoton');
}
async function revisarAxe(page) {
  await page.addScriptTag({ content: fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  const violaciones = await page.evaluate(async () => {
    const { violations } = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
    return violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id);
  });
  assert.deepEqual(violaciones, []);
}

try {
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const { ctx, page, errores } = await preparar({ activo: true, temporal: true });
  await entrar(page);
  await ver(page, '#vClave');
  assert.equal(await page.locator(aviso).count(), 0);
  await page.fill('#clNueva', anterior);
  await page.fill('#clRepite', anterior);
  await page.click('#clBoton');
  await ver(page, aviso);
  assert.equal(await page.locator('#vClave').isVisible(), false);
  assert.equal(await page.locator('#privacidadAceptar').isDisabled(), true);
  assert.equal(await page.locator('#privacidadBorrador').textContent(), 'BORRADOR para revisión de jurídica');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tPrivacidad');
  assert.equal(await page.locator('#tabs').isVisible(), false);
  assert.deepEqual(await page.evaluate(() => window.oyentesPrivacidad), ['usuarios/' + uid]);
  assert.ok(await page.evaluate(() => {
    const texto = document.getElementById('privacidadTexto');
    return texto.scrollHeight > texto.clientHeight && document.documentElement.scrollWidth === innerWidth;
  }));
  await revisarAxe(page);
  console.log('OK   Clave temporal primero, aviso a 375 px, foco en título, axe claro y solo oyente del perfil');

  await page.click('#privacidadSalir');
  await ver(page, '#vEntrada');
  assert.equal(await sesion(page), '');
  assert.equal((await perfil(page)).privacidad, undefined);
  console.log('OK   No acepto cierra sesión sin guardar');

  await entrar(page, anterior);
  await ver(page, aviso);
  await page.evaluate(() => { window.fallarPrivacidad = true; });
  await page.check('#privacidadCasilla');
  await page.click('#privacidadAceptar');
  await ver(page, '#privacidadErr');
  assert.match(await page.locator('#privacidadErr').textContent(), /No se pudo guardar tu autorización/);
  assert.equal(await page.locator('#privacidadAceptar').isEnabled(), true);
  assert.equal((await perfil(page)).privacidad, undefined);
  assert.ok((await page.evaluate(() => window.oyentesPrivacidad)).every(ruta => ruta === 'usuarios/' + uid));
  await page.evaluate(() => { window.fallarPrivacidad = false; });
  await page.click('#privacidadAceptar');
  await ver(page, '#vInicio');
  const guardada = (await perfil(page)).privacidad;
  assert.equal(guardada.version, 1);
  assert.ok(Number.isFinite(Date.parse(guardada.aceptoEn)));
  assert.ok((await page.evaluate(() => window.oyentesPrivacidad)).includes('articulos'));
  assert.equal(await page.locator(aviso).count(), 0);
  console.log('OK   Si falla la escritura se puede reintentar; al confirmar guarda versión y hora y abre la app');

  await page.reload();
  await ver(page, '#vInicio');
  assert.equal(await page.locator(aviso).count(), 0);
  await page.route(/\/privacidad\.js/, r => r.fulfill({
    body: fs.readFileSync(path.join(raiz, 'privacidad.js'), 'utf8') + '\nwindow.AVISO_PRIVACIDAD_TEXTO.version = 2;',
    contentType: 'text/javascript'
  }));
  await page.reload();
  await ver(page, aviso);
  assert.equal(await page.locator('#privacidadAceptar').isDisabled(), true);
  assert.deepEqual(await page.evaluate(() => window.oyentesPrivacidad), ['usuarios/' + uid]);
  await page.check('#privacidadCasilla');
  await page.click('#privacidadAceptar');
  await ver(page, '#vInicio');
  assert.equal((await perfil(page)).privacidad.version, 2);
  assert.deepEqual(errores, []);
  await ctx.close();
  console.log('OK   Una versión vigente permanece aceptada y una versión nueva pide autorización de nuevo');

  const prueba = await preparar({ activo: true, oscuro: true });
  await entrar(prueba.page);
  await ver(prueba.page, aviso);
  await revisarAxe(prueba.page);
  await prueba.page.click('#privacidadSalir');
  await ver(prueba.page, '#vEntrada');
  await prueba.page.click('#btnEjemplo');
  await prueba.page.click('#ejEntrar');
  await ver(prueba.page, '#vInicio');
  assert.equal(await prueba.page.locator(aviso).count(), 0);
  assert.deepEqual(prueba.errores, []);
  await prueba.ctx.close();
  console.log('OK   Axe en oscuro y persona de prueba exenta con el aviso activo');

  const demo = await preparar({ activo: false });
  await entrar(demo.page);
  await ver(demo.page, '#vInicio');
  assert.equal(await demo.page.locator(aviso).count(), 0);
  assert.equal((await perfil(demo.page)).privacidad, undefined);
  assert.deepEqual(demo.errores, []);
  await demo.ctx.close();
  console.log('OK   El aviso apagado deja entrar sin aceptación');
} finally {
  await navegador.close();
  servidor.close();
}
