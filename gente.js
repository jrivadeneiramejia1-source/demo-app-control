/* gente.js — Panel «Personas y permisos» (solo el Administrador: gestionaCuentas).
   Aquí el Administrador: (1) crea cuentas con clave temporal (correo, nombre, rol, sede, plantilla o niveles y extras) o sube un Excel con las personas;
   (2) le cambia a cada persona el rol, la sede, el acceso (pausar/reactivar), manda correo para nueva clave y ajusta niveles, extras y funciones;
   (3) maneja los códigos de rol; (4) apaga las personas de prueba cuando la app pase a uso real;
   (5) crea plantillas de rol (rol base + niveles por módulo + permisos extra) y las aplica a varias personas; cada cambio de rol,
   permisos, extras o acceso deja una línea en auditoriaPermisos (quién, a quién, antes y después).
   Persona que entra: usuarios/<uid> = { nombre, correo, rol, codigo, activo, extras, permisos, plantillaId, debeCambiarClave, ultimoIngreso }. Invitación: invitaciones/<correo>.
   Plantilla: plantillasRol/<id> = { nombre, rolBase, permisos, extras, descripcion, activa, por, uid, en, version }. Aplicarla COPIA rol, permisos y extras
   al perfil: las reglas siguen leyendo el perfil, así que una plantilla nunca da más de lo que ya permiten los niveles de siempre (permisosOk).
   A los Administradores, Gerentes y Jefes no se les cambia nada desde aquí (solo desde la consola de Firebase).
   Los nombres y correos reales solo viven en Firebase: este archivo no lleva ninguno. */
