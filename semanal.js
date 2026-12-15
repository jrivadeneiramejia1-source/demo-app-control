/* semanal.js — Informe semanal de coordinadores y TI para la reunión del miércoles (Fase D3).
   - Quienes tienen la función `informeSemanal` («Da informe en la reunión del miércoles») llenan y envían su informe
     en la colección `informesSemanales/{semanaIni}_{claveAutor}`, con borrador automático en `sessionStorage`,
     cifras automáticas de su módulo (si tienen uno) y descarga en PDF y Excel.
   - La Jefe y los Gerentes ven todos los informes enviados en Inicio («Informes de coordinadores: X de Y enviados»)
     y como nueva área «Coordinadores» dentro del Informe general, con la lista «Falta por enviar» (los borradores
     nunca muestran su texto: solo dicen «tiene borrador»).
   Expone window.Semanal (congelado). */
(function () {
  'use strict';
  const A = () => window.App;
  const $ = id => document.getElementById(id);
  const esH = v => (A() ? A().esH(v) : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const ico = n => (window.ico ? window.ico(n) : '');
  const D = () => A().S.datos;
  const yo = () => A().S.persona;

  const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MAX_TXT = 2000;
  const MAX_CIFRAS = 10;
  const SS_PREF = 'semanal.borr.';

  /* ---------- fechas y claves ---------- */
  function aIso(v) {
    if (!v) return '';
    if (typeof v === 'string') return v;
    if (v instanceof Date) return Number.isFinite(v.getTime()) ? v.toISOString() : '';
    if (typeof v === 'object') {
      if (typeof v.toDate === 'function') {
        try { const d = v.toDate(); return d instanceof Date && Number.isFinite(d.getTime()) ? d.toISOString() : ''; } catch (e) { return ''; }
      }
      if (typeof v.seconds === 'number') return new Date(v.seconds * 1000).toISOString();
    }
    return '';
  }
  function fechaEnvioCorta(v) {
    const iso = aIso(v); if (!iso) return '';
    const t = Date.parse(iso); if (!Number.isFinite(t)) return '';
    const c = new Date(t - 5 * 3600000);
    const h = c.getUTCHours(), min = String(c.getUTCMinutes()).padStart(2, '0');
    return `${DIAS_SEM[c.getUTCDay()]} ${c.getUTCDate()}, ${h % 12 || 12}:${min} ${h < 12 ? 'a. m.' : 'p. m.'}`;
  }
  function sumarDiasIso(iso, n) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return '';
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }
  const claveAutor = c => String(c || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const docId = (semIni, correo) => `${semIni}_${claveAutor(correo)}`;
  const semanaActual = () => {
    const p = window.Informes.periodo('semana');
    return { semanaIni: p.desde, semanaFin: sumarDiasIso(p.desde, 6), periodo: p };
  };
  const etiquetaSemana = (sI, sF) => {
    const fin = sF || sumarDiasIso(sI, 6);
    const p = window.Informes.periodo('fechas', window.Informes.hoyCol(), sI, fin);
    return p ? p.etiqueta : `${sI} a ${fin}`;
  };

  /* ---------- permisos y listas ---------- */
  const puedeLlenar = p => !!(p && window.DEMO.funcionDe(p, 'informeSemanal'));
  const esDireccion = p => !!(p && ['jefe', 'gerente', 'admin'].includes(p.rol));
  const todosInformes = () => (D().informesSemanales || []).slice();
  const misInformes = () => {
    const p = yo(); if (!p) return [];
    const c = String(p.correo || '').toLowerCase();
    return todosInformes().filter(x => String(x.autor || '').toLowerCase() === c).sort((a, b) => String(b.semanaIni).localeCompare(String(a.semanaIni)));
  };
  const informeDe = (correo, semIni) => {
    const c = String(correo || '').toLowerCase();
    return todosInformes().find(x => String(x.autor || '').toLowerCase() === c && x.semanaIni === semIni) || null;
  };
  /** Personas que deben enviar informe semanal: en la demo, las 9 del organigrama; con cuentas propias, los usuarios activos con informeSemanal. */
  function quienesDanInforme() {
    const p = yo(), DM = window.DEMO;
    if (!p) return [];
    if (p.prueba) {
      return DM.PERSONAS.filter(x => DM.funcionDe(x, 'informeSemanal')).map(x => ({
        correo: x.correo, nombre: x.nombre, cargo: x.cargo || x.rolTxt, area: x.unidad || x.area, rol: x.rol
      }));
    }
    const us = (D().usuarios || []).filter(u => u && u.activo === true);
    if (us.length) {
      return us.filter(u => {
        const per = DM.armar(u.rol, u.nombre, u.correo, '', { real: true, permisos: u.permisos, funciones: u.funciones });
        return per && DM.funcionDe(per, 'informeSemanal');
      }).map(u => {
        const r = DM.rolDe(u.rol);
        return { correo: String(u.correo || '').toLowerCase(), nombre: u.nombre, cargo: r ? r.cargo : u.rol, area: r ? r.area : '', rol: u.rol };
      });
    }
    // Gerente con cuenta propia (no lista usuarios por seguridad): arma la lista a partir de quienes ya tienen informes.
    const mapa = new Map();
    todosInformes().forEach(x => {
      const c = String(x.autor || '').toLowerCase();
      if (c && !mapa.has(c)) mapa.set(c, { correo: c, nombre: x.nombre || c, cargo: x.cargo || '', area: x.area || '', rol: '' });
    });
    return Array.from(mapa.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  function estadoSemana(semIni) {
    const esperados = quienesDanInforme();
    const deSem = todosInformes().filter(x => x.semanaIni === semIni);
    const porCorreo = new Map(deSem.map(x => [String(x.autor || '').toLowerCase(), x]));
    const enviados = deSem.filter(x => x.estado === 'enviado').sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'));
    const faltan = esperados.filter(e => {
      const doc = porCorreo.get(e.correo);
      return !doc || doc.estado !== 'enviado';
    }).map(e => {
      const doc = porCorreo.get(e.correo);
      return Object.assign({}, e, { estado: doc && doc.estado === 'borrador' ? 'borrador' : 'sin-empezar' });
    });
    return { semIni, semFin: sumarDiasIso(semIni, 6), esperados, enviados, faltan };
  }

  /* ---------- cifras automáticas del módulo propio (fase D1) ---------- */
  function periodoParaAuto(semIni, semFin) {
    const act = semanaActual();
    if (semIni === act.semanaIni) return act.periodo;
    const ant = window.Informes.periodo('semanaAnt');
    if (semIni === ant.desde) return ant;
    return window.Informes.periodo('fechas', window.Informes.hoyCol(), semIni, semFin || sumarDiasIso(semIni, 6));
  }
  function cifrasAutomaticas(p, semIni, semFin) {
    if (!p || !window.Informes) return null;
    const per = periodoParaAuto(semIni, semFin), perm = m => (p.permisos && p.permisos[m]) || 'no';
    const DM = window.DEMO;
    if (p.rol === 'jefe' && A().informeGeneral) {
      const gen = A().informeGeneral({ periodo: per, sede: 'Todas', areas: ['vehiculos', 'inventario', 'equipos', 'reuniones'] });
      const cifras = [];
      (gen.areas || []).forEach(ar => {
        const c0 = ar.informe && ar.informe.cifras && ar.informe.cifras[0];
        if (c0) cifras.push(Object.assign({}, c0, { t: `${ar.titulo}: ${c0.t}` }));
      });
      return {
        titulo: 'Resumen de las 4 áreas', modulo: 'general', cifras,
        abrirCompleto: () => A().abrirInformeGeneral && A().abrirInformeGeneral()
      };
    }
    if (['coordina', 'compra'].includes(perm('inventario')) && window.Inventario && window.Inventario.informe) {
      const inf = window.Inventario.informe({ periodo: per, sede: 'Todas', incluir: ['compras'] });
      return {
        titulo: 'Compras (Inventario)', modulo: 'inventario', cifras: (inf.cifras || []).slice(0, 4),
        abrirCompleto: () => window.Informes.abrir({
          modulo: 'inventario', titulo: 'Inventario', sedes: ['Todas'].concat(DM.BODEGAS), sedeLabel: 'Bodega',
          incluirOpciones: [['bodega', 'Bodega (existencias y movimientos)', 'Bodega'], ['compras', 'Compras'], ['pedidos', 'Pedidos de material']],
          construir: o => window.Inventario.informe(o)
        })
      };
    }
    if (perm('inventario') === 'bodega' && window.Inventario && window.Inventario.informe) {
      const inf = window.Inventario.informe({ periodo: per, sede: 'Todas' });
      return {
        titulo: 'Inventario (Bodega)', modulo: 'inventario', cifras: (inf.cifras || []).slice(0, 4),
        abrirCompleto: () => window.Informes.abrir({
          modulo: 'inventario', titulo: 'Inventario', sedes: ['Todas'].concat(DM.BODEGAS), sedeLabel: 'Bodega',
          sedeDefecto: DM.sedeDe(p),
          incluirOpciones: [['bodega', 'Bodega (existencias y movimientos)', 'Bodega'], ['compras', 'Compras'], ['pedidos', 'Pedidos de material']],
          construir: o => window.Inventario.informe(o)
        })
      };
    }
    if (perm('vehiculos') === 'autoriza' && window.Vehiculos && window.Vehiculos.informe) {
      const todas = DM.veSede(p, 'vehiculos') === 'todas', sede = todas ? 'Todas' : DM.sedeDe(p);
      const inf = window.Vehiculos.informe({ periodo: per, sede });
      return {
        titulo: todas ? 'Vehículos (3 sedes)' : `Vehículos (${sede})`, modulo: 'vehiculos', cifras: (inf.cifras || []).slice(0, 4),
        abrirCompleto: () => window.Informes.abrir({
          modulo: 'vehiculos', titulo: 'Vehículos', sedes: todas ? ['Todas'].concat(DM.SEDES) : [sede],
          construir: o => window.Vehiculos.informe(o)
        })
      };
    }
    if (['soporte', 'encargado'].includes(perm('equipos')) && window.Equipos && window.Equipos.informe) {
      const todas = DM.veSede(p, 'equipos') === 'todas', sede = todas ? 'Todas' : DM.sedeDe(p);
      const inf = window.Equipos.informe({ periodo: per, sede });
      return {
        titulo: todas ? 'Equipos TI (3 sedes)' : `Equipos TI (${sede})`, modulo: 'equipos', cifras: (inf.cifras || []).slice(0, 4),
        abrirCompleto: () => window.Informes.abrir({
          modulo: 'equipos', titulo: 'Equipos', sedes: todas ? ['Todas'].concat(DM.SEDES) : [sede],
          construir: o => window.Equipos.informe(o)
        })
      };
    }
    return null;
  }

  /* ---------- auto-guardado en sessionStorage ---------- */
  const ssKey = (correo, semIni) => `${SS_PREF}${claveAutor(correo)}.${semIni}`;
  function leerBorrLocal(correo, semIni) {
    try {
      const raw = sessionStorage.getItem(ssKey(correo, semIni));
      const o = raw ? JSON.parse(raw) : null;
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }
  function guardarBorrLocal(correo, semIni, datos) {
    try { sessionStorage.setItem(ssKey(correo, semIni), JSON.stringify(datos)); } catch (e) {}
  }
  function limpiarBorrLocal(correo, semIni) {
    try { sessionStorage.removeItem(ssKey(correo, semIni)); } catch (e) {}
  }
  function limpiarTodosBorrLocal() {
    try {
      const ks = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(SS_PREF)) ks.push(k);
      }
      ks.forEach(k => sessionStorage.removeItem(k));
    } catch (e) {}
  }

  /* ---------- tarjetas en Inicio ---------- */
  function htmlTarjetaInicio() {
    const p = yo();
    if (!puedeLlenar(p)) return '';
    const { semanaIni, semanaFin } = semanaActual();
    const doc = informeDe(p.correo, semanaIni);
    const etq = etiquetaSemana(semanaIni, semanaFin);
    let badge, desc;
    if (doc && doc.estado === 'enviado') {
      const envTxt = fechaEnvioCorta(doc.enviado || doc.actualizado);
      badge = A().pill('Enviado', 's-disco', 'check');
      desc = `Enviado el ${envTxt} · ${etq}`;
    } else if (doc && doc.estado === 'borrador') {
      const actTxt = fechaEnvioCorta(doc.actualizado);
      badge = A().pill('Borrador guardado', 's-org', 'lapiz');
      desc = `Borrador guardado${actTxt ? ' el ' + actTxt : ''} · falta enviarlo`;
    } else {
      badge = A().pill('Sin empezar', 's-pend', 'reloj');
      desc = `Sin empezar · ${etq}`;
    }
    return `<div class="section-label">Tu informe semanal</div>
      <button type="button" class="card clic inf-general-card sem-inicio-card" id="btnMiInformeSemanal" data-accion="mi-informe">
        <span class="ico">${ico('lapiz')}</span>
        <span class="ig-t">
          <span class="sem-inicio-cab"><b>Mi informe para la reunión del miércoles</b>${badge}</span>
          <span class="meta">${esH(desc)}</span>
        </span>
        <span class="ig-ir" aria-hidden="true">${ico('flecha')}</span>
      </button>`;
  }

  function htmlTarjetaDireccion() {
    const p = yo();
    if (!esDireccion(p)) return '';
    const { semanaIni } = semanaActual();
    const st = estadoSemana(semanaIni);
    const nEnv = st.enviados.length, nTot = Math.max(st.esperados.length, nEnv), nFal = st.faltan.length;
    return `<button type="button" class="card clic inf-general-card sem-dir-card" id="btnListaCoordinadores" data-accion="lista-coordinadores">
      <span class="ico">${ico('grupo')}</span>
      <span class="ig-t">
        <b>Informes de coordinadores: ${nEnv} de ${nTot} enviados</b>
        <span class="meta">${nFal ? `Falta${nFal === 1 ? '' : 'n'} ${nFal} por enviar` : 'Todos los coordinadores ya enviaron'} · toca para leer los informes</span>
      </span>
      <span class="ig-ir" aria-hidden="true">${ico('flecha')}</span>
    </button>`;
  }

  /* ---------- exportación PDF y Excel de un informe individual ---------- */
  function construirInformeIndividual(doc, auto) {
    const per = periodoParaAuto(doc.semanaIni, doc.semanaFin);
    const cifras = [];
    if (auto && Array.isArray(auto.cifras)) {
      auto.cifras.forEach(c => cifras.push(c));
    }
    const manuales = Array.isArray(doc.cifras) ? doc.cifras.filter(x => x && (x.t || x.v)) : [];
    const hecho = [];
    if (doc.hecho) hecho.push(`Qué se hizo: ${doc.hecho}`);
    if (doc.pendiente) hecho.push(`Qué quedó pendiente: ${doc.pendiente}`);
    manuales.forEach(c => hecho.push(`Cifra reportada — ${c.t}: ${c.v}`));
    const alertas = doc.problemas ? [{ nivel: 'naranja', txt: doc.problemas }] : [];
    const recomendaciones = doc.recomendaciones ? [{ txt: doc.recomendaciones, quien: doc.cargo || doc.nombre, porque: 'Recomendación reportada en el informe semanal.' }] : [];
    const temas = doc.temas ? [doc.temas] : [];
    const resumen = [];
    if (doc.hecho) resumen.push(doc.hecho);
    if (doc.pendiente) resumen.push(`Pendiente: ${doc.pendiente}`);
    if (doc.problemas) resumen.push(`Problemas o bloqueos: ${doc.problemas}`);
    const anexo = manuales.length ? {
      titulo: 'Cifras reportadas por el coordinador',
      columnas: ['Indicador', 'Valor'],
      filas: manuales.map(c => [c.t, c.v])
    } : null;
    const meta = {
      modulo: 'semanal',
      titulo: doc.cargo || doc.area || 'Coordinación',
      tituloCompleto: `Informe semanal · ${doc.nombre}${doc.cargo ? ' (' + doc.cargo + ')' : ''}`,
      sinSede: true,
      periodo: per,
      partes: ['resumen', 'alertas', 'detalle'],
      persona: { nombre: doc.nombre, cargo: doc.cargo, rolTxt: doc.area || '' },
      generadoEn: new Date().toISOString()
    };
    return { inf: { resumen, cifras, graficas: [], hecho, alertas, recomendaciones, temas, anexo }, meta };
  }

  async function descargarExcelIndividual(doc, auto) {
    const etq = etiquetaSemana(doc.semanaIni, doc.semanaFin);
    const sub = `${etq} · ${doc.nombre}${doc.cargo ? ' (' + doc.cargo + ')' : ''} · ${doc.estado === 'enviado' ? 'Enviado' : 'Borrador'} · Datos de ejemplo.`;
    const hojas = [{
      nombre: 'Informe semanal',
      titulo: `Informe semanal · ${doc.nombre}`,
      subtitulo: sub,
      columnas: [{ t: 'Sección', ancho: 26 }, { t: 'Contenido', ancho: 82 }],
      filas: [
        ['Nombre', doc.nombre || ''],
        ['Cargo', doc.cargo || ''],
        ['Área', doc.area || ''],
        ['Semana', etq],
        ['Estado', doc.estado === 'enviado' ? `Enviado (${fechaEnvioCorta(doc.enviado || doc.actualizado)})` : 'Borrador'],
        ['Qué se hizo', doc.hecho || '—'],
        ['Qué quedó pendiente', doc.pendiente || '—'],
        ['Problemas o bloqueos', doc.problemas || '—'],
        ['Recomendaciones', doc.recomendaciones || '—'],
        ['Temas para decidir', doc.temas || '—']
      ]
    }];
    const manuales = Array.isArray(doc.cifras) ? doc.cifras.filter(x => x && (x.t || x.v)) : [];
    const filasCif = [];
    if (auto && Array.isArray(auto.cifras)) {
      auto.cifras.forEach(c => filasCif.push(['Automática (' + auto.titulo + ')', c.t, window.Informes.formatoValor(c.valor, c.formato), c.detalle || '']));
    }
    manuales.forEach(c => filasCif.push(['Reportada', c.t, c.v, '']));
    if (filasCif.length) {
      hojas.push({
        nombre: 'Cifras',
        titulo: `Cifras de la semana · ${doc.nombre}`,
        subtitulo: sub,
        columnas: [{ t: 'Origen', ancho: 28 }, { t: 'Indicador', ancho: 34 }, { t: 'Valor', ancho: 20 }, { t: 'Detalle', ancho: 44 }],
        filas: filasCif
      });
    }
    await window.Excel.descargar({ archivo: `Informe semanal ${doc.semanaIni} ${doc.nombre}`, hojas });
  }

  /* ---------- área «Coordinadores» para el Informe general (Jefe y Gerentes) ---------- */
  function informesEnPeriodo(per) {
    const todos = todosInformes();
    if (!per) return todos;
    if (per.clave === 'semana' || per.clave === 'semanaAnt') {
      return todos.filter(x => x.semanaIni === per.desde);
    }
    return todos.filter(x => {
      const sI = x.semanaIni || '', sF = x.semanaFin || sumarDiasIso(sI, 6);
      return !!sI && sI <= per.hasta && sF >= per.desde;
    });
  }

  function informeArea({ periodo: per }) {
    const esperados = quienesDanInforme();
    const dePer = informesEnPeriodo(per);
    const enviados = dePer.filter(x => x.estado === 'enviado').sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'));
    const deAnt = per && per.anterior ? todosInformes().filter(x => x.estado === 'enviado' && x.semanaIni >= per.anterior.desde && x.semanaIni <= per.anterior.hasta) : [];
    const semRef = per && (per.clave === 'semana' || per.clave === 'semanaAnt') ? per.desde : semanaActual().semanaIni;
    const deSemRef = todosInformes().filter(x => x.semanaIni === semRef);
    const porCorreoRef = new Map(deSemRef.map(x => [String(x.autor || '').toLowerCase(), x]));
    const faltan = esperados.filter(e => {
      const doc = porCorreoRef.get(e.correo);
      return !doc || doc.estado !== 'enviado';
    }).map(e => {
      const doc = porCorreoRef.get(e.correo);
      return { nombre: e.nombre, cargo: e.cargo, area: e.area, correo: e.correo, estado: doc && doc.estado === 'borrador' ? 'borrador' : 'sin-empezar' };
    });
    const nBorr = faltan.filter(x => x.estado === 'borrador').length;
    const nSin = faltan.length - nBorr;
    const conProb = enviados.filter(x => String(x.problemas || '').trim().length > 0);
    const conTemas = enviados.filter(x => String(x.temas || '').trim().length > 0);
    const nEsperados = Math.max(esperados.length, enviados.length);

    const resumen = [
      `Se recibieron ${enviados.length} de ${nEsperados} informes semanales de coordinadores y TI${faltan.length ? ` (faltan ${faltan.length}: ${nBorr ? `${nBorr} con borrador y ` : ''}${nSin} sin empezar)` : ' (todos enviados)'}.`
    ];
    if (conProb.length) resumen.push(`${conProb.length} ${conProb.length === 1 ? 'área reportó' : 'áreas reportaron'} problemas o bloqueos para revisar en la reunión (${conProb.map(x => x.cargo || x.nombre).join(', ')}).`);
    if (conTemas.length) resumen.push(`Hay ${conTemas.length} ${conTemas.length === 1 ? 'tema' : 'temas'} para decidir propuestos por los coordinadores.`);

    const cifras = [
      { k: 'enviados', t: 'Informes enviados', tipo: 'periodo', valor: enviados.length, antes: deAnt.length, formato: 'entero', subirEsMalo: false,
        semaforo: faltan.length === 0 ? 'verde' : enviados.length >= Math.ceil(nEsperados / 2) ? 'naranja' : 'rojo',
        detalle: `De ${nEsperados} personas con informe semanal`,
        explicacion: 'Informes enviados por coordinadores y TI en el período (los borradores no cuentan hasta enviarse).' },
      { k: 'faltan', t: 'Falta por enviar (hoy)', tipo: 'hoy', valor: faltan.length, antes: null, formato: 'entero', subirEsMalo: true,
        semaforo: faltan.length === 0 ? 'verde' : faltan.length > 4 ? 'rojo' : 'naranja',
        detalle: faltan.length ? `${nBorr} con borrador · ${nSin} sin empezar` : 'Todos al día',
        explicacion: 'Coordinadores y TI que aún no envían su informe para la semana de la reunión.' },
      { k: 'problemas', t: 'Problemas reportados', tipo: 'periodo', valor: conProb.length, antes: deAnt.filter(x => String(x.problemas || '').trim()).length, formato: 'entero', subirEsMalo: true,
        semaforo: conProb.length > 0 ? 'naranja' : 'verde',
        detalle: conProb.length ? conProb.slice(0, 3).map(x => x.nombre.split(' ')[0]).join(', ') : 'Sin bloqueos reportados',
        explicacion: 'Cantidad de informes enviados que reportaron problemas o bloqueos.' },
      { k: 'temas', t: 'Temas para decidir', tipo: 'periodo', valor: conTemas.length, antes: deAnt.filter(x => String(x.temas || '').trim()).length, formato: 'entero', subirEsMalo: false,
        semaforo: conTemas.length > 0 ? 'naranja' : 'verde',
        detalle: conTemas.length ? 'Consolidados al final del informe' : 'Sin temas pendientes',
        explicacion: 'Informes enviados que trajeron decisiones para la reunión del miércoles.' }
    ];

    const graficas = [{
      titulo: 'Estado de los informes de coordinadores (hoy)', tipo: 'barras', formato: 'entero',
      lectura: `${enviados.length} enviados, ${nBorr} en borrador y ${nSin} sin empezar (de ${nEsperados} personas esperadas).`,
      datos: [
        { t: 'Enviados', n: enviados.length, tono: 'verde' },
        { t: 'Tiene borrador', n: nBorr, tono: 'naranja' },
        { t: 'Sin empezar', n: nSin, tono: 'rojo' }
      ]
    }];

    const alertas = [];
    if (faltan.length) {
      alertas.push({
        nivel: faltan.length > 4 ? 'rojo' : 'naranja',
        txt: `Falta por enviar (${faltan.length}): ${faltan.map(f => `${f.nombre}${f.estado === 'borrador' ? ' (tiene borrador)' : ''}`).join(', ')}.`
      });
    }
    conProb.slice(0, 2).forEach(x => alertas.push({ nivel: 'naranja', txt: `${x.nombre} (${x.cargo || x.area}): ${x.problemas}` }));

    const recomendaciones = [];
    if (faltan.length) {
      recomendaciones.push({
        txt: `Pedir el envío de los ${faltan.length} informes semanales pendientes antes de la reunión`,
        quien: 'Jefe y coordinadores pendientes',
        porque: `Aún faltan: ${faltan.map(f => `${f.nombre}${f.estado === 'borrador' ? ' (tiene borrador)' : ''}`).join(', ')}.`
      });
    }
    enviados.filter(x => String(x.recomendaciones || '').trim()).slice(0, 4).forEach(x => {
      recomendaciones.push({ txt: x.recomendaciones, quien: `${x.nombre}${x.cargo ? ' (' + x.cargo + ')' : ''}`, porque: `Propuesta enviada en su informe semanal (${x.area || x.cargo || 'Coordinación'}).` });
    });
    if (!recomendaciones.length) {
      recomendaciones.push({ txt: 'Mantener el envío semanal de informes antes del miércoles', quien: 'Coordinadores y TI', porque: 'Todos los informes de la semana llegaron sin recomendaciones pendientes.' });
    }

    const temas = conTemas.map(x => `${x.nombre}${x.cargo ? ' (' + x.cargo + ')' : ''}: ${x.temas}`);
    const hecho = enviados.map(x => `${x.nombre} (${x.cargo || x.area}): ${x.hecho}`);

    const coordinadores = enviados.map(x => ({
      id: x.id, nombre: x.nombre || '', cargo: x.cargo || '', area: x.area || '',
      semanaIni: x.semanaIni || '', semanaFin: x.semanaFin || '',
      enviado: fechaEnvioCorta(x.enviado || x.actualizado),
      actualizado: fechaEnvioCorta(x.actualizado),
      hecho: x.hecho || '', pendiente: x.pendiente || '', problemas: x.problemas || '',
      recomendaciones: x.recomendaciones || '', temas: x.temas || '',
      cifras: Array.isArray(x.cifras) ? x.cifras.filter(c => c && (c.t || c.v)) : []
    }));

    const subEx = `${per ? per.etiqueta : ''} · Solo informes enviados (los borradores no se muestran). Datos de ejemplo.`;
    const filasCoord = coordinadores.length ? coordinadores.map(c => [
      c.nombre, c.cargo, c.area, `${c.semanaIni} a ${c.semanaFin}`, c.enviado,
      c.hecho, c.pendiente, c.problemas, c.recomendaciones, c.temas,
      c.cifras.map(x => `${x.t}: ${x.v}`).join(' · ')
    ]) : [['Sin informes enviados en este período', '', '', '', '', '', '', '', '', '', '']];
    const filasTemas = conTemas.length ? conTemas.map(x => [x.nombre, x.cargo || '', x.area || '', x.temas]) : [['Sin temas propuestos por coordinadores', '', '', '']];

    const hojasExcel = [
      {
        nombre: 'Coordinadores',
        titulo: 'Informes semanales de coordinadores y TI',
        subtitulo: subEx,
        columnas: [
          { t: 'Nombre', ancho: 24 }, { t: 'Cargo', ancho: 24 }, { t: 'Área', ancho: 22 },
          { t: 'Semana', ancho: 24 }, { t: 'Enviado', ancho: 22 },
          { t: 'Qué se hizo', ancho: 44 }, { t: 'Qué quedó pendiente', ancho: 40 },
          { t: 'Problemas', ancho: 36 }, { t: 'Recomendaciones', ancho: 36 },
          { t: 'Temas para decidir', ancho: 36 }, { t: 'Cifras', ancho: 30 }
        ],
        filas: filasCoord
      },
      {
        nombre: 'Temas para decidir',
        titulo: 'Temas para decidir en la reunión del miércoles',
        subtitulo: subEx,
        columnas: [
          { t: 'Quién propone', ancho: 24 }, { t: 'Cargo', ancho: 24 },
          { t: 'Área', ancho: 22 }, { t: 'Tema para decidir', ancho: 64 }
        ],
        filas: filasTemas
      }
    ];

    return { resumen, cifras, graficas, hecho, alertas, recomendaciones, temas, coordinadores, faltan, hojasExcel };
  }

  /* ---------- límites de texto y cifras (coinciden con firestore.rules) ---------- */
  const MAX_CIFRA_T = 60;
  const MAX_CIFRA_V = 40;

  /** Corta un texto a `max` caracteres terminando en una frase o línea completa y «…». */
  function cortarTexto(txt, max = MAX_TXT) {
    const s = String(txt || '').replace(/\r\n/g, '\n').trim();
    if (!s || s.length <= max) return s;
    const lim = Math.max(1, max - 1);
    const rec = s.slice(0, lim);
    // 1. Preferir corte al final de una viñeta o línea completa (terminada en punto o salto de línea).
    const ultNl = rec.lastIndexOf('\n');
    if (ultNl >= Math.floor(lim * 0.35)) {
      const base = rec.slice(0, ultNl).trimEnd();
      if (base.length + 2 <= max) return `${base}\n…`;
      return `${base.slice(0, max - 1).trimEnd()}…`;
    }
    // 2. Corte al final de una frase completa (. ! ?).
    let ultFin = -1;
    for (let i = rec.length - 1; i >= Math.floor(lim * 0.35); i--) {
      const ch = rec[i];
      if ((ch === '.' || ch === '!' || ch === '?') && (i === rec.length - 1 || /\s/.test(rec[i + 1]))) {
        ultFin = i;
        break;
      }
    }
    if (ultFin >= 0) {
      const base = rec.slice(0, ultFin + 1).trimEnd();
      if (base.length + 2 <= max) return `${base} …`;
      return `${base.slice(0, max - 1).trimEnd()}…`;
    }
    // 3. Si es una sola frase larguísima sin puntos, cortar por espacio.
    const ultEsp = rec.lastIndexOf(' ');
    const base = (ultEsp >= Math.floor(lim * 0.5) ? rec.slice(0, ultEsp) : rec).trimEnd().replace(/[,;:\s]+$/, '');
    return `${base.slice(0, max - 1)}…`;
  }

  function unirVinetas(items, max = MAX_TXT) {
    const limpios = [];
    const vistos = new Set();
    (Array.isArray(items) ? items : []).forEach(x => {
      const t = String(x || '').replace(/^[\s•-]+/, '').replace(/\s+/g, ' ').trim();
      if (!t) return;
      const k = t.toLowerCase();
      if (vistos.has(k)) return;
      vistos.add(k);
      limpios.push(`• ${t}`);
    });
    if (!limpios.length) return '';
    let out = '';
    for (let i = 0; i < limpios.length; i++) {
      const sep = out ? '\n' : '';
      const sig = out + sep + limpios[i];
      const margen = i < limpios.length - 1 ? 2 : 0;
      if (sig.length + margen <= max) {
        out = sig;
      } else if (out) {
        return `${out}\n…`;
      } else {
        return cortarTexto(limpios.slice(i).join('\n'), max);
      }
    }
    return cortarTexto(out, max);
  }

  function unirTextos(actual, nuevo, max = MAX_TXT) {
    const a = String(actual || '').trim(), b = String(nuevo || '').trim();
    if (!a) return cortarTexto(b, max);
    if (!b) return cortarTexto(a, max);
    return cortarTexto(`${a}\n\n${b}`, max);
  }

  function cortarCorto(s, max) {
    const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    if (!t || t.length <= max) return t;
    return `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
  }

  function limpiarCifras(lista) {
    const out = [], vistos = new Set();
    (Array.isArray(lista) ? lista : []).forEach(c => {
      if (!c || out.length >= MAX_CIFRAS) return;
      const t = cortarCorto(c.t, MAX_CIFRA_T);
      const v = cortarCorto(c.v, MAX_CIFRA_V);
      if (!t || !v) return;
      const k = t.toLowerCase();
      if (vistos.has(k)) return;
      vistos.add(k);
      out.push({ t, v });
    });
    return out;
  }

  /* ---------- área de la persona y llenado automático (Fase F3) ---------- */
  function areaDe(p) {
    if (!p) return '';
    const perm = m => (p.permisos && p.permisos[m]) || 'no';
    if (p.rol === 'jefe') return 'jefe';
    if (['coordina', 'compra'].includes(perm('inventario'))) return 'compras';
    if (perm('inventario') === 'bodega') return 'bodega';
    if (perm('vehiculos') === 'autoriza') return 'vehiculos';
    if (['soporte', 'encargado'].includes(perm('equipos'))) return 'equipos';
    return '';
  }

  function etiquetaRangoBaja(per, semIni, semFin) {
    const raw = (per && per.etiqueta) || etiquetaSemana(semIni, semFin) || `${semIni} a ${semFin}`;
    return raw ? raw[0].toLowerCase() + raw.slice(1) : raw;
  }

  const num = v => Number(v) || 0;
  const pl = (n, u, p) => `${n} ${n === 1 ? u : p}`;
  const fmtCop = n => (A() && A().cop ? A().cop(n) : '$ ' + Math.round(num(n)).toLocaleString('es-CO'));
  const fmtKm = n => `${Math.round(num(n)).toLocaleString('es-CO')} km`;
  const fmtGal = n => `${num(n).toLocaleString('es-CO', { maximumFractionDigits: 2 })} gal`;
  const fmtCorta = f => (A() && A().fechaCorta ? A().fechaCorta(f) : String(f || '').slice(0, 10));
  const fCol = f => (window.Informes ? window.Informes.fechaCol(f) : String(f || '').slice(0, 10));
  const enR = (f, r) => { const d = fCol(f); return !!d && !!r && d >= r.desde && d <= r.hasta; };
  const diasDesde = (f, hoyC) => {
    const d = fCol(f);
    return d && window.Informes && d <= hoyC ? Math.max(0, window.Informes.diasEn(d, hoyC) - 1) : 0;
  };
  const diasHastaF = f => (A() && A().diasHasta ? A().diasHasta(f) : null);

  function cmpSem(actual, antes, fmt) {
    if (antes == null || !Number.isFinite(Number(antes))) return '';
    const a = Number(actual) || 0, b = Number(antes) || 0;
    if (b === 0 && a > 0) return 'sin datos la semana anterior';
    if (a === b) return 'igual que la semana anterior';
    const d = Math.abs(a - b);
    const dt = fmt === 'dinero' ? fmtCop(d) : fmt === 'km' ? fmtKm(d) : Math.round(d).toLocaleString('es-CO');
    return `${dt} ${a > b ? 'más' : 'menos'} que la semana anterior`;
  }

  const sinPunto = s => String(s || '').trim().replace(/\.+$/, '');
  const fraseRec = r => `${sinPunto(r.txt)}${r.porque ? ` (${sinPunto(r.porque)})` : ''}.`;

  function cifraDe(inf, clave) {
    return (inf && Array.isArray(inf.cifras) && inf.cifras.find(c => c.k === clave)) || null;
  }

  function llenarTransporte(p, per, datos) {
    const DM = window.DEMO, hoyC = window.Informes.hoyCol();
    const todas = DM.veSede(p, 'vehiculos') === 'todas';
    const sede = todas ? 'Todas' : DM.sedeDe(p);
    const enSede = x => sede === 'Todas' || DM.sedeDe(x) === sede;
    const inf = window.Vehiculos && window.Vehiculos.informe ? window.Vehiculos.informe({ periodo: per, sede }) : null;
    const cuadre = window.Cuadre && window.Cuadre.revisarVehiculos
      ? window.Cuadre.revisarVehiculos(datos, { sede: sede === 'Todas' ? '' : sede }) : null;

    const vehs = (datos.vehiculos || []).filter(enSede).slice().sort((a, b) => String(a.placa).localeCompare(String(b.placa)));
    const vehMap = new Map(vehs.map(v => [v.id, v]));
    const idsVeh = new Set(vehs.map(v => v.id));

    // Viajes (mismo emparejamiento salida -> llegada que vehiculos.js)
    const viajesPer = [];
    vehs.forEach(v => {
      const es = (datos.entregas || []).filter(e => e.vehiculoId === v.id).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
      es.forEach((e, k) => {
        if (e.tipo !== 'salida' || !enR(e.fecha, per)) return;
        const sig = es.slice(k + 1).find(x => x.tipo === 'llegada' || x.tipo === 'salida');
        const lleg = sig && sig.tipo === 'llegada' ? sig : null;
        viajesPer.push({ v, salida: e, llegada: lleg, km: lleg ? Math.max(0, num(lleg.km) - num(e.km)) : 0 });
      });
    });

    const tanPer = (datos.tanqueos || []).filter(t => idsVeh.has(t.vehiculoId) && enR(t.fecha, per));
    const galPer = tanPer.reduce((s, t) => s + num(t.galones), 0);
    const combPer = tanPer.reduce((s, t) => s + num(t.valor), 0);

    // Mantenimientos hechos en la semana
    const mttosPer = [];
    vehs.forEach(v => {
      (Array.isArray(v.mttos) ? v.mttos : []).forEach(m => {
        if (!m || typeof m !== 'object') return;
        const hs = Array.isArray(m.hechos) ? m.hechos.filter(h => h && typeof h === 'object')
          : (num(m.ultimoCosto) > 0 && m.ultimaFecha ? [{ fecha: m.ultimaFecha, costo: m.ultimoCosto }] : []);
        hs.forEach(h => { if (enR(h.fecha, per)) mttosPer.push({ v, tarea: m.tarea || 'Mantenimiento', costo: num(h.costo) }); });
      });
    });

    const novsCarros = (datos.novedades || []).filter(n => idsVeh.has(n.vehiculoId));
    const novNuevas = novsCarros.filter(n => enR(n.fecha, per));
    const novCerradas = novsCarros.filter(n => n.revisada && enR(n.revisadaEn || n.fecha, per));
    const novAbiertas = novsCarros.filter(n => !n.revisada).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));

    // Por conductor: salidas, km y novedades de la semana
    const condMap = new Map();
    const regCond = (nombre, correo) => {
      const nm = String(nombre || '').trim(), cr = String(correo || '').trim().toLowerCase();
      const k = cr || (nm ? 'n:' + nm.toLowerCase() : 'sin');
      let e = condMap.get(k);
      if (!e) { e = { nombre: nm || (cr ? cr : 'Sin conductor anotado'), salidas: 0, km: 0, novs: 0, placas: new Set() }; condMap.set(k, e); }
      else if (nm && e.nombre.includes('@')) e.nombre = nm;
      return e;
    };
    viajesPer.forEach(x => {
      const e = regCond(x.salida.conductor || x.v.conductor, x.salida.conductorCorreo || x.v.conductorCorreo);
      e.salidas++; e.km += x.km; e.placas.add(x.v.placa);
    });
    novNuevas.forEach(n => {
      const v = vehMap.get(n.vehiculoId);
      const nom = (v && v.conductor) || n.reporta || 'Sin conductor';
      const cor = n.conductorCorreo || (v && v.conductorCorreo) || '';
      const e = regCond(nom, cor);
      e.novs++; if (v) e.placas.add(v.placa);
    });
    const porCond = Array.from(condMap.values()).sort((a, b) => b.km - a.km || b.salidas - a.salidas || a.nombre.localeCompare(b.nombre, 'es'));

    // Cifras exactas del informe de Vehículos (para no recalcular distinto)
    const cSal = cifraDe(inf, 'salidas'), cKm = cifraDe(inf, 'km'), cCosto = cifraDe(inf, 'costo'), cDoc = cifraDe(inf, 'documentos');
    const nSal = cSal ? num(cSal.valor) : viajesPer.length;
    const totKm = cKm ? num(cKm.valor) : viajesPer.reduce((s, x) => s + x.km, 0);
    const costoTot = cCosto ? num(cCosto.valor) : combPer + mttosPer.reduce((s, x) => s + x.costo, 0) + novNuevas.reduce((s, n) => s + num(n.costo), 0);

    // 1. Qué se hizo
    const hecho = [];
    const cmpS = cSal ? cmpSem(nSal, cSal.antes, 'entero') : '';
    const cmpK = cKm ? cmpSem(totKm, cKm.antes, 'km') : '';
    hecho.push(`Se registraron ${pl(nSal, 'salida', 'salidas')}${cmpS ? ` (${cmpS})` : ''} y ${fmtKm(totKm)} recorridos${cmpK ? ` (${cmpK})` : ''}${sede === 'Todas' ? ' en las 3 sedes' : ` en ${sede}`}.`);
    if (tanPer.length) {
      hecho.push(`Tanqueos: ${pl(tanPer.length, 'tanqueo', 'tanqueos')} por ${fmtGal(galPer)} (${fmtCop(combPer)}).`);
    }
    if (mttosPer.length) {
      const totM = mttosPer.reduce((s, x) => s + x.costo, 0);
      hecho.push(`Mantenimientos hechos: ${pl(mttosPer.length, 'mantenimiento', 'mantenimientos')} por ${fmtCop(totM)} (${mttosPer.slice(0, 4).map(x => `${x.v.placa}: ${x.tarea}`).join('; ')}).`);
    }
    if (novCerradas.length) {
      hecho.push(`Novedades cerradas en la semana: ${pl(novCerradas.length, 'novedad', 'novedades')} (${novCerradas.slice(0, 4).map(n => n.placa).join(', ')}).`);
    }
    if (porCond.length) {
      hecho.push(`Por conductor: ${porCond.map(c => `${c.nombre} (${pl(c.salidas, 'salida', 'salidas')}, ${fmtKm(c.km)}${c.novs ? `, ${pl(c.novs, 'novedad', 'novedades')}` : ''})`).join('; ')}.`);
    }

    // 2. Qué falta
    const pendiente = [];
    if (novAbiertas.length) {
      pendiente.push(`Novedades abiertas (${novAbiertas.length}): ${novAbiertas.slice(0, 5).map(n => {
        const v = vehMap.get(n.vehiculoId);
        const cond = (v && v.conductor) || n.reporta || 'sin conductor';
        return `${n.placa} (${cond}): ${n.descripcion}`;
      }).join('; ')}.`);
    }
    const enTaller = vehs.filter(v => v.estado === 'en-taller').map(v => {
      const h = (Array.isArray(v.historial) ? v.historial : []).slice().reverse().find(x => x && /taller/i.test(x.texto || ''));
      const d = h && h.fecha ? diasDesde(h.fecha, hoyC) : 0;
      return { v, dias: d };
    });
    if (enTaller.length) {
      pendiente.push(`Carros en taller (${enTaller.length}): ${enTaller.map(x => `${x.v.placa}${x.dias ? ` (lleva ${pl(x.dias, 'día', 'días')})` : ''}`).join(', ')}.`);
    }
    const docsPend = [];
    vehs.forEach(v => [['soat', 'SOAT'], ['tecno', 'técnico-mecánica']].forEach(([k, nom]) => {
      const d = diasHastaF(v[k]);
      if (d == null || d <= 30) docsPend.push({ v, nom, d, fecha: v[k] || '' });
    }));
    docsPend.sort((a, b) => (a.d == null ? -9999 : a.d) - (b.d == null ? -9999 : b.d));
    if (docsPend.length) {
      pendiente.push(`Documentos vencidos o por vencer en ≤ 30 días (${docsPend.length}): ${docsPend.map(x => {
        const cond = x.v.conductor ? `, ${x.v.conductor}` : '';
        const est = x.d == null ? 'sin fecha' : x.d < 0 ? `venció hace ${pl(-x.d, 'día', 'días')}` : x.d === 0 ? 'vence hoy' : `vence en ${pl(x.d, 'día', 'días')}`;
        return `${x.v.placa}${cond} (${x.nom} ${est})`;
      }).join('; ')}.`);
    }
    const resProx = (datos.reservas || []).filter(r => enSede(r) && (r.estado === 'pedida' || (r.estado === 'aprobada' && String(r.fecha || '') >= hoyC)))
      .sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')));
    if (resProx.length) {
      pendiente.push(`Reservas próximas o por aprobar (${resProx.length}): ${resProx.slice(0, 4).map(r => `${fmtCorta(r.fecha)} ${r.destino} (${r.estado === 'pedida' ? 'por aprobar, pidió ' + (r.por || '') : 'aprobada, ' + (r.placa || 'sin placa')})`).join('; ')}.`);
    }

    // 3. Problemas
    const problemas = [];
    const conds2Nov = porCond.filter(c => c.novs >= 2);
    conds2Nov.forEach(c => {
      problemas.push(`${c.nombre} reportó ${c.novs} novedades esta semana (${Array.from(c.placas).join(', ')}).`);
    });
    const docsVenc = docsPend.filter(x => x.d == null || x.d < 0);
    docsVenc.forEach(x => {
      const est = x.d == null ? 'sin fecha registrada' : `vencida hace ${pl(-x.d, 'día', 'días')}`;
      problemas.push(`${x.v.placa}${x.v.conductor ? ` (conductor: ${x.v.conductor})` : ''}: ${x.nom} ${est} y no debe salir.`);
    });
    const enUsoLargo = cuadre ? cuadre.problemas.filter(x => x.tipo === 'veh-en-uso-largo') : [];
    enUsoLargo.forEach(x => problemas.push(`Carro en uso hace más de 3 días sin entrega: ${x.titulo} (${sinPunto(x.detalle)}).`));
    // Rendimiento raro de combustible en el período
    const raros = [];
    if (window.Vehiculos && window.Vehiculos.tramosDe) {
      vehs.forEach(v => {
        const ts = (datos.tanqueos || []).filter(t => t.vehiculoId === v.id).sort((a, b) => num(a.km) - num(b.km) || String(a.fecha).localeCompare(String(b.fecha)));
        window.Vehiculos.tramosDe(ts).forEach(x => {
          if (enR(x.t.fecha, per) && (x.raro || x.muyAlto)) raros.push({ v, x });
        });
      });
    }
    raros.forEach(({ v, x }) => {
      const kmg = Number(x.kmGal || 0).toLocaleString('es-CO', { maximumFractionDigits: 1 });
      const pr = Number(x.prom || 0).toLocaleString('es-CO', { maximumFractionDigits: 1 });
      problemas.push(`Consumo raro en ${v.placa}${v.conductor ? ` (${v.conductor})` : ''}: rindió ${kmg} km/gal frente a ${pr} km/gal normal (${fmtCorta(x.t.fecha)}).`);
    });
    // Fallas críticas de revisión en el período
    const cCrit = cifraDe(inf, 'criticas');
    if (cCrit && num(cCrit.valor) > 0) {
      problemas.push(`Hubo ${pl(num(cCrit.valor), 'falla crítica', 'fallas críticas')} de revisión preoperacional («no debía salir»).`);
    }
    // Otros problemas de Cuadre
    const otrosCuadre = cuadre ? cuadre.problemas.filter(x => x.tipo !== 'veh-en-uso-largo') : [];
    if (otrosCuadre.length) {
      problemas.push(`Cuadre de Vehículos encontró ${pl(otrosCuadre.length, 'dato que no cuadra', 'datos que no cuadran')}: ${otrosCuadre.slice(0, 3).map(x => `${x.tipoTitulo} en ${x.titulo}`).join('; ')}.`);
    }

    // 4. Recomendaciones (las del informe + las que salen de lo anterior)
    const recomendaciones = [];
    ((inf && inf.recomendaciones) || []).forEach(r => {
      recomendaciones.push(fraseRec(r));
    });
    conds2Nov.forEach(c => {
      recomendaciones.push(`Hablar con ${c.nombre} para revisar las ${c.novs} novedades de esta semana (${Array.from(c.placas).join(', ')}).`);
    });
    enUsoLargo.forEach(x => {
      recomendaciones.push(`Confirmar llegada y kilometraje de ${x.titulo} (lleva más de 3 días en uso).`);
    });
    if (otrosCuadre.length) {
      recomendaciones.push(`Corregir en Vehículos los ${pl(otrosCuadre.length, 'dato descuadrado', 'datos descuadrados')} detectados por Cuadre.`);
    }

    // 5. Temas para decidir
    const temas = [];
    enTaller.forEach(x => {
      temas.push(`${x.v.placa} sigue en taller${x.dias ? ` hace ${pl(x.dias, 'día', 'días')}` : ''}: definir fecha de salida o taller alterno.`);
    });
    if (costoTot > 0) {
      const cmpC = cCosto ? cmpSem(costoTot, cCosto.antes, 'dinero') : '';
      const gastoCarro = vehs.map(v => {
        const cC = tanPer.filter(t => t.vehiculoId === v.id).reduce((s, t) => s + num(t.valor), 0);
        const cN = novNuevas.filter(n => n.vehiculoId === v.id).reduce((s, n) => s + num(n.costo), 0);
        const cM = mttosPer.filter(m => m.v.id === v.id).reduce((s, m) => s + m.costo, 0);
        return { placa: v.placa, total: cC + cN + cM };
      }).sort((a, b) => b.total - a.total);
      const topG = gastoCarro[0];
      temas.push(`Gasto total de carros en la semana: ${fmtCop(costoTot)}${cmpC ? ` (${cmpC})` : ''}${topG && topG.total > 0 ? `; el mayor gasto fue ${topG.placa} (${fmtCop(topG.total)})` : ''}.`);
    }
    const anioHoy = new Date().getFullYear();
    const bajaCand = vehs.filter(v => (num(v.km) >= 80000 || (num(v.anio) > 0 && anioHoy - num(v.anio) >= 6)) && (v.estado === 'en-taller' || novsCarros.filter(n => n.vehiculoId === v.id).length >= 2));
    bajaCand.slice(0, 2).forEach(v => {
      temas.push(`Evaluar si conviene reparar o dar de baja ${v.placa} (${v.marca} ${v.modelo} ${v.anio}, ${fmtKm(v.km)}${v.estado === 'en-taller' ? ', en taller' : ''}).`);
    });
    if (docsVenc.length) {
      temas.push(`Autorizar renovación urgente de documentos vencidos: ${docsVenc.map(x => `${x.v.placa} (${x.nom})`).join(', ')}.`);
    }

    // 6. Cifras
    const cifras = limpiarCifras([
      { t: 'Salidas de carros', v: String(nSal) },
      { t: 'Kilómetros recorridos', v: fmtKm(totKm) },
      { t: 'Costo total de carros', v: fmtCop(costoTot) },
      { t: 'Novedades abiertas', v: String(novAbiertas.length) },
      { t: 'Documentos por vencer o vencidos', v: String(cDoc ? num(cDoc.valor) : docsPend.length) }
    ]);

    return {
      hecho: unirVinetas(hecho),
      pendiente: unirVinetas(pendiente),
      problemas: unirVinetas(problemas),
      recomendaciones: unirVinetas(recomendaciones),
      temas: unirVinetas(temas),
      cifras
    };
  }

  function llenarBodega(p, per, datos) {
    const DM = window.DEMO, hoyC = window.Informes.hoyCol();
    const inf = window.Inventario && window.Inventario.informe
      ? window.Inventario.informe({ periodo: per, sede: 'Todas', incluir: ['bodega', 'pedidos'] }) : null;
    const cuadre = window.Cuadre && window.Cuadre.revisarInventario ? window.Cuadre.revisarInventario(datos, {}) : null;

    const arts = (datos.articulos || []).slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
    const artMap = new Map(arts.map(a => [a.id, a]));
    const bodDe = a => (a && DM.BODEGAS.includes(a.bodega) ? a.bodega : 'Riohacha');
    const costoMov = m => (m.valor == null ? Math.abs(num(m.cantidad)) * num((artMap.get(m.articuloId) || {}).costo) : num(m.valor));

    const movsPer = (datos.movimientos || []).filter(m => enR(m.fecha, per));
    const entPer = movsPer.filter(m => m.tipo === 'entrada' && m.motivo !== 'traslado');
    const salPer = movsPer.filter(m => m.tipo === 'salida' && m.motivo !== 'traslado');
    const entCant = entPer.reduce((s, m) => s + Math.abs(num(m.cantidad)), 0);
    const entVal = entPer.reduce((s, m) => s + costoMov(m), 0);
    const salCant = salPer.reduce((s, m) => s + Math.abs(num(m.cantidad)), 0);
    const salVal = salPer.reduce((s, m) => s + costoMov(m), 0);

    const trasVistos = new Set(); let trasCant = 0, trasVal = 0, trasNum = 0;
    movsPer.filter(m => m.motivo === 'traslado').forEach(m => {
      if (m.trasladoId) {
        if (trasVistos.has(m.trasladoId)) return;
        trasVistos.add(m.trasladoId);
      } else if (m.tipo !== 'salida') return;
      trasNum++; trasCant += Math.abs(num(m.cantidad)); trasVal += costoMov(m);
    });

    const solsTodas = datos.solicitudes || [];
    const solsEntPer = solsTodas.filter(s => s.estado === 'entregada' && enR(s.fechaEntrega || s.fecha, per));
    const solsPend = solsTodas.filter(s => s.estado === 'pendiente').sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')));
    const solsViejos = solsPend.filter(s => diasDesde(s.fecha, hoyC) > 2);

    // Quién recibió más material y proyectos que más consumieron
    const porPers = new Map(), porProy = new Map();
    salPer.forEach(m => {
      const c = Math.abs(num(m.cantidad)), v = costoMov(m);
      const nom = String(m.persona || '').trim();
      if (nom) {
        const e = porPers.get(nom) || { nombre: nom, cant: 0, val: 0 };
        e.cant += c; e.val += v; porPers.set(nom, e);
      }
      const pr = String(m.proyecto || 'Sin proyecto').trim();
      const ep = porProy.get(pr) || { proyecto: pr, cant: 0, val: 0 };
      ep.cant += c; ep.val += v; porProy.set(pr, ep);
    });
    const topPers = Array.from(porPers.values()).sort((a, b) => b.val - a.val || b.cant - a.cant).slice(0, 4);
    const topProy = Array.from(porProy.values()).sort((a, b) => b.val - a.val || b.cant - a.cant).slice(0, 3);

    const agotados = arts.filter(a => num(a.cantidad) <= 0);
    const bajos = arts.filter(a => num(a.cantidad) > 0 && num(a.cantidad) <= num(a.minimo));
    const sinConteo = arts.filter(a => { const d = diasHastaF(a.ultimoConteo); return d == null || d < -30; });

    const cEnt = cifraDe(inf, 'entradas'), cSal = cifraDe(inf, 'salidas'), cVal = cifraDe(inf, 'valor'), cAg = cifraDe(inf, 'agotados');
    const entValFin = cEnt ? num(cEnt.valor) : entVal;
    const salValFin = cSal ? num(cSal.valor) : salVal;

    // 1. Qué se hizo
    const hecho = [];
    const cmpE = cEnt ? cmpSem(entValFin, cEnt.antes, 'dinero') : '';
    const cmpS = cSal ? cmpSem(salValFin, cSal.antes, 'dinero') : '';
    hecho.push(`Entradas a bodega: ${entCant} unidades por ${fmtCop(entValFin)}${cmpE ? ` (${cmpE})` : ''}.`);
    hecho.push(`Salidas de bodega: ${salCant} unidades por ${fmtCop(salValFin)}${cmpS ? ` (${cmpS})` : ''}.`);
    if (trasNum) hecho.push(`Traslados entre bodegas: ${pl(trasNum, 'traslado', 'traslados')} (${trasCant} unidades, ${fmtCop(trasVal)}).`);
    hecho.push(`Pedidos de material entregados: ${pl(solsEntPer.length, 'pedido', 'pedidos')}.`);
    if (topPers.length) {
      hecho.push(`Quién recibió más material: ${topPers.map(x => `${x.nombre} (${x.cant} u., ${fmtCop(x.val)})`).join('; ')}.`);
    }
    if (topProy.length) {
      hecho.push(`Proyectos con mayor consumo: ${topProy.map(x => `${x.proyecto} (${fmtCop(x.val)}, ${x.cant} u.)`).join('; ')}.`);
    }

    // 2. Qué falta
    const pendiente = [];
    if (solsPend.length) {
      pendiente.push(`Pedidos de material en espera (${solsPend.length}): ${solsPend.slice(0, 5).map(s => {
        const d = diasDesde(s.fecha, hoyC);
        return `${s.articulo} x${num(s.cantidad)} para ${s.pide || 'sin nombre'} (hace ${pl(d, 'día', 'días')})`;
      }).join('; ')}.`);
    }
    if (agotados.length) {
      pendiente.push(`Artículos agotados (${agotados.length}): ${agotados.map(a => `${a.nombre} (${bodDe(a)})`).join(', ')}.`);
    }
    if (bajos.length) {
      pendiente.push(`Artículos bajos del mínimo (${bajos.length}): ${bajos.map(a => `${a.nombre} (${bodDe(a)}: ${num(a.cantidad)}/${num(a.minimo)})`).join(', ')}.`);
    }
    if (sinConteo.length) {
      pendiente.push(`Conteo físico pendiente en ${pl(sinConteo.length, 'artículo', 'artículos')} (> 30 días sin contar): ${sinConteo.slice(0, 4).map(a => `${a.nombre} (${bodDe(a)})`).join(', ')}${sinConteo.length > 4 ? '…' : ''}.`);
    }

    // 3. Problemas
    const problemas = [];
    if (agotados.length) {
      problemas.push(`Sin existencias en ${pl(agotados.length, 'artículo', 'artículos')}: ${agotados.map(a => `${a.nombre} (${bodDe(a)})`).join(', ')}.`);
    }
    if (solsViejos.length) {
      problemas.push(`${pl(solsViejos.length, 'pedido lleva', 'pedidos llevan')} más de 2 días en espera: ${solsViejos.slice(0, 4).map(s => `${s.articulo} para ${s.pide || 'sin nombre'} (${diasDesde(s.fecha, hoyC)} días)`).join('; ')}.`);
    }
    if (cuadre && cuadre.problemas.length) {
      problemas.push(`Cuadre de Inventario encontró ${pl(cuadre.problemas.length, 'dato que no cuadra', 'datos que no cuadran')}: ${cuadre.problemas.slice(0, 3).map(x => `${x.tipoTitulo} en ${x.titulo}`).join('; ')}.`);
    }

    // 4. Recomendaciones y 5. Temas
    const recomendaciones = [];
    ((inf && inf.recomendaciones) || []).forEach(r => recomendaciones.push(fraseRec(r)));
    if (cuadre && cuadre.problemas.length) {
      recomendaciones.push(`Revisar y corregir los ${pl(cuadre.problemas.length, 'problema', 'problemas')} de cuadre en Bodega.`);
    }

    const temas = [];
    const comprasAbiertas = new Set((datos.compras || []).filter(c => ['pedido', 'por-gerente', 'autorizado', 'comprado'].includes(c.estado))
      .flatMap(c => (Array.isArray(c.lineas) && c.lineas.length ? c.lineas.map(l => l.articuloId) : [c.articuloId])).filter(Boolean));
    const agSinComp = agotados.filter(a => !comprasAbiertas.has(a.id));
    if (agSinComp.length) {
      temas.push(`Aprobar compra urgente de artículos agotados sin reposición: ${agSinComp.map(a => `${a.nombre} (${bodDe(a)})`).join(', ')}.`);
    } else if (agotados.length) {
      temas.push(`Agilizar reposición de artículos agotados: ${agotados.map(a => `${a.nombre} (${bodDe(a)})`).join(', ')}.`);
    }
    if (bajos.length) {
      temas.push(`Definir compra sugerida para ${pl(bajos.length, 'artículo bajo', 'artículos bajos')} del mínimo (${bajos.slice(0, 4).map(a => a.nombre).join(', ')}).`);
    }
    if (solsViejos.length) {
      temas.push(`Destrabar ${pl(solsViejos.length, 'pedido atrasado', 'pedidos atrasados')} de material (> 2 días en espera).`);
    }

    const cifras = limpiarCifras([
      { t: 'Entradas a bodega', v: fmtCop(entValFin) },
      { t: 'Salidas de bodega', v: fmtCop(salValFin) },
      { t: 'Pedidos entregados', v: String(solsEntPer.length) },
      { t: 'Pedidos en espera', v: String(solsPend.length) },
      { t: 'Artículos agotados y bajos', v: String(cAg ? num(cAg.valor) : (agotados.length + bajos.length)) },
      { t: 'Valor en bodega', v: fmtCop(cVal ? num(cVal.valor) : arts.reduce((s, a) => s + num(a.cantidad) * num(a.costo), 0)) }
    ]);

    return {
      hecho: unirVinetas(hecho),
      pendiente: unirVinetas(pendiente),
      problemas: unirVinetas(problemas),
      recomendaciones: unirVinetas(recomendaciones),
      temas: unirVinetas(temas),
      cifras
    };
  }

  function llenarCompras(p, per, datos) {
    const hoyC = window.Informes.hoyCol();
    const inf = window.Inventario && window.Inventario.informe
      ? window.Inventario.informe({ periodo: per, sede: 'Todas', incluir: ['compras'] }) : null;
    const cuadre = window.Cuadre && window.Cuadre.revisarInventario ? window.Cuadre.revisarInventario(datos, {}) : null;

    const comps = datos.compras || [];
    const valC = c => num(c.valorReal) || num(c.valorAprox);
    const fechaRec = c => {
      const h = (Array.isArray(c.historial) ? c.historial : []).slice().reverse().find(x => x && /Recibido en bodega|Entregado a/i.test(x.texto || ''));
      return (h && h.fecha) || c.fechaCompra || c.fechaPedido;
    };
    const compAutPer = comps.filter(c => ['autorizado', 'comprado', 'recibido'].includes(c.estado) && enR(c.fechaPedido || c.fechaCompra, per));
    const compHechasPer = comps.filter(c => ['comprado', 'recibido', 'sin-autorizar'].includes(c.estado) && enR(c.fechaCompra, per));
    const compRecPer = comps.filter(c => c.estado === 'recibido' && enR(fechaRec(c), per));
    const compPerAct = comps.filter(c => enR(c.fechaCompra || c.fechaPedido, per));

    const cComp = cifraDe(inf, 'compras');
    const totHechas = cComp ? num(cComp.valor) : compHechasPer.reduce((s, c) => s + valC(c), 0);
    const totAut = compAutPer.reduce((s, c) => s + valC(c), 0);
    const totRec = compRecPer.reduce((s, c) => s + valC(c), 0);

    // Por persona que pidió y por categoría (en el período)
    const porPide = new Map(), porCat = new Map();
    compPerAct.forEach(c => {
      const nm = String(c.pide || 'Sin nombre').trim(), v = valC(c);
      const ep = porPide.get(nm) || { nombre: nm, n: 0, val: 0 };
      ep.n++; ep.val += v; porPide.set(nm, ep);
    });
    (compHechasPer.length ? compHechasPer : compPerAct).forEach(c => {
      const cat = String(c.categoria || 'Otro').trim(), v = valC(c);
      const ec = porCat.get(cat) || { cat, n: 0, val: 0 };
      ec.n++; ec.val += v; porCat.set(cat, ec);
    });
    const topPide = Array.from(porPide.values()).sort((a, b) => b.val - a.val || b.n - a.n).slice(0, 5);
    const topCat = Array.from(porCat.values()).sort((a, b) => b.val - a.val || b.n - a.n).slice(0, 5);

    const porAut = comps.filter(c => c.estado === 'pedido');
    const porGer = comps.filter(c => c.estado === 'por-gerente');
    const faltaComprar = comps.filter(c => c.estado === 'autorizado');
    const faltaRecibir = comps.filter(c => c.estado === 'comprado');
    const sinAut = comps.filter(c => c.estado === 'sin-autorizar' && (!c.revisada || enR(c.fechaCompra || c.fechaPedido, per)));
    const sobrecostos = comps.filter(c => ['comprado', 'recibido'].includes(c.estado) && num(c.valorAprox) > 0 && num(c.valorReal) > num(c.valorAprox) * 1.1 && enR(c.fechaCompra, per));
    const provRetraso = faltaRecibir.filter(c => c.fechaCompra && diasDesde(c.fechaCompra, hoyC) > 5);

    // 1. Qué se hizo
    const hecho = [];
    const cmpC = cComp ? cmpSem(totHechas, cComp.antes, 'dinero') : '';
    hecho.push(`Compras ejecutadas esta semana: ${pl(compHechasPer.length, 'compra', 'compras')} por ${fmtCop(totHechas)}${cmpC ? ` (${cmpC})` : ''}.`);
    hecho.push(`Avance semanal: ${pl(compAutPer.length, 'autorizada', 'autorizadas')} (${fmtCop(totAut)}) y ${pl(compRecPer.length, 'recibida', 'recibidas')} (${fmtCop(totRec)}).`);
    if (topPide.length) {
      hecho.push(`Por persona que pidió: ${topPide.map(x => `${x.nombre} (${x.n}, ${fmtCop(x.val)})`).join('; ')}.`);
    }
    if (topCat.length) {
      hecho.push(`Por categoría: ${topCat.map(x => `${x.cat} (${fmtCop(x.val)})`).join('; ')}.`);
    }

    // 2. Qué falta
    const pendiente = [];
    if (porAut.length) {
      pendiente.push(`Por autorizar (${porAut.length}, ${fmtCop(porAut.reduce((s, c) => s + valC(c), 0))}): ${porAut.slice(0, 4).map(c => `${c.que} (pidió ${c.pide || 'sin nombre'}, ${fmtCop(valC(c))})`).join('; ')}.`);
    }
    if (porGer.length) {
      pendiente.push(`Esperando al Gerente general (${porGer.length}, ${fmtCop(porGer.reduce((s, c) => s + valC(c), 0))}): ${porGer.slice(0, 4).map(c => `${c.que} (pidió ${c.pide || 'sin nombre'}, ${fmtCop(valC(c))})`).join('; ')}.`);
    }
    if (faltaComprar.length) {
      pendiente.push(`Falta comprar (${faltaComprar.length}, ${fmtCop(faltaComprar.reduce((s, c) => s + valC(c), 0))}): ${faltaComprar.slice(0, 4).map(c => `${c.que} (${fmtCop(valC(c))})`).join('; ')}.`);
    }
    if (faltaRecibir.length) {
      pendiente.push(`Falta recibir (${faltaRecibir.length}, ${fmtCop(faltaRecibir.reduce((s, c) => s + valC(c), 0))}): ${faltaRecibir.slice(0, 4).map(c => `${c.que} (${c.proveedor || 'sin proveedor'}, ${fmtCop(valC(c))})`).join('; ')}.`);
    }

    // 3. Problemas
    const problemas = [];
    sinAut.forEach(c => {
      problemas.push(`Compra sin autorización: «${c.que}» por ${fmtCop(valC(c))}, registrada por ${c.pide || 'sin identificar'}${c.proveedor ? ` en ${c.proveedor}` : ''}.`);
    });
    sobrecostos.forEach(c => {
      const pct = Math.round((num(c.valorReal) / num(c.valorAprox) - 1) * 100);
      problemas.push(`Pagada por encima de lo autorizado (+${pct} %): «${c.que}» (${fmtCop(c.valorReal)} vs. ${fmtCop(c.valorAprox)} autorizado; pidió ${c.pide || 'sin nombre'}).`);
    });
    provRetraso.forEach(c => {
      problemas.push(`Proveedor con retraso en entrega: ${c.proveedor || 'Sin proveedor'} lleva ${pl(diasDesde(c.fechaCompra, hoyC), 'día', 'días')} sin entregar «${c.que}» (${fmtCop(valC(c))}).`);
    });
    const cuadreComp = cuadre ? cuadre.problemas.filter(x => x.tipo === 'inv-compra-sin-entrada') : [];
    if (cuadreComp.length) {
      problemas.push(`Cuadre encontró ${pl(cuadreComp.length, 'compra recibida', 'compras recibidas')} sin entrada en bodega: ${cuadreComp.slice(0, 3).map(x => x.titulo).join('; ')}.`);
    }

    // 4. Recomendaciones y 5. Temas
    const recomendaciones = [];
    ((inf && inf.recomendaciones) || []).forEach(r => recomendaciones.push(fraseRec(r)));
    if (provRetraso.length) {
      recomendaciones.push(`Hacer seguimiento a ${provRetraso.map(c => c.proveedor || c.que).join(', ')} por entregas pendientes.`);
    }

    const temas = [];
    const montoGer = A() && A().montoGerente ? A().montoGerente() : 5000000;
    const grandes = porGer.concat(porAut.filter(c => valC(c) >= montoGer));
    grandes.forEach(c => {
      temas.push(`Compra grande esperando decisión: «${c.que}» por ${fmtCop(valC(c))} (pidió ${c.pide || 'sin nombre'}, para ${c.paraQue || 'operación'}).`);
    });
    if (sinAut.length) {
      temas.push(`Revisar ${pl(sinAut.length, 'compra hecha sin autorización', 'compras hechas sin autorización')} (${sinAut.slice(0, 2).map(c => c.que).join(', ')}).`);
    }
    if (!temas.length && porAut.length) {
      temas.push(`Definir aprobación de ${pl(porAut.length, 'compra pendiente', 'compras pendientes')} por ${fmtCop(porAut.reduce((s, c) => s + valC(c), 0))}.`);
    }

    const cifras = limpiarCifras([
      { t: 'Compras ejecutadas', v: fmtCop(totHechas) },
      { t: 'Por autorizar', v: String(porAut.length) },
      { t: 'Esperando al Gerente', v: String(porGer.length) },
      { t: 'Falta comprar', v: String(faltaComprar.length) },
      { t: 'Falta recibir', v: String(faltaRecibir.length) },
      { t: 'Sin autorizar', v: String(sinAut.length) }
    ]);

    return {
      hecho: unirVinetas(hecho),
      pendiente: unirVinetas(pendiente),
      problemas: unirVinetas(problemas),
      recomendaciones: unirVinetas(recomendaciones),
      temas: unirVinetas(temas),
      cifras
    };
  }

  function llenarTI(p, per, datos) {
    const DM = window.DEMO, hoyC = window.Informes.hoyCol();
    const todas = DM.veSede(p, 'equipos') === 'todas';
    const sede = todas ? 'Todas' : DM.sedeDe(p);
    const enSede = x => sede === 'Todas' || DM.sedeDe(x) === sede;
    const inf = window.Equipos && window.Equipos.informe ? window.Equipos.informe({ periodo: per, sede }) : null;
    const cuadre = window.Cuadre && window.Cuadre.revisarEquipos
      ? window.Cuadre.revisarEquipos(datos, { sede: sede === 'Todas' ? '' : sede }) : null;

    const eqs = (datos.equipos || []).filter(enSede).slice().sort((a, b) => String(a.serial).localeCompare(String(b.serial)));
    const act = eqs.filter(e => e.estado !== 'baja');
    const hsTodas = (datos.hojas || []).filter(enSede);
    const entPer = hsTodas.filter(h => enR(h.fecha || h.en, per));
    const devPer = hsTodas.flatMap(h => (Array.isArray(h.devoluciones) ? h.devoluciones : []).filter(d => d && enR(d.fecha || d.en, per)).map(d => ({ h, d })));

    const pasosTipo = tipo => eqs.flatMap(e => (Array.isArray(e.historial) ? e.historial : []).filter(x => x && x.tipo === tipo && enR(x.fecha, per)).map(x => ({ e, x })));
    const mttosPer = pasosTipo('mantenimiento');
    const backsPer = pasosTipo('backup');

    const tsTodas = (datos.tareasEq || []).filter(enSede);
    const tsHechas = tsTodas.filter(t => t.estado === 'hecha' && enR(t.hechaEn || t.fecha, per));
    const tsAtras = tsTodas.filter(t => t.estado === 'pendiente' && String(t.fecha || '') < hoyC).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));

    const recLista = act.filter(e => e.estado === 'recibido');
    const actasRev = hsTodas.filter(h => h.revision === 'pendiente');
    const actasProb = hsTodas.filter(h => h.revision === 'problema');
    const gar90 = act.filter(e => { const d = diasHastaF(e.garantiaHasta); return d != null && d >= 0 && d <= 90; })
      .sort((a, b) => String(a.garantiaHasta).localeCompare(String(b.garantiaHasta)));

    const sinMtto6 = act.filter(e => { const d = diasHastaF(e.ultimoMtto); return d == null || d < -180; });
    const TIPOS_BACK = ['Portátil', 'Computador de escritorio', 'Tableta', 'Celular', 'Disco duro externo'];
    const sinBack = act.filter(e => {
      if (!TIPOS_BACK.includes(e.tipo)) return false;
      const d = diasHastaF(e.ultimoBackup);
      return d == null || d < -90;
    });
    const bajasPend = act.filter(e => ['bodega', 'recibido'].includes(e.estado) && e.bajaPedida && typeof e.bajaPedida === 'object');
    const quienEq = e => (e.estado === 'bodega' ? 'Bodega' : (e.asignadoA || 'sin asignar'));
    const RE_DANO = /dañ|dan|falla|raya|calienta|floja|no carga|rota|roto|no enciende|dura poco|oscura|problema|error|mojó/i;
    const conDano = act.filter(e => (e.bajaPedida && e.bajaPedida.motivo === 'danado') || RE_DANO.test(String(e.obs || '')));

    const cAct = cifraDe(inf, 'actas'), cMtt = cifraDe(inf, 'mttos'), cBck = cifraDe(inf, 'backups');
    const numActa = h => 'AC-' + String((h && h.numero) || 0).padStart(4, '0');

    // 1. Qué se hizo
    const hecho = [];
    const totActas = cAct ? num(cAct.valor) : (entPer.length + devPer.length);
    const cmpA = cAct ? cmpSem(totActas, cAct.antes, 'entero') : '';
    const entTxt = entPer.length ? ` (entregas a ${entPer.slice(0, 4).map(h => h.persona).join(', ')})` : '';
    const devTxt = devPer.length ? ` (devoluciones de ${devPer.slice(0, 4).map(x => x.h.persona).join(', ')})` : '';
    hecho.push(`Actas de la semana: ${pl(entPer.length, 'entrega', 'entregas')}${entTxt} y ${pl(devPer.length, 'devolución', 'devoluciones')}${devTxt}${cmpA ? ` — total ${totActas} (${cmpA})` : ''}.`);
    const cmpM = cMtt ? cmpSem(mttosPer.length, cMtt.antes, 'entero') : '';
    const cmpB = cBck ? cmpSem(backsPer.length, cBck.antes, 'entero') : '';
    hecho.push(`Mantenimientos hechos: ${mttosPer.length}${cmpM ? ` (${cmpM})` : ''}${mttosPer.length ? ` (${mttosPer.slice(0, 4).map(x => x.e.serial).join(', ')})` : ''}.`);
    hecho.push(`Backups hechos: ${backsPer.length}${cmpB ? ` (${cmpB})` : ''}${backsPer.length ? ` (${backsPer.slice(0, 4).map(x => x.e.serial).join(', ')})` : ''}.`);
    hecho.push(`Tareas de agenda completadas: ${pl(tsHechas.length, 'tarea', 'tareas')}${tsHechas.length ? ` (${tsHechas.slice(0, 4).map(t => `${t.serial} ${t.tipo}`).join(', ')})` : ''}.`);

    // 2. Qué falta
    const pendiente = [];
    if (recLista.length) {
      pendiente.push(`Equipos en Recibidos (${recLista.length}): ${recLista.slice(0, 5).map(e => {
        const falt = [e.pendientes && e.pendientes.mtto ? 'mtto' : '', e.pendientes && e.pendientes.backup ? 'backup' : ''].filter(Boolean).join(' y ');
        return `${e.serial} (${e.asignadoA || 'devuelto'}${falt ? ', falta ' + falt : ''})`;
      }).join('; ')}.`);
    }
    if (actasRev.length || actasProb.length) {
      const partes = [];
      if (actasRev.length) partes.push(`${pl(actasRev.length, 'acta por revisar', 'actas por revisar')} (${actasRev.slice(0, 4).map(h => `${numActa(h)} de ${h.persona}`).join(', ')})`);
      if (actasProb.length) partes.push(`${pl(actasProb.length, 'acta con problema', 'actas con problema')} (${actasProb.slice(0, 3).map(h => `${numActa(h)} de ${h.persona}`).join(', ')})`);
      pendiente.push(`Actas pendientes: ${partes.join('; ')}.`);
    }
    if (tsAtras.length) {
      pendiente.push(`Tareas atrasadas (${tsAtras.length}): ${tsAtras.slice(0, 4).map(t => `${t.serial} (${t.tipo}, era para ${fmtCorta(t.fecha)})`).join('; ')}.`);
    }
    if (gar90.length) {
      pendiente.push(`Garantías que vencen en ≤ 90 días (${gar90.length}): ${gar90.slice(0, 5).map(e => `${e.serial} (${e.tipo} ${e.marca}, ${pl(diasHastaF(e.garantiaHasta), 'día', 'días')})`).join('; ')}.`);
    }

    // 3. Problemas
    const problemas = [];
    if (sinMtto6.length) {
      problemas.push(`Sin mantenimiento hace > 6 meses (${sinMtto6.length}): ${sinMtto6.slice(0, 5).map(e => `${e.serial} (${quienEq(e)})`).join(', ')}${sinMtto6.length > 5 ? '…' : ''}.`);
    }
    if (sinBack.length) {
      problemas.push(`Sin backup reciente > 90 días (${sinBack.length}): ${sinBack.slice(0, 5).map(e => `${e.serial} (${quienEq(e)})`).join(', ')}${sinBack.length > 5 ? '…' : ''}.`);
    }
    if (conDano.length) {
      problemas.push(`Equipos con daño reportado (${conDano.length}): ${conDano.slice(0, 4).map(e => `${e.serial} (${quienEq(e)}): ${e.obs || (e.bajaPedida && e.bajaPedida.nota) || 'daño reportado'}`).join('; ')}.`);
    }
    if (cuadre && cuadre.problemas.length) {
      problemas.push(`Cuadre de Equipos encontró ${pl(cuadre.problemas.length, 'dato que no cuadra', 'datos que no cuadran')}: ${cuadre.problemas.slice(0, 3).map(x => `${x.tipoTitulo} en ${x.titulo}`).join('; ')}.`);
    }

    // 4. Recomendaciones y 5. Temas
    const recomendaciones = [];
    ((inf && inf.recomendaciones) || []).forEach(r => recomendaciones.push(fraseRec(r)));
    if (cuadre && cuadre.problemas.length) {
      recomendaciones.push(`Regularizar en Equipos los ${pl(cuadre.problemas.length, 'dato descuadrado', 'datos descuadrados')} de Cuadre.`);
    }

    const temas = [];
    if (bajasPend.length) {
      temas.push(`Bajas por aprobar por la Jefe (${bajasPend.length}): ${bajasPend.map(e => `${e.serial} (${e.bajaPedida.motivo || 'baja'}, pidió ${e.bajaPedida.por || 'TI'})`).join('; ')}.`);
    }
    const gar30 = gar90.filter(e => diasHastaF(e.garantiaHasta) <= 30);
    if (gar30.length || conDano.length) {
      temas.push(`Evaluar renovaciones o reparaciones: ${gar30.length ? `${pl(gar30.length, 'garantía vence', 'garantías vencen')} en ≤ 30 días (${gar30.slice(0, 3).map(e => e.serial).join(', ')})` : ''}${gar30.length && conDano.length ? ' y ' : ''}${conDano.length ? `${pl(conDano.length, 'equipo tiene', 'equipos tienen')} daño reportado (${conDano.slice(0, 3).map(e => e.serial).join(', ')})` : ''}.`);
    }

    const cifras = limpiarCifras([
      { t: 'Actas de la semana', v: String(totActas) },
      { t: 'Mantenimientos hechos', v: String(mttosPer.length) },
      { t: 'Backups hechos', v: String(backsPer.length) },
      { t: 'Equipos en Recibidos', v: String(recLista.length) },
      { t: 'Sin mantenimiento > 6 meses', v: String(sinMtto6.length) },
      { t: 'Garantías ≤ 90 días', v: String(gar90.length) },
      { t: 'Tareas atrasadas', v: String(tsAtras.length) }
    ]);

    return {
      hecho: unirVinetas(hecho),
      pendiente: unirVinetas(pendiente),
      problemas: unirVinetas(problemas),
      recomendaciones: unirVinetas(recomendaciones),
      temas: unirVinetas(temas),
      cifras
    };
  }

  function llenarJefe(p, per, datos) {
    const gen = A() && A().informeGeneral
      ? A().informeGeneral({ periodo: per, sede: 'Todas', areas: ['vehiculos', 'inventario', 'equipos', 'reuniones'] })
      : { areas: [], temas: [] };
    const areas = gen.areas || [];

    // 1. Qué se hizo: frases «Lo más importante» de las 4 áreas
    const hecho = [];
    areas.forEach(ar => {
      const res = (ar.informe && Array.isArray(ar.informe.resumen)) ? ar.informe.resumen : [];
      if (res.length) hecho.push(`${ar.titulo}: ${res.slice(0, 2).join(' ')}`);
    });
    if (!hecho.length) hecho.push('Sin movimientos registrados en las 4 áreas durante la semana.');

    // 2. Qué falta: principales pendientes de las 4 áreas
    const pendiente = [];
    areas.forEach(ar => {
      const als = (ar.informe && Array.isArray(ar.informe.alertas)) ? ar.informe.alertas : [];
      if (als.length) pendiente.push(`${ar.titulo} (${als.length} alertas): ${als[0].txt}`);
    });
    const stSem = estadoSemana(per.desde);
    if (stSem.faltan.length) {
      pendiente.push(`Informes semanales por enviar (${stSem.faltan.length}): ${stSem.faltan.slice(0, 5).map(f => f.nombre).join(', ')}.`);
    }

    // 3. Problemas: las 5 alertas más graves de las 4 áreas (y Cuadre si hay)
    const graves = [];
    areas.forEach(ar => {
      ((ar.informe && ar.informe.alertas) || []).forEach(al => {
        graves.push({ peso: al.nivel === 'rojo' ? 0 : 1, txt: `${ar.titulo}: ${al.txt}` });
      });
    });
    if (window.Cuadre) {
      [['Inventario', window.Cuadre.revisarInventario], ['Vehículos', window.Cuadre.revisarVehiculos], ['Equipos', window.Cuadre.revisarEquipos]].forEach(([nom, fn]) => {
        if (typeof fn !== 'function') return;
        const r = fn(datos, {});
        if (r && r.problemas && r.problemas.length) {
          graves.push({ peso: r.problemas.some(x => x.gravedad === 'alta') ? 0 : 1, txt: `Cuadre ${nom}: ${pl(r.problemas.length, 'dato no cuadra', 'datos no cuadran')} (${r.problemas[0].tipoTitulo} en ${r.problemas[0].titulo}).` });
        }
      });
    }
    graves.sort((a, b) => a.peso - b.peso);
    const problemas = graves.slice(0, 5).map(x => x.txt);

    // 4. Recomendaciones: principales de cada área
    const recomendaciones = [];
    areas.forEach(ar => {
      const r0 = ar.informe && Array.isArray(ar.informe.recomendaciones) && ar.informe.recomendaciones[0];
      if (r0) recomendaciones.push(`${ar.titulo}: ${sinPunto(r0.txt)}${r0.quien ? ` (${r0.quien})` : ''}.`);
    });

    // 5. Temas para decidir de todas las áreas
    const temas = [];
    (gen.temas || []).slice(0, 6).forEach(t => temas.push(t));
    stSem.enviados.filter(x => String(x.temas || '').trim()).slice(0, 3).forEach(x => {
      temas.push(`${x.nombre} (${x.cargo || x.area}): ${String(x.temas).trim().split('\n')[0]}`);
    });

    // 6. Cifras de las 4 áreas
    const rawCifras = [];
    areas.forEach(ar => {
      ((ar.informe && ar.informe.cifras) || []).slice(0, 2).forEach(c => {
        rawCifras.push({ t: `${ar.titulo}: ${c.t}`, v: window.Informes.formatoValor(c.valor, c.formato) });
      });
    });

    return {
      hecho: unirVinetas(hecho),
      pendiente: unirVinetas(pendiente),
      problemas: unirVinetas(problemas),
      recomendaciones: unirVinetas(recomendaciones),
      temas: unirVinetas(temas),
      cifras: limpiarCifras(rawCifras)
    };
  }

  /** Función pura por área: arma los 5 textos (≤ 2000) y cifras (≤ 10, t ≤ 60, v ≤ 40) desde los datos de la app. */
  function autoLlenar(persona, semIni, datosOpc) {
    const p = persona || yo();
    const sI = semIni || semanaActual().semanaIni;
    const sF = sumarDiasIso(sI, 6);
    const area = areaDe(p);
    if (!area || !window.Informes) return null;
    const per = periodoParaAuto(sI, sF);
    const S = A() ? A().S : null;
    const prevP = S ? S.persona : null;
    const prevD = S ? S.datos : null;
    const datos = datosOpc || prevD || {};
    let res;
    try {
      if (S) {
        if (p && S.persona !== p) S.persona = p;
        if (datosOpc) S.datos = datosOpc;
      }
      if (area === 'vehiculos') res = llenarTransporte(p, per, datos);
      else if (area === 'bodega') res = llenarBodega(p, per, datos);
      else if (area === 'compras') res = llenarCompras(p, per, datos);
      else if (area === 'equipos') res = llenarTI(p, per, datos);
      else if (area === 'jefe') res = llenarJefe(p, per, datos);
    } finally {
      if (S) {
        S.persona = prevP;
        if (datosOpc) S.datos = prevD;
      }
    }
    if (!res) return null;
    return {
      hecho: cortarTexto(res.hecho, MAX_TXT),
      pendiente: cortarTexto(res.pendiente, MAX_TXT),
      problemas: cortarTexto(res.problemas, MAX_TXT),
      recomendaciones: cortarTexto(res.recomendaciones, MAX_TXT),
      temas: cortarTexto(res.temas, MAX_TXT),
      cifras: limpiarCifras(res.cifras),
      rango: etiquetaRangoBaja(per, sI, sF)
    };
  }

  /* ---------- hoja #shSemanal (formulario propio, lista Dirección y lectura) ---------- */
  let st = null;   // { modo: 'form'|'lista'|'leer', semIni, docId, cifras: [{t,v}], guardado, recuperado, auto, pregAuto, autoLlenado, autoRango }

  function opcionesSemanas(listaDocs) {
    const act = semanaActual().semanaIni;
    const set = new Set([act, sumarDiasIso(act, -7), sumarDiasIso(act, -14), sumarDiasIso(act, -21)]);
    (listaDocs || []).forEach(d => { if (d && d.semanaIni) set.add(d.semanaIni); });
    return Array.from(set).sort((a, b) => b.localeCompare(a)).map(sI => {
      const sF = sumarDiasIso(sI, 6);
      const pref = sI === act ? 'Semana de la reunión · ' : sI === sumarDiasIso(act, -7) ? 'Semana anterior · ' : '';
      return { semIni: sI, semFin: sF, etiqueta: pref + etiquetaSemana(sI, sF) };
    });
  }

  function cargarFormSemana(semIni) {
    const p = yo(); if (!p) return;
    const sF = sumarDiasIso(semIni, 6);
    const doc = informeDe(p.correo, semIni);
    const local = leerBorrLocal(p.correo, semIni);
    const usarLocal = !!(local && (!doc || (local.ts || '') > aIso(doc.actualizado)));
    const base = usarLocal ? local : (doc || {});
    st = {
      modo: 'form',
      semIni,
      semFin: sF,
      doc,
      recuperado: usarLocal,
      hecho: String(base.hecho || ''),
      pendiente: String(base.pendiente || ''),
      problemas: String(base.problemas || ''),
      recomendaciones: String(base.recomendaciones || ''),
      temas: String(base.temas || ''),
      cifras: Array.isArray(base.cifras) && base.cifras.length ? base.cifras.slice(0, MAX_CIFRAS).map(x => ({ t: String(x.t || ''), v: String(x.v || '') })) : [],
      auto: cifrasAutomaticas(p, semIni, sF),
      pregAuto: false,
      autoLlenado: false,
      autoRango: '',
      guardando: false
    };
  }

  function leerCamposForm() {
    const val = id => { const el = $(id); return el ? el.value : ''; };
    const cifras = [];
    document.querySelectorAll('#semCifrasLista .sem-cifra-fila').forEach(row => {
      const t = (row.querySelector('[data-sem-ct]') || {}).value || '';
      const v = (row.querySelector('[data-sem-cv]') || {}).value || '';
      cifras.push({ t, v });
    });
    return {
      hecho: val('semHecho'),
      pendiente: val('semPendiente'),
      problemas: val('semProblemas'),
      recomendaciones: val('semRecomendaciones'),
      temas: val('semTemas'),
      cifras: cifras.slice(0, MAX_CIFRAS)
    };
  }

  function sincronizarLocal() {
    if (!st || st.modo !== 'form' || !yo()) return;
    const f = leerCamposForm();
    Object.assign(st, f);
    const tieneAlgo = [f.hecho, f.pendiente, f.problemas, f.recomendaciones, f.temas].some(x => x.trim()) || f.cifras.some(x => x.t.trim() || x.v.trim());
    if (tieneAlgo) guardarBorrLocal(yo().correo, st.semIni, Object.assign({ ts: new Date().toISOString() }, f));
    else limpiarBorrLocal(yo().correo, st.semIni);
  }

  function htmlAutoBox(auto) {
    if (!auto || !Array.isArray(auto.cifras) || !auto.cifras.length) return '';
    return `<section class="sem-auto" aria-labelledby="semAutoT">
      <div class="sem-auto-cab">
        <div>
          <h3 id="semAutoT">Tus cifras de la semana</h3>
          <span class="meta">${esH(auto.titulo)} · datos automáticos de la app (solo lectura)</span>
        </div>
        <button type="button" class="btn small" data-sem="ver-completo">${ico('ojo')}Ver mi informe completo</button>
      </div>
      <div class="sem-auto-grid">${auto.cifras.map(c => {
        const sem = ['verde', 'naranja', 'rojo'].includes(c.semaforo) ? c.semaforo : 'verde';
        return `<div class="sem-auto-it sem-${sem}">
          <span class="sem-auto-lbl">${esH(c.t)}</span>
          <b class="sem-auto-val num">${esH(window.Informes.formatoValor(c.valor, c.formato))}</b>
          ${c.detalle ? `<span class="meta">${esH(c.detalle)}</span>` : ''}
        </div>`;
      }).join('')}</div>
    </section>`;
  }

  function htmlCampoArea(id, lbl, val, ph, obligatorio) {
    const n = String(val || '').length;
    return `<div class="field">
      <div class="sem-lbl-fila"><label for="${id}">${esH(lbl)}${obligatorio ? ' <span class="sem-req">(obligatorio al enviar)</span>' : ''}</label><span class="sem-lbl-der"><span class="meta sem-cnt" data-cnt="${id}">${n} / ${MAX_TXT}</span><button type="button" class="btn small ghost sem-limpiar" data-sem="limpiar-campo" data-campo="${id}" aria-label="Borrar lo escrito en «${esH(lbl)}»"${n ? '' : ' hidden'}>${ico('borrar')}Borrar</button></span></div>
      <textarea id="${id}" rows="3" maxlength="${MAX_TXT}" placeholder="${esH(ph)}">${esH(val || '')}</textarea>
    </div>`;
  }

  function htmlCifrasRows(cifras) {
    return cifras.map((c, i) => `<div class="sem-cifra-fila" data-idx="${i}">
      <input type="text" maxlength="60" data-sem-ct value="${esH(c.t)}" placeholder="Ej: Contratos revisados" aria-label="Título de la cifra ${i + 1}">
      <input type="text" maxlength="40" data-sem-cv value="${esH(c.v)}" placeholder="Ej: 12" aria-label="Valor de la cifra ${i + 1}">
      <button type="button" class="btn-x" data-sem="quitar-cifra" data-idx="${i}" aria-label="Quitar cifra ${i + 1}" title="Quitar">×</button>
    </div>`).join('');
  }

  function htmlModoLlenado(p) {
    const area = areaDe(p);
    if (!area) {
      return '<p class="meta sem-sin-datos">Tu área no tiene datos en la app: escribe tu informe.</p>';
    }
    const aviso = st.autoLlenado
      ? `<div class="sem-auto-aviso" role="status">${ico('checkCirculo')}<span>Listo: lo llenó la app con los datos ${esH(st.autoRango || etiquetaRangoBaja(periodoParaAuto(st.semIni, st.semFin), st.semIni, st.semFin))}. Revísalo y corrige lo que quieras antes de enviar.</span></div>`
      : '';
    const pregunta = st.pregAuto
      ? `<div class="sem-auto-preg" role="region" aria-label="Ya tienes texto escrito">
          <b>Ya tienes texto escrito en este informe. ¿Qué quieres hacer?</b>
          <div class="sem-auto-preg-btns">
            <button type="button" class="btn primary small" data-sem="auto-reemplazar">Reemplazar lo que escribiste</button>
            <button type="button" class="btn small" data-sem="auto-agregar">Agregar al final</button>
            <button type="button" class="btn small ghost" data-sem="auto-cancelar">Cancelar</button>
          </div>
        </div>`
      : '';
    return `<section class="sem-modo-box" aria-labelledby="semModoT">
      <div class="sem-modo-cab">
        <h3 id="semModoT">¿Cómo quieres llenarlo?</h3>
        <span class="meta">Escoge si lo escribes tú o si la app te ayuda a llenarlo con los datos de esta semana (luego puedes corregir todo).</span>
      </div>
      <div class="sem-modo-btns">
        <button type="button" class="btn${st.autoLlenado ? '' : ' ghost'}" data-sem="modo-manual">${ico('lapiz')}Lo escribo yo</button>
        <button type="button" class="btn primary" data-sem="auto-llenar">${ico(st.autoLlenado ? 'reintentar' : 'hojas')}${st.autoLlenado ? 'Volver a llenar' : 'Llenar con datos de la app'}</button>
      </div>
      ${pregunta}${aviso}
    </section>`;
  }

  function htmlForm() {
    const p = yo(), doc = st.doc, ops = opcionesSemanas(misInformes());
    const enviado = !!(doc && doc.estado === 'enviado');
    const estadoHtml = enviado
      ? `<div class="sem-estado ok">${ico('checkCirculo')}<span><b>Enviado el ${esH(fechaEnvioCorta(doc.enviado || doc.actualizado))}</b>${aIso(doc.actualizado) && aIso(doc.actualizado) !== aIso(doc.enviado) ? ` · última edición: ${esH(fechaEnvioCorta(doc.actualizado))}` : ''}. Puedes editarlo y guardar cambios si necesitas corregir algo.</span></div>`
      : doc && doc.estado === 'borrador'
        ? `<div class="sem-estado borr">${ico('lapiz')}<span><b>Borrador guardado</b>${aIso(doc.actualizado) ? ' el ' + esH(fechaEnvioCorta(doc.actualizado)) : ''}. Dirección todavía no lo ve hasta que toques «Enviar».</span></div>`
        : `<div class="sem-estado">${ico('reloj')}<span><b>Sin empezar</b> para esta semana.</span></div>`;
    const recNota = st.recuperado ? '<div class="note">Recuperamos lo que estabas escribiendo en esta sesión.</div>' : '';
    const hist = misInformes().filter(x => x.semanaIni !== st.semIni);
    const histHtml = `<div class="section-label">Mis informes de semanas anteriores (${hist.length})</div>` +
      (hist.length ? `<div class="list">${hist.map(x => `<button type="button" class="card clic sem-hist-card" data-sem="ir-semana" data-sem-ini="${esH(x.semanaIni)}">
        <span class="card-head"><span class="card-title">${esH(etiquetaSemana(x.semanaIni, x.semanaFin))}</span>${x.estado === 'enviado' ? A().pill('Enviado', 's-disco', 'check') : A().pill('Borrador', 's-org', 'lapiz')}</span>
        <span class="meta">${esH(String(x.hecho || 'Sin resumen todavía').slice(0, 110))}${String(x.hecho || '').length > 110 ? '…' : ''}</span>
      </button>`).join('')}</div>` : '<p class="meta">Todavía no tienes informes guardados de semanas anteriores.</p>');

    return `<div class="field">
        <label for="semSemana">Semana del informe</label>
        <select id="semSemana">${ops.map(o => `<option value="${esH(o.semIni)}"${o.semIni === st.semIni ? ' selected' : ''}>${esH(o.etiqueta)}</option>`).join('')}</select>
      </div>
      ${estadoHtml}${recNota}${htmlAutoBox(st.auto)}${htmlModoLlenado(p)}
      <form id="semForm" class="fields" novalidate>
        ${htmlCampoArea('semHecho', '¿Qué se hizo esta semana?', st.hecho, 'Ej: Se cerraron 4 cotizaciones de EPP y se entregaron los pedidos urgentes de Riohacha.', true)}
        ${htmlCampoArea('semPendiente', '¿Qué quedó pendiente?', st.pendiente, 'Ej: Falta recibir las botas talla 40 y programar el mantenimiento de 2 portátiles.', false)}
        ${htmlCampoArea('semProblemas', 'Problemas o bloqueos', st.problemas, 'Ej: El proveedor de papelería se atrasó 3 días con la entrega.', false)}
        ${htmlCampoArea('semRecomendaciones', 'Recomendaciones o ideas', st.recomendaciones, 'Ej: Mantener un proveedor alterno en Riohacha para compras urgentes.', false)}
        ${htmlCampoArea('semTemas', 'Temas para decidir en la reunión', st.temas, 'Ej: Autorizar la compra de 2 portátiles nuevos para los proyectos de campo.', false)}
        <div class="field">
          <div class="sem-lbl-fila"><span class="lbl">Cifras que quiero mostrar (opcional)</span><span class="meta">${st.cifras.length} de ${MAX_CIFRAS}</span></div>
          <div id="semCifrasLista" class="sem-cifras-lista">${htmlCifrasRows(st.cifras)}</div>
          ${st.cifras.length < MAX_CIFRAS ? `<button type="button" class="btn small ghost" data-sem="agregar-cifra">${ico('mas')}Agregar cifra</button>` : ''}
        </div>
        <div class="err" id="semErr" role="alert" hidden></div>
        <div class="sem-limpiar-todo"><button type="button" class="btn small ghost" data-sem="limpiar-todo">${ico('borrar')}Borrar todo lo escrito</button><span class="meta">Deja los cuadros y las cifras vacíos para llenarlos a tu gusto (no borra lo que ya está guardado hasta que guardes).</span></div>
        <div class="sem-botones">
          ${enviado ? '' : `<button type="button" class="btn" data-sem="borrador">${ico('lapiz')}Guardar borrador</button>`}
          <button type="submit" class="btn primary" data-sem="enviar">${ico('enviar')}${enviado ? 'Guardar cambios' : 'Enviar informe'}</button>
          ${!enviado && doc && doc.estado === 'borrador' ? `<button type="button" class="btn small ghost danger" data-sem="borrar">${ico('borrar')}Borrar borrador</button>` : ''}
        </div>
        <div class="sem-descargas">
          <button type="button" class="btn small" data-sem="pdf">${ico('pdf')}Descargar PDF</button>
          <button type="button" class="btn small" data-sem="excel">${ico('excel')}Descargar Excel</button>
        </div>
      </form>
      <p class="meta sem-pie-autor">Autor: ${esH(p.nombre)}${p.cargo ? ' · ' + esH(p.cargo) : ''}</p>
      ${histHtml}`;
  }

  function htmlListaDir() {
    const ops = opcionesSemanas(todosInformes());
    const r = estadoSemana(st.semIni);
    const nTot = Math.max(r.esperados.length, r.enviados.length);
    return `<div class="field">
        <label for="semSemanaDir">Semana</label>
        <select id="semSemanaDir">${ops.map(o => `<option value="${esH(o.semIni)}"${o.semIni === st.semIni ? ' selected' : ''}>${esH(o.etiqueta)}</option>`).join('')}</select>
      </div>
      <div class="card sem-dir-resumen">
        <b>${r.enviados.length} de ${nTot} informes enviados</b>
        <span class="meta">${r.faltan.length ? `Falta${r.faltan.length === 1 ? '' : 'n'} ${r.faltan.length} por enviar (los borradores no se muestran hasta que los envíen).` : 'Todos los coordinadores ya enviaron su informe.'}</span>
        <div class="row"><button type="button" class="btn small" data-sem="ir-general">${ico('hojas')}Ver en el informe general</button></div>
      </div>
      <div class="section-label">Enviados (${r.enviados.length})</div>
      ${r.enviados.length ? `<div class="list">${r.enviados.map(x => `<button type="button" class="card clic sem-dir-it" data-sem="leer-doc" data-id="${esH(x.id)}">
        <span class="card-head"><span class="card-title">${esH(x.nombre)}</span>${A().pill('Enviado', 's-disco', 'check')}</span>
        <span class="meta">${esH([x.cargo, x.area, fechaEnvioCorta(x.enviado || x.actualizado)].filter(Boolean).join(' · '))}</span>
        <span class="meta sem-prev">${esH(String(x.hecho || '').slice(0, 140))}${String(x.hecho || '').length > 140 ? '…' : ''}</span>
      </button>`).join('')}</div>` : '<p class="meta">Todavía nadie ha enviado su informe para esta semana.</p>'}
      <div class="section-label">Falta por enviar (${r.faltan.length})</div>
      ${r.faltan.length ? `<div class="list">${r.faltan.map(f => `<div class="card sem-falta-it">
        <span class="card-head"><span class="card-title">${esH(f.nombre)}</span>${f.estado === 'borrador' ? A().pill('Tiene borrador', 's-org', 'lapiz') : A().pill('Sin empezar', 's-pend', 'reloj')}</span>
        <span class="meta">${esH([f.cargo, f.area].filter(Boolean).join(' · '))}</span>
      </div>`).join('')}</div>` : '<p class="meta">No falta nadie por enviar esta semana.</p>'}`;
  }

  function htmlLeerDoc() {
    const doc = todosInformes().find(x => x.id === st.docId && x.estado === 'enviado');
    if (!doc) return '<p class="meta">Este informe ya no está disponible.</p>';
    const cifras = Array.isArray(doc.cifras) ? doc.cifras.filter(c => c && (c.t || c.v)) : [];
    const bloque = (t, txt) => txt ? `<div class="sem-leer-blq"><h4>${esH(t)}</h4><p>${esH(txt)}</p></div>` : '';
    return `<div class="inf-barra">
        <button type="button" class="btn small ghost" data-sem="volver-lista">${ico('atras')}Volver a la lista</button>
        <div class="row">
          <button type="button" class="btn small" data-sem="pdf-doc">${ico('pdf')}PDF</button>
          <button type="button" class="btn small" data-sem="excel-doc">${ico('excel')}Excel</button>
        </div>
      </div>
      <article class="sem-leer-doc">
        <div class="card-head"><h3>${esH(doc.nombre)}</h3>${A().pill('Enviado', 's-disco', 'check')}</div>
        <p class="meta">${esH([doc.cargo, doc.area, etiquetaSemana(doc.semanaIni, doc.semanaFin)].filter(Boolean).join(' · '))}</p>
        <p class="meta">Enviado el ${esH(fechaEnvioCorta(doc.enviado || doc.actualizado))}${aIso(doc.actualizado) && aIso(doc.actualizado) !== aIso(doc.enviado) ? ` · última edición: ${esH(fechaEnvioCorta(doc.actualizado))}` : ''}</p>
        ${cifras.length ? `<div class="sem-cifras-pills">${cifras.map(c => `<div class="sem-cifra-chip"><span>${esH(c.t)}</span><b>${esH(c.v)}</b></div>`).join('')}</div>` : ''}
        ${bloque('¿Qué se hizo?', doc.hecho)}
        ${bloque('¿Qué quedó pendiente?', doc.pendiente)}
        ${bloque('Problemas o bloqueos', doc.problemas)}
        ${bloque('Recomendaciones', doc.recomendaciones)}
        ${bloque('Temas para decidir en la reunión', doc.temas)}
      </article>`;
  }

  function pintarHoja() {
    const bd = $('shSemanal'), cont = $('semCuerpo');
    if (!bd || !cont || !st) return;
    if (st.modo === 'form') {
      $('shSemanalT').textContent = 'Mi informe para la reunión';
      $('shSemanalSub').textContent = 'Cuenta qué se hizo, qué falta, problemas, recomendaciones y temas para decidir. Solo Dirección lo lee cuando lo envías.';
      cont.innerHTML = htmlForm();
    } else if (st.modo === 'lista') {
      $('shSemanalT').textContent = 'Informes de coordinadores';
      $('shSemanalSub').textContent = 'Toca un informe enviado para leerlo completo. Los borradores nunca se muestran hasta que los envíen.';
      cont.innerHTML = htmlListaDir();
    } else {
      $('shSemanalT').textContent = 'Informe semanal';
      $('shSemanalSub').textContent = '';
      cont.innerHTML = htmlLeerDoc();
    }
    if (window.llenarIconos) window.llenarIconos(cont);
  }

  function abrirMiInforme(semIni) {
    const p = yo();
    if (!puedeLlenar(p)) return;
    cargarFormSemana(semIni || semanaActual().semanaIni);
    pintarHoja();
    A().abrirHoja('shSemanal');
  }

  function abrirListaCoordinadores(semIni) {
    if (!esDireccion(yo())) return;
    st = { modo: 'lista', semIni: semIni || semanaActual().semanaIni };
    pintarHoja();
    A().abrirHoja('shSemanal');
  }

  function mostrarError(msg) {
    const e = $('semErr');
    if (e) { e.textContent = msg; e.hidden = !msg; }
  }

  async function guardarInforme(estado) {
    if (!st || st.modo !== 'form' || st.guardando) return;
    const p = yo(); if (!puedeLlenar(p)) return;
    const f = leerCamposForm();
    Object.assign(st, f);
    const limpiarTxt = s => String(s || '').trim().slice(0, MAX_TXT);
    const hecho = limpiarTxt(f.hecho), pendiente = limpiarTxt(f.pendiente), problemas = limpiarTxt(f.problemas);
    const recomendaciones = limpiarTxt(f.recomendaciones), temas = limpiarTxt(f.temas);
    const cifras = [];
    for (let i = 0; i < f.cifras.length; i++) {
      const t = String(f.cifras[i].t || '').trim(), v = String(f.cifras[i].v || '').trim();
      if (!t && !v) continue;
      if (!t || !v) { mostrarError(`En la cifra ${i + 1}, escribe el título y el valor (o quítala con la ×).`); return; }
      cifras.push({ t: t.slice(0, 60), v: v.slice(0, 40) });
    }
    if (estado === 'enviado' && !hecho) {
      mostrarError('Escribe al menos qué se hizo esta semana antes de enviar.');
      if ($('semHecho')) $('semHecho').focus();
      return;
    }
    if (estado === 'borrador' && !hecho && !pendiente && !problemas && !recomendaciones && !temas && !cifras.length) {
      mostrarError('Escribe algo antes de guardar el borrador.');
      if ($('semHecho')) $('semHecho').focus();
      return;
    }
    mostrarError('');
    st.guardando = true;
    const id = docId(st.semIni, p.correo);
    const existente = informeDe(p.correo, st.semIni);
    const ahoraS = window.nube.ahoraServidor();
    const esTsReal = v => !!(v && typeof v === 'object' && (typeof v.toDate === 'function' || typeof v.seconds === 'number'));
    const enviadoVal = estado === 'enviado' ? (existente && existente.estado === 'enviado' && esTsReal(existente.enviado) ? existente.enviado : ahoraS) : null;
    try {
      if (existente) {
        await window.nube.lote([['update', 'informesSemanales', id, {
          nombre: String(p.nombre || '').slice(0, 80),
          cargo: String(p.cargo || p.rolTxt || '').slice(0, 100),
          area: String(p.unidad || p.area || '').slice(0, 60),
          semanaFin: st.semFin,
          hecho, pendiente, problemas, recomendaciones, temas, cifras,
          estado, actualizado: ahoraS, enviado: enviadoVal
        }]]);
      } else {
        await window.nube.guardar('informesSemanales', id, {
          autor: String(p.correo || '').toLowerCase(),
          nombre: String(p.nombre || '').slice(0, 80),
          cargo: String(p.cargo || p.rolTxt || '').slice(0, 100),
          area: String(p.unidad || p.area || '').slice(0, 60),
          semanaIni: st.semIni,
          semanaFin: st.semFin,
          hecho, pendiente, problemas, recomendaciones, temas, cifras,
          estado, creado: ahoraS, actualizado: ahoraS, enviado: enviadoVal
        });
      }
      limpiarBorrLocal(p.correo, st.semIni);
      st.recuperado = false;
      A().toast(estado === 'enviado'
        ? (existente && existente.estado === 'enviado' ? 'Listo: cambios guardados en tu informe.' : 'Listo: informe enviado para la reunión del miércoles.')
        : 'Listo: borrador guardado.');
      // Actualiza la vista con el documento recién guardado.
      st.doc = informeDe(p.correo, st.semIni) || Object.assign({}, existente || {}, {
        id, autor: p.correo, nombre: p.nombre, cargo: p.cargo || p.rolTxt, area: p.unidad || p.area,
        semanaIni: st.semIni, semanaFin: st.semFin, hecho, pendiente, problemas, recomendaciones, temas, cifras,
        estado, actualizado: new Date().toISOString(), enviado: estado === 'enviado' ? new Date().toISOString() : null
      });
      st.cifras = cifras;
      pintarHoja();
    } catch (e) {
      mostrarError(window.nube.explicar(e));
    } finally {
      if (st) st.guardando = false;
    }
  }

  async function borrarBorrador() {
    if (!st || st.modo !== 'form' || !st.doc || st.doc.estado !== 'borrador') return;
    const ok = await A().confirmar('¿Borrar este borrador?', 'Se elimina el borrador guardado de esta semana.', 'Borrar borrador');
    if (!ok) return;
    try {
      await window.nube.borrar('informesSemanales', st.doc.id);
      limpiarBorrLocal(yo().correo, st.semIni);
      cargarFormSemana(st.semIni);
      pintarHoja();
      A().toast('Listo: borrador borrado.');
    } catch (e) {
      mostrarError(window.nube.explicar(e));
    }
  }

  function docActualParaExportar() {
    const p = yo();
    const f = st.modo === 'form' ? leerCamposForm() : null;
    if (st.modo === 'form') {
      return {
        nombre: p.nombre, cargo: p.cargo || p.rolTxt, area: p.unidad || p.area,
        semanaIni: st.semIni, semanaFin: st.semFin,
        estado: st.doc ? st.doc.estado : 'borrador',
        enviado: st.doc ? st.doc.enviado : null,
        actualizado: st.doc ? st.doc.actualizado : new Date().toISOString(),
        hecho: f.hecho.trim(), pendiente: f.pendiente.trim(), problemas: f.problemas.trim(),
        recomendaciones: f.recomendaciones.trim(), temas: f.temas.trim(),
        cifras: f.cifras.filter(x => x.t.trim() || x.v.trim())
      };
    }
    return todosInformes().find(x => x.id === st.docId && x.estado === 'enviado') || null;
  }

  function aplicarAutoLlenado(modo) {
    if (!st || st.modo !== 'form') return;
    const p = yo();
    const res = autoLlenar(p, st.semIni);
    if (!res) return;
    const f = leerCamposForm();
    if (modo === 'agregar') {
      st.hecho = unirTextos(f.hecho, res.hecho);
      st.pendiente = unirTextos(f.pendiente, res.pendiente);
      st.problemas = unirTextos(f.problemas, res.problemas);
      st.recomendaciones = unirTextos(f.recomendaciones, res.recomendaciones);
      st.temas = unirTextos(f.temas, res.temas);
      st.cifras = limpiarCifras(f.cifras.concat(res.cifras));
    } else {
      st.hecho = res.hecho;
      st.pendiente = res.pendiente;
      st.problemas = res.problemas;
      st.recomendaciones = res.recomendaciones;
      st.temas = res.temas;
      st.cifras = res.cifras.slice();
    }
    st.pregAuto = false;
    st.autoLlenado = true;
    st.autoRango = res.rango || '';
    // Siempre pintarHoja() ANTES de sincronizarLocal(), porque sincronizarLocal() lee los cuadros en pantalla.
    pintarHoja();
    sincronizarLocal();
  }

  function conectar() {
    const cont = $('semCuerpo'); if (!cont || cont._semConectado) return;
    cont._semConectado = true;
    cont.addEventListener('click', async e => {
      if (!st) return;
      const b = e.target.closest('[data-sem]'); if (!b) return;
      const acc = b.dataset.sem;
      if (acc === 'limpiar-campo') {
        // Borra solo ese cuadro (por si no le gustó lo que llenó la app) y deja el cursor ahí para escribir a su gusto.
        const ta = $(b.dataset.campo); if (!ta) return;
        ta.value = '';
        const cnt = cont.querySelector(`[data-cnt="${ta.id}"]`); if (cnt) cnt.textContent = `0 / ${MAX_TXT}`;
        b.hidden = true;
        sincronizarLocal();
        ta.focus();
        return;
      }
      if (acc === 'limpiar-todo') {
        const f = leerCamposForm();
        const hay = [f.hecho, f.pendiente, f.problemas, f.recomendaciones, f.temas].some(x => x.trim()) || f.cifras.some(c => c.t.trim() || c.v.trim());
        if (!hay) { A().toast('Los cuadros ya están vacíos.'); return; }
        A().confirmar('¿Borrar todo lo escrito?', 'Se vacían los 5 cuadros y las cifras para que lo llenes a tu gusto. Lo que ya está guardado en la app no cambia hasta que guardes.', 'Borrar todo').then(ok => {
          if (!ok || !st || st.modo !== 'form') return;
          Object.assign(st, { hecho: '', pendiente: '', problemas: '', recomendaciones: '', temas: '', cifras: [], pregAuto: false, autoLlenado: false, autoRango: '' });
          pintarHoja();
          sincronizarLocal();
          if ($('semHecho')) $('semHecho').focus();
        });
        return;
      }
      if (acc === 'modo-manual') {
        if (st.pregAuto) { Object.assign(st, leerCamposForm()); st.pregAuto = false; pintarHoja(); }
        if ($('semHecho')) $('semHecho').focus();
        return;
      }
      if (acc === 'auto-llenar') {
        const f = leerCamposForm();
        const tieneTexto = [f.hecho, f.pendiente, f.problemas, f.recomendaciones, f.temas].some(x => x.trim().length > 0)
          || f.cifras.some(c => c.t.trim() || c.v.trim());
        if (tieneTexto) {
          Object.assign(st, f);
          st.pregAuto = true;
          pintarHoja();
          const bReemp = cont.querySelector('[data-sem="auto-reemplazar"]');
          if (bReemp) bReemp.focus();
        } else {
          aplicarAutoLlenado('reemplazar');
        }
        return;
      }
      if (acc === 'auto-reemplazar') { aplicarAutoLlenado('reemplazar'); return; }
      if (acc === 'auto-agregar') { aplicarAutoLlenado('agregar'); return; }
      if (acc === 'auto-cancelar') {
        Object.assign(st, leerCamposForm());
        st.pregAuto = false;
        pintarHoja();
        return;
      }
      if (acc === 'ver-completo') {
        // La hoja del informe va antes en la página y quedaba DETRÁS de esta (solo se veía oscurecer la pantalla).
        // Se respalda lo escrito (vuelve al abrir «Mi informe» otra vez), se cierra esta hoja y se abre el informe.
        if (st.auto && st.auto.abrirCompleto) { const abrirlo = st.auto.abrirCompleto; sincronizarLocal(); A().cerrarHoja('shSemanal'); abrirlo(); }
        return;
      }
      if (acc === 'agregar-cifra') {
        Object.assign(st, leerCamposForm());
        // Primero se pinta y después se guarda: sincronizarLocal() lee la pantalla, y si va antes borra la fila recién agregada.
        if (st.cifras.length < MAX_CIFRAS) { st.cifras.push({ t: '', v: '' }); pintarHoja(); sincronizarLocal(); }
        return;
      }
      if (acc === 'quitar-cifra') {
        Object.assign(st, leerCamposForm());
        const idx = Number(b.dataset.idx);
        if (Number.isInteger(idx) && idx >= 0 && idx < st.cifras.length) { st.cifras.splice(idx, 1); pintarHoja(); sincronizarLocal(); }
        return;
      }
      if (acc === 'borrador') { guardarInforme('borrador'); return; }
      if (acc === 'borrar') { borrarBorrador(); return; }
      if (acc === 'ir-semana') { cargarFormSemana(b.dataset.semIni); pintarHoja(); return; }
      if (acc === 'leer-doc') { st = { modo: 'leer', semIni: st.semIni, docId: b.dataset.id }; pintarHoja(); return; }
      if (acc === 'volver-lista') { st = { modo: 'lista', semIni: st.semIni }; pintarHoja(); return; }
      if (acc === 'ir-general') { A().cerrarHoja('shSemanal'); if (A().abrirInformeGeneral) A().abrirInformeGeneral(); return; }
      if (acc === 'pdf' || acc === 'pdf-doc') {
        const doc = docActualParaExportar(); if (!doc) return;
        const { inf, meta } = construirInformeIndividual(doc, st.modo === 'form' ? st.auto : null);
        window.Informes.imprimir(inf, meta);
        return;
      }
      if (acc === 'excel' || acc === 'excel-doc') {
        const doc = docActualParaExportar(); if (!doc) return;
        b.disabled = true;
        try {
          await descargarExcelIndividual(doc, st.modo === 'form' ? st.auto : null);
          A().toast('Listo: Excel descargado');
        } catch (er) {
          A().toast('No se pudo preparar el Excel. Revisa la conexión y vuelve a intentar.');
        } finally { b.disabled = false; }
      }
    });
    cont.addEventListener('submit', e => {
      if (e.target && e.target.id === 'semForm') { e.preventDefault(); guardarInforme('enviado'); }
    });
    cont.addEventListener('input', e => {
      if (!st || st.modo !== 'form') return;
      if (e.target && e.target.tagName === 'TEXTAREA') {
        const cnt = cont.querySelector(`[data-cnt="${e.target.id}"]`);
        if (cnt) cnt.textContent = `${e.target.value.length} / ${MAX_TXT}`;
        const bl = cont.querySelector(`[data-sem="limpiar-campo"][data-campo="${e.target.id}"]`);
        if (bl) bl.hidden = !e.target.value.length;   // «Borrar» solo cuando hay algo escrito
      }
      sincronizarLocal();
    });
    cont.addEventListener('change', e => {
      if (!st) return;
      if (e.target && e.target.id === 'semSemana') { cargarFormSemana(e.target.value); pintarHoja(); }
      if (e.target && e.target.id === 'semSemanaDir') { st.semIni = e.target.value; pintarHoja(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conectar); else conectar();

  /** Si llegan datos nuevos desde Firebase mientras la hoja de lista o lectura está abierta, se repinta sin interrumpir a quien escribe. */
  function refrescar() {
    const bd = $('shSemanal');
    if (!bd || bd.hidden || !st) return;
    if (st.modo === 'lista' || st.modo === 'leer') pintarHoja();
  }

  window.addEventListener('app:persona-cambio', () => { st = null; limpiarTodosBorrLocal(); });

  window.Semanal = Object.freeze({
    puedeLlenar, esDireccion, claveAutor, docId, semanaActual, fechaEnvioCorta,
    quienesDanInforme, estadoSemana, cifrasAutomaticas, areaDe, autoLlenar, cortarTexto,
    htmlTarjetaInicio, htmlTarjetaDireccion,
    abrirMiInforme, abrirListaCoordinadores, informeArea, refrescar
  });
})();
