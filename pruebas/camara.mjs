// Pruebas de la cámara propia con sello (camara.js) y de UI.comprimir, en Chrome con cámara y GPS de mentira.
// Uso: CHROME=/ruta/a/chrome node pruebas/camara.mjs   (sin CHROME usa el Chromium de Playwright)
// No abre la app completa: sirve una página mínima (iconos.js + comun.js + camara.js) para probar la cámara sola.
// Todo es inventado: la ubicación (11.5, -72.9) y la placa «ABC 123» no son de nadie. Sale con código 1 si algo falla.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = path.join(RAIZ, 'capturas'); fs.mkdirSync(TMP, { recursive: true });
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const PAGINA = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Prueba de la cámara</title><link rel="stylesheet" href="/caribe.css"><link rel="stylesheet" href="/comun.css"></head>
<body><main id="hoja" style="padding:24px"><h1>Hoja de prueba</h1><button id="abre" class="btn" type="button">Abrir la cámara</button>
<input id="inp" type="file" accept="image/*" capture="environment" hidden></main>
<script src="/iconos.js"></script><script src="/comun.js"></script></body></html>`;
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  if (p === '/prueba-camara.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(PAGINA); }
  const f = path.join(RAIZ, path.normalize(p));
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const URL = `http://127.0.0.1:${srv.address().port}/prueba-camara.html`;
const URL_APP = `http://127.0.0.1:${srv.address().port}/`;

let ok = 0, mal = 0;
const log = (n, t, x) => { t ? ok++ : mal++; console.log((t ? 'OK   ' : 'FALLA') + ' ' + n + (t || x == null ? '' : '\n      ' + x)); };
const esp = ms => new Promise(r => setTimeout(r, ms));
const errores = [];

