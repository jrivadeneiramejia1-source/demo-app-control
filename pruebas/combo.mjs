// Pruebas de la Fase K: componente «desplegable con buscador» (combo.js), marca del logo, modo oscuro y barras de dato/estado.
// Uso: CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe" node pruebas/combo.mjs
// Sale con código 1 si algo falla.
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
const esp = ms => new Promise(r => setTimeout(r, ms));
const hasta = (page, fn, arg, ms = 6000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);

const chromeDef = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chromeExe = process.env.CHROME || (fs.existsSync(chromeDef) ? chromeDef : '');
const b = await chromium.launch(chromeExe ? { executablePath: chromeExe } : {});

async function abrirCtx({ ancho = 1280, alto = 820, oscuro = false } = {}) {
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

async function entrar(page, rol) {
  await page.waitForSelector('#btnEjemplo');
  if (await page.evaluate(() => document.getElementById('panelEjemplo').hidden)) await page.click('#btnEjemplo');
  await page.evaluate(() => { const d = document.getElementById('ejTodas'); if (d) d.open = true; });
  await page.click(`#entradaLista [data-rol="${rol}"]`);
  await hasta(page, r => !document.getElementById('vInicio').hidden && document.getElementById('avatarTop').classList.contains('av-' + r), rol);
  await hasta(page, () => document.querySelectorAll('#sumInicio .sum').length > 0 && !document.querySelector('#modulosLista .esq'), null, 8000);
}

async function correrAxe(page, etiqueta) {
  const ya = await page.evaluate(() => !!window.axe);
  if (!ya) await page.addScriptTag({ content: fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
  const graves = r.violations.filter(v => ['serious', 'critical'].includes(v.impact));
  log(`axe-core sin violaciones en ${etiqueta}`, graves.length === 0, graves.map(g => `${g.id} (${g.impact}, ${g.nodes.length}): ${g.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')}`).join(' | '));
}

try {
  console.log('1. Escritorio: abrir con clic y teclado, filtrar sin tildes, Enter, selectOption, .value, innerHTML, modo varios, modo libre, P1/H1/H2, axe');
  {
    const c = await abrirCtx({ ancho: 1280, alto: 820 });
    await c.page.goto(URL);
    await entrar(c.page, 'jefe');

    // Ir a Inventario -> Existencias (bodega + categoría)
    await c.page.click('#navLateral details[data-mod="inventario"] summary');
    await c.page.click('#navLateral [data-mod="inventario"][data-sec="existencias"]');
    await hasta(c.page, () => !!document.querySelector('#invSub-bodega-combo'));

    // Abrir con clic
    await c.page.click('#invSub-bodega-combo');
    await c.page.waitForSelector('.combo-panel [role="option"]');
    await esp(180); // esperar fin de animación comboEntrar (120 ms) antes de medir contraste
    log('Abrir con clic despliega el panel con buscador y opciones',
      await c.page.evaluate(() => !!document.querySelector('.combo-panel input.combo-busc') && document.querySelectorAll('.combo-panel [role="option"]').length >= 4));

    // Axe con el panel abierto (claro)
    await correrAxe(c.page, 'panel desplegable abierto (claro)');

    // Escribir «bogota» (sin tilde) muestra «Bogotá»
    await c.page.fill('.combo-panel input.combo-busc', 'bogota');
    const opsBog = await c.page.evaluate(() => [...document.querySelectorAll('.combo-panel [role="option"]')].map(x => x.textContent.trim()));
    log('Escribir «bogota» sin tilde filtra y muestra «Bogotá»',
      opsBog.length === 1 && /Bogotá/i.test(opsBog[0]), JSON.stringify(opsBog));

    // Enter elige y dispara change -> el módulo filtra la lista
    const cuentaAntes = await c.page.evaluate(() => document.querySelector('#invContenido .count')?.textContent.trim() || '');
    await c.page.press('.combo-panel input.combo-busc', 'Enter');
    await hasta(c.page, () => !document.querySelector('.combo-panel') && document.getElementById('invSub-bodega')?.value === 'Bogotá');
    const cuentaDesp = await c.page.evaluate(() => ({
      val: document.getElementById('invSub-bodega')?.value,
      btn: document.getElementById('invSub-bodega-combo')?.textContent.trim(),
      count: document.querySelector('#invContenido .count')?.textContent.trim(),
      focoId: document.activeElement?.id
    }));
    log('Enter elige Bogotá, dispara change (filtra la lista) y devuelve el foco al botón',
      cuentaDesp.val === 'Bogotá' && /Bogotá/.test(cuentaDesp.btn) && cuentaDesp.count !== cuentaAntes && cuentaDesp.focoId === 'invSub-bodega-combo',
      JSON.stringify({ cuentaAntes, cuentaDesp }));

    // Abrir con teclado (ArrowDown) y cerrar con Escape devolviendo foco
    await c.page.keyboard.press('ArrowDown');
    await c.page.waitForSelector('.combo-panel');
    await c.page.keyboard.press('Escape');
    const postEsc = await c.page.evaluate(() => ({
      cerrado: !document.querySelector('.combo-panel'),
      focoId: document.activeElement?.id
    }));
    log('Abrir con teclado (↓) y Escape cierra el panel y devuelve el foco al botón',
      postEsc.cerrado && postEsc.focoId === 'invSub-bodega-combo', JSON.stringify(postEsc));

    // page.selectOption sobre el select oculto actualiza el texto del botón
    await c.page.selectOption('#invSub-bodega', 'Riohacha');
    await hasta(c.page, () => /Riohacha/.test(document.getElementById('invSub-bodega-combo')?.textContent || ''));
    log('page.selectOption sobre el select oculto actualiza el botón visible y la lista',
      await c.page.evaluate(() => document.getElementById('invSub-bodega').value === 'Riohacha' && /Riohacha/.test(document.getElementById('invSub-bodega-combo').textContent)));

    // Ayudante escoger() por etiqueta
    await escoger(c.page, 'Bodega', 'Todas las bodegas', '#invContenido');
    await hasta(c.page, () => document.getElementById('invSub-bodega')?.value === 'todas');
    log('Ayudante escoger() selecciona por etiqueta y texto',
      await c.page.evaluate(() => document.getElementById('invSub-bodega').value === 'todas'));

    // Sincronía: cambiar .value desde JS y reemplazar opciones (innerHTML)
    const sincro = await c.page.evaluate(() => {
      const s = document.createElement('select');
      s.id = 'testSincro';
      s.innerHTML = '<option value="a">Alfa</option><option value="b">Beta</option>';
      document.body.appendChild(s);
      return new Promise(res => setTimeout(() => {
        s.value = 'b';
        const t1 = document.getElementById('testSincro-combo')?.textContent.trim();
        s.innerHTML = '<option value="x">Equis</option><option value="y" selected>Ye</option>';
        setTimeout(() => {
          const t2 = document.getElementById('testSincro-combo')?.textContent.trim();
          s.closest('.combo')?.remove();
          res({ t1, t2 });
        }, 40);
      }, 40));
    });
    log('Cambiar .value y reemplazar opciones (innerHTML) actualiza el botón visible',
      sincro.t1 === 'Beta' && sincro.t2 === 'Ye', JSON.stringify(sincro));

    // Modo varios (select[multiple]): «2 de 3», Todas/Ninguna, UI.foto (H2)
    const multiRes = await c.page.evaluate(async () => {
      const box = document.createElement('div');
      box.id = 'testMultiBox';
      box.innerHTML = '<label for="testMulti">Grupos</label><select id="testMulti" multiple><option value="a" selected>Uno</option><option value="b" selected>Dos</option><option value="c">Tres</option></select>';
      document.body.appendChild(box);
      await new Promise(r => setTimeout(r, 40));
      const btn = document.getElementById('testMulti-combo');
      const txtIni = btn.textContent.trim();
      const foto1 = window.UI.foto(box);
      btn.click();
      await new Promise(r => setTimeout(r, 30));
      // Escribir en el buscador NO debe cambiar UI.foto (H2)
      const busc = document.querySelector('.combo-panel input.combo-busc');
      busc.value = 'dos';
      busc.dispatchEvent(new Event('input', { bubbles: true }));
      const fotoConBusc = window.UI.foto(box);
      // Limpiar búsqueda y desmarcar «Dos» -> queda 1 de 3
      busc.value = '';
      busc.dispatchEvent(new Event('input', { bubbles: true }));
      const ops = [...document.querySelectorAll('.combo-panel [role="option"]')];
      ops[1].click();
      const sigueAbierto = !!document.querySelector('.combo-panel');
      const txt1 = btn.textContent.trim();
      const fotoDesp = window.UI.foto(box);
      // Botón «Todas» y «Ninguna»
      const pieBtns = [...document.querySelectorAll('.combo-panel .combo-pie button')].map(x => x.textContent.trim());
      document.querySelector('.combo-panel .combo-pie button').click();
      const txtTodas = btn.textContent.trim();
      window.Combo.cerrar();
      box.remove();
      return { txtIni, txt1, txtTodas, sigueAbierto, pieBtns, fotoIgualConBusc: foto1 === fotoConBusc, fotoCambioAlMarcar: foto1 !== fotoDesp };
    });
    log('Modo varios: muestra «2 de 3» / «1 de 3» / «Todas», no cierra al marcar, y UI.foto ignora buscador (H2)',
      multiRes.txtIni === '2 de 3' && multiRes.txt1 === '1 de 3' && multiRes.txtTodas === 'Todas' && multiRes.sigueAbierto && multiRes.pieBtns.join(',') === 'Todas,Ninguna' && multiRes.fotoIgualConBusc && multiRes.fotoCambioAlMarcar,
      JSON.stringify(multiRes));

    // Hoja abierta: Escape cierra SOLO el panel del combo, NO la hoja de atrás + H1 en Informe general (Áreas con mínimo 1)
    await c.page.click('#navLateral [data-mod="inicio"]');
    await hasta(c.page, () => !document.getElementById('vInicio').hidden && !!document.querySelector('#inicioInforme button'));
    await c.page.click('#inicioInforme button');
    await hasta(c.page, () => !document.getElementById('shInforme').hidden && !!document.getElementById('infAreasSel-combo'));

    // Abrir desplegable de Áreas dentro de #shInforme
    await c.page.click('#infAreasSel-combo');
    await c.page.waitForSelector('.combo-panel');
    const enHoja = await c.page.evaluate(() => {
      const p = document.querySelector('.combo-panel');
      const sh = document.getElementById('shInforme');
      const r = p.getBoundingClientRect();
      const pie = [...p.querySelectorAll('.combo-pie button')].map(x => x.textContent.trim());
      return {
        hijoDeHoja: p.parentElement === sh,
        dentroPantalla: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
        soloTodas: pie.join(',') === 'Todas'
      };
    });
    log('Panel dentro de hoja: montado en .backdrop (H3), no se corta y Q2 muestra solo «Todas» cuando min=1',
      enHoja.hijoDeHoja && enHoja.dentroPantalla && enHoja.soloTodas, JSON.stringify(enHoja));

    // Desmarcar una opción en Áreas: el panel NO se cierra ni reconstruye la hoja (H1)
    await c.page.click('.combo-panel [role="option"]:first-child');
    const trasMarcar = await c.page.evaluate(() => ({
      panelAbierto: !!document.querySelector('.combo-panel'),
      btnTxt: document.getElementById('infAreasSel-combo')?.textContent.trim()
    }));
    log('Informe general Áreas (H1): desmarcar mantiene el panel abierto y actualiza a «4 de 5»',
      trasMarcar.panelAbierto && trasMarcar.btnTxt === '4 de 5', JSON.stringify(trasMarcar));

    // Escape cierra SOLO el panel del combo y la hoja #shInforme sigue abierta
    await c.page.keyboard.press('Escape');
    const trasEscHoja = await c.page.evaluate(() => ({
      panelCerrado: !document.querySelector('.combo-panel'),
      hojaAbierta: !document.getElementById('shInforme').hidden,
      focoId: document.activeElement?.id
    }));
    log('Escape cierra SOLO el panel del combo, deja abierta #shInforme y devuelve foco al botón',
      trasEscHoja.panelCerrado && trasEscHoja.hojaAbierta && trasEscHoja.focoId === 'infAreasSel-combo',
      JSON.stringify(trasEscHoja));

    // Ver informe -> comprobar barras de dato (inf-bar-dato) y de estado (inf-bar-verde/naranja/rojo/azul)
    await c.page.click('#infCuerpo [data-inf="ver"]');
    await hasta(c.page, () => document.querySelectorAll('#infCuerpo .inf-svg-bar').length > 0);
    const barrasInf = await c.page.evaluate(() => ({
      dato: document.querySelectorAll('#infCuerpo .inf-svg-bar.inf-bar-dato').length,
      estado: document.querySelectorAll('#infCuerpo .inf-svg-bar.inf-bar-verde, #infCuerpo .inf-svg-bar.inf-bar-naranja, #infCuerpo .inf-svg-bar.inf-bar-rojo, #infCuerpo .inf-svg-bar.inf-bar-azul').length
    }));
    log('Informe general separa barras de dato (.inf-bar-dato) y barras de estado',
      barrasInf.dato > 0 && barrasInf.estado > 0, JSON.stringify(barrasInf));

    await c.page.click('#infCerrar');
    await hasta(c.page, () => document.getElementById('shInforme').hidden);

    // Modo libre (R5, input[list]): «Usar "texto"» en proveedor de compra (con Bodega/Compras) o equipo
    await c.page.click('#btnPersona');
    await c.page.waitForSelector('#shPersona:not([hidden])');
    await c.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
    await c.page.click('#personaLista [data-rol="compras"]');
    await hasta(c.page, () => document.getElementById('avatarTop').classList.contains('av-compras') && document.getElementById('shPersona').hidden);
    const grpInv = c.page.locator('#navLateral details[data-mod="inventario"]').first();
    if (!(await grpInv.evaluate(d => d.open))) await grpInv.locator('summary').click();
    await c.page.click('#navLateral [data-mod="inventario"][data-sec="compras"]');
    await hasta(c.page, () => !!document.querySelector('#invContenido [data-accion="sinaut"]'));
    await c.page.click('#invContenido [data-accion="sinaut"]');
    await hasta(c.page, () => !document.getElementById('shAccion').hidden && !!document.getElementById('acProv'));

    const libreSinAttr = await c.page.evaluate(() => !document.getElementById('acProv').hasAttribute('list') && document.getElementById('acProv').getAttribute('role') === 'combobox');
    await c.page.fill('#acProv', 'Ferretería Nueva XYZ');
    await c.page.waitForSelector('.combo-panel [role="option"]');
    const primeraLibre = await c.page.evaluate(() => document.querySelector('.combo-panel [role="option"]')?.textContent.trim() || '');
    await c.page.click('.combo-panel [role="option"]:first-child');
    const valLibre = await c.page.evaluate(() => ({ val: document.getElementById('acProv').value, cerrado: !document.querySelector('.combo-panel') }));
    log('Modo libre (R5, input[list]): quita list nativo, muestra «Usar "texto"» y aplica el valor',
      libreSinAttr && primeraLibre === 'Usar "Ferretería Nueva XYZ"' && valLibre.val === 'Ferretería Nueva XYZ' && valLibre.cerrado,
      JSON.stringify({ libreSinAttr, primeraLibre, valLibre }));

    // P1: marcarInvalido sobre select mejorado marca el botón -combo y le lleva el foco
    const p1Res = await c.page.evaluate(() => {
      const sel = document.getElementById('acCat');
      if (!sel) return { ok: false };
      window.UI.marcarInvalido(sel, 'acErr');
      sel.focus();
      const btn = document.getElementById('acCat-combo');
      return {
        ok: true,
        invEnBtn: btn?.getAttribute('aria-invalid') === 'true',
        focoEnBtn: document.activeElement === btn
      };
    });
    log('P1: marcarInvalido y .focus() sobre select mejorado apuntan al botón visible (-combo)',
      p1Res.ok && p1Res.invEnBtn && p1Res.focoEnBtn, JSON.stringify(p1Res));

    await c.page.click('#acCerrar');
    await esp(150);
    if (!await c.page.evaluate(() => document.getElementById('shConfirmar').hidden)) await c.page.click('#cfSi');

    log('Escritorio: 0 errores de consola o página', c.errores.length === 0, c.errores.join(' | '));
    await c.ctx.close();
  }

  console.log('2. Teléfono 360×640 y teclado simulado (360×340): sin scroll horizontal y panel dentro del viewport (H3)');
  {
    const m = await abrirCtx({ ancho: 360, alto: 640 });
    await m.page.goto(URL);
    await entrar(m.page, 'jefe');

    const sinScrollIni = await m.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    log('360 px Inicio: sin scroll horizontal', sinScrollIni);

    // Abrir hoja de Informe y desplegar Período a 360×640 y luego reducir alto a 340 (teclado)
    await m.page.click('#inicioInforme button');
    await hasta(m.page, () => !document.getElementById('shInforme').hidden && !!document.getElementById('infPerSel-combo'));
    await esp(320); // esperar animación de entrada de la hoja
    await m.page.click('#infPerSel-combo');
    await m.page.waitForSelector('.combo-panel');
    const cajaNormal = await m.page.evaluate(() => {
      const r = document.querySelector('.combo-panel').getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: window.innerWidth, h: window.innerHeight, scrollX: document.documentElement.scrollWidth };
    });
    log('360×640 con hoja abierta: panel queda dentro de la pantalla y sin scroll horizontal',
      cajaNormal.left >= 0 && cajaNormal.top >= 0 && cajaNormal.right <= cajaNormal.w + 1 && cajaNormal.bottom <= cajaNormal.h + 1 && cajaNormal.scrollX <= cajaNormal.w,
      JSON.stringify(cajaNormal));

    // Simular aparición del teclado reduciendo alto del viewport (H3)
    await m.page.setViewportSize({ width: 360, height: 340 });
    await esp(120);
    const cajaTeclado = await m.page.evaluate(() => {
      const p = document.querySelector('.combo-panel');
      if (!p) return { cerrado: true };
      const r = p.getBoundingClientRect();
      return { cerrado: false, left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: window.innerWidth, h: window.innerHeight };
    });
    log('360×340 (teclado simulado, H3): el panel se recoloca dentro del viewport reducido (o se cierra si el botón quedó oculto)',
      cajaTeclado.cerrado || (cajaTeclado.left >= 0 && cajaTeclado.top >= 0 && cajaTeclado.right <= cajaTeclado.w + 1 && cajaTeclado.bottom <= cajaTeclado.h + 1),
      JSON.stringify(cajaTeclado));

    await m.page.setViewportSize({ width: 360, height: 640 });
    // axe mide el contraste: si la lista todavía está apareciendo (animación de opacidad), el texto sale casi transparente.
    await m.page.waitForFunction(() => document.getAnimations().every(x => x.playState !== 'running'), null, { timeout: 3000 }).catch(() => {});
    await correrAxe(m.page, 'hoja a 360 px');
    log('Teléfono 360 px: 0 errores de consola o página', m.errores.length === 0, m.errores.join(' | '));
    await m.ctx.close();
  }

  console.log('3. Marca del logo arriba/izquierda (P2) y modo oscuro legible');
  {
    const d = await abrirCtx({ ancho: 1280, alto: 820, oscuro: true });
    await d.page.goto(URL);
    await entrar(d.page, 'jefe');
    const colores = await d.page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      const topBg = getComputedStyle(document.querySelector('header.top')).backgroundColor;
      const navBg = getComputedStyle(document.getElementById('navLateral')).backgroundColor;
      const bodyBg = getComputedStyle(document.body).backgroundColor;
      const hero = cs.getPropertyValue('--hero').trim();
      const marca = cs.getPropertyValue('--marca').trim();
      const metaDark = document.querySelector('meta[name="theme-color"][media*="dark"]')?.getAttribute('content');
      const metaLight = document.querySelector('meta[name="theme-color"][media*="light"]')?.getAttribute('content');
      return { topBg, navBg, bodyBg, hero, marca, metaDark, metaLight };
    });
    log('Oscuro: .top y #navLateral usan --marca (#12405F), distintos del fondo, y --hero sigue intacto (P2)',
      colores.marca.toLowerCase() === '#12405f' && colores.hero.toLowerCase() === '#0a2c3c' && colores.topBg === colores.navBg && colores.topBg !== colores.bodyBg && colores.metaDark === '#12405F' && colores.metaLight === '#0B5A8A',
      JSON.stringify(colores));
    await correrAxe(d.page, 'Inicio modo oscuro');
    // Axe con el panel desplegable abierto en modo oscuro
    await d.page.click('#navLateral details[data-mod="inventario"] summary');
    await d.page.click('#navLateral [data-mod="inventario"][data-sec="existencias"]');
    await hasta(d.page, () => !!document.querySelector('#invSub-bodega-combo'));
    await d.page.click('#invSub-bodega-combo');
    await d.page.waitForSelector('.combo-panel [role="option"]');
    await esp(180);
    await correrAxe(d.page, 'panel desplegable abierto (oscuro)');
    await d.page.keyboard.press('Escape');
    log('Modo oscuro: 0 errores de consola o página', d.errores.length === 0, d.errores.join(' | '));
    await d.ctx.close();
  }

  console.log('4. Capturas de la Fase K (capturas/150-… a 160-…)');
  {
    // 150 y 151: Inicio claro y oscuro a 412 px
    for (const [oscuro, arch] of [[false, '150-inicio-claro-412.png'], [true, '151-inicio-oscuro-412.png']]) {
      const x = await abrirCtx({ ancho: 412, alto: 860, oscuro });
      await x.page.goto(URL);
      await entrar(x.page, 'jefe');
      await x.page.evaluate(() => window.scrollTo(0, 0));
      await esp(900);
      await x.page.screenshot({ path: path.join(CAPTURAS, arch) });
      log(`Captura ${arch}`, fs.existsSync(path.join(CAPTURAS, arch)));
      await x.ctx.close();
    }

    // 152, 154, 156, 157, 158, 159: Escritorio claro 1366×820
    {
      const x = await abrirCtx({ ancho: 1366, alto: 820, oscuro: false });
      await x.page.goto(URL);
      await entrar(x.page, 'jefe');
      await x.page.evaluate(() => window.scrollTo(0, 0));
      await esp(900);
      await x.page.screenshot({ path: path.join(CAPTURAS, '152-inicio-claro-1366.png') });
      log('Captura 152-inicio-claro-1366.png', fs.existsSync(path.join(CAPTURAS, '152-inicio-claro-1366.png')));

      // 154: Inventario panorama claro + 159: menú lateral con sección activa (Inventario > Panorama)
      await x.page.click('#navLateral details[data-mod="inventario"] summary');
      await x.page.click('#navLateral [data-mod="inventario"][data-sec="panorama"]');
      await hasta(x.page, () => /Lo urgente/.test(document.getElementById('invContenido')?.textContent || ''));
      await esp(300);
      await x.page.screenshot({ path: path.join(CAPTURAS, '154-inventario-panorama-claro.png') });
      await x.page.screenshot({ path: path.join(CAPTURAS, '159-menu-lateral-claro-1366.png'), clip: { x: 0, y: 0, width: 320, height: 820 } });
      log('Capturas 154 y 159 (Panorama y menú lateral claro)', fs.existsSync(path.join(CAPTURAS, '154-inventario-panorama-claro.png')) && fs.existsSync(path.join(CAPTURAS, '159-menu-lateral-claro-1366.png')));

      // 156: Consultar con desplegable de Período abierto
      await x.page.click('#navLateral [data-mod="inventario"][data-sec="consultar"]');
      await hasta(x.page, () => !!document.querySelector('#invContenido #cons-inventario-per-combo'));
      await x.page.click('#cons-inventario-per-combo');
      await x.page.waitForSelector('.combo-panel [role="option"]');
      await esp(200);
      await x.page.screenshot({ path: path.join(CAPTURAS, '156-consultar-periodo-abierto.png') });
      log('Captura 156-consultar-periodo-abierto.png', fs.existsSync(path.join(CAPTURAS, '156-consultar-periodo-abierto.png')));
      await x.page.keyboard.press('Escape');

      // 158: Informe con barras de dato y de estado
      await x.page.click('#navLateral [data-mod="inicio"]');
      await hasta(x.page, () => !document.getElementById('vInicio').hidden && !!document.querySelector('#inicioInforme button'));
      await x.page.click('#inicioInforme button');
      await hasta(x.page, () => !document.getElementById('shInforme').hidden && !!document.querySelector('#infCuerpo [data-inf="ver"]'));
      await x.page.click('#infCuerpo [data-inf="ver"]');
      await hasta(x.page, () => document.querySelectorAll('#infCuerpo .inf-svg-bar.inf-bar-dato').length > 0);
      await x.page.evaluate(() => {
        const g = document.querySelector('#infCuerpo .inf-graf');
        if (g) g.scrollIntoView({ block: 'center' });
      });
      await esp(250);
      await x.page.screenshot({ path: path.join(CAPTURAS, '158-informe-barras-dato-estado.png') });
      log('Captura 158-informe-barras-dato-estado.png', fs.existsSync(path.join(CAPTURAS, '158-informe-barras-dato-estado.png')));
      await x.page.click('#infCerrar');
      await hasta(x.page, () => document.getElementById('shInforme').hidden);

      // 157: Formulario con desplegable abierto y texto escrito en el buscador
      await x.page.click('#btnPersona');
      await x.page.waitForSelector('#shPersona:not([hidden])');
      await x.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(dd => { dd.open = true; }));
      await x.page.click('#personaLista [data-rol="compras"]');
      await hasta(x.page, () => document.getElementById('avatarTop').classList.contains('av-compras') && document.getElementById('shPersona').hidden);
      const grp = x.page.locator('#navLateral details[data-mod="inventario"]').first();
      if (!(await grp.evaluate(dd => dd.open))) await grp.locator('summary').click();
      await x.page.click('#navLateral [data-mod="inventario"][data-sec="compras"]');
      await hasta(x.page, () => !!document.querySelector('#invContenido [data-accion="sinaut"]'));
      await x.page.click('#invContenido [data-accion="sinaut"]');
      await hasta(x.page, () => !document.getElementById('shAccion').hidden && !!document.getElementById('acCat-combo'));
      await x.page.click('#acCat-combo');
      await x.page.waitForSelector('.combo-panel input.combo-busc');
      await x.page.fill('.combo-panel input.combo-busc', 'ele');
      await esp(200);
      await x.page.screenshot({ path: path.join(CAPTURAS, '157-formulario-combo-buscando.png') });
      log('Captura 157-formulario-combo-buscando.png', fs.existsSync(path.join(CAPTURAS, '157-formulario-combo-buscando.png')));
      await x.ctx.close();
    }

    // 153, 155, 160: Escritorio oscuro 1366×820 (Inicio, Panorama y menú lateral)
    {
      const x = await abrirCtx({ ancho: 1366, alto: 820, oscuro: true });
      await x.page.goto(URL);
      await entrar(x.page, 'jefe');
      await x.page.evaluate(() => window.scrollTo(0, 0));
      await esp(900);
      await x.page.screenshot({ path: path.join(CAPTURAS, '153-inicio-oscuro-1366.png') });
      await x.page.click('#navLateral details[data-mod="inventario"] summary');
      await x.page.click('#navLateral [data-mod="inventario"][data-sec="panorama"]');
      await hasta(x.page, () => /Lo urgente/.test(document.getElementById('invContenido')?.textContent || ''));
      await esp(300);
      await x.page.screenshot({ path: path.join(CAPTURAS, '155-inventario-panorama-oscuro.png') });
      await x.page.screenshot({ path: path.join(CAPTURAS, '160-menu-lateral-oscuro-1366.png'), clip: { x: 0, y: 0, width: 320, height: 820 } });
      log('Capturas 153, 155 y 160 (Inicio, Panorama y menú lateral oscuro)',
        fs.existsSync(path.join(CAPTURAS, '153-inicio-oscuro-1366.png'))
        && fs.existsSync(path.join(CAPTURAS, '155-inventario-panorama-oscuro.png'))
        && fs.existsSync(path.join(CAPTURAS, '160-menu-lateral-oscuro-1366.png')));
      await x.ctx.close();
    }
  }
} finally {
  await b.close();
  srv.close();
}

console.log(`\nResultado combo.mjs: ${ok} bien, ${mal} fallaron.`);
process.exit(mal ? 1 : 0);
