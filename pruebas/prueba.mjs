// Prueba de la demo (fases 1 y 2) en Chrome con Playwright y el Firebase falso de esta carpeta.
// Uso: CHROME=/usr/bin/google-chrome node pruebas/prueba.mjs   (sin CHROME usa el Chromium de Playwright)
// Capturas en capturas/ (claro, oscuro y pantalla de 360 px). Sale con código 1 si algo falla.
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

// Servidor local de la carpeta del repo (como GitHub Pages).
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, path.normalize(p));
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const URL = `http://127.0.0.1:${srv.address().port}/`;
const SIN_CONFIG = 'window.FIREBASE_CONFIG = { apiKey: "PEGA_AQUI", projectId: "demo-app-control", appId: "PEGA_AQUI" };';
const CONFIG = 'window.FIREBASE_CONFIG = { apiKey: "clave-de-prueba", authDomain: "demo.firebaseapp.com", projectId: "demo-app-control", appId: "1:1:web:1" };';

let ok = 0, mal = 0;
const log = (n, t, x) => { t ? ok++ : mal++; console.log((t ? 'OK   ' : 'FALLA') + ' ' + n + (t || x == null ? '' : '\n      ' + x)); };
const esp = ms => new Promise(r => setTimeout(r, ms));

const chromeDef = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chromeExe = process.env.CHROME || (fs.existsSync(chromeDef) ? chromeDef : '');
const b = await chromium.launch(chromeExe ? { executablePath: chromeExe } : {});
/** Consultar: escoge una opción en un cuadro de filtro (toca la flecha ▾ y luego la opción). */
async function escogerCons(page, cont, k, valor) {
  await page.click(`${cont} [data-cons-flecha="${k}"]`);
  await page.waitForSelector(`${cont} [data-cons-sugs="${k}"].cons-opciones`);
  await page.click(`${cont} [data-cons-sugs="${k}"] [data-cons-sug][data-id="${valor}"]`);
  await page.waitForFunction(([c, kk, v]) => document.querySelector(`${c} [data-cons-combo="${kk}"]`)?.dataset.valor === v, [cont, k, valor]);
}
async function telefono({ conConfig = true, conGoogle, ancho = 412, oscuro = false, zona } = {}) {
  const ctx = await b.newContext({ viewport: { width: ancho, height: 860 }, colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO', ...(zona ? { timezoneId: zona } : {}) });
  const errores = [];
  // Siempre se reemplaza config.js: con datos de prueba, o con el texto de ejemplo para probar la pantalla "Falta conectar Firebase".
  const config = conConfig ? CONFIG : SIN_CONFIG;
  const ajusteGoogle = conGoogle === undefined ? '' : `\nwindow.ENTRAR_CON_GOOGLE = ${conGoogle};`;
  await ctx.route(/\/config\.js/, r => r.fulfill({ body: config + ajusteGoogle, contentType: 'text/javascript' }));
  await ctx.route(/gstatic\.com\/firebasejs\//, r => {
    const n = r.request().url().split('/').pop();
    return r.fulfill({ body: fs.readFileSync(path.join(RAIZ, 'pruebas', n)), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
  });
  // Nada debe salir a internet (fuera del SDK, que se sirve aquí). Si el antivirus del PC inyecta un script propio, se ignora sin tapar peticiones reales.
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
const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const texto = (page, sel) => page.locator(sel).first().innerText().catch(() => '');
const cifra = (page, caja, i) => page.evaluate(([c, i]) => { const n = document.querySelectorAll(`#${c} .sum .num`)[i]; return n ? Number(n.textContent) : NaN; }, [caja, i]);
const hasta = (page, fn, arg, ms = 6000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
async function tocar(page, selector) {
  await page.waitForSelector(selector, { state: 'attached', timeout: 6000 });
  await page.evaluate(sel => { const e = document.querySelector(sel); if (!e) throw new Error('tocar: no existe ' + sel); e.click(); }, selector);
}
async function elegirPeriodoCons(page, cont, per) {
  const selPer = page.locator(`${cont} select[data-cons-per-sel]`).first();
  if (await selPer.count()) { await selPer.selectOption(per); return; }
  const btn = page.locator(`${cont} button[data-cons-per="${per}"]`).first();
  if (await btn.count()) { await btn.click(); return; }
  const sel = page.locator(`${cont} [data-cons-panel] select`).filter({ has: page.locator(`option[value="${per}"]`) }).first();
  await sel.selectOption(per);
}
async function elegirFiltro(page, cont, sel) {
  const mSub = /\[data-sub="([^"]+)"\]\[data-val="([^"]*)"\]/.exec(sel);
  if (mSub) {
    const s = page.locator(`${cont} select[data-sub-sel="${mSub[1]}"]`).first();
    if (await s.count()) { await s.selectOption(mSub[2]); return; }
  }
  const mAcc = /\[data-accion="([^"]+)"\]\[data-id="([^"]*)"\]/.exec(sel);
  if (mAcc) {
    const s = page.locator(`${cont} select[data-accion-sel="${mAcc[1]}"]`).first();
    if (await s.count()) { await s.selectOption(mAcc[2]); return; }
  }
  const mId = /\[data-id="([^"]*)"\]/.exec(sel);
  if (mId) {
    const s = page.locator(`${cont} select`).filter({ has: page.locator(`option[value="${mId[1]}"]`) }).first();
    if (await s.count()) { await s.selectOption(mId[1]); return; }
  }
  const desp = page.locator(`${cont} details.filtro-desp`).filter({ has: page.locator(sel) }).first();
  if (await desp.count()) {
    const abierto = await desp.evaluate(d => d.open);
    if (!abierto) await desp.locator('summary').click();
  }
  await page.click(`${cont} ${sel}`);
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
  await page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));   // los grupos vienen cerrados salvo el de la persona actual
  await page.click(`#personaLista [data-rol="${rol}"]`);
  return hasta(page, r => document.getElementById('avatarTop').classList.contains('av-' + r) && document.getElementById('shPersona').hidden, rol);
}
const datosListos = page => hasta(page, () => document.querySelectorAll('#sumInicio .sum').length > 0 && !document.querySelector('#modulosLista .esq') && Number(document.querySelector('#sumInicio .num')?.textContent) >= 0, null, 8000);

try {
  console.log('1. Sin configuración de Firebase');
  {
    const t = await telefono({ conConfig: false });
    await t.page.goto(URL);
    log('dice que falta conectar Firebase (no se queda cargando)', await hasta(t.page, () => !document.getElementById('vConfig').hidden));
    log('no muestra pestañas ni la entrada', !(await visible(t.page, '#tabs')) && !(await visible(t.page, '#vEntrada')));
    log('sin errores de consola', t.errores.length === 0, t.errores.join(' | '));
    await t.ctx.close();
  }

  console.log('2. Entrada y datos de prueba (Jefe)');
  const t = await telefono();
  /** Abre un Excel ya descargado y dice cómo quedó: hojas, título, títulos en negrilla con fondo y bordes, primera fila fija, listas y filas. */
  const excelInfo = ruta => t.page.evaluate(async b64 => {
    const E = await window.Excel.cargar(), wb = new E.Workbook();
    await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
    const hojas = wb.worksheets.map(ws => {
      const a1 = ws.getCell(1, 1), enc = ws.getRow(4), c1 = enc.getCell(1), d1 = ws.getCell(5, 1);
      const titulos = []; enc.eachCell(c => titulos.push(String(c.value)));
      const filas = []; for (let i = 5; i <= ws.rowCount; i++) { const f = ws.getRow(i), v = []; for (let j = 1; j <= titulos.length; j++) v.push(f.getCell(j).value == null ? '' : String(f.getCell(j).value)); filas.push(v); }
      return { nombre: ws.name, oculta: ws.state !== 'visible', titulo: String(a1.value), tituloNegrilla: !!(a1.font && a1.font.bold), tituloTam: a1.font && a1.font.size, fuente: a1.font && a1.font.name,
        titulos, encNegrilla: !!(c1.font && c1.font.bold), encFondo: !!(c1.fill && c1.fill.fgColor && c1.fill.fgColor.argb), encBorde: !!(c1.border && c1.border.top && c1.border.top.style), datoBorde: !!(d1.border && d1.border.left && d1.border.left.style),
        congelada: ws.views && ws.views[0] && ws.views[0].ySplit, filtro: !!ws.autoFilter, lista: ws.getCell(5 + 0, 3).dataValidation ? ws.getCell(5, 3).dataValidation.type : '', filas };
    });
    return hojas;
  }, fs.readFileSync(ruta).toString('base64'));
  const bienFormado = h => h.tituloNegrilla && h.tituloTam >= 14 && h.fuente === 'Arial' && h.encNegrilla && h.encFondo && h.encBorde && h.congelada === 4 && h.filtro;
  await t.page.goto(URL);
  log('la entrada muestra la tarjeta de acceso y NO muestra personas hasta tocar «Probar con personas de ejemplo»',
    await hasta(t.page, () => !document.getElementById('vEntrada').hidden && !!document.querySelector('#ctForm') && document.getElementById('panelEjemplo').hidden && !!document.querySelector('img.logo-empresa'))
    && !(await visible(t.page, '#entradaLista .persona-card')));
  await abrirEjemplos(t.page);
  log('muestra las 60 personas agrupadas en 8 unidades, con un buscador y el aviso de qué es real y qué inventado', await hasta(t.page, () => document.querySelectorAll('#entradaLista .persona-card').length === 60 && document.querySelectorAll('#entradaLista details.grupo-personas').length === 8 && !!document.querySelector('#entradaLista .filtro-personas') && /nombres y cargos son los del organigrama/.test(document.querySelector('#panelEjemplo .ej-nota').textContent) && !!document.querySelector('img.logo-empresa')));
  await t.page.screenshot({ path: path.join(CAPTURAS, '01b-entrada-organigrama.png'), fullPage: true });
  await t.page.fill('#entradaLista .filtro-personas', 'contab');
  log('el buscador deja solo a quien coincide («contab»: Asist. Contable, Profesional Contable y Auxiliar Contable) y abre su grupo', await hasta(t.page, () => [...document.querySelectorAll('#entradaLista .persona-card')].filter(c => !c.hidden).length === 3 && [...document.querySelectorAll('#entradaLista details.grupo-personas')].filter(d => !d.hidden).length === 1));
  await t.page.fill('#entradaLista .filtro-personas', 'angel');
  log('el buscador no distingue tildes («angel» encuentra a Ángel Ortiz)', await hasta(t.page, () => [...document.querySelectorAll('#entradaLista .persona-card')].filter(c => !c.hidden).map(c => c.textContent).join().includes('Ángel Ortiz')));
  await t.page.fill('#entradaLista .filtro-personas', '');
  log('al borrar la búsqueda vuelven las 60', await hasta(t.page, () => [...document.querySelectorAll('#entradaLista .persona-card')].filter(c => !c.hidden).length === 60));
  log('la entrada ya no tiene la franja «Versión pagada»', !(await t.page.$('#vEntrada .pagada')));
  log('entra como Carolina Castillo (Jefe)', await entrar(t.page, 'jefe'));
  log('siembra los datos y llena el tablero', await datosListos(t.page));
  await esp(900); // las cifras cuentan hasta su valor
  const sem = await t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos') || '{}'));
  const COLS = ['equipos', 'hojas', 'tareasEq', 'compras', 'proveedores', 'articulos', 'movimientos', 'solicitudes', 'vehiculos', 'novedades', 'entregas', 'reuniones', 'necesidades', 'avisos', 'informesSemanales'];
  log('sembró 23 equipos (21 en uso o en bodega y 2 de baja), 21 actas, 13 tareas de equipos, 25 compras, 5 proveedores, 27 artículos, 78 movimientos, 43 pedidos, 7 carros, 23 novedades, 84 salidas/llegadas, 15 reuniones, 98 tareas de reuniones, 14 avisos y 7 informes semanales',
    COLS.map(c => Object.keys(sem[c] || {}).length).join(',') === '23,21,13,25,5,27,78,43,7,23,84,15,98,14,7', COLS.map(c => c + ':' + Object.keys(sem[c] || {}).length).join(' '));
  log('el saludo dice Hola, Carolina', (await texto(t.page, '#tInicio')) === 'Hola, Carolina');
  log('Jefe ve 9 cifras de pendientes (ya no autoriza compras)', (await t.page.locator('#sumInicio .sum').count()) === 9);
  log('bodega: 5 agotados o bajos y 6 pedidos por entregar', (await cifra(t.page, 'sumInicio', 0)) === 5 && (await cifra(t.page, 'sumInicio', 1)) === 6);
  log('a la Jefe ya no le sale «compras que te toca autorizar»; sí las sin autorizar = 1', (await cifra(t.page, 'sumInicio', 2)) === 1 && !/te toca autorizar/.test(await texto(t.page, '#sumInicio')) && /sin autorizar/.test(await texto(t.page, '#sumInicio')));
  log('Jefe ve las 5 pestañas y los 4 módulos abiertos', (await t.page.locator('#tabs .tab:not([hidden])').count()) === 5 && (await t.page.locator('#modulosLista .modulo.bloqueado').count()) === 0);
  log('la campana tiene avisos sin leer (1 de la Jefe y 1 para todos)', (await texto(t.page, '#badgeAvisos')) === '2');
  await t.page.screenshot({ path: path.join(CAPTURAS, '01-inicio-jefe.png'), fullPage: true });

  console.log('3. Módulos');
  await tocar(t.page, '.tab[data-vista="equipos"]');
  log('Equipos: la Jefe ve la baja por aprobar (1) y las actas por revisar (3), y NO ve lo operativo del Encargado (Recibidos, agenda) ni botones de operar', await hasta(t.page, () => { const x = document.getElementById('eqContenido').textContent; return /Bajas por aprobar \(1\)/.test(x) && /Actas por revisar \(3\)/.test(x) && !/Recibidos: mantenimiento y backup/.test(x) && !document.querySelector('#eqContenido [data-accion="hecho"], #eqContenido [data-accion="programar"]'); }), await texto(t.page, '#eqContenido'));
  // Lo operativo (Recibidos, actas con problema, agenda) lo hace el Encargado de equipos: ve solo su sede (Bogotá).
  log('cambia al Encargado de equipos', await cambiar(t.page, 'equipos'));
  await tocar(t.page, '.tab[data-vista="equipos"]');
  log('Equipos: el Encargado ve Recibidos (3), el acta con problema (1) y la agenda de su sede (2)', await hasta(t.page, () => { const x = document.getElementById('eqContenido').textContent; return /Recibidos: mantenimiento y backup \(3\)/.test(x) && /Actas con problema \(1\)/.test(x) && /Agenda \(2\)/.test(x); }), await texto(t.page, '#eqContenido'));
  log('vuelve a la Jefe', await cambiar(t.page, 'jefe'));
  await tocar(t.page, '.tab[data-vista="equipos"]');
  await tocar(t.page, '#eqSecciones [data-sec="equipos"]');
  log('Equipos: lista de 21 con seriales DEMO', await hasta(t.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length === 21 && document.getElementById('eqContenido').textContent.includes('DEMO-0001')));
  await t.page.click('#sumEquipos button.sum[data-filtro="recibido"]');
  log('Equipos: tocar "En Recibidos" filtra a 3', await hasta(t.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length === 3 && /3 de 21 equipos/.test(document.getElementById('eqContenido').textContent)));
  await t.page.click('#sumEquipos button.sum[data-filtro="recibido"]');
  log('Equipos: tocarla otra vez quita el filtro', await hasta(t.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length === 21));
  await t.page.fill('#qEq', 'thinkpad');
  log('Equipos: la búsqueda encuentra ThinkPad', await hasta(t.page, () => { const n = document.querySelectorAll('#eqContenido .card.eq-card').length; return n >= 1 && n < 21; }));
  await t.page.fill('#qEq', '');
  // Filtros y vistas de Equipos (Fase 3 + Fase 2 desplegables)
  const eqDatos = () => t.page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).equipos));
  const nPort = (await eqDatos()).filter(e => e.tipo === 'Portátil' && e.estado !== 'baja').length;
  log('Equipos: el filtro de tipo es un desplegable con etiqueta «Tipo», opción «Todos los tipos» y las cuentas suman 21', await hasta(t.page, () => { const s = document.querySelector('#eqContenido select[data-tipoeq-sel]'); const b = s && document.getElementById(s.id + '-combo'); const lbl = s && s.closest('.desp-sel')?.querySelector('label'); const ops = s ? [...s.options] : []; const n = o => Number((/\((\d+)\)/.exec(o.textContent) || [])[1] || 0); return !!s && !!b && lbl?.textContent.trim() === 'Tipo' && /Todos los tipos/.test(b.textContent) && ops.length >= 5 && /^Todos los tipos/.test(ops[0].textContent) && n(ops[0]) === 21 && ops.slice(1).reduce((acc, x) => acc + n(x), 0) === 21; }));
  await elegirFiltro(t.page, '#eqContenido', '.chip[data-id="Portátil"]');
  log('Equipos: escoger «Portátil» deja solo los portátiles, actualiza el desplegable a «Portátil», dice «Filtro: Portátil» y cuenta bien', await hasta(t.page, n => { const s = document.querySelector('#eqContenido select[data-tipoeq-sel]'); const b = s && document.getElementById(s.id + '-combo'); return document.querySelectorAll('#eqContenido .card.eq-card').length === n && new RegExp(`${n} de 21 equipos`).test(document.getElementById('eqContenido').textContent) && /Filtro: Portátil/.test(document.getElementById('eqContenido').textContent) && s?.value === 'Portátil' && /Portátil/.test(b?.textContent || ''); }, nPort));
  await t.page.click('#sumEquipos button.sum[data-filtro="bodega"]');
  log('Equipos: el filtro del tablero y el del tipo se suman («Filtro: En bodega · Portátil»)', await hasta(t.page, () => /Filtro: En bodega · Portátil/.test(document.getElementById('eqContenido').textContent) && [...document.querySelectorAll('#eqContenido .card.eq-card')].every(c => /Portátil/.test(c.textContent))));
  await t.page.click('#eqContenido [data-accion="quitarfiltro"]:not([data-modo])');
  log('Equipos: «Quitar» deja otra vez los 21 y la línea del filtro desaparece', await hasta(t.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length === 21 && !/Filtro:/.test(document.getElementById('eqContenido').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '15-equipos-chips.png') });
  await elegirFiltro(t.page, '#eqContenido', '.chip[data-id="Impresora"]'); await t.page.fill('#qEq', 'thinkpad');
  log('Equipos: sin resultados dice «No hay equipos con ese filtro» y ofrece «Quitar filtro»', await hasta(t.page, () => /No hay equipos con ese filtro/.test(document.getElementById('eqContenido').textContent) && !!document.querySelector('#eqContenido [data-accion="quitarfiltro"][data-modo="todo"]')));
  await t.page.click('#eqContenido [data-accion="quitarfiltro"][data-modo="todo"]');
  log('Equipos: «Quitar filtro» limpia el tipo y la búsqueda', await hasta(t.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length === 21 && document.getElementById('qEq').value === ''));
  await tocar(t.page, '#eqSecciones [data-sec="actas"]'); await t.page.waitForSelector('#qAc');
  await t.page.fill('#qAc', 'demo-0004');
  log('Actas: el buscador encuentra el acta por un serial', await hasta(t.page, () => { const c = [...document.querySelectorAll('#eqContenido .card.tarea')]; return c.length === 1 && /Liliana Torres/.test(c[0].textContent); }));
  await t.page.fill('#qAc', 'zzzz');
  log('Actas: sin resultados dice qué pasó y ofrece quitar la búsqueda', await hasta(t.page, () => /No hay actas con esa búsqueda/.test(document.getElementById('eqContenido').textContent)));
  await t.page.click('#eqContenido [data-accion="quitarfiltro"][data-modo="actas"]');
  log('Actas: «Quitar búsqueda» vuelve a mostrar todas', await hasta(t.page, () => document.getElementById('qAc').value === '' && document.querySelectorAll('#eqContenido .card.tarea').length >= 4));
  await tocar(t.page, '#eqSecciones [data-sec="personas"]'); await t.page.waitForSelector('#qPe');
  await t.page.fill('#qPe', 'liliana');
  log('Personas: el buscador encuentra a la persona por su nombre', await hasta(t.page, () => { const c = [...document.querySelectorAll('#eqContenido [data-accion="persona"]')]; return c.length === 1 && /Liliana Torres/.test(c[0].textContent); }));
  await t.page.fill('#qPe', 'DEMO-0005');
  log('Personas: también por el serial del equipo que tiene', await hasta(t.page, () => { const c = [...document.querySelectorAll('#eqContenido [data-accion="persona"]')]; return c.length === 1 && /Camilo Suárez/.test(c[0].textContent); }));
  await t.page.fill('#qPe', 'zzzz');
  log('Personas: sin resultados ofrece quitar la búsqueda', await hasta(t.page, () => /No hay nadie con esa búsqueda/.test(document.getElementById('eqContenido').textContent)));
  await t.page.click('#eqContenido [data-accion="quitarfiltro"][data-modo="personas"]');
  log('Personas: «Quitar búsqueda» vuelve a mostrar a todos', await hasta(t.page, () => document.getElementById('qPe').value === '' && document.querySelectorAll('#eqContenido [data-accion="persona"]').length >= 4));
  await tocar(t.page, '#eqSecciones [data-sec="agenda"]');
  const diasAlDomingo = (7 - new Date().getDay()) % 7;
  const gruposAgenda = () => t.page.evaluate(() => [...document.querySelectorAll('#eqContenido .section-label')].map(l => [l.textContent, l.nextElementSibling && l.nextElementSibling.classList.contains('list') ? l.nextElementSibling.textContent : '']));
  log('Agenda: las pendientes salen en «Atrasadas», «Esta semana» y «Después», y la atrasada va en el primer grupo', await hasta(t.page, () => { const g = [...document.querySelectorAll('#eqContenido .section-label')].map(l => l.textContent); return /^Atrasadas \(1\)/.test(g[0]) && /^Esta semana/.test(g[1]) && /^Después/.test(g[2]) && /La batería dura poco/.test(l0()); function l0() { return document.querySelector('#eqContenido .section-label').nextElementSibling.textContent; } }));
  const gs = await gruposAgenda();
  log(`Agenda: la tarea de dentro de 2 días queda en «${diasAlDomingo >= 2 ? 'Esta semana' : 'Después'}» (hoy faltan ${diasAlDomingo} días para el domingo)`, gs.some(([r, x]) => r.startsWith(diasAlDomingo >= 2 ? 'Esta semana' : 'Después') && /Copiar las fotos/.test(x)));
  log('Agenda: las hechas están plegadas («Ver hechas (9)») y no se ven', await hasta(t.page, () => /Ver hechas \(9\)/.test(document.getElementById('eqContenido').textContent) && !/Limpiar el cabezal/.test(document.getElementById('eqContenido').textContent)));
  await t.page.click('#eqContenido [data-accion="verhechas"]');
  log('Agenda: «Ver hechas» las muestra y el botón pasa a «Ocultar hechas»', await hasta(t.page, () => /Limpiar el cabezal/.test(document.getElementById('eqContenido').textContent) && /Ocultar hechas/.test(document.getElementById('eqContenido').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '15b-agenda-grupos.png'), fullPage: true });
  await t.page.click('#eqContenido [data-accion="verhechas"]');
  await tocar(t.page, '#eqSecciones [data-sec="equipos"]');
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('Inventario: la Jefe empieza en el Panorama (todo el inventario en una pantalla) y no en la lista de tareas', await hasta(t.page, () => document.querySelector('#invSecciones [data-sec="panorama"]').getAttribute('aria-pressed') === 'true' && /Lo urgente/.test(document.getElementById('invContenido').textContent)));
  log('el Panorama dice lo urgente: agotados, compras que esperan a la Coordinadora y al Gerente general, sin autorización, pedidos viejos', await t.page.evaluate(() => { const x = document.getElementById('invContenido').textContent; return /artículos agotados/.test(x) && /compras esperan al Coordinador de compras/.test(x) && /compra hecha sin autorización/.test(x) && /compra espera al Gerente general/.test(x) && /pedido de material espera hace más de 2 días/.test(x) && /Valor de lo que hay en bodega/.test(x) && /Gastado este mes/.test(x) && /Persona que pidió/.test(x) && /Proyecto/.test(x); }), await texto(t.page, '#invContenido'));
  await t.page.screenshot({ path: path.join(CAPTURAS, '09-panorama-jefe.png'), fullPage: true });
  await t.page.click('#invContenido [data-accion="ir"][data-sec="existencias"]');
  log('tocar «artículos agotados» lleva a Existencias ya filtradas', await hasta(t.page, () => document.querySelector('#invSecciones [data-sec="existencias"]').getAttribute('aria-pressed') === 'true' && document.querySelectorAll('#invContenido .art').length === 2));
  await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  log('Inventario: la Jefe ve 18 tareas agrupadas por a quién le tocan (la Coordinadora, Compras, Bodega y el Gerente general)', await hasta(t.page, () => { const x = document.getElementById('invContenido').textContent; return document.querySelectorAll('#invContenido .tarea').length === 18 && !/Te toca a ti/.test(x) && /Le toca a Mauricio G\. \(4\)/.test(x) && /Le toca a Bodega/.test(x) && /Le toca a Fredy T\./.test(x) && /Le toca a Gerente/.test(x); }), await texto(t.page, '#invContenido'));
  log('la Jefe ve las tareas en solo lectura (ya NO compra, recibe, entrega, autoriza ni marca revisadas)', await t.page.evaluate(() => ['comprar', 'recibir', 'entregar', 'autorizar', 'rechazar', 'revisada'].every(a => !document.querySelector(`#invContenido [data-accion="${a}"]`)) && /La pidió el Coordinador|Le toca a Mauricio/.test(document.getElementById('invContenido').textContent)));
  log('Inventario: sale la tarea de autorizar las botas (agotadas) y no la de pedirlas', /Autorizar compra: Botas de seguridad talla 40/.test(await texto(t.page, '#invContenido')) && !/Pedir compra: Botas de seguridad talla 40/.test(await texto(t.page, '#invContenido')));
  await esp(900);
  log('Inventario: tablero con 2 agotados y 3 bajos', (await cifra(t.page, 'sumInventario', 0)) === 2 && (await cifra(t.page, 'sumInventario', 1)) === 3);
  await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  log('Existencias: 27 artículos, primero los agotados', await hasta(t.page, () => document.querySelectorAll('#invContenido .card.art').length === 27 && /Agotado/.test(document.querySelector('#invContenido .card.art').textContent)));
  await t.page.click('#sumInventario button.sum[data-filtro="agotado"]');
  log('Existencias: tocar "Agotados" deja 2', (await t.page.locator('#invContenido .card.art').count()) === 2);
  await t.page.click('#sumInventario button.sum[data-filtro="agotado"]');
  await t.page.fill('#qInventario', 'botas');
  log('Existencias: la búsqueda encuentra las 3 botas (se repinta 300 ms después de escribir)', await hasta(t.page, () => document.querySelectorAll('#invContenido .card.art').length === 3));
  await t.page.fill('#qInventario', '');
  // Código del artículo, clase ABC, tabla en pantalla ancha y «Te toca contar hoy» (Fase 13), con los datos de ejemplo todavía sin tocar
  log('Existencias: las tarjetas dicen el código de los artículos que lo tienen («Cód. BOT040»)', await hasta(t.page, () => { const c = [...document.querySelectorAll('#invContenido .card.art')].find(x => /Botas de seguridad talla 40/.test(x.textContent)); return !!c && /Cód\. BOT040/.test(c.textContent); }));
  log('en la pantalla angosta también sale el botón Tabla/Tarjetas, y sigue «Escanear código»', await hasta(t.page, () => !!document.querySelector('#invContenido .vista-toggle') && !!document.querySelector('#invContenido [data-accion="escanear"]')));
  await t.page.fill('#qInventario', 'bot042');
  log('buscar por código: «bot042» encuentra solo las botas talla 42', await hasta(t.page, () => { const c = document.querySelectorAll('#invContenido .card.art'); return c.length === 1 && /talla 42/.test(c[0].textContent); }));
  await t.page.fill('#qInventario', '7700000000013');
  log('y un código de barras largo encuentra las resmas de papel', await hasta(t.page, () => { const c = document.querySelectorAll('#invContenido .card.art'); return c.length === 1 && /Resmas/.test(c[0].textContent); }));
  await t.page.fill('#qInventario', '');
  // El conteo lo hace Bodega (Andrés Beltrán); la Jefe solo lo ve
  log('cambia a Andrés Beltrán (Bodega) para ver «Te toca contar hoy»', await cambiar(t.page, 'asistente'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="conteo"]');
  log('Conteo: «Te toca contar hoy (8)»: primero la clase A (tóner, botas 42, botas 40 y mouse; lo más viejo primero), luego la B (cable HDMI y chalecos), papel higiénico en Guamal y botas en Bogotá', await hasta(t.page, () => {
    const c = document.querySelector('#invContenido .cuadro-hoy'); if (!c || !/Te toca contar hoy \(8\)/.test(c.textContent)) return false;
    const f = [...c.querySelectorAll('.hoy-lista li')].map(li => [li.querySelector('.abc').textContent, li.querySelector('.hoy-n').childNodes[0].textContent]);
    return f.length === 8 && f.map(x => x.join()).join('|') === 'A,Tóner para impresora|A,Botas de seguridad talla 42|A,Botas de seguridad talla 40|A,Mouse inalámbrico|B,Cable HDMI de 2 m|B,Chalecos reflectivos|A,Papel higiénico|A,Botas de seguridad talla 40' && /nunca contado/.test(c.textContent) && /contado hace 45 días/.test(c.textContent) && /contado hace 200 días/.test(c.textContent); }), await texto(t.page, '#invContenido'));
  log('la tarjeta trae un botón por bodega con cuántos le tocan («Contar en Riohacha (6)», «Contar en Guamal (1)» y «Contar en Bogotá (1)»)', await hasta(t.page, () => { const b = [...document.querySelectorAll('#invContenido .cuadro-hoy [data-accion="contarhoy"]')]; return b.length === 3 && /Contar en Riohacha \(6\)/.test(b[0].textContent) && /Contar en Guamal \(1\)/.test(b[1].textContent) && /Contar en Bogotá \(1\)/.test(b[2].textContent); }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '28-te-toca-contar.png'), fullPage: true });
  log('vuelve a Carolina Castillo (Jefe)', await cambiar(t.page, 'jefe'));
  await tocar(t.page, '.tab[data-vista="inventario"]');
  // Tabla de existencias en pantalla ancha (1280 px)
  await t.page.setViewportSize({ width: 1280, height: 860 });
  await t.page.click('#navLateral [data-mod="inventario"][data-sec="existencias"]');
  log('a 1280 px sale el botón Tabla/Tarjetas, empieza en Tarjetas y no hay tabla', await hasta(t.page, () => !!document.querySelector('#invContenido .vista-toggle') && document.querySelector('#invContenido [data-accion="vista"][data-id="tarjetas"]').getAttribute('aria-pressed') === 'true' && !document.querySelector('#invContenido .tabla-inv')));
  await t.page.click('#invContenido [data-accion="vista"][data-id="tabla"]');
  log('al escoger «Tabla» sale la tabla con los 27 artículos, con código, bodega, mínimo, máximo, valor, clase ABC y estado', await hasta(t.page, () => { const th = [...document.querySelectorAll('#invContenido .tabla-inv thead th')].map(x => x.textContent.trim().replace(/[▲▼]/g, '').trim()); return document.querySelectorAll('#invContenido .tabla-inv tbody tr').length === 27 && ['Código', 'Artículo', 'Categoría', 'Bodega', 'Ubicación', 'Hay', 'Mín.', 'Máx.', 'Valor en bodega', 'ABC', 'Estado'].every((x, i) => th[i] === x); }));
  log('la tabla ensancha la ventana (más de 900 px de ancho) y el encabezado queda fijo al bajar (sticky)', await t.page.evaluate(() => document.querySelector('#invContenido .tabla-inv-wrap').getBoundingClientRect().width > 900 && getComputedStyle(document.querySelector('#invContenido .tabla-inv thead th')).position === 'sticky'));
  log('la elección se recuerda en este navegador (inv.vista = tabla)', await t.page.evaluate(() => localStorage.getItem('inv.vista') === 'tabla'));
  log('la clase ABC: 7 A, 6 B y 14 C, y las A son las botas 42, el tóner, las botas 40 (de Riohacha y de Bogotá), el mouse, las resmas y el papel higiénico (lo que más valor sacó en 90 días)', await hasta(t.page, () => { const f = [...document.querySelectorAll('#invContenido .tabla-inv tbody tr')], por = k => f.filter(r => r.querySelector('.abc') && r.querySelector('.abc').textContent === k); return por('A').length === 7 && por('B').length === 6 && por('C').length === 14 && por('A').every(r => /Botas de seguridad talla 4[02]|Tóner para impresora|Mouse inalámbrico|Resmas de papel|Papel higiénico/.test(r.textContent)); }));
  const colTabla = (k, num) => t.page.evaluate(([i, n]) => [...document.querySelectorAll('#invContenido .tabla-inv tbody tr')].map(r => { const x = r.children[i].textContent.trim(); return n ? Number(x.replace(/\D/g, '')) : x; }), [k, num]);
  await t.page.click('#invContenido .th-orden[data-id="cantidad"]');
  const asc = await colTabla(5, true);
  log('ordenar por «Hay»: de menor a mayor (el encabezado lo dice con aria-sort y una flecha)', asc.length === 27 && asc.every((v, i) => i === 0 || asc[i - 1] <= v) && await t.page.evaluate(() => document.querySelector('#invContenido .tabla-inv th[aria-sort="ascending"]') !== null && /▲/.test(document.querySelector('#invContenido .tabla-inv th[aria-sort="ascending"]').textContent)), JSON.stringify(asc));
  await t.page.click('#invContenido .th-orden[data-id="cantidad"]');
  const desc = await colTabla(5, true);
  log('tocar otra vez el mismo encabezado lo ordena de mayor a menor', desc.every((v, i) => i === 0 || desc[i - 1] >= v) && desc[0] === Math.max(...asc), JSON.stringify(desc));
  await t.page.click('#invContenido .th-orden[data-id="valor"]'); await t.page.click('#invContenido .th-orden[data-id="valor"]');
  const vals = await colTabla(8, true);
  log('ordenar por «Valor en bodega» de mayor a menor', vals.every((v, i) => i === 0 || vals[i - 1] >= v), JSON.stringify(vals));
  await t.page.click('#invContenido .th-orden[data-id="nombre"]');
  const nom = await colTabla(1, false);
  log('ordenar por «Artículo»: de la A a la Z', nom.every((v, i) => i === 0 || nom[i - 1].localeCompare(v, 'es', { numeric: true }) <= 0), JSON.stringify(nom));
  log('el pie de la tabla suma el valor de lo que se ve (hay × precio de cada artículo, recalculado aparte)', await hasta(t.page, () => { const d = window.App.S.datos.articulos, total = d.reduce((s, a) => s + (Number(a.cantidad) || 0) * (Number(a.costo) || 0), 0); return document.querySelector('#invContenido .tabla-inv tfoot .num').textContent.trim() === window.App.cop(total) && /Total de 27 artículos/.test(document.querySelector('#invContenido .tabla-inv tfoot').textContent); }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '29-existencias-tabla-1280.png'), fullPage: true });
  await t.page.fill('#qInventario', 'botas');
  log('en la tabla también funciona el buscador (escribir «botas» deja 3 filas)', await hasta(t.page, () => document.querySelectorAll('#invContenido .tabla-inv tbody tr').length === 3));
  await t.page.fill('#qInventario', '');
  await t.page.click('#invContenido .tabla-inv tbody tr:first-child .fila-nombre'); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('tocar un artículo de la tabla abre su hoja, con el código, la clase ABC y el último conteo', await hasta(t.page, () => { const x = document.getElementById('acCampos').textContent; return /Clase ABC/.test(x) && /Último conteo/.test(x); }), await texto(t.page, '#acCampos'));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAccion').hidden);
  await t.page.setViewportSize({ width: 412, height: 860 });
  log('al achicar la ventana a 412 px la tabla sigue (se mueve de lado con el dedo) y el botón Tabla/Tarjetas también', await hasta(t.page, () => !!document.querySelector('#invContenido .tabla-inv-wrap .tabla-inv') && !!document.querySelector('#invContenido .vista-toggle') && document.documentElement.scrollWidth <= window.innerWidth + 1));
  await t.page.evaluate(() => localStorage.removeItem('inv.vista'));
  for (const [sec, re] of [['movimientos', /Registró/], ['solicitudes', /En espera/], ['compras', /En curso/], ['conteo', /conteo/i], ['resumen', /Cómo van las compras[\s\S]*Valor de lo que hay en bodega/]]) {
    await tocar(t.page, `#invSecciones [data-sec="${sec}"]`);
    log(`Inventario: la parte «${sec}» funciona`, await hasta(t.page, r => new RegExp(r).test(document.getElementById('invContenido').textContent), re.source), (await texto(t.page, '#invContenido')).slice(0, 200));
  }
  log('la Jefe puede descargar el Excel del resumen', !!(await t.page.$('#invContenido [data-accion="excel"]')));
  const [descarga] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#invContenido [data-accion="excel"]')]);
  if (descarga) { const ruta = path.join(CAPTURAS, 'excel-inventario.xlsx'); await descarga.saveAs(ruta); const hs = await excelInfo(ruta); log('el Excel del inventario trae título, columnas en negrilla con cuadros y la primera fila fija (7 hojas)', hs.length === 7 && hs.every(bienFormado) && hs.every(h => h.filas.length >= 1), JSON.stringify(hs.map(h => [h.nombre, bienFormado(h)]))); log('los valores de plata salen en pesos y no como texto', await t.page.evaluate(async b64 => { const E = await window.Excel.cargar(), wb = new E.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); const ws = wb.getWorksheet('Bodega'); let ok = false; ws.getRow(4).eachCell((c, j) => { if (/Precio/.test(String(c.value))) { const x = ws.getRow(5).getCell(j); ok = typeof x.value === 'number' && /\$/.test(x.numFmt || ''); } }); return ok; }, fs.readFileSync(ruta).toString('base64'))); }
  log('el Excel se descarga con 7 hojas', !!descarga && /^Inventario .*\.xlsx$/.test(descarga.suggestedFilename()), descarga ? descarga.suggestedFilename() : 'sin descarga');

  // --- Proveedores (Fase 12): lista, ficha con precios, NIT con su dígito, agregar, editar y borrar ---
  console.log('2a. Proveedores (Jefe)');
  if (descarga) {
    const hsP = (await excelInfo(path.join(CAPTURAS, 'excel-inventario.xlsx'))).find(h => h.nombre === 'Proveedores');
    log('el Excel del inventario trae la hoja «Proveedores» con el mismo formato, una fila por proveedor, su NIT y lo pagado este año en pesos',
      !!hsP && bienFormado(hsP) && hsP.filas.length === 5 && hsP.titulos.join() === 'Proveedor,NIT,Contacto,Teléfono,Correo,Compras hechas,Pagado este año,Última compra,Nota' && hsP.filas.some(f => f[0] === 'Ferretería El Faro' && f[1] === '900000001-2'), hsP && JSON.stringify(hsP.titulos));
  }
  const datosPv = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')));
  /** Lo que debe decir cada proveedor, calculado aparte desde los datos guardados: compras hechas (con su id) y lo pagado en el año de hoy. */
  const esperadoPv = d => Object.entries(d.proveedores).map(([id, p]) => {
    const cs = Object.values(d.compras).filter(c => ['comprado', 'recibido', 'sin-autorizar'].includes(c.estado) && c.proveedorId === id);
    return { id, nombre: p.nombre, nit: p.nit, n: cs.length, anio: cs.filter(c => String(c.fechaCompra).slice(0, 4) === String(new Date().getFullYear())).reduce((s, c) => s + c.valorReal, 0) };
  }).sort((a, b) => b.anio - a.anio || a.nombre.localeCompare(b.nombre, 'es'));
  const tarjetasPv = () => t.page.evaluate(() => [...document.querySelectorAll('#invContenido .card.tarea')].map(c => ({ nombre: c.querySelector('.card-title').textContent, chip: (c.querySelector('.serial-chip') || {}).textContent || '', texto: c.textContent })));
  const dPv0 = await datosPv(), espPv0 = esperadoPv(dPv0);
  await tocar(t.page, '#invSecciones [data-sec="proveedores"]');
  log('la Jefe ve la parte «Proveedores» con los 5 de ejemplo, el que más se compró este año primero', await hasta(t.page, n => document.querySelectorAll('#invContenido .card.tarea').length === n, 5) && (await tarjetasPv()).map(c => c.nombre).join('|') === espPv0.map(x => x.nombre).join('|'), (await tarjetasPv()).map(c => c.nombre).join('|'));
  log('cada tarjeta dice cuántas compras tiene y cuánto se le pagó este año (cuentas hechas aparte, desde las compras)', await t.page.evaluate(esp => {
    const cop = window.App.cop, cards = [...document.querySelectorAll('#invContenido .card.tarea')];
    return esp.every(x => { const c = cards.find(k => k.querySelector('.card-title').textContent === x.nombre); return !!c && c.textContent.includes(x.n === 1 ? '1 compra' : x.n + ' compras') && c.textContent.includes(x.anio ? cop(x.anio) + ' este año' : 'nada este año'); });
  }, espPv0));
  log('el NIT sale en su chip; el proveedor sin NIT no lo trae', await (async () => { const c = await tarjetasPv(); return c.find(x => x.nombre === 'Ferretería El Faro').chip === '900000001-2' && c.find(x => x.nombre === 'Distribuidora Agua Clara').chip === ''; })());
  log('la Jefe no ve «Agregar proveedor» ni ninguna acción llena arriba (lo hace Compras)', await t.page.evaluate(() => !document.querySelector('#invContenido [data-accion="nuevoprov"]') && document.querySelectorAll('#invContenido .acciones-inv .btn.primary').length === 0));
  await t.page.screenshot({ path: path.join(CAPTURAS, '30-proveedores.png'), fullPage: true });
  await t.page.fill('#qInventario', 'faro');
  log('el buscador deja solo «Ferretería El Faro»', await hasta(t.page, () => document.querySelectorAll('#invContenido .card.tarea').length === 1 && /Faro/.test(document.querySelector('#invContenido .card-title').textContent)));
  await t.page.fill('#qInventario', 'zzzz');
  log('si nada coincide, dice qué pasó y deja un botón para quitar la búsqueda', await hasta(t.page, () => /Ningún proveedor con ese nombre/.test(document.getElementById('invContenido').textContent) && !!document.querySelector('#invContenido [data-accion="quitarq"]')));
  await t.page.click('#invContenido [data-accion="quitarq"]');
  log('«Quitar la búsqueda» vuelve a mostrar los 5', await hasta(t.page, () => document.getElementById('qInventario').value === '' && document.querySelectorAll('#invContenido .card.tarea').length === 5));

  // Ficha de Ferretería El Faro: precios (con lo que subieron) y compras hechas.
  await t.page.click('#invContenido .card.tarea[data-id="pv-elfaro"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  const espFaro = espPv0.find(x => x.id === 'pv-elfaro');
  log('la ficha de El Faro dice su NIT, cuántas compras tiene y cuánto se le pagó este año', await t.page.evaluate(x => { const tx = document.getElementById('acCampos').textContent; return document.getElementById('acT').textContent === 'Ferretería El Faro' && tx.includes('900000001-2') && tx.includes(window.App.cop(x.anio)) && new RegExp('Compras hechas\\s*' + x.n + '\\b').test(tx) && /Marta Ejemplo/.test(tx) && /ventas\.elfaro@example\.com/.test(tx); }, espFaro), await texto(t.page, '#acCampos'));
  log('«Último precio por artículo»: los chalecos subieron de 33.000 a 36.500 (11 %) y los cables HDMI de 26.000 a 30.400 (17 %), y lo dice', await t.page.evaluate(() => {
    const cop = window.App.cop, filas = [...document.querySelectorAll('#acCampos .lineas-tabla tbody tr')].map(r => r.textContent);
    const ch = filas.find(f => /Chalecos reflectivos/.test(f)), hd = filas.find(f => /Cables HDMI/.test(f));
    return !!ch && ch.includes(cop(36500)) && /Subió 11 %/.test(ch) && ch.includes('antes ' + cop(33000)) && !!hd && hd.includes(cop(30400)) && /Subió 17 %/.test(hd) && hd.includes('antes ' + cop(26000));
  }), await texto(t.page, '#acCampos .lineas-tabla'));
  log('la ficha lista las compras hechas con su valor y quién la pidió', await hasta(t.page, () => { const li = [...document.querySelectorAll('#acCampos ol.linea li')].map(l => l.textContent); return li.length >= 4 && li.some(l => /Chalecos reflectivos/.test(l) && /pidió Andrés Beltrán/.test(l)); }));
  log('la Jefe ve los datos del proveedor sin botones «Editar» ni «Borrar» (los edita Compras)', await t.page.evaluate(() => !document.querySelector('#acCampos [data-accion="editprov"]') && !document.querySelector('#acCampos [data-accion="borrarprov"]')));
  await t.page.screenshot({ path: path.join(CAPTURAS, '31-proveedor-ficha.png') });
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAccion').hidden);
  await t.page.click('#invContenido .card.tarea[data-id="pv-papcentral"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('en Papelería Central cada artículo se compró una sola vez: lo dice y no inventa una subida', await t.page.evaluate(() => { const cop = window.App.cop, f = [...document.querySelectorAll('#acCampos .lineas-tabla tbody tr')].map(r => r.textContent), rs = f.find(x => /Resmas de papel carta/.test(x)), us = f.find(x => /Memorias USB/.test(x)); return !!rs && rs.includes(cop(27000)) && /Una sola compra/.test(rs) && !!us && us.includes(cop(30500)) && /Una sola compra/.test(us); }), await texto(t.page, '#acCampos .lineas-tabla'));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAccion').hidden);

  // Editar y agregar: ahora lo hace Compras (Fredy Torres).
  log('cambia a Fredy Torres (Compras) para editar y agregar proveedores', await cambiar(t.page, 'compras'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="proveedores"]');
  log('Compras: arriba hay una sola acción llena: «Agregar proveedor»', await hasta(t.page, () => { const b = [...document.querySelectorAll('#invContenido .acciones-inv .btn.primary')]; return b.length === 1 && /Agregar proveedor/.test(b[0].textContent); }));
  await t.page.click('#invContenido .card.tarea[data-id="pv-eqcaribe"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.click('#acCampos [data-accion="editprov"]');
  log('«Editar» abre el formulario con los datos de ese proveedor', await hasta(t.page, () => document.getElementById('acT').textContent === 'Editar proveedor' && document.getElementById('pvNombre').value === 'Equipos del Caribe Ejemplo' && document.getElementById('pvNit').value === '900000009-0'));
  await t.page.fill('#pvNota', 'Entregan en Riohacha en 3 días'); await t.page.fill('#pvContacto', 'Sandra Ejemplo'); await t.page.click('#acPrimario');
  log('al guardar la edición, el proveedor queda con la nota y el contacto nuevos y lo demás igual', await hasta(t.page, () => { const p = JSON.parse(localStorage.getItem('__fb_datos')).proveedores['pv-eqcaribe']; return p.nota === 'Entregan en Riohacha en 3 días' && p.contacto === 'Sandra Ejemplo' && p.nit === '900000009-0' && p.por === 'Fredy Torres'; }));

  // Agregar: el NIT se revisa con su dígito de verificación; las cuentas de cada caso están a la vista en el texto de cada prueba.
  await t.page.click('#invContenido [data-accion="nuevoprov"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  const errPv = async () => { await t.page.click('#acPrimario'); await hasta(t.page, () => !document.getElementById('acErr').hidden); return texto(t.page, '#acErr'); };
  log('sin nombre no deja guardar y lo dice', /Escribe el nombre del proveedor/.test(await errPv()));
  await t.page.fill('#pvNombre', 'ferreteria EL FARO');
  log('un nombre que ya existe (aunque cambie una mayúscula o una tilde) no se repite: dice cuál es', /Ya hay un proveedor llamado «Ferretería El Faro»/.test(await errPv()));
  await t.page.fill('#pvNombre', 'Almacén La Ceiba');
  for (const [nit, re, que] of [
    ['900000002-9', /termina en -1, no en -9/, '900000002 da 1 (el resto de la suma entre 11 es 1, y entonces el dígito es ese mismo)'],
    ['900000011-0', /termina en -6, no en -0/, '900000011 da 6 (379 entre 11 deja 5, y 11 - 5 = 6)'],
    ['900000009-5', /termina en -0, no en -5/, '900000009 da 0 (396 entre 11 deja 0, y el dígito es ese mismo)'],
    ['900000001-7', /termina en -2, no en -7/, '900000001 da 2 (372 entre 11 deja 9, y 11 - 9 = 2)'],
    ['900000004', /Falta el dígito de verificación[\s\S]*900000004-4/, 'un NIT sin dígito: dice cuál le toca'],
    ['9000000045', /Falta el dígito de verificación[\s\S]*9000000045-/, 'un NIT pegado cuyo último número no es el dígito de verificación: pide el dígito'],
    ['abc', /El NIT va con su dígito de verificación/, 'letras']]) {
    await t.page.fill('#pvNit', nit);
    log(`NIT ${nit}: ${que}`, re.test(await errPv()), await texto(t.page, '#acErr'));
  }
  await t.page.fill('#pvNit', '9000000044'); await t.page.dispatchEvent('#pvNit', 'change');
  log('un NIT pegado con su dígito de verificación correcto (9000000044) se arregla solo: 900000004-4', await t.page.evaluate(() => document.getElementById('pvNit').value === '900000004-4'));
  await t.page.fill('#pvNit', '900.000.001-2');
  log('un NIT bueno (con puntos) que ya tiene otro proveedor dice de quién es: así se sabe que el dígito se aceptó', /Ese NIT ya lo tiene «Ferretería El Faro»/.test(await errPv()), await texto(t.page, '#acErr'));
  await t.page.fill('#pvNit', '900000002-1'); await t.page.fill('#pvTel', 'abc');
  log('un teléfono con letras no pasa', /El teléfono lleva solo números/.test(await errPv()));
  await t.page.fill('#pvTel', '300 111 2233'); await t.page.fill('#pvCorreo', 'sin-arroba');
  log('un correo sin arroba no pasa', /Ese correo no está bien escrito/.test(await errPv()));
  await t.page.fill('#pvCorreo', 'contacto.laceiba@example.com'); await t.page.fill('#pvContacto', 'Elena Ejemplo'); await t.page.click('#acPrimario');
  log('con todo bien se agrega: queda a nombre de Compras (Fredy Torres), con su NIT y la fecha de hoy', await hasta(t.page, () => { const ps = Object.values(JSON.parse(localStorage.getItem('__fb_datos')).proveedores); const p = ps.find(x => x.nombre === 'Almacén La Ceiba'); return !!p && p.nit === '900000002-1' && p.telefono === '300 111 2233' && p.correo === 'contacto.laceiba@example.com' && p.por === 'Fredy Torres' && p.porRol === 'compras' && /^\d{4}-\d{2}-\d{2}$/.test(p.en); }));
  await t.page.click('#invContenido [data-accion="nuevoprov"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.fill('#pvNombre', 'Distribuciones del Cabo'); await t.page.fill('#pvNit', '900.000.002-1');
  log('el mismo NIT en otro proveedor no se acepta (el de La Ceiba)', /Ese NIT ya lo tiene «Almacén La Ceiba»/.test(await errPv()));
  await t.page.fill('#pvNit', '900.000.004-4'); await t.page.click('#acPrimario');
  log('un NIT con puntos se guarda limpio (900000004-4)', await hasta(t.page, () => { const p = Object.values(JSON.parse(localStorage.getItem('__fb_datos')).proveedores).find(x => x.nombre === 'Distribuciones del Cabo'); return !!p && p.nit === '900000004-4'; }));
  log('la lista ahora tiene 7 y el nuevo sale «Todavía sin compras»', await hasta(t.page, () => { const cs = [...document.querySelectorAll('#invContenido .card.tarea')]; return cs.length === 7 && cs.some(c => /Distribuciones del Cabo/.test(c.textContent) && /Todavía sin compras/.test(c.textContent)); }));

  // Borrar proveedores: ya no lo hace nadie en la app (solo la Jefe de prueba al reiniciar la demo). Compras no lo ve.
  const idCabo = await t.page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fb_datos')).proveedores).find(([, p]) => p.nombre === 'Distribuciones del Cabo')[0]);
  await t.page.click(`#invContenido .card.tarea[data-id="${idCabo}"]`); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('Compras NO ve «Borrar» en un proveedor sin compras (sí «Editar»)', await t.page.evaluate(() => !document.querySelector('#acCampos [data-accion="borrarprov"]') && !!document.querySelector('#acCampos [data-accion="editprov"]')));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAccion').hidden);
  await tocar(t.page, '#invSecciones [data-sec="resumen"]');

  // --- Existencias como base de datos: bajar, cambiar en Excel, subir con vista previa y guardar (Bodega) ---
  console.log('2b. Base de datos de Existencias en Excel (Bodega)');
  log('cambia a Andrés Beltrán (Bodega)', await cambiar(t.page, 'asistente'));
  await tocar(t.page, '.tab[data-vista="inventario"]');
  const xlsxEx = (filas, ruta) => t.page.evaluate(async f => { const X = await window.Inventario.cargarXlsx(), l = X.utils.book_new(); X.utils.book_append_sheet(l, X.utils.json_to_sheet(f), 'Existencias'); return X.write(l, { type: 'base64', bookType: 'xlsx' }); }, filas).then(b => fs.writeFileSync(ruta, Buffer.from(b, 'base64')));
  const datosApp = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')));
  await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  await t.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'todas').catch(() => {});
  log('Bodega trae «Descargar base de datos» y «Subir Excel»', await hasta(t.page, () => !!document.querySelector('#invContenido [data-accion="bdexcel"]') && !!document.getElementById('invArchivo')));
  const [descBd] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#invContenido [data-accion="bdexcel"]')]);
  log('la base de datos se baja con nombre «Base de datos Bodega …xlsx»', !!descBd && /^Base de datos Bodega .*\.xlsx$/.test(descBd.suggestedFilename()), descBd && descBd.suggestedFilename());
  if (descBd) {
    const ruta = path.join(CAPTURAS, 'base-existencias.xlsx'); await descBd.saveAs(ruta); const hs = await excelInfo(ruta), e = hs.find(h => h.nombre === 'Bodega');
    log('trae las hojas Instrucciones, Bodega, Resumen y una de listas oculta', ['Instrucciones', 'Bodega', 'Resumen', 'Listas'].every(n => hs.some(h => h.nombre === n)) && hs.find(h => h.nombre === 'Listas').oculta && !e.oculta, JSON.stringify(hs.map(h => h.nombre)));
    log('Bodega tiene el formato (título, negrillas, cuadros, fila fija, filtros) y las columnas de una base de datos', !!e && bienFormado(e) && e.titulos.join() === 'ID,Acción,Bodega,Artículo,Código,Categoría,Unidad,Cantidad hoy,Cantidad real (conteo),Mínimo,Máximo,Ubicación,Precio aprox.,Proveedor,Estado,Valor en bodega,¿Lista?', JSON.stringify(e && e.titulos));
    log('trae los 27 artículos con su código, una fila de ejemplo y filas vacías para agregar', !!e && e.filas.filter(f => /^ar-(?:\d+|kit-[a-z]+)$/.test(f[0])).length === 27 && e.filas.filter(f => /^Ejemplo/.test(f[1])).length === 1 && ['Riohacha', 'Guamal', 'Bogotá'].every(b => e.filas.some(f => f[2] === b)) && e.filas.filter(f => f.slice(0, 13).every(x => x === '')).length >= 15, JSON.stringify(e && e.filas.slice(17, 21)));
    log('tiene listas desplegables (acción, bodega, categoría, unidad), solo enteros desde 0, ayuda en texto y fórmulas de Estado, Valor y ¿Lista?', await t.page.evaluate(async b64 => {
      const E = await window.Excel.cargar(), wb = new E.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
      const ws = wb.getWorksheet('Bodega'), fila = ws.rowCount, dv = c => (ws.getCell(fila, c).dataValidation || {}).type;
      const pr = c => !!(ws.getCell(fila, c).dataValidation && ws.getCell(fila, c).dataValidation.prompt);
      const f5 = ws.getCell(5, 15).value, v5 = ws.getCell(5, 16).value, l5 = ws.getCell(5, 17).value;
      return dv(2) === 'list' && dv(3) === 'list' && dv(6) === 'list' && dv(7) === 'list' && dv(9) === 'whole' && dv(10) === 'whole' && dv(11) === 'whole' && dv(13) === 'whole' && dv(4) === 'textLength' && pr(4) && dv(5) === 'textLength' && pr(5) && !!f5 && /IF\(/.test(f5.formula || '') && !!v5 && /\*/.test(v5.formula || '') && !!l5 && /IF\(/.test(l5.formula || '');
    }, fs.readFileSync(ruta).toString('base64')));
  }
  // Un Excel con cambios buenos (precio, conteo, artículo nuevo, eliminar) y filas malas.
  const rutaBd = path.join(CAPTURAS, 'base-existencias-cambiada.xlsx');
  const nuevaFila = { Bodega: 'Riohacha', Artículo: 'Pilas AA', Categoría: 'Eléctricos', Unidad: 'paquetes', 'Cantidad real (conteo)': 7, Mínimo: 3, Máximo: 12, 'Precio aprox.': '$9.500', Ubicación: 'Bodega Riohacha · Estante B3', Proveedor: 'Tecnoguajira Suministros' };
  await xlsxEx([
    { ID: 'ar-002', 'Precio aprox.': 90000 },
    { ID: 'ar-003', 'Cantidad real (conteo)': 12 },
    nuevaFila,
    { ID: 'ar-015', Acción: 'Eliminar' },
    { ID: 'ar-004', Artículo: 'Guantes de vaqueta' },
    { Acción: 'Ejemplo (se ignora)', Artículo: 'Artículo de ejemplo', Categoría: 'EPP', Unidad: 'unidades', Mínimo: 2, Máximo: 10, 'Precio aprox.': 12000 },
    { ID: 'ar-999', Acción: 'Cambiar' },
    { Bodega: 'Riohacha', Artículo: 'Botas de seguridad talla 40', Categoría: 'EPP', Unidad: 'pares', Mínimo: 1, Máximo: 5, 'Precio aprox.': 1000 },
    { Bodega: 'Guamal', Artículo: 'Botas de seguridad talla 40', Categoría: 'EPP', Unidad: 'pares', Mínimo: 2, Máximo: 8, 'Precio aprox.': 85000 },
    { Bodega: 'Riohacha', Artículo: '=1+1', Categoría: 'EPP', Unidad: 'pares', Mínimo: 1, Máximo: 5, 'Precio aprox.': 1000 },
    { Bodega: 'Riohacha', Artículo: 'Cable raro', Categoría: 'Cosas', Unidad: 'unidades', Mínimo: 1, Máximo: 5, 'Precio aprox.': 1000 },
    { Bodega: 'Riohacha', Artículo: 'Mal máximo', Categoría: 'EPP', Unidad: 'pares', Mínimo: 5, Máximo: 2, 'Precio aprox.': 1 },
    { Bodega: 'Medellín', Artículo: 'En otra ciudad', Categoría: 'EPP', Unidad: 'pares', Mínimo: 1, Máximo: 5, 'Precio aprox.': 1000 },
    { ID: 'ar-001', Bodega: 'Guamal' },
    { Artículo: 'Sin bodega', Categoría: 'EPP', Unidad: 'pares', Mínimo: 1, Máximo: 5, 'Precio aprox.': 1000 }
  ], rutaBd);
  const antesBd = await datosApp();
  await t.page.setInputFiles('#invArchivo', rutaBd);
  log('al subir el Excel muestra lo que entendió: 2 para agregar, 2 para cambiar, 9 con problema (el «Eliminar» ya no lo hace nadie en la app)', await hasta(t.page, () => { const x = document.getElementById('invContenido').textContent; return /2 para agregar · 2 para cambiar · 9 con problema/.test(x) && !/para eliminar/.test(x) && /1 ya estaba igual/.test(x) && /1 fila de ejemplo/.test(x); }), (await texto(t.page, '#invContenido')).slice(0, 400));
  log('explica cada cambio: el precio, el ajuste de cantidad, el artículo nuevo y que Eliminar no se permite', await t.page.evaluate(() => { const x = document.getElementById('invContenido').textContent; return /Precio: \$\s?85\.000 → \$\s?90\.000/.test(x) && /Cantidad: 15 → 12 \(ajuste por conteo\)/.test(x) && /Cantidad inicial: 7/.test(x) && /Desde el Excel no se eliminan artículos/.test(x) && !/Se elimina el artículo/.test(x) && /Pilas AA/.test(x); }), (await texto(t.page, '#invContenido')).slice(0, 900));
  log('marca el código que no existe, el nombre repetido en la misma bodega (en otra bodega sí se puede), la fórmula, la categoría mala, el máximo menor, la bodega que no existe, el cambio de bodega y la bodega que falta', await t.page.evaluate(() => { const x = document.getElementById('invContenido').textContent; return /El código ar-999 no está en la app/.test(x) && /Ya hay un artículo con ese nombre en la bodega de Riohacha/.test(x) && !/Ya hay un artículo con ese nombre en la bodega de Guamal/.test(x) && /No entendí la bodega «Medell/.test(x) && /no cambia un artículo de bodega/.test(x) && /Falta la bodega/.test(x) && /no puede empezar con/.test(x) && /No entendí la categoría «Cosas»/.test(x) && /El máximo debe ser mayor que el mínimo/.test(x); }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '12-excel-existencias-vista-previa.png'), fullPage: true });
  const duranteVista = await datosApp();
  log('mientras se ve la vista previa no se guarda nada', Object.keys(duranteVista.articulos).length === Object.keys(antesBd.articulos).length && duranteVista.articulos['ar-002'].costo === antesBd.articulos['ar-002'].costo && !!duranteVista.articulos['ar-015']);
  await t.page.click('#invContenido [data-accion="exguardar"]');
  log('con la fila «Eliminar» marcada como problema, la app no pregunta nada y guarda directo', await t.page.evaluate(() => !document.getElementById('cfSi') || !!document.getElementById('cfSi').closest('[hidden]')));
  log('se guarda y avisa qué quedó hecho', await hasta(t.page, () => !document.querySelector('#invContenido [data-accion="exguardar"]') && /2 agregados, 2 cambiados/.test(document.body.textContent)), await texto(t.page, '#toast'));
  const despBd = await datosApp(), pilas = Object.entries(despBd.articulos).find(([, a]) => a.nombre === 'Pilas AA');
  log('el precio cambió y los demás datos de ese artículo quedaron igual', despBd.articulos['ar-002'].costo === 90000 && despBd.articulos['ar-002'].nombre === antesBd.articulos['ar-002'].nombre && despBd.articulos['ar-002'].cantidad === antesBd.articulos['ar-002'].cantidad);
  log('el conteo ajustó la cantidad a 12 y dejó su movimiento de ajuste (-3, saldo 12)', (() => { const a = despBd.articulos['ar-003'], m = despBd.movimientos[a.ultimoMov]; return a.cantidad === 12 && !!m && m.tipo === 'ajuste' && m.cantidad === -3 && m.saldo === 12 && m.articuloId === 'ar-003'; })());
  log('el artículo nuevo quedó con 7, precio 9500 y su movimiento de cantidad inicial', !!pilas && pilas[1].cantidad === 7 && pilas[1].costo === 9500 && pilas[1].categoria === 'Eléctricos' && despBd.movimientos[pilas[1].ultimoMov].motivo === 'inicial' && despBd.movimientos[pilas[1].ultimoMov].articuloId === pilas[0]);
  log('el cambio de precio dejó su ajuste de valor (cantidad 0, con el precio nuevo) y el artículo apunta a él', (() => { const a = despBd.articulos['ar-002'], m = despBd.movimientos[a.ultimoMov]; return !!m && m.tipo === 'ajuste' && m.motivo === 'precio' && m.cantidad === 0 && m.costoUnit === 90000 && m.articuloId === 'ar-002' && /Cambió el precio/.test(m.nota); })());
  log('Papel higiénico NO se eliminó (Bodega no borra artículos) y no se borró ningún movimiento (solo se sumaron el ajuste, la cantidad inicial y el cambio de precio)', !!despBd.articulos['ar-015'] && Object.keys(despBd.movimientos).length === Object.keys(antesBd.movimientos).length + 3);
  log('las filas con problema no guardaron nada (sigue 1 sola «Botas de seguridad talla 40» en Riohacha y otra nueva en Guamal, no hay «Cable raro»)', Object.values(despBd.articulos).filter(a => a.nombre === 'Botas de seguridad talla 40' && a.bodega === 'Riohacha').length === 1 && Object.values(despBd.articulos).filter(a => a.nombre === 'Botas de seguridad talla 40' && a.bodega === 'Guamal').length === 1 && !Object.values(despBd.articulos).some(a => /Cable raro|Mal máximo|^=/.test(a.nombre)));
  // Volver a subir el mismo Excel no repite nada. (Se espera un momento a que lleguen los datos nuevos: si la lista se repinta justo mientras se escoge el archivo, el archivo se pierde.)
  await esp(900);
  await t.page.setInputFiles('#invArchivo', rutaBd);
  log('al subir el mismo Excel otra vez no hay nada nuevo que guardar (el artículo nuevo no se duplica)', await hasta(t.page, () => { const x = document.getElementById('invContenido').textContent; return /nada para guardar/.test(x) && !!document.querySelector('#invContenido [data-accion="exguardar"][disabled]'); }), (await texto(t.page, '#invContenido')).slice(0, 300));
  await t.page.click('#invContenido [data-accion="exdescartar"]');
  log('«Descartar» quita la vista previa', await hasta(t.page, () => !document.querySelector('#invContenido [data-accion="exguardar"]')));
  const rutaMal = path.join(CAPTURAS, 'no-es-existencias.xlsx');
  await t.page.evaluate(async () => { window.__x = await window.Inventario.cargarXlsx(); });
  fs.writeFileSync(rutaMal, Buffer.from(await t.page.evaluate(() => { const X = window.__x, l = X.utils.book_new(); X.utils.book_append_sheet(l, X.utils.json_to_sheet([{ Color: 'rojo', Peso: 3 }]), 'Otra'); return X.write(l, { type: 'base64', bookType: 'xlsx' }); }), 'base64'));
  await t.page.setInputFiles('#invArchivo', rutaMal);
  log('un Excel que no es de existencias se explica en español y no guarda nada', await hasta(t.page, () => /No encontré los títulos \(Artículo, Categoría, Unidad…\)/.test(document.getElementById('invContenido').textContent)));
  console.log('2c. Las 3 bodegas y los traslados (Bodega)');
  await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  await t.page.click('#invContenido [data-accion="exdescartar"]').catch(() => {});
  log('la sección se llama «Bodega» y trae el desplegable de las 3 bodegas (Todas las bodegas, Riohacha, Guamal y Bogotá)', await hasta(t.page, () => document.querySelector('#invSecciones [data-sec="existencias"]').textContent.trim() === 'Bodega' && [...(document.querySelector('#invContenido select[data-sub-sel="bodega"]')?.options || [])].map(o => o.value).join() === 'todas,Riohacha,Guamal,Bogotá'));
  await t.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'Guamal');
  log('al escoger Guamal solo salen los artículos de esa bodega', await hasta(t.page, () => { const c = [...document.querySelectorAll('#invContenido .card.art')]; return c.length >= 3 && c.every(x => /Bodega Guamal/.test(x.textContent)); }));
  await t.page.click('#invContenido [data-accion="nuevoart"]');
  log('«Agregar artículo» pide la bodega (3 opciones) y propone la que está filtrada', await hasta(t.page, () => { const s = document.getElementById('acBod'); return !!s && [...s.options].map(o => o.value).join() === 'Riohacha,Guamal,Bogotá' && s.value === 'Guamal'; }));
  await t.page.fill('#acNom', 'Extintor de 10 libras'); await t.page.fill('#acCosto', '95000'); await t.page.click('#acPrimario');
  log('el artículo nuevo se guarda en la bodega de Guamal', await hasta(t.page, () => !document.getElementById('shAccion') || document.getElementById('shAccion').hidden) && Object.values((await datosApp()).articulos).some(a => a.nombre === 'Extintor de 10 libras' && a.bodega === 'Guamal'));
  await t.page.click('#invContenido [data-accion="nuevoart"]');
  await t.page.fill('#acNom', 'extintor de 10 libras'); await t.page.fill('#acCosto', '95000'); await t.page.click('#acPrimario');
  log('el mismo nombre en la misma bodega no se deja', await hasta(t.page, () => !document.getElementById('acErr').hidden && /Ya hay un artículo con ese nombre en la bodega de Guamal/.test(document.getElementById('acErr').textContent)));
  await t.page.selectOption('#acBod', 'Bogotá'); await t.page.click('#acPrimario');
  log('en otra bodega el mismo nombre sí (Bogotá)', await hasta(t.page, () => !document.getElementById('shAccion') || document.getElementById('shAccion').hidden) && Object.values((await datosApp()).articulos).filter(a => a.nombre.toLowerCase() === 'extintor de 10 libras').map(a => a.bodega).sort().join() === 'Bogotá,Guamal');
  await t.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'todas');
  // Traslado: Guantes de vaqueta (Riohacha, 10) -> Bogotá. Primero se crea allá; el segundo se suma al que ya está.
  await t.page.click('#invContenido [data-accion="verart"][data-id="ar-004"]');
  await t.page.click('#acCampos [data-accion="trasladar"]');
  log('«Trasladar» ofrece solo las otras 2 bodegas', await hasta(t.page, () => { const s = document.getElementById('acDest'); return !!s && [...s.options].map(o => o.value).join() === 'Guamal,Bogotá'; }));
  await t.page.selectOption('#acDest', 'Bogotá'); await t.page.fill('#acCant', '99'); await t.page.click('#acPrimario');
  log('no deja trasladar más de lo que hay', await hasta(t.page, () => !document.getElementById('acErr').hidden && /Solo hay 10 pares en Riohacha/.test(document.getElementById('acErr').textContent)));
  await t.page.fill('#acCant', '3'); await t.page.fill('#acNota', 'Para el proyecto de Bogotá'); await t.page.click('#acPrimario');
  await hasta(t.page, () => !document.getElementById('shAccion') || document.getElementById('shAccion').hidden);
  const d1 = await datosApp(), origen = d1.articulos['ar-004'], destino = Object.entries(d1.articulos).find(([, a]) => a.nombre === 'Guantes de vaqueta' && a.bodega === 'Bogotá');
  log('el traslado restó 3 en Riohacha y creó el artículo en Bogotá con 3 (mismos datos)', origen.cantidad === 7 && !!destino && destino[1].cantidad === 3 && destino[1].categoria === origen.categoria && destino[1].costo === origen.costo && destino[1].unidad === origen.unidad);
  const mSale = d1.movimientos[origen.ultimoMov], mEntra = destino && d1.movimientos[destino[1].ultimoMov];
  log('cada bodega dejó su movimiento (salida y entrada), unidos por el mismo traslado y con la nota', !!mSale && !!mEntra && mSale.tipo === 'salida' && mSale.motivo === 'traslado' && mSale.cantidad === 3 && mEntra.tipo === 'entrada' && mEntra.motivo === 'traslado' && mEntra.cantidad === 3 && !!mSale.trasladoId && mSale.trasladoId === mEntra.trasladoId && /Bogotá: Para el proyecto/.test(mSale.nota) && /desde Riohacha/.test(mEntra.nota));
  log('el traslado lleva el mismo costo: la salida y la entrada valen lo mismo (3 por el costo del artículo) y el artículo nuevo en Bogotá nace con ese costo', !!mSale && !!mEntra && mSale.costoUnit === origen.costo && mEntra.costoUnit === origen.costo && mSale.valor === 3 * origen.costo && mEntra.valor === 3 * origen.costo && mEntra.valorSaldo === 3 * origen.costo && destino[1].costo === origen.costo);
  await t.page.click('#invContenido [data-accion="verart"][data-id="ar-004"]');
  await t.page.click('#acCampos [data-accion="trasladar"]');
  await t.page.selectOption('#acDest', 'Bogotá'); await t.page.fill('#acCant', '2'); await t.page.click('#acPrimario');
  await hasta(t.page, () => !document.getElementById('shAccion') || document.getElementById('shAccion').hidden);
  const d2 = await datosApp(), enBogota = Object.values(d2.articulos).filter(a => a.nombre === 'Guantes de vaqueta' && a.bodega === 'Bogotá');
  log('un segundo traslado se suma al que ya estaba en Bogotá (no crea otro): 5 allá y 5 en Riohacha', enBogota.length === 1 && enBogota[0].cantidad === 5 && d2.articulos['ar-004'].cantidad === 5);
  log('El traslado actualiza las dos copias sin precio', !!destino && d2.existenciasProyecto[destino[0]]?.cantidad === 5 && d2.existenciasProyecto['ar-004']?.cantidad === 5);
  log('el detalle del artículo dice en qué bodega está y el Resumen suma el valor de cada bodega', await t.page.evaluate(async () => { document.querySelector('#invSecciones [data-sec="resumen"]').click(); await new Promise(r => setTimeout(r, 300)); const x = document.getElementById('invContenido').textContent; return /Riohacha: \$[\s\d.]+ · Guamal: \$[\s\d.]+ · Bogotá: \$[\s\d.]+/.test(x); }), (await texto(t.page, '#invContenido')).slice(0, 400));
  await tocar(t.page, '#invSecciones [data-sec="resumen"]');
  await tocar(t.page, '#invSecciones [data-sec="compras"]');
  await elegirFiltro(t.page, '#invContenido', '.chip[data-sub="compras"][data-val="todas"]');
  await t.page.click('#invContenido [data-accion="vercompra"][data-id="co-007"]');
  log('el detalle de una compra muestra cómo va (historial)', await hasta(t.page, () => !document.getElementById('shAccion').hidden && document.querySelectorAll('#acCampos .linea li').length >= 3 && /Recibido en bodega/.test(document.getElementById('acCampos').textContent)));
  await t.page.keyboard.press('Escape');
  log('cambia de nuevo a Carolina Castillo (Jefe)', await cambiar(t.page, 'jefe'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  await tocar(t.page, '.tab[data-vista="vehiculos"]');
  await esp(900);
  log('Vehículos: tablero con 6 disponibles, 0 en uso, 4 novedades sin revisar y 4 «documentos y mantenimientos» (2 documentos mal y 2 mantenimientos por hacer)', await hasta(t.page, () => document.querySelectorAll('#sumVehiculos .sum').length === 4) && (await cifra(t.page, 'sumVehiculos', 0)) === 6 && (await cifra(t.page, 'sumVehiculos', 1)) === 0 && (await cifra(t.page, 'sumVehiculos', 2)) === 4 && (await cifra(t.page, 'sumVehiculos', 3)) === 4 && /Documentos y mantenimientos/.test(await texto(t.page, '#sumVehiculos')), await texto(t.page, '#sumVehiculos'));
  log('Vehículos: a la Jefe le tocan las 4 novedades por revisar (con el rayón), no las salidas ni los mantenimientos operativos', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent; return /Novedades por revisar \(4\)/.test(x) && /Rayón/.test(x) && !/Mantenimientos por hacer/.test(x); }), await texto(t.page, '#vehContenido'));
  // Tanqueos y costo por carro (Fase 10), con los datos de ejemplo todavía sin tocar (Jefe: solo ver, sin botón «Registrar tanqueo»)
  await tocar(t.page, '#vehSecciones [data-sec="tanqueos"]');
  log('«Tanqueos» lista los últimos 40 de los 60 de ejemplo (el más nuevo primero) y avisa que hay 3 con consumo raro, el primero el del ABC 123', await hasta(t.page, () => { const c = document.querySelectorAll('#vehContenido .list .card'), x = document.getElementById('vehContenido').textContent; return c.length === 40 && /3 tanqueos con consumo raro/.test(x) && /ABC 123/.test(c[0].textContent) && /Consumo raro: \d+ % menos de lo normal/.test(c[0].textContent) && /Rindió 16,0 km por galón/.test(c[0].textContent); }), await texto(t.page, '#vehContenido'));
  log('solo los tanques llenos que cierran un tramo dicen lo que rindieron (32 de 40), los 5 que no llenaron el tanque lo dicen y el consumo raro reciente sale marcado', await hasta(t.page, () => { const c = [...document.querySelectorAll('#vehContenido .list .card')]; return c.filter(x => /Rindió/.test(x.textContent)).length === 32 && c.filter(x => /no llenó el tanque/.test(x.textContent)).length === 5 && c.filter(x => /Consumo raro:/.test(x.textContent)).length === 1; }));
  log('la Jefe NO ve el botón «Registrar tanqueo» y cada tanqueo trae la foto del recibo', await hasta(t.page, () => !document.querySelector('#vehContenido [data-accion="tanqueo"]') && [...document.querySelectorAll('#vehContenido .list .card')].every(x => !!x.querySelector('img.nov-foto'))));
  await t.page.screenshot({ path: path.join(CAPTURAS, '22-tanqueos.png'), fullPage: true });
  await tocar(t.page, '#vehSecciones [data-sec="resumen"]');
  log('Resumen: el costo total del mes es novedades + mantenimientos hechos + combustible (lo recalculo aparte, desde los datos)', await hasta(t.page, () => { const App = window.App, d = App.S.datos, ini = App.hoyISO().slice(0, 8) + '01', en = f => String(f || '').slice(0, 10) >= ini;
    const nov = d.novedades.filter(n => en(n.fecha)).reduce((s, n) => s + (Number(n.costo) || 0), 0), mtt = d.vehiculos.flatMap(v => (v.mttos || []).flatMap(m => m.hechos || [])).filter(h => en(h.fecha)).reduce((s, h) => s + h.costo, 0), comb = d.tanqueos.filter(x => en(x.fecha)).reduce((s, x) => s + x.valor, 0);
    const card = [...document.querySelectorAll('#vehContenido .resumen-grid .card')].find(c => /Costo total de los carros este mes/.test(c.textContent));
    return comb > 0 && !!card && card.querySelector('.rm-n').textContent === App.cop(nov + mtt + comb) && card.textContent.includes('combustible ' + App.cop(comb)) && card.textContent.includes('mantenimientos ' + App.cop(mtt)); }), await texto(t.page, '#vehContenido'));
  await t.page.click('#vehContenido [data-graf="veh-costos"] [data-graf-mas][aria-expanded="false"]').catch(() => {});
  log('Resumen: «Costos › Costo por carro» trae los 7 carros, el que más gastó primero, y su combustible', await hasta(t.page, () => { const App = window.App, d = App.S.datos, ini = App.hoyISO().slice(0, 8) + '01';
    const box = document.querySelector('#vehContenido [data-graf="veh-costos"]'); if (!box) return false;
    const c = [...box.querySelectorAll('button.bf-btn[data-det]')], tot = k => parseInt((k.querySelector('.bf-v').textContent.split('·')[0] || '').replace(/\D/g, ''), 10) || 0;
    return c.length === 7 && c.every((k, i) => i === 0 || tot(c[i - 1]) >= tot(k)) && c.every(k => { const placa = (k.querySelector('.bf-n').textContent.match(/[A-Z]{3}\s?\d{3}/) || [''])[0], v = d.vehiculos.find(x => x.placa === placa); return !!v && k.textContent.includes('Combustible ' + App.cop(d.tanqueos.filter(x => x.vehiculoId === v.id && String(x.fecha).slice(0, 10) >= ini).reduce((q, x) => q + x.valor, 0))); }); }), await texto(t.page, '#vehContenido'));
  await t.page.screenshot({ path: path.join(CAPTURAS, '23-costo-por-carro.png'), fullPage: true });
  // Plan de mantenimiento por km o fecha (Fase 9): lo opera Transporte (Wilson Muñoz)
  log('cambia a Wilson Muñoz (Transporte) para registrar mantenimientos del plan', await cambiar(t.page, 'carros'));
  await tocar(t.page, '.tab[data-vista="vehiculos"]'); await tocar(t.page, '#vehSecciones [data-sec="hacer"]');
  log('Vehículos: a Transporte le tocan «Documentos por vencer o vencidos (2)» y «Mantenimientos por hacer (2)» (DEF 456 va primero)', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent, s = [...document.querySelectorAll('#vehContenido .section-label')].find(y => /Mantenimientos por hacer \(2\)/.test(y.textContent)); if (!s) return false; const c = [...s.nextElementSibling.querySelectorAll('.card')]; return /Documentos por vencer o vencidos \(2\)/.test(x) && c.length === 2 && /DEF 456/.test(c[0].textContent) && /Toca ya: se pasó 300 km/.test(c[0].textContent) && /ABC 123/.test(c[1].textContent) && /Pronto: faltan 90 km/.test(c[1].textContent) && c.every(z => !!z.querySelector('[data-accion="mttohecho"]')); }), await texto(t.page, '#vehContenido'));
  log('Vehículos: al entrar Transporte se crea el aviso de cada documento para Jefe y Transporte, no Bodega (una sola vez)', await hasta(t.page, () => Object.keys(JSON.parse(localStorage.getItem('__fb_datos')).avisos).filter(k => k.startsWith('doc-')).length === 4));
  const abiertaV = () => t.page.waitForSelector('#shVeh:not([hidden])');
  const hoyApp = await t.page.evaluate(() => window.App.hoyISO());
  await t.page.click('#vehContenido [data-accion="mttohecho"][data-id="ve-def456"]'); await abiertaV();
  log('«Hecho» pide el kilometraje (ya puesto), la fecha de hoy, el costo y una nota', await hasta(t.page, h => /Mantenimiento hecho: Cambio de aceite/.test(document.getElementById('veT').textContent) && document.getElementById('vmKm').value === '62800' && document.getElementById('vmFecha').value === h && !!document.getElementById('vmCosto') && !!document.getElementById('vmNota'), hoyApp));
  await t.page.fill('#vmKm', '70000'); await t.page.click('#vePrimario');
  log('un kilometraje muy alto no deja guardar', await hasta(t.page, () => !document.getElementById('veErr').hidden && /muy alto/.test(document.getElementById('veErr').textContent)));
  await t.page.fill('#vmKm', '62800'); await t.page.fill('#vmFecha', '2000-01-01'); await t.page.click('#vePrimario');
  log('una fecha anterior a la última vez que se hizo no deja guardar (el plan no va hacia atrás)', await hasta(t.page, () => !document.getElementById('veErr').hidden && /anterior a la última vez/.test(document.getElementById('veErr').textContent)));
  await t.page.fill('#vmFecha', hoyApp); await t.page.fill('#vmKm', '10'); await t.page.click('#vePrimario');
  log('un kilometraje menor que el de la última vez no deja guardar', await hasta(t.page, () => !document.getElementById('veErr').hidden && /menor que el de la última vez/.test(document.getElementById('veErr').textContent)));
  await t.page.fill('#vmKm', '62900'); await t.page.fill('#vmCosto', '210000'); await t.page.fill('#vmNota', 'También se cambió el filtro');
  await t.page.click('#vePrimario');
  log('al guardar, el plan queda al día (último km, fecha y costo), el carro sube de kilometraje y el historial guarda la línea', await hasta(t.page, h => { const v = JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-def456'], m = v.mttos.find(x => x.id === 'mt-aceite'); return v.km === 62900 && m.ultimoKm === 62900 && m.ultimaFecha === h && m.ultimoCosto === 210000 && /Mantenimiento hecho: Cambio de aceite \(62\.900 km/.test(v.historial[v.historial.length - 1].texto) && /costó/.test(v.historial[v.historial.length - 1].texto) && /filtro/.test(v.historial[v.historial.length - 1].texto); }, hoyApp));
  await hasta(t.page, () => /Mantenimientos por hacer \(1\)/.test(document.getElementById('vehContenido').textContent)); await esp(900);
  log('y el DEF 456 sale de «Mantenimientos por hacer» (queda 1) y el tablero baja a 3', await hasta(t.page, () => /Mantenimientos por hacer \(1\)/.test(document.getElementById('vehContenido').textContent) && !/DEF 456[\s\S]{0,40}Toca ya/.test(document.getElementById('vehContenido').textContent)), await texto(t.page, '#sumVehiculos'));
  log('el tablero de Vehículos baja a 3 (2 documentos y 1 mantenimiento)', (await cifra(t.page, 'sumVehiculos', 3)) === 3, await texto(t.page, '#sumVehiculos'));
  await tocar(t.page, '#vehSecciones [data-sec="carros"]');
  log('Carros: la tarjeta del ABC 123 avisa «Cambio de aceite: faltan 90 km»', await hasta(t.page, () => [...document.querySelectorAll('#vehContenido .card')].some(c => /ABC 123/.test(c.textContent) && /Cambio de aceite: faltan 90 km/.test(c.textContent))));
  await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-jkl012"]'); await abiertaV();
  log('la hoja de vida trae el «Plan de mantenimiento» con su tarea al día y el botón «Agregar tarea al plan»', await hasta(t.page, () => /Plan de mantenimiento \(3\)/.test(document.getElementById('veCampos').textContent) && /Revisión de los 10\.000 km/.test(document.getElementById('veCampos').textContent) && /Al día/.test(document.getElementById('veCampos').textContent) && !!document.querySelector('#veCampos [data-accion="mttonuevo"]')));
  await t.page.screenshot({ path: path.join(CAPTURAS, '21-plan-mantenimiento.png'), fullPage: true });
  await t.page.click('#veCampos [data-accion="mttonuevo"]'); await hasta(t.page, () => !!document.getElementById('vtTarea'));
  await t.page.click('#vePrimario');
  log('agregar una tarea sin nombre no deja guardar', await hasta(t.page, () => !document.getElementById('veErr').hidden && /Escribe qué se hace/.test(document.getElementById('veErr').textContent)));
  await t.page.fill('#vtTarea', 'Rotación de llantas'); await t.page.fill('#vtCadaKm', '0'); await t.page.fill('#vtCadaDias', '0'); await t.page.click('#vePrimario');
  log('sin «cada cuántos km» ni «cada cuántos días» no deja guardar', await hasta(t.page, () => /al menos uno/.test(document.getElementById('veErr').textContent)));
  await t.page.fill('#vtCadaKm', '8000'); await t.page.fill('#vtUltKm', '99999'); await t.page.click('#vePrimario');
  log('el kilometraje de la última vez no puede ser mayor que el de hoy', await hasta(t.page, () => /no puede ser mayor/.test(document.getElementById('veErr').textContent)));
  await t.page.fill('#vtUltKm', '21340'); await t.page.click('#vePrimario');
  log('con todo bien, la tarea se agrega, la hoja vuelve a la hoja de vida y la tarea sale «Al día: faltan 8.000 km»', await hasta(t.page, () => { const v = JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-jkl012']; return v.mttos.length === 4 && v.mttos[3].tarea === 'Rotación de llantas' && v.mttos[3].cadaKm === 8000 && /Plan de mantenimiento: agregó «Rotación de llantas»/.test(v.historial[v.historial.length - 1].texto) && /Plan de mantenimiento \(4\)/.test(document.getElementById('veCampos').textContent) && /Al día: faltan 8\.000 km/.test(document.getElementById('veCampos').textContent); }));
  // Una tarea solo por días: la última vez fue hace 20 días y es cada 30, así que faltan 10 y ya es «Pronto»
  const hace20 = await t.page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 20); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await hasta(t.page, () => !!document.querySelector('#veCampos [data-accion="mttonuevo"]'));
  await t.page.click('#veCampos [data-accion="mttonuevo"]'); await hasta(t.page, () => !!document.getElementById('vtTarea'));
  await t.page.fill('#vtTarea', 'Revisión de gases'); await t.page.fill('#vtCadaKm', '0'); await t.page.fill('#vtCadaDias', '30'); await t.page.fill('#vtUltFecha', hace20);
  await t.page.click('#vePrimario');
  log('una tarea solo por días (cada 30, la última vez hace 20) sale «Pronto: faltan 10 días»', await hasta(t.page, () => /Plan de mantenimiento \(5\)/.test(document.getElementById('veCampos').textContent) && /Revisión de gases[\s\S]*Pronto: faltan 10 días/.test(document.getElementById('veCampos').textContent)));
  const quitarTarea = async nombre => {
    const id = await t.page.evaluate(n => JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-jkl012'].mttos.find(m => m.tarea === n).id, nombre);
    await hasta(t.page, () => !!document.querySelector('#veCampos [data-accion="mttoquitar"]'));
    await t.page.click(`#veCampos [data-accion="mttoquitar"][data-mtto="${id}"]`); await hasta(t.page, n => document.getElementById('veT').textContent.includes('Quitar «' + n + '»'), nombre);
    await t.page.click('#vePrimario');
    return hasta(t.page, n => { const v = JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-jkl012']; return !v.mttos.some(m => m.tarea === n) && v.historial[v.historial.length - 1].texto.includes('quitó «' + n + '»'); }, nombre);
  };
  log('«Quitar del plan» la saca y el historial guarda que se quitó', await quitarTarea('Revisión de gases'));
  await quitarTarea('Rotación de llantas');
  await hasta(t.page, () => !document.getElementById('shVeh').hidden && /Plan de mantenimiento \(1\)/.test(document.getElementById('veCampos').textContent)); await esp(600);
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shVeh').hidden);
  log('cambia a Carolina Castillo (Jefe)', await cambiar(t.page, 'jefe'));
  await tocar(t.page, '.tab[data-vista="vehiculos"]');
  await tocar(t.page, '#vehSecciones [data-sec="hacer"]');
  await tocar(t.page, '#vehSecciones [data-sec="carros"]');
  log('Vehículos: 7 carros con placa, el SOAT por vencer y la técnico-mecánica vencida', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent; return document.querySelectorAll('#vehContenido .card .placa').length === 7 && /SOAT: vence en 12 días/.test(x) && /Técnico-mecánica: venció hace 5 días/.test(x) && /En taller/.test(x); }), await texto(t.page, '#vehContenido'));
  // Buscador y filtros de Carros (Fase 8)
  const vehs = Object.values((await datosApp()).vehiculos), nEstado = e => vehs.filter(v => v.estado === e).length;
  const tarjetasCarros = () => t.page.evaluate(() => [...document.querySelectorAll('#vehContenido .card .placa')].map(x => x.textContent));
  log('Carros: hay un buscador y desplegable de estado con Todos los carros, Disponible, En uso, En taller y Documentos, cada uno con su número', await hasta(t.page, ([n, d, u, ta]) => { const s = document.querySelector('#vehContenido select[data-filtroveh-sel]'); const c = s ? [...s.options].map(o => { const m = /^(.+?)\s*\((\d+)\)$/.exec(o.textContent.trim()); return m ? [m[1], Number(m[2])] : [o.textContent.trim(), NaN]; }) : []; return !!document.getElementById('qVeh') && c.map(x => x[0]).join() === 'Todos los carros,Disponible,En uso,En taller,Documentos y mantenimientos' && c[0][1] === n && c[1][1] === d && c[2][1] === u && c[3][1] === ta; }, [vehs.length, nEstado('disponible'), nEstado('en-uso'), nEstado('en-taller')]));
  await t.page.selectOption('#vehContenido select[data-filtroveh-sel]', 'uso');
  log('Carros: escoger «En uso» deja solo esos carros y también marca la cifra de arriba', await hasta(t.page, n => document.querySelectorAll('#vehContenido .card .placa').length === n && [...document.querySelectorAll('#vehContenido .card')].every(c => /En uso/.test(c.textContent)) && document.querySelector('#vehContenido select[data-filtroveh-sel]')?.value === 'uso' && document.querySelector('#sumVehiculos button.sum[data-filtro="uso"]').getAttribute('aria-pressed') === 'true', nEstado('en-uso')));
  await t.page.selectOption('#vehContenido select[data-filtroveh-sel]', 'docs');
  log('Carros: escoger «Documentos y mantenimientos» deja los de SOAT, técnico-mecánica o plan de mantenimiento por vencer o vencidos', await hasta(t.page, () => { const c = [...document.querySelectorAll('#vehContenido .card')]; return c.length >= 1 && c.every(x => /vence en|venció hace|Cambio de aceite|faltan|se pasó/.test(x.textContent)); }));
  await t.page.selectOption('#vehContenido select[data-filtroveh-sel]', '');
  log('Carros: «Todos los carros» quita el filtro', await hasta(t.page, n => document.querySelectorAll('#vehContenido .card .placa').length === n, vehs.length));
  await t.page.fill('#qVeh', 'jkl');
  log('Carros: el buscador encuentra por la placa (aunque se escriba en minúscula)', await hasta(t.page, () => { const p = [...document.querySelectorAll('#vehContenido .card .placa')].map(x => x.textContent); return p.length === 1 && /JKL 012/.test(p[0]); }));
  await t.page.fill('#qVeh', 'farf');
  log('Carros: también por el conductor', await hasta(t.page, n => { const p = [...document.querySelectorAll('#vehContenido .card .placa')].map(x => x.textContent); return p.length >= 1 && p.length <= n; }, vehs.length - 1));
  await t.page.fill('#qVeh', 'jkl'); await t.page.selectOption('#vehContenido select[data-filtroveh-sel]', 'uso');
  log('Carros: buscador y filtro se suman; sin resultados dice «No hay carros con ese filtro» y ofrece «Quitar filtro»', await hasta(t.page, () => /No hay carros con ese filtro/.test(document.getElementById('vehContenido').textContent) && !!document.querySelector('#vehContenido [data-accion="filtroveh"][data-modo="todo"]')));
  await t.page.click('#vehContenido [data-accion="filtroveh"][data-modo="todo"]');
  log('Carros: «Quitar filtro» limpia el desplegable y la búsqueda', await hasta(t.page, n => document.querySelectorAll('#vehContenido .card .placa').length === n && document.getElementById('qVeh').value === '', vehs.length));
  await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]');
  log('la hoja de vida muestra las novedades y las 6 últimas salidas y llegadas con sus 5 fotos cada una (30 fotos), y el historial', await hasta(t.page, () => !document.getElementById('shVeh').hidden && document.querySelectorAll('#veCampos .ent-foto').length === 30 && /Rayón/.test(document.getElementById('veCampos').textContent) && /Salió con Oscar Farfán/.test(document.getElementById('veCampos').textContent)));
  log('la hoja de vida dice cómo salió la revisión por grupos (las salidas viejas, de 4 casillas, también se leen)', await hasta(t.page, () => /Críticos: bien · Otros: bien/.test(document.getElementById('veCampos').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '06-hoja-de-vida.png'), fullPage: true });
  await t.page.keyboard.press('Escape');
  // ---------- Agrupar: todo junto, por carro o por conductor (Fase 3) ----------
  console.log('4e-5. Agrupar por carro o por conductor');
  {
    const grupos = () => t.page.evaluate(() => [...document.querySelectorAll('#vehContenido details.grupo-veh')].map(d => d.querySelector('summary').textContent.replace(/\s+/g, ' ').trim()));
    const chipOn = k => t.page.evaluate(x => document.querySelector('#vehContenido select[data-agrupar-sel]')?.value === x, k);
    const irA = async (sec, k) => { await tocar(t.page, `#vehSecciones [data-sec="${sec}"]`); await t.page.selectOption('#vehContenido select[data-agrupar-sel]', k); await esp(250); };
    await tocar(t.page, '#vehSecciones [data-sec="novedades"]');
    log('Agrupar: por defecto está en «Por carro» y Novedades trae un grupo por carro (7), cada uno con su cuenta y su costo', await hasta(t.page, () => document.querySelectorAll('#vehContenido details.grupo-veh').length === 7) && await chipOn('carro') && (await grupos()).every(g => /\$/.test(g)), JSON.stringify(await grupos()));
    await irA('novedades', 'conductor');
    const gn = await grupos();
    log('«Por conductor» agrupa las novedades por el conductor de cada carro: los 6 conductores y los carros sin conductor', gn.length === 7 && gn.some(g => /Oscar Farfán/.test(g)) && gn.some(g => /Hernán Brito/.test(g)) && gn.some(g => /Rafael Ospino/.test(g)) && gn.some(g => /Sin conductor asignado/.test(g)) && await chipOn('conductor'), JSON.stringify(gn));
    await t.page.screenshot({ path: path.join(CAPTURAS, '42b-agrupar-conductor.png'), fullPage: true });
    await irA('novedades', 'todo');
    log('«Todo junto» quita los grupos y deja las 23 novedades en una lista', (await grupos()).length === 0 && await t.page.evaluate(() => document.querySelectorAll('#vehContenido .list .card').length === 23));
    await irA('tanqueos', 'carro');
    const gt = await grupos();
    log('Tanqueos por carro: 7 grupos con sus galones y su valor', gt.length === 7 && gt.every(g => /galones/.test(g) && /\$/.test(g)), JSON.stringify(gt));
    await t.page.screenshot({ path: path.join(CAPTURAS, '42-agrupar-carro.png'), fullPage: true });
    await irA('tanqueos', 'conductor');
    const gt2 = await grupos();
    log('Tanqueos por conductor: los 6 conductores y «Sin conductor asignado» (el PQR 678)', gt2.length === 7 && ['Oscar Farfán', 'Hernán Brito', 'Rafael Ospino', 'Camilo Rojas', 'Yesid Pabón', 'Luis Mendoza', 'Sin conductor asignado'].every(n => gt2.some(g => g.includes(n))), JSON.stringify(gt2));
    await irA('carros', 'conductor');
    log('Carros por conductor: un grupo por conductor con su carro', await hasta(t.page, () => document.querySelectorAll('#vehContenido details.grupo-veh').length === 7 && document.querySelectorAll('#vehContenido details.grupo-veh .card .placa').length === 7));
    await irA('resumen', 'conductor');
    log('Resumen por conductor: el costo del mes (combustible y novedades) por conductor, con su subtotal, y los mantenimientos aparte', await hasta(t.page, () => /Costo por conductor este mes/.test(document.getElementById('vehContenido').textContent) && document.querySelectorAll('#vehContenido details.grupo-veh').length >= 1 && /Mantenimientos de los carros este mes \(no son del conductor\)/.test(document.getElementById('vehContenido').textContent)));
    // ---------- Gastos: una sola cuenta que cuadra, repartida por el conductor de cada registro ----------
    {
      const hoyG = await t.page.evaluate(() => window.App.hoyISO()), mesG = hoyG.slice(0, 7);
      const mesPas = await t.page.evaluate(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 10); });
      const mesSig = await t.page.evaluate(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); return d.toISOString().slice(0, 10); });
      const base = await t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-abc123'].mttos);
      const OSCAR = 'conductor.oscar.farfan@example.com', RAFAEL = 'conductor.riohacha.rafael.ospino@example.com';
      await t.page.evaluate(([hoy, pas, sig, oscar, rafael, mttos]) => window.nube.lote([
        ['set', 'tanqueos', 'ta-gx1', { vehiculoId: 've-abc123', placa: 'ABC 123', fecha: hoy + 'T15:00:00.000Z', km: 46000, galones: 10, valor: 111000, lleno: true, foto: '', por: 'Rafael Ospino', porRol: 'conductor', conductorCorreo: rafael }],
        ['set', 'tanqueos', 'ta-gx2', { vehiculoId: 've-abc123', placa: 'ABC 123', fecha: sig + 'T10:00:00.000Z', km: 46500, galones: 10, valor: 222000, lleno: true, foto: '', por: 'Rafael Ospino', porRol: 'conductor', conductorCorreo: rafael }],
        ['set', 'novedades', 'no-gx1', { vehiculoId: 've-abc123', placa: 'ABC 123', tipo: 'otro', fecha: hoy + 'T14:00:00.000Z', km: 46000, descripcion: 'Gasto de prueba del mes', foto: '', reporta: 'Oscar Farfán', reportaRol: 'conductor', costo: 23000, revisada: true, revisadaPor: 'X', revisadaEn: hoy, nota: '', conductorCorreo: oscar }],
        ['set', 'novedades', 'no-gx2', { vehiculoId: 've-no-existe', placa: 'XXX 000', tipo: 'otro', fecha: hoy + 'T14:00:00.000Z', km: 0, descripcion: 'Novedad sin carro', foto: '', reporta: 'Alguien', reportaRol: 'carros', costo: 50000, revisada: true, revisadaPor: 'X', revisadaEn: hoy, nota: '', conductorCorreo: '' }],
        ['set', 'novedades', 'no-gx3', { vehiculoId: 've-abc123', placa: 'ABC 123', tipo: 'otro', fecha: pas + 'T14:00:00.000Z', km: 45000, descripcion: 'Gasto del mes pasado', foto: '', reporta: 'Oscar Farfán', reportaRol: 'conductor', costo: 70000, revisada: true, revisadaPor: 'X', revisadaEn: pas, nota: '', conductorCorreo: oscar }],
        ['set', 'novedades', 'no-gx4', { vehiculoId: 've-abc123', placa: 'ABC 123', tipo: 'otro', fecha: hoy + 'T13:00:00.000Z', km: 46000, descripcion: 'Registro viejo sin conductor anotado', foto: '', reporta: 'Alguien', reportaRol: 'carros', costo: 9000, revisada: true, revisadaPor: 'X', revisadaEn: hoy, nota: '' }],
        ['mezclar', 'vehiculos', 've-abc123', { mttos: mttos.map((m, i) => (i === 0 ? Object.assign({}, m, { hechos: [{ fecha: hoy, km: 46000, costo: 90000 }] }) : m)) }]
      ]), [hoyG, mesPas, mesSig, OSCAR, RAFAEL, base]);
      await irA('resumen', 'carro'); await esp(400);
      await t.page.selectOption('#vehContenido [data-graf="veh-costos"] select[data-graf-opsel]', 'costo-carro').catch(() => {});
      await t.page.click('#vehContenido [data-graf="veh-costos"] [data-graf-mas][aria-expanded="false"]').catch(() => {});
      await esp(150);
      const r = await t.page.evaluate(() => {
        const n = x => parseInt(String(x).replace(/\D/g, ''), 10) || 0, txt = document.getElementById('vehContenido').textContent;
        const tarjeta = re => [...document.querySelectorAll('#vehContenido .resumen-grid .card')].find(c => re.test(c.textContent));
        const total = tarjeta(/Costo total de los carros este mes/), nov = tarjeta(/Costo de novedades este mes/);
        const box = document.querySelector('#vehContenido [data-graf="veh-costos"]');
        const carros = box ? [...box.querySelectorAll('button.bf-btn[data-det]')].map(k => n((k.querySelector('.bf-v')?.textContent || '').split('·')[0])) : [];
        return { total: n(total.querySelector('.rm-n').textContent), totalTxt: total.textContent, nov: n(nov.querySelector('.rm-n').textContent), novTxt: nov.textContent, carros, txt };
      });
      log('Gastos: el total del mes es la suma de las tarjetas de los carros (todo sale de la misma lista y del mismo rango del mes)', r.carros.length === 7 && r.carros.reduce((a, b) => a + b, 0) === r.total, JSON.stringify(r.carros) + ' vs ' + r.total);
      log('Gastos: el costo de novedades de las tarjetas es lo mismo que el de novedades del total (23.000 + 9.000 + lo de ejemplo); el del mes pasado no entra', r.novTxt.includes('aparte, sin carro: 1') && r.totalTxt.includes('Novedades ' + (await t.page.evaluate(n => window.App.cop(n), r.nov))) && !r.novTxt.includes('70.000'), r.novTxt + ' | ' + r.totalTxt);
      log('Gastos: la novedad sin carro (50.000) se muestra aparte («sin carro», fuera del total) y no se mezcla', /sin carro: 1 \(\$\s?50\.000\), fuera del total/.test(r.novTxt.replace(/\u00a0/g, ' ')) && r.total > 0, r.novTxt);
      log('Gastos: lo del mes pasado (70.000) y lo del mes que viene (222.000) no entran, y lo de este mes (111.000, 23.000, 9.000 y 90.000 de mantenimiento) sí', await (async () => { const d = await t.page.evaluate(([hoy]) => { const App = window.App, ini = hoy.slice(0, 8) + '01', fin = ini.slice(0, 8) + String(new Date(+hoy.slice(0, 4), +hoy.slice(5, 7), 0).getDate()).padStart(2, '0'), D = App.S.datos, en = f => String(f).slice(0, 10) >= ini && String(f).slice(0, 10) <= fin;
        const v = D.vehiculos.find(x => x.id === 've-abc123'); return { nov: D.novedades.filter(x => x.vehiculoId && D.vehiculos.some(y => y.id === x.vehiculoId) && en(x.fecha)).reduce((a, x) => a + x.costo, 0), comb: D.tanqueos.filter(x => en(x.fecha)).reduce((a, x) => a + x.valor, 0), mtt: D.vehiculos.flatMap(y => (y.mttos || []).flatMap(m => m.hechos || [])).filter(x => en(x.fecha)).reduce((a, x) => a + x.costo, 0), cop: App.cop, v: !!v }; }, [hoyG]); return r.total === d.nov + d.comb + d.mtt && r.total >= 111000 + 23000 + 9000 + 90000; })());
      await irA('resumen', 'conductor'); await esp(400);
      const c = await t.page.evaluate(() => {
        const n = x => parseInt(String(x).replace(/\D/g, ''), 10) || 0;
        const grupos = [...document.querySelectorAll('#vehContenido details.grupo-veh')].map(d => ({ nombre: d.querySelector('summary b').textContent, sub: n(d.querySelector('summary .meta').textContent), carros: [...d.querySelectorAll('.card')].map(k => ({ placa: (k.querySelector('.placa') || {}).textContent, valor: n(k.querySelector('.valor').textContent), txt: k.textContent })) }));
        const m = [...document.querySelectorAll('#vehContenido .section-label')].find(x => /Mantenimientos de los carros este mes/.test(x.textContent));
        const total = n([...document.querySelectorAll('#vehContenido .resumen-grid .card')].find(k => /Costo total de los carros este mes/.test(k.textContent)).querySelector('.rm-n').textContent);
        return { grupos, mtt: n(m.textContent.split(':').pop()), total };
      });
      const subs = c.grupos.reduce((a, g) => a + g.sub, 0);
      log('Gastos por conductor: lo de cada conductor (combustible y novedades) más los mantenimientos del carro suman exactamente el total', subs + c.mtt === c.total && c.mtt >= 90000, `${subs} + ${c.mtt} vs ${c.total}`);
      const rafaelG = c.grupos.find(g => /Rafael/.test(g.nombre)), oscarG = c.grupos.find(g => /Oscar/.test(g.nombre)), viejoG = c.grupos.find(g => /Sin conductor anotado/.test(g.nombre));
      log('Gastos por conductor: el ABC 123 cambió de conductor en el mes y cada uno carga solo lo suyo (Rafael: el combustible de 111.000; Oscar: su novedad de 23.000; lo viejo sin correo, aparte)', !!rafaelG && !!oscarG && !!viejoG && rafaelG.carros.some(k => k.placa === 'ABC 123' && k.valor >= 111000 && /Combustible/.test(k.txt)) && oscarG.carros.some(k => k.placa === 'ABC 123' && /Novedades/.test(k.txt)) && viejoG.sub === 9000, JSON.stringify(c.grupos.map(g => [g.nombre, g.sub])));
      log('Gastos por conductor: el subtotal del conductor no incluye los 90.000 de mantenimiento del carro', c.grupos.every(g => g.carros.every(k => !/antenimiento/.test(k.txt))) && c.mtt >= 90000);
      await tocar(t.page, '#vehSecciones [data-sec="reportes"]'); await t.page.selectOption('#vehContenido select[data-periodo-sel]', 'mes'); await esp(300);
      const rep = await t.page.evaluate(() => { const n = x => parseInt(String(x).replace(/\D/g, ''), 10) || 0; const k = [...document.querySelectorAll('#vehContenido .resumen-grid .card')]; const tot = k.find(c => /Costo total de los carros/.test(c.textContent)), nov = k.find(c => /^Novedades/.test(c.textContent.trim()));
        const porCarro = [...document.querySelectorAll('#vehContenido .card[data-accion="ver"]')].map(c => n((c.querySelector('b') || {}).textContent)); return { total: n(tot.querySelector('.rm-n').textContent), novTxt: nov.textContent, porCarro }; });
      log('Reportes «Este mes»: el total es el de los carros, el mes pasado y el que viene no entran, y la novedad sin carro va aparte', rep.total > 0 && /sin carro/.test(rep.novTxt) && !rep.novTxt.includes('70.000'), rep.novTxt);
      await t.page.evaluate(([mttos]) => window.nube.lote([['borrar', 'tanqueos', 'ta-gx1'], ['borrar', 'tanqueos', 'ta-gx2'], ['borrar', 'novedades', 'no-gx1'], ['borrar', 'novedades', 'no-gx2'], ['borrar', 'novedades', 'no-gx3'], ['borrar', 'novedades', 'no-gx4'], ['mezclar', 'vehiculos', 've-abc123', { mttos }]]), [base]);
      await esp(300);
      await tocar(t.page, '#vehSecciones [data-sec="resumen"]'); await t.page.selectOption('#vehContenido select[data-agrupar-sel]', 'conductor'); await esp(250);
    }
    await irA('resumen', 'carro');
    await t.page.click('#vehContenido [data-graf="veh-costos"] [data-graf-mas][aria-expanded="false"]').catch(() => {});
    log('Resumen por carro: gráfica «Costos › Costo por carro» muestra los 7 carros sin grupos por conductor', await hasta(t.page, () => document.querySelectorAll('#vehContenido details.grupo-veh').length === 0 && document.querySelectorAll('#vehContenido [data-graf="veh-costos"] button.bf-btn[data-det]').length === 7));
    await tocar(t.page, '#vehSecciones [data-sec="reportes"]'); await t.page.selectOption('#vehContenido select[data-periodo-sel]', 'todo');
    await irA('reportes', 'conductor');
    log('Reportes por conductor muestra «Por conductor» (Oscar y Hernán) y no «Por carro»', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent; return /Por conductor/.test(x) && !/(^|\n)\s*Por carro/i.test([...document.querySelectorAll('#vehContenido .section-label')].map(l => l.textContent).join('\n')) && /Oscar Farfán/.test(x) && /Hernán Brito/.test(x); }));
    await irA('reportes', 'todo');
    log('Reportes «Todo junto» muestra «Por carro» y «Por conductor»', await t.page.evaluate(() => { const l = [...document.querySelectorAll('#vehContenido .section-label')].map(x => x.textContent); return l.includes('Por carro') && l.includes('Por conductor'); }));
    await irA('carros', 'conductor');
    await t.page.reload(); await t.page.waitForSelector('.tab[data-vista="vehiculos"]:not([hidden])', { state: 'attached', timeout: 15000 }); await tocar(t.page, '.tab[data-vista="vehiculos"]'); await esp(500);
    await tocar(t.page, '#vehSecciones [data-sec="tanqueos"]');
    log('la forma de agrupar se recuerda en el teléfono: al recargar sigue «Por conductor»', await hasta(t.page, () => document.querySelector('#vehContenido select[data-agrupar-sel]')?.value === 'conductor') && (await grupos()).length === 7);
    await irA('tanqueos', 'carro');
  }
  await tocar(t.page, '#vehSecciones [data-sec="hacer"]');
  await tocar(t.page, '.tab[data-vista="reuniones"]');
  log('Reuniones: la Jefe ve lo que toca a cada quien y las 4 próximas', await hasta(t.page, () => /Le toca a/.test(document.getElementById('reuContenido').textContent) && Number(document.querySelector('#sumReuniones .num')?.textContent) >= 0) && await (async () => { await esp(900); return (await cifra(t.page, 'sumReuniones', 0)) === 4 && (await cifra(t.page, 'sumReuniones', 2)) === 1; })());
  log('ningún módulo ni el Inicio tiene la franja «Versión pagada» ni su hoja', await t.page.evaluate(() => !document.querySelector('.pagada, [data-pagada], #shPagada')));

  console.log('4. Cambio de persona y permisos');
  log('cambia a Oscar Farfán (Conductor)', await cambiar(t.page, 'conductor'));
  log('Conductor no ve Equipos; sí ve Inventario (para pedir) y Vehículos', await t.page.evaluate(() => document.querySelector('.tab[data-vista="equipos"]').hidden && !document.querySelector('.tab[data-vista="inventario"]').hidden && !document.querySelector('.tab[data-vista="vehiculos"]').hidden));
  log('volvió a Inicio porque Reuniones sí lo ve pero arrancó donde estaba', !(await t.page.locator('#vReuniones').isHidden()) || !(await t.page.locator('#vInicio').isHidden()));
  await tocar(t.page, '.tab[data-vista="inicio"]');
  log('en Inicio el Conductor NO ve Equipos (ni ninguna tarjeta con candado): solo Inventario, Vehículos y Reuniones', (await t.page.locator('#modulosLista .modulo.bloqueado').count()) === 0 && (await t.page.locator('#modulosLista [data-ir="equipos"]').count()) === 0 && (await t.page.locator('#modulosLista .modulo').count()) === 3 && !/Sin permiso/.test(await texto(t.page, '#modulosLista')));
  await t.page.screenshot({ path: path.join(CAPTURAS, '46-inicio-conductor-sin-candado.png'), fullPage: true });
  log('la campana del Conductor solo cuenta el aviso para todos', (await texto(t.page, '#badgeAvisos')) === '1');
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('Conductor: en Inventario ve sus 2 pedidos (los 2 chalecos en espera y las botas que ya le entregaron)', await hasta(t.page, () => /Tus pedidos de material \(2\)/.test(document.getElementById('invContenido').textContent) && /En espera/.test(document.getElementById('invContenido').textContent)));
  log('el Conductor ya no pide compras (solo material): no tiene el botón «Pedir una compra»', await t.page.locator('#btnPedirCompra').isHidden() && await t.page.locator('#btnPedirMaterial').isVisible());
  log('el teléfono del Conductor solo trae SUS pedidos y compras: nada de lo de otras personas (todo lo que hay en memoria lleva su correo)', await t.page.evaluate(() => { const d = window.App.S.datos, me = 'conductor.oscar.farfan@example.com'; return d.solicitudes.length >= 1 && d.solicitudes.every(x => x.pideCorreo === me) && d.compras.every(x => x.pideCorreo === me); }));
  log('el Conductor no ve la parte «Compras» de Bodega ni el texto «Pedir una compra»: lo que no puede usar no se muestra', await t.page.evaluate(() => ![...document.querySelectorAll('#invSecciones [data-sec]')].some(b => b.dataset.sec === 'compras') && !/Pedir una compra/.test(document.getElementById('vInventario').innerText)));
  log('las cifras de Bodega del Conductor son «Lo que no hay» y «Tus pedidos en espera» (no «Compras en curso» ni «Pedidos por entregar» de toda la empresa)', await hasta(t.page, () => { const x = document.getElementById('sumInventario').innerText; return /Lo que no hay/.test(x) && /Tus pedidos en espera/.test(x) && !/Compras en curso|Pedidos por entregar/.test(x); }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '46b-bodega-conductor.png'), fullPage: true });
  await t.page.setViewportSize({ width: 360, height: 800 }); await esp(300);
  await t.page.screenshot({ path: path.join(CAPTURAS, '46c-bodega-conductor-360px.png'), fullPage: true });
  log('en 360 px la Bodega del Conductor no se sale de la pantalla', await t.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await t.page.setViewportSize({ width: 412, height: 860 });
  // Una compra que él pidió antes (cuando todavía podía): se sigue viendo, y la autorizan la Coordinadora y el Gerente general como siempre. Se pone directo en la base para seguir la prueba.
  await t.page.evaluate(() => { const h = new Date().toISOString(), hoy = h.slice(0, 10);
    return window.nube.lote([['set', 'compras', 'co-llanta-oscar', { que: 'Llanta de repuesto para el ABC 123', cantidad: 1, unidad: 'unidades', categoria: 'Otro', valorAprox: 450000, paraQue: 'La de repuesto está lisa (Proyecto Costa Norte)', proyecto: 'Proyecto Costa Norte', proveedorSug: '',
      lineas: [{ que: 'Llanta de repuesto para el ABC 123', cantidad: 1, unidad: 'unidades', valor: 450000, articuloId: '' }], cotizaciones: [], pide: 'Oscar Farfán', pideRol: 'conductor', autoriza: '', autorizaJefe: '', estado: 'pedido', proveedor: '', valorReal: 0, fechaPedido: hoy, fechaCompra: '', entregadoA: '', motivoRechazo: '',
      articuloId: '', factura: '', revisada: false, pideUid: window.nube.uid(), pideCorreo: window.nube.correo(), creadoEn: h, historial: [{ fecha: h, texto: 'Pidió la compra', por: 'Oscar Farfán' }] }],
      ['set', 'avisos', 'av-llanta-oscar', { para: 'coordcompras', titulo: 'Compra por autorizar', texto: 'Oscar Farfán pide comprar Llanta de repuesto para el ABC 123 por $ 450.000.', en: h, modulo: 'inventario', leido: {}, deUid: window.nube.uid() }]]); });
  log('Carlos pide una compra: queda por autorizar, con su rol, y aviso para la Coordinadora de compras', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); const c = Object.values(d.compras).find(x => x.que === 'Llanta de repuesto para el ABC 123'); return c && c.estado === 'pedido' && c.pideRol === 'conductor' && c.historial.length === 1 && Object.values(d.avisos).some(a => a.para === 'coordcompras' && /Llanta de repuesto/.test(a.texto)); }));
  log('la compra aparece en «Tus compras pedidas»', await hasta(t.page, () => /Tus compras pedidas \(1\)/.test(document.getElementById('invContenido').textContent)));
  log('como ya tiene una compra suya de antes, ahora sí sale la parte «Compras» (solo para leerla: sigue sin «Pedir una compra»)', await t.page.evaluate(() => [...document.querySelectorAll('#invSecciones [data-sec]')].some(b => b.dataset.sec === 'compras') && document.getElementById('btnPedirCompra').hidden));
  await t.page.click('#btnPedirMaterial');
  await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.click('#acPrimario');
  log('Pedir material sin decir para qué no deja guardar', await hasta(t.page, () => !document.getElementById('acErr').hidden && /para qué/.test(document.getElementById('acErr').textContent)));
  await t.page.selectOption('#acArt', 'ar-018'); await t.page.fill('#acCant', '1'); await t.page.fill('#acPara', 'Revisar llantas de noche');
  await t.page.click('#acPrimario');
  log('Conductor pide una linterna: queda en sus pedidos', await hasta(t.page, () => document.getElementById('shAccion').hidden && /Tus pedidos de material \(2\)/.test(document.getElementById('invContenido').textContent)));
  const solNueva = await t.page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).solicitudes).find(s => s.paraQue === 'Revisar llantas de noche'));
  log('el pedido se guardó con quién lo pide y en espera', solNueva && solNueva.pide === 'Oscar Farfán' && solNueva.pideRol === 'conductor' && solNueva.estado === 'pendiente' && solNueva.articuloId === 'ar-018', JSON.stringify(solNueva));
  console.log('4a. Gerente general (Oscar: resumen simple y autoriza lo grande) y Administrador (Andrea: ve todo sin operar)');
  log('cambia a Oscar Muñoz (Gerente)', await cambiar(t.page, 'gerente'));
  await tocar(t.page, '.tab[data-vista="inicio"]');
  await esp(900);
  log('el Gerente general ve 1 cifra (compras que le toca autorizar), resumen simple sin Panorama', (await t.page.locator('#sumInicio .sum').count()) === 1 && (await cifra(t.page, 'sumInicio', 0)) === 1 && /Compras que te toca autorizar/.test(await texto(t.page, '#sumInicio')) && await t.page.evaluate(() => document.getElementById('inicioPanorama').hidden && !document.getElementById('inicioGerente').hidden), await texto(t.page, '#sumInicio'));
  log('el Gerente ve todos los módulos (ninguno con candado)', (await t.page.locator('#modulosLista .modulo.bloqueado').count()) === 0);
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('Inventario del Gerente: Resumen y Proyectos (sin Consultar, Proveedores, Existencias ni tablas)', await hasta(t.page, () => [...document.querySelectorAll('#invSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'resumen,proyectos'));
  log('el Gerente también pide material (botón «Pedir material» a la vista), igual que lo permiten las reglas', await t.page.locator('#btnPedirMaterial').isVisible());
  await tocar(t.page, '#invSecciones [data-sec="resumen"]');
  log('el Gerente general SÍ pide material (las reglas ya lo dejan) y además puede «Hacer una compra» (nace autorizada)', await t.page.locator('#btnPedirMaterial').isVisible() && await t.page.locator('#btnPedirCompra').isVisible() && (await texto(t.page, '#btnPedirCompraTxt')) === 'Hacer una compra');
  log('en el Resumen le toca autorizar solo los portátiles de Ángel (más de 5 millones, ya pasados por la Coordinadora): no la de Carlos ni la de Ana', await hasta(t.page, () => /Te toca a ti \(1\)/.test(document.getElementById('invContenido').textContent) && document.querySelectorAll('#invContenido [data-accion="autorizar"]').length === 1 && !!document.querySelector('#invContenido [data-accion="autorizar"][data-id="co-009"]') && /Cambiar el monto|El monto lo cambia el Gerente general/.test(document.getElementById('invContenido').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '04-inventario-gerente.png'), fullPage: true });
  await t.page.click('#invContenido [data-accion="autorizar"][data-id="co-009"]');
  await t.page.waitForSelector('#shAccion:not([hidden])'); await t.page.click('#acPrimario');
  log('el Gerente general autoriza los portátiles: pasa a Compras con aviso a Compras y a la Coordinadora', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); const c = d.compras['co-009']; return c.estado === 'autorizado' && c.autoriza === 'Oscar Muñoz' && c.autorizaJefe === 'Mauricio Giraldo' && c.historial.some(h => h.texto === 'El Gerente general autorizó la compra' && h.por === 'Oscar Muñoz') && Object.values(d.avisos).some(a => a.para === 'compras' && /autorizó comprar 2 unidades de Portátiles/.test(a.texto)) && Object.values(d.avisos).some(a => a.para === 'coordcompras' && /Gerente general autorizó la compra/.test(a.titulo)); }));
  await tocar(t.page, '.tab[data-vista="vehiculos"]');
  log('Vehículos del Gerente: solo Resumen (sin Consultar, Reportes ni listas)', await hasta(t.page, () => [...document.querySelectorAll('#vehSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'resumen'));

  log('cambia a Andrea Rincón (Administrador) para revisar todo a detalle sin operar', await cambiar(t.page, 'admin'));
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('el Administrador tiene Kits y Proyectos, sin botones para pedir material o compras', await hasta(t.page, () => [...document.querySelectorAll('#invSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'existencias,movimientos,solicitudes,compras,proveedores,resumen,consultar,proyectos,kits' && document.getElementById('btnPedirMaterial').hidden && document.getElementById('btnPedirCompra').hidden));
  await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  log('el Administrador ve las existencias sin botones de bodega', await hasta(t.page, () => document.querySelectorAll('#invContenido .card.art').length === Object.keys(JSON.parse(localStorage.getItem('__fb_datos')).articulos).length && !document.querySelector('#invContenido [data-accion="nuevoart"], #invContenido [data-accion="entrada"]')));
  await t.page.click('#invContenido [data-accion="verart"][data-id="ar-004"]');
  log('el detalle del artículo en solo ver no trae botones operativos (solo Kárdex y los controles del historial)', await hasta(t.page, () => !document.getElementById('shAccion').hidden && [...document.querySelectorAll('#acCampos [data-accion]')].every(x => ['kardex', 'historden', 'histotras'].includes(x.dataset.accion))));
  await t.page.keyboard.press('Escape');
  await tocar(t.page, '#invSecciones [data-sec="compras"]');
  log('el Administrador ve las compras a detalle pero no registra compras', await hasta(t.page, () => document.querySelectorAll('#invContenido [data-accion="vercompra"]').length > 0 && !document.querySelector('#invContenido [data-accion="sinaut"]')));
  await tocar(t.page, '#invSecciones [data-sec="solicitudes"]');
  log('el Administrador ve los pedidos de material de todos', await hasta(t.page, () => /Jorge Ibarra/.test(document.getElementById('invContenido').textContent) && !document.querySelector('#invContenido [data-accion="entregar"]')));

  await tocar(t.page, '.tab[data-vista="vehiculos"]');
  log('Vehículos del Administrador: Resumen, Consultar, Reportes, Carros, Novedades y Tanqueos, con el costo del mes', await hasta(t.page, () => [...document.querySelectorAll('#vehSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'resumen,consultar,reportes,carros,novedades,tanqueos' && /Costo de novedades este mes/.test(document.getElementById('vehContenido').textContent) && /Costo total de los carros este mes/.test(document.getElementById('vehContenido').textContent)), await texto(t.page, '#vehContenido'));
  await tocar(t.page, '#vehSecciones [data-sec="reportes"]');
  await t.page.selectOption('#vehContenido select[data-periodo-sel]', 'todo');
  await t.page.selectOption('#vehContenido select[data-agrupar-sel]', 'todo');   // «Todo junto»: se ven «Por carro» y «Por conductor»
  log('Reportes: por carro (7), por conductor y salidas con km recorridos', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent; return document.querySelectorAll('#vehContenido .card[data-accion="ver"]').length === 7 && /Por conductor/.test(x) && /Oscar Farfán/.test(x) && /Hernán Brito/.test(x) && /Salidas y llegadas \(42\)/.test(x) && /100 km en/.test(x) && /30 km en/.test(x) && !/todavía no llega/.test(x); }), await texto(t.page, '#vehContenido'));
  log('Reportes: trae el costo total de los carros y, en cada carro, el combustible, lo que rinde (ABC 123: 27,9 km por galón) y el total', await hasta(t.page, () => { const c = [...document.querySelectorAll('#vehContenido .card[data-accion="ver"]')], abc = c.find(x => /ABC 123/.test(x.textContent)); return /Costo total de los carros/.test(document.getElementById('vehContenido').textContent) && !!abc && /27,9 km por galón/.test(abc.textContent) && /Combustible \$/.test(abc.textContent) && /Total \$/.test(abc.textContent) && c.every(x => /Total \$/.test(x.textContent)); }), await texto(t.page, '#vehContenido'));
  await t.page.screenshot({ path: path.join(CAPTURAS, '06b-reportes-gerente.png'), fullPage: true });
  const [excelVeh] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#vehContenido [data-accion="excelveh"]')]);
  if (excelVeh) { const ruta = path.join(CAPTURAS, 'excel-vehiculos.xlsx'); await excelVeh.saveAs(ruta); const hs = await excelInfo(ruta); log('el Excel de vehículos tiene el mismo formato (título, negrillas, cuadros) en sus 6 hojas (con la de Reservas)', hs.length === 6 && hs.every(bienFormado), JSON.stringify(hs.map(h => [h.nombre, bienFormado(h)]))); }
  log('el Administrador descarga el Excel de vehículos', !!excelVeh && /^Vehiculos .*\.xlsx$/.test(excelVeh.suggestedFilename()), excelVeh ? excelVeh.suggestedFilename() : 'sin descarga');
  if (excelVeh) { const hs2 = await excelInfo(path.join(CAPTURAS, 'excel-vehiculos.xlsx')); log('el Excel de salidas y llegadas trae la revisión por grupos (críticos y otros, de la salida y de la llegada)', hs2.some(h => ['Críticos (salida)', 'Otros (salida)', 'Críticos (llegada)', 'Otros (llegada)'].every(c => h.titulos.includes(c))), JSON.stringify(hs2.map(h => h.titulos.join('|'))).slice(0, 300)); }
  if (excelVeh) {
    const hs3 = await excelInfo(path.join(CAPTURAS, 'excel-vehiculos.xlsx')), carros = hs3.find(h => h.nombre === 'Carros'), tan = hs3.find(h => h.nombre === 'Tanqueos');
    log('el Excel de Carros trae el costo de mantenimientos, de combustible y el total, y lo que rinde cada carro', !!carros && ['Costo mantenimientos', 'Costo combustible', 'Costo total', 'Km por galón', 'Costo combustible por km'].every(c => carros.titulos.includes(c)), carros && carros.titulos.join('|'));
    const iTot = carros ? carros.titulos.indexOf('Costo total') : -1, iNov = carros ? carros.titulos.indexOf('Costo novedades') : -1, iMtt = carros ? carros.titulos.indexOf('Costo mantenimientos') : -1, iCom = carros ? carros.titulos.indexOf('Costo combustible') : -1;
    log('en cada carro, el costo total del Excel es novedades + mantenimientos + combustible', !!carros && carros.filas.length === 7 && carros.filas.every(f => Number(f[iTot]) === Number(f[iNov]) + Number(f[iMtt]) + Number(f[iCom]) && Number(f[iCom]) > 0), carros && JSON.stringify(carros.filas.map(f => [f[0], f[iNov], f[iMtt], f[iCom], f[iTot]])));
    log('la hoja «Tanqueos» trae los 60 tanqueos con placa, galones, valor y lo que rindió (48), y marca 3 con consumo raro', !!tan && tan.filas.length === 60 && ['Fecha', 'Placa', 'Sede', 'Km', 'Galones', 'Valor', 'Km por galón', 'Consumo raro', 'Registró'].every(c => tan.titulos.includes(c)) && tan.filas.filter(f => f[tan.titulos.indexOf('Consumo raro')] === 'Sí').length === 3 && tan.filas.filter(f => f[tan.titulos.indexOf('Km por galón')] !== '').length === 48, tan && JSON.stringify(tan.filas.slice(0, 3)));
  }
  await tocar(t.page, '.tab[data-vista="equipos"]'); await esp(300);
  const [excelEq] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#btnExcelEq')]);
  if (excelEq) { const ruta = path.join(CAPTURAS, 'excel-equipos.xlsx'); await excelEq.saveAs(ruta); const hs = await excelInfo(ruta);
    log('el Excel de Equipos trae equipos y actas con el mismo formato, y sin cédulas ni firmas', /^Equipos .*\.xlsx$/.test(excelEq.suggestedFilename()) && hs.length === 2 && hs.every(bienFormado) && hs[0].filas.length >= 5 && !JSON.stringify(hs).match(/\b(1020304050|1030405060|1040506070|1050607080|1070809010|1080901020|1090111222|1090222333|1090333444|1090444555|1090555666|1090666777)\b|data:image/), JSON.stringify(hs.map(h => [h.nombre, bienFormado(h), h.filas.length]))); }
  else log('el Excel de Equipos se descarga', false);
  await tocar(t.page, '.tab[data-vista="reuniones"]'); await esp(300);
  const [excelReu] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#btnExcelReu')]);
  if (excelReu) { const ruta = path.join(CAPTURAS, 'excel-reuniones.xlsx'); await excelReu.saveAs(ruta); const hs = await excelInfo(ruta);
    log('el Excel de Reuniones trae reuniones y tareas con el mismo formato', /^Reuniones .*\.xlsx$/.test(excelReu.suggestedFilename()) && hs.length === 2 && hs.every(bienFormado) && hs[0].filas.length >= 4 && hs[1].filas.length >= 10, JSON.stringify(hs.map(h => [h.nombre, bienFormado(h), h.filas.length]))); }
  else log('el Excel de Reuniones se descarga', false);
  await tocar(t.page, '.tab[data-vista="vehiculos"]'); await esp(200);
  await tocar(t.page, '#vehSecciones [data-sec="novedades"]');
  log('el Administrador ve las novedades con su foto pero no puede revisarlas ni reportar', await hasta(t.page, () => document.querySelectorAll('#vehContenido .nov-foto').length === 23 && !document.querySelector('#vehContenido [data-accion="revisar"], #vehContenido [data-accion="novedad"]')));
  await tocar(t.page, '.tab[data-vista="inventario"]');

  console.log('4b. Compras (Luis): hace las compras');
  log('cambia a Fredy Torres (Compras)', await cambiar(t.page, 'compras'));
  log('Luis se queda en Inventario porque también lo puede ver', !(await t.page.locator('#vInventario').isHidden()));
  await tocar(t.page, '.tab[data-vista="inicio"]');
  await esp(900);
  log('Compras ve cuatro cifras en Inicio, incluida la de compras por cotizar', await hasta(t.page, () => {
    const cifras = [...document.querySelectorAll('#sumInicio .sum')];
    const de = etiqueta => cifras.find(x => x.textContent.includes(etiqueta));
    return cifras.length === 4 && Number(de('Compras por cotizar')?.querySelector('.num')?.textContent) === 0
      && Number(de('Compras autorizadas por hacer')?.querySelector('.num')?.textContent) === 3
      && !!de('Compras sin autorizar') && !!de('Tareas de reuniones para ti');
  }), await texto(t.page, '#sumInicio'));
  log('la insignia de Inventario dice 3 (las 3 compras autorizadas por hacer)', (await texto(t.page, '[data-badge="inventario"]')) === '3');
  await t.page.click('#btnAvisos');
  log('la campana muestra 4 avisos (resmas y jabón autorizados, los portátiles que autorizó el Gerente general y el de todos)', await hasta(t.page, () => document.querySelectorAll('#avisosLista .aviso-it').length === 4 && /portátiles/i.test(document.getElementById('avisosLista').textContent)));
  log('al abrirla la insignia queda en 0', await hasta(t.page, () => document.getElementById('badgeAvisos').hidden));
  await t.page.keyboard.press('Escape');
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('Luis tiene botones para comprar y ninguno para autorizar', await hasta(t.page, () => document.querySelectorAll('#invContenido [data-accion="comprar"]').length === 3 && !document.querySelector('#invContenido [data-accion="autorizar"]')));
  await t.page.click('#btnPedirCompra'); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('Compras «hace» una compra (no la pide) y le dice que la autoriza la Coordinadora de compras (y el Gerente general si pasa de 5 millones)', (await texto(t.page, '#btnPedirCompraTxt')) === 'Hacer una compra' && (await texto(t.page, '#acT')) === 'Hacer una compra' && /Mauricio G\./.test(await texto(t.page, '#acSub')) && /Gerente general/.test(await texto(t.page, '#acSub')) && /autorizar/.test(await texto(t.page, '#acPrimario')), await texto(t.page, '#acT'));
  // «¿Salir sin guardar?» en la hoja de compras
  const salirPregunta = () => hasta(t.page, () => !document.getElementById('shConfirmar').hidden && /Salir sin guardar/.test(document.getElementById('cfSi').textContent));
  await esp(100);
  await t.page.click('#acCerrar');
  log('sin escribir nada, Cancelar cierra la hoja de compras sin preguntar', await hasta(t.page, () => document.getElementById('shAccion').hidden && document.getElementById('shConfirmar').hidden));
  await t.page.click('#btnPedirCompra'); await t.page.waitForSelector('#shAccion:not([hidden])'); await esp(100);
  await t.page.fill('#acQue', 'Silla borrador');
  await t.page.click('#acCerrar');
  log('con algo escrito, Cancelar pregunta «¿Salir sin guardar?» y la hoja sigue abierta', await salirPregunta() && !(await t.page.evaluate(() => document.getElementById('shAccion').hidden)));
  await t.page.click('#cfNo');
  log('si dice Cancelar, la hoja sigue con lo escrito', await hasta(t.page, () => document.getElementById('shConfirmar').hidden && !document.getElementById('shAccion').hidden && document.getElementById('acQue').value === 'Silla borrador'));
  await t.page.keyboard.press('Escape');
  log('Escape también pregunta', await salirPregunta());
  await t.page.click('#cfSi');
  log('«Salir sin guardar» cierra la hoja y no crea ninguna compra', await hasta(t.page, () => document.getElementById('shAccion').hidden && document.getElementById('shConfirmar').hidden && !Object.values(JSON.parse(localStorage.getItem('__fb_datos')).compras).some(c => /Silla borrador/.test(JSON.stringify(c)))));
  await t.page.click('#btnPedirCompra'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.fill('#acQue', 'Silla de oficina'); await t.page.fill('#acCant', '1'); await t.page.fill('#acValor', '380000'); await t.page.fill('#acPara', 'La mía está rota');
  await t.page.click('#acPrimario');
  log('la compra de Luis queda por autorizar con aviso a la Coordinadora de compras', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); const c = Object.values(d.compras).find(x => x.que === 'Silla de oficina'); return c && c.estado === 'pedido' && c.pideRol === 'compras' && Object.values(d.avisos).some(a => a.para === 'coordcompras' && /Silla de oficina/.test(a.texto)); }));
  await t.page.click('#invContenido [data-accion="comprar"][data-id="co-009"]');
  await t.page.waitForSelector('#shAccion:not([hidden])'); await t.page.fill('#acProv', 'Tecnoguajira Suministros');
  const nProvAntes = Object.keys((await datosPv()).proveedores).length;
  log('al registrar una compra, el proveedor es un campo con sugerencias de los que ya hay (y deja escribir uno nuevo); uno que no está avisa que se agregará', await t.page.evaluate(n => { const inp = document.getElementById('acProv'); return inp.getAttribute('role') === 'combobox' && inp.dataset.comboDatalist === 'acProvLista' && document.querySelectorAll('#acProvLista option').length === n && /«Tecnoguajira Suministros» es nuevo: se agrega a Proveedores al guardar/.test(document.getElementById('acProvAy').textContent); }, nProvAntes));
  await t.page.click('#acPrimario');
  log('el proveedor nuevo se agregó solo a Proveedores (a nombre de Fredy, sin NIT todavía) y la compra queda ligada a él', await hasta(t.page, n => { const d = JSON.parse(localStorage.getItem('__fb_datos')), ps = Object.entries(d.proveedores), x = ps.find(([, p]) => p.nombre === 'Tecnoguajira Suministros'); return !!x && ps.length === n + 1 && x[1].por === 'Fredy Torres' && x[1].porRol === 'compras' && x[1].nit === '' && d.compras['co-009'].proveedorId === x[0] && d.compras['co-009'].proveedor === 'Tecnoguajira Suministros'; }, nProvAntes));
  log('Luis registra la compra de los portátiles: queda comprada y le avisa a Sofía para recibirla', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); const c = d.compras['co-009']; return c.estado === 'comprado' && c.valorReal > 0 && c.proveedor && c.historial.some(h => /Compró en/.test(h.texto) && h.por === 'Fredy Torres') && Object.values(d.avisos).some(a => a.para === 'asistente' && /hay que recibirla/.test(a.titulo)); }));
  await t.page.click('#invContenido [data-accion="comprar"][data-id="co-003"]');
  await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.setInputFiles('#acFoto', path.join(RAIZ, 'iconos', 'control-512.png'));
  log('la foto de la factura se achica y se ve antes de guardar', await hasta(t.page, () => !document.getElementById('acFotoVer').hidden && /^data:image\/jpeg/.test(document.getElementById('acFotoVer').src)));
  const nProvAntes2 = Object.keys((await datosPv()).proveedores).length;
  await t.page.fill('#acProv', 'papeleria  CENTRAL');
  log('al escribir un proveedor que ya existe (sin tilde y en mayúsculas) la app dice cuál es y su NIT', await hasta(t.page, () => /Es «Papelería Central», NIT 900000003-7\./.test(document.getElementById('acProvAy').textContent)), await texto(t.page, '#acProvAy'));
  await t.page.click('#acPrimario');
  log('la compra usa el proveedor de la lista (con su nombre bien escrito y su id) y no crea otro igual', await hasta(t.page, n => { const d = JSON.parse(localStorage.getItem('__fb_datos')), c = d.compras['co-003']; return c.estado === 'comprado' && c.proveedor === 'Papelería Central' && c.proveedorId === 'pv-papcentral' && Object.keys(d.proveedores).length === n; }, nProvAntes2));
  log('la compra guarda la foto de la factura', await hasta(t.page, () => /^data:image\/jpeg;base64,/.test(JSON.parse(localStorage.getItem('__fb_datos')).compras['co-003'].factura || '')));
  await tocar(t.page, '#invSecciones [data-sec="compras"]');
  log('Luis puede registrar una compra hecha sin autorización', await hasta(t.page, () => !!document.querySelector('#invContenido [data-accion="sinaut"]')));
  await tocar(t.page, '#invSecciones [data-sec="hacer"]');

  console.log('4c. La Coordinadora de compras autoriza');
  log('cambia a Mauricio Giraldo (Coordinador de compras)', await cambiar(t.page, 'coordcompras'));
  await tocar(t.page, '.tab[data-vista="inventario"]');
  await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  const coSilla = await t.page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fb_datos')).compras).find(([, c]) => c.que === 'Silla de oficina')[0]);
  const coLlanta = await t.page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fb_datos')).compras).find(([, c]) => /Llanta/.test(c.que))[0]);
  log('la Coordinadora tiene por autorizar las botas, el mouse de la Jefe, la llanta de Carlos y la silla de Luis', await hasta(t.page, ids => ids.every(i => document.querySelector(`#invContenido [data-accion="autorizar"][data-id="${i}"]`)), ['co-001', 'co-002', coLlanta, coSilla]));
  await t.page.click(`#invContenido [data-accion="autorizar"][data-id="${coLlanta}"]`);
  await t.page.waitForSelector('#shAccion:not([hidden])'); await t.page.click('#acPrimario');
  log('la Coordinadora autoriza la llanta: aviso a Luis para comprarla y a Carlos', await hasta(t.page, i => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.compras[i].estado === 'autorizado' && d.compras[i].autoriza === 'Mauricio Giraldo' && d.compras[i].autorizaJefe === 'Mauricio Giraldo' && Object.values(d.avisos).some(a => a.para === 'compras' && /Llanta/.test(a.texto)) && Object.values(d.avisos).some(a => a.para === 'conductor' && /autorizó tu compra/.test(a.texto)); }, coLlanta));
  await t.page.click('#invContenido [data-accion="rechazar"][data-id="co-001"]');
  await t.page.waitForSelector('#shAccion:not([hidden])'); await t.page.click('#acPrimario');
  log('rechazar sin motivo no deja guardar', await hasta(t.page, () => !document.getElementById('acErr').hidden));
  await t.page.keyboard.press('Escape');

  console.log('4d. Bodega (Sofía)');
  log('cambia a Andrés Beltrán (Bodega)', await cambiar(t.page, 'asistente'));
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('Andrés (Bodega Bogotá) abre filtrado en su sede (Bogotá) y puede cambiar a «Todas las bodegas»', await hasta(t.page, () => document.querySelector('#invContenido select[data-sub-sel="bodHacer"]')?.value === 'Bogotá'));
  await t.page.selectOption('#invContenido select[data-sub-sel="bodHacer"]', 'todas');
  log('Sofía ve sus tareas con botones (pedir, entregar, recibir) y ya no compra', await hasta(t.page, () => ['pedir', 'entregar', 'recibir'].every(a => document.querySelector(`#invContenido [data-accion="${a}"]`)) && !document.querySelector('#invContenido [data-accion="comprar"]')));
  const art = id => t.page.evaluate(i => JSON.parse(localStorage.getItem('__fb_datos')).articulos[i].cantidad, id);
  const existencia = id => t.page.evaluate(i => {
    const d = JSON.parse(localStorage.getItem('__fb_datos')), a = d.articulos[i], c = d.existenciasProyecto[i];
    return !!c && c.cantidad === a.cantidad && c.hay === (a.cantidad > 0)
      && c.nombre === a.nombre && c.codigo === (a.codigo || '') && !('costo' in c);
  }, id);
  const chal0 = await art('ar-003');
  const solChal = await t.page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fb_datos')).solicitudes).find(([, s]) => s.estado === 'pendiente' && s.articuloId === 'ar-003')[0]);
  await t.page.click(`#invContenido [data-accion="entregar"][data-id="${solChal}"]`);
  await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.fill('#acCant', '999'); await t.page.click('#acPrimario');
  log('entregar más de lo que hay no deja guardar', await hasta(t.page, () => !document.getElementById('acErr').hidden && /Solo hay/.test(document.getElementById('acErr').textContent)));
  await t.page.fill('#acCant', '2'); await t.page.click('#acPrimario');
  log('entregar 2 chalecos resta 2 de la bodega', await hasta(t.page, x => JSON.parse(localStorage.getItem('__fb_datos')).articulos['ar-003'].cantidad === x, chal0 - 2), String(await art('ar-003')));
  log('La entrega actualiza las existencias sin precio', await existencia('ar-003'));
  const mov = await t.page.evaluate(i => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).movimientos).find(m => m.solicitudId === i), solChal);
  log('la entrega deja su movimiento (quién, a quién y saldo)', mov && mov.tipo === 'salida' && mov.persona === 'Oscar Farfán' && mov.por === 'Andrés Beltrán' && mov.saldo === chal0 - 2, JSON.stringify(mov));
  log('el pedido de Carlos queda entregado y le llega un aviso', await t.page.evaluate(i => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.solicitudes[i].estado === 'entregada' && Object.values(d.avisos).some(a => a.para === 'conductor' && /entregó/.test(a.texto)); }, solChal));
  log('cuando no alcanza, lo dice y ofrece entregar lo que hay', /No alcanza/.test(await texto(t.page, '#invContenido')) && /Entregar lo que hay \(6\)/.test(await texto(t.page, '#invContenido')));
  const hdmi0 = await art('ar-010');
  const hdmiCosto0 = await t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')).articulos['ar-010'].costo);
  await t.page.click('#invContenido [data-accion="recibir"][data-id="co-005"]');
  await t.page.waitForSelector('#shAccion:not([hidden])'); await t.page.click('#acPrimario');
  const cant5 = await t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')).compras['co-005'].cantidad);
  const sumo = await hasta(t.page, x => JSON.parse(localStorage.getItem('__fb_datos')).articulos['ar-010'].cantidad === x, hdmi0 + cant5);
  const est5 = await t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')).compras['co-005'].estado);
  log('recibir en bodega suma lo comprado y cierra la compra', sumo && est5 === 'recibido', `${hdmi0} + ${cant5} -> ${await art('ar-010')} (${est5})`);
  // Kárdex con plata: costo promedio ponderado
  const costoEsperado = Math.round((hdmi0 * hdmiCosto0 + cant5 * Math.round(152000 / cant5)) / (hdmi0 + cant5));
  log('al recibir la compra, el costo del artículo pasa a ser el promedio (lo que había y lo que entró a $30.400 c/u)', await hasta(t.page, x => JSON.parse(localStorage.getItem('__fb_datos')).articulos['ar-010'].costo === x, costoEsperado), `${hdmiCosto0} -> ${await t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')).articulos['ar-010'].costo)} (esperado ${costoEsperado})`);
  log('el movimiento de la entrada guarda el costo de cada unidad, su valor y lo que valía lo que quedó', await t.page.evaluate(([n, cp, x]) => { const m = Object.values(JSON.parse(localStorage.getItem('__fb_datos')).movimientos).find(q => q.compraId === 'co-005'); return !!m && m.costoUnit === 30400 && m.valor === 152000 && m.valorSaldo === Math.round(m.saldo * x); }, [cant5, hdmiCosto0, costoEsperado]));
  // El ejemplo del plan con números redondos: 10 a $1.000, llegan 5 a $1.300 → $1.100; sale 3 → $3.300; quedan 12 por $13.200.
  await t.page.evaluate(() => window.nube.lote([
    ['set', 'articulos', 'ar-kx', { nombre: 'Prueba de kárdex', categoria: 'Otro', unidad: 'unidades', cantidad: 10, minimo: 1, maximo: 50, ubicacion: 'Estante Z9', costo: 1000, proveedor: '', bodega: 'Riohacha' }],
    ['set', 'compras', 'co-kx', { que: 'Prueba de kárdex', cantidad: 5, unidad: 'unidades', categoria: 'Otro', valorAprox: 6500, paraQue: 'Prueba', pide: 'Andrés Beltrán', pideRol: 'asistente', autoriza: 'Mauricio Giraldo', autorizaJefe: 'Mauricio Giraldo', estado: 'comprado', proveedor: 'Ferretería El Faro', valorReal: 6500, fechaPedido: '2026-01-01', fechaCompra: '2026-01-02', entregadoA: '', motivoRechazo: '', articuloId: 'ar-kx', factura: '', revisada: false, historial: [] }]]));
  await t.page.click('#invContenido [data-accion="recibir"][data-id="co-kx"]');
  await t.page.waitForSelector('#shAccion:not([hidden])'); await t.page.click('#acPrimario');
  log('10 a $1.000 y llegan 5 a $1.300: el costo promedio queda en $1.100 y hay 15', await hasta(t.page, () => { const a = JSON.parse(localStorage.getItem('__fb_datos')).articulos['ar-kx']; return a.cantidad === 15 && a.costo === 1100; }));
  log('Recibir la compra actualiza las existencias sin precio', await existencia('ar-kx'));
  await tocar(t.page, '#invSecciones [data-sec="movimientos"]');
  await t.page.click('#invContenido [data-accion="salida"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.selectOption('#acBod', 'Riohacha'); await t.page.selectOption('#acArt', 'ar-kx'); await t.page.fill('#acCant', '3'); await t.page.selectOption('#acMotivoMov', 'dano'); await t.page.fill('#acNota', 'Se dañaron en la prueba'); await t.page.click('#acPrimario');
  log('sale 3: el movimiento vale $3.300 y lo que queda (12) vale $13.200', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')), ms = Object.values(d.movimientos).filter(m => m.articuloId === 'ar-kx'); const s = ms.find(m => m.tipo === 'salida'), e = ms.find(m => m.motivo === 'compra'); return !!s && s.costoUnit === 1100 && s.valor === 3300 && s.saldo === 12 && s.valorSaldo === 13200 && !!e && e.costoUnit === 1300 && e.valor === 6500 && e.valorSaldo === 16500 && d.articulos['ar-kx'].costo === 1100; }));
  await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  await t.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'todas');
  await t.page.locator('#invContenido [data-accion="verart"][data-id="ar-kx"]').click(); await hasta(t.page, () => !!document.querySelector('#acCampos [data-accion="kardex"]'));
  await t.page.click('#acCampos [data-accion="kardex"]');
  log('el kárdex en pantalla muestra costo por unidad, valor y lo que valía lo que quedó', await hasta(t.page, () => { const x = document.getElementById('acCampos').textContent; return /Kárdex: Prueba de kárdex/.test(document.getElementById('acT').textContent) && /Hay 12 unidades, que valen \$\s?13\.200/.test(document.getElementById('acSub').textContent) && /\$\s?3\.300/.test(x) && /a \$\s?1\.100 c\/u/.test(x) && /\$\s?13\.200/.test(x) && /\$\s?16\.500/.test(x); }), await texto(t.page, '#acSub'));
  await t.page.screenshot({ path: path.join(CAPTURAS, '17-karde-con-plata.png') });
  const [descKP] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#acCampos [data-accion="excelkardex"]')]);
  if (descKP) { const ruta = path.join(CAPTURAS, 'excel-kardex-plata.xlsx'); await descKP.saveAs(ruta); const hs = await excelInfo(ruta); log('el Excel del kárdex trae costo unitario, valor y valor que quedó', hs.length === 1 && ['Costo unitario', 'Valor', 'Valor que quedó'].every(c => hs[0].titulos.includes(c)), JSON.stringify(hs.map(h => h.titulos))); }
  await t.page.keyboard.press('Escape');
  // Se quita lo que se creó para esta prueba.
  await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return window.nube.lote([['borrar', 'articulos', 'ar-kx'], ['borrar', 'compras', 'co-kx']].concat(Object.entries(d.movimientos).filter(([, m]) => m.articuloId === 'ar-kx').map(([id]) => ['borrar', 'movimientos', id]))); });
  await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  // «Pedir compra de todo lo bajo»
  const nBajos = await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')), abiertas = ['pedido', 'por-gerente', 'autorizado', 'comprado']; const enCurso = id => Object.values(d.compras).some(c => abiertas.includes(c.estado) && (c.articuloId === id || (c.lineas || []).some(l => l.articuloId === id))); return Object.entries(d.articulos).filter(([id, a]) => a.cantidad <= a.minimo && !enCurso(id)).length; });
  log('con varios artículos por reponer sale el botón «Pedir compra de todo lo bajo (N)», con N igual a los que están agotados o bajos y sin compra en curso', nBajos >= 2 && await hasta(t.page, n => !!document.querySelector('#invContenido [data-accion="pedirbajo"]') && new RegExp(`Pedir compra de todo lo bajo \\(${n}\\)`).test(document.querySelector('#invContenido [data-accion="pedirbajo"]').textContent), nBajos), `${nBajos} artículos por reponer; botón: ${await t.page.evaluate(() => (document.querySelector('#invContenido [data-accion="pedirbajo"]') || {}).textContent)}`);
  await t.page.click('#invContenido [data-accion="pedirbajo"]'); await t.page.waitForSelector('#shAccion:not([hidden])'); await esp(150);
  const esperadas = Math.min(nBajos, 100);
  log('abre una sola compra con los artículos más urgentes ya puestos (el agotado primero, con su cantidad y su valor)', await hasta(t.page, n => { const extras = [...document.querySelectorAll('#acExtra .linea-extra')]; const ids = [document.getElementById('acArt').value].concat(extras.map(f => f.querySelector('[data-lx="art"]').value)); return ids.length === n && ids.every(Boolean) && new Set(ids).size === n && (a => !a.some(x => x.cantidad === 0) || a[0].cantidad === 0)(ids.map(i => JSON.parse(localStorage.getItem('__fb_datos')).articulos[i])) && extras.every(f => Number(f.querySelector('[data-lx="cant"]').value) >= 1 && Number(f.querySelector('[data-lx="val"]').value) > 0) && Number(document.getElementById('acCant').value) >= 1; }, esperadas));
  await t.page.screenshot({ path: path.join(CAPTURAS, '18b-pedir-todo-bajo.png'), fullPage: true });
  await t.page.click('#acCerrar');
  log('si no se toca nada, Cancelar cierra sin preguntar', await hasta(t.page, () => document.getElementById('shAccion').hidden && document.getElementById('shConfirmar').hidden));
  await t.page.click('#invContenido [data-accion="pedir"][data-id="ar-016"]');
  await t.page.waitForSelector('#shAccion:not([hidden])'); await t.page.click('#acPrimario');
  log('pedir compra del café crea la compra por autorizar y quita la tarea', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return Object.values(d.compras).some(c => c.articuloId === 'ar-016' && c.estado === 'pedido') && !document.querySelector('#invContenido [data-accion="pedir"][data-id="ar-016"]'); }));
  const nBajos2 = await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')), abiertas = ['pedido', 'por-gerente', 'autorizado', 'comprado']; const enCurso = id => Object.values(d.compras).some(c => abiertas.includes(c.estado) && (c.articuloId === id || (c.lineas || []).some(l => l.articuloId === id))); return Object.entries(d.articulos).filter(([id, a]) => a.cantidad <= a.minimo && !enCurso(id)).length; });
  if (nBajos2 >= 2) {
    await t.page.click('#invContenido [data-accion="pedirbajo"]'); await t.page.waitForSelector('#shAccion:not([hidden])'); await esp(150);
    await t.page.click('#acPrimario');
    log('«Pedir todo lo bajo» guarda UNA compra con una línea por artículo (hasta 5) y quita esas tareas', await hasta(t.page, ([n, antes]) => { const d = JSON.parse(localStorage.getItem('__fb_datos')); const cs = Object.values(d.compras).filter(c => c.estado === 'pedido' && Array.isArray(c.lineas) && c.lineas.length > 1 && c.paraQue.startsWith('Reponer la bodega')); const c = cs[0]; return !!c && c.lineas.length === Math.min(n, 5) && c.lineas.every(l => l.articuloId && l.cantidad >= 1 && l.valor > 0) && c.valorAprox === c.lineas.reduce((s, l) => s + l.valor, 0) && document.querySelectorAll('#invContenido [data-accion="pedir"]').length < antes; }, [nBajos2, await t.page.locator('#invContenido [data-accion="pedir"]').count()]));
  }
  await t.page.click('#invContenido [data-accion="recibir"][data-id="co-009"]');
  await t.page.waitForSelector('#shAccion:not([hidden])'); await t.page.click('#acPrimario');
  log('Sofía recibe los portátiles que compró Luis y le avisa a Ángel', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.compras['co-009'].estado === 'recibido' && Object.values(d.avisos).some(a => a.para === 'soporte' && /Llegó tu compra/.test(a.titulo)); }));
  // Entrada y salida
  await tocar(t.page, '#invSecciones [data-sec="movimientos"]');
  const guantes0 = await art('ar-004');
  await t.page.click('#invContenido [data-accion="entrada"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('«Registrar entrada» primero pregunta qué entra: una devolución o una compra que llegó', await t.page.evaluate(() => /¿Qué está entrando a la bodega\?/.test(document.getElementById('acSub').textContent) && !!document.querySelector('#acCampos [data-accion="entdev"]') && !!document.querySelector('#acCampos [data-accion="entcompra"]') && document.getElementById('acPrimario').hidden));
  await t.page.screenshot({ path: path.join(CAPTURAS, '26-entrada-paso1.png') });
  await t.page.click('#acCampos [data-accion="entcompra"]'); await esp(300);
  await t.page.screenshot({ path: path.join(CAPTURAS, '26b-entrada-compras.png') });
  log('«Llegó una compra» lista las compras ya hechas que faltan por recibir, con su botón «Recibir»', await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')), n = Object.values(d.compras).filter(c => c.estado === 'comprado').length, tit = document.getElementById('acT').textContent, cards = document.querySelectorAll('#acCampos [data-accion="recibir"]').length; return tit === 'Llegó una compra' && cards === n; }));
  if (await t.page.$('#acCampos [data-accion="recibir"]')) {
    await t.page.click('#acCampos [data-accion="recibir"]'); await esp(300);
    log('«Recibir» abre el formulario de esa compra (cuánto llegó), igual que desde «Qué hay que hacer»', await t.page.evaluate(() => /Recibir|Marcar como recibida/.test(document.getElementById('acT').textContent) && !document.getElementById('acPrimario').hidden));
  }
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAccion').hidden);
  await t.page.click('#invContenido [data-accion="entrada"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.click('#acCampos [data-accion="entdev"]'); await t.page.waitForSelector('#acPersona');
  await t.page.selectOption('#acArt', 'ar-004'); await t.page.fill('#acCant', '3'); await t.page.fill('#acPersona', 'Paola Ríos');
  await t.page.click('#acPrimario');
  log('una devolución suma a la bodega', await hasta(t.page, x => JSON.parse(localStorage.getItem('__fb_datos')).articulos['ar-004'].cantidad === x, guantes0 + 3));
  log('La entrada actualiza las existencias sin precio', await existencia('ar-004'));
  await t.page.click('#invContenido [data-accion="salida"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.selectOption('#acArt', 'ar-004'); await t.page.fill('#acCant', '1'); await t.page.selectOption('#acMotivoMov', 'dano');
  await t.page.click('#acPrimario');
  log('daño o pérdida pide la nota', await hasta(t.page, () => !document.getElementById('acErr').hidden && /nota/.test(document.getElementById('acErr').textContent)));
  await t.page.fill('#acNota', 'Se rompieron en campo'); await t.page.click('#acPrimario');
  log('la salida por daño resta y le avisa a la Jefe', await hasta(t.page, x => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.articulos['ar-004'].cantidad === x && Object.values(d.avisos).some(a => a.para === 'jefe' && /daño o pérdida/.test(a.texto)); }, guantes0 + 2));
  log('La salida actualiza las existencias sin precio', await existencia('ar-004'));
  // Conteo físico: por bodega, a ciegas y con borrador en el teléfono
  await tocar(t.page, '#invSecciones [data-sec="conteo"]');
  await t.page.click('#invContenido [data-accion="conteo"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('el conteo empieza escogiendo la bodega y la categoría, y dice cuándo fue el último ajuste de cada una', await hasta(t.page, () => !!document.getElementById('acBod') && document.querySelectorAll('#acBod option').length === 3 && !!document.getElementById('acCat') && /Último ajuste por conteo: Riohacha: .*Guamal: .*Bogotá: /.test(document.getElementById('acCampos').textContent)));
  await t.page.selectOption('#acBod', 'Bogotá');
  log('al escoger Bogotá, las categorías son exactamente las de los artículos de esa bodega', await t.page.evaluate(() => { const d = Object.values(JSON.parse(localStorage.getItem('__fb_datos')).articulos).filter(a => a.bodega === 'Bogotá').map(a => a.categoria).filter(Boolean); const esperadas = ['Todas las categorías'].concat(Array.from(new Set(d)).sort((x, y) => x.localeCompare(y))); const o = [...document.querySelectorAll('#acCat option')].map(x => x.textContent); return JSON.stringify(o) === JSON.stringify(esperadas) && o.length >= 3; }));
  await t.page.click('#acPrimario');
  log('solo salen los artículos de Bogotá con su estante, y no dicen cuánto cree la app que hay (a ciegas)', await hasta(t.page, () => { const f = [...document.querySelectorAll('#acCampos .conteo-f')]; const x = document.getElementById('acCampos').textContent; return f.length >= 3 && !!document.getElementById('cn-ar-017') && !document.getElementById('cn-ar-003') && /Estante D2/.test(x) && !/La app dice/.test(x) && f.every(r => r.querySelector('input').placeholder === 'Contado'); }));
  const vasos0 = await art('ar-017');
  await t.page.fill('#cn-ar-017', String(vasos0 - 2));
  log('lo que se escribe queda guardado en el teléfono (borrador)', await t.page.evaluate(() => { const j = JSON.parse(localStorage.getItem('conteo.Bogotá') || 'null'); return !!j && j.vals['ar-017'] != null; }));
  await t.page.click('#acCerrar');
  log('cerrar el conteo a medias no pregunta nada, porque el borrador queda guardado', await hasta(t.page, () => document.getElementById('shAccion').hidden && document.getElementById('shConfirmar').hidden));
  await t.page.click('#invContenido [data-accion="conteo"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.selectOption('#acBod', 'Bogotá');
  log('al volver avisa «Tienes un conteo sin terminar de Bogotá»', await hasta(t.page, () => /Tienes un conteo sin terminar de Bogotá \(1 cantidad escrita/.test(document.getElementById('acBorrador').textContent)));
  await t.page.evaluate(() => localStorage.setItem('conteo.Guamal', JSON.stringify({ vals: { x: '5' }, en: new Date(Date.now() - 3 * 86400000).toISOString() })));
  await t.page.selectOption('#acBod', 'Guamal');
  log('un borrador de conteo de hace 3 días no se ofrece: se descarta solo', await hasta(t.page, () => !document.getElementById('acBorrador').textContent.trim()) && await t.page.evaluate(() => localStorage.getItem('conteo.Guamal') === null));
  await t.page.selectOption('#acBod', 'Bogotá');
  await t.page.click('#acPrimario');
  log('y al empezar sigue donde iba: la cantidad escrita está en su lugar', await hasta(t.page, n => !!document.getElementById('cn-ar-017') && document.getElementById('cn-ar-017').value === String(n), vasos0 - 2));
  await t.page.click('#acPrimario');
  log('«Revisar» muestra lo contado, lo que decía la app y la diferencia (-2) solo en ese momento', await hasta(t.page, n => { const r = document.querySelector('#acCampos .conteo-r.difiere'); return !!r && /Vasos desechables/.test(r.textContent) && /-2/.test(r.querySelector('.cr-d').textContent) && r.querySelectorAll('.cr-v b')[1].textContent === String(n); }, vasos0));
  await t.page.screenshot({ path: path.join(CAPTURAS, '16-conteo-revisar.png') });
  await t.page.click('#acCampos [data-accion="volverconteo"]');
  log('«Volver a contar» regresa a los números escritos', await hasta(t.page, n => !!document.getElementById('cn-ar-017') && document.getElementById('cn-ar-017').value === String(n), vasos0 - 2));
  await t.page.click('#acPrimario'); await t.page.click('#acPrimario');
  log('el conteo con diferencia pide el motivo', await hasta(t.page, () => !document.getElementById('acErr').hidden && /motivo/.test(document.getElementById('acErr').textContent)));
  await t.page.evaluate(n => window.nube.lote([['update', 'articulos', 'ar-017', { cantidad: n }]]), vasos0 + 5);
  await t.page.fill('#acMotivo', 'Se usaron en la reunión'); await t.page.click('#acPrimario');
  log('si mientras se revisa cambia la cantidad de un artículo, avisa y vuelve a mostrar la revisión sin guardar', await hasta(t.page, n => !document.getElementById('acErr').hidden && /cambió la cantidad/.test(document.getElementById('acErr').textContent) && document.querySelector('#acCampos .conteo-r.difiere').querySelectorAll('.cr-v b')[1].textContent === String(n), vasos0 + 5));
  await t.page.fill('#acMotivo', 'Se usaron en la reunión'); await t.page.click('#acPrimario');
  log('el conteo ajusta la cantidad y deja el ajuste con lo que había al revisar', await hasta(t.page, x => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.articulos['ar-017'].cantidad === x && Object.values(d.movimientos).some(m => m.tipo === 'ajuste' && m.motivo === 'conteo' && m.articuloId === 'ar-017' && m.cantidad === -7 && m.saldo === x); }, vasos0 - 2));
  log('al guardar el conteo se borra el borrador del teléfono', await t.page.evaluate(() => localStorage.getItem('conteo.Bogotá') === null));
  log('el artículo contado con diferencia también queda con la fecha de hoy como su último conteo', await hasta(t.page, () => window.App.S.datos.articulos.find(a => a.id === 'ar-017').ultimoConteo === window.App.hoyISO()));
  // Artículo nuevo
  await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  await t.page.click('#invContenido [data-accion="nuevoart"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.fill('#acNom', 'Guantes de nitrilo talla M'); await t.page.selectOption('#acUni', 'cajas'); await t.page.fill('#acCantIni', '4'); await t.page.fill('#acMin', '5'); await t.page.fill('#acMax', '3'); await t.page.fill('#acCosto', '18000');
  await t.page.click('#acPrimario');
  log('el máximo menor que el mínimo no deja guardar', await hasta(t.page, () => /máximo debe ser mayor/.test(document.getElementById('acErr').textContent)));
  await t.page.fill('#acMax', '12'); await t.page.click('#acPrimario');
  log('el artículo nuevo entra a la bodega con su movimiento inicial (y sale bajo del mínimo)', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); const a = Object.entries(d.articulos).find(([, x]) => x.nombre === 'Guantes de nitrilo talla M'); return a && a[1].cantidad === 4 && Object.values(d.movimientos).some(m => m.articuloId === a[0] && m.motivo === 'inicial') && /Guantes de nitrilo talla M/.test(document.getElementById('invContenido').textContent); }));
  log('El artículo nuevo nace con sus existencias sin precio', await t.page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('__fb_datos'));
    const id = Object.keys(d.articulos).find(k => d.articulos[k].nombre === 'Guantes de nitrilo talla M');
    const c = d.existenciasProyecto[id];
    return !!c && c.cantidad === 4 && !('costo' in c);
  }));
  await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  await t.page.screenshot({ path: path.join(CAPTURAS, '05-inventario-sofia.png'), fullPage: true });
  console.log('4d. Compras con varias líneas, monto del Gerente general en dos pasos, sobrecosto, kárdex');
  const IMGP = path.join(RAIZ, 'iconos', 'control-512.png');
  const dI = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')));
  const compraPor = async q => Object.entries((await dI()).compras).map(([id, c]) => Object.assign({ id }, c)).find(c => q(c));
  const abrirHojaInv = async sel => { await t.page.click(sel); return hasta(t.page, () => !document.getElementById('shAccion').hidden); };
  const enviarHoja = async () => { await t.page.click('#acPrimario'); return hasta(t.page, () => document.getElementById('shAccion').hidden); };
  log('cambia a Fredy Torres (Compras)', await cambiar(t.page, 'compras'));
  await tocar(t.page, '.tab[data-vista="inventario"]');
  await abrirHojaInv('#btnPedirCompra');
  await t.page.fill('#acQue', 'Taladro percutor'); await t.page.fill('#acCant', '2'); await t.page.fill('#acValor', '4700000');
  await t.page.click('#acCampos [data-accion="masLinea"]');
  log('«¿Va a la bodega?» empieza en No y no muestra la lista de artículos hasta decir Sí', await t.page.evaluate(() => document.getElementById('lxVa0').value === 'no' && document.getElementById('lxBox0').hidden && document.getElementById('acArtBox').hidden));
  await t.page.selectOption('#lxVa0', 'si'); await t.page.selectOption('#lxArt0', 'ar-009');
  await t.page.fill('#lxCant0', '10'); await t.page.fill('#lxVal0', '1300000');
  await t.page.fill('#acProvSug', 'Ferretería El Faro'); await t.page.fill('#acPara', 'Para la cuadrilla de campo');
  await t.page.setInputFiles('#acCot', [IMGP, IMGP]);
  log('las cotizaciones se achican y se ven antes de guardar (2 fotos)', await hasta(t.page, () => document.querySelectorAll('#acCotVer img').length === 2 && /^data:image\/jpeg/.test(document.querySelector('#acCotVer img').src)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '09b-compra-varias-lineas.png'), fullPage: true });
  await t.page.fill('#lxVal0', '');
  await t.page.click('#acPrimario');
  log('una línea sin valor no deja guardar y dice cuál', await hasta(t.page, () => !document.getElementById('acErr').hidden && /valor total de cada artículo/.test(document.getElementById('acErr').textContent)));
  await t.page.fill('#lxVal0', '1300000');
  log('guarda la compra de 2 artículos', await enviarHoja());
  const cv = await compraPor(c => c.que === 'Taladro percutor y 1 más');
  log('la compra queda con sus 2 líneas, el total de 6.000.000, las 2 cotizaciones y la marca de quien la pidió', cv && cv.lineas.length === 2 && cv.valorAprox === 6000000 && cv.cotizaciones.length === 2 && cv.proveedorSug === 'Ferretería El Faro' && cv.estado === 'pedido' && cv.articuloId === '' && cv.lineas[1].articuloId === 'ar-009' && !!cv.pideUid, JSON.stringify(cv && { q: cv.que, n: cv.lineas && cv.lineas.length, v: cv.valorAprox, e: cv.estado }));
  await tocar(t.page, '#invSecciones [data-sec="compras"]');
  log('en Compras sale «2 artículos»', await hasta(t.page, () => /2 artículos/.test(document.getElementById('invContenido').textContent)));

  log('cambia a Mauricio Giraldo (Coordinador de compras)', await cambiar(t.page, 'coordcompras'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  await abrirHojaInv(`#invContenido [data-accion="autorizar"][data-id="${cv.id}"]`);
  log('al autorizar, la Coordinadora ve cada artículo con su precio, el total, a quién se compra, las cotizaciones y el monto del Gerente', await t.page.evaluate(() => { const x = document.getElementById('acCampos').textContent; return /Taladro percutor/.test(x) && /Juego|Cinta aislante|Quede|Total aprox/.test(x) && /Ferretería El Faro/.test(x) && /Cotizaciones \(2\)/.test(x) && /Monto del Gerente/.test(x) && /pasa al Gerente general/.test(x) && document.querySelectorAll('#acCampos .cot-mini img').length === 2; }), await texto(t.page, '#acCampos'));
  await t.page.screenshot({ path: path.join(CAPTURAS, '09c-autorizar-detalle.png'), fullPage: true });
  log('el botón dice «Autorizar y pasar al Gerente general»', (await texto(t.page, '#acPrimario')).includes('Autorizar y pasar al Gerente general'));
  await enviarHoja();
  const cv2 = await (async () => { await hasta(t.page, id => JSON.parse(localStorage.getItem('__fb_datos')).compras[id].estado === 'por-gerente', cv.id); return compraPor(c => c.id === cv.id); })();
  log('la compra de 6.000.000 queda «por-gerente» (no autorizada) con quién la autorizó y aviso al Gerente', cv2.estado === 'por-gerente' && cv2.autorizaJefe === 'Mauricio Giraldo' && cv2.autoriza === '' && Object.values((await dI()).avisos).some(a => a.para === 'gerente' && /Taladro percutor/.test(a.texto)));
  log('Compras todavía no la puede comprar (falta el Gerente)', !(await (async () => { await cambiar(t.page, 'compras'); await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="hacer"]'); return visible(t.page, `#invContenido [data-accion="comprar"][data-id="${cv.id}"]`); })()));

  log('cambia a Oscar Muñoz (Gerente general)', await cambiar(t.page, 'gerente'));
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('el Gerente general ve «Te toca a ti» con la compra del segundo paso', await hasta(t.page, id => !!document.querySelector(`#invContenido [data-accion="autorizar"][data-id="${id}"]`) && /Autorizar \(segundo paso\)/.test(document.getElementById('invContenido').textContent) && /La Coordinadora ya la autorizó/.test(document.getElementById('invContenido').textContent), cv.id));
  log('el Gerente general ve su monto (5.000.000) y que con la persona de prueba no lo cambia', /5\.000\.000/.test(await texto(t.page, '#invContenido')) && /la persona de prueba no puede/.test(await texto(t.page, '#invContenido')) && !(await visible(t.page, '#invContenido [data-accion="monto"]')));
  await abrirHojaInv(`#invContenido [data-accion="autorizar"][data-id="${cv.id}"]`);
  log('el Gerente ve la tabla completa antes de decidir', await t.page.evaluate(() => /Cantidad/.test(document.getElementById('acCampos').textContent) && /Cada uno/.test(document.getElementById('acCampos').textContent) && /6\.000\.000/.test(document.getElementById('acCampos').textContent) && /La Coordinadora ya la autorizó/.test(document.getElementById('acSub').textContent)));
  await enviarHoja();
  log('el Gerente autoriza y ahora sí queda «autorizado», con las dos firmas y aviso a Compras', await hasta(t.page, id => { const d = JSON.parse(localStorage.getItem('__fb_datos')), c = d.compras[id]; return c.estado === 'autorizado' && c.autoriza === 'Oscar Muñoz' && c.autorizaJefe === 'Mauricio Giraldo' && Object.values(d.avisos).some(a => a.para === 'compras' && /Taladro percutor/.test(a.texto)); }, cv.id));

  // El Gerente general también hace una compra y nace autorizada (nadie autoriza lo suyo).
  await abrirHojaInv('#btnPedirCompra');
  await t.page.fill('#acQue', 'Cafetera para sala'); await t.page.fill('#acCant', '1'); await t.page.fill('#acValor', '250000'); await t.page.fill('#acPara', 'Para la sala de reuniones');
  await enviarHoja();
  const cg = await (async () => { await hasta(t.page, () => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).compras).some(c => c.que === 'Cafetera para sala')); return compraPor(c => c.que === 'Cafetera para sala'); })();
  log('la compra que hace el Gerente general nace «autorizado», con su correo y la hora, y avisa a Compras (no a otro Gerente ni a la Coordinadora)', cg.estado === 'autorizado' && cg.pideRol === 'gerente' && cg.autoriza === 'Oscar Muñoz' && cg.autorizaCorreo === 'gerente.oscar.munoz@example.com' && cg.pideCorreo === 'gerente.oscar.munoz@example.com' && !!cg.creadoEn && cg.historial.length === 2 && Object.values((await dI()).avisos).some(a => a.para === 'compras' && /Cafetera/.test(a.texto)) && !Object.values((await dI()).avisos).some(a => ['gerente', 'coordcompras'].includes(a.para) && /Cafetera/.test(a.texto)));
  log('esa compra no le pide autorización a nadie: no sale en «Por autorizar» de nadie', await t.page.evaluate(id => !document.querySelector(`#invContenido [data-accion="autorizar"][data-id="${id}"]`), cg.id));

  // Compras registra la compra de 6.000.000 pagando de más; la Coordinadora y el Gerente general se enteran.
  log('cambia a Fredy Torres (Compras)', await cambiar(t.page, 'compras'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  await abrirHojaInv(`#invContenido [data-accion="comprar"][data-id="${cv.id}"]`);
  await t.page.fill('#acProv', 'Ferretería El Faro'); await t.page.fill('#acValor', '7500000');
  await enviarHoja();
  log('pagar 7.500.000 de 6.000.000 deja el aviso «Pagaron más de lo autorizado» para la Coordinadora y el Gerente general, y queda en el historial', await hasta(t.page, id => { const d = JSON.parse(localStorage.getItem('__fb_datos')), c = d.compras[id]; const av = Object.values(d.avisos).filter(a => /Pagaron más/.test(a.titulo)); return c.estado === 'comprado' && /25 % más/.test(c.historial[c.historial.length - 1].texto) && av.some(a => a.para === 'coordcompras') && av.some(a => a.para === 'gerente'); }, cv.id));
  log('esa compra queda ligada a Ferretería El Faro (pv-elfaro), sin repetir el proveedor', await hasta(t.page, id => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.compras[id].proveedorId === 'pv-elfaro' && d.compras[id].proveedor === 'Ferretería El Faro' && Object.values(d.proveedores).filter(p => /El Faro/.test(p.nombre)).length === 1; }, cv.id));
  await tocar(t.page, '#invSecciones [data-sec="compras"]');
  log('en Compras la tarjeta dice «Pagó 25 % más de lo autorizado»', await hasta(t.page, () => /Pagó 25 % más de lo autorizado/.test(document.getElementById('invContenido').textContent)));

  // Sofía recibe la compra de 2 artículos: lo que va a bodega se suma solo.
  log('cambia a Andrés Beltrán (Bodega)', await cambiar(t.page, 'asistente'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  await t.page.selectOption('#invContenido select[data-sub-sel="bodHacer"]', 'todas');
  const cinta0 = (await dI()).articulos['ar-009'].cantidad;
  await abrirHojaInv(`#invContenido [data-accion="recibir"][data-id="${cv.id}"]`);
  log('para recibir pide cuánto llegó de cada artículo y dice cuál va a bodega', await t.page.evaluate(() => document.querySelectorAll('#acCampos input[id^="rl"]').length === 2 && /Se suma a la bodega/.test(document.getElementById('acCampos').textContent) && /No va a bodega/.test(document.getElementById('acCampos').textContent)));
  await t.page.fill('#rl1', '8'); await t.page.fill('#acQuien', 'Mauricio Giraldo');
  await enviarHoja();
  log('llegaron 8 de 10 cintas: se suman 8 a la bodega, queda su movimiento y la compra pasa a recibida', await hasta(t.page, ([id, c0]) => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.compras[id].estado === 'recibido' && d.articulos['ar-009'].cantidad === c0 + 8 && Object.values(d.movimientos).some(m => m.compraId === id && m.articuloId === 'ar-009' && m.cantidad === 8 && /Llegaron 8 de 10/.test(m.nota)); }, [cv.id, cinta0]));
  log('y la Coordinadora recibe el aviso «Llegó menos de lo comprado»', Object.values((await dI()).avisos).some(a => a.para === 'coordcompras' && /Llegó menos/.test(a.titulo)));

  // Kárdex y mínimo sugerido (la Jefe).
  log('cambia a Carolina Castillo (Jefe)', await cambiar(t.page, 'jefe'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="panorama"]');
  log('el Panorama de la Jefe avisa de la compra pagada con más de lo autorizado', await hasta(t.page, () => /compra pagada con más de lo autorizado/.test(document.getElementById('invContenido').textContent) && /Taladro percutor y 1 más \(\+25 %\)/.test(document.getElementById('invContenido').textContent)));
  await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  await t.page.locator('#invContenido [data-accion="verart"][data-id="ar-009"]').click();
  log('el detalle del artículo trae el kárdex', await hasta(t.page, () => !document.getElementById('shAccion').hidden && !!document.querySelector('#acCampos [data-accion="kardex"]')));
  await t.page.click('#acCampos [data-accion="kardex"]');
  log('el kárdex lista cada movimiento con lo que quedó, incluida la entrada de 8', await hasta(t.page, () => /Kárdex: Cinta aislante/.test(document.getElementById('acT').textContent) && /Compra recibida/.test(document.getElementById('acCampos').textContent) && document.querySelectorAll('#acCampos .lineas-tabla tbody tr').length >= 1 && /\+8/.test(document.getElementById('acCampos').textContent)));
  const [descK] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#acCampos [data-accion="excelkardex"]')]);
  if (descK) { const ruta = path.join(CAPTURAS, 'excel-kardex.xlsx'); await descK.saveAs(ruta); const hs = await excelInfo(ruta); log('el Excel del kárdex tiene formato y su título dice el artículo', hs.length === 1 && bienFormado(hs[0]) && /Cinta aislante/.test(hs[0].titulo), JSON.stringify(hs.map(h => [h.nombre, h.titulo]))); }
  log('descarga el Excel de ese artículo', !!descK && /^Kardex Cinta aislante .*\.xlsx$/.test(descK.suggestedFilename()), descK && descK.suggestedFilename());
  await t.page.keyboard.press('Escape');
  // Cuadro Autorizado · Pagado · Recibido en el detalle de la compra
  await tocar(t.page, '#invSecciones [data-sec="compras"]');
  await elegirFiltro(t.page, '#invContenido', '.chip[data-sub="compras"][data-val="todas"]');
  await t.page.click(`#invContenido [data-accion="vercompra"][data-id="${cv.id}"]`); await hasta(t.page, () => !document.getElementById('shAccion').hidden);
  log('el detalle de una compra pagada y recibida trae el cuadro Autorizado · Pagado · Recibido, una fila por artículo', await hasta(t.page, () => { const th = [...document.querySelectorAll('#acCampos .cuadro-compra thead th')].map(x => x.textContent); return th.join() === 'Qué,Autorizado,Pagado,Recibido' && document.querySelectorAll('#acCampos .cuadro-compra tbody tr').length === 2; }));
  log('lo pagado se reparte por artículo (+25 %) y lo que no va a bodega dice a quién se entregó', await hasta(t.page, () => { const f = [...document.querySelectorAll('#acCampos .cuadro-compra tbody tr')].map(r => r.textContent); return /Taladro percutor/.test(f[0]) && /\$\s?5\.875\.000/.test(f[0]) && /\+25 %/.test(f[0]) && /No va a bodega: se entregó a Mauricio Giraldo/.test(f[0]) && /\$\s?1\.625\.000/.test(f[1]); }));
  log('si llegó menos, lo marca en rojo (llegaron 8 de 10: faltan 2) y el total dice lo autorizado y lo pagado', await hasta(t.page, () => { const f = document.querySelectorAll('#acCampos .cuadro-compra tbody tr')[1], pie = document.querySelector('#acCampos .cuadro-compra tfoot').textContent; return /8 .*faltan 2/.test(f.textContent) && !!f.querySelector('.err-txt') && /Total aprox\./.test(pie) && /\$\s?6\.000\.000/.test(pie) && /\$\s?7\.500\.000/.test(pie) && /\+25 %/.test(pie) && /llegó menos en 1 artículo/.test(pie); }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '18-compra-cuadro.png') });
  await t.page.keyboard.press('Escape');
  // Orden de compra imprimible (Fase 7): solo en compras autorizadas o compradas
  await t.page.evaluate(() => { window.__impresas = []; window.print = () => { const d = document.getElementById('impresion'); window.__impresas.push({ texto: d ? d.textContent : '', cuerpo: document.body.classList.contains('imprimiendo'), articulos: d ? d.querySelectorAll('.acta-tabla tbody tr').length : 0 }); }; });
  const abrirCompraInv = async id => { await t.page.click(`#invContenido [data-accion="vercompra"][data-id="${id}"]`); await hasta(t.page, () => !document.getElementById('shAccion').hidden); };
  await abrirCompraInv('co-002');
  log('una compra apenas pedida no trae el botón de la orden de compra', await hasta(t.page, () => /Mouse inalámbrico/.test(document.getElementById('acT').textContent) && !document.querySelector('#acCampos [data-accion="imprimirorden"]')));
  await t.page.keyboard.press('Escape');
  await abrirCompraInv('co-006');
  log('una compra ya comprada sí trae «Orden de compra (imprimir o PDF)»', await hasta(t.page, () => !!document.querySelector('#acCampos [data-accion="imprimirorden"]') && /Orden de compra/.test(document.querySelector('#acCampos [data-accion="imprimirorden"]').textContent)));
  await t.page.click('#acCampos [data-accion="imprimirorden"]');
  log('al tocarlo arma el documento con el número OC-, el proveedor, cada artículo, el total y «Documento de prueba», y manda a imprimir solo eso', await t.page.evaluate(() => { const x = (window.__impresas || [])[0]; return !!x && x.cuerpo && x.articulos === 1 && /ORDEN DE COMPRA/.test(x.texto) && /OC-006/.test(x.texto) && /Papelería Central/.test(x.texto) && /Memorias USB de 64 GB/.test(x.texto) && /\$\s?320\.000/.test(x.texto) && /Documento de prueba/.test(x.texto) && /AUTORIZÓ:/.test(x.texto) && /Mauricio Giraldo/.test(x.texto) && /Oscar Muñoz/.test(x.texto); }), JSON.stringify(await t.page.evaluate(() => (window.__impresas || [])[0])).slice(0, 400));
  await t.page.emulateMedia({ media: 'print' }); await esp(150);
  await t.page.screenshot({ path: path.join(CAPTURAS, '19-orden-compra.png') });
  await t.page.emulateMedia({ media: null });
  await t.page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  log('al terminar de imprimir se quita el documento de la pantalla', await hasta(t.page, () => !document.getElementById('impresion') && !document.body.classList.contains('imprimiendo')));
  await t.page.keyboard.press('Escape');
  await abrirCompraInv(cv.id);
  log('una compra ya recibida también trae el botón de la orden de compra (se puede reimprimir)', await hasta(t.page, () => /Taladro percutor/.test(document.getElementById('acT').textContent) && !!document.querySelector('#acCampos [data-accion="imprimirorden"]')));
  await t.page.keyboard.press('Escape');
  await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  // Kárdex largo: con 120 movimientos más se muestran de 50 en 50 y «Ver más» agrega los siguientes sin rehacer la lista.
  await t.page.evaluate(() => { const S = window.App.S, base = S.datos.movimientos.find(m => m.articuloId === 'ar-009'); S.datos.movimientos = S.datos.movimientos.concat(Array.from({ length: 120 }, (_, i) => Object.assign({}, base, { id: 'mov-prueba-' + i, fecha: new Date(Date.now() - (i + 1) * 3600000).toISOString() }))); });
  await t.page.locator('#invContenido [data-accion="verart"][data-id="ar-009"]').click();
  await t.page.click('#acCampos [data-accion="kardex"]');
  const filasK = () => t.page.evaluate(() => document.querySelectorAll('#acCampos .lineas-tabla tbody tr').length);
  const totalK = await t.page.evaluate(() => window.App.S.datos.movimientos.filter(m => m.articuloId === 'ar-009').length);
  log('el kárdex largo muestra solo 50 filas y el botón dice cuántas faltan', await hasta(t.page, n => document.querySelectorAll('#acCampos .lineas-tabla tbody tr').length === 50 && new RegExp(`Ver más \\(${n - 50} más\\)`).test((document.querySelector('#acCampos .ver-mas') || {}).textContent || ''), totalK));
  await t.page.click('#acCampos .ver-mas');
  log('«Ver más» agrega otras 50 filas', (await filasK()) === 100);
  await t.page.click('#acCampos .ver-mas');
  log('al llegar al final, se muestran todas y el botón desaparece', (await filasK()) === totalK && !(await t.page.locator('#acCampos .ver-mas').count()));
  await t.page.keyboard.press('Escape');
  await t.page.locator('#invContenido [data-accion="verart"][data-id="ar-004"]').click();
  log('un artículo que sale seguido muestra cuánto sale y el mínimo sugerido', await hasta(t.page, () => !document.getElementById('shAccion').hidden && /En los últimos 30 días salieron/.test(document.getElementById('acCampos').textContent) && /mínimo de \d+ alcanza para unos 10 días/.test(document.getElementById('acCampos').textContent), await texto(t.page, '#acCampos')));
  await t.page.keyboard.press('Escape');
  console.log('4f. Roles nuevos del organigrama: Colaborador, Financiero, Consulta y otro Gerente');
  const cambiarA = async correo => { await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
    await t.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
    await t.page.click(`#personaLista [data-correo="${correo}"]`); return hasta(t.page, c => document.getElementById('shPersona').hidden && document.getElementById('btnPersona').getAttribute('aria-label').length > 0 && c, correo); };
  const secs = () => t.page.evaluate(() => [...document.querySelectorAll('#invSecciones [data-sec]')].map(b => b.dataset.sec).join(','));
  const tabs = () => t.page.evaluate(() => [...document.querySelectorAll('.tab[data-vista]')].filter(x => !x.hidden).map(x => x.dataset.vista).join(','));
  await cambiarA('colaborador.yuliana.murcia@example.com'); await esp(400);
  log('Yuliana (Colaborador): entra con su nombre y su cargo, y no ve Equipos ni Vehículos', (await texto(t.page, '#nombreTop')) === 'Yuliana M.' && (await texto(t.page, '#rolTop')) === 'Colaborador · Bogotá' && (await tabs()) === 'inicio,inventario', await tabs());
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('el Colaborador ve «Lo mío», Existencias y Pedidos (no la parte «Compras»), y solo puede pedir MATERIAL (no compras)', await hasta(t.page, () => [...document.querySelectorAll('#invSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'hacer,existencias,solicitudes' && /Lo mío/.test(document.getElementById('invSecciones').textContent) && !document.getElementById('btnPedirMaterial').hidden && document.getElementById('btnPedirCompra').hidden));
  log('el Colaborador no ve botones de autorizar, comprar ni recibir', !(await visible(t.page, '#invContenido [data-accion="autorizar"], #invContenido [data-accion="comprar"], #invContenido [data-accion="recibir"]')));
  await cambiarA('financiero.adriana.patino@example.com'); await tocar(t.page, '.tab[data-vista="inventario"]');
  log('Adriana (Financiero): ve Existencias, Movimientos, Pedidos, Compras, Proveedores, Resumen, Consultar y Proyectos, y pide material pero no compras', await hasta(t.page, () => [...document.querySelectorAll('#invSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'existencias,movimientos,solicitudes,compras,proveedores,resumen,consultar,proyectos' && !document.getElementById('btnPedirMaterial').hidden && document.getElementById('btnPedirCompra').hidden));
  log('el Financiero ve todos los módulos que le tocan y no Equipos ni Vehículos', (await tabs()) === 'inicio,inventario', await tabs());
  await tocar(t.page, '#invSecciones [data-sec="proveedores"]');
  log('el Financiero ve los proveedores pero no puede agregar ni cambiar ninguno', await hasta(t.page, () => document.querySelectorAll('#invContenido .card.tarea').length >= 6 && !document.querySelector('#invContenido [data-accion="nuevoprov"]')) && await (async () => { await t.page.click('#invContenido .card.tarea'); await t.page.waitForSelector('#shAccion:not([hidden])'); const r = await t.page.evaluate(() => !document.querySelector('#acCampos [data-accion="editprov"]') && !document.querySelector('#acCampos [data-accion="borrarprov"]') && /Último precio por artículo/.test(document.getElementById('acCampos').textContent)); await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAccion').hidden); return r; })());
  await tocar(t.page, '#invSecciones [data-sec="compras"]'); await t.page.click('#invContenido [data-accion="vercompra"]');
  log('el Financiero abre cualquier compra y ve el detalle y la foto de factura, sin botones de decidir', await hasta(t.page, () => !document.getElementById('shAccion').hidden && /Total declarado/.test(document.getElementById('acCampos').textContent) && !document.querySelector('#acCampos [data-accion="autorizar"], #acCampos [data-accion="comprar"], #acCampos [data-accion="recibir"]')));
  await t.page.keyboard.press('Escape');
  await cambiarA('consulta.revisor.fiscal@example.com'); await esp(300);
  log('el Revisor Fiscal (Consulta): ve Inventario y Vehículos, y no Equipos ni Reuniones', (await tabs()) === 'inicio,inventario,vehiculos', await tabs());
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('y en Inventario solo mira: sin botones de pedir', await hasta(t.page, () => document.getElementById('btnPedirMaterial').hidden && document.getElementById('btnPedirCompra').hidden && [...document.querySelectorAll('#invSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'existencias,movimientos,solicitudes,compras,resumen,consultar,proyectos'));
  await cambiarA('gerente.alejandro.giraldo@example.com'); await tocar(t.page, '.tab[data-vista="inventario"]');
  log('Alejandro Giraldo (Gerente de Proyectos) tiene el mismo Inventario simple de Gerente: Resumen y Proyectos', (await texto(t.page, '#nombreTop')) === 'Alejandro G.' && (await texto(t.page, '#rolTop')) === 'Gerente · Bogotá' && (await secs()) === 'resumen,proyectos', await secs());
  await t.page.screenshot({ path: path.join(CAPTURAS, '09d-gerente-alejandro.png'), fullPage: true });
  console.log('4e. Vehículos por rol: Conductor, Bodega y Jefe');
  const dat = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')));
  const IMG = path.join(RAIZ, 'iconos', 'control-512.png');
  const abiertaVeh = () => t.page.waitForSelector('#shVeh:not([hidden])');
  const guardarVeh = async () => { await t.page.click('#vePrimario'); return hasta(t.page, () => document.getElementById('shVeh').hidden); };
  const errVeh = re => hasta(t.page, r => !document.getElementById('veErr').hidden && new RegExp(r).test(document.getElementById('veErr').textContent), re.source);
  const cincoFotos = async () => { for (const k of ['frente', 'atras', 'izquierda', 'derecha', 'llantas']) await t.page.setInputFiles('#vf_' + k, IMG); return hasta(t.page, () => { const im = [...document.querySelectorAll('#veCampos .fotos-grid img')]; return im.length === 5 && im.every(i => !i.hidden); }); };
  const LLANTA = 'La llanta delantera derecha está baja';
  const marcarRev = malos => t.page.evaluate(m => { document.querySelectorAll('#veCampos input[type="radio"]').forEach(r => { const k = r.name.replace('vr_', ''); if (r.value === (m.includes(k) ? 'mal' : 'bien')) r.click(); }); }, malos);
  log('cambia a Carlos (Conductor)', await cambiar(t.page, 'conductor'));
  await tocar(t.page, '.tab[data-vista="vehiculos"]');
  log('el Conductor ve solo SU viaje (1: el del ABC 123, ya disponible, con «Registrar salida»), no el del JKL 012 de otro conductor', await hasta(t.page, () => /Viajes de reuniones \(1\)/.test(document.getElementById('vehContenido').textContent) && !!document.querySelector('#vehContenido [data-accion="salida"][data-viaje="ne-002"]') && !document.querySelector('#vehContenido [data-viaje="ne-025"]')), await texto(t.page, '#vehContenido'));
  log('el Conductor no tiene botones de revisar ni de documentos, ni «Reportes»; sí tiene «Mi carro» y su «Resumen»', !(await t.page.$('#vehContenido [data-accion="revisar"], #vehContenido [data-accion="docs"]')) && (await t.page.locator('#vehSecciones [data-sec="reportes"]').count()) === 0 && (await t.page.locator('#vehSecciones [data-sec="resumen"]').count()) === 1 && /Mi carro/.test(await texto(t.page, '#vehSecciones')));
  log('el tablero del Conductor cuenta solo su carro (1 disponible, 0 en uso, 2 novedades sin revisar)', await hasta(t.page, () => { const n = [...document.querySelectorAll('#sumVehiculos .sum .num')].map(x => Number(x.textContent)); return n.length === 4 && n[0] === 1 && n[1] === 0 && n[2] === 2; }), await texto(t.page, '#sumVehiculos'));
  await tocar(t.page, '#vehSecciones [data-sec="carros"]');
  log('«Mi carro» trae solo el ABC 123, asignado a él, con su plan de mantenimiento, y ningún otro carro', await hasta(t.page, () => { const p = [...document.querySelectorAll('#vehContenido .card-title .placa')].map(x => x.textContent); return p.length === 1 && p[0] === 'ABC 123' && /Asignado a Oscar Farfán/.test(document.getElementById('vehContenido').textContent) && /Plan de mantenimiento \(5\)/.test(document.getElementById('vehContenido').textContent) && !/DEF 456|JKL 012|GHI 789/.test(document.getElementById('vehContenido').textContent); }), await texto(t.page, '#vehContenido'));
  await tocar(t.page, '#vehSecciones [data-sec="novedades"]');
  log('«Novedades» del Conductor trae solo las 5 de su carro (con el rayón del ABC 123), sin costos en pesos y sin las de otros carros', await hasta(t.page, () => document.querySelectorAll('#vehContenido .list .card').length === 5 && /Rayón/.test(document.getElementById('vehContenido').textContent) && !/GHI 789|DEF 456/.test(document.getElementById('vehContenido').textContent) && !/\$/.test(document.getElementById('vehContenido').textContent)), await texto(t.page, '#vehContenido'));
  await tocar(t.page, '#vehSecciones [data-sec="tanqueos"]');
  log('«Tanqueos» del Conductor trae solo los 14 de su carro (el ABC 123) y no los de los otros 3 carros', await hasta(t.page, () => document.querySelectorAll('#vehContenido .list .card').length === 14 && [...document.querySelectorAll('#vehContenido .list .card .placa')].every(x => x.textContent === 'ABC 123')), await texto(t.page, '#vehContenido'));
  await tocar(t.page, '#vehSecciones [data-sec="resumen"]');
  log('el «Resumen» del Conductor es el de su carro: km del mes, tanqueos, rendimiento y papeles, sin costos en pesos', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent; return /ABC 123/.test(x) && /Kilómetros recorridos este mes/.test(x) && /Tanqueos este mes/.test(x) && /Rendimiento/.test(x) && /km por galón/.test(x) && /SOAT/.test(x) && !/\$|Costo total|Costo de/.test(x) && !/DEF 456|JKL 012|GHI 789/.test(x); }), await texto(t.page, '#vehContenido'));
  await t.page.screenshot({ path: path.join(CAPTURAS, '41-conductor-mi-carro.png'), fullPage: true });
  await t.page.click('#vVehiculos .btn-ayuda');
  log('el botón «Ayuda» de Vehículos le explica al Conductor qué hace, y que solo ve su carro porque es conductor (en 3 frases o menos)', await hasta(t.page, () => !document.getElementById('shAyuda').hidden && /Solo ves tu carro porque eres conductor/.test(document.getElementById('ayudaCuerpo').textContent) && document.querySelectorAll('#ayudaCuerpo p').length <= 3));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAyuda').hidden);
  await tocar(t.page, '#vehSecciones [data-sec="carros"]'); await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]'); await abiertaVeh();
  log('el Conductor ve el plan de mantenimiento del carro, pero sin botones para agregar, marcar hecho ni quitar tareas', await hasta(t.page, () => /Plan de mantenimiento \(5\)/.test(document.getElementById('veCampos').textContent) && /Cambio de aceite/.test(document.getElementById('veCampos').textContent) && !document.querySelector('#veCampos [data-accion="mttonuevo"], #veCampos [data-accion="mttohecho"], #veCampos [data-accion="mttoquitar"]')));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shVeh').hidden);
  await tocar(t.page, '#vehSecciones [data-sec="hacer"]');
  // ---------- Pedir un carro (Fase 14): el Conductor pide, ve su viaje reservado y cancela ----------
  console.log('4e-2. Pedir un carro (Fase 14): el Conductor');
  const hoyV = await t.page.evaluate(() => window.App.hoyISO());
  const masDiasV = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const txtVeh = () => texto(t.page, '#vehContenido');
  log('el Conductor ve «Pedir un carro», su viaje con carro reservado (1: el ABC 123 de hoy) y sus pedidos (el que espera y el que rechazaron)', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent; return !!document.querySelector('#vehContenido [data-accion="pedircarro"]') && /Mis viajes con carro reservado \(1\)/.test(x) && /Mis pedidos de carro \(2\)/.test(x) && /Riohacha: recoger material/.test(x) && /Ese día no hay carro libre con los papeles al día/.test(x); }), await txtVeh());
  log('el Conductor no ve «Carros por aprobar» (eso es de Transporte, Bodega y la Jefe)', !/Carros por aprobar/.test(await txtVeh()));
  log('la reserva de hoy dice el carro y el conductor, y trae «Registrar salida» porque el ABC 123 está disponible', await t.page.evaluate(() => { const c = document.querySelector('#vehContenido [data-reserva-card="rs-002"]'); return !!c && !!c.querySelector('[data-accion="salida"][data-reserva="rs-002"]') && /Conductor: Oscar Farfán/.test(c.textContent) && /ABC 123/.test(c.textContent) && /Aprobada/.test(c.textContent); }));
  log('el pedido que espera trae «Cancelar el pedido» y el rechazado dice quién lo rechazó y por qué', await t.page.evaluate(() => { const a = document.querySelector('#vehContenido [data-reserva-card="rs-001"]'), r = document.querySelector('#vehContenido [data-reserva-card="rs-003"]'); return !!a && !!a.querySelector('[data-accion="cancelares"]') && /Por aprobar/.test(a.textContent) && !!r && /Rechazó Wilson Muñoz: Ese día no hay carro libre/.test(r.textContent) && !r.querySelector('[data-accion]'); }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '32-pedir-carro-conductor.png'), fullPage: true });
  await t.page.click('#vehContenido [data-accion="pedircarro"]'); await abiertaVeh();
  log('«Pedir un carro» abre con mañana y las 08:00, y no cuenta carros libres (el Conductor solo ve el suyo: Transporte escoge el carro)', await hasta(t.page, r => document.getElementById('vpFecha').value === r && document.getElementById('vpHora').value === '08:00' && /escogen el carro/.test(document.getElementById('vpLibres').textContent) && !/Ese día hay|no hay carros libres/.test(document.getElementById('vpLibres').textContent), masDiasV(hoyV, 1)), await texto(t.page, '#vpLibres'));
  await t.page.fill('#vpFecha', masDiasV(hoyV, -1)); await t.page.fill('#vpDestino', 'Valledupar'); await t.page.fill('#vpMotivo', 'Llevar soportes');
  await t.page.click('#vePrimario');
  log('un día que ya pasó no se acepta', await errVeh(/Escoge el día/));
  await t.page.fill('#vpFecha', masDiasV(hoyV, 1)); await t.page.fill('#vpHora', ''); await t.page.click('#vePrimario');
  log('sin hora no se acepta', await errVeh(/Escribe la hora/));
  await t.page.fill('#vpHora', '10:15'); await t.page.fill('#vpDestino', 'ab'); await t.page.click('#vePrimario');
  log('un destino de menos de 3 letras tampoco', await errVeh(/Escribe a dónde va/));
  await t.page.fill('#vpDestino', 'Valledupar: reunión con el contador'); await t.page.fill('#vpMotivo', 'x'); await t.page.click('#vePrimario');
  log('ni un motivo de una letra', await errVeh(/Cuenta para qué/));
  await t.page.fill('#vpMotivo', 'Llevar los soportes de la contabilidad');
  log('con todo bien se guarda y la hoja se cierra', await guardarVeh());
  log('el pedido queda «pedida» a nombre del Conductor, con su correo, y les avisa a la Jefe y a Transporte, no a Bodega ni a otro Conductor', await (async () => { const d = await dat(), r = Object.values(d.reservas).find(x => x.destino === 'Valledupar: reunión con el contador'); return !!r && r.estado === 'pedida' && r.por === 'Oscar Farfán' && r.porRol === 'conductor' && r.pideCorreo === 'conductor.oscar.farfan@example.com' && r.fecha === masDiasV(hoyV, 1) && r.hora === '10:15' && ['jefe', 'carros'].every(rol => Object.values(d.avisos).some(a => a.para === rol && /Piden un carro/.test(a.titulo))) && !Object.values(d.avisos).some(a => ['asistente', 'conductor'].includes(a.para) && /Piden un carro/.test(a.titulo)); })());
  log('y aparece en «Mis pedidos de carro (3)»', await hasta(t.page, () => /Mis pedidos de carro \(3\)/.test(document.getElementById('vehContenido').textContent) && /Valledupar: reunión con el contador/.test(document.getElementById('vehContenido').textContent)));
  // Otro pedido que el Conductor cancela él mismo.
  await t.page.click('#vehContenido [data-accion="pedircarro"]'); await abiertaVeh();
  await t.page.fill('#vpFecha', masDiasV(hoyV, 4)); await t.page.fill('#vpDestino', 'Fonseca: recoger una encomienda'); await t.page.fill('#vpMotivo', 'Es una encomienda de la oficina');
  await guardarVeh();
  const idEnc = await t.page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fb_datos')).reservas).find(([, r]) => r.destino === 'Fonseca: recoger una encomienda')[0]);
  await t.page.click(`#vehContenido [data-accion="cancelares"][data-id="${idEnc}"]`); await abiertaVeh();
  log('«Cancelar el pedido» pide confirmar y dice que no se puede deshacer', /Cancelar el pedido/.test(await texto(t.page, '#veT')) && /no se puede deshacer/.test(await texto(t.page, '#veCampos')));
  log('al confirmar, el pedido queda cancelado (por quien lo pidió), sin avisarle a nadie, y sale de la lista', await guardarVeh() && await (async () => { const d = await dat(), r = d.reservas[idEnc]; return r.estado === 'cancelada' && r.canceladaPor === 'Oscar Farfán' && !Object.values(d.avisos).some(a => /Cancelaron un carro/.test(a.titulo)); })() && await hasta(t.page, () => /Mis pedidos de carro \(3\)/.test(document.getElementById('vehContenido').textContent) && !/Fonseca/.test(document.getElementById('vehContenido').textContent)));
  await t.page.click('#vehContenido [data-accion="novedad"]'); await abiertaVeh();
  log('al reportar una novedad el Conductor solo puede escoger su carro (el ABC 123)', await t.page.evaluate(() => [...document.querySelectorAll('#vnVeh option')].map(o => o.value).join() === 've-abc123'));
  await t.page.selectOption('#vnVeh', 've-abc123'); await t.page.selectOption('#vnTipo', 'llanta'); await t.page.fill('#vnKm', '45210'); await t.page.fill('#vnDesc', LLANTA);
  log('el Conductor no pone el costo de la novedad', !(await t.page.$('#vnCosto')));
  await t.page.click('#vePrimario');
  log('sin foto no deja reportar la novedad', await errVeh(/Falta la foto/));
  await t.page.setInputFiles('#vnFoto', IMG); await hasta(t.page, () => !document.getElementById('vnFotoVer').hidden);
  log('con la foto, la novedad queda sin revisar, en 0 pesos y con aviso para Jefe, Transporte y Gerente (no Bodega)', await guardarVeh() && await (async () => { const d = await dat(); const n = Object.values(d.novedades).find(x => x.descripcion === LLANTA); return !!n && n.reportaRol === 'conductor' && n.costo === 0 && !n.revisada && /^data:image\/jpeg;base64,/.test(n.foto) && n.foto.length < 400000 && ['jefe', 'carros', 'gerente'].every(r => Object.values(d.avisos).some(a => a.para === r && /Novedad/.test(a.titulo))) && !Object.values(d.avisos).some(a => a.para === 'asistente' && /Novedad/.test(a.titulo)); })());
  // Tanqueos (Fase 10): el Conductor los registra con la foto del recibo
  const fotoTanq = async () => { await t.page.setInputFiles('#vqFoto', IMG); return hasta(t.page, () => !document.getElementById('vqFotoVer').hidden); };
  const nuevoTanq = async (veh, km, gal, pagado, lleno = true) => { await t.page.click('#vehContenido [data-accion="tanqueo"]'); await abiertaVeh(); await t.page.selectOption('#vqVeh', veh); await t.page.fill('#vqKm', String(km)); await t.page.fill('#vqGal', String(gal)); await t.page.fill('#vqValor', String(pagado)); if (!lleno) await t.page.evaluate(() => document.getElementById('vqLleno').click()); await fotoTanq(); return guardarVeh(); };
  await t.page.click('#vehContenido [data-accion="tanqueo"]'); await abiertaVeh();
  log('«Registrar tanqueo» pide carro, kilometraje, galones, lo pagado, si llenó el tanque (marcado) y la foto del recibo', await hasta(t.page, () => ['vqVeh', 'vqKm', 'vqGal', 'vqValor', 'vqLleno', 'vqFoto'].every(i => !!document.getElementById(i)) && document.getElementById('vqLleno').checked));
  await t.page.selectOption('#vqVeh', 've-abc123'); await t.page.click('#vePrimario');
  log('sin kilometraje no deja guardar', await errVeh(/Escribe el kilometraje/));
  await t.page.fill('#vqKm', '45100'); await t.page.fill('#vqGal', '12,5'); await t.page.fill('#vqValor', '160000'); await t.page.click('#vePrimario');
  log('un kilometraje menor que el del último tanqueo del carro no deja guardar', await errVeh(/menor que el del último tanqueo \(45\.170 km\)/));
  await t.page.fill('#vqKm', '48500'); await t.page.click('#vePrimario');
  log('un kilometraje muy alto no deja guardar', await errVeh(/muy alto/));
  await t.page.fill('#vqKm', '45500'); await t.page.fill('#vqGal', 'doce'); await t.page.click('#vePrimario');
  log('unos galones que no son un número no dejan guardar', await errVeh(/Escribe los galones/));
  await t.page.fill('#vqGal', '12,5'); await t.page.fill('#vqValor', '20000'); await t.page.click('#vePrimario');
  log('un valor que da un precio imposible por galón (1.600) no deja guardar', await errVeh(/por galón/));
  await t.page.fill('#vqValor', '160000'); await t.page.click('#vePrimario');
  log('sin la foto del recibo no deja guardar', await errVeh(/Falta la foto del recibo/));
  await fotoTanq();
  log('con todo bien, el tanqueo se guarda a nombre del Conductor, con los galones en decimales, el tanque lleno y la foto en JPEG pequeña', await guardarVeh() && await (async () => { const d = await dat(); const x = Object.values(d.tanqueos).find(y => y.km === 45500); return !!x && x.vehiculoId === 've-abc123' && x.placa === 'ABC 123' && x.galones === 12.5 && x.valor === 160000 && x.lleno === true && x.porRol === 'conductor' && /^data:image\/jpeg;base64,/.test(x.foto) && x.foto.length < 400000 && Object.keys(d.tanqueos).length === 61; })());
  log('ese tanqueo rinde lo normal (330 km con 12,5 galones = 26,4), así que no manda aviso de consumo raro', Object.values((await dat()).avisos).filter(a => a.titulo === 'Consumo raro en un carro').length === 0);
  log('dos tanques llenos con el mismo km no cierran tramo y los galones del segundo se suman al siguiente (300 km con 8 + 12 galones = 15 km por galón)', await t.page.evaluate(() => {
    const ts = [{ id: 'a', km: 1000, galones: 10, valor: 100000, lleno: true }, { id: 'b', km: 1000, galones: 8, valor: 80000, lleno: true }, { id: 'c', km: 1300, galones: 12, valor: 120000, lleno: true }];
    const x = window.Vehiculos.tramosDe(ts), y = window.Vehiculos.tramosDe([ts[0], ts[2]]);
    return x.length === 1 && x[0].km === 300 && x[0].galones === 20 && x[0].valor === 200000 && x[0].kmGal === 15 && y.length === 1 && y[0].galones === 12 && y[0].kmGal === 25;
  }));
  log('un tanqueo que rinde mucho menos (100 km con 20 galones = 5 km por galón) se guarda y avisa a Transporte y a la Jefe', await nuevoTanq('ve-abc123', 45600, 20, 258000) && await (async () => { const av = Object.values((await dat()).avisos).filter(a => a.titulo === 'Consumo raro en un carro'); return av.length === 2 && ['carros', 'jefe'].every(r => av.some(a => a.para === r)) && av.every(a => /ABC 123 rindió 5,0 km por galón; lo normal es 28,\d/.test(a.texto)); })());
  log('un tanqueo sin llenar el tanque se guarda como parcial (lleno: falso) y no avisa nada', await nuevoTanq('ve-abc123', 45700, 5, 77500, false) && await (async () => { const d = await dat(), x = Object.values(d.tanqueos).find(y => y.km === 45700); return !!x && x.lleno === false && Object.values(d.avisos).filter(a => a.titulo === 'Consumo raro en un carro').length === 2; })());
  await tocar(t.page, '#vehSecciones [data-sec="tanqueos"]');
  log('el Conductor ve «Tanqueos» con los 17 de su carro, el botón para registrar otro, y avisa que hay 2 con consumo raro', await hasta(t.page, () => document.querySelectorAll('#vehContenido .list .card').length === 17 && !!document.querySelector('#vehContenido [data-accion="tanqueo"]') && /2 tanqueos con consumo raro/.test(document.getElementById('vehContenido').textContent)), await texto(t.page, '#vehContenido'));
  await tocar(t.page, '#vehSecciones [data-sec="carros"]'); await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]'); await abiertaVeh();
  log('la hoja de vida del ABC 123 dice «Combustible (17 tanqueos)», cuánto rinde y el botón «Registrar tanqueo», sin el costo en pesos', await hasta(t.page, () => { const x = document.getElementById('veCampos').textContent; return /Combustible \(17 tanqueos\)/.test(x) && /Rinde[\s\S]{0,12}\d+,\d km por galón/.test(x) && !!document.querySelector('#veCampos [data-accion="tanqueo"]') && !/Costo este mes/.test(x); }), await texto(t.page, '#veCampos'));
  await t.page.screenshot({ path: path.join(CAPTURAS, '24-hoja-combustible.png'), fullPage: true });
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shVeh').hidden);
  await tocar(t.page, '.tab[data-vista="vehiculos"]');
  await tocar(t.page, '#vehSecciones [data-sec="hacer"]');
  await t.page.click('#vehContenido [data-accion="salida"][data-viaje="ne-002"]'); await abiertaVeh();
  log('la salida del viaje es con Oscar (el conductor asignado al carro)', /Comunidad Ejemplo Norte/.test(await texto(t.page, '#veSub')) && !(await t.page.$('#vsCond')));
  log('la revisión antes de salir trae 15 puntos con «Bien» y «Mal» (4 críticos y 11 más), todos sin marcar', await t.page.evaluate(() => { const g = [...document.querySelectorAll('#veCampos .seg')]; return g.length === 15 && g.every(x => x.getAttribute('role') === 'radiogroup' && !x.querySelector('input:checked')) && document.querySelectorAll('#veCampos .seg input[name="vr_frenos"]').length === 2 && /Extintor \(vigente\)/.test(document.getElementById('veCampos').textContent) && /Llanta de repuesto/.test(document.getElementById('veCampos').textContent); }));
  await t.page.evaluate(() => { const s = document.querySelector('#shVeh .sheet'); s.scrollTop = 1250; }); await esp(200);
  await t.page.screenshot({ path: path.join(CAPTURAS, '20-revision-salida.png') });
  await t.page.evaluate(() => { document.querySelector('#shVeh .sheet').scrollTop = 0; });
  await marcarRev(['frenos']);
  log('con los frenos mal sale «Este carro no debe salir» y el botón pasa a «Reportar y no salir»', await hasta(t.page, () => /Este carro no debe salir/.test(document.getElementById('vsAlerta').textContent) && /frenos/.test(document.getElementById('vsAlerta').textContent) && /Reportar y no salir/.test(document.getElementById('vePrimario').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '20b-no-debe-salir.png'), fullPage: true });
  await t.page.click('#vePrimario');
  log('para reportar pide contar qué falla', await errVeh(/Cuenta qué falla/));
  await t.page.fill('#vsObs', 'Al frenar el pedal baja hasta el fondo');
  await t.page.click('#vePrimario');
  log('y pide la foto del problema (aparte de las 5 de la salida)', await errVeh(/foto del problema/));
  await t.page.setInputFiles('#vf_problema', IMG); await hasta(t.page, () => !document.getElementById('vf_problemaVer').hidden);
  const entregas0 = Object.keys((await dat()).entregas).length;
  log('con una foto y la observación, reporta el problema y la hoja se cierra', await guardarVeh());
  log('el carro NO salió (sigue disponible y no hay salida nueva) y quedó una novedad sin revisar con la foto y lo que falla', await (async () => { const d = await dat(); const n = Object.values(d.novedades).find(x => /Revisión antes de salir: frenos mal/.test(x.descripcion)); return !!n && d.vehiculos['ve-abc123'].estado === 'disponible' && Object.keys(d.entregas).length === entregas0 && !n.revisada && n.tipo === 'mantenimiento' && /pedal baja/.test(n.descripcion) && /^data:image\/jpeg/.test(n.foto) && n.costo === 0; })());
  log('le avisa a la Jefe, Transporte y Gerente que el carro no debe salir', await (async () => { const d = await dat(); return ['jefe', 'carros', 'gerente'].every(r => Object.values(d.avisos).some(a => a.para === r && /no debe salir/.test(a.titulo))) && !Object.values(d.avisos).some(a => a.para === 'asistente' && /no debe salir/.test(a.titulo)); })());
  // Se quita lo que se creó para esta prueba y se vuelve a abrir la salida.
  await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return window.nube.lote(Object.entries(d.novedades).filter(([, n]) => /Revisión antes de salir/.test(n.descripcion)).map(([id]) => ['borrar', 'novedades', id]).concat(Object.entries(d.avisos).filter(([, a]) => /no debe salir/.test(a.titulo)).map(([id]) => ['borrar', 'avisos', id]))); });
  // Con el SOAT vencido el carro no puede salir; con las fechas al día, sí.
  const soatJkl = await t.page.evaluate(async () => { const v = JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-abc123']; await window.nube.lote([['mezclar', 'vehiculos', 've-abc123', { soat: '2020-01-01' }]]); return v.soat; });
  await hasta(t.page, () => JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-abc123'].soat === '2020-01-01');
  await t.page.click('#vehContenido [data-accion="salida"][data-viaje="ne-002"]'); await abiertaVeh();
  await t.page.click('#vePrimario');
  log('con el SOAT vencido la salida no se guarda y dice que el carro no puede salir', await errVeh(/el SOAT vencido o sin fecha y no puede salir/));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shVeh').hidden);
  await t.page.evaluate(async soat => { await window.nube.lote([['mezclar', 'vehiculos', 've-abc123', { soat }]]); }, soatJkl);
  await hasta(t.page, soat => JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-abc123'].soat === soat, soatJkl);
  await t.page.click('#vehContenido [data-accion="salida"][data-viaje="ne-002"]'); await abiertaVeh();
  await t.page.fill('#vsKm', '45100'); await t.page.click('#vePrimario');
  log('un kilometraje menor que el último no deja guardar', await errVeh(/no puede ser menor/));
  await t.page.fill('#vsKm', '45250'); await t.page.click('#vePrimario');
  log('sin las 5 fotos no deja guardar', await errVeh(/Faltan fotos/));
  log('se cargan las 5 fotos (frente, atrás, lados y llantas)', await cincoFotos());
  await t.page.click('#vePrimario');
  log('sin marcar Bien o Mal en cada punto de la revisión no deja registrar la salida', await errVeh(/Falta marcar Bien o Mal/));
  await marcarRev(['pito']); await t.page.click('#vePrimario');
  log('si marca un problema y no lo cuenta, pide la observación', await errVeh(/observaciones/));
  log('un punto que no es crítico (el pito) no bloquea la salida: el botón sigue diciendo «Registrar salida»', /Registrar salida/.test(await texto(t.page, '#vePrimario')) && !(await texto(t.page, '#vsAlerta')).trim());
  await t.page.fill('#vsObs', 'El pito no suena');
  log('la salida queda: ABC 123 en uso con Oscar, ligada a la reunión, con sus fotos, y la Jefe sabe del problema', await guardarVeh() && await (async () => { const d = await dat(); const e = Object.values(d.entregas).find(x => x.vehiculoId === 've-abc123' && x.tipo === 'salida' && x.reunionId === 're-001'); const v = d.vehiculos['ve-abc123']; return !!e && e.conductorCorreo === 'conductor.oscar.farfan@example.com' && e.conductor === 'Oscar Farfán' && e.revision.pito === false && e.revision.frenos === true && Object.keys(e.revision).length === 15 && Object.values(e.fotos).length === 5 && Object.values(e.fotos).every(f => /^data:image\/jpeg/.test(f) && f.length < 200000) && v.estado === 'en-uso' && v.km === 45250 && v.conductor === 'Oscar Farfán' && Object.values(d.avisos).some(a => a.para === 'jefe' && /problemas/.test(a.titulo)); })());
  log('el viaje ahora pide registrar la llegada', await hasta(t.page, () => !!document.querySelector('#vehContenido [data-accion="llegada"][data-viaje="ne-002"]')));
  await t.page.click('#vehContenido [data-accion="llegada"][data-viaje="ne-002"]'); await abiertaVeh();
  await t.page.fill('#vsKm', '45320'); await cincoFotos();
  await t.page.screenshot({ path: path.join(CAPTURAS, '07-llegada-conductor.png'), fullPage: true });
  log('la llegada deja el carro disponible con el kilometraje nuevo y el viaje sale de la lista', await guardarVeh() && await (async () => { const d = await dat(); const v = d.vehiculos['ve-abc123']; return v.estado === 'disponible' && v.km === 45320 && v.conductor === 'Oscar Farfán' && Object.values(d.entregas).filter(x => x.vehiculoId === 've-abc123').length === 28; })() && await hasta(t.page, () => !document.querySelector('#vehContenido [data-viaje="ne-002"]') && /Viajes de reuniones \(0\)/.test(document.getElementById('vehContenido').textContent)));
  // La salida y la llegada de la reserva de hoy (ABC 123) quedan ligadas a ella.
  await t.page.click('#vehContenido [data-accion="salida"][data-reserva="rs-002"]'); await abiertaVeh();
  log('la salida de una reserva dice a dónde va y con quién', /Riohacha: recoger material/.test(await texto(t.page, '#veSub')) && /Oscar Farfán/.test(await texto(t.page, '#veSub')));
  await t.page.fill('#vsKm', '45330'); await cincoFotos(); await marcarRev([]);
  log('la salida queda ligada a la reserva (reservaId) y el ABC 123 pasa a «en uso»', await guardarVeh() && await (async () => { const d = await dat(), e = Object.values(d.entregas).find(x => x.reservaId === 'rs-002' && x.tipo === 'salida'); return !!e && e.vehiculoId === 've-abc123' && e.conductor === 'Oscar Farfán' && d.vehiculos['ve-abc123'].estado === 'en-uso' && /viaje a Riohacha/.test(d.vehiculos['ve-abc123'].historial.slice(-1)[0].texto); })());
  log('la reserva ahora dice que ya salió y pide la llegada', await hasta(t.page, () => { const c = document.querySelector('#vehContenido [data-reserva-card="rs-002"]'); return !!c && /ya salió: falta la llegada/.test(c.textContent) && !!c.querySelector('[data-accion="llegada"][data-reserva="rs-002"]') && !c.querySelector('[data-accion="salida"]') && !c.querySelector('[data-accion="cancelares"]'); }));
  await t.page.click('#vehContenido [data-accion="llegada"][data-reserva="rs-002"]'); await abiertaVeh();
  await t.page.fill('#vsKm', '45380'); await cincoFotos();
  log('la llegada deja el carro disponible, ligada a la misma reserva, y la reserva sale de la lista', await guardarVeh() && await (async () => { const d = await dat(), e = Object.values(d.entregas).find(x => x.reservaId === 'rs-002' && x.tipo === 'llegada'); return !!e && d.vehiculos['ve-abc123'].estado === 'disponible' && d.vehiculos['ve-abc123'].km === 45380; })() && await hasta(t.page, () => /Mis viajes con carro reservado \(0\)/.test(document.getElementById('vehContenido').textContent) && !document.querySelector('#vehContenido [data-reserva-card="rs-002"]')));
  log('cambia a Wilson (Transporte)', await cambiar(t.page, 'carros'));
  await tocar(t.page, '.tab[data-vista="vehiculos"]');
  // ---------- Pedir un carro (Fase 14): Transporte aprueba, rechaza y cancela; nadie decide lo suyo ----------
  console.log('4e-3. Pedir un carro (Fase 14): Transporte decide');
  log('Transporte ve «Carros por aprobar (4)»: los 2 de Bogotá (Maicao y Valledupar, con 2 carros libres en Bogotá), el de Riohacha y el de Guamal', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent; return /Carros por aprobar \(4\)/.test(x) && /Maicao: llevar los contratos/.test(x) && /Valledupar: reunión con el contador/.test(x) && (x.match(/Carros libres ese día: 2/g) || []).length >= 2; }), await txtVeh());
  await t.page.screenshot({ path: path.join(CAPTURAS, '33-carros-por-aprobar.png'), fullPage: true });
  log('Transporte aprueba pero no registra: en «Lo que me toca» no hay «Registrar salida» ni «Registrar llegada», y sí «Aprobar y escoger carro»', await t.page.evaluate(() => !document.querySelector('#vehContenido [data-accion="salida"], #vehContenido [data-accion="llegada"]') && !!document.querySelector('#vehContenido [data-accion="aprobares"]')));
  await t.page.screenshot({ path: path.join(CAPTURAS, '48-transporte-aprueba-no-saca.png'), fullPage: true });
  await tocar(t.page, '#vehSecciones [data-sec="carros"]'); await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]'); await abiertaVeh();
  log('en la hoja de vida de un carro disponible Transporte tampoco tiene «Registrar salida» (sí «Actualizar SOAT y técnico»)', await t.page.evaluate(() => !document.querySelector('#veCampos [data-accion="salida"], #veCampos [data-accion="llegada"]') && !!document.querySelector('#veCampos [data-accion="docs"]')));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shVeh').hidden);
  await tocar(t.page, '.tab[data-vista="vehiculos"]');
  await tocar(t.page, '#vehSecciones [data-sec="hacer"]');
  await t.page.click('#vehContenido [data-accion="aprobares"][data-id="rs-001"]'); await abiertaVeh();
  log('al aprobar un pedido de Bogotá solo ofrece carros libres de Bogotá ese día (ABC 123 y MNO 345) y pone como conductor al que tiene asignado el carro (Oscar en el ABC 123)', await t.page.evaluate(() => { const o = [...document.querySelectorAll('#vrVeh option')].map(x => x.value).sort(); const c = document.getElementById('vrCond'); return o.join() === 've-abc123,ve-mno345' && c.value === 'Oscar Farfán' && c.options.length === 1; }));
  log('y si cambia de carro, el conductor cambia solo (Camilo en el MNO 345) y vuelve a Oscar con el ABC 123', await (async () => { await t.page.selectOption('#vrVeh', 've-mno345'); const a = await t.page.evaluate(() => document.getElementById('vrCond').value); await t.page.selectOption('#vrVeh', 've-abc123'); const b = await t.page.evaluate(() => document.getElementById('vrCond').value); return a === 'Camilo Rojas' && b === 'Oscar Farfán'; })());
  await t.page.selectOption('#vrVeh', 've-abc123');
  log('Transporte aprueba el pedido de Maicao con el ABC 123', await guardarVeh() && await (async () => { const r = (await dat()).reservas['rs-001']; return r.estado === 'aprobada' && r.vehiculoId === 've-abc123' && r.placa === 'ABC 123' && r.conductor === 'Oscar Farfán' && r.conductorCorreo === 'conductor.oscar.farfan@example.com' && r.decidePor === 'Wilson Muñoz' && r.decideCorreo === 'carros.wilson.munoz@example.com' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.decideEn); })());
  log('el Conductor recibe el aviso de que le aprobaron el carro', await (async () => Object.values((await dat()).avisos).some(a => a.para === 'conductor' && /Te aprobaron el carro/.test(a.titulo) && /ABC 123/.test(a.texto)))());
  log('con esa reserva, el ABC 123 ya no está libre mañana para una reunión (libresPara, el que usa Reuniones), pero sí para la misma reserva', await t.page.evaluate(f => { const sin = window.Vehiculos.libresPara(f, '', '', 'Bogotá').map(v => v.id), con = window.Vehiculos.libresPara(f, '', 'rs-001', 'Bogotá').map(v => v.id); return !sin.includes('ve-abc123') && sin.includes('ve-mno345') && con.includes('ve-abc123'); }, masDiasV(hoyV, 1)));
  const idVall = await t.page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fb_datos')).reservas).find(([, r]) => r.destino === 'Valledupar: reunión con el contador')[0]);
  await t.page.click(`#vehContenido [data-accion="aprobares"][data-id="${idVall}"]`); await abiertaVeh();
  log('al aprobar el otro pedido de Bogotá del mismo día solo queda el MNO 345: no se puede repetir carro', await t.page.evaluate(() => [...document.querySelectorAll('#vrVeh option')].map(x => x.value).join() === 've-mno345'));
  log('Transporte aprueba el de Valledupar con el MNO 345 y Camilo como conductor', await guardarVeh() && await (async () => { const r = (await dat()).reservas[idVall]; return r.estado === 'aprobada' && r.vehiculoId === 've-mno345' && r.conductor === 'Camilo Rojas' && r.conductorCorreo === 'conductor.bogota.camilo.rojas@example.com'; })());
  log('las reuniones también cuentan: el día de la reunión con 2 camionetas (dentro de 6 días) ni ABC 123 ni JKL 012 quedan libres (en Riohacha 0 libres), y hoy en Bogotá solo queda el MNO 345', await t.page.evaluate(h => { const f = d => { const x = new Date(h + 'T12:00:00'); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); }; const en6 = window.Vehiculos.libresPara(f(6), '').map(v => v.id); return !en6.includes('ve-abc123') && !en6.includes('ve-jkl012') && window.Vehiculos.libresPara(f(6), '', '', 'Riohacha').length === 0 && window.Vehiculos.libresPara(h, '', '', 'Bogotá').map(v => v.id).join() === 've-mno345'; }, hoyV));
  log('«Carros por aprobar (2)» (quedan Riohacha y Guamal) y «Carros reservados (2)», con «Cancelar la reserva» y sin «Registrar salida» (son de mañana)', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent; return /Carros por aprobar \(2\)/.test(x) && /Carros reservados \(2\)/.test(x) && document.querySelectorAll('#vehContenido [data-accion="cancelares"]').length === 2 && !document.querySelector('#vehContenido [data-accion="salida"]'); }), await txtVeh());
  await t.page.click(`#vehContenido [data-accion="cancelares"][data-id="${idVall}"]`); await abiertaVeh();
  log('al cancelar una reserva aprobada la hoja dice que el carro queda libre', /Cancelar la reserva/.test(await texto(t.page, '#veT')) && /queda libre otra vez/.test(await texto(t.page, '#veCampos')));
  log('la reserva queda cancelada, le avisa al conductor y el MNO 345 vuelve a estar libre mañana', await guardarVeh() && await (async () => { const d = await dat(), r = d.reservas[idVall]; return r.estado === 'cancelada' && r.canceladaPor === 'Wilson Muñoz' && Object.values(d.avisos).some(a => a.para === 'conductor' && /Cancelaron un carro/.test(a.titulo)); })() && await t.page.evaluate(f => window.Vehiculos.libresPara(f, '', '', 'Bogotá').map(v => v.id).includes('ve-mno345'), masDiasV(hoyV, 1)));
  // Un pedido de la Jefe (puesto aquí para la prueba): Transporte lo rechaza con un motivo.
  await t.page.evaluate(f => window.nube.lote([['set', 'reservas', 'rs-prueba1', { fecha: f, hora: '09:00', destino: 'Albania: visita a la obra', motivo: 'Revisar cómo va la obra', estado: 'pedida', sede: 'Bogotá', por: 'Carolina Castillo', porRol: 'jefe', pideCorreo: 'jefe.carolina.castillo@example.com', en: new Date().toISOString().slice(0, 10) }]]), masDiasV(hoyV, 9));
  await t.page.click('#vehContenido [data-accion="rechazares"][data-id="rs-prueba1"]'); await abiertaVeh();
  await t.page.click('#vePrimario');
  log('para rechazar hay que decir por qué', await errVeh(/Cuenta por qué no/));
  await t.page.fill('#vrMotivo', 'Ese día todos los carros están en la reunión');
  log('Transporte rechaza el pedido de la Jefe con su motivo y a ella le llega el aviso', await guardarVeh() && await (async () => { const d = await dat(), r = d.reservas['rs-prueba1']; return r.estado === 'rechazada' && r.motivoRechazo === 'Ese día todos los carros están en la reunión' && r.decidePor === 'Wilson Muñoz' && Object.values(d.avisos).some(a => a.para === 'jefe' && /Rechazaron tu pedido de carro/.test(a.titulo)); })());
  // Transporte pide un carro para él: no lo puede aprobar ni rechazar.
  await t.page.click('#vehContenido [data-accion="pedircarro"]'); await abiertaVeh();
  await t.page.fill('#vpFecha', masDiasV(hoyV, 10)); await t.page.fill('#vpDestino', 'Barrancas: llevar material'); await t.page.fill('#vpMotivo', 'Entregar el pedido de la cuadrilla');
  await guardarVeh();
  const idBarr = await t.page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fb_datos')).reservas).find(([, r]) => r.destino === 'Barrancas: llevar material')[0]);
  log('el pedido de Transporte sale en «Mis pedidos de carro» con «Cancelar el pedido» y NO en «Carros por aprobar»: nadie decide lo suyo', await hasta(t.page, id => { const x = document.getElementById('vehContenido').textContent, c = document.querySelector(`#vehContenido [data-reserva-card="${id}"]`); return /Carros por aprobar \(2\)/.test(x) && /Mis pedidos de carro \(1\)/.test(x) && !!c && !!c.querySelector('[data-accion="cancelares"]') && !c.querySelector('[data-accion="aprobares"], [data-accion="rechazares"]'); }, idBarr));
  await t.page.click(`#vehContenido [data-accion="cancelares"][data-id="${idBarr}"]`); await abiertaVeh();
  log('Transporte cancela su propio pedido', await guardarVeh() && (await dat()).reservas[idBarr].estado === 'cancelada');
  const idLlanta = Object.entries((await dat()).novedades).find(([, x]) => x.descripcion === LLANTA)[0];
  log('Transporte (nivel Autoriza) también ve «Mantenimientos por hacer» (1: el ABC 123) y puede marcarlos como hechos', await hasta(t.page, () => /Mantenimientos por hacer \(1\)/.test(document.getElementById('vehContenido').textContent) && !!document.querySelector('#vehContenido [data-accion="mttohecho"][data-id="ve-abc123"]')));
  log('Transporte ve las 5 novedades por revisar (el rayón, la luz del tablero, el ruido del DEF, la gotera del JKL y la llanta)', await hasta(t.page, i => /Novedades por revisar \(5\)/.test(document.getElementById('vehContenido').textContent) && !!document.querySelector(`#vehContenido [data-accion="revisar"][data-id="${i}"]`), idLlanta), await texto(t.page, '#vehContenido'));
  await t.page.click(`#vehContenido [data-accion="revisar"][data-id="${idLlanta}"]`); await abiertaVeh();
  await t.page.fill('#vrCosto', '60000'); await t.page.fill('#vrNota', 'Se infló y se revisó la válvula');
  log('Transporte revisa la novedad con costo y nota, y al Conductor le llega el aviso', await guardarVeh() && await (async () => { const d = await dat(); const n = d.novedades[idLlanta]; return n.revisada && n.costo === 60000 && n.revisadaPor === 'Wilson Muñoz' && /válvula/.test(n.nota) && Object.values(d.avisos).some(a => a.para === 'conductor' && /Revisaron/.test(a.titulo)); })());
  await tocar(t.page, '#vehSecciones [data-sec="carros"]');
  await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-def456"]'); await abiertaVeh();
  await t.page.click('#veCampos [data-accion="estado"][data-id="ve-def456"]');
  await hasta(t.page, () => /al taller/.test(document.getElementById('veT').textContent));
  await t.page.fill('#veMotivo', 'Revisión de frenos');
  log('Transporte manda el DEF 456 al taller y vuelve a su hoja de vida', await guardarVeh() && (await dat()).vehiculos['ve-def456'].estado === 'en-taller' && await hasta(t.page, () => !document.getElementById('shVeh').hidden && /DEF 456/.test(document.getElementById('veT').textContent) && /En taller/.test(document.getElementById('veCampos').textContent) && /Entró al taller: Revisión de frenos/.test(document.getElementById('veCampos').textContent)));
  await t.page.click('#veCampos [data-accion="estado"][data-id="ve-def456"]');
  await hasta(t.page, () => /salió del taller/.test(document.getElementById('veT').textContent));
  log('y cuando sale del taller queda disponible', await guardarVeh() && await hasta(t.page, () => JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-def456'].estado === 'disponible'));
  await t.page.click('#veCampos [data-accion="docs"][data-id="ve-def456"]'); await abiertaVeh();
  const tecnoNueva = await t.page.evaluate(() => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d.toISOString().slice(0, 10); });
  await t.page.fill('#vdTecno', tecnoNueva);
  log('Transporte actualiza la técnico-mecánica del DEF 456 y sale de los vencidos', await guardarVeh() && (await dat()).vehiculos['ve-def456'].tecno === tecnoNueva && (await tocar(t.page, '#vehSecciones [data-sec="hacer"]'), true) && await hasta(t.page, () => /Documentos por vencer o vencidos \(1\)/.test(document.getElementById('vehContenido').textContent)));
  await hasta(t.page, () => !document.getElementById('shVeh').hidden); await t.page.keyboard.press('Escape');
  log('cambia a Carolina Castillo (Jefe)', await cambiar(t.page, 'jefe'));
  await tocar(t.page, '.tab[data-vista="vehiculos"]'); await tocar(t.page, '#vehSecciones [data-sec="hacer"]');
  await t.page.click('#vehContenido [data-accion="revisar"][data-id="no-001"]'); await abiertaVeh();
  await t.page.fill('#vrNota', 'Se pulió en el taller');
  log('la Jefe revisa el rayón y quedan 3 novedades por revisar (las que nadie ha visto todavía)', await guardarVeh() && (await dat()).novedades['no-001'].revisada === true && await hasta(t.page, () => /Novedades por revisar \(3\)/.test(document.getElementById('vehContenido').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '08-vehiculos-jefe.png'), fullPage: true });


  console.log('4f. Equipos: actas virtuales con firma, Recibidos, agenda y revisión de Soporte');
  const guardarEq = async () => { await t.page.click('#eqPrimario'); return hasta(t.page, () => document.getElementById('shEq').hidden); };
  const errEq = re => hasta(t.page, r => !document.getElementById('eqErr').hidden && new RegExp(r).test(document.getElementById('eqErr').textContent), re.source);
  const abiertaEq = () => t.page.waitForSelector('#shEq:not([hidden])');
  const firmar = async sel => {
    await t.page.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await esp(150);
    const b = await t.page.locator(sel).boundingBox();
    await t.page.mouse.move(b.x + 20, b.y + b.height / 2); await t.page.mouse.down();
    for (let k = 1; k <= 20; k++) await t.page.mouse.move(b.x + 20 + k * (b.width - 40) / 20, b.y + b.height / 2 + Math.sin(k) * b.height / 4);
    await t.page.mouse.up();
  };
  log('cambia a Daniel (Encargado de equipos)', await cambiar(t.page, 'equipos'));
  await tocar(t.page, '.tab[data-vista="equipos"]');
  log('Daniel ve Entregar y Recibir, los 3 Recibidos, el acta con problema y su agenda', await hasta(t.page, () => !document.getElementById('eqBotones').hidden && /Recibidos: mantenimiento y backup \(3\)/.test(document.getElementById('eqContenido').textContent) && !!document.querySelector('#eqContenido [data-accion="corregir"][data-id="ac3"]') && !document.querySelector('#eqContenido [data-accion="revisar"]')));
  await t.page.click('#eqContenido [data-accion="mtto"][data-id="eq-010"]'); await abiertaEq();
  await t.page.fill('#ehNota', 'Tecla arreglada y limpieza general');
  log('Daniel registra el mantenimiento del DEMO-0010', await guardarEq() && await hasta(t.page, () => { const e = JSON.parse(localStorage.getItem('__fb_datos')).equipos['eq-010']; return e.pendientes.mtto === false && e.pendientes.backup === true && /Tecla arreglada/.test(e.historial[e.historial.length - 1].nota); }));
  await t.page.click('#eqContenido [data-accion="backup"][data-id="eq-010"]'); await abiertaEq();
  await t.page.fill('#ehNota', 'Documentos al disco de backup');
  await guardarEq();
  await t.page.click('#eqContenido [data-accion="abodega"][data-id="eq-010"]'); await abiertaEq();
  log('con mantenimiento y backup listos, el DEMO-0010 pasa a bodega', await guardarEq() && await hasta(t.page, () => { const e = JSON.parse(localStorage.getItem('__fb_datos')).equipos['eq-010']; return e.estado === 'bodega' && e.asignadoA === '' && e.ultimoBackup && e.ultimoMtto; }));
  // Escáner de seriales: codigos.js se baja al usarlo. La cámara no se prueba aquí: después del primer intento real se reemplaza el lector por uno falso.
  log('codigos.js no se descarga al abrir la app, solo al tocar Escanear', await t.page.evaluate(() => !window.Codigos && !document.querySelector('script[src^="codigos.js"]')));
  await tocar(t.page, '#eqSecciones [data-sec="equipos"]'); await t.page.waitForSelector('#qEq');
  await t.page.screenshot({ path: path.join(CAPTURAS, '14-equipos-escanear.png') });
  await t.page.click('#eqContenido [data-accion="escanear"]');
  log('al tocar Escanear junto al buscador se baja codigos.js y se abre el lector', await hasta(t.page, () => !!window.Codigos && !!document.querySelector('.cod')));
  await t.page.click('.cod [data-a="cancelar"]');
  log('Cancelar en el lector no cambia nada', await hasta(t.page, () => !document.querySelector('.cod') && document.getElementById('shEq').hidden && document.getElementById('qEq').value === ''));
  log('el lector de códigos se prepara con los archivos de lib/codigos, sin pedir nada a internet', await t.page.evaluate(async () => { try { await window.Codigos.cargar(); const r = performance.getEntriesByType('resource').map(x => x.name); return r.some(n => /lib\/codigos\/zxing_reader\.wasm/.test(n)) && !r.some(n => /jsdelivr/.test(n)); } catch (e) { return String(e); } }));
  const fingir = serial => t.page.evaluate(s => { window.Codigos.leer = async () => s; }, serial);
  const tocarEscaneo = sel => t.page.click(sel + ' [data-accion="escanear"]');
  await fingir('demo-0003'); await tocarEscaneo('#eqContenido');
  log('un serial que existe (aunque venga en minúscula) abre la hoja de vida de ese equipo', await hasta(t.page, () => !document.getElementById('shEq').hidden && /DEMO-0003/.test(document.getElementById('eqT').textContent)));
  await t.page.click('#eqCerrar'); await hasta(t.page, () => document.getElementById('shEq').hidden);
  await fingir('XYZ-999'); await tocarEscaneo('#eqContenido');
  log('un serial que no existe lo dice y lo deja escrito en el buscador', await hasta(t.page, () => /No hay un equipo con el serial XYZ-999/.test(document.getElementById('toast').textContent) && document.getElementById('qEq').value === 'XYZ-999' && /0 de \d+ equipos/.test(document.getElementById('eqContenido').textContent)));
  await t.page.fill('#qEq', '');
  await t.page.click('#btnEntregar'); await abiertaEq(); await esp(100);
  await fingir('demo-0007'); await tocarEscaneo('#eqCampos');
  log('en la entrega, escanear un equipo de bodega lo marca y abre sus observaciones', await hasta(t.page, () => document.getElementById('ehEq_eq-007').checked && !document.querySelector('[data-fila="eq-007"] .eq-acta-det').hidden && /Marcado: DEMO-0007/.test(document.getElementById('toast').textContent)));
  await esp(300); await t.page.screenshot({ path: path.join(CAPTURAS, '14b-entrega-escanear.png') });
  await fingir('DEMO-0001'); await tocarEscaneo('#eqCampos');
  log('en la entrega, escanear un equipo que ya tiene alguien dice quién lo tiene y no lo marca', await hasta(t.page, () => /DEMO-0001 no se puede entregar: lo tiene Jorge Ibarra/.test(document.getElementById('toast').textContent)) && !(await t.page.$('#ehEq_eq-001')));
  await fingir('NOEXISTE1'); await tocarEscaneo('#eqCampos');
  log('en la entrega, un serial que no existe solo avisa', await hasta(t.page, () => /No hay un equipo con el serial NOEXISTE1/.test(document.getElementById('toast').textContent)));
  await t.page.click('#eqCerrar'); await t.page.click('#cfSi'); await hasta(t.page, () => document.getElementById('shEq').hidden);
  await t.page.click('#btnDevolver'); await abiertaEq(); await esp(100);
  await t.page.selectOption('#ehQuien', '1020304050');
  await fingir('DEMO-0004'); await tocarEscaneo('#eqCampos');
  log('en la devolución, escanear el equipo de otra persona cambia la lista a su nombre y lo marca', await hasta(t.page, () => document.getElementById('ehQuien').value !== '1020304050' && /Liliana Torres/.test(document.getElementById('ehQuien').selectedOptions[0].textContent) && !!document.getElementById('ehEqD_eq-004') && document.getElementById('ehEqD_eq-004').checked && /Es de Liliana Torres/.test(document.getElementById('toast').textContent)));
  await t.page.click('#eqCerrar'); await t.page.click('#cfSi'); await hasta(t.page, () => document.getElementById('shEq').hidden);
  await tocar(t.page, '#eqSecciones [data-sec="hacer"]');
  // «¿Salir sin guardar?» en la hoja de actas
  const salirPreguntaEq = () => hasta(t.page, () => !document.getElementById('shConfirmar').hidden && /Salir sin guardar/.test(document.getElementById('cfSi').textContent));
  await t.page.click('#btnEntregar'); await abiertaEq(); await esp(100);
  await t.page.click('#eqCerrar');
  log('sin escribir nada, Cancelar cierra el acta sin preguntar', await hasta(t.page, () => document.getElementById('shEq').hidden && document.getElementById('shConfirmar').hidden));
  await t.page.click('#btnEntregar'); await abiertaEq(); await esp(100);
  await t.page.fill('#ehPersona', 'Persona Borrador');
  await t.page.click('#eqCerrar');
  log('con el nombre escrito, Cancelar pregunta «¿Salir sin guardar?» y el acta sigue abierta', await salirPreguntaEq() && !(await t.page.evaluate(() => document.getElementById('shEq').hidden)));
  await esp(500); await t.page.screenshot({ path: path.join(CAPTURAS, '13b-salir-sin-guardar.png') });
  await t.page.click('#cfNo');
  log('si dice Cancelar, el acta conserva lo escrito', await hasta(t.page, () => document.getElementById('shConfirmar').hidden && !document.getElementById('shEq').hidden && document.getElementById('ehPersona').value === 'Persona Borrador'));
  await t.page.keyboard.press('Escape');
  log('Escape también pregunta en el acta', await salirPreguntaEq());
  await t.page.click('#cfSi');
  log('«Salir sin guardar» cierra el acta', await hasta(t.page, () => document.getElementById('shEq').hidden && document.getElementById('shConfirmar').hidden));
  await t.page.click('#btnEntregar'); await abiertaEq(); await esp(100);
  await firmar('#ehFirmaP');
  await t.page.click('#eqCerrar');
  log('solo con la firma dibujada también pregunta antes de cerrar', await salirPreguntaEq());
  await t.page.click('#cfSi');
  await hasta(t.page, () => document.getElementById('shEq').hidden);
  await t.page.click('#eqContenido [data-accion="ver"]'); await abiertaEq(); await esp(100);
  await t.page.click('#eqCerrar');
  log('la hoja de vida de un equipo (solo ver) se cierra sin preguntar', await hasta(t.page, () => document.getElementById('shEq').hidden && document.getElementById('shConfirmar').hidden));
  await t.page.click('#btnEntregar'); await abiertaEq();
  await t.page.selectOption('#ehProy', 'PCN-01');
  log('el acta tiene los campos de la hoja: fecha, cédula, nombre, proyecto, código, equipos, otros y firma', await hasta(t.page, () => ['ehFecha', 'ehCedula', 'ehPersona', 'ehProy', 'ehCodigo', 'ehFirmaP'].every(i => document.getElementById(i)) && document.querySelectorAll('#eqCampos input[data-otro]').length === 10 && document.getElementById('ehCodigo').value === 'PCN-01'));
  await t.page.fill('#ehPersona', 'Rosa Prueba Gómez'); await t.page.fill('#ehCedula', '1060708090');
  await t.page.locator('#ehEq_eq-007').check({ force: true });
  log('al marcar el portátil se abren sus observaciones y se suma el cargador en «Otros»', await hasta(t.page, () => !document.querySelector('[data-fila="eq-007"] .eq-acta-det').hidden && document.querySelector('input[data-otro="Cargador"]').value === '1' && document.getElementById('ehFirmaPCC').textContent === '1060708090'));
  await t.page.fill('#ehObs_eq-007', 'ThinkPad con su funda'); await t.page.fill('#ehOt_7', '1');
  await t.page.click('#eqPrimario');
  log('sin la firma de quien recibe no deja guardar el acta', await errEq(/firma de quien recibe/));
  await firmar('#ehFirmaP');
  await t.page.screenshot({ path: path.join(CAPTURAS, '13-acta-virtual.png'), fullPage: true });
  log('el acta se guarda en Bogotá (ac-bog-19, AC-0019) con sus datos, otros y la firma sin pisar las de otras sedes; el equipo queda asignado y Soporte recibe el aviso', await guardarEq() && await (async () => { const d = await dat(); const h = Object.values(d.hojas).find(x => x.persona === 'Rosa Prueba Gómez'); const e = d.equipos['eq-007']; const hid = Object.keys(d.hojas).find(k => d.hojas[k] === h); return !!h && hid === 'ac-bog-19' && h.numero === 19 && h.sede === 'Bogotá' && !!d.hojas.ac10 && h.codigoProyecto === 'PCN-01' && h.proyectoId === 'PCN-01' && e.proyectoId === 'PCN-01' && h.equipos[0].obs === 'ThinkPad con su funda' && JSON.stringify(h.otros) === '[{"nombre":"Morral","cantidad":1},{"nombre":"Cargador","cantidad":1}]' && /^data:image\/png;base64,/.test(h.firmaPersona) && h.firmaPersona.length < 80000 && h.revision === 'pendiente' && Array.isArray(h.devoluciones) && !h.devoluciones.length && !h.foto && e.asignadoCedula === '1060708090' && e.estado === 'asignado' && e.asignadoA === 'Rosa Prueba Gómez' && e.historial[e.historial.length - 1].hojaId === hid && Object.values(d.avisos).some(a => a.para === 'soporte' && /Acta de entrega/.test(a.titulo)); })());
  await t.page.click('#btnDevolver'); await abiertaEq();
  await t.page.selectOption('#ehQuien', '1020304050');
  log('en la devolución salen los equipos de esa persona por acta, ya marcados, y su cédula', await hasta(t.page, () => !!document.querySelector('#ehEqD_eq-001') && document.querySelector('#ehEqD_eq-001').checked && document.querySelector('#ehEqD_eq-001').dataset.hoja === 'ac1' && document.getElementById('ehFirmaPCC').textContent === '1020304050' && /AC-0001/.test(document.getElementById('ehLista').textContent)));
  await t.page.fill('#ehObsD_eq-001', 'Bisagra floja');
  await t.page.click('#eqPrimario');
  log('sin la firma de quien devuelve no deja guardar', await errEq(/firma de quien devuelve/));
  await firmar('#ehFirmaP');
  log('la devolución se anota en la misma acta (fecha y firma) y el equipo queda en Recibidos', await guardarEq() && await (async () => { const d = await dat(); const e = d.equipos['eq-001'], h = d.hojas.ac1; return h.devoluciones.length === 1 && h.devoluciones[0].equipos[0] === 'eq-001' && /^data:image\/png/.test(h.devoluciones[0].firma) && h.revision === 'pendiente' && e.estado === 'recibido' && e.pendientes.mtto && e.pendientes.backup && /Bisagra floja/.test(e.obs) && e.historial.slice(-1)[0].hojaId === 'ac1'; })(), await texto(t.page, '#eqErr') + ' | ' + JSON.stringify(Object.values((await dat()).hojas).map(x => [x.numero, x.tipo, x.persona])));
  await t.page.click('#eqContenido [data-accion="corregir"][data-id="ac3"]'); await abiertaEq();
  await t.page.fill('#ehCedula', '1040506071');
  log('Daniel corrige el acta con problema (también queda corregida en el equipo) y vuelve a Soporte', await guardarEq() && await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.hojas.ac3.revision === 'pendiente' && d.hojas.ac3.cedula === '1040506071' && d.equipos['eq-005'].asignadoCedula === '1040506071'; }));
  await t.page.click('#eqContenido [data-accion="hecha"][data-id="ta-001"]'); await abiertaEq();
  await t.page.fill('#ehNota', 'Batería revisada y equipo limpio');
  log('Daniel marca hecha la tarea de la agenda y se actualiza el mantenimiento del equipo', await guardarEq() && await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.tareasEq['ta-001'].estado === 'hecha' && d.equipos['eq-002'].historial.slice(-1)[0].tipo === 'mantenimiento' && Object.values(d.avisos).some(a => a.para === 'soporte' && /hecho/.test(a.titulo)); }));
  log('cambia a Valentina (Soporte, revisa actas)', await cambiar(t.page, 'soporte'));
  await tocar(t.page, '.tab[data-vista="equipos"]');
  log('Valentina tiene 6 actas por revisar y no tiene botones de entregar', await hasta(t.page, () => /Actas por revisar \(6\)/.test(document.getElementById('eqContenido').textContent) && document.getElementById('eqBotones').hidden), await texto(t.page, '#eqContenido'));
  await t.page.click('#eqContenido [data-accion="revisar"][data-id="ac4"]'); await abiertaEq();
  log('al revisar ve el acta igual a la hoja: datos, tabla de equipos y otros, firma de entrega y de devolución', await hasta(t.page, () => { const x = document.getElementById('eqCampos').textContent; return !!document.querySelector('#eqCampos .acta-doc') && document.querySelectorAll('#eqCampos .acta-firma img').length === 2 && /ENTREGA DE EQUIPOS Y HERRAMIENTAS/.test(x) && /COMPUTADORA PORTÁTIL/.test(x) && /DEMO-0010/.test(x) && /FECHA DE DEVOLUCIÓN/.test(x) && /OTROS/.test(x) && /MORRAL/.test(x); }));
  log('Valentina marca bien el acta', await guardarEq() && await hasta(t.page, () => { const h = JSON.parse(localStorage.getItem('__fb_datos')).hojas.ac4; return h.revision === 'ok' && h.revisadaPor === 'Ángel Ortiz'; }));
  const idRosa = Object.entries((await dat()).hojas).find(([, x]) => x.persona === 'Rosa Prueba Gómez')[0];
  await t.page.click(`#eqContenido [data-accion="revisar"][data-id="${idRosa}"]`); await abiertaEq();
  await t.page.locator('input[name="ehRev"][value="problema"]').check({ force: true });
  await t.page.click('#eqPrimario');
  log('si tiene un problema, pide decir qué está mal', await errEq(/qué está mal/));
  await t.page.fill('#ehNotaRev', 'Falta el cargo completo');
  log('el acta queda con problema y al Encargado le llega el aviso', await guardarEq() && await hasta(t.page, i => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.hojas[i].revision === 'problema' && /cargo/.test(d.hojas[i].notaRevision) && Object.values(d.avisos).some(a => a.para === 'equipos' && /problema/.test(a.titulo)); }, idRosa));
  await t.page.click('#eqContenido [data-accion="programar"]'); await abiertaEq();
  await t.page.selectOption('#ehEq', 'eq-009'); await t.page.selectOption('#ehTipo', 'backup'); await t.page.fill('#ehNota', 'Revisar que las copias abran');
  log('Valentina le programa un backup al Encargado', await guardarEq() && await hasta(t.page, () => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).tareasEq).some(x => x.equipoId === 'eq-009' && x.tipo === 'backup' && x.pidio === 'Ángel Ortiz' && x.estado === 'pendiente')));
  await tocar(t.page, '#eqSecciones [data-sec="actas"]');
  await t.page.click('#eqContenido [data-accion="veracta"][data-id="ac2"]'); await abiertaEq();
  log('cualquier acta se puede imprimir o guardar en PDF', await hasta(t.page, () => !!document.querySelector('#eqCampos [data-accion="imprimir"]') && /AC-0002/.test(document.getElementById('eqCampos').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '14-acta-documento.png'), fullPage: true });
  await t.page.keyboard.press('Escape');
  await tocar(t.page, '#eqSecciones [data-sec="personas"]');
  await t.page.click('#eqContenido [data-accion="persona"][data-clave="1030405060"]'); await abiertaEq();
  log('el historial por persona muestra sus equipos y sus actas', await hasta(t.page, () => /Equipos que tiene \(1\)/.test(document.getElementById('eqCampos').textContent) && /Actas \(2\)/.test(document.getElementById('eqCampos').textContent)));
  await t.page.keyboard.press('Escape');
  log('cambia a Ricardo (Gerente)', await cambiar(t.page, 'gerente'));
  await tocar(t.page, '.tab[data-vista="equipos"]');
  log('el Gerente ve solo Resumen en Equipos, sin botones', await hasta(t.page, () => [...document.querySelectorAll('#eqSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'resumen' && document.getElementById('eqBotones').hidden && document.getElementById('btnNuevoEq').hidden && /Actas este mes/.test(document.getElementById('eqContenido').textContent)));
  await tocar(t.page, '.tab[data-vista="inicio"]');

  log('cambia de nuevo a Fredy Torres', await cambiar(t.page, 'compras'));
  await t.page.reload();
  log('al recargar sigue con Luis, y la campana trae los 4 avisos nuevos (llanta, taladro, la cafetera del Gerente general y «Llegó tu compra»)', await hasta(t.page, () => document.getElementById('avatarTop').classList.contains('av-compras') && document.getElementById('badgeAvisos').textContent === '4', null, 8000), await texto(t.page, '#badgeAvisos'));

  console.log('4f. Coordinadora de compras, Gerente general y los demás Gerentes');
  const cambiarCorreo = async (correo, rol) => { await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])'); await t.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; })); await t.page.click(`#personaLista [data-correo="${correo}"]`); return hasta(t.page, r => document.getElementById('avatarTop').classList.contains('av-' + r) && document.getElementById('shPersona').hidden, rol); };
  log('cambia a Santiago Valencia (Gerente, pero no general)', await cambiarCorreo('gerente.santiago.valencia@example.com', 'gerente'));
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('el Gerente que no es general solo ve: sin «Te toca a ti», sin botón de monto y con el aviso de quién autoriza', await hasta(t.page, () => { const x = document.getElementById('invContenido').textContent; return /Solo ves/.test(x) && /Coordinador de compras/.test(x) && /Gerente general/.test(x) && !/Te toca a ti/.test(x) && !document.querySelector('#invContenido [data-accion="autorizar"], #invContenido [data-accion="monto"]'); }), await texto(t.page, '#invContenido'));
  log('para él el botón dice «Pedir una compra» (no «Hacer»: su compra no nace autorizada)', (await texto(t.page, '#btnPedirCompraTxt')) === 'Pedir una compra');
  log('el Gerente tampoco tiene pestaña de Compras para aprobar o comprar: Proyectos, Resumen del mes y «Lo mío» (lo que él mismo pidió)', ['resumen,proyectos', 'resumen,hacer,proyectos'].includes(await secs()), await secs());
  await abrirHojaInv('#btnPedirCompra');
  await t.page.fill('#acQue', 'Sillas para la sala de juntas'); await t.page.fill('#acCant', '4'); await t.page.fill('#acValor', '1600000'); await t.page.fill('#acPara', 'Para la sala de juntas');
  await enviarHoja();
  const cs = await (async () => { await hasta(t.page, () => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).compras).some(c => c.que === 'Sillas para la sala de juntas')); return compraPor(c => c.que === 'Sillas para la sala de juntas'); })();
  log('la compra de un Gerente que no es general nace «pedido» y avisa a la Coordinadora', cs.estado === 'pedido' && cs.pideRol === 'gerente' && cs.autoriza === '' && Object.values((await dI()).avisos).some(a => a.para === 'coordcompras' && /Sillas para la sala/.test(a.texto)));

  log('cambia a Mauricio Giraldo (Coordinador de compras)', await cambiar(t.page, 'coordcompras'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  log('la Coordinadora tiene los botones de autorizar y de marcar revisada la compra sin autorización, y no puede comprar ni recibir', await hasta(t.page, id => !!document.querySelector(`#invContenido [data-accion="autorizar"][data-id="${id}"]`) && !!document.querySelector('#invContenido [data-accion="revisada"]') && !document.querySelector('#invContenido [data-accion="comprar"], #invContenido [data-accion="recibir"]'), cs.id));
  await t.page.click('#invContenido [data-accion="revisada"]');
  await t.page.waitForSelector('#shAccion:not([hidden])'); await t.page.fill('#acNota', 'Fue una urgencia'); await t.page.click('#acPrimario');
  log('la Coordinadora marca revisada la compra sin autorización y queda en su historial', await hasta(t.page, () => { const c = JSON.parse(localStorage.getItem('__fb_datos')).compras['co-008']; return c.revisada === true && c.historial.some(h => /Fue una urgencia/.test(h.texto)); }));
  await abrirHojaInv('#btnPedirCompra');
  log('al pedir, la Coordinadora lee que su compra la autoriza el Gerente general', /Gerente general/.test(await texto(t.page, '#acSub')));
  await t.page.fill('#acQue', 'Escritorio para compras'); await t.page.fill('#acCant', '1'); await t.page.fill('#acValor', '700000'); await t.page.fill('#acPara', 'Para el equipo de compras');
  await enviarHoja();
  const cc = await (async () => { await hasta(t.page, () => Object.values(JSON.parse(localStorage.getItem('__fb_datos')).compras).some(c => c.que === 'Escritorio para compras')); return compraPor(c => c.que === 'Escritorio para compras'); })();
  log('lo que pide la Coordinadora queda «pedido» y avisa al Gerente general (no a ella)', cc.estado === 'pedido' && cc.pideRol === 'coordcompras' && Object.values((await dI()).avisos).some(a => a.para === 'gerente' && /Escritorio para compras/.test(a.texto)) && !Object.values((await dI()).avisos).some(a => a.para === 'coordcompras' && /Escritorio para compras/.test(a.texto)));
  await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  log('ella no puede autorizar lo suyo (le toca al Gerente general)', await hasta(t.page, id => !!document.querySelector(`#invContenido .tarea [data-id="${id}"], #invContenido [data-id="${id}"]`) || /Escritorio para compras/.test(document.getElementById('invContenido').textContent), cc.id) && await t.page.evaluate(id => !document.querySelector(`#invContenido [data-accion="autorizar"][data-id="${id}"]`), cc.id));
  await abrirHojaInv(`#invContenido [data-accion="autorizar"][data-id="${cs.id}"]`);
  await enviarHoja();
  log('la Coordinadora autoriza la compra de Santiago (1.600.000, menos de 5 millones): queda «autorizado» directo', await hasta(t.page, id => { const c = JSON.parse(localStorage.getItem('__fb_datos')).compras[id]; return c.estado === 'autorizado' && c.autoriza === 'Mauricio Giraldo' && c.autorizaJefe === 'Mauricio Giraldo'; }, cs.id));

  log('cambia a Oscar Muñoz (Gerente general)', await cambiar(t.page, 'gerente'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="resumen"]');
  log('al Gerente general le toca lo que pidió la Coordinadora (y solo eso)', await hasta(t.page, id => /Te toca a ti \(1\)/.test(document.getElementById('invContenido').textContent) && document.querySelectorAll('#invContenido [data-accion="autorizar"]').length === 1 && !!document.querySelector(`#invContenido [data-accion="autorizar"][data-id="${id}"]`), cc.id));
  await abrirHojaInv(`#invContenido [data-accion="autorizar"][data-id="${cc.id}"]`);
  await enviarHoja();
  log('el Gerente general autoriza el escritorio de la Coordinadora directo: queda «autorizado»', await hasta(t.page, id => { const c = JSON.parse(localStorage.getItem('__fb_datos')).compras[id]; return c.estado === 'autorizado' && c.autoriza === 'Oscar Muñoz' && c.historial.some(h => h.texto === 'El Gerente general autorizó la compra'); }, cc.id));

  console.log('5. Reiniciar los datos (solo Jefe)');
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
  log('Luis no ve el botón de reiniciar', await t.page.locator('#ajustesJefe').isHidden());
  await t.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
  await t.page.click('#personaLista [data-rol="jefe"]');
  await hasta(t.page, () => document.getElementById('avatarTop').classList.contains('av-jefe'));
  // Se cambia algo a mano (como si alguien hubiera usado la demo) y se agrega un registro de más.
  await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')); d.compras['co-001'].estado = 'rechazado'; d.compras['extra-1'] = { que: 'sobra' }; localStorage.setItem('__fb_datos', JSON.stringify(d)); });
  await t.page.reload(); await datosListos(t.page);
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
  await t.page.click('#btnReiniciar');
  log('pide confirmar dentro de la app', await hasta(t.page, () => !document.getElementById('shConfirmar').hidden));
  await t.page.click('#cfNo');
  log('Cancelar no borra nada', await t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')).compras['extra-1'] != null));
  await t.page.click('#btnReiniciar'); await t.page.click('#cfSi');
  log('Reiniciar devuelve los datos de ejemplo y quita lo que sobraba', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.compras['co-001'].estado === 'pedido' && !d.compras['extra-1']; }));
  log('después de reiniciar avisa que quedó listo', await hasta(t.page, () => /reiniciados/.test(document.getElementById('toast').textContent)));

  console.log('2d. Las 3 bodegas en cada cosa (datos de ejemplo recién cargados)');
  {
    const BODS = ['Riohacha', 'Guamal', 'Bogotá'];
    const secInv = async k => { await tocar(t.page, `#invSecciones [data-sec="${k}"]`); await esp(350); };
    const filas = sel => t.page.evaluate(s => [...document.querySelectorAll(s)].map(c => c.textContent.replace(/\s+/g, ' ').trim()), sel);
    const hojaAb = () => t.page.waitForSelector('#shAccion:not([hidden])');
    const hojaCerrada = () => hasta(t.page, () => document.getElementById('shAccion').hidden);
    const cerrarHoja = async () => { await t.page.keyboard.press('Escape'); await esp(250); if (await t.page.evaluate(() => !document.getElementById('shConfirmar').hidden)) { await t.page.click('#cfSi'); await esp(250); } };
    const errHoja = re => hasta(t.page, r => !document.getElementById('acErr').hidden && new RegExp(r).test(document.getElementById('acErr').textContent), re.source);
    await tocar(t.page, '.tab[data-vista="inventario"]'); await esp(500);
    const dX = await datosApp(), movsX = Object.values(dX.movimientos);
    log('todos los movimientos de ejemplo (78) traen una bodega válida y es la de su artículo', movsX.length === 78 && movsX.every(m => BODS.includes(m.bodega) && dX.articulos[m.articuloId] && dX.articulos[m.articuloId].bodega === m.bodega));
    // Movimientos: empieza en «Todas» aunque en Bodega esté escogida Guamal, y el filtro Bogotá deja solo lo de Bogotá
    await secInv('existencias'); await t.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'Guamal');
    await secInv('movimientos');
    log('Movimientos empieza en «Todas las bodegas» (aunque Bodega tenga Guamal escogida), cada bodega trae su número y la lista larga muestra 50 con «Ver más (28 más)»', await hasta(t.page, n => { const s = document.querySelector('#invContenido select[data-sub-sel="bodMov"]'); const ops = s ? [...s.options] : []; const num = o => Number((/\((\d+)\)/.exec(o.textContent) || [])[1] || 0); return !!s && ops.map(x => x.value).join() === 'todas,Riohacha,Guamal,Bogotá' && s.value === 'todas' && ops.map(num).join() === n.join() && document.querySelectorAll('#invContenido .card.mov').length === 50 && /Ver más \(28 más\)/.test((document.querySelector('#invContenido .ver-mas') || {}).textContent || ''); }, [78].concat(BODS.map(b => movsX.filter(m => m.bodega === b).length))), (await filas('#invContenido select[data-sub-sel="bodMov"] option')).join(' | '));
    await t.page.selectOption('#invContenido select[data-sub-sel="bodMov"]', 'Bogotá'); await esp(300);
    log('el filtro Bogotá deja solo los movimientos de Bogotá (cada uno con su etiqueta de bodega)', await hasta(t.page, n => { const c = [...document.querySelectorAll('#invContenido .card.mov')]; return c.length === n && c.every(x => /Bogotá/.test(x.querySelector('.docs').textContent)); }, movsX.filter(m => m.bodega === 'Bogotá').length));
    await t.page.screenshot({ path: path.join(CAPTURAS, '33-movimientos-por-bodega.png'), fullPage: true });
    for (const b of ['Riohacha', 'Guamal']) {
      await t.page.selectOption('#invContenido select[data-sub-sel="bodMov"]', b); await esp(250);
      log(`el traslado de ejemplo de los tapabocas se ve en la bodega de ${b} («Traslado de Riohacha a Guamal»)`, (await filas('#invContenido .card.mov')).some(x => /Tapabocas/.test(x) && /Traslado de Riohacha a Guamal/.test(x)));
    }
    await t.page.selectOption('#invContenido select[data-sub-sel="bodMov"]', 'todas');
    await t.page.fill('#qInventario', 'Guamal');
    log('el buscador de Movimientos encuentra «Guamal» (la bodega también se busca)', await hasta(t.page, () => { const c = [...document.querySelectorAll('#invContenido .card.mov')]; return c.length >= 5 && c.length < 30 && c.every(x => /Guamal/.test(x.textContent)); }));
    await t.page.fill('#qInventario', ''); await hasta(t.page, () => document.querySelectorAll('#invContenido .card.mov').length === 50);
    await t.page.selectOption('#invContenido select[data-sub-sel="bodMov"]', 'todas');
    await secInv('existencias'); await t.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'todas');
    // Entregar es de Bodega (Andrés Beltrán): la Jefe solo ve
    log('cambia a Andrés Beltrán (Bodega) para entregar el pedido', await cambiar(t.page, 'asistente'));
    await tocar(t.page, '.tab[data-vista="inventario"]'); await esp(300);
    // Qué hay que hacer: la tarea del pedido de botas (Riohacha agotada, Bogotá con 10)
    await secInv('hacer');
    await t.page.selectOption('#invContenido select[data-sub-sel="bodHacer"]', 'todas'); await esp(200);   // Bodega empieza en la bodega de su sede (Bogotá)
    const tarea = await t.page.evaluate(() => { const b = document.querySelector('#invContenido [data-accion="entregar"][data-id="so-006"]'), c = b && b.closest('.card'); return c ? { texto: c.textContent.replace(/\s+/g, ' '), botones: [...c.querySelectorAll('button')].map(x => x.textContent.trim()) } : null; });
    log('la tarea del pedido so-006 dice «En Bogotá hay 10 pares» y trae el botón «Entregar desde Bogotá»', !!tarea && /En Bogotá hay 10 pares/.test(tarea.texto) && tarea.botones.includes('Entregar desde Bogotá'), JSON.stringify(tarea));
    // Entregar desde otra bodega: sin motivo da error; con motivo baja la de Bogotá y no toca la de Riohacha
    await t.page.click('#invContenido [data-accion="entregar"][data-id="so-006"][data-desde]'); await hojaAb();
    log('la hoja dice «Sale de la bodega», propone Bogotá y trae el motivo ya escrito («En Riohacha no había»)', await hasta(t.page, () => { const s = document.getElementById('acDesde'); return !!s && s.value === 'ar-019' && !document.getElementById('acMotivoBodBox').hidden && /^En Riohacha no había/.test(document.getElementById('acMotivoBod').value) && document.getElementById('acCant').value === '4'; }));
    await t.page.fill('#acMotivoBod', ''); await t.page.click('#acPrimario');
    log('entregar desde otra bodega sin motivo da error y no guarda nada', await errHoja(/Escribe por qué sale de otra bodega/) && (await datosApp()).solicitudes['so-006'].estado === 'pendiente');
    await t.page.fill('#acMotivoBod', 'En Riohacha no había botas');
    await t.page.screenshot({ path: path.join(CAPTURAS, '34-entregar-desde-otra-bodega.png') });
    await t.page.click('#acPrimario'); await hojaCerrada();
    const dE = await datosApp(), soE = dE.solicitudes['so-006'], mE = Object.values(dE.movimientos).find(m => m.solicitudId === 'so-006');
    log('con motivo: Bogotá baja 4 (10 a 6), las botas de Riohacha siguen en 0 y el pedido queda entregado', dE.articulos['ar-019'].cantidad === 6 && dE.articulos['ar-001'].cantidad === 0 && soE.estado === 'entregada');
    log('el movimiento queda en Bogotá («pedido para Riohacha», con el motivo) y el pedido guarda de dónde salió', !!mE && mE.bodega === 'Bogotá' && mE.bodegaPedida === 'Riohacha' && mE.motivoBodega === 'En Riohacha no había botas' && mE.articuloId === 'ar-019' && soE.bodegaSurte === 'Bogotá' && soE.articuloSurteId === 'ar-019' && soE.motivoBodega === 'En Riohacha no había botas', JSON.stringify([mE, soE]));
    await secInv('movimientos');
    const entregaEn = async b => { await t.page.selectOption('#invContenido select[data-sub-sel="bodMov"]', b); await esp(250); return (await filas('#invContenido .card.mov')).some(x => /Botas/.test(x) && /Elkin Bruno/.test(x) && /pedido para Riohacha/.test(x) && /Por qué salió de otra bodega: En Riohacha no había botas/.test(x)); };
    log('en Movimientos la entrega sale con el filtro Bogotá (pedido para Riohacha, con el porqué) y NO con el de Riohacha (allá no cambió nada)', (await entregaEn('Bogotá')) && !(await entregaEn('Riohacha')));
    await t.page.selectOption('#invContenido select[data-sub-sel="bodMov"]', 'todas');
    // Pedidos: sale con el filtro Riohacha (la que pidió) y con Bogotá (la que entregó)
    await secInv('solicitudes'); await t.page.selectOption('#invContenido select[data-sub-sel="solicitudes"]', 'todos');
    const salio = async b => { await t.page.selectOption('#invContenido select[data-sub-sel="bodSol"]', b); await esp(250); return (await filas('#invContenido .card.tarea')).some(x => /Botas de seguridad talla 40/.test(x) && /Salió de Bogotá: En Riohacha no había botas/.test(x)); };
    log('el pedido entregado desde Bogotá sale con el filtro Riohacha y con el filtro Bogotá, y dice «Salió de Bogotá»', (await salio('Riohacha')) && (await salio('Bogotá')) && !(await salio('Guamal')));
    await t.page.selectOption('#invContenido select[data-sub-sel="bodSol"]', 'todas');
    await t.page.click('#invContenido [data-accion="versol"][data-id="so-006"]'); await hojaAb(); await esp(300);
    const pasos = await filas('#acCampos ol.linea li b');
    log('el recorrido del pedido va en orden: pidió, salió de la bodega de Bogotá, se entregó', pasos.length === 3 && /^Pidió 4 pares de Botas de seguridad talla 40/.test(pasos[0]) && pasos[1] === 'Salió de la bodega de Bogotá' && pasos[2] === 'Se entregó', JSON.stringify(pasos));
    await t.page.screenshot({ path: path.join(CAPTURAS, '35-pedido-recorrido.png') });
    await cerrarHoja();
    // Quien solo pide ve «Salió de Bogotá» y ningún botón de bodega
    log('cambia a Elkin Bruno (logística, solo pide material)', await cambiar(t.page, 'logistica'));
    await tocar(t.page, '.tab[data-vista="inventario"]'); await esp(300);
    await t.page.click('#btnPedirMaterial'); await hojaAb();
    log('«Pedir material» pregunta primero para qué bodega (las 3, empieza en Riohacha) y luego da los artículos de esa bodega', await hasta(t.page, () => { const s = document.getElementById('acBod'); return !!s && [...s.options].map(o => o.value).join() === 'Riohacha,Guamal,Bogotá' && s.value === 'Riohacha' && document.querySelectorAll('#acArt optgroup')[0].label === 'Bodega de Riohacha'; }));
    await t.page.selectOption('#acBod', 'Guamal'); await esp(200); await t.page.selectOption('#acArt', 'ar-020');
    await t.page.fill('#acCant', '1'); await t.page.fill('#acPara', 'Prueba de pedido por bodega'); await t.page.click('#acPrimario'); await hojaCerrada();
    const dP = await datosApp(), soP = Object.values(dP.solicitudes).find(x => x.paraQue === 'Prueba de pedido por bodega'), avP = Object.values(dP.avisos).find(a => a.titulo === 'Nuevo pedido de material' && /Tapabocas/.test(a.texto) && /Guamal/.test(a.texto));
    log('el pedido guarda la bodega pedida (Guamal), el aviso la nombra y el teléfono la recuerda para la próxima', !!soP && soP.bodega === 'Guamal' && soP.articuloId === 'ar-020' && !!avP && /para la bodega de Guamal/.test(avP.texto) && await t.page.evaluate(() => localStorage.getItem('inv.miBodega') === 'Guamal'), JSON.stringify([soP, avP]));
    await t.page.click('#btnPedirMaterial'); await hojaAb();
    log('al volver a pedir, ya viene escogida Guamal', await hasta(t.page, () => document.getElementById('acBod').value === 'Guamal'));
    await cerrarHoja();
    await secInv('hacer');
    const mio = await t.page.evaluate(() => ({ txt: [...document.querySelectorAll('#invContenido .card.tarea')].map(c => c.textContent.replace(/\s+/g, ' ')).find(x => /Botas de seguridad talla 40/.test(x)) || '', acc: [...document.querySelectorAll('#invContenido [data-accion]')].map(b => b.dataset.accion).filter(a => ['entregar', 'noentregar', 'traer', 'recibir', 'pedir'].includes(a)) }));
    log('quien solo pide ve «Salió de Bogotá» en su pedido y ningún botón de entregar ni de traer', /Salió de Bogotá/.test(mio.txt) && mio.acc.length === 0, JSON.stringify(mio));
    log('cambia a Fredy Torres (Compras): hace las compras y ve a qué bodega van', await cambiar(t.page, 'compras'));
    await tocar(t.page, '.tab[data-vista="inventario"]');
    // Compras: la bodega a la vista, el filtro y la línea de una compra nueva
    await secInv('compras'); await elegirFiltro(t.page, '#invContenido', '.chip[data-sub="compras"][data-val="todas"]'); await esp(250);
    log('la compra co-003 (resmas) dice «va a Guamal» y lleva su etiqueta de bodega', (await filas('#invContenido [data-accion="vercompra"][data-id="co-003"]')).some(x => /va a Guamal/.test(x) && /Guamal/.test(x)));
    await t.page.selectOption('#invContenido select[data-sub-sel="bodCom"]', 'Guamal'); await esp(250);
    const idsG = await t.page.evaluate(() => [...document.querySelectorAll('#invContenido [data-accion="vercompra"]')].map(c => c.dataset.id));
    await t.page.selectOption('#invContenido select[data-sub-sel="bodCom"]', 'Riohacha'); await esp(250);
    const idsR = await t.page.evaluate(() => [...document.querySelectorAll('#invContenido [data-accion="vercompra"]')].map(c => c.dataset.id));
    log('el filtro de bodega de Compras funciona: Guamal trae co-003 y Riohacha no', idsG.includes('co-003') && idsG.length < 14 && !idsR.includes('co-003') && idsR.length >= 1, JSON.stringify([idsG, idsR]));
    await t.page.selectOption('#invContenido select[data-sub-sel="bodCom"]', 'todas');
    await t.page.click('#btnPedirCompra'); await hojaAb();
    await t.page.selectOption('#acVa', 'si'); await t.page.selectOption('#acArt', 'ar-018'); await esp(200); await t.page.click('#acPrimario'); await hojaCerrada();
    const cN = Object.values((await datosApp()).compras).find(c => c.que === 'Linterna recargable' && c.pide === 'Fredy Torres');
    log('una compra nueva de un artículo de Bogotá guarda la bodega en su línea', !!cN && cN.lineas.length === 1 && cN.lineas[0].bodega === 'Bogotá' && cN.lineas[0].articuloId === 'ar-018', JSON.stringify(cN));
    // Compra recibida en otra bodega (compra creada aquí)
    await t.page.evaluate(() => window.nube.lote([['set', 'compras', 'co-p8', { que: 'Botas de seguridad talla 40', cantidad: 6, unidad: 'pares', categoria: 'EPP', valorAprox: 510000, paraQue: 'Reponer la bodega', proyecto: 'Proyecto Costa Norte', pide: 'Andrés Beltrán', pideRol: 'asistente', autoriza: 'Mauricio Giraldo', autorizaJefe: '', estado: 'comprado', proveedor: 'Ferretería El Faro', valorReal: 480000, fechaPedido: '2026-11-10', fechaCompra: '2026-11-12', entregadoA: '', motivoRechazo: '', articuloId: 'ar-001', factura: '', revisada: false, historial: [{ fecha: '2026-11-10T10:00:00.000Z', texto: 'Pidió la compra', por: 'Andrés Beltrán' }],
      lineas: [{ que: 'Botas de seguridad talla 40', cantidad: 6, unidad: 'pares', valor: 510000, articuloId: 'ar-001', bodega: 'Riohacha' }] }]]));
    await secInv('compras'); await elegirFiltro(t.page, '#invContenido', '.chip[data-sub="compras"][data-val="todas"]'); await esp(250);
    await t.page.click('#invContenido [data-accion="vercompra"][data-id="co-p8"]'); await hojaAb();
    await t.page.evaluate(() => { window.print = () => {}; });
    await t.page.click('#acCampos [data-accion="imprimirorden"]'); await esp(400);
    log('la orden de compra dice «ENTREGAR EN: Bodega de Riohacha»', await t.page.evaluate(() => { const o = document.getElementById('ordenDoc'); return !!o && /ENTREGAR EN:\s*Bodega de Riohacha/.test(o.textContent); }));
    await t.page.emulateMedia({ media: 'print' }); await esp(250);
    const odoc = await t.page.$('#ordenDoc'); if (odoc) await odoc.screenshot({ path: path.join(CAPTURAS, '40-orden-compra-bodega.png') });
    await t.page.emulateMedia({ media: 'screen' });
    await t.page.evaluate(() => { const i = document.getElementById('impresion'); if (i) i.remove(); document.body.classList.remove('imprimiendo'); });
    // Recibir en bodega es de Bodega (Andrés Beltrán)
    await cerrarHoja();
    log('cambia a Andrés Beltrán (Bodega) para recibir la compra', await cambiar(t.page, 'asistente'));
    await tocar(t.page, '.tab[data-vista="inventario"]'); await esp(300);
    await secInv('compras'); await elegirFiltro(t.page, '#invContenido', '.chip[data-sub="compras"][data-val="todas"]'); await esp(250);
    await t.page.click('#invContenido [data-accion="vercompra"][data-id="co-p8"]'); await hojaAb();
    await t.page.click('#acCampos [data-accion="recibir"]'); await hasta(t.page, () => !!document.getElementById('acBodLlego'));
    await t.page.selectOption('#acBodLlego', 'Bogotá'); await esp(200);
    await t.page.screenshot({ path: path.join(CAPTURAS, '37-recibir-otra-bodega.png') });
    await t.page.click('#acPrimario');
    log('recibir en otra bodega sin motivo da error y la compra sigue sin recibir', await errHoja(/Escribe por qué llegó a otra bodega/) && (await datosApp()).compras['co-p8'].estado === 'comprado');
    await t.page.fill('#acMotivoBod', 'En Riohacha no hay quién reciba'); await t.page.click('#acPrimario'); await hojaCerrada();
    const dR = await datosApp(), mR = Object.values(dR.movimientos).find(m => m.compraId === 'co-p8');
    log('con motivo: las 6 entran a las botas de Bogotá (6 a 12), el movimiento guarda lineaArticuloId y el motivo, y las de Riohacha siguen en 0', dR.compras['co-p8'].estado === 'recibido' && dR.articulos['ar-019'].cantidad === 12 && dR.articulos['ar-001'].cantidad === 0 && !!mR && mR.bodega === 'Bogotá' && mR.articuloId === 'ar-019' && mR.lineaArticuloId === 'ar-001' && mR.motivoBodega === 'En Riohacha no hay quién reciba', JSON.stringify(mR));
    await t.page.click('#invContenido [data-accion="vercompra"][data-id="co-p8"]'); await hojaAb();
    log('el cuadro de la compra dice «llegó a Bogotá» y no dice «faltan»', await hasta(t.page, () => { const x = document.getElementById('acCampos').textContent; return /llegó a Bogotá/.test(x) && !/faltan/.test(x); }));
    await cerrarHoja();
    log('vuelve a Fredy Torres (Compras) para pedir el artículo nuevo', await cambiar(t.page, 'compras'));
    await tocar(t.page, '.tab[data-vista="inventario"]'); await esp(300);
    // Artículo nuevo desde la compra: se pide «Sí» + «Artículo nuevo» + bodega, y el artículo nace al recibir la compra
    const grande = d => Object.entries(d.articulos).map(([id, a]) => Object.assign({ id }, a));
    await secInv('compras');
    await t.page.click('#btnPedirCompra'); await hojaAb();
    await t.page.selectOption('#acVa', 'si'); await esp(200);
    log('«¿Cuál artículo de la bodega?» trae «Artículo nuevo» de primero, pregunta en qué bodega va (las 3; sale la última de este teléfono) y ya no manda a «Agregar artículo»', await hasta(t.page, () => { const s = document.getElementById('acArt'), b = document.getElementById('acBodNuevo'); return s.options[0].value === '__nuevo' && /^Artículo nuevo/.test(s.options[0].textContent) && s.value === '__nuevo' && !!b && !b.closest('[hidden]') && [...b.options].map(o => o.value).join() === 'Riohacha,Guamal,Bogotá' && b.value === 'Guamal' && /Escoge «Artículo nuevo»/.test(document.getElementById('acArtBox').textContent) && !/primero agrégalo/.test(document.getElementById('acArtBox').textContent) && document.getElementById('acQue').value === ''; }));
    await t.page.fill('#acQue', 'Tapabocas'); await t.page.selectOption('#acUni', 'cajas'); await t.page.selectOption('#acBodNuevo', 'Guamal');
    await t.page.fill('#acCant', '5'); await t.page.fill('#acValor', '100000'); await t.page.fill('#acPara', 'Prueba de artículo nuevo');
    await t.page.click('#acPrimario');
    log('pedir un artículo nuevo que ya existe en esa bodega (mismo nombre y unidad, sin mayúsculas ni tildes) da el error y no crea la compra', await errHoja(/Ya existe «Tapabocas» en la bodega de Guamal: escógelo en la lista\./) && !Object.values((await datosApp()).compras).some(c => c.paraQue && /Prueba de artículo nuevo/.test(c.paraQue)));
    await t.page.fill('#acQue', 'Cascos blancos'); await t.page.selectOption('#acUni', 'unidades'); await t.page.selectOption('#acCat', 'EPP');
    await t.page.screenshot({ path: path.join(CAPTURAS, '41-compra-articulo-nuevo.png') });
    await t.page.click('#acPrimario'); await hojaCerrada();
    const cCas = Object.entries((await datosApp()).compras).map(([id, c]) => Object.assign({ id }, c)).find(c => c.que === 'Cascos blancos');
    log('la compra queda con su línea nueva (nuevo true, sin articuloId, bodega Guamal, unidad y categoría) y sin artículo en la compra', !!cCas && cCas.lineas.length === 1 && cCas.articuloId === '' && JSON.stringify(cCas.lineas[0]) === JSON.stringify({ que: 'Cascos blancos', cantidad: 5, unidad: 'unidades', valor: 100000, articuloId: '', bodega: 'Guamal', nuevo: true, categoria: 'EPP' }), JSON.stringify(cCas));
    await t.page.click('#invContenido [data-accion="vercompra"][data-id="' + cCas.id + '"]'); await hojaAb();
    log('la tarjeta dice «va a Guamal» y el detalle «Artículo nuevo: se crea en la bodega de Guamal al recibirla»', await hasta(t.page, () => /Artículo nuevo: se crea en la bodega de Guamal al recibirla/.test(document.getElementById('acCampos').textContent)) && (await filas('#invContenido [data-accion="vercompra"][data-id="' + cCas.id + '"]')).some(x => /va a Guamal/.test(x)));
    await cerrarHoja();
    // Autorizada y comprada (como en las compras de arriba, se deja el estado directo) y la recibe la persona de Bodega
    await t.page.evaluate(id => window.nube.lote([['mezclar', 'compras', id, { estado: 'comprado', autoriza: 'Mauricio Giraldo', proveedor: 'Ferretería El Faro', valorReal: 100000, fechaCompra: window.App.hoyISO() }]]), cCas.id);
    log('cambia a Andrés Beltrán (Bodega)', await cambiar(t.page, 'asistente'));
    await tocar(t.page, '.tab[data-vista="inventario"]'); await esp(300);
    await secInv('hacer');
    await t.page.selectOption('#invContenido select[data-sub-sel="bodHacer"]', 'todas'); await esp(200);
    const tareaCas = await filas('#invContenido .card.tarea');
    log('en «Qué hay que hacer» sale «Recibir en bodega: Cascos blancos», con «Artículo nuevo» y la etiqueta Guamal (no «No va a bodega»)', tareaCas.some(x => /Recibir en bodega: Cascos blancos/.test(x) && /Artículo nuevo: se crea en la bodega de Guamal/.test(x) && /Guamal/.test(x) && !/No va a bodega/.test(x)) && (await t.page.evaluate(id => document.querySelector(`#invContenido [data-accion="recibir"][data-id="${id}"]`).textContent.trim(), cCas.id)) === 'Recibir en bodega de Guamal', JSON.stringify(tareaCas.filter(x => /Cascos blancos/.test(x))));
    await t.page.click(`#invContenido [data-accion="recibir"][data-id="${cCas.id}"]`); await hasta(t.page, () => !!document.getElementById('acBodLlego'));
    log('«Recibir en bodega» propone Guamal (la pedida) y dice que el artículo todavía no está allí: se crea', await hasta(t.page, () => document.getElementById('acBodLlego').value === 'Guamal' && /todavía no está este artículo: se crea allí/.test(document.getElementById('acBodLlegoAy').textContent) && document.getElementById('acMotivoBodBox').hidden && /Es un artículo nuevo/.test(document.getElementById('acSub').textContent)));
    await t.page.screenshot({ path: path.join(CAPTURAS, '42-recibir-articulo-nuevo.png') });
    await t.page.click('#acPrimario'); await hojaCerrada();
    const dCas = await datosApp(), aCas = grande(dCas).filter(a => a.nombre === 'Cascos blancos'), mCas = Object.values(dCas.movimientos).filter(m => m.compraId === cCas.id);
    log('al recibir se crea «Cascos blancos» en Guamal (5 unidades, EPP, mínimo 1, máximo 5, sin estante ni código, a 20.000 c/u, proveedor de la compra)', aCas.length === 1 && aCas[0].bodega === 'Guamal' && aCas[0].cantidad === 5 && aCas[0].unidad === 'unidades' && aCas[0].categoria === 'EPP' && aCas[0].minimo === 1 && aCas[0].maximo === 5 && aCas[0].ubicacion === '' && !aCas[0].codigo && aCas[0].costo === 20000 && aCas[0].proveedor === 'Ferretería El Faro' && dCas.compras[cCas.id].estado === 'recibido' && dCas.compras[cCas.id].articuloId === '', JSON.stringify(aCas));
    log('su movimiento es una entrada «compra» en Guamal con la compra, el costo, el saldo y «partes», y sin lineaArticuloId', mCas.length === 1 && mCas[0].articuloId === aCas[0].id && mCas[0].tipo === 'entrada' && mCas[0].motivo === 'compra' && mCas[0].bodega === 'Guamal' && mCas[0].cantidad === 5 && mCas[0].saldo === 5 && mCas[0].costoUnit === 20000 && JSON.stringify(mCas[0].partes) === '[{"i":0,"cantidad":5}]' && !('lineaArticuloId' in mCas[0]) && !('bodegaPedida' in mCas[0]) && aCas[0].ultimoMov === Object.entries(dCas.movimientos).find(([, m]) => m.compraId === cCas.id)[0], JSON.stringify(mCas));
    const hCas = dCas.compras[cCas.id].historial.map(h => h.texto).pop(), avCas = Object.values(dCas.avisos).find(a => a.titulo === 'Llegó tu compra' && /Cascos blancos/.test(a.texto));
    log('el historial de la compra y el aviso a quien la pidió dicen que se creó el artículo nuevo en la bodega de Guamal', /^Artículo nuevo creado en la bodega de Guamal: 5 unidades/.test(hCas) && !!avCas && avCas.para === 'compras' && /bodega de Guamal \(artículo nuevo creado\)/.test(avCas.texto), JSON.stringify([hCas, avCas]));
    await secInv('compras'); await elegirFiltro(t.page, '#invContenido', '.chip[data-sub="compras"][data-val="todas"]'); await esp(250);
    await t.page.click('#invContenido [data-accion="vercompra"][data-id="' + cCas.id + '"]'); await hojaAb();
    log('el cuadro de la compra cuenta la línea nueva (5 unidades recibidas) y no dice «faltan»', await hasta(t.page, () => { const x = document.getElementById('acCampos').querySelector('.cuadro-compra').textContent; return /5 unidades/.test(x) && !/faltan|No va a bodega/.test(x); }));
    await cerrarHoja();
    await secInv('existencias');
    await t.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'todas'); await esp(200);
    await t.page.click(`#invContenido [data-accion="verart"][data-id="${aCas[0].id}"]`); await hojaAb(); await t.page.click('#acCampos [data-accion="kardex"]'); await esp(300);
    const kCas = await t.page.evaluate(() => [...document.querySelectorAll('#acCampos .kardex-tabla tbody tr')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
    log('el kárdex del artículo nuevo empieza con la entrada «Compra recibida» (+5, a 20.000)', kCas.length === 1 && /Compra recibida/.test(kCas[0]) && /5/.test(kCas[0]) && /20\.000/.test(kCas[0]), JSON.stringify(kCas));
    await cerrarHoja();
    // Llega a otra bodega que la pedida: pide el motivo y el artículo nace allí
    await t.page.evaluate(() => window.nube.lote([['set', 'compras', 'co-p9', { que: 'Overoles azules', cantidad: 4, unidad: 'unidades', categoria: 'EPP', valorAprox: 200000, paraQue: 'Prueba de artículo nuevo', proyecto: 'Oficina', pide: 'Andrés Beltrán', pideRol: 'asistente', autoriza: 'Mauricio Giraldo', autorizaJefe: '', estado: 'comprado', proveedor: 'Ferretería El Faro', valorReal: 180000, fechaPedido: '2026-11-10', fechaCompra: '2026-11-12', entregadoA: '', motivoRechazo: '', articuloId: '', factura: '', revisada: false,
      historial: [{ fecha: '2026-11-10T10:00:00.000Z', texto: 'Pidió la compra', por: 'Andrés Beltrán' }], cotizaciones: [], lineas: [{ que: 'Overoles azules', cantidad: 4, unidad: 'unidades', valor: 200000, articuloId: '', bodega: 'Guamal', nuevo: true, categoria: 'EPP' }] }]]));
    await secInv('compras'); await elegirFiltro(t.page, '#invContenido', '.chip[data-sub="compras"][data-val="todas"]'); await esp(250);
    await t.page.click('#invContenido [data-accion="vercompra"][data-id="co-p9"]'); await hojaAb();
    await t.page.click('#acCampos [data-accion="recibir"]'); await hasta(t.page, () => !!document.getElementById('acBodLlego'));
    await t.page.selectOption('#acBodLlego', 'Riohacha'); await esp(200); await t.page.click('#acPrimario');
    log('recibir un artículo nuevo en otra bodega sin motivo da error y no crea nada', await errHoja(/Escribe por qué llegó a otra bodega/) && !grande(await datosApp()).some(a => a.nombre === 'Overoles azules'));
    await t.page.fill('#acMotivoBod', 'En Guamal ya no se necesitan'); await t.page.click('#acPrimario'); await hojaCerrada();
    const dOv = await datosApp(), aOv = grande(dOv).filter(a => a.nombre === 'Overoles azules'), mOv = Object.values(dOv.movimientos).filter(m => m.compraId === 'co-p9');
    log('con motivo: el artículo nace en Riohacha (4 a 45.000 c/u) y su movimiento dice «pedido para Guamal» y el porqué, sin lineaArticuloId', aOv.length === 1 && aOv[0].bodega === 'Riohacha' && aOv[0].cantidad === 4 && aOv[0].costo === 45000 && mOv.length === 1 && mOv[0].bodega === 'Riohacha' && mOv[0].bodegaPedida === 'Guamal' && mOv[0].motivoBodega === 'En Guamal ya no se necesitan' && !('lineaArticuloId' in mOv[0]) && JSON.stringify(mOv[0].partes) === '[{"i":0,"cantidad":4}]' && dOv.compras['co-p9'].estado === 'recibido', JSON.stringify([aOv, mOv]));
    await t.page.click('#invContenido [data-accion="vercompra"][data-id="co-p9"]'); await hojaAb();
    log('el cuadro de la compra dice «llegó a Riohacha» y no dice «faltan»', await hasta(t.page, () => { const x = document.getElementById('acCampos').textContent; return /llegó a Riohacha/.test(x) && !/faltan/.test(x) && /pidió para Guamal|se pidió para Guamal/.test(x); }));
    await cerrarHoja();
    // Una compra con 2 líneas (una nueva y una de la bodega) se recibe de una vez
    await t.page.evaluate(() => window.nube.lote([['set', 'compras', 'co-p10', { que: 'Gafas claras y 1 más', cantidad: 2, unidad: 'artículos', categoria: 'EPP', valorAprox: 100000, paraQue: 'Prueba de artículo nuevo', proyecto: 'Oficina', pide: 'Andrés Beltrán', pideRol: 'asistente', autoriza: 'Mauricio Giraldo', autorizaJefe: '', estado: 'comprado', proveedor: 'Ferretería El Faro', valorReal: 100000, fechaPedido: '2026-11-10', fechaCompra: '2026-11-12', entregadoA: '', motivoRechazo: '', articuloId: '', factura: '', revisada: false,
      historial: [{ fecha: '2026-11-10T10:00:00.000Z', texto: 'Pidió la compra', por: 'Andrés Beltrán' }], cotizaciones: [], lineas: [{ que: 'Gafas claras', cantidad: 3, unidad: 'unidades', valor: 90000, articuloId: '', bodega: 'Riohacha', nuevo: true, categoria: 'EPP' }, { que: 'Cinta aislante', cantidad: 2, unidad: 'rollos', valor: 10000, articuloId: 'ar-009', bodega: 'Riohacha' }] }]]));
    await secInv('compras'); await elegirFiltro(t.page, '#invContenido', '.chip[data-sub="compras"][data-val="todas"]'); await esp(250);
    const cinta0 = await art('ar-009');
    await t.page.click('#invContenido [data-accion="vercompra"][data-id="co-p10"]'); await hojaAb();
    await t.page.click('#acCampos [data-accion="recibir"]'); await hasta(t.page, () => !!document.getElementById('rb0'));
    log('«Recibir la compra» pregunta la bodega de las 2 líneas y la nueva dice «se crea allí»', await hasta(t.page, () => !!document.getElementById('rb1') && document.getElementById('rb0').value === 'Riohacha' && /se crea allí/.test(document.getElementById('rb0Ay').textContent) && /Artículo nuevo: se crea en la bodega/.test(document.getElementById('acCampos').textContent)));
    await t.page.screenshot({ path: path.join(CAPTURAS, '43-recibir-nueva-y-existente.png') });
    await t.page.click('#acPrimario'); await hojaCerrada();
    const d10 = await datosApp(), aGa = grande(d10).filter(a => a.nombre === 'Gafas claras'), m10 = Object.entries(d10.movimientos).filter(([, m]) => m.compraId === 'co-p10').map(([, m]) => m);
    log('se recibe de una vez: nace «Gafas claras» en Riohacha (3 a 30.000 c/u), la cinta sube 2 y quedan 2 movimientos (el del artículo nuevo con sus «partes»)', d10.compras['co-p10'].estado === 'recibido' && aGa.length === 1 && aGa[0].bodega === 'Riohacha' && aGa[0].cantidad === 3 && aGa[0].costo === 30000 && d10.articulos['ar-009'].cantidad === cinta0 + 2 && m10.length === 2 && JSON.stringify(m10.find(m => m.articuloId === aGa[0].id).partes) === '[{"i":0,"cantidad":3}]' && m10.find(m => m.articuloId === 'ar-009').cantidad === 2, JSON.stringify([aGa, m10]));
    await t.page.click('#invContenido [data-accion="vercompra"][data-id="co-p10"]'); await hojaAb();
    log('el cuadro de esa compra muestra las 2 líneas recibidas y no dice «faltan»', await hasta(t.page, () => { const x = document.getElementById('acCampos').querySelector('.cuadro-compra').textContent; return /3 unidades/.test(x) && /2 rollos/.test(x) && !/faltan/.test(x); }));
    await cerrarHoja();
    // Sigue Bodega (Andrés Beltrán)
    // Historial del artículo y texto malicioso en el porqué
    await t.page.evaluate(() => { const ops = []; for (let i = 0; i < 40; i++) ops.push(['set', 'movimientos', 'mo-h' + i, { articuloId: 'ar-006', articulo: 'Tapabocas', tipo: i % 3 ? 'salida' : 'entrada', motivo: i % 3 ? 'entrega' : 'compra', cantidad: 1, saldo: 5, persona: 'Persona ' + i, proyecto: 'Oficina', nota: '', motivoBodega: i === 3 ? '<img src=x onerror="window.__h=1">' : '', compraId: '', solicitudId: '', por: 'Andrés Beltrán', porRol: 'asistente', fecha: new Date(Date.now() - (i + 30) * 86400000).toISOString(), bodega: 'Riohacha', costoUnit: 18000, valor: 18000, valorSaldo: 90000 }]); return window.nube.lote(ops); });
    await esp(400); await secInv('existencias');
    await t.page.click('#invContenido [data-accion="verart"][data-id="ar-006"]'); await hojaAb(); await esp(300);
    const nHist = () => t.page.evaluate(() => document.querySelectorAll('#artHist li').length);
    log('el historial del artículo muestra 30 movimientos, «Ver más» y el interruptor «Ver también las otras bodegas»', (await nHist()) === 30 && await visible(t.page, '#artHist .ver-mas') && await visible(t.page, '#artHist .switch-fila'));
    log('el porqué con HTML sale escapado (se lee como texto y no se ejecuta)', !(await t.page.evaluate(() => window.__h)) && /<img src=x/.test(await texto(t.page, '#artHist')));
    await t.page.click('#artHist .ver-mas'); await esp(200);
    log('«Ver más» muestra el resto (más de 30)', (await nHist()) > 30);
    await t.page.check('#artHist input[data-histotras-sw]', { force: true }); await esp(250);
    log('«Ver también las otras bodegas» suma lo de Guamal (los tapabocas que llegaron por traslado)', (await filas('#artHist li')).some(x => /Bodega de Guamal/.test(x)));
    await t.page.screenshot({ path: path.join(CAPTURAS, '38-articulo-historial.png') });
    await cerrarHoja();
    // «Traer de Bogotá»: las botas de Riohacha están agotadas y en Bogotá sobran
    await secInv('existencias');
    await t.page.click('#invContenido [data-accion="verart"][data-id="ar-001"]'); await hojaAb(); await esp(250);
    log('el artículo agotado dice «En otras bodegas: Bogotá 12» y ofrece «Traer de Bogotá»', await hasta(t.page, () => /En otras bodegas/.test(document.getElementById('acCampos').textContent) && /Bogotá 12/.test(document.getElementById('acCampos').textContent) && [...document.querySelectorAll('#acCampos [data-accion="traer"]')].some(b => b.textContent.trim() === 'Traer de Bogotá')));
    await t.page.click('#acCampos [data-accion="traer"]'); await esp(300);
    log('«Traer de Bogotá» abre el traslado ya llenado: destino Riohacha y una cantidad lista', await hasta(t.page, () => /Trasladar a otra bodega/.test(document.getElementById('acT').textContent) && /Botas de seguridad talla 40/.test(document.getElementById('acSub').textContent) && document.getElementById('acDest').value === 'Riohacha' && Number(document.getElementById('acCant').value) >= 1));
    await cerrarHoja();
    log('cambia a Carolina Castillo (Jefe) para ver el Panorama y el Resumen', await cambiar(t.page, 'jefe'));
    await tocar(t.page, '.tab[data-vista="inventario"]'); await esp(300);
    // Resumen: una tarjeta por bodega y el filtro Bogotá cambia el valor
    await secInv('panorama');
    log('el Panorama trae las 3 tarjetas por bodega', await hasta(t.page, () => [...document.querySelectorAll('#invContenido .card-bodega')].map(c => c.dataset.bodega).join() === 'Riohacha,Guamal,Bogotá'));
    await secInv('resumen');
    const valRes = () => t.page.evaluate(() => { const c = [...document.querySelectorAll('#invContenido .resumen-grid .card')].find(x => /Valor de lo que hay en bodega/.test(x.textContent)); return c ? c.querySelector('.rm-n').textContent.trim() : ''; });
    const vTodas = await valRes(), vBogTarjeta = await t.page.evaluate(() => document.querySelector('#invContenido .card-bodega[data-bodega="Bogotá"] .valor').textContent.trim());
    await t.page.selectOption('#invContenido select[data-sub-sel="bodRes"]', 'Bogotá'); await esp(300);
    const vBog = await valRes();
    log('el Resumen trae una tarjeta por bodega y con el filtro Bogotá el valor pasa a ser el de Bogotá', vTodas !== vBog && vBog === vBogTarjeta && /\$/.test(vBog), JSON.stringify([vTodas, vBog, vBogTarjeta]));
    await t.page.selectOption('#invContenido select[data-sub-sel="bodRes"]', 'todas');
    await t.page.screenshot({ path: path.join(CAPTURAS, '36-resumen-por-bodega.png'), fullPage: true });
    // Excel del Resumen y del kárdex con las columnas de bodega
    const [dxR] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#invContenido [data-accion="excel"]')]);
    if (dxR) {
      const ruta = path.join(CAPTURAS, 'excel-inventario-bodegas.xlsx'); await dxR.saveAs(ruta); const hs = await excelInfo(ruta), hoja = n => hs.find(h => h.nombre === n);
      const mv = hoja('Movimientos'), co = hoja('Compras'), pe = hoja('Pedidos de material'), iPara = mv ? mv.titulos.indexOf('Pedido para') : -1;
      log('el Excel del Resumen trae la bodega en Movimientos, Compras y Pedidos (con «Pedido para», «Salió de» y el motivo)', !!mv && !!co && !!pe && ['Bodega', 'Traslado: otra bodega', 'Pedido para', 'Motivo de la bodega'].every(c => mv.titulos.includes(c)) && co.titulos.includes('Bodega destino') && ['Bodega pedida', 'Salió de', 'Motivo de la bodega'].every(c => pe.titulos.includes(c)), JSON.stringify(hs.map(h => h.titulos)));
      log('en ese Excel la entrega de las botas dice Bogotá, «Pedido para» Riohacha y el motivo; el pedido dice «Salió de» Bogotá', !!mv && mv.filas.some(f => f[mv.titulos.indexOf('Bodega')] === 'Bogotá' && f[iPara] === 'Riohacha' && f[mv.titulos.indexOf('Motivo de la bodega')] === 'En Riohacha no había botas') && pe.filas.some(f => f[pe.titulos.indexOf('Salió de')] === 'Bogotá' && f[pe.titulos.indexOf('Bodega pedida')] === 'Riohacha'));
    } else log('el Excel del Resumen se descarga', false, 'sin descarga');
    await secInv('existencias');
    await t.page.click('#invContenido [data-accion="verart"][data-id="ar-019"]'); await hojaAb(); await t.page.click('#acCampos [data-accion="kardex"]'); await esp(300);
    const [dxK] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#acCampos [data-accion="excelkardex"]')]);
    if (dxK) { const ruta = path.join(CAPTURAS, 'excel-kardex-bodegas.xlsx'); await dxK.saveAs(ruta); const hs = await excelInfo(ruta); log('el Excel del kárdex trae la columna Bodega y su título dice «(Bodega Bogotá)»', hs.length === 1 && hs[0].titulos.includes('Bodega') && /^Kárdex: Botas de seguridad talla 40 \(Bodega Bogotá\)$/.test(hs[0].titulo) && hs[0].filas.every(f => f[hs[0].titulos.indexOf('Bodega')] === 'Bogotá'), JSON.stringify([hs[0].titulo, hs[0].titulos])); }
    else log('el Excel del kárdex se descarga', false, 'sin descarga');
    await cerrarHoja();
    log('cambia a Andrés Beltrán (Bodega) para contar', await cambiar(t.page, 'asistente'));
    await tocar(t.page, '.tab[data-vista="inventario"]'); await esp(300);
    // Un conteo en Bogotá deja ajustes de Bogotá y no toca las otras bodegas
    await secInv('conteo');
    const ajRioAntes = Object.values((await datosApp()).movimientos).filter(m => m.motivo === 'conteo' && m.bodega === 'Riohacha').length;
    await t.page.click('#invContenido [data-accion="conteo"]'); await hojaAb();
    await t.page.selectOption('#acBod', 'Bogotá'); await esp(200); await t.page.click('#acPrimario');
    await hasta(t.page, () => !!document.getElementById('cn-ar-016'));
    await t.page.fill('#cn-ar-016', '3'); await t.page.click('#acPrimario');
    await hasta(t.page, () => !!document.getElementById('acMotivo')); await t.page.fill('#acMotivo', 'Llegó café sin registrar'); await t.page.click('#acPrimario'); await hojaCerrada();
    const dC = await datosApp(), ajC = Object.values(dC.movimientos).filter(m => m.motivo === 'conteo');
    log('contar en Bogotá deja el ajuste en Bogotá (el café pasa de 0 a 3) y no deja ajustes nuevos en otras bodegas', dC.articulos['ar-016'].cantidad === 3 && ajC.some(m => m.articuloId === 'ar-016' && m.bodega === 'Bogotá' && m.cantidad === 3) && ajC.filter(m => m.bodega === 'Riohacha').length === ajRioAntes && ajC.filter(m => m.bodega === 'Guamal').length === 0, JSON.stringify(ajC.map(m => [m.articuloId, m.bodega])));
    const dF = await datosApp();
    log('todo lo que se movió en esta prueba quedó con la bodega de su artículo', Object.values(dF.movimientos).every(m => !dF.articulos[m.articuloId] || m.bodega === dF.articulos[m.articuloId].bodega));
    // Datos viejos metidos a mano: un movimiento sin bodega de un artículo borrado y un pedido sin bodega; no rompen y solo salen en «Todas»
    const nErr = t.errores.length;
    await t.page.evaluate(() => window.nube.lote([['set', 'movimientos', 'mo-viejo', { articuloId: 'ar-borrado', articulo: 'Artículo viejo borrado', tipo: 'salida', motivo: 'entrega', cantidad: 1, saldo: 0, persona: 'Alguien', proyecto: 'Oficina', nota: '', compraId: '', solicitudId: '', por: 'Andrés Beltrán', porRol: 'asistente', fecha: new Date().toISOString() }],
      ['set', 'solicitudes', 'so-viejo', { articuloId: 'ar-borrado', articulo: 'Pedido viejo sin bodega', cantidad: 1, pide: 'Alguien', pideRol: 'logistica', paraQue: 'Prueba', proyecto: 'Oficina', estado: 'pendiente', fecha: new Date().toISOString(), entregadaPor: '', fechaEntrega: '', motivo: '' }]]));
    await esp(400); await secInv('movimientos');
    const viejoMov = async b => { await t.page.selectOption('#invContenido select[data-sub-sel="bodMov"]', b); await esp(250); return (await t.page.evaluate(() => [...document.querySelectorAll('#invContenido .card.mov')].filter(c => /Artículo viejo borrado/.test(c.textContent)).map(c => !!c.querySelector('.docs')))); };
    const vT = await viejoMov('todas'), vB = await viejoMov('Bogotá'), vR = await viejoMov('Riohacha');
    await t.page.selectOption('#invContenido select[data-sub-sel="bodMov"]', 'todas');
    await secInv('solicitudes'); await t.page.selectOption('#invContenido select[data-sub-sel="solicitudes"]', 'todos'); await esp(250);
    const viejoSol = async b => { await t.page.selectOption('#invContenido select[data-sub-sel="bodSol"]', b); await esp(250); return (await filas('#invContenido .card.tarea')).filter(x => /Pedido viejo sin bodega/.test(x)).length; };
    const sT = await viejoSol('todas'), sR = await viejoSol('Riohacha');
    await t.page.selectOption('#invContenido select[data-sub-sel="bodSol"]', 'todas');
    log('un movimiento viejo sin bodega y de un artículo borrado se ve sin etiqueta de bodega y solo en «Todas»', vT.length === 1 && vT[0] === false && vB.length === 0 && vR.length === 0, JSON.stringify([vT, vB, vR]));
    log('un pedido viejo sin bodega sale solo en «Todas» y nada se rompe (sin errores nuevos)', sT === 1 && sR === 0 && t.errores.length === nErr, JSON.stringify([sT, sR, t.errores.slice(nErr)]));
    await t.page.evaluate(() => window.nube.lote([['borrar', 'movimientos', 'mo-viejo'], ['borrar', 'solicitudes', 'so-viejo']]));
    log('cambia a Oscar Muñoz (Gerente general)', await cambiar(t.page, 'gerente'));
    await tocar(t.page, '.tab[data-vista="inventario"]'); await secInv('resumen');
    log('el Gerente ve su Resumen del mes simple y no ve la sección Movimientos ni tarjetas por bodega', await hasta(t.page, () => /Resumen del mes/.test(document.getElementById('invContenido').textContent) && !document.querySelector('#invSecciones [data-sec="movimientos"]') && document.querySelectorAll('#invContenido .card-bodega').length === 0));
    log('cambia a Carolina Castillo (Jefe) otra vez', await cambiar(t.page, 'jefe'));
  }

  console.log('4e-4. Historial completo del carro (Jefe, datos de ejemplo recién cargados)');
  {
    const titulosH = () => t.page.evaluate(() => [...document.querySelectorAll('#veCampos ol.linea li b')].map(b => b.textContent));
    await tocar(t.page, '.tab[data-vista="vehiculos"]'); await esp(400);
    await tocar(t.page, '#vehSecciones [data-sec="carros"]');
    await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]'); await abiertaVeh(); await esp(300);
    // El ABC 123 tiene 56 pasos en su historial: salen de 30 en 30 y «Ver más» agrega los demás.
    const todosH = async () => { for (let i = 0; i < 10 && await t.page.$('#veCampos .ver-mas'); i++) { await t.page.click('#veCampos .ver-mas'); await esp(200); } return titulosH(); };
    const t30 = await titulosH();
    log('el historial completo del ABC 123 empieza con los 30 más nuevos y trae «Ver más» y «56 registros»', t30.length === 30 && !!(await t.page.$('#veCampos .ver-mas')) && /56 registros/.test(await texto(t.page, '#veCampos')), JSON.stringify(t30.length));
    // La hora ya se guardaba; ahora se ve: salidas, llegadas y tanqueos traen «a. m.» o «p. m.» además del día
    const conHora = await t.page.evaluate(() => [...document.querySelectorAll('#veCampos ol.linea li')].filter(li => /^(Salió|Llegó) con |^Tanqueo: /.test(li.querySelector('b').textContent)).map(li => (li.querySelector('.meta') || {}).textContent || ''));
    log('las salidas, llegadas y tanqueos del historial traen la hora («8:30 p. m.»)', conHora.length > 0 && conHora.every(m => /\d{1,2}:\d{2} [ap]\. m\./.test(m)), JSON.stringify(conHora.filter(m => !/\d{1,2}:\d{2} [ap]\. m\./.test(m))));
    log('«Quién lo ha tenido» dice «última vez» con día, hora y «hace…» (sin inventar hora si no la hay)', /última vez \d{1,2} \S+(?: \d{4})?, \d{1,2}:\d{2} [ap]\. m\. · /.test(await texto(t.page, '#veCampos')), (await texto(t.page, '#veCampos')).match(/última vez[^\n]*/g)?.join(' | '));
    const t0 = await todosH(), hist0 = (await datosApp()).vehiculos['ve-abc123'].historial.length;
    log('con «Ver más» sale todo (56): las 13 salidas (cada una una sola vez), las novedades, los 14 tanqueos y los mantenimientos', t0.length === 56 && t0.filter(x => x === 'Salió con Oscar Farfán').length === 13 && t0.filter(x => x === 'Llegó con Oscar Farfán').length === 13 && t0.filter(x => /^Novedad: /.test(x)).length === 5 && t0.filter(x => /^Tanqueo: /.test(x)).length === 14 && t0.filter(x => /^Mantenimiento hecho/.test(x)).length === 5, JSON.stringify(t0));
    await elegirFiltro(t.page, '#veCampos', '[data-accion="lineafiltro"][data-id="combustible"]'); await esp(250);
    const tc = await titulosH();
    log('el filtro «Combustible» deja solo los 14 tanqueos', tc.length === 14 && tc.every(x => /^Tanqueo: /.test(x)), JSON.stringify(tc));
    await elegirFiltro(t.page, '#veCampos', '[data-accion="lineafiltro"][data-id="todo"]'); await esp(200);
    await t.page.selectOption('#veCampos select[data-accion-sel="lineaorden"]', 'viejo'); await esp(250);
    const tv = await todosH();
    log('«Desde el comienzo» invierte el orden', tv.length === t0.length && tv[0] === t0[t0.length - 1] && tv[tv.length - 1] === t0[0], JSON.stringify([tv[0], t0[t0.length - 1]]));
    log('«Quién lo ha tenido» nombra a Oscar Farfán (13 veces, 3.136 km recorridos) y ya no lo da como quien lo tiene ahora (llegó ayer)', await t.page.evaluate(() => { const l = [...document.querySelectorAll('#veCampos .section-label')].find(x => /Quién lo ha tenido/.test(x.textContent)); return !!l && /Oscar Farfán/.test(l.nextElementSibling.textContent) && /13 veces/.test(l.nextElementSibling.textContent) && /3\.136 km recorridos/.test(l.nextElementSibling.textContent) && !/Lo tiene ahora/.test(l.nextElementSibling.textContent); }));
    await t.page.evaluate(() => { const l = [...document.querySelectorAll('#veCampos .section-label')].find(x => /Historial completo/.test(x.textContent)); l.scrollIntoView(); }); await esp(200);
    await t.page.locator('#shVeh .sheet').screenshot({ path: path.join(CAPTURAS, '39-vehiculo-historial.png') });
    log('ver el historial no escribe nada en la hoja de vida del carro', (await datosApp()).vehiculos['ve-abc123'].historial.length === hist0);
    // Otro carro: el filtro se reinicia y «Mantenimiento y llantas» trae la novedad de la llanta del DEF 456
    await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shVeh').hidden);
    await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-def456"]'); await abiertaVeh(); await esp(250);
    log('al abrir otro carro el filtro vuelve a «Todo»', await t.page.evaluate(() => document.querySelector('#veCampos select[data-accion-sel="lineafiltro"]')?.value === 'todo' && document.querySelector('#veCampos select[data-accion-sel="lineaorden"]')?.value === 'nuevo'));
    await elegirFiltro(t.page, '#veCampos', '[data-accion="lineafiltro"][data-id="mtto"]'); await esp(250);
    const tm = await titulosH();
    log('«Mantenimiento y llantas» del DEF 456 trae la novedad de la llanta y el cambio de aceite', tm.some(x => /^Novedad: /.test(x)) && tm.some(x => /^Mantenimiento hecho: Cambio de aceite/.test(x)) && tm.every(x => /^(Novedad|Mantenimiento|Plan de mantenimiento)/.test(x)), JSON.stringify(tm));
    await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shVeh').hidden);
    // Un tanqueo nuevo aparece arriba del historial y no escribe en la hoja de vida del carro (Transporte)
    log('cambia a Wilson Muñoz (Transporte) para registrar un tanqueo y revisar el historial', await cambiar(t.page, 'carros'));
    await tocar(t.page, '.tab[data-vista="vehiculos"]'); await esp(400); await tocar(t.page, '#vehSecciones [data-sec="carros"]');
    await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]'); await abiertaVeh();
    const h1 = (await datosApp()).vehiculos['ve-abc123'].historial.length;
    await t.page.click('#veCampos [data-accion="tanqueo"]'); await abiertaVeh();
    await t.page.selectOption('#vqVeh', 've-abc123'); await t.page.fill('#vqKm', '45500'); await t.page.fill('#vqGal', '12,5'); await t.page.fill('#vqValor', '160000');
    await t.page.setInputFiles('#vqFoto', IMG); await hasta(t.page, () => !document.getElementById('vqFotoVer').hidden);
    log('se guarda un tanqueo nuevo del ABC 123', await guardarVeh());
    await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]'); await abiertaVeh(); await esp(300);
    const tN = await todosH();
    log('el tanqueo nuevo sale arriba de todo (lo más nuevo primero) y vehiculos.historial no crece', tN.length === t0.length + 1 && /^Tanqueo: \$\s?160\.000/.test(tN[0]) && (await datosApp()).vehiculos['ve-abc123'].historial.length === h1, JSON.stringify([tN[0], tN.length, t0.length]));
    // Excel del historial
    const [dxH] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#veCampos [data-accion="excelhist"]')]);
    if (dxH) {
      const ruta = path.join(CAPTURAS, 'excel-historial-carro.xlsx'); await dxH.saveAs(ruta); const hs = await excelInfo(ruta), h0 = hs[0];
      log('el Excel del historial del carro baja con sus hojas «Historial» y «Quién lo ha tenido», con formato y todos los registros', /^Historial ABC 123 .*\.xlsx$/.test(dxH.suggestedFilename()) && hs.map(h => h.nombre).join() === 'Historial,Quién lo ha tenido' && hs.every(bienFormado) && h0.filas.length === tN.length && h0.filas.some(f => /^Salió con Oscar Farfán/.test(f[2])) && hs[1].filas.some(f => f[0] === 'Oscar Farfán'), JSON.stringify(hs.map(h => [h.nombre, h.filas.length])));
    } else log('el Excel del historial del carro se descarga', false, 'sin descarga');
    await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shVeh').hidden);
    // El Administrador lo ve, pero sin botones para cambiar nada
    log('cambia a Andrea Rincón (Administrador)', await cambiar(t.page, 'admin'));
    await tocar(t.page, '.tab[data-vista="vehiculos"]'); await esp(400); await tocar(t.page, '#vehSecciones [data-sec="carros"]');
    await t.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]'); await abiertaVeh(); await esp(300);
    const gB = await t.page.evaluate(() => ({ acc: [...document.querySelectorAll('#veCampos [data-accion]')].map(b => b.dataset.accion).filter(a => !['ver', 'lineafiltro', 'lineaorden', 'excelhist'].includes(a)), hist: /Historial completo/.test(document.getElementById('veCampos').textContent) && /Quién lo ha tenido/.test(document.getElementById('veCampos').textContent) }));
    log('el Administrador ve el historial completo y «Quién lo ha tenido», sin botones de acción (solo filtros y Excel)', gB.hist && gB.acc.length === 0, JSON.stringify(gB));
    await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shVeh').hidden);
    log('cambia a Carolina Castillo (Jefe) otra vez', await cambiar(t.page, 'jefe'));
  }
  console.log('4e-5. Hora de Colombia aunque el teléfono esté en otra zona (Tokio, 14 h adelante)');
  {
    const z = await telefono({ zona: 'Asia/Tokyo' });
    // 8:30 p. m. del 3 de diciembre en Colombia = 01:30 del 4 de diciembre en hora universal = 10:30 del 4 en Tokio
    await z.page.clock.setFixedTime(new Date('2026-12-04T01:30:00.000Z'));
    await z.page.goto(URL);
    log('arranca la app con el reloj fijado', await hasta(z.page, () => !!window.App && typeof window.App.fechaHora === 'function'));
    const r = await z.page.evaluate(() => {
      const A = window.App, ahora = new Date().toISOString();
      return { tokio: new Date().getDate(), hora: A.fechaHora(ahora), dia: A.fechaCorta(ahora), soloDia: A.fechaHora('2026-12-03'), vacio: [A.fechaHora(''), A.fechaHora(undefined), A.fechaHora(null), A.fechaHora('basura'), A.fechaCorta('')],
        medianoche: A.fechaHora('2026-12-04T05:00:00.000Z'), mediodia: A.fechaHora('2026-12-04T17:05:00.000Z'), otroAnio: A.fechaHora('2025-01-02T13:07:00.000Z'),
        linea: A.lineaTiempo('zona-prueba', [{ fecha: ahora, titulo: 'Tanqueo' }, { fecha: '2026-12-01', titulo: 'Viejo' }], { reiniciar: true }).html };
    });
    log('en Tokio ya es 4 de diciembre, pero la app muestra el día de Colombia: «3 dic, 8:30 p. m.»', r.tokio === 4 && r.hora === '3 dic, 8:30 p. m.' && r.dia === '3 dic', JSON.stringify(r));
    log('una fecha solo con día (registro viejo) muestra solo el día, sin inventar hora', r.soloDia === '3 dic', r.soloDia);
    log('fecha vacía, nula, undefined o rara no rompe nada y queda vacía', r.vacio.every(x => x === ''), JSON.stringify(r.vacio));
    log('las 12 de la noche («12:00 a. m.»), el mediodía («12:05 p. m.») y otro año («2 ene 2025, 8:07 a. m.») se escriben bien', r.medianoche === '4 dic, 12:00 a. m.' && r.mediodia === '4 dic, 12:05 p. m.' && r.otroAnio === '2 ene 2025, 8:07 a. m.', JSON.stringify([r.medianoche, r.mediodia, r.otroAnio]));
    log('la línea de tiempo muestra la hora y deja el registro viejo solo con día', /3 dic, 8:30 p\. m\./.test(r.linea) && /1 dic(?! ,)(?!, )/.test(r.linea) && !/1 dic, /.test(r.linea), r.linea);
    log('sin errores de consola en la prueba de zona horaria', z.errores.length === 0, z.errores.join(' | '));
    await z.ctx.close();
  }
  // Se devuelven los datos de ejemplo para que lo que sigue empiece limpio
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
  await t.page.click('#btnReiniciar'); await t.page.click('#cfSi');
  log('al terminar se reinician los datos de ejemplo', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return !d.compras['co-p8'] && d.articulos['ar-019'].cantidad === 10 && /reiniciados/.test(document.getElementById('toast').textContent); }));
  await tocar(t.page, '.tab[data-vista="inicio"]');   // como antes (la prueba recargaba la página aquí): lo que sigue entra por Inicio

  console.log('5b. Cuentas propias: invitaciones por Excel, correo confirmado, Google y permisos por persona');
  const salir = async () => { await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])'); await t.page.click('#btnSalir'); return hasta(t.page, () => !document.getElementById('vEntrada').hidden); };
  const salirCuenta = async () => { await t.page.click('#cuSalir'); return hasta(t.page, () => !document.getElementById('vEntrada').hidden); };
  const aCuenta = async crear => { await t.page.click(`#ctPestanas [data-modo="${crear ? 'crear' : 'entrar'}"]`); };
  const crearCuenta = async (correo, clave, o = {}) => {
    await aCuenta(true); await t.page.fill('#ctCorreo', correo); await t.page.fill('#ctClave', clave);
    if (o.codigo) { await t.page.fill('#ctNombre', o.nombre || 'Persona Prueba'); await t.page.fill('#ctCodigo', o.codigo); }
    await t.page.click('#ctBoton');
  };
  const entrarCuenta = async (correo, clave) => { await aCuenta(false); await t.page.fill('#ctCorreo', correo); await t.page.fill('#ctClave', clave); await t.page.click('#ctBoton'); };
  const enApp = rolTxt => hasta(t.page, r => !document.getElementById('vInicio').hidden && document.getElementById('rolTop').textContent.startsWith(r + ' · '), rolTxt);
  const pideConfirmar = () => hasta(t.page, () => !document.getElementById('vCuenta').hidden && /Confirma tu correo/.test(document.getElementById('tCuenta').textContent));
  // Simula tocar el enlace del correo y luego el botón «Ya toqué el enlace».
  const confirmar = async correo => { await t.page.evaluate(c => window.__fbConfirmar(c), correo); await t.page.click('#cuYa'); };
  const abrirPanel = async () => { await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])'); await t.page.click('#btnGente'); return hasta(t.page, () => !document.getElementById('shGente').hidden && /Agregar personas con un Excel/.test(document.getElementById('genteCuerpo').textContent)); };
  const fb = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')));
  const correos = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_correos') || '[]'));
  const perfilDe = async correo => Object.entries((await fb()).usuarios || {}).map(([id, u]) => Object.assign({ id }, u)).find(u => u.correo === correo);
  // Excel: se crea y se lee con el mismo lector que carga la página (SheetJS).
  const xlsxCrear = (filas, ruta) => t.page.evaluate(async f => { const X = await window.Inventario.cargarXlsx(), l = X.utils.book_new(); X.utils.book_append_sheet(l, X.utils.json_to_sheet(f), 'Personas'); return X.write(l, { type: 'base64', bookType: 'xlsx' }); }, filas).then(b => fs.writeFileSync(ruta, Buffer.from(b, 'base64')));
  const xlsxLeer = ruta => t.page.evaluate(async b => { const X = await window.Inventario.cargarXlsx(), l = X.read(b, { type: 'base64' }); return { hojas: l.SheetNames, filas: X.utils.sheet_to_json(l.Sheets[l.SheetNames[0]]) }; }, fs.readFileSync(ruta).toString('base64'));

  log('cambia a Oscar Muñoz (Gerente de prueba)', await cambiar(t.page, 'gerente'));
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
  log('el Gerente de prueba NO tiene «Personas y permisos» (su clave es pública)', !(await visible(t.page, '#ajustesGente')));
  await t.page.keyboard.press('Escape');
  log('cambia a Carolina Castillo (Jefe de prueba)', await cambiar(t.page, 'jefe'));
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
  log('la Jefe de prueba tampoco tiene «Personas y permisos» (su clave es pública)', !(await visible(t.page, '#ajustesGente')));
  await t.page.keyboard.press('Escape');
  // Jeiler crea a mano en Firebase los códigos de dirección (Administrador, Jefe y Gerente, así lo haría en la consola).
  await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')); d.codigosDireccion = { 'ADN-PRUE-BA23': { rol: 'admin', activo: true, por: 'consola', en: new Date().toISOString() }, 'JEF-PRUE-BA23': { rol: 'jefe', activo: true, por: 'consola', en: new Date().toISOString() }, 'GER-PRUE-BA23': { rol: 'gerente', activo: true, por: 'consola', en: new Date().toISOString() } }; localStorage.setItem('__fb_datos', JSON.stringify(d)); });
  await salir();

  // --- La primera Jefe: clave de 10 o más, correo confirmado, ya NO maneja cuentas ---
  await crearCuenta('jefa.real@ejemplo.test', 'corta-123', { nombre: 'Jefa Real', codigo: 'JEF-PRUE-BA23' });
  await t.page.screenshot({ path: path.join(CAPTURAS, '08a-entrada-crear-cuenta.png'), fullPage: true });
  log('una clave de menos de 10 caracteres no se acepta', await hasta(t.page, () => /10 caracteres/.test(document.getElementById('ctErr').textContent) && !document.getElementById('ctErr').hidden));
  await t.page.fill('#ctClave', 'clave-jefa-12345'); await t.page.click('#ctBoton');
  log('al crear la cuenta pide confirmar el correo y no deja ver la app', await pideConfirmar() && await t.page.locator('#tabs').isHidden() && !(await visible(t.page, '#cuentaForm')), await texto(t.page, '#vCuenta'));
  log('a su correo llegó el enlace para confirmar', (await correos()).some(c => c.tipo === 'confirmar' && c.correo === 'jefa.real@ejemplo.test'));
  await t.page.screenshot({ path: path.join(CAPTURAS, '08-confirmar-correo.png') });
  await t.page.click('#cuYa');
  log('si todavía no tocó el enlace, la app se lo dice', await hasta(t.page, () => !document.getElementById('cuConfErr').hidden && /Todavía no aparece confirmado/.test(document.getElementById('cuConfErr').textContent)));
  await t.page.click('#cuReenviar');
  log('puede pedir que le reenvíen el correo', await hasta(t.page, () => JSON.parse(localStorage.getItem('__fb_correos') || '[]').filter(c => c.tipo === 'confirmar' && c.correo === 'jefa.real@ejemplo.test').length === 2));
  await confirmar('jefa.real@ejemplo.test');
  log('al confirmar el correo, el código de Jefe la deja entrar como Jefe', await enApp('Jefe'));
  log('el código de Jefe se gastó (sirve una sola vez)', !((await fb()).codigosDireccion || {})['JEF-PRUE-BA23']);
  log('la Jefe con cuenta propia no tiene «Reiniciar los datos de prueba» ni «Personas y permisos»', await (async () => { await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])'); const r = !(await visible(t.page, '#ajustesJefe')) && !(await visible(t.page, '#ajustesGente')); await t.page.keyboard.press('Escape'); return r; })());
  await salir();

  // --- El Administrador: entra con código de consola ADN y maneja «Personas y permisos» ---
  await crearCuenta('admin.real@ejemplo.test', 'clave-admin-12345', { nombre: 'Admin Real', codigo: 'ADN-PRUE-BA23' });
  await pideConfirmar(); await confirmar('admin.real@ejemplo.test');
  log('al confirmar el correo, el código ADN lo deja entrar como Administrador y se gasta', await enApp('Administrador') && !((await fb()).codigosDireccion || {})['ADN-PRUE-BA23'], JSON.stringify([await texto(t.page, '#rolTop'), Object.keys((await fb()).codigosDireccion || {})]));
  log('el panel «Personas y permisos» no se descarga hasta que el Administrador lo abre', await t.page.evaluate(() => !window.Gente && ![...document.scripts].some(s => /gente\.js/.test(s.src))));
  log('el Administrador abre «Personas y permisos»', await abrirPanel());
  log('al abrirlo se descarga una sola vez y queda listo', await t.page.evaluate(() => !!window.Gente && [...document.scripts].filter(s => /gente\.js/.test(s.src)).length === 1));
  log('el panel trae el Excel, las personas, los códigos y la seguridad', await t.page.evaluate(() => { const x = document.getElementById('genteCuerpo').textContent; return /Descargar plantilla/.test(x) && /Subir Excel/.test(x) && /Personas registradas/.test(x) && /Códigos por rol/.test(x) && /Personas de prueba: encendidas/.test(x); }));

  // --- Excel: plantilla y subida con filas buenas y malas ---
  let plantillaBajada = '';
  const [descPlantilla] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click('#genteCuerpo [data-g="plantilla"]')]);
  log('descPlantilla la plantilla de Excel con personas inventadas', !!descPlantilla && descPlantilla.suggestedFilename() === 'Plantilla personas.xlsx', descPlantilla && descPlantilla.suggestedFilename());
  if (descPlantilla) {
    const ruta = path.join(CAPTURAS, 'plantilla-descPlantillada.xlsx'); await descPlantilla.saveAs(ruta); const hs = await excelInfo(ruta), p = hs.find(h => h.nombre === 'Personas');
    log('la plantilla trae las hojas Personas, Ayuda, Roles y una de listas oculta', ['Personas', 'Ayuda', 'Roles', 'Listas'].every(n => hs.some(h => h.nombre === n)) && hs.find(h => h.nombre === 'Listas').oculta && !p.oculta, JSON.stringify(hs.map(h => h.nombre)));
    log('la hoja Personas tiene título en negrilla, columnas en negrilla con color y cuadros, y la primera fila fija', !!p && bienFormado(p) && p.titulo === 'Plantilla de personas' && p.titulos.join() === 'Nombre,Correo,Rol,Equipos,Inventario,Vehículos,Reuniones,Permisos extra,Estado', JSON.stringify(p && p.titulos));
    log('trae al Administrador y a la Jefe que ya están (Ya registrada) y 2 filas de ejemplo, y debajo filas vacías con cuadros', !!p && p.filas.some(f => /admin\.real@ejemplo\.test/.test(f[1]) && f[8] === 'Ya registrada') && p.filas.some(f => /jefa\.real@ejemplo\.test/.test(f[1]) && f[8] === 'Ya registrada') && p.filas.filter(f => /^Ejemplo/.test(f[8])).length === 2 && p.filas.filter(f => f.every(x => x === '')).length >= 10);
    log('Rol, Equipos, Inventario, Vehículos, Reuniones y Permisos extra tienen lista desplegable', await t.page.evaluate(async b64 => { const E = await window.Excel.cargar(), wb = new E.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); const ws = wb.getWorksheet('Personas'), fila = ws.rowCount; return [3, 4, 5, 6, 7, 8].every(c => { const v = ws.getCell(fila, c).dataValidation; return v && v.type === 'list'; }) && !ws.getCell(fila, 1).dataValidation; }, fs.readFileSync(ruta).toString('base64')));
    plantillaBajada = ruta;
  }
  const rutaXlsx = path.join(CAPTURAS, 'personas-de-prueba.xlsx');
  await xlsxCrear([
    { Nombre: ' Gina   Gerente ', 'Correo electrónico': 'GINA.Gerente@ejemplo.test', Cargo: 'Profesional' },
    { Nombre: 'Gerardo Dirección', Correo: 'gerardo.direccion@ejemplo.test', Rol: 'Gerente' },
    { Nombre: 'Bruno Bodega', Correo: 'bruno.bodega@ejemplo.test', Rol: 'Bodeguero', Equipos: 'Solo ver' },
    { Nombre: 'Nora Admin', Correo: 'nora.admin@ejemplo.test', Rol: 'Administrativa', Extras: 'encargada' },
    { Nombre: 'Mario Prueba', Correo: 'mario.prueba@ejemplo.test', Rol: 'Logística' },
    { Nombre: 'Mario Repetido', Correo: 'mario.prueba@ejemplo.test', Rol: 'Logística' },
    { Nombre: 'Rol Malo', Correo: 'rol.malo@ejemplo.test', Rol: 'Presidente' },
    { Nombre: '=1+1', Correo: 'formula@ejemplo.test', Rol: 'Conductor' }
  ], rutaXlsx);
  await t.page.setInputFiles('#genteArchivo', rutaXlsx);
  log('al subir el Excel muestra lo que entendió: 4 listas y 4 con problema', await hasta(t.page, () => /4 listas para guardar/.test(document.getElementById('genteCuerpo').textContent) && /4 con problema/.test(document.getElementById('genteCuerpo').textContent)), await texto(t.page, '#genteCuerpo'));
  log('marca el correo repetido, el rol que no entiende y el nombre con fórmula', await t.page.evaluate(() => { const x = document.getElementById('genteCuerpo').textContent; return /repetido en el Excel/.test(x) && /No entendí el rol «Presidente»/.test(x) && /no puede empezar con/.test(x) && /Los Administradores, Gerentes y Jefes se crean desde la consola de Firebase/.test(x); }));
  log('todavía no guardó nada', !Object.keys((await fb()).invitaciones || {}).length);
  log('el cargo «Coord. Compras» del Excel es Coordinador de compras (no Compras) y el nivel «Coordina compras» se entiende', await t.page.evaluate(() => { const r = window.Gente.entender([{ Nombre: 'Coral Compras', Correo: 'coral.compras@ejemplo.test', Cargo: 'Coord. Compras', Inventario: 'Coordina compras' }, { Nombre: 'Carlos Compras', Correo: 'carlos.compras@ejemplo.test', Cargo: 'Auxiliar Compras', Inventario: 'Hace las compras' }]); return r[0].rol === 'coordcompras' && r[0].permisos.inventario === 'coordina' && !r[0].errores.length && r[1].rol === 'compras' && r[1].permisos.inventario === 'compra' && !r[1].errores.length; }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '07-panel-excel.png'), fullPage: true });
  await t.page.click('#genteCuerpo [data-g="guardarinv"]');
  log('«Guardar» deja 4 invitaciones, una por correo en minúscula', await hasta(t.page, () => Object.keys(JSON.parse(localStorage.getItem('__fb_datos')).invitaciones || {}).sort().join() === 'bruno.bodega@ejemplo.test,gina.gerente@ejemplo.test,mario.prueba@ejemplo.test,nora.admin@ejemplo.test'));
  const inv = (await fb()).invitaciones;
  log('la invitación de Bruno lleva su rol, el permiso «Equipos: solo ver» y el nombre limpio', inv['bruno.bodega@ejemplo.test'].rol === 'asistente' && inv['bruno.bodega@ejemplo.test'].permisos.equipos === 'ver' && inv['gina.gerente@ejemplo.test'].nombre === 'Gina Gerente' && inv['gina.gerente@ejemplo.test'].rol === 'profesional', JSON.stringify(inv['bruno.bodega@ejemplo.test']));
  log('las invitaciones quedan en la lista del panel para borrarlas', await hasta(t.page, () => /Invitaciones esperando que la persona entre \(4\)/.test(document.getElementById('genteCuerpo').textContent)));
  await t.page.keyboard.press('Escape'); await salir();

  // --- Bruno: primera vez con correo y clave; entra con lo que dijo la invitación ---
  await crearCuenta('bruno.bodega@ejemplo.test', 'clave-bruno-12345');
  log('Bruno confirma su correo y entra como Bodega, sin escribir ningún código', await pideConfirmar() && (await confirmar('bruno.bodega@ejemplo.test'), await enApp('Bodega')));
  const pBruno = await perfilDe('bruno.bodega@ejemplo.test');
  log('su perfil sale de la invitación (nombre, rol y permiso) y la invitación se gastó', pBruno && pBruno.nombre === 'Bruno Bodega' && pBruno.rol === 'asistente' && pBruno.codigo === 'invitacion' && pBruno.permisos.equipos === 'ver' && !(await fb()).invitaciones['bruno.bodega@ejemplo.test'], JSON.stringify(pBruno));
  log('con «Equipos: solo ver» Bruno ve la pestaña Equipos y no ve Vehículos de Transporte', await t.page.evaluate(() => !document.querySelector('.tab[data-vista="equipos"]').hidden));
  await tocar(t.page, '.tab[data-vista="equipos"]'); await esp(500);
  log('en Equipos de Bruno no hay botones para entregar ni recibir', !(await visible(t.page, '#vEquipos [data-accion="entrega"], #vEquipos [data-accion="nuevo"], #vEquipos [data-eq="entregar"]')));
  await tocar(t.page, '.tab[data-vista="inicio"]'); await salir();

  // --- Nora: primera vez con Google (el correo ya viene confirmado) ---
  await aCuenta(false);
  await t.page.evaluate(() => { window.__fbGoogle = { correo: 'nora.admin@ejemplo.test' }; });
  await t.page.click('#ctGoogle');
  log('Nora entra con Google y queda como Administrativo sin confirmar nada', await enApp('Administrativo'));
  const pNora = await perfilDe('nora.admin@ejemplo.test');
  log('el perfil de Nora trae el permiso extra de la invitación', pNora && JSON.stringify(pNora.extras) === '["encargada"]' && pNora.codigo === 'invitacion', JSON.stringify(pNora));
  await tocar(t.page, '.tab[data-vista="reuniones"]');
  log('Nora encargada ve todas las tareas y la sección Correos', await hasta(t.page, () => !!document.querySelector('#reuSecciones [data-sec="correos"]') && /Le toca a/.test(document.getElementById('reuContenido').textContent)));
  await tocar(t.page, '.tab[data-vista="inicio"]'); await salir();

  // --- Gerardo: Gerente con un código que se puso a mano en la consola. Mario: Logística ---
  await crearCuenta('gerardo.direccion@ejemplo.test', 'clave-gerardo-12345', { nombre: 'Gerardo Dirección', codigo: 'GER-PRUE-BA23' }); await pideConfirmar(); await confirmar('gerardo.direccion@ejemplo.test');
  log('Gerardo entra como Gerente con el código de la consola, y el código se gastó', await enApp('Gerente') && !((await fb()).codigosDireccion || {})['GER-PRUE-BA23']);
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
  log('el Gerente con cuenta propia ya NO ve «Personas y permisos»', await visible(t.page, '#cuentaPropia') && !(await visible(t.page, '#ajustesGente')));
  await t.page.keyboard.press('Escape'); await salir();
  await crearCuenta('mario.prueba@ejemplo.test', 'clave-mario-12345'); await pideConfirmar(); await confirmar('mario.prueba@ejemplo.test');
  log('Mario entra como Logística y se llama Mario P.', await enApp('Logística') && (await texto(t.page, '#nombreTop')) === 'Mario P.', await texto(t.page, '#rolTop'));
  await esp(900);
  log('Logística ve en Inicio sus próximas reuniones y no ve Equipos ni Vehículos', /Próximas reuniones/.test(await texto(t.page, '#sumInicio')) && await t.page.evaluate(() => document.querySelector('.tab[data-vista="equipos"]').hidden && document.querySelector('.tab[data-vista="vehiculos"]').hidden && !document.querySelector('.tab[data-vista="reuniones"]').hidden));
  log('Logística ve su aviso de la reunión en la campana', (await texto(t.page, '#badgeAvisos')) === '2');
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
  log('en el menú de persona sale «Tu cuenta» y no «Personas y permisos»', await visible(t.page, '#cuentaPropia') && !(await visible(t.page, '#ajustesGente')));
  await t.page.keyboard.press('Escape'); await salir();

  // --- Quien no está invitado no entra, ni con clave ni con Google ---
  await crearCuenta('intruso@ejemplo.test', 'clave-intruso-12345'); await pideConfirmar(); await confirmar('intruso@ejemplo.test');
  log('un correo sin invitación queda en «Tu correo no está en la lista» y no ve la app', await hasta(t.page, () => !document.getElementById('vCuenta').hidden && /no está en la lista/.test(document.getElementById('tCuenta').textContent) && !document.getElementById('cuentaForm').hidden) && await t.page.locator('#tabs').isHidden(), await texto(t.page, '#vCuenta'));
  await t.page.screenshot({ path: path.join(CAPTURAS, '08b-sin-invitacion.png') });
  await salirCuenta();
  await aCuenta(false); await t.page.evaluate(() => { window.__fbGoogle = { correo: 'otro.intruso@ejemplo.test' }; }); await t.page.click('#ctGoogle');
  log('con Google, un correo sin invitación tampoco entra', await hasta(t.page, () => !document.getElementById('vCuenta').hidden && /no está en la lista/.test(document.getElementById('tCuenta').textContent)));
  await salirCuenta();
  await aCuenta(false); await t.page.evaluate(() => { window.__fbGoogle = undefined; }); await t.page.click('#ctGoogle');
  log('si cierra la ventana de Google, la app dice qué hacer', await hasta(t.page, () => /Cerraste la ventana de Google/.test(document.getElementById('ctErr').textContent)));
  await t.page.fill('#ctCorreo', 'mario.prueba@ejemplo.test'); await t.page.click('#ctOlvide');
  log('«Olvidé mi clave» manda el correo de cambio de clave', await hasta(t.page, () => JSON.parse(localStorage.getItem('__fb_correos') || '[]').some(c => c.tipo === 'clave' && c.correo === 'mario.prueba@ejemplo.test')));

  // --- El Administrador cambia permisos por persona, pausa y apaga las personas de prueba ---
  await entrarCuenta('admin.real@ejemplo.test', 'clave-admin-12345'); await enApp('Administrador'); await abrirPanel();
  const uidBruno = pBruno.id, uidMario = (await perfilDe('mario.prueba@ejemplo.test')).id, uidGerardo = (await perfilDe('gerardo.direccion@ejemplo.test')).id;
  log('el Administrador ve a las personas registradas', await hasta(t.page, () => /Bruno Bodega/.test(document.getElementById('genteCuerpo').textContent) && /Mario Prueba/.test(document.getElementById('genteCuerpo').textContent) && /Nora Admin/.test(document.getElementById('genteCuerpo').textContent)));
  log('al Gerente no se le cambia nada desde la app', await t.page.evaluate(i => !document.querySelector(`#genteCuerpo [data-g="rol"][data-id="${i}"]`) && !document.querySelector(`#genteCuerpo [data-g="pausar"][data-id="${i}"]`) && !document.querySelector(`#genteCuerpo [data-g="permiso"][data-id="${i}"]`), uidGerardo));
  log('cada persona (no Gerente) trae un nivel para cada módulo', await t.page.evaluate(i => ['equipos', 'inventario', 'vehiculos', 'reuniones'].every(m => !!document.getElementById(`pm-${i}-${m}`)), uidBruno));
  await t.page.selectOption(`#pm-${uidBruno}-inventario`, 'ver');
  log('el Administrador le pone a Bruno «Inventario: solo ver» y queda guardado junto al de Equipos', await hasta(t.page, i => { const p = JSON.parse(localStorage.getItem('__fb_datos')).usuarios[i].permisos; return p && p.inventario === 'ver' && p.equipos === 'ver'; }, uidBruno));
  await t.page.waitForTimeout(250);   // el panel termina de guardar el cambio anterior antes de aceptar otro
  await t.page.selectOption(`#pm-${uidBruno}-equipos`, '');
  log('«Como su rol» le quita el permiso de Equipos y deja el otro', await hasta(t.page, i => { const p = JSON.parse(localStorage.getItem('__fb_datos')).usuarios[i].permisos; return p && p.inventario === 'ver' && !('equipos' in p); }, uidBruno));
  await t.page.waitForTimeout(250);   // el panel termina de guardar el cambio anterior antes de aceptar otro
  await t.page.selectOption(`#pm-${uidBruno}-inventario`, '');
  log('el Administrador le devuelve a Bruno «Inventario: como su rol» (Bodega)', await hasta(t.page, i => Object.keys(JSON.parse(localStorage.getItem('__fb_datos')).usuarios[i].permisos || {}).length === 0, uidBruno));
  const uidNora = (await perfilDe('nora.admin@ejemplo.test')).id;
  await t.page.waitForTimeout(250);   // el panel termina de guardar el cambio anterior antes de aceptar otro
  await t.page.selectOption(`#pm-${uidNora}-inventario`, 'ver');
  log('y a Nora le pone «Inventario: solo ver»', await hasta(t.page, i => (JSON.parse(localStorage.getItem('__fb_datos')).usuarios[i].permisos || {}).inventario === 'ver', uidNora));
  await t.page.waitForTimeout(250);   // el panel termina de guardar el cambio anterior antes de aceptar otro
  await t.page.locator(`#genteCuerpo input[data-g="extra"][data-id="${uidBruno}"][data-x="compra"]`).check({ force: true });
  log('también le marca «También hace y recibe compras»', await hasta(t.page, i => JSON.stringify(JSON.parse(localStorage.getItem('__fb_datos')).usuarios[i].extras) === '["compra"]', uidBruno));
  await t.page.screenshot({ path: path.join(CAPTURAS, '07b-permisos-por-persona.png'), fullPage: true });
  await t.page.click(`#genteCuerpo [data-g="pausar"][data-id="${uidMario}"]`); await t.page.click('#cfSi');
  log('el Administrador pausa el acceso de Mario', await hasta(t.page, i => JSON.parse(localStorage.getItem('__fb_datos')).usuarios[i].activo === false, uidMario));
  // --- La misma plantilla, con una persona nueva agregada, se vuelve a subir: solo se guarda lo nuevo ---
  const rutaIda = path.join(CAPTURAS, 'plantilla-con-nueva.xlsx');
  fs.writeFileSync(rutaIda, Buffer.from(await t.page.evaluate(async b64 => {
    const E = await window.Excel.cargar(), wb = new E.Workbook(); await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
    const ws = wb.getWorksheet('Personas'); let fila = 5; while (ws.getCell(fila, 1).value) fila++;
    [['Nueva Persona Plantilla', 'nueva.plantilla@ejemplo.test', 'Logística', '', '', '', '', '', ''], ['Fila Con Error', 'sin-arroba', 'Presidente', '', '', '', '', '', '']].forEach((v, k) => v.forEach((x, c) => { ws.getCell(fila + k, c + 1).value = x; }));
    const buf = await wb.xlsx.writeBuffer(); let s = ''; new Uint8Array(buf).forEach(c => { s += String.fromCharCode(c); }); return btoa(s);
  }, fs.readFileSync(plantillaBajada).toString('base64')), 'base64'));
  await t.page.setInputFiles('#genteArchivo', rutaIda);
  log('al subir la plantilla con una persona nueva: 1 lista, 1 con problema, y lo que ya estaba y los ejemplos se omiten', await hasta(t.page, () => { const x = document.getElementById('genteCuerpo').textContent; return /1 lista para guardar/.test(x) && /1 con problema/.test(x) && /ya estaba(n)? en la app \(no se tocan\)/.test(x) && /2 filas de ejemplo \(se ignoran\)/.test(x); }), await texto(t.page, '#genteCuerpo'));
  log('las filas ya registradas no salen como error ni como lista nueva', await t.page.evaluate(() => !/Esa persona ya tiene cuenta/.test(document.getElementById('genteCuerpo').textContent) && !/Jefa Real/.test(document.querySelector('#genteCuerpo .persona-reg.pausada, #genteCuerpo .persona-reg') ? [...document.querySelectorAll('#genteCuerpo .persona-reg')].filter(c => /Fila \d+/.test(c.textContent)).map(c => c.textContent).join(' ') : '')));
  await t.page.click('#genteCuerpo [data-g="guardarinv"]');
  log('«Guardar» deja solo la invitación nueva', await hasta(t.page, () => { const i = JSON.parse(localStorage.getItem('__fb_datos')).invitaciones || {}; return !!i['nueva.plantilla@ejemplo.test'] && i['nueva.plantilla@ejemplo.test'].rol === 'logistica' && !i['jefa.real@ejemplo.test'] && !i['persona.uno@example.com']; }));
  await t.page.setInputFiles('#genteArchivo', rutaIda);
  log('si sube la misma plantilla otra vez, la invitación que ya estaba tampoco se repite', await hasta(t.page, () => /0 listas para guardar/.test(document.getElementById('genteCuerpo').textContent) && /ya estaba(n)? en la app/.test(document.getElementById('genteCuerpo').textContent)));
  await t.page.click('#genteCuerpo [data-g="descartar"]');
  await t.page.evaluate(() => { document.getElementById('genteCodigos').open = true; });
  await t.page.click('#genteCuerpo [data-g="crear"][data-rol="logistica"]');
  const codLog = await (async () => (await hasta(t.page, () => !!document.querySelector('#genteCuerpo [data-g="copiar"][data-id^="LOG-"]'))) ? t.page.evaluate(() => document.querySelector('#genteCuerpo [data-g="copiar"][data-id^="LOG-"]').dataset.id) : '')();
  log('el Administrador crea el código de Logística (LOG-XXXX-XXXX)', /^LOG-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(codLog), codLog);
  log('el Administrador no ve cómo crear códigos de Administrador, Jefe ni de Gerente (esos se crean en la consola)', await t.page.evaluate(() => !document.querySelector('#genteCuerpo [data-g="crear"][data-rol="admin"], #genteCuerpo [data-g="crear"][data-rol="jefe"], #genteCuerpo [data-g="crear"][data-rol="gerente"], #genteCuerpo [data-g="cambiar"][data-rol="admin"], #genteCuerpo [data-g="cambiar"][data-rol="jefe"], #genteCuerpo [data-g="cambiar"][data-rol="gerente"]')));
  await t.page.click('#genteCuerpo [data-g="pruebas"]'); await t.page.click('#cfSi');
  log('el Administrador apaga las personas de prueba y queda guardado', await hasta(t.page, () => { const a = (JSON.parse(localStorage.getItem('__fb_datos')).ajustesApp || {}).seguridad; return a && a.personasPrueba === false && /Personas de prueba: apagadas/.test(document.getElementById('genteCuerpo').textContent); }));
  await t.page.click('#genteCuerpo [data-g="pruebas"]'); await t.page.click('#cfSi');
  log('y las vuelve a encender', await hasta(t.page, () => (JSON.parse(localStorage.getItem('__fb_datos')).ajustesApp || {}).seguridad.personasPrueba === true));
  await t.page.keyboard.press('Escape'); await salir();

  // --- Lo que la Jefe decidió se nota en cada persona ---
  await entrarCuenta('mario.prueba@ejemplo.test', 'clave-mario-12345');
  log('Mario entra con su clave pero le dice que su acceso está pausado', await hasta(t.page, () => !document.getElementById('vCuenta').hidden && /pausado/.test(document.getElementById('tCuenta').textContent) && document.getElementById('cuentaForm').hidden));
  await salirCuenta();
  await entrarCuenta('bruno.bodega@ejemplo.test', 'clave-bruno-12345'); await enApp('Bodega');
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('con el permiso extra, Bruno «hace» compras', await hasta(t.page, () => document.getElementById('btnPedirCompraTxt').textContent === 'Hacer una compra'));
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
  log('en «Tus permisos» le sale el permiso extra y su nivel de Inventario', /También hace y recibe compras/.test(await texto(t.page, '#permTabla')) && /Encargada de bodega/.test(await texto(t.page, '#permTabla')), await texto(t.page, '#permTabla'));
  await t.page.keyboard.press('Escape'); await tocar(t.page, '.tab[data-vista="inicio"]'); await salir();
  // Nora con «Inventario: solo ver»: lee todo y no puede pedir ni mover nada.
  await aCuenta(false); await t.page.evaluate(() => { window.__fbGoogle = { correo: 'nora.admin@ejemplo.test' }; }); await t.page.click('#ctGoogle'); await enApp('Administrativo');
  await tocar(t.page, '.tab[data-vista="inventario"]');
  log('con «Inventario: solo ver» Nora ve Existencias, Movimientos, Pedidos, Compras, Resumen, Consultar y Proyectos', await hasta(t.page, () => [...document.querySelectorAll('#invSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'existencias,movimientos,solicitudes,compras,resumen,consultar,proyectos'));
  log('y no tiene botones para pedir material ni compras', await t.page.locator('#btnPedirMaterial').isHidden() && await t.page.locator('#btnPedirCompra').isHidden());
  await tocar(t.page, '#invSecciones [data-sec="compras"]');
  log('en Compras de Nora no hay botones para autorizar, comprar ni recibir', await hasta(t.page, () => document.querySelectorAll('#invContenido .card').length > 0) && !(await visible(t.page, '#invContenido [data-accion="autorizar"], #invContenido [data-accion="comprar"], #invContenido [data-accion="recibir"], #invContenido [data-accion="sinaut"]')));
  await tocar(t.page, '#invSecciones [data-sec="existencias"]'); await t.page.locator('#invContenido [data-accion="verart"]').first().click();
  log('en el detalle de un artículo Nora ve el kárdex y no ve botones de entrada, salida ni pedir', await hasta(t.page, () => !document.getElementById('shAccion').hidden && !!document.querySelector('#acCampos [data-accion="kardex"]') && !document.querySelector('#acCampos [data-accion="entrada"], #acCampos [data-accion="salida"], #acCampos [data-accion="pedir"], #acCampos [data-accion="pedirmat"], #acCampos [data-accion="editart"]')));
  await t.page.keyboard.press('Escape'); await tocar(t.page, '.tab[data-vista="inicio"]'); await salir();

  // --- El código de rol sigue sirviendo para quien no está en el Excel ---
  await crearCuenta('con.codigo@ejemplo.test', 'clave-codigo-12345', { nombre: 'Persona Con Codigo', codigo: codLog.toLowerCase().replace(/-/g, ' ') });
  log('con un código de Logística (en minúscula y con espacios) también se puede, y pide confirmar el correo', await pideConfirmar());
  await confirmar('con.codigo@ejemplo.test');
  log('al confirmar entra como Logística', await enApp('Logística'));
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])'); await t.page.click('#btnSalir'); await hasta(t.page, () => !document.getElementById('vEntrada').hidden);

  // --- Plantillas de rol y auditoría de permisos (el Administrador con cuenta propia) ---
  console.log('5b2. Plantillas de rol y auditoría de permisos');
  await entrarCuenta('admin.real@ejemplo.test', 'clave-admin-12345'); await enApp('Administrador'); await abrirPanel();
  const uidAdmin = (await perfilDe('admin.real@ejemplo.test')).id, uidJefa = (await perfilDe('jefa.real@ejemplo.test')).id, uidCon = (await perfilDe('con.codigo@ejemplo.test')).id;
  const bd = async col => Object.entries((await fb())[col] || {}).map(([id, d]) => Object.assign({ id }, d));
  // Se marca con un clic de JavaScript: en una hoja con barra de botones fija abajo, un clic con el mouse puede caer sobre la barra.
  const marcar = sel => t.page.evaluate(q => { const x = document.querySelector(q); if (x && !x.checked) x.click(); }, sel);
  log('el panel trae la sección «Plantillas de rol» con «Nueva plantilla» y «Ver historial de cambios»', await hasta(t.page, () => /Plantillas de rol/.test(document.getElementById('genteCuerpo').textContent) && !!document.querySelector('#genteCuerpo [data-g="plnueva"]') && !!document.querySelector('#genteCuerpo [data-g="historial"]')));
  await t.page.click('#genteCuerpo [data-g="plnueva"]');
  log('«Nueva plantilla» abre la hoja con nombre, rol base, un nivel por módulo y la descripción', await hasta(t.page, () => !document.getElementById('shGenteAcc').hidden && !!document.getElementById('plNombre') && !!document.getElementById('plRol') && !!document.getElementById('plDesc') && ['equipos', 'inventario', 'vehiculos', 'reuniones'].every(m => !!document.getElementById('plm-' + m))));
  log('el rol base no ofrece Administrador, Jefe ni Gerente', await t.page.evaluate(() => !Array.from(document.querySelectorAll('#plRol option')).some(o => ['admin', 'jefe', 'gerente'].includes(o.value))));
  await t.page.fill('#plNombre', 'ab'); await t.page.click('#genteAccOk');
  log('con un nombre de 2 letras no guarda y lo dice', await hasta(t.page, () => !document.getElementById('genteAccErr').hidden && /mínimo 3/.test(document.getElementById('genteAccErr').textContent)) && (await bd('plantillasRol')).length === 0);
  await t.page.fill('#plNombre', 'Almacenista de prueba'); await t.page.selectOption('#plRol', 'asistente');
  log('al escoger Bodega aparece el permiso extra «También hace y recibe compras»', await hasta(t.page, () => !!document.querySelector('#plExtras input[data-pl="extra"][data-x="compra"]')));
  await t.page.selectOption('#plm-vehiculos', 'ver'); await marcar('#plExtras input[data-x="compra"]'); await t.page.fill('#plDesc', 'Bodega con vehículos en solo ver');
  await t.page.screenshot({ path: path.join(CAPTURAS, '60-plantilla-nueva.png') });
  await t.page.click('#genteAccOk');
  log('guarda la plantilla con su rol base, niveles, extras, quién la hizo y versión 1', await hasta(t.page, () => { const p = Object.values(JSON.parse(localStorage.getItem('__fb_datos')).plantillasRol || {})[0]; return !!p && p.nombre === 'Almacenista de prueba' && p.rolBase === 'asistente' && p.permisos.vehiculos === 'ver' && JSON.stringify(p.extras) === '["compra"]' && p.version === 1 && p.activa === true && !!p.uid; }));
  const plId = (await bd('plantillasRol'))[0].id;
  log('la hoja se cierra y el panel muestra la plantilla con «0 personas la usan»', await hasta(t.page, () => document.getElementById('shGenteAcc').hidden && /Almacenista de prueba/.test(document.getElementById('genteCuerpo').textContent) && /0 personas la usan/.test(document.getElementById('genteCuerpo').textContent)));
  await t.page.click('#genteCuerpo [data-g="plnueva"]'); await t.page.fill('#plNombre', ' almacenista DE prueba ');
  await t.page.click('#genteAccOk');
  log('no deja repetir el nombre de otra plantilla (sin importar mayúsculas)', await hasta(t.page, () => /Ya hay otra plantilla/.test(document.getElementById('genteAccErr').textContent)) && (await bd('plantillasRol')).length === 1);
  await t.page.click('#genteAccCerrar'); await hasta(t.page, () => document.getElementById('shGenteAcc').hidden);
  await t.page.click(`#genteCuerpo [data-g="plaplicar"][data-id="${plId}"]`);
  log('«Aplicar a personas» lista las cuentas que se pueden cambiar, pero no a Dirección (Administrador, Gerente ni Jefe)', await hasta(t.page, a => !!document.querySelector(`#plPersonas input[data-id="${a[0]}"]`) && !!document.querySelector(`#plPersonas input[data-id="${a[1]}"]`) && !document.querySelector(`#plPersonas input[data-id="${a[2]}"]`) && !document.querySelector(`#plPersonas input[data-id="${a[3]}"]`) && !document.querySelector(`#plPersonas input[data-id="${a[4]}"]`), [uidCon, uidMario, uidGerardo, uidJefa, uidAdmin]));
  log('al abrir no hay nadie marcado y «Aplicar» está apagado', await t.page.evaluate(() => !document.querySelector('#plPersonas input[data-pl="u"]:checked') && document.getElementById('genteAccOk').disabled));
  await t.page.fill('#plFiltro', 'con codigo');
  log('el buscador deja solo a quien coincide (sin importar tildes ni mayúsculas)', await hasta(t.page, () => Array.from(document.querySelectorAll('#plPersonas label')).filter(l => !l.hidden).length === 1));
  await t.page.fill('#plFiltro', '');
  await marcar(`#plPersonas input[data-id="${uidCon}"]`); await marcar(`#plPersonas input[data-id="${uidMario}"]`);
  log('el botón dice «Aplicar a 2 personas»', await hasta(t.page, () => /Aplicar a 2 personas/.test(document.getElementById('genteAccOk').textContent) && !document.getElementById('genteAccOk').disabled));
  await t.page.screenshot({ path: path.join(CAPTURAS, '61-plantilla-aplicar.png') });
  await t.page.click('#genteAccOk'); await t.page.click('#cfSi');
  log('aplicar cambia el rol, los niveles y los extras de las dos personas y les pone la marca de la plantilla', await hasta(t.page, a => { const u = JSON.parse(localStorage.getItem('__fb_datos')).usuarios; return [a[0], a[1]].every(i => u[i].rol === 'asistente' && u[i].permisos.vehiculos === 'ver' && JSON.stringify(u[i].extras) === '["compra"]' && u[i].plantillaId === a[2]); }, [uidCon, uidMario, plId]));
  const aud = (await bd('auditoriaPermisos')).filter(a => a.accion === 'aplicar-plantilla');
  log('deja una línea de auditoría por persona: quién (el Administrador), a quién, cómo estaba, cómo quedó, la plantilla y la hora', aud.length === 2 && aud.every(a => a.quien === uidAdmin && a.antes.rol !== 'asistente' && a.despues.rol === 'asistente' && a.despues.permisos.vehiculos === 'ver' && a.plantillaId === plId && typeof a.en === 'string' && a.quienCorreo === 'admin.real@ejemplo.test') && new Set(aud.map(a => a.aQuien)).size === 2, JSON.stringify(aud));
  log('el panel dice «2 personas la usan»', await hasta(t.page, () => /2 personas la usan/.test(document.getElementById('genteCuerpo').textContent)));
  await t.page.waitForTimeout(250);
  await t.page.selectOption(`#pm-${uidCon}-reuniones`, 'ver');
  log('si el Administrador le cambia un nivel a mano a una persona, pierde la marca de plantilla y queda otra línea de auditoría («cambio-manual», con la plantilla que tenía)', await hasta(t.page, i => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.usuarios[i].plantillaId === '' && d.usuarios[i].permisos.reuniones === 'ver' && Object.values(d.auditoriaPermisos).some(a => a.accion === 'cambio-manual' && a.aQuien === i && a.plantillaId === d.auditoriaPermisos[Object.keys(d.auditoriaPermisos).find(k => d.auditoriaPermisos[k].accion === 'aplicar-plantilla' && d.auditoriaPermisos[k].aQuien === i)].plantillaId); }, uidCon));
  log('y la plantilla ahora la usa solo 1 persona', await hasta(t.page, () => /1 persona la usa/.test(document.getElementById('genteCuerpo').textContent)));
  await t.page.waitForTimeout(250);
  await t.page.click(`#genteCuerpo [data-g="pausar"][data-id="${uidCon}"]`); await t.page.click('#cfSi');
  log('pausar el acceso también queda en la auditoría, sin quitar la marca de plantilla de quien ya la tenía', await hasta(t.page, i => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.usuarios[i].activo === false && Object.values(d.auditoriaPermisos).some(a => a.aQuien === i && a.despues.activo === false && a.antes.activo === true); }, uidCon));
  await t.page.click(`#genteCuerpo [data-g="pleditar"][data-id="${plId}"]`);
  log('«Editar» trae lo guardado', await hasta(t.page, () => document.getElementById('plNombre').value === 'Almacenista de prueba' && document.getElementById('plRol').value === 'asistente' && document.getElementById('plm-vehiculos').value === 'ver' && document.querySelector('#plExtras input[data-x="compra"]').checked && document.getElementById('plDesc').value === 'Bodega con vehículos en solo ver'));
  await t.page.fill('#plNombre', 'Almacenista Guamal'); await t.page.selectOption('#plm-vehiculos', 'reporta'); await t.page.click('#genteAccOk');
  log('al editar sube la versión a 2, y las personas que la usan no cambian solas', await hasta(t.page, a => { const d = JSON.parse(localStorage.getItem('__fb_datos')), p = d.plantillasRol[a[1]]; return p.version === 2 && p.nombre === 'Almacenista Guamal' && p.permisos.vehiculos === 'reporta' && d.usuarios[a[0]].permisos.vehiculos === 'ver'; }, [uidMario, plId]));
  await t.page.click('#genteCuerpo [data-g="historial"]');
  log('«Ver historial de cambios» lista quién cambió qué y a quién', await hasta(t.page, () => { const x = document.getElementById('genteAccCampos').textContent; return /aplicó la plantilla «Almacenista Guamal»/.test(x) && /cambió a mano/.test(x) && /admin\.real@ejemplo\.test/.test(x); }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '62-plantilla-historial.png'), fullPage: true });
  await t.page.click('#genteAccCerrar'); await hasta(t.page, () => document.getElementById('shGenteAcc').hidden);
  await t.page.screenshot({ path: path.join(CAPTURAS, '63-plantillas-panel.png'), fullPage: true });
  await t.page.click(`#genteCuerpo [data-g="plborrar"][data-id="${plId}"]`); await t.page.click('#cfSi');
  log('borrar la plantilla no cambia a nadie: solo se va la plantilla', await hasta(t.page, a => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return !(d.plantillasRol || {})[a[1]] && d.usuarios[a[0]].rol === 'asistente'; }, [uidMario, plId]));
  // --- Funciones sueltas por persona (Fase 5): interruptores «Como su rol · Sí · No», con aviso al quitar y línea en el historial ---
  console.log('5b3. Funciones sueltas por persona');
  const radioFn = (uid, f, v) => `#genteCuerpo input[data-g="funcion"][data-id="${uid}"][data-f="${f}"][value="${v}"]`;
  const clicFn = (uid, f, v) => t.page.evaluate(q => document.querySelector(q).click(), radioFn(uid, f, v));
  const perfilFn = async () => ((await bd('usuarios')).find(x => x.id === uidBruno) || {}).funciones || {};
  log('cada persona trae «Funciones» con interruptores de «Como su rol · Sí · No» y lo que cambia dicho en simple, solo los de los módulos que tiene (a Bruno, de Bodega, 1 de reunión semanal + 2 de Inventario y ninguna de carros)', await hasta(t.page, u => document.querySelectorAll(`#genteCuerpo fieldset[data-fn-u="${u}"] .seg`).length === 3 && !/carro/i.test(document.querySelector(`#genteCuerpo fieldset[data-fn-u="${u}"]`).textContent) && /Da informe en la reunión del miércoles/.test(document.querySelector(`#genteCuerpo fieldset[data-fn-u="${u}"]`).textContent) && /Puede pedir compras/.test(document.querySelector(`#genteCuerpo fieldset[data-fn-u="${u}"]`).textContent) && /Como su rol \(sí\)/.test(document.querySelector(`#genteCuerpo fieldset[data-fn-u="${u}"]`).textContent) && /Podrá pedir compras|Ya no podrá/.test(document.querySelector(`#genteCuerpo fieldset[data-fn-u="${u}"]`).textContent), uidBruno));
  await t.page.evaluate(u => document.querySelector(`#genteCuerpo fieldset[data-fn-u="${u}"]`).scrollIntoView({ block: 'center' }), uidBruno); await esp(250);
  await t.page.screenshot({ path: path.join(CAPTURAS, '45-funciones-persona.png') });
  await clicFn(uidBruno, 'pideCompra', 'no');
  log('al quitarle algo («No puede pedir compras») la app avisa antes: «Ya no podrá pedir compras»', await hasta(t.page, () => !document.getElementById('shConfirmar').hidden && /Ya no podrá pedir compras/.test(document.getElementById('cfTxt').textContent)));
  await t.page.click('#cfSi');
  log('al confirmar se guarda la función en el perfil y queda una línea de auditoría con el antes y el después', await hasta(t.page, () => true) && await (async () => { await esp(500); const f = await perfilFn(), au = (await bd('auditoriaPermisos')).filter(x => x.aQuien === uidBruno && x.accion === 'cambio-manual' && x.despues.funciones && x.despues.funciones.pideCompra === false); return f.pideCompra === false && au.length === 1 && au[0].quien === uidAdmin && !au[0].antes.funciones.pideCompra && Object.keys(au[0].antes.funciones || {}).length === 0; })());
  await clicFn(uidBruno, 'veCantidades', 'no'); await hasta(t.page, () => !document.getElementById('shConfirmar').hidden); await t.page.click('#cfSi'); await esp(500);
  log('quedan las dos funciones de Bruno en «no»', JSON.stringify(await perfilFn()) === JSON.stringify({ pideCompra: false, veCantidades: false }), JSON.stringify(await perfilFn()));
  const resBruno = await t.page.evaluate(() => { const c = [...document.querySelectorAll('#genteCuerpo .persona-reg')].find(x => /Bruno Bodega/.test(x.textContent)); return c && c.querySelector('.resumen-persona') ? c.querySelector('.resumen-persona').textContent : ''; });
  log('cada ficha trae arriba un resumen en una línea: el rol y el nivel en cada módulo', /^Bodega · Equipos: [^·]+ · Inventario: encargada de bodega · Vehículos: sin acceso · Reuniones: informa lo que hay$/i.test(resBruno), resBruno);
  await t.page.selectOption(`#pm-${uidBruno}-vehiculos`, 'autoriza');
  log('darle «Vehículos: Transporte» a Bodega avisa antes que mezcla aprobar carros con manejar la bodega', await hasta(t.page, () => !document.getElementById('shConfirmar').hidden && /aprobar pedidos de carro además de manejar la bodega/.test(document.getElementById('cfTxt').textContent)));
  await t.page.click('#cfSi'); await esp(600);
  log('al tener Vehículos, la ficha de Bruno ofrece también las funciones de carros (ve todos los carros, registra salidas, puede pedir carro)', await hasta(t.page, u => { const x = document.querySelector(`#genteCuerpo fieldset[data-fn-u="${u}"]`).textContent; return document.querySelectorAll(`#genteCuerpo fieldset[data-fn-u="${u}"] .seg`).length === 6 && /Ve todos los carros/.test(x) && /Registra salidas y llegadas de cualquier carro/.test(x) && /Puede pedir un carro/.test(x); }, uidBruno));
  await clicFn(uidBruno, 'registraSalidas', 'si');
  log('darle «Registra salidas» a quien también aprueba carros avisa que juntaría las dos cosas', await hasta(t.page, () => !document.getElementById('shConfirmar').hidden && /sacar los carros/.test(document.getElementById('cfTxt').textContent)));
  await t.page.click('#cfSi'); await esp(600);
  log('la función «registraSalidas» queda en el perfil (y en el historial)', (await perfilFn()).registraSalidas === true && (await bd('auditoriaPermisos')).some(x => x.aQuien === uidBruno && x.despues.funciones && x.despues.funciones.registraSalidas === true));
  await clicFn(uidBruno, 'registraSalidas', ''); await hasta(t.page, () => !document.getElementById('shConfirmar').hidden); await t.page.click('#cfSi'); await esp(500);
  await t.page.selectOption(`#pm-${uidBruno}-vehiculos`, ''); await esp(600);
  log('al devolverle «Vehículos: como su rol» (sin acceso) las funciones de carros desaparecen otra vez', await hasta(t.page, u => document.querySelectorAll(`#genteCuerpo fieldset[data-fn-u="${u}"] .seg`).length === 3, uidBruno) && !('registraSalidas' in await perfilFn()));
  await t.page.selectOption(`#pm-${uidBruno}-vehiculos`, 'ver'); await esp(600); await clicFn(uidBruno, 'pideCarro', 'si'); await esp(600);
  log('«Puede pedir un carro» queda en el perfil de Bruno', (await perfilFn()).pideCarro === true);
  await t.page.click(`#genteCuerpo [data-g="histpersona"][data-id="${uidBruno}"]`);
  log('«Historial de esta persona» muestra solo los cambios de Bruno, con las funciones antes y ahora', await hasta(t.page, () => { const x = document.getElementById('genteAccCampos').textContent; return /Historial de Bruno Bodega/.test(document.getElementById('shGenteAccT').textContent) && /funciones: antes/.test(x) && /puede pedir compras: no/.test(x) && !/Mario Prueba/.test(x); }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '45b-historial-persona.png'), fullPage: true });
  await t.page.click('#genteAccCerrar'); await hasta(t.page, () => document.getElementById('shGenteAcc').hidden);
  await t.page.keyboard.press('Escape'); await salir();
  await entrarCuenta('bruno.bodega@ejemplo.test', 'clave-bruno-12345'); await enApp('Bodega');
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  log('con las funciones en «no», Bruno (Bodega) ya no pide compras y en Existencias solo ve «Hay» o «No hay», sin cantidades', await hasta(t.page, () => { const tj = [...document.querySelectorAll('#invContenido .card.art')]; return document.getElementById('btnPedirCompra').hidden && tj.length > 0 && tj.every(c => /Hay|No hay/.test(c.querySelector('.pill').textContent) && !c.querySelector('.nivel')); }));
  log('con «Vehículos: solo ver» y «Puede pedir un carro: sí» Bruno ve Vehículos, con «Lo que me toca» y el botón «Pedir un carro», sin botones de salida, llegada ni aprobar', await (async () => {
    await tocar(t.page, '.tab[data-vista="vehiculos"]');
    return hasta(t.page, () => [...document.querySelectorAll('#vehSecciones [data-sec]')].map(b => b.dataset.sec).join() === 'hacer,resumen,consultar,reportes,carros,novedades,tanqueos' && !!document.querySelector('#vehContenido [data-accion="pedircarro"]') && !document.querySelector('#vehContenido [data-accion="salida"], #vehContenido [data-accion="llegada"], #vehContenido [data-accion="aprobares"], #vehContenido [data-accion="novedad"]'));
  })());
  await tocar(t.page, '.tab[data-vista="inicio"]'); await salir();
  await entrarCuenta('admin.real@ejemplo.test', 'clave-admin-12345'); await enApp('Administrador'); await abrirPanel();
  for (const f of ['pideCompra', 'veCantidades']) { await clicFn(uidBruno, f, ''); await esp(450); }
  await clicFn(uidBruno, 'pideCarro', ''); await hasta(t.page, () => !document.getElementById('shConfirmar').hidden); await t.page.click('#cfSi'); await esp(500);
  await t.page.selectOption(`#pm-${uidBruno}-vehiculos`, ''); await esp(500);
  log('al devolverle «Como su rol» a las dos, el perfil de Bruno queda sin funciones sueltas', await hasta(t.page, () => true) && Object.keys(await perfilFn()).length === 0, JSON.stringify(await perfilFn()));
  log('la hoja de plantilla y la de acciones no dejan errores en pantalla', await t.page.evaluate(() => document.getElementById('genteAccErr').hidden));
  await t.page.keyboard.press('Escape'); await salir();
  log('sin errores de consola en las plantillas', t.errores.length === 0, t.errores.join(' | '));
  log('vuelve a entrar como Carolina Castillo (Jefe de prueba)', await entrar(t.page, 'jefe'));

  console.log('5c. Reuniones: correo, agente y tareas de cada rol');
  const reu = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')));
  const oriente = async () => { const d = await reu(); const r = Object.entries(d.reuniones).find(([, x]) => x.comunidad === 'Comunidad Ejemplo Oriente'); return r ? { id: r[0], r: r[1], ns: Object.entries(d.necesidades).filter(([, n]) => n.reunionId === r[0]).map(([id, n]) => Object.assign({ id }, n)) } : null; };
  const guardarReu = async () => { await t.page.click('#rePrimario'); return hasta(t.page, () => document.getElementById('shReu').hidden); };
  const tocarReu = async (accion, id) => { await t.page.click(`#reuContenido [data-accion="${accion}"][data-id="${id}"]`); await t.page.waitForSelector('#shReu:not([hidden])'); };
  const irReu = async sec => { await tocar(t.page, '.tab[data-vista="reuniones"]'); if (sec) await tocar(t.page, `#reuSecciones [data-sec="${sec}"]`); await esp(200); };
  await irReu('correos');
  log('la Jefe ve los 4 correos de ejemplo y que el agente no está conectado', await hasta(t.page, () => document.querySelectorAll('#reuContenido .card.correo').length === 4 && /sin conectar/.test(document.getElementById('reuContenido').textContent)));
  await tocarReu('correo', 'nueva');
  log('el agente lee el correo nuevo (respaldo) y llena la reunión: comunidad, 40 personas, 2 camionetas y falta el lugar', await hasta(t.page, () => document.getElementById('rcCom') && document.getElementById('rcCom').value === 'Comunidad Ejemplo Oriente' && document.getElementById('rcAsis').value === '40' && document.getElementById('rcCarros').value === '2' && document.getElementById('rcLugar').value === '' && /respaldo/i.test(document.getElementById('reCampos').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '09-correo-agente.png') });
  await t.page.selectOption('#rcProy', 'PCN-01');
  const nProf = await t.page.evaluate(() => window.DEMO.PERSONAS.filter(p => p.rol === 'profesional').length);
  // Desde F2 la lista también ofrece a los coordinadores de proyecto: al escoger PCN-01 queda marcada solo su coordinadora (Sara).
  log('la Jefe ve a quiénes invita (todos los profesionales y la coordinadora del proyecto escogido marcados) y crea la reunión: 5 tareas más una de asistencia por persona, con su aviso', await t.page.evaluate(n => { const m = [...document.querySelectorAll('#rcInvitados input[type="checkbox"]:checked')].map(x => x.closest('label').textContent); return m.length === n + 1 && m.filter(x => /coordinador de proyecto/.test(x)).length === 1 && m.some(x => /Sara/.test(x)); }, nProf) && await guardarReu() && await (async () => { const o = await oriente(); const d = await reu(); return o && o.r.faltan.includes('lugar') && o.ns.length === 6 + nProf && o.ns.filter(n => n.tipo === 'asistencia').every(n => /^(profesional|coordproyecto)\..*@example\.com$/.test(n.responsableCorreo) && n.responsableNombre && n.responsableRol === n.responsableCorreo.split('.')[0]) && ['compras', 'carros', 'logistica', 'profesional', 'administrativo'].every(rol => Object.values(d.avisos).some(a => a.para === rol && /Reunión nueva/.test(a.titulo))); })());
  await tocarReu('correo', 'nueva');
  log('si el mismo correo llega otra vez, no crea otra reunión', await hasta(t.page, () => /ya existe/.test(document.getElementById('reT').textContent)));
  log('La reunión nueva guarda el código y el nombre del proyecto', (await oriente())?.r.proyecto === 'PCN-01 · Costa Norte' && (await oriente()).r.proyectoId === 'PCN-01');
  await t.page.keyboard.press('Escape');
  await tocarReu('correo', 'faltantes');
  await hasta(t.page, () => !!document.getElementById('rcLugar'));
  await t.page.selectOption('#rcProy', 'CPV-03');
  log('con el correo de datos que faltaban llega el lugar y 45 personas', await guardarReu() && await (async () => { const o = await oriente(); return o.r.lugar === 'Casa de la cultura de Ejemplo Oriente' && o.r.asistentes === 45 && o.r.faltan.length === 0 && o.ns.filter(n => ['refrigerios', 'almuerzo'].includes(n.tipo)).every(n => n.cantidad === 45); })());
  log('Editar una reunión guarda el nuevo proyecto', (await oriente())?.r.proyectoId === 'CPV-03');
  let o = await oriente();
  const nec = tipo => o.ns.find(n => n.tipo === tipo && n.estado !== 'cancelado' && n.estado !== 'no-va');
  const informar = async (id, texto) => { await tocarReu('informar', id); await t.page.fill('#rcInf', texto); return guardarReu(); };
  log('cambia a Luis (Compras)', await cambiar(t.page, 'compras'));
  await irReu('proximas');
  await t.page.click('#reuContenido [data-accion="ver"][data-id="re-001"]');
  log('en «Ver reunión» Compras puede informar la comida, ve lo que dijo Bodega y no autoriza', await hasta(t.page, () => !!document.querySelector('#reCampos [data-accion="informar"][data-id="ne-003"]') && !!document.querySelector('#reCampos [data-accion="informar"][data-id="ne-004"]') && !document.querySelector('#reCampos [data-accion="autorizar"]') && /faltan 18/.test(document.getElementById('reCampos').textContent)));
  await t.page.click('#reCampos [data-accion="informar"][data-id="ne-003"]');
  await hasta(t.page, () => !!document.getElementById('rcInf'));
  await t.page.fill('#rcInf', 'Puedo comprar los 18 que faltan en Panadería La Ola.');
  await t.page.click('#rePrimario');
  log('informa desde «Ver reunión», le llega a la Jefe y vuelve a la misma reunión', await hasta(t.page, () => document.getElementById('reT').textContent === 'Comunidad Ejemplo Norte' && !document.querySelector('#reCampos [data-accion="informar"][data-id="ne-003"]') && /Panadería La Ola/.test(document.getElementById('reCampos').textContent)) && await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')); return d.necesidades['ne-003'].informes.length === 2 && d.necesidades['ne-003'].estado === 'pendiente' && Object.values(d.avisos).some(a => a.para === 'jefe' && /Panadería La Ola/.test(a.texto)); }));
  await t.page.screenshot({ path: path.join(CAPTURAS, '12-ver-reunion-acciones.png') });
  await t.page.keyboard.press('Escape');
  await irReu('hacer');
  log('Compras informa la comida de la reunión nueva', await informar(nec('refrigerios').id, 'No hay en bodega; se compran los 45.'));
  log('cambia a Sofía (Bodega)', await cambiar(t.page, 'asistente'));
  log('Bodega ahora ve Reuniones', await t.page.evaluate(() => !document.querySelector('.tab[data-vista="reuniones"]').hidden));
  await irReu('hacer');
  log('Bodega informa la comida, pero no tiene el botón de informar qué carros hay (eso es de Transporte)', await informar(nec('almuerzo').id, 'Hay 10 almuerzos congelados; faltan 35.') && await t.page.locator(`#reuContenido [data-accion="informar"][data-id="${nec('carros').id}"]`).count() === 0 && await (async () => { o = await oriente(); return o.ns.find(n => n.tipo === 'carros').informes.length === 0 && o.ns.find(n => n.tipo === 'almuerzo').informes[0].rol === 'asistente'; })());
  log('cambia a Marta (Transporte)', await cambiar(t.page, 'carros'));
  await irReu('hacer');
  log('Transporte informa qué carros hay', await informar(nec('carros').id, 'La ABC 123 está libre ese día y también la DEF 456; Carlos y Rafael pueden manejar.'));
  log('cambia a Carolina Castillo (Jefe)', await cambiar(t.page, 'jefe'));
  await irReu('hacer');
  log('la Jefe tiene que autorizar la comida y los carros, con lo que informaron a la vista', await hasta(t.page, ids => ids.every(i => document.querySelector(`#reuContenido [data-accion]:is([data-accion="autorizar"],[data-accion="carros"])[data-id="${i}"]`)) && /ABC 123/.test(document.getElementById('reuContenido').textContent), [nec('refrigerios').id, nec('almuerzo').id, nec('carros').id]));
  await tocarReu('autorizar', nec('refrigerios').id); await guardarReu();
  await tocarReu('autorizar', nec('almuerzo').id);
  log('la Jefe autoriza el refrigerio y el almuerzo (le avisa a Compras)', await guardarReu() && await (async () => { o = await oriente(); const d = await reu(); return ['refrigerios', 'almuerzo'].every(tp => o.ns.find(n => n.tipo === tp).estado === 'autorizado') && Object.values(d.avisos).some(a => a.para === 'compras' && /Autorizado/.test(a.titulo)); })());
  const viajeDe = c => o.ns.find(n => n.tipo === 'viaje' && n.conductor === c && !['cancelado', 'no-va'].includes(n.estado));
  await tocarReu('carros', nec('carros').id);
  log('para 2 camionetas salen solo los carros libres y al día ese día (incluidos ABC 123 y JKL 012, sin DEF 456 vencido ni PQR 678 en taller)', await hasta(t.page, () => { const ops = [...document.getElementById('rcVeh0').options].map(x => x.value); return !!document.getElementById('rcVeh1') && ops.includes('ve-abc123') && ops.includes('ve-jkl012') && !ops.includes('ve-def456') && !ops.includes('ve-pqr678'); }));
  await t.page.selectOption('#rcVeh0', 've-abc123'); await t.page.selectOption('#rcVeh1', 've-abc123'); await t.page.click('#rePrimario');
  log('el mismo carro dos veces no deja guardar', await hasta(t.page, () => !document.getElementById('reErr').hidden && /mismo carro/.test(document.getElementById('reErr').textContent)));
  await t.page.selectOption('#rcVeh1', 've-jkl012');
  log('al escoger el JKL 012 pone solo a su conductor (Rafael Ospino)', await hasta(t.page, () => document.getElementById('rcCond1').value === 'Rafael Ospino'));
  log('la Jefe autoriza los carros: un viaje por camioneta (Carlos en el ABC 123, Rafael en el JKL 012) y le llega el aviso', await guardarReu() && await (async () => { o = await oriente(); const d = await reu(); const c = o.ns.find(n => n.tipo === 'carros'), v = viajeDe('Oscar Farfán'), w = viajeDe('Rafael Ospino'); return c.estado === 'autorizado' && c.vehiculos.length === 2 && v && v.placa === 'ABC 123' && v.vehiculoId === 've-abc123' && v.carrosId === c.id && v.estado === 'pendiente' && w && w.placa === 'JKL 012' && Object.values(d.avisos).some(a => a.para === 'conductor' && /viaje/.test(a.titulo)); })());
  log('cambia a Carlos (Conductor)', await cambiar(t.page, 'conductor'));
  await irReu('hacer');
  const viajeCarlos = viajeDe('Oscar Farfán').id;
  await tocarReu('nopuedo', viajeCarlos); await t.page.fill('#rcMotivo', 'Tengo una cita médica');
  log('el Conductor no puede: los carros vuelven a la Jefe con el motivo', await guardarReu() && await (async () => { o = await oriente(); const c = o.ns.find(n => n.tipo === 'carros'); return c.estado === 'pendiente' && /cita/.test(c.motivo) && o.ns.find(n => n.id === viajeCarlos).estado === 'no-va'; })());
  log('cambia a Carolina Castillo otra vez', await cambiar(t.page, 'jefe'));
  await irReu('hacer');
  await tocarReu('carros', nec('carros').id); await t.page.selectOption('#rcCond0', 'Hernán Brito');
  log('la Jefe escoge otro conductor: Hernán en el ABC 123, y el viaje de Rafael (que ya estaba) sigue vigente, sin cancelarse ni rehacerse', await guardarReu() && await (async () => { o = await oriente(); const vs = o.ns.filter(n => n.tipo === 'viaje' && n.estado === 'pendiente'); return vs.length === 2 && vs.some(n => n.conductor === 'Hernán Brito' && n.placa === 'ABC 123') && vs.some(n => n.conductor === 'Rafael Ospino' && n.placa === 'JKL 012') && o.ns.filter(n => n.tipo === 'viaje' && n.estado === 'cancelado').length === 0; })());
  log('cambia a Pedro (Logística)', await cambiar(t.page, 'logistica'));
  await irReu('hacer');
  await tocarReu('logistica', nec('logistica').id);
  const nItems = await t.page.locator('#reCampos input[type="checkbox"]').count();
  await t.page.locator('#reCampos input[type="checkbox"]').first().check();
  log('Logística marca una cosa y la tarea sigue pendiente', await guardarReu() && await (async () => { o = await oriente(); const l = o.ns.find(n => n.tipo === 'logistica'); return l.estado === 'pendiente' && l.items.filter(x => x.ok).length === 1; })());
  await tocarReu('logistica', nec('logistica').id);
  for (let k = 0; k < nItems; k++) await t.page.locator('#reCampos input[type="checkbox"]').nth(k).check();
  log('Logística marca todo y la reunión queda alistada', await guardarReu() && await (async () => { o = await oriente(); return o.ns.find(n => n.tipo === 'logistica').estado === 'listo'; })());
  log('cambia a Laura (Profesional)', await cambiar(t.page, 'profesional'));
  await irReu('hacer');
  const suya = () => o.ns.find(n => n.tipo === 'asistencia' && n.responsableNombre === 'Margaret Pulido');
  log('el Profesional solo ve SUS tareas de asistencia (la de ayer y la nueva), no las de los demás', await hasta(t.page, () => document.querySelectorAll('#reuContenido [data-accion="voy"]').length === 2));
  await tocarReu('voy', suya().id);
  log('el Profesional confirma que va (solo cambia la suya)', await guardarReu() && await (async () => { o = await oriente(); return suya().estado === 'listo' && o.ns.filter(n => n.tipo === 'asistencia' && n.estado === 'pendiente').length === nProf; })());   // los demás profesionales y la coordinadora invitada
  log('cambia a Natalia (Administrativo)', await cambiar(t.page, 'administrativo'));
  await irReu('hacer');
  log('Administrativo tiene el acta de la reunión de ayer y no la de la reunión futura', await hasta(t.page, () => document.querySelectorAll('#reuContenido [data-accion="acta"]').length === 1 && /Occidente/.test(document.getElementById('reuContenido').textContent)));
  await tocarReu('acta', 'ne-024');
  await t.page.fill('#rcAsis', '23'); await t.page.fill('#rcFin', '13:00'); await t.page.fill('#rcObs', 'Se socializó el proyecto y se acordó otra visita.');
  await t.page.click('#rePrimario');
  log('la hora de cierre antes del inicio no deja guardar', await hasta(t.page, () => !document.getElementById('reErr').hidden && /cierre/.test(document.getElementById('reErr').textContent)));
  await t.page.fill('#rcFin', '16:30');
  await t.page.setInputFiles('#rcFoto', path.join(RAIZ, 'iconos', 'control-512.png'));
  await hasta(t.page, () => !document.getElementById('rcFotoVer').hidden);
  log('el acta se guarda con la foto y la reunión queda realizada', await guardarReu() && await (async () => { const d = await reu(); return d.necesidades['ne-024'].estado === 'listo' && d.necesidades['ne-024'].acta.asistentes === 23 && /^data:image\/jpeg/.test(d.necesidades['ne-024'].acta.foto) && d.reuniones['re-004'].estado === 'realizada'; })());
  log('cambia a Carolina Castillo (Jefe)', await cambiar(t.page, 'jefe'));
  await irReu('correos');
  await tocarReu('correo', 'reprograma');
  await hasta(t.page, () => !!document.getElementById('rcFecha') && document.getElementById('rcFecha').value !== '');
  log('al reprogramar, los carros y la comida vuelven a revisarse y el viaje se cancela', await guardarReu() && await (async () => { o = await oriente(); return o.r.estado === 'reprogramada' && o.ns.find(n => n.tipo === 'carros').estado === 'pendiente' && o.ns.filter(n => n.tipo === 'viaje').every(n => ['cancelado', 'no-va'].includes(n.estado)) && o.ns.find(n => n.tipo === 'refrigerios').estado === 'pendiente'; })());
  // Agente lento: a los 5 s aparece «No esperar» y se sigue con el respaldo.
  await t.ctx.route('https://agente-lento.prueba/', () => new Promise(() => {}));
  await t.page.evaluate(() => { window.AGENTE_DEMO = { url: 'https://agente-lento.prueba/' }; });
  await tocarReu('correo', 'cancela');
  log('si el agente tarda, cuenta los segundos y a los 5 s ofrece no esperar', await hasta(t.page, () => /Leyendo… [5-9] s/.test(document.getElementById('reCampos').textContent) && !document.getElementById('reSecundario').hidden, null, 9000));
  await t.page.click('#reSecundario');
  log('«No esperar» sigue con la respuesta de respaldo', await hasta(t.page, () => /no se esperó/.test(document.getElementById('reCampos').textContent) && !!document.getElementById('rcMotivo')));
  await t.page.keyboard.press('Escape');
  // Clave de Gemini mala: el agente lo dice («clave») y la app no pierde minutos reintentando: respaldo en seguida con el motivo real.
  let llamadasClave = 0;
  await t.ctx.route('https://agente-clave.prueba/', r => { llamadasClave++; return r.fulfill({ status: 502, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: false, error: 'clave', detalle: 'gemini-3.1-flash-lite: Gemini respondió 400: API key not valid. Please pass a valid API key.' }) }); });
  await t.page.evaluate(() => { window.AGENTE_DEMO = { url: 'https://agente-clave.prueba/' }; });
  await tocarReu('correo', 'cancela');
  log('si la clave de Gemini no sirve, no reintenta: usa el respaldo en seguida y dice el motivo real', await hasta(t.page, () => /Respuesta de respaldo: el agente respondió 502: .*API key not valid/.test(document.getElementById('reCampos').textContent), null, 8000) && llamadasClave === 1, String(llamadasClave));
  await t.page.keyboard.press('Escape');
  // El agente conectado: se finge el Worker para ver que manda el token y se usa su respuesta.
  let tokenRecibido = '';
  await t.ctx.route('https://agente.prueba/', async r => { tokenRecibido = r.request().headers().authorization || ''; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, reunion: { tipo: 'cancela', reunionId: '', comunidad: 'Comunidad Ejemplo Oriente', fecha: '', hora: '', lugar: '', asistentes: 0, refrigerios: false, almuerzo: false, carros: 0, logistica: [], faltan: [], motivo: 'Lo pidió la autoridad tradicional', resumen: 'Se cancela la reunión <b>ya</b>.' } }) }); });
  await t.page.evaluate(() => { window.AGENTE_DEMO = { url: 'https://agente.prueba/' }; });
  await tocarReu('correo', 'cancela');
  log('con el agente conectado se usa lo que leyó Gemini (y manda el token de la sesión)', await hasta(t.page, () => /Leído por Gemini/.test(document.getElementById('reCampos').textContent) && document.getElementById('rcMotivo').value === 'Lo pidió la autoridad tradicional') && /^Bearer token-falso-/.test(tokenRecibido), tokenRecibido);
  log('lo que dice el agente se muestra como texto (no ejecuta HTML)', await t.page.evaluate(() => document.querySelector('.agente-res').textContent.includes('<b>ya</b>')));
  log('al cancelar, la reunión y todas sus tareas quedan canceladas', await guardarReu() && await (async () => { o = await oriente(); return o.r.estado === 'cancelada' && o.ns.every(n => ['cancelado', 'no-va'].includes(n.estado)); })());
  await t.page.evaluate(() => { window.AGENTE_DEMO = { url: '' }; });
  // Bandeja: un correo que llegó de verdad al Gmail de prueba (lo sube el Apps Script de buzon/).
  await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')); d.buzon = { gm18c3: { asunto: 'Reunión con la Comunidad Ejemplo Este', texto: 'Buenos días. Les confirmo la reunión con la Comunidad Ejemplo Este el próximo martes a las 9:00 a. m. Somos 50 personas; necesitamos refrigerios y 2 camionetas.', fecha: new Date().toISOString() } }; localStorage.setItem('__fb_datos', JSON.stringify(d)); });
  await t.page.reload(); await datosListos(t.page);
  await t.page.evaluate(() => { window.AGENTE_DEMO = { url: '' }; });
  await irReu('correos');
  log('la bandeja muestra el correo que llegó al Gmail de prueba', await hasta(t.page, () => /Bandeja del Gmail de prueba \(1\)/.test(document.getElementById('reuContenido').textContent) && /Comunidad Ejemplo Este/.test(document.getElementById('reuContenido').textContent) && !!document.querySelector('#reuContenido [data-accion="buzon"][data-id="gm18c3"]')), await texto(t.page, '#reuContenido'));
  await tocarReu('buzon', 'gm18c3');
  log('sin agente, un correo de la bandeja no se inventa: dice que no pudo y deja intentar otra vez', await hasta(t.page, () => /no pudo leer/.test(document.getElementById('reT').textContent) && !document.getElementById('reSecundario').hidden && /Intentar otra vez/.test(document.getElementById('reSecundario').textContent)));
  const fechaEste = new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10);
  let llamadasAgente2 = 0;
  await t.ctx.route('https://agente2.prueba/', r => (++llamadasAgente2 === 1 ? r.fulfill({ status: 502, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: false, error: 'gemini', detalle: 'Gemini respondió 503' }) }) : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, reunion: { tipo: 'nueva', reunionId: '', comunidad: 'Comunidad Ejemplo Este', fecha: fechaEste, hora: '09:00', lugar: '', asistentes: 50, refrigerios: true, almuerzo: false, carros: 2, logistica: [], faltan: ['lugar'], motivo: '', resumen: 'Reunión nueva con 50 personas, refrigerios y 2 camionetas.' } }) })));
  await t.page.evaluate(() => { window.AGENTE_DEMO = { url: 'https://agente2.prueba/' }; });
  await t.page.click('#reSecundario');
  log('si Gemini está saturado (503), espera y vuelve a intentar solo, diciendo en qué va', await hasta(t.page, () => /Gemini no respondió \(intento 1\): el agente respondió 502: Gemini respondió 503\. Vuelvo a intentar en \d+ s/.test(document.getElementById('reCampos').textContent), null, 8000));
  log('con el agente, el correo arma la reunión: 50 personas, refrigerio y 2 camionetas (al segundo intento)', llamadasAgente2 >= 1 && await hasta(t.page, () => !!document.getElementById('rcCom') && document.getElementById('rcCom').value === 'Comunidad Ejemplo Este' && document.getElementById('rcAsis').value === '50' && document.getElementById('rcCarros').value === '2' && document.getElementById('rcRef').checked, null, 15000) && llamadasAgente2 === 2);
  log('la Jefe la crea, se reparten las tareas y el correo queda «Repartido»', await guardarReu() && await (async () => { const d = await reu(); const r = Object.values(d.reuniones).find(x => x.comunidad === 'Comunidad Ejemplo Este'); return !!r && r.correos.includes('gm-gm18c3') && Object.values(d.necesidades).filter(n => n.comunidad === 'Comunidad Ejemplo Este').length === 4 + nProf; })() && await hasta(t.page, () => /Repartido/.test(document.getElementById('reuContenido').textContent) && !document.querySelector('#reuContenido [data-accion="buzon"]')));
  await t.page.screenshot({ path: path.join(CAPTURAS, '09b-bandeja.png'), fullPage: true });
  await t.page.click('#reuContenido [data-accion="borrarbuzon"][data-id="gm18c3"]'); await t.page.click('#cfSi');
  log('la Jefe puede borrar el correo de la bandeja', await hasta(t.page, () => !(JSON.parse(localStorage.getItem('__fb_datos')).buzon || {}).gm18c3 && /Bandeja del Gmail de prueba \(0\)/.test(document.getElementById('reuContenido').textContent)));
  await t.page.evaluate(() => { window.AGENTE_DEMO = { url: '' }; });
  await irReu('pasadas');
  await t.page.click('#reuContenido [data-accion="ver"][data-id="re-004"]');
  log('el detalle de la reunión muestra las tareas, el acta con su foto y cómo va', await hasta(t.page, () => /Acta/.test(document.getElementById('reCampos').textContent) && !!document.querySelector('#reCampos img.factura') && document.querySelectorAll('#reCampos .necesidades-l li').length >= 5));
  await t.page.screenshot({ path: path.join(CAPTURAS, '10-reunion-detalle.png') });
  await t.page.keyboard.press('Escape');
  log('cambia a Ricardo (Gerente)', await cambiar(t.page, 'gerente'));
  await irReu();
  log('el Gerente ve solo Resumen en Reuniones, sin Correos, listas ni botones', await hasta(t.page, () => [...document.querySelectorAll('#reuSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'resumen' && /Resumen del mes/i.test(document.getElementById('reuContenido').textContent) && !/Tareas pendientes por persona/.test(document.getElementById('reuContenido').textContent) && !document.querySelector('#reuContenido [data-accion="correo"], #reuContenido [data-accion="autorizar"]')));
  await t.page.screenshot({ path: path.join(CAPTURAS, '11-reuniones-gerente.png'), fullPage: true });
  log('cambia a Andrea Rincón (Administrador) y ve Resumen, Correos, Próximas y Realizadas sin botones operativos', await cambiar(t.page, 'admin') && await hasta(t.page, () => [...document.querySelectorAll('#reuSecciones [data-sec]')].map(b => b.dataset.sec).join(',') === 'resumen,correos,proximas,pasadas' && !document.querySelector('#reuContenido [data-accion="correo"], #reuContenido [data-accion="autorizar"]')));
  log('vuelve a Carolina Castillo (Jefe)', await cambiar(t.page, 'jefe'));

  console.log('6a. Bases de datos en Excel de Equipos, Carros, Reuniones y Compras');
  await cambiar(t.page, 'jefe');
  const xlsxHoja = (hoja, filas, ruta) => t.page.evaluate(async ([h, f]) => { const X = await window.Inventario.cargarXlsx(), l = X.utils.book_new(); X.utils.book_append_sheet(l, X.utils.json_to_sheet(f), h); return X.write(l, { type: 'base64', bookType: 'xlsx' }); }, [hoja, filas]).then(b => fs.writeFileSync(ruta, Buffer.from(b, 'base64')));
  const dBD = () => t.page.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')));
  const texto6 = sel => texto(t.page, sel);
  const bajarBD = async (cont, nombreRe, rutaSalida) => { const [d] = await Promise.all([t.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), t.page.click(`${cont} [data-xbd="bajar"]`)]); if (d) await d.saveAs(rutaSalida); return d; };
  const subirBD = async (cont, clave, ruta) => { await t.page.setInputFiles(`${cont} input[data-xbd-archivo="${clave}"]`, ruta); };
  const guardarBD = async cont => { await t.page.click(`${cont} [data-xbd="guardar"]`); };

  // ---------- Equipos ----------
  await tocar(t.page, '.tab[data-vista="equipos"]'); await tocar(t.page, '#eqSecciones [data-sec="equipos"]');
  log('Equipos: la Jefe baja la base de datos pero NO sube Excel', await hasta(t.page, () => !!document.querySelector('#eqContenido [data-xbd="bajar"]') && !document.querySelector('#eqContenido input[data-xbd-archivo="equipos"]')));
  const rutaBdEq = path.join(CAPTURAS, 'bd-equipos.xlsx'), dEq = await bajarBD('#eqContenido', /Equipos/, rutaBdEq);
  log('se baja «Base de datos Equipos …xlsx»', !!dEq && /^Base de datos Equipos .*\.xlsx$/.test(dEq.suggestedFilename()), dEq && dEq.suggestedFilename());
  if (dEq) {
    const hs = await excelInfo(rutaBdEq), e = hs.find(h => h.nombre === 'Equipos');
    log('trae las hojas Instrucciones, Equipos, Resumen y una de listas oculta, con formato y las columnas esperadas', ['Instrucciones', 'Equipos', 'Resumen', 'Listas'].every(n => hs.some(h => h.nombre === n)) && hs.find(h => h.nombre === 'Listas').oculta && bienFormado(e) && e.titulos.join() === 'ID,Acción,Serial,Sede,Tipo,Marca,Modelo,Estado,Asignado a,Proyecto,Último mantenimiento,Último backup,Fecha de compra,Garantía hasta,Proveedor,Costo,Observaciones,¿Lista?', JSON.stringify(e.titulos));
    log('trae los 21 equipos con su código, una fila de ejemplo y filas vacías', e.filas.filter(f => /^eq-\d+$/.test(f[0])).length === 21 && e.filas.filter(f => /^Ejemplo/.test(f[1])).length === 1 && e.filas.filter(f => f.slice(0, 12).every(x => x === '')).length >= 15);
  }
  log('cambia a Fabián Barbosa (Encargado de equipos) para subir Excel de Equipos', await cambiar(t.page, 'equipos'));
  await tocar(t.page, '.tab[data-vista="equipos"]'); await tocar(t.page, '#eqSecciones [data-sec="equipos"]');
  log('Equipos trae «Descargar base de datos» y «Subir Excel» para el Encargado', await hasta(t.page, () => !!document.querySelector('#eqContenido [data-xbd="bajar"]') && !!document.querySelector('#eqContenido input[data-xbd-archivo="equipos"]')));
  const rutaEq = path.join(CAPTURAS, 'bd-equipos-cambiada.xlsx');
  await xlsxHoja('Equipos', [
    { Serial: 'demo-0099', Tipo: 'Portátil', Marca: 'Lenovo', Modelo: 'ThinkPad E14', Observaciones: 'Nuevo desde el Excel' },
    { ID: 'eq-004', 'Último backup': '2026-11-20', Observaciones: 'Se copiaron las fotos' },
    { ID: 'eq-002', Acción: 'Eliminar' },
    { Serial: 'DEMO-0001', Tipo: 'Portátil', Marca: 'X' },
    { Serial: 'DEMO-0098', Tipo: 'Nave espacial', Marca: 'X' },
    { ID: 'eq-006', Marca: 'Otra marca' },
    { Serial: 'ab', Tipo: 'Portátil', Marca: 'Y' }
  ], rutaEq);
  await subirBD('#eqContenido', 'equipos', rutaEq);
  log('al subir muestra: 1 para agregar, 1 para cambiar y 5 con problema', await hasta(t.page, () => { const x = document.getElementById('eqContenido').textContent; return /1 para agregar · 1 para cambiar/.test(x) && /5 con problema/.test(x); }), (await texto6('#eqContenido')).slice(0, 500));
  log('marca que Eliminar no se permite desde el Excel (nadie lo hace en la app), el serial repetido, el tipo que no está, el dato fijo y el serial mal escrito', await t.page.evaluate(() => { const x = document.getElementById('eqContenido').textContent; return /No tienes permiso para eliminar aquí/.test(x) && /ya hay uno con «DEMO-0001»/.test(x) && /Tipo: «Nave espacial» no está en la lista/.test(x) && /Marca: el Excel no cambia este dato/.test(x) && /Serial: usa letras, números y guiones/.test(x); }));
  const antesEq = await dBD();
  log('mientras se ve la vista previa no se guarda nada', Object.keys(antesEq.equipos).length === 23);
  await guardarBD('#eqContenido');
  log('guarda 1 agregado y 1 cambiado', await hasta(t.page, () => /1 agregado, 1 cambiado/.test(document.body.textContent) && !document.querySelector('#eqContenido [data-xbd="guardar"]')));
  const dEq1 = await dBD(), nuevoEq = Object.entries(dEq1.equipos).find(([, e]) => e.serial === 'DEMO-0099');
  log('el equipo nuevo queda en bodega, con el serial en mayúsculas y su línea de historial', !!nuevoEq && nuevoEq[1].estado === 'bodega' && nuevoEq[1].marca === 'Lenovo' && nuevoEq[1].obs === 'Nuevo desde el Excel' && nuevoEq[1].historial.length === 1 && nuevoEq[1].pendientes.mtto === false);
  log('el equipo que cambió guarda la fecha y la observación, suma una línea al historial y no cambia lo demás', dEq1.equipos['eq-004'].ultimoBackup === '2026-11-20' && dEq1.equipos['eq-004'].obs === 'Se copiaron las fotos' && dEq1.equipos['eq-004'].historial.length === antesEq.equipos['eq-004'].historial.length + 1 && dEq1.equipos['eq-004'].estado === antesEq.equipos['eq-004'].estado && dEq1.equipos['eq-004'].asignadoA === antesEq.equipos['eq-004'].asignadoA && !!dEq1.equipos['eq-002']);
  await esp(900);
  await subirBD('#eqContenido', 'equipos', rutaEq);
  log('subir el mismo Excel otra vez no repite nada (ni el equipo nuevo)', await hasta(t.page, () => /nada para guardar/.test(document.getElementById('eqContenido').textContent) && !!document.querySelector('#eqContenido [data-xbd="guardar"][disabled]')), (await texto6('#eqContenido')).slice(0, 400));
  await t.page.click('#eqContenido [data-xbd="descartar"]');
  const rutaEq2 = path.join(CAPTURAS, 'bd-equipos-eliminar.xlsx');
  await xlsxHoja('Equipos', [{ ID: nuevoEq[0], Acción: 'Eliminar', Serial: 'DEMO-0099' }], rutaEq2);
  await esp(900);
  await subirBD('#eqContenido', 'equipos', rutaEq2);
  log('el Excel no deja eliminar equipos desde la app (se limpia DEMO-0099 como Jefe de prueba)', await hasta(t.page, () => /No tienes permiso para eliminar aquí/.test(document.getElementById('eqContenido').textContent)));
  await t.page.click('#eqContenido [data-xbd="descartar"]').catch(() => {});
  await cambiar(t.page, 'jefe');
  await t.page.evaluate(id => window.nube.borrar('equipos', id), nuevoEq[0]);
  log('los 23 equipos de siempre siguen', await hasta(t.page, () => Object.keys(JSON.parse(localStorage.getItem('__fb_datos')).equipos).length === 23 && !Object.values(JSON.parse(localStorage.getItem('__fb_datos')).equipos).some(e => e.serial === 'DEMO-0099')));
  await t.page.screenshot({ path: path.join(CAPTURAS, '13-excel-equipos-bd.png'), fullPage: true });

  // ---------- Carros (Transporte) ----------
  log('cambia a Wilson Muñoz (Transporte) para Excel de Carros', await cambiar(t.page, 'carros'));
  await tocar(t.page, '.tab[data-vista="vehiculos"]'); await tocar(t.page, '#vehSecciones [data-sec="carros"]');
  log('Carros trae «Descargar base de datos» y «Subir Excel» (Transporte)', await hasta(t.page, () => !!document.querySelector('#vehContenido [data-xbd="bajar"]') && !!document.querySelector('#vehContenido input[data-xbd-archivo="vehiculos"]')));
  const rutaBdVe = path.join(CAPTURAS, 'bd-carros.xlsx'), dVe = await bajarBD('#vehContenido', /Carros/, rutaBdVe);
  log('se baja «Base de datos Carros …xlsx» con los 7 carros, su formato, fechas y columna ¿Lista?', !!dVe && /^Base de datos Carros .*\.xlsx$/.test(dVe.suggestedFilename()) && await (async () => { const hs = await excelInfo(rutaBdVe), e = hs.find(h => h.nombre === 'Carros'); return !!e && bienFormado(e) && e.titulos.join() === 'ID,Acción,Placa,Sede,Marca,Modelo,Año,Color,Kilometraje,SOAT vence,Técnico-mecánica vence,Conductor,Estado,¿Lista?' && e.filas.filter(f => /^ve-/.test(f[0])).length === 7; })());
  const rutaVe = path.join(CAPTURAS, 'bd-carros-cambiada.xlsx');
  await xlsxHoja('Carros', [
    { Placa: 'xyz 789', Marca: 'Toyota', Modelo: 'Hilux', Año: 2024, Color: 'Blanco', Kilometraje: 0, 'SOAT vence': '2027-06-30', 'Técnico-mecánica vence': 46568 },
    { ID: 've-jkl012', Kilometraje: 21500, Color: 'Plata brillante' },
    { ID: 've-def456', Kilometraje: 100 },
    { ID: 've-abc123', Acción: 'Eliminar' },
    { ID: 've-ghi789', Acción: 'Eliminar' },
    { Placa: 'ABC 123', Marca: 'X', Modelo: 'Y', Año: 2020, Kilometraje: 1, 'SOAT vence': '2027-01-01', 'Técnico-mecánica vence': '2027-01-01' },
    { Placa: 'QWE 456', Marca: 'X', Modelo: 'Y', Año: 1800, Kilometraje: 1, 'SOAT vence': 'mañana', 'Técnico-mecánica vence': '2027-01-01' }
  ], rutaVe);
  await t.page.evaluate(() => window.nube.lote([['mezclar', 'vehiculos', 've-abc123', { estado: 'en-uso' }]]));   // un carro en uso (el Excel de Transporte solo agrega: no lo toca ni lo elimina)
  const antesVe = await dBD();
  await hasta(t.page, () => JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-abc123'].estado === 'en-uso' && /En uso\s*1/.test(document.getElementById('vehContenido').textContent));
  await esp(250);
  await subirBD('#vehContenido', 'vehiculos', rutaVe);
  log('al subir muestra: 1 para agregar, 2 con problema y 4 que ya estaban en la app (el Excel de Transporte solo agrega: no cambia ni elimina carros)', await hasta(t.page, () => { const x = document.getElementById('vehContenido').textContent; return /1 para agregar · 2 con problema/.test(x) && /4 ya estaban en la app/.test(x); }), (await texto6('#vehContenido')).slice(0, 500));
  log('marca la placa repetida y el año y la fecha mal; los carros que ya estaban no se tocan', await t.page.evaluate(() => { const x = document.getElementById('vehContenido').textContent; return /Placa: ya hay uno con «ABC 123»/.test(x) && /Año: debe ser 1990 o más/.test(x) && /SOAT vence: «?.*no es una fecha/.test(x); }));
  await guardarBD('#vehContenido');
  log('guarda el carro nuevo', await hasta(t.page, () => /1 agregado/.test(document.body.textContent) && !/1 cambiado/.test(document.body.textContent)));
  const dVe1 = await dBD(), nuevoVe = dVe1.vehiculos['ve-xyz789'];
  log('el carro nuevo queda «disponible», con la placa en mayúsculas y las fechas (también la que venía como fecha de Excel)', !!nuevoVe && nuevoVe.placa === 'XYZ 789' && nuevoVe.estado === 'disponible' && nuevoVe.soat === '2027-06-30' && nuevoVe.tecno === '2027-06-30' && nuevoVe.anio === 2024 && nuevoVe.historial.length === 1);
  log('los carros que ya estaban no cambian (kilometraje, color y las 15 líneas de historial iguales) y ninguno se eliminó', JSON.stringify(dVe1.vehiculos['ve-jkl012']) === JSON.stringify(antesVe.vehiculos['ve-jkl012']) && dVe1.vehiculos['ve-jkl012'].km !== 21500 && dVe1.vehiculos['ve-jkl012'].historial.length === 15 && dVe1.vehiculos['ve-def456'].km === 62800 && !!dVe1.vehiculos['ve-abc123'] && !!dVe1.vehiculos['ve-ghi789']);
  // El carro de prueba se limpia como Jefe de prueba (desde la app nadie elimina carros)
  await cambiar(t.page, 'jefe');
  await t.page.evaluate(() => window.nube.borrar('vehiculos', 've-xyz789'));
  log('el carro nuevo se limpió y quedan los 7 de siempre', await hasta(t.page, () => !JSON.parse(localStorage.getItem('__fb_datos')).vehiculos['ve-xyz789'] && Object.keys(JSON.parse(localStorage.getItem('__fb_datos')).vehiculos).length === 7));

  // ---------- Reuniones ----------
  await cambiar(t.page, 'jefe');
  await tocar(t.page, '.tab[data-vista="reuniones"]'); await tocar(t.page, '#reuSecciones [data-sec="proximas"]');
  log('Reuniones: la Jefe baja la base de datos pero NO sube Excel (las reuniones las agenda el agente, no la Jefe)', await hasta(t.page, () => !!document.querySelector('#reuContenido [data-xbd="bajar"]') && !document.querySelector('#reuContenido input[data-xbd-archivo="reuniones"]')));
  const rutaBdRe = path.join(CAPTURAS, 'bd-reuniones.xlsx'), dRe = await bajarBD('#reuContenido', /Reuniones/, rutaBdRe);
  log('se baja «Base de datos Reuniones …xlsx» con las reuniones que ya están y lo que trae cada una', !!dRe && /^Base de datos Reuniones .*\.xlsx$/.test(dRe.suggestedFilename()) && await (async () => { const hs = await excelInfo(rutaBdRe), e = hs.find(h => h.nombre === 'Reuniones'); return !!e && bienFormado(e) && e.titulos.join() === 'ID,Acción,Comunidad,Fecha,Hora,Lugar,Personas esperadas,Camionetas,Refrigerio,Almuerzo,Estado,¿Lista?' && e.filas.filter(f => /^re-/.test(f[0])).length >= 4; })());
  // Subir Excel de Reuniones ya no lo hace nadie en la app (antes la Jefe): se comprueba que no hay botón de subir.

  // ---------- Compras (Compras y Gerente general) ----------
  log('cambia a Fredy Torres (Compras) para Excel de Compras', await cambiar(t.page, 'compras'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="compras"]');
  log('Compras trae «Descargar base de datos» y «Subir Excel»', await hasta(t.page, () => !!document.querySelector('#invContenido [data-xbd="bajar"]') && !!document.querySelector('#invContenido input[data-xbd-archivo="compras"]')));
  const rutaBdCo = path.join(CAPTURAS, 'bd-compras.xlsx'), dCo = await bajarBD('#invContenido', /Compras/, rutaBdCo);
  log('se baja «Base de datos Compras …xlsx» con las compras que ya están (en gris) y las listas de unidad, categoría y proyecto', !!dCo && /^Base de datos Compras .*\.xlsx$/.test(dCo.suggestedFilename()) && await (async () => { const hs = await excelInfo(rutaBdCo), e = hs.find(h => h.nombre === 'Compras'); return !!e && bienFormado(e) && e.filas.filter(f => /^co-/.test(f[0])).length === 25 && e.titulos.slice(0, 9).join() === 'ID,Acción,Qué,Cantidad,Unidad,Categoría,Valor total,Para qué,Proyecto'; })());
  const rutaCo = path.join(CAPTURAS, 'bd-compras-nuevas.xlsx');
  await xlsxHoja('Compras', [
    { Qué: 'Resmas de papel oficio', Cantidad: 5, Unidad: 'resmas', Categoría: 'Papelería', 'Valor total': '$140.000', 'Para qué': 'Para imprimir las listas', Proyecto: 'Oficina', 'Proveedor sugerido': 'Papelería Central' },
    { Qué: 'Cable de red de 10 m', Cantidad: 3, Unidad: 'unidades', Categoría: 'Cómputo', 'Valor total': 45000, 'Para qué': 'Para la oficina nueva' },
    { Qué: 'Algo sin valor', Cantidad: 1, Unidad: 'unidades', Categoría: 'Otro', 'Valor total': 0, 'Para qué': 'X' },
    { Qué: 'Unidad rara', Cantidad: 1, Unidad: 'galaxias', Categoría: 'Otro', 'Valor total': 1000, 'Para qué': 'X' },
    { Qué: 'Sin para qué', Cantidad: 1, Unidad: 'unidades', Categoría: 'Otro', 'Valor total': 1000 },
    { ID: 'co-001', Qué: 'Cambiar una que ya está', Cantidad: 99 }
  ], rutaCo);
  const co0 = await dBD(), nCo0 = Object.keys(co0.compras).length;
  await subirBD('#invContenido', 'compras', rutaCo);
  log('al subir muestra: 2 para agregar, 3 con problema y 1 que ya estaba (no se toca)', await hasta(t.page, () => { const x = document.getElementById('invContenido').textContent; return /2 para agregar/.test(x) && /3 con problema/.test(x) && /1 ya estaba en la app \(no se tocan; para cambiarlos usa la app\)/.test(x) && /Valor total: debe ser 1 o más/.test(x) && /«galaxias» no está en la lista/.test(x) && /Falta Para qué/.test(x); }), (await texto6('#invContenido')).slice(0, 600));
  await guardarBD('#invContenido');
  log('guarda las 2 compras', await hasta(t.page, () => /2 agregados/.test(document.body.textContent)));
  const co1 = await dBD(), nuevasCo = Object.values(co1.compras).filter(c => /desde el Excel/.test((c.historial[0] || {}).texto || ''));
  log('las compras nuevas quedan «pedido» (las autoriza la Coordinadora), con su rol, correo, hora, una línea y el valor en pesos', nuevasCo.length === 2 && nuevasCo.every(c => c.estado === 'pedido' && c.pideRol === 'compras' && !!c.pideUid && !!c.pideCorreo && !!c.creadoEn && c.lineas.length === 1 && c.autoriza === '') && nuevasCo.find(c => /oficio/.test(c.que)).valorAprox === 140000 && nuevasCo.find(c => /oficio/.test(c.que)).proyecto === 'Oficina' && nuevasCo.find(c => /Cable/.test(c.que)).proyectoId === '' && Object.keys(co1.compras).length === nCo0 + 2);
  log('la Coordinadora de compras recibe un solo aviso por las 2 compras', Object.values(co1.avisos).filter(a => a.para === 'coordcompras' && /2 compras desde un Excel/.test(a.texto)).length === 1);
  await cambiar(t.page, 'gerente');
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="resumen"]');
  await t.page.click('#btnPedirCompra'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.fill('#acQue', 'Cafetera industrial'); await t.page.fill('#acCant', '1'); await t.page.fill('#acValor', '900000'); await t.page.fill('#acPara', 'Para la sala de juntas');
  await t.page.click('#acPrimario');
  log('lo que pide el Gerente general nace «autorizado» y avisa a Compras', await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')), c = Object.values(d.compras).find(x => x.que === 'Cafetera industrial'); return !!c && c.estado === 'autorizado' && c.autoriza === 'Oscar Muñoz' && c.autorizaCorreo === 'gerente.oscar.munoz@example.com' && c.historial.length === 2 && Object.values(d.avisos).some(a => a.para === 'compras' && /Cafetera industrial/.test(a.texto)); }));
  await cambiar(t.page, 'conductor');
  await tocar(t.page, '.tab[data-vista="inventario"]'); await esp(300);
  log('quien solo pide material no tiene la parte «Compras» (ni su subida de Excel) ni los botones de Bodega', await hasta(t.page, () => ![...document.querySelectorAll('#invSecciones [data-sec]')].some(x => x.dataset.sec === 'compras') && !document.querySelector('#invContenido [data-xbd]') && !document.querySelector('#invContenido [data-accion="bdexcel"]')));
  await cambiar(t.page, 'consulta');
  await tocar(t.page, '.tab[data-vista="vehiculos"]'); await tocar(t.page, '#vehSecciones [data-sec="carros"]');
  log('quien solo consulta no ve ninguna subida de Excel (ni en Carros)', await hasta(t.page, () => !document.querySelector('#vehContenido [data-xbd]')));
  await cambiar(t.page, 'jefe');

  console.log('6b. Equipos: baja, verificación y compra y garantía (Fase 11)');
  const hoy11 = await t.page.evaluate(() => window.App.hoyISO());
  const cerrarEq = async () => { await esp(700); if (!(await t.page.evaluate(() => document.getElementById('shEq').hidden))) await t.page.keyboard.press('Escape'); return hasta(t.page, () => document.getElementById('shEq').hidden); };
  const txtEq = () => texto(t.page, '#eqContenido');
  await tocar(t.page, '.tab[data-vista="equipos"]'); await tocar(t.page, '#eqSecciones [data-sec="equipos"]'); await t.page.waitForSelector('#qEq'); await t.page.fill('#qEq', '');
  log('Equipos: los 21 en uso o en bodega salen en la lista y los 2 de baja quedan aparte, en «De baja (2)» (no cuentan en «21 de 21 equipos»)', await hasta(t.page, () => { const x = document.getElementById('eqContenido').textContent; return document.querySelectorAll('#eqContenido .card.eq-card').length === 21 && /21 de 21 equipos/.test(x) && /De baja \(2\)/.test(x) && !!document.querySelector('#eqContenido [data-accion="verbaja"]'); }), await txtEq());
  await t.page.click('#eqContenido [data-accion="verbaja"]');
  log('«Ver los de baja» muestra la tarjeta del DEMO-0013 con su estado «De baja» y el motivo', await hasta(t.page, () => { const c = document.querySelector('#eqContenido .card[data-id="eq-013"]'); return !!c && /De baja/.test(c.textContent) && /Obsoleto/.test(c.textContent) && !/Mantenimiento/.test(c.textContent); }));
  await t.page.click('#eqContenido .card[data-id="eq-013"]'); await abiertaEq();
  log('la hoja de vida del equipo de baja dice desde cuándo, por qué, quién la pidió y quién la aprobó, trae su historial y no tiene botones para cambiarlo', await hasta(t.page, () => { const x = document.getElementById('eqCampos').textContent; return /De baja desde/.test(x) && /Obsoleto/.test(x) && /Fabián Barbosa/.test(x) && /Carolina Castillo/.test(x) && /Baja pedida/.test(x) && !document.querySelector('#eqCampos [data-accion="entregar"], #eqCampos [data-accion="pedirbaja"], #eqCampos [data-accion="datoscompra"], #eqCampos [data-accion="programar"], #eqCampos [data-accion="aprobarbaja"]'); }), await texto(t.page, '#eqCampos'));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shEq').hidden);
  await tocar(t.page, '#eqSecciones [data-sec="hacer"]');
  log('a la Jefe le toca «Bajas por aprobar (1)»: el DEMO-0012, con «Aprobar la baja» y «No aprobar»', await hasta(t.page, () => { const s = [...document.querySelectorAll('#eqContenido .section-label')].find(x => /Bajas por aprobar \(1\)/.test(x.textContent)); if (!s) return false; const c = s.nextElementSibling; return /DEMO-0012/.test(c.textContent) && /Dañado sin arreglo/.test(c.textContent) && !!c.querySelector('[data-accion="aprobarbaja"]') && !!c.querySelector('[data-accion="noaprobarbaja"]'); }), await txtEq());
  await t.page.screenshot({ path: path.join(CAPTURAS, '25-baja-por-aprobar.png'), fullPage: true });
  await tocar(t.page, '#eqSecciones [data-sec="resumen"]');
  log('Resumen: el equipo de baja queda fuera de la cifra, y salen «Sin verificar > 6 meses (6)» y «Garantías que vencen en 30 días (4)»', await hasta(t.page, () => { const x = document.getElementById('eqContenido').textContent; return /Equipos[\s\S]{0,12}21[\s\S]{0,80}2 de baja \(fuera de la cifra\)/.test(x) && /Sin verificar > 6 meses \(6\)/.test(x) && /Garantías que vencen en 30 días \(4\)/.test(x) && /vence en 18 días/.test(x) && /vence en 25 días/.test(x) && /vence en 10 días/.test(x) && /vence en 5 días/.test(x); }), await txtEq());
  await t.page.screenshot({ path: path.join(CAPTURAS, '26-resumen-equipos-ciclo.png'), fullPage: true });

  log('cambia a Daniel (Encargado de equipos)', await cambiar(t.page, 'equipos'));
  await tocar(t.page, '.tab[data-vista="equipos"]'); await tocar(t.page, '#eqSecciones [data-sec="equipos"]'); await t.page.waitForSelector('#qEq');
  await t.page.click('#eqContenido .card[data-id="eq-001"]'); await abiertaEq();
  log('el Encargado ve el DEMO-0001 (asignado): no puede pedir su baja y la hoja le explica que primero hay que recibirlo; trae «Compra y garantía» y la garantía por vencer', await hasta(t.page, () => { const x = document.getElementById('eqCampos').textContent; return !document.querySelector('#eqCampos [data-accion="pedirbaja"]') && /primero hay que recibirlo/.test(x) && !!document.querySelector('#eqCampos [data-accion="datoscompra"]') && /Garantía vence en 18 días/.test(x) && /Tecnoventas Ejemplo/.test(x); }), await texto(t.page, '#eqCampos'));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shEq').hidden);
  await t.page.click('#eqContenido .card[data-id="eq-009"]'); await abiertaEq();
  await t.page.click('#eqCampos [data-accion="pedirbaja"]'); await hasta(t.page, () => !!document.getElementById('ebNota'));
  await t.page.click('#eqPrimario');
  log('pedir la baja sin contar qué pasó no deja guardar', await errEq(/Cuenta qué pasó/));
  await t.page.selectOption('#ebMotivo', 'perdido'); await t.page.fill('#ebNota', 'No apareció en el conteo de la bodega');
  log('con motivo y nota, la baja queda pedida: el equipo sigue en bodega, con su línea de historial y el aviso para la Jefe', await guardarEq() && await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')), e = d.equipos['eq-009'], b = e.bajaPedida; const ult = e.historial[e.historial.length - 1]; return e.estado === 'bodega' && !!b && b.motivo === 'perdido' && b.porRol === 'equipos' && /No apareció/.test(b.nota) && ult.tipo === 'baja-pedida' && Object.values(d.avisos).some(a => a.para === 'jefe' && a.titulo === 'Piden la baja de un equipo' && /DEMO-0009/.test(a.texto)); }));
  await cerrarEq();
  await t.page.click('#btnEntregar'); await abiertaEq(); await esp(100);
  log('un equipo con la baja pedida ya no se ofrece para entregar', await hasta(t.page, () => !document.getElementById('ehEq_eq-009') && !!document.getElementById('ehEq_eq-007')));
  await t.page.click('#eqCerrar'); await hasta(t.page, () => document.getElementById('shEq').hidden);
  await tocar(t.page, '#eqSecciones [data-sec="hacer"]');
  log('el Encargado ve «Bajas que pediste (esperan a la Jefe) (2)» y no tiene los botones de aprobar', await hasta(t.page, () => { const s = [...document.querySelectorAll('#eqContenido .section-label')].find(x => /Bajas que pediste \(esperan a la Jefe\) \(2\)/.test(x.textContent)); return !!s && /Esperando a la Jefe/.test(s.nextElementSibling.textContent) && !document.querySelector('#eqContenido [data-accion="aprobarbaja"]'); }), await txtEq());
  await tocar(t.page, '#eqSecciones [data-sec="equipos"]'); await t.page.click('#eqContenido .card[data-id="eq-008"]'); await abiertaEq();
  await t.page.click('#eqCampos [data-accion="datoscompra"]'); await hasta(t.page, () => !!document.getElementById('ehFCompra'));
  await t.page.fill('#ehFCompra', '2026-01-10'); await t.page.fill('#ehGarantia', '2025-01-01'); await t.page.click('#eqPrimario');
  log('una garantía que termina antes de la compra no deja guardar', await errEq(/no puede terminar antes de la compra/));
  await t.page.fill('#ehGarantia', '2028-01-10'); await t.page.fill('#ehProveedor', 'Tecnoventas Ejemplo S. A. S.'); await t.page.fill('#ehCosto', '1.250.000');
  log('con datos buenos, la compra y la garantía se guardan (costo como número) y dejan su línea en el historial', await guardarEq() && await hasta(t.page, () => { const e = JSON.parse(localStorage.getItem('__fb_datos')).equipos['eq-008'], ult = e.historial[e.historial.length - 1]; return e.fechaCompra === '2026-01-10' && e.garantiaHasta === '2028-01-10' && e.proveedor === 'Tecnoventas Ejemplo S. A. S.' && e.costo === 1250000 && ult.tipo === 'compra'; }));
  await cerrarEq();
  await t.page.click('#btnNuevoEq'); await abiertaEq();
  await t.page.fill('#ehSerial', 'demo-0100'); await t.page.fill('#ehMarca', 'Lenovo'); await t.page.fill('#ehModelo', 'ThinkPad E14'); await t.page.fill('#ehFCompra', '2026-11-01'); await t.page.fill('#ehGarantia', '2029-11-01'); await t.page.fill('#ehProveedor', 'Equipos del Caribe Ejemplo'); await t.page.fill('#ehCosto', '3100000');
  log('un equipo nuevo se registra con sus datos de compra y garantía', await guardarEq() && await hasta(t.page, () => { const e = Object.values(JSON.parse(localStorage.getItem('__fb_datos')).equipos).find(x => x.serial === 'DEMO-0100'); return !!e && e.estado === 'bodega' && e.fechaCompra === '2026-11-01' && e.garantiaHasta === '2029-11-01' && e.costo === 3100000 && e.proveedor === 'Equipos del Caribe Ejemplo'; }));
  await t.page.click('#btnNuevoEq'); await abiertaEq();
  await t.page.fill('#ehSerial', 'demo0100'); await t.page.fill('#ehMarca', 'Lenovo'); await t.page.fill('#ehModelo', 'ThinkPad E14'); await t.page.click('#eqPrimario');
  log('un serial igual a otro pero sin el guion (DEMO0100 y DEMO-0100) no se registra: el escáner los confundiría', await errEq(/Ya hay un equipo con ese serial/));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => !document.getElementById('shConfirmar').hidden); await t.page.click('#cfSi'); await hasta(t.page, () => document.getElementById('shEq').hidden);

  log('cambia a Carolina Castillo (Jefe)', await cambiar(t.page, 'jefe'));
  await tocar(t.page, '.tab[data-vista="equipos"]'); await tocar(t.page, '#eqSecciones [data-sec="hacer"]');
  await t.page.click('#eqContenido [data-accion="aprobarbaja"][data-id="eq-009"]'); await abiertaEq();
  log('«Aprobar la baja» muestra lo que se pidió y para qué sirve', await hasta(t.page, () => /Aprobar la baja del DEMO-0009/.test(document.getElementById('eqT').textContent) && /Perdido/.test(document.getElementById('eqCampos').textContent) && /sale de las cifras/.test(document.getElementById('eqCampos').textContent)));
  log('la Jefe aprueba la baja: el equipo pasa a «baja» con la fecha y quién la aprobó, con su línea de historial, y el Encargado recibe el aviso', await guardarEq() && await hasta(t.page, h => { const d = JSON.parse(localStorage.getItem('__fb_datos')), e = d.equipos['eq-009'], ult = e.historial[e.historial.length - 1]; return e.estado === 'baja' && e.bajaEn === h && !!e.bajaPor && e.bajaPedida.motivo === 'perdido' && ult.tipo === 'baja' && Object.values(d.avisos).some(a => a.para === 'equipos' && a.titulo === 'Aprobaron la baja' && /DEMO-0009/.test(a.texto)); }, hoy11));
  await esp(500);
  await t.page.click('#eqContenido [data-accion="noaprobarbaja"][data-id="eq-012"]'); await abiertaEq();
  await t.page.click('#eqPrimario');
  log('no aprobar una baja sin decir por qué no deja guardar', await errEq(/Cuenta por qué no se aprueba/));
  await t.page.fill('#ebPorque', 'Todavía sirve: se arregla cambiando la pantalla');
  log('la Jefe no aprueba la del DEMO-0012: la solicitud se quita, el equipo sigue en Recibidos y queda la línea «Baja no aprobada»', await guardarEq() && await hasta(t.page, () => { const d = JSON.parse(localStorage.getItem('__fb_datos')), e = d.equipos['eq-012'], ult = e.historial[e.historial.length - 1]; return e.estado === 'recibido' && e.bajaPedida === null && ult.tipo === 'baja-no' && /Todavía sirve/.test(ult.nota) && Object.values(d.avisos).some(a => a.para === 'equipos' && a.titulo === 'No aprobaron la baja'); }));
  await tocar(t.page, '#eqSecciones [data-sec="equipos"]'); await t.page.click('#eqContenido .card[data-id="eq-008"]'); await abiertaEq();
  log('la Jefe NO ve «Dar de baja» directo en Equipos (solo aprueba)', await t.page.evaluate(() => !document.querySelector('#eqCampos [data-accion="pedirbaja"]')));
  await cerrarEq();
  log('cambia a Fabián (Encargado) para pedir la baja del DEMO-0008 y la aprueba la Jefe', await cambiar(t.page, 'equipos'));
  await tocar(t.page, '.tab[data-vista="equipos"]'); await tocar(t.page, '#eqSecciones [data-sec="equipos"]'); await t.page.click('#eqContenido .card[data-id="eq-008"]'); await abiertaEq();
  await t.page.click('#eqCampos [data-accion="pedirbaja"]'); await hasta(t.page, () => !!document.getElementById('ebNota'));
  await t.page.selectOption('#ebMotivo', 'obsoleto'); await t.page.fill('#ebNota', 'Ya no se usa y no tiene repuestos');
  await guardarEq(); await cerrarEq();
  log('vuelve a Carolina Castillo (Jefe) para aprobar la baja', await cambiar(t.page, 'jefe'));
  await tocar(t.page, '.tab[data-vista="equipos"]'); await tocar(t.page, '#eqSecciones [data-sec="hacer"]');
  await t.page.click('#eqContenido [data-accion="aprobarbaja"][data-id="eq-008"]'); await abiertaEq();
  log('al aprobar la baja del DEMO-0008: pasa a «baja», con la Jefe como quien la aprobó', await guardarEq() && await hasta(t.page, () => { const e = JSON.parse(localStorage.getItem('__fb_datos')).equipos['eq-008']; return e.estado === 'baja' && e.bajaPedida.porRol === 'equipos' && e.bajaPedida.motivo === 'obsoleto' && !!e.bajaPor; }));
  await tocar(t.page, '#eqSecciones [data-sec="equipos"]');
  log('las cifras de arriba no cuentan los 4 de baja (bodega baja de 7 a 5)', await hasta(t.page, () => { const x = document.getElementById('sumEquipos').textContent; return /En bodega/.test(x) && Number([...document.querySelectorAll('#sumEquipos .sum')].find(s => /En bodega/.test(s.textContent)).querySelector('.num').textContent) === 6; }), await texto(t.page, '#sumEquipos'));

  log('cambia a Ángel (Soporte)', await cambiar(t.page, 'soporte'));
  await tocar(t.page, '.tab[data-vista="equipos"]'); await tocar(t.page, '#eqSecciones [data-sec="hacer"]');
  log('Soporte ve el botón «Verificar equipos» en Lo que me toca', await hasta(t.page, () => !!document.querySelector('#eqContenido [data-accion="verificar"]')));
  await tocar(t.page, '#eqSecciones [data-sec="equipos"]'); await t.page.click('#eqContenido .card[data-id="eq-007"]'); await abiertaEq();
  log('en la hoja de vida de Soporte no hay botones de baja ni de compra', await hasta(t.page, () => !document.querySelector('#eqCampos [data-accion="pedirbaja"], #eqCampos [data-accion="datoscompra"], #eqCampos [data-accion="aprobarbaja"]') && /Última verificación/.test(document.getElementById('eqCampos').textContent)));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shEq').hidden);
  await t.page.evaluate(async () => { await window.UI.cargarScript('codigos.js?v=2'); });
  await t.page.click('#eqContenido [data-accion="verificar"]'); await abiertaEq();
  const faltanVer = alc => t.page.evaluate(a => Object.values(window.App.S.datos.equipos).filter(e => e.estado !== 'baja' && (a === 'todos' || (a === 'asignado' ? e.estado === 'asignado' : e.estado !== 'asignado'))).length, alc);
  const nBod0 = await faltanVer('bodega');
  log('«Verificar equipos» abre con «Verificados 0 · Sin encontrar N» (los de bodega y Recibidos que no están de baja) y avisa cuántos llevan más de 6 meses', await hasta(t.page, n => /Verificados 0 · Sin encontrar/.test(document.getElementById('evLista').textContent) && document.getElementById('evLista').textContent.includes('Sin encontrar ' + n) && /llevan más de 6 meses sin verificarse/.test(document.getElementById('eqSub').textContent), nBod0), await texto(t.page, '#evLista'));
  await t.page.click('#eqPrimario');
  log('guardar sin haber verificado ninguno no deja', await errEq(/Escanea o escribe al menos un equipo/));
  await t.page.evaluate(() => { const q = ['demo-0007', 'DEMO-0010', 'XYZ-999', 'DEMO-0009', 'demo-0007']; window.Codigos.leer = async () => (q.length ? q.shift() : null); });
  await t.page.click('#eqCampos [data-accion="verescanear"]');
  log('escanear uno tras otro: verifica DEMO-0007 y DEMO-0010, no cuenta el serial que no existe, el de baja, ni el repetido', await hasta(t.page, n => { const x = document.getElementById('evLista').textContent; return x.includes('Verificados 2 · Sin encontrar ' + (n - 2)) && /DEMO-0007/.test(x) && /DEMO-0010/.test(x) && !/DEMO-0009/.test(document.querySelector('#evLista .ver-lista').textContent); }, nBod0), await texto(t.page, '#evLista'));
  await t.page.fill('#evSerial', 'demo-0011'); await t.page.press('#evSerial', 'Enter');
  log('escribir un serial y tocar Enter lo agrega sin guardar la hoja (siguen abiertas con 3 verificados)', await hasta(t.page, n => !document.getElementById('shEq').hidden && document.getElementById('evLista').textContent.includes('Verificados 3 · Sin encontrar ' + (n - 3)) && document.getElementById('evSerial').value === '', nBod0));
  await t.page.selectOption('#evAlcance', 'asignado');
  const nAsig = await faltanVer('asignado');
  log('al escoger «Los asignados a personas» el «Sin encontrar» cambia a los 11 asignados (ninguno verificado en esta ronda)', await hasta(t.page, n => document.getElementById('evLista').textContent.includes('Verificados 3 · Sin encontrar ' + n), nAsig) && nAsig === 11);
  await t.page.selectOption('#evAlcance', 'todos');
  await t.page.screenshot({ path: path.join(CAPTURAS, '27-verificar-equipos.png'), fullPage: true });
  const antesV = (await dat()).equipos;
  log('guardar deja a los 3 con la fecha de hoy y quién los verificó (y el DEMO-0001 sigue con su fecha vieja)', await guardarEq() && await hasta(t.page, h => { const e = JSON.parse(localStorage.getItem('__fb_datos')).equipos; return ['eq-007', 'eq-010', 'eq-011'].every(i => e[i].verificadoEn === h && !!e[i].verificadoPor) && e['eq-001'].verificadoEn !== h; }, hoy11));
  const desp = (await dat()).equipos;
  log('el historial de los verificados no cambió y los de baja no se tocaron', ['eq-007', 'eq-010', 'eq-011'].every(i => desp[i].historial.length === antesV[i].historial.length) && desp['eq-009'].verificadoEn === antesV['eq-009'].verificadoEn && desp['eq-013'].verificadoEn === antesV['eq-013'].verificadoEn);
  log('el mensaje final dice «Verificados 3 · Sin encontrar …»', await hasta(t.page, () => /Verificados 3 · Sin encontrar \d+/.test(document.getElementById('toast').textContent)));
  log('cambia a Carolina Castillo (Jefe) otra vez', await cambiar(t.page, 'jefe'));
  await tocar(t.page, '.tab[data-vista="equipos"]'); await tocar(t.page, '#eqSecciones [data-sec="resumen"]');
  log('Resumen: ahora quedan 3 sin verificar hace más de 6 meses (el DEMO-0012, el DEMO-0016 y el DEMO-0100 recién registrado) y el Resumen cuenta 4 de baja', await hasta(t.page, () => { const x = document.getElementById('eqContenido').textContent; return /Sin verificar > 6 meses \(3\)/.test(x) && /4 de baja \(fuera de la cifra\)/.test(x); }), await txtEq());

  console.log('6c. Inventario: escáner de códigos, código del artículo y conteo de lo que toca hoy (Fase 13)');
  log('cambia a Andrés Beltrán (Bodega) para escanear códigos y hacer el conteo', await cambiar(t.page, 'asistente'));
  const hoy13 = await t.page.evaluate(() => window.App.hoyISO());
  const errAc = re => hasta(t.page, r => !document.getElementById('acErr').hidden && new RegExp(r).test(document.getElementById('acErr').textContent), re.source);
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  await t.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'todas').catch(() => {});
  await t.page.fill('#qInventario', '');
  await t.page.evaluate(async () => { await window.UI.cargarScript('codigos.js?v=2'); });
  const fingirCod = c => t.page.evaluate(s => { window.Codigos.leer = async () => s; }, c);
  await fingirCod('bot-042');
  await t.page.click('#invContenido [data-accion="escanear"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('escanear un código que existe (aunque venga en minúscula y con guion) abre la hoja de ese artículo', await hasta(t.page, () => /Botas de seguridad talla 42/.test(document.getElementById('acT').textContent)));
  await t.page.click('#acCerrar'); await hasta(t.page, () => document.getElementById('shAccion').hidden);
  await fingirCod('ZZZ999');
  await t.page.click('#invContenido [data-accion="escanear"]');
  log('escanear un código que no existe (con permiso de Bodega) ofrece «Agregar artículo con este código»', await hasta(t.page, () => !document.getElementById('shConfirmar').hidden && /No hay un artículo con el código ZZZ999/.test(document.getElementById('shConfirmar').textContent) && /Agregar artículo con este código/.test(document.getElementById('cfSi').textContent)));
  await t.page.click('#cfNo');
  log('y si se dice que no, lo dice y lo deja escrito en el buscador', await hasta(t.page, () => /No hay un artículo con el código ZZZ999/.test(document.getElementById('toast').textContent) && document.getElementById('qInventario').value === 'ZZZ999'));
  await t.page.fill('#qInventario', '');
  await t.page.evaluate(() => window.nube.lote([['mezclar', 'articulos', 'ar-017', { codigo: 'BOT042' }]]));
  await fingirCod('BOT042');
  await t.page.click('#invContenido [data-accion="escanear"]');
  log('si dos bodegas tienen el mismo código, lo dice y deja las dos en el buscador para escoger', await hasta(t.page, () => /Hay 2 artículos con el código BOT042/.test(document.getElementById('toast').textContent) && document.getElementById('qInventario').value === 'BOT042' && document.querySelectorAll('#invContenido .card.art').length === 2));
  await t.page.evaluate(() => window.nube.lote([['mezclar', 'articulos', 'ar-017', { codigo: '' }]]));
  await t.page.fill('#qInventario', '');
  await t.page.click('#invContenido .card.art[data-id="ar-012"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  await t.page.click('#acCampos [data-accion="editart"]'); await hasta(t.page, () => !!document.getElementById('acCodigo'));
  log('«Editar artículo» trae el campo del código con su botón de escanear y el código que ya tiene (TON001)', await hasta(t.page, () => document.getElementById('acCodigo').value === 'TON001' && !!document.querySelector('#acCampos [data-accion="escancodigo"]')));
  await t.page.fill('#acCodigo', 'TON 001'); await t.page.click('#acPrimario');
  log('un código con espacio no deja guardar', await errAc(/de 3 a 30 letras o números, sin espacios ni guiones/));
  await t.page.fill('#acCodigo', 'bot040'); await t.page.click('#acPrimario');
  log('un código que ya tiene otro artículo de la misma bodega no deja guardar, y dice cuál', await errAc(/Ese código ya lo tiene «Botas de seguridad talla 40» en la bodega de Riohacha/));
  await fingirCod('7-70-123'); await t.page.click('#acCampos [data-accion="escancodigo"]');
  log('el botón de escanear del formulario escribe el código limpio (sin guiones) en el campo', await hasta(t.page, () => document.getElementById('acCodigo').value === '770123'));
  await t.page.click('#acPrimario');
  log('guarda el código nuevo y el artículo se encuentra con él', await hasta(t.page, () => document.getElementById('shAccion').hidden && window.App.S.datos.articulos.find(a => a.id === 'ar-012').codigo === '770123'));
  log('Editar el código actualiza la copia sin precio', await existencia('ar-012'));
  // «Te toca contar hoy»: contar solo esos artículos
  await t.page.evaluate(() => localStorage.setItem('conteo.Riohacha', JSON.stringify({ vals: { 'ar-009': '12' }, en: new Date().toISOString() })));
  await tocar(t.page, '#invSecciones [data-sec="conteo"]');
  const nBtn = await t.page.evaluate(() => { const b = document.querySelector('#invContenido .cuadro-hoy [data-accion="contarhoy"]'); const m = b && /\((\d+)\)/.exec(b.textContent); return m ? Number(m[1]) : 0; });
  log('Conteo: hay artículos que tocan hoy y el botón dice cuántos', nBtn >= 1, String(nBtn));
  const movs0 = Object.keys((await dat()).movimientos).length, avisos0 = Object.values((await dat()).avisos).filter(a => a.titulo === 'Conteo con diferencias').length;
  await t.page.click('#invContenido .cuadro-hoy [data-accion="contarhoy"]'); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('«Contar en …» abre el conteo solo con esos artículos, con «los de hoy» en el título', await hasta(t.page, n => /los de hoy/.test(document.getElementById('acT').textContent) && document.querySelectorAll('#acCampos input[data-art]').length === n, nBtn));
  const ids13 = await t.page.evaluate(() => [...document.querySelectorAll('#acCampos input[data-art]')].map(i => i.dataset.art)), dd13 = (await dat()).articulos;
  for (const id of ids13) await t.page.fill('#cn-' + id, String(dd13[id].cantidad));
  log('lo escrito se suma al borrador de la bodega sin borrar lo que ya había de otros artículos (ar-009 sigue en 12)', await t.page.evaluate(n => { const j = JSON.parse(localStorage.getItem('conteo.Riohacha') || 'null'); return !!j && j.vals['ar-009'] === '12' && Object.keys(j.vals).length === n + 1; }, ids13.length));
  await t.page.click('#acPrimario');
  log('«Revisar» dice que todo cuadra con la app', await hasta(t.page, n => new RegExp(`Contaste ${n} (artículo|artículos): todo cuadra con la app`).test(document.getElementById('acSub').textContent), ids13.length), await texto(t.page, '#acSub'));
  await t.page.click('#acPrimario');
  log('al guardar un conteo que cuadra: queda la fecha de hoy como último conteo de cada uno, sin tocar cantidades ni crear movimientos ni avisos', await hasta(t.page, () => document.getElementById('shAccion').hidden) && await (async () => { const d = await dat(); return ids13.every(id => d.articulos[id].ultimoConteo === hoy13 && d.articulos[id].cantidad === dd13[id].cantidad) && Object.keys(d.movimientos).length === movs0 && Object.values(d.avisos).filter(a => a.titulo === 'Conteo con diferencias').length === avisos0; })());
  log('lo contado sale de «Te toca contar hoy» y el borrador conserva solo lo de ar-009', await hasta(t.page, () => { const c = document.querySelector('#invContenido .cuadro-hoy'); return !!c && !/Riohacha · Estante/.test(c.textContent) && !/Contar en Riohacha/.test(c.textContent); }) && await t.page.evaluate(() => { const j = JSON.parse(localStorage.getItem('conteo.Riohacha') || 'null'); return !!j && Object.keys(j.vals).join() === 'ar-009'; }));
  await t.page.evaluate(() => localStorage.removeItem('conteo.Riohacha'));
  // Quien solo pide material: ve «Hay» o «No hay» (sin cantidades, ni precio, ni clase ABC, ni conteo, ni tabla)
  log('cambia a Pedro (Logística, solo pide material)', await cambiar(t.page, 'logistica'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  log('quien solo pide ve cada artículo con «Hay» o «No hay» y ningún número de cantidad, ni barra, ni mínimo, ni precio', await hasta(t.page, () => {
    const tj = [...document.querySelectorAll('#invContenido .card.art')], x = document.getElementById('invContenido').textContent;
    return tj.length === 27 && tj.every(c => /Hay|No hay/.test(c.querySelector('.pill').textContent) && !c.querySelector('.nivel, .barra')) && /No hay/.test(x) && !/mínimo|máximo|Aprox\.|\$|unidades|pares|cajas|paquetes|resmas|rollos|galones/.test(x); }), await texto(t.page, '#invContenido'));
  log('no tiene el cambio entre tarjetas y tabla, y el tablero cuenta solo los que «no hay» (ningún «bajo del mínimo»)', await t.page.evaluate(() => !document.querySelector('.vista-toggle') && /Lo que no hay/.test(document.getElementById('sumInventario').textContent) && /Tus pedidos en espera/.test(document.getElementById('sumInventario').textContent) && !/Bajos del mínimo|Compras en curso/.test(document.getElementById('sumInventario').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '43-bodega-si-no.png'), fullPage: true });
  await t.page.click('#vInventario .btn-ayuda');
  log('la «Ayuda» de Inventario le dice a quien solo pide que ve «Hay» o «No hay», por qué, y quién pide las compras', await hasta(t.page, () => !document.getElementById('shAyuda').hidden && /solo «Hay» o «No hay»/.test(document.getElementById('ayudaCuerpo').textContent) && /No ves cantidades porque tu nivel/.test(document.getElementById('ayudaCuerpo').textContent) && /Las compras las piden/.test(document.getElementById('ayudaCuerpo').textContent) && document.querySelectorAll('#ayudaCuerpo p').length <= 3));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAyuda').hidden);
  await t.page.click('#invContenido .card.art'); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('la hoja del artículo de quien solo pide dice si hay o no hay y trae «Pedir de este artículo», sin cantidad, precio, conteo ni clase ABC', await hasta(t.page, () => { const x = document.getElementById('acCampos').textContent; return /Hay|No hay/.test(x) && !!document.querySelector('#acCampos [data-accion="pedirmat"]') && !/Clase ABC|Último conteo|Precio|Proveedor|Historial/.test(x); }), await texto(t.page, '#acCampos'));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAccion').hidden);
  await t.page.click('#btnPedirMaterial'); await t.page.waitForSelector('#shAccion:not([hidden])');
  log('al pedir material, la lista de artículos dice «(hay)» o «(no hay)» y ningún número', await t.page.evaluate(() => { const o = [...document.querySelectorAll('#acArt option')].map(x => x.textContent); return o.length >= 5 && o.every(x => /\((hay|no hay)\)$/.test(x)); }));
  await t.page.keyboard.press('Escape'); await hasta(t.page, () => document.getElementById('shAccion').hidden);
  await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  log('en «Lo mío» solo queda «Pedir material» (no hay «Pedir una compra») y se explica quién pide compras', await t.page.evaluate(() => document.getElementById('btnPedirCompra').hidden && !document.getElementById('btnPedirMaterial').hidden && /Las compras las piden/.test(document.getElementById('invContenido').textContent)));
  await t.page.screenshot({ path: path.join(CAPTURAS, '44-lo-mio-solo-material.png'), fullPage: true });
  await t.page.setViewportSize({ width: 360, height: 800 }); await tocar(t.page, '#invSecciones [data-sec="existencias"]'); await esp(400);
  await t.page.screenshot({ path: path.join(CAPTURAS, '43b-bodega-si-no-360px.png'), fullPage: true });
  log('en 360 px «Hay» y «No hay» no se salen de la pantalla', await t.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await t.page.setViewportSize({ width: 412, height: 860 });
  // Quien maneja la bodega sí ve cantidades
  log('cambia a Andrés (Bodega)', await cambiar(t.page, 'asistente'));
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="existencias"]');
  await t.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'todas');
  log('Bodega ve las cantidades (barra, mínimo y máximo) y no la píldora «Hay» suelta', await hasta(t.page, () => { const tj = [...document.querySelectorAll('#invContenido .card.art')]; return tj.length === 27 && tj.every(c => !!c.querySelector('.nivel') && /mínimo \d+/.test(c.textContent)); }));

  console.log('6. Seguridad y errores');
  await t.page.evaluate(() => { const d = JSON.parse(localStorage.getItem('__fb_datos')); d.compras['co-002'].que = '<img src=x onerror="window.__hackeado=1">Prueba'; d.articulos['ar-011'].nombre = '<img src=x onerror="window.__hackeado=2">Mouse'; d.solicitudes[Object.keys(d.solicitudes)[0]].paraQue = '<script>window.__hackeado=3</script>'; d.compras['co-xss'] = { que: 'Compra con texto malo', cantidad: 3, unidad: 'artículos', categoria: 'Otro', valorAprox: 6000, paraQue: '<b onmouseover="window.__hackeado=6">x</b>', pide: 'Carolina Castillo', pideRol: 'jefe', autoriza: 'Oscar Muñoz', autorizaJefe: '', estado: 'comprado', proveedor: '<svg onload="window.__hackeado=7">', valorReal: 6000, fechaPedido: '2026-11-01', fechaCompra: '2026-11-02', entregadoA: '', motivoRechazo: '', articuloId: '', factura: '', revisada: false, historial: [],
      lineas: [{ que: '<img src=x onerror="window.__hackeado=4">Uno', cantidad: 2, unidad: '<i onclick="window.__hackeado=8">u</i>', valor: 4000, articuloId: '' }, { que: 'Dos', cantidad: 1, unidad: 'unidades', valor: 2000, articuloId: '' }],
      cotizaciones: ['javascript:window.__hackeado=9', 'data:image/jpeg;base64,AAAA" onerror="window.__hackeado=5'] };
    localStorage.setItem('__fb_datos', JSON.stringify(d)); });
  await t.page.reload(); await datosListos(t.page);
  await tocar(t.page, '.tab[data-vista="inventario"]'); await tocar(t.page, '#invSecciones [data-sec="hacer"]');
  await t.page.selectOption('#invContenido select[data-sub-sel="bodHacer"]', 'todas').catch(() => {});
  await esp(300);
  await t.page.click('#invContenido [data-accion="vercompra"][data-id="co-xss"]'); await hasta(t.page, () => !document.getElementById('shAccion').hidden);
  log('el detalle de una compra con líneas, proveedor y cotizaciones maliciosas se ve como texto y no se ejecuta', !(await t.page.evaluate(() => window.__hackeado)) && /<img src=x/.test(await texto(t.page, '#acCampos')) && (await t.page.locator('#acCampos .cot-mini img').count()) === 0, await texto(t.page, '#acCampos'));
  await t.page.keyboard.press('Escape');
  await t.page.click('#invContenido [data-accion="recibir"][data-id="co-xss"]'); await hasta(t.page, () => !document.getElementById('shAccion').hidden);
  log('y «Recibir la compra» tampoco ejecuta el nombre de los artículos', !(await t.page.evaluate(() => window.__hackeado)) && /<img src=x/.test(await texto(t.page, '#acCampos')), await texto(t.page, '#acCampos'));
  await t.page.keyboard.press('Escape');
  log('un texto con HTML se muestra como texto y no se ejecuta', !(await t.page.evaluate(() => window.__hackeado)) && /<img src=x/.test(await texto(t.page, '#invContenido')), await texto(t.page, '#invContenido'));
  await t.page.evaluate(() => { window.__fbDenegar = true; });
  await t.page.reload();
  await t.page.evaluate(() => { window.__fbDenegar = true; });
  log('si Firebase no deja leer, dice que faltan las reglas', await hasta(t.page, () => !document.getElementById('avisoError').hidden && /reglas/.test(document.getElementById('avisoErrorTxt').textContent), null, 8000), await texto(t.page, '#avisoErrorTxt'));
  await t.page.evaluate(() => { window.__fbDenegar = false; });
  await t.page.click('#btnPersona'); await t.page.waitForSelector('#shPersona:not([hidden])');
  await t.page.click('#btnSalir');
  log('Salir vuelve a la entrada', await hasta(t.page, () => !document.getElementById('vEntrada').hidden && document.getElementById('tabs').hidden));
  await abrirEjemplos(t.page);
  await t.page.evaluate(() => { window.__fbFallarAuth = 'auth/network-request-failed'; });
  await t.page.click('#entradaLista [data-rol="carros"]');
  log('sin internet al entrar, lo dice en español', await hasta(t.page, () => !document.getElementById('entradaErr').hidden && /conexión/.test(document.getElementById('entradaErr').textContent)));
  // Doble toque rápido: no debe romper ni dejar dos sesiones
  await t.page.locator('#entradaLista [data-rol="carros"]').first().dblclick();
  log('doble toque al entrar deja una sola sesión (Marta)', await hasta(t.page, () => document.getElementById('avatarTop').classList.contains('av-carros')));
  // El 502 que se fingió para probar el reintento del agente lo anota el navegador; no es un error de la app.
  const erroresReales = t.errores.filter(e => !/status of 502/.test(e));
  log('sin errores de consola en todo el recorrido', erroresReales.length === 0, erroresReales.join(' | '));
  await t.ctx.close();

  console.log('7. Tema oscuro, pantalla de 360 px y accesibilidad');
  for (const [nombre, op] of [['oscuro', { oscuro: true }], ['360px', { ancho: 360 }]]) {
    const x = await telefono(op);
    await x.page.goto(URL); await x.page.waitForSelector('#ctForm');
    await x.page.screenshot({ path: path.join(CAPTURAS, `02-entrada-${nombre}.png`), fullPage: true });
    await entrar(x.page, 'jefe'); await datosListos(x.page); await esp(900);
    await x.page.screenshot({ path: path.join(CAPTURAS, `03-inicio-${nombre}.png`), fullPage: true });
    log(`${nombre}: nada se sale de la pantalla a lo ancho`, await x.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    for (const v of ['equipos', 'inventario', 'vehiculos', 'reuniones']) {
      await tocar(x.page, `.tab[data-vista="${v}"]`); await esp(250);
      if (nombre === '360px' || v === 'vehiculos') await x.page.screenshot({ path: path.join(CAPTURAS, `04-${v}-${nombre}.png`), fullPage: true });
    }
    log(`${nombre}: sin desborde en los módulos`, await x.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    // axe-core: revisión automática de accesibilidad (contraste, etiquetas, nombres de botones).
    await x.page.addScriptTag({ content: fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
    for (const v of ['inicio', 'inventario']) {
      await tocar(x.page, `.tab[data-vista="${v}"]`); await esp(700);
      const r = await x.page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
      const graves = r.violations.filter(v => ['serious', 'critical'].includes(v.impact));
      log(`${nombre}: accesibilidad sin fallas graves en ${v}`, graves.length === 0, graves.map(g => g.id + ' (' + g.nodes.length + '): ' + g.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')).join(' | '));
    }
    // Movimientos (con sus dos filas de filtros) y la hoja de vida con el historial completo del carro
    await tocar(x.page, '.tab[data-vista="inventario"]'); await esp(300);
    await tocar(x.page, '#invSecciones [data-sec="movimientos"]'); await esp(600);
    log(`${nombre}: Movimientos trae los dos filtros desplegables (tipo y bodega) y nada se sale de la pantalla`, await hasta(x.page, () => document.querySelectorAll('#invContenido .filtros-barra .desp-sel').length === 2 && !!document.querySelector('#invContenido select[data-sub-sel="movimientos"]') && !!document.querySelector('#invContenido select[data-sub-sel="bodMov"]') && document.documentElement.scrollWidth <= innerWidth + 1), await x.page.evaluate(() => JSON.stringify({ desp: document.querySelectorAll('#invContenido .filtros-barra .desp-sel').length, barras: document.querySelectorAll('#invContenido .filtros-barra').length, movs: !!document.querySelector('#invContenido select[data-sub-sel="movimientos"]'), bod: !!document.querySelector('#invContenido select[data-sub-sel="bodMov"]'), ancho: document.documentElement.scrollWidth, vista: innerWidth, anchos: [...document.querySelectorAll('#invContenido *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)) })));
    await x.page.screenshot({ path: path.join(CAPTURAS, `04-inventario-movimientos-${nombre}.png`), fullPage: true });
    const rMov = await x.page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })), gravesMov = rMov.violations.filter(v => ['serious', 'critical'].includes(v.impact));
    log(`${nombre}: accesibilidad sin fallas graves en Movimientos`, gravesMov.length === 0, gravesMov.map(g => g.id + ' (' + g.nodes.length + '): ' + g.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')).join(' | '));
    await tocar(x.page, '.tab[data-vista="vehiculos"]'); await esp(400); await tocar(x.page, '#vehSecciones [data-sec="carros"]');
    await x.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]'); await x.page.waitForSelector('#shVeh:not([hidden])'); await esp(400);
    await x.page.evaluate(() => { const l = [...document.querySelectorAll('#veCampos .section-label')].find(y => /Historial completo/.test(y.textContent)); if (l) l.scrollIntoView(); }); await esp(200);
    await x.page.locator('#shVeh .sheet').screenshot({ path: path.join(CAPTURAS, nombre === '360px' ? '39b-vehiculo-historial-360px.png' : '39c-vehiculo-historial-oscuro.png') });
    log(`${nombre}: la hoja de vida con el historial completo no se sale de la pantalla`, await x.page.evaluate(() => { const s = document.querySelector('#shVeh .sheet'); return s.scrollWidth <= s.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }));
    await x.page.keyboard.press('Escape'); await esp(300);
    if (nombre === '360px') {
      // El Conductor en pantalla angosta: «Mi carro» y su Resumen caben sin desbordar
      await cambiar(x.page, 'conductor'); await tocar(x.page, '.tab[data-vista="vehiculos"]'); await esp(400);
      await tocar(x.page, '#vehSecciones [data-sec="carros"]'); await esp(500);
      await x.page.screenshot({ path: path.join(CAPTURAS, '41b-conductor-360px.png'), fullPage: true });
      log(`${nombre}: «Mi carro» del Conductor no se sale de la pantalla y trae solo su carro`, await x.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelectorAll('#vehContenido .card-title .placa').length === 1));
    }
    log(`${nombre}: sin errores de consola`, x.errores.length === 0, x.errores.join(' | '));
    await x.ctx.close();
  }

  console.log('8. Matriz de roles: una persona de cada rol ve justo lo suyo (pruebas/matriz.mjs)');
  {
    const { MATRIZ } = await import('./matriz.mjs');
    const m = await telefono();
    await m.page.goto(URL);
    await entrar(m.page, 'jefe'); await datosListos(m.page);
    const CHIPS = { inventario: '#invSecciones', vehiculos: '#vehSecciones', reuniones: '#reuSecciones' };
    const leerChips = sel => m.page.evaluate(s => [...document.querySelectorAll(s + ' [data-sec]')].map(b => b.childNodes[0].textContent.trim()), sel);
    for (const [rol, x] of Object.entries(MATRIZ)) {
      if (rol !== 'jefe') await cambiar(m.page, rol);
      await tocar(m.page, '.tab[data-vista="inicio"]');
      await esp(250);
      const tabs = await m.page.evaluate(() => [...document.querySelectorAll('.tab[data-vista]')].filter(t => !t.hidden).map(t => t.dataset.vista).join());
      log(`${rol} (${x.persona}): las pestañas son Inicio y ${x.modulos.join(', ')}`, tabs === ['inicio'].concat(x.modulos).join(), tabs);
      const tarjetas = await m.page.evaluate(() => [...document.querySelectorAll('#modulosLista .modulo')].map(c => c.dataset.ir).join());
      log(`${rol}: en Inicio solo salen sus módulos, sin candados ni «sin permiso»`, tarjetas === x.modulos.join() && (await m.page.locator('#modulosLista .bloqueado').count()) === 0 && !/Sin permiso/.test(await texto(m.page, '#modulosLista')), tarjetas);
      if (rol === 'asistente') await m.page.screenshot({ path: path.join(CAPTURAS, '47-bodega-sin-vehiculos.png'), fullPage: true });
      for (const mod of x.modulos) {
        await tocar(m.page, `.tab[data-vista="${mod}"]`);
        if (CHIPS[mod] && x[mod]) {
          const ok = await hasta(m.page, ([sel, esperado]) => [...document.querySelectorAll(sel + ' [data-sec]')].map(b => b.childNodes[0].textContent.trim()).join('|') === esperado, [CHIPS[mod], x[mod].join('|')], 5000);
          log(`${rol}: ${mod} trae las partes ${x[mod].join(', ')}`, ok, (await leerChips(CHIPS[mod])).join(', '));
        }
        for (const t of x.sinBotones || []) log(`${rol}: en ${mod} no hay «${t}»`, !new RegExp(t).test(await texto(m.page, '#v' + mod[0].toUpperCase() + mod.slice(1))), t);
      }
    }
    // Quien compra no recibe: una compra registrada por Andrés (con el extra «compra») la recibe otra persona o la Jefe.
    await cambiar(m.page, 'asistente');
    await m.page.evaluate(() => { const h = new Date().toISOString(); return window.nube.lote([['set', 'compras', 'co-f5', { que: 'Cinta métrica', cantidad: 3, unidad: 'unidades', categoria: 'Otro', valorAprox: 30000, paraQue: 'Prueba', pide: 'Andrés Beltrán', pideRol: 'asistente', pideCorreo: 'asistente.andres.beltran@example.com', autoriza: 'Mauricio Giraldo', estado: 'comprado', proveedor: 'Ferretería El Faro', valorReal: 30000, fechaPedido: h.slice(0, 10), fechaCompra: h.slice(0, 10), entregadoA: '', motivoRechazo: '', articuloId: '', factura: '', revisada: false, compradaPorCorreo: 'asistente.andres.beltran@example.com', historial: [{ fecha: h, texto: 'Pidió la compra', por: 'Andrés Beltrán' }] }]]); });
    await tocar(m.page, '.tab[data-vista="inventario"]'); await tocar(m.page, '#invSecciones [data-sec="hacer"]');
    await m.page.selectOption('#invContenido select[data-sub-sel="bodHacer"]', 'todas');
    log('Andrés no tiene «Recibir» en la compra que él mismo registró (ni en «Llegó una compra»)', await hasta(m.page, () => !!document.querySelector('#invContenido [data-accion="vercompra"][data-id="co-f5"]') && !document.querySelector('#invContenido [data-accion="recibir"][data-id="co-f5"]'), null, 4000));
    await cambiar(m.page, 'jefe'); await tocar(m.page, '.tab[data-vista="inventario"]'); await tocar(m.page, '#invSecciones [data-sec="hacer"]');
    log('la Jefe NO tiene botón «Recibir» en co-f5 (no opera bodega)', await m.page.evaluate(() => !document.querySelector('#invContenido [data-accion="recibir"][data-id="co-f5"]')));
    await m.page.click('#btnPersona'); await m.page.waitForSelector('#shPersona:not([hidden])');
    await m.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
    await m.page.click('#personaLista [data-correo="asistente.riohacha.daniela.gomez@example.com"]');
    await hasta(m.page, () => document.getElementById('avatarTop').classList.contains('av-asistente') && document.getElementById('shPersona').hidden);
    await tocar(m.page, '.tab[data-vista="inventario"]'); await tocar(m.page, '#invSecciones [data-sec="hacer"]');
    await m.page.selectOption('#invContenido select[data-sub-sel="bodHacer"]', 'todas').catch(() => {});
    log('otra encargada de Bodega (Daniela Gómez) sí puede recibirla', await hasta(m.page, () => !!document.querySelector('#invContenido [data-accion="recibir"][data-id="co-f5"]'), null, 4000));
    log('recorrido por los 17 roles: sin errores de consola', m.errores.length === 0, m.errores.join(' | '));
    await m.ctx.close();
  }

  console.log('9. Sedes y perfiles nuevos (Fase 1)');
  {
    const s = await telefono();
    const cambiarCorreoS = async correo => {
      await s.page.click('#btnPersona'); await s.page.waitForSelector('#shPersona:not([hidden])');
      await s.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
      await s.page.click(`#personaLista [data-correo="${correo}"]`);
      return hasta(s.page, c => document.getElementById('shPersona').hidden && window.nube && window.nube.correo() === c && window.App && window.App.S.persona && window.App.S.persona.correo === c, correo);
    };
    const placasVeh = () => s.page.evaluate(() => [...document.querySelectorAll('#vehContenido .card .placa')].map(x => x.textContent.trim()).sort());
    const serialesEq = () => s.page.evaluate(() => [...document.querySelectorAll('#eqContenido .card.eq-card .card-title small')].map(x => x.textContent.trim()).sort());

    await s.page.goto(URL);
    await abrirEjemplos(s.page);
    await s.page.waitForSelector('#entradaLista .agrupar-personas');
    await s.page.selectOption('#entradaLista .agrupar-personas', 'sede');
    log('Sedes entrada: «Agrupar por: Sede» muestra 3 grupos (Bogotá, Riohacha, Guamal) con las 60 personas y cada tarjeta dice qué ve',
      await hasta(s.page, () => {
        const gs = [...document.querySelectorAll('#entradaLista details.grupo-personas')].map(d => d.dataset.grupo);
        const cs = [...document.querySelectorAll('#entradaLista .persona-card')];
        return gs.join(',') === 'Bogotá,Riohacha,Guamal' && cs.length === 60
          && cs.every(c => (c.querySelector('.pc-ve')?.textContent || '').trim().length > 0)
          && /Ve solo su carro/.test(document.querySelector('#entradaLista [data-correo="conductor.riohacha.hernan.brito@example.com"] .pc-ve').textContent)
          && /Ve los carros de Riohacha/.test(document.querySelector('#entradaLista [data-correo="carros.riohacha.ana.fuentes@example.com"] .pc-ve').textContent)
          && /Ve las 3 sedes/.test(document.querySelector('#entradaLista [data-correo="carros.wilson.munoz@example.com"] .pc-ve').textContent)
          && /Ve los equipos de Guamal/.test(document.querySelector('#entradaLista [data-correo="equipos.guamal.monica.rangel@example.com"] .pc-ve').textContent)
          && /Ve las 3 bodegas/.test(document.querySelector('#entradaLista [data-correo="asistente.riohacha.daniela.gomez@example.com"] .pc-ve').textContent);
      }));
    await s.page.screenshot({ path: path.join(CAPTURAS, '50-entrada-por-sede.png'), fullPage: true });

    // 1. Carolina Castillo (Jefe): siembra v27 y ve los 7 carros con filtro y resumen por sede.
    await entrar(s.page, 'jefe'); await datosListos(s.page);
    await tocar(s.page, '.tab[data-vista="vehiculos"]');
    await tocar(s.page, '#vehSecciones [data-sec="carros"]');
    log('Sedes Jefe (Carolina): ve los 7 carros, el desplegable por sede y el resumen «Cómo está cada sede»',
      await hasta(s.page, () => document.querySelectorAll('#vehContenido .card .placa').length === 7
        && [...(document.querySelector('#vehContenido select[data-sede-sel]')?.options || [])].map(o => o.value).join(',') === 'todas,Bogotá,Riohacha,Guamal'
        && /Cómo está cada sede/.test(document.getElementById('vehContenido').textContent)),
      JSON.stringify(await placasVeh()));
    await s.page.screenshot({ path: path.join(CAPTURAS, '51-jefe-vehiculos-sedes.png'), fullPage: true });

    // 2. Wilson Muñoz (Transporte con extra todasSedes): ve los 7 carros con filtro y resumen por sede.
    await cambiarCorreoS('carros.wilson.munoz@example.com');
    await tocar(s.page, '.tab[data-vista="vehiculos"]');
    await tocar(s.page, '#vehSecciones [data-sec="carros"]');
    log('Sedes Wilson Muñoz (Transporte · todasSedes): ve los 7 carros, filtro por sede y «Cómo está cada sede»',
      await hasta(s.page, () => document.querySelectorAll('#vehContenido .card .placa').length === 7
        && [...(document.querySelector('#vehContenido select[data-sede-sel]')?.options || [])].map(o => o.value).join(',') === 'todas,Bogotá,Riohacha,Guamal'
        && /Cómo está cada sede/.test(document.getElementById('vehContenido').textContent)),
      JSON.stringify(await placasVeh()));
    await s.page.selectOption('#vehContenido select[data-sede-sel]', 'Riohacha');
    log('Sedes Wilson: el filtro «Riohacha» deja solo DEF 456, JKL 012 y PQR 678',
      await hasta(s.page, () => [...document.querySelectorAll('#vehContenido .card .placa')].map(x => x.textContent.trim()).sort().join(',') === 'DEF 456,JKL 012,PQR 678'));
    await s.page.selectOption('#vehContenido select[data-sede-sel]', 'todas');
    await s.page.screenshot({ path: path.join(CAPTURAS, '52-wilson-todas-sedes.png'), fullPage: true });

    // 3. Hernán Brito (Conductor Riohacha): ve solo el DEF 456.
    await cambiarCorreoS('conductor.riohacha.hernan.brito@example.com');
    await tocar(s.page, '.tab[data-vista="vehiculos"]');
    await tocar(s.page, '#vehSecciones [data-sec="carros"]');
    log('Sedes Hernán Brito (Conductor Riohacha): ve solo el DEF 456 y encabezado «Conductor · Riohacha»',
      (await texto(s.page, '#rolTop')) === 'Conductor · Riohacha'
      && await hasta(s.page, () => {
        const ps = [...document.querySelectorAll('#vehContenido .card .placa')].map(x => x.textContent.trim());
        const x = document.getElementById('vehContenido').textContent;
        return ps.length === 1 && ps[0] === 'DEF 456' && !/ABC 123|JKL 012|PQR 678|GHI 789|MNO 345|STU 901/.test(x);
      }), JSON.stringify(await placasVeh()));
    await s.page.screenshot({ path: path.join(CAPTURAS, '53-hernan-conductor-riohacha.png'), fullPage: true });

    // 4. Ana Fuentes (Transporte Riohacha): ve DEF 456, JKL 012, PQR 678 y la reserva de Riohacha; nada de Bogotá ni Guamal.
    await cambiarCorreoS('carros.riohacha.ana.fuentes@example.com');
    await tocar(s.page, '.tab[data-vista="vehiculos"]');
    log('Sedes Ana Fuentes (Transporte Riohacha): ve «Solo tu sede: Riohacha» y la reserva de Riohacha (rs-004) para aprobar, no las de Bogotá ni Guamal',
      (await texto(s.page, '#rolTop')) === 'Transporte · Riohacha'
      && await hasta(s.page, () => /Solo tu sede: Riohacha/.test(document.getElementById('vehContenido').textContent)
        && !document.querySelector('#vehContenido [data-sede], #vehContenido select[data-sede-sel]')
        && !!document.querySelector('#vehContenido [data-accion="aprobares"][data-id="rs-004"]')
        && !document.querySelector('#vehContenido [data-accion="aprobares"][data-id="rs-001"]')
        && !document.querySelector('#vehContenido [data-accion="aprobares"][data-id="rs-005"]')),
      await texto(s.page, '#vehContenido'));
    await tocar(s.page, '#vehSecciones [data-sec="carros"]');
    log('Sedes Ana Fuentes: ve solo DEF 456, JKL 012 y PQR 678 (nada de Bogotá ni Guamal)',
      await hasta(s.page, () => {
        const ps = [...document.querySelectorAll('#vehContenido .card .placa')].map(x => x.textContent.trim()).sort();
        return ps.join(',') === 'DEF 456,JKL 012,PQR 678' && window.App.S.datos.novedades.every(n => n.sede === 'Riohacha') && window.App.S.datos.tanqueos.every(q => q.sede === 'Riohacha') && window.App.S.datos.entregas.every(e => e.sede === 'Riohacha');
      }), JSON.stringify(await placasVeh()));
    await s.page.screenshot({ path: path.join(CAPTURAS, '54-ana-transporte-riohacha.png'), fullPage: true });

    // 5. Edwin Castaño (Transporte Guamal): ve solo GHI 789 y STU 901 y la reserva de Guamal.
    await cambiarCorreoS('carros.guamal.edwin.castano@example.com');
    await tocar(s.page, '.tab[data-vista="vehiculos"]');
    log('Sedes Edwin Castaño (Transporte Guamal): ve «Solo tu sede: Guamal» y la reserva de Guamal (rs-005)',
      (await texto(s.page, '#rolTop')) === 'Transporte · Guamal'
      && await hasta(s.page, () => /Solo tu sede: Guamal/.test(document.getElementById('vehContenido').textContent)
        && !!document.querySelector('#vehContenido [data-accion="aprobares"][data-id="rs-005"]')
        && !document.querySelector('#vehContenido [data-accion="aprobares"][data-id="rs-004"]')));
    await tocar(s.page, '#vehSecciones [data-sec="carros"]');
    log('Sedes Edwin Castaño: ve solo GHI 789 y STU 901 (nada de Bogotá ni Riohacha)',
      await hasta(s.page, () => [...document.querySelectorAll('#vehContenido .card .placa')].map(x => x.textContent.trim()).sort().join(',') === 'GHI 789,STU 901'),
      JSON.stringify(await placasVeh()));
    await s.page.screenshot({ path: path.join(CAPTURAS, '55-edwin-transporte-guamal.png'), fullPage: true });

    // 6. Kevin Solano (Equipos Riohacha): ve solo equipos, actas y tareas de Riohacha; sin «Cambiar de sede».
    await cambiarCorreoS('equipos.riohacha.kevin.solano@example.com');
    await tocar(s.page, '.tab[data-vista="equipos"]');
    log('Sedes Kevin Solano (Equipos Riohacha): ve «Solo tu sede: Riohacha» y la tarea de Riohacha (ta-007)',
      (await texto(s.page, '#rolTop')) === 'Encargado de equipos · Riohacha'
      && await hasta(s.page, () => /Solo tu sede: Riohacha/.test(document.getElementById('eqContenido').textContent)
        && !!document.querySelector('#eqContenido [data-accion="hecha"][data-id="ta-007"]')
        && !document.querySelector('#eqContenido [data-accion="hecha"][data-id="ta-001"]')));
    await tocar(s.page, '#eqSecciones [data-sec="equipos"]');
    log('Sedes Kevin Solano: ve solo los 5 equipos de Riohacha (DEMO-0014 a DEMO-0018), nada de Bogotá ni Guamal',
      await hasta(s.page, () => [...document.querySelectorAll('#eqContenido .card.eq-card .card-title small')].map(x => x.textContent.trim()).sort().join(',') === 'DEMO-0014,DEMO-0015,DEMO-0016,DEMO-0017,DEMO-0018'),
      JSON.stringify(await serialesEq()));
    await s.page.screenshot({ path: path.join(CAPTURAS, '56-kevin-equipos-riohacha.png'), fullPage: true });
    await s.page.click('#eqContenido .card[data-id="eq-018"]'); await s.page.waitForSelector('#shEq:not([hidden])');
    log('Sedes Kevin Solano: el Encargado NO ve el botón «Cambiar de sede»', !(await s.page.$('#eqCampos [data-accion="cambiarsede"]')));
    await s.page.keyboard.press('Escape'); await hasta(s.page, () => document.getElementById('shEq').hidden);

    // 7. Fabián Barbosa (Equipos Bogotá): ve solo los equipos de Bogotá.
    await cambiarCorreoS('equipos.fabian.barbosa@example.com');
    await tocar(s.page, '.tab[data-vista="equipos"]');
    await tocar(s.page, '#eqSecciones [data-sec="equipos"]');
    log('Sedes Fabián Barbosa (Equipos Bogotá): ve solo «Solo tu sede: Bogotá» y los 12 equipos activos de Bogotá (DEMO-0001 a DEMO-0012)',
      (await texto(s.page, '#rolTop')) === 'Encargado de equipos · Bogotá'
      && await hasta(s.page, () => {
        const ser = [...document.querySelectorAll('#eqContenido .card.eq-card .card-title small')].map(x => x.textContent.trim()).sort();
        return /Solo tu sede: Bogotá/.test(document.getElementById('eqContenido').textContent) && ser.length === 12 && ser.includes('DEMO-0001') && !ser.some(x => /DEMO-001[4-9]|DEMO-002/.test(x));
      }), JSON.stringify(await serialesEq()));
    await s.page.screenshot({ path: path.join(CAPTURAS, '57-fabian-equipos-bogota.png'), fullPage: true });

    // 8. Ángel Ortiz (Soporte): ve las 3 sedes (21 activos), filtro por sede y «Cómo está cada sede».
    await cambiarCorreoS('soporte.angel.ortiz@example.com');
    await tocar(s.page, '.tab[data-vista="equipos"]');
    await tocar(s.page, '#eqSecciones [data-sec="equipos"]');
    log('Sedes Ángel Ortiz (Soporte): ve los 21 equipos de las 3 sedes, filtro por sede y «Cómo está cada sede»',
      await hasta(s.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length === 21
        && [...(document.querySelector('#eqContenido select[data-sede-sel]')?.options || [])].map(o => o.value).join(',') === 'todas,Bogotá,Riohacha,Guamal'
        && /Cómo está cada sede/.test(document.getElementById('eqContenido').textContent)));
    await s.page.screenshot({ path: path.join(CAPTURAS, '58-angel-soporte-todas-sedes.png'), fullPage: true });

    // 9. Daniela Gómez (Bodega Riohacha): abre filtrada en Riohacha y ve las 3 bodegas.
    await cambiarCorreoS('asistente.riohacha.daniela.gomez@example.com');
    await tocar(s.page, '.tab[data-vista="inventario"]');
    log('Sedes Daniela Gómez (Bodega Riohacha): abre filtrada en Riohacha y puede ver las 3 bodegas',
      (await texto(s.page, '#rolTop')) === 'Bodega · Riohacha'
      && await hasta(s.page, () => document.querySelector('#invContenido select[data-sub-sel="bodHacer"]')?.value === 'Riohacha'));
    await tocar(s.page, '#invSecciones [data-sec="existencias"]');
    log('Sedes Daniela Gómez: Existencias abre en Riohacha (19 artículos) y «Todas las bodegas» muestra los 27 de las 3 bodegas',
      await hasta(s.page, () => document.querySelector('#invContenido select[data-sub-sel="bodega"]')?.value === 'Riohacha' && document.querySelectorAll('#invContenido .card.art').length === 19));
    await s.page.screenshot({ path: path.join(CAPTURAS, '59-daniela-bodega-riohacha.png'), fullPage: true });
    await s.page.selectOption('#invContenido select[data-sub-sel="bodega"]', 'todas');
    log('Sedes Daniela Gómez: al tocar «Todas las bodegas» ve los 27 artículos (Riohacha, Guamal y Bogotá)',
      await hasta(s.page, () => document.querySelectorAll('#invContenido .card.art').length === 27));

    // 10. Jefe traslada un equipo de sede («Cambiar de sede») y deja línea en el historial.
    await cambiarCorreoS('jefe.carolina.castillo@example.com');
    await tocar(s.page, '.tab[data-vista="equipos"]');
    await tocar(s.page, '#eqSecciones [data-sec="equipos"]');
    await s.page.click('#eqContenido .card[data-id="eq-018"]'); await s.page.waitForSelector('#shEq:not([hidden])');
    await s.page.click('#eqCampos [data-accion="cambiarsede"]');
    await hasta(s.page, () => !!document.getElementById('ehSede'));
    await s.page.selectOption('#ehSede', 'Guamal');
    await s.page.click('#eqPrimario');
    log('Sedes Jefe: «Cambiar de sede» pasa el equipo DEMO-0018 de Riohacha a Guamal con línea en el historial',
      await hasta(s.page, () => {
        const e = JSON.parse(localStorage.getItem('__fb_datos')).equipos['eq-018'];
        return e.sede === 'Guamal' && /Riohacha a Guamal/.test(e.historial[e.historial.length - 1].nota);
      }));

    log('Sedes (Fase 1): sin errores de consola', s.errores.length === 0, s.errores.join(' | '));
    await s.ctx.close();
  }

  console.log('10. Fase 2: revisión rápida, desplegables y Equipos más simple');
  {
    const f2 = await telefono();
    await f2.page.goto(URL);
    await entrar(f2.page, 'jefe'); await datosListos(f2.page);

    // 10.1 Revisión rápida en salida y llegada (Todo bien / Limpiar / contador — Conductor del ABC 123)
    await cambiar(f2.page, 'conductor');
    await tocar(f2.page, '.tab[data-vista="vehiculos"]');
    await tocar(f2.page, '#vehSecciones [data-sec="carros"]');
    await f2.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]');
    await f2.page.waitForSelector('#shVeh:not([hidden])');
    await f2.page.click('#veCampos [data-accion="salida"]');
    await hasta(f2.page, () => !!document.querySelector('#veCampos [data-accion="revtodo"]'));
    log('Fase 2 revisión salida: empieza con «Faltan 15 de 15 puntos» y trae los botones «Todo bien» y «Limpiar»',
      await hasta(f2.page, () => /Faltan 15 de 15 puntos/.test(document.getElementById('vsFalta').textContent)
        && !!document.querySelector('#veCampos [data-accion="revtodo"]')
        && !!document.querySelector('#veCampos [data-accion="revlimpiar"]')));
    await f2.page.click('#veCampos [data-accion="revtodo"]');
    log('Fase 2 revisión salida: «Todo bien» marca los 15 puntos en Bien y actualiza el contador',
      await hasta(f2.page, () => document.querySelectorAll('#veCampos input[name^="vr_"][value="bien"]:checked').length === 15
        && /Los 15 puntos de la revisión están marcados/.test(document.getElementById('vsFalta').textContent)));
    await f2.page.check('#veCampos input[name="vr_frenos"][value="mal"]', { force: true });
    log('Fase 2 revisión salida: después de «Todo bien», cambiar frenos a Mal muestra el aviso «Este carro no debe salir»',
      await hasta(f2.page, () => /Este carro no debe salir/.test(document.getElementById('vsAlerta').textContent)));
    await f2.page.click('#veCampos [data-accion="revlimpiar"]');
    log('Fase 2 revisión salida: «Limpiar» desmarca los 15 puntos, quita el aviso y vuelve a «Faltan 15 de 15 puntos»',
      await hasta(f2.page, () => document.querySelectorAll('#veCampos input[name^="vr_"]:checked').length === 0
        && /Faltan 15 de 15 puntos/.test(document.getElementById('vsFalta').textContent)
        && !/Este carro no debe salir/.test(document.getElementById('vsAlerta').textContent)));
    // Registrar salida para probar los mismos botones en la llegada
    await f2.page.fill('#vsKm', '45210');
    const IMG2 = path.join(RAIZ, 'iconos', 'control-512.png');
    for (const k of ['frente', 'atras', 'izquierda', 'derecha', 'llantas']) await f2.page.setInputFiles('#vf_' + k, IMG2);
    await hasta(f2.page, () => [...document.querySelectorAll('#veCampos .fotos-grid img')].every(i => !i.hidden));
    await f2.page.click('#veCampos [data-accion="revtodo"]');
    await f2.page.click('#vePrimario');
    await hasta(f2.page, () => document.getElementById('shVeh').hidden);
    await f2.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]');
    await f2.page.waitForSelector('#shVeh:not([hidden])');
    await f2.page.click('#veCampos [data-accion="llegada"]');
    await hasta(f2.page, () => !!document.querySelector('#veCampos [data-accion="revtodo"]'));
    log('Fase 2 revisión llegada: también trae «Todo bien», «Limpiar» y el contador de 15 puntos',
      await hasta(f2.page, () => /Faltan 15 de 15 puntos/.test(document.getElementById('vsFalta').textContent)));
    await f2.page.click('#veCampos [data-accion="revtodo"]');
    const lleBien = await hasta(f2.page, () => document.querySelectorAll('#veCampos input[name^="vr_"][value="bien"]:checked').length === 15
      && /Los 15 puntos de la revisión están marcados/.test(document.getElementById('vsFalta').textContent));
    await f2.page.click('#veCampos [data-accion="revlimpiar"]');
    const lleLimp = await hasta(f2.page, () => document.querySelectorAll('#veCampos input[name^="vr_"]:checked').length === 0
      && /Faltan 15 de 15 puntos/.test(document.getElementById('vsFalta').textContent));
    log('Fase 2 revisión llegada: «Todo bien» marca los 15 y «Limpiar» los desmarca', lleBien && lleLimp);
    await f2.page.keyboard.press('Escape');
    if (await visible(f2.page, '#cfSi')) await f2.page.click('#cfSi');
    await hasta(f2.page, () => document.getElementById('shVeh').hidden);

    // 10.2 Desplegables con buscador unificados en Vehículos e Inventario — Jefe
    await cambiar(f2.page, 'jefe');
    await tocar(f2.page, '.tab[data-vista="vehiculos"]');
    await tocar(f2.page, '#vehSecciones [data-sec="carros"]');
    log('Fase 2/K desplegables Vehículos: el filtro de carros (5 opciones) y el historial (7 opciones) usan el desplegable con buscador',
      await f2.page.evaluate(() => !document.querySelector('#vehContenido details.filtro-desp') && document.querySelectorAll('#vehContenido select[data-filtroveh-sel] option').length === 5 && !!document.getElementById('vehEstadoSel-combo')));
    await f2.page.click('#vehContenido [data-accion="ver"][data-id="ve-abc123"]');
    await f2.page.waitForSelector('#shVeh:not([hidden])');
    const histSum = await texto(f2.page, '#vehHistMostrarSel-combo');
    await f2.page.focus('#vehHistMostrarSel-combo');
    await f2.page.keyboard.press('Enter');
    await f2.page.waitForSelector('.combo-panel [role="option"]');
    const histAbrio = await f2.page.evaluate(() => document.getElementById('vehHistMostrarSel-combo')?.getAttribute('aria-expanded') === 'true' && !!document.querySelector('.combo-panel'));
    await f2.page.evaluate(() => { const op = [...document.querySelectorAll('.combo-panel [role="option"]')].find(x => /Combustible/i.test(x.textContent)); if (op) op.click(); });
    const histElegido = await hasta(f2.page, () => document.getElementById('vehHistMostrarSel')?.value === 'combustible' && /Combustible/.test(document.getElementById('vehHistMostrarSel-combo')?.textContent || ''));
    log('Fase 2/K desplegables Vehículos: historial abre con teclado, al escoger actualiza el botón a «Combustible»',
      /Todo/.test(histSum) && histAbrio && histElegido, `${histSum} | ${histAbrio} | ${histElegido}`);
    await f2.page.keyboard.press('Escape'); await hasta(f2.page, () => document.getElementById('shVeh').hidden);

    await tocar(f2.page, '.tab[data-vista="inventario"]');
    await tocar(f2.page, '#invSecciones [data-sec="existencias"]');
    log('Fase 2/K desplegables Inventario: Existencias trae desplegables «Todas las categorías» y «Todas las bodegas» (4 opciones)',
      await hasta(f2.page, () => /Todas las categorías/.test(document.getElementById('invCatSel-combo')?.textContent || '')
        && document.querySelectorAll('#invContenido select[data-sub-sel="bodega"] option').length === 4
        && !!document.getElementById('invSub-bodega-combo')));
    await elegirFiltro(f2.page, '#invContenido', '.chip[data-sub="categoria"][data-val="EPP"]');
    log('Fase 2/K desplegables Inventario: escoger «EPP» filtra los artículos y el desplegable muestra «EPP»',
      await hasta(f2.page, () => document.getElementById('invCatSel')?.value === 'EPP'
        && /EPP/.test(document.getElementById('invCatSel-combo')?.textContent || '')
        && document.querySelectorAll('#invContenido .card.art').length >= 1
        && [...document.querySelectorAll('#invContenido .card.art')].every(c => /EPP/.test(c.textContent))));
    await elegirFiltro(f2.page, '#invContenido', '.chip[data-sub="categoria"][data-val="todas"]');
    await tocar(f2.page, '#invSecciones [data-sec="compras"]');
    log('Fase 2/K desplegables Inventario: Compras (5 estados) usa desplegable «En curso» y bodegas (4 opciones) también',
      await hasta(f2.page, () => document.getElementById('invComEstSel')?.value === 'curso'
        && /En curso/.test(document.getElementById('invComEstSel-combo')?.textContent || '')
        && document.querySelectorAll('#invContenido select[data-sub-sel="bodCom"] option').length === 4));

    // 10.3 Equipos más simple (Encargado de equipos: código grande, estado, sede, quién lo tiene, Entregar / Recibir y «Más»)
    await cambiar(f2.page, 'equipos');
    await tocar(f2.page, '.tab[data-vista="equipos"]');
    await tocar(f2.page, '#eqSecciones [data-sec="equipos"]');
    await hasta(f2.page, () => document.querySelectorAll('#eqContenido .card.eq-card').length >= 12);
    log('Fase 2 Equipos: código grande (≥ 18 px), estado, sede, quién lo tiene, «Entregar» en bodega, «Recibir» en asignado y menú «Más»',
      await f2.page.evaluate(() => {
        const bod = document.querySelector('#eqContenido .card.eq-card[data-id="eq-007"]');
        const asig = document.querySelector('#eqContenido .card.eq-card[data-id="eq-001"]');
        const tam = bod ? parseFloat(getComputedStyle(bod.querySelector('.card-title small')).fontSize) : 0;
        return !!bod && !!asig && tam >= 18
          && /DEMO-0007/.test(bod.textContent) && /En bodega/.test(bod.textContent) && /Sede Bogotá/.test(bod.textContent)
          && !!bod.querySelector('[data-accion="entregar"][data-id="eq-007"]')
          && !!bod.querySelector('details.menu-mas summary')
          && /DEMO-0001/.test(asig.textContent) && /Asignado/.test(asig.textContent) && /Jorge Ibarra/.test(asig.textContent)
          && !!asig.querySelector('[data-accion="devolver"]')
          && !!asig.querySelector('details.menu-mas summary');
      }));
    await f2.page.screenshot({ path: path.join(CAPTURAS, '60-equipos-tarjetas-simples.png'), fullPage: true });
    await f2.page.click('#eqContenido .card.eq-card[data-id="eq-007"] [data-accion="entregar"]');
    log('Fase 2 Equipos: «Entregar» en la tarjeta abre el acta con ese equipo marcado',
      await hasta(f2.page, () => !document.getElementById('shEq').hidden && document.getElementById('ehEq_eq-007')?.checked === true));
    await f2.page.keyboard.press('Escape');
    if (await visible(f2.page, '#cfSi')) await f2.page.click('#cfSi');
    await hasta(f2.page, () => document.getElementById('shEq').hidden);
    await f2.page.click('#eqContenido .card.eq-card[data-id="eq-001"] [data-accion="devolver"]');
    log('Fase 2 Equipos: «Recibir» en un equipo asignado abre la devolución con esa persona',
      await hasta(f2.page, () => !document.getElementById('shEq').hidden && !!document.getElementById('ehEqD_eq-001')));
    await f2.page.keyboard.press('Escape');
    if (await visible(f2.page, '#cfSi')) await f2.page.click('#cfSi');
    await hasta(f2.page, () => document.getElementById('shEq').hidden);
    await f2.page.click('#eqContenido .card.eq-card[data-id="eq-007"] details.menu-mas summary');
    log('Fase 2 Equipos: el menú «Más» para el Encargado trae Hoja de vida, Compra y garantía y Pedir la baja',
      await hasta(f2.page, () => {
        const m = document.querySelector('#eqContenido .card.eq-card[data-id="eq-007"] details.menu-mas');
        return m && m.open && !!m.querySelector('[data-accion="ver"]') && !!m.querySelector('[data-accion="datoscompra"]') && !!m.querySelector('[data-accion="pedirbaja"]');
      }));
    await f2.page.keyboard.press('Escape');
    log('Fase 2 Equipos: Escape cierra el menú «Más» y no abre ni cierra nada más',
      await hasta(f2.page, () => document.querySelector('#eqContenido .card.eq-card[data-id="eq-007"] details.menu-mas').open === false));
    await cambiar(f2.page, 'jefe');
    await tocar(f2.page, '.tab[data-vista="equipos"]');
    await tocar(f2.page, '#eqSecciones [data-sec="equipos"]');
    await f2.page.click('#eqContenido .card.eq-card[data-id="eq-007"] details.menu-mas summary');
    log('Fase 2 Equipos: el menú «Más» para la Jefe trae Hoja de vida y Cambiar de sede (sin Pedir la baja)',
      await hasta(f2.page, () => {
        const m = document.querySelector('#eqContenido .card.eq-card[data-id="eq-007"] details.menu-mas');
        return m && m.open && !!m.querySelector('[data-accion="ver"]') && !!m.querySelector('[data-accion="cambiarsede"]') && !m.querySelector('[data-accion="pedirbaja"]');
      }));
    await f2.page.keyboard.press('Escape');
    // 360 px sin desborde
    await f2.page.setViewportSize({ width: 360, height: 800 }); await esp(200);
    log('Fase 2: en 360 px Equipos con desplegable y tarjetas nuevas no se sale de la pantalla',
      await f2.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

    log('Fase 2: sin errores de consola', f2.errores.length === 0, f2.errores.join(' | '));
    await f2.ctx.close();
  }

  console.log('11. Fase 3: avisos y notificaciones por sede');
  {
    const f3 = await telefono();
    const cambiarCorreo3 = async correo => {
      await f3.page.click('#btnPersona'); await f3.page.waitForSelector('#shPersona:not([hidden])');
      await f3.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
      await f3.page.click(`#personaLista [data-correo="${correo}"]`);
      return hasta(f3.page, c => document.getElementById('shPersona').hidden && window.nube && window.nube.correo() === c && window.App && window.App.S.persona && window.App.S.persona.correo === c, correo);
    };
    const abrirCampana3 = async () => {
      await f3.page.click('#btnAvisos');
      await hasta(f3.page, () => !document.getElementById('shAvisos').hidden);
      const txt = await f3.page.evaluate(() => document.getElementById('avisosLista').textContent || '');
      await f3.page.keyboard.press('Escape');
      await hasta(f3.page, () => document.getElementById('shAvisos').hidden);
      return txt;
    };

    await f3.page.goto(URL);
    await entrar(f3.page, 'jefe'); await datosListos(f3.page);

    // Sembrar avisos de prueba para validar filtrado por sede en Bodega, Jefe, Transporte y Equipos.
    await f3.page.evaluate(async () => {
      const en = new Date().toISOString(), u = window.nube.uid();
      await window.nube.lote([
        ['set', 'avisos', 'av-f3-bod-bog', { para: 'asistente', titulo: 'Pedido F3 Bogotá', texto: 'Material para bodega Bogotá.', en, modulo: 'inventario', sede: 'Bogotá', leido: {}, deUid: u }],
        ['set', 'avisos', 'av-f3-bod-rio', { para: 'asistente', titulo: 'Pedido F3 Riohacha', texto: 'Material para bodega Riohacha.', en, modulo: 'inventario', sede: 'Riohacha', leido: {}, deUid: u }],
        ['set', 'avisos', 'av-f3-bod-gen', { para: 'asistente', titulo: 'Compra F3 general', texto: 'Compra para varias bodegas.', en, modulo: 'inventario', leido: {}, deUid: u }],
        ['set', 'avisos', 'av-f3-jef-bog', { para: 'jefe', titulo: 'Jefe F3 Bogotá', texto: 'Aviso de Bogotá para Jefe.', en, modulo: 'inventario', sede: 'Bogotá', leido: {}, deUid: u }],
        ['set', 'avisos', 'av-f3-jef-rio', { para: 'jefe', titulo: 'Jefe F3 Riohacha', texto: 'Aviso de Riohacha para Jefe.', en, modulo: 'inventario', sede: 'Riohacha', leido: {}, deUid: u }],
        ['set', 'avisos', 'av-f3-jef-gen', { para: 'jefe', titulo: 'Jefe F3 general', texto: 'Aviso general para Jefe.', en, modulo: 'inventario', leido: {}, deUid: u }],
        ['set', 'avisos', 'av-f3-veh-gua', { para: 'carros', titulo: 'Novedad F3 Guamal', texto: 'Novedad en el GHI 789 de Guamal.', en, modulo: 'vehiculos', sede: 'Guamal', leido: {}, deUid: u }],
        ['set', 'avisos', 'av-f3-eq-rio', { para: 'equipos', titulo: 'Tarea F3 Riohacha', texto: 'Mantenimiento DEMO-0014 en Riohacha.', en, modulo: 'equipos', sede: 'Riohacha', leido: {}, deUid: u }]
      ]);
    });

    // 11.1 Carolina (Jefe): ve los 3 avisos (Bogotá, Riohacha y general).
    await hasta(f3.page, () => ['av-f3-jef-bog', 'av-f3-jef-rio', 'av-f3-jef-gen'].every(id => window.App.S.datos.avisos.some(a => a.id === id)));
    const txtJefe = await abrirCampana3();
    log('Fase 3 campana Jefe (Carolina): muestra avisos de Bogotá, Riohacha y general (los 3)',
      /Jefe F3 Bogotá/.test(txtJefe) && /Jefe F3 Riohacha/.test(txtJefe) && /Jefe F3 general/.test(txtJefe), txtJefe.slice(0, 300));

    // 11.2 Daniela Gómez (Bodega Riohacha): NO ve el de Bogotá, SÍ ve el de Riohacha y el general; Inicio solo cuenta pedidos de Riohacha.
    await cambiarCorreo3('asistente.riohacha.daniela.gomez@example.com');
    await hasta(f3.page, () => window.App.S.llegaron.has('avisos') && window.App.S.llegaron.has('solicitudes') && window.App.S.llegaron.has('articulos') && document.getElementById('badgeAvisos').textContent === '4' && Number(document.querySelectorAll('#sumInicio .sum .num')[1]?.textContent) === window.Inventario.resumen().porEntregar && window.Inventario.resumen().porEntregar > 0);
    const antesEnt = await cifra(f3.page, 'sumInicio', 1);
    const badgeDaniAntes = await texto(f3.page, '#badgeAvisos');
    const txtDani = await abrirCampana3();
    log('Fase 3 campana Daniela (Bodega Riohacha): NO muestra el aviso de Bogotá y SÍ muestra el de Riohacha y el general',
      !/Pedido F3 Bogotá/.test(txtDani) && /Pedido F3 Riohacha/.test(txtDani) && /Compra F3 general/.test(txtDani) && Number(badgeDaniAntes) === 4,
      `badge=${badgeDaniAntes} | ${txtDani.slice(0, 300)}`);

    // Tarjeta de Inicio de Daniela («Pedidos de material por entregar»): un pedido de Bogotá NO le cuenta; uno de Riohacha SÍ.
    await f3.page.evaluate(async () => {
      const base = { articuloId: 'ar-001', articulo: 'Botas de seguridad talla 40', cantidad: 1, pide: 'Prueba F3', pideRol: 'colaborador', paraQue: 'Prueba', proyecto: 'Oficina', estado: 'pendiente', fecha: new Date().toISOString(), entregadaPor: '', fechaEntrega: '', motivo: '', pideUid: window.nube.uid(), pideCorreo: window.nube.correo() };
      await window.nube.lote([['set', 'solicitudes', 'so-f3-bog', Object.assign({}, base, { bodega: 'Bogotá' })]]);
    });
    await esp(250);
    const trasBog = await cifra(f3.page, 'sumInicio', 1);
    await f3.page.evaluate(async () => {
      const base = { articuloId: 'ar-001', articulo: 'Botas de seguridad talla 40', cantidad: 1, pide: 'Prueba F3', pideRol: 'colaborador', paraQue: 'Prueba', proyecto: 'Oficina', estado: 'pendiente', fecha: new Date().toISOString(), entregadaPor: '', fechaEntrega: '', motivo: '', pideUid: window.nube.uid(), pideCorreo: window.nube.correo() };
      await window.nube.lote([['set', 'solicitudes', 'so-f3-rio', Object.assign({}, base, { bodega: 'Riohacha' })]]);
    });
    await hasta(f3.page, n => Number(document.querySelectorAll('#sumInicio .sum .num')[1]?.textContent) === n, antesEnt + 1);
    const trasRio = await cifra(f3.page, 'sumInicio', 1);
    log('Fase 3 Inicio Daniela (Bodega Riohacha): un pedido pendiente de Bogotá no le cuenta y uno de Riohacha sí le suma 1',
      antesEnt < 6 && trasBog === antesEnt && trasRio === antesEnt + 1, `antes=${antesEnt}, trasBog=${trasBog}, trasRio=${trasRio}`);

    // 11.3 Pedir material desde la UI guarda la sede en el aviso creado.
    await tocar(f3.page, '.tab[data-vista="inventario"]');
    await f3.page.click('#btnPedirMaterial');
    await hasta(f3.page, () => !document.getElementById('shAccion').hidden && !!document.getElementById('acBod'));
    await f3.page.selectOption('#acBod', 'Guamal');
    await f3.page.fill('#acCant', '1');
    await f3.page.fill('#acPara', 'Prueba sede aviso Guamal');
    await f3.page.click('#acPrimario');
    log('Fase 3 pedir material para Guamal crea el aviso con sede Guamal (para Bodega de Guamal)',
      await hasta(f3.page, () => {
        const d = JSON.parse(localStorage.getItem('__fb_datos'));
        return Object.values(d.avisos).some(a => a.para === 'asistente' && a.modulo === 'inventario' && a.sede === 'Guamal' && /bodega de Guamal/.test(a.texto));
      }));

    // 11.4 Transporte: novedad de un carro de Guamal le sale a Edwin (Guamal) y a Wilson (todasSedes), NO a Ana (Riohacha).
    await cambiarCorreo3('carros.guamal.edwin.castano@example.com');
    const txtEdwin = await abrirCampana3();
    log('Fase 3 campana Edwin Castaño (Transporte Guamal): ve la novedad de Guamal y NO el SOAT de Bogotá (av-003)',
      /Novedad F3 Guamal/.test(txtEdwin) && !/ABC 123/.test(txtEdwin), txtEdwin.slice(0, 300));

    await cambiarCorreo3('carros.riohacha.ana.fuentes@example.com');
    const txtAna = await abrirCampana3();
    log('Fase 3 campana Ana Fuentes (Transporte Riohacha): NO ve la novedad de Guamal ni el SOAT de Bogotá',
      !/Novedad F3 Guamal/.test(txtAna) && !/ABC 123/.test(txtAna), txtAna.slice(0, 300));

    await cambiarCorreo3('carros.wilson.munoz@example.com');
    const txtWilson = await abrirCampana3();
    log('Fase 3 campana Wilson Muñoz (Transporte todasSedes): ve tanto la novedad de Guamal como el SOAT de Bogotá',
      /Novedad F3 Guamal/.test(txtWilson) && /ABC 123/.test(txtWilson), txtWilson.slice(0, 300));

    // 11.5 Equipos: tarea de Riohacha le sale a Kevin y NO a Mónica; Recibidos de Bogotá (av-009) no le sale a ninguno de los dos.
    await cambiarCorreo3('equipos.riohacha.kevin.solano@example.com');
    const txtKevin = await abrirCampana3();
    log('Fase 3 campana Kevin Solano (Equipos Riohacha): ve la tarea de Riohacha y NO los equipos de Bogotá (av-009)',
      /Tarea F3 Riohacha/.test(txtKevin) && !/DEMO-0010/.test(txtKevin), txtKevin.slice(0, 300));

    await cambiarCorreo3('equipos.guamal.monica.rangel@example.com');
    const txtMonica = await abrirCampana3();
    log('Fase 3 campana Mónica Rangel (Equipos Guamal): NO ve la tarea de Riohacha ni los equipos de Bogotá',
      !/Tarea F3 Riohacha/.test(txtMonica) && !/DEMO-0010/.test(txtMonica), txtMonica.slice(0, 300));

    log('Fase 3: sin errores de consola', f3.errores.length === 0, f3.errores.join(' | '));
    await f3.ctx.close();
  }

  console.log('10. Informes (Vehículos)');
  {
    const inf = await telefono({ ancho: 960 });
    const cambiarInf = async correo => {
      await inf.page.click('#btnPersona'); await inf.page.waitForSelector('#shPersona:not([hidden])');
      await inf.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
      await inf.page.click(`#personaLista [data-correo="${correo}"]`);
      return hasta(inf.page, c => document.getElementById('shPersona').hidden && window.nube && window.nube.correo() === c && window.App && window.App.S.persona && window.App.S.persona.correo === c, correo);
    };
    const irVeh = async sec => {
      await tocar(inf.page, '.tab[data-vista="vehiculos"]');
      await hasta(inf.page, () => !document.getElementById('vVehiculos').hidden && window.App.S.llegaron.has('vehiculos'));
      if (sec) {
        await tocar(inf.page, `#vehSecciones [data-sec="${sec}"]`);
        await esp(200);
      }
    };

    await inf.page.goto(URL);
    await entrar(inf.page, 'jefe'); await datosListos(inf.page);

    // 10.1 Cálculo de períodos en hora de Colombia (miércoles y jueves fingidos + borde UTC-5)
    const pers = await inf.page.evaluate(() => ({
      mier: window.Informes.periodo('semana', '2026-12-09'),
      mierUtcNoche: window.Informes.periodo('semana', '2026-12-10T03:00:00.000Z'), // 22:00 del miércoles 9 en Colombia
      jue: window.Informes.periodo('semana', '2026-12-10'),
      jueUtcManana: window.Informes.periodo('semana', '2026-12-10T14:00:00.000Z'), // 09:00 del jueves 10 en Colombia
      semAntMier: window.Informes.periodo('semanaAnt', '2026-12-09'),
      semAntJue: window.Informes.periodo('semanaAnt', '2026-12-10'),
      mes: window.Informes.periodo('mes', '2026-12-10'),
      mesAnt: window.Informes.periodo('mesAnt', '2026-12-10'),
      tres: window.Informes.periodo('tres', '2026-12-10'),
      fechas: window.Informes.periodo('fechas', '2026-12-10', '2026-11-15', '2026-11-20')
    }));
    log('Informes.periodo: en miércoles (2026-12-09 y 10T03:00Z en Colombia) toma del miércoles anterior al martes (2 al 8 dic), cerrada y con anterior del 25 nov al 1 dic',
      pers.mier.desde === '2026-12-02' && pers.mier.hasta === '2026-12-08' && pers.mier.enCurso === false
      && pers.mier.anterior.desde === '2026-11-25' && pers.mier.anterior.hasta === '2026-12-01'
      && /miércoles 2 al martes 8 de diciembre de 2026$/.test(pers.mier.etiqueta)
      && pers.mierUtcNoche.desde === '2026-12-02' && pers.mierUtcNoche.hasta === '2026-12-08' && pers.mierUtcNoche.enCurso === false,
      JSON.stringify([pers.mier, pers.mierUtcNoche]));
    log('Informes.periodo: en jueves (2026-12-10 y 10T14:00Z) toma del miércoles 9 al jueves 10 con «(semana en curso, hasta hoy)» y anterior 7-8 dic',
      pers.jue.desde === '2026-12-09' && pers.jue.hasta === '2026-12-10' && pers.jue.enCurso === true
      && /\(semana en curso, hasta hoy\)/.test(pers.jue.etiqueta)
      && pers.jue.anterior.desde === '2026-12-07' && pers.jue.anterior.hasta === '2026-12-08'
      && pers.jueUtcManana.desde === '2026-12-09' && pers.jueUtcManana.hasta === '2026-12-10',
      JSON.stringify([pers.jue, pers.jueUtcManana]));
    log('Informes.periodo: semanaAnt, mes, mesAnt, tres y fechas calculan bien sus rangos',
      pers.semAntMier.desde === '2026-11-25' && pers.semAntMier.hasta === '2026-12-01'
      && pers.semAntJue.desde === '2026-12-02' && pers.semAntJue.hasta === '2026-12-08'
      && pers.mes.desde === '2026-12-01' && pers.mes.hasta === '2026-12-10'
      && pers.mesAnt.desde === '2026-11-01' && pers.mesAnt.hasta === '2026-11-30'
      && pers.tres.desde === '2026-09-10' && pers.tres.hasta === '2026-12-10'
      && pers.fechas.desde === '2026-11-15' && pers.fechas.hasta === '2026-11-20' && pers.fechas.anterior.desde === '2026-11-09' && pers.fechas.anterior.hasta === '2026-11-14',
      JSON.stringify(pers));

    // 10.2 Quién ve el botón «Informe»: Jefe, Gerente, Ana (Transporte Riohacha) y Wilson (todasSedes) sí; Hernán (Conductor) y Consulta no.
    await irVeh('carros');
    log('Informes Vehículos: la Jefe ve el botón «Informe» junto a «Descargar base de datos»',
      await hasta(inf.page, () => !!document.querySelector('#vehContenido .acciones-inv [data-xbd="bajar"]') && !!document.querySelector('#vehContenido .acciones-inv [data-accion="informe"]')));

    await cambiarInf('conductor.riohacha.hernan.brito@example.com');
    await irVeh('carros');
    log('Informes Vehículos: Hernán Brito (Conductor) NO ve el botón «Informe»',
      !(await inf.page.$('#vehContenido [data-accion="informe"]')));

    await cambiarInf('consulta.revisor.fiscal@example.com');
    await irVeh('carros');
    log('Informes Vehículos: Consulta (Revisor Fiscal) NO ve el botón «Informe»',
      !(await inf.page.$('#vehContenido [data-accion="informe"]')));

    await cambiarInf('gerente.oscar.munoz@example.com');
    await irVeh('resumen');
    log('Informes Vehículos: Oscar Muñoz (Gerente) SÍ ve el botón «Informe»',
      await hasta(inf.page, () => !!document.querySelector('#vehContenido [data-accion="informe"]')));

    // 10.3 Ana Fuentes (Transporte, Riohacha): ve el botón y su informe solo trae carros de Riohacha
    await cambiarInf('carros.riohacha.ana.fuentes@example.com');
    await irVeh('carros');
    log('Informes Vehículos: Ana Fuentes (Transporte Riohacha) SÍ ve el botón «Informe»',
      await hasta(inf.page, () => !!document.querySelector('#vehContenido [data-accion="informe"]')));
    await inf.page.click('#vehContenido [data-accion="informe"]');
    await hasta(inf.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo [data-inf="ver"]'));
    log('Informes Vehículos: la ventana de Ana muestra «Solo tu sede: Riohacha» (sin selector de sedes)',
      await inf.page.evaluate(() => /Solo tu sede: Riohacha/.test(document.getElementById('infCuerpo').textContent) && !document.querySelector('#infCuerpo [data-inf-sede], #infCuerpo select[data-inf-sedesel]')));
    await inf.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(inf.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const txtAnaInf = await inf.page.evaluate(() => document.querySelector('#infCuerpo .inf-doc').textContent);
    log('Informes Vehículos: el informe de Ana solo trae carros de Riohacha (DEF 456, JKL 012, PQR 678) y ninguno de Bogotá o Guamal',
      /Sede Riohacha/.test(txtAnaInf) && /DEF 456/.test(txtAnaInf) && /JKL 012/.test(txtAnaInf) && /PQR 678/.test(txtAnaInf)
      && !/ABC 123|MNO 345|GHI 789|STU 901|Bogotá|Guamal/.test(txtAnaInf), txtAnaInf.slice(0, 400));
    await inf.page.screenshot({ path: path.join(CAPTURAS, '72-informe-vehiculos-ana-riohacha.png'), fullPage: true });
    await inf.page.keyboard.press('Escape');
    await hasta(inf.page, () => document.getElementById('shInforme').hidden);

    // 10.4 Wilson Muñoz (Transporte, todasSedes): ventana de período, informe completo de las 3 sedes, Excel e impresión
    await cambiarInf('carros.wilson.munoz@example.com');
    await irVeh('carros');
    log('Informes Vehículos: Wilson Muñoz (Transporte todasSedes) SÍ ve el botón «Informe»',
      await hasta(inf.page, () => !!document.querySelector('#vehContenido [data-accion="informe"]')));
    await inf.page.click('#vehContenido [data-accion="informe"]');
    await hasta(inf.page, () => !document.getElementById('shInforme').hidden && document.querySelectorAll('#infCuerpo select[data-inf-sedesel] option').length === 4);
    await inf.page.screenshot({ path: path.join(CAPTURAS, '70-ventana-informe.png'), fullPage: true });
    await inf.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(inf.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const estWilson = await inf.page.evaluate(() => {
      const doc = document.querySelector('#infCuerpo .inf-doc');
      const txt = doc.textContent;
      const svgs = [...doc.querySelectorAll('svg.inf-svg')];
      return {
        logo: !!doc.querySelector('img.inf-logo'),
        demo: /Datos de ejemplo/.test(txt),
        quien: /Wilson Muñoz/.test(txt),
        todas: /Todas las sedes/.test(txt),
        resumen: doc.querySelectorAll('.inf-res-lista li').length,
        cifras: doc.querySelectorAll('.inf-cifra').length,
        flechas: /[▲▼=]/.test([...doc.querySelectorAll('.inf-cifra-c')].map(x => x.textContent).join(' ')),
        semaforos: doc.querySelectorAll('.inf-sem').length,
        graficas: svgs.length,
        grafAria: svgs.every(s => !!s.getAttribute('aria-label')),
        grafTablas: doc.querySelectorAll('.inf-graf-alt').length,
        hecho: /Lo que se hizo/.test(txt),
        alertas: doc.querySelectorAll('.inf-alerta').length,
        recs: doc.querySelectorAll('.inf-recs li').length,
        acuerdos: /Acuerdos de la reunión/.test(txt) && doc.querySelectorAll('.inf-acuerdos-tabla tbody tr').length === 5,
        anexoFilas: doc.querySelectorAll('.inf-anexo tbody tr').length,
        sedes3: /Bogotá/.test(txt) && /Riohacha/.test(txt) && /Guamal/.test(txt),
        placas7: ['ABC 123', 'MNO 345', 'DEF 456', 'JKL 012', 'PQR 678', 'GHI 789', 'STU 901'].every(p => txt.includes(p)),
        pie: /Generado con Control · datos de ejemplo/.test(txt)
      };
    });
    log('Informes Vehículos: el informe de Wilson trae las 10 partes completas, las 3 sedes, 7 carros, cifras con flechas y semáforo, ≥ 2 gráficas SVG accesibles con tabla alterna, alertas, recomendaciones y «Acuerdos de la reunión»',
      estWilson.logo && estWilson.demo && estWilson.quien && estWilson.todas && estWilson.resumen >= 3 && estWilson.cifras >= 4 && estWilson.cifras <= 8
      && estWilson.flechas && estWilson.semaforos === estWilson.cifras && estWilson.graficas >= 2 && estWilson.grafAria && estWilson.grafTablas === estWilson.graficas
      && estWilson.hecho && estWilson.alertas >= 1 && estWilson.recs >= 3 && estWilson.acuerdos && estWilson.anexoFilas === 7 && estWilson.sedes3 && estWilson.placas7 && estWilson.pie,
      JSON.stringify(estWilson));
    await inf.page.screenshot({ path: path.join(CAPTURAS, '71-informe-vehiculos-wilson.png'), fullPage: true });
    await inf.page.evaluate(() => { const sh = document.querySelector('#shInforme .sheet'); if (sh) sh.scrollTop = sh.scrollHeight; });
    await esp(150);
    await inf.page.screenshot({ path: path.join(CAPTURAS, '71b-informe-vehiculos-wilson-detalle.png'), fullPage: true });
    await inf.page.evaluate(() => { const sh = document.querySelector('#shInforme .sheet'); if (sh) sh.scrollTop = 0; });

    // Descargar Excel del informe y comprobar que trae la hoja «Resumen» y el detalle
    const [dlInf] = await Promise.all([
      inf.page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
      inf.page.click('#infCuerpo [data-inf="excel"]')
    ]);
    let hojasInf = [];
    if (dlInf) {
      const rutaInf = path.join(CAPTURAS, 'informe-vehiculos.xlsx');
      await dlInf.saveAs(rutaInf);
      hojasInf = await inf.page.evaluate(async b64 => {
        const E = await window.Excel.cargar(), wb = new E.Workbook();
        await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
        return wb.worksheets.map(ws => {
          const enc = ws.getRow(4), titulos = [];
          enc.eachCell(c => titulos.push(String(c.value)));
          return { nombre: ws.name, filas: Math.max(0, ws.rowCount - 4), titulos };
        });
      }, fs.readFileSync(rutaInf).toString('base64'));
    }
    log('Informes Vehículos: «Descargar Excel» baja un .xlsx con las hojas «Resumen», «Alertas y recomendaciones» y detalle',
      !!dlInf && /^Informe Vehiculos .*\.xlsx$/.test(dlInf.suggestedFilename())
      && hojasInf.some(h => h.nombre === 'Resumen' && h.filas >= 4 && h.titulos.includes('Semáforo'))
      && hojasInf.some(h => h.nombre === 'Alertas y recomendaciones')
      && hojasInf.some(h => h.nombre === 'Carros' && h.filas === 7),
      dlInf ? `${dlInf.suggestedFilename()} | ${JSON.stringify(hojasInf.map(h => [h.nombre, h.filas]))}` : 'sin descarga');

    // Modo impresión (print media): oculta barra de la app, pestañas y botones; muestra el informe A4
    await inf.page.evaluate(() => { window._printLlamado = 0; window.print = () => { window._printLlamado++; }; });
    await inf.page.click('#infCuerpo [data-inf="pdf"]');
    await inf.page.emulateMedia({ media: 'print' });
    await esp(200);
    const impEstado = await inf.page.evaluate(() => ({
      llamado: window._printLlamado,
      barraOculta: getComputedStyle(document.querySelector('header.top')).display === 'none',
      tabsOcultos: getComputedStyle(document.getElementById('tabs')).display === 'none',
      informeVisible: !!document.querySelector('#impresion .inf-doc') && getComputedStyle(document.getElementById('impresion')).display !== 'none'
    }));
    log('Informes Vehículos: en modo impresión no se ve la barra de la app ni las pestañas, y sí se ve el informe',
      impEstado.llamado === 1 && impEstado.barraOculta && impEstado.tabsOcultos && impEstado.informeVisible, JSON.stringify(impEstado));
    await inf.page.screenshot({ path: path.join(CAPTURAS, '75-informe-vehiculos-impresion.png'), fullPage: true });
    await inf.page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await inf.page.emulateMedia({ media: 'screen' });
    log('Informes Vehículos: al terminar la impresión se quita el contenedor #impresion',
      await inf.page.evaluate(() => !document.getElementById('impresion') && !document.body.classList.contains('imprimiendo')));

    // Tema oscuro y ancho de 360 px sin desborde
    await inf.page.emulateMedia({ colorScheme: 'dark' });
    await inf.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await esp(200);
    await inf.page.screenshot({ path: path.join(CAPTURAS, '73-informe-vehiculos-oscuro.png'), fullPage: true });
    await inf.page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await inf.page.emulateMedia({ colorScheme: 'light' });
    await inf.page.setViewportSize({ width: 360, height: 800 });
    await esp(250);
    log('Informes Vehículos: a 360 px el informe no se sale de la pantalla',
      await inf.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#shInforme .sheet').scrollWidth <= document.querySelector('#shInforme .sheet').clientWidth + 2));
    await inf.page.screenshot({ path: path.join(CAPTURAS, '74-informe-vehiculos-360px.png'), fullPage: true });

    log('Informes Vehículos: sin errores de consola ni salidas a internet', inf.errores.length === 0, inf.errores.join(' | '));
    await inf.ctx.close();
  }

  console.log('11. Informes (Inventario, Equipos, Reuniones y general)');
  {
    const inf2 = await telefono({ ancho: 960 });
    const cambiarInf2 = async correo => {
      await inf2.page.click('#btnPersona'); await inf2.page.waitForSelector('#shPersona:not([hidden])');
      await inf2.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
      await inf2.page.click(`#personaLista [data-correo="${correo}"]`);
      return hasta(inf2.page, c => document.getElementById('shPersona').hidden && window.nube && window.nube.correo() === c && window.App && window.App.S.persona && window.App.S.persona.correo === c, correo);
    };
    const irVista = async (vista, secSel, sec) => {
      await tocar(inf2.page, `.tab[data-vista="${vista}"]`);
      const idMap = { inicio: 'vInicio', inventario: 'vInventario', equipos: 'vEquipos', reuniones: 'vReuniones' };
      await hasta(inf2.page, ([id, v]) => !document.getElementById(id).hidden && (v === 'inicio' || window.App.S.llegaron.has(v)), [idMap[vista], vista]);
      if (secSel && sec) {
        const sel = `${secSel} [data-sec="${sec}"]`;
        if (await inf2.page.locator(sel).count()) { await tocar(inf2.page, sel); await esp(250); }
      } else {
        await esp(200);
      }
    };
    const cerrarInf = async () => {
      await inf2.page.keyboard.press('Escape');
      await hasta(inf2.page, () => document.getElementById('shInforme').hidden);
    };
    const revisar10 = () => inf2.page.evaluate(() => {
      const doc = document.querySelector('#infCuerpo .inf-doc');
      if (!doc) return null;
      const txt = doc.textContent;
      const svgs = [...doc.querySelectorAll('svg.inf-svg')];
      const cambios = [...doc.querySelectorAll('.inf-cifra-c')].map(x => x.textContent).join(' ');
      const recs = [...doc.querySelectorAll('.inf-recs li')];
      return {
        logo: !!doc.querySelector('img.inf-logo'),
        demo: /Datos de ejemplo/.test(txt),
        resumen: doc.querySelectorAll('.inf-res-lista li').length,
        cifras: doc.querySelectorAll('.inf-cifra').length,
        flechas: /[▲▼]/.test(cambios),
        semaforos: doc.querySelectorAll('.inf-sem').length,
        graficas: svgs.length,
        grafAria: svgs.every(s => !!s.getAttribute('aria-label')),
        grafTablas: doc.querySelectorAll('.inf-graf-alt').length,
        hecho: /Lo que se hizo/.test(txt),
        alertas: doc.querySelectorAll('.inf-alerta').length,
        recs: recs.length,
        recsPorque: recs.every(li => /Por qué:/.test(li.textContent)),
        acuerdos: /Acuerdos de la reunión/.test(txt) && doc.querySelectorAll('.inf-acuerdos-tabla tbody tr').length === 5,
        anexoFilas: doc.querySelectorAll('.inf-anexo tbody tr').length,
        pie: /Generado con Control · datos de ejemplo/.test(txt),
        txt
      };
    });
    const bajarExcelInf = async nombreArch => {
      const [dl] = await Promise.all([
        inf2.page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
        inf2.page.click('#infCuerpo [data-inf="excel"]')
      ]);
      if (!dl) return { dl: null, hojas: [] };
      const ruta = path.join(CAPTURAS, nombreArch);
      await dl.saveAs(ruta);
      const hojas = await inf2.page.evaluate(async b64 => {
        const E = await window.Excel.cargar(), wb = new E.Workbook();
        await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
        return wb.worksheets.map(ws => {
          const enc = ws.getRow(4), titulos = [];
          enc.eachCell(c => titulos.push(String(c.value)));
          return { nombre: ws.name, filas: Math.max(0, ws.rowCount - 4), titulos };
        });
      }, fs.readFileSync(ruta).toString('base64'));
      return { dl, hojas };
    };

    await inf2.page.goto(URL);
    await entrar(inf2.page, 'jefe'); await datosListos(inf2.page);

    // 11.1 Inventario: permisos, bodega por defecto, 10 partes y Excel
    await cambiarInf2('colaborador.yuliana.murcia@example.com');
    await irVista('inventario', '#invSecciones', 'existencias');
    log('Informes Inventario: un «Pide material» (Yuliana Murcia) NO ve el botón «Informe»',
      !(await inf2.page.$('#invContenido [data-accion="informe"]')));

    await cambiarInf2('consulta.revisor.fiscal@example.com');
    await irVista('inventario', '#invSecciones', 'resumen');
    log('Informes Inventario: Consulta (Solo ver) NO ve el botón «Informe»',
      !(await inf2.page.$('#invContenido [data-accion="informe"]')));

    for (const [correo, etq, sec] of [
      ['coordcompras.mauricio.giraldo@example.com', 'Mauricio Giraldo (Coordinador de compras)', 'resumen'],
      ['compras.fredy.torres@example.com', 'Fredy Torres (Compras)', 'resumen'],
      ['financiero.adriana.patino@example.com', 'Adriana Patiño (Financiero)', 'resumen'],
      ['gerente.oscar.munoz@example.com', 'Oscar Muñoz (Gerente)', 'resumen']
    ]) {
      await cambiarInf2(correo);
      await irVista('inventario', '#invSecciones', sec);
      log(`Informes Inventario: ${etq} SÍ ve el botón «Informe»`,
        await hasta(inf2.page, () => !!document.querySelector('#invContenido [data-accion="informe"]')));
    }

    // Daniela Gómez (Bodega Riohacha): ve el botón, abre con Riohacha por defecto y puede cambiar a Todas las bodegas
    await cambiarInf2('asistente.riohacha.daniela.gomez@example.com');
    await irVista('inventario', '#invSecciones', 'existencias');
    log('Informes Inventario: Daniela Gómez (Bodega Riohacha) SÍ ve el botón «Informe»',
      await hasta(inf2.page, () => !!document.querySelector('#invContenido [data-accion="informe"]')));
    await inf2.page.click('#invContenido [data-accion="informe"]');
    await hasta(inf2.page, () => !document.getElementById('shInforme').hidden && document.querySelectorAll('#infCuerpo select[data-inf-sedesel] option').length === 4);
    log('Informes Inventario: la ventana de Daniela (Bodega Riohacha) trae «Riohacha» marcada por defecto y deja escoger las 3 bodegas o «Todas»',
      await inf2.page.evaluate(() => document.querySelector('#infCuerpo select[data-inf-sedesel]')?.value === 'Riohacha'
        && document.querySelectorAll('#infCuerpo select[data-inf-sedesel] option').length === 4));
    await inf2.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(inf2.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const txtDaniRio = await inf2.page.evaluate(() => document.querySelector('#infCuerpo .inf-doc').textContent);
    log('Informes Inventario: el informe de Daniela en Riohacha trae «Bodega Riohacha» y solo artículos de Riohacha en el anexo',
      /Bodega Riohacha/.test(txtDaniRio) && await inf2.page.evaluate(() => {
        const filas = [...document.querySelectorAll('#infCuerpo .inf-anexo tbody tr')];
        return filas.length >= 5 && filas.every(tr => tr.children[1]?.textContent.trim() === 'Riohacha');
      }), txtDaniRio.slice(0, 300));
    // Cambia a Todas las bodegas y verifica el informe completo de Inventario + captura 76- y Excel
    await inf2.page.click('#infCuerpo [data-inf="volver"]');
    await hasta(inf2.page, () => !!document.querySelector('#infCuerpo select[data-inf-sedesel]'));
    await inf2.page.selectOption('#infCuerpo select[data-inf-sedesel]', 'Todas');
    await inf2.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(inf2.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const estInv = await revisar10();
    log('Informes Inventario: el informe completo trae las 10 partes, las 3 bodegas, flechas ▲/▼, semáforos, gráficas SVG accesibles, alertas, recomendaciones con «Por qué:» y acuerdos',
      !!estInv && estInv.logo && estInv.demo && estInv.resumen >= 3 && estInv.cifras >= 4 && estInv.cifras <= 8
      && estInv.flechas && estInv.semaforos === estInv.cifras && estInv.graficas >= 2 && estInv.grafAria && estInv.grafTablas === estInv.graficas
      && estInv.hecho && estInv.alertas >= 1 && estInv.recs >= 3 && estInv.recsPorque && estInv.acuerdos && estInv.anexoFilas === 27 && estInv.pie
      && /Todas las bodegas/.test(estInv.txt) && /Riohacha/.test(estInv.txt) && /Guamal/.test(estInv.txt) && /Bogotá/.test(estInv.txt),
      JSON.stringify(estInv && Object.assign({}, estInv, { txt: estInv.txt.slice(0, 200) })));
    await inf2.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '76-informe-inventario.png') });
    const exInv = await bajarExcelInf('informe-inventario.xlsx');
    log('Informes Inventario: «Descargar Excel» baja .xlsx con «Resumen», «Alertas y recomendaciones» y detalle',
      !!exInv.dl && /^Informe Inventario .*\.xlsx$/.test(exInv.dl.suggestedFilename())
      && exInv.hojas.some(h => h.nombre === 'Resumen' && h.filas >= 4 && h.titulos.includes('Semáforo'))
      && exInv.hojas.some(h => h.nombre === 'Alertas y recomendaciones')
      && exInv.hojas.some(h => h.nombre === 'Artículos' && h.filas === 27)
      && exInv.hojas.some(h => h.nombre === 'Movimientos')
      && exInv.hojas.some(h => h.nombre === 'Compras'),
      exInv.dl ? `${exInv.dl.suggestedFilename()} | ${JSON.stringify(exInv.hojas.map(h => [h.nombre, h.filas]))}` : 'sin descarga');
    await cerrarInf();

    // 11.2 Equipos: permisos, sede de Kevin (solo Riohacha), informe completo de 3 sedes y Excel
    await cambiarInf2('equipos.riohacha.kevin.solano@example.com');
    await irVista('equipos', '#eqSecciones', 'equipos');
    log('Informes Equipos: Kevin Solano (Equipos Riohacha) SÍ ve el botón «Informe»',
      await hasta(inf2.page, () => !!document.querySelector('#eqContenido [data-accion="informe"]')));
    await inf2.page.click('#eqContenido [data-accion="informe"]');
    await hasta(inf2.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo [data-inf="ver"]'));
    log('Informes Equipos: la ventana de Kevin muestra «Solo tu sede: Riohacha» (sin selector de sedes)',
      await inf2.page.evaluate(() => /Solo tu sede: Riohacha/.test(document.getElementById('infCuerpo').textContent) && !document.querySelector('#infCuerpo [data-inf-sede], #infCuerpo select[data-inf-sedesel]')));
    await inf2.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(inf2.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const txtKevin = await inf2.page.evaluate(() => document.querySelector('#infCuerpo .inf-doc').textContent);
    log('Informes Equipos: el informe de Kevin solo trae equipos de Riohacha (DEMO-0014..0018) y ninguno de Bogotá o Guamal',
      /Sede Riohacha/.test(txtKevin) && /DEMO-0014/.test(txtKevin) && /DEMO-0018/.test(txtKevin)
      && !/DEMO-0001|DEMO-0019|DEMO-0022|Bogotá|Guamal/.test(txtKevin), txtKevin.slice(0, 350));
    await inf2.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '77b-informe-equipos-kevin-riohacha.png') });
    await cerrarInf();

    await cambiarInf2('gerente.oscar.munoz@example.com');
    await irVista('equipos', '#eqSecciones', 'resumen');
    log('Informes Equipos: Oscar Muñoz (Gerente) SÍ ve el botón «Informe»',
      await hasta(inf2.page, () => !!document.querySelector('#eqContenido [data-accion="informe"]')));

    await cambiarInf2('soporte.angel.ortiz@example.com');
    await irVista('equipos', '#eqSecciones', 'equipos');
    log('Informes Equipos: Ángel Ortiz (Soporte, 3 sedes) SÍ ve el botón «Informe»',
      await hasta(inf2.page, () => !!document.querySelector('#eqContenido [data-accion="informe"]')));
    await inf2.page.click('#eqContenido [data-accion="informe"]');
    await hasta(inf2.page, () => !document.getElementById('shInforme').hidden && document.querySelectorAll('#infCuerpo select[data-inf-sedesel] option').length === 4);
    await inf2.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(inf2.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const estEq = await revisar10();
    log('Informes Equipos: el informe de Ángel (3 sedes) trae las 10 partes, 3 sedes, flechas ▲/▼, semáforos, gráficas SVG accesibles, alertas, recomendaciones con «Por qué:» y acuerdos',
      !!estEq && estEq.logo && estEq.demo && estEq.resumen >= 3 && estEq.cifras >= 4 && estEq.cifras <= 8
      && estEq.flechas && estEq.semaforos === estEq.cifras && estEq.graficas >= 2 && estEq.grafAria && estEq.grafTablas === estEq.graficas
      && estEq.hecho && estEq.alertas >= 1 && estEq.recs >= 3 && estEq.recsPorque && estEq.acuerdos && estEq.anexoFilas === 21 && estEq.pie
      && /Todas las sedes/.test(estEq.txt) && /Bogotá/.test(estEq.txt) && /Riohacha/.test(estEq.txt) && /Guamal/.test(estEq.txt),
      JSON.stringify(estEq && Object.assign({}, estEq, { txt: estEq.txt.slice(0, 200) })));
    await inf2.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '77-informe-equipos.png') });
    const exEq = await bajarExcelInf('informe-equipos.xlsx');
    log('Informes Equipos: «Descargar Excel» baja .xlsx con «Resumen», «Alertas y recomendaciones» y detalle',
      !!exEq.dl && /^Informe Equipos .*\.xlsx$/.test(exEq.dl.suggestedFilename())
      && exEq.hojas.some(h => h.nombre === 'Resumen' && h.filas >= 4 && h.titulos.includes('Semáforo'))
      && exEq.hojas.some(h => h.nombre === 'Alertas y recomendaciones')
      && exEq.hojas.some(h => h.nombre === 'Equipos' && h.filas === 23)
      && exEq.hojas.some(h => h.nombre === 'Equipos por sede' && h.filas === 3),
      exEq.dl ? `${exEq.dl.suggestedFilename()} | ${JSON.stringify(exEq.hojas.map(h => [h.nombre, h.filas]))}` : 'sin descarga');
    await cerrarInf();

    // 11.3 Reuniones: permisos, 10 partes y Excel
    for (const [correo, etq] of [
      ['profesional.margaret.pulido@example.com', 'Margaret Pulido (Profesional)'],
      ['logistica.elkin.bruno@example.com', 'Elkin Bruno (Logística)'],
      ['administrativo.paola.martinez@example.com', 'Paola Martínez (Administrativo sin extra)']
    ]) {
      await cambiarInf2(correo);
      await irVista('reuniones', '#reuSecciones', 'proximas');
      log(`Informes Reuniones: ${etq} NO ve el botón «Informe»`,
        !(await inf2.page.$('#reuContenido [data-accion="informe"]')));
    }

    await cambiarInf2('gerente.oscar.munoz@example.com');
    await irVista('reuniones', '#reuSecciones', 'resumen');
    log('Informes Reuniones: Oscar Muñoz (Gerente) SÍ ve el botón «Informe»',
      await hasta(inf2.page, () => !!document.querySelector('#reuContenido [data-accion="informe"]')));

    await cambiarInf2('administrativo.solanyi.surquira@example.com');
    await irVista('reuniones', '#reuSecciones', 'proximas');
    log('Informes Reuniones: Solanyi Surquira (Encargada de reuniones) SÍ ve el botón «Informe»',
      await hasta(inf2.page, () => !!document.querySelector('#reuContenido [data-accion="informe"]')));
    await inf2.page.click('#reuContenido [data-accion="informe"]');
    await hasta(inf2.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo [data-inf="ver"]'));
    log('Informes Reuniones: la ventana no muestra selector de sede',
      !(await inf2.page.$('#infCuerpo [data-inf-sede], #infCuerpo select[data-inf-sedesel]')) && !(await inf2.page.$('#infCuerpo .solo-sede')));
    await inf2.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(inf2.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const estReu = await revisar10();
    log('Informes Reuniones: el informe trae las 10 partes, flechas ▲/▼, semáforos, gráficas SVG accesibles, alertas, recomendaciones con «Por qué:», próximas reuniones y acuerdos',
      !!estReu && estReu.logo && estReu.demo && estReu.resumen >= 3 && estReu.cifras >= 4 && estReu.cifras <= 8
      && estReu.flechas && estReu.semaforos === estReu.cifras && estReu.graficas >= 2 && estReu.grafAria && estReu.grafTablas === estReu.graficas
      && estReu.hecho && estReu.alertas >= 1 && estReu.recs >= 3 && estReu.recsPorque && estReu.acuerdos && estReu.anexoFilas >= 4 && estReu.pie
      && /Comunidad Ejemplo Arroyo/.test(estReu.txt),
      JSON.stringify(estReu && Object.assign({}, estReu, { txt: estReu.txt.slice(0, 200) })));
    await inf2.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '78-informe-reuniones.png') });
    const exReu = await bajarExcelInf('informe-reuniones.xlsx');
    log('Informes Reuniones: «Descargar Excel» baja .xlsx con «Resumen», «Alertas y recomendaciones» y detalle',
      !!exReu.dl && /^Informe Reuniones .*\.xlsx$/.test(exReu.dl.suggestedFilename())
      && exReu.hojas.some(h => h.nombre === 'Resumen' && h.filas >= 4 && h.titulos.includes('Semáforo'))
      && exReu.hojas.some(h => h.nombre === 'Alertas y recomendaciones')
      && exReu.hojas.some(h => h.nombre === 'Reuniones' && h.filas >= 4)
      && exReu.hojas.some(h => h.nombre === 'Necesidades por tipo')
      && exReu.hojas.some(h => h.nombre === 'Próxima semana'),
      exReu.dl ? `${exReu.dl.suggestedFilename()} | ${JSON.stringify(exReu.hojas.map(h => [h.nombre, h.filas]))}` : 'sin descarga');
    await cerrarInf();

    // 11.4 Informe general en Inicio: permisos, 4 áreas, Excel «Resumen general» e impresión con salto por área
    for (const [correo, etq] of [
      ['carros.wilson.munoz@example.com', 'Wilson Muñoz (Transporte)'],
      ['asistente.riohacha.daniela.gomez@example.com', 'Daniela Gómez (Bodega)'],
      ['colaborador.yuliana.murcia@example.com', 'Yuliana Murcia (Colaborador)']
    ]) {
      await cambiarInf2(correo);
      await irVista('inicio');
      log(`Informe general (Inicio): ${etq} NO ve la tarjeta «Informe para la reunión del miércoles»`,
        await inf2.page.evaluate(() => document.getElementById('inicioInforme').hidden && !document.getElementById('btnInformeGeneral')));
    }

    await cambiarInf2('gerente.oscar.munoz@example.com');
    await irVista('inicio');
    log('Informe general (Inicio): Oscar Muñoz (Gerente) SÍ ve la tarjeta «Informe para la reunión del miércoles»',
      await hasta(inf2.page, () => !document.getElementById('inicioInforme').hidden && !!document.getElementById('btnInformeGeneral')));

    await cambiarInf2('jefe.carolina.castillo@example.com');
    await irVista('inicio');
    log('Informe general (Inicio): Carolina Castillo (Jefe) SÍ ve la tarjeta «Informe para la reunión del miércoles»',
      await hasta(inf2.page, () => !document.getElementById('inicioInforme').hidden && !!document.getElementById('btnInformeGeneral')));
    await inf2.page.click('#btnInformeGeneral');
    await hasta(inf2.page, () => !document.getElementById('shInforme').hidden && document.querySelectorAll('#infCuerpo select[data-inf-sedesel] option').length === 4);
    await inf2.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(inf2.page, () => !!document.querySelector('#infCuerpo .inf-doc-general'));
    const estGen = await inf2.page.evaluate(() => {
      const doc = document.querySelector('#infCuerpo .inf-doc-general');
      const txt = doc.textContent;
      const areas = [...doc.querySelectorAll('.inf-area[data-area]')];
      const cambios = [...doc.querySelectorAll('.inf-cifra-c')].map(x => x.textContent).join(' ');
      return {
        portada: !!doc.querySelector('.inf-portada') && !!doc.querySelector('img.inf-logo'),
        indice: doc.querySelectorAll('.inf-indice-link').length,
        areasK: areas.map(a => a.dataset.area),
        saltoTodas: areas.every(a => a.classList.contains('inf-area-salto')),
        cifrasPorArea: areas.map(a => a.querySelectorAll('.inf-cifra').length),
        alertasMax3: areas.every(a => a.querySelectorAll('.inf-alerta').length <= 3),
        recsPorArea: areas.map(a => a.querySelectorAll('.inf-recs li').length),
        flechas: /[▲▼]/.test(cambios),
        temas: /Temas para la reunión/.test(txt) && doc.querySelectorAll('.inf-temas li').length >= 1,
        acuerdos: /Acuerdos de la reunión/.test(txt) && doc.querySelectorAll('.inf-acuerdos-tabla tbody tr').length === 5,
        pie: /Generado con Control · datos de ejemplo/.test(txt)
      };
    });
    log('Informe general (Jefe): trae portada con índice, las 5 áreas (Vehículos, Inventario, Equipos, Reuniones, Coordinadores) con cifras, flechas ▲/▼, máx. 3 alertas y recomendaciones, más «Temas y acuerdos de la reunión»',
      estGen.portada && estGen.indice === 6 && estGen.areasK.join(',') === 'vehiculos,inventario,equipos,reuniones,coordinadores'
      && estGen.saltoTodas && estGen.cifrasPorArea.every(n => n >= 4) && estGen.alertasMax3
      && estGen.recsPorArea.every(n => n >= 1) && estGen.flechas && estGen.temas && estGen.acuerdos && estGen.pie,
      JSON.stringify(estGen));
    await inf2.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '79-informe-general.png') });

    // Excel del informe general: «Resumen general», «Alertas y recomendaciones» y detalle de las 4 áreas
    const exGen = await bajarExcelInf('informe-general.xlsx');
    log('Informe general: «Descargar Excel» trae «Resumen general», «Alertas y recomendaciones» y hojas de detalle de las 4 áreas',
      !!exGen.dl && /^Informe General .*\.xlsx$/.test(exGen.dl.suggestedFilename())
      && exGen.hojas.some(h => h.nombre === 'Resumen general' && h.filas >= 16 && h.titulos.includes('Área') && h.titulos.includes('Semáforo'))
      && exGen.hojas.some(h => h.nombre === 'Alertas y recomendaciones' && h.titulos.includes('Área'))
      && ['Carros', 'Artículos', 'Equipos', 'Reuniones'].every(n => exGen.hojas.some(h => h.nombre === n)),
      exGen.dl ? `${exGen.dl.suggestedFilename()} | ${JSON.stringify(exGen.hojas.map(h => [h.nombre, h.filas]))}` : 'sin descarga');

    // Impresión del informe general: oculta barra/pestañas, muestra las 4 áreas y cada una empieza en página nueva
    await inf2.page.evaluate(() => { window._printGen = 0; window.print = () => { window._printGen++; }; });
    await inf2.page.click('#infCuerpo [data-inf="pdf"]');
    await inf2.page.emulateMedia({ media: 'print' });
    await esp(200);
    const impGen = await inf2.page.evaluate(() => {
      const areas = [...document.querySelectorAll('#impresion .inf-doc-general .inf-area[data-area]')];
      return {
        llamado: window._printGen,
        barraOculta: getComputedStyle(document.querySelector('header.top')).display === 'none',
        tabsOcultos: getComputedStyle(document.getElementById('tabs')).display === 'none',
        areasK: areas.map(a => a.dataset.area),
        saltos: areas.every(a => { const s = getComputedStyle(a); return s.breakBefore === 'page' || s.pageBreakBefore === 'always'; })
      };
    });
    log('Informe general: en modo impresión muestra las 5 áreas, cada una con salto de página, sin barra ni pestañas',
      impGen.llamado === 1 && impGen.barraOculta && impGen.tabsOcultos
      && impGen.areasK.join(',') === 'vehiculos,inventario,equipos,reuniones,coordinadores' && impGen.saltos,
      JSON.stringify(impGen));
    await inf2.page.screenshot({ path: path.join(CAPTURAS, '80-informe-general-impresion.png'), fullPage: true });
    await inf2.page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await inf2.page.emulateMedia({ media: 'screen' });

    // Tema oscuro y 360 px en el informe general
    await inf2.page.emulateMedia({ colorScheme: 'dark' });
    await inf2.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await esp(200);
    await inf2.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '79b-informe-general-oscuro.png') });
    await inf2.page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await inf2.page.emulateMedia({ colorScheme: 'light' });
    await inf2.page.setViewportSize({ width: 360, height: 800 });
    await esp(250);
    log('Informe general: a 360 px no se sale de la pantalla',
      await inf2.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#shInforme .sheet').scrollWidth <= document.querySelector('#shInforme .sheet').clientWidth + 2));

    log('Informes Fase B: sin errores de consola ni salidas a internet', inf2.errores.length === 0, inf2.errores.join(' | '));
    await inf2.ctx.close();
  }

  // ==================== 12. BASE DE DATOS EN EXCEL (FASE C) ====================
  console.log('\n12. Base de datos en Excel');
  {
    const bd3 = await telefono();
    await bd3.page.goto(URL);
    await entrar(bd3.page, 'jefe');
    await datosListos(bd3.page);

    const irVista = async (vista, secSel) => {
      await tocar(bd3.page, `.tab[data-vista="${vista}"]`);
      if (secSel) await tocar(bd3.page, secSel);
      await esp(250);
    };
    const inspeccionarXlsx = ruta => bd3.page.evaluate(async b64 => {
      const E = await window.Excel.cargar(), wb = new E.Workbook();
      await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
      const hojas = wb.worksheets.map(ws => {
        const titulos = []; ws.getRow(4).eachCell(c => titulos.push(String(c.value)));
        const f5 = ws.getRow(5), fUlt = ws.getRow(ws.rowCount);
        const dvs = titulos.map((t, idx) => {
          const dv = fUlt.getCell(idx + 1).dataValidation || null;
          return { t, type: dv ? dv.type : '', prompt: dv ? (dv.prompt || '') : '', promptTitle: dv ? (dv.promptTitle || '') : '', showInput: !!(dv && dv.showInputMessage), showError: !!(dv && dv.showErrorMessage), error: dv ? (dv.error || '') : '' };
        });
        const numFmts = titulos.map((t, idx) => ({ t, fmt: f5.getCell(idx + 1).numFmt || '', esDate: f5.getCell(idx + 1).value instanceof Date }));
        const formulas = [];
        for (let r = 5; r <= ws.rowCount; r++) {
          for (let c = 1; c <= titulos.length; c++) {
            const v = ws.getRow(r).getCell(c).value;
            if (v && typeof v === 'object' && typeof v.formula === 'string') {
              formulas.push({ r, c, col: titulos[c - 1], formula: v.formula, result: v.result });
            }
          }
        }
        const filasTxt = [];
        for (let r = 5; r <= ws.rowCount; r++) {
          const row = ws.getRow(r);
          filasTxt.push(titulos.map((_, j) => {
            const v = row.getCell(j + 1).value;
            return v && typeof v === 'object' && 'result' in v ? String(v.result ?? '') : v == null ? '' : String(v);
          }));
        }
        const cfs = (ws.conditionalFormattings || []).map(cf => ({ ref: cf.ref, reglas: (cf.rules || []).map(rl => ({ type: rl.type, formula: (rl.formulae || [])[0] || '', text: rl.text || '' })) }));
        const protegida = !!(ws.sheetProtection && Object.keys(ws.sheetProtection).length);
        return { nombre: ws.name, oculta: ws.state !== 'visible', titulos, dvs, numFmts, formulas, filasTxt, cfs, protegida };
      });
      return hojas;
    }, fs.readFileSync(ruta).toString('base64'));

    // --- 12a. Vehículos (Transporte): descargar, revisar Instrucciones, Resumen con fórmulas, ¿Lista?, ayuda, fechas y colores ---
    await cambiar(bd3.page, 'carros');
    await irVista('vehiculos', '#vehSecciones [data-sec="carros"]');
    await hasta(bd3.page, () => !!document.querySelector('#vehContenido [data-xbd="bajar"]'));
    const rutaCarrosC = path.join(CAPTURAS, 'bd-faseC-carros.xlsx');
    const [dlCarros] = await Promise.all([bd3.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), bd3.page.click('#vehContenido [data-xbd="bajar"]')]);
    if (dlCarros) await dlCarros.saveAs(rutaCarrosC);
    log('12. Vehículos: descarga la base de datos', !!dlCarros && /^Base de datos Carros .*\.xlsx$/.test(dlCarros.suggestedFilename()));

    const hsVe = await inspeccionarXlsx(rutaCarrosC);
    const hInstVe = hsVe.find(h => h.nombre === 'Instrucciones');
    const hCarVe = hsVe.find(h => h.nombre === 'Carros');
    const hResVe = hsVe.find(h => h.nombre === 'Resumen');
    const hListVe = hsVe.find(h => h.nombre === 'Listas');

    log('12. Vehículos: abre con «Instrucciones» (primera hoja), «Carros», «Resumen» y «Listas» oculta, sin contraseña',
      hsVe[0]?.nombre === 'Instrucciones' && !!hCarVe && !!hResVe && !!hListVe && hListVe.oculta && hsVe.every(h => !h.protegida),
      JSON.stringify(hsVe.map(h => [h.nombre, h.oculta, h.protegida])));

    const txtInst = hInstVe ? hInstVe.filasTxt.map(f => f.join(' ')).join(' | ') : '';
    log('12. Vehículos: «Instrucciones» trae los 3 pasos y la leyenda de colores (gris, amarillo, rojo, ejemplo)',
      /Paso 1/.test(txtInst) && /Paso 2/.test(txtInst) && /Paso 3/.test(txtInst)
      && /Gris/.test(txtInst) && /Amarillo/.test(txtInst) && /Rojo/.test(txtInst) && /ejemplo/i.test(txtInst),
      txtInst.slice(0, 300));

    const resFormulasVe = hResVe ? hResVe.formulas.filter(f => /^COUNTIFS?\(/i.test(f.formula)) : [];
    const resConceptosVe = hResVe ? hResVe.filasTxt.map(f => f[1]) : [];
    log('12. Vehículos: «Resumen» trae fórmulas COUNTIF/COUNTIFS por estado y por sede',
      resFormulasVe.length >= 7 && ['Disponible', 'En uso', 'En taller', 'Bogotá', 'Riohacha', 'Guamal'].every(c => resConceptosVe.includes(c)),
      JSON.stringify({ n: resFormulasVe.length, conceptos: resConceptosVe }));

    const ultimaColVe = hCarVe ? hCarVe.titulos[hCarVe.titulos.length - 1] : '';
    const fListaVe = hCarVe ? hCarVe.formulas.filter(f => f.col === '¿Lista?') : [];
    log('12. Vehículos: trae columna «¿Lista?» al final con fórmula de faltantes',
      ultimaColVe === '¿Lista?' && fListaVe.length >= 20 && fListaVe.some(f => /Falta:/.test(f.formula) && /Placa/.test(f.formula) && /Lista/.test(f.formula)),
      JSON.stringify({ ultimaColVe, nFormulas: fListaVe.length, muestra: fListaVe[0] && fListaVe[0].formula }));

    const editablesVe = ['Placa', 'Sede', 'Marca', 'Modelo', 'Año', 'Color', 'Kilometraje', 'SOAT vence', 'Técnico-mecánica vence'];
    const ayudasOkVe = hCarVe ? editablesVe.every(t => { const d = hCarVe.dvs.find(x => x.t === t); return !!d && d.showInput && d.prompt.length > 5 && d.promptTitle.length > 0 && d.showError && d.error.length > 5; }) : false;
    log('12. Vehículos: todas las columnas editables llevan mensaje de ayuda (prompt) y error en español',
      ayudasOkVe, JSON.stringify(hCarVe && hCarVe.dvs.filter(x => editablesVe.includes(x.t))));

    const dvSoat = hCarVe && hCarVe.dvs.find(x => x.t === 'SOAT vence');
    const dvTecno = hCarVe && hCarVe.dvs.find(x => x.t === 'Técnico-mecánica vence');
    const fmtSoat = hCarVe && hCarVe.numFmts.find(x => x.t === 'SOAT vence');
    const fmtTecno = hCarVe && hCarVe.numFmts.find(x => x.t === 'Técnico-mecánica vence');
    const cfFilaAm = hCarVe && hCarVe.cfs.some(c => c.reglas.some(r => r.type === 'expression' && /Falta:/.test(r.formula)));
    const cfVenc = hCarVe && hCarVe.cfs.filter(c => c.reglas.some(r => r.type === 'expression' && /TODAY\(\)/.test(r.formula)));
    log('12. Vehículos: fechas con validación date y formato dd/mm/yyyy + formato condicional amarillo (falta) y rojo (vencidas)',
      dvSoat?.type === 'date' && dvTecno?.type === 'date' && fmtSoat?.fmt === 'dd/mm/yyyy' && fmtTecno?.fmt === 'dd/mm/yyyy' && fmtSoat?.esDate && fmtTecno?.esDate && cfFilaAm && cfVenc.length === 2,
      JSON.stringify({ dvSoat: dvSoat?.type, fmtSoat, cfFilaAm, nVenc: cfVenc && cfVenc.length }));

    // --- 12b. Subir el mismo Excel bajado sin cambios -> no propone cambios ---
    await bd3.page.setInputFiles('#vehContenido input[data-xbd-archivo="vehiculos"]', rutaCarrosC);
    log('12. Vehículos: subir el mismo Excel bajado sin cambios no propone cambios (ignora ¿Lista? y lee fechas dd/mm/yyyy)',
      await hasta(bd3.page, () => {
        const x = document.getElementById('vehContenido').textContent;
        return /nada para guardar/.test(x) && !/con problema/.test(x) && /7 ya estaban en la app/.test(x) && /1 fila de ejemplo/.test(x) && !!document.querySelector('#vehContenido [data-xbd="guardar"][disabled]');
      }),
      (await texto(bd3.page, '#vehContenido')).slice(0, 400));
    await bd3.page.click('#vehContenido [data-xbd="descartar"]');
    await esp(200);

    // --- 12c. Subir una fila nueva con un dato obligatorio vacío -> marca error en la vista previa ---
    const rutaCarrosErr = path.join(CAPTURAS, 'bd-faseC-carros-faltante.xlsx');
    await bd3.page.evaluate(async () => {
      const X = await window.ExcelBD.cargarXlsx(), l = X.utils.book_new();
      const ws = X.utils.json_to_sheet([
        { Placa: 'ZZZ 999', Sede: 'Bogotá', Marca: '', Modelo: 'Hilux', Año: 2025, Kilometraje: 100, 'SOAT vence': '', 'Técnico-mecánica vence': '30/06/2027', '¿Lista?': 'Falta: Marca, SOAT vence' }
      ]);
      X.utils.book_append_sheet(l, ws, 'Carros');
      return X.write(l, { type: 'base64', bookType: 'xlsx' });
    }).then(b64 => fs.writeFileSync(rutaCarrosErr, Buffer.from(b64, 'base64')));
    const antesErr = await bd3.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('__fb_datos')).vehiculos).length);
    await bd3.page.setInputFiles('#vehContenido input[data-xbd-archivo="vehiculos"]', rutaCarrosErr);
    log('12. Vehículos: fila nueva con dato obligatorio vacío sale marcada como error en la vista previa y no guarda nada',
      await hasta(bd3.page, () => {
        const x = document.getElementById('vehContenido').textContent;
        return /1 con problema/.test(x) && /Falta Marca/.test(x) && /Falta SOAT vence/.test(x) && !!document.querySelector('#vehContenido [data-xbd="guardar"][disabled]');
      }) && (await bd3.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('__fb_datos')).vehiculos).length)) === antesErr,
      (await texto(bd3.page, '#vehContenido')).slice(0, 450));
    await bd3.page.screenshot({ path: path.join(CAPTURAS, '81-bd-vista-previa-error.png'), fullPage: true });
    await bd3.page.click('#vehContenido [data-xbd="descartar"]');

    // --- 12d. Equipos, Reuniones y Compras también traen Instrucciones, Resumen con fórmulas y ¿Lista? (Jefe) ---
    await cambiar(bd3.page, 'jefe');
    await irVista('equipos', '#eqSecciones [data-sec="equipos"]');
    const rutaEqC = path.join(CAPTURAS, 'bd-faseC-equipos.xlsx');
    const [dlEqC] = await Promise.all([bd3.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), bd3.page.click('#eqContenido [data-xbd="bajar"]')]);
    if (dlEqC) await dlEqC.saveAs(rutaEqC);
    const hsEqC = dlEqC ? await inspeccionarXlsx(rutaEqC) : [];
    const hEqC = hsEqC.find(h => h.nombre === 'Equipos'), hResEqC = hsEqC.find(h => h.nombre === 'Resumen');
    log('12. Equipos: trae Instrucciones, Resumen con fórmulas, ¿Lista? y fecha de garantía con rojo de vencidas',
      hsEqC[0]?.nombre === 'Instrucciones' && hEqC?.titulos.slice(-1)[0] === '¿Lista?'
      && hResEqC?.formulas.some(f => /^COUNTIFS?\(/i.test(f.formula))
      && hEqC?.dvs.find(d => d.t === 'Garantía hasta')?.type === 'date'
      && hEqC?.cfs.some(c => c.reglas.some(r => /TODAY\(\)/.test(r.formula))),
      JSON.stringify(hsEqC.map(h => h.nombre)));

    await irVista('reuniones', '#reuSecciones [data-sec="proximas"]');
    const rutaReuC = path.join(CAPTURAS, 'bd-faseC-reuniones.xlsx');
    const [dlReuC] = await Promise.all([bd3.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), bd3.page.click('#reuContenido [data-xbd="bajar"]')]);
    if (dlReuC) await dlReuC.saveAs(rutaReuC);
    const hsReuC = dlReuC ? await inspeccionarXlsx(rutaReuC) : [];
    log('12. Reuniones: trae Instrucciones, Resumen con fórmulas (estado/comunidad), ¿Lista? y Fecha validada',
      hsReuC[0]?.nombre === 'Instrucciones' && hsReuC.find(h => h.nombre === 'Reuniones')?.titulos.slice(-1)[0] === '¿Lista?'
      && hsReuC.find(h => h.nombre === 'Resumen')?.formulas.some(f => /^COUNTIFS?\(/i.test(f.formula))
      && hsReuC.find(h => h.nombre === 'Reuniones')?.dvs.find(d => d.t === 'Fecha')?.type === 'date',
      JSON.stringify(hsReuC.map(h => h.nombre)));

    await irVista('inventario', '#invSecciones [data-sec="compras"]');
    const rutaComC = path.join(CAPTURAS, 'bd-faseC-compras.xlsx');
    const [dlComC] = await Promise.all([bd3.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), bd3.page.click('#invContenido [data-xbd="bajar"]')]);
    if (dlComC) await dlComC.saveAs(rutaComC);
    const hsComC = dlComC ? await inspeccionarXlsx(rutaComC) : [];
    log('12. Compras: trae Instrucciones, Resumen con fórmulas por estado y ¿Lista?',
      hsComC[0]?.nombre === 'Instrucciones' && hsComC.find(h => h.nombre === 'Compras')?.titulos.slice(-1)[0] === '¿Lista?'
      && hsComC.find(h => h.nombre === 'Resumen')?.formulas.some(f => /^COUNTIFS?\(/i.test(f.formula)),
      JSON.stringify(hsComC.map(h => h.nombre)));

    // --- 12e. Administrador ve «Descargar base de datos» pero NO «Subir Excel» (Vehículos, Equipos, Reuniones y Bodega); Gerente ve «Informe» ---
    await cambiar(bd3.page, 'admin');
    await irVista('vehiculos', '#vehSecciones [data-sec="carros"]');
    log('12. Administrador en Vehículos: ve «Descargar base de datos» e «Informe», pero NO «Subir Excel»',
      await hasta(bd3.page, () => !!document.querySelector('#vehContenido [data-xbd="bajar"]') && !document.querySelector('#vehContenido input[data-xbd-archivo="vehiculos"]') && !!document.querySelector('#vehContenido [data-accion="informe"]')));
    await bd3.page.screenshot({ path: path.join(CAPTURAS, '82-bd-gerente-solo-bajar.png'), fullPage: true });
    const [dlAdm] = await Promise.all([bd3.page.waitForEvent('download', { timeout: 15000 }).catch(() => null), bd3.page.click('#vehContenido [data-xbd="bajar"]')]);
    log('12. Administrador en Vehículos: puede descargar la base de datos', !!dlAdm && /^Base de datos Carros .*\.xlsx$/.test(dlAdm.suggestedFilename()));

    await irVista('equipos', '#eqSecciones [data-sec="equipos"]');
    log('12. Administrador en Equipos: ve «Descargar base de datos» pero NO «Subir Excel»',
      await hasta(bd3.page, () => !!document.querySelector('#eqContenido [data-xbd="bajar"]') && !document.querySelector('#eqContenido input[data-xbd-archivo="equipos"]')));

    await irVista('reuniones', '#reuSecciones [data-sec="proximas"]');
    log('12. Administrador en Reuniones: ve «Descargar base de datos» pero NO «Subir Excel»',
      await hasta(bd3.page, () => !!document.querySelector('#reuContenido [data-xbd="bajar"]') && !document.querySelector('#reuContenido input[data-xbd-archivo="reuniones"]')));

    await irVista('inventario', '#invSecciones [data-sec="existencias"]');
    log('12. Administrador en Bodega: ve «Descargar base de datos» pero NO «Subir Excel»',
      await hasta(bd3.page, () => !!document.querySelector('#invContenido [data-accion="bdexcel"]') && !document.getElementById('invArchivo')));

    await cambiar(bd3.page, 'gerente');
    await irVista('vehiculos', '#vehSecciones [data-sec="resumen"]');
    log('12. Gerente en Vehículos: ve «Informe» en Resumen, sin «Subir Excel»',
      await hasta(bd3.page, () => !!document.querySelector('#vehContenido [data-accion="informe"]') && !document.querySelector('#vehContenido input[data-xbd-archivo="vehiculos"]')));

    await cambiar(bd3.page, 'carros');
    await irVista('vehiculos', '#vehSecciones [data-sec="carros"]');
    log('12. Transporte en Vehículos: ve «Descargar base de datos» y «Subir Excel» (agrega carros nuevos)',
      await hasta(bd3.page, () => !!document.querySelector('#vehContenido [data-xbd="bajar"]') && !!document.querySelector('#vehContenido input[data-xbd-archivo="vehiculos"]')));
    await cambiar(bd3.page, 'jefe');
    await irVista('vehiculos', '#vehSecciones [data-sec="carros"]');
    log('12. Jefe en Vehículos: baja la base de datos pero NO sube Excel (ya no opera)',
      await hasta(bd3.page, () => !!document.querySelector('#vehContenido [data-xbd="bajar"]') && !document.querySelector('#vehContenido input[data-xbd-archivo="vehiculos"]')));

    log('12. Base de datos en Excel: sin errores de consola ni salidas a internet', bd3.errores.length === 0, bd3.errores.join(' | '));
    await bd3.ctx.close();
  }

  // ==================== 13. INFORMES EXPLICADOS Y POR PARTES (FASE D1) ====================
  console.log('\n13. Informes explicados y por partes');
  {
    const d1 = await telefono({ ancho: 960 });
    const irVistaD1 = async (vista, secSel, sec) => {
      await tocar(d1.page, `.tab[data-vista="${vista}"]`);
      const idMap = { inicio: 'vInicio', vehiculos: 'vVehiculos', inventario: 'vInventario', equipos: 'vEquipos', reuniones: 'vReuniones' };
      await hasta(d1.page, ([id, v]) => !document.getElementById(id).hidden && (v === 'inicio' || window.App.S.llegaron.has(v)), [idMap[vista], vista]);
      if (secSel && sec) {
        const sel = `${secSel} [data-sec="${sec}"]`;
        if (await d1.page.locator(sel).count()) { await tocar(d1.page, sel); await esp(250); }
      } else {
        await esp(200);
      }
    };
    const cerrarInfD1 = async () => {
      await d1.page.keyboard.press('Escape');
      await hasta(d1.page, () => document.getElementById('shInforme').hidden);
    };
    const bajarExcelD1 = async nombreArch => {
      const [dl] = await Promise.all([
        d1.page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
        d1.page.click('#infCuerpo [data-inf="excel"]')
      ]);
      if (!dl) return { dl: null, hojas: [] };
      const ruta = path.join(CAPTURAS, nombreArch);
      await dl.saveAs(ruta);
      const hojas = await d1.page.evaluate(async b64 => {
        const E = await window.Excel.cargar(), wb = new E.Workbook();
        await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
        return wb.worksheets.map(ws => {
          const enc = ws.getRow(4), titulos = [];
          enc.eachCell(c => titulos.push(String(c.value)));
          const colA = [];
          for (let r = 5; r <= ws.rowCount; r++) colA.push(String(ws.getRow(r).getCell(1).value ?? ''));
          return { nombre: ws.name, filas: Math.max(0, ws.rowCount - 4), titulos, colA };
        });
      }, fs.readFileSync(ruta).toString('base64'));
      return { dl, hojas };
    };

    await d1.page.goto(URL);
    await entrar(d1.page, 'jefe');
    await datosListos(d1.page);

    // 13.1 Vehículos: cada cifra con «qué significa», cifras «hoy» sin flecha, lectura en gráficas, «Quién:» en recs, glosario y coherencia con Resumen en «Este mes»
    await irVistaD1('vehiculos', '#vehSecciones', 'resumen');
    const costoResVeh = await d1.page.evaluate(() => {
      const card = [...document.querySelectorAll('#vehContenido .resumen-grid .card')].find(c => /Costo total de los carros este mes/.test(c.textContent));
      return card ? card.querySelector('.rm-n').textContent.trim() : '';
    });
    await irVistaD1('vehiculos', '#vehSecciones', 'carros');
    await d1.page.click('#vehContenido [data-accion="informe"]');
    await hasta(d1.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo select[data-inf-persel]'));
    await d1.page.selectOption('#infCuerpo select[data-inf-persel]', 'mes');
    await d1.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(d1.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const revVehD1 = await d1.page.evaluate(() => {
      const doc = document.querySelector('#infCuerpo .inf-doc');
      const cards = [...doc.querySelectorAll('.inf-cifra')];
      const hoyCards = cards.filter(c => c.dataset.tipo === 'hoy');
      const costoCard = doc.querySelector('.inf-cifra[data-cifra="costo"] .inf-cifra-v');
      const grafs = [...doc.querySelectorAll('.inf-graf')];
      const recs = [...doc.querySelectorAll('.inf-recs li')];
      return {
        nCifras: cards.length,
        todasExp: cards.length > 0 && cards.every(c => (c.querySelector('.inf-cifra-exp')?.textContent.trim().length || 0) >= 12),
        nHoy: hoyCards.length,
        hoySinFlecha: hoyCards.length > 0 && hoyCards.every(c => !/[▲▼]/.test(c.querySelector('.inf-cifra-c')?.textContent || '') && /\(hoy\)/i.test(c.querySelector('.inf-cifra-t')?.textContent || '')),
        costoVal: costoCard ? costoCard.textContent.trim() : '',
        grafsLectura: grafs.length >= 2 && grafs.every(g => (g.querySelector('.inf-graf-lect')?.textContent.trim().length || 0) >= 10),
        recsQuien: recs.length >= 1 && recs.every(r => /Quién:/.test(r.textContent) && /Por qué:/.test(r.textContent)),
        glosario: doc.querySelectorAll('.inf-glos-item').length >= 2,
        titRes: doc.querySelector('.inf-resumen h3')?.textContent.trim() || ''
      };
    });
    log('13. Vehículos: cada cifra trae línea «qué significa», gráficas con lectura, recomendaciones con «Quién:» y glosario corto',
      revVehD1.nCifras === 8 && revVehD1.todasExp && revVehD1.grafsLectura && revVehD1.recsQuien && revVehD1.glosario,
      JSON.stringify(revVehD1));
    log('13. Vehículos: las cifras «hoy» llevan (hoy) y NO tienen flecha ▲▼',
      revVehD1.nHoy >= 1 && revVehD1.hoySinFlecha, JSON.stringify(revVehD1));
    log('13. Coherencia Vehículos (Este mes): el costo total de carros del informe coincide con la pantalla Resumen',
      !!costoResVeh && revVehD1.costoVal === costoResVeh, `resumen=${costoResVeh} | informe=${revVehD1.costoVal}`);
    await d1.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '84-informe-cifras-explicadas.png') });

    // 13.2 Partes: quitar «Gráficas» y «Detalle» en Vehículos quita gráficas/anexo en pantalla y hojas de detalle en Excel
    await d1.page.click('#infCuerpo [data-inf="volver"]');
    await hasta(d1.page, () => !!document.querySelector('#infCuerpo input[data-inf-multi="partes"][value="graficas"]'));
    await d1.page.uncheck('#infCuerpo input[data-inf-multi="partes"][value="graficas"]');
    await d1.page.uncheck('#infCuerpo input[data-inf-multi="partes"][value="detalle"]');
    await d1.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(d1.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const sinGrafDet = await d1.page.evaluate(() => ({
      cifras: document.querySelectorAll('#infCuerpo .inf-cifra').length,
      graficas: document.querySelectorAll('#infCuerpo .inf-graf').length,
      anexo: document.querySelectorAll('#infCuerpo .inf-anexo').length,
      alertas: document.querySelectorAll('#infCuerpo .inf-alerta, #infCuerpo .inf-ok').length
    }));
    const exVehCorto = await bajarExcelD1('d1-vehiculos-sin-detalle.xlsx');
    log('13. Partes: quitar «Gráficas» y «Detalle» quita las gráficas y el anexo del informe, y deja solo «Resumen» (con «Qué significa») y «Alertas y recomendaciones» en Excel',
      sinGrafDet.cifras === 8 && sinGrafDet.graficas === 0 && sinGrafDet.anexo === 0 && sinGrafDet.alertas >= 1
      && !!exVehCorto.dl
      && exVehCorto.hojas.map(h => h.nombre).join(',') === 'Resumen,Alertas y recomendaciones'
      && exVehCorto.hojas[0].titulos.includes('Qué significa'),
      JSON.stringify({ sinGrafDet, hojas: exVehCorto.hojas.map(h => [h.nombre, h.titulos]) }));
    // Restaurar partes para no afectar siguientes pruebas y verificar memoria en sessionStorage
    await cerrarInfD1();
    await d1.page.click('#vehContenido [data-accion="informe"]');
    await hasta(d1.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo input[data-inf-multi="partes"][value="graficas"]'));
    log('13. Memoria de selección: sessionStorage recuerda las partes elegidas por tipo de informe',
      await d1.page.evaluate(() => document.querySelector('#infCuerpo input[data-inf-multi="partes"][value="graficas"]')?.checked === false
        && document.querySelector('#infCuerpo input[data-inf-multi="partes"][value="detalle"]')?.checked === false
        && !!sessionStorage.getItem('inf.sel.vehiculos')));
    await d1.page.check('#infCuerpo input[data-inf-multi="partes"][value="graficas"]');
    await d1.page.check('#infCuerpo input[data-inf-multi="partes"][value="detalle"]');
    await cerrarInfD1();

    // 13.3 Inventario: coherencia salidas y compras en «Este mes» vs Resumen + explicaciones + «hoy» sin flecha + solo «Compras»
    await irVistaD1('inventario', '#invSecciones', 'resumen');
    const resInvMes = await d1.page.evaluate(() => {
      const cards = [...document.querySelectorAll('#invContenido .resumen-grid .card')];
      const compras = cards.find(c => /Comprado este mes/.test(c.textContent))?.querySelector('.rm-n')?.textContent.trim() || '';
      const salidas = cards.find(c => /Salió de bodega este mes/.test(c.textContent))?.querySelector('.rm-n')?.textContent.trim() || '';
      return { compras, salidas };
    });
    await d1.page.click('#invContenido [data-accion="informe"]');
    await hasta(d1.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo select[data-inf-persel]'));
    await d1.page.selectOption('#infCuerpo select[data-inf-persel]', 'mes');
    await d1.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(d1.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const revInvD1 = await d1.page.evaluate(() => {
      const doc = document.querySelector('#infCuerpo .inf-doc');
      const cards = [...doc.querySelectorAll('.inf-cifra')];
      const hoyCards = cards.filter(c => c.dataset.tipo === 'hoy');
      return {
        nCifras: cards.length,
        todasExp: cards.length > 0 && cards.every(c => (c.querySelector('.inf-cifra-exp')?.textContent.trim().length || 0) >= 12),
        nHoy: hoyCards.length,
        hoySinFlecha: hoyCards.length === 2 && hoyCards.every(c => !/[▲▼]/.test(c.querySelector('.inf-cifra-c')?.textContent || '') && /\(hoy\)/i.test(c.querySelector('.inf-cifra-t')?.textContent || '')),
        comprasVal: doc.querySelector('.inf-cifra[data-cifra="compras"] .inf-cifra-v')?.textContent.trim() || '',
        salidasVal: doc.querySelector('.inf-cifra[data-cifra="salidas"] .inf-cifra-v')?.textContent.trim() || ''
      };
    });
    log('13. Inventario: cada cifra tiene línea «qué significa» y las 2 cifras «hoy» (agotados y valor en bodega) no llevan flecha ▲▼',
      revInvD1.nCifras === 8 && revInvD1.todasExp && revInvD1.hoySinFlecha, JSON.stringify(revInvD1));
    log('13. Coherencia Inventario (Este mes): salidas de bodega y compras del mes del informe coinciden con la pantalla Resumen',
      !!resInvMes.salidas && !!resInvMes.compras && revInvD1.salidasVal === resInvMes.salidas && revInvD1.comprasVal === resInvMes.compras,
      JSON.stringify({ resumen: resInvMes, informe: { salidas: revInvD1.salidasVal, compras: revInvD1.comprasVal } }));

    // Inventario con solo «Compras» marcado -> sin secciones ni hojas de bodega
    await d1.page.click('#infCuerpo [data-inf="volver"]');
    await hasta(d1.page, () => !!document.querySelector('#infCuerpo input[data-inf-multi="incluir"][value="bodega"]'));
    await d1.page.uncheck('#infCuerpo input[data-inf-multi="incluir"][value="bodega"]');
    await d1.page.uncheck('#infCuerpo input[data-inf-multi="incluir"][value="pedidos"]');
    await d1.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(d1.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const soloCompras = await d1.page.evaluate(() => {
      const doc = document.querySelector('#infCuerpo .inf-doc');
      const ks = [...doc.querySelectorAll('.inf-cifra')].map(c => c.dataset.cifra);
      const txt = doc.textContent;
      return {
        ks,
        tieneCompras: ks.includes('compras') && ks.includes('sinAut'),
        sinBodega: !ks.includes('valor') && !ks.includes('agotados') && !ks.includes('entradas') && !ks.includes('salidas') && !ks.includes('pedidos')
          && !/Valor en bodega|Artículos agotados|Estado actual de los artículos|Detalle de artículos/.test(txt)
      };
    });
    const exInvCom = await bajarExcelD1('d1-inventario-solo-compras.xlsx');
    log('13. Inventario con solo «Compras»: no salen cifras, secciones ni hojas de bodega o pedidos',
      soloCompras.tieneCompras && soloCompras.sinBodega
      && !!exInvCom.dl && exInvCom.hojas.some(h => h.nombre === 'Compras')
      && !exInvCom.hojas.some(h => ['Artículos', 'Movimientos', 'Pedidos de material', 'Más pedidos'].includes(h.nombre)),
      JSON.stringify({ soloCompras, hojas: exInvCom.hojas.map(h => h.nombre) }));
    await d1.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '86-informe-inventario-solo-compras.png') });
    await cerrarInfD1();

    // 13.4 Período sin datos (2020-01-01 a 2020-01-07): ninguna cifra ni texto dice NaN, undefined, Infinity ni «null»
    const vacioOk = await d1.page.evaluate(() => {
      const per = window.Informes.periodo('fechas', '2026-12-09', '2020-01-01', '2020-01-07');
      const mods = [
        ['vehiculos', window.Vehiculos.informe({ periodo: per, sede: 'Todas' }), { modulo: 'vehiculos', titulo: 'Vehículos', sede: 'Todas', periodo: per }],
        ['inventario', window.Inventario.informe({ periodo: per, sede: 'Todas' }), { modulo: 'inventario', titulo: 'Inventario', sede: 'Todas', periodo: per }],
        ['equipos', window.Equipos.informe({ periodo: per, sede: 'Todas' }), { modulo: 'equipos', titulo: 'Equipos', sede: 'Todas', periodo: per }],
        ['reuniones', window.Reuniones.informe({ periodo: per }), { modulo: 'reuniones', titulo: 'Reuniones', sinSede: true, periodo: per }]
      ];
      return mods.map(([k, inf, meta]) => {
        const html = window.Informes.html(inf, meta);
        const div = document.createElement('div');
        div.innerHTML = html;
        const txt = div.textContent;
        const malo = /\b(NaN|undefined|Infinity|null)\b/i.test(txt);
        const reuOk = k !== 'reuniones' || (/sin actas registradas/i.test(txt) && !/100 % en período/.test(txt));
        return { k, malo, reuOk, muestra: malo ? txt.match(/.{0,30}\b(NaN|undefined|Infinity|null)\b.{0,30}/i)?.[0] : '' };
      });
    });
    log('13. Período sin datos (2020): en los 4 informes ninguna cifra dice NaN, undefined, Infinity ni null, y Reuniones explica «sin actas registradas» sin 100 % falso',
      vacioOk.every(x => !x.malo && x.reuOk), JSON.stringify(vacioOk));

    // 13.5 Informe general: desplegable con casillas de áreas (5 opciones), no deja desmarcar la última, solo Vehículos en vista y Excel
    await irVistaD1('inicio');
    await d1.page.click('#btnInformeGeneral');
    await hasta(d1.page, () => !document.getElementById('shInforme').hidden && document.querySelectorAll('#infCuerpo select[data-inf-multisel="areas"] option').length === 5 && !!document.getElementById('infAreasSel-combo'));
    // «Áreas» tiene 5 opciones: es un desplegable de varias marcas; se abre y se queda abierto mientras se marca.
    await d1.page.click('#infAreasSel-combo');
    await hasta(d1.page, () => document.querySelectorAll('.combo-panel [role="option"]').length === 5);
    await d1.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '83-informe-chips-partes.png') });
    for (const nom of ['Inventario', 'Equipos', 'Reuniones', 'Coordinadores']) {
      await d1.page.evaluate(t => { const op = [...document.querySelectorAll('.combo-panel [role="option"]')].find(x => new RegExp(t, 'i').test(x.textContent)); if (op) op.click(); }, nom);
    }
    // Intentar desmarcar la última área («Vehículos») -> no deja y muestra aviso
    await d1.page.evaluate(() => { const op = [...document.querySelectorAll('.combo-panel [role="option"]')].find(x => /Vehículos/i.test(x.textContent)); if (op) op.click(); });
    const bloqueoUlt = await d1.page.evaluate(() => ({
      vehMarcado: [...(document.querySelector('#infCuerpo select[data-inf-multisel="areas"]')?.selectedOptions || [])].map(o => o.value).join(',') === 'vehiculos',
      aviso: (document.querySelector('.combo-panel .combo-pie-aviso')?.textContent.trim() || '') || (document.getElementById('infAvisoSel')?.textContent.trim() || '')
    }));
    log('13. Informe general: no deja desmarcar la última área y muestra aviso',
      bloqueoUlt.vehMarcado && /al menos un área/i.test(bloqueoUlt.aviso), JSON.stringify(bloqueoUlt));
    await d1.page.keyboard.press('Escape');
    await hasta(d1.page, () => !document.querySelector('.combo-panel'));
    await d1.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(d1.page, () => !!document.querySelector('#infCuerpo .inf-doc-general'));
    const genSoloVeh = await d1.page.evaluate(() => {
      const doc = document.querySelector('#infCuerpo .inf-doc-general');
      const areas = [...doc.querySelectorAll('.inf-area[data-area]')].map(a => a.dataset.area);
      const idx = doc.querySelectorAll('.inf-indice-link').length;
      return { areas, idx, titulo: doc.querySelector('.inf-titulo')?.textContent.trim() || '' };
    });
    const exGenVeh = await bajarExcelD1('d1-general-solo-vehiculos.xlsx');
    log('13. Informe general con solo Vehículos: la vista, el índice, el nombre del archivo y el Excel traen solo Vehículos',
      genSoloVeh.areas.join(',') === 'vehiculos' && genSoloVeh.idx === 2 && /Vehículos/.test(genSoloVeh.titulo)
      && !!exGenVeh.dl && /^Informe reunion .* Vehiculos\.xlsx$/.test(exGenVeh.dl.suggestedFilename())
      && exGenVeh.hojas.some(h => h.nombre === 'Resumen general' && h.titulos.includes('Qué significa') && h.colA.every(a => a === 'Vehículos'))
      && exGenVeh.hojas.some(h => h.nombre === 'Carros')
      && !exGenVeh.hojas.some(h => ['Artículos', 'Equipos', 'Reuniones'].includes(h.nombre)),
      JSON.stringify({ genSoloVeh, arch: exGenVeh.dl?.suggestedFilename(), hojas: exGenVeh.hojas.map(h => h.nombre) }));
    await d1.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '85-informe-general-solo-vehiculos.png') });

    // 13.6 Tema oscuro y 360 px en la ventana de chips y en la vista del informe (sin desborde)
    await d1.page.setViewportSize({ width: 360, height: 800 });
    await d1.page.emulateMedia({ colorScheme: 'dark' });
    await d1.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await esp(250);
    const cabeVista360 = await d1.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#shInforme .sheet').scrollWidth <= document.querySelector('#shInforme .sheet').clientWidth + 2);
    await d1.page.click('#infCuerpo [data-inf="volver"]');
    await hasta(d1.page, () => !!document.querySelector('#infCuerpo select[data-inf-multisel="areas"]'));
    await esp(200);
    const cabeChips360 = await d1.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#shInforme .sheet').scrollWidth <= document.querySelector('#shInforme .sheet').clientWidth + 2);
    await d1.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '87-informe-chips-360px-oscuro.png') });
    log('13. Chips de áreas/partes y vista de informe explicada caben bien a 360 px y en tema oscuro',
      cabeVista360 && cabeChips360, JSON.stringify({ cabeVista360, cabeChips360 }));

    log('13. Informes Fase D1: sin errores de consola ni salidas a internet', d1.errores.length === 0, d1.errores.join(' | '));
    await d1.ctx.close();
  }

  // ==================== 14. RESÚMENES CON DETALLE AL TOCAR (FASE D2) ====================
  console.log('\n14. Resúmenes con detalle');
  {
    const d2 = await telefono({ ancho: 960 });
    const irVistaD2 = async (vista, secSel, sec) => {
      await tocar(d2.page, `.tab[data-vista="${vista}"]`);
      const idMap = { inicio: 'vInicio', vehiculos: 'vVehiculos', inventario: 'vInventario', equipos: 'vEquipos', reuniones: 'vReuniones' };
      await hasta(d2.page, ([id, v]) => !document.getElementById(id).hidden && (v === 'inicio' || window.App.S.llegaron.has(v)), [idMap[vista], vista]);
      if (secSel && sec) {
        const sel = `${secSel} [data-sec="${sec}"]`;
        if (await d2.page.locator(sel).count()) { await tocar(d2.page, sel); await esp(250); }
      } else {
        await esp(200);
      }
    };
    const cerrarDet = async () => {
      await d2.page.keyboard.press('Escape');
      await hasta(d2.page, () => document.getElementById('shDetalle').hidden);
    };
    const parsePesos = txt => parseInt(String(txt || '').replace(/[^\d-]/g, ''), 10) || 0;
    const barraDeSeccion = async (contId, reSec, reBarra) => d2.page.evaluate(([cid, rs, rb]) => {
      const rSec = new RegExp(rs, 'i'), rBar = rb ? new RegExp(rb, 'i') : null;
      const lbl = [...document.querySelectorAll(`#${cid} .section-label`)].find(x => rSec.test(x.textContent));
      if (!lbl || !lbl.nextElementSibling) return null;
      const btns = [...lbl.nextElementSibling.querySelectorAll('button.bf-btn[data-det]')];
      const b = rBar ? btns.find(x => rBar.test(x.querySelector('.bf-n')?.textContent || '')) : btns[0];
      if (!b) return null;
      return {
        det: b.dataset.det,
        nombre: b.querySelector('.bf-n')?.textContent.trim() || '',
        valorTxt: b.querySelector('.bf-v')?.textContent.trim() || '',
        aria: b.getAttribute('aria-label') || ''
      };
    }, [contId, reSec.source, reBarra ? reBarra.source : null]);

    await d2.page.goto(URL);
    // Entra la Jefe para sembrar los datos de ejemplo y revisar el detalle de los resúmenes.
    await entrar(d2.page, 'jefe');
    await datosListos(d2.page);

    // 14.1 Jefe en Inventario › Resumen: barra «EPP» en «Compras › Ver por Categoría» -> abre Detalle -> Excel -> abrir compra -> Escape y foco
    await irVistaD2('inventario', '#invSecciones', 'resumen');
    await hasta(d2.page, () => document.querySelectorAll('#invContenido button.bf-btn[data-det]').length >= 3);
    await d2.page.selectOption('#invContenido [data-graf="inv-com"] select[data-graf-opsel]', 'categoria');
    await hasta(d2.page, () => document.querySelector('#invContenido [data-graf="inv-com"] select[data-graf-opsel]')?.value === 'categoria');
    await d2.page.screenshot({ path: path.join(CAPTURAS, '88-resumen-inventario-gerente.png'), fullPage: true });
    const barEpp = await barraDeSeccion('invContenido', /Compras \(/, /^EPP$/);
    log('14. Inventario Resumen (Jefe): existe la barra «EPP» en «Compras › Ver por Categoría» como botón con aria-label',
      !!barEpp && /Ver detalle: EPP/i.test(barEpp.aria), JSON.stringify(barEpp));
    if (barEpp) {
      await d2.page.click(`#invContenido button.bf-btn[data-det="${barEpp.det}"]`);
      await hasta(d2.page, () => !document.getElementById('shDetalle').hidden && document.querySelectorAll('#detCuerpo .det-card').length >= 1);
      await d2.page.locator('#shDetalle .sheet').screenshot({ path: path.join(CAPTURAS, '89-detalle-compras-epp.png') });
      const infoEpp = await d2.page.evaluate(() => {
        const cards = [...document.querySelectorAll('#detCuerpo .det-card')];
        const vals = cards.map(c => parseInt((c.querySelector('.det-val')?.textContent || '').replace(/\D/g, ''), 10) || 0);
        const tot = parseInt((document.querySelector('#detCuerpo .det-total .valor')?.textContent || '').replace(/\D/g, ''), 10) || 0;
        return {
          titulo: document.getElementById('shDetalleT').textContent.trim(),
          role: document.querySelector('#shDetalle .sheet')?.getAttribute('role') || document.getElementById('shDetalle').getAttribute('role') || '',
          n: cards.length,
          suma: vals.reduce((s, x) => s + x, 0),
          tot,
          primeroTit: cards[0]?.querySelector('.card-title')?.textContent.trim() || ''
        };
      });
      const valBarraEpp = parsePesos((barEpp.valorTxt.split('·')[0] || ''));
      const cantBarraEpp = parseInt((barEpp.valorTxt.split('·')[1] || '0').replace(/\D/g, ''), 10) || 0;
      log('14. Tocar barra «EPP» abre Detalle con N compras y total igual al valor de la barra',
        /EPP/.test(infoEpp.titulo) && infoEpp.role === 'dialog' && infoEpp.n === cantBarraEpp && infoEpp.n >= 1 && infoEpp.tot === valBarraEpp && infoEpp.suma === valBarraEpp,
        JSON.stringify({ barEpp, valBarraEpp, cantBarraEpp, infoEpp }));

      // Descargar Excel de este detalle
      const [dlDet] = await Promise.all([
        d2.page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
        d2.page.click('#detExcel')
      ]);
      let filasExcelDet = -1;
      if (dlDet) {
        const rutaDet = path.join(CAPTURAS, 'd2-detalle-epp.xlsx');
        await dlDet.saveAs(rutaDet);
        filasExcelDet = await d2.page.evaluate(async b64 => {
          const E = await window.Excel.cargar(), wb = new E.Workbook();
          await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
          const ws = wb.worksheets[0];
          return ws ? Math.max(0, ws.rowCount - 4) : -1;
        }, fs.readFileSync(rutaDet).toString('base64'));
      }
      log('14. «Descargar este detalle» baja un Excel con las mismas filas del detalle',
        !!dlDet && /\.xlsx$/i.test(dlDet.suggestedFilename()) && filasExcelDet === infoEpp.n,
        JSON.stringify({ arch: dlDet?.suggestedFilename(), filasExcelDet, esperado: infoEpp.n }));

      // Tocar una compra dentro del detalle abre su vista (#shAccion)
      await d2.page.click('#detCuerpo .det-card[data-det-fila="0"]');
      await hasta(d2.page, () => !document.getElementById('shAccion').hidden);
      const compraAbiertaTit = await d2.page.evaluate(() => document.getElementById('acT').textContent.trim());
      log('14. Tocar una compra dentro del Detalle abre su vista de compra',
        !!compraAbiertaTit && compraAbiertaTit === infoEpp.primeroTit,
        `detalle=${infoEpp.primeroTit} | compra=${compraAbiertaTit}`);
      await d2.page.keyboard.press('Escape');
      await hasta(d2.page, () => document.getElementById('shAccion').hidden && !document.getElementById('shDetalle').hidden);
      await cerrarDet();
      const focoVolvio = await d2.page.evaluate(detId => document.activeElement?.dataset?.det === detId, barEpp.det);
      log('14. Escape cierra el Detalle y devuelve el foco al botón que lo abrió', focoVolvio);
    }

    // 14.2 Tarjetas «Salió de bodega» y «Entró a bodega»: suma del detalle == cifra de la tarjeta
    const probarTarjetaInv = async (reTit, nombre) => {
      const cardInfo = await d2.page.evaluate(rs => {
        const re = new RegExp(rs, 'i');
        const b = [...document.querySelectorAll('#invContenido .resumen-grid button.card[data-det]')].find(c => re.test(c.textContent));
        return b ? { det: b.dataset.det, val: parseInt((b.querySelector('.rm-n')?.textContent || '').replace(/\D/g, ''), 10) || 0, txt: b.textContent.trim() } : null;
      }, reTit.source);
      if (!cardInfo) { log(`14. Tarjeta «${nombre}» abre su detalle y cuadra con la cifra`, false, 'no encontrada'); return null; }
      await d2.page.click(`#invContenido button.card[data-det="${cardInfo.det}"]`);
      await hasta(d2.page, () => !document.getElementById('shDetalle').hidden);
      const detInfo = await d2.page.evaluate(() => {
        const cards = [...document.querySelectorAll('#detCuerpo .det-card')];
        const suma = cards.reduce((s, c) => s + (parseInt((c.querySelector('.det-val')?.textContent || '').replace(/\D/g, ''), 10) || 0), 0);
        const tot = parseInt((document.querySelector('#detCuerpo .det-total .valor')?.textContent || '').replace(/\D/g, ''), 10) || 0;
        return { n: cards.length, suma, tot };
      });
      await cerrarDet();
      log(`14. Tarjeta «${nombre}» abre su lista y la suma coincide con la cifra de la tarjeta`,
        detInfo.n >= 1 && detInfo.suma === cardInfo.val && detInfo.tot === cardInfo.val,
        JSON.stringify({ card: cardInfo.val, detInfo }));
      return cardInfo.val;
    };
    const salEsteMes = await probarTarjetaInv(/Salió de bodega este mes/, 'Salió de bodega');
    const entEsteMes = await probarTarjetaInv(/Entró a bodega este mes/, 'Entró a bodega');

    // 14.3 Cambiar período a «Mes anterior» cambia cifras y detalle de forma coherente
    await d2.page.selectOption('#invContenido select[data-res-persel]', 'mesAnt');
    await hasta(d2.page, () => document.querySelector('#invContenido select[data-res-persel]')?.value === 'mesAnt' && /el mes anterior/.test(document.getElementById('invContenido').textContent));
    const salMesAnt = await d2.page.evaluate(() => {
      const b = [...document.querySelectorAll('#invContenido .resumen-grid button.card[data-det]')].find(c => /Salió de bodega el mes anterior/i.test(c.textContent));
      return b ? { det: b.dataset.det, val: parseInt((b.querySelector('.rm-n')?.textContent || '').replace(/\D/g, ''), 10) || 0 } : null;
    });
    let mesAntCuadra = false;
    if (salMesAnt) {
      await d2.page.click(`#invContenido button.card[data-det="${salMesAnt.det}"]`);
      await hasta(d2.page, () => !document.getElementById('shDetalle').hidden);
      const detAnt = await d2.page.evaluate(() => {
        const cards = [...document.querySelectorAll('#detCuerpo .det-card')];
        const suma = cards.reduce((s, c) => s + (parseInt((c.querySelector('.det-val')?.textContent || '').replace(/\D/g, ''), 10) || 0), 0);
        const tot = parseInt((document.querySelector('#detCuerpo .det-total .valor')?.textContent || '').replace(/\D/g, ''), 10) || 0;
        return { n: cards.length, suma, tot };
      });
      await cerrarDet();
      mesAntCuadra = detAnt.suma === salMesAnt.val && (detAnt.n === 0 || detAnt.tot === salMesAnt.val);
    }
    log('14. Cambiar período a «Mes anterior» actualiza etiquetas, cifras y detalle de forma coherente',
      !!salMesAnt && mesAntCuadra && (salMesAnt.val !== salEsteMes || salMesAnt.val >= 0),
      JSON.stringify({ salEsteMes, entEsteMes, salMesAnt, mesAntCuadra }));
    await d2.page.selectOption('#invContenido select[data-res-persel]', 'mes');
    await hasta(d2.page, () => document.querySelector('#invContenido select[data-res-persel]')?.value === 'mes');

    // 14.4 Paginación >50 filas en Detalle («Ver más»)
    const pagOk = await d2.page.evaluate(() => {
      const filas = Array.from({ length: 65 }, (_, i) => ({ titulo: `Registro ${i + 1}`, valor: '$ 1.000', raw: i }));
      window.Detalle.abrir({ titulo: 'Prueba larga', sub: '65 registros', filas, total: { etiqueta: 'Total', valor: '$ 65.000' } });
      const ini = document.querySelectorAll('#detCuerpo .det-card').length;
      const btn = document.querySelector('#detCuerpo [data-det-mas]');
      const txtBtn = btn ? btn.textContent.trim() : '';
      if (btn) btn.click();
      const fin = document.querySelectorAll('#detCuerpo .det-card').length;
      const quedaBtn = !!document.querySelector('#detCuerpo [data-det-mas]');
      return { ini, txtBtn, fin, quedaBtn };
    });
    await cerrarDet();
    log('14. Detalle con más de 50 filas muestra 50 y botón «Ver más» que carga el resto',
      pagOk.ini === 50 && /15 más/.test(pagOk.txtBtn) && pagOk.fin === 65 && !pagOk.quedaBtn, JSON.stringify(pagOk));

    // 14.5 Jefe (Panorama) ve «Lo urgente» + las 3 gráficas con selector
    await cambiar(d2.page, 'jefe');
    await irVistaD2('inventario', '#invSecciones', 'panorama');
    const panOk = await d2.page.evaluate(() => {
      const txt = document.getElementById('invContenido').textContent;
      const nGraf = document.querySelectorAll('#invContenido [data-graf]').length;
      const secs = [
        /Lo urgente/, /Movimiento de bodega/, /Salidas/, /Entradas/, /Traslados/,
        /Compras \(/, /Persona que pidió/, /Categoría/, /Proveedor/, /Estado/,
        /Pedidos de material/
      ];
      return { ok: nGraf === 3 && secs.every(r => r.test(txt)), nGraf, faltan: secs.filter(r => !r.test(txt)).map(r => r.source) };
    });
    log('14. Jefe en Panorama ve «Lo urgente» y las 3 gráficas con selector de Inventario',
      panOk.ok, JSON.stringify(panOk));

    // 14.6 Vehículos (Resumen): tarjeta y barra abren Detalle con conteo correcto y abren hoja de vida
    await irVistaD2('vehiculos', '#vehSecciones', 'resumen');
    await hasta(d2.page, () => document.querySelectorAll('#vehContenido button.bf-btn[data-det]').length >= 3);
    await d2.page.screenshot({ path: path.join(CAPTURAS, '90-resumen-vehiculos-detalle.png'), fullPage: true });
    const vehCard = await d2.page.evaluate(() => {
      const b = [...document.querySelectorAll('#vehContenido .resumen-grid button.card[data-det]')].find(c => /Costo total de los carros este mes/i.test(c.textContent));
      return b ? { det: b.dataset.det, val: parseInt((b.querySelector('.rm-n')?.textContent || '').replace(/\D/g, ''), 10) || 0 } : null;
    });
    let vehCardOk = false;
    if (vehCard) {
      await d2.page.click(`#vehContenido button.card[data-det="${vehCard.det}"]`);
      await hasta(d2.page, () => !document.getElementById('shDetalle').hidden);
      const r = await d2.page.evaluate(() => {
        const cs = [...document.querySelectorAll('#detCuerpo .det-card')];
        const suma = cs.reduce((s, c) => s + (parseInt((c.querySelector('.det-val')?.textContent || '').replace(/\D/g, ''), 10) || 0), 0);
        return { n: cs.length, suma };
      });
      await cerrarDet();
      vehCardOk = r.n === 7 && r.suma === vehCard.val;
    }
    const barVeh = await barraDeSeccion('vehContenido', /Uso \(|Costos \(/);
    let vehBarOk = false;
    if (barVeh) {
      await d2.page.click(`#vehContenido button.bf-btn[data-det="${barVeh.det}"]`);
      await hasta(d2.page, () => !document.getElementById('shDetalle').hidden && document.querySelectorAll('#detCuerpo .det-card').length >= 1);
      const nDet = await d2.page.evaluate(() => document.querySelectorAll('#detCuerpo .det-card').length);
      await d2.page.click('#detCuerpo .det-card[data-det-fila="0"]');
      await hasta(d2.page, () => !document.getElementById('shVeh').hidden);
      const abrioVeh = await d2.page.evaluate(() => !document.getElementById('shVeh').hidden && /[A-Z]{3}\s?\d{3}/.test(document.getElementById('veT').textContent));
      await d2.page.keyboard.press('Escape');
      await hasta(d2.page, () => document.getElementById('shVeh').hidden);
      await cerrarDet();
      const espN = parseInt((barVeh.valorTxt.split('·').pop() || '0').replace(/\D/g, ''), 10) || 0;
      vehBarOk = nDet >= 1 && (espN === 0 || nDet === espN) && abrioVeh;
    }
    log('14. Vehículos Resumen: tarjeta y barra abren Detalle con conteo/suma correctos y abren la hoja de vida del carro',
      vehCardOk && vehBarOk, JSON.stringify({ vehCard, vehCardOk, barVeh, vehBarOk }));

    // 14.7 Equipos (Resumen): tarjeta y barra abren Detalle con conteo correcto y abren hoja de vida
    await irVistaD2('equipos', '#eqSecciones', 'resumen');
    await hasta(d2.page, () => document.querySelectorAll('#eqContenido button.bf-btn[data-det]').length >= 3);
    await d2.page.screenshot({ path: path.join(CAPTURAS, '91-resumen-equipos-detalle.png'), fullPage: true });
    const eqCard = await d2.page.evaluate(() => {
      const b = [...document.querySelectorAll('#eqContenido .resumen-grid button.card[data-det]')].find(c => /Equipos \(hoy\)/i.test(c.textContent));
      return b ? { det: b.dataset.det, n: parseInt((b.querySelector('.rm-n')?.textContent || '').replace(/\D/g, ''), 10) || 0 } : null;
    });
    let eqCardOk = false;
    if (eqCard) {
      await d2.page.click(`#eqContenido button.card[data-det="${eqCard.det}"]`);
      await hasta(d2.page, () => !document.getElementById('shDetalle').hidden);
      const nDet = await d2.page.evaluate(() => document.querySelectorAll('#detCuerpo .det-card').length);
      await cerrarDet();
      eqCardOk = nDet === eqCard.n && nDet >= 1;
    }
    const barEq = await barraDeSeccion('eqContenido', /Equipos por/);
    let eqBarOk = false;
    if (barEq) {
      await d2.page.click(`#eqContenido button.bf-btn[data-det="${barEq.det}"]`);
      await hasta(d2.page, () => !document.getElementById('shDetalle').hidden && document.querySelectorAll('#detCuerpo .det-card').length >= 1);
      const nDet = await d2.page.evaluate(() => document.querySelectorAll('#detCuerpo .det-card').length);
      await d2.page.click('#detCuerpo .det-card[data-det-fila="0"]');
      await hasta(d2.page, () => !document.getElementById('shEq').hidden);
      const abrioEq = await d2.page.evaluate(() => !document.getElementById('shEq').hidden && /DEMO-/.test(document.getElementById('eqT').textContent));
      await d2.page.keyboard.press('Escape');
      await hasta(d2.page, () => document.getElementById('shEq').hidden);
      const espN = parseInt(barEq.valorTxt.replace(/\D/g, ''), 10) || 0;
      eqBarOk = nDet === espN && abrioEq;
      // 14.8 360 px y tema oscuro con Detalle abierto (sin desbordes)
      await d2.page.setViewportSize({ width: 360, height: 800 });
      await d2.page.emulateMedia({ colorScheme: 'dark' });
      await d2.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await esp(250);
      const cabeDet360 = await d2.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#shDetalle .sheet').scrollWidth <= document.querySelector('#shDetalle .sheet').clientWidth + 2);
      await d2.page.locator('#shDetalle .sheet').screenshot({ path: path.join(CAPTURAS, '92-detalle-360px-oscuro.png') });
      await cerrarDet();
      const cabeRes360 = await d2.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      log('14. Detalle y Resumen caben bien a 360 px y en tema oscuro sin desborde',
        cabeDet360 && cabeRes360, JSON.stringify({ cabeDet360, cabeRes360 }));
    }
    log('14. Equipos Resumen: tarjeta y barra abren Detalle con conteo correcto y abren la hoja de vida del equipo',
      eqCardOk && eqBarOk, JSON.stringify({ eqCard, eqCardOk, barEq, eqBarOk }));

    log('14. Resúmenes con detalle (Fase D2): sin errores de consola ni salidas a internet', d2.errores.length === 0, d2.errores.join(' | '));
    await d2.ctx.close();
  }

  // ==================== 15. INFORME DE LOS COORDINADORES (FASE D3) ====================
  console.log('\n15. Informe de los coordinadores');
  {
    const d3 = await telefono({ ancho: 960 });
    const cambiarD3 = async correo => {
      await d3.page.click('#btnPersona');
      await d3.page.waitForSelector('#shPersona:not([hidden])');
      await d3.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
      await d3.page.click(`#personaLista [data-correo="${correo}"]`);
      await hasta(d3.page, c => window.App && window.App.S.persona && window.App.S.persona.correo === c && document.getElementById('shPersona').hidden, correo);
      await esp(250);
    };
    const bajarExcelD3 = async (sel, nombreArchivo) => {
      const [dl] = await Promise.all([
        d3.page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
        d3.page.click(sel)
      ]);
      if (!dl) return { dl: null, hojas: [] };
      const ruta = path.join(CAPTURAS, nombreArchivo);
      await dl.saveAs(ruta);
      const hojas = await d3.page.evaluate(async b64 => {
        const E = await window.Excel.cargar(), wb = new E.Workbook();
        await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
        return wb.worksheets.map(ws => {
          const titulos = []; ws.getRow(4).eachCell(c => titulos.push(String(c.value)));
          const filas = [];
          for (let i = 5; i <= ws.rowCount; i++) {
            const v = [];
            for (let j = 1; j <= titulos.length; j++) v.push(ws.getRow(i).getCell(j).value == null ? '' : String(ws.getRow(i).getCell(j).value));
            if (v.some(Boolean)) filas.push(v);
          }
          return { nombre: ws.name, titulos, filas };
        });
      }, fs.readFileSync(ruta).toString('base64'));
      return { dl, hojas };
    };

    await d3.page.goto(URL);
    // Sembrar con Jefe de prueba
    await entrar(d3.page, 'jefe');
    await datosListos(d3.page);

    // 15.1 Gerente: tarjeta «Informes de coordinadores: 4 de 9 enviados», lista de lectura, informe general con Coordinadores y «Falta por enviar» + Excel con hoja «Coordinadores» y «Temas para decidir»
    await cambiarD3('gerente.oscar.munoz@example.com');
    await hasta(d3.page, () => !!document.getElementById('btnListaCoordinadores'));
    const dirCardTxt = await texto(d3.page, '#btnListaCoordinadores');
    log('15. Gerente ve en Inicio «Informes de coordinadores: 4 de 9 enviados»',
      /Informes de coordinadores:\s*4 de 9 enviados/.test(dirCardTxt), dirCardTxt);
    await d3.page.click('#btnListaCoordinadores');
    await hasta(d3.page, () => !document.getElementById('shSemanal').hidden && /Enviados \(4\)/.test(document.getElementById('semCuerpo').textContent));
    const listaDirOk = await d3.page.evaluate(() => {
      const txt = document.getElementById('semCuerpo').textContent;
      return /Mauricio Giraldo/.test(txt) && /Wilson Muñoz/.test(txt) && /Ángel Ortiz/.test(txt) && /Margaret Pulido/.test(txt)
        && /Falta por enviar \(5\)/.test(txt)
        && /Luisa Quintero[\s\S]{0,80}Tiene borrador/.test(txt)
        && /Osler Monroy[\s\S]{0,80}Sin empezar/.test(txt)
        && !/póliza de seriedad/.test(txt);   // el borrador de Luisa NUNCA se muestra
    });
    log('15. Lista de coordinadores (Gerente): muestra los 4 enviados y «Falta por enviar (5)» con «Tiene borrador» para Luisa sin revelar su texto',
      listaDirOk, (await texto(d3.page, '#semCuerpo')).slice(0, 300));
    await d3.page.click('#semCuerpo [data-sem="leer-doc"]');
    await hasta(d3.page, () => !!document.querySelector('#semCuerpo .sem-leer-doc'));
    log('15. Tocar un informe enviado abre su vista de lectura completa',
      await d3.page.evaluate(() => /¿Qué se hizo\?/.test(document.getElementById('semCuerpo').textContent)));
    await d3.page.keyboard.press('Escape');
    await hasta(d3.page, () => document.getElementById('shSemanal').hidden);

    // Informe general del Gerente con área «Coordinadores»
    await d3.page.click('#btnInformeGeneral');
    await hasta(d3.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo select[data-inf-multisel="areas"] option[value="coordinadores"]'));
    await d3.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(d3.page, () => !!document.querySelector('#infCuerpo .inf-area[data-area="coordinadores"]'));
    const genCoordOk = await d3.page.evaluate(() => {
      const sec = document.querySelector('#infCuerpo .inf-area[data-area="coordinadores"]');
      const txt = sec ? sec.textContent : '';
      const temasTxt = document.querySelector('#infCuerpo .inf-reunion')?.textContent || '';
      return /Mauricio Giraldo/.test(txt) && /Wilson Muñoz/.test(txt) && /Ángel Ortiz/.test(txt) && /Margaret Pulido/.test(txt)
        && /Falta por enviar \(5\)/.test(txt)
        && /Luisa Quintero/.test(txt) && /Tiene borrador/.test(txt) && /Osler Monroy/.test(txt)
        && !/póliza de seriedad/.test(txt)
        && /Coordinadores ·/.test(temasTxt);
    });
    log('15. Informe general (Gerente) con área «Coordinadores»: muestra los 4 enviados, «Falta por enviar» con los nombres correctos (sin texto del borrador) y junta los temas al final',
      genCoordOk);
    await d3.page.evaluate(() => document.querySelector('#infCuerpo .inf-area[data-area="coordinadores"]')?.scrollIntoView({ block: 'start' }));
    await esp(200);
    await d3.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '96-informe-general-coordinadores.png') });
    const exGenD3 = await bajarExcelD3('#infCuerpo [data-inf="excel"]', 'd3-informe-general-coordinadores.xlsx');
    const hCoord = exGenD3.hojas.find(h => h.nombre === 'Coordinadores');
    const hTemas = exGenD3.hojas.find(h => h.nombre === 'Temas para decidir');
    log('15. Excel del informe general del Gerente es simple: Resumen y Alertas, sin las hojas de detalle (Coordinadores, Temas para decidir)',
      !hCoord && !hTemas && exGenD3.hojas.some(h => h.nombre === 'Resumen general'),
      JSON.stringify(exGenD3.hojas.map(h => [h.nombre, h.filas.length])));
    await d3.page.keyboard.press('Escape');
    await hasta(d3.page, () => document.getElementById('shInforme').hidden);
    // El detalle (hojas de Coordinadores y Temas) lo baja la Jefe, que ve todo
    await cambiarD3('jefe.carolina.castillo@example.com');
    await d3.page.click('#btnInformeGeneral');
    await hasta(d3.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo select[data-inf-multisel="areas"] option[value="coordinadores"]'));
    await d3.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(d3.page, () => !!document.querySelector('#infCuerpo .inf-area[data-area="coordinadores"]'));
    const exJefD3 = await bajarExcelD3('#infCuerpo [data-inf="excel"]', 'd3-informe-general-coordinadores-jefe.xlsx');
    const hCoordJ = exJefD3.hojas.find(h => h.nombre === 'Coordinadores'), hTemasJ = exJefD3.hojas.find(h => h.nombre === 'Temas para decidir');
    log('15. Excel del informe general de la Jefe trae la hoja «Coordinadores» (4 filas) y «Temas para decidir»',
      !!hCoordJ && hCoordJ.filas.length === 4 && !!hTemasJ && hTemasJ.filas.length === 4,
      JSON.stringify(exJefD3.hojas.map(h => [h.nombre, h.filas.length])));
    await d3.page.keyboard.press('Escape');
    await hasta(d3.page, () => document.getElementById('shInforme').hidden);

    // 15.2 Margaret Pulido (SGI) ve la tarjeta, guarda borrador y envía; Milena Bermúdez (sin permiso) no ve la tarjeta
    await cambiarD3('profesional.milena.bermudez@example.com');
    log('15. Milena Bermúdez (Profesional SGI, sin permiso) NO ve la tarjeta «Mi informe para la reunión del miércoles»',
      await d3.page.evaluate(() => document.getElementById('inicioMiInforme').hidden && !document.getElementById('btnMiInformeSemanal')));

    await cambiarD3('profesional.margaret.pulido@example.com');
    await hasta(d3.page, () => !document.getElementById('inicioMiInforme').hidden && !!document.getElementById('btnMiInformeSemanal'));
    await d3.page.screenshot({ path: path.join(CAPTURAS, '93-inicio-mi-informe-sgi.png'), fullPage: true });
    // Limpia el documento sembrado de Margaret de esta semana para probar el ciclo completo Sin empezar -> Borrador -> Enviado
    await d3.page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
      const sem = window.Semanal.semanaActual().semanaIni;
      const id = window.Semanal.docId(sem, 'profesional.margaret.pulido@example.com');
      if (d.informesSemanales) delete d.informesSemanales[id];
      localStorage.setItem('__fb_datos', JSON.stringify(d));
    });
    await d3.page.reload();
    await hasta(d3.page, () => !!document.getElementById('btnMiInformeSemanal') && /Sin empezar/.test(document.getElementById('btnMiInformeSemanal').textContent));
    await d3.page.click('#btnMiInformeSemanal');
    await hasta(d3.page, () => !document.getElementById('shSemanal').hidden && !!document.getElementById('semHecho'));
    await d3.page.fill('#semHecho', 'Se realizaron 3 inspecciones SGI en campo y seguimiento a protocolos.');
    await d3.page.fill('#semPendiente', 'Cerrar informe fotográfico de la visita de ayer.');
    await d3.page.fill('#semProblemas', 'Retraso en entrega de botas talla 40.');
    await d3.page.fill('#semRecomendaciones', 'Mantener stock mínimo de EPP en todas las sedes.');
    await d3.page.fill('#semTemas', 'Aprobar fechas de auditoría interna SGI.');
    await d3.page.click('#semCuerpo [data-sem="agregar-cifra"]');
    await d3.page.fill('#semCifrasLista [data-sem-ct]', 'Inspecciones SGI');
    await d3.page.fill('#semCifrasLista [data-sem-cv]', '3');
    await d3.page.locator('#shSemanal .sheet').screenshot({ path: path.join(CAPTURAS, '94-formulario-informe-semanal.png') });
    // Auto-guardado en sessionStorage antes de guardar en Firebase
    const enSS = await d3.page.evaluate(() => {
      const sem = window.Semanal.semanaActual().semanaIni;
      return !!sessionStorage.getItem('semanal.borr.' + window.Semanal.claveAutor('profesional.margaret.pulido@example.com') + '.' + sem);
    });
    log('15. Auto-guardado en sessionStorage respalda el texto mientras Margaret escribe', enSS);
    await d3.page.click('#semCuerpo [data-sem="borrador"]');
    await hasta(d3.page, () => /Borrador guardado/.test(document.getElementById('semCuerpo').textContent));
    log('15. Margaret guarda borrador en Firebase y queda con estado «borrador»',
      await d3.page.evaluate(() => {
        const d = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
        const id = window.Semanal.docId(window.Semanal.semanaActual().semanaIni, 'profesional.margaret.pulido@example.com');
        return d.informesSemanales && d.informesSemanales[id] && d.informesSemanales[id].estado === 'borrador';
      }));
    await d3.page.click('#semCuerpo [data-sem="enviar"]');
    await hasta(d3.page, () => /Enviado el /.test(document.getElementById('semCuerpo').textContent) && /Guardar cambios/.test(document.getElementById('semCuerpo').textContent));
    const exMarg = await bajarExcelD3('#semCuerpo [data-sem="excel"]', 'd3-informe-margaret.xlsx');
    log('15. Margaret envía su informe (queda «enviado» con su cifra y baja su Excel)',
      !!exMarg.dl && exMarg.hojas.some(h => h.nombre === 'Informe semanal') && exMarg.hojas.some(h => h.nombre === 'Cifras'),
      JSON.stringify(exMarg.hojas.map(h => h.nombre)));
    await d3.page.keyboard.press('Escape');
    await hasta(d3.page, () => document.getElementById('shSemanal').hidden && /Enviado/.test(document.getElementById('btnMiInformeSemanal').textContent));

    // 15.3 Mauricio Giraldo (Coord. Compras) ve «Tus cifras de la semana» + historial; TI (Ángel) ve Equipos más completo
    await cambiarD3('coordcompras.mauricio.giraldo@example.com');
    await hasta(d3.page, () => !!document.getElementById('btnMiInformeSemanal'));
    await d3.page.click('#btnMiInformeSemanal');
    await hasta(d3.page, () => !document.getElementById('shSemanal').hidden && /Tus cifras de la semana/.test(document.getElementById('semCuerpo').textContent));
    const mauOk = await d3.page.evaluate(() => {
      const txt = document.getElementById('semCuerpo').textContent;
      return /Tus cifras de la semana/.test(txt) && /Compras/.test(txt)
        && !!document.querySelector('#semCuerpo [data-sem="ver-completo"]')
        && document.querySelectorAll('#semCuerpo .sem-auto-it').length >= 2
        && document.querySelectorAll('#semCuerpo .sem-hist-card').length >= 1;
    });
    log('15. Mauricio Giraldo (Coord. Compras) ve «Tus cifras de la semana», «Ver mi informe completo» y su historial de semanas anteriores', mauOk);
    await d3.page.locator('#shSemanal .sheet').screenshot({ path: path.join(CAPTURAS, '95-formulario-compras-cifras-auto.png') });
    await d3.page.keyboard.press('Escape');
    await hasta(d3.page, () => document.getElementById('shSemanal').hidden);

    // TI (Ángel Ortiz): ve «Tus cifras de la semana» y el informe de Equipos trae los indicadores completos de TI
    await cambiarD3('soporte.angel.ortiz@example.com');
    await hasta(d3.page, () => !!document.getElementById('btnMiInformeSemanal'));
    await d3.page.click('#btnMiInformeSemanal');
    await hasta(d3.page, () => !document.getElementById('shSemanal').hidden && /Tus cifras de la semana/.test(document.getElementById('semCuerpo').textContent));
    await d3.page.click('#semCuerpo [data-sem="ver-completo"]');
    await hasta(d3.page, () => !document.getElementById('shInforme').hidden);
    // «Mi informe» se cierra para que el informe completo no quede tapado detrás (antes solo se oscurecía la pantalla).
    const verCompletoArriba = await d3.page.evaluate(() => {
      if (!document.getElementById('shSemanal').hidden) return false;
      const b = document.querySelector('#infCuerpo [data-inf="ver"]'); if (!b) return false;
      const r = b.getBoundingClientRect(), enCima = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!enCima && !!enCima.closest('#shInforme');
    });
    log('15. «Ver mi informe completo» cierra «Mi informe» y el informe queda a la vista (no tapado)', verCompletoArriba);
    await d3.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(d3.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    const tiInfOk = await d3.page.evaluate(() => {
      const txt = document.querySelector('#infCuerpo .inf-doc')?.textContent || '';
      return /Mantenimientos hechos/.test(txt) && /Backups hechos/.test(txt) && /sin backup reciente/i.test(txt)
        && /Equipos en Recibidos \(hoy\)/.test(txt) && /Sin mantenimiento > 6 meses \(hoy\)/.test(txt)
        && /Garantías ≤ 90 días \(hoy\)/.test(txt) && /Tareas atrasadas \(hoy\)/.test(txt);
    });
    log('15. TI (Ángel Ortiz): «Ver mi informe completo» abre el informe de Equipos con Recibidos, > 6 meses sin mtto, sin backup reciente, garantías ≤ 90 días y tareas atrasadas', tiInfOk);

    // 15.4 360 px y tema oscuro en #shSemanal (sin desbordes)
    await d3.page.keyboard.press('Escape');
    await hasta(d3.page, () => document.getElementById('shInforme').hidden);
    await d3.page.click('#btnMiInformeSemanal');
    await hasta(d3.page, () => !document.getElementById('shSemanal').hidden && !!document.getElementById('semHecho'));
    await d3.page.setViewportSize({ width: 360, height: 800 });
    await d3.page.emulateMedia({ colorScheme: 'dark' });
    await d3.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await esp(250);
    const cabeD3 = await d3.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('#shSemanal .sheet').scrollWidth <= document.querySelector('#shSemanal .sheet').clientWidth + 2);
    await d3.page.locator('#shSemanal .sheet').screenshot({ path: path.join(CAPTURAS, '97-semanal-360px-oscuro.png') });
    log('15. Formulario de informe semanal cabe bien a 360 px y en tema oscuro sin desborde', cabeD3);
    await d3.page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await d3.page.emulateMedia({ colorScheme: 'light' });
    await d3.page.setViewportSize({ width: 960, height: 860 });
    await d3.page.keyboard.press('Escape');
    await hasta(d3.page, () => document.getElementById('shSemanal').hidden);

    // 15.5 El Administrador (cuenta propia) pone y quita el permiso informeSemanal y la tarjeta aparece y desaparece
    const salirD3 = async () => {
      await d3.page.click('#btnPersona');
      await d3.page.waitForSelector('#shPersona:not([hidden])');
      await d3.page.click('#btnSalir');
      await hasta(d3.page, () => !document.getElementById('vEntrada').hidden);
    };
    await salirD3();
    // Siembra una cuenta propia de Administrador y una cuenta propia de Colaborador (sin informeSemanal)
    await d3.page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
      d.usuarios = d.usuarios || {};
      d.usuarios['uid-d3-admin'] = { nombre: 'Admin D3', correo: 'admin.d3@ejemplo.test', rol: 'admin', codigo: 'X', activo: true, en: new Date().toISOString() };
      d.usuarios['uid-d3-col'] = { nombre: 'Colaborador D3', correo: 'col.d3@ejemplo.test', rol: 'colaborador', codigo: 'X', activo: true, en: new Date().toISOString() };
      localStorage.setItem('__fb_datos', JSON.stringify(d));
      const us = JSON.parse(localStorage.getItem('__fb_usuarios') || '{}');
      us['admin.d3@ejemplo.test'] = { uid: 'uid-d3-admin', correo: 'admin.d3@ejemplo.test', clave: 'clave-d3-12345', verificado: true };
      us['col.d3@ejemplo.test'] = { uid: 'uid-d3-col', correo: 'col.d3@ejemplo.test', clave: 'clave-d3-12345', verificado: true };
      localStorage.setItem('__fb_usuarios', JSON.stringify(us));
    });
    const entrarRealD3 = async correo => {
      await d3.page.click('#ctPestanas [data-modo="entrar"]');
      await d3.page.fill('#ctCorreo', correo);
      await d3.page.fill('#ctClave', 'clave-d3-12345');
      await d3.page.click('#ctBoton');
      await hasta(d3.page, c => !document.getElementById('vInicio').hidden && window.App.S.persona && window.App.S.persona.correo === c, correo);
      await esp(250);
    };
    await entrarRealD3('col.d3@ejemplo.test');
    const antesD3 = await d3.page.evaluate(() => document.getElementById('inicioMiInforme').hidden && !document.getElementById('btnMiInformeSemanal'));
    await salirD3();

    // Administrador activa informeSemanal al colaborador
    await entrarRealD3('admin.d3@ejemplo.test');
    await d3.page.click('#btnPersona'); await d3.page.waitForSelector('#shPersona:not([hidden])');
    await d3.page.click('#btnGente');
    await hasta(d3.page, () => !document.getElementById('shGente').hidden && !!document.querySelector('#genteCuerpo input[data-g="funcion"][data-id="uid-d3-col"][data-f="informeSemanal"][value="si"]'));
    await d3.page.evaluate(() => document.querySelector('#genteCuerpo input[data-g="funcion"][data-id="uid-d3-col"][data-f="informeSemanal"][value="si"]').click());
    await hasta(d3.page, () => {
      const u = JSON.parse(localStorage.getItem('__fb_datos') || '{}').usuarios?.['uid-d3-col'];
      return u && u.funciones && u.funciones.informeSemanal === true;
    });
    await d3.page.keyboard.press('Escape');
    await salirD3();

    await entrarRealD3('col.d3@ejemplo.test');
    const conPermD3 = await hasta(d3.page, () => !document.getElementById('inicioMiInforme').hidden && !!document.getElementById('btnMiInformeSemanal'));
    await salirD3();

    // Administrador quita informeSemanal al colaborador
    await entrarRealD3('admin.d3@ejemplo.test');
    await d3.page.click('#btnPersona'); await d3.page.waitForSelector('#shPersona:not([hidden])');
    await d3.page.click('#btnGente');
    await hasta(d3.page, () => !document.getElementById('shGente').hidden && !!document.querySelector('#genteCuerpo input[data-g="funcion"][data-id="uid-d3-col"][data-f="informeSemanal"][value="no"]'));
    await d3.page.evaluate(() => document.querySelector('#genteCuerpo input[data-g="funcion"][data-id="uid-d3-col"][data-f="informeSemanal"][value="no"]').click());
    await hasta(d3.page, () => !document.getElementById('shConfirmar').hidden);
    await d3.page.click('#cfSi');
    await hasta(d3.page, () => {
      const u = JSON.parse(localStorage.getItem('__fb_datos') || '{}').usuarios?.['uid-d3-col'];
      return u && u.funciones && u.funciones.informeSemanal === false;
    });
    await d3.page.keyboard.press('Escape');
    await salirD3();

    await entrarRealD3('col.d3@ejemplo.test');
    const sinPermOtraVez = await d3.page.evaluate(() => document.getElementById('inicioMiInforme').hidden && !document.getElementById('btnMiInformeSemanal'));
    log('15. El Administrador pone y quita el permiso «informeSemanal» en Personas y permisos y la tarjeta aparece y desaparece',
      antesD3 && conPermD3 && sinPermOtraVez, JSON.stringify({ antesD3, conPermD3, sinPermOtraVez }));

    log('15. Informe de los coordinadores (Fase D3): sin errores de consola ni salidas a internet', d3.errores.length === 0, d3.errores.join(' | '));
    await d3.ctx.close();
  }

  // ==================== 16. RESÚMENES COMPACTOS Y DETALLE EN 2 LÍNEAS (FASE E1) ====================
  console.log('\n16. Resúmenes compactos');
  {
    const ALTURA_ANTES_390 = 7675;   // Medido a 390 px en Inventario › Resumen del Gerente antes de la Fase E1
    const e1 = await telefono({ ancho: 390 });
    const irVistaE1 = async (vista, secSel, sec) => {
      await tocar(e1.page, `.tab[data-vista="${vista}"]`);
      const idMap = { inicio: 'vInicio', vehiculos: 'vVehiculos', inventario: 'vInventario', equipos: 'vEquipos', reuniones: 'vReuniones' };
      await hasta(e1.page, ([id, v]) => !document.getElementById(id).hidden && (v === 'inicio' || window.App.S.llegaron.has(v)), [idMap[vista], vista]);
      if (secSel && sec) {
        const sel = `${secSel} [data-sec="${sec}"]`;
        if (await e1.page.locator(sel).count()) { await tocar(e1.page, sel); await esp(250); }
      } else {
        await esp(200);
      }
    };
    const parsePesosE1 = txt => parseInt(String(txt || '').replace(/[^\d-]/g, ''), 10) || 0;

    await e1.page.goto(URL);
    await entrar(e1.page, 'jefe');
    await datosListos(e1.page);

    // 16.1 Jefe en Inventario (Resumen): 3 gráficas con selector, altura ≥ 40 % más corta a 390 px, y Entradas › Proveedor cuadra con tarjeta «Entró a bodega»
    await irVistaE1('inventario', '#invSecciones', 'resumen');
    await hasta(e1.page, () => document.querySelectorAll('#invContenido [data-graf]').length === 3);
    await esp(200);
    await e1.page.screenshot({ path: path.join(CAPTURAS, '98-resumen-inventario-compacto-390.png'), fullPage: true });
    const hDespues390 = await e1.page.evaluate(() => document.documentElement.scrollHeight);
    const reduccionPct = Math.round((1 - hDespues390 / ALTURA_ANTES_390) * 100);
    log(`16. Inventario Resumen (Jefe) a 390 px es al menos 40 % más corto (${hDespues390} px vs ${ALTURA_ANTES_390} px, -${reduccionPct} %)`,
      hDespues390 <= Math.round(ALTURA_ANTES_390 * 0.60), `antes=${ALTURA_ANTES_390} despues=${hDespues390} red=${reduccionPct}%`);

    const nGrafInv = await e1.page.evaluate(() => document.querySelectorAll('#invContenido [data-graf]').length);
    const barrasAntesEnt = await e1.page.evaluate(() => [...document.querySelectorAll('#invContenido [data-graf="inv-mov"] .bf-n')].map(x => x.textContent.trim()).join('|'));
    await e1.page.selectOption('#invContenido [data-graf="inv-mov"] select[data-graf-gruposel]', 'entradas');
    await hasta(e1.page, () => document.querySelector('#invContenido [data-graf="inv-mov"] select[data-graf-gruposel]')?.value === 'entradas');
    await e1.page.selectOption('#invContenido [data-graf="inv-mov"] select[data-graf-opsel]', 'proveedor');
    await hasta(e1.page, () => document.querySelector('#invContenido [data-graf="inv-mov"] select[data-graf-opsel]')?.value === 'proveedor');
    const masEnt = e1.page.locator('#invContenido [data-graf="inv-mov"] [data-graf-mas]');
    if (await masEnt.count()) { await masEnt.click(); await esp(100); }
    const entProvInfo = await e1.page.evaluate(() => {
      const box = document.querySelector('#invContenido [data-graf="inv-mov"]');
      const barras = [...box.querySelectorAll('button.bf-btn[data-det]')].map(b => ({
        n: b.querySelector('.bf-n')?.textContent.trim() || '',
        v: parseInt((b.querySelector('.bf-v')?.textContent.split('·')[0] || '').replace(/\D/g, ''), 10) || 0
      }));
      const card = [...document.querySelectorAll('#invContenido .resumen-grid button.card[data-det]')].find(c => /Entró a bodega este mes/i.test(c.textContent));
      const cardVal = card ? (parseInt((card.querySelector('.rm-n')?.textContent || '').replace(/\D/g, ''), 10) || 0) : -1;
      const lect = box.querySelector('.graf-lectura')?.textContent.trim() || '';
      return { barras, suma: barras.reduce((s, x) => s + x.v, 0), cardVal, lect, nombres: barras.map(x => x.n).join('|') };
    });
    log('16. Inventario tiene exactamente 3 gráficas; Entradas › Proveedor cambia las barras y su suma = tarjeta «Entró a bodega»',
      nGrafInv === 3 && entProvInfo.barras.length >= 1 && entProvInfo.nombres !== barrasAntesEnt && entProvInfo.suma === entProvInfo.cardVal && !!entProvInfo.lect,
      JSON.stringify({ nGrafInv, barrasAntesEnt, entProvInfo }));

    // 16.2 Cambiar desplegables de las gráficas no cambia el período ni la bodega escogida, y recuerda selección
    await e1.page.selectOption('#invContenido select[data-res-persel]', 'tres');
    await hasta(e1.page, () => document.querySelector('#invContenido select[data-res-persel]')?.value === 'tres');
    await e1.page.selectOption('#invContenido select[data-sub-sel="bodRes"]', 'Riohacha');
    await hasta(e1.page, () => document.querySelector('#invContenido select[data-sub-sel="bodRes"]')?.value === 'Riohacha');
    await e1.page.selectOption('#invContenido [data-graf="inv-mov"] select[data-graf-gruposel]', 'salidas');
    await e1.page.selectOption('#invContenido [data-graf="inv-mov"] select[data-graf-opsel]', 'articulo');
    await e1.page.selectOption('#invContenido [data-graf="inv-com"] select[data-graf-opsel]', 'categoria');
    const filtrosIntactos = await e1.page.evaluate(() =>
      document.querySelector('#invContenido select[data-res-persel]')?.value === 'tres'
      && document.querySelector('#invContenido select[data-sub-sel="bodRes"]')?.value === 'Riohacha'
      && document.querySelector('#invContenido [data-graf="inv-mov"] select[data-graf-opsel]')?.value === 'articulo'
      && document.querySelector('#invContenido [data-graf="inv-com"] select[data-graf-opsel]')?.value === 'categoria'
    );
    log('16. Cambiar los selectores de las gráficas no altera el período ni la bodega escogida', filtrosIntactos);

    // 16.3 «Ver todos (n)» muestra todas las barras y «Ver menos» vuelve a 5 (con Todas las bodegas, Últimos 3 meses › Salidas › Artículo)
    await e1.page.selectOption('#invContenido select[data-sub-sel="bodRes"]', 'todas');
    await hasta(e1.page, () => document.querySelector('#invContenido select[data-sub-sel="bodRes"]')?.value === 'todas');
    const verTodosInv = await e1.page.evaluate(() => {
      const box = document.querySelector('#invContenido [data-graf="inv-mov"]');
      const nIni = box.querySelectorAll('button.bf-btn[data-det]').length;
      const btn = box.querySelector('[data-graf-mas]');
      const txtIni = btn ? btn.textContent.trim() : '';
      if (btn) btn.click();
      const nAll = box.querySelectorAll('button.bf-btn[data-det]').length;
      const btn2 = box.querySelector('[data-graf-mas]');
      const txtAll = btn2 ? btn2.textContent.trim() : '';
      if (btn2) btn2.click();
      const nFin = box.querySelectorAll('button.bf-btn[data-det]').length;
      return { nIni, txtIni, nAll, txtAll, nFin };
    });
    log('16. «Ver todos (n)» despliega todas las barras y «Ver menos» vuelve a 5',
      verTodosInv.nIni === 5 && /Ver todos \(\d+\)/.test(verTodosInv.txtIni) && verTodosInv.nAll > 5 && verTodosInv.txtAll === 'Ver menos' && verTodosInv.nFin === 5,
      JSON.stringify(verTodosInv));

    // 16.4 Detalle compacto: línea de resumen arriba, tarjetas ≤ 76 px a 390 px, y sigue abriendo el registro
    await e1.page.selectOption('#invContenido select[data-res-persel]', 'mes');
    await hasta(e1.page, () => document.querySelector('#invContenido select[data-res-persel]')?.value === 'mes');
    const cardSalE1 = await e1.page.evaluate(() => {
      const b = [...document.querySelectorAll('#invContenido .resumen-grid button.card[data-det]')].find(c => /Comprado este mes|Salió de bodega este mes/i.test(c.textContent));
      return b ? b.dataset.det : null;
    });
    let detCompOk = false, detInfoE1 = null;
    if (cardSalE1) {
      await e1.page.click(`#invContenido button.card[data-det="${cardSalE1}"]`);
      await hasta(e1.page, () => !document.getElementById('shDetalle').hidden && document.querySelectorAll('#detCuerpo .det-card').length >= 1);
      await e1.page.locator('#shDetalle .sheet').screenshot({ path: path.join(CAPTURAS, '101-detalle-compacto-390px.png') });
      detInfoE1 = await e1.page.evaluate(() => {
        const resTxt = document.querySelector('#detCuerpo .det-resumen')?.textContent.trim() || '';
        const cards = [...document.querySelectorAll('#detCuerpo .det-card')];
        const altos = cards.map(c => Math.round(c.getBoundingClientRect().height));
        const maxAlto = Math.max(0, ...altos);
        const minAlto = Math.min(999, ...altos);
        return { resTxt, n: cards.length, maxAlto, minAlto };
      });
      await e1.page.click('#detCuerpo .det-card[data-det-fila="0"]');
      await hasta(e1.page, () => !document.getElementById('shAccion').hidden);
      const abrioReg = await e1.page.evaluate(() => !document.getElementById('shAccion').hidden);
      await e1.page.keyboard.press('Escape');
      await hasta(e1.page, () => document.getElementById('shAccion').hidden);
      await e1.page.keyboard.press('Escape');
      await hasta(e1.page, () => document.getElementById('shDetalle').hidden);
      detCompOk = /\d+ registros? · Total /.test(detInfoE1.resTxt) && detInfoE1.maxAlto <= 76 && detInfoE1.minAlto >= 44 && abrioReg;
    }
    log('16. Detalle compacto a 390 px: trae línea de resumen, cada tarjeta mide entre 44 y 76 px (~2 líneas) y abre el registro',
      detCompOk, JSON.stringify(detInfoE1));

    // 16.5 Vehículos tiene 2 gráficas y ya no está «Costo de cada carro este mes»; Equipos tiene 2 gráficas
    await irVistaE1('vehiculos', '#vehSecciones', 'resumen');
    await hasta(e1.page, () => document.querySelectorAll('#vehContenido [data-graf]').length === 2);
    await e1.page.screenshot({ path: path.join(CAPTURAS, '99-resumen-vehiculos-compacto.png'), fullPage: true });
    const vehE1 = await e1.page.evaluate(() => {
      const nGraf = document.querySelectorAll('#vehContenido [data-graf]').length;
      const txt = document.getElementById('vehContenido').textContent;
      const sinRepetida = !/Costo de cada carro este mes/i.test(txt);
      const box = document.querySelector('#vehContenido [data-graf="veh-costos"]');
      const nIni = box ? box.querySelectorAll('button.bf-btn[data-det]').length : 0;
      const tieneVerTodos = !!(box && box.querySelector('[data-graf-mas]'));
      return { nGraf, sinRepetida, nIni, tieneVerTodos, conReuniones: /Carros para las próximas reuniones/.test(txt) };
    });
    log('16. Vehículos Resumen tiene 2 gráficas, quita la lista repetida «Costo de cada carro este mes» y conserva «Carros para las próximas reuniones»',
      vehE1.nGraf === 2 && vehE1.sinRepetida && vehE1.nIni === 5 && vehE1.tieneVerTodos && vehE1.conReuniones,
      JSON.stringify(vehE1));

    await irVistaE1('equipos', '#eqSecciones', 'resumen');
    await hasta(e1.page, () => document.querySelectorAll('#eqContenido [data-graf]').length === 2);
    await e1.page.screenshot({ path: path.join(CAPTURAS, '100-resumen-equipos-compacto.png'), fullPage: true });
    const eqE1 = await e1.page.evaluate(() => ({
      nGraf: document.querySelectorAll('#eqContenido [data-graf]').length,
      txt: document.getElementById('eqContenido').textContent
    }));
    log('16. Equipos Resumen tiene 2 gráficas («Equipos por» y «Atención»)',
      eqE1.nGraf === 2 && /Equipos por/.test(eqE1.txt) && /Atención/.test(eqE1.txt),
      JSON.stringify({ nGraf: eqE1.nGraf }));

    // 16.6 360 px y tema oscuro sin desbordes en Inventario Resumen compacto
    await irVistaE1('inventario', '#invSecciones', 'resumen');
    await e1.page.setViewportSize({ width: 360, height: 800 });
    await e1.page.emulateMedia({ colorScheme: 'dark' });
    await e1.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await esp(250);
    const cabeE1 = await e1.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    await e1.page.screenshot({ path: path.join(CAPTURAS, '102-resumen-compacto-360px-oscuro.png'), fullPage: true });
    log('16. Resúmenes compactos caben bien a 360 px y en tema oscuro sin desborde', cabeE1);

    log('16. Resúmenes compactos (Fase E1): sin errores de consola ni salidas a internet',
      e1.errores.length === 0, e1.errores.join(' | '));
    await e1.ctx.close();
  }

  console.log('17. Consultar (Fase F1)');
  {
    const f1 = await telefono({ ancho: 1120 });
    const irVistaF1 = async (vista, secCont, sec) => {
      const grp = f1.page.locator(`#navLateral details.nav-grupo[data-mod="${vista}"]`);
      if (await grp.count() && !(await grp.evaluate(d => d.open))) await grp.locator('summary').click();
      if (sec) {
        await f1.page.click(`#navLateral [data-mod="${vista}"][data-sec="${sec}"]`);
        await hasta(f1.page, ([v, s]) => !document.getElementById('v' + v[0].toUpperCase() + v.slice(1)).hidden && document.querySelector(`#navLateral [data-mod="${v}"][data-sec="${s}"]`)?.getAttribute('aria-current') === 'page', [vista, sec]);
      } else {
        await f1.page.click(`#navLateral [data-mod="${vista}"]`);
        await hasta(f1.page, v => !document.getElementById('v' + v[0].toUpperCase() + v.slice(1)).hidden, vista);
      }
      await esp(200);
    };
    const cambiarF1 = async correo => {
      await f1.page.click('#btnPersona');
      await f1.page.waitForSelector('#shPersona:not([hidden])');
      await f1.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
      await f1.page.click(`#personaLista [data-correo="${correo}"]`);
      await hasta(f1.page, c => window.App && window.App.S.persona && window.App.S.persona.correo === c && document.getElementById('shPersona').hidden, correo);
      await esp(250);
    };
    const leerTarjetaCons = (page, cont, tituloRe) => page.evaluate(([c, pat]) => {
      const re = new RegExp(pat, 'i');
      const card = [...document.querySelectorAll(`${c} [data-cons-total]`)].find(x => re.test(x.querySelector('.cifra-cab')?.textContent || ''));
      if (!card) return null;
      const valTxt = card.querySelector('.rm-n')?.textContent.trim() || '';
      const metas = [...card.querySelectorAll(':scope > .meta')].map(m => m.textContent.trim());
      return { valTxt, num: parseInt(valTxt.replace(/\D/g, ''), 10) || 0, metas };
    }, [cont, tituloRe.source]);

    await f1.page.goto(URL);
    await entrar(f1.page, 'jefe');
    await datosListos(f1.page);

    // 17.1 Inventario (Jefe): Consultar existe; en «Este mes» Entró y Salió cuadran con Resumen; Salidas + Proyecto Ruta Alta = barra del Resumen
    await irVistaF1('inventario', '#invSecciones', 'resumen');
    await hasta(f1.page, () => !!document.querySelector('#invSecciones [data-sec="consultar"]'));
    const resInvMes = await f1.page.evaluate(() => {
      const leerCard = re => {
        const c = [...document.querySelectorAll('#invContenido .resumen-grid button.card[data-det]')].find(x => re.test(x.textContent));
        return c ? (parseInt((c.querySelector('.rm-n')?.textContent || '').replace(/\D/g, ''), 10) || 0) : -1;
      };
      return { entro: leerCard(/Entró a bodega este mes/i), salio: leerCard(/Salió de bodega este mes/i) };
    });
    // Leer barra «Proyecto Ruta Alta» en Salidas del Resumen
    await f1.page.selectOption('#invContenido [data-graf="inv-mov"] select[data-graf-gruposel]', 'salidas');
    await f1.page.selectOption('#invContenido [data-graf="inv-mov"] select[data-graf-opsel]', 'proyecto');
    await esp(120);
    const barraRutaAlta = await f1.page.evaluate(() => {
      const box = document.querySelector('#invContenido [data-graf="inv-mov"]');
      const b = [...(box ? box.querySelectorAll('button.bf-btn') : [])].find(x => /PRA-02 · Ruta Alta/i.test(x.querySelector('.bf-n')?.textContent || ''));
      return b ? (parseInt((b.querySelector('.bf-v')?.textContent.split('·')[0] || '').replace(/\D/g, ''), 10) || 0) : -1;
    });

    await irVistaF1('inventario', '#invSecciones', 'consultar');
    await hasta(f1.page, () => !!document.querySelector('#invContenido [data-cons-root="inventario"]'));
    await f1.page.screenshot({ path: path.join(CAPTURAS, '103-consultar-escritorio.png'), fullPage: true });
    // Verificar panel al lado en escritorio (>= 900 px)
    const layoutEscr = await f1.page.evaluate(() => {
      const p = document.querySelector('#invContenido [data-cons-panel]')?.getBoundingClientRect();
      const r = document.querySelector('#invContenido [data-cons-resultados]')?.getBoundingClientRect();
      return p && r ? { pW: Math.round(p.width), pRight: Math.round(p.right), rLeft: Math.round(r.left), alLado: p.width >= 240 && r.left >= p.right - 2 } : null;
    });
    log('17. Escritorio (>= 900 px): el panel de filtros queda al lado izquierdo de los resultados',
      !!(layoutEscr && layoutEscr.alLado), JSON.stringify(layoutEscr));

    const consEnt = await leerTarjetaCons(f1.page, '#invContenido', /^Entró$/);
    const consSal = await leerTarjetaCons(f1.page, '#invContenido', /^Salió$/);
    log('17. Inventario Consultar (Gerente, Este mes): totales Entró y Salió coinciden exactamente con el Resumen',
      !!consEnt && !!consSal && consEnt.num === resInvMes.entro && consSal.num === resInvMes.salio,
      JSON.stringify({ resInvMes, consEnt, consSal }));

    // Tipo Salidas + Proyecto «Proyecto Ruta Alta» = barra del Resumen
    await f1.page.selectOption('#invContenido select[data-cons-sel="tipo"]', 'salidas');
    await escogerCons(f1.page, '#invContenido', 'proyecto', 'PRA-02 · Ruta Alta');
    await esp(120);
    const consRutaAlta = await leerTarjetaCons(f1.page, '#invContenido', /^Salió$/);
    log('17. Inventario Consultar: Tipo Salidas + Proyecto Ruta Alta = barra del Resumen',
      barraRutaAlta >= 0 && !!consRutaAlta && consRutaAlta.num === barraRutaAlta,
      JSON.stringify({ barraRutaAlta, consRutaAlta }));

    // Limpiar filtros
    await f1.page.click('#invContenido [data-cons-panel] [data-cons-limpiar]');
    await esp(120);

    // 17.2 «Desde/Hasta» con un día de un movimiento conocido muestra solo ese día («Solo el …»); «Otro periodo» cambia sin marcar chips
    const diaConocido = await f1.page.evaluate(() => {
      const m = (window.App.S.datos.movimientos || []).find(x => (x.tipo === 'entrada' || x.tipo === 'salida') && window.Informes.fechaCol(x.fecha));
      if (!m) return null;
      const d = window.Informes.fechaCol(m.fecha);
      const n = window.App.S.datos.movimientos.filter(x => (x.tipo === 'entrada' || x.tipo === 'salida') && window.Informes.fechaCol(x.fecha) === d).length;
      return { d, n };
    });
    let fechasOk = false, fechasInfo = null;
    if (diaConocido) {
      await elegirPeriodoCons(f1.page, '#invContenido', 'fechas');
      await f1.page.fill('#invContenido [data-cons-fecha="desde"]', diaConocido.d);
      await f1.page.fill('#invContenido [data-cons-fecha="hasta"]', diaConocido.d);
      await esp(150);
      const unDia = await f1.page.evaluate(() => {
        const txt = document.querySelector('#invContenido .cons-cuenta')?.textContent || '';
        const rango = document.querySelector('#invContenido [data-cons-rango]')?.textContent.trim() || '';
        const sinDia = !document.querySelector('#invContenido [data-cons-per="dia"]');
        return { n: parseInt(txt.replace(/\D/g, ''), 10) || 0, rango, sinDia };
      });
      await elegirPeriodoCons(f1.page, '#invContenido', 'ayer');
      await esp(150);
      const otro = await f1.page.evaluate(() => {
        const sel = [...document.querySelectorAll('#invContenido [data-cons-panel] select')].find(s => [...s.options].some(o => o.value === 'ayer'));
        const chipOn = !!document.querySelector('#invContenido [data-cons-per][aria-pressed="true"]');
        return { val: sel ? sel.value : '', chipOn };
      });
      fechasInfo = { diaConocido, unDia, otro };
      fechasOk = unDia.n === diaConocido.n && unDia.sinDia && /Solo el /i.test(unDia.rango) && unDia.rango.length > 8 && otro.val === 'ayer' && !otro.chipOn;
    }
    log('17. «Desde/Hasta» (mismo día) muestra solo ese día («Solo el …») y «Otro periodo» («Ayer») desmarca los chips',
      fechasOk, JSON.stringify(fechasInfo));

    // 17.3 Filtrar un solo artículo muestra su historia con saldo final = cantidad actual del artículo
    await elegirPeriodoCons(f1.page, '#invContenido', 'todo');
    const artPrueba = await f1.page.evaluate(() => {
      const movs = window.App.S.datos.movimientos || [];
      const a = (window.App.S.datos.articulos || []).find(x => movs.filter(m => m.articuloId === x.id).length >= 2);
      return a ? { id: a.id, nombre: a.nombre, bodega: a.bodega || 'Riohacha', cantidad: Number(a.cantidad) || 0, unidad: a.unidad } : null;
    });
    let histArtOk = false, histArtInfo = null;
    if (artPrueba) {
      await escogerCons(f1.page, '#invContenido', 'bodega', artPrueba.bodega);
      await f1.page.fill('#invContenido [data-cons-buscar="articulo"]', artPrueba.nombre);
      await esp(250);
      histArtInfo = await f1.page.evaluate(() => {
        const sec = document.querySelector('#invContenido .cons-historia');
        if (!sec) return null;
        const pasos = [...sec.querySelectorAll('.cons-linea li')].map(li => li.textContent.trim());
        const saldoBox = sec.querySelector('.cons-hist-saldo')?.textContent.trim() || '';
        return { titulo: sec.querySelector('.cons-hist-tit b')?.textContent.trim() || '', nPasos: pasos.length, ultimoPaso: pasos[pasos.length - 1] || '', saldoBox };
      });
      const saldoRe = new RegExp(`Saldo:\\s*${artPrueba.cantidad}\\b`);
      histArtOk = !!(histArtInfo && histArtInfo.nPasos >= 2 && saldoRe.test(histArtInfo.ultimoPaso) && new RegExp(`\\b${artPrueba.cantidad}\\b`).test(histArtInfo.saldoBox));
    }
    await f1.page.screenshot({ path: path.join(CAPTURAS, '105-consultar-historia.png'), fullPage: true });
    log('17. Inventario: filtrar un solo artículo muestra su historia con saldo final = cantidad actual del artículo',
      histArtOk, JSON.stringify({ artPrueba, histArtInfo }));

    // 17.4 Totales con filtro de bodega cuentan traslados que llegan (+) y salen (−) y «Todo» = suma de los tres
    await f1.page.click('#invContenido [data-cons-panel] [data-cons-limpiar]');
    await elegirPeriodoCons(f1.page, '#invContenido', 'todo');
    const bodTras = await f1.page.evaluate(() => {
      const m = (window.App.S.datos.movimientos || []).find(x => x.motivo === 'traslado' && x.bodega);
      return m ? m.bodega : 'Riohacha';
    });
    await escogerCons(f1.page, '#invContenido', 'bodega', bodTras);
    await esp(150);
    const trasBodInfo = await f1.page.evaluate(() => {
      const leer = re => {
        const c = [...document.querySelectorAll('#invContenido [data-cons-total]')].find(x => re.test(x.querySelector('.cifra-cab')?.textContent || ''));
        if (!c) return null;
        const txt = c.querySelector('.rm-n')?.textContent.trim() || '';
        const neg = /[-−]/.test(txt);
        const val = (neg ? -1 : 1) * (parseInt(txt.replace(/\D/g, ''), 10) || 0);
        const metas = [...c.querySelectorAll(':scope > .meta')].map(m => m.textContent.trim()).join(' | ');
        return { txt, val, metas };
      };
      return { entro: leer(/^Entró$/), salio: leer(/^Salió$/), tras: leer(/^Trasladado$/), todo: leer(/^Todo$/), neto: leer(/^Neto$/) };
    });
    const sumaTresOk = !!(trasBodInfo.entro && trasBodInfo.salio && trasBodInfo.tras && trasBodInfo.todo && trasBodInfo.neto
      && trasBodInfo.todo.val === trasBodInfo.entro.val + trasBodInfo.salio.val + trasBodInfo.tras.val
      && /traslados que llegan \(\+/.test(trasBodInfo.neto.metas)
      && /salen \(−/.test(trasBodInfo.neto.metas));
    log('17. Inventario con filtro de bodega: Neto cuenta traslados (+/−) con nota explicativa y «Todo» = Entró + Salió + Trasladado',
      sumaTresOk, JSON.stringify({ bodTras, trasBodInfo }));

    // 17.5 Descargar Excel de Consultar: baja las filas filtradas + fila final de totales
    const [dlCons] = await Promise.all([
      f1.page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
      f1.page.click('#invContenido [data-cons-excel]')
    ]);
    let exConsOk = false, exConsInfo = null;
    if (dlCons) {
      const rutaEx = path.join(CAPTURAS, 'f1-consultar-inventario.xlsx');
      await dlCons.saveAs(rutaEx);
      const nPantalla = await f1.page.evaluate(() => parseInt((document.querySelector('#invContenido .cons-cuenta')?.textContent || '').replace(/\D/g, ''), 10) || 0);
      exConsInfo = await f1.page.evaluate(async ([b64, nP]) => {
        const E = await window.Excel.cargar(), wb = new E.Workbook();
        await wb.xlsx.load(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer);
        const ws = wb.worksheets[0];
        const filas = [];
        for (let i = 5; i <= ws.rowCount; i++) {
          const c1 = ws.getRow(i).getCell(1).value;
          if (c1 != null && String(c1).trim() !== '') filas.push([String(c1), ws.getRow(i).getCell(10).value]);
        }
        return { nPantalla: nP, nFilas: filas.length, ultima: filas[filas.length - 1] };
      }, [fs.readFileSync(rutaEx).toString('base64'), nPantalla]);
      exConsOk = exConsInfo.nFilas === exConsInfo.nPantalla + 1 && /^TOTAL\b/.test(exConsInfo.ultima[0]);
    }
    log('17. «Descargar Excel» en Consultar baja todas las filas filtradas + fila final de totales',
      exConsOk, JSON.stringify(exConsInfo));

    // 17.6 Botón «Filtrar» en Resumen (Inventario) abre Consultar con el mismo período y bodega; y «Ver en Consultar» en Detalle funciona
    await irVistaF1('inventario', '#invSecciones', 'resumen');
    await f1.page.selectOption('#invContenido select[data-res-persel]', 'tres');
    await f1.page.selectOption('#invContenido select[data-sub-sel="bodRes"]', 'Riohacha');
    await esp(120);
    await f1.page.click('#invContenido [data-res-filtrar]');
    await hasta(f1.page, () => !!document.querySelector('#invContenido [data-cons-root="inventario"]'));
    const saltoResInv = await f1.page.evaluate(() => {
      const sel = [...document.querySelectorAll('#invContenido [data-cons-panel] select')].find(s => [...s.options].some(o => o.value === 'tres'));
      return {
        per: sel ? sel.value : null,
        sinChip: !document.querySelector('#invContenido [data-cons-per][aria-pressed="true"]'),
        bod: document.querySelector('#invContenido [data-cons-combo="bodega"]')?.dataset.valor
      };
    });
    log('17. Botón «Filtrar» en Resumen de Inventario abre Consultar con el mismo período y bodega',
      saltoResInv.per === 'tres' && saltoResInv.sinChip && saltoResInv.bod === 'Riohacha', JSON.stringify(saltoResInv));

    // Probar «Ver en Consultar» desde Detalle (Compras › Categoría)
    await irVistaF1('inventario', '#invSecciones', 'resumen');
    await f1.page.selectOption('#invContenido [data-graf="inv-com"] select[data-graf-opsel]', 'categoria');
    await esp(100);
    const barComCat = await f1.page.evaluate(() => {
      const b = document.querySelector('#invContenido [data-graf="inv-com"] button.bf-btn[data-det]');
      return b ? { det: b.dataset.det, cat: b.querySelector('.bf-n')?.textContent.trim() || '' } : null;
    });
    let detSaltoOk = false;
    if (barComCat) {
      await f1.page.click(`#invContenido button.bf-btn[data-det="${barComCat.det}"]`);
      await hasta(f1.page, () => !document.getElementById('shDetalle').hidden && !document.getElementById('detConsultar').hidden);
      await f1.page.click('#detConsultar');
      await hasta(f1.page, () => document.getElementById('shDetalle').hidden && !!document.querySelector('#invContenido [data-cons-root="inventario"]'));
      const stCom = await f1.page.evaluate(() => ({
        tipo: document.querySelector('#invContenido select[data-cons-sel="tipo"]')?.value,
        cat: document.querySelector('#invContenido [data-cons-combo="categoria"]')?.dataset.valor
      }));
      detSaltoOk = stCom.tipo === 'compras' && stCom.cat === barComCat.cat;
    }
    log('17. «Ver en Consultar» dentro del Detalle abre Consultar ya filtrado por ese grupo',
      detSaltoOk, JSON.stringify(barComCat));

    // 17.7 Vehículos: costo total del mes = Resumen; filtrar un carro muestra su historia; tanqueos en rango = suma correcta
    await irVistaF1('vehiculos', '#vehSecciones', 'resumen');
    const vehResCosto = await f1.page.evaluate(() => {
      const c = [...document.querySelectorAll('#vehContenido .resumen-grid button.card[data-det]')].find(x => /Costo total de los carros este mes/i.test(x.textContent));
      return c ? (parseInt((c.querySelector('.rm-n')?.textContent || '').replace(/\D/g, ''), 10) || 0) : -1;
    });
    await irVistaF1('vehiculos', '#vehSecciones', 'consultar');
    await hasta(f1.page, () => !!document.querySelector('#vehContenido [data-cons-root="vehiculos"]'));
    const vehConsCosto = await leerTarjetaCons(f1.page, '#vehContenido', /^Costo total$/);
    log('17. Vehículos Consultar (Este mes): Costo total coincide exactamente con el Resumen',
      vehResCosto >= 0 && !!vehConsCosto && vehConsCosto.num === vehResCosto,
      JSON.stringify({ vehResCosto, vehConsCosto }));

    // Filtrar un carro con tanqueos en «Todo» -> historia visible + suma exacta de tanqueos
    await elegirPeriodoCons(f1.page, '#vehContenido', 'todo');
    const carroPrueba = await f1.page.evaluate(() => {
      const ts = window.App.S.datos.tanqueos || [];
      const v = (window.App.S.datos.vehiculos || []).find(x => ts.filter(t => t.vehiculoId === x.id).length >= 2);
      if (!v) return null;
      const misT = ts.filter(t => t.vehiculoId === v.id);
      return { id: v.id, placa: v.placa, nTan: misT.length, sumVal: misT.reduce((s, t) => s + Math.round(Number(t.valor) || 0), 0) };
    });
    let vehHistTanOk = false, vehHTInfo = null;
    if (carroPrueba) {
      await f1.page.fill('#vehContenido [data-cons-buscar="carro"]', carroPrueba.placa);
      await esp(250);
      const tanCard = await leerTarjetaCons(f1.page, '#vehContenido', /^Tanqueos$/);
      const histVeh = await f1.page.evaluate(() => {
        const s = document.querySelector('#vehContenido .cons-historia');
        return s ? { tit: s.querySelector('.cons-hist-tit b')?.textContent.trim() || '', nPasos: s.querySelectorAll('.cons-linea li').length, txt: s.textContent } : null;
      });
      vehHTInfo = { carroPrueba, tanCard, histVeh: histVeh ? { tit: histVeh.tit, nPasos: histVeh.nPasos, conKm: /\bkm\b/i.test(histVeh.txt) } : null };
      vehHistTanOk = !!(tanCard && tanCard.num === carroPrueba.sumVal && histVeh && histVeh.nPasos >= 2 && /\bkm\b/i.test(histVeh.txt));
    }
    log('17. Vehículos: filtrar un carro muestra su historia con km y los tanqueos suman exactamente lo esperado',
      vehHistTanOk, JSON.stringify(vehHTInfo));

    // 17.8 Equipos: filtrar un equipo muestra su historia (entregas/devoluciones en orden); conteos por tipo correctos
    await irVistaF1('equipos', '#eqSecciones', 'consultar');
    await hasta(f1.page, () => !!document.querySelector('#eqContenido [data-cons-root="equipos"]'));
    await elegirPeriodoCons(f1.page, '#eqContenido', 'todo');
    await esp(150);
    const eqConteos = await f1.page.evaluate(() => {
      const leer = re => {
        const c = [...document.querySelectorAll('#eqContenido [data-cons-total]')].find(x => re.test(x.querySelector('.cifra-cab')?.textContent || ''));
        return c ? (parseInt((c.querySelector('.rm-n')?.textContent || '').replace(/\D/g, ''), 10) || 0) : -1;
      };
      const hs = window.App.S.datos.hojas || [];
      const espEnt = hs.length;
      const espDev = hs.reduce((s, h) => s + (Array.isArray(h.devoluciones) ? h.devoluciones.length : 0), 0);
      const espTar = (window.App.S.datos.tareasEq || []).length;
      return { ent: leer(/^Entregas$/), dev: leer(/^Devoluciones$/), tar: leer(/^Tareas$/), espEnt, espDev, espTar };
    });
    log('17. Equipos Consultar: conteos de Entregas, Devoluciones y Tareas coinciden con los datos',
      eqConteos.ent === eqConteos.espEnt && eqConteos.dev === eqConteos.espDev && eqConteos.tar === eqConteos.espTar,
      JSON.stringify(eqConteos));

    const eqPrueba = await f1.page.evaluate(() => {
      const e = (window.App.S.datos.equipos || []).find(x => {
        const hs = Array.isArray(x.historial) ? x.historial : [];
        return hs.some(p => p.tipo === 'entrega') && hs.some(p => p.tipo === 'devolucion');
      }) || (window.App.S.datos.equipos || [])[0];
      return e ? { id: e.id, serial: e.serial } : null;
    });
    let eqHistOk = false, eqHistInfo = null;
    if (eqPrueba) {
      await f1.page.fill('#eqContenido [data-cons-buscar="equipo"]', eqPrueba.serial);
      await esp(250);
      eqHistInfo = await f1.page.evaluate(() => {
        const s = document.querySelector('#eqContenido .cons-historia');
        if (!s) return null;
        const pasos = [...s.querySelectorAll('.cons-linea li b')].map(b => b.textContent.trim());
        return { tit: s.querySelector('.cons-hist-tit b')?.textContent.trim() || '', pasos };
      });
      const iEnt = eqHistInfo ? eqHistInfo.pasos.findIndex(t => /^Entrega/i.test(t)) : -1;
      const iDev = eqHistInfo ? eqHistInfo.pasos.findIndex(t => /^Devolución/i.test(t)) : -1;
      eqHistOk = !!(eqHistInfo && eqHistInfo.pasos.length >= 2 && iEnt >= 0 && (iDev < 0 || iDev > iEnt));
    }
    log('17. Equipos: filtrar un equipo muestra su historia con entregas y devoluciones en orden',
      eqHistOk, JSON.stringify({ eqPrueba, eqHistInfo }));

    // 17.9 Permisos: Bodega (Andrés Beltrán) abre en su bodega; Transporte de sede (Ana Fuentes) ve solo su sede (Riohacha)
    await cambiarF1('asistente.andres.beltran@example.com');
    await irVistaF1('inventario', '#invSecciones', 'consultar');
    await hasta(f1.page, () => !!document.querySelector('#invContenido [data-cons-root="inventario"]'));
    const bodAndres = await f1.page.evaluate(() => ({
      bod: document.querySelector('#invContenido [data-cons-combo="bodega"]')?.dataset.valor,
      ops: (() => { document.querySelector('#invContenido [data-cons-flecha="bodega"]')?.click(); return [...document.querySelectorAll('#invContenido [data-cons-sugs="bodega"] [data-cons-sug]')].map(o => o.dataset.id); })()
    }));
    log('17. Bodega (Andrés Beltrán) abre Consultar en su bodega (Bogotá) con sus bodegas visibles',
      bodAndres.bod === 'Bogotá' && bodAndres.ops.includes('Bogotá'), JSON.stringify(bodAndres));

    await cambiarF1('carros.riohacha.ana.fuentes@example.com');
    await irVistaF1('vehiculos', '#vehSecciones', 'consultar');
    await hasta(f1.page, () => !!document.querySelector('#vehContenido [data-cons-root="vehiculos"]'));
    await elegirPeriodoCons(f1.page, '#vehContenido', 'todo');
    await esp(150);
    const sedeAna = await f1.page.evaluate(() => {
      const fijo = document.querySelector('#vehContenido .cons-fijo')?.textContent.trim() || '';
      const selSede = document.querySelector('#vehContenido [data-cons-combo="sede"]');
      const filasTxt = [...document.querySelectorAll('#vehContenido .cons-lista .det-meta')].map(x => x.textContent);
      const otrasSedes = filasTxt.filter(t => /Sede Bogotá|Sede Guamal/i.test(t));
      return { fijo, sinSelect: !selSede, nFilas: filasTxt.length, otrasSedes: otrasSedes.length };
    });
    log('17. Transporte de sede (Ana Fuentes, Riohacha) ve solo su sede en Vehículos › Consultar',
      /Riohacha/.test(sedeAna.fijo) && sedeAna.sinSelect && sedeAna.nFilas >= 1 && sedeAna.otrasSedes === 0,
      JSON.stringify(sedeAna));

    // 17.10 Teléfono (390 px): panel se abre y se cierra con «Filtros»; 360 px y oscuro sin desbordes (Jefe)
    await cambiar(f1.page, 'jefe');
    await datosListos(f1.page);
    await irVistaF1('inventario', '#invSecciones', 'consultar');
    await f1.page.setViewportSize({ width: 390, height: 844 });
    await esp(200);
    const movilAntes = await f1.page.evaluate(() => !document.querySelector('#invContenido [data-cons-panel]')?.classList.contains('abierto'));
    await f1.page.click('#invContenido [data-cons-abrir-panel]');
    await esp(150);
    const movilAbierto = await f1.page.evaluate(() => !!document.querySelector('#invContenido [data-cons-panel]')?.classList.contains('abierto'));
    await f1.page.screenshot({ path: path.join(CAPTURAS, '104-consultar-movil-filtros.png') });
    await f1.page.click('#invContenido [data-cons-panel] .cons-panel-pie [data-cons-cerrar-panel]');
    await esp(150);
    const movilCerrado = await f1.page.evaluate(() => !document.querySelector('#invContenido [data-cons-panel]')?.classList.contains('abierto'));
    log('17. Teléfono (390 px): el panel de filtros se abre y se cierra correctamente con «Filtros»',
      movilAntes && movilAbierto && movilCerrado, JSON.stringify({ movilAntes, movilAbierto, movilCerrado }));

    await f1.page.setViewportSize({ width: 360, height: 800 });
    await f1.page.emulateMedia({ colorScheme: 'dark' });
    await f1.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await esp(250);
    const cabe360 = await f1.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    await f1.page.screenshot({ path: path.join(CAPTURAS, '106-consultar-360px-oscuro.png'), fullPage: true });
    log('17. Consultar cabe bien a 360 px y en tema oscuro sin desborde horizontal', cabe360);

    log('17. Consultar (Fase F1): sin errores de consola ni salidas a internet',
      f1.errores.length === 0, f1.errores.join(' | '));
    await f1.ctx.close();
  }

  console.log('18. Cuadre (Fase F2)');
  {
    const f2 = await telefono({ ancho: 1120 });
    const irVistaF2 = async (vista, secCont, sec) => {
      const grp = f2.page.locator(`#navLateral details.nav-grupo[data-mod="${vista}"]`);
      if (await grp.count() && !(await grp.evaluate(d => d.open))) await grp.locator('summary').click();
      if (sec) {
        await f2.page.click(`#navLateral [data-mod="${vista}"][data-sec="${sec}"]`);
        await hasta(f2.page, ([v, s]) => !document.getElementById('v' + v[0].toUpperCase() + v.slice(1)).hidden && document.querySelector(`#navLateral [data-mod="${v}"][data-sec="${s}"]`)?.getAttribute('aria-current') === 'page', [vista, sec]);
      } else {
        await f2.page.click(`#navLateral [data-mod="${vista}"]`);
        await hasta(f2.page, v => !document.getElementById('v' + v[0].toUpperCase() + v.slice(1)).hidden, vista);
      }
      await esp(200);
    };
    const datosCargadosF2 = () => hasta(f2.page, () => window.App && window.App.S.suscritas.size > 0 && [...window.App.S.suscritas].every(c => window.App.S.llegaron.has(c)), null, 8000);
    const cambiarF2 = async correo => {
      await f2.page.click('#btnPersona');
      await f2.page.waitForSelector('#shPersona:not([hidden])');
      await f2.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
      await f2.page.click(`#personaLista [data-correo="${correo}"]`);
      await hasta(f2.page, c => window.App && window.App.S.persona && window.App.S.persona.correo === c && document.getElementById('shPersona').hidden, correo);
      await datosCargadosF2();
      await esp(150);
    };

    await f2.page.goto(URL);
    await entrar(f2.page, 'jefe');
    await datosListos(f2.page);

    // 18.1 Con los datos de ejemplo: la tarjeta Cuadre aparece en Consultar de los 3 módulos con «Todo cuadra» y «Revisar otra vez»
    await irVistaF2('inventario', '#invSecciones', 'consultar');
    await hasta(f2.page, () => !!document.querySelector('#invContenido [data-cuadre-card="inventario"]'));
    await f2.page.screenshot({ path: path.join(CAPTURAS, '107-cuadre-consultar-ok.png'), fullPage: true });
    const cInvDemo = await f2.page.evaluate(() => {
      const card = document.querySelector('#invContenido [data-cuadre-card="inventario"]');
      const tot = document.querySelector('#invContenido .cons-totales');
      const arriba = !!(card && tot && (card.compareDocumentPosition(tot) & Node.DOCUMENT_POSITION_FOLLOWING));
      return { txt: card ? card.textContent.trim() : '', ok: !!card?.classList.contains('cuadre-ok'), arriba, btnRev: !!card?.querySelector('[data-cuadre-revisar]') };
    });
    await f2.page.click('#invContenido [data-cuadre-revisar]');
    await esp(120);
    const cInvTrasRev = await f2.page.evaluate(() => document.querySelector('#invContenido [data-cuadre-card="inventario"] .cuadre-meta')?.textContent || '');
    log('18. Inventario Consultar (datos de ejemplo): tarjeta Cuadre arriba de totales con «Todo cuadra», hora/duración y «Revisar otra vez»',
      cInvDemo.ok && cInvDemo.arriba && cInvDemo.btnRev && /Todo cuadra/i.test(cInvDemo.txt) && /revisé 27 artículos y 78 movimientos/i.test(cInvDemo.txt) && /Revisado a las .+ en \d+,\d{2} s/.test(cInvTrasRev),
      JSON.stringify({ cInvDemo, cInvTrasRev }));

    await irVistaF2('vehiculos', '#vehSecciones', 'consultar');
    await hasta(f2.page, () => !!document.querySelector('#vehContenido [data-cuadre-card="vehiculos"]'));
    const cVehDemo = await f2.page.evaluate(() => {
      const card = document.querySelector('#vehContenido [data-cuadre-card="vehiculos"]');
      return { txt: card ? card.textContent.trim() : '', ok: !!card?.classList.contains('cuadre-ok') };
    });
    log('18. Vehículos Consultar (datos de ejemplo): tarjeta Cuadre muestra «Todo cuadra»',
      cVehDemo.ok && /Todo cuadra/i.test(cVehDemo.txt) && /7 carros/i.test(cVehDemo.txt), JSON.stringify(cVehDemo));

    await irVistaF2('equipos', '#eqSecciones', 'consultar');
    await hasta(f2.page, () => !!document.querySelector('#eqContenido [data-cuadre-card="equipos"]'));
    const cEqDemo = await f2.page.evaluate(() => {
      const card = document.querySelector('#eqContenido [data-cuadre-card="equipos"]');
      return { txt: card ? card.textContent.trim() : '', ok: !!card?.classList.contains('cuadre-ok') };
    });
    log('18. Equipos Consultar (datos de ejemplo): tarjeta Cuadre muestra «Todo cuadra»',
      cEqDemo.ok && /Todo cuadra/i.test(cEqDemo.txt) && /23 equipos y 21 actas/i.test(cEqDemo.txt), JSON.stringify(cEqDemo));

    // 18.2 Línea «Cuadre» en el Resumen/Panorama (Jefe y Gerente) lleva a Consultar
    await irVistaF2('inventario', '#invSecciones', 'panorama');
    await hasta(f2.page, () => !!document.querySelector('#invContenido [data-cuadre-ir="inventario"]'));
    const linInvTxt = await f2.page.evaluate(() => document.querySelector('#invContenido [data-cuadre-ir="inventario"]')?.textContent.trim() || '');
    await f2.page.click('#invContenido [data-cuadre-ir="inventario"]');
    const saltoInvCuadre = await hasta(f2.page, () => !!document.querySelector('#invContenido [data-cons-root="inventario"]'));
    log('18. Panorama de la Jefe (Inventario): línea «Cuadre: todo cuadra» lleva a Consultar',
      /Cuadre: todo cuadra/i.test(linInvTxt) && saltoInvCuadre, linInvTxt);

    await irVistaF2('vehiculos', '#vehSecciones', 'resumen');
    await hasta(f2.page, () => !!document.querySelector('#vehContenido [data-cuadre-ir="vehiculos"]'));
    await f2.page.click('#vehContenido [data-cuadre-ir="vehiculos"]');
    const saltoVehCuadre = await hasta(f2.page, () => !!document.querySelector('#vehContenido [data-cons-root="vehiculos"]'));
    await irVistaF2('equipos', '#eqSecciones', 'resumen');
    await hasta(f2.page, () => !!document.querySelector('#eqContenido [data-cuadre-ir="equipos"]'));
    await f2.page.click('#eqContenido [data-cuadre-ir="equipos"]');
    const saltoEqCuadre = await hasta(f2.page, () => !!document.querySelector('#eqContenido [data-cons-root="equipos"]'));
    log('18. Resumen de la Jefe (Vehículos y Equipos): la línea «Cuadre» lleva a Consultar',
      saltoVehCuadre && saltoEqCuadre, JSON.stringify({ saltoVehCuadre, saltoEqCuadre }));

    // 18.3 Pruebas unitarias con datos inventados (window.Cuadre): cada revisión falla cuando debe y da 0 problemas cuando está limpia
    const unitInv = await f2.page.evaluate(() => {
      const C = window.Cuadre;
      const base = () => ({
        articulos: [
          { id: 'a1', nombre: 'Guantes', bodega: 'Bogotá', unidad: 'pares', cantidad: 10, costo: 12000 },
          { id: 'a2', nombre: 'Guantes', bodega: 'Riohacha', unidad: 'pares', cantidad: 2, costo: 12000 }
        ],
        movimientos: [
          { id: 'm1', articuloId: 'a1', articulo: 'Guantes', tipo: 'entrada', motivo: 'inicial', cantidad: 15, fecha: '2026-11-01T08:00:00Z', bodega: 'Bogotá', valor: 180000 },
          { id: 'm2', articuloId: 'a1', articulo: 'Guantes', tipo: 'salida', motivo: 'entrega', cantidad: 2, fecha: '2026-11-05T10:00:00Z', bodega: 'Bogotá', valor: 24000 },
          { id: 'm3', articuloId: 'a1', articulo: 'Guantes', tipo: 'ajuste', motivo: 'conteo', cantidad: -1, fecha: '2026-11-06T10:00:00Z', bodega: 'Bogotá', valor: 12000 },
          { id: 'm4', articuloId: 'a1', articulo: 'Guantes', tipo: 'ajuste', motivo: 'precio', cantidad: 0, fecha: '2026-11-07T10:00:00Z', bodega: 'Bogotá', costoUnit: 12500, valor: 0 },
          { id: 'm5', articuloId: 'a1', articulo: 'Guantes', tipo: 'salida', motivo: 'traslado', trasladoId: 'tr1', cantidad: 2, fecha: '2026-11-08T10:00:00Z', bodega: 'Bogotá', bodegaOtra: 'Riohacha', valor: 24000 },
          { id: 'm6', articuloId: 'a2', articulo: 'Guantes', tipo: 'entrada', motivo: 'traslado', trasladoId: 'tr1', cantidad: 2, fecha: '2026-11-08T10:00:00Z', bodega: 'Riohacha', bodegaOtra: 'Bogotá', valor: 24000 },
          { id: 'm7', articuloId: 'a1', articulo: 'Guantes', tipo: 'entrada', motivo: 'compra', compraId: 'c1', cantidad: 3, fecha: '2026-11-09T10:00:00Z', bodega: 'Bogotá', valor: 36000 },
          { id: 'm8', articuloId: 'a1', articulo: 'Guantes', tipo: 'salida', motivo: 'entrega', cantidad: 3, fecha: '2026-11-10T10:00:00Z', bodega: 'Bogotá', valor: 36000 }
        ],
        compras: [
          { id: 'c1', que: 'Guantes', estado: 'recibido', articuloId: 'a1', fechaCompra: '2026-11-09' },
          { id: 'c2', que: 'Refrigerios directos', estado: 'recibido', articuloId: '', fechaCompra: '2026-11-09' }
        ]
      });
      const limpio = C.revisarInventario(base());
      // 1. Saldo descuadrado (app dice 12, historia da 10 -> diferencia −2)
      const d1 = base(); d1.articulos[0].cantidad = 12;
      const r1 = C.revisarInventario(d1);
      // 2. Saldo negativo en algún momento (salió 20 antes de que entraran 20)
      const d2 = base();
      d2.movimientos.push({ id: 'mn1', articuloId: 'a2', articulo: 'Guantes', tipo: 'salida', motivo: 'entrega', cantidad: 5, fecha: '2026-11-09T09:00:00Z', bodega: 'Riohacha', valor: 60000 });
      d2.movimientos.push({ id: 'mn2', articuloId: 'a2', articulo: 'Guantes', tipo: 'entrada', motivo: 'devolucion', cantidad: 5, fecha: '2026-11-10T09:00:00Z', bodega: 'Riohacha', valor: 60000 });
      const r2 = C.revisarInventario(d2);
      // 3a. Traslado salida sin entrada; 3b. entrada sin salida; 3c. distinta cantidad
      const d3a = base(); d3a.movimientos = d3a.movimientos.filter(m => m.id !== 'm6'); d3a.articulos[1].cantidad = 0;
      const d3b = base(); d3b.movimientos = d3b.movimientos.filter(m => m.id !== 'm5'); d3b.articulos[0].cantidad = 12;
      const d3c = base(); d3c.movimientos.find(m => m.id === 'm6').cantidad = 3; d3c.articulos[1].cantidad = 3;
      const r3a = C.revisarInventario(d3a), r3b = C.revisarInventario(d3b), r3c = C.revisarInventario(d3c);
      // 4. Compra marcada recibida sin entrada en bodega
      const d4 = base(); d4.compras.push({ id: 'c3', que: 'Guantes faltantes', estado: 'recibido', articuloId: 'a1', fechaCompra: '2026-11-11' });
      const r4 = C.revisarInventario(d4);
      // 5a. Artículo no existe; 5b. Cantidad 0/negativa; 5c. Sin fecha
      const d5 = base();
      d5.movimientos.push(
        { id: 'mx1', articuloId: 'ar-fantasma', articulo: 'Fantasma', tipo: 'entrada', motivo: 'compra', cantidad: 2, fecha: '2026-11-11T10:00:00Z', bodega: 'Bogotá', valor: 1000 },
        { id: 'mx2', articuloId: 'a1', articulo: 'Guantes', tipo: 'entrada', motivo: 'compra', cantidad: 0, fecha: '2026-11-11T10:00:00Z', bodega: 'Bogotá', valor: 1000 },
        { id: 'mx3', articuloId: 'a1', articulo: 'Guantes', tipo: 'entrada', motivo: 'devolucion', cantidad: 1, fecha: '', bodega: 'Bogotá', valor: 12000 }
      );
      d5.articulos[0].cantidad = 11;
      const r5 = C.revisarInventario(d5);
      // 6. Movimiento sin valor ni costo para calcularlo
      const d6 = base();
      d6.articulos.push({ id: 'a3', nombre: 'Sin costo', bodega: 'Guamal', unidad: 'unidades', cantidad: 4, costo: 0 });
      d6.movimientos.push({ id: 'mv1', articuloId: 'a3', articulo: 'Sin costo', tipo: 'entrada', motivo: 'inicial', cantidad: 4, fecha: '2026-11-01T08:00:00Z', bodega: 'Guamal' });
      const r6 = C.revisarInventario(d6);
      // 7. Cantidades raras (#9) en pedidos y compras + cantLinea(l)
      const d7 = base();
      d7.solicitudes = [
        { id: 'so-ok', articulo: 'Guantes', bodega: 'Bogotá', fecha: '2026-11-10', lineas: [{ articuloId: 'a1', articulo: 'Guantes', cantidad: 3 }], entregas: [{ entregado: 0, estado: 'pendiente', motivo: '', bodegaSurte: '' }] },
        { id: 'so-mal1', articulo: 'Guantes raros', bodega: 'Bogotá', fecha: '2026-11-10', lineas: [{ articuloId: 'a1', articulo: 'Guantes', cantidad: -5 }], entregas: [{ entregado: 0, estado: 'pendiente', motivo: '', bodegaSurte: '' }] },
        { id: 'so-mal2', articulo: 'Botas decimales', bodega: 'Riohacha', fecha: '2026-11-10', lineas: [{ articuloId: 'a2', articulo: 'Botas', cantidad: 1.5 }], entregas: [{ entregado: 0, estado: 'pendiente', motivo: '', bodegaSurte: '' }] },
        { id: 'so-mal3', articulo: 'Exceso', bodega: 'Bogotá', fecha: '2026-11-10', cantidad: 1000000000 }
      ];
      d7.compras.push(
        { id: 'co-mal', que: 'Compra cero', estado: 'pedido', fechaPedido: '2026-11-11', lineas: [{ que: 'Guantes', cantidad: 0, valor: 1000, articuloId: 'a1' }] }
      );
      const r7 = C.revisarInventario(d7);
      const invCant = window.Inventario && window.Inventario.cantLinea;
      const clOk = typeof invCant === 'function'
        && invCant({ cantidad: 1 }) === 1 && invCant({ cantidad: 99999 }) === 99999
        && invCant({ cantidad: 0 }) === 0 && invCant({ cantidad: -5 }) === 0
        && invCant({ cantidad: 1.5 }) === 0 && invCant({ cantidad: 1000000000 }) === 0
        && invCant({ cantidad: 'abc' }) === 0 && invCant({ cantidad: null }) === 0 && invCant({ cantidad: true }) === 0;
      return {
        limpio: limpio.problemas.length,
        saldo: r1.problemas.find(p => p.tipo === 'inv-saldo-descuadrado')?.detalle || '',
        neg: r2.problemas.some(p => p.tipo === 'inv-saldo-negativo'),
        tras: [r3a, r3b, r3c].every(r => r.problemas.some(p => p.tipo === 'inv-traslado-sin-pareja')),
        comp: r4.problemas.some(p => p.tipo === 'inv-compra-sin-entrada' && p.id === 'c3'),
        sinArt: r5.problemas.some(p => p.tipo === 'inv-mov-sin-articulo'),
        cant0: r5.problemas.some(p => p.tipo === 'inv-mov-cantidad'),
        sinFec: r5.problemas.some(p => p.tipo === 'inv-mov-sin-fecha'),
        sinVal: r6.problemas.some(p => p.tipo === 'inv-mov-sin-valor'),
        cantPed: r7.problemas.filter(p => p.tipo === 'inv-pedido-cantidad').length === 4
          && r7.problemas.some(p => p.id === 'so-mal1' && p.abrir?.tipo === 'solicitud')
          && r7.problemas.some(p => p.id === 'co-mal' && p.abrir?.tipo === 'compra')
          && !r7.problemas.some(p => p.id === 'so-ok'),
        clOk
      };
    });
    log('18. Motor Cuadre Inventario: caso limpio da 0 problemas y se detectan las 7 revisiones y cantLinea',
      unitInv.limpio === 0 && /La app dice 12, la historia da 10 \(diferencia −2\)/.test(unitInv.saldo) && unitInv.neg && unitInv.tras && unitInv.comp && unitInv.sinArt && unitInv.cant0 && unitInv.sinFec && unitInv.sinVal && unitInv.cantPed && unitInv.clOk,
      JSON.stringify(unitInv));

    const unitVeh = await f2.page.evaluate(() => {
      const C = window.Cuadre;
      const ahora = Date.parse('2026-12-09T15:00:00Z');
      const base = () => ({
        vehiculos: [
          { id: 'v1', placa: 'AAA 111', sede: 'Bogotá', km: 10500, estado: 'disponible', conductor: 'Juan', mttos: [] },
          { id: 'v2', placa: 'BBB 222', sede: 'Riohacha', km: 20100, estado: 'en-uso', conductor: 'Luis', mttos: [] }
        ],
        entregas: [
          { id: 'e1', vehiculoId: 'v1', tipo: 'salida', fecha: '2026-12-01T08:00:00Z', km: 10000 },
          { id: 'e2', vehiculoId: 'v1', tipo: 'llegada', fecha: '2026-12-01T17:00:00Z', km: 10200 },
          { id: 'e3', vehiculoId: 'v1', tipo: 'salida', fecha: '2026-12-05T08:00:00Z', km: 10250 },
          { id: 'e4', vehiculoId: 'v1', tipo: 'llegada', fecha: '2026-12-05T17:00:00Z', km: 10500 },
          { id: 'e5', vehiculoId: 'v2', tipo: 'salida', fecha: '2026-12-08T10:00:00Z', km: 20100 }
        ],
        tanqueos: [
          { id: 't1', vehiculoId: 'v1', placa: 'AAA 111', fecha: '2026-12-02T16:00:00Z', km: 10210, galones: 12, valor: 150000 }
        ],
        novedades: [
          { id: 'n1', vehiculoId: 'v1', placa: 'AAA 111', fecha: '2026-12-03T12:00:00Z', km: 10220, descripcion: 'Rayón', costo: 50000 }
        ]
      });
      const limpio = C.revisarVehiculos(base(), { ahora });
      // 1a. Salida < llegada anterior; 1b. Llegada < salida
      const d1a = base(); d1a.entregas[2].km = 10100;
      const d1b = base(); d1b.entregas[3].km = 10200;
      const r1a = C.revisarVehiculos(d1a, { ahora }), r1b = C.revisarVehiculos(d1b, { ahora });
      // 2. Km actual del carro menor que último km registrado
      const d2 = base(); d2.vehiculos[0].km = 10300;
      const r2 = C.revisarVehiculos(d2, { ahora });
      // 3a. Tanqueo repetido; 3b. Galones/valor <= 0; 3c. Carro no existe
      const d3 = base();
      d3.tanqueos.push(
        { id: 't2', vehiculoId: 'v1', placa: 'AAA 111', fecha: '2026-12-02T17:00:00Z', km: 10215, galones: 12, valor: 150000 },
        { id: 't3', vehiculoId: 'v1', placa: 'AAA 111', fecha: '2026-12-04T16:00:00Z', km: 10230, galones: 0, valor: 0 },
        { id: 't4', vehiculoId: 'v-no', placa: 'ZZZ 999', fecha: '2026-12-04T16:00:00Z', km: 500, galones: 10, valor: 120000 }
      );
      const r3 = C.revisarVehiculos(d3, { ahora });
      // 4. Carro en uso > 3 días sin llegada
      const d4 = base(); d4.entregas[4].fecha = '2026-12-03T10:00:00Z';
      const r4 = C.revisarVehiculos(d4, { ahora });
      // 5. Novedad sin carro y novedad con costo negativo
      const d5 = base();
      d5.novedades.push(
        { id: 'n2', vehiculoId: 'v-no', placa: 'ZZZ 999', fecha: '2026-12-04T10:00:00Z', km: 100, descripcion: 'Golpe', costo: 0 },
        { id: 'n3', vehiculoId: 'v1', placa: 'AAA 111', fecha: '2026-12-04T11:00:00Z', km: 10230, descripcion: 'Error costo', costo: -10000 }
      );
      const r5 = C.revisarVehiculos(d5, { ahora });
      return {
        limpio: limpio.problemas.length,
        kmOrdS: r1a.problemas.some(p => p.tipo === 'veh-km-orden'),
        kmOrdL: r1b.problemas.some(p => p.tipo === 'veh-km-orden'),
        kmMenor: r2.problemas.some(p => p.tipo === 'veh-km-menor'),
        tanRep: r3.problemas.some(p => p.tipo === 'veh-tanqueo-repetido'),
        tanInv: r3.problemas.some(p => p.tipo === 'veh-tanqueo-invalido'),
        tanSinC: r3.problemas.some(p => p.tipo === 'veh-tanqueo-sin-carro'),
        enUso3: r4.problemas.some(p => p.tipo === 'veh-en-uso-largo'),
        novSinC: r5.problemas.some(p => p.tipo === 'veh-novedad-sin-carro'),
        novNeg: r5.problemas.some(p => p.tipo === 'veh-novedad-costo-negativo')
      };
    });
    log('18. Motor Cuadre Vehículos: caso limpio da 0 problemas y se detectan las 5 revisiones',
      unitVeh.limpio === 0 && unitVeh.kmOrdS && unitVeh.kmOrdL && unitVeh.kmMenor && unitVeh.tanRep && unitVeh.tanInv && unitVeh.tanSinC && unitVeh.enUso3 && unitVeh.novSinC && unitVeh.novNeg,
      JSON.stringify(unitVeh));

    const unitEq = await f2.page.evaluate(() => {
      const C = window.Cuadre;
      const FIRMA = 'data:image/png;base64,iVBORw0KGgo=';
      const base = () => ({
        equipos: [
          { id: 'q1', serial: 'EQ-01', tipo: 'Portátil', estado: 'asignado', asignadoA: 'Ana', sede: 'Bogotá', historial: [{ fecha: '2026-11-01', tipo: 'entrega', persona: 'Ana' }] },
          { id: 'q2', serial: 'EQ-02', tipo: 'Tableta', estado: 'bodega', asignadoA: '', sede: 'Riohacha', historial: [{ fecha: '2026-10-01', tipo: 'entrega', persona: 'Luis' }, { fecha: '2026-10-20', tipo: 'devolucion', persona: 'Luis' }] },
          { id: 'q3', serial: 'EQ-03', tipo: 'GPS', estado: 'baja', asignadoA: '', sede: 'Guamal', historial: [] }
        ],
        hojas: [
          { id: 'h1', numero: 1, fecha: '2026-11-01', persona: 'Ana', sede: 'Bogotá', firmaPersona: FIRMA, equipos: [{ id: 'q1', serial: 'EQ-01' }], devoluciones: [] },
          { id: 'h2', numero: 2, fecha: '2026-10-01', persona: 'Luis', sede: 'Riohacha', firmaPersona: FIRMA, equipos: [{ id: 'q2', serial: 'EQ-02' }], devoluciones: [{ fecha: '2026-10-20', equipos: ['q2'], firma: FIRMA }] }
        ]
      });
      const limpio = C.revisarEquipos(base());
      // 1a. Asignado sin acta; 1b. Con acta sin firma
      const d1a = base(); d1a.hojas = d1a.hojas.filter(h => h.id !== 'h1');
      const d1b = base(); d1b.hojas[0].firmaPersona = '';
      const r1a = C.revisarEquipos(d1a), r1b = C.revisarEquipos(d1b);
      // 2. Dos entregas abiertas a la vez
      const d2 = base(); d2.hojas.push({ id: 'h3', numero: 3, fecha: '2026-11-15', persona: 'Pedro', sede: 'Bogotá', firmaPersona: FIRMA, equipos: [{ id: 'q1', serial: 'EQ-01' }], devoluciones: [] });
      const r2 = C.revisarEquipos(d2);
      // 3a. Devolución en acta sin entrega; 3b. Devolución en historial sin entrega previa
      const d3a = base(); d3a.hojas[1].devoluciones.push({ fecha: '2026-10-25', equipos: ['q3'], firma: FIRMA });
      const d3b = base(); d3b.equipos[2].historial.push({ fecha: '2026-10-10', tipo: 'devolucion', persona: 'Nadie' });
      const r3a = C.revisarEquipos(d3a), r3b = C.revisarEquipos(d3b);
      // 4a. Dice «en bodega» pero tiene entrega abierta; 4b. Dice «asignado» pero última acta devuelta
      const d4a = base(); d4a.equipos[0].estado = 'bodega';
      const d4b = base(); d4b.equipos[1].estado = 'asignado'; d4b.equipos[1].asignadoA = 'Luis';
      const r4a = C.revisarEquipos(d4a), r4b = C.revisarEquipos(d4b);
      // 5. Equipo de baja con entrega abierta
      const d5 = base(); d5.hojas.push({ id: 'h4', numero: 4, fecha: '2026-11-20', persona: 'Rosa', sede: 'Guamal', firmaPersona: FIRMA, equipos: [{ id: 'q3', serial: 'EQ-03' }], devoluciones: [] });
      const r5 = C.revisarEquipos(d5);
      return {
        limpio: limpio.problemas.length,
        sinActa: r1a.problemas.some(p => p.tipo === 'eq-asignado-sin-acta'),
        sinFirma: r1b.problemas.some(p => p.tipo === 'eq-acta-sin-firma'),
        doble: r2.problemas.some(p => p.tipo === 'eq-doble-entrega'),
        devActa: r3a.problemas.some(p => p.tipo === 'eq-devolucion-sin-entrega'),
        devHist: r3b.problemas.some(p => p.tipo === 'eq-devolucion-sin-entrega'),
        estBod: r4a.problemas.some(p => p.tipo === 'eq-estado-vs-acta'),
        estAsig: r4b.problemas.some(p => p.tipo === 'eq-estado-vs-acta'),
        bajaAb: r5.problemas.some(p => p.tipo === 'eq-baja-entrega-abierta')
      };
    });
    log('18. Motor Cuadre Equipos: caso limpio da 0 problemas y se detectan las 5 revisiones',
      unitEq.limpio === 0 && unitEq.sinActa && unitEq.sinFirma && unitEq.doble && unitEq.devActa && unitEq.devHist && unitEq.estBod && unitEq.estAsig && unitEq.bajaAb,
      JSON.stringify(unitEq));

    // 18.4 Rendimiento: 20.000 movimientos inventados terminan en < 1 s y detectan exactamente los 3 errores metidos a propósito
    const perf20k = await f2.page.evaluate(() => {
      const arts = [];
      const movs = [];
      for (let i = 0; i < 200; i++) {
        arts.push({ id: 'p-' + i, nombre: 'Artículo ' + i, bodega: 'Bogotá', unidad: 'unidades', cantidad: 100, costo: 5000 });
        movs.push({ id: 'mi-' + i, articuloId: 'p-' + i, articulo: 'Artículo ' + i, tipo: 'entrada', motivo: 'inicial', cantidad: 100, fecha: '2026-01-01T08:00:00Z', bodega: 'Bogotá', valor: 500000 });
        for (let j = 0; j < 49; j++) {
          movs.push({ id: `ms-${i}-${j}`, articuloId: 'p-' + i, articulo: 'Artículo ' + i, tipo: 'salida', motivo: 'entrega', cantidad: 1, fecha: '2026-02-01T09:00:00Z', bodega: 'Bogotá', valor: 5000 });
          movs.push({ id: `me-${i}-${j}`, articuloId: 'p-' + i, articulo: 'Artículo ' + i, tipo: 'entrada', motivo: 'compra', cantidad: 1, fecha: '2026-02-01T10:00:00Z', bodega: 'Bogotá', valor: 5000 });
        }
        movs.push({ id: 'mx-' + i, articuloId: 'p-' + i, articulo: 'Artículo ' + i, tipo: 'ajuste', motivo: 'precio', cantidad: 0, fecha: '2026-03-01T08:00:00Z', bodega: 'Bogotá', costoUnit: 5000, valor: 0 });
      }
      // 3 errores a propósito: (1) saldo descuadrado en p-0, (2) movimiento de artículo inexistente, (3) compra recibida sin entrada
      arts[0].cantidad = 97;
      movs.push({ id: 'm-err-art', articuloId: 'p-fantasma', articulo: 'Fantasma', tipo: 'entrada', motivo: 'compra', cantidad: 1, fecha: '2026-03-05T10:00:00Z', bodega: 'Bogotá', valor: 5000 });
      const compras = [{ id: 'co-err', que: 'Compra sin entrada', estado: 'recibido', articuloId: 'p-1', fechaCompra: '2026-03-06' }];
      const t0 = performance.now();
      const res = window.Cuadre.revisarInventario({ articulos: arts, movimientos: movs, compras });
      const elapsed = performance.now() - t0;
      return { nMovs: movs.length, elapsed: Math.round(elapsed * 100) / 100, duracionMs: Math.round(res.duracionMs * 100) / 100, nProb: res.problemas.length, tipos: res.problemas.map(p => p.tipo).sort() };
    });
    log('18. Rendimiento con 20.000 movimientos: termina en < 1 s y detecta los 3 errores exactos',
      perf20k.nMovs >= 20000 && perf20k.elapsed < 1000 && perf20k.nProb === 3
      && perf20k.tipos.join(',') === 'inv-compra-sin-entrada,inv-mov-sin-articulo,inv-saldo-descuadrado',
      JSON.stringify(perf20k));

    // 18.5 Interacción en vivo con problemas inyectados en memoria: hoja #shDetalle agrupada, Excel, abrir historia/registro y permisos por bodega/sede
    await cambiar(f2.page, 'jefe');
    await datosCargadosF2();
    const inyInfo = await f2.page.evaluate(() => {
      const aBog = window.App.S.datos.articulos.find(a => a.bodega === 'Bogotá');
      const aRio = window.App.S.datos.articulos.find(a => a.bodega === 'Riohacha');
      const vBog = window.App.S.datos.vehiculos.find(v => v.sede === 'Bogotá');
      const vRio = window.App.S.datos.vehiculos.find(v => v.sede === 'Riohacha');
      const orig = { aBog: aBog.cantidad, aRio: aRio.cantidad, vBog: vBog.km, vRio: vRio.km };
      aBog.cantidad = Number(aBog.cantidad) + 3;
      aRio.cantidad = Number(aRio.cantidad) + 2;
      vBog.km = Math.max(0, Number(vBog.km) - 500);
      vRio.km = Math.max(0, Number(vRio.km) - 400);
      window.App.pintarTodo();
      return { aBogId: aBog.id, aBogNom: aBog.nombre, aRioId: aRio.id, vBogPlaca: vBog.placa, vRioPlaca: vRio.placa, orig };
    });

    await irVistaF2('inventario', '#invSecciones', 'consultar');
    await hasta(f2.page, () => /2 cosas no cuadran/.test(document.querySelector('#invContenido [data-cuadre-card="inventario"]')?.textContent || ''));
    await f2.page.click('#invContenido [data-cuadre-ver]');
    await hasta(f2.page, () => !document.getElementById('shDetalle').hidden && document.querySelectorAll('#detCuerpo [data-det-fila]').length === 2);
    await f2.page.screenshot({ path: path.join(CAPTURAS, '108-cuadre-problemas-detalle.png') });
    const detCuadre = await f2.page.evaluate(() => ({
      tit: document.getElementById('shDetalleT')?.textContent.trim() || '',
      nGrupos: document.querySelectorAll('#detCuerpo .det-grupo-cab').length,
      nFilas: document.querySelectorAll('#detCuerpo [data-det-fila]').length,
      conExtra: !document.getElementById('detExtra')?.hidden,
      conExcel: !document.getElementById('detExcel')?.hidden
    }));
    // Descargar Excel de problemas
    const [dlCuadre] = await Promise.all([
      f2.page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
      f2.page.click('#detExcel')
    ]);
    let exCuadreOk = false;
    if (dlCuadre) {
      const rutaExC = path.join(CAPTURAS, 'f2-cuadre-inventario.xlsx');
      await dlCuadre.saveAs(rutaExC);
      exCuadreOk = /^Cuadre Inventario .*\.xlsx$/.test(dlCuadre.suggestedFilename()) && fs.statSync(rutaExC).size > 2000;
    }
    log('18. Al tocar «2 cosas no cuadran» abre #shDetalle agrupado por tipo/gravedad con «Revisar otra vez» y «Descargar Excel»',
      detCuadre.nGrupos === 1 && detCuadre.nFilas === 2 && detCuadre.conExtra && detCuadre.conExcel && exCuadreOk,
      JSON.stringify({ detCuadre, exCuadreOk }));

    // Tocar un problema de saldo abre su historia en Consultar
    await f2.page.click('#detCuerpo [data-det-fila="0"]');
    const abrioHistInv = await hasta(f2.page, () => document.getElementById('shDetalle').hidden && !!document.querySelector('#invContenido .cons-historia'));
    log('18. Tocar un problema de saldo en Inventario cierra la hoja y abre la historia del artículo en Consultar', abrioHistInv);

    // Tocar un problema de Vehículos abre la hoja de vida del carro
    await irVistaF2('vehiculos', '#vehSecciones', 'consultar');
    await hasta(f2.page, () => /2 cosas no cuadran/.test(document.querySelector('#vehContenido [data-cuadre-card="vehiculos"]')?.textContent || ''));
    await f2.page.click('#vehContenido [data-cuadre-ver]');
    await hasta(f2.page, () => !document.getElementById('shDetalle').hidden && document.querySelectorAll('#detCuerpo [data-det-fila]').length === 2);
    await f2.page.click('#detCuerpo [data-det-fila="0"]');
    const abrioVeh = await hasta(f2.page, () => !document.getElementById('shVeh').hidden);
    await f2.page.keyboard.press('Escape');
    await hasta(f2.page, () => document.getElementById('shVeh').hidden);
    await f2.page.keyboard.press('Escape');
    await hasta(f2.page, () => document.getElementById('shDetalle').hidden);
    log('18. Tocar un problema de Vehículos abre la hoja de vida del carro', abrioVeh);

    // Permisos: Bodega (Andrés Beltrán, Bogotá) solo ve el problema de Bogotá; Transporte de sede (Ana Fuentes, Riohacha) solo ve el de Riohacha
    await cambiarF2('asistente.andres.beltran@example.com');
    await f2.page.evaluate(info => {
      const aB = window.App.S.datos.articulos.find(a => a.id === info.aBogId);
      const aR = window.App.S.datos.articulos.find(a => a.id === info.aRioId);
      if (aB) aB.cantidad = Number(aB.cantidad) + 3;
      if (aR) aR.cantidad = Number(aR.cantidad) + 2;
      window.App.pintarTodo();
    }, inyInfo);
    await irVistaF2('inventario', '#invSecciones', 'consultar');
    await hasta(f2.page, () => !!document.querySelector('#invContenido [data-cuadre-card="inventario"]'));
    const bodSoloSuya = await f2.page.evaluate(() => document.querySelector('#invContenido [data-cuadre-card="inventario"]')?.textContent.trim() || '');
    log('18. Bodega (Andrés Beltrán, Bogotá) al abrir Consultar solo ve el problema de su bodega (1 cosa, no la de Riohacha)',
      /1 cosa no cuadra/i.test(bodSoloSuya) && /Bodega Bogotá/i.test(bodSoloSuya), bodSoloSuya);

    await cambiarF2('carros.riohacha.ana.fuentes@example.com');
    await f2.page.evaluate(info => {
      const vB = window.App.S.datos.vehiculos.find(v => v.placa === info.vBogPlaca);
      const vR = window.App.S.datos.vehiculos.find(v => v.placa === info.vRioPlaca);
      if (vB) vB.km = Math.max(0, Number(vB.km) - 500);
      if (vR) vR.km = Math.max(0, Number(vR.km) - 400);
      window.App.pintarTodo();
    }, inyInfo);
    await irVistaF2('vehiculos', '#vehSecciones', 'consultar');
    await hasta(f2.page, () => !!document.querySelector('#vehContenido [data-cuadre-card="vehiculos"]'));
    const anaSoloSede = await f2.page.evaluate(() => document.querySelector('#vehContenido [data-cuadre-card="vehiculos"]')?.textContent.trim() || '');
    log('18. Transporte de sede (Ana Fuentes, Riohacha) solo ve el problema de su sede (1 cosa, no la de Bogotá)',
      /1 cosa no cuadra/i.test(anaSoloSede) && /Sede Riohacha/i.test(anaSoloSede), anaSoloSede);

    // 18.6 360 px y tema oscuro sin desbordes (tarjeta Cuadre + hoja de detalle)
    await f2.page.setViewportSize({ width: 360, height: 800 });
    await f2.page.emulateMedia({ colorScheme: 'dark' });
    await f2.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await esp(250);
    const cabeCard360 = await f2.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    await f2.page.screenshot({ path: path.join(CAPTURAS, '109-cuadre-360px-oscuro.png'), fullPage: true });
    await f2.page.click('#vehContenido [data-cuadre-ver]');
    await hasta(f2.page, () => !document.getElementById('shDetalle').hidden);
    await esp(150);
    const cabeDet360 = await f2.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    await f2.page.screenshot({ path: path.join(CAPTURAS, '110-cuadre-detalle-360px-oscuro.png') });
    await f2.page.keyboard.press('Escape');
    log('18. Cuadre cabe bien a 360 px y en tema oscuro sin desborde horizontal (tarjeta y detalle)',
      cabeCard360 && cabeDet360, JSON.stringify({ cabeCard360, cabeDet360 }));

    log('18. Cuadre (Fase F2): sin errores de consola ni salidas a internet',
      f2.errores.length === 0, f2.errores.join(' | '));
    await f2.ctx.close();
  }

  console.log('19. Informe semanal automático (Fase F3)');
  {
    const f3 = await telefono({ ancho: 960 });
    const datosCargadosF3 = () => hasta(f3.page, () => window.App && window.App.S.suscritas.size > 0 && [...window.App.S.suscritas].every(c => window.App.S.llegaron.has(c)), null, 8000);
    const cambiarF3 = async correo => {
      if (await f3.page.evaluate(() => !document.getElementById('shSemanal').hidden)) {
        await f3.page.keyboard.press('Escape');
        await hasta(f3.page, () => document.getElementById('shSemanal').hidden);
      }
      await f3.page.click('#btnPersona');
      await f3.page.waitForSelector('#shPersona:not([hidden])');
      await f3.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
      await f3.page.click(`#personaLista [data-correo="${correo}"]`);
      await hasta(f3.page, c => window.App && window.App.S.persona && window.App.S.persona.correo === c && document.getElementById('shPersona').hidden, correo);
      await datosCargadosF3();
      await esp(150);
    };
    const abrirMiInfF3 = async () => {
      await hasta(f3.page, () => !!document.getElementById('btnMiInformeSemanal'));
      await f3.page.click('#btnMiInformeSemanal');
      await hasta(f3.page, () => !document.getElementById('shSemanal').hidden && !!document.getElementById('semHecho'));
    };

    await f3.page.goto(URL);
    await entrar(f3.page, 'jefe');
    await datosListos(f3.page);
    await datosCargadosF3();

    // 19.1 Wilson Muñoz (Transporte): limpia su informe sembrado de esta semana para probar Sin empezar -> Llenar -> Borrador -> Enviado
    await cambiarF3('carros.wilson.munoz@example.com');
    await hasta(f3.page, () => !!document.getElementById('btnMiInformeSemanal'));
    await f3.page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
      const sem = window.Semanal.semanaActual().semanaIni;
      const id = window.Semanal.docId(sem, 'carros.wilson.munoz@example.com');
      if (d.informesSemanales) delete d.informesSemanales[id];
      localStorage.setItem('__fb_datos', JSON.stringify(d));
    });
    await f3.page.reload();
    await datosCargadosF3();
    await hasta(f3.page, () => !!document.getElementById('btnMiInformeSemanal') && /Sin empezar/.test(document.getElementById('btnMiInformeSemanal').textContent));
    await abrirMiInfF3();
    const tieneCajaModo = await f3.page.evaluate(() => {
      const txt = document.getElementById('semCuerpo').textContent;
      return /¿Cómo quieres llenarlo\?/.test(txt)
        && !!document.querySelector('#semCuerpo [data-sem="modo-manual"]')
        && !!document.querySelector('#semCuerpo [data-sem="auto-llenar"]');
    });
    log('19. Wilson Muñoz (Transporte) ve la caja «¿Cómo quieres llenarlo?» con «Lo escribo yo» y «Llenar con datos de la app»', tieneCajaModo);

    await f3.page.click('#semCuerpo [data-sem="auto-llenar"]');
    await hasta(f3.page, () => /Listo: lo llenó la app/.test(document.getElementById('semCuerpo').textContent));
    await f3.page.evaluate(() => { document.querySelector('#semCuerpo .sem-modo-box')?.scrollIntoView({ block: 'start' }); });
    await esp(120);
    await f3.page.locator('#shSemanal .sheet').screenshot({ path: path.join(CAPTURAS, '111-semanal-auto-wilson-transporte.png') });

    const resWilson = await f3.page.evaluate(() => {
      const per = window.Informes.periodo('semana');
      const infVeh = window.Vehiculos.informe({ periodo: per, sede: 'Todas' });
      const cSal = infVeh.cifras.find(c => c.k === 'salidas');
      const cKm = infVeh.cifras.find(c => c.k === 'km');
      const kmTxt = window.Informes.formatoValor(cKm.valor, 'km');
      const val = id => document.getElementById(id).value;
      const hecho = val('semHecho'), pendiente = val('semPendiente'), problemas = val('semProblemas');
      const recomendaciones = val('semRecomendaciones'), temas = val('semTemas');
      const cifras = Array.from(document.querySelectorAll('#semCifrasLista .sem-cifra-fila')).map(r => ({
        t: r.querySelector('[data-sem-ct]').value,
        v: r.querySelector('[data-sem-cv]').value
      }));
      const sem = window.Semanal.semanaActual().semanaIni;
      const enSS = !!sessionStorage.getItem('semanal.borr.' + window.Semanal.claveAutor('carros.wilson.munoz@example.com') + '.' + sem);
      const btnTxt = document.querySelector('#semCuerpo [data-sem="auto-llenar"]')?.textContent.trim() || '';
      const conductores = ['Oscar Farfán', 'Hernán Brito', 'Camilo Rojas', 'Rafael Ospino', 'Yesid Pabón', 'Luis Mendoza'];
      return {
        todosLlenos: !!(hecho && pendiente && problemas && recomendaciones && temas && cifras.length >= 4),
        coincideSal: hecho.includes(String(cSal.valor)),
        coincideKm: hecho.includes(kmTxt),
        nombraConductor: conductores.some(c => hecho.includes(c)),
        nombraDef456: /DEF 456/.test(problemas),
        enSS,
        btnVolver: /Volver a llenar/.test(btnTxt),
        limitesOk: [hecho, pendiente, problemas, recomendaciones, temas].every(x => x.length <= 2000)
          && cifras.length <= 10 && cifras.every(c => c.t.length >= 1 && c.t.length <= 60 && c.v.length >= 1 && c.v.length <= 40),
        muestra: { sal: cSal.valor, kmTxt, hecho: hecho.slice(0, 180), problemas: problemas.slice(0, 180) }
      };
    });
    log('19. Wilson Muñoz: «Llenar con datos de la app» llena los 5 cuadros + cifras, coincide con salidas y km de Vehículos, nombra conductor, cita DEF 456 en Problemas y guarda borrador local',
      resWilson.todosLlenos && resWilson.coincideSal && resWilson.coincideKm && resWilson.nombraConductor && resWilson.nombraDef456 && resWilson.enSS && resWilson.btnVolver && resWilson.limitesOk,
      JSON.stringify(resWilson));

    // 19.2 Con texto ya escrito: pregunta Reemplazar / Agregar al final / Cancelar
    const MARCA_MAN = 'NOTA MANUAL DE PRUEBA WILSON.';
    await f3.page.fill('#semHecho', MARCA_MAN);
    await f3.page.click('#semCuerpo [data-sem="auto-llenar"]');
    await hasta(f3.page, () => !!document.querySelector('#semCuerpo [data-sem="auto-reemplazar"]'));
    await f3.page.locator('#shSemanal .sheet').screenshot({ path: path.join(CAPTURAS, '112-semanal-auto-pregunta.png') });
    const pregOk = await f3.page.evaluate(() => {
      const c = document.getElementById('semCuerpo');
      return !!c.querySelector('[data-sem="auto-reemplazar"]')
        && !!c.querySelector('[data-sem="auto-agregar"]')
        && !!c.querySelector('[data-sem="auto-cancelar"]');
    });
    // Cancelar no toca nada
    await f3.page.click('#semCuerpo [data-sem="auto-cancelar"]');
    await hasta(f3.page, () => !document.querySelector('#semCuerpo [data-sem="auto-reemplazar"]'));
    const trasCancelar = await f3.page.evaluate(() => document.getElementById('semHecho').value);
    // Agregar al final conserva lo escrito y agrega lo de la app
    await f3.page.click('#semCuerpo [data-sem="auto-llenar"]');
    await hasta(f3.page, () => !!document.querySelector('#semCuerpo [data-sem="auto-agregar"]'));
    await f3.page.click('#semCuerpo [data-sem="auto-agregar"]');
    await hasta(f3.page, () => !document.querySelector('#semCuerpo [data-sem="auto-agregar"]'));
    const trasAgregar = await f3.page.evaluate(() => document.getElementById('semHecho').value);
    // Reemplazar quita la nota manual y deja solo lo de la app
    await f3.page.click('#semCuerpo [data-sem="auto-llenar"]');
    await hasta(f3.page, () => !!document.querySelector('#semCuerpo [data-sem="auto-reemplazar"]'));
    await f3.page.click('#semCuerpo [data-sem="auto-reemplazar"]');
    await hasta(f3.page, () => !document.querySelector('#semCuerpo [data-sem="auto-reemplazar"]'));
    const trasReemplazar = await f3.page.evaluate(() => document.getElementById('semHecho').value);
    log('19. Con texto ya escrito: pregunta con 3 opciones; Cancelar no toca nada, Agregar conserva y suma, Reemplazar sustituye',
      pregOk
      && trasCancelar === MARCA_MAN
      && trasAgregar.startsWith(MARCA_MAN) && trasAgregar.length > MARCA_MAN.length + 30
      && !trasReemplazar.includes(MARCA_MAN) && /salidas?/i.test(trasReemplazar),
      JSON.stringify({ pregOk, cancOk: trasCancelar === MARCA_MAN, agrLen: trasAgregar.length, reempOk: !trasReemplazar.includes(MARCA_MAN) }));

    // 19.3 Editar un cuadro después de llenar, guardar borrador y enviar (Firebase acepta límites)
    const EDIT_TAG = ' [Revisado por Wilson]';
    await f3.page.evaluate(tag => {
      const el = document.getElementById('semTemas');
      el.value = (el.value + tag).slice(0, 2000);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, EDIT_TAG);
    await f3.page.click('#semCuerpo [data-sem="borrador"]');
    await hasta(f3.page, () => /Borrador guardado/.test(document.getElementById('semCuerpo').textContent));
    const borrGuardado = await f3.page.evaluate(tag => {
      const d = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
      const id = window.Semanal.docId(window.Semanal.semanaActual().semanaIni, 'carros.wilson.munoz@example.com');
      const doc = d.informesSemanales && d.informesSemanales[id];
      return !!(doc && doc.estado === 'borrador' && String(doc.temas || '').includes(tag.trim()));
    }, EDIT_TAG);
    await f3.page.click('#semCuerpo [data-sem="enviar"]');
    await hasta(f3.page, () => /Enviado el /.test(document.getElementById('semCuerpo').textContent));
    const envGuardado = await f3.page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
      const id = window.Semanal.docId(window.Semanal.semanaActual().semanaIni, 'carros.wilson.munoz@example.com');
      const doc = d.informesSemanales && d.informesSemanales[id];
      if (!doc || doc.estado !== 'enviado') return false;
      const textosOk = [doc.hecho, doc.pendiente, doc.problemas, doc.recomendaciones, doc.temas].every(x => typeof x === 'string' && x.length <= 2000);
      const cifOk = Array.isArray(doc.cifras) && doc.cifras.length <= 10
        && doc.cifras.every(c => typeof c.t === 'string' && c.t.length >= 1 && c.t.length <= 60 && typeof c.v === 'string' && c.v.length >= 1 && c.v.length <= 40);
      return textosOk && cifOk;
    });
    log('19. Después de llenar se edita un cuadro, se guarda borrador y se envía (cumpliendo todos los límites de Firebase)',
      borrGuardado && envGuardado, JSON.stringify({ borrGuardado, envGuardado }));

    // 19.4 Andrés Beltrán (Bodega), Mauricio Giraldo (Coord. Compras) y Ángel Ortiz (TI) obtienen texto de su área
    await cambiarF3('asistente.andres.beltran@example.com');
    await abrirMiInfF3();
    await f3.page.click('#semCuerpo [data-sem="auto-llenar"]');
    await hasta(f3.page, () => /Listo: lo llenó la app/.test(document.getElementById('semCuerpo').textContent));
    const resBodega = await f3.page.evaluate(() => {
      const todo = ['semHecho', 'semPendiente', 'semProblemas', 'semRecomendaciones', 'semTemas'].map(id => document.getElementById(id).value).join('\n');
      return { hecho: !!document.getElementById('semHecho').value, agotado: /Café molido|Botas de seguridad talla 40/i.test(todo) };
    });
    log('19. Andrés Beltrán (Bodega) llena su informe y nombra artículo agotado', resBodega.hecho && resBodega.agotado, JSON.stringify(resBodega));

    await cambiarF3('coordcompras.mauricio.giraldo@example.com');
    await abrirMiInfF3();
    await f3.page.click('#semCuerpo [data-sem="auto-llenar"]');
    await hasta(f3.page, () => !!document.querySelector('#semCuerpo [data-sem="auto-reemplazar"]'));
    await f3.page.click('#semCuerpo [data-sem="auto-reemplazar"]');
    await hasta(f3.page, () => /Listo: lo llenó la app/.test(document.getElementById('semCuerpo').textContent));
    const resCompras = await f3.page.evaluate(() => {
      const todo = ['semHecho', 'semPendiente', 'semProblemas', 'semRecomendaciones', 'semTemas'].map(id => document.getElementById(id).value).join('\n');
      return { hecho: !!document.getElementById('semHecho').value, porAut: /Botas de seguridad|Mouse inalámbrico|Portátiles para el equipo de campo/i.test(todo) };
    });
    log('19. Mauricio Giraldo (Coord. Compras) llena su informe y nombra compras por autorizar', resCompras.hecho && resCompras.porAut, JSON.stringify(resCompras));

    await cambiarF3('soporte.angel.ortiz@example.com');
    await abrirMiInfF3();
    await f3.page.click('#semCuerpo [data-sem="auto-llenar"]');
    await hasta(f3.page, () => !!document.querySelector('#semCuerpo [data-sem="auto-reemplazar"]'));
    await f3.page.click('#semCuerpo [data-sem="auto-reemplazar"]');
    await hasta(f3.page, () => /Listo: lo llenó la app/.test(document.getElementById('semCuerpo').textContent));
    const resTI = await f3.page.evaluate(() => {
      const todo = ['semHecho', 'semPendiente', 'semProblemas', 'semRecomendaciones', 'semTemas'].map(id => document.getElementById(id).value).join('\n');
      return { hecho: !!document.getElementById('semHecho').value, recibidos: /Recibidos/i.test(todo) && /DEMO-001[012]/.test(todo) };
    });
    log('19. Ángel Ortiz (TI) llena su informe y nombra equipos en Recibidos', resTI.hecho && resTI.recibidos, JSON.stringify(resTI));

    // 19.5 Margaret Pulido (SGI): no ve el botón y ve «Tu área no tiene datos en la app»
    await cambiarF3('profesional.margaret.pulido@example.com');
    await abrirMiInfF3();
    await f3.page.locator('#shSemanal .sheet').screenshot({ path: path.join(CAPTURAS, '113-semanal-auto-sgi-sin-datos.png') });
    const resSgi = await f3.page.evaluate(() => ({
      sinBtn: !document.querySelector('#semCuerpo [data-sem="auto-llenar"]'),
      aviso: /Tu área no tiene datos en la app: escribe tu informe\./.test(document.getElementById('semCuerpo').textContent)
    }));
    log('19. Margaret Pulido (SGI) no ve el botón y ve «Tu área no tiene datos en la app: escribe tu informe.»',
      resSgi.sinBtn && resSgi.aviso, JSON.stringify(resSgi));

    // 19.6 Prueba directa de Semanal.autoLlenar con datos gigantes: textos ≤ 2000 (cortados en frase completa + «…») y cifras ≤ 10 / t ≤ 60 / v ≤ 40
    const stressOk = await f3.page.evaluate(() => {
      const sem = window.Semanal.semanaActual().semanaIni;
      const hoy = window.Informes.hoyCol();
      const base = JSON.parse(JSON.stringify(window.App.S.datos));
      // Agrega cientos de registros con textos muy largos para forzar recorte en todas las áreas.
      for (let i = 0; i < 80; i++) {
        const placa = `ZZ${String(i).padStart(2, '0')}99`;
        const vid = `ve-s-${i}`;
        base.vehiculos.push({ id: vid, placa, marca: 'Toyota', modelo: 'Hilux Extra Larga de Prueba', anio: 2018, sede: 'Bogotá', conductor: `Conductor Largo Número ${i} Apellido`, conductorCorreo: `cond${i}@example.com`, km: 95000 + i * 10, soat: '2020-01-01', tecno: '2020-01-01', estado: 'en-taller', historial: [{ fecha: sem, texto: 'Entró al taller por mantenimiento general', por: 'Wilson Muñoz' }], mttos: [] });
        base.novedades.push({ id: `no-s-${i}`, vehiculoId: vid, placa, sede: 'Bogotá', tipo: 'choque', fecha: sem, km: 95000, descripcion: `Descripción muy larga de daño reportado número ${i} con detalle completo de latonería y frenos para probar el límite de dos mil caracteres.`, reporta: `Conductor Largo Número ${i} Apellido`, conductorCorreo: `cond${i}@example.com`, costo: 500000, revisada: false });
        base.novedades.push({ id: `no-s2-${i}`, vehiculoId: vid, placa, sede: 'Bogotá', tipo: 'llanta', fecha: sem, km: 95005, descripcion: `Segunda novedad semanal del mismo conductor número ${i} para probar alerta de dos o más novedades.`, reporta: `Conductor Largo Número ${i} Apellido`, conductorCorreo: `cond${i}@example.com`, costo: 200000, revisada: false });
        base.articulos.push({ id: `ar-s-${i}`, nombre: `Artículo de Bodega Muy Largo Número ${i} Especializado Para Campo`, categoria: 'EPP', unidad: 'unidades', cantidad: 0, minimo: 5, maximo: 20, costo: 45000, bodega: 'Bogotá', ultimoConteo: '2020-01-01' });
        base.solicitudes.push({ id: `so-s-${i}`, articuloId: `ar-s-${i}`, articulo: `Artículo de Bodega Muy Largo Número ${i} Especializado Para Campo`, cantidad: 4, pide: `Persona Solicitante Larga ${i}`, proyecto: 'Proyecto Costa Norte', estado: 'pendiente', fecha: '2026-01-01', bodega: 'Bogotá' });
        base.compras.push({ id: `co-s-${i}`, que: `Compra Muy Larga de Suministros Especiales Número ${i} para Proyectos de Campo`, cantidad: 5, unidad: 'unidades', categoria: 'EPP', valorAprox: 6000000, valorReal: 7500000, paraQue: 'Proyectos de campo', pide: `Persona Compra Larga ${i}`, estado: i % 2 === 0 ? 'sin-autorizar' : 'por-gerente', proveedor: `Proveedor Largo ${i}`, fechaPedido: sem, fechaCompra: sem, revisada: false, historial: [] });
        base.equipos.push({ id: `eq-s-${i}`, serial: `STRESS-${String(i).padStart(4, '0')}`, tipo: 'Portátil', marca: 'Lenovo', modelo: 'ThinkPad', estado: 'recibido', asignadoA: `Usuario Equipo Largo ${i}`, sede: 'Bogotá', ultimoMtto: '2020-01-01', ultimoBackup: '2020-01-01', garantiaHasta: hoy, obs: `Pantalla rota y falla de batería reportada en el equipo número ${i}`, pendientes: { mtto: true, backup: true }, historial: [], bajaPedida: { motivo: 'danado', nota: 'Daño grave sin arreglo', por: 'Fabián Barbosa', en: sem } });
      }
      const correos = [
        'carros.wilson.munoz@example.com',
        'asistente.andres.beltran@example.com',
        'coordcompras.mauricio.giraldo@example.com',
        'soporte.angel.ortiz@example.com',
        'jefe.carolina.castillo@example.com'
      ];
      const checks = correos.map(c => {
        const per = window.DEMO.porCorreo(c);
        const r = window.Semanal.autoLlenar(per, sem, base);
        if (!r) return { c, ok: false, r: null };
        const campos = [r.hecho, r.pendiente, r.problemas, r.recomendaciones, r.temas];
        const maxLen = Math.max(...campos.map(x => x.length));
        const lenOk = campos.every(x => typeof x === 'string' && x.length <= 2000);
        const cifOk = Array.isArray(r.cifras) && r.cifras.length <= 10
          && r.cifras.every(x => typeof x.t === 'string' && x.t.length >= 1 && x.t.length <= 60 && typeof x.v === 'string' && x.v.length >= 1 && x.v.length <= 40);
        const cortoConElipsis = campos.some(x => x.endsWith('…')) || maxLen < 1900;
        return { c, ok: lenOk && cifOk && cortoConElipsis, maxLen, nCif: r.cifras.length };
      });
      return { ok: checks.every(x => x.ok), checks };
    });
    log('19. Prueba directa de Semanal.autoLlenar con datos gigantes: textos ≤ 2000 (con «…») y cifras ≤ 10 / 60 / 40 en las 5 áreas',
      stressOk.ok, JSON.stringify(stressOk.checks));

    // 19.7 360 px y tema oscuro sin desbordes (formulario con caja «¿Cómo quieres llenarlo?» y aviso)
    await cambiarF3('carros.wilson.munoz@example.com');
    await abrirMiInfF3();
    await f3.page.setViewportSize({ width: 360, height: 800 });
    await f3.page.emulateMedia({ colorScheme: 'dark' });
    await f3.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await esp(250);
    const cabeF3 = await f3.page.evaluate(() => {
      const sh = document.querySelector('#shSemanal .sheet');
      return document.documentElement.scrollWidth <= innerWidth + 1 && !!sh && sh.scrollWidth <= sh.clientWidth + 2;
    });
    await f3.page.locator('#shSemanal .sheet').screenshot({ path: path.join(CAPTURAS, '114-semanal-auto-360px-oscuro.png') });
    log('19. Informe semanal automático cabe bien a 360 px y en tema oscuro sin desborde horizontal', cabeF3);
    await f3.page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await f3.page.emulateMedia({ colorScheme: 'light' });
    await f3.page.setViewportSize({ width: 960, height: 860 });

    log('19. Informe semanal automático (Fase F3): sin errores de consola ni salidas a internet',
      f3.errores.length === 0, f3.errores.join(' | '));
    await f3.ctx.close();
  }
  console.log('20. Detalle en informes y desplegables (Fase G)');
  {
    const g1 = await telefono({ ancho: 960 });
    const irG = async (vista, secSel, sec) => {
      await tocar(g1.page, `.tab[data-vista="${vista}"]`);
      const idMap = { vehiculos: 'vVehiculos', inventario: 'vInventario', equipos: 'vEquipos' };
      await hasta(g1.page, ([id, v]) => !document.getElementById(id).hidden && window.App.S.llegaron.has(v), [idMap[vista], vista]);
      if (secSel && sec) { const sel = `${secSel} [data-sec="${sec}"]`; if (await g1.page.locator(sel).count()) { await tocar(g1.page, sel); await esp(250); } }
    };
    const abrirInformeG = async (contSel, per) => {
      await g1.page.click(`${contSel} [data-accion="informe"]`);
      await hasta(g1.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo select[data-inf-persel]'));
      await g1.page.selectOption('#infCuerpo select[data-inf-persel]', per || 'mes');
      await g1.page.click('#infCuerpo [data-inf="ver"]');
      await hasta(g1.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    };
    // Abre «Ver detalle» de una gráfica por su título y escoge una barra; devuelve lo que muestra la lista.
    const verDetalleG = (titulo, idx) => g1.page.evaluate(([t, i]) => {
      const fig = [...document.querySelectorAll('#infCuerpo figure.inf-graf')].find(f => (f.querySelector('figcaption')?.textContent || '').trim() === t);
      if (!fig) return { error: 'sin gráfica ' + t };
      const det = fig.querySelector('details.inf-graf-det');
      if (!det) return { error: 'sin Ver detalle', tieneTabla: !!fig.querySelector('details.inf-graf-alt table') };
      det.open = true;
      const sel = det.querySelector('select[data-gdet-sel]');
      const ops = [...sel.options].map(o => o.textContent);
      if (i != null) { sel.value = String(i); sel.dispatchEvent(new Event('change', { bubbles: true })); }
      const filas = [...det.querySelectorAll('.inf-det-fila')];
      return { resumen: det.querySelector('summary')?.textContent.trim(), ops, sel: sel.value, total: det.querySelector('.inf-det-total')?.textContent || '',
        titulos: filas.map(f => f.querySelector('b')?.textContent || ''), suma: filas.reduce((s, f) => s + (Number(f.dataset.n) || 0), 0),
        mas: det.querySelector('[data-gdet-mas]')?.textContent || '', cons: !!det.querySelector('[data-gdet-cons]') };
    }, [titulo, idx == null ? null : idx]);
    const numDe = txt => Number(String(txt || '').replace(/[^\d]/g, '')) || 0;

    await g1.page.goto(URL);
    await entrar(g1.page, 'jefe');
    await datosListos(g1.page);

    // 20.1 Vehículos: «Salidas por día de la semana» y «Carros por estado (hoy)»
    await irG('vehiculos', '#vehSecciones', 'carros');
    await abrirInformeG('#vehContenido', 'mes');
    const diaBase = await verDetalleG('Salidas por día de la semana');
    const idxDia = (diaBase.ops || []).findIndex(o => /\((\d+)\)/.test(o) && Number(o.match(/\((\d+)\)/)[1]) > 0);
    const nDia = idxDia >= 0 ? Number(diaBase.ops[idxDia].match(/\((\d+)\)/)[1]) : -1;
    const dia = idxDia >= 0 ? await verDetalleG('Salidas por día de la semana', idxDia) : {};
    const diaOk = diaBase.resumen === 'Ver detalle' && idxDia >= 0 && dia.sel === String(idxDia)
      && (nDia <= 10 ? dia.titulos.length === nDia : (dia.titulos.length === 10 && /Ver todos/.test(dia.mas))) && numDe(dia.total.split('·')[0]) === nDia;
    log('20. Vehículos: «Salidas por día de la semana» tiene «Ver detalle» y el día escogido lista exactamente sus salidas (= valor de la barra)', diaOk, JSON.stringify({ diaBase, idxDia, nDia, dia }));
    await g1.page.locator('#infCuerpo figure.inf-graf').filter({ hasText: 'Salidas por día de la semana' }).screenshot({ path: path.join(CAPTURAS, '115-informe-ver-detalle-dia.png') });
    const disp = await verDetalleG('Carros por estado actual (hoy)', 0);
    const taller = await verDetalleG('Carros por estado actual (hoy)', 2);
    const placasEsperadas = await g1.page.evaluate(() => window.App.S.datos.vehiculos.filter(v => v.estado === 'disponible').map(v => v.placa).sort());
    const placasLista = (disp.titulos || []).map(t => t.split(' · ')[0]).sort();
    log('20. Vehículos: «Carros por estado › Disponible» lista los carros disponibles y «En taller» lista el PQR 678',
      JSON.stringify(placasLista) === JSON.stringify(placasEsperadas) && (taller.titulos || []).some(t => /PQR 678/.test(t)), JSON.stringify({ placasLista, placasEsperadas, taller: taller.titulos }));
    const sinTablaVieja = await g1.page.evaluate(() => [...document.querySelectorAll('#infCuerpo figure.inf-graf')].every(f => !f.querySelector('details.inf-graf-det') || !/Ver datos en tabla/.test(f.textContent)));
    log('20. Las gráficas con detalle ya no muestran «Ver datos en tabla»', sinTablaVieja);

    // 20.2 «Ver en Consultar» cierra el informe y abre Consultar con el período del informe, sin quedar tapado
    await verDetalleG('Salidas por día de la semana', idxDia >= 0 ? idxDia : 0);
    await g1.page.locator('#infCuerpo figure.inf-graf').filter({ hasText: 'Salidas por día de la semana' }).locator('[data-gdet-cons]').click();
    await hasta(g1.page, () => document.getElementById('shInforme').hidden && /Consultar vehículos/.test(document.getElementById('vehContenido').textContent));
    const consOk = await g1.page.evaluate(() => {
      const st = JSON.parse(sessionStorage.getItem('consultar.vehiculos') || 'null') || {};
      const t = [...document.querySelectorAll('#vehContenido *')].find(e => e.children.length === 0 && /Consultar vehículos/.test(e.textContent));
      if (!t) return { ok: false };
      const r = t.getBoundingClientRect(); const enCima = document.elementFromPoint(r.left + 5, r.top + r.height / 2);
      return { ok: !!enCima && !!enCima.closest('#vehContenido'), per: st.per, tipo: st.valores && st.valores.tipo };
    });
    log('20. «Ver en Consultar» cierra el informe y abre Consultar (período del informe, tipo Salidas) a la vista', consOk.ok && (consOk.per === undefined || consOk.per === 'fechas') && (consOk.tipo === undefined || consOk.tipo === 'salidas'), JSON.stringify(consOk));

    // 20.3 Inventario: la suma de la lista = valor de la barra; «Ver todos (n)» y «Ver menos»
    await irG('inventario', '#invSecciones', 'existencias');
    await abrirInformeG('#invContenido', 'mes');
    const valBod = await verDetalleG('Valor del inventario por bodega (hoy)', 0);
    const valorBarra = numDe(((valBod.ops || [])[0] || '').split('(').pop());
    const sumaOk = valBod.suma === valorBarra || (/Ver todos/.test(valBod.mas));
    let verTodosOk = true;
    if (/Ver todos/.test(valBod.mas)) {
      await g1.page.locator('#infCuerpo figure.inf-graf').filter({ hasText: 'Valor del inventario por bodega (hoy)' }).locator('[data-gdet-mas]').click();
      const todos = await g1.page.evaluate(() => { const f = [...document.querySelectorAll('#infCuerpo figure.inf-graf')].find(x => /Valor del inventario por bodega/.test(x.textContent)); const filas = [...f.querySelectorAll('.inf-det-fila')]; return { n: filas.length, suma: filas.reduce((s, x) => s + (Number(x.dataset.n) || 0), 0), mas: f.querySelector('[data-gdet-mas]')?.textContent || '' }; });
      await g1.page.locator('#infCuerpo figure.inf-graf').filter({ hasText: 'Valor del inventario por bodega (hoy)' }).locator('[data-gdet-mas]').click();
      const menos = await g1.page.evaluate(() => { const f = [...document.querySelectorAll('#infCuerpo figure.inf-graf')].find(x => /Valor del inventario por bodega/.test(x.textContent)); return f.querySelectorAll('.inf-det-fila').length; });
      verTodosOk = todos.n > 10 && todos.suma === valorBarra && /Ver menos/.test(todos.mas) && menos === 10;
    }
    log('20. Inventario: la suma de la lista de una barra = valor de la barra, con «Ver todos (n)» y «Ver menos»', sumaOk && verTodosOk, JSON.stringify({ valBod: { ops: valBod.ops, suma: valBod.suma, mas: valBod.mas }, valorBarra, verTodosOk }));
    await g1.page.locator('#infCuerpo figure.inf-graf').filter({ hasText: 'Valor del inventario por bodega (hoy)' }).screenshot({ path: path.join(CAPTURAS, '116-informe-ver-detalle-inventario.png') });
    const estArt = await verDetalleG('Estado actual de los artículos (hoy)', 2);
    const agotEsp = await g1.page.evaluate(() => window.App.S.datos.articulos.filter(a => Number(a.cantidad) <= 0).length);
    log('20. Inventario: «Estado de los artículos › Agotado» lista los artículos agotados', (estArt.titulos || []).length === agotEsp, JSON.stringify({ estArt: estArt.titulos, agotEsp }));
    await g1.page.keyboard.press('Escape');
    await hasta(g1.page, () => document.getElementById('shInforme').hidden);

    // 20.4 Equipos: «Equipos por estado › Asignado» lista los seriales correctos
    await irG('equipos', '#eqSecciones', 'resumen');
    await abrirInformeG('#eqContenido', 'mes');
    const eqAsig = await verDetalleG('Equipos por estado (hoy)', 0);
    const serEsp = await g1.page.evaluate(() => window.App.S.datos.equipos.filter(e => e.estado === 'asignado').map(e => e.serial).sort());
    const serLista = (eqAsig.titulos || []).map(t => t.split(' · ')[0]).sort();
    const serOk = serEsp.length <= 10 ? JSON.stringify(serLista) === JSON.stringify(serEsp) : (serLista.length === 10 && serLista.every(s => serEsp.includes(s)) && new RegExp(`Ver todos \\(${serEsp.length}\\)`).test(eqAsig.mas));
    log('20. Equipos: «Equipos por estado › Asignado» lista los seriales de los equipos asignados', serOk, JSON.stringify({ serLista, serEsp, mas: eqAsig.mas }));

    // 20.5 PDF: sin «Ver detalle»; con la parte «Detalle» marcada aparece el anexo compacto
    await g1.page.evaluate(() => { window._printG = 0; window.print = () => { window._printG++; }; });
    await g1.page.click('#infCuerpo [data-inf="pdf"]');
    await g1.page.emulateMedia({ media: 'print' });
    await esp(200);
    const impG = await g1.page.evaluate(() => { const i = document.getElementById('impresion'); return { hay: !!i, sinVerDetalle: !!i && !i.querySelector('.inf-graf-det'), anexo: !!i && !!i.querySelector('.inf-det-anexo') && getComputedStyle(i.querySelector('.inf-det-anexo')).display !== 'none' }; });
    await g1.page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await g1.page.emulateMedia({ media: 'screen' });
    log('20. PDF: no lleva «Ver detalle» y, con la parte «Detalle» marcada, trae el anexo compacto de las gráficas', impG.hay && impG.sinVerDetalle && impG.anexo, JSON.stringify(impG));
    await g1.page.keyboard.press('Escape');
    await hasta(g1.page, () => document.getElementById('shInforme').hidden);

    // 20.6 Desplegables con buscador (Fase G/K): período, bodega, «Ver por», sede y filtros de Consultar son <select> mejorados
    await irG('inventario', '#invSecciones', 'resumen');
    const despRes = await g1.page.evaluate(() => ({
      perSelect: !!document.querySelector('#invContenido select[data-res-persel]'),
      sinChipsPer: !document.querySelector('#invContenido [data-res-per]'),
      bodegaSelect: document.querySelectorAll('#invContenido select[data-sub-sel="bodRes"] option').length >= 2 && !!document.getElementById('invSub-bodRes-combo'),
      verPorSalidas: !!document.querySelector('#invContenido [data-graf="inv-mov"] select[data-graf-opsel]')
    }));
    const antesSal = await g1.page.evaluate(() => document.getElementById('invContenido').textContent.match(/Salió de bodega[^$]*\$\s?([\d.]+)/)?.[1] || '');
    await g1.page.selectOption('#invContenido select[data-res-persel]', 'tres');
    await hasta(g1.page, () => document.querySelector('#invContenido select[data-res-persel]')?.value === 'tres');
    const despuesSal = await g1.page.evaluate(() => document.getElementById('invContenido').textContent.match(/Salió de bodega[^$]*\$\s?([\d.]+)/)?.[1] || '');
    await g1.page.selectOption('#invContenido select[data-res-persel]', 'mes');
    await irG('inventario', '#invSecciones', 'consultar');
    const consDesp = await g1.page.evaluate(() => !!document.querySelector('#invContenido select[data-cons-per-sel]') && !!document.querySelector('#invContenido select[data-cons-sel="tipo"]') && !document.querySelector('#invContenido .cons-panel .chip, #invContenido [data-cons-per]'));
    log('20. Período, Bodega y «Ver por» del Resumen son desplegables con buscador (cambian las cifras), y Consultar también usa desplegables sin chips',
      despRes.perSelect && despRes.sinChipsPer && despRes.bodegaSelect && despRes.verPorSalidas && antesSal !== '' && despuesSal !== '' && consDesp,
      JSON.stringify({ despRes, antesSal, despuesSal, consDesp }));
    await irG('vehiculos', '#vehSecciones', 'carros');
    await g1.page.click('#vehContenido [data-accion="informe"]');
    await hasta(g1.page, () => !document.getElementById('shInforme').hidden);
    const infDesp = await g1.page.evaluate(() => ({ per: !!document.querySelector('#infCuerpo select[data-inf-persel]'), sinChips: !document.querySelector('#infCuerpo [data-inf-per], #infCuerpo [data-inf-sede]'), sedeSelect: document.querySelectorAll('#infCuerpo select[data-inf-sedesel] option').length >= 2 && !!document.getElementById('infSedeSel-combo') }));
    log('20. Período y Sede del informe son desplegables con buscador', infDesp.per && infDesp.sinChips && infDesp.sedeSelect, JSON.stringify(infDesp));
    await g1.page.locator('#shInforme .sheet').screenshot({ path: path.join(CAPTURAS, '117-informe-periodo-desplegable.png') });
    await g1.page.keyboard.press('Escape');
    await g1.ctx.close();

    // 20.7 360 px y tema oscuro
    const g2 = await telefono({ ancho: 360, oscuro: true });
    await g2.page.goto(URL);
    await entrar(g2.page, 'jefe');
    await datosListos(g2.page);
    await tocar(g2.page, '.tab[data-vista="vehiculos"]');
    await hasta(g2.page, () => !document.getElementById('vVehiculos').hidden && window.App.S.llegaron.has('vehiculos'));
    if (await g2.page.locator('#vehSecciones [data-sec="carros"]').count()) { await tocar(g2.page, '#vehSecciones [data-sec="carros"]'); await esp(250); }
    await g2.page.click('#vehContenido [data-accion="informe"]');
    await hasta(g2.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo select[data-inf-persel]'));
    await g2.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(g2.page, () => !!document.querySelector('#infCuerpo .inf-doc'));
    await g2.page.evaluate(() => { const d = document.querySelector('#infCuerpo details.inf-graf-det'); if (d) d.open = true; });
    await esp(150);
    const anchoG2 = await g2.page.evaluate(() => { const c = document.querySelector('#shInforme .sheet'); return { doc: document.documentElement.scrollWidth, vw: innerWidth, sheet: c ? c.scrollWidth - c.clientWidth : 0 }; });
    log('20. «Ver detalle» y desplegables caben a 360 px y en tema oscuro sin desborde', anchoG2.doc <= anchoG2.vw + 1 && anchoG2.sheet <= 1, JSON.stringify(anchoG2));
    await g2.page.screenshot({ path: path.join(CAPTURAS, '118-ver-detalle-360px-oscuro.png') });
    log('20. Detalle en informes y desplegables (Fase G): sin errores de consola ni salidas a internet',
      g1.errores.length === 0 && g2.errores.length === 0, g1.errores.concat(g2.errores).join(' | '));
    await g2.ctx.close();
  }
  console.log('21. Borrar en el informe semanal y filtros donde se escribe (Fase H)');
  {
    const h1 = await telefono({ ancho: 960 });
    const datosH = () => hasta(h1.page, () => window.App && window.App.S.suscritas.size > 0 && [...window.App.S.suscritas].every(c => window.App.S.llegaron.has(c)), null, 8000);
    const cambiarH = async correo => {
      await h1.page.click('#btnPersona');
      await h1.page.waitForSelector('#shPersona:not([hidden])');
      await h1.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
      await h1.page.click(`#personaLista [data-correo="${correo}"]`);
      await hasta(h1.page, c => window.App && window.App.S.persona && window.App.S.persona.correo === c && document.getElementById('shPersona').hidden, correo);
      await datosH();
      await esp(150);
    };
    await h1.page.goto(URL);
    await entrar(h1.page, 'jefe');
    await datosListos(h1.page);
    await datosH();

    // 21.1 Wilson llena con la app y borra un cuadro; luego «Borrar todo lo escrito»
    await cambiarH('carros.wilson.munoz@example.com');
    await hasta(h1.page, () => !!document.getElementById('btnMiInformeSemanal'));
    await h1.page.click('#btnMiInformeSemanal');
    await hasta(h1.page, () => !document.getElementById('shSemanal').hidden && !!document.getElementById('semHecho'));
    const btnAuto = h1.page.locator('#semCuerpo [data-sem="auto-llenar"]');
    if (await btnAuto.count()) {
      await btnAuto.click();
      const reemp = h1.page.locator('#semCuerpo [data-sem="auto-reemplazar"]');
      if (await reemp.count()) await reemp.click();
    }
    await hasta(h1.page, () => (document.getElementById('semProblemas')?.value || '').length > 0);
    const antesB = await h1.page.evaluate(() => ({ prob: document.getElementById('semProblemas').value.length, hecho: document.getElementById('semHecho').value.length, btn: !document.querySelector('[data-sem="limpiar-campo"][data-campo="semProblemas"]').hidden }));
    await h1.page.click('#semCuerpo [data-sem="limpiar-campo"][data-campo="semProblemas"]');
    const despuesB = await h1.page.evaluate(() => ({ prob: document.getElementById('semProblemas').value, hecho: document.getElementById('semHecho').value.length, btnOculto: document.querySelector('[data-sem="limpiar-campo"][data-campo="semProblemas"]').hidden,
      cnt: document.querySelector('[data-cnt="semProblemas"]').textContent, foco: document.activeElement && document.activeElement.id }));
    log('21. «Borrar» de un cuadro lo deja vacío (los demás quedan igual), pone el contador en 0 y deja el cursor ahí',
      antesB.prob > 0 && antesB.btn && despuesB.prob === '' && despuesB.hecho === antesB.hecho && despuesB.btnOculto && /^0 \//.test(despuesB.cnt) && despuesB.foco === 'semProblemas', JSON.stringify({ antesB, despuesB }));
    await h1.page.fill('#semProblemas', 'Lo escribo a mi gusto.');
    const btnVuelve = await h1.page.evaluate(() => !document.querySelector('[data-sem="limpiar-campo"][data-campo="semProblemas"]').hidden);
    await h1.page.locator('#shSemanal .sheet').screenshot({ path: path.join(CAPTURAS, '119-semanal-borrar-cuadro.png') });
    await h1.page.click('#semCuerpo [data-sem="limpiar-todo"]');
    await hasta(h1.page, () => !document.getElementById('shConfirmar').hidden);
    const confArriba = await h1.page.evaluate(() => { const b = document.getElementById('cfSi'); const r = b.getBoundingClientRect(); const x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!x && !!x.closest('#shConfirmar'); });
    await h1.page.click('#cfSi');
    await hasta(h1.page, () => document.getElementById('shConfirmar').hidden);
    const todoVacio = await h1.page.evaluate(() => ['semHecho', 'semPendiente', 'semProblemas', 'semRecomendaciones', 'semTemas'].every(id => document.getElementById(id).value === '') && document.querySelectorAll('#semCifrasLista .sem-cifra-fila').length === 0);
    log('21. «Borrar todo lo escrito» pregunta (la pregunta queda encima) y vacía los 5 cuadros y las cifras; «Borrar» vuelve a salir al escribir',
      btnVuelve && confArriba && todoVacio, JSON.stringify({ btnVuelve, confArriba, todoVacio }));
    await h1.page.keyboard.press('Escape');
    await hasta(h1.page, () => document.getElementById('shSemanal').hidden || !document.getElementById('shConfirmar').hidden);
    if (await h1.page.evaluate(() => !document.getElementById('shConfirmar').hidden)) await h1.page.click('#cfSi');
    await hasta(h1.page, () => document.getElementById('shSemanal').hidden);

    // 21.2 Vehículos › Consultar: la flecha del filtro «Carro» muestra todos los carros (con estado) y se puede escribir
    await cambiarH('jefe.carolina.castillo@example.com');
    await tocar(h1.page, '.tab[data-vista="vehiculos"]');
    await hasta(h1.page, () => !document.getElementById('vVehiculos').hidden && window.App.S.llegaron.has('vehiculos'));
    await tocar(h1.page, '#vehSecciones [data-sec="consultar"]');
    await hasta(h1.page, () => !!document.querySelector('#vehContenido [data-cons-root="vehiculos"]'));
    const antesFlecha = await h1.page.evaluate(() => document.querySelectorAll('#vehContenido [data-cons-sugs="carro"] [data-cons-sug]').length);
    await h1.page.click('#vehContenido [data-cons-flecha="carro"]');
    const listaCarros = await h1.page.evaluate(() => ({
      abierta: document.querySelector('#vehContenido [data-cons-sugs="carro"]').classList.contains('cons-opciones'),
      placas: [...document.querySelectorAll('#vehContenido [data-cons-sugs="carro"] [data-cons-sug]')].map(b => b.dataset.lbl).sort(),
      conEstado: [...document.querySelectorAll('#vehContenido [data-cons-sugs="carro"] [data-cons-sug]')].every(b => /Disponible|En uso|En taller/.test(b.textContent)),
      total: window.App.S.datos.vehiculos.map(v => v.placa).sort()
    }));
    log('21. Vehículos › Consultar: la lista no sale hasta tocar la flecha; con la flecha salen todos los carros (placa, modelo y estado)',
      antesFlecha === 0 && listaCarros.abierta && JSON.stringify(listaCarros.placas) === JSON.stringify(listaCarros.total) && listaCarros.conEstado, JSON.stringify({ antesFlecha, listaCarros }));
    await h1.page.locator('#vehContenido .cons-panel-cuerpo').screenshot({ path: path.join(CAPTURAS, '120-consultar-flecha-carros.png') });
    const unaPlaca = listaCarros.total[0];
    await h1.page.click(`#vehContenido [data-cons-sugs="carro"] [data-cons-sug][data-lbl="${unaPlaca}"]`);
    await esp(200);
    const histCarro = await h1.page.evaluate(() => ({ cerrada: !document.querySelector('#vehContenido [data-cons-sugs="carro"]').classList.contains('cons-opciones'), hist: document.querySelector('#vehContenido .cons-historia .cons-hist-tit b')?.textContent || '' }));
    log('21. Escoger un carro de la lista cierra la lista y muestra su historia', histCarro.cerrada && histCarro.hist.includes(unaPlaca), JSON.stringify(histCarro));

    // 21.3 Filtro de lista (Conductor): escribir muestra solo las que coinciden y Enter escoge; borrar lo escrito vuelve a «Todos»
    await h1.page.click('#vehContenido [data-cons-limpiar]');
    await esp(150);
    const cond = await h1.page.evaluate(() => { const f = document.querySelector('#vehContenido [data-cons-combo="conductor"]'); return f ? { hay: true, tag: f.tagName } : { hay: false }; });
    await h1.page.fill('#vehContenido [data-cons-combo="conductor"]', 'luis');
    await esp(120);
    const sugCond = await h1.page.evaluate(() => [...document.querySelectorAll('#vehContenido [data-cons-sugs="conductor"] [data-cons-sug]')].map(b => b.dataset.lbl));
    await h1.page.press('#vehContenido [data-cons-combo="conductor"]', 'Enter');
    await esp(200);
    const condElegido = await h1.page.evaluate(() => document.querySelector('#vehContenido [data-cons-combo="conductor"]')?.dataset.valor || '');
    const filasCond = await h1.page.evaluate(() => [...document.querySelectorAll('#vehContenido .cons-lista .det-meta, #vehContenido .cons-lista .meta')].map(x => x.textContent).join(' | '));
    await h1.page.fill('#vehContenido [data-cons-combo="conductor"]', '');
    await esp(200);
    const condVacio = await h1.page.evaluate(() => document.querySelector('#vehContenido [data-cons-combo="conductor"]')?.dataset.valor || '');
    log('21. Filtro de lista (Conductor): escribir «luis» muestra solo coincidencias, Enter escoge la primera y borrar lo escrito vuelve a «Todos»',
      cond.hay && cond.tag === 'INPUT' && sugCond.length >= 1 && sugCond.every(t => /luis/i.test(t)) && condElegido !== '' && condVacio === '', JSON.stringify({ cond, sugCond, condElegido, condVacio, filasCond: filasCond.slice(0, 200) }));

    // 21.4 Inventario: Proyecto con flecha muestra «Todos los proyectos» + los proyectos; tocar fuera cierra
    await tocar(h1.page, '.tab[data-vista="inventario"]');
    await hasta(h1.page, () => !document.getElementById('vInventario').hidden && window.App.S.llegaron.has('inventario'));
    await tocar(h1.page, '#invSecciones [data-sec="consultar"]');
    await hasta(h1.page, () => !!document.querySelector('#invContenido [data-cons-root="inventario"]'));
    await h1.page.click('#invContenido [data-cons-flecha="proyecto"]');
    const opsProy = await h1.page.evaluate(() => [...document.querySelectorAll('#invContenido [data-cons-sugs="proyecto"] [data-cons-sug]')].map(b => b.dataset.lbl));
    await h1.page.click('#invContenido .cons-resultados', { position: { x: 10, y: 10 } }).catch(() => {});
    await esp(120);
    const cerradaFuera = await h1.page.evaluate(() => !document.querySelector('#invContenido [data-cons-sugs="proyecto"]').classList.contains('cons-opciones'));
    log('21. Inventario › Proyecto: la flecha muestra «Todos los proyectos» y los proyectos; tocar fuera cierra la lista',
      opsProy[0] === 'Todos los proyectos' && opsProy.length >= 2 && cerradaFuera, JSON.stringify({ opsProy, cerradaFuera }));

    // 21.5 360 px y oscuro: el cuadro con la lista abierta cabe
    await h1.ctx.close();
    const h2 = await telefono({ ancho: 360, oscuro: true });
    await h2.page.goto(URL);
    await entrar(h2.page, 'jefe');
    await datosListos(h2.page);
    await tocar(h2.page, '.tab[data-vista="vehiculos"]');
    await hasta(h2.page, () => !document.getElementById('vVehiculos').hidden && window.App.S.llegaron.has('vehiculos'));
    await tocar(h2.page, '#vehSecciones [data-sec="consultar"]');
    await hasta(h2.page, () => !!document.querySelector('#vehContenido [data-cons-root="vehiculos"]'));
    await h2.page.click('#vehContenido [data-cons-abrir-panel]');
    await esp(200);
    await h2.page.click('#vehContenido [data-cons-flecha="carro"]');
    await esp(150);
    const ancho21 = await h2.page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: innerWidth }));
    log('21. Cuadro de filtro con la lista abierta cabe a 360 px y en tema oscuro', ancho21.doc <= ancho21.vw + 1, JSON.stringify(ancho21));
    await h2.page.screenshot({ path: path.join(CAPTURAS, '121-consultar-flecha-360px-oscuro.png') });
    log('21. Fase H: sin errores de consola ni salidas a internet', h1.errores.length === 0 && h2.errores.length === 0, h1.errores.concat(h2.errores).join(' | '));
    await h2.ctx.close();
  }

  console.log('22. Fase H2: entrada clara (iniciar sesión primero, personas de ejemplo aparte)');
  {
    const correrAxeEntrada = async (page, etiqueta) => {
      const ya = await page.evaluate(() => !!window.axe);
      if (!ya) await page.addScriptTag({ content: fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
      const r = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
      const graves = r.violations.filter(v => ['serious', 'critical'].includes(v.impact));
      log(`22. accesibilidad sin fallas serias en ${etiqueta}`, graves.length === 0, graves.map(g => `${g.id} (${g.impact}, ${g.nodes.length}): ${g.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')}`).join(' | '));
    };

    // 22.1 PC 1366 px: tarjeta limpia, panel de ejemplo, filtro por rol, recuerdo en cp_ejemplo, Crear cuenta con rol en vivo
    const ePc = await telefono({ ancho: 1366, alto: 860 });
    await ePc.page.goto(URL);
    await ePc.page.waitForSelector('#ctForm');
    log('22. Entrada 1366 px: muestra la tarjeta de inicio de sesión y NO muestra personas de ejemplo',
      await visible(ePc.page, '#ctForm') && await visible(ePc.page, '#ctGoogle') && await visible(ePc.page, '#btnEjemplo')
      && !(await visible(ePc.page, '#panelEjemplo')) && !(await visible(ePc.page, '#entradaLista .persona-card')));
    await ePc.page.screenshot({ path: path.join(CAPTURAS, '129-entrada-cerrada-1366.png'), fullPage: true });
    await correrAxeEntrada(ePc.page, 'entrada cerrada 1366 px');

    // Tocar #btnEjemplo abre el panel con los roles y extras esperados
    await ePc.page.click('#btnEjemplo');
    log('22. Tocar «Probar con personas de ejemplo» abre el panel con roles, extras que dividen rol y Soporte sin quedar vacío',
      await hasta(ePc.page, () => {
        if (document.getElementById('panelEjemplo').hidden) return false;
        if (document.getElementById('btnEjemplo').getAttribute('aria-expanded') !== 'true') return false;
        const ops = [...document.querySelectorAll('#ejRol option')].map(o => `${o.value}|${o.textContent}`);
        return ops.some(x => x === 'gerente:general|Gerente general')
          && ops.some(x => x === 'administrativo:encargada|Encargada de reuniones')
          && ops.some(x => x === 'carros:todasSedes|Transporte · Ve las 3 sedes')
          && ops.some(x => x === 'soporte|Soporte')
          && !ops.some(x => x.startsWith('soporte:'));
      }));

    // Escoger Conductor en #ejRol
    await ePc.page.selectOption('#ejRol', 'conductor');
    const condInfo = await ePc.page.evaluate(() => {
      const ops = [...document.querySelectorAll('#ejPersona option')].map(o => ({ v: o.value, t: o.textContent }));
      return {
        ops,
        btn: document.getElementById('ejEntrar').textContent.trim(),
        ve: document.getElementById('ejQueVe').textContent.trim(),
        cargo: document.getElementById('ejCargo').textContent.trim()
      };
    });
    log('22. Escoger «Conductor» en #ejRol llena #ejPersona solo con conductores y el botón dice «Entrar como Conductor»',
      condInfo.ops.length >= 2 && condInfo.ops.every(o => o.v.startsWith('conductor.') && / · /.test(o.t))
      && condInfo.btn === 'Entrar como Conductor' && condInfo.ve.length > 0 && condInfo.cargo.length > 0,
      JSON.stringify(condInfo));
    await ePc.page.evaluate(() => window.scrollTo(0, 0));
    await esp(220);
    await ePc.page.screenshot({ path: path.join(CAPTURAS, '130-entrada-ejemplo-1366.png'), fullPage: true });
    await correrAxeEntrada(ePc.page, 'entrada con panel de ejemplo 1366 px');

    // Entrar como ese conductor y al volver a salir recuerda el rol y vuelve a «Iniciar sesión»
    const correoCond = condInfo.ops[0].v;
    await ePc.page.click('#ejEntrar');
    log('22. «Entrar como Conductor» deja la app abierta como ese conductor',
      await hasta(ePc.page, c => !document.getElementById('vInicio').hidden && window.App.S.persona && window.App.S.persona.correo === c && document.getElementById('avatarTop').classList.contains('av-conductor'), correoCond));
    await ePc.page.click('#btnPersona'); await ePc.page.waitForSelector('#shPersona:not([hidden])');
    await ePc.page.click('#btnSalir');
    await hasta(ePc.page, () => !document.getElementById('vEntrada').hidden);
    await ePc.page.click('#btnEjemplo');
    const recordado = await ePc.page.evaluate(() => ({
      rol: document.getElementById('ejRol').value,
      persona: document.getElementById('ejPersona').value,
      btn: document.getElementById('ejEntrar').textContent.trim(),
      tabEntrar: document.getElementById('ctTabEntrar').getAttribute('aria-selected')
    }));
    log('22. Al volver a salir, vuelve a «Iniciar sesión» y el panel recuerda «Conductor»',
      recordado.rol === 'conductor' && recordado.persona === correoCond && recordado.btn === 'Entrar como Conductor' && recordado.tabEntrar === 'true',
      JSON.stringify(recordado));

    // Cambiar a «Crear cuenta» con flecha derecha en las pestañas y probar el código en vivo
    await ePc.page.click('#btnEjemplo'); // cierra el panel para la captura limpia de Crear cuenta
    await ePc.page.focus('#ctTabEntrar');
    await ePc.page.keyboard.press('ArrowRight');
    log('22. Flecha derecha en #ctPestanas cambia a «Crear cuenta» y mantiene visible «Continuar con Google»',
      await hasta(ePc.page, () => document.getElementById('ctTabCrear').getAttribute('aria-selected') === 'true' && !document.getElementById('ctCodigoF').hidden && !document.getElementById('ctNombreF').hidden)
      && await visible(ePc.page, '#ctGoogle'));

    await ePc.page.fill('#ctCodigo', 'GER-123');
    const incomp = await ePc.page.evaluate(() => document.getElementById('ctRolEstado').hidden && document.getElementById('ctRolEstado').textContent === '');
    await ePc.page.fill('#ctCodigo', 'ger prue ba23');
    const valido = await ePc.page.evaluate(() => ({
      hidden: document.getElementById('ctRolEstado').hidden,
      txt: document.getElementById('ctRolEstado').textContent.trim(),
      ok: document.getElementById('ctRolEstado').classList.contains('ok')
    }));
    await ePc.page.screenshot({ path: path.join(CAPTURAS, '131-entrada-crear-rol-1366.png'), fullPage: true });
    await correrAxeEntrada(ePc.page, 'entrada Crear cuenta con rol 1366 px');

    await ePc.page.fill('#ctCodigo', 'ZZZ-1234-5678');
    const invalido = await ePc.page.evaluate(() => ({
      hidden: document.getElementById('ctRolEstado').hidden,
      txt: document.getElementById('ctRolEstado').textContent.trim(),
      mal: document.getElementById('ctRolEstado').classList.contains('mal')
    }));
    log('22. En «Crear cuenta»: incompleto queda vacío, código válido muestra «Rol: Gerente» (acepta minúsculas y espacios) y uno inválido completo muestra el aviso',
      incomp && !valido.hidden && valido.txt === 'Rol: Gerente' && valido.ok
      && !invalido.hidden && /no es de ningún rol/.test(invalido.txt) && invalido.mal,
      JSON.stringify({ incomp, valido, invalido }));
    log('22. Entrada 1366 px: sin errores de consola', ePc.errores.length === 0, ePc.errores.join(' | '));
    await ePc.ctx.close();

    // 22.2 Teléfono 412 px (claro): capturas cerrada, panel abierto, crear cuenta con rol
    const eMov = await telefono({ ancho: 412, alto: 860 });
    await eMov.page.goto(URL);
    await eMov.page.waitForSelector('#ctForm');
    await eMov.page.screenshot({ path: path.join(CAPTURAS, '132-entrada-cerrada-412.png'), fullPage: true });
    await eMov.page.click('#btnEjemplo');
    await eMov.page.selectOption('#ejRol', 'conductor');
    await eMov.page.evaluate(() => window.scrollTo(0, 0));
    await esp(220);
    await eMov.page.screenshot({ path: path.join(CAPTURAS, '133-entrada-ejemplo-412.png'), fullPage: true });
    await eMov.page.click('#btnEjemplo');
    await eMov.page.click('#ctPestanas [data-modo="crear"]');
    await eMov.page.fill('#ctCodigo', 'GER-7KQ4-M2XP');
    await eMov.page.screenshot({ path: path.join(CAPTURAS, '134-entrada-crear-rol-412.png'), fullPage: true });
    log('22. Entrada 412 px: sin desborde ni errores de consola',
      await eMov.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && eMov.errores.length === 0,
      eMov.errores.join(' | '));
    await eMov.ctx.close();

    // 22.3 360 px oscuro: sin desborde y axe sin fallas serias en los 3 estados
    const eOsc = await telefono({ ancho: 360, alto: 800, oscuro: true });
    await eOsc.page.goto(URL);
    await eOsc.page.waitForSelector('#ctForm');
    const desbCerrada = await eOsc.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    await eOsc.page.screenshot({ path: path.join(CAPTURAS, '135-entrada-cerrada-360-oscuro.png'), fullPage: true });
    await correrAxeEntrada(eOsc.page, 'entrada cerrada 360 px oscuro');

    await eOsc.page.click('#btnEjemplo');
    await eOsc.page.selectOption('#ejRol', 'conductor');
    await eOsc.page.evaluate(() => window.scrollTo(0, 0));
    await esp(220);
    const desbPanel = await eOsc.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    await eOsc.page.screenshot({ path: path.join(CAPTURAS, '136-entrada-ejemplo-360-oscuro.png'), fullPage: true });
    await correrAxeEntrada(eOsc.page, 'entrada panel ejemplo 360 px oscuro');

    await eOsc.page.click('#btnEjemplo');
    await eOsc.page.click('#ctPestanas [data-modo="crear"]');
    await eOsc.page.fill('#ctCodigo', 'GER-7KQ4-M2XP');
    const desbCrear = await eOsc.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    await eOsc.page.screenshot({ path: path.join(CAPTURAS, '137-entrada-crear-rol-360-oscuro.png'), fullPage: true });
    await correrAxeEntrada(eOsc.page, 'entrada Crear cuenta 360 px oscuro');

    log('22. 360 px oscuro: entrada cerrada, panel abierto y Crear cuenta sin desborde ni errores de consola',
      desbCerrada && desbPanel && desbCrear && eOsc.errores.length === 0,
      JSON.stringify({ desbCerrada, desbPanel, desbCrear, errores: eOsc.errores }));
    await eOsc.ctx.close();
  }

  console.log('23. Entrada con Google apagado');
  {
    const { ctx, page, errores } = await telefono({ conGoogle: false });
    await page.goto(URL);
    await page.waitForSelector('#ctForm');
    const google = page.locator('#ctGoogle'), separador = page.locator('.ct-sep');
    log('23. En «Entrar» se ocultan Google y el separador y no se conecta el botón',
      await google.isHidden() && await separador.isHidden() && await google.evaluate(btn => btn.onclick === null));

    await page.click('#ctTabCrear');
    log('23. En «Crear cuenta» se ocultan Google y el separador',
      await visible(page, '#ctCodigo') && await google.isHidden() && await separador.isHidden());
    const errorGoogle = await page.evaluate(() => window.nube.entrarGoogle().then(() => '', e => e.message));
    log('23. La llamada directa a entrarGoogle se rechaza',
      errorGoogle === 'El ingreso con Google está apagado en esta app.', errorGoogle);

    const cuenta = { correo: 'admin.sin.google@ejemplo.test', uid: 'admin-sin-google', clave: 'clave-prueba-12345', verificado: true };
    await page.evaluate(({ correo, uid, clave, verificado }) => {
      localStorage.setItem('__fb_usuarios', JSON.stringify({ [correo]: { uid, clave, verificado } }));
      localStorage.setItem('__fb_datos', JSON.stringify({
        usuarios: { [uid]: { correo, nombre: 'Admin de prueba', rol: 'admin', activo: true } }
      }));
    }, cuenta);
    await page.click('#ctTabEntrar');
    await page.fill('#ctCorreo', cuenta.correo);
    await page.fill('#ctClave', cuenta.clave);
    await page.click('#ctBoton');
    log('23. Se puede entrar con correo y clave',
      await hasta(page, correo => !document.getElementById('vInicio').hidden && window.nube.correo() === correo, cuenta.correo));

    await page.click('#btnPersona');
    await page.click('#btnGente');
    const ayuda = page.locator('#genteCuerpo .meta').filter({ hasText: 'Cada persona entra con ese correo' });
    await ayuda.waitFor();
    const textoAyuda = await ayuda.innerText();
    log('23. La ayuda para invitar por Excel habla de crear una clave',
      textoAyuda.includes('creando su clave') && !textoAyuda.includes('Google'), textoAyuda);

    const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('#genteCuerpo [data-g="plantilla"]')]);
    const ayudaCorreo = await page.evaluate(async base64 => {
      const X = await window.Inventario.cargarXlsx();
      const libro = X.read(base64, { type: 'base64' });
      const filas = X.utils.sheet_to_json(libro.Sheets.Ayuda, { header: 1 });
      return filas.find(fila => fila[0] === 'Correo')?.[1] || '';
    }, fs.readFileSync(await descarga.path()).toString('base64'));
    log('23. La hoja «Ayuda» de la plantilla también indica que se entra con clave',
      ayudaCorreo.includes('con su clave') && !ayudaCorreo.includes('Google'), ayudaCorreo);
    log('23. Sin errores de página ni salidas a internet', errores.length === 0, errores.join(' | '));
    await ctx.close();
  }
} catch (e) {
  log('la prueba terminó sin excepciones', false, e.stack);
} finally {
  await b.close(); srv.close();
}
console.log(`\n${ok} bien, ${mal} mal. Capturas en capturas/`);
process.exit(mal ? 1 : 0);
