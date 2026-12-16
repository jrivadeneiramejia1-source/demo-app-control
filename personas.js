/* personas.js — Roles de la app y cuentas de prueba de la demo (todas inventadas).
   ROLES: qué puede hacer cada rol en cada módulo. Lo usan las personas de prueba y las cuentas reales
   (las que se registran con el código de su rol; el rol lo revisa Firebase, ver firestore.rules).
   La clave de las personas de prueba es la misma para todas y está aquí a propósito: es una demo pública con datos inventados.
   Si cambias un correo de prueba aquí, cámbialo también en firestore.rules (función cuentas). */
(function () {
  'use strict';
  const CLAVE_DEMO = 'demo-control-2026';
  // Permisos por módulo: 'no' (no lo ve), 'ver', 'pide', 'edita', 'reporta', 'autoriza', 'compra', 'bodega', 'gerente', 'jefe',
  // 'encargado', 'soporte', 'logistica', 'asiste', 'actas', 'informa'. Equipos, Vehículos y Reuniones por ahora solo se ven (sus fases vienen después).
  // pref: las 3 letras con que empieza el código del rol (así se sabe para qué rol es un código).
  const ROLES = [
    { rol: 'admin', area: 'Dirección', rolTxt: 'Administrador', cargo: 'Administrador de la app (cuentas y permisos)', pref: 'ADN',
      permisos: { equipos: 'ver', inventario: 'ver', vehiculos: 'ver', reuniones: 'ver' } },
    { rol: 'gerente', area: 'Dirección', rolTxt: 'Gerente', cargo: 'Gerente (resumen del mes)', pref: 'GER',
      permisos: { equipos: 'ver', inventario: 'gerente', vehiculos: 'ver', reuniones: 'ver' } },
    { rol: 'jefe', area: 'Dirección', rolTxt: 'Jefe', cargo: 'Jefe de operaciones (ve y aprueba)', pref: 'JEF',
      permisos: { equipos: 'jefe', inventario: 'jefe', vehiculos: 'jefe', reuniones: 'jefe' } },
    // Encargado de equipos: hace el mantenimiento y entrega los equipos con el acta (nombre, firma, computador).
    // Soporte: recibe esos registros y está pendiente de las entregas y del registro de los equipos.
    { rol: 'equipos', area: 'Equipos', rolTxt: 'Encargado de equipos', cargo: 'Encargado de mantenimiento y entregas', pref: 'EQU',
      permisos: { equipos: 'encargado', inventario: 'pide', vehiculos: 'no', reuniones: 'no' } },
    { rol: 'soporte', area: 'Equipos', rolTxt: 'Soporte', cargo: 'Soporte (recibe los registros de equipos)', pref: 'SOP',
      permisos: { equipos: 'soporte', inventario: 'pide', vehiculos: 'no', reuniones: 'no' } },
    { rol: 'compras', area: 'Inventario', rolTxt: 'Compras', cargo: 'Encargado de compras', pref: 'COM',
      permisos: { equipos: 'no', inventario: 'compra', vehiculos: 'no', reuniones: 'informa' } },
    // Coordinador de compras: autoriza las compras (hasta el monto del Gerente; arriba de ese monto las pasa al Gerente general). No las hace: las hace Compras.
    { rol: 'coordcompras', area: 'Inventario', rolTxt: 'Coordinador de compras', cargo: 'Coordinador de compras', pref: 'CCO',
      permisos: { equipos: 'no', inventario: 'coordina', vehiculos: 'no', reuniones: 'no' } },
    { rol: 'coordproyecto', area: 'Proyectos', rolTxt: 'Coordinador de proyecto', cargo: 'Coordinador de proyecto', pref: 'CPR',
      permisos: { equipos: 'no', inventario: 'proyecto', vehiculos: 'no', reuniones: 'asiste' } },
    { rol: 'asistente', area: 'Inventario', rolTxt: 'Bodega', cargo: 'Encargada de bodega', pref: 'BOD',
      permisos: { equipos: 'no', inventario: 'bodega', vehiculos: 'no', reuniones: 'informa' } },
    { rol: 'carros', area: 'Vehículos', rolTxt: 'Transporte', cargo: 'Coordinadora de transporte', pref: 'TRA',
      permisos: { equipos: 'no', inventario: 'pide', vehiculos: 'autoriza', reuniones: 'informa' } },
    { rol: 'conductor', area: 'Vehículos', rolTxt: 'Conductor', cargo: 'Conductor', pref: 'CON',
      permisos: { equipos: 'no', inventario: 'pide', vehiculos: 'reporta', reuniones: 'asiste' } },
    { rol: 'logistica', area: 'Reuniones', rolTxt: 'Logística', cargo: 'Auxiliar de logística', pref: 'LOG',
      permisos: { equipos: 'no', inventario: 'pide', vehiculos: 'no', reuniones: 'logistica' } },
    { rol: 'profesional', area: 'Reuniones', rolTxt: 'Profesional', cargo: 'Profesional de campo', pref: 'PRO',
      permisos: { equipos: 'no', inventario: 'pide', vehiculos: 'no', reuniones: 'asiste' } },
    { rol: 'administrativo', area: 'Reuniones', rolTxt: 'Administrativo', cargo: 'Auxiliar administrativa', pref: 'ADM',
      permisos: { equipos: 'no', inventario: 'pide', vehiculos: 'no', reuniones: 'actas' } },
    // Roles generales (para el resto de la empresa). Colaborador: pide material (no compras) y ve sus cosas. Financiero: ve todas las compras,
    // facturas y gastos (y también pide). Consulta: solo ve inventario y vehículos (revisoría fiscal, cumplimiento).
    { rol: 'colaborador', area: 'General', rolTxt: 'Colaborador', cargo: 'Colaborador', pref: 'COL',
      permisos: { equipos: 'no', inventario: 'pide', vehiculos: 'no', reuniones: 'no' } },
    { rol: 'financiero', area: 'General', rolTxt: 'Financiero', cargo: 'Gerencia financiera y contabilidad', pref: 'FIN',
      permisos: { equipos: 'no', inventario: 'finanzas', vehiculos: 'no', reuniones: 'no' } },
    { rol: 'consulta', area: 'General', rolTxt: 'Consulta', cargo: 'Solo consulta (revisoría y cumplimiento)', pref: 'CNS',
      permisos: { equipos: 'no', inventario: 'ver', vehiculos: 'ver', reuniones: 'no' } }
  ];
  // Las 3 bodegas de la empresa: siempre estas (la app, el Excel y las reglas de Firebase las exigen). Debe coincidir con firestore.rules (bodegaOk).
  const BODEGAS = ['Riohacha', 'Guamal', 'Bogotá'];
  // Sedes de la empresa (mismos 3 valores que las bodegas). Si una persona o documento no trae sede, es Bogotá.
  const SEDES = ['Bogotá', 'Riohacha', 'Guamal'];
  const sedeDe = x => { const s = typeof x === 'string' ? x : (x && x.sede); return SEDES.includes(s) ? s : 'Bogotá'; };
  const AREAS = ['Dirección', 'Equipos', 'Inventario', 'Vehículos', 'Reuniones', 'General'];
  // Roles de dirección: sus códigos solo se crean en la consola de Firebase y nadie los edita desde la app.
  const esDireccion = r => ['admin', 'gerente', 'jefe'].includes(r);
  // Quién maneja cuentas (panel «Personas y permisos»): el Administrador (cuenta propia, o de prueba en la demo).
  const gestionaCuentas = persona => !!persona && persona.rol === 'admin' && (persona.real === true || (persona.prueba === true && window.PERSONAS_PRUEBA !== false));
  // Permisos extra: además del rol (que da el código), el Administrador marca a cada persona lo que hace de más.
  // Cada uno sirve solo para los roles de la lista. Debe coincidir con firestore.rules (función extraDe).
  const EXTRAS = [
    { id: 'general', roles: ['gerente'], txt: 'Gerente general', detalle: 'Autoriza las compras de más del monto del Gerente y las que pide la Coordinadora; lo que él pide no necesita autorización. Se marca a mano en la consola de Firebase (no desde la app).' },
    { id: 'compra', roles: ['asistente'], txt: 'También hace y recibe compras', detalle: 'Ve las compras autorizadas y las registra, como Compras.' },
    { id: 'actas', roles: ['soporte'], txt: 'También sigue las actas de entrega', detalle: 'Además de los equipos, está pendiente de que cada entrega tenga su acta firmada (se usa en la fase de Equipos).' },
    { id: 'encargada', roles: ['administrativo'], txt: 'Encargada de reuniones', detalle: 'Ve todas las tareas de todas las reuniones y la bandeja de correos. Lo que se autoriza sigue siendo de la Jefe.' },
    { id: 'todasSedes', roles: ['carros', 'equipos'], txt: 'Ve las 3 sedes', detalle: 'Ve los carros (o los equipos) de Bogotá, Riohacha y Guamal, no solo los de su sede.' }
  ];
  // Funciones sueltas por persona (no dependen del rol): la Jefe las pone o las quita con interruptores. Si una persona no tiene la marca, vale lo de su nivel en el módulo.
  // `porDefecto(permisos)` dice qué vale sin marca. Debe coincidir con firestore.rules (función fn y sus usos).
  const NIVELES_COMPRA = ['jefe', 'gerente', 'bodega', 'compra', 'coordina', 'proyecto'];
  const FUNCIONES = [
    { id: 'pideCompra', txt: 'Puede pedir compras', modulo: 'inventario', porDefecto: p => NIVELES_COMPRA.includes(p.inventario),
      si: 'Podrá pedir compras; las autoriza la Coordinadora de compras.', no: 'Ya no podrá pedir compras (solo material).', rol: 'Piden compras la Jefe, los Gerentes, Bodega, Compras y la Coordinadora.' },
    { id: 'veCantidades', txt: 'Ve las cantidades de la bodega', modulo: 'inventario', porDefecto: p => p.inventario !== 'pide',
      si: 'Verá cuántas unidades hay de cada artículo (no solo «Hay» o «No hay»).', no: 'Solo verá «Hay» o «No hay», sin cantidades.', rol: 'Ven cantidades todos los que manejan inventario; quien solo pide material ve «Hay» o «No hay».' },
    { id: 'veTodosCarros', txt: 'Ve todos los carros', modulo: 'vehiculos', porDefecto: p => p.vehiculos !== 'reporta',
      si: 'Verá todos los carros y lo de todos los conductores.', no: 'Solo verá el carro que tenga asignado.', rol: 'Ven todos los carros todos menos quien solo reporta (el Conductor).' },
    { id: 'registraSalidas', txt: 'Registra salidas y llegadas de cualquier carro', modulo: 'vehiculos', porDefecto: () => false,
      si: 'Podrá registrar la salida y la llegada de cualquier carro (no solo la de su carro). Necesita un nivel de trabajo en Vehículos.', no: 'Solo registrará salidas y llegadas si es el conductor de ese carro.',
      rol: 'Registran salidas y llegadas el Conductor (su carro) o quien tenga esta función. Transporte aprueba pero no las registra.' },
    { id: 'pideCarro', txt: 'Puede pedir un carro', modulo: 'vehiculos', porDefecto: p => ['autoriza', 'reporta'].includes(p.vehiculos),
      si: 'Podrá pedir un carro para un viaje (lo aprueba Transporte o la Jefe, nunca quien lo pide). Necesita ver el módulo Vehículos.', no: 'No podrá pedir carros.',
      rol: 'Piden carro Transporte y el Conductor.' },
    { id: 'informeSemanal', txt: 'Da informe en la reunión del miércoles', modulo: 'general', porDefecto: p => p.equipos === 'jefe' && p.inventario === 'jefe',
      si: 'Puede llenar y enviar su informe semanal para la reunión del miércoles.', no: 'No llena informe semanal para la reunión del miércoles.',
      rol: 'Lo llenan la Jefe, los coordinadores y TI; el Administrador lo activa o quita por persona.' }
  ];
  // Personas de prueba que dan informe semanal en la reunión del miércoles (coordinadores, TI, Bodega y la Jefe). Debe coincidir con firestore.rules (daInformePrueba).
  const INFORME_SEMANAL_PRUEBA = [
    'coordcompras.mauricio.giraldo@example.com', 'carros.wilson.munoz@example.com',
    'profesional.margaret.pulido@example.com', 'profesional.luisa.quintero@example.com',
    'colaborador.osler.monroy@example.com', 'soporte.angel.ortiz@example.com',
    'equipos.fabian.barbosa@example.com', 'jefe.carolina.castillo@example.com',
    'asistente.andres.beltran@example.com'
  ];
  /** Deja solo las funciones válidas (mapa id -> verdadero o falso). */
  const funcionesValidas = f => { const o = {}; if (f && typeof f === 'object') FUNCIONES.forEach(x => { if (typeof f[x.id] === 'boolean') o[x.id] = f[x.id]; }); return o; };
  /** ¿La persona tiene esta función? Su marca si la tiene; si no, lo que vale por su nivel (persona.permisos). */
  const funcionDe = (persona, id) => {
    const x = FUNCIONES.find(v => v.id === id); if (!x) return false;
    const f = persona && persona.funciones;
    return f && typeof f[id] === 'boolean' ? f[id] : x.porDefecto((persona && persona.permisos) || {});
  };
  /** ¿Esta persona ve solo su sede ('propia') o las 3 sedes ('todas') en el módulo indicado? Lo usan app.js, vehiculos.js y equipos.js (debe coincidir con firestore.rules). */
  function veSede(persona, modulo) {
    const perm = (persona && persona.permisos) || {};
    const ex = (persona && persona.extras) || [];
    if (modulo === 'vehiculos') return ['jefe', 'ver'].includes(perm.vehiculos) || ex.includes('todasSedes') ? 'todas' : 'propia';
    if (modulo === 'equipos') return ['jefe', 'ver', 'soporte'].includes(perm.equipos) || ex.includes('todasSedes') ? 'todas' : 'propia';
    return 'todas';
  }
  /** Línea corta de qué ve una persona (para la pantalla de entrada y el selector de persona). */
  function queVe(persona) {
    if (!persona) return '';
    const s = sedeDe(persona), p = persona.permisos || {}, ex = persona.extras || [];
    if (persona.rol === 'admin') return 'Ve todo, maneja las cuentas';
    if (persona.rol === 'jefe') return 'Ve las 3 sedes · aprueba y revisa';
    if (persona.rol === 'gerente') return ex.includes('general') ? 'Resumen del mes · autoriza compras grandes' : 'Resumen del mes · pide compras';
    if (persona.rol === 'consulta') return 'Ve las 3 sedes (solo consulta)';
    if (persona.rol === 'conductor') return funcionDe(persona, 'veTodosCarros') ? `Ve los carros de ${s}` : 'Ve solo su carro';
    if (persona.rol === 'carros') return veSede(persona, 'vehiculos') === 'todas' ? 'Ve las 3 sedes (carros)' : `Ve los carros de ${s}`;
    if (persona.rol === 'equipos') return veSede(persona, 'equipos') === 'todas' ? 'Ve las 3 sedes (equipos)' : `Ve los equipos de ${s}`;
    if (persona.rol === 'soporte') return 'Ve las 3 sedes (equipos)';
    if (persona.rol === 'asistente') return `Ve las 3 bodegas · abre en ${s}`;
    if (persona.rol === 'compras') return 'Ve las 3 bodegas · hace compras';
    if (persona.rol === 'coordproyecto') return 'Pide material y confirma cotizaciones de sus proyectos';
    if (persona.rol === 'coordcompras') return 'Ve las 3 bodegas · autoriza compras';
    if (persona.rol === 'financiero') return 'Ve las 3 bodegas · compras y facturas';
    if (persona.rol === 'logistica') return 'Reuniones · pide material';
    if (persona.rol === 'profesional') return 'Sus reuniones · pide material';
    if (persona.rol === 'administrativo') return ex.includes('encargada') ? 'Todas las reuniones · pide material' : 'Actas de reuniones · pide material';
    if (p.vehiculos && p.vehiculos !== 'no') return veSede(persona, 'vehiculos') === 'todas' ? 'Ve las 3 sedes (carros)' : `Ve los carros de ${s}`;
    if (p.equipos && p.equipos !== 'no') return veSede(persona, 'equipos') === 'todas' ? 'Ve las 3 sedes (equipos)' : `Ve los equipos de ${s}`;
    return 'Pide material (ve si hay)';
  }
  const extrasDe = (rol, lista) => (Array.isArray(lista) ? lista : []).filter(x => EXTRAS.some(e => e.id === x && e.roles.includes(rol)));
  // Personas de la demo: el organigrama de la empresa (nombres y cargos reales, para que en la presentación se vea quién es quién).
  // Los correos son INVENTADOS (@example.com) y llevan el rol al principio: así las reglas de Firebase saben el rol de cada persona de
  // prueba por la forma del correo, sin cargar una lista larga. Los casos que se ven en la demo (compras, novedades, reuniones) son inventados.
  // [rol, nombre, cargo, unidad, permisos extra, sede (solo personas de sedes nuevas)]. Si cambias un correo o un rol aquí, las pruebas (pruebas/reglas.mjs) avisan si las reglas no coinciden.
  const U_DIR = 'Dirección', U_GER = 'Gerencia y control', U_SGI = 'SGI y HSE', U_PRO = 'Gerencia de Proyectos', U_ABA = 'Abastecimiento', U_ADM = 'Gerencia Administrativa', U_FIN = 'Gerencia Financiera', U_SED = 'Sedes regionales (personas de ejemplo)';
  const UNIDADES = [U_DIR, U_GER, U_SGI, U_PRO, U_ABA, U_ADM, U_FIN, U_SED];
  const DE_PRUEBA = [
    ['admin', 'Andrea Rincón', 'Administrador de la app (cuentas y permisos)', U_DIR],
    ['gerente', 'Oscar Muñoz', 'Gerente general', U_GER, ['general']], ['gerente', 'Santiago Valencia', 'Gerente', U_GER],
    ['consulta', 'Revisor Fiscal', 'Revisor Fiscal (sin persona asignada)', U_GER], ['consulta', 'Oficial Cumplimiento', 'Oficial de Cumplimiento SAGRILAFT (sin persona asignada)', U_GER],
    ['profesional', 'Margaret Pulido', 'Coordinador SGI', U_SGI], ['profesional', 'Milena Bermúdez', 'Profesional SGI', U_SGI], ['profesional', 'Jorge Alberto Pérez', 'Profesional SGI', U_SGI],
    ['profesional', 'Luis Humberto López', 'Profesional SGI', U_SGI], ['colaborador', 'Yuliana Murcia', 'Asistente SGI', U_SGI],
    ['logistica', 'Elkin Bruno', 'Profesional logístico HSE', U_SGI], ['logistica', 'Julio Flórez', 'Profesional logístico HSE', U_SGI],
    ['gerente', 'Alejandro Giraldo', 'Gerente de Proyectos', U_PRO], ['profesional', 'Viviana Ardila', 'Líder Gestión de Contratos', U_PRO],
    ['profesional', 'Natalia Herrera', 'Prof. Control de Gestión', U_PRO], ['profesional', 'Edisson Suesca', 'Prof. Control de Gestión', U_PRO],
    ['profesional', 'Camila Santana', 'Prof. Control de Gestión', U_PRO], ['profesional', 'Nicolle Quintero', 'Prof. Control de Gestión', U_PRO],
    ['profesional', 'Luisa Quintero', 'Coord. Licitaciones', U_PRO], ['profesional', 'Katherine Betancur', 'Profesional Licitaciones', U_PRO],
    ['profesional', 'Mauricio Sabogal', 'Profesional Licitaciones', U_PRO], ['profesional', 'Wilson Rodríguez', 'Profesional Licitaciones', U_PRO],
    ['jefe', 'Carolina Castillo', 'Líder Abastecimiento y Coord. Seguimiento y Control', U_ABA],
    ['administrativo', 'Paola Martínez', 'Asistente Seguimiento y Control', U_ABA], ['administrativo', 'Solanyi Surquira', 'Asistente Administrativa', U_ABA, ['encargada']],
    ['coordproyecto', 'Sara Arenas', 'Coordinadora de proyecto', U_PRO],
    ['coordproyecto', 'Nicolás Prado', 'Coordinador de proyecto', U_PRO],
    ['coordcompras', 'Mauricio Giraldo', 'Coord. Compras', U_ABA], ['carros', 'Wilson Muñoz', 'Coord. Transporte', U_ABA, ['todasSedes']], ['compras', 'Fredy Torres', 'Auxiliar Compras MGC', U_ABA],
    ['colaborador', 'Iveth Pardo', 'Recepcionista', U_ABA], ['colaborador', 'Alexander Beltrán', 'Mensajero', U_ABA], ['colaborador', 'Giovanna Bohórquez', 'Servicios Generales', U_ABA],
    ['conductor', 'Oscar Farfán', 'Conductor', U_ABA],
    // El organigrama no trae a nadie de bodega: en la demo lo hace el auxiliar administrativo (se cambia desde Personas y permisos).
    ['asistente', 'Andrés Beltrán', 'Auxiliar Administrativo (hace de bodega en la demo)', U_ABA],
    ['colaborador', 'Marcela Tamayo', 'Gerente Administrativa', U_ADM], ['colaborador', 'Osler Monroy', 'Coord. Gestión Humana', U_ADM],
    ['colaborador', 'Alejandra Nivia', 'Asist. Gestión Humana', U_ADM], ['colaborador', 'Melissa Arias', 'Asist. Gestión Humana', U_ADM], ['colaborador', 'Arturo Tovar', 'Aux. Gestión Humana', U_ADM],
    ['soporte', 'Ángel Ortiz', 'Asistente TI', U_ADM, ['actas']], ['equipos', 'Fabián Barbosa', 'Auxiliar TI', U_ADM],
    ['financiero', 'Adriana Patiño', 'Gerente Financiera', U_FIN], ['financiero', 'Nury Acosta', 'Contador', U_FIN], ['colaborador', 'Andrea Correa', 'Asist. Contable', U_FIN],
    ['financiero', 'Fanny Benavides', 'Profesional Contable', U_FIN], ['colaborador', 'Heidy Lorena Castillo', 'Auxiliar Contable', U_FIN],
    ['colaborador', 'Harold Beltrán', 'Asist. Nómina', U_FIN], ['colaborador', 'Leidy Ramos', 'Asist. Reembolsables', U_FIN],
    // Personas de ejemplo por sede (inventadas; el correo lleva la sede en la 2.ª parte: rol.sede.nombre.apellido@example.com).
    ['conductor', 'Camilo Rojas', 'Conductor (ejemplo)', U_SED, [], 'Bogotá'],
    ['conductor', 'Hernán Brito', 'Conductor (ejemplo)', U_SED, [], 'Riohacha'],
    ['conductor', 'Rafael Ospino', 'Conductor (ejemplo)', U_SED, [], 'Riohacha'],
    ['conductor', 'Yesid Pabón', 'Conductor (ejemplo)', U_SED, [], 'Guamal'],
    ['conductor', 'Luis Mendoza', 'Conductor (ejemplo)', U_SED, [], 'Guamal'],
    ['carros', 'Ana Fuentes', 'Auxiliar de transporte (ejemplo)', U_SED, [], 'Riohacha'],
    ['carros', 'Edwin Castaño', 'Auxiliar de transporte (ejemplo)', U_SED, [], 'Guamal'],
    ['asistente', 'Daniela Gómez', 'Encargada de bodega (ejemplo)', U_SED, [], 'Riohacha'],
    ['asistente', 'Jhon Ruiz', 'Encargado de bodega (ejemplo)', U_SED, [], 'Guamal'],
    ['equipos', 'Kevin Solano', 'Auxiliar TI (ejemplo)', U_SED, [], 'Riohacha'],
    ['equipos', 'Mónica Rangel', 'Auxiliar TI (ejemplo)', U_SED, [], 'Guamal']
  ];
  const sinTildes = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
  /** Correo inventado de una persona de prueba: «rol.nombre.apellido@example.com» o, si lleva sede, «rol.sede.nombre.apellido@example.com» (el rol va primero y la sede segunda; los leen las reglas). */
  const correoPrueba = (rol, nombre, sede) => `${rol}.${sede ? sinTildes(sede) + '.' : ''}${sinTildes(rol === 'coordproyecto' ? nombre.split(' ')[0] : nombre)}@example.com`;
  const PERMISO_TXT = { no: 'Sin acceso', ver: 'Solo ver', pide: 'Pide material', edita: 'Edita', reporta: 'Conductor: su carro', autoriza: 'Transporte: aprueba carros',
    proyecto: 'Pide y confirma cotizaciones de sus proyectos', coordina: 'Coordina y autoriza las compras', compra: 'Hace las compras', bodega: 'Encargada de bodega', finanzas: 'Ve compras y facturas', gerente: 'Resumen del mes', jefe: 'Ve todo y aprueba',
    encargado: 'Mantenimiento y actas de entrega', soporte: 'Recibe los registros y sigue las entregas', logistica: 'Logística de la reunión', asiste: 'Asiste a reuniones', actas: 'Registra actas y formatos', informa: 'Informa lo que hay' };

  // Niveles que la Jefe puede dar a una persona en cada módulo (además de «Como su rol», que es no marcar nada, y «Sin acceso»).
  // Nunca «jefe» ni «gerente». Debe coincidir con firestore.rules (función permisosOk).
  const NIVELES = {
    equipos: [['ver', 'Solo ver'], ['encargado', 'Encargado: mantenimiento y entregas'], ['soporte', 'Soporte: recibe y revisa']],
    inventario: [['ver', 'Solo ver'], ['proyecto', 'Coordina sus proyectos'], ['coordina', 'Coordina las compras: autoriza hasta el monto del Gerente'], ['finanzas', 'Ve todas las compras y facturas, y también pide'], ['pide', 'Pide material (ve «Hay» o «No hay»)'], ['compra', 'Hace las compras'], ['bodega', 'Encargada de bodega']],
    vehiculos: [['ver', 'Solo ver'], ['reporta', 'Conductor: su carro, salidas, llegadas, novedades y tanqueos'], ['autoriza', 'Transporte: aprueba pedidos de carro, asigna conductor, documentos y novedades']],
    reuniones: [['ver', 'Solo ver']]   // en Reuniones cada rol hace su tarea: aquí solo se sube o se baja a «ver»
  };
  const MODULOS_PERM = Object.keys(NIVELES);
  /** Deja solo los niveles válidos (mapa módulo -> nivel). Lo demás se descarta. */
  const permisosValidos = ov => {
    const o = {};
    if (ov && typeof ov === 'object') MODULOS_PERM.forEach(m => { const v = ov[m]; if (v === 'no' || (NIVELES[m].some(x => x[0] === v))) o[m] = v; });
    return o;
  };
  const rolDe = rol => ROLES.find(r => r.rol === rol) || null;
  const corto = nombre => { const p = String(nombre || '').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : (p[0] || ''); };
  /** Arma la persona con la que trabaja la app a partir de un rol y un nombre (sirve para prueba y para cuentas reales). */
  function armar(rol, nombre, correo, cargo, extra) {
    const r = rolDe(rol); if (!r) return null;
    const x = Object.assign({}, extra || {});
    x.extras = Object.freeze(extrasDe(rol, x.extras));   // solo los permisos extra que sirven para ese rol
    x.sede = sedeDe(x.sede);
    // Lo que la Jefe le marcó a la persona (por módulo) manda sobre lo de su rol. Las personas de prueba solo traen informeSemanal si están en INFORME_SEMANAL_PRUEBA.
    const ajustes = Object.freeze(x.real ? permisosValidos(x.permisos) : {});
    const correoNorm = String(correo || '').toLowerCase();
    const funciones = Object.freeze(x.real ? funcionesValidas(x.funciones) : (INFORME_SEMANAL_PRUEBA.includes(correoNorm) ? { informeSemanal: true } : {}));
    delete x.permisos; delete x.funciones;
    return Object.freeze(Object.assign({ rol, nombre, corto: corto(nombre), correo: correoNorm, cargo: cargo || r.cargo,
      rolTxt: r.rolTxt, area: r.area, ajustes, funciones, permisos: Object.freeze(Object.assign({}, r.permisos, ajustes)) }, x));
  }
  // Permisos extra fijos de cuatro personas de prueba (Ángel revisa las actas, Solanyi es encargada de reuniones, Oscar es el Gerente general, Wilson ve las 3 sedes). Debe coincidir con firestore.rules (extrasPrueba).
  const PERSONAS = DE_PRUEBA.map(([rol, nombre, cargo, unidad, extras, sede]) => armar(rol, nombre, correoPrueba(rol, nombre, sede), cargo, { prueba: true, unidad, extras: extras || [], sede: sedeDe(sede) }));

  window.DEMO = Object.freeze({
    CLAVE: CLAVE_DEMO,
    ROLES: Object.freeze(ROLES.map(r => Object.freeze(r))),
    AREAS: Object.freeze(AREAS),
    BODEGAS: Object.freeze(BODEGAS),
    SEDES: Object.freeze(SEDES),
    sedeDe,
    veSede,
    queVe,
    esDireccion,
    gestionaCuentas,
    UNIDADES: Object.freeze(UNIDADES),
    correoPrueba,
    PERSONAS: Object.freeze(PERSONAS),
    PERMISO_TXT: Object.freeze(PERMISO_TXT),
    EXTRAS: Object.freeze(EXTRAS.map(e => Object.freeze(e))),
    extrasDe,
    FUNCIONES: Object.freeze(FUNCIONES.map(f => Object.freeze(f))), funcionesValidas, funcionDe,
    INFORME_SEMANAL_PRUEBA: Object.freeze(INFORME_SEMANAL_PRUEBA),
    NIVELES: Object.freeze(NIVELES),
    permisosValidos,
    rolDe,
    armar,
    rolDeCodigo: c => { const m = /^([A-Z]{3})-/.exec(String(c || '')); const r = m && ROLES.find(x => x.pref === m[1]); return r ? r.rol : null; },
    porRol: rol => PERSONAS.find(p => p.rol === rol) || null,
    porCorreo: c => PERSONAS.find(p => p.correo === String(c || '').toLowerCase()) || null
  });
})();