(function () {
  'use strict';
  const A = () => window.App;
  const $ = id => document.getElementById(id);
  const esH = v => A().esH(v);
  const yo = () => A().S.persona;
  const puedeManejar = () => !!(window.DEMO && window.DEMO.gestionaCuentas ? window.DEMO.gestionaCuentas(yo()) : (yo() && yo().rol === 'admin'));
  const esDireccion = rol => (window.DEMO && window.DEMO.esDireccion ? window.DEMO.esDireccion(rol) : ['admin', 'gerente', 'jefe'].includes(rol));
  const MAX_FILAS = 200, MAX_BYTES = 1000000;
  // Modo muestra: la Administradora DE PRUEBA (clave pública) no toca Firebase; trabaja con una lista de cuentas de ejemplo en memoria.
  const muestra = () => !!(yo() && yo().prueba === true && yo().real !== true);
  let cuentasMuestra = null;
  const haceMinutos = m => new Date(Date.now() - m * 60000).toISOString();
  function listaMuestra() {
    if (!cuentasMuestra) {
      const base = (id, nombre, correo, rol, sede, activo, ult, debe) => ({ id, nombre, correo, rol, sede, activo, ultimoIngreso: ult, debeCambiarClave: debe, permisos: {}, extras: [], funciones: {}, en: haceMinutos(60 * 24 * 20) });
      cuentasMuestra = [
        base('m-1', 'Marta Ortega', 'marta.ortega@example.com', 'asistente', 'Bogotá', true, haceMinutos(120), false),
        base('m-2', 'Camilo Vargas', 'camilo.vargas@example.com', 'compras', 'Riohacha', true, haceMinutos(60 * 26), false),
        base('m-3', 'Diana Pardo', 'diana.pardo@example.com', 'equipos', 'Bogotá', true, haceMinutos(60 * 24 * 3), false),
        base('m-4', 'Luis Hernández', 'luis.hernandez@example.com', 'carros', 'Guamal', false, haceMinutos(60 * 24 * 40), false),
        base('m-5', 'Sofía Mejía', 'sofia.mejia@example.com', 'colaborador', 'Bogotá', true, '', true)
      ];
    }
    return cuentasMuestra;
  }
  const datos = () => (muestra() ? { usuarios: listaMuestra(), invitaciones: [], plantillasRol: [], codigos: [], ajustesApp: [], auditoriaPermisos: [] } : A().S.datos);
  function resumenMuestra() {
    const us = listaMuestra();
    return { activas: us.filter(u => u.activo === true).length, pausadas: us.filter(u => u.activo !== true).length, sinCambiar: us.filter(u => u.activo === true && u.debeCambiarClave === true).length, invSinUsar: 0 };
  }
  window.addEventListener('app:persona-cambio', () => { cuentasMuestra = null; previa = null; acc = null; const h = $('shGenteAcc'); if (h) h.hidden = true; const c = $('genteAccCampos'); if (c) c.innerHTML = ''; });
  let ocupado = false, previa = null;   // previa: las filas del Excel ya entendidas, esperando el «Guardar»

  /* ---------- entender el Excel ---------- */
  // Sin tildes, en minúscula y con espacios simples, para que «Bodeguera», «bodega » y «BODEGA» sean lo mismo.
  const norm = t => String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9@._ ;,-]/g, ' ').replace(/\s+/g, ' ').trim();
  const ROL_ALIAS = {
    admin: 'admin', administrador: 'admin', administradora: 'admin', 'administrador de la app': 'admin',
    gerente: 'gerente', 'gerente general': 'gerente', jefe: 'jefe', jefa: 'jefe', 'jefe de operaciones': 'jefe',
    equipos: 'equipos', 'encargado de equipos': 'equipos', 'encargada de equipos': 'equipos', soporte: 'soporte',
    compras: 'compras', 'encargado de compras': 'compras', 'encargada de compras': 'compras',
    bodega: 'asistente', bodeguero: 'asistente', bodeguera: 'asistente', 'encargado de bodega': 'asistente', 'encargada de bodega': 'asistente', asistente: 'asistente',
    transporte: 'carros', carros: 'carros', 'coordinador de transporte': 'carros', 'coordinadora de transporte': 'carros',
    conductor: 'conductor', conductora: 'conductor', logistica: 'logistica', 'auxiliar de logistica': 'logistica',
    profesional: 'profesional', 'profesional de campo': 'profesional',
    administrativo: 'administrativo', administrativa: 'administrativo', 'auxiliar administrativo': 'administrativo', 'auxiliar administrativa': 'administrativo',
    // Cargos del organigrama de la empresa
    'gerente de proyectos': 'gerente', 'lider abastecimiento': 'jefe', 'lider abastecimiento y coord seguimiento y control': 'jefe', 'coord seguimiento y control': 'jefe',
    'asistente ti': 'soporte', 'auxiliar ti': 'equipos', 'coordinador de proyecto': 'coordproyecto', 'coordinadora de proyecto': 'coordproyecto', 'coord compras': 'coordcompras', 'coordinador de compras': 'coordcompras', 'coordinadora de compras': 'coordcompras', 'auxiliar compras': 'compras', 'auxiliar compras mgc': 'compras', 'coord transporte': 'carros',
    'profesional logistico hse': 'logistica', 'profesional logistico': 'logistica', 'asistente administrativa': 'administrativo', 'asistente seguimiento y control': 'administrativo',
    'coordinador sgi': 'profesional', 'profesional sgi': 'profesional', 'prof control de gestion': 'profesional', 'profesional control de gestion': 'profesional',
    'lider gestion de contratos': 'profesional', 'coord licitaciones': 'profesional', 'profesional licitaciones': 'profesional',
    colaborador: 'colaborador', colaboradora: 'colaborador', recepcionista: 'colaborador', mensajero: 'colaborador', 'servicios generales': 'colaborador', 'asistente sgi': 'colaborador',
    'coord gestion humana': 'colaborador', 'asist gestion humana': 'colaborador', 'aux gestion humana': 'colaborador', 'gerente administrativa': 'colaborador',
    financiero: 'financiero', financiera: 'financiero', contador: 'financiero', contadora: 'financiero', 'profesional contable': 'financiero',
    'asist contable': 'colaborador', 'auxiliar contable': 'colaborador', 'asist nomina': 'colaborador', 'asist reembolsables': 'colaborador', 'gerente financiera': 'financiero', 'gerente financiero': 'financiero',
    consulta: 'consulta', 'revisor fiscal': 'consulta', 'oficial de cumplimiento': 'consulta', auditor: 'consulta', auditora: 'consulta'
  };
  const NIVEL_ALIAS = {
    '': '', 'como su rol': '', 'sin acceso': 'no', no: 'no', ninguno: 'no', 'solo ver': 'ver', ver: 'ver', encargado: 'encargado', soporte: 'soporte',
    proyecto: 'proyecto', 'coordina proyectos': 'proyecto', pide: 'pide', 'pide material': 'pide', finanzas: 'finanzas', 've compras y facturas': 'finanzas', compra: 'compra', compras: 'compra', 'hace las compras': 'compra', bodega: 'bodega', 'encargada de bodega': 'bodega', reporta: 'reporta', autoriza: 'autoriza', coordina: 'coordina', 'coordina compras': 'coordina', 'coordinador de compras': 'coordina', 'coordinadora de compras': 'coordina'
  };
  const EXTRA_ALIAS = { compra: 'compra', compras: 'compra', actas: 'actas', encargada: 'encargada', 'encargada de reuniones': 'encargada', todassedes: 'todasSedes', 'todas sedes': 'todasSedes', 'todas las sedes': 'todasSedes', 've las 3 sedes': 'todasSedes' };
  const SEDE_ALIAS = { bogota: 'Bogotá', riohacha: 'Riohacha', guamal: 'Guamal' };
  const COLUMNA = { nombre: 'nombre', nombres: 'nombre', 'nombre completo': 'nombre', correo: 'correo', email: 'correo', 'e-mail': 'correo', 'correo electronico': 'correo', rol: 'rol', cargo: 'rol', sede: 'sede',
    equipos: 'equipos', inventario: 'inventario', vehiculos: 'vehiculos', reuniones: 'reuniones', extras: 'extras', 'permisos extra': 'extras', 'permiso extra': 'extras', estado: 'estado' };
  const rolDeTexto = t => {
    const n = norm(t).replace(/\./g, ' ').replace(/\s+/g, ' ').trim(); if (!n) return null;
    if (ROL_ALIAS[n]) return ROL_ALIAS[n];
    const r = window.DEMO.ROLES.find(x => norm(x.rolTxt) === n || norm(x.cargo) === n);
    return r ? r.rol : null;
  };

  /** Convierte las filas del Excel en filas ya revisadas: cada una trae lo que se guardaría o lo que está mal. */
  function entender(filasCrudas) {
    const D = window.DEMO, vistos = new Set();
    const registrados = new Set(datos().usuarios.map(u => String(u.correo || '').toLowerCase()));
    const invitados = new Set(datos().invitaciones.map(i => String(i.id).toLowerCase()));
    return filasCrudas.map((crudo, i) => {
      const f = {};
      // Si hay dos columnas que significan lo mismo (Correo y Correo electrónico), una vacía no pisa a la que tiene el dato.
      Object.keys(crudo).forEach(k => { const c = COLUMNA[norm(k)]; if (c && String(f[c] == null ? '' : f[c]).trim() === '') f[c] = crudo[k]; });
      const errores = [], avisos = [];
      const nombre = String(f.nombre == null ? '' : f.nombre).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
      const correo = String(f.correo == null ? '' : f.correo).replace(/\s+/g, '').toLowerCase();
      const rol = rolDeTexto(f.rol);
      const sedeTxt = String(f.sede == null ? '' : f.sede).trim();
      const sede = sedeTxt ? (SEDE_ALIAS[norm(sedeTxt)] || '') : 'Bogotá';
      const fila = crudo.__fila || i + 2;
      // Lo que ya está en la app (o es de ejemplo) no se vuelve a guardar: así se puede subir la misma plantilla con las personas nuevas agregadas.
      const marca = norm(f.estado);
      if (marca.startsWith('ejemplo')) return { fila, nombre, correo, rol, sede: 'Bogotá', permisos: {}, extras: [], errores, avisos, omitida: 'ejemplo' };
      if (correo && registrados.has(correo)) { vistos.add(correo); return { fila, nombre, correo, rol, sede: 'Bogotá', permisos: {}, extras: [], errores, avisos, omitida: 'registrada' }; }
      if (nombre.length < 3) errores.push('Falta el nombre (mínimo 3 letras).');
      else if (/^[=+\-@]/.test(nombre)) errores.push('El nombre no puede empezar con = + - ni @.');
      if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(correo) || correo.length > 80) errores.push('El correo no está bien escrito.');
      else if (D.porCorreo(correo)) errores.push('Ese correo es de una persona de prueba.');
      else if (vistos.has(correo)) errores.push('El correo está repetido en el Excel.');
      if (correo) vistos.add(correo);
      if (!rol) errores.push(`No entendí el rol «${String(f.rol == null ? '' : f.rol).slice(0, 30)}». Usa uno de la hoja Ayuda.`);
      if (!sede) errores.push(`No entendí la sede «${sedeTxt.slice(0, 30)}». Usa Bogotá, Riohacha o Guamal.`);
      const permisos = {};
      ['equipos', 'inventario', 'vehiculos', 'reuniones'].forEach(m => {
        const txt = String(f[m] == null ? '' : f[m]), n = norm(txt);
        if (!(n in NIVEL_ALIAS)) { errores.push(`No entendí el nivel «${txt.slice(0, 30)}» de ${m}.`); return; }
        const v = NIVEL_ALIAS[n]; if (!v) return;
        if (v !== 'no' && !D.NIVELES[m].some(x => x[0] === v)) { errores.push(`El nivel «${txt.slice(0, 30)}» no sirve en ${m}.`); return; }
        permisos[m] = v;
      });
      if (rol && esDireccion(rol)) errores.push('Los Administradores, Gerentes y Jefes se crean desde la consola de Firebase, no desde el Excel.');
      const extras = [];
      String(f.extras == null ? '' : f.extras).split(/[;,]/).map(norm).filter(Boolean).forEach(t => {
        const id = EXTRA_ALIAS[t], e = D.EXTRAS.find(x => x.id === id);
        if (!e) errores.push(`No entendí el permiso extra «${t.slice(0, 30)}».`);
        else if (rol && !e.roles.includes(rol)) errores.push(`El permiso extra «${e.txt}» no sirve para ese rol.`);
        else if (!extras.includes(id)) extras.push(id);
      });
      if (!errores.length && invitados.has(correo)) {
        const ya = datos().invitaciones.find(x => String(x.id).toLowerCase() === correo), mismo = ya && ya.nombre === nombre && ya.rol === rol && D.sedeDe(ya) === sede
          && JSON.stringify(Object.entries(ya.permisos || {}).sort()) === JSON.stringify(Object.entries(permisos).sort()) && JSON.stringify((ya.extras || []).slice().sort()) === JSON.stringify(extras.slice().sort());
        if (mismo) return { fila, nombre, correo, rol, sede, permisos, extras, errores, avisos, omitida: 'invitada' };
        avisos.push('Ya tenía invitación: se reemplaza con lo nuevo.');
      }
      return { fila, nombre, correo, rol, sede, permisos, extras, errores, avisos, omitida: '' };
    });
  }

  const xlsx = () => (window.Inventario ? window.Inventario.cargarXlsx() : Promise.reject(new Error('xlsx')));
  async function leerArchivo(archivo) {
    if (!archivo) return;
    if (archivo.size > MAX_BYTES) throw new Error('El archivo pesa mucho. Usa uno de menos de 1 MB.');
    if (!/\.(xlsx|xls|csv)$/i.test(archivo.name)) throw new Error('Sube un archivo de Excel (.xlsx) o CSV.');
    const X = await xlsx();
    const libro = X.read(await archivo.arrayBuffer(), { type: 'array' });
    const hoja = libro.Sheets[libro.SheetNames[0]];
    // Los títulos pueden estar en la fila 1 (archivo simple) o más abajo (la plantilla trae un título y una explicación arriba).
    const matriz = X.utils.sheet_to_json(hoja, { header: 1, defval: '', raw: false, blankrows: true });
    const esTitulos = fila => fila.filter(c => COLUMNA[norm(c)]).length >= 2 && fila.some(c => COLUMNA[norm(c)] === 'correo');
    const h = matriz.slice(0, 20).findIndex(esTitulos);
    if (h < 0) throw new Error('No encontré los títulos (Nombre, Correo y Rol). Usa la plantilla que baja el botón «Descargar plantilla».');
    const titulos = matriz[h].map(c => String(c));
    const filas = [];
    matriz.slice(h + 1).forEach((fila, k) => {
      if (!fila.some(c => String(c == null ? '' : c).trim() !== '')) return;   // fila vacía: se salta
      const o = { __fila: h + k + 2 };
      titulos.forEach((tt, j) => { if (tt.trim() !== '') o[tt] = fila[j] == null ? '' : fila[j]; });
      filas.push(o);
    });
    if (!filas.length) throw new Error('No encontré filas con personas. Escribe las personas debajo de los títulos.');
    if (filas.length > MAX_FILAS) throw new Error(`El Excel tiene ${filas.length} filas y el máximo es ${MAX_FILAS}. Súbelo en partes.`);
    return entender(filas);
  }
  // Texto de cada nivel como lo entiende el lector del Excel (y como sale en las listas desplegables).
  const NIVEL_TXT = { no: 'Sin acceso', ver: 'Solo ver', encargado: 'Encargado', soporte: 'Soporte', proyecto: 'Coordina proyectos', pide: 'Pide material', finanzas: 'Finanzas', coordina: 'Coordina compras', compra: 'Hace las compras', bodega: 'Encargada de bodega', reporta: 'Reporta', autoriza: 'Autoriza' };
  const MODULOS = [['equipos', 'Equipos'], ['inventario', 'Inventario'], ['vehiculos', 'Vehículos'], ['reuniones', 'Reuniones']];
  const nivelTxt = (p, m) => { const v = (p || {})[m]; return v ? (NIVEL_TXT[v] || '') : ''; };
  const extrasTxt = (rol, lista) => window.DEMO.extrasDe(rol, lista).join(', ');
  /** Plantilla con formato: título, columnas en negrilla, lo que ya está en la app, dos ejemplos y filas vacías con listas desplegables.
      La misma plantilla se puede volver a subir: lo que ya está y los ejemplos se ignoran, solo se guarda lo nuevo. */
  async function descargarPlantilla(b) {
    b.disabled = true;
    try {
      const D = window.DEMO, roles = D.ROLES.filter(r => !esDireccion(r.rol));
      const rolTxt = rol => { const r = D.rolDe(rol); return r ? r.rolTxt : rol; };
      const porNombre = (x, y) => String(x.nombre).localeCompare(String(y.nombre));
      const filas = [];
      datos().usuarios.filter(u => !u.retirado).sort(porNombre).forEach(u => filas.push({ estilo: 'gris', celdas: [u.nombre, u.correo, rolTxt(u.rol),
        nivelTxt(u.permisos, 'equipos'), nivelTxt(u.permisos, 'inventario'), nivelTxt(u.permisos, 'vehiculos'), nivelTxt(u.permisos, 'reuniones'), extrasTxt(u.rol, u.extras), u.activo === true ? 'Ya registrada' : 'Ya registrada (pausada)'] }));
      datos().invitaciones.slice().sort(porNombre).forEach(i => filas.push({ estilo: 'gris', celdas: [i.nombre, i.id, rolTxt(i.rol),
        nivelTxt(i.permisos, 'equipos'), nivelTxt(i.permisos, 'inventario'), nivelTxt(i.permisos, 'vehiculos'), nivelTxt(i.permisos, 'reuniones'), extrasTxt(i.rol, i.extras), 'Invitada'] }));
      filas.push({ estilo: 'ejemplo', celdas: ['Persona Ejemplo Uno', 'persona.uno@example.com', 'Bodega', 'Solo ver', '', '', '', '', 'Ejemplo (se ignora)'] });
      filas.push({ estilo: 'ejemplo', celdas: ['Persona Ejemplo Dos', 'persona.dos@example.com', 'Compras', '', '', 'Sin acceso', '', '', 'Ejemplo (se ignora)'] });
      const nivelesDe = m => ['Sin acceso'].concat(D.NIVELES[m].map(x => NIVEL_TXT[x[0]]).filter(Boolean));
      // Hoja oculta con las opciones de los menús desplegables (sus datos empiezan en la fila 5: título, explicación, respiro y títulos).
      const cols = [roles.map(r => r.rolTxt)].concat(MODULOS.map(([m]) => nivelesDe(m)), [D.EXTRAS.filter(e => !e.roles.includes('gerente')).map(e => e.id)]);
      const listas = { nombre: 'Listas', titulo: 'Listas de opciones (no tocar)', subtitulo: 'Estas opciones alimentan los menús desplegables de la hoja Personas.', oculta: true,
        columnas: [{ t: 'Rol', ancho: 24 }].concat(MODULOS.map(([, n]) => ({ t: n, ancho: 24 })), [{ t: 'Permisos extra', ancho: 24 }]), filas: [] };
      for (let k = 0; k < Math.max(...cols.map(c => c.length)); k++) listas.filas.push(cols.map(c => c[k] || ''));
      const rango = (col, n) => ({ hoja: 'Listas', rango: `$${col}$5:$${col}$${4 + Math.max(1, n)}` });
      const personas = { nombre: 'Personas', titulo: 'Plantilla de personas', vacias: 12,
        subtitulo: 'Una fila por persona. Las filas en gris ya están en la app: déjalas como están. Agrega las personas nuevas en las filas de abajo (Nombre, Correo y Rol son obligatorios; el resto se deja vacío si la persona hace lo que dice su rol) y sube este mismo archivo. Las filas amarillas son de ejemplo y se ignoran. Administradores, Gerentes y Jefes no van aquí: se crean desde la consola de Firebase.',
        columnas: [{ t: 'Nombre', ancho: 30 }, { t: 'Correo', ancho: 36 }, { t: 'Rol', ancho: 22, lista: rango('A', roles.length) }, { t: 'Equipos', ancho: 20, lista: rango('B', cols[1].length) },
          { t: 'Inventario', ancho: 22, lista: rango('C', cols[2].length) }, { t: 'Vehículos', ancho: 20, lista: rango('D', cols[3].length) }, { t: 'Reuniones', ancho: 20, lista: rango('E', cols[4].length) },
          { t: 'Permisos extra', ancho: 22, lista: rango('F', cols[5].length) }, { t: 'Estado', ancho: 24 }],
        filas };
      const ayuda = { nombre: 'Ayuda', titulo: 'Cómo llenar la plantilla', subtitulo: 'Roles, niveles y permisos extra que sirven. Si dejas un nivel vacío, la persona hace lo que dice su rol.',
        columnas: [{ t: 'Qué', ancho: 28 }, { t: 'Opciones o explicación', ancho: 90 }],
        filas: [['Rol', roles.map(r => r.rolTxt).join(', ')], ['Equipos', nivelesDe('equipos').join(', ')], ['Inventario', nivelesDe('inventario').join(', ')], ['Vehículos', nivelesDe('vehiculos').join(', ')],
          ['Reuniones', nivelesDe('reuniones').join(', ')], ['Permisos extra', D.EXTRAS.filter(e => !e.roles.includes('gerente')).map(e => `${e.id}: ${e.txt} (solo para ${e.roles.join(', ')})`).join(' · ')],
          ['Sede (opcional)', 'Si agregas una columna «Sede», escribe Bogotá, Riohacha o Guamal. Si falta, queda en Bogotá.'],
          ['Estado', 'Lo llena la app (Ya registrada, Invitada, Ejemplo). En las filas nuevas déjalo vacío.'], ['Correo', `El mismo con el que la persona va a entrar (${UI.googleActivo() ? 'con Google o ' : ''}con su clave).`],
          ['Cargos del organigrama', 'En la columna Rol también puedes escribir el cargo (por ejemplo «Contador» o «Recepcionista»): la app lo traduce al rol.']] };
      const hojaRoles = { nombre: 'Roles', titulo: 'Roles de la app', subtitulo: 'Para qué sirve cada uno.', columnas: [{ t: 'Rol', ancho: 24 }, { t: 'Quién es', ancho: 44 }, { t: 'Inventario', ancho: 40 }],
        filas: roles.map(r => [r.rolTxt, r.cargo, D.PERMISO_TXT[r.permisos.inventario] || '']) };
      await window.Excel.descargar({ archivo: 'Plantilla personas', hojas: [personas, ayuda, hojaRoles, listas] });
    } catch (e) { A().toast('No se pudo preparar la plantilla. Revisa la conexión y vuelve a intentar.'); }
    finally { b.disabled = false; }
  }

  /* ---------- pantalla ---------- */
  function abrir() {
    if (!puedeManejar()) return;
    pintar(true);
    A().abrirHoja('shGente');
  }
  const resumenPermisos = (p, rol) => {
    const D = window.DEMO, r = D.rolDe(rol), partes = Object.entries(p || {}).map(([m, v]) => `${m}: ${v === 'no' ? 'sin acceso' : (D.PERMISO_TXT[v] || v).toLowerCase()}`);
    return partes.length ? partes.join(' · ') : `Como ${r ? r.rolTxt : rol}`;
  };
  function htmlPrevia() {
    const todas = previa, f = todas.filter(x => !x.omitida), buenas = f.filter(x => !x.errores.length), A_ = A(), D = window.DEMO;
    const ya = todas.filter(x => x.omitida === 'registrada' || x.omitida === 'invitada').length, ejemplo = todas.filter(x => x.omitida === 'ejemplo').length;
    const omit = [ya ? `${ya} ya ${ya === 1 ? 'estaba' : 'estaban'} en la app (no se tocan)` : '', ejemplo ? `${ejemplo} ${ejemplo === 1 ? 'fila de ejemplo' : 'filas de ejemplo'} (se ignoran)` : ''].filter(Boolean).join(' · ');
    let h = `<div class="card"><b>Esto entendí del Excel (${todas.length} ${todas.length === 1 ? 'fila' : 'filas'})</b><span class="meta">${buenas.length} lista${buenas.length === 1 ? '' : 's'} para guardar${f.length - buenas.length ? ` · ${f.length - buenas.length} con problema (no se guardan)` : ''}${omit ? ' · ' + omit : ''}. Revisa y toca «Guardar».</span></div>`;
    h += `<div class="list">${f.map(x => `<div class="card persona-reg${x.errores.length ? ' pausada' : ''}">
      <span class="card-head"><span class="card-title">${esH(x.nombre || '(sin nombre)')}</span>${A_.pill(x.errores.length ? 'Con problema' : 'Lista', x.errores.length ? 's-peligro' : 's-disco', x.errores.length ? 'aviso' : 'check')}</span>
      <span class="meta">Fila ${x.fila} · ${esH(x.correo || 'sin correo')} · ${esH(x.rol ? D.rolDe(x.rol).rolTxt : 'sin rol')}${x.sede ? ' · ' + esH(x.sede) : ''}</span>
      ${x.errores.length ? x.errores.map(e => `<span class="meta err-txt">${esH(e)}</span>`).join('') : `<span class="meta">${esH(resumenPermisos(x.permisos, x.rol))}${x.extras.length ? ' · extra: ' + esH(x.extras.join(', ')) : ''}</span>`}
      ${x.avisos.map(e => `<span class="meta">${esH(e)}</span>`).join('')}
    </div>`).join('')}</div>`;
    h += `<div class="row acciones-inv"><button class="btn primary" type="button" data-g="guardarinv"${buenas.length ? '' : ' disabled'}>${window.ico('check')}Guardar ${buenas.length} ${buenas.length === 1 ? 'invitación' : 'invitaciones'}</button><button class="btn ghost" type="button" data-g="descartar">Descartar</button></div>`;
    return h;
  }
  function htmlInvitaciones() {
    const D = window.DEMO, lista = datos().invitaciones.slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
    let h = `<div class="card"><span class="meta">Las claves no se pueden ver: Firebase las guarda cifradas.</span></div>
      <div class="section-label">Crear cuenta</div>
      <p class="meta">Crea la cuenta de una persona con clave temporal. Le llega un correo de invitación y, al entrar, la app la obliga a poner su propia clave.</p>
      <div class="row acciones-inv"><button class="btn primary" type="button" data-g="crearcuenta">${window.ico('mas')}Crear cuenta</button></div>
      ${muestra() ? '<div class="card" id="genteSoloReal"><span class="meta"><b>Solo en la app real:</b> invitar con Excel, plantillas de rol, códigos por rol, historial de cambios y apagar las personas de prueba.</span></div>' : `<div class="section-label">Agregar personas con un Excel</div>
      <p class="meta">Descarga la plantilla, llénala con nombre, correo y rol, y súbela. Cada persona entra con ese correo (${UI.googleActivo() ? 'con Google o ' : ''}creando su clave) y la app le pone el rol y los permisos que dijiste.</p>
      <div class="row acciones-inv"><button class="btn" type="button" data-g="plantilla">${window.ico('excel')}Descargar plantilla</button>
      <label class="btn foto-btn"><span data-ico="importar"></span>Subir Excel<input id="genteArchivo" class="archivo-oculto" type="file" accept=".xlsx,.xls,.csv"></label></div>
      <div class="err" id="genteErr" role="alert" hidden></div>`}`;
    if (previa && !muestra()) h += htmlPrevia();
    if (lista.length) {
      h += `<div class="section-label">Invitaciones esperando que la persona entre (${lista.length})</div><div class="list">${lista.map(i => {
        const r = D.rolDe(i.rol);
        return `<div class="card persona-reg"><span class="card-head"><span class="card-title">${esH(i.nombre)}</span>${A().pill(r ? r.rolTxt : esH(i.rol), 's-pend')}</span>
          <span class="meta">${esH(i.id)} · Sede ${esH(D.sedeDe(i))}${i.claveTemporal === true ? ' · Con clave temporal' : ''} · ${esH(resumenPermisos(i.permisos, i.rol))}</span>
          <div class="row">${i.claveTemporal === true ? `<button class="btn small" type="button" data-g="claveinv" data-id="${esH(i.id)}">${window.ico('correo')}Mandar correo para nueva clave</button>` : ''}<button class="btn small ghost" type="button" data-g="borrarinv" data-id="${esH(i.id)}">Borrar invitación</button></div></div>`;
      }).join('')}</div>`;
    }
    return h;
  }
  // El nivel que la persona tiene en un módulo: lo que le puso la Jefe o, si no, el de su rol.
  function htmlPermisos(u, maneja) {
    const D = window.DEMO, r = D.rolDe(u.rol), ov = D.permisosValidos(u.permisos);
    if (!r) return '';
    if (!maneja) return `<span class="meta">${esH(resumenPermisos(ov, u.rol))}</span>`;
    const mods = [['equipos', 'Equipos'], ['inventario', 'Inventario'], ['vehiculos', 'Vehículos'], ['reuniones', 'Reuniones']];
    return `<fieldset class="extras"><legend class="meta">Qué puede hacer en cada módulo</legend><div class="perm-grid">${mods.map(([m, n]) => {
      const base = D.PERMISO_TXT[r.permisos[m]] || r.permisos[m];
      const ops = [['', `Como su rol (${base})`], ['no', 'Sin acceso']].concat(D.NIVELES[m]);
      return `<div class="field"><label for="pm-${esH(u.id)}-${m}">${n}</label><select id="pm-${esH(u.id)}-${m}" data-g="permiso" data-id="${esH(u.id)}" data-m="${m}">${ops.map(([v, t]) => `<option value="${esH(v)}"${(ov[m] || '') === v ? ' selected' : ''}>${esH(t)}</option>`).join('')}</select></div>`;
    }).join('')}</div></fieldset>`;
  }
  function htmlExtras(u, maneja) {
    const D = window.DEMO, del = D.EXTRAS.filter(e => e.roles.includes(u.rol)), tiene = D.extrasDe(u.rol, u.extras);
    if (!del.length) return '';
    if (!maneja) return tiene.length ? `<span class="meta">Permisos extra: ${esH(del.filter(e => tiene.includes(e.id)).map(e => e.txt).join(', '))}</span>` : '';
    return `<fieldset class="extras"><legend class="meta">Permisos extra</legend>${del.map(e => `<label class="marca-fila"><input type="checkbox" data-g="extra" data-id="${esH(u.id)}" data-x="${esH(e.id)}"${tiene.includes(e.id) ? ' checked' : ''}><span><b>${esH(e.txt)}</b><span class="meta">${esH(e.detalle)}</span></span></label>`).join('')}</fieldset>`;
  }
  /** La persona como la ve la app (rol, niveles y funciones) para saber qué tiene de verdad cada función. */
  const comoPersona = (u, funciones) => window.DEMO.armar(u.rol, u.nombre, u.correo, '', { real: true, permisos: u.permisos, funciones: funciones || u.funciones });
  /** Funciones sueltas de una persona: «Como su rol», «Sí» o «No» para cada una, con lo que cambia dicho en simple. */
  function htmlFunciones(u, maneja) {
    const D = window.DEMO, ov = D.funcionesValidas(u.funciones), per = comoPersona(u, {});
    const efectiva = f => D.funcionDe(comoPersona(u), f.id);
    if (!maneja) return D.FUNCIONES.some(f => f.id in ov) ? `<span class="meta">Funciones: ${esH(D.FUNCIONES.filter(f => f.id in ov).map(f => `${f.txt.toLowerCase()}: ${ov[f.id] ? 'sí' : 'no'}`).join(' · '))}</span>` : '';
    // Solo se ofrecen las funciones de los módulos a los que la persona tiene acceso (y las generales, como el informe semanal), agrupadas por módulo.
    const MOD_N = { general: 'Reunión del miércoles', inventario: 'Inventario', vehiculos: 'Vehículos', equipos: 'Equipos', reuniones: 'Reuniones' };
    const lista = D.FUNCIONES.filter(f => f.modulo === 'general' || (per.permisos[f.modulo] && per.permisos[f.modulo] !== 'no'));
    if (!lista.length) return '';
    const fila = f => {
      const v = f.id in ov ? (ov[f.id] ? 'si' : 'no') : '', base = D.funcionDe(per, f.id), nm = `fn-${esH(u.id)}-${f.id}`;
      const op = (val, t) => `<label><input type="radio" name="${nm}" value="${val}" data-g="funcion" data-id="${esH(u.id)}" data-f="${f.id}"${v === val ? ' checked' : ''}><span>${t}</span></label>`;
      return `<div class="fn-fila"><span class="fn-t" id="${nm}-t"><b>${esH(f.txt)}</b></span><div class="seg" role="radiogroup" aria-labelledby="${nm}-t">${op('', `Como su rol (${base ? 'sí' : 'no'})`)}${op('si', 'Sí')}${op('no', 'No')}</div>
        <span class="meta">${esH(efectiva(f) ? f.si : f.no)}</span></div>`;
    };
    const grupos = Object.keys(MOD_N).filter(m => lista.some(f => f.modulo === m)).map(m => `<span class="meta fn-modulo">${esH(MOD_N[m])}</span>${lista.filter(f => f.modulo === m).map(fila).join('')}`).join('');
    return `<fieldset class="extras" data-fn-u="${esH(u.id)}"><legend class="meta">Funciones (cosas sueltas que puede hacer, aparte de su rol)</legend>${grupos}${muestra() ? '' : `<div class="row"><button class="btn small ghost" type="button" data-g="histpersona" data-id="${esH(u.id)}">Historial de esta persona</button></div>`}</fieldset>`;
  }
  /** Resumen de una línea de lo que tiene la persona: «Bodega · Inventario: Encargada de bodega · Vehículos: sin acceso · Reuniones: informa». */
  function lineaResumen(u) {
    const D = window.DEMO, per = comoPersona(u, {}), r = D.rolDe(u.rol);
    const t = m => (per.permisos[m] === 'no' ? 'sin acceso' : (D.PERMISO_TXT[per.permisos[m]] || per.permisos[m]).toLowerCase());
    return `${r ? r.rolTxt : u.rol} · Equipos: ${t('equipos')} · Inventario: ${t('inventario')} · Vehículos: ${t('vehiculos')} · Reuniones: ${t('reuniones')}`;
  }
  /** Avisos de «mezcla»: cuando los niveles que tendría la persona juntan quien aprueba con quien hace (hay que confirmar antes de guardar). */
  function mezclaDe(permisos, funciones) {
    const out = [];
    if (permisos.vehiculos === 'autoriza' && ['bodega', 'compra', 'coordina'].includes(permisos.inventario)) out.push('podrá aprobar pedidos de carro además de manejar ' + (permisos.inventario === 'bodega' ? 'la bodega' : permisos.inventario === 'compra' ? 'las compras' : 'la autorización de compras'));
    if (permisos.vehiculos === 'autoriza' && funciones.registraSalidas) out.push('podrá aprobar pedidos de carro y también sacar los carros (registrar sus salidas y llegadas)');
    return out;
  }
  function htmlGente() {
    const D = window.DEMO;
    const gente = datos().usuarios.slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
    let h = `<div class="section-label">Personas registradas (${gente.length})</div>`;
    h += gente.length ? `<div class="list">${gente.map(u => {
      if (u.retirado) return `<div class="card persona-reg pausada"><b>${esH(u.nombre)}</b><span class="meta">Retiro definitivo</span><button class="btn small" data-g="histpersona" data-id="${esH(u.id)}">Historial</button></div>`;
      const r = D.rolDe(u.rol), maneja = !esDireccion(u.rol) && u.id !== window.nube.uid();
      const opciones = D.ROLES.filter(x => !esDireccion(x.rol)).map(x => `<option value="${esH(x.rol)}"${x.rol === u.rol ? ' selected' : ''}>${esH(x.rolTxt)}</option>`).join('');
      const opSedes = D.SEDES.map(s => `<option value="${esH(s)}"${D.sedeDe(u) === s ? ' selected' : ''}>${esH(s)}</option>`).join('');
      const estTxt = u.activo === true ? 'Activa' : 'Pausada';
      const ultTxt = u.ultimoIngreso ? `Último ingreso: ${A().fechaHora(u.ultimoIngreso)} (${A().hace(u.ultimoIngreso)})` : 'Sin ingreso registrado';
      return `<div class="card persona-reg${u.activo === true ? '' : ' pausada'}">
        <span class="card-head"><span class="card-title">${esH(u.nombre)}</span>${A().pill(u.activo === true ? (r ? r.rolTxt : u.rol) : 'Acceso pausado', u.activo === true ? 's-disco' : 's-peligro')}</span>
        <span class="meta">${esH(u.correo)} · Sede ${esH(D.sedeDe(u))} · Estado: ${estTxt}${u.en ? ' · se registró ' + esH(A().hace(u.en)) : ''}</span>
        <span class="meta">${esH(ultTxt)}</span>
        ${u.debeCambiarClave === true ? `<span class="meta">${A().pill('Falta cambiar la clave temporal', 's-pend', 'aviso')}</span>` : ''}
        <span class="meta resumen-persona"><b>${esH(lineaResumen(u))}</b></span>
        ${maneja ? `<div class="row"><button class="btn small" type="button" data-g="clave" data-id="${esH(u.id)}">${window.ico('correo')}Mandar correo para nueva clave</button>
          <button class="btn small ${u.activo === true ? 'ghost' : 'primary'}" type="button" data-g="${u.activo === true ? 'pausar' : 'devolver'}" data-id="${esH(u.id)}">${u.activo === true ? 'Pausar' : 'Reactivar'}</button>
          ${muestra() ? '' : `<button class="btn small ghost" type="button" data-g="retirar" data-id="${esH(u.id)}">Retirar</button>`}</div>
          <fieldset class="extras"><legend class="meta">Cambiar rol y permisos</legend><div class="row"><label class="sr" for="gr-${esH(u.id)}">Rol de ${esH(u.nombre)}</label><select id="gr-${esH(u.id)}" data-g="rol" data-id="${esH(u.id)}">${opciones}</select>
          <label class="sr" for="gs-${esH(u.id)}">Sede de ${esH(u.nombre)}</label><select id="gs-${esH(u.id)}" data-g="sede" data-id="${esH(u.id)}">${opSedes}</select></div></fieldset>`
          : `<span class="meta">${u.id === window.nube.uid() ? 'Eres tú.' : 'Administrador, Gerente o Jefe: solo se cambia desde la consola de Firebase.'}</span>`}
        ${htmlPermisos(u, maneja)}${htmlExtras(u, maneja)}${htmlFunciones(u, maneja)}
      </div>`;
    }).join('')}</div>` : UI.vacio('persona', 'Todavía nadie se registró', 'Usa «Crear cuenta» o sube el Excel arriba. Cada persona entra con su correo y queda con el rol que le diste.');
    return h;
  }
  function htmlCodigos() {
    const D = window.DEMO, codigos = datos().codigos.filter(c => c.activo === true);
    return `<details class="ct-codigo" id="genteCodigos"><summary>Códigos por rol (para quien no está en el Excel)</summary>${D.AREAS.map(area => {
      const roles = D.ROLES.filter(r => r.area === area && !esDireccion(r.rol));
      if (!roles.length) return '';
      return `<div class="gente-area"><b class="meta">${esH(area)}</b>${roles.map(r => {
        const c = codigos.filter(x => x.rol === r.rol).sort((a, b) => String(b.en).localeCompare(String(a.en)))[0];
        const botones = c ? `<button class="btn small" type="button" data-g="copiar" data-id="${esH(c.id)}">Copiar</button><button class="btn small ghost" type="button" data-g="cambiar" data-rol="${esH(r.rol)}">Cambiar</button>`
          : `<button class="btn small primary" type="button" data-g="crear" data-rol="${esH(r.rol)}">${window.ico('mas')}Crear código</button>`;
        return `<div class="codigo-fila"><span class="cf-t"><b>${esH(r.rolTxt)}</b>${c ? `<code>${esH(c.id)}</code>` : '<span class="meta">Sin código</span>'}</span><span class="row">${botones}</span></div>`;
      }).join('')}</div>`;
    }).join('')}</details>`;
  }
  function htmlSeguridad() {
    const d = datos().ajustesApp.find(x => x.id === 'seguridad'), activas = !(d && d.personasPrueba === false);
    return `<div class="section-label">Seguridad</div><div class="card"><b>Personas de prueba: ${activas ? 'encendidas' : 'apagadas'}</b>
      <span class="meta">${activas ? 'Tienen una clave pública, así que cualquiera podría entrar con ellas. Apágalas cuando la app se use con datos de la empresa. Los datos de prueba dejan de cargarse solos.' : 'Nadie puede entrar ni leer datos con las cuentas de prueba. Además pon «window.PERSONAS_PRUEBA = false» en config.js para quitarlas de la pantalla de entrada.'}</span>
      <div class="row"><button class="btn small ${activas ? 'primary' : 'ghost'}" type="button" data-g="pruebas" data-on="${activas ? '0' : '1'}">${activas ? 'Apagar las personas de prueba' : 'Volver a encenderlas'}</button></div></div>`;
  }
  /* ---------- plantillas de rol y auditoría ---------- */
  const TANDA = 200;   // personas por lote (cada una escribe su perfil y su línea de auditoría: 400 de las 500 escrituras que admite un lote)
  const plantillas = () => (datos().plantillasRol || []).slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  const usanPlantilla = id => datos().usuarios.filter(u => !u.retirado && u.plantillaId === id);
  const instantanea = u => ({ rol: u.rol, sede: window.DEMO.sedeDe(u), permisos: window.DEMO.permisosValidos(u.permisos), extras: window.DEMO.extrasDe(u.rol, u.extras), funciones: window.DEMO.funcionesValidas(u.funciones), activo: u.activo === true });
  /** Línea de auditoría: quién (la Jefe) le cambió qué a quién. Se escribe en el mismo lote que el cambio. Solo se crea: nadie la edita ni la borra. */
  const auditar = (u, despues, plantillaId, accion) => ['set', 'auditoriaPermisos', window.nube.idNuevo('au'), { quien: window.nube.uid(), quienCorreo: String(yo().correo || '').slice(0, 120),
    aQuien: u.id, antes: instantanea(u), despues, plantillaId: plantillaId || '', accion, en: new Date().toISOString() }];
  /** Cambio a mano en el perfil de una persona (rol, sede, permisos, extras o acceso): lleva su línea de auditoría y, si la persona venía de una
      plantilla, se le quita la marca (ya no es igual a la plantilla). Pausar o cambiar de sede no quitan la marca de plantilla. */
  function cambiarPerfil(u, cambios) {
    const dejaPlantilla = Object.keys(cambios).every(k => k === 'activo' || k === 'sede');
    const perfil = Object.assign({}, cambios, u.plantillaId && !dejaPlantilla ? { plantillaId: '' } : {});
    if (muestra()) { Object.assign(u, perfil); return Promise.resolve(); }
    return window.nube.lote([['update', 'usuarios', u.id, perfil], auditar(u, Object.assign(instantanea(u), cambios), u.plantillaId, 'cambio-manual')]);
  }
  const normB = t => norm(t).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  function htmlPlantillas() {
    const D = window.DEMO, lista = plantillas();
    let h = `<div class="section-label">Plantillas de rol</div>
      <p class="meta">Una plantilla es un paquete: un rol, lo que puede hacer en cada módulo y los permisos extra. La creas una vez y la aplicas a varias personas. Cada cambio de permisos queda anotado en el historial.</p>
      <div class="row acciones-inv"><button class="btn primary" type="button" data-g="plnueva">${window.ico('mas')}Nueva plantilla</button><button class="btn ghost" type="button" data-g="historial">Ver historial de cambios</button></div>`;
    if (!lista.length) return h + `<p class="meta">Todavía no hay plantillas.</p>`;
    return h + `<div class="list">${lista.map(p => {
      const r = D.rolDe(p.rolBase), n = usanPlantilla(p.id).length, ex = D.EXTRAS.filter(e => D.extrasDe(p.rolBase, p.extras).includes(e.id)).map(e => e.txt).join(', ');
      return `<div class="card persona-reg"><span class="card-head"><span class="card-title">${esH(p.nombre)}</span>${A().pill(r ? esH(r.rolTxt) : esH(p.rolBase), 's-pend')}</span>
        <span class="meta">${esH(resumenPermisos(D.permisosValidos(p.permisos), p.rolBase))}${ex ? ' · extra: ' + esH(ex) : ''}${Object.keys(D.funcionesValidas(p.funciones)).length ? ' · funciones: ' + esH(D.FUNCIONES.filter(x => x.id in D.funcionesValidas(p.funciones)).map(x => `${x.txt.toLowerCase()} (${p.funciones[x.id] ? 'sí' : 'no'})`).join(', ')) : ''}</span>
        ${p.descripcion ? `<span class="meta">${esH(p.descripcion)}</span>` : ''}
        <span class="meta">${n} ${n === 1 ? 'persona la usa' : 'personas la usan'}</span>
        <div class="row"><button class="btn small primary" type="button" data-g="plaplicar" data-id="${esH(p.id)}">Aplicar a personas</button><button class="btn small" type="button" data-g="pleditar" data-id="${esH(p.id)}">Editar</button><button class="btn small ghost" type="button" data-g="plborrar" data-id="${esH(p.id)}">Borrar</button></div></div>`;
    }).join('')}</div>`;
  }
  // Hoja de acciones: formulario de plantilla, lista de personas para aplicarla o historial.
  let acc = null;
  function abrirAcc(o) {
    acc = o;
    $('shGenteAccT').textContent = o.titulo; $('shGenteAccSub').textContent = o.sub || '';
    $('genteAccCampos').innerHTML = o.campos; window.llenarIconos($('genteAccCampos'));
    const ok = $('genteAccOk'); ok.hidden = !o.primario; ok.disabled = !!o.deshabilitado; ok.innerHTML = o.primario ? (o.icono ? window.ico(o.icono) : '') + esH(o.primario) : '';
    $('genteAccCerrar').textContent = o.cerrar || 'Cancelar';
    $('genteAccErr').hidden = true; $('genteAccErr').textContent = '';
    A().abrirHoja('shGenteAcc');
  }
  const errAcc = t => { const e = $('genteAccErr'); e.textContent = t; e.hidden = false; };
  const cerrandoClave = () => { acc = null; $('genteAccCampos').innerHTML = ''; };
  const cerrarAcc = () => { cerrandoClave(); $('shGenteAcc').hidden = true; };
  function htmlNivelesPlantilla(rol, ov) {
    const D = window.DEMO, r = D.rolDe(rol);
    return `<fieldset class="extras"><legend class="meta">Qué puede hacer en cada módulo</legend><div class="perm-grid">${MODULOS.map(([m, n]) => {
      const base = D.PERMISO_TXT[r.permisos[m]] || r.permisos[m], ops = [['', `Como el rol (${base})`], ['no', 'Sin acceso']].concat(D.NIVELES[m]);
      return `<div class="field"><label for="plm-${m}">${n}</label><select id="plm-${m}">${ops.map(([v, t]) => `<option value="${esH(v)}"${(ov[m] || '') === v ? ' selected' : ''}>${esH(t)}</option>`).join('')}</select></div>`;
    }).join('')}</div></fieldset>`;
  }
  function htmlExtrasPlantilla(rol, marcados) {
    const D = window.DEMO, del = D.EXTRAS.filter(e => e.roles.includes(rol));
    if (!del.length) return '';
    return `<fieldset class="extras"><legend class="meta">Permisos extra</legend>${del.map(e => `<label class="marca-fila"><input type="checkbox" data-pl="extra" data-x="${esH(e.id)}"${marcados.includes(e.id) ? ' checked' : ''}><span><b>${esH(e.txt)}</b><span class="meta">${esH(e.detalle)}</span></span></label>`).join('')}</fieldset>`;
  }
  /** Las funciones de una plantilla: «Como el rol», «Sí» o «No» para cada una. */
  function htmlFuncionesPlantilla(f) {
    const D = window.DEMO, ov = D.funcionesValidas(f);
    return `<fieldset class="extras"><legend class="meta">Funciones sueltas</legend><div class="perm-grid">${D.FUNCIONES.map(x => `<div class="field"><label for="plf-${x.id}">${esH(x.txt)}</label><select id="plf-${x.id}"><option value=""${x.id in ov ? '' : ' selected'}>Como el rol</option><option value="si"${ov[x.id] === true ? ' selected' : ''}>Sí</option><option value="no"${ov[x.id] === false ? ' selected' : ''}>No</option></select></div>`).join('')}</div></fieldset>`;
  }
  const leerFuncionesPlantilla = () => { const o = {}; window.DEMO.FUNCIONES.forEach(x => { const s = $('plf-' + x.id); if (s && s.value) o[x.id] = s.value === 'si'; }); return o; };
  const leerNivelesPlantilla = () => { const o = {}; MODULOS.forEach(([m]) => { const s = $('plm-' + m); if (s && s.value) o[m] = s.value; }); return window.DEMO.permisosValidos(o); };
  const leerExtrasPlantilla = rol => window.DEMO.extrasDe(rol, Array.from($('genteAccCampos').querySelectorAll('input[data-pl="extra"]:checked')).map(x => x.dataset.x));
  function abrirPlantilla(p) {
    const D = window.DEMO, roles = D.ROLES.filter(r => !esDireccion(r.rol)), rol = p ? p.rolBase : 'colaborador';
    abrirAcc({ tipo: 'plantilla', id: p ? p.id : null, titulo: p ? 'Editar plantilla' : 'Nueva plantilla', primario: 'Guardar plantilla', icono: 'check',
      sub: 'Escoge un rol base y, si hace falta, sube o baja lo que puede hacer en cada módulo. Nunca puede ser de Administrador, Gerente ni Jefe. Si editas una plantilla, las personas que ya la usan no cambian hasta que toques «Aplicar a personas».',
      campos: `<div class="field"><label for="plNombre">Nombre de la plantilla</label><input id="plNombre" type="text" maxlength="60" autocomplete="off" value="${esH(p ? p.nombre : '')}" placeholder="Ej: Almacenista de bodega"></div>
        <div class="field"><label for="plRol">Rol base</label><select id="plRol">${roles.map(x => `<option value="${esH(x.rol)}"${x.rol === rol ? ' selected' : ''}>${esH(x.rolTxt)}</option>`).join('')}</select></div>
        <div id="plNiveles">${htmlNivelesPlantilla(rol, D.permisosValidos(p ? p.permisos : {}))}</div><div id="plExtras">${htmlExtrasPlantilla(rol, D.extrasDe(rol, p ? p.extras : []))}</div>${htmlFuncionesPlantilla(p ? p.funciones : {})}
        <div class="field"><label for="plDesc">Para qué sirve (opcional)</label><input id="plDesc" type="text" maxlength="160" autocomplete="off" value="${esH(p ? p.descripcion : '')}" placeholder="Ej: Bodega de Guamal con vehículos en solo ver"></div>` });
  }
  async function guardarPlantilla() {
    const D = window.DEMO, nombre = $('plNombre').value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim(), rolBase = $('plRol').value;
    if (nombre.length < 3) return errAcc('Escribe el nombre de la plantilla (mínimo 3 letras).');
    if (/^[=+\-@]/.test(nombre)) return errAcc('El nombre no puede empezar con = + - ni @.');
    if (!D.rolDe(rolBase) || esDireccion(rolBase)) return errAcc('Escoge un rol base de trabajo.');
    if (plantillas().some(x => x.id !== acc.id && normB(x.nombre) === normB(nombre))) return errAcc('Ya hay otra plantilla con ese nombre.');
    const previa_ = acc.id ? plantillas().find(x => x.id === acc.id) : null;
    const datos = { nombre, rolBase, permisos: leerNivelesPlantilla(), extras: leerExtrasPlantilla(rolBase), funciones: D.funcionesValidas(leerFuncionesPlantilla()), descripcion: $('plDesc').value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160),
      activa: true, por: String(yo().nombre || '').slice(0, 60), uid: window.nube.uid(), en: new Date().toISOString(), version: previa_ ? (Number(previa_.version) || 1) + 1 : 1 };
    const id = acc.id || window.nube.idNuevo('pl');
    try { await window.nube.guardar('plantillasRol', id, datos); cerrarAcc(); A().toast(`Listo: plantilla «${nombre}» guardada.`); }
    catch (e) { errAcc(window.nube.explicar(e)); }
  }
  /** Lista de personas (cuentas propias que la Jefe puede cambiar) para aplicarles una plantilla. Ya vienen marcadas las que la usan. */
  function abrirAplicar(p) {
    const D = window.DEMO, gente = datos().usuarios.filter(manejable).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
    if (!gente.length) return A().toast('Todavía no hay personas registradas para aplicarles la plantilla.');
    const r = D.rolDe(p.rolBase);
    abrirAcc({ tipo: 'aplicar', id: p.id, titulo: `Aplicar «${p.nombre}»`, primario: 'Aplicar', icono: 'check', cerrar: 'Cancelar',
      sub: `A cada persona que marques se le pone el rol ${r ? r.rolTxt : p.rolBase}, lo que puede hacer en cada módulo y los permisos extra de la plantilla. Lo que tenía antes se reemplaza y queda anotado en el historial.`,
      campos: `<div class="field"><label for="plFiltro">Buscar por nombre o correo</label><input id="plFiltro" type="search" autocomplete="off" placeholder="Escribe para filtrar"></div>
        <label class="marca-fila"><input type="checkbox" data-pl="todas"><span><b>Marcar todas las que se ven</b></span></label>
        <div class="extras" id="plPersonas">${gente.map(u => { const ur = D.rolDe(u.rol); return `<label class="marca-fila" data-t="${esH(normB(u.nombre + ' ' + u.correo))}"><input type="checkbox" data-pl="u" data-id="${esH(u.id)}"${u.plantillaId === p.id ? ' checked' : ''}><span><b>${esH(u.nombre)}</b><span class="meta">${esH(u.correo)} · ahora: ${esH(ur ? ur.rolTxt : u.rol)}${u.activo === true ? '' : ' · acceso pausado'}${u.plantillaId ? ' · plantilla: ' + esH((plantillas().find(x => x.id === u.plantillaId) || { nombre: 'otra' }).nombre) : ''}</span></span></label>`; }).join('')}</div>` });
    contarAplicar();
  }
  const marcadas = () => Array.from($('genteAccCampos').querySelectorAll('input[data-pl="u"]:checked')).map(x => x.dataset.id);
  function contarAplicar() {
    const n = marcadas().length, ok = $('genteAccOk');
    ok.disabled = !n; ok.innerHTML = window.ico('check') + (n ? `Aplicar a ${n} ${n === 1 ? 'persona' : 'personas'}` : 'Aplicar');
  }
  async function aplicarPlantilla() {
    const p = plantillas().find(x => x.id === acc.id), D = window.DEMO;
    if (!p) return errAcc('Esa plantilla ya no existe.');
    const ids = marcadas(), gente = ids.map(usuario).filter(manejable);
    if (!gente.length) return errAcc('Marca al menos una persona.');
    const ok = await A().confirmar(`¿Aplicar «${p.nombre}» a ${gente.length} ${gente.length === 1 ? 'persona' : 'personas'}?`, 'Cambia su rol, lo que pueden hacer en cada módulo y sus permisos extra. Lo anterior se reemplaza y queda anotado en el historial.', 'Aplicar');
    if (!ok) return;
    const permisos = D.permisosValidos(p.permisos), extras = D.extrasDe(p.rolBase, p.extras), funciones = D.funcionesValidas(p.funciones);
    let hechas = 0;
    $('genteAccOk').disabled = true;
    try {
      for (let i = 0; i < gente.length; i += TANDA) {
        const tanda = gente.slice(i, i + TANDA), ops = [];
        tanda.forEach(u => { ops.push(['update', 'usuarios', u.id, { rol: p.rolBase, permisos, extras, funciones, plantillaId: p.id }]);
          ops.push(auditar(u, { rol: p.rolBase, permisos, extras, funciones, activo: u.activo === true }, p.id, 'aplicar-plantilla')); });
        await window.nube.lote(ops); hechas += tanda.length;
      }
      cerrarAcc(); A().toast(`Listo: «${p.nombre}» aplicada a ${hechas} ${hechas === 1 ? 'persona' : 'personas'}.`);
    } catch (e) {
      errAcc(`${hechas ? `Se aplicó a ${hechas} de ${gente.length} personas. ` : ''}No se pudo seguir: ${window.nube.explicar(e)} Revisa la lista y vuelve a aplicar a las que faltan.`);
      $('genteAccOk').disabled = false;
    }
  }
  /* ---------- crear cuenta con clave temporal ---------- */
  function abrirCrearCuenta() {
    const D = window.DEMO, roles = D.ROLES.filter(r => !esDireccion(r.rol)), pls = plantillas(), rol = 'colaborador';
    const selPl = pls.length ? `<div class="field"><label for="ccPlantilla">Plantilla de rol (opcional)</label><select id="ccPlantilla"><option value="">Sin plantilla (escoger abajo)</option>${pls.map(p => `<option value="${esH(p.id)}">${esH(p.nombre)}</option>`).join('')}</select></div>` : '';
    abrirAcc({ tipo: 'crearcuenta', titulo: 'Crear cuenta', primario: 'Crear cuenta', icono: 'mas',
      sub: 'Crea la cuenta con una clave temporal de un solo uso y le manda el correo de invitación. Administradores, Gerentes y Jefes se crean solo desde la consola de Firebase.',
      campos: `<div class="field"><label for="ccCorreo">Correo electrónico</label><input id="ccCorreo" type="email" maxlength="80" autocomplete="off" placeholder="nombre@empresa.com"></div>
        <div class="field"><label for="ccNombre">Nombre completo</label><input id="ccNombre" type="text" maxlength="60" autocomplete="off" placeholder="Ej: Ana María Pérez"></div>
        <div class="field"><label for="ccSede">Sede</label><select id="ccSede">${D.SEDES.map(s => `<option value="${esH(s)}">${esH(s)}</option>`).join('')}</select></div>
        ${selPl}
        <div class="field"><label for="ccRol">Rol</label><select id="ccRol">${roles.map(x => `<option value="${esH(x.rol)}"${x.rol === rol ? ' selected' : ''}>${esH(x.rolTxt)}</option>`).join('')}</select></div>
        <div id="plNiveles">${htmlNivelesPlantilla(rol, {})}</div><div id="plExtras">${htmlExtrasPlantilla(rol, [])}</div>` });
  }
  function abrirClaveTemporal(nombre, correo, clave, aviso) {
    abrirAcc({ tipo: 'clave', clave, titulo: 'Cuenta creada', cerrar: 'Cerrar',
      sub: aviso || (muestra() ? `Modo muestra: no se creó nada de verdad ni se mandó correo a ${correo}. En la app real, al entrar con esta clave temporal la persona tendría que poner su propia clave.` : `Le mandamos el correo de invitación a ${correo}. Cuando entre con esta clave temporal, la app la obligará a poner su propia clave.`),
      campos: `<div class="card persona-reg"><span class="card-head"><span class="card-title">${esH(nombre)}</span>${A().pill('Clave temporal', 's-pend')}</span>
        <span class="meta">${esH(correo)}</span>
        <div class="codigo-fila"><span class="cf-t"><b>Clave temporal</b><code id="ccClaveValor">${esH(clave)}</code></span>
        <span class="row"><button class="btn small primary" type="button" data-g="copiarclave">${window.ico('copiar')}Copiar</button></span></div>
        <span class="meta"><b>Pásasela a la persona por un medio seguro. No se vuelve a mostrar.</b></span></div>` });
  }
  async function guardarCuentaNueva() {
    const D = window.DEMO;
    const correo = $('ccCorreo').value.replace(/\s+/g, '').toLowerCase();
    const nombre = $('ccNombre').value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    const rol = $('ccRol').value;
    const sede = D.SEDES.includes($('ccSede').value) ? $('ccSede').value : 'Bogotá';
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(correo) || correo.length > 80) return errAcc('Escribe un correo válido.');
    if (D.porCorreo(correo)) return errAcc('Ese correo es de una persona de prueba.');
    if (datos().usuarios.some(u => String(u.correo || '').toLowerCase() === correo)) return errAcc('Ese correo ya tiene cuenta: usa "Mandar correo para nueva clave".');
    if (nombre.length < 3) return errAcc('Escribe el nombre completo (mínimo 3 letras).');
    if (/^[=+\-@]/.test(nombre)) return errAcc('El nombre no puede empezar con = + - ni @.');
    if (!D.rolDe(rol) || esDireccion(rol)) return errAcc('Escoge un rol de trabajo (Administradores, Gerentes y Jefes solo desde la consola de Firebase).');
    const permisos = leerNivelesPlantilla(), extras = leerExtrasPlantilla(rol);
    $('genteAccErr').hidden = true; $('genteAccOk').disabled = true;
    if (muestra()) {   // modo muestra: la cuenta solo existe en la lista en memoria; nada va a Firebase
      const clave = window.nube.claveTemporalNueva();
      listaMuestra().push({ id: 'm-' + (listaMuestra().length + 1) + '-' + Date.now().toString(36), nombre, correo, rol, sede, activo: true, ultimoIngreso: '', debeCambiarClave: true, permisos, extras, funciones: {}, en: new Date().toISOString() });
      abrirClaveTemporal(nombre, correo, clave);
      pintar();
      return;
    }
    // Primero la cuenta en Auth (si el correo ya tiene cuenta no queda una invitación huérfana) y después la invitación.
    let clave;
    try { clave = await window.nube.crearCuentaTemporal(correo); }
    catch (e) { errAcc(window.nube.explicar(e)); $('genteAccOk').disabled = false; return; }
    try {
      await window.nube.invitar([{ nombre, correo, rol, sede, permisos, extras, claveTemporal: true, creadaPor: window.nube.uid() }], yo().nombre);
      abrirClaveTemporal(nombre, correo, clave);
    } catch (e) {
      // La cuenta ya existe: la clave se muestra igual y se avisa que falta la invitación.
      abrirClaveTemporal(nombre, correo, clave, 'La cuenta se creó, pero no se pudo guardar la invitación (' + window.nube.explicar(e) + '). Pásale la clave a la persona y vuelve a crear la invitación desde «Invitar con Excel» o la lista.');
    }
    pintar();
  }
  async function retirar(form) {
    const u = usuario(form.id), n = window.nube;
    if (muestra() || !manejable(u)) return;
    const caso = $('retCaso').value.trim(), motivo = $('retMotivo').value.trim();
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(caso) || !/\d/.test(caso)) return errAcc('Incluye un número de caso. Usa solo letras, cifras, guion o guion bajo.');
    if (!motivo || $('retConfirmar').value.trim() !== 'RETIRAR') return errAcc('Indica el motivo y escribe RETIRAR.');
    $('genteAccOk').disabled = true;
    try {
      const contador = await n.leerDoc('contadorRetiros', 'actual');
      if (acc !== form) return;
      const numero = (contador?.numero || 0) + 1, alias = 'Persona retirada #' + numero;
      const uid = u.id, correo = u.correo.toLowerCase();
      const firma = { quien: n.uid(), quienCorreo: n.correo(), en: n.ahoraServidor() };
      await n.lote([
        ['update', 'usuarios', uid, { activo: false, retirado: true, nombre: alias }],
        ['set', 'contadorRetiros', 'actual', { numero, uid }],
        ['set', 'aliasRetiros', uid, { alias, correo }],
        ['set', 'correosRetirados', correo, { uid }],
        ['set', 'retiros', uid, { nombre: u.nombre, correo: u.correo, rol: u.rol, caso, motivo, ...firma }],
        ['set', 'auditoriaPermisos', 'retiro-' + uid, { accion: 'retiro', aQuien: uid, ...firma }],
        ['borrar', 'invitaciones', correo]
      ]);
      if (acc === form) abrirAcc({ tipo: 'finRetiro', titulo: alias, cerrar: 'Cerrar',
        sub: 'Acceso bloqueado en la app. Termina el retiro en las consolas.', campos: pasosRetiro(u) });
    } catch (e) {
      if (acc === form) { errAcc(n.explicar(e) + ' Revisa el perfil y vuelve a intentar.'); $('genteAccOk').disabled = false; }
    }
  }
  const pasosRetiro = u => `<ol><li>En Firebase, Authentication → Users. Busca ${esH(u.correo)} y verifica el UID ${esH(u.id)}.</li>
    <li>Elige ⋮ → Disable account y confirma. Comprueba que la cuenta figure deshabilitada. La app no cierra sesiones de Authentication.</li>
    <li>Si hay avisos push, quita en Cloudflare todas las suscripciones de AVISOS con prefijo u:${esH(u.id)}:</li></ol>`;

  async function abrirHistorial(aQuien) {
    if (muestra()) return A().toast('Modo muestra: el historial solo existe en la app real.');
    abrirAcc({ tipo: 'historial', titulo: aQuien ? `Historial de ${(datos().usuarios.find(x => x.id === aQuien) || { nombre: 'esta persona' }).nombre}` : 'Historial de cambios de permisos', sub: 'Quién le cambió qué a quién (los 40 más recientes). Esta lista solo se agrega: nadie la edita ni la borra.', campos: UI.esqueleto(3), cerrar: 'Cerrar' });
    try {
      const fecha = a => a.en?.toDate ? a.en.toDate().toISOString() : String(a.en || '');
      const lista = (await window.nube.leer('auditoriaPermisos')).filter(a => !aQuien || a.aQuien === aQuien).sort((a, b) => fecha(b).localeCompare(fecha(a))).slice(0, 40), D = window.DEMO;
      const retiro = aQuien && usuario(aQuien)?.retirado ? await window.nube.leerDoc('retiros', aQuien) : null;
      if (!acc || acc.tipo !== 'historial') return;   // la Jefe ya cerró la hoja
      const nombre = id => { const u = datos().usuarios.find(x => x.id === id); return u ? u.nombre : 'una persona'; };
      const rolTxt = r => { const x = D.rolDe(r); return x ? x.rolTxt : String(r || ''); };
      $('genteAccCampos').innerHTML = lista.length ? `<div class="list">${lista.map(a => {
        if (a.accion === 'retiro') return `<div class="card"><b>${esH(nombre(a.aQuien))}</b> · Retiro por ${esH(a.quienCorreo)} · ${esH(A().fechaHora(fecha(a)))}</div>`;
        const d = a.despues || {}, an = a.antes || {};
        const que = a.accion === 'aplicar-plantilla' ? `aplicó la plantilla «${esH((plantillas().find(x => x.id === a.plantillaId) || { nombre: 'borrada' }).nombre)}»` : 'cambió a mano';
        const fnTxt = f => { const m = D.funcionesValidas(f); return D.FUNCIONES.filter(x => x.id in m).map(x => `${x.txt.toLowerCase()}: ${m[x.id] ? 'sí' : 'no'}`).join(', ') || 'como su rol'; };
        const cambio = an.rol !== d.rol ? `${esH(rolTxt(an.rol))} → ${esH(rolTxt(d.rol))}` : (an.sede || 'Bogotá') !== (d.sede || 'Bogotá') ? `sede: ${esH(an.sede || 'Bogotá')} → ${esH(d.sede || 'Bogotá')}` : (an.activo !== d.activo ? (d.activo ? 'acceso devuelto' : 'acceso pausado') : JSON.stringify(D.funcionesValidas(an.funciones)) !== JSON.stringify(D.funcionesValidas(d.funciones)) ? `funciones: antes ${esH(fnTxt(an.funciones))}; ahora ${esH(fnTxt(d.funciones))}` : esH(resumenPermisos(d.permisos, d.rol)));
        return `<div class="card persona-reg"><span class="card-head"><span class="card-title">${esH(nombre(a.aQuien))}</span></span>
          <span class="meta">${esH(a.quienCorreo || 'el Administrador')} ${que} · ${esH(A().hace(a.en))}</span><span class="meta">${cambio}</span></div>`; }).join('')}</div>`
        : `<p class="meta">${aQuien ? 'Todavía no hay cambios anotados de esta persona.' : 'Todavía no hay cambios anotados.'}</p>`;
      if (retiro) $('genteAccCampos').insertAdjacentHTML('afterbegin', `<div class="card">${esH(retiro.nombre)} · ${esH(retiro.correo)} · Caso ${esH(retiro.caso)} · ${esH(retiro.motivo)}${pasosRetiro(usuario(aQuien))}</div>`);
    } catch (e) { if (acc && acc.tipo === 'historial') $('genteAccCampos').innerHTML = `<p class="meta err-txt">${esH(window.nube.explicar(e))}</p>`; }
  }

  function pintar(forzar) {
    if (!forzar && $('shGente').hidden) return;
    if (!puedeManejar()) { $('shGente').hidden = true; return; }
    const A_ = A();
    if (!muestra() && ['usuarios', 'codigos', 'invitaciones', 'plantillasRol'].some(c => A_.cargando(c))) { $('genteCuerpo').innerHTML = UI.esqueleto(3); return; }
    // Si la Jefe está eligiendo un archivo, no se vuelve a dibujar todo (se perdería la selección).
    // Al redibujar se recuerda si la lista de códigos estaba abierta (si no, se cerraría al crear un código).
    const codigosAbiertos = !!document.querySelector('#genteCodigos[open]');
    const aviso = muestra() ? '<div class="card" id="genteMuestra" role="note"><b>Modo muestra</b><span class="meta">Modo muestra: estas cuentas son de ejemplo. En la app real esto crea la cuenta y manda el correo.</span></div>' : '';
    $('genteCuerpo').innerHTML = aviso + (muestra() ? htmlInvitaciones() + htmlGente() : htmlInvitaciones() + htmlPlantillas() + htmlGente() + htmlCodigos() + htmlSeguridad());
    if (codigosAbiertos && $('genteCodigos')) $('genteCodigos').open = true;
    window.llenarIconos($('genteCuerpo'));
  }

  /* ---------- acciones ---------- */
  async function hacer(fn, listo) {
    if (ocupado) return;
    ocupado = true;
    try { await fn(); if (listo) A().toast(muestra() ? 'Modo muestra: ' + listo.replace(/^Listo: ?/, '') : listo); }
    catch (e) { A().toast(window.nube.explicar(e)); }
    finally { ocupado = false; pintar(); }
  }
  // Código nuevo para el rol; los viejos de ese rol se borran (dejan de servir para registrarse).
  function nuevo(rol) {
    const col = 'codigos', viejos = (A().S.datos[col] || []).filter(c => c.rol === rol);
    const c = window.nube.codigoNuevo(rol);
    return window.nube.lote(viejos.map(v => ['borrar', col, v.id]).concat([['set', col, c, { rol, activo: true, por: yo().nombre, en: new Date().toISOString() }]]));
  }
  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); A().toast(`Copiado: ${texto}`); }
    catch (e) { A().toast(`Tu código es ${texto}. Cópialo a mano.`); }
  }
  async function copiarClave(texto) {
    try { await navigator.clipboard.writeText(texto); A().toast('Clave temporal copiada.'); }
    catch (e) { A().toast('No se pudo copiar sola. Selecciona la clave y cópiala a mano.'); }
  }
  const usuario = id => datos().usuarios.find(x => x.id === id);
  const manejable = u => !!u && !u.retirado && !esDireccion(u.rol) && u.id !== window.nube.uid();

  $('genteCuerpo').addEventListener('click', async e => {
    if (!puedeManejar()) return;
    const b = e.target.closest('button[data-g]'); if (!b) return;
    const g = b.dataset.g, rol = b.dataset.rol, id = b.dataset.id, D = window.DEMO;
    if (muestra() && ['guardarinv', 'claveinv', 'borrarinv', 'pruebas', 'crear', 'cambiar', 'plnueva', 'pleditar', 'plaplicar', 'plborrar', 'plantilla', 'historial', 'histpersona', 'descartar'].includes(g)) return A().toast('Modo muestra: esto solo funciona en la app real.');
    if (g === 'copiar') return copiar(id);
    if (g === 'crearcuenta') return abrirCrearCuenta();
    if (g === 'plantilla') return descargarPlantilla(b);
    if (g === 'descartar') { previa = null; return pintar(); }
    if (g === 'guardarinv') {
      const buenas = (previa || []).filter(x => !x.errores.length && !x.omitida); if (!buenas.length) return;
      return hacer(async () => { await window.nube.invitar(buenas.map(x => ({ nombre: x.nombre, correo: x.correo, rol: x.rol, sede: x.sede || 'Bogotá', permisos: x.permisos, extras: x.extras, creadaPor: window.nube.uid() })), yo().nombre); previa = null; },
        `Listo: ${buenas.length} ${buenas.length === 1 ? 'invitación guardada' : 'invitaciones guardadas'}. Cada persona entra con su correo.`);
    }
    if (g === 'claveinv') {
      const ok = await A().confirmar('¿Mandar correo para nueva clave?', `Le llegará un enlace a ${id} para poner una clave nueva. Nadie ve su clave.`, 'Mandar correo');
      if (ok) hacer(() => window.nube.recuperarClave(id), `Listo: le mandamos el correo a ${id} para poner una clave nueva.`);
      return;
    }
    if (g === 'borrarinv') {
      const ok = await A().confirmar('¿Borrar esta invitación?', `${id} ya no va a poder crear su cuenta con esa invitación.`, 'Borrar invitación');
      if (ok) hacer(() => window.nube.borrar('invitaciones', id), 'Listo: invitación borrada.');
      return;
    }
    if (g === 'pruebas') {
      const apagar = b.dataset.on === '0';
      const ok = await A().confirmar(apagar ? '¿Apagar las personas de prueba?' : '¿Volver a encender las personas de prueba?',
        apagar ? 'Nadie podrá entrar con las cuentas de prueba (Carolina, Oscar y las demás) ni leer datos con ellas. Tú sigues entrando con tu cuenta.' : 'Cualquiera con la clave pública volverá a poder entrar y ver los datos. Hazlo solo para presentar la demo.',
        apagar ? 'Apagarlas' : 'Encenderlas');
      if (ok) hacer(() => window.nube.guardar('ajustesApp', 'seguridad', { personasPrueba: !apagar }), apagar ? 'Listo: personas de prueba apagadas.' : 'Listo: personas de prueba encendidas.');
      return;
    }
    if (g === 'crear') return hacer(() => nuevo(rol), `Listo: código de ${D.rolDe(rol).rolTxt} creado. Cópialo y mándaselo a quien corresponda.`);
    if (g === 'cambiar') {
      const ok = await A().confirmar(`¿Cambiar el código de ${D.rolDe(rol).rolTxt}?`, 'El código viejo deja de servir para registrarse. Las personas que ya entraron siguen igual.', 'Cambiar código');
      if (ok) hacer(() => nuevo(rol), 'Listo: código cambiado. El viejo ya no sirve.');
      return;
    }
    if (g === 'plnueva') return abrirPlantilla(null);
    if (g === 'historial') return abrirHistorial();
    if (g === 'histpersona') return abrirHistorial(id);
    if (g === 'pleditar' || g === 'plaplicar' || g === 'plborrar') {
      const pl = plantillas().find(x => x.id === id); if (!pl) return;
      if (g === 'pleditar') return abrirPlantilla(pl);
      if (g === 'plaplicar') return abrirAplicar(pl);
      const n = usanPlantilla(pl.id).length;
      const ok = await A().confirmar(`¿Borrar la plantilla «${pl.nombre}»?`, n ? `${n} ${n === 1 ? 'persona la usa' : 'personas la usan'}: siguen con lo que ya tienen, solo pierden la marca de plantilla.` : 'No la usa nadie.', 'Borrar plantilla');
      if (ok) hacer(() => window.nube.borrar('plantillasRol', pl.id), 'Listo: plantilla borrada.');
      return;
    }
    const u = usuario(id);
    if (!manejable(u)) return;
    if (g === 'retirar' && !muestra()) return abrirAcc({ tipo: 'retirar', id, titulo: 'Retirar a ' + u.nombre,
      sub: u.correo + ' · Es definitivo. Para volver necesitará otra cuenta con otro correo.', primario: 'Retirar',
      campos: `<label class="field">Número de caso<input id="retCaso" maxlength="40"></label>
        <label class="field">Motivo breve<input id="retMotivo" maxlength="160"></label>
        <label class="field">Escribe RETIRAR para confirmar<input id="retConfirmar" autocomplete="off"></label>` });
    if (g === 'clave') {
      const ok = await A().confirmar(`¿Mandar correo para nueva clave a ${u.nombre}?`, `Le llegará un enlace a ${u.correo} para que ponga una clave nueva. Nadie ve su clave.`, 'Mandar correo');
      if (ok) hacer(() => (muestra() ? Promise.resolve() : window.nube.recuperarClave(u.correo)), muestra() ? `Listo: se simuló el correo para nueva clave a ${u.correo}.` : `Listo: le mandamos el correo a ${u.correo} para poner una clave nueva.`);
      return;
    }
    if (g === 'pausar') {
      const ok = await A().confirmar(`¿Pausar el acceso de ${u.nombre}?`, 'No podrá ver ni hacer nada en la app hasta que reactives su acceso.', 'Pausar');
      if (ok) hacer(() => cambiarPerfil(u, { activo: false }), `Listo: acceso de ${u.nombre} pausado.`);
    }
    if (g === 'devolver') hacer(() => cambiarPerfil(u, { activo: true }), `Listo: ${u.nombre} ya puede entrar otra vez.`);
  });
  $('genteCuerpo').addEventListener('change', async e => {
    if (!puedeManejar()) return;
    const D = window.DEMO;
    const arch = e.target.closest('#genteArchivo');
    if (arch && muestra()) return;
    if (arch) {
      const err = $('genteErr'); err.hidden = true;
      const archivo = arch.files && arch.files[0]; arch.value = '';   // se limpia para poder subir el mismo archivo otra vez
      try { previa = await leerArchivo(archivo); pintar(); }
      catch (er) { previa = null; pintar(); const x = $('genteErr'); x.textContent = er && er.message === 'xlsx' ? 'No se pudo cargar el lector de Excel. Revisa la conexión y vuelve a intentar.' : (er && er.message) || 'No se pudo leer el archivo.'; x.hidden = false; }
      return;
    }
    const x = e.target.closest('input[data-g="extra"]');
    if (x) {
      const u = usuario(x.dataset.id); if (!manejable(u)) return;
      const antes = D.extrasDe(u.rol, u.extras), extras = x.checked ? antes.concat([x.dataset.x]) : antes.filter(v => v !== x.dataset.x);
      const ex = D.EXTRAS.find(v => v.id === x.dataset.x);
      return hacer(() => cambiarPerfil(u, { extras: D.extrasDe(u.rol, Array.from(new Set(extras))) }),
        `Listo: ${u.nombre} ${x.checked ? 'ya tiene' : 'ya no tiene'} el permiso «${ex ? ex.txt : 'extra'}».`);
    }
    const fr = e.target.closest('input[data-g="funcion"]');
    if (fr) {
      const u = usuario(fr.dataset.id); if (!manejable(u)) return;
      const fs = {}; D.FUNCIONES.forEach(f => { const r = document.querySelector(`input[name="fn-${u.id}-${f.id}"]:checked`); if (r && r.value) fs[f.id] = r.value === 'si'; });
      const f = D.FUNCIONES.find(v => v.id === fr.dataset.f), antes = D.funcionDe(comoPersona(u), f.id), despues = D.funcionDe(comoPersona(u, fs), f.id);
      // Dar algo que mezcla aprobar con hacer: se avisa antes y queda igual en el historial.
      const mezcla = despues && !antes ? mezclaDe(comoPersona(u).permisos, Object.assign({}, D.funcionesValidas(fs), { [f.id]: true })).filter(m => f.id === 'registraSalidas' && /sacar los carros/.test(m)) : [];
      if (mezcla.length) { const ok = await A().confirmar('Esta persona juntaría dos funciones', `${u.nombre} ${mezcla.join(' y ')}. ¿Seguro?`, 'Sí, dárselo'); if (!ok) return pintar(); }
      // Quitar algo que la persona hoy puede hacer: se avisa antes («Ya no podrá pedir compras»).
      if (antes && !despues) { const ok = await A().confirmar(`¿Quitar «${f.txt}»?`, `${u.nombre}: ${f.no} Queda anotado en el historial.`, 'Quitar'); if (!ok) return pintar(); }
      return hacer(() => cambiarPerfil(u, { funciones: D.funcionesValidas(fs) }), `Listo: ${u.nombre} ${despues ? 'ahora tiene' : 'ya no tiene'} «${f.txt.toLowerCase()}».`);
    }
    const p = e.target.closest('select[data-g="permiso"]');
    if (p) {
      const u = usuario(p.dataset.id); if (!manejable(u)) return;
      // Se arma el mapa completo con lo que marcan los cuatro módulos de esa persona (vacío = como su rol).
      const permisos = {};
      ['equipos', 'inventario', 'vehiculos', 'reuniones'].forEach(m => { const s = $(`pm-${u.id}-${m}`); if (s && s.value) permisos[m] = s.value; });
      const nuevos = comoPersona(Object.assign({}, u, { permisos })).permisos, viejos = comoPersona(u).permisos;
      const dichas = mezclaDe(nuevos, D.funcionesValidas(u.funciones)).filter(m => !mezclaDe(viejos, D.funcionesValidas(u.funciones)).includes(m));
      if (dichas.length) { const ok = await A().confirmar('Esta persona juntaría dos funciones', `${u.nombre} ${dichas.join(' y ')}. ¿Seguro?`, 'Sí, dárselo'); if (!ok) return pintar(); }
      return hacer(() => cambiarPerfil(u, { permisos: D.permisosValidos(permisos) }), `Listo: cambió lo que ${u.nombre} puede hacer.`);
    }
    const sd = e.target.closest('select[data-g="sede"]');
    if (sd) {
      const u = usuario(sd.dataset.id), sede = sd.value;
      if (!manejable(u) || !D.SEDES.includes(sede) || sede === D.sedeDe(u)) return;
      return hacer(() => cambiarPerfil(u, { sede }), `Listo: ${u.nombre} ahora está en ${sede}.`);
    }
    const s = e.target.closest('select[data-g="rol"]'); if (!s) return;
    const u = usuario(s.dataset.id), rol = s.value;
    if (!manejable(u) || esDireccion(rol) || rol === u.rol) return;
    // Al cambiar de rol se quitan los permisos extra que no sirven para el rol nuevo.
    hacer(() => cambiarPerfil(u, { rol, extras: D.extrasDe(rol, u.extras) }), `Listo: ${u.nombre} ahora es ${D.rolDe(rol).rolTxt}.`);
  });

  /* ---------- hoja de acciones (crear cuenta, clave temporal, plantillas, aplicar, historial) ---------- */
  $('genteAccCampos').addEventListener('click', e => {
    if (!puedeManejar() || !acc) return;
    const b = e.target.closest('button[data-g="copiarclave"]');
    if (b && acc.tipo === 'clave' && acc.clave) copiarClave(acc.clave);
  });
  $('genteAccCampos').addEventListener('change', e => {
    if (!puedeManejar() || !acc) return;
    const D = window.DEMO;
    if (acc.tipo === 'plantilla' && e.target.id === 'plRol') {   // otro rol base: se redibujan los niveles («Como el rol…») y los permisos extra que sirven
      const rol = e.target.value, ov = leerNivelesPlantilla(), marcados = leerExtrasPlantilla(rol);
      $('plNiveles').innerHTML = htmlNivelesPlantilla(rol, ov); $('plExtras').innerHTML = htmlExtrasPlantilla(rol, D.extrasDe(rol, marcados));
    }
    if (acc.tipo === 'crearcuenta' && e.target.id === 'ccPlantilla') {
      const pl = plantillas().find(x => x.id === e.target.value);
      if (pl && !esDireccion(pl.rolBase)) {
        $('ccRol').value = pl.rolBase;
        $('plNiveles').innerHTML = htmlNivelesPlantilla(pl.rolBase, D.permisosValidos(pl.permisos));
        $('plExtras').innerHTML = htmlExtrasPlantilla(pl.rolBase, D.extrasDe(pl.rolBase, pl.extras));
      }
    }
    if (acc.tipo === 'crearcuenta' && e.target.id === 'ccRol') {
      const selPl = $('ccPlantilla'); if (selPl) selPl.value = '';
      const rol = e.target.value, ov = leerNivelesPlantilla(), marcados = leerExtrasPlantilla(rol);
      $('plNiveles').innerHTML = htmlNivelesPlantilla(rol, ov); $('plExtras').innerHTML = htmlExtrasPlantilla(rol, D.extrasDe(rol, marcados));
    }
    if (acc.tipo === 'aplicar') {
      const t = e.target.closest('input[data-pl="todas"]');
      if (t) $('genteAccCampos').querySelectorAll('#plPersonas label:not([hidden]) input[data-pl="u"]').forEach(x => { x.checked = t.checked; });
      if (t || e.target.closest('input[data-pl="u"]')) contarAplicar();
    }
  });
  $('genteAccCampos').addEventListener('input', e => {
    if (!puedeManejar() || !acc || acc.tipo !== 'aplicar' || e.target.id !== 'plFiltro') return;
    const q = normB(e.target.value);
    $('genteAccCampos').querySelectorAll('#plPersonas label').forEach(l => { l.hidden = !!q && !l.dataset.t.includes(q); });
  });
  $('genteAccOk').addEventListener('click', () => {
    if (!puedeManejar() || !acc) return;
    if (acc.tipo === 'plantilla') guardarPlantilla();
    else if (acc.tipo === 'aplicar') aplicarPlantilla();
    else if (acc.tipo === 'crearcuenta') guardarCuentaNueva();
    else if (acc.tipo === 'retirar') retirar(acc);
  });
  $('genteAccCerrar').addEventListener('click', cerrandoClave);

  window.Gente = Object.freeze({ abrir, pintar, entender, resumenMuestra });
})();
