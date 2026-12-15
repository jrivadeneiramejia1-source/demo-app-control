// Pruebas de camara.js (cámara del teléfono primero con EXIF + cámara de la app como segunda opción) y de UI.comprimir.
// Uso: CHROME=/ruta/a/chrome node pruebas/camara.mjs   (sin CHROME usa el Chromium de Playwright)
// Todo es inventado: la ubicación (11.5, -72.9) y la placa «ABC 123» no son de nadie. Sale con código 1 si algo falla.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escoger } from './ayuda-combo.mjs';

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
const tocar = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached', timeout: 6000 });
  await page.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('tocar: no existe ' + s); e.click(); }, sel);
};
const errores = [];

// Chrome con cámara de mentira (genera un video de prueba) y sin preguntar el permiso.
const b = await chromium.launch(Object.assign({ args: ['--use-fake-device-for-media-stream=device-count=3', '--use-fake-ui-for-media-stream'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));

// Un «escenario» es un contexto nuevo (con sus permisos) y una página lista. `inicio` es código que corre antes de la página.
async function escenario({ gps = true, inicio = '' } = {}) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 412, height: 860 }, locale: 'es-CO', timezoneId: 'America/Bogota', permissions: gps ? ['camera', 'geolocation'] : ['camera'] },
    gps ? { geolocation: { latitude: 11.5, longitude: -72.9, accuracy: 15 } } : {}));
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1/.test(u.href), r => {
    if (/kaspersky-labs\.com/i.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    errores.push('salió a internet: ' + r.request().url()); return r.abort();
  });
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
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1/.test(u.href) && !/gstatic\.com\/firebasejs/.test(u.href), r => {
    if (/kaspersky-labs\.com/i.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    errores.push('salió a internet: ' + r.request().url()); return r.abort();
  });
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
  await page.waitForSelector('#btnEjemplo');
  if (await page.evaluate(() => document.getElementById('panelEjemplo').hidden)) await page.click('#btnEjemplo');
  await page.evaluate(() => { const d = document.getElementById('ejTodas'); if (d) d.open = true; });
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
const pasarAVivo = async page => { await botonListo(page, 'vivo'); await page.click('.cam [data-a=vivo]'); };
const resultado = page => page.evaluate(() => window.__r);
const texto = (page, sel) => page.locator(sel).first().innerText().catch(() => '');
const hayCamara = page => page.evaluate(() => !!document.querySelector('.cam'));
const pistasVivas = page => page.evaluate(() => window.__streams.flatMap(s => s.getTracks()).filter(t => t.readyState === 'live').length);
const dosDig = n => String(n).padStart(2, '0');
const colombia = iso => { const d = new Date(Date.parse(iso) - 5 * 3600000); return `${dosDig(d.getUTCDate())}/${dosDig(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${d.getUTCHours() % 12 || 12}:${dosDig(d.getUTCMinutes())}:${dosDig(d.getUTCSeconds())} ${d.getUTCHours() < 12 ? 'a. m.' : 'p. m.'}`; };
const medir = (page, dato) => page.evaluate(async d => {
  const img = new Image(); img.src = d; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const luz = data => { let s = 0, n = 0, blancos = 0; for (let i = 0; i < data.length; i += 4) { const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; s += l; n++; if (data[i] > 200 && data[i + 1] > 200 && data[i + 2] > 200) blancos++; } return { prom: s / n, blancos }; };
  const y0 = Math.floor(img.height * 0.86), abajo = x.getImageData(0, y0, img.width, img.height - y0).data, arriba = x.getImageData(0, 0, img.width, Math.floor(img.height * 0.5)).data;
  return { ancho: img.width, alto: img.height, franja: luz(abajo), arriba: luz(arriba) };
}, dato);
const captura = (page, nombre) => page.screenshot({ path: path.join(TMP, nombre + '.png') });

