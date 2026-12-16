/* nav.js — Navegación unificada (Fases H e I): menú lateral fijo en PC (>= 1024 px), cajón y barra inferior por módulo
   en teléfono (< 1024 px), hoja «Más», buscador global (Ctrl+K y «/»), menú «+» y sincronización del hash #/modulo/seccion. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const App = () => window.App;
  const esH = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const norm = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const FOCO = 'a[href], summary, button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]):not([tabindex="-1"]):not(.combo-nativo), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const MQ_PC = window.matchMedia ? window.matchMedia('(min-width: 1024px)') : null;
  const esPC = () => !!(MQ_PC ? MQ_PC.matches : window.innerWidth >= 1024);

  const MODS = [
    { k: 'equipos', n: 'Equipos', ico: 'equipos', get: () => window.Equipos },
    { k: 'inventario', n: 'Inventario', ico: 'caja', get: () => window.Inventario },
    { k: 'vehiculos', n: 'Vehículos', ico: 'carro', get: () => window.Vehiculos },
    { k: 'reuniones', n: 'Reuniones', ico: 'reunion', get: () => window.Reuniones }
  ];
  const TEMA_INFO = {
    auto: { txt: 'Tema: automático', ico: 'temaAuto' },
    light: { txt: 'Tema: claro', ico: 'temaSol' },
    dark: { txt: 'Tema: oscuro', ico: 'temaLuna' }
  };
  const ICO_SEC = {
    hacer: 'tarea',
    equipos: 'equipos',
    actas: 'hojas',
    agenda: 'calendario',
    personas: 'grupo',
    panorama: 'ojo',
    existencias: 'caja',
    movimientos: 'cambiar',
    solicitudes: 'entrega',
    compras: 'carrito',
    proveedores: 'bolsa',
    proyectos: 'archivo',
    conteo: 'checkCirculo',
    carros: 'carro',
    novedades: 'aviso',
    tanqueos: 'gasolina',
    reportes: 'archivo',
    correos: 'correo',
    proximas: 'calendario',
    pasadas: 'historial',
    resumen: 'hojas',
    consultar: 'filtro'
  };
  const ICONOS_F = new Set(['inicio', 'equipos', 'caja', 'carro', 'carrito', 'calendario', 'hojas', 'reunion', 'recibidos', 'base']);
  const CHIPS_ID = { equipos: 'eqSecciones', inventario: 'invSecciones', vehiculos: 'vehSecciones', reuniones: 'reuSecciones' };

  /* ---------- estado de grupos plegables (localStorage cp_nav) ---------- */
  function leerNav() {
    try {
      const v = JSON.parse(localStorage.getItem('cp_nav') || '{}');
      return v && typeof v === 'object' ? v : {};
    } catch (e) { return {}; }
  }
  function guardarNav(obj) {
    try { localStorage.setItem('cp_nav', JSON.stringify(obj)); } catch (e) {}
  }
  let estadoNav = leerNav();
  let cajonAbierto = false;
  let nuevoAbierto = false;
  let claveMenu = '';
  let claveBarra = '';
  let ultimaRuta = '';
  let opsBuscar = [];
  let idxBuscar = -1;
  let accionesNuevo = [];

  /* ---------- lectura segura de cada módulo (si falta un método, se salta sin romper) ---------- */
  function puedeVerMod(k) {
    const A = App();
    if (!A || !A.S || !A.S.persona) return false;
    if (typeof A.puedeVer === 'function') return A.puedeVer(k);
    return A.permiso ? A.permiso(k) !== 'no' : false;
  }
  function puedeGestionarCuentas(p) {
    const A = App();
    if (!p) return false;
    if (A && typeof A.gestionaCuentas === 'function') return A.gestionaCuentas(p);
    if (window.DEMO && typeof window.DEMO.gestionaCuentas === 'function') return window.DEMO.gestionaCuentas(p);
    return p.rol === 'admin';
  }
  function modSecciones(m) {
    const A = App();
    const p = A && A.S ? A.S.persona : null;
    const o = m.get();
    if (!o || typeof o.secciones !== 'function') return [];
    let r;
    try { const raw = o.secciones(); r = Array.isArray(raw) ? raw : []; } catch (e) { r = []; }
    if (p && p.rol === 'gerente') {
      if (m.k !== 'inventario') {
        const res = r.find(x => x && x[0] === 'resumen');
        return [res || ['resumen', 'Resumen']];
      }
      const sinRecortar = r.some(x => x && ['consultar', 'existencias', 'proveedores', 'movimientos'].includes(x[0]));
      if (sinRecortar) {
        const solo = [['resumen', 'Resumen']];
        if (r.some(x => x[0] === 'proyectos')) solo.push(['proyectos', 'Proyectos']);
        if (A && typeof A.tieneExtra === 'function' && A.tieneExtra('general')) solo.push(['compras', 'Compras']);
        return solo;
      }
      const ok = r.filter(x => x && ['resumen', 'proyectos', 'hacer', 'compras', 'solicitudes'].includes(x[0]));
      return ok.length ? ok : [['resumen', 'Resumen']];
    }
    return r;
  }
  function modSeccionActual(m) {
    const o = m.get();
    if (!o || typeof o.seccion !== 'function') return '';
    try { return String(o.seccion() || ''); } catch (e) { return ''; }
  }
  function modAcciones(m) {
    const A = App();
    const p = A && A.S ? A.S.persona : null;
    if (p && p.rol === 'admin') return [];
    const o = m.get();
    if (!o || typeof o.acciones !== 'function') return [];
    try { const r = o.acciones(); return Array.isArray(r) ? r.filter(a => a && typeof a.hacer === 'function') : []; } catch (e) { return []; }
  }
  function modBuscar(m, q) {
    const o = m.get();
    if (!o || typeof o.buscar !== 'function') return [];
    try { const r = o.buscar(q); return Array.isArray(r) ? r.filter(x => x && typeof x.abrir === 'function').slice(0, 8) : []; } catch (e) { return []; }
  }
  function leerPendientes() {
    const A = App();
    if (!A || !A.S || !A.S.persona || typeof A.pendientes !== 'function') return { grupo: {}, hacer: {} };
    try {
      const n = A.pendientes(), rol = A.S.persona.rol || '';
      if (rol === 'admin') return { grupo: {}, hacer: {} };
      if (rol === 'gerente') {
        const porAut = typeof A.tieneExtra === 'function' && A.tieneExtra('general') ? (Number(n.inv && n.inv.porAutorizarMias) || 0) : 0;
        return { grupo: { inventario: porAut }, hacer: { inventario: porAut } };
      }
      return {
        grupo: {
          equipos: Number(n.eq && n.eq.mias) || 0,
          inventario: Number(n.inv && n.inv.mias) || 0,
          vehiculos: Number(n.veh && n.veh.mias) || 0,
          reuniones: Number(rol === 'jefe' ? (n.reu && n.reu.conPend) : (n.reu && n.reu.mias)) || 0
        },
        hacer: {
          equipos: Number(n.eq && n.eq.mias) || 0,
          inventario: Number(n.inv && n.inv.mias) || 0,
          vehiculos: Number(n.veh && n.veh.mias) || 0,
          reuniones: Number(n.reu && n.reu.mias) || 0
        }
      };
    } catch (e) { return { grupo: {}, hacer: {} }; }
  }
  const temaActual = () => (window.UI && typeof window.UI.tema === 'function' ? window.UI.tema() : 'auto');

  /* ---------- dirección (#/modulo/seccion) ---------- */
  function actualizarHash() {
    const A = App();
    if (!A || !A.S || !A.S.persona) return;
    if (A.S.enlaceDirecto || (window.Inventario && window.Inventario.tieneEnlacePendiente && window.Inventario.tieneEnlacePendiente())) return;
    const vista = A.S.vista || 'inicio';
    let ruta = vista;
    let hash = '#/inicio';
    if (vista !== 'inicio') {
      const m = MODS.find(x => x.k === vista);
      const sec = m ? modSeccionActual(m) : '';
      ruta = vista + '/' + sec;
      hash = sec ? `#/${vista}/${encodeURIComponent(sec)}` : `#/${vista}`;
    }
    if (ruta === ultimaRuta) return;
    ultimaRuta = ruta;
    if (location.hash !== hash) {
      try { history.replaceState(null, '', location.pathname + location.search + hash); } catch (e) {}
    }
  }

  /* ---------- menú lateral / cajón y barra inferior del módulo ---------- */
  const icoSeccion = (sk, modIco) => ICO_SEC[sk] || modIco || 'otro';
  const htmlIcoTab = nombre => (ICONOS_F.has(nombre)
    ? `<span class="ico-off">${ico(nombre)}</span><span class="ico-on">${ico(nombre + 'F')}</span>`
    : ico(nombre));
  function numeroSeccion(modK, sk, pend) {
    if (sk === 'hacer') return pend.hacer[modK] || 0;
    const cont = $(CHIPS_ID[modK]);
    if (!cont) return '';
    const chip = cont.querySelector(`[data-sec="${CSS.escape(sk)}"] .n`);
    return chip ? chip.textContent.trim() : '';
  }

  function repintarInsignias() {
    const nav = $('navLateral'), barra = $('barraMod');
    if (!nav && !barra) return;
    const p = leerPendientes();
    MODS.forEach(m => {
      const vg = puedeVerMod(m.k) ? (p.grupo[m.k] || 0) : 0;
      const vh = puedeVerMod(m.k) ? (p.hacer[m.k] || 0) : 0;
      if (nav) {
        const bg = nav.querySelector(`[data-nav-badge="${m.k}"]`);
        if (bg) { bg.textContent = String(vg); bg.hidden = !vg; }
        const bh = nav.querySelector(`[data-nav-hacer="${m.k}"]`);
        if (bh) { bh.textContent = String(vh); bh.hidden = !vh; }
      }
      if (barra) {
        const bb = barra.querySelector(`[data-barra-hacer="${m.k}"]`);
        if (bb) {
          bb.textContent = String(vh);
          bb.hidden = !vh;
          const btn = bb.closest('button');
          if (btn && btn.title) {
            btn.setAttribute('aria-label', vh ? `${btn.title}, ${vh} ${vh === 1 ? 'pendiente' : 'pendientes'}` : btn.title);
          }
        }
      }
    });
  }

  function repintarBarra(p, vista, grupos, pendInicial) {
    const barra = $('barraMod'), tabs = $('tabs');
    const enApp = document.body.classList.contains('en-app');
    if (!enApp) {
      if (tabs) tabs.hidden = true;
      if (barra) barra.hidden = true;
      claveBarra = '';
      return;
    }
    const enMod = vista !== 'inicio';
    if (tabs) tabs.hidden = enMod;
    if (!barra) return;
    barra.hidden = !enMod;
    if (!enMod) {
      claveBarra = '';
      cerrarMasMod();
      return;
    }
    const g = grupos.find(x => x.mod.k === vista);
    if (!g) {
      barra.innerHTML = '';
      claveBarra = '';
      return;
    }
    const { mod, secs, secAct } = g;
    const activa = secAct || (secs[0] ? secs[0][0] : '');
    const clave = JSON.stringify([p.correo || '', p.rol || '', mod.k, activa, secs]);
    if (clave !== claveBarra) {
      claveBarra = clave;
      const pend = pendInicial || leerPendientes();
      const visibles = secs.slice(0, 3);
      const restantes = secs.slice(3);
      const secMasAct = restantes.find(([sk]) => sk === activa);
      barra.setAttribute('aria-label', `Partes de ${mod.n}`);

      const btnInicio = `<button class="tab" type="button" data-mod="inicio" aria-label="Inicio" title="Inicio"><span class="tab-ico">${ico('inicio')}</span><span class="tab-lbl">Inicio</span></button>`;
      const btnsSecs = visibles.map(([sk, sn]) => {
        const act = activa === sk;
        const ic = icoSeccion(sk, mod.ico);
        const vh = sk === 'hacer' ? (pend.hacer[mod.k] || 0) : 0;
        const badge = sk === 'hacer'
          ? `<span class="badge" data-barra-hacer="${mod.k}"${vh ? '' : ' hidden'}>${vh || 0}</span>`
          : '';
        const ariaLbl = sk === 'hacer' && vh ? `${sn}, ${vh} ${vh === 1 ? 'pendiente' : 'pendientes'}` : sn;
        return `<button class="tab" type="button" data-mod="${mod.k}" data-sec="${esH(sk)}"${act ? ' aria-current="page"' : ''} aria-label="${esH(ariaLbl)}" title="${esH(sn)}"><span class="tab-ico">${htmlIcoTab(ic)}${badge}</span><span class="tab-lbl">${esH(sn)}</span></button>`;
      }).join('');
      const btnMas = restantes.length
        ? `<button class="tab${secMasAct ? ' en-mas' : ''}" type="button" data-mas-mod="${mod.k}" aria-haspopup="dialog" aria-controls="shMasMod" aria-label="${esH(secMasAct ? `Más opciones (actual: ${secMasAct[1]})` : `Más opciones de ${mod.n}`)}" title="Más opciones"><span class="tab-ico">${ico('opciones')}</span><span class="tab-lbl">Más</span></button>`
        : '';

      barra.innerHTML = `<div class="tabs-in">${btnInicio}${btnsSecs}${btnMas}</div>`;
    }
  }

  /* ---------- hoja «Más» del módulo (#shMasMod) ---------- */
  function abrirMasMod(btnOrigen) {
    const A = App(), bd = $('shMasMod'), cuerpo = $('masModCuerpo'), tit = $('shMasModT');
    if (!A || !A.S || !A.S.persona || !bd || !cuerpo) return;
    const vista = A.S.vista || 'inicio';
    const mod = MODS.find(m => m.k === vista);
    if (!mod) return;
    const secs = modSecciones(mod), restantes = secs.slice(3);
    if (!restantes.length) return;
    cerrarCajon(false);
    cerrarNuevo(false);
    const secAct = modSeccionActual(mod) || (secs[0] ? secs[0][0] : '');
    const pend = leerPendientes();
    if (tit) tit.textContent = `Más en ${mod.n}`;

    const htmlRest = restantes.map(([sk, sn]) => {
      const act = secAct === sk;
      const n = numeroSeccion(mod.k, sk, pend);
      const cnt = n ? `<span class="mas-mod-cnt">${esH(n)}</span>` : '';
      return `<button type="button" class="mas-mod-it" data-mod="${mod.k}" data-sec="${esH(sk)}"${act ? ' aria-current="page"' : ''}>
        <span class="mas-mod-ico" aria-hidden="true">${ico(icoSeccion(sk, mod.ico))}</span>
        <span class="mas-mod-txt">${esH(sn)}</span>
        ${cnt}
        <span class="mas-mod-ir" aria-hidden="true">${ico(act ? 'check' : 'flecha')}</span>
      </button>`;
    }).join('');

    const otrosMods = MODS.filter(m => m.k !== mod.k && puedeVerMod(m.k));
    const htmlOtros = `<button type="button" class="mas-mod-it" data-mod="inicio">
        <span class="mas-mod-ico" aria-hidden="true">${ico('inicio')}</span>
        <span class="mas-mod-txt">Inicio</span>
        <span class="mas-mod-ir" aria-hidden="true">${ico('flecha')}</span>
      </button>` + otrosMods.map(m => {
        const vg = pend.grupo[m.k] || 0;
        const cnt = vg ? `<span class="mas-mod-cnt">${vg}</span>` : '';
        return `<button type="button" class="mas-mod-it" data-mod="${m.k}">
          <span class="mas-mod-ico" aria-hidden="true">${ico(m.ico)}</span>
          <span class="mas-mod-txt">${esH(m.n)}</span>
          ${cnt}
          <span class="mas-mod-ir" aria-hidden="true">${ico('flecha')}</span>
        </button>`;
      }).join('');

    cuerpo.innerHTML = `<div class="mas-mod-grupo">${htmlRest}</div><div class="mas-mod-grupo"><div class="mas-mod-lbl">Ir a otro módulo</div>${htmlOtros}</div>`;
    if (btnOrigen && document.activeElement !== btnOrigen) {
      try { btnOrigen.focus({ preventScroll: true }); } catch (e) {}
    }
    A.abrirHoja('shMasMod');
  }

  function cerrarMasMod() {
    const A = App();
    if (A && typeof A.cerrarHoja === 'function') A.cerrarHoja('shMasMod');
    else if ($('shMasMod')) $('shMasMod').hidden = true;
  }

  function actualizarTemaNav() {
    const btn = $('navTema');
    if (!btn) return;
    const info = TEMA_INFO[temaActual()] || TEMA_INFO.auto;
    const ic = btn.querySelector('.nav-ico');
    const tx = btn.querySelector('.nav-txt');
    if (ic) ic.innerHTML = ico(info.ico);
    if (tx) tx.textContent = info.txt;
  }

  function actualizarBotonNuevo() {
    const A = App();
    const btn = $('btnNuevo'), wrap = $('nuevoWrap');
    if (!btn) return;
    const enApp = !!(A && A.S && A.S.persona && document.body.classList.contains('en-app'));
    const hay = enApp && MODS.some(m => puedeVerMod(m.k) && modAcciones(m).length > 0);
    btn.hidden = !hay;
    if (wrap) wrap.hidden = !hay;
    if (!hay && nuevoAbierto) cerrarNuevo(false);
  }

  function repintar() {
    const A = App(), nav = $('navLateral');
    if (!A || !A.S || !A.S.persona || !nav) return;
    const p = A.S.persona;
    const vista = A.S.vista || 'inicio';
    const permitidos = MODS.filter(m => puedeVerMod(m.k));
    const grupos = permitidos.map(m => ({
      mod: m,
      secs: modSecciones(m),
      secAct: vista === m.k ? modSeccionActual(m) : ''
    }));
    const verGente = puedeGestionarCuentas(p);
    const verAyuda = vista !== 'inicio';
    const tm = temaActual();

    // Clave estructural (sin badges, estadoNav ni tema): solo rehace el DOM si cambió la persona, vista, sección o módulos.
    const clave = JSON.stringify([
      p.correo || '', p.rol || '', vista, verGente, verAyuda,
      grupos.map(g => [g.mod.k, g.secAct, g.secs])
    ]);

    let pendRepintar = null;
    if (clave !== claveMenu) {
      claveMenu = clave;
      pendRepintar = leerPendientes();
      const pend = pendRepintar;
      const tInfo = TEMA_INFO[tm] || TEMA_INFO.auto;

      const htmlInicio = `<button type="button" class="nav-item nav-inicio" data-mod="inicio"${vista === 'inicio' ? ' aria-current="page"' : ''}>
        <span class="nav-ico">${ico('inicio')}</span><span class="nav-txt">Inicio</span>
      </button>`;

      const htmlGrupos = grupos.map(({ mod, secs, secAct }) => {
        const abierto = vista === mod.k || !!estadoNav[mod.k];
        const vg = pend.grupo[mod.k] || 0;
        const vh = pend.hacer[mod.k] || 0;
        const items = secs.length
          ? secs.map(([sk, sn]) => {
            const act = vista === mod.k && (secAct ? secAct === sk : sk === secs[0][0]);
            const cnt = sk === 'hacer'
              ? `<span class="nav-cnt" data-nav-hacer="${mod.k}"${vh ? '' : ' hidden'}>${vh || 0}</span>`
              : '';
            return `<button type="button" class="nav-item" data-mod="${mod.k}" data-sec="${esH(sk)}"${act ? ' aria-current="page"' : ''}><span class="nav-txt">${esH(sn)}</span>${cnt}</button>`;
          }).join('')
          : `<button type="button" class="nav-item" data-mod="${mod.k}"${vista === mod.k ? ' aria-current="page"' : ''}><span class="nav-txt">${esH(mod.n)}</span></button>`;

        return `<details class="nav-grupo" data-mod="${mod.k}"${abierto ? ' open' : ''}>
          <summary class="nav-grupo-cab">
            <span class="nav-ico">${ico(mod.ico)}</span>
            <span class="nav-txt">${esH(mod.n)}</span>
            <span class="nav-badge" data-nav-badge="${mod.k}"${vg ? '' : ' hidden'}>${vg || 0}</span>
            <span class="nav-chev" aria-hidden="true">${ico('atras')}</span>
          </summary>
          <div class="nav-items">${items}</div>
        </details>`;
      }).join('');

      const htmlMas = `<div class="nav-mas">
        <div class="nav-sec-lbl">Más</div>
        ${verAyuda ? `<button type="button" class="nav-item nav-mas-it" data-nav-acc="ayuda"><span class="nav-ico">${ico('info')}</span><span class="nav-txt">Ayuda</span></button>` : ''}
        ${verGente ? `<button type="button" class="nav-item nav-mas-it" data-nav-acc="gente"><span class="nav-ico">${ico('llave')}</span><span class="nav-txt">Personas y permisos</span></button>` : ''}
        <button type="button" class="nav-item nav-mas-it" data-nav-acc="persona"><span class="nav-ico">${ico('persona')}</span><span class="nav-txt">Cambiar de persona</span></button>
        <button type="button" class="nav-item nav-mas-it" id="navTema" data-nav-acc="tema"><span class="nav-ico">${ico(tInfo.ico)}</span><span class="nav-txt">${esH(tInfo.txt)}</span></button>
        <button type="button" class="nav-item nav-mas-it nav-salir" data-nav-acc="salir"><span class="nav-ico">${ico('salir')}</span><span class="nav-txt">Salir</span></button>
      </div>`;

      nav.innerHTML = `<div class="nav-cab nav-cab-movil">
          <span class="nav-cab-t">Menú</span>
          <button type="button" class="nav-cerrar" id="btnCerrarMenu" aria-label="Cerrar menú">${ico('x')}</button>
        </div>
        <div class="nav-cuerpo">
          <div class="nav-bloque">${htmlInicio}</div>
          ${grupos.length ? `<div class="nav-sec-lbl">Módulos</div><div class="nav-grupos">${htmlGrupos}</div>` : ''}
          ${htmlMas}
        </div>`;
    } else {
      // Asegurar que el grupo del módulo actual quede abierto aunque se haya cerrado a mano antes de navegar
      if (vista !== 'inicio') {
        const d = nav.querySelector(`details.nav-grupo[data-mod="${vista}"]`);
        if (d && !d.open) d.open = true;
      }
      repintarInsignias();
      actualizarTemaNav();
    }

    repintarBarra(p, vista, grupos, pendRepintar);
    actualizarBotonNuevo();
    actualizarHash();
    refrescarBuscarAbierto();
  }

  // Si el buscador está abierto con texto y llegan datos nuevos (por ejemplo, justo después de entrar o con mala señal),
  // se vuelve a buscar para que no se quede en «Sin resultados». Solo cambia la lista si los resultados cambiaron.
  function refrescarBuscarAbierto() {
    const bd = $('shBuscar'), qEl = $('qGlobal'), lista = $('buscarLista');
    if (!bd || bd.hidden || !qEl || !lista || !qEl.value.trim()) return;
    const antes = lista.textContent, idx = idxBuscar;
    pintarBuscar(qEl.value);
    if (lista.textContent === antes && idx >= 0 && idx < opsBuscar.length) marcarActivoBuscar(idx);
  }

  /* ---------- cajón móvil (< 1024 px) ---------- */
  function abrirCajon() {
    if (esPC()) return;
    const nav = $('navLateral'), fondo = $('navFondo'), btn = $('btnMenu');
    if (!nav || nav.hidden) return;
    cerrarNuevo(false);
    cajonAbierto = true;
    nav.classList.add('abierto');
    nav.setAttribute('role', 'dialog');
    nav.setAttribute('aria-modal', 'true');
    if (fondo) fondo.hidden = false;
    document.body.classList.add('con-cajon');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      if (!cajonAbierto) return;
      const destino = nav.querySelector('[aria-current="page"]') || $('btnCerrarMenu') || nav.querySelector(FOCO);
      if (destino) try { destino.focus({ preventScroll: true }); } catch (e) {}
    });
  }

  function cerrarCajon(devolverFoco) {
    const nav = $('navLateral'), fondo = $('navFondo'), btn = $('btnMenu');
    if (!cajonAbierto) return;
    cajonAbierto = false;
    if (nav) {
      nav.classList.remove('abierto');
      nav.removeAttribute('role');
      nav.removeAttribute('aria-modal');
    }
    if (fondo) fondo.hidden = true;
    document.body.classList.remove('con-cajon');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    if (devolverFoco && btn && !btn.hidden && btn.offsetParent !== null) {
      try { btn.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  /* ---------- menú «+» (#btnNuevo / #menuNuevo) ---------- */
  function abrirNuevo() {
    const btn = $('btnNuevo'), menu = $('menuNuevo');
    if (!btn || !menu || btn.hidden) return;
    cerrarCajon(false);
    const grupos = MODS
      .filter(m => puedeVerMod(m.k))
      .map(m => ({ mod: m, items: modAcciones(m) }))
      .filter(g => g.items.length > 0);
    if (!grupos.length) { actualizarBotonNuevo(); return; }
    accionesNuevo = [];
    menu.innerHTML = grupos.map((g, gi) => {
      const gid = `mn-g-${gi}`;
      const botones = g.items.map(acc => {
        const idx = accionesNuevo.push(acc) - 1;
        return `<button type="button" class="menu-nuevo-it" role="menuitem" data-mn-idx="${idx}">${ico(acc.ico || g.mod.ico)}<span>${esH(acc.n)}</span></button>`;
      }).join('');
      return `<div class="menu-nuevo-grupo" role="group" aria-labelledby="${gid}">
        <div class="menu-nuevo-t" id="${gid}" role="presentation">${ico(g.mod.ico)}<span>${esH(g.mod.n)}</span></div>
        ${botones}
      </div>`;
    }).join('');
    nuevoAbierto = true;
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    const primero = menu.querySelector('[role="menuitem"]');
    if (primero) try { primero.focus({ preventScroll: true }); } catch (e) {}
  }

  function cerrarNuevo(devolverFoco) {
    const btn = $('btnNuevo'), menu = $('menuNuevo');
    if (!nuevoAbierto) return;
    nuevoAbierto = false;
    if (menu) menu.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
    if (devolverFoco && btn && !btn.hidden && btn.offsetParent !== null) {
      try { btn.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  /* ---------- buscador global (#shBuscar / #qGlobal) ---------- */
  function coincideTexto(item, palabras) {
    if (!palabras.length) return true;
    const base = norm(item.buscarTxt || `${item.titulo || ''} ${item.sub || ''}`);
    return palabras.every(w => base.includes(w));
  }

  function construirGruposBuscar(texto) {
    const A = App();
    if (!A || !A.S || !A.S.persona) return [];
    const q = String(texto || '').trim();
    const palabras = norm(q).split(/\s+/).filter(Boolean);
    const permitidos = MODS.filter(m => puedeVerMod(m.k));

    const irA = [{ titulo: 'Inicio', sub: 'Resumen y módulos', ico: 'inicio', buscarTxt: 'inicio resumen modulos', abrir: () => A.irA('inicio') }];
    if (puedeGestionarCuentas(A.S.persona) && typeof A.abrirGente === 'function') {
      irA.push({ titulo: 'Personas y permisos', sub: 'Cuentas, roles y accesos', ico: 'llave', buscarTxt: 'personas permisos cuentas usuarios roles claves invitaciones', abrir: () => A.abrirGente() });
    }
    permitidos.forEach(m => {
      const secs = modSecciones(m);
      if (secs.length) {
        secs.forEach(([sk, sn]) => {
          irA.push({ titulo: sn, sub: m.n, ico: m.ico, buscarTxt: `${sn} ${m.n}`, abrir: () => A.irA(m.k, sk) });
        });
      } else {
        irA.push({ titulo: m.n, sub: 'Módulo', ico: m.ico, buscarTxt: m.n, abrir: () => A.irA(m.k) });
      }
    });

    const accs = [];
    permitidos.forEach(m => {
      modAcciones(m).forEach(acc => {
        accs.push({ titulo: acc.n, sub: m.n, ico: acc.ico || m.ico, buscarTxt: `${acc.n} ${m.n}`, abrir: () => acc.hacer() });
      });
    });

    const grupos = [];
    const irFiltrado = palabras.length ? irA.filter(x => coincideTexto(x, palabras)) : irA;
    if (irFiltrado.length) grupos.push({ titulo: 'Ir a', items: irFiltrado });
    const accFiltrado = palabras.length ? accs.filter(x => coincideTexto(x, palabras)) : accs;
    if (accFiltrado.length) grupos.push({ titulo: 'Acciones', items: accFiltrado });

    if (q) {
      permitidos.forEach(m => {
        const res = modBuscar(m, q);
        if (res.length) {
          grupos.push({
            titulo: m.n,
            items: res.map(r => ({
              titulo: String(r.titulo || ''),
              sub: String(r.sub || ''),
              ico: r.ico || m.ico,
              abrir: r.abrir
            }))
          });
        }
      });
    }
    return grupos;
  }

  function marcarActivoBuscar(nuevoIdx) {
    const lista = $('buscarLista'), qEl = $('qGlobal');
    if (!lista || !qEl) return;
    if (!opsBuscar.length) {
      idxBuscar = -1;
      qEl.removeAttribute('aria-activedescendant');
      return;
    }
    const n = opsBuscar.length;
    idxBuscar = ((nuevoIdx % n) + n) % n;
    lista.querySelectorAll('[role="option"]').forEach((el, i) => {
      const act = i === idxBuscar;
      el.setAttribute('aria-selected', String(act));
      el.classList.toggle('activo', act);
      if (act) {
        qEl.setAttribute('aria-activedescendant', el.id);
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function pintarBuscar(texto) {
    const lista = $('buscarLista'), vacio = $('buscarVacio'), qEl = $('qGlobal'), btnLimpiar = $('btnLimpiarBuscar');
    if (!lista || !qEl) return;
    if (btnLimpiar) btnLimpiar.hidden = !String(texto || '').length;

    const grupos = construirGruposBuscar(texto);
    opsBuscar = [];
    const html = grupos.map((g, gi) => {
      const gid = `bg-${gi}`;
      const botones = g.items.map(it => {
        const idx = opsBuscar.push(it) - 1;
        return `<button type="button" class="buscar-op${idx === 0 ? ' activo' : ''}" role="option" id="bo-${idx}" data-b-idx="${idx}" aria-selected="${idx === 0}" tabindex="-1">
          <span class="buscar-op-ico" aria-hidden="true">${ico(it.ico || 'buscar')}</span>
          <span class="buscar-op-t"><b>${esH(it.titulo)}</b>${it.sub ? `<span class="meta">${esH(it.sub)}</span>` : ''}</span>
          <span class="buscar-op-ir" aria-hidden="true">${ico('flecha')}</span>
        </button>`;
      }).join('');
      return `<div class="buscar-grupo" role="group" aria-labelledby="${gid}">
        <div class="buscar-grupo-t" id="${gid}" role="presentation">${esH(g.titulo)}</div>
        ${botones}
      </div>`;
    }).join('');

    if (opsBuscar.length) {
      lista.innerHTML = html;
      lista.hidden = false;
      if (vacio) vacio.hidden = true;
      qEl.setAttribute('aria-expanded', 'true');
      idxBuscar = 0;
      qEl.setAttribute('aria-activedescendant', 'bo-0');
    } else {
      lista.innerHTML = '';
      lista.hidden = true;
      if (vacio) {
        vacio.innerHTML = UI.vacio('buscar', 'Sin resultados', 'Prueba con otro nombre, código, placa o sección.');
        vacio.hidden = false;
      }
      qEl.setAttribute('aria-expanded', 'false');
      qEl.removeAttribute('aria-activedescendant');
      idxBuscar = -1;
    }
  }

  function elegirResultado(idx) {
    const it = opsBuscar[idx];
    if (!it || typeof it.abrir !== 'function') return;
    cerrarBuscar();
    it.abrir();
  }

  function abrirBuscar() {
    const A = App(), bd = $('shBuscar'), qEl = $('qGlobal');
    if (!A || !A.S || !A.S.persona || !bd || !qEl) return;
    cerrarNuevo(false);
    cerrarCajon(false);
    qEl.value = '';
    pintarBuscar('');
    A.abrirHoja('shBuscar');
    try { qEl.focus({ preventScroll: true }); } catch (e) {}
    requestAnimationFrame(() => {
      if (!bd.hidden) try { qEl.focus({ preventScroll: true }); } catch (e) {}
    });
  }

  function cerrarBuscar() {
    const A = App();
    if (A && typeof A.cerrarHoja === 'function') A.cerrarHoja('shBuscar');
    else if ($('shBuscar')) $('shBuscar').hidden = true;
  }

  function cerrarTodo() {
    cerrarCajon(false);
    cerrarNuevo(false);
    cerrarBuscar();
    cerrarMasMod();
    claveMenu = '';
    claveBarra = '';
    ultimaRuta = '';
  }

  function manejarEscape() {
    if (nuevoAbierto) { cerrarNuevo(true); return true; }
    if (cajonAbierto) { cerrarCajon(true); return true; }
    return false;
  }

  /* ---------- conexión de eventos ---------- */
  function conectar() {
    const btnMenu = $('btnMenu'), fondo = $('navFondo'), nav = $('navLateral');
    const btnBuscar = $('btnBuscar'), qEl = $('qGlobal'), listaBuscar = $('buscarLista'), btnLimpiar = $('btnLimpiarBuscar');
    const btnNuevo = $('btnNuevo'), menuNuevo = $('menuNuevo');
    const barraMod = $('barraMod'), masCuerpo = $('masModCuerpo');

    if (barraMod) {
      barraMod.addEventListener('click', e => {
        const mas = e.target.closest('[data-mas-mod]');
        if (mas) { abrirMasMod(mas); return; }
        const btn = e.target.closest('.tab[data-mod]');
        if (!btn) return;
        const A = App();
        if (!A || !A.irA) return;
        A.irA(btn.dataset.mod, btn.dataset.sec || '');
      });
    }
    if (masCuerpo) {
      masCuerpo.addEventListener('click', e => {
        const it = e.target.closest('.mas-mod-it[data-mod]');
        if (!it) return;
        const A = App();
        if (!A || !A.irA) return;
        cerrarMasMod();
        A.irA(it.dataset.mod, it.dataset.sec || '');
      });
    }

    if (btnMenu) btnMenu.addEventListener('click', () => { if (cajonAbierto) cerrarCajon(true); else abrirCajon(); });
    if (fondo) fondo.addEventListener('click', () => cerrarCajon(true));

    if (nav) {
      // Guardar qué grupos deja abiertos/cerrados la persona.
      nav.addEventListener('toggle', e => {
        const d = e.target;
        if (!d || !d.classList || !d.classList.contains('nav-grupo')) return;
        const mod = d.dataset.mod;
        if (!mod) return;
        estadoNav[mod] = !!d.open;
        guardarNav(estadoNav);
      }, true);

      nav.addEventListener('click', e => {
        if (e.target.closest('#btnCerrarMenu')) { cerrarCajon(true); return; }
        const acc = e.target.closest('[data-nav-acc]');
        if (acc) {
          const A = App(), que = acc.dataset.navAcc;
          if (!A) return;
          if (que === 'tema') {
            if (window.UI && typeof window.UI.cambiarTema === 'function') window.UI.cambiarTema();
            else if ($('btnTema')) $('btnTema').click();
            return;
          }
          cerrarCajon(false);
          if (que === 'ayuda' && A.abrirAyuda) A.abrirAyuda(A.S.vista);
          else if (que === 'gente' && A.abrirGente) A.abrirGente();
          else if (que === 'persona' && A.abrirPersona) A.abrirPersona();
          else if (que === 'salir' && A.salir) A.salir();
          return;
        }
        const it = e.target.closest('.nav-item[data-mod]');
        if (!it) return;
        const A = App();
        if (!A || !A.irA) return;
        cerrarCajon(false);
        A.irA(it.dataset.mod, it.dataset.sec || '');
      });
    }

    if (btnBuscar) btnBuscar.addEventListener('click', abrirBuscar);
    if (qEl) {
      qEl.addEventListener('input', () => pintarBuscar(qEl.value));
      qEl.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); marcarActivoBuscar(idxBuscar + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); marcarActivoBuscar(idxBuscar - 1); }
        else if (e.key === 'Home' && opsBuscar.length) { e.preventDefault(); marcarActivoBuscar(0); }
        else if (e.key === 'End' && opsBuscar.length) { e.preventDefault(); marcarActivoBuscar(opsBuscar.length - 1); }
        else if (e.key === 'Enter' && idxBuscar >= 0 && opsBuscar[idxBuscar]) { e.preventDefault(); elegirResultado(idxBuscar); }
      });
    }
    if (btnLimpiar) btnLimpiar.addEventListener('click', () => {
      if (!qEl) return;
      qEl.value = '';
      pintarBuscar('');
      qEl.focus();
    });
    if (listaBuscar) {
      listaBuscar.addEventListener('click', e => {
        const op = e.target.closest('[data-b-idx]');
        if (op) elegirResultado(Number(op.dataset.bIdx));
      });
    }

    if (btnNuevo) btnNuevo.addEventListener('click', e => {
      e.stopPropagation();
      if (nuevoAbierto) cerrarNuevo(true); else abrirNuevo();
    });
    if (menuNuevo) {
      menuNuevo.addEventListener('click', e => {
        const it = e.target.closest('[data-mn-idx]');
        if (!it) return;
        const acc = accionesNuevo[Number(it.dataset.mnIdx)];
        cerrarNuevo(false);
        if (acc && typeof acc.hacer === 'function') acc.hacer();
      });
      menuNuevo.addEventListener('keydown', e => {
        const items = [...menuNuevo.querySelectorAll('[role="menuitem"]')];
        if (!items.length) return;
        const i = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
        else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
        else if (e.key === 'Tab') cerrarNuevo(false);
      });
    }

    // Clic fuera de #menuNuevo lo cierra.
    document.addEventListener('click', e => {
      if (nuevoAbierto && !e.target.closest('#nuevoWrap')) cerrarNuevo(false);
    });

    // Atajos de teclado globales (Ctrl+K / Cmd+K y «/») y trampa de foco en el cajón móvil.
    document.addEventListener('keydown', e => {
      if (e.key === 'Tab' && cajonAbierto && !esPC() && !(window.UI && window.UI.arriba && window.UI.arriba())) {
        const f = [...nav.querySelectorAll(FOCO)].filter(x => x.offsetParent !== null || x === document.activeElement);
        if (f.length) {
          const pri = f[0], ult = f[f.length - 1];
          if (e.shiftKey && (document.activeElement === pri || !nav.contains(document.activeElement))) { e.preventDefault(); ult.focus(); }
          else if (!e.shiftKey && (document.activeElement === ult || !nav.contains(document.activeElement))) { e.preventDefault(); pri.focus(); }
        }
        return;
      }

      const A = App();
      if (!A || !A.S || !A.S.persona || !document.body.classList.contains('en-app')) return;
      if (document.querySelector('.cam, .visor')) return;
      const arriba = window.UI && window.UI.arriba ? window.UI.arriba() : null;

      if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key || '').toLowerCase() === 'k') {
        if (arriba && arriba.id !== 'shBuscar') return;
        e.preventDefault();
        if (arriba && arriba.id === 'shBuscar') cerrarBuscar(); else abrirBuscar();
        return;
      }

      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !arriba) {
        const t = e.target;
        if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
        e.preventDefault();
        abrirBuscar();
      }
    });

    // Al pasar de teléfono a PC se limpia el estado de cajón móvil y hoja «Más».
    if (MQ_PC && MQ_PC.addEventListener) {
      MQ_PC.addEventListener('change', () => {
        if (esPC()) {
          if (cajonAbierto) cerrarCajon(false);
          cerrarMasMod();
        }
      });
    }

    // Si cambia el tema desde el encabezado o desde «Más», se actualiza el texto del ítem.
    window.addEventListener('app:tema-cambio', actualizarTemaNav);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar);
  else conectar();

  window.Nav = Object.freeze({
    repintar, repintarInsignias, abrirCajon, cerrarCajon, abrirBuscar, cerrarBuscar, abrirNuevo, cerrarNuevo, abrirMasMod, cerrarMasMod, cerrarTodo, manejarEscape
  });
})();
