// Pruebas de la Fase J: Administrador (cuentas y clave temporal), Jefe (ver y aprobar),
// Gerente (resumen simple sin Consultar), cambio de clave inicial y marca DEMO.
// Uso: CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe" node pruebas/roles-j.mjs
// Capturas en capturas/ desde 143. Sale con código 1 si algo falla.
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
const CONFIG_DEMO = 'window.FIREBASE_CONFIG = { apiKey: "clave-de-prueba", authDomain: "demo.firebaseapp.com", projectId: "demo-app-control", appId: "1:1:web:1" };';
const CONFIG_REAL = CONFIG_DEMO + '\nwindow.PERSONAS_PRUEBA = false;';

let ok = 0, mal = 0;
const log = (n, t, x) => { t ? ok++ : mal++; console.log((t ? 'OK   ' : 'FALLA') + ' ' + n + (t || x == null ? '' : '\n      ' + x)); };
const esp = ms => new Promise(r => setTimeout(r, ms));
const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const hasta = (page, fn, arg, ms = 6000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const tocar = async (page, sel) => {
  await page.waitForSelector(sel, { state: 'attached', timeout: 6000 });
  await page.evaluate(q => { const e = document.querySelector(q); if (!e) throw new Error('tocar: no existe ' + q); e.click(); }, sel);
};

const chromeDef = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const chromeExe = process.env.CHROME || (fs.existsSync(chromeDef) ? chromeDef : '');
const b = await chromium.launch(chromeExe ? { executablePath: chromeExe } : {});
async function telefono({ ancho = 412, alto = 860, oscuro = false, conDemo = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO' });
  const errores = [];
  await ctx.route(/\/config\.js/, r => r.fulfill({ body: conDemo ? CONFIG_DEMO : CONFIG_REAL, contentType: 'text/javascript' }));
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
async function correrAxe(page, etiqueta) {
  await page.evaluate(() => !!window.axe).then(async ya => {
    if (!ya) await page.addScriptTag({ content: fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  });
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }));
  const graves = r.violations.filter(v => ['serious', 'critical'].includes(v.impact));
  log(`accesibilidad sin fallas serias en ${etiqueta}`, graves.length === 0, graves.map(g => `${g.id} (${g.impact}, ${g.nodes.length}): ${g.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')}`).join(' | '));
}

try {
  {
    const { ctx, page, errores } = await telefono();
    await page.goto(URL);
    await page.waitForSelector('#vEntrada:not([hidden])');
    await page.evaluate(() => {
      const usuarios = {}, auth = {};
      for (const rol of ['admin', 'jefe', 'compras', 'asistente', 'coordproyecto', 'coordcompras', 'logistica']) {
        const correo = rol + '@cuentas.test';
        usuarios[rol] = { nombre: 'Ejemplo ' + rol, correo, rol, activo: true, codigo: 'invitacion' };
        auth[correo] = { uid: rol, correo, verificado: true };
      }
      const pide = usuarios.logistica.nombre;
      const compra = { proyectoId: 'PR-9', que: 'Botas T9', pide, pideUid: 'logistica', pideCorreo: usuarios.logistica.correo, pideRol: 'logistica',
        cantidad: 1, unidad: 'par', categoria: 'EPP', estado: 'pedido', fechaPedido: '2026-11-20', valorAprox: 50000,
        historial: [{ fecha: '2026-11-20', texto: 'Pidió la compra', por: pide }] };
      localStorage.setItem('__fb_usuarios', JSON.stringify(auth));
      const proyectos = { 'PR-9': { codigo: 'PR-9', nombre: 'Proyecto T9', estado: 'activo', coordinadorCorreo: usuarios.coordproyecto.correo } };
      localStorage.setItem('__fb_datos', JSON.stringify({ usuarios, proyectos, compras: { t9: compra } }));
    });
    const entrarT9 = async rol => {
      await page.evaluate(r => localStorage.setItem('__fb_actual', r), rol);
      await page.reload();
      await page.waitForFunction(r => window.App?.S.persona?.rol === r && window.App.S.datos.compras.length, rol);
    };
    await entrarT9('admin');
    await page.click('#btnInicioGente');
    await page.click('[data-g="retirar"][data-id="logistica"]');
    await page.fill('#retCaso', 'T-9');
    await page.fill('#retMotivo', 'Fin de contrato');
    await page.fill('#retConfirmar', 'RETIRAR');
    await page.click('#genteAccOk');
    await page.waitForFunction(() => document.querySelector('#genteAccCampos').textContent.includes('Disable account'));
    log('T9 conserva historial y guarda el retiro completo', await page.evaluate(() => {
      const base = JSON.parse(localStorage.getItem('__fb_datos'));
      return base.usuarios.logistica.retirado && !base.usuarios.logistica.activo && base.retiros.logistica.caso === 'T-9'
        && base.auditoriaPermisos['retiro-logistica'].accion === 'retiro' && base.compras.t9.historial[0].por === 'Ejemplo logistica';
    }));
    for (const rol of ['compras', 'asistente', 'coordproyecto', 'coordcompras', 'jefe', 'admin']) {
      await entrarT9(rol);
      await page.evaluate(() => window.App.irA('inventario', 'compras'));
      const tarjeta = page.locator('[data-accion="vercompra"][data-id="t9"].card').first();
      const texto = await tarjeta.innerText({ timeout: 6000 });
      log('T9 tarjeta con alias para ' + rol, texto.includes('Persona retirada #1') && !texto.includes('Ejemplo logistica'));
      await tarjeta.click();
      const detalle = await page.locator('#shAccion').innerText();
      log('T9 detalle según rol ' + rol, ['admin', 'jefe'].includes(rol) ? detalle.includes('Ejemplo logistica')
        : detalle.includes('Persona retirada #1') && !detalle.includes('Ejemplo logistica'));
    }
    log('T9 sin errores', !errores.length, errores.join(' | '));
    await ctx.close();
  }
  console.log('1. Marca DEMO visible, Jefe (ve y aprueba sin operar), Administrador (cuentas y solo ver) y Gerente (resumen simple)');
  {
    const p = await telefono({ ancho: 412 });
    await p.page.goto(URL);
    await p.page.waitForSelector('#vEntrada:not([hidden])');

    // Marca DEMO visible en entrada
    const marcaEnt = await p.page.evaluate(() => ({
      titulo: document.title,
      clase: document.body.classList.contains('es-demo'),
      franja: !document.getElementById('franjaDemo').hidden && /DEMO/.test(document.getElementById('franjaDemo').textContent),
      pildoraEnt: !document.getElementById('pildoraDemoEntrada').hidden && /DEMO/.test(document.getElementById('pildoraDemoEntrada').textContent),
      sub: !document.getElementById('subtitulo').hidden && /Datos de ejemplo/.test(document.getElementById('subtitulo').textContent)
    }));
    log('Marca DEMO visible en la entrada cuando PERSONAS_PRUEBA !== false',
      marcaEnt.titulo === 'Control Demo' && marcaEnt.clase && marcaEnt.franja && marcaEnt.pildoraEnt && marcaEnt.sub,
      JSON.stringify(marcaEnt));
    await p.page.screenshot({ path: path.join(CAPTURAS, '143-roles-j-demo-entrada.png'), fullPage: true });

    // Jefe entra primero para cargar los datos de ejemplo
    log('Jefe entra primero y carga los datos de ejemplo', await entrar(p.page, 'jefe') && await datosListos(p.page));
    log('Marca DEMO visible dentro de la app (#franjaDemo y #pildoraDemo)',
      await visible(p.page, '#franjaDemo') && await visible(p.page, '#pildoraDemo'));

    // Jefe: no maneja cuentas, ve Panorama, aprueba pero no opera
    await p.page.click('#btnPersona'); await p.page.waitForSelector('#shPersona:not([hidden])');
    log('Jefe ya NO ve «Personas y permisos» en el menú de persona', !(await visible(p.page, '#ajustesGente')));
    await p.page.keyboard.press('Escape'); await hasta(p.page, () => document.getElementById('shPersona').hidden);
    log('Jefe en Inicio: ve #inicioPanorama e #inicioInforme, y NO ve #inicioAdmin',
      await visible(p.page, '#inicioPanorama') && await visible(p.page, '#inicioInforme') && !(await visible(p.page, '#inicioAdmin')));

    await tocar(p.page, '#tabs .tab[data-vista="vehiculos"]');
    await hasta(p.page, () => !document.getElementById('vVehiculos').hidden && !!document.querySelector('#vehContenido [data-accion="revisar"]'));
    log('Jefe en Vehículos: NO hay «Reportar una novedad», «Registrar tanqueo» ni «Registrar salida»; sí «Revisar»',
      await p.page.evaluate(() => !document.querySelector('#vehContenido [data-accion="novedad"], #vehContenido [data-accion="tanqueo"], #vehContenido [data-accion="salida"]') && !!document.querySelector('#vehContenido [data-accion="revisar"]')));

    await tocar(p.page, '#tabs .tab[data-vista="equipos"]');
    await hasta(p.page, () => !document.getElementById('vEquipos').hidden && !!document.querySelector('#eqContenido [data-accion="aprobarbaja"]'));
    log('Jefe en Equipos: oculto #eqBotones («Entregar»/«Recibir») y #btnNuevoEq; sí ve «Aprobar la baja»',
      await p.page.evaluate(() => document.getElementById('eqBotones').hidden && document.getElementById('btnNuevoEq').hidden && !!document.querySelector('#eqContenido [data-accion="aprobarbaja"]')));
    await p.page.screenshot({ path: path.join(CAPTURAS, '144-roles-j-jefe-aprueba.png'), fullPage: true });
    await p.page.click('#eqContenido [data-accion="aprobarbaja"][data-id="eq-012"]');
    await p.page.waitForSelector('#shEq:not([hidden])');
    await p.page.click('#eqPrimario');
    log('Jefe aprueba la baja del DEMO-0012 y queda en estado «baja»',
      await hasta(p.page, () => JSON.parse(localStorage.getItem('__fb_datos')).equipos['eq-012']?.estado === 'baja'));

    // Administrador (Andrea Rincón de prueba)
    await tocar(p.page, '#tabs .tab[data-vista="inicio"]');
    await hasta(p.page, () => !document.getElementById('vInicio').hidden);
    log('cambia a Andrea Rincón (Administrador de prueba)', await cambiar(p.page, 'admin') && await datosListos(p.page));
    log('Administrador en Inicio: ve #inicioAdmin (#btnInicioGente), #inicioPanorama y las 4 cifras de cuentas',
      await visible(p.page, '#inicioAdmin') && await visible(p.page, '#btnInicioGente') && await visible(p.page, '#inicioPanorama') && (await p.page.locator('#sumInicio .sum').count()) === 4);

    // Panel de cuentas + hoja «Crear cuenta» (sin guardar contra Auth en pruebas hasta aislar instancia 'crear' o modo muestra)
    await p.page.click('#btnInicioGente');
    await hasta(p.page, () => !document.getElementById('shGente').hidden && !!document.querySelector('#genteCuerpo [data-g="crearcuenta"]'));
    log('Administrador abre «Personas y permisos» y ve el botón «Crear cuenta»',
      await visible(p.page, '#genteCuerpo [data-g="crearcuenta"]'));
    log('Administradora de prueba: el panel muestra el aviso de «Modo muestra» y 5 cuentas de ejemplo (@example.com), una con «Falta cambiar la clave temporal»',
      await p.page.evaluate(() => {
        const av = document.getElementById('genteMuestra');
        const tarjetas = [...document.querySelectorAll('#genteCuerpo .persona-reg')].filter(c => /@example\.com/.test(c.textContent));
        return !!av && /Modo muestra: estas cuentas son de ejemplo\. En la app real esto crea la cuenta y manda el correo\./.test(av.textContent) && tarjetas.length === 5
          && tarjetas.some(c => /Falta cambiar la clave temporal/.test(c.textContent)) && tarjetas.some(c => /Pausada|Acceso pausado/.test(c.textContent));
      }));
    await p.page.screenshot({ path: path.join(CAPTURAS, '145-roles-j-admin-cuentas.png'), fullPage: true });

    await p.page.click('#genteCuerpo [data-g="crearcuenta"]');
    await hasta(p.page, () => !document.getElementById('shGenteAcc').hidden && !!document.getElementById('ccCorreo'));
    const sinDirEnRol = await p.page.evaluate(() => !Array.from(document.querySelectorAll('#ccRol option')).some(o => ['admin', 'jefe', 'gerente'].includes(o.value)));
    await p.page.fill('#ccCorreo', 'conductor.oscar.farfan@example.com');
    await p.page.fill('#ccNombre', 'Oscar Prueba');
    await p.page.click('#genteAccOk');
    const rechazaDemo = await hasta(p.page, () => !document.getElementById('genteAccErr').hidden && /persona de prueba/.test(document.getElementById('genteAccErr').textContent));
    await p.page.fill('#ccCorreo', 'nuevo.temporal@ejemplo.test');
    await p.page.fill('#ccNombre', 'Laura Temporal');
    await p.page.selectOption('#ccRol', 'conductor');
    log('«Crear cuenta» abre el formulario, excluye roles de dirección y rechaza correos de prueba',
      sinDirEnRol && rechazaDemo && await visible(p.page, '#ccSede'),
      JSON.stringify({ sinDirEnRol, rechazaDemo }));
    await p.page.screenshot({ path: path.join(CAPTURAS, '146-roles-j-admin-crear-cuenta.png'), fullPage: true });
    // Crear la cuenta en modo muestra: la clave sale una sola vez y no se guarda nada en Firebase
    await p.page.click('#genteAccOk');
    const claveVista = await hasta(p.page, () => /Pásasela a la persona por un medio seguro\. No se vuelve a mostrar\./.test(document.getElementById('genteAccCampos').textContent) && /^[A-Za-z2-9]{12}$/.test((document.getElementById('ccClaveValor') || {}).textContent || ''));
    const claveTemp = await p.page.evaluate(() => (document.getElementById('ccClaveValor') || {}).textContent || '');
    await p.page.screenshot({ path: path.join(CAPTURAS, '151-roles-j-admin-clave-una-vez.png'), fullPage: true });
    log('Administradora de prueba: «Crear cuenta» muestra la clave temporal de 12 caracteres con «Copiar» y el texto de que no se vuelve a mostrar',
      claveVista && await visible(p.page, '#genteAccCampos [data-g="copiarclave"]'), claveTemp);
    await p.page.click('#genteAccCerrar'); await hasta(p.page, () => document.getElementById('shGenteAcc').hidden);
    const despues = await p.page.evaluate(c => {
      const cuerpo = document.getElementById('genteCuerpo');
      const nueva = [...cuerpo.querySelectorAll('.persona-reg')].find(x => /nuevo\.temporal@ejemplo\.test/.test(x.textContent));
      const fb = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
      return {
        claveNoSeVe: !!c && !document.body.innerHTML.includes(c) && !document.getElementById('genteAccCampos').innerHTML.includes(c),
        enLista: !!nueva && /Falta cambiar la clave temporal/.test(nueva.textContent),
        sinFirebase: !JSON.stringify(fb.usuarios || {}).includes('nuevo.temporal') && !JSON.stringify(fb.invitaciones || {}).includes('nuevo.temporal')
      };
    }, claveTemp);
    log('Administradora de prueba: al cerrar la hoja la clave ya no se ve, la cuenta queda en la lista con «Falta cambiar la clave temporal» y nada se guardó en Firebase',
      despues.claveNoSeVe && despues.enLista && despues.sinFirebase, JSON.stringify(despues));
    await p.page.keyboard.press('Escape'); await hasta(p.page, () => document.getElementById('shGente').hidden);

    // Módulos del Administrador en solo ver (sin botones de registrar ni aprobar)
    await tocar(p.page, '#tabs .tab[data-vista="equipos"]');
    await hasta(p.page, () => !document.getElementById('vEquipos').hidden);
    const admEq = await p.page.evaluate(() => document.getElementById('eqBotones').hidden && document.getElementById('btnNuevoEq').hidden && !document.querySelector('#eqContenido [data-accion="aprobarbaja"], #eqContenido [data-accion="verificar"]'));
    await tocar(p.page, '#tabs .tab[data-vista="inventario"]');
    await hasta(p.page, () => !document.getElementById('vInventario').hidden);
    const admInv = await p.page.evaluate(() => document.getElementById('btnPedirMaterial').hidden && document.getElementById('btnPedirCompra').hidden && !document.querySelector('#invContenido [data-accion="nuevoart"], #invContenido [data-accion="comprar"], #invContenido [data-accion="recibir"], #invContenido [data-accion="entregar"]'));
    await tocar(p.page, '#tabs .tab[data-vista="vehiculos"]');
    await hasta(p.page, () => !document.getElementById('vVehiculos').hidden);
    const admVeh = await p.page.evaluate(() => !document.querySelector('#vehContenido [data-accion="novedad"], #vehContenido [data-accion="tanqueo"], #vehContenido [data-accion="aprobares"], #vehContenido [data-accion="revisar"], #vehContenido [data-accion="docs"]'));
    await tocar(p.page, '#tabs .tab[data-vista="reuniones"]');
    await hasta(p.page, () => !document.getElementById('vReuniones').hidden);
    const admReu = await p.page.evaluate(() => !document.querySelector('#reuContenido [data-accion="correo"], #reuContenido [data-accion="autorizar"], #reuContenido [data-accion="cancelar"]'));
    log('Administrador en los 4 módulos: solo ver (sin botones de registrar, comprar, entregar ni aprobar)',
      admEq && admInv && admVeh && admReu, JSON.stringify({ admEq, admInv, admVeh, admReu }));

    // Gerente: Resumen del mes simple, sin Consultar y sin Panorama («Necesita atención»)
    await tocar(p.page, '#tabs .tab[data-vista="inicio"]');
    await hasta(p.page, () => !document.getElementById('vInicio').hidden);
    log('cambia a Oscar Muñoz (Gerente general)', await cambiar(p.page, 'gerente') && await datosListos(p.page));
    await esp(200);
    const gerIni = await p.page.evaluate(() => ({
      panOculto: document.getElementById('inicioPanorama').hidden && document.getElementById('inicioPanorama').innerHTML.trim() === '',
      resVisible: !document.getElementById('inicioGerente').hidden && /Resumen del mes/.test(document.getElementById('inicioGerente').textContent),
      infPdf: /PDF/.test(document.getElementById('inicioInforme')?.textContent || '') && !/Excel/.test(document.getElementById('inicioInforme')?.textContent || '')
    }));
    log('Gerente en Inicio: sin Panorama («Necesita atención»), sí Resumen simple e Informe general en PDF',
      gerIni.panOculto && gerIni.resVisible && gerIni.infPdf, JSON.stringify(gerIni));

    const gerMods = {};
    for (const [tab, secId, contId] of [
      ['equipos', '#eqSecciones', '#eqContenido'],
      ['vehiculos', '#vehSecciones', '#vehContenido'],
      ['reuniones', '#reuSecciones', '#reuContenido'],
      ['inventario', '#invSecciones', '#invContenido']
    ]) {
      await tocar(p.page, `#tabs .tab[data-vista="${tab}"]`);
      await hasta(p.page, s => !document.getElementById('v' + s[0].toUpperCase() + s.slice(1)).hidden, tab);
      gerMods[tab] = await p.page.evaluate(([si, ci]) => ({
        secs: [...document.querySelectorAll(`${si} [data-sec]`)].map(b => b.dataset.sec).join(','),
        sinCons: !document.querySelector(`${si} [data-sec="consultar"]`),
        sinDet: document.querySelectorAll(`${ci} [data-det]`).length === 0,
        conRes: /Resumen del mes/.test(document.querySelector(ci)?.textContent || '')
      }), [secId, contId]);
    }
    log('Gerente en todos los módulos: «Resumen del mes» y Proyectos en Inventario, sin «Consultar» y sin tarjetas de detalle',
      Object.entries(gerMods).every(([tab, m]) => m.secs === (tab === 'inventario' ? 'resumen,proyectos' : 'resumen') && m.sinCons && m.sinDet && m.conRes) &&
      await visible(p.page, '#btnPedirMaterial') && await visible(p.page, '#btnPedirCompra'),
      JSON.stringify(gerMods));
    await p.page.screenshot({ path: path.join(CAPTURAS, '147-roles-j-gerente-resumen.png'), fullPage: true });

    // Primera entrada con debeCambiarClave («Pon tu propia clave», mínimo 12)
    // La app recuerda la última pestaña (Inventario, que el Conductor también ve): se vuelve a Inicio antes de cambiar de persona.
    await tocar(p.page, '#tabs .tab[data-vista="inicio"]');
    await hasta(p.page, () => !document.getElementById('vInicio').hidden);
    await p.page.evaluate(() => localStorage.setItem('demo.claveTemporal', '1'));
    await p.page.click('#btnPersona'); await p.page.waitForSelector('#shPersona:not([hidden])');
    await p.page.evaluate(() => document.querySelectorAll('#personaLista details.grupo-personas').forEach(d => { d.open = true; }));
    await p.page.click('#personaLista [data-rol="conductor"]');
    log('Con clave temporal pendiente abre «Pon tu propia clave» (#vClave) y bloquea el paso a la app (#tabs oculto)',
      await hasta(p.page, () => !document.getElementById('vClave').hidden && /Pon tu propia clave/.test(document.getElementById('tClave').textContent) && document.getElementById('tabs').hidden));
    await p.page.fill('#clNueva', 'corta123'); await p.page.fill('#clRepite', 'corta123');
    await p.page.click('#clBoton');
    log('No deja guardar clave menor a 12 caracteres',
      await hasta(p.page, () => !document.getElementById('clErr').hidden && /12 caracteres/.test(document.getElementById('clErr').textContent) && document.getElementById('tabs').hidden));
    await p.page.fill('#clNueva', 'ClaveSegura2026!'); await p.page.fill('#clRepite', 'OtraClave2026!');
    await p.page.click('#clBoton');
    log('No deja guardar si las dos claves no coinciden',
      await hasta(p.page, () => !document.getElementById('clErr').hidden && /no coinciden/.test(document.getElementById('clErr').textContent) && document.getElementById('tabs').hidden));
    await p.page.screenshot({ path: path.join(CAPTURAS, '148-roles-j-poner-clave-propia.png'), fullPage: true });
    await p.page.fill('#clNueva', 'MiClaveSegura2026!'); await p.page.fill('#clRepite', 'MiClaveSegura2026!');
    await p.page.click('#clBoton');
    log('Al poner clave propia válida (≥ 12 caracteres) limpia la marca y deja entrar a la app',
      await hasta(p.page, () => document.getElementById('vClave').hidden && !document.getElementById('vInicio').hidden && !document.getElementById('tabs').hidden && localStorage.getItem('demo.claveTemporal') === null));

    // Cuenta real sembrada con debeCambiarClave: true también queda bloqueada en #vClave al entrar
    await p.page.click('#btnPersona'); await p.page.waitForSelector('#shPersona:not([hidden])');
    await p.page.click('#btnSalir'); await hasta(p.page, () => !document.getElementById('vEntrada').hidden);
    await p.page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('__fb_datos') || '{}');
      d.usuarios = d.usuarios || {};
      d.usuarios['uid-temp-j'] = { nombre: 'Usuario Temporal', correo: 'temp.real@ejemplo.test', rol: 'conductor', codigo: 'invitacion', activo: true, debeCambiarClave: true, en: new Date().toISOString() };
      localStorage.setItem('__fb_datos', JSON.stringify(d));
      const us = JSON.parse(localStorage.getItem('__fb_usuarios') || '{}');
      us['temp.real@ejemplo.test'] = { uid: 'uid-temp-j', correo: 'temp.real@ejemplo.test', clave: 'Temporal-2026-AB', verificado: true };
      localStorage.setItem('__fb_usuarios', JSON.stringify(us));
    });
    await p.page.click('#ctPestanas [data-modo="entrar"]');
    await p.page.fill('#ctCorreo', 'temp.real@ejemplo.test');
    await p.page.fill('#ctClave', 'Temporal-2026-AB');
    await p.page.click('#ctBoton');
    log('Cuenta real con debeCambiarClave: true queda en #vClave y no accede a la app',
      await hasta(p.page, () => !document.getElementById('vClave').hidden && document.getElementById('tabs').hidden && /temp\.real@ejemplo\.test/.test(document.getElementById('claveSub').textContent)));

    log('Contexto 412 px: sin errores de consola ni salidas a internet', p.errores.length === 0, p.errores.join(' | '));
    await p.ctx.close();
  }

  console.log('2. Marca DEMO oculta si PERSONAS_PRUEBA = false');
  {
    const r = await telefono({ ancho: 412, conDemo: false });
    await r.page.goto(URL);
    await r.page.waitForSelector('#vEntrada:not([hidden])');
    const sinDemo = await r.page.evaluate(() => ({
      titulo: document.title,
      clase: document.body.classList.contains('es-demo'),
      franjaOculta: document.getElementById('franjaDemo').hidden,
      pildoraOculta: document.getElementById('pildoraDemo').hidden,
      pildoraEntOculta: document.getElementById('pildoraDemoEntrada').hidden,
      ejemploOculto: document.getElementById('ejemploBloque').hidden   // el botón y el panel de personas de ejemplo viven dentro de este bloque
    }));
    log('Con PERSONAS_PRUEBA = false la marca DEMO y el acceso de prueba quedan ocultos',
      sinDemo.titulo === 'Control' && !sinDemo.clase && sinDemo.franjaOculta && sinDemo.pildoraOculta && sinDemo.pildoraEntOculta && sinDemo.ejemploOculto,
      JSON.stringify(sinDemo));
    await r.page.screenshot({ path: path.join(CAPTURAS, '149-roles-j-sin-demo-real.png'), fullPage: true });
    log('Contexto PERSONAS_PRUEBA = false: sin errores de consola ni salidas a internet', r.errores.length === 0, r.errores.join(' | '));
    await r.ctx.close();
  }

  console.log('3. 360 px oscuro sin desborde y axe-core');
  {
    const d = await telefono({ ancho: 360, oscuro: true });
    await d.page.goto(URL);
    log('360 px oscuro: entra Jefe y carga datos', await entrar(d.page, 'jefe') && await datosListos(d.page));
    log('360 px oscuro: cambia a Administrador', await cambiar(d.page, 'admin') && await datosListos(d.page));
    await esp(200);
    await correrAxe(d.page, 'Administrador Inicio 360px oscuro');
    await d.page.click('#btnInicioGente');
    await hasta(d.page, () => !document.getElementById('shGente').hidden && /Crear cuenta/.test(document.getElementById('genteCuerpo').textContent));
    await correrAxe(d.page, 'Personas y permisos 360px oscuro');
    await d.page.screenshot({ path: path.join(CAPTURAS, '150-roles-j-360px-oscuro.png'), fullPage: true });
    const cabeAdmin = await d.page.evaluate(() => {
      const sh = document.querySelector('#shGente .sheet');
      return document.documentElement.scrollWidth <= innerWidth + 1 && (!sh || sh.scrollWidth <= sh.clientWidth + 2);
    });
    log('360 px oscuro: panel de Administrador sin desborde horizontal', cabeAdmin);
    await d.page.keyboard.press('Escape'); await hasta(d.page, () => document.getElementById('shGente').hidden);

    log('360 px oscuro: cambia a Gerente', await cambiar(d.page, 'gerente') && await datosListos(d.page));
    await esp(200);
    await correrAxe(d.page, 'Gerente Inicio 360px oscuro');
    const cabeGer = await d.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    log('360 px oscuro: Inicio de Gerente sin desborde horizontal', cabeGer);

    await d.page.evaluate(() => localStorage.setItem('demo.claveTemporal', '1'));
    await cambiar(d.page, 'conductor').catch(() => {});
    await hasta(d.page, () => !document.getElementById('vClave').hidden);
    await correrAxe(d.page, 'Pon tu propia clave 360px oscuro');
    const cabeClave = await d.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    log('360 px oscuro: «Pon tu propia clave» sin desborde horizontal', cabeClave);

    log('360 px oscuro: sin errores de consola ni salidas a internet', d.errores.length === 0, d.errores.join(' | '));
    await d.ctx.close();
  }
} catch (e) {
  log('la prueba terminó sin excepciones', false, e.stack);
} finally {
  await b.close(); srv.close();
}

console.log(`\n${ok} bien, ${mal} mal.`);
process.exit(mal ? 1 : 0);
