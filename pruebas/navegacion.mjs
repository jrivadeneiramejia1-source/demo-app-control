// Pruebas de la Fase H (menú lateral, cajón móvil, buscador global Ctrl+K, menú «+» y hojas a la derecha).
// Uso: CHROME=/usr/bin/google-chrome node pruebas/navegacion.mjs   (sin CHROME usa el Chromium de Playwright)
// Capturas en capturas/ desde 122. Sale con código 1 si algo falla.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAPTURAS = path.join(RAIZ, 'capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.json': 'application/json' };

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
const esp = ms => new Promise(r => setTimeout(r, ms));
const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const hasta = (page, fn, arg, ms = 6000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);

const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
async function telefono({ ancho = 412, alto = 860, oscuro = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO' });
  const errores = [];
  await ctx.route(/\/config\.js/, r => r.fulfill({ body: CONFIG, contentType: 'text/javascript' }));
  await ctx.route(/gstatic\.com\/firebasejs\//, r => {
    const n = r.request().url().split('/').pop();
    return r.fulfill({ body: fs.readFileSync(path.join(RAIZ, 'pruebas', n)), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
  });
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
async function abrirEjemplos(page) {
  await page.waitForSelector('#btnEjemplo');
  if (await page.evaluate(() => document.getElementById('panelEjemplo').hidden)) await page.click('#btnEjemplo');
  await page.evaluate(() => { const d = document.getElementById('ejTodas'); if (d) d.open = true; });
}
async function entrar(page, rol) {
  await abrirEjemplos(page);
  await page.click(`#entradaLista [data-rol="${rol}"]`);
  return hasta(page, r => !document.getElementById('vInicio').hidden && document.getElementById('avatarTop').classList.contains('av-' + r), rol);
}
async function cambiar(page, rol) {
  await page.click('#btnPersona'); await page.waitForSelector('#shPersona:not([hidden])');
  await page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
  await page.click(`#personaLista [data-rol="${rol}"]`);
  return hasta(page, r => document.getElementById('avatarTop').classList.contains('av-' + r) && document.getElementById('shPersona').hidden, rol);
}
const datosListos = page => hasta(page, () => document.querySelectorAll('#sumInicio .sum').length > 0 && !document.querySelector('#modulosLista .esq') && Number(document.querySelector('#sumInicio .num')?.textContent) >= 0, null, 8000);
async function irNav(page, mod, sec) {
  const grp = page.locator(`#navLateral details.nav-grupo[data-mod="${mod}"]`).first();
  if (await grp.count() && !(await grp.evaluate(d => d.open))) await grp.locator('summary').click();
  await page.click(sec ? `#navLateral [data-mod="${mod}"][data-sec="${sec}"]` : `#navLateral [data-mod="${mod}"]`);
}
async function correrAxe(page, etiqueta) {
  await page.evaluate(() => !!window.axe).then(async ya => {
    if (!ya) await page.addScriptTag({ content: fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  });
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
  const graves = r.violations.filter(v => ['serious', 'critical'].includes(v.impact));
  log(`accesibilidad sin fallas serias en ${etiqueta}`, graves.length === 0, graves.map(g => `${g.id} (${g.impact}, ${g.nodes.length}): ${g.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')}`).join(' | '));
}

try {
  console.log('1. Jefe a 1366 px: menú lateral, Compras, buscador Ctrl+K, hoja derecha y axe-core');
  {
    const j = await telefono({ ancho: 1366 });
    await j.page.goto(URL);
    log('Jefe: entra a 1366 px y carga los datos', await entrar(j.page, 'jefe') && await datosListos(j.page));

    const navJefe = await j.page.evaluate(() => {
      const nav = document.getElementById('navLateral');
      if (!nav) return null;
      const mods = [...nav.querySelectorAll('details.nav-grupo[data-mod]')].map(d => d.dataset.mod);
      const txt = nav.textContent || '';
      return {
        mods,
        tieneInicio: /Inicio/.test(txt),
        tieneMas: /Más/.test(txt) && /Cambiar de persona/.test(txt) && /Salir/.test(txt)
      };
    });
    log('Jefe 1366 px: menú lateral visible con Inicio + 4 módulos + Más, sin #tabs ni #btnMenu visibles',
      await visible(j.page, '#navLateral') &&
      !(await visible(j.page, '#tabs')) &&
      !(await visible(j.page, '#btnMenu')) &&
      !!navJefe &&
      navJefe.tieneInicio &&
      navJefe.tieneMas &&
      ['equipos', 'inventario', 'vehiculos', 'reuniones'].every(m => navJefe.mods.includes(m)),
      JSON.stringify(navJefe));

    await irNav(j.page, 'inventario', 'compras');
    const enCompras = await hasta(j.page, () =>
      !document.getElementById('vInventario').hidden &&
      location.hash === '#/inventario/compras' &&
      document.querySelector('#navLateral [data-mod="inventario"][data-sec="compras"]')?.getAttribute('aria-current') === 'page' &&
      /En curso|Compras/.test(document.getElementById('invContenido').textContent));
    log('Jefe 1366 px: tocar Inventario › Compras muestra Compras, oculta chips y deja #/inventario/compras',
      enCompras && !(await visible(j.page, '#invSecciones')) && await j.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await j.page.screenshot({ path: path.join(CAPTURAS, '122-nav-jefe-1366.png') });

    await correrAxe(j.page, 'menú lateral PC (1366 px)');

    // Ctrl+K abre #shBuscar, busca placa ABC 123 y Enter abre su hoja de vida
    await j.page.keyboard.press('Control+k');
    const busAbierto = await hasta(j.page, () =>
      !document.getElementById('shBuscar').hidden &&
      document.activeElement?.id === 'qGlobal' &&
      document.getElementById('qGlobal').getAttribute('role') === 'combobox' &&
      !!document.querySelector('#shBuscar [role="listbox"]') &&
      document.querySelectorAll('#shBuscar [role="option"]').length > 0);
    log('Ctrl+K abre #shBuscar con foco en #qGlobal (combobox + listbox + opciones)', busAbierto);

    await j.page.fill('#qGlobal', 'ABC 123');
    const hayPlaca = await hasta(j.page, () =>
      [...document.querySelectorAll('#shBuscar [role="option"]')].some(o => /ABC 123/.test(o.textContent)));
    log('Buscador: escribir «ABC 123» muestra el vehículo en los resultados', hayPlaca);
    await j.page.screenshot({ path: path.join(CAPTURAS, '123-nav-buscador-1366.png') });
    await correrAxe(j.page, '#shBuscar abierto');

    await j.page.keyboard.press('Enter');
    const abrioCarro = await hasta(j.page, () =>
      document.getElementById('shBuscar').hidden &&
      !document.getElementById('shVeh').hidden &&
      /ABC 123/.test(document.getElementById('shVeh').textContent));
    log('Buscador: Enter sobre la placa abre la hoja de vida de ese carro', abrioCarro);
    await j.page.keyboard.press('Escape');
    await hasta(j.page, () => document.getElementById('shVeh').hidden);

    // Hoja «Pedir material» desde «+» a 1366 px sale pegada a la derecha
    await j.page.click('#btnNuevo');
    await hasta(j.page, () => !document.getElementById('menuNuevo').hidden);
    await j.page.locator('#menuNuevo button', { hasText: /Pedir material/i }).first().click();
    const hojaDer = await hasta(j.page, () => {
      const sh = document.getElementById('shAccion');
      const s = sh && !sh.hidden ? sh.querySelector('.sheet') : null;
      if (!s) return false;
      const r = s.getBoundingClientRect();
      return Math.abs(r.right - window.innerWidth) <= 1 && r.height >= window.innerHeight - 2;
    });
    const rectHoja = await j.page.evaluate(() => {
      const r = document.querySelector('#shAccion .sheet')?.getBoundingClientRect();
      return r ? { right: Math.round(r.right), innerWidth: window.innerWidth, width: Math.round(r.width), height: Math.round(r.height), innerHeight: window.innerHeight } : null;
    });
    log('Hoja «Pedir material» a 1366 px sale pegada a la derecha (right = ancho de ventana)', hojaDer, JSON.stringify(rectHoja));
    await j.page.screenshot({ path: path.join(CAPTURAS, '124-nav-hoja-derecha-1366.png') });
    await j.page.keyboard.press('Escape');
    await hasta(j.page, () => document.getElementById('shAccion').hidden);

    // Cambiar de persona a Conductor en la misma sesión (1366 px)
    log('Cambia a Oscar Farfán (Conductor) a 1366 px', await cambiar(j.page, 'conductor') && await datosListos(j.page));
    await esp(200);
    const navCond = await j.page.evaluate(() => {
      const nav = document.getElementById('navLateral');
      const mods = [...nav.querySelectorAll('details.nav-grupo[data-mod]')].map(d => d.dataset.mod);
      const vehSecs = [...nav.querySelectorAll('[data-mod="vehiculos"][data-sec]')].map(b => ({ sec: b.dataset.sec, txt: b.textContent.trim() }));
      return { mods, vehSecs };
    });
    log('Conductor 1366 px: no ve Equipos, sí ve Vehículos con «Mi carro» (sin Consultar ni Reportes)',
      !navCond.mods.includes('equipos') &&
      navCond.mods.includes('vehiculos') &&
      navCond.vehSecs.some(x => x.sec === 'carros' && /Mi carro/.test(x.txt)) &&
      !navCond.vehSecs.some(x => x.sec === 'consultar' || x.sec === 'reportes'),
      JSON.stringify(navCond));

    await irNav(j.page, 'vehiculos', 'carros');
    log('Conductor 1366 px: «Mi carro» muestra solo su carro (ABC 123)',
      await hasta(j.page, () => !document.getElementById('vVehiculos').hidden && /ABC 123/.test(document.getElementById('vehContenido').textContent) && !/DEF 456/.test(document.getElementById('vehContenido').textContent)));

    await j.page.click('#btnNuevo');
    await hasta(j.page, () => !document.getElementById('menuNuevo').hidden);
    const accCond = await j.page.evaluate(() => [...document.querySelectorAll('#menuNuevo button')].map(b => {
      const g = b.closest('[data-mod]');
      return { mod: b.dataset.mod || (g && g.dataset.mod) || '', txt: b.textContent.trim() };
    }));
    log('Conductor 1366 px: «+» no trae Equipos, Reuniones, compras ni acciones administrativas (solo su carro y pedir material)',
      accCond.length > 0 &&
      accCond.every(a => !a.mod || a.mod === 'vehiculos' || a.mod === 'inventario') &&
      !accCond.some(a => /compra|registrar equipo|entregar|recibir|excel|registrar carro|aprobar/i.test(a.txt)) &&
      accCond.some(a => /novedad|tanqueo|pedir un carro|salida|llegada/i.test(a.txt)),
      JSON.stringify(accCond));
    await j.page.screenshot({ path: path.join(CAPTURAS, '125-nav-conductor-1366.png') });
    await j.page.keyboard.press('Escape');

    log('Jefe y Conductor 1366 px: sin errores de consola ni salidas a internet', j.errores.length === 0, j.errores.join(' | '));
    await j.ctx.close();
  }

  console.log('2. Quien solo pide material (Colaborador) a 1366 px');
  {
    const c = await telefono({ ancho: 1366 });
    await c.page.goto(URL);
    // Los datos de ejemplo solo los carga la Jefe: entra ella primero y luego se cambia a quien solo pide.
    log('Colaborador: entra a 1366 px (después de la Jefe, que carga los datos) y carga los datos', await entrar(c.page, 'jefe') && await datosListos(c.page) && await cambiar(c.page, 'colaborador') && await datosListos(c.page));

    const navCol = await c.page.evaluate(() => {
      const nav = document.getElementById('navLateral');
      const mods = [...nav.querySelectorAll('details.nav-grupo[data-mod]')].map(d => d.dataset.mod);
      const invSecs = [...nav.querySelectorAll('[data-mod="inventario"][data-sec]')].map(b => ({ sec: b.dataset.sec, txt: b.textContent.trim() }));
      return { mods, invSecs };
    });
    log('Quien solo pide material: Inventario con «Lo mío», sin «Movimientos» ni «Proveedores»',
      navCol.mods.length === 1 &&
      navCol.mods[0] === 'inventario' &&
      navCol.invSecs.some(x => x.sec === 'hacer' && /Lo mío/.test(x.txt)) &&
      !navCol.invSecs.some(x => x.sec === 'movimientos' || x.sec === 'proveedores' || x.sec === 'compras'),
      JSON.stringify(navCol));

    await c.page.keyboard.press('Control+k');
    await hasta(c.page, () => !document.getElementById('shBuscar').hidden);
    await c.page.fill('#qGlobal', 'botas');
    const resBotas = await hasta(c.page, () =>
      [...document.querySelectorAll('#shBuscar [role="option"]')].some(o => /Botas de seguridad/i.test(o.textContent)));
    const itemsBotas = await c.page.evaluate(() =>
      [...document.querySelectorAll('#shBuscar [role="option"]')].map(o => o.textContent.trim()).filter(t => /Botas/i.test(t)));
    const sinCantidad = itemsBotas.length > 0 &&
      itemsBotas.every(t => !/\b\d+\s*(pares|par|unidades|unidad|cajas|resmas)\b/i.test(t) && !/\$\s*\d/.test(t) && !/mínimo|máximo/i.test(t)) &&
      itemsBotas.some(t => /\b(Hay|No hay)\b/i.test(t));
    log('Quien solo pide material: buscar «botas» devuelve el artículo sin cantidad (solo Hay / No hay)',
      resBotas && sinCantidad, JSON.stringify(itemsBotas));
    await c.page.screenshot({ path: path.join(CAPTURAS, '126-nav-pide-botas-1366.png') });
    log('Colaborador 1366 px: sin errores de consola ni salidas a internet', c.errores.length === 0, c.errores.join(' | '));
    await c.ctx.close();
  }

  console.log('3. Teléfono 412 px: #tabs visible, cajón con #btnMenu, Escape devuelve el foco y axe-core');
  {
    const m = await telefono({ ancho: 412 });
    await m.page.goto(URL);
    log('Teléfono 412 px: entra la Jefe y carga los datos', await entrar(m.page, 'jefe') && await datosListos(m.page));
    log('Teléfono 412 px: #tabs y #btnMenu visibles, cajón cerrado inicialmente',
      await visible(m.page, '#tabs') &&
      await visible(m.page, '#btnMenu') &&
      await m.page.evaluate(() => document.getElementById('btnMenu').getAttribute('aria-expanded') === 'false'));

    await m.page.click('#btnMenu');
    const cajonAbierto = await hasta(m.page, () => {
      const btn = document.getElementById('btnMenu');
      const nav = document.getElementById('navLateral');
      if (!btn || !nav) return false;
      const r = nav.getBoundingClientRect();
      return btn.getAttribute('aria-expanded') === 'true' && r.width > 0 && r.left >= -1 && nav.contains(document.activeElement);
    });
    log('Teléfono 412 px: #btnMenu abre el cajón con el foco adentro', cajonAbierto);
    await m.page.screenshot({ path: path.join(CAPTURAS, '127-nav-movil-cajon-412.png') });
    await correrAxe(m.page, 'cajón móvil abierto (412 px)');

    await m.page.keyboard.press('Escape');
    const cajonCerrado = await hasta(m.page, () => {
      const btn = document.getElementById('btnMenu');
      const nav = document.getElementById('navLateral');
      if (!btn || !nav) return false;
      const r = nav.getBoundingClientRect();
      const cerrado = !nav.classList.contains('abierto') && (nav.hidden || getComputedStyle(nav).visibility === 'hidden' || r.right <= 1);
      return btn.getAttribute('aria-expanded') === 'false' && cerrado && document.activeElement?.id === 'btnMenu';
    });
    log('Teléfono 412 px: Escape cierra el cajón y devuelve el foco a #btnMenu', cajonCerrado);

    await m.page.click('#btnMenu');
    await hasta(m.page, () => document.getElementById('btnMenu').getAttribute('aria-expanded') === 'true');
    await m.page.click('#navFondo', { position: { x: 390, y: 300 } });
    const cerradoFondo = await hasta(m.page, () => document.getElementById('btnMenu').getAttribute('aria-expanded') === 'false');
    log('Teléfono 412 px: tocar #navFondo cierra el cajón', cerradoFondo);

    log('Teléfono 412 px: sin errores de consola ni salidas a internet', m.errores.length === 0, m.errores.join(' | '));
    await m.ctx.close();
  }

  console.log('4. 360 px en tema oscuro: sin desborde del encabezado');
  {
    const o = await telefono({ ancho: 360, alto: 800, oscuro: true });
    await o.page.goto(URL);
    log('360 px oscuro: entra la Jefe y carga los datos', await entrar(o.page, 'jefe') && await datosListos(o.page));
    await esp(200);
    const encInfo = await o.page.evaluate(() => {
      const h = document.querySelector('header');
      const hijos = h ? [...h.querySelectorAll('button, a, [role="button"]')].filter(x => {
        const cs = getComputedStyle(x), r = x.getBoundingClientRect();
        return !x.hidden && cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0;
      }).map(x => ({ id: x.id || x.className, right: Math.round(x.getBoundingClientRect().right) })) : [];
      return { docW: document.documentElement.scrollWidth, winW: window.innerWidth, hScroll: h ? h.scrollWidth : 0, hClient: h ? h.clientWidth : 0, hijos };
    });
    log('360 px oscuro: el encabezado no desborda (scrollWidth <= innerWidth + 1) y oculta #btnTema',
      encInfo.docW <= encInfo.winW + 1 &&
      encInfo.hScroll <= encInfo.hClient + 1 &&
      !(await visible(o.page, '#btnTema')) &&
      encInfo.hijos.every(x => x.right <= encInfo.winW + 1),
      JSON.stringify(encInfo));
    await o.page.screenshot({ path: path.join(CAPTURAS, '128-nav-360px-oscuro.png') });
    log('360 px oscuro: sin errores de consola ni salidas a internet', o.errores.length === 0, o.errores.join(' | '));
    await o.ctx.close();
  }
} catch (e) {
  log('la prueba terminó sin excepciones', false, e.stack);
} finally {
  await b.close(); srv.close();
}
console.log(`\n${ok} bien, ${mal} mal. Capturas en capturas/`);
process.exit(mal ? 1 : 0);
