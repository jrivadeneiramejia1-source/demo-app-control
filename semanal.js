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
  const esDireccion = p => !!(p && ['jefe', 'gerente'].includes(p.rol));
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

  /* ---------- hoja #shSemanal (formulario propio, lista Dirección y lectura) ---------- */
  let st = null;   // { modo: 'form'|'lista'|'leer', semIni, docId, cifras: [{t,v}], guardado, recuperado, auto, origenLista }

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
      <div class="sem-lbl-fila"><label for="${id}">${esH(lbl)}${obligatorio ? ' <span class="sem-req">(obligatorio al enviar)</span>' : ''}</label><span class="meta sem-cnt" data-cnt="${id}">${n} / ${MAX_TXT}</span></div>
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
      ${estadoHtml}${recNota}${htmlAutoBox(st.auto)}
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

  function conectar() {
    const cont = $('semCuerpo'); if (!cont || cont._semConectado) return;
    cont._semConectado = true;
    cont.addEventListener('click', async e => {
      if (!st) return;
      const b = e.target.closest('[data-sem]'); if (!b) return;
      const acc = b.dataset.sem;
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
    quienesDanInforme, estadoSemana, cifrasAutomaticas,
    htmlTarjetaInicio, htmlTarjetaDireccion,
    abrirMiInforme, abrirListaCoordinadores, informeArea, refrescar
  });
})();