// Chrome con cámara de mentira (genera un video de prueba) y sin preguntar el permiso.
const b = await chromium.launch(Object.assign({ args: ['--use-fake-device-for-media-stream=device-count=3', '--use-fake-ui-for-media-stream'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));

// Un «escenario» es un contexto nuevo (con sus permisos) y una página lista. `inicio` es código que corre antes de la página.
async function escenario({ gps = true, inicio = '' } = {}) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 412, height: 860 }, locale: 'es-CO', timezoneId: 'America/Bogota', permissions: gps ? ['camera', 'geolocation'] : ['camera'] },
    gps ? { geolocation: { latitude: 11.5, longitude: -72.9, accuracy: 15 } } : {}));
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1/.test(u.href), r => { errores.push('salió a internet: ' + r.request().url()); return r.abort(); });
  // Cuenta las veces que se abrió la cámara y el GPS, y guarda los flujos para revisar que se apaguen al cerrar.
  await ctx.addInitScript(() => {
    window.__gum = 0; window.__streams = []; window.__watch = 0; window.__clear = 0;
    const md = navigator.mediaDevices, g0 = md.getUserMedia.bind(md);
    md.getUserMedia = async c => { window.__gum++; const s = await g0(c); window.__streams.push(s); return s; };
    const ge = navigator.geolocation, w0 = ge.watchPosition.bind(ge), c0 = ge.clearWatch.bind(ge);
    ge.watchPosition = (a, e, o) => { window.__watch++; return w0(a, e, o); };
    ge.clearWatch = id => { window.__clear++; return c0(id); };
  });
  if (inicio) await ctx.addInitScript(inicio);
  const page = await ctx.newPage();
  page.on('pageerror', e => errores.push('error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push('consola: ' + m.text()); });
  await page.goto(URL);
  await page.addScriptTag({ url: '/camara.js' });
  // Cuenta los Escape que llegan a la hoja de atrás (no deben llegar mientras la cámara está abierta).
  await page.evaluate(() => { window.__esc = 0; document.addEventListener('keydown', e => { if (e.key === 'Escape') window.__esc++; }); window.addEventListener('keydown', e => { if (e.key === 'Escape') window.__esc++; }); });
  return { ctx, page };
}
// La app completa (index.html) con el Firebase de mentira de esta carpeta, cámara y GPS de mentira (o sin ellos). Entra con la Jefe para sembrar los datos.
const CONFIG = 'window.FIREBASE_CONFIG = { apiKey: "clave-de-prueba", authDomain: "demo.firebaseapp.com", projectId: "demo-app-control", appId: "1:1:web:1" };';
async function escenarioApp({ gps = true, camara = true } = {}) {
  const permisos = [].concat(camara ? ['camera'] : [], gps ? ['geolocation'] : []);
  const ctx = await b.newContext(Object.assign({ viewport: { width: 412, height: 860 }, locale: 'es-CO', timezoneId: 'America/Bogota', permissions: permisos },
    gps ? { geolocation: { latitude: 11.5, longitude: -72.9, accuracy: 15 } } : {}));
  await ctx.route(/\/config\.js/, r => r.fulfill({ body: CONFIG, contentType: 'text/javascript' }));
  await ctx.route(/gstatic\.com\/firebasejs\//, r => r.fulfill({ body: fs.readFileSync(path.join(RAIZ, 'pruebas', r.request().url().split('/').pop())), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1/.test(u.href) && !/gstatic\.com\/firebasejs/.test(u.href), r => { errores.push('salió a internet: ' + r.request().url()); return r.abort(); });
  // Cuenta las veces que se abrió la cámara y el GPS, y guarda lo que la app le pide a Camara.tomar (para revisar el contexto, el tamaño y la serie).
  await ctx.addInitScript('window.__CAMARA__ = ' + camara + ';');
  await ctx.addInitScript(() => {
    window.__gum = 0; window.__streams = []; window.__watch = 0; window.__clear = 0; window.__opcs = [];
    if (!window.__CAMARA__) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); };
    const md = navigator.mediaDevices; if (md && md.getUserMedia) { const g0 = md.getUserMedia.bind(md); md.getUserMedia = async c => { window.__gum++; const s = await g0(c); window.__streams.push(s); return s; }; }
    const ge = navigator.geolocation, w0 = ge.watchPosition.bind(ge); ge.watchPosition = (a, e, o) => { window.__watch++; return w0(a, e, o); };
    window.addEventListener('load', () => { const t0 = window.Camara.tomar; window.Camara = Object.freeze(Object.assign({}, window.Camara, { tomar: o => { window.__opcs.push({ titulo: o.titulo, contexto: o.contexto, lado: o.lado, maximo: o.maximo, serie: o.serie ? o.serie.map(x => x[0]) : null, conRespaldo: !!o.respaldo }); return t0(o); } })); });
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errores.push('error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errores.push('consola: ' + m.text()); });
  await page.goto(URL_APP);
  await page.click('#entradaLista [data-rol="jefe"]');
  await hasta(page, () => !document.getElementById('vInicio').hidden && document.querySelectorAll('#sumInicio .sum').length > 0, null, 15000);
  await esp(600);
  const cambiar = async rol => { await page.click('#btnPersona'); await page.waitForSelector('#shPersona:not([hidden])');
    await page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
    await page.click(`#personaLista [data-rol="${rol}"]`);
    return hasta(page, r => document.getElementById('avatarTop').classList.contains('av-' + r) && document.getElementById('shPersona').hidden, rol); };
  const datos = () => page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')));
  return { ctx, page, cambiar, datos };
}
// Abre la cámara como lo haría la app: desde un botón (con la hoja de atrás) y guarda la promesa en window.__r.
const abrir = (page, opc) => page.evaluate(o => {
  const op = Object.assign({ respaldo: document.getElementById('inp') }, o);
  document.getElementById('abre').focus();
  window.__listo = false; window.__cerro = false;
  window.__r = window.Camara.tomar(op); window.__r.then(() => { window.__cerro = true; });
}, opc);
const hasta = (page, fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const botonListo = (page, a) => hasta(page, x => { const e = document.querySelector(`.cam [data-a=${x}]`); return !!e && !e.hidden && !e.disabled; }, a);
const resultado = page => page.evaluate(() => window.__r);
const texto = (page, sel) => page.locator(sel).first().innerText().catch(() => '');
const hayCamara = page => page.evaluate(() => !!document.querySelector('.cam'));
const pistasVivas = page => page.evaluate(() => window.__streams.flatMap(s => s.getTracks()).filter(t => t.readyState === 'live').length);
const dosDig = n => String(n).padStart(2, '0');
// Hora de Colombia calculada aparte (con la fecha UTC) para comparar con lo que escribió el sello.
const colombia = iso => { const d = new Date(Date.parse(iso) - 5 * 3600000); return `${dosDig(d.getUTCDate())}/${dosDig(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${d.getUTCHours() % 12 || 12}:${dosDig(d.getUTCMinutes())}:${dosDig(d.getUTCSeconds())} ${d.getUTCHours() < 12 ? 'a. m.' : 'p. m.'}`; };
// Lee los píxeles de la foto entregada: qué tan oscura es la franja de abajo, cuántos píxeles casi blancos tiene (el texto) y qué tan clara es la parte de arriba.
const medir = (page, dato) => page.evaluate(async d => {
  const img = new Image(); img.src = d; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const luz = (data, filtro) => { let s = 0, n = 0, blancos = 0; for (let i = 0; i < data.length; i += 4) { const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; s += l; n++; if (data[i] > 200 && data[i + 1] > 200 && data[i + 2] > 200) blancos++; } return { prom: s / n, blancos }; };
  const y0 = Math.floor(img.height * 0.86), abajo = x.getImageData(0, y0, img.width, img.height - y0).data, arriba = x.getImageData(0, 0, img.width, Math.floor(img.height * 0.5)).data;
  return { ancho: img.width, alto: img.height, franja: luz(abajo), arriba: luz(arriba) };
}, dato);
const captura = (page, nombre) => page.screenshot({ path: path.join(TMP, nombre + '.png') });
// Una foto de verdad (JPEG) para probar el respaldo, hecha con un canvas en la página.
const fotoDePrueba = page => page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 800, 600); g.addColorStop(0, '#3a8fb7'); g.addColorStop(1, '#f2c14e'); x.fillStyle = g; x.fillRect(0, 0, 800, 600); return c.toDataURL('image/jpeg', 0.8).split(',')[1]; }).then(b64 => Buffer.from(b64, 'base64'));

try {
  /* ============ Paso 7: UI.comprimir y UI.leerFoto siguen igual ============ */
  console.log('Paso 7: UI.comprimir y leerFoto');
  {
    const { ctx, page } = await escenario();
    const r = await page.evaluate(async () => {
      const cv = document.createElement('canvas'); cv.width = 2000; cv.height = 1500; const x = cv.getContext('2d');
      for (let i = 0; i < 400; i++) { x.fillStyle = `hsl(${i * 7 % 360},70%,50%)`; x.fillRect((i * 53) % 2000, (i * 97) % 1500, 90, 90); }
      const chico = window.UI.comprimir(cv, 60000), medio = window.UI.comprimir(cv, 450000, 800);
      let grande = ''; try { window.UI.comprimir(cv, 200); } catch (e) { grande = e.message; }
      const medida = async d => { const i = new Image(); i.src = d; await i.decode(); return [i.width, i.height]; };
      const blob = await new Promise(res => cv.toBlob(res, 'image/png')), archivo = new File([blob], 'f.png', { type: 'image/png' });
      const viaLeer = await window.UI.leerFoto(archivo, 640, 450000);
      let tipo = ''; try { await window.UI.leerFoto(new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' })); } catch (e) { tipo = e.message; }
      let gr2 = ''; try { await window.UI.leerFoto(archivo, 1280, 300); } catch (e) { gr2 = e.message; }
      return { chico: chico.length, esJpeg: chico.startsWith('data:image/jpeg'), medioMed: await medida(medio), grande, leer: await medida(viaLeer), tipo, gr2 };
    });
    log('comprimir entrega un JPEG que cabe en el máximo', r.esJpeg && r.chico <= 60000, JSON.stringify(r));
    log('comprimir respeta el largo máximo (2000x1500 a 800 queda 800x600)', r.medioMed[0] === 800 && r.medioMed[1] === 600, JSON.stringify(r.medioMed));
    log('si no cabe ni bajando la calidad, comprimir dice «grande»', r.grande === 'grande', r.grande);
    log('leerFoto sigue achicando a 640 (640x480) y rechaza svg con «tipo» y lo enorme con «grande»', r.leer[0] === 640 && r.leer[1] === 480 && r.tipo === 'tipo' && r.gr2 === 'grande', JSON.stringify(r));
    await ctx.close();
  }

  /* ============ Foto con GPS ============ */
  console.log('Cámara: foto con GPS');
  {
    const { ctx, page } = await escenario();
    await abrir(page, { titulo: 'Foto de la novedad', contexto: 'ABC 123 · Novedad' });
    log('se abre la cámara a pantalla completa con su título', await hasta(page, () => !!document.querySelector('.cam[role=dialog]')) && /Foto de la novedad/.test(await texto(page, '.cam h2')));
    log('Tomar foto se habilita cuando hay imagen', await botonListo(page, 'tomar'));
    log('la píldora muestra «GPS ±15 m» mientras se encuadra', await hasta(page, () => /GPS ±15 m/.test(document.querySelector('.cam-pildora').textContent)), await texto(page, '.cam-pildora'));
    log('los botones miden 44 px o más', await page.evaluate(() => [...document.querySelectorAll('.cam button:not([hidden])')].every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44)));
    await captura(page, 'camara-1-encuadrando');
    await page.click('.cam [data-a=tomar]');
    log('al tomar, queda «Usar foto» y «Otra vez» y se ve la foto con el sello', await botonListo(page, 'usar') && await botonListo(page, 'otra') && await page.evaluate(() => !document.querySelector('.cam-prev').hidden && document.querySelector('.cam-prev').width > 0));
    await esp(600); await captura(page, 'camara-2-revisar');
    // «Otra vez» vuelve a la cámara y se puede tomar de nuevo.
    await page.click('.cam [data-a=otra]');
    log('«Otra vez» vuelve a la cámara en vivo', await botonListo(page, 'tomar') && await page.evaluate(() => document.querySelector('.cam-prev').hidden));
    await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar');
    await page.click('.cam [data-a=usar]');
    const r = await resultado(page), i = r && r.info;
    log('entrega { foto, info } con JPEG', !!r && /^data:image\/jpeg;base64,/.test(r.foto) && !!i, JSON.stringify(r).slice(0, 200));
    log('info.gps es «ok», con lat, lon y precisión de la ubicación de prueba', i.gps === 'ok' && i.lat === 11.5 && i.lon === -72.9 && i.precision === 15 && i.origen === 'camara', JSON.stringify(i));
    log('el sello trae fecha y hora de Colombia, «±15 m» y el contexto', Array.isArray(i.sello) && i.sello[0].startsWith(colombia(i.tomadaEn)) && /Colombia/.test(i.sello[0]) && /±15 m/.test(i.sello[1]) && /11\.50000/.test(i.sello[1]) && /-72\.90000/.test(i.sello[1]) && i.sello[2] === 'ABC 123 · Novedad', JSON.stringify(i.sello));
    const hora = await page.evaluate(iso => { const d = new Date(iso); return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`; }, i.tomadaEn);
    log('la hora del sello coincide con la hora local de Bogotá del navegador', i.sello[0].includes(' ' + hora + ':'), `${i.sello[0]} vs ${hora}`);
    const m = await medir(page, r.foto);
    log('la franja de abajo es oscura, trae texto blanco y es más oscura que la imagen', m.franja.prom < 70 && m.franja.blancos > 40 && m.franja.prom < m.arriba.prom, JSON.stringify(m));
    log('la foto respeta el largo máximo (1280) ', Math.max(m.ancho, m.alto) <= 1280, JSON.stringify(m));
    log('al cerrar: sin diálogo, sin bloqueo de la página, foco de vuelta en el botón que abrió', await hasta(page, () => !document.querySelector('.cam') && !document.body.classList.contains('con-cam') && document.activeElement.id === 'abre'));
    log('la cámara se apagó (ninguna pista queda viva) y el GPS se soltó', await pistasVivas(page) === 0 && await page.evaluate(() => window.__clear >= window.__watch && window.__watch >= 1), `vivas=${await pistasVivas(page)}`);
    await ctx.close();
  }

  /* ============ GPS sin permiso ============ */
  console.log('Cámara: GPS sin permiso');
  {
    const { ctx, page } = await escenario({ gps: false });
    await abrir(page, { titulo: 'Foto', contexto: 'ABC 123 · Salida' });
    await botonListo(page, 'tomar');
    log('la píldora dice que no hay permiso y la foto no se bloquea', await hasta(page, () => /sin permiso/.test(document.querySelector('.cam-pildora').textContent)) && await botonListo(page, 'tomar'), await texto(page, '.cam-pildora'));
    await captura(page, 'camara-3-gps-negado');
    await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    const r = await resultado(page), i = r && r.info;
    log('sin permiso: info.gps «negado», sin coordenadas y la foto se entrega igual', !!r && !!r.foto && i.gps === 'negado' && i.lat === null && i.lon === null && i.precision === null && i.origen === 'camara', JSON.stringify(i));
    log('el sello dice «Sin ubicación: permiso negado»', i.sello[1] === 'Sin ubicación: permiso negado', JSON.stringify(i.sello));
    const m = await medir(page, r.foto);
    log('y la franja de abajo también es oscura', m.franja.prom < 70 && m.franja.blancos > 40, JSON.stringify(m));
    log('la cámara quedó apagada', await pistasVivas(page) === 0);
    await ctx.close();
  }

  /* ============ GPS que nunca contesta: «Tomar sin GPS» ============ */
  console.log('Cámara: GPS que tarda');
  {
    const { ctx, page } = await escenario({ inicio: 'navigator.geolocation.watchPosition = () => { window.__watch++; return 7; };' });
    await abrir(page, { contexto: 'ABC 123 · Novedad' });
    await botonListo(page, 'tomar');
    log('al principio no se ofrece «Tomar sin GPS»', await page.evaluate(() => document.querySelector('.cam [data-a=singps]').hidden));
    log('si el GPS tarda, aparece «Tomar sin GPS» (y «Tomar foto» sigue activo)', await botonListo(page, 'singps') && await botonListo(page, 'tomar'), await texto(page, '.cam-pildora'));
    await captura(page, 'camara-4-gps-tarda');
    await page.click('.cam [data-a=singps]'); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    const r = await resultado(page), i = r.info;
    log('«Tomar sin GPS» entrega la foto con gps «sin-senal» y el sello lo dice', i.gps === 'sin-senal' && i.lat === null && i.sello[1] === 'Sin ubicación: sin señal', JSON.stringify(i));
    await ctx.close();
  }

  /* ============ Sin cámara: foto de archivo ============ */
  console.log('Cámara: sin cámara en vivo, foto de archivo');
  {
    const { ctx, page } = await escenario({ inicio: "navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); };" });
    // El campo de la app tiene su propio «change»: mientras la cámara está abierta no debe enterarse.
    await page.evaluate(() => { window.__cambioApp = 0; document.getElementById('inp').addEventListener('change', () => { window.__cambioApp++; }); });
    await abrir(page, { titulo: 'Foto de la novedad', contexto: 'ABC 123 · Novedad' });
    log('sin cámara explica por qué y qué hacer', await hasta(page, () => /bloqueada/.test(document.querySelector('.cam-sin').textContent)) && /Reintentar/.test(await texto(page, '.cam-sin')), await texto(page, '.cam-sin'));
    log('ofrece la cámara del teléfono (campo de archivo)', /Usar la cámara del teléfono/.test(await texto(page, '.cam-sin')));
    await captura(page, 'camara-5-sin-camara');
    await page.setInputFiles('#inp', { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: await fotoDePrueba(page) });
    log('la foto de archivo pasa a revisar (Usar foto / Otra vez)', await botonListo(page, 'usar') && await botonListo(page, 'otra'));
    await esp(600); await captura(page, 'camara-6-archivo-revisar');
    await page.click('.cam [data-a=usar]');
    const r = await resultado(page), i = r && r.info;
    log('origen «archivo», gps «no-hay» y el sello dice «No se tomó en la app»', !!r && !!r.foto && i.origen === 'archivo' && i.gps === 'no-hay' && /No se tomó en la app/.test(i.sello[1]) && i.sello[2] === 'ABC 123 · Novedad', JSON.stringify(i));
    log('el «change» de la app no se enteró (solo la cámara atiende el archivo)', await page.evaluate(() => window.__cambioApp) === 0);
    const m = await medir(page, r.foto);
    log('la foto de archivo también lleva franja oscura con texto', m.franja.prom < 90 && m.franja.blancos > 40, JSON.stringify(m));
    log('con la cámara cerrada, el «change» de la app vuelve a funcionar', await (async () => { await page.setInputFiles('#inp', { name: 'otra.jpg', mimeType: 'image/jpeg', buffer: await fotoDePrueba(page) }); return await page.evaluate(() => window.__cambioApp) === 1; })());
    await ctx.close();
  }
  {
    // La fecha del sello de un archivo es la del archivo (lastModified), no la de ahora: 20-nov-2026 15:30 UTC = 10:30 en Colombia.
    const { ctx, page } = await escenario({ inicio: "navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('x', 'NotFoundError'); };" });
    await abrir(page, { contexto: 'ABC 123 · Novedad' });
    await hasta(page, () => !!document.querySelector('.cam-sin:not([hidden])'));
    const buf = await fotoDePrueba(page);
    await page.evaluate(async b64 => {
      const bin = atob(b64), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
      const dt = new DataTransfer(); dt.items.add(new File([u], 'vieja.jpg', { type: 'image/jpeg', lastModified: Date.UTC(2026, 10, 20, 15, 30, 0) }));
      const inp = document.getElementById('inp'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
    }, buf.toString('base64'));
    await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    const i = (await resultado(page)).info;
    log('la fecha del sello es la del archivo (20/11/2026 10:30:00 a. m. hora de Colombia)', i.sello[0].startsWith('20/11/2026 10:30:00 a. m.') && i.tomadaEn === '2026-11-20T15:30:00.000Z', JSON.stringify(i));
    await ctx.close();
  }
  {
    // Un archivo que no es foto no se acepta y la cámara sigue abierta.
    const { ctx, page } = await escenario({ inicio: "navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('x', 'NotAllowedError'); };" });
    await abrir(page, {});
    await hasta(page, () => !!document.querySelector('.cam-sin:not([hidden])'));
    await page.setInputFiles('#inp', { name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
    log('un archivo que no es foto se rechaza con aviso y no cierra', await hasta(page, () => /no es una foto/.test(document.querySelector('.cam-estado').textContent)) && await hayCamara(page));
    await page.keyboard.press('Escape');
    log('Escape lo cierra y entrega null', await hasta(page, () => window.__cerro === true) && await resultado(page) === null);
    await ctx.close();
  }

  /* ============ Serie de 5 ============ */
  console.log('Cámara: serie de 5 fotos');
  {
    const { ctx, page } = await escenario();
    const serie = [['frente', 'Frente'], ['atras', 'Atrás'], ['izq', 'Lado izquierdo'], ['der', 'Lado derecho'], ['llantas', 'Llantas']];
    await abrir(page, { titulo: 'Salida del carro', contexto: 'ABC 123 · Salida', serie, maximo: 200000 });
    await botonListo(page, 'tomar');
    let bien = true, pasos = [];
    for (let k = 0; k < serie.length; k++) {
      const esperado = `${k + 1} de 5: ${serie[k][1]}`;
      const visto = await hasta(page, e => document.querySelector('.cam-paso').textContent === e, esperado) ;
      pasos.push(visto);
      if (!visto) bien = false;
      if (k === 0) { await hasta(page, () => /±15 m/.test(document.querySelector('.cam-pildora').textContent)); await captura(page, 'camara-7-serie'); }
      await botonListo(page, 'tomar'); await page.click('.cam [data-a=tomar]');
      await botonListo(page, 'usar');
      if (k === 1) await esp(600); await captura(page, 'camara-8-serie-revisar');
      await page.click('.cam [data-a=usar]');
    }
    log('el avance dice «1 de 5: Frente» … «5 de 5: Llantas»', bien, JSON.stringify(pasos));
    const r = await resultado(page), i = r && r.info;
    log('entrega las 5 fotos por clave', !!r && Object.keys(r.fotos).join() === 'frente,atras,izq,der,llantas' && Object.values(r.fotos).every(f => /^data:image\/jpeg/.test(f) && f.length <= 200000), r && Object.keys(r.fotos).join());
    log('info trae GPS ok, la hora de cada foto y el sello con el nombre del paso', i.gps === 'ok' && i.precision === 15 && Object.keys(i.tomadas).length === 5 && i.sello[2] === 'ABC 123 · Salida · Frente', JSON.stringify(i));
    const sellos = await Promise.all(Object.values(r.fotos).map(f => medir(page, f)));
    log('las 5 fotos llevan la franja oscura', sellos.every(m => m.franja.prom < 70 && m.franja.blancos > 40), JSON.stringify(sellos.map(m => Math.round(m.franja.prom))));
    log('la cámara se abrió una sola vez y el GPS se pidió una sola vez para toda la serie', await page.evaluate(() => window.__gum === 1 && window.__watch === 1), await page.evaluate(() => `gum=${window.__gum} watch=${window.__watch}`));
    log('al terminar, la cámara y el GPS quedan apagados', await pistasVivas(page) === 0 && await page.evaluate(() => window.__clear >= 1));
    await ctx.close();
  }
  {
    // Cancelar a la mitad de una serie pide un segundo toque; Escape hace lo mismo.
    const { ctx, page } = await escenario();
    await abrir(page, { contexto: 'ABC 123 · Salida', serie: [['a', 'Frente'], ['b', 'Atrás'], ['c', 'Lado']] });
    await botonListo(page, 'tomar');
    for (let k = 0; k < 2; k++) { await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]'); await hasta(page, e => document.querySelector('.cam-paso').textContent.startsWith(e + ' de'), k + 2); await botonListo(page, 'tomar'); }
    await page.keyboard.press('Escape');
    log('con fotos ya tomadas, el primer Escape no cierra: avisa que se perderían', await hayCamara(page) && /Descartar 2 fotos/.test(await texto(page, '.cam [data-a=cancelar]')), await texto(page, '.cam [data-a=cancelar]'));
    await page.keyboard.press('Escape');
    log('el segundo Escape cierra y entrega null; la cámara queda apagada', await hasta(page, () => window.__cerro === true) && await resultado(page) === null && await pistasVivas(page) === 0);
    await ctx.close();
  }

  /* ============ Escape cierra solo la cámara ============ */
  console.log('Cámara: Escape y foco');
  {
    const { ctx, page } = await escenario();
    await abrir(page, { contexto: 'ABC 123' });
    await botonListo(page, 'tomar');
    await page.keyboard.press('Escape');
    log('Escape cierra la cámara y entrega null', await hasta(page, () => window.__cerro === true) && await resultado(page) === null && !(await hayCamara(page)));
    log('el Escape no llegó a la hoja de atrás (ni al documento ni a la ventana)', await page.evaluate(() => window.__esc) === 0, String(await page.evaluate(() => window.__esc)));
    log('la hoja de atrás sigue ahí y el foco volvió al botón que abrió', await page.evaluate(() => !!document.getElementById('hoja') && document.activeElement.id === 'abre'));
    log('la cámara quedó apagada y la página sin bloqueo de desplazamiento', await pistasVivas(page) === 0 && await page.evaluate(() => !document.body.classList.contains('con-cam')));
    // Tab se queda dentro de la cámara.
    await abrir(page, {}); await botonListo(page, 'tomar');
    for (let k = 0; k < 6; k++) await page.keyboard.press('Tab');
    log('Tab no se sale de la cámara', await page.evaluate(() => !!document.activeElement.closest('.cam')));
    // Con una hoja de la app abierta (comun.js la vigila y atrapa Tab), la cámara sigue siendo lo de arriba.
    await page.evaluate(() => { const h = document.createElement('div'); h.className = 'backdrop'; h.id = 'hojaB'; h.innerHTML = '<div class="sheet"><h2>Hoja</h2><button id="bh" type="button" class="btn">Botón de la hoja</button></div>'; document.body.appendChild(h); });
    await esp(300);
    await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar');
    for (let k = 0; k < 7; k++) await page.keyboard.press('Tab');
    log('con una hoja abierta detrás, Tab sigue dentro de la cámara', await page.evaluate(() => !!document.activeElement.closest('.cam')));
    await page.keyboard.press('Escape');
    log('con una hoja abierta detrás, Escape cierra solo la cámara y la hoja sigue abierta', await hasta(page, () => window.__cerro === true) && await page.evaluate(() => !!document.getElementById('hojaB') && !document.getElementById('hojaB').hidden && window.__esc === 0));
    await page.evaluate(() => document.getElementById('hojaB').remove()); await esp(100);
    await abrir(page, {}); await botonListo(page, 'tomar');
    // Cancelar con el botón.
    await page.click('.cam [data-a=cancelar]');
    log('Cancelar entrega null y apaga la cámara', await hasta(page, () => window.__cerro === true) && await resultado(page) === null && await pistasVivas(page) === 0);
    // Cerrar con la cámara aún abriéndose no deja la cámara prendida.
    await abrir(page, {}); await page.click('.cam [data-a=cancelar]');
    await esp(1500);
    log('cerrar mientras la cámara abría tampoco deja pistas vivas', await pistasVivas(page) === 0 && !(await hayCamara(page)));
    // No se abren dos cámaras a la vez.
    await abrir(page, {}); await botonListo(page, 'tomar');
    log('pedir otra cámara con una abierta entrega null y no abre otra', await page.evaluate(async () => (await window.Camara.tomar({})) === null && document.querySelectorAll('.cam').length === 1));
    await page.keyboard.press('Escape'); await hasta(page, () => window.__cerro === true);
    await ctx.close();
  }

  /* ============ Movimiento reducido ============ */
  console.log('Cámara: reducir movimiento');
  {
    const { ctx, page } = await escenario();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page, {}); await botonListo(page, 'tomar'); await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar');
    const anim = () => page.evaluate(() => { const e = document.querySelector('.cam-escena'); e.classList.add('flash'); return getComputedStyle(e, '::after').animationName; });
    log('con «reducir movimiento» el destello de la foto no se anima', await anim() === 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    log('y sin esa opción sí se anima (la prueba de arriba es de verdad)', await anim() === 'cam-flash');
    await page.keyboard.press('Escape');
    await ctx.close();
  }

  /* ============ La cámara conectada a la app (Vehículos) ============ */
  console.log('En la app: novedad, tanqueo y salida con la cámara de la app');
  {
    const { ctx, page, cambiar, datos } = await escenarioApp();
    log('cambia a Carlos (Conductor)', await cambiar('conductor'));
    await page.click('.tab[data-vista="vehiculos"]');
    const abiertaVeh = () => page.waitForSelector('#shVeh:not([hidden])');
    const guardarVeh = async () => { await page.click('#vePrimario'); return hasta(page, () => document.getElementById('shVeh').hidden, null, 10000); };
    const todo = async () => { const g = await page.$('#vehContenido [data-agrupar="todo"]'); if (g) await g.click(); await esp(250); };
    const tomarUna = async () => { await botonListo(page, 'tomar'); await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]'); return hasta(page, () => !document.querySelector('.cam')); };
    // --- Novedad con la cámara ---
    await page.click('#vehContenido [data-accion="novedad"]'); await abiertaVeh();
    log('el campo de la foto de la novedad es un botón «Tomar foto»; el campo de archivo queda oculto y fuera del orden del teclado', await page.evaluate(() => { const bt = document.querySelector('[data-tomar="vnFoto"]'), inp = document.getElementById('vnFoto'); return !!bt && bt.tagName === 'BUTTON' && /Tomar foto/.test(bt.textContent) && inp.type === 'file' && inp.tabIndex === -1 && inp.classList.contains('archivo-oculto'); }));
    await page.selectOption('#vnVeh', 've-abc123'); await page.selectOption('#vnTipo', 'rayon'); await page.fill('#vnKm', '45210'); await page.fill('#vnDesc', 'Rayón en el parachoques trasero');
    await page.click('[data-tomar="vnFoto"]');
    log('el botón abre la cámara de la app, con el contexto «ABC 123 · Novedad»', await hasta(page, () => !!document.querySelector('.cam')) && await botonListo(page, 'tomar'));
    log('la cámara se abrió una vez y el GPS se busca solo', await page.evaluate(() => window.__gum === 1 && window.__watch === 1));
    await hasta(page, () => /GPS ±15 m/.test(document.querySelector('.cam-pildora').textContent));
    await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar');
    log('a la cámara se le pidió el contexto «ABC 123 · Novedad», 1 foto de 1280 y hasta 300.000 caracteres, con el campo de archivo de respaldo', await page.evaluate(() => { const o = window.__opcs[0]; return !!o && o.contexto === 'ABC 123 · Novedad' && o.lado === 1280 && o.maximo === 300000 && !o.serie && o.conRespaldo; }), await page.evaluate(() => JSON.stringify(window.__opcs)));
    log('queda la vista previa con la foto para revisar', await hasta(page, () => !document.querySelector('.cam-prev').hidden));
    await captura(page, 'app-1-camara-novedad');
    await page.click('.cam [data-a=usar]');
    log('al usar la foto vuelve a la hoja con la miniatura y el botón dice «Cambiar»', await hasta(page, () => !document.querySelector('.cam') && !document.getElementById('vnFotoVer').hidden && /Cambiar/.test(document.getElementById('vnFotoTxt').textContent)));
    log('la cámara quedó apagada y la hoja sigue abierta', await pistasVivas(page) === 0 && await page.evaluate(() => !document.getElementById('shVeh').hidden));
    log('la novedad se guarda', await guardarVeh());
    const n1 = Object.values((await datos()).novedades).find(x => x.descripcion === 'Rayón en el parachoques trasero');
    log('la novedad guarda fotoInfo (hora, coordenadas inventadas, precisión, gps ok, origen cámara) y servidorEn, sin el texto del sello', !!n1 && !!n1.fotoInfo && n1.fotoInfo.gps === 'ok' && n1.fotoInfo.lat === 11.5 && n1.fotoInfo.lon === -72.9 && n1.fotoInfo.precision === 15 && n1.fotoInfo.origen === 'camara'
      && /^\d{4}-\d{2}-\d{2}T/.test(n1.fotoInfo.tomadaEn) && Object.keys(n1.fotoInfo).sort().join() === 'gps,lat,lon,origen,precision,tomadaEn' && typeof n1.servidorEn === 'string' && /^data:image\/jpeg/.test(n1.foto) && n1.foto.length < 300000, JSON.stringify(n1 && n1.fotoInfo));
    await page.click('#vehSecciones [data-sec="novedades"]'); await todo();
    log('la tarjeta de la novedad nueva muestra la píldora «GPS ±15 m» y el enlace «Ver en el mapa»', await hasta(page, () => [...document.querySelectorAll('#vehContenido .card')].some(c => /parachoques trasero/.test(c.textContent) && /GPS ±15 m/.test(c.textContent) && !!c.querySelector('a.foto-mapa'))));
    const enlace = await page.evaluate(() => { const c = [...document.querySelectorAll('#vehContenido .card')].find(x => /parachoques trasero/.test(x.textContent)), a = c.querySelector('a.foto-mapa'); return { href: a.getAttribute('href'), target: a.target, rel: a.rel, txt: a.textContent }; });
    log('el enlace apunta a OpenStreetMap con las coordenadas, abre en otra pestaña con noopener y no se abre solo', /^https:\/\/www\.openstreetmap\.org\/\?mlat=11\.50000&mlon=-72\.90000#map=18\/11\.50000\/-72\.90000$/.test(enlace.href) && enlace.target === '_blank' && /noopener/.test(enlace.rel) && enlace.txt === 'Ver en el mapa' && errores.every(e => !/openstreetmap/.test(e)), JSON.stringify(enlace));
    log('la novedad de ejemplo del ABC 123 (con fotoInfo inventado) muestra «GPS ±12 m»; la de otra marca no muestra nada nuevo', await hasta(page, () => { const c = [...document.querySelectorAll('#vehContenido .card')].find(x => /Rayón en la puerta derecha/.test(x.textContent)); return !!c && /GPS ±12 m/.test(c.textContent); }));
    await captura(page, 'app-2-tarjeta-novedad');
    // --- Tanqueo con la cámara (el recibo) ---
    await page.click('#vehSecciones [data-sec="tanqueos"]');
    await page.click('#vehContenido [data-accion="tanqueo"]'); await abiertaVeh();
    await page.selectOption('#vqVeh', 've-abc123'); await page.fill('#vqKm', '45500'); await page.fill('#vqGal', '12,5'); await page.fill('#vqValor', '160000');
    await page.click('[data-tomar="vqFoto"]'); await tomarUna();
    log('la foto del recibo del tanqueo se toma con la cámara', await hasta(page, () => !document.getElementById('vqFotoVer').hidden));
    log('el tanqueo se guarda con fotoInfo y servidorEn', await guardarVeh() && await (async () => { const t = Object.values((await datos()).tanqueos).find(x => x.km === 45500 && x.galones === 12.5); return !!t && !!t.fotoInfo && t.fotoInfo.gps === 'ok' && t.fotoInfo.origen === 'camara' && typeof t.servidorEn === 'string'; })());
    log('la tarjeta del tanqueo nuevo muestra la píldora del GPS (los viejos no muestran nada)', await hasta(page, () => { const c = [...document.querySelectorAll('#vehContenido .card')].filter(x => /GPS ±15 m/.test(x.textContent)); return c.length === 1 && /45\.500 km/.test(c[0].textContent); }));
    // --- Salida con las 5 fotos en serie ---
    await page.click('.tab[data-vista="vehiculos"]');
    const kmAct = (await datos()).vehiculos['ve-abc123'].km;
    const botSalida = await page.$('#vehContenido [data-accion="salida"]') || await (async () => { await page.click('#vehSecciones [data-sec="carros"]'); return page.$('#vehContenido [data-accion="salida"]'); })();
    log('el Conductor tiene un botón «Registrar salida»', !!botSalida);
    await botSalida.click(); await abiertaVeh();
    await page.fill('#vsKm', String(kmAct));
    const antesSerie = await page.evaluate(() => [window.__gum, window.__watch]);
    await page.click('[data-tomar="serie"]');
    log('«Tomar las 5 fotos seguidas» abre la cámara en serie (1 de 5: Frente)', await hasta(page, () => /1 de 5: Frente/.test(document.querySelector('.cam-paso').textContent)));
    for (let i = 0; i < 5; i++) await tomarUna();
    log('a la cámara se le pidió la serie frente, atrás, izquierda, derecha y llantas con fotos de 720 y hasta 100.000 caracteres', await page.evaluate(() => { const o = window.__opcs[window.__opcs.length - 1]; return !!o && o.serie && o.serie.join() === 'vf_frente,vf_atras,vf_izquierda,vf_derecha,vf_llantas' && o.lado === 720 && o.maximo === 100000 && /ABC 123 · Salida/.test(o.contexto); }));
    log('las 5 miniaturas quedan puestas con una sola cámara y un solo GPS', await hasta(page, () => { const im = [...document.querySelectorAll('#veCampos .fotos-grid img')]; return im.length === 5 && im.every(x => !x.hidden); }) && await page.evaluate(a => window.__gum - a[0] === 1 && window.__watch - a[1] === 1, antesSerie), await page.evaluate(a => `${window.__gum - a[0]} ${window.__watch - a[1]}`, antesSerie));
    await page.evaluate(() => document.querySelectorAll('#veCampos input[type="radio"]').forEach(r => { if (r.value === 'bien') r.click(); }));
    await page.evaluate(() => document.getElementById('veCampos').scrollIntoView()); await page.locator('#veCampos .fotos-grid').scrollIntoViewIfNeeded(); await captura(page, 'app-3b-hoja-salida');
    log('la salida se guarda con fotoInfo y servidorEn y sus 5 fotos de menos de 200.000 caracteres', await guardarVeh() && await (async () => { const e = Object.values((await datos()).entregas).filter(x => x.tipo === 'salida' && x.fotoInfo).pop(); return !!e && e.fotoInfo.gps === 'ok' && e.fotoInfo.origen === 'camara' && typeof e.servidorEn === 'string' && Object.values(e.fotos).length === 5 && Object.values(e.fotos).every(f => f.length < 200000); })());
    await captura(page, 'app-3-salida');
    await ctx.close();
  }

  console.log('En la app: sin GPS, y sin cámara (foto del teléfono marcada)');
  {
    const { ctx, page, cambiar, datos } = await escenarioApp({ gps: false });
    const todo = async () => { const g = await page.$('#vehContenido [data-agrupar="todo"]'); if (g) await g.click(); await esp(250); };
    await cambiar('conductor'); await page.click('.tab[data-vista="vehiculos"]');
    await page.click('#vehContenido [data-accion="novedad"]'); await page.waitForSelector('#shVeh:not([hidden])');
    await page.selectOption('#vnVeh', 've-abc123'); await page.fill('#vnKm', '45210'); await page.fill('#vnDesc', 'Espejo flojo sin señal');
    await page.click('[data-tomar="vnFoto"]'); await botonListo(page, 'tomar'); await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    await hasta(page, () => !document.getElementById('vnFotoVer').hidden);
    await page.click('#vePrimario'); await hasta(page, () => document.getElementById('shVeh').hidden, null, 10000);
    const n = Object.values((await datos()).novedades).find(x => x.descripcion === 'Espejo flojo sin señal');
    log('sin permiso de GPS la foto se guarda igual y fotoInfo dice por qué (gps «negado», sin coordenadas)', !!n && !!n.fotoInfo && n.fotoInfo.gps === 'negado' && n.fotoInfo.lat === null && n.fotoInfo.lon === null && n.fotoInfo.origen === 'camara' && !!n.servidorEn, JSON.stringify(n && n.fotoInfo));
    await page.click('#vehSecciones [data-sec="novedades"]'); await todo();
    log('la tarjeta dice «Sin GPS» y no ofrece enlace al mapa', await hasta(page, () => { const c = [...document.querySelectorAll('#vehContenido .card')].find(x => /Espejo flojo/.test(x.textContent)); return !!c && /Sin GPS/.test(c.textContent) && !c.querySelector('a.foto-mapa'); }));
    await ctx.close();
  }
  {
    const { ctx, page, cambiar, datos } = await escenarioApp({ gps: false, camara: false });
    const todo = async () => { const g = await page.$('#vehContenido [data-agrupar="todo"]'); if (g) await g.click(); await esp(250); };
    await cambiar('conductor'); await page.click('.tab[data-vista="vehiculos"]');
    await page.click('#vehContenido [data-accion="novedad"]'); await page.waitForSelector('#shVeh:not([hidden])');
    await page.selectOption('#vnVeh', 've-abc123'); await page.fill('#vnKm', '45210'); await page.fill('#vnDesc', 'Luz trasera rota sin cámara');
    await page.click('[data-tomar="vnFoto"]');
    log('si la cámara no abre, la pantalla ofrece usar la cámara del teléfono', await hasta(page, () => !document.querySelector('.cam-sin').hidden && !!document.querySelector('.cam [data-a=archivo]'), null, 15000));
    await page.setInputFiles('#vnFoto', { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: await fotoDePrueba(page) });
    log('la foto del teléfono pasa por la cámara (con sello) y queda para revisar', await botonListo(page, 'usar'));
    await page.click('.cam [data-a=usar]');
    await hasta(page, () => !document.getElementById('vnFotoVer').hidden);
    await page.click('#vePrimario'); await hasta(page, () => document.getElementById('shVeh').hidden, null, 10000);
    const n = Object.values((await datos()).novedades).find(x => x.descripcion === 'Luz trasera rota sin cámara');
    log('se guarda marcada como foto de archivo: origen «archivo», sin GPS', !!n && !!n.fotoInfo && n.fotoInfo.origen === 'archivo' && n.fotoInfo.gps === 'no-hay' && n.fotoInfo.lat === null && !!n.servidorEn, JSON.stringify(n && n.fotoInfo));
    await page.click('#vehSecciones [data-sec="novedades"]'); await todo();
    log('la tarjeta dice «No se tomó en la app»', await hasta(page, () => { const c = [...document.querySelectorAll('#vehContenido .card')].find(x => /Luz trasera rota/.test(x.textContent)); return !!c && /No se tomó en la app/.test(c.textContent) && !c.querySelector('a.foto-mapa'); }));
    await captura(page, 'app-4-sin-camara');
    // Respaldo directo (sin abrir la cámara): el campo de archivo oculto sigue funcionando y queda marcado.
    await page.click('#vehContenido [data-accion="novedad"]'); await page.waitForSelector('#shVeh:not([hidden])');
    await page.selectOption('#vnVeh', 've-abc123'); await page.fill('#vnKm', '45210'); await page.fill('#vnDesc', 'Respaldo directo con archivo');
    await page.setInputFiles('#vnFoto', path.join(RAIZ, 'iconos', 'control-512.png'));
    log('el campo de archivo de respaldo deja la foto sin abrir la cámara', await hasta(page, () => !document.getElementById('vnFotoVer').hidden) && !(await hayCamara(page)));
    await page.click('#vePrimario'); await hasta(page, () => document.getElementById('shVeh').hidden, null, 10000);
    const n2 = Object.values((await datos()).novedades).find(x => x.descripcion === 'Respaldo directo con archivo');
    log('y la novedad queda marcada como «archivo»', !!n2 && !!n2.fotoInfo && n2.fotoInfo.origen === 'archivo' && !!n2.servidorEn);
    await ctx.close();
  }

  console.log('En la app: factura de una compra y lista firmada de una reunión');
  {
    const { ctx, page, cambiar, datos } = await escenarioApp();
    const hojaAc = () => page.waitForSelector('#shAccion:not([hidden])');
    const tomarUna = async () => { await botonListo(page, 'tomar'); await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]'); return hasta(page, () => !document.querySelector('.cam')); };
    log('cambia a Luis (Compras)', await cambiar('compras'));
    await page.click('.tab[data-vista="inventario"]'); await page.click('#invSecciones [data-sec="compras"]');
    const compraSin = async (que, ruta) => {
      await page.click('#invContenido [data-accion="sinaut"]'); await hojaAc();
      await page.fill('#acQue', que); await page.fill('#acQuien', 'Persona inventada'); await page.fill('#acProv', 'Papelería de prueba'); await page.fill('#acValor', '45000');
      await ruta();
      await page.click('#acPrimario'); return hasta(page, () => document.getElementById('shAccion').hidden, null, 10000);
    };
    await page.click('#invContenido [data-accion="sinaut"]'); await hojaAc();
    log('la factura tiene el botón «Tomar foto» y «Escoger de la galería» (con aviso de que queda marcada), y los campos de archivo ocultos', await page.evaluate(() => !!document.getElementById('acTomar') && /Escoger de la galería/.test(document.getElementById('acGaleriaBtn').textContent) && document.getElementById('acFoto').tabIndex === -1 && document.getElementById('acGaleria').tabIndex === -1 && !document.getElementById('acGaleria').hasAttribute('capture')));
    await page.keyboard.press('Escape'); await hasta(page, () => document.getElementById('shAccion').hidden);
    log('la compra sin autorización se guarda con la factura tomada con la cámara (fotoInfo y servidorEn)', await compraSin('Resmas de papel con cámara', async () => { await page.click('#acTomar'); await tomarUna(); await hasta(page, () => !document.getElementById('acFotoVer').hidden); }));
    const c1 = Object.values((await datos()).compras).find(x => x.que === 'Resmas de papel con cámara');
    log('queda guardada con factura JPEG, fotoInfo (gps ok, cámara) y servidorEn', !!c1 && /^data:image\/jpeg/.test(c1.factura) && c1.fotoInfo && c1.fotoInfo.gps === 'ok' && c1.fotoInfo.origen === 'camara' && typeof c1.servidorEn === 'string', JSON.stringify(c1 && c1.fotoInfo));
    log('la compra con la factura de la galería queda marcada «archivo» (sin GPS)', await compraSin('Resmas de papel galería', async () => { await page.setInputFiles('#acGaleria', path.join(RAIZ, 'iconos', 'control-512.png')); await hasta(page, () => !document.getElementById('acFotoVer').hidden); }));
    const c2 = Object.values((await datos()).compras).find(x => x.que === 'Resmas de papel galería');
    log('y guarda origen «archivo», gps «no-hay» y servidorEn', !!c2 && c2.fotoInfo && c2.fotoInfo.origen === 'archivo' && c2.fotoInfo.gps === 'no-hay' && c2.fotoInfo.lat === null && typeof c2.servidorEn === 'string', JSON.stringify(c2 && c2.fotoInfo));
    // Lista firmada del acta
    log('cambia a Natalia (Administrativo)', await cambiar('administrativo'));
    await page.click('.tab[data-vista="reuniones"]'); await page.click('#reuSecciones [data-sec="hacer"]'); await esp(200);
    await page.click('#reuContenido [data-accion="acta"][data-id="ne-024"]'); await page.waitForSelector('#shReu:not([hidden])');
    await page.fill('#rcAsis', '23'); await page.fill('#rcFin', '16:30'); await page.fill('#rcObs', 'Se socializó el proyecto y se acordó otra visita.');
    log('la lista firmada tiene el botón «Tomar foto»', await page.evaluate(() => !!document.getElementById('rcTomar') && document.getElementById('rcFoto').tabIndex === -1));
    await page.click('#rcTomar'); await tomarUna();
    log('la foto de la lista firmada queda puesta', await hasta(page, () => !document.getElementById('rcFotoVer').hidden));
    await page.click('#rePrimario'); await hasta(page, () => document.getElementById('shReu').hidden, null, 10000);
    const ne = (await datos()).necesidades['ne-024'];
    log('el acta se guarda con la foto y con fotoInfo y servidorEn en la tarea', !!ne && ne.estado === 'listo' && /^data:image\/jpeg/.test(ne.acta.foto) && ne.fotoInfo && ne.fotoInfo.origen === 'camara' && ne.fotoInfo.gps === 'ok' && typeof ne.servidorEn === 'string', JSON.stringify(ne && ne.fotoInfo));
    await ctx.close();
  }

  console.log('En la app: la Jefe ve los avisos de las fotos de ejemplo');
  {
    const { ctx, page, datos } = await escenarioApp();
    const todo = async () => { const g = await page.$('#vehContenido [data-agrupar="todo"]'); if (g) await g.click(); await esp(250); };
    await page.click('.tab[data-vista="vehiculos"]'); await page.click('#vehSecciones [data-sec="novedades"]'); await todo();
    log('«No se tomó en la app» (foto de archivo) y «Sin GPS» salen en las tarjetas del ejemplo', await hasta(page, () => { const t = document.getElementById('vehContenido').textContent; return /No se tomó en la app/.test(t) && /Sin GPS/.test(t); }));
    log('la foto guardada 3 horas después de tomada trae el aviso «Se guardó 3 horas después de tomada»', await hasta(page, () => /Se guardó 3 horas después de tomada \(sin señal o la hora del teléfono estaba mal\)/.test(document.getElementById('vehContenido').textContent)));
    log('las novedades sin fotoInfo no muestran nada de GPS (hay más tarjetas que notas)', await page.evaluate(() => document.querySelectorAll('#vehContenido .card').length > document.querySelectorAll('#vehContenido .foto-nota').length));
    await page.locator('#vehContenido .card', { hasText: 'Se guardó 3 horas' }).first().screenshot({ path: path.join(TMP, 'app-5b-aviso-hora.png') });
    await page.locator('#vehContenido .card', { hasText: 'No se tomó en la app' }).first().screenshot({ path: path.join(TMP, 'app-5c-no-se-tomo.png') });
    await captura(page, 'app-5-avisos-ejemplo');
    await ctx.close();
  }
} catch (e) {
  log('la prueba terminó sin error inesperado', false, e && e.stack || String(e));
}

log('sin errores en la página ni salidas a internet', errores.length === 0, errores.slice(0, 6).join('\n      '));
await b.close(); srv.close();
console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
