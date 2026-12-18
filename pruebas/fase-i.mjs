// Pruebas de la Fase I (barra inferior por módulo, Panorama de Inicio, fechas simples en Consultar y listas sin encimar).
// Uso: CHROME=/usr/bin/google-chrome node pruebas/fase-i.mjs   (sin CHROME usa el Chromium de Playwright)
// Capturas en capturas/ desde 138. Sale con código 1 si algo falla.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { escoger } from './ayuda-combo.mjs';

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
  console.log('1. Teléfono 412 px: barra de abajo según el módulo, #shMasMod, chips ocultos y axe-core');
  {
    const m = await telefono({ ancho: 412 });
    await m.page.goto(URL);
    log('412 px: entra la Jefe y carga los datos', await entrar(m.page, 'jefe') && await datosListos(m.page));

    log('412 px en Inicio: #tabs visible con módulos y #barraMod oculta',
      await visible(m.page, '#tabs') &&
      !(await visible(m.page, '#barraMod')) &&
      await m.page.evaluate(() => [...document.querySelectorAll('#tabs .tab[data-vista]')].filter(t => !t.hidden).map(t => t.dataset.vista).join(',') === 'inicio,equipos,inventario,vehiculos,reuniones'));

    await m.page.click('#tabs .tab[data-vista="vehiculos"]');
    await hasta(m.page, () => !document.getElementById('vVehiculos').hidden && window.App.S.llegaron.has('vehiculos'));
    await esp(200);

    const barraInfo = await m.page.evaluate(() => {
      const bm = document.getElementById('barraMod');
      const secs = window.Vehiculos.secciones();
      const primeras3 = secs.slice(0, 3).map(s => s[0]);
      const btns = bm ? [...bm.querySelectorAll('button')] : [];
      const secBtns = btns.filter(b => b.dataset.mod === 'vehiculos' && b.dataset.sec).map(b => b.dataset.sec);
      const act = btns.find(b => b.getAttribute('aria-current') === 'page');
      return {
        existe: !!bm,
        btnsTxt: btns.map(b => b.textContent.trim()),
        primeras3,
        secBtns,
        actual: act ? (act.dataset.sec || '') : '',
        sinOtrosMods: !/Equipos|Inventario|Reuniones/i.test(bm ? bm.textContent : ''),
        chipsEnDom: document.querySelectorAll('#vehSecciones [data-sec]').length >= 4,
        docW: document.documentElement.scrollWidth,
        winW: window.innerWidth
      };
    });
    log('412 px en Vehículos: #barraMod visible (Inicio + 3 secciones + Más, sin Equipos/Inventario) y #tabs + chips ocultos',
      await visible(m.page, '#barraMod') &&
      !(await visible(m.page, '#tabs')) &&
      !(await visible(m.page, '#vehSecciones')) &&
      barraInfo.chipsEnDom &&
      barraInfo.sinOtrosMods &&
      /Inicio/i.test(barraInfo.btnsTxt[0] || '') &&
      /Más/i.test(barraInfo.btnsTxt[barraInfo.btnsTxt.length - 1] || '') &&
      JSON.stringify(barraInfo.secBtns) === JSON.stringify(barraInfo.primeras3) &&
      barraInfo.actual === barraInfo.primeras3[0] &&
      barraInfo.docW <= barraInfo.winW + 1,
      JSON.stringify(barraInfo));
    await m.page.screenshot({ path: path.join(CAPTURAS, '138-fase-i-barra-vehiculos-412.png') });

    // Tocar otra sección en #barraMod cambia la vista y su aria-current
    const secDest = barraInfo.primeras3[1];
    await m.page.click(`#barraMod [data-mod="vehiculos"][data-sec="${secDest}"]`);
    const cambioSec = await hasta(m.page, s => {
      const bm = document.getElementById('barraMod');
      const act = bm ? [...bm.querySelectorAll('button')].filter(b => b.getAttribute('aria-current') === 'page') : [];
      return window.Vehiculos.seccion() === s && location.hash === '#/vehiculos/' + s && act.length === 1 && act[0].dataset.sec === s;
    }, secDest);
    log('412 px: tocar una sección en #barraMod cambia la vista y actualiza aria-current', cambioSec);

    // Tocar «Más» abre #shMasMod con el resto de secciones y «Ir a otro módulo»; Escape cierra y devuelve foco
    await m.page.locator('#barraMod button', { hasText: /^Más$/i }).first().click();
    const masAbierto = await hasta(m.page, () => {
      const sh = document.getElementById('shMasMod');
      if (!sh || sh.hidden) return false;
      const secs = window.Vehiculos.secciones().slice(3);
      const txt = sh.textContent || '';
      return /Ir a otro módulo/i.test(txt) &&
        secs.every(([, nom]) => txt.includes(nom)) &&
        /Equipos/.test(txt) && /Inventario/.test(txt);
    });
    log('412 px: «Más» abre #shMasMod con el resto de secciones y «Ir a otro módulo»', masAbierto);
    await m.page.screenshot({ path: path.join(CAPTURAS, '139-fase-i-mas-hoja-412.png') });
    await correrAxe(m.page, 'barra con #shMasMod abierta (412 px)');

    await m.page.keyboard.press('Escape');
    const masCerrado = await hasta(m.page, () => {
      const sh = document.getElementById('shMasMod');
      const ae = document.activeElement;
      return !!sh && sh.hidden && !!ae && !!ae.closest('#barraMod') && /Más/i.test(ae.textContent || '');
    });
    log('412 px: Escape cierra #shMasMod y devuelve el foco a «Más»', masCerrado);

    // Tocar «Inicio» en #barraMod vuelve a Inicio y restaura #tabs
    await m.page.locator('#barraMod button', { hasText: /^Inicio$/i }).first().click();
    log('412 px: tocar «Inicio» en #barraMod vuelve a Inicio con #tabs',
      await hasta(m.page, () => !document.getElementById('vInicio').hidden) &&
      await visible(m.page, '#tabs') &&
      !(await visible(m.page, '#barraMod')));

    log('412 px barra de módulo: sin errores de consola ni salidas a internet', m.errores.length === 0, m.errores.join(' | '));
    await m.ctx.close();
  }

  console.log('2. Panorama en Inicio (Jefe, Gerente, Conductor y Colaborador) y axe-core');
  {
    const p = await telefono({ ancho: 1366 });
    await p.page.goto(URL);
    log('1366 px: entra la Jefe y carga los datos', await entrar(p.page, 'jefe') && await datosListos(p.page));
    await esp(250);

    const panJefe = await p.page.evaluate(() => {
      const el = document.getElementById('inicioPanorama');
      if (!el || el.hidden) return { visible: false };
      const txt = el.textContent || '';
      const cifras = el.querySelectorAll('[data-pan-mod]').length;
      const grupos = el.querySelectorAll('.pan-grupo, [data-pan-grupo]').length || (/Inventario|Vehículos|Equipos|Reuniones/.test(txt) ? 1 : 0);
      const ultItems = el.querySelectorAll('.pan-ult-item, .pan-evento, li, [data-pan-ult]').length;
      return {
        visible: true,
        titulo: /Panorama/.test(txt) && /Lo que necesita atención y lo último que pasó/.test(txt),
        cifras,
        necesita: /Necesita atención/.test(txt) && grupos > 0,
        ultimo: /Lo último que pasó/.test(txt) && ultItems > 0,
        docW: document.documentElement.scrollWidth,
        winW: window.innerWidth
      };
    });
    log('Jefe 1366 px: #inicioPanorama visible con cifras, «Necesita atención» con grupos y «Lo último que pasó»',
      panJefe.visible && panJefe.titulo && panJefe.cifras >= 4 && panJefe.necesita && panJefe.ultimo && panJefe.docW <= panJefe.winW + 1,
      JSON.stringify(panJefe));
    await p.page.screenshot({ path: path.join(CAPTURAS, '140-fase-i-panorama-jefe-1366.png'), fullPage: true });
    await correrAxe(p.page, 'Inicio con Panorama (Jefe 1366 px)');

    // Captura móvil 412 px del Panorama
    await p.page.setViewportSize({ width: 412, height: 860 });
    await esp(200);
    const desb412 = await p.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    log('Jefe 412 px: Panorama sin desborde horizontal', desb412);
    await p.page.screenshot({ path: path.join(CAPTURAS, '141-fase-i-panorama-jefe-412.png'), fullPage: true });
    await p.page.setViewportSize({ width: 1366, height: 860 });
    await esp(150);

    // Tocar una cifra del Panorama lleva a su módulo
    const modDestino = await p.page.evaluate(() => document.querySelector('#inicioPanorama [data-pan-mod]')?.dataset.panMod || '');
    await p.page.click('#inicioPanorama [data-pan-mod]');
    const vistas = { equipos: 'vEquipos', inventario: 'vInventario', vehiculos: 'vVehiculos', reuniones: 'vReuniones' };
    log('Panorama: tocar una cifra lleva a su módulo',
      !!modDestino && await hasta(p.page, id => !document.getElementById(id).hidden, vistas[modDestino]), modDestino);

    // Gerente: NO ve el Panorama (solo Resumen del mes) y Administrador SÍ lo ve
    await p.page.click('#navLateral [data-mod="inicio"]');
    await hasta(p.page, () => !document.getElementById('vInicio').hidden);
    log('cambia a Oscar Muñoz (Gerente general)', await cambiar(p.page, 'gerente') && await datosListos(p.page));
    await esp(200);
    const panGer = await p.page.evaluate(() => {
      const el = document.getElementById('inicioPanorama');
      return { hidden: !el || el.hidden, html: el ? el.innerHTML.trim() : '' };
    });
    log('Gerente: #inicioPanorama oculto y vacío (solo ve Resumen del mes)',
      panGer.hidden && panGer.html === '', JSON.stringify(panGer));

    log('cambia a Andrea Rincón (Administrador)', await cambiar(p.page, 'admin') && await datosListos(p.page));
    await esp(200);
    const panAdmin = await p.page.evaluate(() => {
      const el = document.getElementById('inicioPanorama');
      if (!el || el.hidden) return { visible: false };
      const txt = el.textContent || '';
      return {
        visible: true,
        cifras: el.querySelectorAll('[data-pan-mod]').length,
        necesita: /Necesita atención/.test(txt),
        ultimo: /Lo último que pasó/.test(txt)
      };
    });
    log('Administrador: #inicioPanorama visible con cifras, «Necesita atención» y «Lo último que pasó»',
      panAdmin.visible && panAdmin.cifras >= 4 && panAdmin.necesita && panAdmin.ultimo, JSON.stringify(panAdmin));

    // Conductor: #inicioPanorama oculto
    log('cambia a Oscar Farfán (Conductor)', await cambiar(p.page, 'conductor') && await datosListos(p.page));
    if (await p.page.evaluate(() => document.getElementById('vInicio').hidden)) {
      await p.page.click('#navLateral [data-mod="inicio"]');
      await hasta(p.page, () => !document.getElementById('vInicio').hidden);
    }
    log('Conductor: #inicioPanorama oculto y vacío',
      !(await visible(p.page, '#inicioPanorama')) &&
      await p.page.evaluate(() => { const el = document.getElementById('inicioPanorama'); return !!el && el.hidden && el.innerHTML.trim() === ''; }));

    // Colaborador: #inicioPanorama oculto
    log('cambia a Colaborador', await cambiar(p.page, 'colaborador') && await datosListos(p.page));
    if (await p.page.evaluate(() => document.getElementById('vInicio').hidden)) {
      await p.page.click('#navLateral [data-mod="inicio"]');
      await hasta(p.page, () => !document.getElementById('vInicio').hidden);
    }
    log('Colaborador: #inicioPanorama oculto y vacío',
      !(await visible(p.page, '#inicioPanorama')) &&
      await p.page.evaluate(() => { const el = document.getElementById('inicioPanorama'); return !!el && el.hidden && el.innerHTML.trim() === ''; }));

    log('Panorama: sin errores de consola ni salidas a internet', p.errores.length === 0, p.errores.join(' | '));
    await p.ctx.close();
  }

  console.log('3. Consultar: 4 chips de fecha, «Otro periodo», Desde = Hasta mismo día, lista 360 px oscuro y axe-core');
  {
    const c = await telefono({ ancho: 1280 });
    await c.page.goto(URL);
    log('Consultar 1280 px: entra la Jefe y carga los datos', await entrar(c.page, 'jefe') && await datosListos(c.page));
    await irNav(c.page, 'inventario', 'consultar');
    await hasta(c.page, () => !!document.querySelector('#invContenido [data-cons-root="inventario"]'));
    // El panel de fechas se dibuja un momento después de la raíz (la app espera los alias de retiros antes de pintar los datos).
    await hasta(c.page, () => !!document.querySelector('#invContenido [data-cons-panel] select[data-cons-per-sel]'));

    const fechasUI = await c.page.evaluate(() => {
      const sel = document.querySelector('#invContenido [data-cons-panel] select[data-cons-per-sel]');
      const ops = sel ? [...sel.options].map(o => o.value) : [];
      const btn = sel ? document.getElementById(sel.id + '-combo') : null;
      const lbl = btn ? document.querySelector(`label[for="${btn.id}"]`)?.textContent.trim() : '';
      return { sinChips: !document.querySelector('#invContenido [data-cons-panel] button[data-cons-per]'), tieneSelect: !!sel, ops, lbl };
    });
    log('Consultar: desplegable único «Período» con todas las opciones (sin «Un día» y sin chips sueltos)',
      fechasUI.sinChips &&
      fechasUI.tieneSelect &&
      !fechasUI.ops.includes('dia') &&
      ['hoy', 'semana', 'mes', 'fechas', 'ayer', 'semanaCal', 'mesAnt', 'tres', 'todo'].every(k => fechasUI.ops.includes(k)) &&
      /Período/i.test(fechasUI.lbl || ''),
      JSON.stringify(fechasUI));

    // Seleccionar «Ayer» en «Período» usando el desplegable
    await escoger(c.page, 'Período', 'Ayer', '#invContenido [data-cons-panel]');
    await esp(120);
    const ayerActivo = await c.page.evaluate(() => document.querySelector('#invContenido [data-cons-panel] select[data-cons-per-sel]')?.value === 'ayer');
    log('Consultar: elegir «Ayer» en el desplegable actualiza el período', ayerActivo);

    // Desde = Hasta el mismo día filtra solo ese día y muestra «Solo el …»
    const diaCon = await c.page.evaluate(() => {
      const m = (window.App.S.datos.movimientos || []).find(x => (x.tipo === 'entrada' || x.tipo === 'salida') && window.Informes.fechaCol(x.fecha));
      if (!m) return null;
      const d = window.Informes.fechaCol(m.fecha);
      const n = window.App.S.datos.movimientos.filter(x => (x.tipo === 'entrada' || x.tipo === 'salida') && window.Informes.fechaCol(x.fecha) === d).length;
      return { d, n };
    });
    await escoger(c.page, 'Período', 'Desde / Hasta', '#invContenido [data-cons-panel]');
    await c.page.fill('#invContenido [data-cons-fecha="desde"]', diaCon.d);
    await c.page.fill('#invContenido [data-cons-fecha="hasta"]', diaCon.d);
    await esp(150);
    const mismoDia = await c.page.evaluate(() => {
      const txt = document.querySelector('#invContenido .cons-cuenta')?.textContent || '';
      const rango = document.querySelector('#invContenido [data-cons-rango]')?.textContent.trim() || '';
      return { n: parseInt(txt.replace(/\D/g, ''), 10) || 0, rango };
    });
    log('Consultar: Desde = Hasta el mismo día filtra solo ese día y muestra «Solo el …»',
      !!diaCon && mismoDia.n === diaCon.n && /Solo el /i.test(mismoDia.rango), JSON.stringify({ diaCon, mismoDia }));

    await correrAxe(c.page, 'Consultar (Jefe 1280 px)');
    log('Consultar 1280 px: sin errores de consola ni salidas a internet', c.errores.length === 0, c.errores.join(' | '));
    await c.ctx.close();

    // 360 px oscuro: «Carro (placa)» abierta sin opciones encimadas y por encima de la barra fija
    const o = await telefono({ ancho: 360, alto: 800, oscuro: true });
    await o.page.goto(URL);
    log('360 px oscuro: entra la Jefe y carga los datos', await entrar(o.page, 'jefe') && await datosListos(o.page));
    await o.page.click('#tabs .tab[data-vista="vehiculos"]');
    await hasta(o.page, () => !document.getElementById('vVehiculos').hidden && window.App.S.llegaron.has('vehiculos'));
    // Abrir Consultar desde la barra inferior o desde #shMasMod
    const btnConsBarra = o.page.locator('#barraMod [data-mod="vehiculos"][data-sec="consultar"]').first();
    if (await btnConsBarra.count()) {
      await btnConsBarra.click();
    } else {
      await o.page.locator('#barraMod button', { hasText: /^Más$/i }).first().click();
      await hasta(o.page, () => !document.getElementById('shMasMod').hidden);
      await o.page.locator('#shMasMod [data-sec="consultar"]').first().click();
    }
    await hasta(o.page, () => !!document.querySelector('#vehContenido [data-cons-root="vehiculos"]'));
    await o.page.click('#vehContenido [data-cons-abrir-panel]');
    await esp(180);
    await o.page.click('#vehContenido [data-cons-flecha="carro"]');
    await hasta(o.page, () => document.querySelectorAll('#vehContenido [data-cons-sugs="carro"].cons-opciones [data-cons-sug]').length >= 7);
    await esp(200);

    const listaCheck = await o.page.evaluate(() => {
      const lista = document.querySelector('#vehContenido [data-cons-sugs="carro"]');
      const ops = [...lista.querySelectorAll('[data-cons-sug]')];
      const lr = lista.getBoundingClientRect();
      const rects = ops.map(b => {
        const r = b.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height, lbl: b.dataset.lbl || b.textContent.trim() };
      });
      // Ninguna opción se monta sobre otra (rectángulos no se cruzan en vertical)
      let cruces = 0;
      for (let i = 0; i < rects.length - 1; i++) {
        if (rects[i].bottom > rects[i + 1].top + 1) cruces++;
      }
      // Última opción visible dentro de la caja y del viewport
      const visTop = Math.max(0, lr.top);
      const visBot = Math.min(window.innerHeight, lr.bottom);
      let ultimaIdx = -1;
      for (let i = ops.length - 1; i >= 0; i--) {
        const itTop = Math.max(rects[i].top, visTop);
        const itBot = Math.min(rects[i].bottom, visBot);
        if (itBot - itTop >= 10) { ultimaIdx = i; break; }
      }
      let hitInfo = null;
      if (ultimaIdx >= 0) {
        const btn = ops[ultimaIdx];
        const r = rects[ultimaIdx];
        const cx = r.left + r.w / 2;
        const cy = (Math.max(r.top, visTop) + Math.min(r.bottom, visBot)) / 2;
        const hit = document.elementFromPoint(cx, cy);
        hitInfo = {
          idx: ultimaIdx,
          lbl: r.lbl,
          esLaOpcion: !!hit && (hit === btn || btn.contains(hit)),
          tapadaPorPie: !!(hit && hit.closest('.cons-panel-pie')),
          hitTag: hit ? hit.tagName + '.' + hit.className : 'null'
        };
      }
      return {
        nOps: ops.length,
        cruces,
        altosOk: rects.every(r => r.h >= 24 && r.w > 60),
        hitInfo,
        docW: document.documentElement.scrollWidth,
        winW: window.innerWidth
      };
    });
    log('360 px oscuro «Carro (placa)»: ninguna opción se monta sobre otra y queda por encima de la barra fija',
      listaCheck.nOps >= 7 &&
      listaCheck.cruces === 0 &&
      listaCheck.altosOk &&
      !!listaCheck.hitInfo &&
      listaCheck.hitInfo.esLaOpcion &&
      !listaCheck.hitInfo.tapadaPorPie &&
      listaCheck.docW <= listaCheck.winW + 1,
      JSON.stringify(listaCheck));
    await o.page.screenshot({ path: path.join(CAPTURAS, '142-fase-i-consultar-carro-360-oscuro.png') });
    log('360 px oscuro Consultar: sin errores de consola ni salidas a internet', o.errores.length === 0, o.errores.join(' | '));
    await o.ctx.close();
  }
} catch (e) {
  log('la prueba terminó sin excepciones', false, e.stack);
} finally {
  await b.close(); srv.close();
}
console.log(`\n${ok} bien, ${mal} mal. Capturas en capturas/`);
process.exit(mal ? 1 : 0);