// Genera un JPEG en memoria y, opcionalmente, le inserta un segmento APP1 EXIF (DateTimeOriginal y/o Orientation).
function conExif(jpegBuf, { fechaTxt = '', orientacion = 0 } = {}) {
  if (!fechaTxt && !orientacion) return jpegBuf;
  // TIFF little-endian: cabecera (8) + IFD0 (2 + N*12 + 4) + ExifIFD opcional (2 + 12 + 4) + fecha ASCII (20)
  const hayFecha = Boolean(fechaTxt);
  const n0 = (orientacion ? 1 : 0) + (hayFecha ? 1 : 0);
  const ifd0Fin = 8 + 2 + n0 * 12 + 4;
  const exifOff = hayFecha ? ifd0Fin : 0;
  const strOff = hayFecha ? exifOff + 2 + 12 + 4 : ifd0Fin;
  const tiffLen = strOff + (hayFecha ? 20 : 0);
  const app1Len = 2 + 6 + tiffLen;
  const seg = Buffer.alloc(2 + app1Len);
  seg.writeUInt16BE(0xFFE1, 0);
  seg.writeUInt16BE(app1Len, 2);
  seg.write('Exif\0\0', 4, 'ascii');
  const t = 10;
  seg.write('II', t, 'ascii');
  seg.writeUInt16LE(42, t + 2);
  seg.writeUInt32LE(8, t + 4);
  let p = t + 8;
  seg.writeUInt16LE(n0, p); p += 2;
  if (orientacion) {
    seg.writeUInt16LE(0x0112, p); seg.writeUInt16LE(3, p + 2); seg.writeUInt32LE(1, p + 4); seg.writeUInt16LE(orientacion, p + 8); p += 12;
  }
  if (hayFecha) {
    seg.writeUInt16LE(0x8769, p); seg.writeUInt16LE(4, p + 2); seg.writeUInt32LE(1, p + 4); seg.writeUInt32LE(exifOff, p + 8); p += 12;
  }
  seg.writeUInt32LE(0, p);
  if (hayFecha) {
    let q = t + exifOff;
    seg.writeUInt16LE(1, q); q += 2;
    seg.writeUInt16LE(0x9003, q); seg.writeUInt16LE(2, q + 2); seg.writeUInt32LE(20, q + 4); seg.writeUInt32LE(strOff, q + 8); q += 12;
    seg.writeUInt32LE(0, q);
    seg.write(fechaTxt.slice(0, 19) + '\0', t + strOff, 'ascii');
  }
  return Buffer.concat([jpegBuf.subarray(0, 2), seg, jpegBuf.subarray(2)]);
}
const fotoDePrueba = (page, w = 800, h = 600, ruidosa = false) => page.evaluate(([W, H, R]) => {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#3a8fb7'); g.addColorStop(1, '#f2c14e'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (R) { for (let i = 0; i < 600; i++) { x.fillStyle = `hsl(${(i * 37) % 360},75%,45%)`; x.fillRect((i * 73) % W, (i * 113) % H, 55, 55); } }
  return c.toDataURL('image/jpeg', 0.9).split(',')[1];
}, [w, h, ruidosa]).then(b64 => Buffer.from(b64, 'base64'));
const subirArchivo = (page, idSel, buf, nombre, lastModified) => page.evaluate(([sel, b64, nom, lm]) => {
  const bin = atob(b64), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
  const dt = new DataTransfer(); dt.items.add(new File([u], nom, { type: 'image/jpeg', lastModified: lm }));
  const inp = document.querySelector(sel); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
}, [idSel, buf.toString('base64'), nombre, lastModified]);
const fechaExifAhora = (menosMs = 20000) => {
  const d = new Date(Date.now() - menosMs);
  return `${d.getFullYear()}:${dosDig(d.getMonth() + 1)}:${dosDig(d.getDate())} ${dosDig(d.getHours())}:${dosDig(d.getMinutes())}:${dosDig(d.getSeconds())}`;
};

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

  /* ============ Fase 2: cámara del teléfono primero (EXIF, reciente/vieja, orientación y serie) ============ */
  console.log('Cámara del teléfono primero (EXIF, reciente, vieja, orientación y serie)');
  {
    const { ctx, page } = await escenario();
    await page.evaluate(() => { window.__cambioApp = 0; document.getElementById('inp').addEventListener('change', () => { window.__cambioApp++; }); });
    await abrir(page, { titulo: 'Foto de la novedad', contexto: 'ABC 123 · Novedad', lado: 1600, maximo: 350000 });
    log('abre primero la pantalla de la cámara del teléfono (sin llamar getUserMedia todavía) y arranca el GPS',
      await hasta(page, () => !document.querySelector('.cam-tel').hidden && !!document.querySelector('.cam-tel [data-a=archivo]') && !!document.querySelector('.cam-tel [data-a=vivo]'))
      && await page.evaluate(() => window.__gum === 0 && window.__watch === 1));
    await hasta(page, () => /GPS ±15 m/.test(document.querySelector('.cam-pildora').textContent));
    // Foto reciente con EXIF DateTimeOriginal (hace 20 s) aunque lastModified sea viejo: manda el EXIF
    const jpgReciente = conExif(await fotoDePrueba(page, 1800, 1200), { fechaTxt: fechaExifAhora(20000) });
    await subirArchivo(page, '#inp', jpgReciente, 'cam-reciente.jpg', Date.UTC(2020, 0, 1, 10, 0, 0));
    log('foto reciente con EXIF pasa a revisión (Usar foto / Otra vez)', await botonListo(page, 'usar') && await botonListo(page, 'otra'));
    await page.click('.cam [data-a=usar]');
    const r = await resultado(page), i = r && r.info;
    log('foto reciente (< 3 min por EXIF): origen «telefono», GPS ok y sello «Tomada con la cámara del teléfono»',
      !!r && !!r.foto && i.origen === 'telefono' && i.gps === 'ok' && i.lat === 11.5 && i.lon === -72.9 && i.precision === 15
      && i.sello[1] === 'Tomada con la cámara del teléfono' && /±15 m/.test(i.sello[2]) && i.sello[3] === 'ABC 123 · Novedad', JSON.stringify(i));
    const m = await medir(page, r.foto);
    log('foto suelta respeta lado 1600 y lleva franja oscura con texto blanco', Math.max(m.ancho, m.alto) === 1600 && r.foto.length <= 350000 && m.franja.prom < 85 && m.franja.blancos > 40, JSON.stringify([m, r.foto.length]));
    log('el «change» de la app no se enteró mientras la cámara estaba abierta', await page.evaluate(() => window.__cambioApp) === 0);
    // Foto vieja (> 3 min por EXIF y lastModified): origen archivo + aviso de galería
    await abrir(page, { titulo: 'Foto vieja', contexto: 'ABC 123 · Novedad' });
    await botonListo(page, 'archivo');
    const jpgVieja = conExif(await fotoDePrueba(page), { fechaTxt: '2026:11:20 10:30:00' });
    await subirArchivo(page, '#inp', jpgVieja, 'galeria.jpg', Date.UTC(2026, 10, 20, 15, 30, 0));
    await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    const rV = await resultado(page), iV = rV && rV.info;
    log('foto vieja: origen «archivo», gps «no-hay», fecha del EXIF y sello «Foto de la galería, no se tomó en el momento»',
      iV.origen === 'archivo' && iV.gps === 'no-hay' && iV.lat === null
      && iV.sello[0].startsWith('20/11/2026 10:30:00 a. m.')
      && iV.sello[1] === 'Foto de la galería, no se tomó en el momento'
      && iV.sello[2] === 'ABC 123 · Novedad', JSON.stringify(iV));
    // Foto con orientación EXIF 6 (90° horario) sobre imagen acostada 400x200 -> sale parada (alto > ancho)
    await abrir(page, { titulo: 'Orientación', contexto: 'ABC 123 · Novedad', lado: 1600 });
    await botonListo(page, 'archivo');
    const jpgRot = conExif(await fotoDePrueba(page, 400, 200), { fechaTxt: fechaExifAhora(15000), orientacion: 6 });
    await subirArchivo(page, '#inp', jpgRot, 'rotada.jpg', Date.now() - 15000);
    await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    const rRot = await resultado(page), mRot = await medir(page, rRot.foto);
    log('foto con orientación EXIF 6 (400×200) se dibuja derecha (alto > ancho: 200×400)', mRot.alto > mRot.ancho && mRot.ancho === 200 && mRot.alto === 400, JSON.stringify(mRot));
    // Serie guiada de 5 fotos con la cámara del teléfono (miniaturas, repetir una y cada foto < 170.000 caracteres)
    const serie = [['frente', 'Frente'], ['atras', 'Atrás'], ['izq', 'Lado izquierdo'], ['der', 'Lado derecho'], ['llantas', 'Llantas']];
    await abrir(page, { titulo: 'Fotos de la salida', contexto: 'ABC 123 · Salida', serie, lado: 1280, maximo: 165000 });
    const jpgRuidoso = await fotoDePrueba(page, 1800, 1200, true);
    let pasosOk = true;
    for (let k = 0; k < 2; k++) {
      const espTxt = `Foto ${k + 1} de 5: ${serie[k][1]}`;
      if (!(await hasta(page, e => document.querySelector('.cam-paso').textContent === e, espTxt))) pasosOk = false;
      await subirArchivo(page, '#inp', jpgRuidoso, `p${k}.jpg`, Date.now() - 5000);
      await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    }
    // En el paso 3 deben verse 2 miniaturas y poder repetir la foto 1 (Frente)
    const hayMinis = await hasta(page, () => document.querySelectorAll('.cam-minis img').length === 2 && document.querySelector('.cam-paso').textContent === 'Foto 3 de 5: Lado izquierdo');
    await page.click('.cam-minis button[data-a=rehacer][data-i="0"]');
    const repitio = await hasta(page, () => document.querySelector('.cam-paso').textContent === 'Foto 1 de 5: Frente');
    await subirArchivo(page, '#inp', jpgRuidoso, 'frente-2.jpg', Date.now() - 4000);
    await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    const volvio3 = await hasta(page, () => document.querySelector('.cam-paso').textContent === 'Foto 3 de 5: Lado izquierdo');
    for (let k = 2; k < 5; k++) {
      await subirArchivo(page, '#inp', jpgRuidoso, `p${k}.jpg`, Date.now() - 3000);
      await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    }
    const rS = await resultado(page);
    const maxS = rS ? Math.max(...Object.values(rS.fotos).map(f => f.length)) : 999999;
    log('serie guiada con cámara del teléfono: avanza «Foto 1 de 5» … «Foto 5 de 5», muestra miniaturas y deja repetir una',
      pasosOk && hayMinis && repitio && volvio3 && !!rS && Object.keys(rS.fotos).join() === 'frente,atras,izq,der,llantas' && rS.info.origen === 'telefono', JSON.stringify([pasosOk, hayMinis, repitio, volvio3]));
    log('las 5 fotos de la serie quedan todas por debajo de 170.000 caracteres (caben en un documento de Firebase)',
      !!rS && Object.values(rS.fotos).every(f => /^data:image\/jpeg/.test(f) && f.length < 170000), `max=${maxS}`);
    // Archivo no-imagen rechazado
    await abrir(page, {}); await botonListo(page, 'archivo');
    await page.setInputFiles('#inp', { name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') });
    log('un archivo que no es foto se rechaza con aviso y no cierra', await hasta(page, () => /no es una foto/.test(document.querySelector('.cam-estado').textContent)) && await hayCamara(page));
    await page.keyboard.press('Escape');
    log('Escape cierra y entrega null; el «change» de la app vuelve a funcionar', await hasta(page, () => window.__cerro === true) && await resultado(page) === null && await (async () => { await page.setInputFiles('#inp', { name: 'otra.jpg', mimeType: 'image/jpeg', buffer: await fotoDePrueba(page) }); return await page.evaluate(() => window.__cambioApp) === 1; })());
    await ctx.close();
  }

  /* ============ La cámara conectada a la app (Vehículos, Inventario, Reuniones) ============ */
  console.log('En la app: novedad (teléfono y galería), tanqueo, salida en serie, factura y acta');
  {
    const { ctx, page, cambiar, datos } = await escenarioApp();
    log('cambia a Oscar (Conductor)', await cambiar('conductor'));
    await tocar(page, '.tab[data-vista="vehiculos"]');
    const abiertaVeh = () => page.waitForSelector('#shVeh:not([hidden])');
    const guardarVeh = async () => { await page.click('#vePrimario'); return hasta(page, () => document.getElementById('shVeh').hidden, null, 10000); };
    const todo = async () => { if (await page.$('#vehAgruparSel-combo')) await escoger(page, 'Ver', 'Todo junto', '#vehContenido'); await esp(250); };

    // 1. Novedad con la cámara del teléfono (foto reciente -> origen 'telefono', lado 1600, max 350000)
    await page.click('#vehContenido [data-accion="novedad"]'); await abiertaVeh();
    await page.selectOption('#vnVeh', 've-abc123'); await page.selectOption('#vnTipo', 'rayon'); await page.fill('#vnKm', '45210'); await page.fill('#vnDesc', 'Rayón tomado con teléfono');
    await page.click('[data-tomar="vnFoto"]');
    await botonListo(page, 'archivo');
    await hasta(page, () => /GPS ±15 m/.test(document.querySelector('.cam-pildora').textContent));
    const bufApp = conExif(await fotoDePrueba(page, 1800, 1200), { fechaTxt: fechaExifAhora(15000) });
    await subirArchivo(page, '#vnFoto', bufApp, 'tel.jpg', Date.now() - 15000);
    await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    log('novedad pidió lado 1600 y máximo 350.000, y dejó la miniatura puesta',
      await hasta(page, () => !document.querySelector('.cam') && !document.getElementById('vnFotoVer').hidden)
      && await page.evaluate(() => { const o = window.__opcs[0]; return !!o && o.lado === 1600 && o.maximo === 350000 && o.contexto === 'ABC 123 · Novedad'; }));
    log('la novedad se guarda con origen «telefono», GPS ok y tamaño < 400.000',
      await guardarVeh() && await (async () => { const n = Object.values((await datos()).novedades).find(x => x.descripcion === 'Rayón tomado con teléfono'); return !!n && !!n.fotoInfo && n.fotoInfo.origen === 'telefono' && n.fotoInfo.gps === 'ok' && n.fotoInfo.lat === 11.5 && n.foto.length < 400000 && typeof n.servidorEn === 'string'; })());
    await tocar(page, '#vehSecciones [data-sec="novedades"]'); await todo();
    log('la tarjeta de la novedad muestra «Cámara del teléfono», «GPS ±15 m» y «Ver en el mapa»',
      await hasta(page, () => [...document.querySelectorAll('#vehContenido .card')].some(c => /Rayón tomado con teléfono/.test(c.textContent) && /Cámara del teléfono/.test(c.textContent) && /GPS ±15 m/.test(c.textContent) && !!c.querySelector('a.foto-mapa'))));

    // 2. Novedad con foto vieja (galería -> origen 'archivo')
    await page.click('#vehContenido [data-accion="novedad"]'); await abiertaVeh();
    await page.selectOption('#vnVeh', 've-abc123'); await page.fill('#vnKm', '45210'); await page.fill('#vnDesc', 'Rayón de galería vieja');
    await page.click('[data-tomar="vnFoto"]'); await botonListo(page, 'archivo');
    await subirArchivo(page, '#vnFoto', await fotoDePrueba(page), 'vieja.jpg', Date.UTC(2026, 10, 20, 15, 30, 0));
    await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    await hasta(page, () => !document.getElementById('vnFotoVer').hidden);
    await guardarVeh();
    const nGal = Object.values((await datos()).novedades).find(x => x.descripcion === 'Rayón de galería vieja');
    log('foto vieja en novedad: origen «archivo» y la tarjeta dice «Foto de la galería: no se tomó en el momento» sin enlace al mapa',
      !!nGal && nGal.fotoInfo && nGal.fotoInfo.origen === 'archivo' && nGal.fotoInfo.gps === 'no-hay'
      && await hasta(page, () => { const c = [...document.querySelectorAll('#vehContenido .card')].find(x => /Rayón de galería vieja/.test(x.textContent)); return !!c && /Foto de la galería: no se tomó en el momento/.test(c.textContent) && !c.querySelector('a.foto-mapa'); }));

    // 3. Tanqueo con la cámara del teléfono
    await tocar(page, '#vehSecciones [data-sec="tanqueos"]');
    await page.click('#vehContenido [data-accion="tanqueo"]'); await abiertaVeh();
    await page.selectOption('#vqVeh', 've-abc123'); await page.fill('#vqKm', '45500'); await page.fill('#vqGal', '12,5'); await page.fill('#vqValor', '160000');
    await page.click('[data-tomar="vqFoto"]'); await botonListo(page, 'archivo');
    await subirArchivo(page, '#vqFoto', bufApp, 'recibo.jpg', Date.now() - 8000);
    await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    await hasta(page, () => !document.getElementById('vqFotoVer').hidden);
    log('tanqueo con la cámara del teléfono guarda origen «telefono», GPS ok y tamaño < 400.000',
      await guardarVeh() && await (async () => { const t = Object.values((await datos()).tanqueos).find(x => x.km === 45500 && x.galones === 12.5); return !!t && !!t.fotoInfo && t.fotoInfo.origen === 'telefono' && t.fotoInfo.gps === 'ok' && t.foto.length < 400000; })());

    // 4. Salida con las 5 fotos en serie (cámara del teléfono: lado 1280, cada foto < 170.000)
    await tocar(page, '#vehSecciones [data-sec="carros"]');
    await page.click('#vehContenido [data-accion="salida"]'); await abiertaVeh();
    const kmAct = (await datos()).vehiculos['ve-abc123'].km;
    await page.fill('#vsKm', String(kmAct));
    await page.click('[data-tomar="serie"]');
    log('«Tomar las 5 fotos seguidas» abre en «Foto 1 de 5: Frente» con lado 1280 y máximo 165.000',
      await hasta(page, () => /Foto 1 de 5: Frente/.test(document.querySelector('.cam-paso').textContent))
      && await page.evaluate(() => { const o = window.__opcs[window.__opcs.length - 1]; return !!o && o.lado === 1280 && o.maximo === 165000 && o.serie.length === 5; }));
    const bufSerie = await fotoDePrueba(page, 1600, 1200, true);
    for (let k = 0; k < 5; k++) {
      await subirArchivo(page, '#vf_frente', bufSerie, `s${k}.jpg`, Date.now() - 4000);
      await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    }
    await hasta(page, () => !document.querySelector('.cam') && [...document.querySelectorAll('#veCampos .fotos-grid img')].every(x => !x.hidden));
    await page.click('#veCampos [data-accion="revtodo"]');
    log('la salida se guarda con origen «telefono», 5 fotos < 170.000 caracteres y cabe en Firebase',
      await guardarVeh() && await (async () => { const e = Object.values((await datos()).entregas).filter(x => x.tipo === 'salida' && x.fotoInfo).pop(); return !!e && e.fotoInfo.origen === 'telefono' && e.fotoInfo.gps === 'ok' && Object.values(e.fotos).length === 5 && Object.values(e.fotos).every(f => f.length < 170000); })());

    // 5. Factura de compra (lado 1600, max 350000) y Acta de reunión (lado 1600, max 350000)
    await cambiar('compras');
    await tocar(page, '.tab[data-vista="inventario"]'); await tocar(page, '#invSecciones [data-sec="compras"]');
    await page.click('#invContenido [data-accion="sinaut"]'); await page.waitForSelector('#shAccion:not([hidden])');
    await page.fill('#acQue', 'Resmas con teléfono'); await page.fill('#acQuien', 'Persona inventada'); await page.fill('#acProv', 'Papelería de prueba'); await page.fill('#acValor', '45000');
    await page.click('#acTomar'); await botonListo(page, 'archivo');
    await subirArchivo(page, '#acFoto', bufApp, 'fac.jpg', Date.now() - 5000);
    await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    await hasta(page, () => !document.getElementById('acFotoVer').hidden);
    await page.click('#acPrimario'); await hasta(page, () => document.getElementById('shAccion').hidden, null, 10000);
    const c1 = Object.values((await datos()).compras).find(x => x.que === 'Resmas con teléfono');
    log('factura con cámara del teléfono guarda origen «telefono», tamaño < 400.000 y pidió lado 1600',
      !!c1 && c1.fotoInfo && c1.fotoInfo.origen === 'telefono' && c1.factura.length < 400000 && await page.evaluate(() => { const o = window.__opcs[window.__opcs.length - 1]; return o.lado === 1600 && o.maximo === 350000; }));

    await cambiar('administrativo');
    await tocar(page, '.tab[data-vista="reuniones"]'); await tocar(page, '#reuSecciones [data-sec="hacer"]'); await esp(200);
    await page.click('#reuContenido [data-accion="acta"][data-id="ne-024"]'); await page.waitForSelector('#shReu:not([hidden])');
    await page.fill('#rcAsis', '23'); await page.fill('#rcFin', '16:30'); await page.fill('#rcObs', 'Se socializó el proyecto y se acordó otra visita.');
    await page.click('#rcTomar'); await botonListo(page, 'archivo');
    await subirArchivo(page, '#rcFoto', bufApp, 'acta.jpg', Date.now() - 5000);
    await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    await hasta(page, () => !document.getElementById('rcFotoVer').hidden);
    await page.click('#rePrimario'); await hasta(page, () => document.getElementById('shReu').hidden, null, 10000);
    const ne = (await datos()).necesidades['ne-024'];
    log('acta de reunión con cámara del teléfono guarda origen «telefono» y tamaño < 400.000',
      !!ne && ne.estado === 'listo' && ne.fotoInfo && ne.fotoInfo.origen === 'telefono' && ne.acta.foto.length < 400000);

    // 6. Avisos de ejemplo de la Jefe
    await cambiar('jefe');
    await tocar(page, '.tab[data-vista="vehiculos"]'); await tocar(page, '#vehSecciones [data-sec="novedades"]'); await todo();
    log('los avisos de ejemplo muestran «Foto de la galería: no se tomó en el momento», «Sin GPS» y «Se guardó 3 horas después de tomada»',
      await hasta(page, () => { const t = document.getElementById('vehContenido').textContent; return /Foto de la galería: no se tomó en el momento/.test(t) && /Sin GPS/.test(t) && /Se guardó 3 horas después de tomada/.test(t); }));
    await ctx.close();
  }

  /* ============ ImageCapture.takePhoto() con flujo simulado (determinista en cualquier PC) ============ */
  console.log('Cámara de la app: ImageCapture.takePhoto()');
  {
    const { ctx, page } = await escenario({ inicio: `
      navigator.mediaDevices.getUserMedia = async () => {
        window.__gum++;
        const cv = document.createElement('canvas'); cv.width = 640; cv.height = 480;
        const x = cv.getContext('2d'); x.fillStyle = '#3a8fb7'; x.fillRect(0, 0, 640, 480);
        const s = cv.captureStream(10); window.__streams.push(s); return s;
      };
      window.__icUsado = 0;
      window.ImageCapture = function () {
        this.takePhoto = async () => {
          window.__icUsado++;
          const c = document.createElement('canvas'); c.width = 800; c.height = 600;
          const x = c.getContext('2d'); x.fillStyle = '#e08a2b'; x.fillRect(0, 0, 800, 600);
          return await new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
        };
      };
    ` });
    await abrir(page, { titulo: 'Con ImageCapture', contexto: 'ABC 123 · Prueba' });
    await pasarAVivo(page); await botonListo(page, 'tomar');
    await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    const rIc = await resultado(page), mIc = rIc && await medir(page, rIc.foto);
    log('en la cámara de la app usa ImageCapture.takePhoto() cuando existe y entrega la foto sellada (800×600)',
      !!rIc && rIc.info.origen === 'camara' && await page.evaluate(() => window.__icUsado === 1) && mIc.ancho === 800 && mIc.alto === 600 && mIc.franja.prom < 80 && mIc.franja.blancos > 40, JSON.stringify(mIc));
    await ctx.close();
  }

  /* ============ Segunda opción: cámara en vivo de la app + GPS ============ */
  console.log('Cámara de la app (segunda opción): foto con GPS');
  {
    const { ctx, page } = await escenario();
    await abrir(page, { titulo: 'Foto de la novedad', contexto: 'ABC 123 · Novedad' });
    log('se abre el diálogo a pantalla completa con su título', await hasta(page, () => !!document.querySelector('.cam[role=dialog]')) && /Foto de la novedad/.test(await texto(page, '.cam h2')));
    await pasarAVivo(page);
    log('«Usar la cámara de la app» habilita Tomar foto cuando hay imagen', await botonListo(page, 'tomar'));
    log('la píldora muestra «GPS ±15 m» mientras se encuadra', await hasta(page, () => /GPS ±15 m/.test(document.querySelector('.cam-pildora').textContent)), await texto(page, '.cam-pildora'));
    log('los botones miden 44 px o más', await page.evaluate(() => [...document.querySelectorAll('.cam button')].filter(b => b.offsetParent !== null).every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44)));
    await captura(page, 'camara-1-encuadrando');
    await page.click('.cam [data-a=tomar]');
    log('al tomar, queda «Usar foto» y «Otra vez» y se ve la foto con el sello', await botonListo(page, 'usar') && await botonListo(page, 'otra') && await page.evaluate(() => !document.querySelector('.cam-prev').hidden && document.querySelector('.cam-prev').width > 0));
    await esp(600); await captura(page, 'camara-2-revisar');
    await page.click('.cam [data-a=otra]');
    log('«Otra vez» vuelve a la cámara en vivo', await botonListo(page, 'tomar') && await page.evaluate(() => document.querySelector('.cam-prev').hidden));
    await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar');
    await page.click('.cam [data-a=usar]');
    const r = await resultado(page), i = r && r.info;
    log('entrega { foto, info } con JPEG, gps ok y origen «camara»', !!r && /^data:image\/jpeg;base64,/.test(r.foto) && !!i && i.gps === 'ok' && i.lat === 11.5 && i.lon === -72.9 && i.precision === 15 && i.origen === 'camara', JSON.stringify(i));
    log('el sello trae fecha y hora de Colombia, «±15 m» y el contexto', Array.isArray(i.sello) && i.sello[0].startsWith(colombia(i.tomadaEn)) && /Colombia/.test(i.sello[0]) && /±15 m/.test(i.sello[1]) && /11\.50000/.test(i.sello[1]) && /-72\.90000/.test(i.sello[1]) && i.sello[2] === 'ABC 123 · Novedad', JSON.stringify(i.sello));
    const m = await medir(page, r.foto);
    log('la franja de abajo es oscura, trae texto blanco y es más oscura que la imagen', m.franja.prom < 70 && m.franja.blancos > 40 && m.franja.prom < m.arriba.prom, JSON.stringify(m));
    log('al cerrar: sin diálogo, foco de vuelta y cámara/GPS apagados', await hasta(page, () => !document.querySelector('.cam') && !document.body.classList.contains('con-cam') && document.activeElement.id === 'abre') && await pistasVivas(page) === 0 && await page.evaluate(() => window.__clear >= window.__watch && window.__watch >= 1));
    await ctx.close();
  }

  /* ============ GPS sin permiso, GPS que tarda, cámara bloqueada, Escape y movimiento reducido ============ */
  console.log('Cámara: GPS sin permiso, GPS tarda, bloqueada, Escape y reducir movimiento');
  {
    const { ctx, page } = await escenario({ gps: false });
    await abrir(page, { titulo: 'Foto', contexto: 'ABC 123 · Salida' });
    await pasarAVivo(page); const listo = await botonListo(page, 'tomar');
    log('la píldora dice que no hay permiso y la foto no se bloquea', await hasta(page, () => /sin permiso/.test(document.querySelector('.cam-pildora').textContent)) && listo, await texto(page, '.cam-pildora'));
    if (listo) {
      await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
      const r = await resultado(page), i = r && r.info;
      log('sin permiso: info.gps «negado», sin coordenadas y sello «Sin ubicación: permiso negado»', !!r && !!r.foto && i.gps === 'negado' && i.lat === null && i.origen === 'camara' && i.sello[1] === 'Sin ubicación: permiso negado', JSON.stringify(i));
    }
    await ctx.close();
  }
  {
    const { ctx, page } = await escenario({ inicio: `
      navigator.geolocation.watchPosition = () => { window.__watch++; return 7; };
      navigator.mediaDevices.getUserMedia = async () => { const cv = document.createElement('canvas'); cv.width = 640; cv.height = 480; cv.getContext('2d').fillRect(0,0,640,480); const s = cv.captureStream(10); window.__streams.push(s); return s; };
    ` });
    await abrir(page, { contexto: 'ABC 123 · Novedad' });
    await pasarAVivo(page); await botonListo(page, 'tomar');
    log('al principio no se ofrece «Tomar sin GPS»', await page.evaluate(() => document.querySelector('.cam [data-a=singps]').hidden));
    log('si el GPS tarda, aparece «Tomar sin GPS»', await botonListo(page, 'singps') && await botonListo(page, 'tomar'));
    await page.click('.cam [data-a=singps]'); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]');
    const r = await resultado(page), i = r.info;
    log('«Tomar sin GPS» entrega gps «sin-senal» y el sello lo dice', i.gps === 'sin-senal' && i.lat === null && i.sello[1] === 'Sin ubicación: sin señal', JSON.stringify(i));
    await ctx.close();
  }
  {
    const { ctx, page } = await escenario({ inicio: "navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); };" });
    await abrir(page, { titulo: 'Foto de la novedad', contexto: 'ABC 123 · Novedad' });
    await pasarAVivo(page);
    log('si la cámara en vivo está bloqueada explica por qué y ofrece «Usar la cámara del teléfono»',
      await hasta(page, () => /bloqueada/.test(document.querySelector('.cam-sin').textContent)) && /Usar la cámara del teléfono/.test(await texto(page, '.cam-sin')));
    await page.keyboard.press('Escape'); await hasta(page, () => window.__cerro === true);
    await ctx.close();
  }
  {
    const { ctx, page } = await escenario({ inicio: `
      navigator.mediaDevices.getUserMedia = async () => { const cv = document.createElement('canvas'); cv.width = 640; cv.height = 480; cv.getContext('2d').fillRect(0,0,640,480); const s = cv.captureStream(10); window.__streams.push(s); return s; };
    ` });
    await abrir(page, { contexto: 'ABC 123 · Salida', serie: [['a', 'Frente'], ['b', 'Atrás'], ['c', 'Lado']] });
    await botonListo(page, 'archivo');
    const buf = await fotoDePrueba(page);
    for (let k = 0; k < 2; k++) { await subirArchivo(page, '#inp', buf, `s${k}.jpg`, Date.now() - 4000); await botonListo(page, 'usar'); await page.click('.cam [data-a=usar]'); }
    await page.keyboard.press('Escape');
    log('con fotos ya tomadas en una serie, el primer Escape avisa («Descartar 2 fotos»)', await hayCamara(page) && /Descartar 2 fotos/.test(await texto(page, '.cam [data-a=cancelar]')), await texto(page, '.cam [data-a=cancelar]'));
    await page.keyboard.press('Escape');
    log('el segundo Escape cierra y entrega null', await hasta(page, () => window.__cerro === true) && await resultado(page) === null);
    await abrir(page, {}); await botonListo(page, 'archivo');
    for (let k = 0; k < 6; k++) await page.keyboard.press('Tab');
    log('Tab no se sale del diálogo de cámara', await page.evaluate(() => !!document.activeElement.closest('.cam')));
    log('pedir otra cámara con una abierta entrega null y no abre otra', await page.evaluate(async () => (await window.Camara.tomar({})) === null && document.querySelectorAll('.cam').length === 1));
    await page.keyboard.press('Escape');
    log('Escape cierra y no llega a la hoja de atrás', await hasta(page, () => window.__cerro === true) && await page.evaluate(() => window.__esc === 0 && document.activeElement.id === 'abre'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page, {}); await pasarAVivo(page); await botonListo(page, 'tomar'); await page.click('.cam [data-a=tomar]'); await botonListo(page, 'usar');
    const anim = () => page.evaluate(() => { const e = document.querySelector('.cam-escena'); e.classList.add('flash'); return getComputedStyle(e, '::after').animationName; });
    log('con «reducir movimiento» el destello no se anima (y sin él sí)', (await anim()) === 'none' && (await page.emulateMedia({ reducedMotion: 'no-preference' }), (await anim()) === 'cam-flash'));
    await page.keyboard.press('Escape');
    await ctx.close();
  }
} catch (e) {
  log('la prueba terminó sin error inesperado', false, e && e.stack || String(e));
}

log('sin errores en la página ni salidas a internet', errores.length === 0, errores.slice(0, 6).join('\n      '));
await b.close(); srv.close();
console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
