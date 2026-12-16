// Fase N: Equipos se reconoce de un vistazo (idea de la app de Equipos y Entregas).
// Placa del tipo con el logo de la marca, «Agrupar por» en partes plegables, «Mostrar» (mantenimiento, agenda, garantía…),
// búsqueda por palabras y por serial sin guiones, y la placa en Recibidos, hoja de vida, Personas y el acta.
// Uso: node pruebas/equipos-n.mjs (CHROME puede indicar un ejecutable de Chrome). Capturas desde la 180.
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
/** Escoge en un desplegable de Equipos (el <select> real que hay debajo del buscador de opciones). */
const escoger = (page, attr, valor) => page.evaluate(([a, v]) => { const s = document.querySelector(`#eqContenido select[${a}]`); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [attr, valor]);
const tarjetas = page => page.evaluate(() => [...document.querySelectorAll('#eqContenido .card.eq-card')].map(c => c.dataset.id));

const t = await telefono();
await t.page.goto(URL);
log('Entra la Jefe de prueba (carga los datos de ejemplo)', await entrar(t.page, 'jefe'));
await hasta(t.page, () => (JSON.parse(localStorage.getItem('__fb_datos') || '{}').equipos || null) !== null, null, 20000);
log('Cambia al Encargado de equipos (Fabián, sede Bogotá)', await cambiar(t.page, 'equipos'));
await t.page.goto(URL + '#/equipos/equipos');
await hasta(t.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length >= 10, null, 10000);
// Prueba aislada: arranca agrupando por tipo aunque otra prueba haya dejado otra cosa guardada.
await escoger(t.page, 'data-agrupar-sel', 'tipo');
await hasta(t.page, () => !!document.querySelector('#eqContenido details.grupo-eq'));

log('Cada tarjeta lleva la placa del tipo con la insignia de la marca',
  await t.page.evaluate(() => [...document.querySelectorAll('#eqContenido .card.eq-card')].every(c => c.querySelector('.cab > .ico[class*="i-"] .marca'))));
log('El Lenovo trae su logo (no iniciales) y el GPS sale con la placa de GPS',
  await t.page.evaluate(() => !!document.querySelector('#eqContenido .eq-card[data-id="eq-001"] .ico.i-pc .marca.m-lenovo svg') && !!document.querySelector('#eqContenido .eq-card[data-id="eq-005"] .ico.i-gps .marca.m-garmin')));
log('Marcas agregadas (Nikon, Fujifilm, Kyocera, TP-Link, Ubiquiti) traen logo; Canon y WD salen con iniciales',
  await t.page.evaluate(() => [['Nikon', 'nikon'], ['FUJIFILM', 'fujifilm'], ['Kyocera', 'kyocera'], ['TP-Link', 'tplink'], ['tp link', 'tplink'], ['Ubiquiti', 'ubiquiti']].every(([m, k]) => window.marcaIco(m).includes('m-' + k) && window.marcaIco(m).includes('<svg'))
    && /m-ini[^>]*>CA</.test(window.marcaIco('Canon')) && /m-ini[^>]*>WD</.test(window.marcaIco('WD'))));
log('La insignia es una píldora ancha (el logo del encabezado no la achica)',
  await t.page.evaluate(() => { const r = document.querySelector('#eqContenido .eq-card[data-id="eq-001"] .ico .marca').getBoundingClientRect(); return r.width >= 34 && r.height <= 22; }));
log('Agrupar por tipo: partes plegables con su cuenta, abiertas, y la suma da todas las tarjetas',
  await t.page.evaluate(() => {
    const gs = [...document.querySelectorAll('#eqContenido details.grupo-eq')];
    const suma = gs.reduce((a, g) => a + Number(g.querySelector('summary .n').textContent), 0);
    return gs.length >= 4 && gs.every(g => g.open && g.querySelector('summary .ico')) && suma === document.querySelectorAll('#eqContenido .card.eq-card').length
      && gs.some(g => /Portátil/.test(g.querySelector('summary').textContent));
  }));
log('Cada tarjeta dice su mantenimiento (y en rojo si pasa de 6 meses)',
  await t.page.evaluate(() => { const c = document.querySelector('#eqContenido .eq-card[data-id="eq-007"] .eq-linea.viejo'); return !!c && /Mantenimiento/.test(c.textContent) && /hace \d+ meses/.test(c.textContent); }));
log('Un equipo en Recibidos dice cuántos días lleva ahí',
  await t.page.evaluate(() => /Lleva \d+ días? en Recibidos|Llegó hoy a Recibidos/.test(document.querySelector('#eqContenido .eq-card[data-id="eq-010"]').textContent)));
await t.page.screenshot({ path: path.join(CAPTURAS, '180-equipos-por-tipo-412.png'), fullPage: true });

// Plegar un grupo: se queda plegado al repintar.
await t.page.evaluate(() => { const g = [...document.querySelectorAll('#eqContenido details.grupo-eq')].find(x => /Portátil/.test(x.querySelector('summary').textContent)); g.querySelector('summary').click(); });
await t.page.fill('#qEq', 'x'); await t.page.fill('#qEq', '');
log('Un grupo plegado sigue plegado después de buscar y borrar',
  await hasta(t.page, () => { const g = [...document.querySelectorAll('#eqContenido details.grupo-eq')].find(x => /Portátil/.test(x.querySelector('summary').textContent)); return !!g && !g.open; }));
await t.page.evaluate(() => { const g = [...document.querySelectorAll('#eqContenido details.grupo-eq')].find(x => /Portátil/.test(x.querySelector('summary').textContent)); if (g && !g.open) g.querySelector('summary').click(); });

await escoger(t.page, 'data-agrupar-sel', 'marca');
log('Agrupar por marca: el título lleva el logo de la marca',
  await hasta(t.page, () => [...document.querySelectorAll('#eqContenido details.grupo-eq summary')].some(s => /Dell/.test(s.textContent) && s.querySelector('.marca-sola .marca.m-dell'))));
log('«Agrupar por» se recuerda en el teléfono', await t.page.evaluate(() => localStorage.getItem('eq.agrupar') === 'marca'));
await escoger(t.page, 'data-agrupar-sel', 'estado');
log('Agrupar por dónde está: Asignados primero, luego Recibidos y bodega',
  await hasta(t.page, () => { const tx = [...document.querySelectorAll('#eqContenido details.grupo-eq summary b')].map(x => x.textContent); return tx[0] === 'Asignados a personas' && tx.includes('En Recibidos') && tx.includes('En bodega'); }));
await escoger(t.page, 'data-agrupar-sel', 'todo');
log('Todo junto: sin grupos', await hasta(t.page, () => !document.querySelector('#eqContenido details.grupo-eq') && document.querySelectorAll('#eqContenido .card.eq-card').length >= 10));
log('Un Encargado de una sola sede no ve «Agrupar por: Sede»',
  await t.page.evaluate(() => ![...document.querySelector('#eqContenido select[data-agrupar-sel]').options].some(o => o.value === 'sede')));
await escoger(t.page, 'data-agrupar-sel', 'tipo');

// Mostrar
await escoger(t.page, 'data-mostrar-sel', 'mttoviejo');
log('Mostrar «Mantenimiento de hace 6 meses o más» deja solo esos y lo dice en la línea del filtro',
  await hasta(t.page, () => { const cs = [...document.querySelectorAll('#eqContenido .card.eq-card')]; return cs.length >= 1 && cs.every(c => c.querySelector('.eq-linea.viejo')) && /Filtro: Mantenimiento de hace 6 meses o más/.test(document.getElementById('eqContenido').textContent); }));
await t.page.click('#sumEquipos button.sum[data-filtro="bodega"]');
log('Tocar la cifra «En bodega» del tablero manda sobre «Mostrar»',
  await hasta(t.page, () => { const s = document.querySelector('#eqContenido select[data-mostrar-sel]'); return s && s.value === 'bodega' && [...document.querySelectorAll('#eqContenido .card.eq-card')].every(c => /En bodega/.test(c.textContent)); }));
await escoger(t.page, 'data-mostrar-sel', 'recibido');
log('Escoger «En Recibidos» en Mostrar enciende la cifra del tablero',
  await hasta(t.page, () => document.querySelector('#sumEquipos button.sum[data-filtro="recibido"]')?.getAttribute('aria-pressed') === 'true' && document.querySelectorAll('#eqContenido .card.eq-card').length === 3));
await t.page.click('#eqContenido [data-accion="quitarfiltro"]:not([data-modo])');
log('«Quitar» deja otra vez todos', await hasta(t.page, () => document.querySelector('#eqContenido select[data-mostrar-sel]')?.value === '' && !/Filtro:/.test(document.getElementById('eqContenido').textContent)));

// Búsqueda
await t.page.fill('#qEq', 'thinkpad jorge');
log('Buscar «thinkpad jorge» encuentra solo el ThinkPad de Jorge (palabras sueltas, en cualquier orden)', await hasta(t.page, () => { const ids = [...document.querySelectorAll('#eqContenido .card.eq-card')].map(c => c.dataset.id); return ids.length === 1 && ids[0] === 'eq-001'; }));
await t.page.fill('#qEq', 'demo0005');
log('Buscar «demo0005» (sin guion) encuentra DEMO-0005', await hasta(t.page, () => { const ids = [...document.querySelectorAll('#eqContenido .card.eq-card')].map(c => c.dataset.id); return ids.length === 1 && ids[0] === 'eq-005'; }));
await t.page.fill('#qEq', 'garmín');
log('Buscar con tilde «garmín» encuentra el GPS Garmin', await hasta(t.page, () => (document.querySelectorAll('#eqContenido .card.eq-card').length === 1)));
await t.page.fill('#qEq', '');
await hasta(t.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length >= 10);
log('Sin búsqueda vuelven todos', (await tarjetas(t.page)).length >= 10);

// Hoja de vida, Lo que me toca, Personas y acta
await t.page.waitForTimeout(400);
await t.page.evaluate(() => document.querySelectorAll('#eqContenido details.grupo-eq').forEach(d => { d.open = true; }));
await hasta(t.page, () => !!document.querySelector('#eqContenido .card.eq-card[data-id="eq-001"] .eq-ver')?.offsetParent);
await t.page.click('#eqContenido .card.eq-card[data-id="eq-001"] .eq-ver');
log('La hoja de vida abre con la ficha grande (placa con logo, serial y tipo · marca · modelo)',
  await hasta(t.page, () => { const f = document.querySelector('#eqCampos .eq-ficha'); return !!f && !!f.querySelector('.ico.eq-grande .marca.m-lenovo') && /DEMO-0001/.test(f.textContent) && /Portátil · Lenovo · ThinkPad E14/.test(f.textContent); }));
await t.page.screenshot({ path: path.join(CAPTURAS, '181-equipos-hoja-de-vida-412.png') });
await t.page.keyboard.press('Escape');
await hasta(t.page, () => document.getElementById('shEq').hidden);
await t.page.evaluate(() => { location.hash = '#/equipos/hacer'; });
log('Lo que me toca: los equipos en Recibidos llevan su placa',
  await hasta(t.page, () => { const cs = [...document.querySelectorAll('#eqContenido .card.tarea')].filter(c => /Lo trajo/.test(c.textContent)); return cs.length >= 1 && cs.every(c => c.querySelector('.eq-fila > .ico .marca')); }));
await t.page.evaluate(() => { location.hash = '#/equipos/personas'; });
log('Personas: cada persona muestra la placa de sus equipos',
  await hasta(t.page, () => [...document.querySelectorAll('#eqContenido .card')].filter(c => /1 equipo/.test(c.textContent)).every(c => c.querySelector('.eq-minis .ico.eq-mini'))));
await t.page.screenshot({ path: path.join(CAPTURAS, '182-equipos-personas-412.png'), fullPage: true });
await t.page.click('#btnEntregar');
log('El acta de entrega muestra la placa de cada equipo para marcar',
  await hasta(t.page, () => { const fs2 = [...document.querySelectorAll('#eqCampos .eq-acta')]; return fs2.length >= 1 && fs2.every(f => f.querySelector('.marca-fila .ico.eq-mini')); }));
await t.page.keyboard.press('Escape');

// Ancho de 360 px y tema oscuro: nada se sale ni se corta.
const o = await telefono({ ancho: 360, oscuro: true });
await o.page.goto(URL);
await entrar(o.page, 'jefe');
await hasta(o.page, () => (JSON.parse(localStorage.getItem('__fb_datos') || '{}').equipos || null) !== null, null, 20000);
await o.page.goto(URL + '#/equipos/equipos');
await hasta(o.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length >= 10, null, 10000);
log('La Jefe (ve las 3 sedes) sí puede agrupar por sede',
  await o.page.evaluate(() => [...document.querySelector('#eqContenido select[data-agrupar-sel]').options].some(o2 => o2.value === 'sede')));
log('A 360 px en oscuro la página no se sale de lado y el estado de cada tarjeta se ve completo',
  await o.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
    && [...document.querySelectorAll('#eqContenido .eq-card .card-head > .pill, #eqContenido .eq-card .card-head > .eq-ver + *')].every(p => p.scrollWidth <= p.clientWidth + 1)));
await o.page.screenshot({ path: path.join(CAPTURAS, '183-equipos-oscuro-360.png'), fullPage: true });

const errs = t.errores.concat(o.errores);
log('Sin errores en la consola ni salidas a internet', !errs.length, errs.slice(0, 5).join('\n      '));
await t.ctx.close(); await o.ctx.close(); await b.close(); srv.close();
console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
