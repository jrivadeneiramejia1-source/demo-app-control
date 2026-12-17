// Borradores del navegador con Chrome local y Firebase falso.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => {
  const ruta = new URL(req.url, 'http://localhost').pathname;
  const archivo = path.join(raiz, ruta === '/' ? 'index.html' : ruta);
  if (!fs.statSync(archivo, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': tipos[path.extname(archivo)] || 'application/octet-stream' });
  res.end(fs.readFileSync(archivo));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`;
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const executablePath = process.env.CHROME || (fs.existsSync(chrome) ? chrome : undefined);
const preferencias = { 'inv.vista': 'tarjetas', 'eq.agrupar': 'sede', cp_tema: 'dark' };

let navegador;
try {
  navegador = await chromium.launch({ executablePath });
  const ctx = await navegador.newContext({ serviceWorkers: 'block' });
  await ctx.route('**/*', r => {
    const destino = new URL(r.request().url());
    if (destino.origin === new URL(url).origin) {
      if (destino.pathname !== '/config.js') return r.continue();
      return r.fulfill({
        contentType: 'text/javascript',
        body: 'window.FIREBASE_CONFIG = { apiKey: "clave-de-prueba", authDomain: "demo.firebaseapp.com", projectId: "demo-app-control", appId: "1:1:web:1" };'
      });
    }
    if (destino.hostname === 'www.gstatic.com' && destino.pathname.startsWith('/firebasejs/')) {
      return r.fulfill({
        contentType: 'text/javascript',
        path: path.join(raiz, 'pruebas', path.basename(destino.pathname)),
        headers: { 'access-control-allow-origin': '*' }
      });
    }
    return r.abort();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  await p.goto(url);
  await p.click('#btnEjemplo');
  await p.evaluate(() => { document.getElementById('ejTodas').open = true; });
  await p.locator('#entradaLista [data-rol="jefe"]').first().click();

  const cambiarPersona = async rol => {
    await p.click('#btnPersona');
    await p.waitForSelector('#shPersona:not([hidden])');
    await p.evaluate(() => document.querySelectorAll('#personaLista details').forEach(d => { d.open = true; }));
    await p.locator(`#personaLista [data-rol="${rol}"]`).first().click();
    await p.waitForSelector(`#avatarTop.av-${rol}`);
  };

  const abrirPedido = async () => {
    await p.goto(url + '#/inventario/solicitudes');
    await p.waitForFunction(() => {
      const d = window.App?.S.datos;
      return d?.articulos.length > 0 || d?.disponibilidad.length > 0;
    });
    await p.click('#btnPedirMaterial');
    await p.waitForSelector('#acPara');
  };
  const guardarPedido = async () => {
    await p.fill('#acPara', 'Pedido de prueba');
    return p.evaluate(() => {
      const correo = window.nube.correo();
      const proyecto = document.getElementById('acProy').value;
      return JSON.stringify(['inv.borrador', correo, proyecto, 'so']);
    });
  };
  const leer = clave => p.evaluate(k => localStorage.getItem(k), clave);

  await p.waitForSelector('#vInicio:not([hidden])');
  await p.waitForFunction(() => window.App.S.datos.kits.length > 0);
  await cambiarPersona('coordproyecto');
  await abrirPedido();
  const clave = await guardarPedido();
  assert.ok(Number.isFinite(Date.parse(JSON.parse(await leer(clave))?.fecha)));
  await p.reload();
  await abrirPedido();
  await p.waitForSelector('#f3Seguir');
  await p.click('#f3Seguir');
  assert.equal(await p.inputValue('#acPara'), 'Pedido de prueba');
  console.log('OK · El pedido reciente se guarda con hora y se puede retomar al recargar.');

  await p.evaluate(k => {
    const d = JSON.parse(localStorage.getItem(k));
    d.fecha = new Date(Date.now() - 8 * 864e5).toISOString();
    localStorage.setItem(k, JSON.stringify(d));
  }, clave);
  await p.reload();
  await abrirPedido();
  assert.equal(await p.locator('#f3Borrador').isHidden(), true);
  assert.equal(await p.inputValue('#acPara'), '');
  assert.equal(await leer(clave), null);
  console.log('OK · El pedido de ocho días se descarta sin mostrar un aviso.');

  const sembrarTrabajo = () => p.evaluate(prefs => {
    const quien = window.nube.correo();
    const en = new Date().toISOString();
    localStorage.setItem('conteo.Riohacha', JSON.stringify({ quien, en, vals: { prueba: '2' } }));
    localStorage.setItem('equipos.verificacion', JSON.stringify({ quien, en, ids: ['prueba'] }));
    for (const [k, v] of Object.entries(prefs)) localStorage.setItem(k, v);
  }, preferencias);
  const comprobarLimpieza = async pedido => {
    const ultimo = JSON.stringify(['inv.borrador.ultimo', JSON.parse(pedido)[1], 'so']);
    for (const k of [pedido, ultimo, 'conteo.Riohacha', 'equipos.verificacion']) assert.equal(await leer(k), null, k);
    for (const [k, v] of Object.entries(preferencias)) assert.equal(await leer(k), v, k);
  };
  const cerrarPedido = async () => {
    await p.keyboard.press('Escape');
    await p.click('#cfSi');
    await p.waitForSelector('#shAccion', { state: 'hidden' });
  };

  const antesDelCambio = await guardarPedido();
  await sembrarTrabajo();
  await cerrarPedido();
  await cambiarPersona('gerente');
  await comprobarLimpieza(antesDelCambio);
  console.log('OK · Cambiar de persona limpia pedidos, conteos y verificación y conserva las preferencias.');

  await abrirPedido();
  const antesDeSalir = await guardarPedido();
  assert.ok(await leer(antesDeSalir));
  await sembrarTrabajo();
  await cerrarPedido();
  await p.click('#btnPersona');
  await p.click('#btnSalir');
  await p.waitForSelector('#vEntrada:not([hidden])');
  await comprobarLimpieza(antesDeSalir);
  console.log('OK · Cerrar sesión limpia pedidos, conteos y verificación y conserva las preferencias.');
} finally {
  await navegador?.close();
  srv.close();
}
