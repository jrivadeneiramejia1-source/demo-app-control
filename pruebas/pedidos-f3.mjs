// F3 · Pedidos, kits y compras largas. Chrome local y Firebase falso.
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
  await page.locator(`#personaLista [data-rol="${rol}"]`).first().click();
  return hasta(page, r => document.getElementById('avatarTop').classList.contains('av-' + r) && document.getElementById('shPersona').hidden, rol);
}


const t = await telefono({ ancho: 360, alto: 860, oscuro: true }), p = t.page;
p.setDefaultTimeout(12000);
const foto = async nombre => {
  await p.waitForSelector('#toast', { state: 'hidden' });
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('acForm').scrollWidth <= innerWidth);
  log('Sin desborde · ' + nombre, ancho, !ancho && await p.evaluate(() => { const f = document.getElementById('acForm'); return [f.clientWidth, f.scrollWidth, ...Array.from(f.querySelectorAll('*')).filter(n => n.getBoundingClientRect().right > innerWidth + 1).slice(0, 10).map(n => n.id || n.className)]; }));
  await p.screenshot({ path: path.join(CAPTURAS, nombre + '.png') });
};
const ir = async (rol, seccion) => {
  if (!await cambiar(p, rol)) throw Error('No se pudo entrar como ' + rol);
  await p.goto(URL + '#/inventario/' + seccion);
  await p.waitForSelector('#invContenido .card');
};
const enviar = async () => {
  await p.click('#acPrimario');
  await p.waitForSelector('#shAccion', { state: 'hidden' });
};
const datos = () => p.evaluate(() => JSON.parse(localStorage.getItem('__fb_datos')));
const pedido = async () => Object.entries((await datos()).solicitudes).find(([, s]) => s.paraQue === 'Brigada F3');
const nombres = Array.from({ length: 100 }, (_, i) => 'Material de prueba ' + (1000 + i));
const pegar = async texto => {
  await p.locator('.f3-panel summary').filter({ hasText: 'Pegar una lista' }).click();
  await p.fill('#f3Texto', texto);
  await p.click('#f3Leer');
  await p.waitForSelector('.f3-previa');
  await p.click('#f3UsarLista');
};
try {
  await p.goto(URL);
  log('Entra como Jefe y carga kits', await entrar(p, 'jefe') && await hasta(p, () => window.App.S.datos.kits.length === 2));
  await p.evaluate(async ns => {
    await window.nube.lote(ns.flatMap((nombre, i) => {
      const codigo = '', bodega = 'Riohacha', unidad = 'unidades', categoria = 'Otro', id = 'f3-art-' + i;
      const cantidad = i === 0 ? 0 : i === 1 ? 1 : 20;
      const datos = { nombre, codigo, bodega, unidad, categoria };
      return [['set', 'articulos', id, { ...datos, cantidad, costo: 1000, minimo: 1, maximo: 20 }],
        ['set', 'disponibilidad', id, { ...datos, hay: cantidad > 0 }],
        ['set', 'existenciasProyecto', id, { ...datos, cantidad, hay: cantidad > 0 }]];
    }));
  }, nombres);
  await ir('coordproyecto', 'solicitudes');
  await p.click('#btnPedirMaterial');
  await p.selectOption('#acProy', 'PCN-01');
  await p.selectOption('#acBod', 'Riohacha');
  await p.fill('#acPara', 'Brigada F3');
  await p.locator('.f3-panel summary').filter({ hasText: 'Usar un kit' }).click();
  await p.fill('#f3Personas', '5');
  await p.click('#f3UsarKit');
  await pegar(nombres.slice(0, 62).map(n => '2\t' + n).join('\n') + '\n1 lapicero');
  log('70 líneas con kit para 5 y lista pegada que suma un lapicero', await p.evaluate(() => {
    const filas = [...document.querySelectorAll('#f3Lineas .f3-fila')];
    return filas.length === 70 && filas.find(f => f.querySelector('select').value === 'ar-kit-lapicero').querySelector('input').value === '11';
  }));
  await p.locator('#f3Lineas .f3-pasos input').first().press('Enter');
  log('Enter enfoca la siguiente cantidad', await p.locator('#f3Lineas .f3-pasos input').nth(1).evaluate(n => n === document.activeElement));
  await foto('210-pedido-70-oscuro');
  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  log('Pedido 70 sin desborde a 360 px en claro', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('acForm').scrollWidth <= innerWidth));
  await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await p.setViewportSize({ width: 412, height: 860 });
  const metricasPedido = await p.evaluate(() => {
    const filas = [...document.querySelectorAll('#f3Lineas .f3-fila')];
    const suma = filas.reduce((s, f) => s + f.getBoundingClientRect().height, 0);
    const medio = suma / filas.length;
    const summaries = [...document.querySelectorAll('#acCampos summary')];
    const sinTriangulo = summaries.length > 0 && summaries.every(s => {
      const cs = getComputedStyle(s), bef = getComputedStyle(s, '::before');
      return cs.listStyleType === 'none' && cs.display !== 'list-item' && bef.backgroundImage !== 'none';
    });
    const botones = filas.slice(0, 5).flatMap(f => [...f.querySelectorAll('[data-paso], [data-quitar-f3]')]);
    const tactoOk = botones.length === 15 && botones.every(b => {
      const r = b.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44;
    });
    const barra = document.getElementById('f3CuentaBarra');
    const fin = document.getElementById('f3AgregarFin');
    const hoja = document.getElementById('acForm');
    hoja.scrollTop = 900;
    const barraTop = barra.getBoundingClientRect().top, hojaTop = hoja.getBoundingClientRect().top;
    return {
      medio, sinTriangulo, tactoOk,
      finVisible: !!fin && !fin.hidden,
      stickyOk: getComputedStyle(barra).position === 'sticky' && Math.abs(barraTop - hojaTop) <= 4
    };
  });
  log('Alto medio por línea <= 110 px a 412 px en pedido de 70', metricasPedido.medio <= 110, metricasPedido.medio.toFixed(1) + ' px');
  log('Sin triángulos del navegador en summary de pedido', metricasPedido.sinTriangulo);
  log('Botones − / + / quitar >= 44 px', metricasPedido.tactoOk);
  log('Contador fijo sticky y «Agregar artículo» repetido al final (> 8 líneas)', metricasPedido.stickyOk && metricasPedido.finVisible, JSON.stringify(metricasPedido));
  await foto('215-pedido-compacto');
  await p.setViewportSize({ width: 360, height: 860 });
  await p.reload();
  await p.click('#btnPedirMaterial');
  log('Recuerda el proyecto con borrador al volver', await p.inputValue('#acProy') === 'PCN-01');
  log('Ofrece seguir con el borrador de este proyecto', /70 artículos/.test(await p.textContent('#f3Seguir')));
  await p.click('#f3Seguir');
  log('Restaura motivo, líneas y cantidades al recargar', await p.inputValue('#acPara') === 'Brigada F3' && await p.locator('#f3Lineas .f3-fila').count() === 70);
  await enviar();
  const [id, enviado] = await pedido();
  log('Envía 70 líneas una vez con entregas aparte y limpia el borrador', enviado.lineas.length === 70
    && Array.isArray(enviado.entregas) && enviado.entregas.length === 70 && !('entregado' in enviado.lineas[0])
    && enviado.clienteId === id
    && await p.evaluate(() => Object.keys(localStorage).filter(k => k.includes('inv.borrador') && k.includes('PCN-01')).length === 0));
  await ir('asistente', 'solicitudes');
  await p.locator('.card', { hasText: 'Brigada F3' }).locator('[data-accion="entregar"]').click();
  await p.locator('.f3-entrega', { hasText: nombres[0] }).locator('input[type=checkbox]').check();
  await p.locator('.f3-entrega', { hasText: nombres[0] }).locator('input[type=text]:visible').fill('Agotado');
  await foto('211-entrega-lineas');
  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  const entrega360 = await p.evaluate(() => {
    const g = document.querySelector('.f3-entrega .f3-ent-grid');
    const cant = g.querySelector('input').getBoundingClientRect(), bod = g.querySelector('.combo-btn').getBoundingClientRect();
    const sw = document.querySelector('.f3-entrega .switch-fila').getBoundingClientRect();
    return {
      sinDesborde: document.documentElement.scrollWidth <= innerWidth && document.getElementById('acForm').scrollWidth <= innerWidth,
      apilados: bod.top >= cant.bottom - 1,
      switchOk: sw.height >= 44
    };
  });
  log('Entrega a 360 px en claro sin desborde, campos apilados e interruptor >= 44 px', entrega360.sinDesborde && entrega360.apilados && entrega360.switchOk, JSON.stringify(entrega360));
  await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await p.setViewportSize({ width: 412, height: 860 });
  const entrega412 = await p.evaluate(() => {
    const g = document.querySelector('.f3-entrega .f3-ent-grid');
    const cant = g.querySelector('input').getBoundingClientRect(), bod = g.querySelector('.combo-btn').getBoundingClientRect();
    return { ladoALado: Math.abs(cant.top - bod.top) < 8 && bod.left > cant.right - 2 };
  });
  log('Entrega a 412 px pone cantidad y bodega lado a lado', entrega412.ladoALado, JSON.stringify(entrega412));
  await foto('216-entrega-compacta');
  await p.setViewportSize({ width: 360, height: 860 });
  await p.evaluate(id => {
    const guardar = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === '__fb_datos' && JSON.parse(v).solicitudes?.[id]?.avance === 2) {
        Storage.prototype.setItem = guardar;
        throw Error('Corte de prueba');
      }
      return guardar.call(this, k, v);
    };
  }, id);
  await p.click('#acPrimario');
  await p.waitForSelector('#acErr:not([hidden])');
  log('Si un lote falla se guardan las primeras tres salidas', Object.values((await datos()).movimientos).filter(m => m.solicitudId === id).length === 3);
  await p.click('#acCerrar');
  const salir = p.locator('#shConfirmar:not([hidden]) #cfSi');
  if (await salir.count()) await salir.click();
  await p.waitForSelector('#shAccion', { state: 'hidden' });
  await p.selectOption('#invSub-solicitudes', 'parcial');
  await p.locator('.card', { hasText: 'Brigada F3' }).locator('[data-accion="entregar"]').click();
  await p.locator('.f3-entrega', { hasText: nombres[0] }).locator('input[type=checkbox]').check();
  await p.locator('.f3-entrega', { hasText: nombres[0] }).locator('input[type=text]:visible').fill('Agotado');
  await enviar();
  const parcial = (await pedido())[1], movs = Object.entries((await datos()).movimientos).filter(([, m]) => m.solicitudId === id);
  log('Reanuda sin duplicar, deja 69 movimientos y el pedido parcial', parcial.estado === 'parcial'
    && Array.isArray(parcial.entregas) && parcial.entregas.filter(e => e.estado === 'entregada').length === 68
    && movs.length === 69 && new Set(movs.map(([, m]) => m.lineaSolicitud)).size === 69 && movs.every(([k]) => k.startsWith('mo-sol-' + id)));
  await p.locator('.card', { hasText: 'Brigada F3' }).locator('[data-accion="comprarfalta"]').click();
  await enviar();
  const ligadas = Object.values((await datos()).compras).filter(c => c.solicitudId === id);
  log('Compra única para las dos líneas que faltan, en el mismo proyecto', ligadas.length === 1 && ligadas[0].lineas.length === 2 && ligadas[0].proyectoId === 'PCN-01');
  await p.click('#btnPedirCompra');
  await pegar(nombres.slice(2, 62).map(n => '1\t' + n).join('\n'));
  await p.fill('#acPara', 'Compra larga F3');
  await foto('212-compra-60-oscuro');
  const compraOk = await p.evaluate(() => {
    const summaries = [...document.querySelectorAll('#acCampos summary')];
    const sinTriangulo = summaries.length > 0 && summaries.every(s => getComputedStyle(s).listStyleType === 'none' && getComputedStyle(s).display !== 'list-item');
    const botones = [...document.querySelectorAll('.f3-compra-lista [data-paso], .f3-compra-lista .f3-quitar')].slice(0, 9);
    const tacto = botones.length === 9 && botones.every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; });
    return { sinTriangulo, tacto, finVisible: !document.getElementById('f3AgregarFin').hidden };
  });
  log('Compra larga sin triángulos, botones >= 44 px y «Agregar artículo» al final', compraOk.sinTriangulo && compraOk.tacto && compraOk.finVisible, JSON.stringify(compraOk));
  await enviar();
  const compraId = Object.entries((await datos()).compras).find(([, c]) => c.paraQue.startsWith('Compra larga F3'))[0];
  await ir('coordcompras', 'hacer');
  const autorizar = () => p.locator('.card').filter({ hasText: nombres[2] + ' y 59 más' }).locator('[data-accion="autorizar"]').first().click();
  await p.evaluate(async id => window.nube.lote([['mezclar', 'compras', id, { valorAprox: 60001 }]]), compraId);
  await autorizar();
  const avisoTotal = p.locator('#acCampos [role="alert"]');
  const totales = await p.locator('#acCampos tfoot').innerText();
  log('Muestra el total declarado y la suma de las líneas', /Total declarado/.test(totales) && /Suma de las líneas/.test(totales));
  log('Marca en rojo el total incorrecto y bloquea la autorización',
    await avisoTotal.isVisible() && /El total no coincide con la suma de las líneas/.test(await avisoTotal.innerText()) &&
    await p.locator('#acPrimario').isDisabled());
  log('La compra sigue pedida con total incorrecto', (await datos()).compras[compraId].estado === 'pedido');
  await p.click('#acCerrar');
  await p.evaluate(async id => window.nube.lote([['mezclar', 'compras', id, { valorAprox: 60000 }]]), compraId);
  await autorizar();
  await enviar();
  log('Autoriza 60 líneas', (await datos()).compras[compraId].estado === 'autorizado');
  await ir('compras', 'hacer');
  await p.locator('.card').filter({ hasText: nombres[2] + ' y 59 más' }).locator('[data-accion="comprar"]').first().click();
  await p.fill('#acProv', 'Ferretería El Faro');
  await enviar();
  log('Registra la compra con proveedor', (await datos()).compras[compraId].estado === 'comprado');
  await ir('asistente', 'compras');
  await p.locator('[data-accion="vercompra"][data-id="' + compraId + '"]').click();
  await p.locator('#acCampos [data-accion="recibir"]').click();
  await foto('213-recibir-60');
  await enviar();
  const final = await datos();
  log('Recibe los 60 artículos y deja 60 entradas', final.compras[compraId].estado === 'recibido'
    && final.compras[compraId].recepcion.length === 60 && Object.values(final.movimientos).filter(m => m.compraId === compraId).length === 60);
  await p.selectOption('#invComEstSel', 'recibidas');
  await p.locator('[data-accion="vercompra"][data-id="' + compraId + '"]').click();
  log('El cuadro muestra 60 líneas con unidad en singular',
    await p.locator('.cuadro-compra tbody tr').count() === 60 && /1 unidad\b/.test(await p.locator('.cuadro-compra tbody tr').first().textContent()));
  await p.evaluate(() => { window.print = () => {}; });
  await p.click('#acCampos [data-accion="imprimirorden"]');
  log('La orden lleva 60 filas e imprime la unidad en singular',
    await p.locator('#ordenDoc tbody tr').count() === 60 && await p.locator('#ordenDoc tbody tr').first().locator('td').nth(2).textContent() === 'unidad');
  await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await p.click('#acCerrar');
  log('El informe y su Excel incluyen la última línea de la compra', await p.evaluate(([id, nombre]) => {
    const r = window.Inventario.informe({ periodo: window.Informes.periodo('mes'), sede: 'Todas', incluir: ['compras'] });
    const hoja = r.hojasExcel.find(h => h.nombre === 'Líneas de compras');
    return r.anexo.filas.some(f => f.some(v => String(v).includes(nombre))) && hoja.filas.filter(f => f.includes(id)).length === 60;
  }, [compraId, nombres[61]]));
  await p.goto(URL + '#/inventario/consultar');
  await p.waitForSelector('[data-cons-sel="tipo"]', { state: 'attached' });
  await p.evaluate(nombre => {
    const set = (sel, valor, evento) => {
      const el = document.querySelector(sel);
      el.value = valor;
      el.dispatchEvent(new Event(evento, { bubbles: true }));
    };
    set('[data-cons-sel="tipo"]', 'compras', 'change');
    set('[data-cons-combo="bodega"]', '', 'input');
    set('[data-cons-buscar="articulo"]', nombre, 'input');
  }, nombres[61]);
  log('Consultar encuentra una compra por su línea 60', await hasta(p, () => document.querySelector('[data-cons-resultados]')?.textContent.includes('Material de prueba 1002 y 59 más')));
  await p.click('#btnPedirMaterial');
  await p.selectOption('#acBod', 'Riohacha');
  await p.locator('.f3-panel summary').filter({ hasText: 'Pegar una lista' }).click();
  await p.fill('#f3Texto', nombres.map(n => '1\t' + n).join('\n'));
  await p.click('#f3Leer');
  await p.waitForSelector('.f3-previa');
  const ms = await p.evaluate(async () => {
    const t0 = performance.now();
    document.getElementById('f3UsarLista').click();
    void document.getElementById('f3Lineas').offsetHeight;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  log('Pinta 100 líneas en menos de 300 ms', ms < 300 && await p.locator('#f3Lineas .f3-fila').count() === 100, ms.toFixed(1) + ' ms');
  console.log('Tiempo de 100 líneas: ' + ms.toFixed(1) + ' ms');
  await foto('214-pedido-100');
  log('Sin errores de página ni conexiones externas', t.errores.length === 0, t.errores.join('\n'));
} finally {
  await b.close();
  await new Promise(r => srv.close(r));
}
console.log(ok + ' bien, ' + mal + ' mal');
process.exitCode = mal ? 1 : 0;

