// Fase L: pantallas vacías con el Firebase falso. Capturas desde la 170.
// Uso: node pruebas/vacio.mjs (CHROME puede indicar un ejecutable de Chrome).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import axe from 'axe-core';
import { chromium } from 'playwright';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const CAPTURAS = path.join(RAIZ, 'capturas');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const CONFIG = `window.FIREBASE_CONFIG = { apiKey: "clave-de-prueba", authDomain: "demo.firebaseapp.com",
  projectId: "demo-app-control", appId: "1:1:web:1" };
  window.PERSONAS_PRUEBA = false;`;
const CUENTA = { uid: 'uid-vacio', correo: 'jefe.vacio@example.test', clave: 'Solo-Prueba-2026', verificado: true };
const VISTAS = [
  ['#/inicio', 'vInicio'],
  ['#/inventario/existencias', 'vInventario'],
  ['#/vehiculos/carros', 'vVehiculos'],
  ['#/equipos/equipos', 'vEquipos'],
  ['#/reuniones/proximas', 'vReuniones']
];

const srv = http.createServer((req, res) => {
  const ruta = decodeURIComponent(req.url.split('?')[0]);
  const archivo = path.resolve(RAIZ, ruta === '/' ? 'index.html' : '.' + ruta);
  if (!archivo.startsWith(RAIZ) || !fs.statSync(archivo, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(archivo)] || 'application/octet-stream' });
  fs.createReadStream(archivo).pipe(res);
});

async function preparar(ctx, origen, errores) {
  await ctx.route(u => u.origin !== origen || u.pathname === '/config.js', async r => {
    const url = new URL(r.request().url());
    if (url.origin === origen) return r.fulfill({ body: CONFIG, contentType: 'text/javascript' });
    if (url.hostname === 'www.gstatic.com' && /^\/firebasejs\/[^/]+\/firebase-(app|app-check|auth|firestore)\.js$/.test(url.pathname)) {
      return r.fulfill({
        path: path.join(RAIZ, 'pruebas', path.basename(url.pathname)),
        contentType: 'text/javascript',
        headers: { 'access-control-allow-origin': '*' }
      });
    }
    if (/kaspersky-labs\.com/i.test(url.hostname)) return r.fulfill({ body: '', contentType: 'text/javascript' });
    errores.push('salida a internet: ' + url.href);
    return r.abort();
  });
  // Solo el perfil para iniciar sesión. Las colecciones de los módulos quedan vacías.
  await ctx.addInitScript(({ origen, cuenta }) => {
    if (location.origin !== origen || localStorage.getItem('__fb_datos')) return;
    localStorage.setItem('__fb_usuarios', JSON.stringify({ [cuenta.correo]: cuenta }));
    localStorage.setItem('__fb_datos', JSON.stringify({
      usuarios: { [cuenta.uid]: { nombre: 'Persona de prueba', correo: cuenta.correo, rol: 'jefe', activo: true } }
    }));
  }, { origen, cuenta: CUENTA });
}

