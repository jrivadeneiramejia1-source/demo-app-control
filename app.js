/* app.js — Demo de la app de control (fases 1 y 2): entrada con cuentas de prueba, cambio de persona en vivo,
   menú de los cuatro módulos con datos inventados, campana de avisos.
   Equipos, Vehículos y Reuniones solo muestran datos en esta fase. El Inventario (consumibles, bodega y compras) vive en inventario.js. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esH = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const MODULOS = [
    { k: 'equipos', n: 'Equipos', ico: 'equipos', txt: 'Inventario, Recibidos, entregas y devoluciones' },
    { k: 'inventario', n: 'Inventario', ico: 'caja', txt: 'Bodega de consumibles: existencias, pedidos de material y compras' },
    { k: 'vehiculos', n: 'Vehículos', ico: 'carro', txt: 'Estado de cada carro, novedades, entrega y recibo' },
    { k: 'reuniones', n: 'Reuniones', ico: 'reunion', txt: 'Reuniones que llegan por correo y lo que cada una necesita' }
  ];
  const VISTAS = { inicio: 'vInicio', equipos: 'vEquipos', inventario: 'vInventario', vehiculos: 'vVehiculos', reuniones: 'vReuniones' };
  const S = {
    persona: null,
    vista: 'inicio',
    quien: '',
    datos: { equipos: [], hojas: [], tareasEq: [], proyectos: [], compras: [], articulos: [], disponibilidad: [], movimientos: [], solicitudes: [], kits: [], vehiculos: [], novedades: [], entregas: [], tanqueos: [], reservas: [], proveedores: [], reuniones: [], necesidades: [], avisos: [], informesSemanales: [], usuarios: [], codigos: [], codigosDireccion: [], buzon: [], ajustesApp: [], invitaciones: [], plantillasRol: [] },
    llegaron: new Set(),   // colecciones que ya respondieron al menos una vez
    suscritas: new Set(),  // colecciones a las que esta persona se suscribió (las demás no las puede leer y nunca «cargan»)
    oyentes: [],
    filtro: { equipos: '', inventario: '', vehiculos: '', reuniones: '' },
    entrando: false,
    vistos: new Set(),     // avisos que estaban sin leer al abrir la campana (conservan el punto en esa apertura)
    sesion: 0,             // sube con cada cambio de sesión; lo que llega tarde de una sesión anterior se ignora
    estadoAuto: null,
    avisoAutoVisto: '',
    enlaceDirecto: null
  };

  /* ---------- utilidades ---------- */
  const toast = window.toast = msg => { const t = $('toast'); UI.tostada(t, msg); clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 3200); };
  const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const aFecha = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  /** Días desde hoy hasta la fecha (negativo si ya pasó). */
  const diasHasta = s => { const f = aFecha(s); if (!f) return null; const h = aFecha(hoyISO()); return Math.round((f - h) / 86400000); };
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
  /** true si el texto trae hora (los ISO como 2026-12-03T20:30:00.000Z traen una «T»; las fechas AAAA-MM-DD no). */
  const tieneHora = s => typeof s === 'string' && s.includes('T');
  /** Fecha ISO (hora universal) pasada a hora de Colombia: 5 h menos. Colombia no cambia de hora en todo el año.
      Devuelve una Date que se debe leer SOLO con getUTC* (getUTCDate, getUTCHours...); null si no es una fecha válida. */
  const enColombia = iso => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t - 5 * 3600000) : null; };
  /** «8:30 p. m.» a partir de una fecha ya pasada por enColombia (sin Intl, con espacio normal). */
  const horaCorta = c => { const h = c.getUTCHours(); return `${h % 12 || 12}:${String(c.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`; };
  /** «3 dic» (con año si no es el actual). Si la fecha trae hora, usa el día de Colombia, no el de la hora universal. */
  const fechaCorta = s => {
    const c = tieneHora(s) ? enColombia(s) : null;
    if (c) { const y = c.getUTCFullYear() !== enColombia(new Date().toISOString()).getUTCFullYear() ? ' ' + c.getUTCFullYear() : ''; return `${c.getUTCDate()} ${MESES[c.getUTCMonth()]}${y}`; }
    const f = aFecha(s); if (!f) return ''; const y = f.getFullYear() !== new Date().getFullYear() ? ' ' + f.getFullYear() : ''; return `${f.getDate()} ${MESES[f.getMonth()]}${y}`;
  };
  /** «3 dic, 8:30 p. m.» (hora de Colombia). Si la fecha es solo AAAA-MM-DD no trae hora: muestra solo el día, sin inventarla. */
  const fechaHora = s => { const c = tieneHora(s) ? enColombia(s) : null; return c ? `${fechaCorta(s)}, ${horaCorta(c)}` : fechaCorta(s); };
  const hace = iso => {
    const t = Date.parse(iso); if (!Number.isFinite(t)) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'ahora'; if (m < 60) return `hace ${m} min`;
    const h = Math.round(m / 60); if (h < 24) return `hace ${h} h`;
    const d = Math.round(h / 24); return d === 1 ? 'ayer' : `hace ${d} días`;
  };
  let fmtCop;
  try { fmtCop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }); } catch (e) { fmtCop = null; }
  const cop = n => { const v = Number(n) || 0; return fmtCop ? fmtCop.format(v) : 'COP ' + Math.round(v).toLocaleString(); };
  const iniciales = nombre => String(nombre || '').trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase();
  const permiso = mod => (S.persona && S.persona.permisos[mod]) || 'no';
  /** ¿La persona tiene este permiso extra? (los marca el Gerente o la Jefe en «Personas y códigos») */
  const tieneExtra = id => !!(S.persona && Array.isArray(S.persona.extras) && S.persona.extras.includes(id));
  const puedeVer = mod => permiso(mod) !== 'no';
  const hayPrueba = () => window.PERSONAS_PRUEBA !== false;
  /** Quién maneja cuentas («Personas y permisos»): solo el Administrador (cuenta propia o de prueba en la demo). */
  const gestionaCuentas = p => (window.DEMO && typeof window.DEMO.gestionaCuentas === 'function'
    ? window.DEMO.gestionaCuentas(p)
    : !!(p && p.rol === 'admin' && (p.real || (hayPrueba() && p.prueba))));
  const pideClaveDemo = p => {
    if (!p || !p.prueba || !hayPrueba()) return false;
    try { return localStorage.getItem('demo.claveTemporal') === '1'; } catch (e) { return false; }
  };
  const debeCambiarClave = p => !!(p && ((p.real && p.debeCambiarClave === true) || pideClaveDemo(p)));
  const debeAceptarPrivacidad = p => window.AVISO_PRIVACIDAD === true && p && p.real && !p.prueba
    && !(p.privacidad && p.privacidad.version >= window.AVISO_PRIVACIDAD_TEXTO.version);
  /** Marca DEMO: solo cuando PERSONAS_PRUEBA !== false (la app real la apaga con false y no cambia). */
  function aplicarMarcaDemo() {
    const conDemo = hayPrueba();
    document.title = conDemo ? 'Control Demo' : 'Control';
    document.body.classList.toggle('es-demo', conDemo);
    if ($('franjaDemo')) $('franjaDemo').hidden = !conDemo;
    if ($('pildoraDemo')) $('pildoraDemo').hidden = !conDemo;
    if ($('pildoraDemoEntrada')) $('pildoraDemoEntrada').hidden = !conDemo;
    if ($('subtitulo')) {
      $('subtitulo').textContent = conDemo ? 'Datos de ejemplo' : '';
      $('subtitulo').hidden = !conDemo;
    }
  }
  /** Desde cuánto una compra también la autoriza el Gerente (lo guarda el Gerente en Firebase; por defecto 1.000.000). */
  const MONTO_POR_DEFECTO = 5000000;
  const montoGerente = () => { const d = S.datos.ajustesApp.find(x => x.id === 'compras'); return d && Number.isInteger(d.montoGerente) && d.montoGerente >= 0 ? d.montoGerente : MONTO_POR_DEFECTO; };
  const pill = (txt, clase, icono) => `<span class="pill ${clase}">${icono ? ico(icono) : ''}${esH(txt)}</span>`;

  /* ---------- pantallas ---------- */
  const moduloDe = k => ({ equipos: window.Equipos, inventario: window.Inventario, vehiculos: window.Vehiculos, reuniones: window.Reuniones })[k] || null;
  /** Lee el hash de la dirección: `#modulo` (desde un aviso), `#/modulo/seccion` o `#/inventario/compras/<id>` y `#/inventario/pedidos/<id>`. */
  function leerHash(h) {
    const raw = String(h || '').replace(/^#/, '');
    if (!raw) return null;
    if (raw.startsWith('/')) {
      const partes = raw.slice(1).split('/').filter(Boolean);
      const vista = partes[0] || '';
      if (!VISTAS[vista]) return null;
      let sec = '', id = '';
      if (partes[1]) { try { sec = decodeURIComponent(partes[1]); } catch (e) { sec = partes[1]; } }
      if (partes[2]) { try { id = decodeURIComponent(partes[2]); } catch (e) { id = partes[2]; } }
      const tipo = vista === 'inventario' && (sec === 'compras' || sec === 'pedidos') && id ? sec : '';
      if (vista === 'inventario' && sec === 'pedidos') sec = 'solicitudes';
      return { vista, sec, id, tipo, aviso: false };
    }
    if (VISTAS[raw]) return { vista: raw, sec: '', id: '', tipo: '', aviso: true };
    return null;
  }
  function mostrar(cual) {
    ['vCarga', 'vConfig', 'vEntrada', 'vCuenta', 'vClave', 'vPrivacidad'].forEach(id => { if ($(id)) $(id).hidden = id !== cual; });
    const dentro = cual === 'app';
    const enMod = dentro && S.vista !== 'inicio';
    Object.values(VISTAS).forEach(id => { $(id).hidden = !dentro || id !== VISTAS[S.vista]; });
    document.body.classList.toggle('en-app', dentro);
    $('tabs').hidden = !dentro || enMod;
    if ($('barraMod')) $('barraMod').hidden = !enMod;
    $('btnPersona').hidden = !dentro;
    $('btnAvisos').hidden = !dentro;
    if ($('btnMenu')) $('btnMenu').hidden = !dentro;
    if ($('btnBuscar')) $('btnBuscar').hidden = !dentro;
    if ($('navLateral')) $('navLateral').hidden = !dentro;
    if (!dentro) {
      if ($('btnNuevo')) $('btnNuevo').hidden = true;
      if ($('nuevoWrap')) $('nuevoWrap').hidden = true;
      if (window.Nav && window.Nav.cerrarTodo) window.Nav.cerrarTodo();
    }
    document.body.style.paddingBottom = dentro ? '' : '24px';
  }
  function error(msg) { $('avisoErrorTxt').textContent = msg || ''; $('avisoError').hidden = !msg; }

  /* ---------- entrada ---------- */
  function tarjetaPersona(p, actual) {
    const sede = window.DEMO.sedeDe(p), ve = window.DEMO.queVe(p);
    return `<button type="button" class="card persona-card" data-correo="${esH(p.correo)}" data-rol="${esH(p.rol)}" data-sede="${esH(sede)}" ${actual ? 'aria-current="true"' : ''}>
      <span class="avatar grande av-${esH(p.rol)}" aria-hidden="true">${esH(iniciales(p.nombre))}</span>
      <span class="pc-t"><b>${esH(p.nombre)}</b><span>${esH(p.rolTxt)} · ${esH(sede)}${p.cargo && p.cargo !== p.rolTxt ? ' · ' + esH(p.cargo) : ''}</span>${ve ? `<span class="pc-ve">${esH(ve)}</span>` : ''}</span>
      <span class="pc-ir" aria-hidden="true">${actual ? ico('check') : ico('flecha')}</span>
    </button>`;
  }
  // Personas de la demo agrupadas por unidad del organigrama o por sede, con un buscador. La de la sesión actual deja su grupo abierto.
  const sinTildes = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let agruparPersonas = 'unidad';
  const gruposPersonas = (actual, abiertas) => {
    const porSede = agruparPersonas === 'sede';
    const claves = porSede ? window.DEMO.SEDES : window.DEMO.UNIDADES;
    return claves.map(k => {
      const ps = window.DEMO.PERSONAS.filter(p => (porSede ? window.DEMO.sedeDe(p) === k : p.unidad === k));
      return ps.length ? `<details class="grupo-personas" data-grupo="${esH(k)}"${abiertas || ps.some(p => p.correo === actual) ? ' open' : ''}><summary>${esH(k)} <span class="n">${ps.length}</span></summary>${ps.map(p => tarjetaPersona(p, p.correo === actual)).join('')}</details>` : '';
    }).join('');
  };
  const porUnidad = (actual, abiertas) => {
    const suf = abiertas ? 'e' : 'p';
    return `<div class="personas-barra">
      <div class="field"><label class="sr" for="fp-${suf}">Buscar persona</label><input id="fp-${suf}" class="filtro-personas" type="search" placeholder="Buscar por nombre, cargo o sede" autocomplete="off"></div>
      <div class="field agrupar-box"><label for="fa-${suf}">Agrupar por</label><select id="fa-${suf}" class="agrupar-personas" data-abiertas="${abiertas ? '1' : ''}" data-actual="${esH(actual || '')}"><option value="unidad"${agruparPersonas === 'unidad' ? ' selected' : ''}>Unidad</option><option value="sede"${agruparPersonas === 'sede' ? ' selected' : ''}>Sede</option></select></div>
    </div><div class="personas-grupos">${gruposPersonas(actual, abiertas)}</div>`;
  };
  // Al escribir en el buscador se esconden las personas que no coinciden y se abren los grupos que sí.
  function filtrarPersonas(campo) {
    const q = sinTildes(campo.value).trim(), cont = campo.closest('#entradaLista, #personaLista') || campo.closest('.personas-barra').parentElement;
    cont.querySelectorAll('details.grupo-personas').forEach(d => {
      let n = 0;
      d.querySelectorAll('.persona-card').forEach(c => { const ok = !q || sinTildes(c.textContent).includes(q); c.hidden = !ok; if (ok) n++; });
      d.hidden = n === 0; if (q && n) d.open = true;
    });
  }
  const CLAVE_EJEMPLO = 'cp_ejemplo';
  let ejOps = [];
  function leerEjemplo() {
    try { const d = JSON.parse(localStorage.getItem(CLAVE_EJEMPLO) || '{}'); return d && typeof d === 'object' ? d : {}; }
    catch (e) { return {}; }
  }
  function guardarEjemplo(rol, correo) {
    try { localStorage.setItem(CLAVE_EJEMPLO, JSON.stringify({ rol: rol || '', correo: correo || '' })); }
    catch (e) {}
  }
  // Opciones del desplegable «Rol» en el panel de ejemplo: roles de DEMO.ROLES en orden, más los extras
  // que dividen a un mismo rol entre personas con y sin ese extra (ej. Gerente general, Transporte · Ve las 3 sedes).
  function opcionesRolEjemplo() {
    const ps = window.DEMO.PERSONAS || [], ops = [];
    window.DEMO.ROLES.forEach(r => {
      const delRol = ps.filter(p => p.rol === r.rol);
      if (!delRol.length) return;
      const extrasSplit = (window.DEMO.EXTRAS || []).filter(e =>
        e.roles.includes(r.rol) &&
        delRol.some(p => (p.extras || []).includes(e.id)) &&
        delRol.some(p => !(p.extras || []).includes(e.id))
      );
      const idsSplit = extrasSplit.map(e => e.id);
      const base = delRol.filter(p => !(p.extras || []).some(x => idsSplit.includes(x)));
      if (base.length) ops.push({ clave: r.rol, etiqueta: r.rolTxt, personas: base });
      extrasSplit.forEach(e => {
        const con = delRol.filter(p => (p.extras || []).includes(e.id));
        if (!con.length) return;
        const nombre = /^ve /i.test(e.txt) ? `${r.rolTxt} · ${e.txt}` : e.txt;
        ops.push({ clave: `${r.rol}:${e.id}`, etiqueta: nombre, personas: con });
      });
    });
    return ops;
  }
  function actualizarInfoEjemplo() {
    const op = ejOps.find(x => x.clave === $('ejRol').value) || ejOps[0];
    const p = op && (op.personas.find(x => x.correo === $('ejPersona').value) || op.personas[0]);
    $('ejQueVe').textContent = p ? window.DEMO.queVe(p) : '';
    $('ejCargo').textContent = p ? p.cargo : '';
    $('ejEntrar').innerHTML = ico('flecha') + (op ? `Entrar como ${esH(op.etiqueta)}` : 'Entrar');
    $('ejEntrar').disabled = !p;
  }
  function pintarPersonasEjemplo(correoGuardado) {
    const op = ejOps.find(x => x.clave === $('ejRol').value) || ejOps[0];
    if (!op) { $('ejPersona').innerHTML = ''; actualizarInfoEjemplo(); return; }
    $('ejPersona').innerHTML = op.personas.map(p => `<option value="${esH(p.correo)}">${esH(p.nombre)} · ${esH(window.DEMO.sedeDe(p))}</option>`).join('');
    const elegida = correoGuardado && op.personas.some(p => p.correo === correoGuardado) ? correoGuardado : op.personas[0].correo;
    $('ejPersona').value = elegida;
    actualizarInfoEjemplo();
  }
  function pintarEjemplo() {
    ejOps = opcionesRolEjemplo();
    const guardado = leerEjemplo();
    $('ejRol').innerHTML = ejOps.map(o => `<option value="${esH(o.clave)}">${esH(o.etiqueta)}</option>`).join('');
    const rol = guardado.rol && ejOps.some(o => o.clave === guardado.rol) ? guardado.rol : (ejOps[0] ? ejOps[0].clave : '');
    if (rol) $('ejRol').value = rol;
    pintarPersonasEjemplo(guardado.correo);
  }
  function pintarEntrada() {
    aplicarMarcaDemo();
    const conPrueba = hayPrueba();
    $('ejemploBloque').hidden = !conPrueba;
    $('panelEjemplo').hidden = true;
    $('btnEjemplo').setAttribute('aria-expanded', 'false');
    if ($('ejTodas')) $('ejTodas').open = false;
    if ($('ejTotal')) $('ejTotal').textContent = String((window.DEMO.PERSONAS || []).length);
    $('entradaLista').innerHTML = conPrueba ? porUnidad('', true) : '';
    if (conPrueba) pintarEjemplo();
    pintarModoEntrada();
  }
  /* --- Entrar con cuenta propia (correo, clave y el código del rol) --- */
  let modoCuenta = 'entrar';
  function actualizarRolCodigo() {
    const el = $('ctRolEstado'); if (!el) return;
    if (modoCuenta !== 'crear') { el.textContent = ''; el.hidden = true; el.className = 'ct-rol-estado'; return; }
    const val = $('ctCodigo').value || '';
    const alnum = val.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (alnum.length < 11) { el.textContent = ''; el.hidden = true; el.className = 'ct-rol-estado'; return; }
    const rol = window.DEMO.rolDeCodigo(nube.limpiarCodigo(val));
    const r = rol && window.DEMO.rolDe(rol);
    if (r) {
      el.textContent = `Rol: ${r.rolTxt}`;
      el.className = 'ct-rol-estado ok';
      el.hidden = false;
    } else {
      el.textContent = 'Ese código no es de ningún rol: revísalo con el Administrador';
      el.className = 'ct-rol-estado mal';
      el.hidden = false;
    }
  }
  function pintarModoEntrada() {
    const crear = modoCuenta === 'crear';
    document.querySelectorAll('#ctPestanas [data-modo]').forEach(b => {
      const act = b.dataset.modo === modoCuenta;
      b.setAttribute('aria-selected', String(act));
      b.tabIndex = act ? 0 : -1;
    });
    $('ctPanel').setAttribute('aria-labelledby', crear ? 'ctTabCrear' : 'ctTabEntrar');
    $('ctNombreF').hidden = !crear;
    $('ctCodigoF').hidden = !crear;
    $('ctClaveAy').hidden = !crear;
    $('ctOlvide').hidden = crear;
    $('ctClave').autocomplete = crear ? 'new-password' : 'current-password';
    $('ctBoton').innerHTML = ico(crear ? 'mas' : 'flecha') + (crear ? 'Crear mi cuenta' : 'Entrar');
    actualizarRolCodigo();
  }
  async function enviarCuenta() {
    if (S.entrando) return;
    const err = $('ctErr'), crear = modoCuenta === 'crear';
    const nombre = $('ctNombre').value.trim(), correo = $('ctCorreo').value.trim(), clave = $('ctClave').value, codigo = nube.limpiarCodigo($('ctCodigo').value);
    const falla = (msg, id) => { err.textContent = msg; err.hidden = false; UI.marcarInvalido(id ? $(id) : null, 'ctErr'); if (id) $(id).focus(); };
    err.hidden = true;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return falla('Escribe tu correo.', 'ctCorreo');
    if (!clave) return falla('Escribe la clave.', 'ctClave');
    if (crear && clave.length < 10) return falla('La clave debe tener al menos 10 caracteres. Inventa una que solo tú sepas.', 'ctClave');
    // El código es opcional: si no lo escribes, la app busca la invitación que la Jefe hizo a tu correo.
    const conCodigo = crear && !!$('ctCodigo').value.trim();
    if (conCodigo && nombre.length < 3) return falla('Escribe tu nombre completo.', 'ctNombre');
    if (conCodigo && !window.DEMO.rolDeCodigo(codigo)) return falla('Escribe el código de tu rol tal cual te lo dieron (ejemplo: LOG-7KQ4-M2XP).', 'ctCodigo');
    S.entrando = true; $('ctBoton').disabled = true;
    try {
      if (!crear) { await nube.entrarCuenta(correo, clave); return; }
      // Con código: se guardan el nombre y el código en la memoria y se aplican solos cuando el correo quede confirmado
      // (Firebase solo deja crear el perfil con el correo confirmado: hacerlo antes daba un falso «Ese código no sirve»).
      S.pendienteCodigo = conCodigo ? { nombre, codigo, correo: correo.toLowerCase() } : null;
      await nube.crearCuenta(correo, clave);   // sigue la pantalla de confirmar el correo
    } catch (e) { S.pendienteCodigo = null; falla(nube.explicar(e)); }
    finally { S.entrando = false; $('ctBoton').disabled = false; $('ctClave').value = ''; }
  }
  async function aplicarCodigoPendiente(p, pend, mia) {
    S.pendienteCodigo = null; S.registrando = true;
    try { await nube.usarCodigo(pend.nombre, pend.codigo); }
    catch (e) {
      S.registrando = null;
      if (mia !== S.sesion) return;
      $('cuNombre').value = pend.nombre; $('cuCodigo').value = pend.codigo;
      mostrarCuenta({ sinPerfil: true, correo: p.correo }, nube.explicar(e));
    }
  }
  // Cuenta sin rol todavía (código malo o sin escribir) o con el acceso pausado por el Administrador.
  function mostrarCuenta(p, msg) {
    const sin = !!p.sinAcceso, conf = !!p.sinConfirmar;
    $('tCuenta').textContent = conf ? 'Confirma tu correo' : sin ? 'Tu acceso está pausado' : 'Tu correo no está en la lista';
    $('cuentaTxt').textContent = conf ? `Te mandamos un correo a ${p.correo} con un enlace. Tócalo y vuelve aquí. Si no lo ves, revisa el correo no deseado (spam).`
      : sin ? `La cuenta ${p.correo} está pausada. Habla con el Administrador para que te devuelva el acceso.`
      : `Entraste como ${p.correo}, pero el Administrador no te ha invitado con ese correo, así que todavía no tienes rol. Pídele que te agregue. Si te dieron un código de rol, escríbelo aquí.`;
    $('cuentaConfirmar').hidden = !conf;
    $('cuConfErr').hidden = true;
    $('cuentaForm').hidden = sin || conf;
    // El error se queda aunque llegue otra vez el aviso de «sin perfil» (pasa justo después de crear la cuenta).
    if (msg) S.errCuenta = msg;
    const m = sin ? '' : S.errCuenta || '';
    $('cuErr').textContent = m; $('cuErr').hidden = !m;
    mostrar('vCuenta');
  }
  // Primera entrada con clave temporal: obliga a poner una clave propia (mínimo 12) antes de entrar a la app.
  function mostrarClave(p) {
    S.personaClave = p;
    if ($('claveSub')) {
      $('claveSub').textContent = p && p.prueba
        ? `Entraste como ${p.correo} con una clave temporal (modo demo). Antes de seguir, inventa una clave que solo tú sepas.`
        : `Entraste como ${(p && p.correo) || ''} con una clave temporal. Antes de seguir, inventa una clave que solo tú sepas.`;
    }
    if ($('clNueva')) $('clNueva').value = '';
    if ($('clRepite')) $('clRepite').value = '';
    if ($('clErr')) { $('clErr').textContent = ''; $('clErr').hidden = true; }
    mostrar('vClave');
  }
  async function guardarClaveInicial() {
    if (S.entrando) return;
    const err = $('clErr'), btn = $('clBoton');
    const nueva = $('clNueva') ? $('clNueva').value : '';
    const repite = $('clRepite') ? $('clRepite').value : '';
    const falla = (msg, id) => {
      err.textContent = msg; err.hidden = false;
      UI.marcarInvalido(id ? $(id) : null, 'clErr');
      if (id && $(id)) $(id).focus();
    };
    err.hidden = true;
    if (!nueva || nueva.length < 12) return falla('La clave debe tener al menos 12 caracteres. Inventa una que solo tú sepas.', 'clNueva');
    if (nueva !== repite) return falla('Las dos claves no coinciden. Escríbelas igual.', 'clRepite');
    const pend = S.personaClave;
    S.entrando = true; if (btn) btn.disabled = true;
    try {
      if (pend && pend.prueba) {
        try { localStorage.removeItem('demo.claveTemporal'); } catch (e) {}
        if ($('clNueva')) $('clNueva').value = '';
        if ($('clRepite')) $('clRepite').value = '';
        S.personaClave = null;
        toast('Listo: guardaste tu nueva clave (modo demo)');
        alCambiarSesion(pend);
        return;
      }
      if (typeof nube.cambiarClaveInicial !== 'function') throw { code: 'sin-sdk' };
      await nube.cambiarClaveInicial(nueva);
      if ($('clNueva')) $('clNueva').value = '';
      if ($('clRepite')) $('clRepite').value = '';
      toast('Listo: tu clave nueva quedó guardada');
    } catch (e) {
      falla(nube.explicar(e));
    } finally {
      S.entrando = false; if (btn) btn.disabled = false;
    }
  }
  function mostrarPrivacidad() {
    const aviso = window.AVISO_PRIVACIDAD_TEXTO, texto = $('privacidadTexto');
    const agregar = (etiqueta, contenido) => {
      const nodo = document.createElement(etiqueta);
      nodo.textContent = contenido;
      texto.append(nodo);
    };
    $('tPrivacidad').textContent = aviso.titulo;
    $('privacidadBorrador').hidden = !aviso.borrador;
    texto.replaceChildren();
    agregar('p', aviso.intro);
    aviso.secciones.forEach(({ titulo, parrafos }) => {
      agregar('h3', titulo);
      parrafos.forEach(p => agregar('p', p));
    });
    $('privacidadAutorizacion').textContent = aviso.casilla;
    $('privacidadErr').hidden = true;
    $('privacidadCasilla').checked = false;
    $('privacidadCasilla').disabled = false;
    $('privacidadAceptar').disabled = true;
    mostrar('vPrivacidad');
    texto.scrollTop = 0;
    $('tPrivacidad').focus();
  }
  function errorPrivacidad(msg) {
    $('privacidadErr').textContent = msg;
    $('privacidadErr').hidden = false;
  }
  async function guardarPrivacidad(e) {
    e.preventDefault();
    const casilla = $('privacidadCasilla'), boton = $('privacidadAceptar'), sesion = S.sesion;
    if ($('vPrivacidad').hidden || !casilla.checked || boton.disabled) return;
    $('privacidadErr').hidden = true;
    casilla.disabled = boton.disabled = true;
    try {
      await nube.aceptarPrivacidad(window.AVISO_PRIVACIDAD_TEXTO.version);
      // El oyente del perfil continúa el ingreso cuando Firebase confirma la escritura.
    } catch (e) {
      if (sesion !== S.sesion) return;
      errorPrivacidad('No se pudo guardar tu autorización. ' + nube.explicar(e));
      casilla.disabled = boton.disabled = false;
    }
  }
  async function guardarCodigo() {
    const nombre = $('cuNombre').value.trim(), codigo = nube.limpiarCodigo($('cuCodigo').value), err = $('cuErr');
    err.hidden = true;
    if (nombre.length < 3) { err.textContent = 'Escribe tu nombre completo.'; err.hidden = false; $('cuNombre').focus(); return; }
    if (!window.DEMO.rolDeCodigo(codigo)) { err.textContent = nube.explicar({ code: 'codigo-malo' }); err.hidden = false; $('cuCodigo').focus(); return; }
    const b = $('cuBoton'); b.disabled = true;
    try { await nube.usarCodigo(nombre, codigo); }
    catch (e) { S.errCuenta = err.textContent = nube.explicar(e); err.hidden = false; }
    finally { b.disabled = false; }
  }
  async function entrarComo(correo, boton) {
    if (S.entrando) return;
    S.entrando = true;
    const err = $('entradaErr'); err.hidden = true;
    document.querySelectorAll('.persona-card').forEach(b => { b.setAttribute('aria-busy', b === boton ? 'true' : 'false'); });
    const esBtn = boton && !boton.classList.contains('persona-card');
    if (esBtn) { boton.disabled = true; boton.setAttribute('aria-busy', 'true'); }
    try {
      const p = await nube.entrar(correo);
      if (S.persona && S.persona.correo === p.correo) cerrarHoja('shPersona');
    } catch (e) {
      const msg = nube.explicar(e);
      if (!$('vEntrada').hidden) { err.textContent = msg; err.hidden = false; } else toast(msg);
    } finally {
      S.entrando = false;
      document.querySelectorAll('.persona-card').forEach(b => b.removeAttribute('aria-busy'));
      if (esBtn) { boton.disabled = false; boton.removeAttribute('aria-busy'); }
    }
  }

  /* ---------- sesión y datos ---------- */
  function cerrarTodasLasHojas() {
    document.querySelectorAll('.backdrop:not([hidden])').forEach(b => { if (b.id) cerrarHoja(b.id); else b.hidden = true; });
  }
  function dejarDeEscuchar() { S.oyentes.forEach(f => { try { f(); } catch (e) {} }); S.oyentes = []; S.llegaron.clear(); S.suscritas.clear(); S.erroresLectura = {}; }
  async function alCambiarSesion(p) {
    const mia = ++S.sesion;
    dejarDeEscuchar();
    window.Retiros = null;
    cerrarHoja('shPersona');
    // Otra persona, cierre de sesión, acceso pausado o cambio de permisos: se cierran las hojas y se borran los datos restringidos en memoria.
    const quien = p ? String(p.correo || '').toLowerCase() : '';
    if (S.quien && quien !== S.quien) UI.limpiarBorradores();
    const faltaClave = debeCambiarClave(p);
    const faltaPrivacidad = debeAceptarPrivacidad(p);
    const bloqueada = !p || !!(p.sinPerfil || p.sinAcceso || p.sinConfirmar || faltaClave || faltaPrivacidad);
    const claveAcceso = bloqueada ? '' : JSON.stringify([quien, p.rol, window.DEMO.sedeDe(p), p.permisos || null, p.extras || null, p.funciones || null]);
    if (quien !== S.quien || claveAcceso !== S.claveAcceso) {
      cerrarTodasLasHojas();
      Object.keys(S.datos).forEach(k => { S.datos[k] = []; });
      S.estadoAuto = null;
      S.avisoAutoVisto = '';
      S.enlaceDirecto = null;
      S.vistos = new Set();
      window.dispatchEvent(new CustomEvent('app:persona-cambio'));
      S.quien = quien;
      S.claveAcceso = claveAcceso;
    }
    if (!p || !(p.sinPerfil || p.sinAcceso || p.sinConfirmar)) S.errCuenta = '';
    if (!p) {
      $('cuNombre').value = ''; $('cuCodigo').value = ''; $('ctNombre').value = ''; $('ctCodigo').value = '';
      $('ctErr').textContent = ''; $('ctErr').hidden = true;
      $('entradaErr').textContent = ''; $('entradaErr').hidden = true;
      modoCuenta = 'entrar';
    }
    if (!p) { S.persona = null; S.personaClave = null; S.ingresoMarcadoUid = ''; S.registrando = null; S.pendienteCodigo = null; error(S.motivoSalida || ''); S.motivoSalida = ''; pintarEntrada(); mostrar('vEntrada'); return; }
    if (p.sinPerfil || p.sinAcceso || p.sinConfirmar) {
      S.persona = null; S.personaClave = null;
      if (p.sinAcceso && window.Push) Push.desactivar().catch(() => {});
      if (p.sinPerfil && S.registrando) return;   // se está guardando el código recién escrito: espera el perfil
      // Correo ya confirmado y había un código guardado al crear la cuenta: se aplica ahora.
      const pend = S.pendienteCodigo;
      if (p.sinPerfil && pend && String(p.correo || '').toLowerCase() === pend.correo) { aplicarCodigoPendiente(p, pend, mia); return; }
      mostrarCuenta(p, p.error || ''); return;
    }
    if (faltaClave) {
      S.persona = null;
      mostrarClave(p);
      return;
    }
    S.personaClave = null;
    if (faltaPrivacidad) {
      S.persona = null;
      mostrarPrivacidad();
      return;
    }
    S.registrando = null;
    const cambio = S.persona && S.persona.rol !== p.rol;
    // Al cambiar de persona, la ruta #/modulo/seccion es la de la persona anterior: no se usa (cada rol empieza en su
    // primera parte, como antes). Los enlaces de los avisos (#modulo) sí se usan siempre.
    const otraPersona = !!(S.persona && S.persona.correo !== p.correo);
    S.persona = p;
    if (window.Push) Push.actualizarRol().then(() => { if (mia === S.sesion) pintarAvisoActivar(); }).catch(() => {});
    if (p.real && typeof nube.marcarIngreso === 'function') {
      const claveIng = p.uid || p.correo || 'real';
      if (S.ingresoMarcadoUid !== claveIng) {
        S.ingresoMarcadoUid = claveIng;
        nube.marcarIngreso().catch(() => {});
      }
    }
    // Enlace directo desde una notificación (./#inventario), ruta (#/modulo/seccion) o correo (#/inventario/compras/<id>).
    const leido = leerHash(location.hash);
    const destino = leido && (leido.aviso || !otraPersona) ? leido : null;
    const enlaceIni = destino && destino.tipo && destino.id ? { tipo: destino.tipo, id: destino.id } : null;
    S.enlaceDirecto = enlaceIni;
    let secInicial = '';
    if (destino && (destino.vista === 'inicio' || puedeVer(destino.vista))) {
      S.vista = destino.vista;
      secInicial = destino.sec;
    }
    if (!puedeVer(S.vista) && S.vista !== 'inicio') { S.vista = 'inicio'; secInicial = ''; }
    document.querySelectorAll('.tab[data-vista]').forEach(t => { t.dataset.vista === S.vista ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current'); });
    pintarPersona();
    mostrar('app');
    const modInicial = secInicial && S.vista !== 'inicio' ? moduloDe(S.vista) : null;
    if (modInicial && typeof modInicial.irSeccion === 'function') {
      if (!modInicial.irSeccion(secInicial)) pintarTodo();
    } else {
      pintarTodo();
    }
    if (destino && destino.aviso) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    if (cambio) toast(`Ahora eres ${p.nombre} (${p.rolTxt})`);
    S.errorFijo = '';
    // Solo con personas de prueba se cargan o revisan los datos de ejemplo (una cuenta propia en modo real no pide entrar con Carolina Castillo).
    if (p.prueba) {
      try { const sembro = await nube.sembrar(false, p.rol); if (mia === S.sesion && sembro) toast('Listo: se cargaron los datos de prueba'); }
      catch (e) { if (mia === S.sesion) { S.errorFijo = nube.explicar(e); S.errorFijoSeVa = ['falta-sembrar', 'datos-viejos'].includes(e && e.code); error(S.errorFijo); } }
    }
    if (mia === S.sesion) {
      escucharTodo();
      if (enlaceIni && window.Inventario && typeof window.Inventario.abrirEnlace === 'function') {
        window.Inventario.abrirEnlace(enlaceIni.tipo, enlaceIni.id);
      }
      S.enlaceDirecto = null;
    }
    pintarAvisoActivar();
  }
  // Los arreglos dañados (null, texto, mapa o con elementos null) se vuelven arreglos de objetos para que nada se rompa.
  const objetos = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
  const LIMPIAR = {
    vehiculos: v => Object.assign({}, v, { historial: objetos(v.historial) }),
    reuniones: r => Object.assign({}, r, { historial: objetos(r.historial), faltan: Array.isArray(r.faltan) ? r.faltan.filter(x => typeof x === 'string') : [], correos: Array.isArray(r.correos) ? r.correos : [] }),
    necesidades: n => Object.assign({}, n, { items: objetos(n.items) })
  };
  const errorVisible = () => S.errorFijo || Object.values(S.erroresLectura || {})[0] || '';
  const detallePersona = d => S.persona?.real && ['admin', 'jefe'].includes(S.persona.rol) && window.Retiros
    ? window.Retiros.original(d) : d;
  function escucharTodo() {
    const fuentes = new Map(), originales = new WeakMap();
    let mapa, firmaAlias = null;
    const publicar = (col, filas) => {
      fuentes.set(col, filas);
      if (!mapa) return;
      S.datos[col] = ['usuarios', 'invitaciones', 'ajustesApp', 'codigos', 'plantillasRol', 'buzon'].includes(col)
        ? filas : filas.map(d => mapa.visible(d, col));
      S.llegaron.add(col);
    };
    S.oyentes.push(nube.escuchar('aliasRetiros', filas => {
      const firmaNueva = JSON.stringify(filas);
      if (firmaAlias === firmaNueva) return;
      firmaAlias = firmaNueva;
      const cambio = !!mapa;
      mapa = window.mapaRetiros(filas, originales);
      window.Retiros = mapa;
      if (cambio && !['admin', 'jefe'].includes(S.persona?.rol)) cerrarTodasLasHojas();
      fuentes.forEach((xs, col) => publicar(col, xs));
      pintarTodo();
    }, () => {
      mapa = window.Retiros = null;
      S.erroresLectura.aliasRetiros = 'No se pudieron verificar los retiros. Recarga la aplicación.';
      fuentes.forEach((_, col) => { S.datos[col] = []; });
      cerrarTodasLasHojas();
      pintarTodo();
      error(errorVisible());
    }));
    // Las personas, los códigos, las invitaciones y las plantillas de rol solo los lee el Administrador con cuenta propia (en la demo, el de prueba usa modo muestra en memoria).
    const p = S.persona, panel = p.real && p.rol === 'admin' ? ['usuarios', 'codigos', 'invitaciones', 'plantillasRol'] : [];
    // La bandeja de correos (Gmail de prueba) la leen la Jefe, el Administrador y la Administrativa encargada.
    if (p.rol === 'jefe' || p.rol === 'admin' || (p.rol === 'administrativo' && tieneExtra('encargada'))) panel.push('buzon');
    S.errBuzon = '';
    // Cada persona se suscribe solo a lo de los módulos que puede ver (las reglas de Firebase hacen lo mismo).
    const ve = m => permiso(m) !== 'no';
    // Funciones sueltas: sin la de «ve cantidades» solo se lee «disponibilidad» (Hay / No hay); sin la de «ve todos los carros» solo se lee lo del carro asignado.
    const deProyecto = permiso('inventario') === 'proyecto';
    const soloHayInv = !window.DEMO.funcionDe(p, 'veCantidades'), soloSuyoVeh = !window.DEMO.funcionDe(p, 'veTodosCarros');
    const veInfSem = ['jefe', 'gerente', 'admin'].includes(p.rol) || window.DEMO.funcionDe(p, 'informeSemanal');
    const cols = ['avisos', 'ajustesApp']
      .concat(ve('inventario') || ve('equipos') ? ['proyectos'] : [], veInfSem ? ['informesSemanales'] : [], ve('equipos') ? ['equipos', 'hojas', 'tareasEq'] : [], ve('inventario') ? ['compras', soloHayInv ? 'disponibilidad' : deProyecto ? 'existenciasProyecto' : 'articulos', 'solicitudes', 'kits'].concat(permiso('inventario') === 'jefe' ? ['disponibilidad'] : [], permiso('inventario') === 'pide' ? [] : ['movimientos'], (['compra', 'coordina', 'bodega', 'jefe', 'finanzas', 'gerente'].includes(permiso('inventario')) || p.rol === 'admin') ? ['proveedores'] : []) : [],
        ve('vehiculos') ? ['vehiculos', 'novedades', 'entregas', 'tanqueos', 'reservas'] : [], ve('reuniones') ? ['reuniones', 'necesidades'] : [], panel);
    // Quien solo pide material (cuenta propia o persona de prueba) solo puede leer SUS pedidos y compras (las reglas lo exigen): se piden filtrados por su correo
    // y, en una cuenta propia, también por su id de cuenta (lo que se pidió antes de que los pedidos llevaran el correo).
    const soloLoMio = permiso('inventario') === 'pide';
    // Quien solo reporta en Vehículos (el Conductor) lee SOLO lo de su carro (las reglas lo exigen, también para las personas de prueba): lo que lleva su correo.
    // Quien ve solo su sede (Transporte o Encargado de equipos sin el extra «todasSedes») lee filtrado por ['sede', miSede].
    const soloMiCarro = soloSuyoVeh, miCorreo = nube.correo(), miSede = window.DEMO.sedeDe(p);
    const soloSedeVeh = !soloMiCarro && window.DEMO.veSede(p, 'vehiculos') === 'propia';
    const soloSedeEq = window.DEMO.veSede(p, 'equipos') === 'propia';
    const donde = col => {
      if (soloMiCarro && ['vehiculos', 'novedades', 'entregas', 'tanqueos'].includes(col)) return ['conductorCorreo', miCorreo];
      if (soloSedeVeh && ['vehiculos', 'novedades', 'entregas', 'tanqueos'].includes(col)) return ['sede', miSede];
      if (soloSedeEq && ['equipos', 'hojas', 'tareasEq'].includes(col)) return ['sede', miSede];
      if (col === 'informesSemanales' && !['jefe', 'gerente', 'admin'].includes(p.rol)) return ['autor', miCorreo];
      return null;
    };
    // Las reglas comprueban al responsable actual, también al reasignar un proyecto.
    const registros = ['compras', 'solicitudes', 'movimientos'];
    let cancelar = [], firma = null;
    const detener = () => { cancelar.forEach(f => f()); cancelar = []; };
    if (deProyecto) S.oyentes.push(detener);
    function seguirProyectos(lista) {
      const codigos = lista.filter(x => x.coordinadorCorreo === miCorreo).map(x => x.codigo).sort();
      const clave = JSON.stringify(codigos);
      if (clave === firma) return;
      detener();
      firma = clave;
      registros.forEach(col => {
        fuentes.delete(col);
        S.datos[col] = [];
        S.llegaron.delete(col);
        const filtros = codigos.map(id => ['proyectoId', id]);
        if (col !== 'movimientos') {
          filtros.push(['pideCorreo', miCorreo]);
          if (p.real) filtros.push(['pideUid', nube.uid()]);
        }
        const partes = new Map();
        const juntar = () => {
          if (partes.size !== filtros.length) return;
          const filas = new Map();
          partes.forEach(xs => xs.forEach(x => filas.set(x.id, x)));
          publicar(col, [...filas.values()]);
          pintarLuego(col);
        };
        filtros.forEach((f, i) => cancelar.push(nube.escuchar(col, xs => {
          if (firma !== clave) return;
          partes.set(i, xs); juntar();
        }, e => {
          if (firma !== clave) return;
          partes.set(i, []); juntar(); error(nube.explicar(e));
        }, f)));
        juntar();
      });
    }
    const entradas = [];
    cols.forEach(col => {
      if (deProyecto && registros.includes(col)) { S.suscritas.add(col); return; }
      if (deProyecto && col === 'proyectos') { entradas.push({ col, parte: '', donde: ['coordinadorCorreo', miCorreo] }); return; }
      if (col === 'avisos') {
        entradas.push({ col, parte: 'personal', donde: ['paraCorreo', miCorreo] });
        if (!deProyecto) {
          const destinos = new Set([p.rol, 'todos', 'compras', 'coordcompras', 'asistente', 'equipos', 'soporte', 'carros']);
          destinos.forEach(rol => entradas.push({ col, parte: rol, donde: ['para', rol] }));
        }
        return;
      }
      if (soloMiCarro && col === 'reservas') entradas.push({ col, parte: 'pide', donde: ['pideCorreo', miCorreo] }, { col, parte: 'cond', donde: ['conductorCorreo', miCorreo] });
      else if (soloSedeVeh && col === 'reservas') entradas.push({ col, parte: 'sede', donde: ['sede', miSede] }, { col, parte: 'pide', donde: ['pideCorreo', miCorreo] });
      else if (soloLoMio && ['compras', 'solicitudes'].includes(col)) { entradas.push({ col, parte: 'correo', donde: ['pideCorreo', miCorreo] }); if (p.real) entradas.push({ col, parte: 'uid', donde: ['pideUid', nube.uid()] }); }
      else entradas.push({ col, parte: '', donde: donde(col) });
    });
    const partes = {};   // col -> { parte: lista que llegó }: una colección con varias listas solo se da por llegada cuando respondieron todas
    entradas.forEach(({ col, parte, donde: filtro }) => {
      S.suscritas.add(col);
      const nPartes = entradas.filter(e => e.col === col).length;
      S.oyentes.push(nube.escuchar(col, lista => {
        partes[col] = partes[col] || {}; partes[col][parte] = lista;
        if (Object.keys(partes[col]).length < nPartes) return;
        const todos = new Map(); Object.values(partes[col]).forEach(l => l.forEach(x => todos.set(x.id, x)));
        if (col === 'existenciasProyecto') S.datos.articulos = [...todos.values()];
        if (deProyecto && col === 'proyectos') seguirProyectos([...todos.values()]);
        publicar(col, Array.from(todos.values()).map(LIMPIAR[col] || (x => x)));
        // «Faltan los datos de prueba» se quita cuando llegan artículos. Un error de permiso al cargar o al leer
        // (por ejemplo, reglas sin pegar) se queda a la vista hasta recargar.
        if (S.errorFijo && S.errorFijoSeVa && (col === 'articulos' || col === 'disponibilidad') && todos.size) S.errorFijo = '';
        if (S.erroresLectura) delete S.erroresLectura[col];
        if (col === 'buzon') S.errBuzon = '';
        if (col !== 'avisos' || !$('avisoError').hidden) error(errorVisible());
        pintarLuego(col);
      }, e => {
        S.llegaron.add(col);   // así la pantalla deja de mostrar «cargando» y dice qué pasó
        // La bandeja dice su error dentro de Correos (por ejemplo, si todavía no se pegaron las reglas nuevas).
        if (col === 'buzon') { S.errBuzon = nube.explicar(e); pintarTodo(); return; }
        if (['usuarios', 'codigos', 'codigosDireccion', 'invitaciones', 'plantillasRol', 'ajustesApp'].includes(col)) return;
        S.erroresLectura = S.erroresLectura || {}; S.erroresLectura[col] = nube.explicar(e);
        error(errorVisible()); pintarTodo();
      }, filtro));
    });
    // Tarjeta «Automatizaciones» en Inicio: solo la Jefe y el Administrador leen estado/automatizaciones (allow get, sin list).
    if (['jefe', 'admin'].includes(p.rol) && typeof nube.escucharDoc === 'function') {
      S.suscritas.add('estadoAuto');
      S.oyentes.push(nube.escucharDoc('estado', 'automatizaciones', doc => {
        S.estadoAuto = doc;
        S.llegaron.add('estadoAuto');
        pintarLuego('estadoAuto');
      }, () => {
        S.estadoAuto = null;
        S.llegaron.add('estadoAuto');
        pintarLuego('estadoAuto');
      }));
    }
  }

  /* ---------- encabezado y persona ---------- */
  function pintarPersona() {
    const p = S.persona; if (!p) return;
    const sede = window.DEMO.sedeDe(p);
    const av = $('avatarTop'); av.className = 'avatar av-' + p.rol; av.textContent = iniciales(p.nombre);
    $('nombreTop').textContent = p.corto; $('rolTop').textContent = `${p.rolTxt} · ${sede}`;
    $('btnPersona').setAttribute('aria-label', `${p.nombre}, ${p.rolTxt}, ${sede}. Cambiar de persona`);
    // Las pestañas de los módulos sin permiso no se muestran.
    document.querySelectorAll('.tab[data-vista]').forEach(t => { const k = t.dataset.vista; t.hidden = k !== 'inicio' && !puedeVer(k); });
    MODULOS.forEach(m => {
      const el = $('perm' + m.k[0].toUpperCase() + m.k.slice(1));
      if (el) el.textContent = p.rol === 'gerente' ? 'Resumen del mes' : window.DEMO.PERMISO_TXT[permiso(m.k)];
    });
    if (window.Nav && window.Nav.repintar) window.Nav.repintar();
  }
  function abrirPersona() {
    const p = S.persona; if (!p) return;
    const sede = window.DEMO.sedeDe(p);
    $('personaLista').innerHTML = porUnidad(p.prueba ? p.correo : '', false);
    $('cuentaPropia').hidden = !p.real;
    if (p.real) $('cuentaPropiaTxt').textContent = `${p.nombre} · ${p.correo} · ${p.rolTxt} · ${sede}. Si tocas una persona de prueba, sales de tu cuenta.`;
    // El panel de cuentas es solo del Administrador (en la demo el de prueba entra en modo muestra).
    $('ajustesGente').hidden = !gestionaCuentas(p);
    if (!hayPrueba()) $('personaLista').innerHTML = '';
    $('permNombre').textContent = p.nombre;
    $('permTabla').innerHTML = `<div><span>Sede</span>${pill(sede, 's-disco')}</div>` +
      MODULOS.map(m => {
        const txt = p.rol === 'gerente' && puedeVer(m.k) ? 'Resumen del mes' : window.DEMO.PERMISO_TXT[permiso(m.k)];
        return `<div><span>${esH(m.n)}</span>${pill(txt, permiso(m.k) === 'no' ? 'none' : 's-disco')}</div>`;
      }).join('') +
      window.DEMO.EXTRAS.filter(e => tieneExtra(e.id)).map(e => `<div><span>Permiso extra</span>${pill(e.txt, 's-disco', 'check')}</div>`).join('') +
      (window.DEMO.funcionDe(p, 'informeSemanal') ? `<div><span>Reunión semanal</span>${pill('Da informe semanal', 's-disco', 'check')}</div>` : '');
    // Reiniciar los datos es para presentar: solo con la Jefe de prueba (no con cuentas propias).
    $('ajustesJefe').hidden = !(p.rol === 'jefe' && p.prueba);
    pintarAvisosTel();
    abrirHoja('shPersona');
  }

  /* ---------- ayuda de cada sección: qué hace, quién la ve y por qué (según la persona que tiene la sesión) ---------- */
  function textoAyuda(mod) {
    const p = S.persona, nv = permiso(mod), fn = id => window.DEMO.funcionDe(p, id), T = window.DEMO.PERMISO_TXT[nv] || nv, sede = window.DEMO.sedeDe(p);
    const por = `Lo ves así porque tu nivel en este módulo es «${p.rol === 'gerente' ? 'Resumen del mes' : T}»${p.rolTxt ? ` (${p.rolTxt} · ${sede})` : ''}.`;
    if (mod === 'vehiculos') {
      if (p.rol === 'gerente') {
        return ['Aquí ves el resumen del mes de los vehículos: cifras clave y gráfica sencilla de las 3 sedes.',
          'Si necesitas el detalle de un carro, un viaje o un gasto, pídeselo a la Jefe.',
          por];
      }
      if (p.rol === 'admin') {
        return ['Como Administrador ves todos los carros, novedades, tanqueos, salidas y reportes de las 3 sedes solo para revisar y ayudar (sin botones de registrar ni aprobar).', por];
      }
      const solo = !fn('veTodosCarros'), todas = window.DEMO.veSede(p, 'vehiculos') === 'todas';
      return [nv === 'reporta' ? 'Aquí manejas tu carro: reportas novedades con foto, registras tanqueos y la salida y la llegada, y miras tu resumen (sin costos en pesos).'
          : nv === 'autoriza' ? `Aquí revisas las novedades, los documentos y los mantenimientos de los carros, apruebas los pedidos de carro y asignas el conductor (cada conductor tiene un solo carro). ${fn('registraSalidas') ? 'El Administrador te dio la función de registrar salidas y llegadas de cualquier carro.' : 'La salida y la llegada las registra el Conductor de ese carro (Transporte aprueba y no las registra).'}`
          : nv === 'jefe' ? 'Aquí ves el detalle de los carros, novedades, tanqueos, documentos y reportes de las 3 sedes, revisas novedades y apruebas pedidos de carro (el día a día lo registran Transporte y los Conductores).'
          : 'Aquí ves el estado de los carros, sus novedades, tanqueos y reportes, sin botones de trabajo.',
        solo ? 'Solo ves lo del carro que tienes asignado (sus novedades, tanqueos y salidas) y, si no tienes carro, la lista queda vacía hasta que Transporte te lo asigne. Lo hace cumplir Firebase, no solo la pantalla.'
          : todas ? 'Sedes: ves las 3 sedes (Bogotá, Riohacha y Guamal), puedes filtrar por sede y agrupar por carro o por conductor. Transporte sin el extra «Ve las 3 sedes» ve solo su sede; el Conductor ve solo su carro.'
          : `Sedes: ves solo los carros, novedades, tanqueos, salidas y reservas de tu sede (${sede}). Quien tiene el extra «Ve las 3 sedes», la Jefe, Gerente, el Administrador y Consulta ven las 3 sedes. Lo hace cumplir Firebase, no solo la pantalla.`,
        solo ? `Solo ves tu carro porque ${nv === 'reporta' ? 'eres conductor' : 'el Administrador te quitó la función «Ve todos los carros»'}.` : por];
    }
    if (mod === 'inventario') {
      if (p.rol === 'gerente') {
        return ['Aquí ves el resumen del mes de la bodega y las compras, y puedes pedir material o compras.',
          tieneExtra('general') ? 'Como Gerente general también autorizas las compras grandes que pasan del monto. Si necesitas el detalle de movimientos o facturas, pídeselo a la Jefe.'
            : 'Si necesitas el detalle de movimientos, bodegas o facturas, pídeselo a la Jefe.',
          por];
      }
      if (p.rol === 'admin') {
        return ['Como Administrador ves las 3 bodegas, los pedidos y las compras solo para revisar y ayudar (sin botones de registrar ni aprobar).', por];
      }
      const hay = !fn('veCantidades'), compras = fn('pideCompra');
      return [nv === 'pide' ? 'Aquí pides material a la bodega y sigues tus pedidos.'
          : nv === 'bodega' ? 'Aquí manejas la bodega: entradas, salidas, traslados, conteos, entrega de pedidos y recibo de compras.'
          : nv === 'jefe' ? 'Aquí ves a detalle las 3 bodegas, movimientos, pedidos, compras, informes y el Cuadre, y apruebas o revisas lo que corresponde (el manejo diario de la bodega lo hace Bodega).'
          : 'Aquí ves la bodega, los pedidos y las compras según tu nivel.',
        hay ? `De cada artículo ves solo «Hay» o «No hay». No ves cantidades porque tu nivel es «${T}»: las ven quienes manejan el inventario (o a quien el Administrador le dé la función «Ve las cantidades de la bodega»).`
          : `Ves las 3 bodegas (Riohacha, Guamal y Bogotá) con sus cantidades, mínimos y máximos.${nv === 'bodega' ? ` La app abre filtrada en tu sede (${sede}) y puedes cambiar a «Todas las bodegas».` : ''}`,
        compras ? 'Puedes pedir compras; las autoriza la Coordinadora de compras (y el Gerente general si pasan del monto).' : 'Pides MATERIAL a la bodega. Las compras las piden los Gerentes, Bodega, Compras y la Coordinadora (o quien tenga la función «Puede pedir compras»).'];
    }
    if (mod === 'equipos') {
      if (p.rol === 'gerente') {
        return ['Aquí ves el resumen del mes de los equipos: cifras clave y gráfica sencilla de las 3 sedes.',
          'Si necesitas el detalle de un equipo o un acta, pídeselo a la Jefe.',
          por];
      }
      if (p.rol === 'admin') {
        return ['Como Administrador ves los equipos, actas y tareas de las 3 sedes solo para revisar y ayudar (sin botones de entregar, recibir ni aprobar).', por];
      }
      const todas = window.DEMO.veSede(p, 'equipos') === 'todas';
      return ['Aquí se llevan los equipos (computadores, celulares): entregas y devoluciones con acta firmada, mantenimiento, backup, bajas y verificación.',
        todas ? 'Sedes: ves los equipos, actas y tareas de las 3 sedes (Bogotá, Riohacha y Guamal) y puedes filtrar por sede. El Encargado sin el extra «Ve las 3 sedes» ve solo su sede.'
          : `Sedes: ves y manejas solo los equipos, actas y tareas de tu sede (${sede}). Soporte, la Jefe, Gerente, el Administrador y quien tenga el extra «Ve las 3 sedes» ven las 3 sedes. Lo hace cumplir Firebase.`,
        `${por} ${nv === 'encargado' ? 'Puedes entregar, recibir y registrar mantenimientos.' : nv === 'jefe' ? 'Ves todo con detalle, revisas actas y apruebas bajas (las entregas y mantenimientos los hace el Encargado de equipos).' : nv === 'soporte' ? 'Recibes los registros y sigues las entregas.' : 'Solo miras: no hay botones de trabajo.'}`];
    }
    if (p.rol === 'gerente') {
      return ['Aquí ves el resumen del mes de las reuniones con comunidades.',
        'Si necesitas el detalle de una reunión o sus tareas, pídeselo a la Jefe.',
        por];
    }
    if (p.rol === 'admin') {
      return ['Como Administrador ves todas las reuniones y sus necesidades solo para revisar y ayudar (sin botones de registrar ni autorizar).', por];
    }
    return ['Aquí se ven las reuniones que llegan por correo y lo que cada rol tiene que hacer: comida, carros, logística, asistencia y acta.', por, nv === 'jefe' ? 'Como Jefe ves todas las reuniones, revisas los informes y autorizas lo que necesita cada reunión.' : 'Solo ves y haces lo que le toca a tu rol; lo demás es de otras personas.'];
  }
  function abrirAyuda(mod) {
    if (!S.persona || !MODULOS.some(m => m.k === mod)) return;
    $('shAyudaT').textContent = `Ayuda: ${MODULOS.find(m => m.k === mod).n}`;
    $('ayudaCuerpo').innerHTML = textoAyuda(mod).map(t => `<p>${esH(t)}</p>`).join('');
    abrirHoja('shAyuda');
  }

  /* ---------- avisos al teléfono ---------- */
  const TXT_PUSH = {
    'no-soportado': 'Este navegador no permite avisos. Usa Chrome en Android o en el computador.',
    'sin-configurar': 'Los avisos al teléfono todavía no están conectados (falta el servidor de avisos). Mientras tanto llegan a la campana.',
    'necesita-instalar': 'En iPhone primero instala la app: toca Compartir, luego Agregar a inicio, y ábrela desde el ícono.',
    'negado': 'Los avisos están bloqueados en este navegador. Actívalos en los ajustes, en Notificaciones de este sitio.',
    'activo': 'Activos: a este teléfono le llega lo que le toca a',
    'inactivo': 'Apagados: lo que te toque solo llega a la campana de la app.'
  };
  const estadoPush = () => (window.Push ? Push.estado() : 'no-soportado');
  function pintarAvisosTel() {
    const e = estadoPush(), p = S.persona;
    $('avisosTelTxt').textContent = e === 'activo' ? `${TXT_PUSH.activo} ${p.nombre}.` : TXT_PUSH[e] || '';
    $('avisosTelBtns').innerHTML = e === 'inactivo' ? `<button class="btn small primary" type="button" data-push="activar">${ico('campana')}Activar avisos</button>`
      : e === 'activo' ? `<button class="btn small" type="button" data-push="probar">${ico('enviar')}Mandarme uno de prueba</button><button class="btn small ghost" type="button" data-push="apagar">${ico('campanaNo')}Apagar</button>` : '';
  }
  function pintarAvisoActivar() {
    let oculto = false; try { oculto = localStorage.getItem('demo_avisos_no') === '1'; } catch (e) {}
    $('avisoActivar').hidden = !S.persona || oculto || estadoPush() !== 'inactivo';
  }
  async function accionPush(que, boton) {
    if (boton) boton.disabled = true;
    try {
      if (que === 'activar') {
        const r = await Push.activar(S.persona.rol);
        toast(r.ok ? 'Listo: avisos activados en este teléfono' : r.motivo);
      } else if (que === 'apagar') {
        const r = await Push.desactivar(); toast(r.ok ? 'Avisos apagados en este teléfono' : r.motivo);
      } else if (que === 'probar') {
        const r = await Push.enviar('yo', { titulo: 'Aviso de prueba', texto: `Así le llega un aviso a ${S.persona.nombre}.`, url: './', etiqueta: 'prueba' });
        toast(r.ok && r.enviados ? 'Listo: aviso de prueba enviado' : 'No se pudo mandar el aviso de prueba. Revisa la conexión del servidor de avisos.');
      }
    } finally { if (boton) boton.disabled = false; pintarAvisosTel(); pintarAvisoActivar(); }
  }

  /* ---------- vistas ---------- */
  function irA(vista, sec) {
    if (!VISTAS[vista]) return;
    if (vista !== 'inicio' && !puedeVer(vista)) { toast(`${S.persona.nombre} no tiene permiso para ${MODULOS.find(m => m.k === vista).n}`); return; }
    S.vista = vista;
    const enMod = vista !== 'inicio';
    Object.entries(VISTAS).forEach(([k, id]) => { $(id).hidden = k !== vista; });
    $('tabs').hidden = enMod;
    if ($('barraMod')) $('barraMod').hidden = !enMod;
    document.querySelectorAll('.tab[data-vista]').forEach(t => { t.dataset.vista === vista ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current'); });
    UI.entrar($(VISTAS[vista]));
    window.scrollTo(0, 0);
    const mod = sec && vista !== 'inicio' ? moduloDe(vista) : null;
    if (mod && typeof mod.irSeccion === 'function') {
      if (!mod.irSeccion(sec)) pintarTodo();
    } else {
      pintarTodo();
    }
  }
  const cargando = col => S.suscritas.has(col) && !S.llegaron.has(col);
  /** Tocar una notificación con la app ya abierta (llega por mensaje del sw.js o porque cambió el # de la dirección): abre ese módulo o sección. */
  function abrirDesdeAviso(url) {
    if (!S.persona) return;
    let destino;
    try { destino = leerHash(new URL(url || location.href, location.href).hash); } catch (e) { return; }
    if (!destino) return;
    if (destino.tipo && destino.id) {
      if (!puedeVer('inventario')) {
        if (window.Inventario && typeof window.Inventario.abrirEnlace === 'function') window.Inventario.abrirEnlace(destino.tipo, destino.id);
        return;
      }
      S.enlaceDirecto = { tipo: destino.tipo, id: destino.id };
      irA('inventario', destino.sec);
      if (window.Inventario && typeof window.Inventario.abrirEnlace === 'function') window.Inventario.abrirEnlace(destino.tipo, destino.id);
      S.enlaceDirecto = null;
      return;
    }
    if (destino.vista !== 'inicio' && !puedeVer(destino.vista)) return;
    irA(destino.vista, destino.sec);
    if (destino.aviso) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* sin limpiar la dirección */ }
    }
  }
  window.addEventListener('hashchange', () => abrirDesdeAviso(location.href));
  try { if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.tipo === 'abrir') abrirDesdeAviso(e.data.url); }); } catch (e) { /* sin service worker */ }

  // Cuenta lo pendiente de cada módulo para la persona que tiene la sesión.
  function pendientes() {
    const d = S.datos, p = S.persona, rol = p ? p.rol : '';
    const inv = window.Inventario.resumen(rol);
    const veh = window.Vehiculos.resumen();
    const eq = window.Equipos.resumen();
    const docsPorVencer = veh.docs, novedades = veh.novedades;
    const reu = window.Reuniones.resumen();
    const recibidos = d.equipos.filter(e => e.estado === 'recibido').length;
    const proximas = d.reuniones.filter(r => r.estado === 'programada' || r.estado === 'reprogramada').length;
    return { inv, reu, veh, eq, docsPorVencer, novedades, recibidos, proximas };
  }

  const CIFRAS_GERENTE = {
    inventario: ['compras', 'salidas', 'agotados', 'pedidos'],
    vehiculos: ['costo', 'salidas', 'novedades', 'documentos'],
    equipos: ['actas', 'mttos', 'recibidos', 'tareasVenc'],
    reuniones: ['realizadas', 'comunidades', 'programadas', 'actasFaltan']
  };
  function resumenCuentasAdmin() {
    if (S.persona && S.persona.prueba && window.Gente && typeof window.Gente.resumenMuestra === 'function') {
      try { return window.Gente.resumenMuestra(); } catch (e) {}
    }
    const us = Array.isArray(S.datos.usuarios) ? S.datos.usuarios : [];
    const invs = Array.isArray(S.datos.invitaciones) ? S.datos.invitaciones : [];
    return {
      activas: us.filter(u => u && u.activo === true).length,
      pausadas: us.filter(u => u && !u.retirado && u.activo !== true).length,
      sinCambiar: us.filter(u => u && u.activo === true && u.debeCambiarClave === true).length,
      invSinUsar: invs.length
    };
  }
  function pintarResumenGerente(box) {
    if (!box) return;
    const p = S.persona;
    const esGer = !!(p && p.rol === 'gerente');
    box.hidden = !esGer;
    if (!esGer) { UI.poner(box, ''); return; }
    const per = window.Informes ? window.Informes.periodo('mes') : null;
    const sub = per ? `${per.etiqueta} · cifras clave por módulo` : 'Cifras clave del mes por módulo';
    const cab = `<div class="pan-cab"><h3 class="pan-titulo" id="gerResumenT">Resumen del mes</h3><p class="meta">${esH(sub)}</p></div>`;
    const carg = ['equipos', 'compras', 'articulos', 'existenciasProyecto', 'disponibilidad', 'solicitudes', 'vehiculos', 'reuniones'].some(cargando);
    if (carg) {
      UI.poner(box, `<section class="ger-res" aria-labelledby="gerResumenT">${cab}${UI.esqueleto(2, false, 'fila')}</section>`);
      return;
    }
    const fmt = (val, tipo) => (window.Informes && typeof window.Informes.formatoValor === 'function'
      ? window.Informes.formatoValor(val, tipo)
      : (val == null ? '—' : String(val)));
    const bloques = MODULOS.filter(m => puedeVer(m.k)).map(m => {
      const obj = moduloDe(m.k);
      let inf = null;
      if (obj && typeof obj.informe === 'function' && per) {
        try { inf = obj.informe({ periodo: per, sede: 'Todas' }); } catch (e) { inf = null; }
      }
      const todasC = (inf && Array.isArray(inf.cifras)) ? inf.cifras : [];
      const pref = CIFRAS_GERENTE[m.k] || [];
      const elegidas = [];
      pref.forEach(k => { const c = todasC.find(x => x && x.k === k); if (c) elegidas.push(c); });
      todasC.forEach(c => { if (elegidas.length < 4 && c && !elegidas.includes(c)) elegidas.push(c); });
      const tarjetas = elegidas.slice(0, 4).map(c => {
        const sem = c.semaforo === 'rojo' ? 'sem-rojo' : c.semaforo === 'naranja' ? 'sem-naranja' : 'sem-verde';
        const exp = c.explicacion || c.detalle || '';
        return `<div class="ger-cifra ${sem}">
          <span class="ger-cifra-t">${esH(c.t || '')}</span>
          <span class="ger-cifra-v">${esH(fmt(c.valor, c.formato))}</span>
          ${exp ? `<p class="ger-cifra-exp">${esH(exp)}</p>` : ''}
        </div>`;
      }).join('');
      return `<div class="card ger-mod">
        <div class="ger-mod-cab">
          <div class="ger-mod-t"><span class="pan-mod-ico" aria-hidden="true">${ico(m.ico)}</span><h4>${esH(m.n)}</h4></div>
          <button type="button" class="pan-ver" data-ger-mod="${esH(m.k)}">Ver resumen</button>
        </div>
        ${tarjetas ? `<div class="ger-cifras">${tarjetas}</div>` : '<p class="meta">Sin datos registrados este mes.</p>'}
      </div>`;
    }).join('');
    UI.poner(box, `<section class="ger-res" aria-labelledby="gerResumenT">${cab}${bloques}</section>`);
  }
  function textoModuloInicio(m, p) {
    if (p.rol === 'gerente') {
      if (m.k === 'inventario') return tieneExtra('general') ? 'Resumen del mes, pedir material o compras y autorizar compras grandes' : 'Resumen del mes y pedir material o compras';
      return `Resumen del mes de ${m.n.toLowerCase()}`;
    }
    if (m.k === 'vehiculos' && permiso('vehiculos') === 'reporta') return 'Tu carro: novedades, tanqueos, salida y llegada';
    return m.txt;
  }

  const FUNCIONES_AUTO = [
    ['enviarCorreos', 'Envío de correos'],
    ['recordatoriosDiarios', 'Recordatorios diarios'],
    ['resumenSemanal', 'Resumen semanal'],
    ['alertaPresupuesto', 'Alerta de presupuesto'],
    ['copiarASheets', 'Copia a Google Sheets'],
    ['archivarFotos', 'Archivar fotos']
  ];
  const MINUTOS_SIN_CORREOS = 30;
  const relojAuto = new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  function avisoAuto() {
    if (!['jefe', 'admin'].includes(S.persona?.rol)) return null;
    const en = S.estadoAuto?.corridas?.enviarCorreos?.en;
    const ultima = Date.parse(en);
    const ahora = Date.now();
    if (!Number.isFinite(ultima) || ahora - ultima <= MINUTOS_SIN_CORREOS * 60000) return null;
    const partes = ms => Object.fromEntries(relojAuto.formatToParts(ms).map(p => [p.type, p.value]));
    const { weekday, hour } = partes(ahora);
    if (weekday.startsWith('dom') || +hour < 6 || +hour >= 20) return null;
    const hora = partes(ultima);
    return {
      id: 'estado/automatizaciones/' + en, modulo: 'inicio', en,
      titulo: 'Correos de la app detenidos',
      texto: `Los avisos no salen desde las ${hora.hour}:${hora.minute}. Revisa que el PC y n8n estén prendidos.`,
      leido: S.avisoAutoVisto === en ? { [yo()]: true } : {}
    };
  }

  // El atraso puede empezar mientras Inicio ya está abierto, aunque Firestore no reciba nada.
  let ultimoAvisoAuto;
  window.setInterval(() => {
    const id = avisoAuto()?.id;
    if (id === ultimoAvisoAuto) return;
    if (S.persona) {
      pintarAvisos();
      if (S.vista === 'inicio') pintarAutomatizaciones($('inicioAuto'));
    }
  }, 15000);

  function pintarAutomatizaciones(box) {
    if (!box) return;
    const p = S.persona;
    const ver = !!(p && ['jefe', 'admin'].includes(p.rol));
    box.hidden = !ver;
    if (!ver) { UI.poner(box, ''); return; }
    if (cargando('estadoAuto')) {
      UI.poner(box, `<div class="section-label">Automatizaciones</div>${UI.esqueleto(1, false, 'fila')}`);
      return;
    }
    const est = S.estadoAuto;
    if (!est) {
      UI.poner(box, `<div class="section-label">Automatizaciones</div>
        <div class="card auto-card">
          <div class="auto-cab"><b>Automatizaciones</b>${pill('Sin conectar', 'none')}</div>
          <p class="meta">Todavía no se ha conectado el robot de correos (ver la guía).</p>
        </div>`);
      return;
    }
    const pend = Number(est.correosPendientes) || 0;
    const envHoy = Number(est.correosEnviadosHoy) || 0;
    const errs = Number(est.correosError) || 0;
    const corridas = (est.corridas && typeof est.corridas === 'object') ? est.corridas : {};
    const filas = FUNCIONES_AUTO.map(([k, nom]) => {
      const c = corridas[k];
      if (!c || typeof c !== 'object') {
        return `<li class="auto-it"><span class="auto-nom"><b>${esH(nom)}</b></span><span class="meta">Sin corridas todavía</span></li>`;
      }
      const okRun = c.estado !== 'error';
      const cuando = c.en ? `${fechaHora(c.en)} (${hace(c.en)})` : '';
      const det = [cuando, c.detalle, k === 'archivarFotos' && Number.isFinite(c.pendientesBytes)
        ? `Fotos en Firestore ≈ ${(c.pendientesBytes / 1048576).toFixed(2)} MiB${c.parcial ? ' (parcial)' : ''}` : ''].filter(Boolean).join(' · ');
      return `<li class="auto-it">
        <span class="auto-nom"><b>${esH(nom)}</b>${pill(okRun ? 'OK' : 'Error', okRun ? 's-disco' : 's-peligro')}</span>
        ${det ? `<span class="meta">${esH(det)}</span>` : ''}
      </li>`;
    }).join('');
    const hayErr = errs > 0 || !!est.ultimoError;
    const alerta = avisoAuto();
    UI.poner(box, `<div class="section-label">Automatizaciones</div>
      <div class="card auto-card${alerta ? ' st-peligro' : ''}">
        <div class="auto-cab">
          <b>Automatizaciones</b>
          ${pill(alerta ? 'Avisos detenidos' : hayErr ? 'Revisar errores' : 'Conectado', alerta || hayErr ? 's-peligro' : 's-disco')}
        </div>
        ${alerta ? `<div class="aviso peligro" role="status"><span>${esH(alerta.texto)}</span></div>` : ''}
        <div class="auto-cifras">
          <div class="auto-cifra"><span class="meta">Pendientes</span><b>${pend}</b></div>
          <div class="auto-cifra"><span class="meta">Enviados hoy</span><b>${envHoy}</b></div>
          <div class="auto-cifra"><span class="meta">Con error</span><b${errs ? ' class="err-txt"' : ''}>${errs}</b></div>
        </div>
        ${est.ultimoError ? `<div class="aviso warn"><span><b>Último error:</b> ${esH(est.ultimoError)}</span></div>` : ''}
        <ul class="auto-lista">${filas}</ul>
        ${est.actualizadoEn ? `<p class="meta">Última actualización: ${esH(fechaHora(est.actualizadoEn))}</p>` : ''}
      </div>`);
  }

  function pintarInicio() {
    const p = S.persona; if (!p) return;
    $('tInicio').textContent = `Hola, ${p.nombre.split(' ')[0]}`;
    $('inicioSub').textContent = (p.cargo && p.cargo !== p.rolTxt ? `${p.cargo} · ${p.rolTxt}` : p.rolTxt) + ` · ${window.DEMO.sedeDe(p)}`;
    const fecha = $('inicioFecha');
    fecha.dateTime = hoyISO();
    fecha.textContent = new Date().toLocaleDateString('es-CO', { dateStyle: 'full' });
    const sum = $('sumInicio'), pendT = $('pendT');
    let todas = [];
    let algoCargando;
    if (p.rol === 'admin') {
      const cta = resumenCuentasAdmin();
      todas = [
        { mod: 'gente', k: 'a-act', n: cta.activas, lbl: 'Cuentas activas', icono: 'grupo', tono: 'disco' },
        { mod: 'gente', k: 'a-pau', n: cta.pausadas, lbl: 'Cuentas pausadas', icono: 'candado', tono: cta.pausadas ? 'peligro' : 'listo' },
        { mod: 'gente', k: 'a-cla', n: cta.sinCambiar, lbl: 'Falta cambiar clave', icono: 'llave', tono: cta.sinCambiar ? 'org' : 'disco' },
        { mod: 'gente', k: 'a-inv', n: cta.invSinUsar, lbl: 'Invitaciones sin usar', icono: 'correo', tono: 'listo' }
      ];
      algoCargando = p.real && (cargando('usuarios') || cargando('invitaciones'));
      if (pendT) { pendT.textContent = 'Cuentas y accesos'; pendT.hidden = false; }
    } else if (p.rol === 'gerente') {
      const n = pendientes();
      if (puedeVer('inventario') && tieneExtra('general')) {
        todas = [{ mod: 'inventario', k: 'i-aut', n: n.inv.porAutorizarMias, lbl: 'Compras que te toca autorizar', icono: 'carrito', tono: 'org' }];
      }
      algoCargando = todas.length > 0 && ['compras', 'articulos', 'existenciasProyecto', 'disponibilidad', 'solicitudes'].some(cargando);
      if (pendT) { pendT.textContent = 'Por autorizar'; pendT.hidden = !todas.length; }
    } else {
      const n = pendientes();
      todas = [
        { mod: 'inventario', k: 'i-bod', n: n.inv.faltan, lbl: 'Artículos agotados o bajos', icono: 'caja', tono: 'peligro', roles: () => ['jefe', 'bodega', 'coordina', 'ver'].includes(permiso('inventario')) },
        { mod: 'inventario', k: 'i-ent', n: n.inv.porEntregar, lbl: 'Pedidos de material por entregar', icono: 'entrega', tono: 'listo', roles: () => ['jefe', 'bodega'].includes(permiso('inventario')) },
        { mod: 'inventario', k: 'i-proy', n: n.inv.porConfirmar, lbl: 'Compras por confirmar del proyecto', icono: 'carrito', tono: 'org', roles: () => permiso('inventario') === 'proyecto' },
        { mod: 'inventario', k: 'i-cot', n: n.inv.porCotizar, lbl: 'Compras por cotizar', icono: 'carrito', tono: 'org', roles: () => permiso('inventario') === 'compra' || (permiso('inventario') === 'bodega' && tieneExtra('compra')) },
        { mod: 'inventario', k: 'i-aut', n: n.inv.porAutorizarMias, lbl: 'Compras que te toca autorizar', icono: 'carrito', tono: 'org', roles: () => n.inv.primeraFirma },
        { mod: 'inventario', k: 'i-com', n: n.inv.porComprar, lbl: 'Compras autorizadas por hacer', icono: 'carrito', tono: 'listo', roles: () => permiso('inventario') === 'compra' || (permiso('inventario') === 'bodega' && tieneExtra('compra')) },
        { mod: 'inventario', k: 'i-cur', n: n.inv.enCurso, lbl: 'Compras en curso', icono: 'carrito', tono: 'listo', roles: () => ['coordina', 'finanzas', 'ver'].includes(permiso('inventario')) },
        { mod: 'inventario', k: 'i-sin', n: n.inv.sinAutorizar, lbl: 'Compras sin autorizar', icono: 'aviso', tono: 'peligro', roles: () => ['jefe', 'coordina', 'compra', 'finanzas', 'ver'].includes(permiso('inventario')) },
        { mod: 'inventario', k: 'i-mis', n: n.inv.misPedidos, lbl: 'Tus pedidos de material en espera', icono: 'caja', tono: 'listo', roles: () => ['pide', 'finanzas'].includes(permiso('inventario')) },
        { mod: 'vehiculos', k: 'i-nov', n: n.novedades, lbl: 'Novedades de carros sin revisar', icono: 'carro', tono: 'org', roles: () => ['jefe', 'autoriza'].includes(permiso('vehiculos')) },
        { mod: 'vehiculos', k: 'i-via', n: n.veh.mias, lbl: 'Viajes por registrar', icono: 'llave', tono: 'listo', roles: () => permiso('vehiculos') === 'reporta' },
        { mod: 'vehiculos', k: 'i-doc', n: n.docsPorVencer, lbl: 'SOAT o técnico-mecánica por vencer o vencidos', icono: 'calendario', tono: 'peligro', roles: () => ['jefe', 'autoriza', 'ver'].includes(permiso('vehiculos')) },
        { mod: 'reuniones', k: 'i-reu', n: n.reu.conPend, lbl: 'Reuniones con algo pendiente', icono: 'reunion', tono: 'org', roles: () => permiso('reuniones') === 'jefe' },
        { mod: 'reuniones', k: 'i-act', n: n.reu.actas, lbl: 'Actas por registrar', icono: 'hojas', tono: 'peligro', roles: () => ['jefe', 'actas'].includes(permiso('reuniones')) },
        { mod: 'reuniones', k: 'i-rmi', n: n.reu.mias, lbl: 'Tareas de reuniones para ti', icono: 'reunion', tono: 'listo', roles: () => ['informa', 'asiste', 'logistica'].includes(permiso('reuniones')) },
        { mod: 'reuniones', k: 'i-prox', n: n.reu.proximas, lbl: 'Próximas reuniones', icono: 'calendario', tono: 'listo', roles: () => ['ver', 'logistica', 'asiste', 'actas'].includes(permiso('reuniones')) && p.rol !== 'conductor' },
        { mod: 'equipos', k: 'i-rec', n: n.recibidos, lbl: 'Equipos en Recibidos', icono: 'recibidos', tono: 'listo', roles: () => ['jefe', 'encargado'].includes(permiso('equipos')) },
        { mod: 'equipos', k: 'i-eac', n: n.eq.actas, lbl: 'Actas de equipos por revisar', icono: 'hojas', tono: 'org', roles: () => ['jefe', 'soporte', 'ver'].includes(permiso('equipos')) },
        { mod: 'equipos', k: 'i-eta', n: n.eq.tareas, lbl: 'Mantenimientos y backups programados', icono: 'mantenimiento', tono: n.eq.atrasadas ? 'peligro' : 'listo', roles: () => ['encargado', 'soporte'].includes(permiso('equipos')) }
      ].filter(c => (typeof c.roles === 'function' ? c.roles() : c.roles.includes(p.rol)) && puedeVer(c.mod));
      algoCargando = ['equipos', 'compras', 'articulos', 'existenciasProyecto', 'disponibilidad', 'solicitudes', 'vehiculos', 'reuniones'].some(cargando);
      if (pendT) { pendT.textContent = 'Lo pendiente'; pendT.hidden = !todas.length; }
    }
    sum.hidden = !todas.length;
    sum.className = 'summary' + (todas.length === 2 || todas.length === 4 ? ' dos' : '');
    sum.innerHTML = !todas.length ? '' : (algoCargando ? UI.esqueletoCifras(todas.length) : todas.map(c => UI.cifra({ k: c.k, n: c.n, lbl: c.lbl, icono: c.icono, tono: c.tono, filtro: c.mod, activo: false })).join(''));
    if (todas.length) UI.contar(sum);
    const boxAdmin = $('inicioAdmin');
    if (boxAdmin) {
      const verAdmin = gestionaCuentas(p);
      boxAdmin.hidden = !verAdmin;
      UI.poner(boxAdmin, verAdmin ? `<div class="section-label">Administración de cuentas</div>
        <button type="button" class="card clic inf-general-card" id="btnInicioGente" data-accion="abrir-gente">
          <span class="ico">${ico('llave')}</span>
          <span class="ig-t"><b>Personas y permisos</b><span class="meta">Crea cuentas con clave temporal, cambia roles, permisos o sedes y pausa o reactiva el acceso${p.prueba ? ' (modo demo)' : ''}</span></span>
          <span class="ig-ir" aria-hidden="true">${ico('flecha')}</span>
        </button>` : '');
    }
    pintarResumenGerente($('inicioGerente'));
    if (window.Panorama && $('inicioPanorama')) window.Panorama.pintar($('inicioPanorama'));
    const boxInf = $('inicioInforme');
    if (boxInf) {
      const verInf = puedeInformeGeneral();
      boxInf.hidden = !verInf;
      const subInf = p.rol === 'gerente'
        ? 'Vehículos, Inventario, Equipos, Reuniones y Coordinadores en un solo informe (ver y descargar en PDF)'
        : 'Vehículos, Inventario, Equipos, Reuniones y Coordinadores en un solo informe (ver, PDF y Excel)';
      UI.poner(boxInf, verInf ? `<div class="section-label">Reunión de los miércoles</div>
        <button type="button" class="card clic inf-general-card" id="btnInformeGeneral" data-accion="informe-general">
          <span class="ico">${ico('hojas')}</span>
          <span class="ig-t"><b>Informe para la reunión del miércoles</b><span class="meta">${esH(subInf)}</span></span>
          <span class="ig-ir" aria-hidden="true">${ico('flecha')}</span>
        </button>${window.Semanal ? window.Semanal.htmlTarjetaDireccion() : ''}` : '');
    }
    const boxMiInf = $('inicioMiInforme');
    if (boxMiInf) {
      const htmlMi = window.Semanal ? window.Semanal.htmlTarjetaInicio() : '';
      boxMiInf.hidden = !htmlMi;
      UI.poner(boxMiInf, htmlMi);
    }
    pintarAutomatizaciones($('inicioAuto'));
    // En Inicio salen SOLO los módulos que la persona puede usar (lo que no puede usar no se muestra: ni tarjeta con candado ni aviso de «sin permiso»).
    UI.poner($('modulosLista'), MODULOS.filter(m => puedeVer(m.k)).map(m => `<button type="button" class="card modulo" data-ir="${m.k}">
        <span class="ico">${ico(m.ico)}</span><b>${esH(m.n)}</b>
        <span class="meta">${esH(textoModuloInicio(m, p))}</span>
        ${pill(p.rol === 'gerente' ? 'Resumen del mes' : window.DEMO.PERMISO_TXT[permiso(m.k)], 's-disco')}
      </button>`).join(''));
  }

  /** Tablero con filtro: al tocar una cifra filtra la lista; tocarla otra vez quita el filtro. */
  // Colecciones de las que sale cada tablero: mientras no lleguen, se muestran cuadritos fantasma y no un «0» falso.
  const COLS_MOD = { equipos: ['equipos', 'hojas', 'tareasEq'], inventario: ['articulos', 'existenciasProyecto', 'disponibilidad', 'compras', 'solicitudes'], vehiculos: ['vehiculos', 'novedades', 'entregas', 'tanqueos', 'reservas'], reuniones: ['reuniones', 'necesidades'] };
  function tablero(mod, cifras) {
    const el = $('sum' + mod[0].toUpperCase() + mod.slice(1));
    el.className = 'summary' + (cifras.length === 2 || cifras.length === 4 ? ' dos' : '');
    if ((COLS_MOD[mod] || []).some(cargando)) { el.innerHTML = UI.esqueletoCifras(cifras.length); el.dataset.mod = mod; return; }
    const enfocada = el.contains(document.activeElement) ? document.activeElement.dataset.filtro : null;
    el.innerHTML = cifras.map(c => UI.cifra(Object.assign({ activo: S.filtro[mod] === c.filtro }, c))).join('');
    if (enfocada != null) { const b = el.querySelector(`[data-filtro="${CSS.escape(enfocada)}"]`); if (b) b.focus({ preventScroll: true }); }
    el.dataset.mod = mod;
    UI.contar(el);
  }
  /* ---------- avisos (campana) ---------- */
  const misAvisos = (alerta = avisoAuto()) => {
    const rol = S.persona ? S.persona.rol : '';
    // Los avisos van al rol y también a quien la Jefe le dio nivel de trabajo en ese módulo (y nunca de módulos sin acceso).
    const fn = window.Inventario ? window.Inventario.funcion() : '';
    const paraFn = fn === 'coordina' ? 'coordcompras' : fn;
    const porNivel = new Set();
    if (paraFn) porNivel.add(paraFn);
    if (permiso('equipos') === 'encargado') porNivel.add('equipos');
    if (permiso('equipos') === 'soporte') porNivel.add('soporte');
    if (permiso('vehiculos') === 'autoriza') porNivel.add('carros');
    const modOk = a => !a.modulo || a.modulo === 'inicio' || !VISTAS[a.modulo] || puedeVer(a.modulo);
    const ROL_MOD_OP = { coordcompras: ['inventario', 'coordina'], compras: ['inventario', 'compra'], asistente: ['inventario', 'bodega'], equipos: ['equipos', 'encargado'], soporte: ['equipos', 'soporte'], carros: ['vehiculos', 'autoriza'] };
    const rebajado = a => { const reg = ROL_MOD_OP[a.para]; return !!(reg && a.para === rol && ['ver', 'no'].includes(permiso(reg[0]))); };
    const soloMiSede = mod => {
      if (!S.persona) return false;
      if (mod === 'vehiculos' || mod === 'equipos') return window.DEMO.veSede(S.persona, mod) === 'propia';
      if (mod === 'inventario') return permiso('inventario') === 'bodega';
      return false;
    };
    const sedeOk = a => !a.sede || !window.DEMO.SEDES.includes(a.sede) || !soloMiSede(a.modulo) || a.sede === window.DEMO.sedeDe(S.persona);
    const avisos = S.datos.avisos.filter(a => a.paraCorreo ? modOk(a) && a.paraCorreo === nube.correo() : modOk(a) && !rebajado(a) && sedeOk(a) && (a.para === rol || a.para === 'todos' || porNivel.has(a.para) || (a.para === 'compras' && permiso('inventario') === 'bodega' && tieneExtra('compra')))).sort((a, b) => String(b.en).localeCompare(String(a.en)));
    if (alerta) avisos.unshift(alerta);
    return avisos;
  };
  // Cada persona marca SUS avisos como leídos (la marca es su id de cuenta), aunque haya varias personas con el mismo rol.
  const yo = () => nube.uid();
  const noLeidos = (avisos = misAvisos()) => { const u = yo(); return avisos.filter(a => !(a.leido && a.leido[u])); };
  const ICO_MOD = { equipos: 'equipos', inventario: 'caja', compras: 'carrito', vehiculos: 'carro', reuniones: 'reunion', inicio: 'campana' };
  function pintarAvisos() {
    const alerta = avisoAuto();
    ultimoAvisoAuto = alerta?.id;
    const lst = misAvisos(alerta);
    const n = noLeidos(lst).length;
    UI.insignia($('badgeAvisos'), n);
    $('btnAvisos').setAttribute('aria-label', n ? `Avisos, ${n} sin leer` : 'Avisos');
    if ($('shAvisos').hidden) return;
    const u = yo();
    $('shAvisosSub').textContent = lst.length ? `Avisos para ${S.persona.nombre} (${S.persona.rolTxt}).` : '';
    $('avisosLista').innerHTML = lst.length ? lst.map(a => {
      const nuevo = S.vistos.has(a.id) || !(a.leido && a.leido[u]);
      const meta = [a.sede, hace(a.en)].filter(Boolean).join(' · ');
      return `<div class="card aviso-it ${nuevo ? 'nuevo' : ''}"><span class="ico">${ico(ICO_MOD[a.modulo] || 'campana')}</span>
        <span class="ai-t"><b>${esH(a.titulo)}</b><span>${esH(a.texto)}</span><span class="meta">${esH(meta)}</span></span>
        ${nuevo ? '<span class="punto" aria-hidden="true"></span><span class="sr">Nuevo</span>' : ''}</div>`;
    }).join('') : UI.vacio('campana', 'Sin avisos', 'Aquí llegan los avisos de los módulos que te tocan.');
  }
  async function abrirAvisos() {
    // Al abrir la campana se marcan como leídos (los puntos se ven en esta apertura y se van en la siguiente).
    const u = yo(), pend = noLeidos();
    S.vistos = new Set(pend.map(a => a.id));
    const alerta = avisoAuto();
    if (alerta) S.avisoAutoVisto = alerta.en;
    abrirHoja('shAvisos');
    pintarAvisos();
    if (!u) return;
    try { await Promise.all(pend.filter(a => a.id !== alerta?.id).map(a => nube.mezclar('avisos', a.id, { leido: { [u]: true } }))); }
    catch (e) { toast(nube.explicar(e)); }
  }

  /* ---------- insignias de las pestañas ---------- */
  function pintarInsignias() {
    const n = pendientes(), rol = S.persona ? S.persona.rol : '';
    const b = rol === 'admin'
      ? { equipos: 0, inventario: 0, vehiculos: 0, reuniones: 0 }
      : rol === 'gerente'
        ? { equipos: 0, inventario: tieneExtra('general') ? n.inv.porAutorizarMias : 0, vehiculos: 0, reuniones: 0 }
        : {
          equipos: n.eq.mias,
          inventario: n.inv.mias,
          vehiculos: n.veh.mias,
          reuniones: rol === 'jefe' ? n.reu.conPend : n.reu.mias
        };
    Object.entries(b).forEach(([k, v]) => UI.insignia(document.querySelector(`[data-badge="${k}"]`), puedeVer(k) ? v : 0));
    if (window.Nav && window.Nav.repintarInsignias) window.Nav.repintarInsignias();
  }

  /** Los datos llegan en ráfaga (una colección tras otra): se repinta una sola vez por cada 50 ms.
      Si lo único que llegó fueron avisos, solo se repinta la campana y no el módulo abierto. */
  let colsNuevas = null, repinto = 0;
  function pintarLuego(col) {
    if (!colsNuevas) colsNuevas = new Set();
    colsNuevas.add(col);
    if (repinto) return;
    repinto = setTimeout(() => {
      const cols = colsNuevas; colsNuevas = null; repinto = 0;
      if (!S.persona) return;
      if ([...cols].every(c => c === 'avisos')) { pintarInsignias(); pintarAvisos(); } else pintarTodo();
    }, 50);
  }
  function pintarTodo() {
    if (!S.persona) return;
    pintarInsignias();
    pintarAvisos();
    ({ inicio: pintarInicio, equipos: () => window.Equipos.pintar(), inventario: () => window.Inventario.pintar(), vehiculos: () => window.Vehiculos.pintar(), reuniones: () => window.Reuniones.pintar() })[S.vista]();
    if (window.Gente) window.Gente.pintar();
    if (window.Semanal) window.Semanal.refrescar();
    if (window.Nav && window.Nav.repintar) window.Nav.repintar();
  }

  /* ---------- hojas y confirmación ---------- */
  function abrirHoja(id) { $(id).hidden = false; }
  function cerrarHoja(id) { delete vigiladas[id]; const el = $(id); if (el && !el.hidden) el.hidden = true; }
  /* Hojas con formulario: si hay algo escrito, o una foto o firma sin guardar, antes de cerrarlas por Cancelar, Escape o tocar fuera se pregunta.
     Guardar cierra sin preguntar (los módulos llaman a cerrarHoja). */
  const vigiladas = {};
  /** `raiz()` da el formulario; `extra()` (opcional) da un texto con lo que no es campo (fotos, firmas). */
  function vigilar(id, raiz, extra) {
    const foto = () => UI.foto(raiz()) + '|' + (extra ? extra() : '');
    const v = { base: null, hay: () => v.base !== null && foto() !== v.base };
    vigiladas[id] = v;
    setTimeout(() => { if (vigiladas[id] === v) v.base = foto(); }, 0);   // después de que el módulo termine de llenar la hoja
  }
  function pedirCerrar(bd) {
    const v = vigiladas[bd.id]; let hay = false;
    try { hay = !!(v && v.hay()); } catch (e) {}
    if (!hay) { delete vigiladas[bd.id]; bd.hidden = true; return; }
    confirmar('¿Salir sin guardar?', 'Lo que escribiste se pierde.', 'Salir sin guardar').then(ok => { if (ok) { delete vigiladas[bd.id]; bd.hidden = true; } });
  }
  function confirmar(titulo, texto, boton) {
    return new Promise(res => {
      $('cfT').textContent = titulo; $('cfTxt').textContent = texto; $('cfSi').textContent = boton;
      const fin = v => { $('cfSi').onclick = $('cfNo').onclick = null; cerrarHoja('shConfirmar'); res(v); };
      $('cfSi').onclick = () => fin(true); $('cfNo').onclick = () => fin(false);
      $('shConfirmar')._cancelar = () => fin(false);
      abrirHoja('shConfirmar');
    });
  }
  function cerrarArriba() {
    const top = UI.arriba(); if (!top) return;
    if (top._cancelar) top._cancelar(); else pedirCerrar(top);
  }

  async function salirConLimpieza() {
    cerrarHoja('shPersona');
    UI.limpiarBorradores();
    if (window.Push) { try { await Push.desactivar(); } catch (e) {} }
    await nube.salir();
  }
  function abrirGente() {
    if (!gestionaCuentas(S.persona)) return;
    cerrarHoja('shPersona');
    UI.cargarScript('gente.js?v=23').then(() => window.Gente.abrir(), () => toast('No se pudo abrir el panel. Revisa la conexión y vuelve a intentar.'));
  }

  /* ---------- eventos ---------- */
  function conectarEventos() {
    $('entradaLista').addEventListener('click', e => { const b = e.target.closest('[data-correo]'); if (b) entrarComo(b.dataset.correo, b); });
    document.addEventListener('input', e => { const f = e.target.closest && e.target.closest('.filtro-personas'); if (f) filtrarPersonas(f); });
    document.addEventListener('change', e => {
      const sel = e.target.closest && e.target.closest('.agrupar-personas'); if (!sel) return;
      agruparPersonas = sel.value === 'sede' ? 'sede' : 'unidad';
      const cont = sel.closest('#entradaLista, #personaLista'); if (!cont) return;
      const box = cont.querySelector('.personas-grupos');
      if (box) box.innerHTML = gruposPersonas(sel.dataset.actual || '', sel.dataset.abiertas === '1');
      const inp = cont.querySelector('.filtro-personas');
      if (inp && inp.value.trim()) filtrarPersonas(inp);
    });
    $('personaLista').addEventListener('click', e => {
      const b = e.target.closest('[data-correo]'); if (!b) return;
      if (S.persona && S.persona.prueba && b.dataset.correo === S.persona.correo) { cerrarHoja('shPersona'); return; }
      entrarComo(b.dataset.correo, b);
    });
    document.addEventListener('click', e => { const b = e.target.closest('[data-ayuda]'); if (b) abrirAyuda(b.dataset.ayuda); });
    $('btnPersona').onclick = abrirPersona;
    $('btnAvisos').onclick = abrirAvisos;
    $('btnSalir').onclick = salirConLimpieza;
    // «Personas y permisos» (gente.js) solo lo usa el Administrador: se descarga la primera vez que lo abre.
    $('btnGente').onclick = abrirGente;
    $('ctPestanas').addEventListener('click', e => {
      const b = e.target.closest('[data-modo]'); if (!b) return;
      modoCuenta = b.dataset.modo === 'crear' ? 'crear' : 'entrar';
      $('ctErr').hidden = true;
      pintarModoEntrada();
    });
    $('ctPestanas').addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const tabs = [...$('ctPestanas').querySelectorAll('[role="tab"]')];
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const sig = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      modoCuenta = tabs[sig].dataset.modo === 'crear' ? 'crear' : 'entrar';
      $('ctErr').hidden = true;
      pintarModoEntrada();
      tabs[sig].focus();
    });
    $('ctCodigo').addEventListener('input', actualizarRolCodigo);
    $('btnEjemplo').onclick = () => {
      const abrir = $('panelEjemplo').hidden;
      $('panelEjemplo').hidden = !abrir;
      $('btnEjemplo').setAttribute('aria-expanded', String(abrir));
      if (abrir) { $('entradaErr').hidden = true; $('ejRol').focus(); }
    };
    $('ejRol').addEventListener('change', () => {
      pintarPersonasEjemplo('');
      guardarEjemplo($('ejRol').value, $('ejPersona').value);
    });
    $('ejPersona').addEventListener('change', () => {
      actualizarInfoEjemplo();
      guardarEjemplo($('ejRol').value, $('ejPersona').value);
    });
    $('ejEntrar').onclick = () => {
      const correo = $('ejPersona').value; if (!correo) return;
      guardarEjemplo($('ejRol').value, correo);
      entrarComo(correo, $('ejEntrar'));
    };
    $('ctForm').addEventListener('submit', e => { e.preventDefault(); enviarCuenta(); });
    $('cuentaForm').addEventListener('submit', e => { e.preventDefault(); guardarCodigo(); });
    $('cuSalir').onclick = salirConLimpieza;
    if ($('claveForm')) $('claveForm').addEventListener('submit', e => { e.preventDefault(); guardarClaveInicial(); });
    if ($('clSalir')) $('clSalir').onclick = salirConLimpieza;
    $('privacidadCasilla').onchange = e => { $('privacidadAceptar').disabled = !e.target.checked; };
    $('privacidadForm').onsubmit = guardarPrivacidad;
    $('privacidadSalir').onclick = () => salirConLimpieza().catch(e => errorPrivacidad(nube.explicar(e)));
    const google = $('ctGoogle'), separador = document.querySelector('#ctPanel .ct-sep');
    const conGoogle = UI.googleActivo();
    if (separador) separador.hidden = !conGoogle;
    if (google) {
      google.hidden = !conGoogle;
      if (conGoogle) google.onclick = async () => {
        if (S.entrando) return;
        S.entrando = true; $('ctErr').hidden = true; google.disabled = true;
        try { await nube.entrarGoogle(); }
        catch (e) { $('ctErr').textContent = nube.explicar(e); $('ctErr').hidden = false; }
        finally { S.entrando = false; google.disabled = false; }
      };
    }
    $('ctOlvide').onclick = async () => {
      const correo = $('ctCorreo').value.trim(), err = $('ctErr');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { err.textContent = 'Escribe tu correo arriba y toca otra vez «Olvidé mi clave».'; err.hidden = false; $('ctCorreo').focus(); return; }
      err.hidden = true;
      // Por seguridad la respuesta es la misma exista o no la cuenta (no se revela quién tiene cuenta).
      try { await nube.recuperarClave(correo); toast(`Si ${correo} tiene cuenta, le llegó un correo para poner una clave nueva.`); }
      catch (e) { if (e && ['auth/too-many-requests', 'auth/network-request-failed', 'sin-sdk'].includes(e.code)) { err.textContent = nube.explicar(e); err.hidden = false; } else toast(`Si ${correo} tiene cuenta, le llegó un correo para poner una clave nueva.`); }
    };
    $('cuReenviar').onclick = async () => {
      const b = $('cuReenviar'), e = $('cuConfErr'); b.disabled = true; e.hidden = true;
      try { await nube.reenviarConfirmacion(); toast('Listo: te mandamos otro correo.'); }
      catch (er) { e.textContent = nube.explicar(er); e.hidden = false; }
      finally { setTimeout(() => { b.disabled = false; }, 15000); }   // Firebase frena los reenvíos seguidos
    };
    $('cuYa').onclick = async () => {
      const b = $('cuYa'), e = $('cuConfErr'); b.disabled = true; e.hidden = true;
      try { if (!(await nube.yaConfirme())) { e.textContent = 'Todavía no aparece confirmado. Toca el enlace del correo y vuelve a tocar este botón.'; e.hidden = false; } }
      catch (er) { e.textContent = nube.explicar(er); e.hidden = false; }
      finally { b.disabled = false; }
    };
    $('btnReiniciar').onclick = async () => {
      if (S.persona.rol !== 'jefe' || !S.persona.prueba) return;
      const ok = await confirmar('¿Reiniciar los datos de prueba?', 'Se borra todo lo que se haya cambiado en la demo (para todas las personas) y vuelven los datos de ejemplo con las fechas de hoy. No se puede deshacer.', 'Reiniciar');
      if (!ok) return;
      const b = $('btnReiniciar'); b.disabled = true;
      // Mientras se reinicia no se deja cambiar de persona: con Firebase real, lo que la persona anterior no alcanzó a enviar se queda esperando hasta que ella vuelva a entrar.
      S.entrando = true; document.querySelectorAll('#personaLista .persona-card').forEach(x => x.setAttribute('aria-disabled', 'true'));
      try { await nube.sembrar(true, S.persona.rol); S.errorFijo = ''; error(''); toast('Listo: datos de prueba reiniciados'); cerrarHoja('shPersona'); }
      catch (e) { toast(nube.explicar(e)); }
      finally { b.disabled = false; S.entrando = false; document.querySelectorAll('#personaLista .persona-card').forEach(x => x.removeAttribute('aria-disabled')); }
    };
    $('tabs').addEventListener('click', e => { const t = e.target.closest('.tab[data-vista]'); if (t) irA(t.dataset.vista); });
    if ($('inicioAdmin')) $('inicioAdmin').addEventListener('click', e => {
      if (e.target.closest('[data-accion="abrir-gente"]')) abrirGente();
    });
    if ($('inicioGerente')) $('inicioGerente').addEventListener('click', e => {
      const b = e.target.closest('[data-ger-mod]');
      if (b) irA(b.dataset.gerMod, 'resumen');
    });
    if ($('inicioInforme')) $('inicioInforme').addEventListener('click', e => {
      if (e.target.closest('[data-accion="informe-general"]')) abrirInformeGeneral();
      else if (e.target.closest('[data-accion="lista-coordinadores"]') && window.Semanal) window.Semanal.abrirListaCoordinadores();
    });
    if ($('inicioMiInforme')) $('inicioMiInforme').addEventListener('click', e => {
      if (e.target.closest('[data-accion="mi-informe"]') && window.Semanal) window.Semanal.abrirMiInforme();
    });
    $('modulosLista').addEventListener('click', e => {
      const b = e.target.closest('[data-ir]'); if (!b) return;
      irA(b.dataset.ir);   // (irA no deja entrar a un módulo sin permiso: solo pasa si alguien llega por un enlace)
    });
    // Cifras del tablero: en Inicio llevan al módulo (o a Personas y permisos para el Administrador); en los módulos filtran la lista.
    document.addEventListener('click', e => {
      const c = e.target.closest('button.sum[data-filtro]'); if (!c) return;
      const caja = c.closest('.summary');
      if (caja.id === 'sumInicio') {
        if (c.dataset.filtro === 'gente') abrirGente();
        else irA(c.dataset.filtro);
        return;
      }
      const mod = caja.dataset.mod; if (!mod) return;
      S.filtro[mod] = S.filtro[mod] === c.dataset.filtro ? '' : c.dataset.filtro;
      pintarTodo();
    });
    document.addEventListener('click', e => {
      if (e.target.closest('[data-cerrar]')) { const bd = e.target.closest('.backdrop'); if (bd) pedirCerrar(bd); return; }
      // Tocar el fondo oscuro cierra la hoja (salvo la confirmación, que se responde con un botón).
      if (e.target.classList && e.target.classList.contains('backdrop') && !e.target.classList.contains('confirm')) pedirCerrar(e.target);
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (window.Nav && window.Nav.manejarEscape && window.Nav.manejarEscape()) return;
      cerrarArriba();
    });
    $('btnReintentar').onclick = () => location.reload();
    $('avisosTelBtns').addEventListener('click', e => { const b = e.target.closest('[data-push]'); if (b) accionPush(b.dataset.push, b); });
    $('btnActivarSi').onclick = e => accionPush('activar', e.currentTarget);
    $('btnActivarNo').onclick = () => { try { localStorage.setItem('demo_avisos_no', '1'); } catch (e) {} pintarAvisoActivar(); };
    const red = () => { $('avisoOff').hidden = navigator.onLine !== false; };
    addEventListener('online', red); addEventListener('offline', red); red();
  }

  /* ---------- línea de tiempo común (historiales de Vehículos e Inventario; mismo aspecto que Equipos) ---------- */
  /** Momento de un paso en milisegundos. Una fecha sin hora (2026-11-20) cuenta como mediodía, para que no se corra de día por la zona horaria. */
  const msPaso = f => {
    if (f instanceof Date) return f.getTime();
    const s = String(f ?? '').trim();
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    const t = d ? new Date(+d[1], +d[2] - 1, +d[3], 12).getTime() : Date.parse(s);
    return Number.isFinite(t) ? t : null;
  };
  /** «hoy», «ayer», «hace 3 h», «hace 4 días» si el paso es de hace menos de 7 días; si no, vacío. */
  const haceCorto = (f, t) => {
    const dif = Date.now() - t;
    if (dif < 0 || dif >= 7 * 86400000) return '';
    if (typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f.trim())) {
      const d = diasHasta(f.trim()); return d === 0 ? 'hoy' : d === -1 ? 'ayer' : d < 0 ? `hace ${-d} días` : '';
    }
    return hace(new Date(t).toISOString());
  };
  /** Línea de tiempo ordenada y por partes (como el historial de Equipos).
      clave: identifica la lista para «Ver más»; si el historial se filtra, la clave debe incluir el filtro (el orden se agrega solo).
      pasos: [{ fecha, titulo, quien, detalle, tipo }]; lo que falte se omite; un paso sin fecha válida va al final.
      o: { orden: 'nuevo' (por defecto, lo más nuevo primero) | 'viejo' (desde el comienzo), n: de cuántos en cuántos (30), reiniciar: volver a empezar }.
      Devuelve { html: los <li> (vacío si no hay pasos), mas: el botón «Ver más» o '', ol: <ol class="linea"> completa (con «Sin historial.» si está vacía) + el botón,
      total: cuántos pasos hay, primera: fecha corta del paso más viejo o '' }.
      Para el botón: ponerlo justo después del <ol> (es lo que hace `ol`); comun.js ya atiende el clic, no hay que enganchar nada. */
  const lineaTiempo = (clave, pasos, o) => {
    const orden = o && o.orden === 'viejo' ? 'viejo' : 'nuevo';
    const lista = (Array.isArray(pasos) ? pasos : []).filter(Boolean).map((p, i) => ({ p, i, t: msPaso(p.fecha) }));
    lista.sort((a, b) => (a.t == null) - (b.t == null) || (a.t == null ? 0 : orden === 'viejo' ? a.t - b.t : b.t - a.t) || a.i - b.i);
    const filas = lista.map(({ p, t }) => {
      const meta = [p.quien, t == null ? '' : [fechaHora(typeof p.fecha === 'string' ? p.fecha : new Date(t).toISOString()), haceCorto(p.fecha, t)].filter(Boolean).join(' · '), p.detalle]
        .filter(x => x != null && String(x).trim() !== '').map(esH).join(' · ');
      return `<li><b>${esH(p.titulo)}</b>${meta ? `<span class="meta">${meta}</span>` : ''}</li>`;
    });
    const pg = UI.pagina(`linea|${clave}|${orden}`, filas, { n: (o && o.n) || 30, reiniciar: !!(o && o.reiniciar) });
    const fechas = lista.filter(x => x.t != null);
    const primera = fechas.length ? fechas.reduce((m, x) => x.t < m.t ? x : m) : null;
    return {
      html: pg.html, mas: pg.mas, total: lista.length,
      primera: primera ? fechaCorta(typeof primera.p.fecha === 'string' ? primera.p.fecha : new Date(primera.t).toISOString()) : '',
      ol: `<ol class="linea">${pg.html || '<li><span class="meta">Sin historial.</span></li>'}</ol>${pg.mas}`
    };
  };

  /* ---------- informe general para la reunión del miércoles (Jefe, Gerente y Administrador) ---------- */
  const puedeInformeGeneral = () => !!S.persona && ['jefe', 'gerente', 'admin'].includes(S.persona.rol);
  const AREAS_GENERAL = [
    ['vehiculos', 'Vehículos'],
    ['inventario', 'Inventario'],
    ['equipos', 'Equipos'],
    ['reuniones', 'Reuniones'],
    ['coordinadores', 'Coordinadores']
  ];
  function construirInformeGeneral({ periodo, sede, areas: areasSel }) {
    const todas = [
      { k: 'vehiculos', titulo: 'Vehículos', sedeAplica: true, sedeLabel: 'Sede', fn: window.Vehiculos && window.Vehiculos.informe },
      { k: 'inventario', titulo: 'Inventario', sedeAplica: true, sedeLabel: 'Bodega', fn: window.Inventario && window.Inventario.informe },
      { k: 'equipos', titulo: 'Equipos', sedeAplica: true, sedeLabel: 'Sede', fn: window.Equipos && window.Equipos.informe },
      { k: 'reuniones', titulo: 'Reuniones', sedeAplica: false, sedeLabel: '', fn: window.Reuniones && window.Reuniones.informe },
      { k: 'coordinadores', titulo: 'Coordinadores', sedeAplica: false, sedeLabel: '', fn: window.Semanal && window.Semanal.informeArea }
    ].filter(a => typeof a.fn === 'function');
    const sel = Array.isArray(areasSel) && areasSel.length ? todas.filter(a => areasSel.includes(a.k)) : todas;
    const lista = sel.length ? sel : todas;
    const areas = lista.map(a => ({
      k: a.k, titulo: a.titulo, sedeAplica: a.sedeAplica, sedeLabel: a.sedeLabel,
      informe: a.fn({ periodo, sede: a.sedeAplica ? sede : 'Todas' })
    }));
    const totAl = areas.reduce((s, a) => s + ((a.informe && a.informe.alertas) || []).length, 0);
    const totUrg = areas.reduce((s, a) => s + ((a.informe && a.informe.alertas) || []).filter(x => x.nivel === 'rojo').length, 0);
    const nombresAr = window.Informes ? window.Informes.unirListaEs(areas.map(a => a.titulo)) : areas.map(a => a.titulo).join(', ');
    const enc = areas.length === todas.length
      ? `Consolidado de las ${areas.length} áreas operativas (${nombresAr})`
      : areas.length === 1
        ? `Resumen del área seleccionada (${nombresAr})`
        : `Consolidado de ${areas.length} áreas seleccionadas (${nombresAr})`;
    const resumen = [
      `${enc} con ${totAl} ${totAl === 1 ? 'alerta abierta' : 'alertas abiertas'} (${totUrg} ${totUrg === 1 ? 'urgente' : 'urgentes'}).`
    ];
    areas.forEach(a => {
      const f0 = a.informe && Array.isArray(a.informe.resumen) && a.informe.resumen[0];
      if (f0) resumen.push(`${a.titulo}: ${f0}`);
    });
    const temas = [];
    areas.forEach(a => {
      if (a.k === 'coordinadores') {
        ((a.informe && a.informe.temas) || []).forEach(t => temas.push(`Coordinadores · ${t}`));
      } else {
        ((a.informe && a.informe.alertas) || []).slice(0, 3).forEach(al => {
          temas.push(`${a.titulo}: ${al.txt}`);
        });
      }
    });
    return { general: true, resumen, areas, temas: temas.slice(0, 20) };
  }
  function abrirInformeGeneral() {
    if (!puedeInformeGeneral() || !window.Informes) return;
    window.Informes.abrir({
      modulo: 'general',
      titulo: 'Reunión del miércoles',
      tituloCompleto: 'Informe general para la reunión',
      sedes: ['Todas'].concat(window.DEMO.SEDES),
      areasOpciones: AREAS_GENERAL,
      construir: construirInformeGeneral
    });
  }

  /* ---------- ayudas para inventario.js ---------- */
  window.App = Object.freeze({
    S, detallePersona, $, esH, pill, cop, hace, fechaCorta, fechaHora, hoyISO, toast, permiso, tieneExtra, puedeVer, gestionaCuentas, aplicarMarcaDemo, tablero, cargando, iniciales, montoGerente,
    abrirHoja, cerrarHoja, vigilar, confirmar, pintarTodo, irA, abrirAyuda, abrirPersona, abrirGente, salir: salirConLimpieza, pendientes,
    diasHasta, lineaTiempo, informeGeneral: construirInformeGeneral, abrirInformeGeneral
  });

  /* ---------- arranque ---------- */
  async function arrancar() {
    aplicarMarcaDemo();
    $('cargaLista').innerHTML = UI.esqueleto(3, false);
    conectarEventos();
    if (!nube.configLista()) { mostrar('vConfig'); return; }
    mostrar('vCarga');
    try { await nube.iniciar(p => { alCambiarSesion(p).catch(e => error(nube.explicar(e))); }); }
    catch (e) {
      mostrar('vEntrada'); pintarEntrada();
      error(e && /import|fetch|module/i.test(String(e.message)) ? 'No se pudo cargar Firebase. Revisa la conexión a internet y toca Reintentar.' : nube.explicar(e));
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
})();