async function esperarVista(page, id) {
  await page.locator(`#${id}:visible .sum.cero:visible`).first().waitFor();
  await page.locator(`#${id}:visible .empty-state:visible`).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function comprobarVista(page, id, tema) {
  const etiqueta = `${id} a 360 px (${tema})`;
  const medicion = await page.locator('#' + id).evaluate(vista => {
    const raiz = document.documentElement;
    const visible = selector => [...vista.querySelectorAll(selector)].filter(el => el.getClientRects().length);
    const vacios = visible('.empty-state');
    const cifras = visible('.sum');
    const pruebaColor = document.createElement('span').style;
    const normalizar = color => { pruebaColor.color = color.trim(); return pruebaColor.color; };
    return {
      ancho: raiz.scrollWidth,
      limite: raiz.clientWidth,
      relieveVacios: vacios.length > 0 && vacios.every(el => getComputedStyle(el).boxShadow !== 'none'),
      cifrasEnCero: cifras.length > 0 && cifras.every(el => el.matches('.cero') && el.querySelector('.num')?.textContent === '0'),
      relieveCifras: cifras.every(el => getComputedStyle(el).boxShadow !== 'none'),
      iconosDeEstado: cifras.every(el => {
        const placa = getComputedStyle(el.querySelector('.sum-ico'));
        return placa.backgroundColor === normalizar(placa.getPropertyValue('--cbg'))
          && placa.color === normalizar(placa.getPropertyValue('--c'));
      })
    };
  });
  assert.ok(medicion.ancho <= medicion.limite + 1, `${etiqueta}: desborde (${medicion.ancho} > ${medicion.limite})`);
  assert.ok(medicion.relieveVacios, `${etiqueta}: los estados vacíos deben tener sombra`);
  assert.ok(medicion.cifrasEnCero && medicion.relieveCifras && medicion.iconosDeEstado, `${etiqueta}: las cifras deben estar en cero y conservar sombra y color en el icono`);
  const graves = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
    return r.violations.filter(v => ['serious', 'critical'].includes(v.impact))
      .map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`);
  });
  assert.deepEqual(graves, [], `${etiqueta}: ${graves.join(' | ')}`);
  console.log(`OK ${etiqueta}`);
}

async function captura(page, nombre) {
  await page.screenshot({ path: path.join(CAPTURAS, nombre + '.png'), fullPage: true, animations: 'disabled' });
}

async function probarTema(browser, origen, tema, inicioNumero) {
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 860 }, colorScheme: tema === 'claro' ? 'light' : 'dark',
    reducedMotion: 'reduce', locale: 'es-CO', serviceWorkers: 'block'
  });
  const errores = [];
  try {
    await preparar(ctx, origen, errores);
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errores.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errores.push(msg.text()); });
    await page.goto(origen);
    await page.fill('#ctCorreo', CUENTA.correo);
    await page.fill('#ctClave', CUENTA.clave);
    await page.click('#ctBoton');
    await esperarVista(page, 'vInicio');
    await page.addScriptTag({ content: axe.source });

    for (const [ruta, id] of VISTAS) {
      if (id !== 'vInicio') await page.goto(origen + '/' + ruta);
      await esperarVista(page, id);
      await comprobarVista(page, id, tema);
    }

    const ocupadas = await page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fb_datos')))
      .filter(([coleccion, docs]) => coleccion !== 'usuarios' && Object.keys(docs).length)
      .map(([coleccion]) => coleccion));
    assert.deepEqual(ocupadas, [], 'El Firebase falso solo debe tener el perfil');

    await page.setViewportSize({ width: 412, height: 860 });
    await page.goto(origen + '/#/inicio');
    await esperarVista(page, 'vInicio');
    await captura(page, `${inicioNumero}-vacio-inicio-${tema}-412`);
    await page.goto(origen + '/#/inventario/existencias');
    await esperarVista(page, 'vInventario');
    await captura(page, `${inicioNumero + 1}-vacio-inventario-${tema}-412`);

    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(origen + '/#/inicio');
    await esperarVista(page, 'vInicio');
    await captura(page, `${inicioNumero + 2}-vacio-inicio-${tema}-1366`);
    const tarjeta = '#modulosLista .modulo[data-ir="equipos"]';
    const sombra = await page.locator(tarjeta).evaluate(el => getComputedStyle(el).boxShadow);
    await page.hover(tarjeta);
    const quieta = await page.locator(tarjeta).evaluate(el => {
      const css = getComputedStyle(el);
      return { transform: css.transform, sombra: css.boxShadow };
    });
    assert.equal(quieta.transform, 'none', `El hover en ${tema} debe respetar «reducir movimiento»`);
    assert.notEqual(quieta.sombra, sombra, `El hover en ${tema} debe conservar la respuesta visual`);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(sel => {
      const transform = getComputedStyle(document.querySelector(sel)).transform;
      return transform !== 'none' && new DOMMatrixReadOnly(transform).m42 === -2;
    }, tarjeta);
    await captura(page, `${inicioNumero + 3}-vacio-hover-${tema}-1366`);
    assert.deepEqual(errores, [], `Errores de consola o red en ${tema}: ${errores.join(' | ')}`);
  } finally {
    await ctx.close();
  }
}

let browser;
try {
  fs.mkdirSync(CAPTURAS, { recursive: true });
  await new Promise((resolve, reject) => srv.listen(0, '127.0.0.1', resolve).once('error', reject));
  const origen = `http://127.0.0.1:${srv.address().port}`;
  const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const executablePath = process.env.CHROME || (fs.existsSync(chrome) ? chrome : undefined);
  browser = await chromium.launch({ executablePath });
  await probarTema(browser, origen, 'claro', 170);
  await probarTema(browser, origen, 'oscuro', 174);
  console.log('Pantallas vacías correctas en claro y oscuro. Capturas 170 a 177.');
} finally {
  await browser?.close();
  srv.close();
}
